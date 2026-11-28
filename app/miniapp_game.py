from __future__ import annotations

import json
import secrets
import time
from datetime import datetime, timezone
from typing import TypedDict
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from app.course import LEVELS, LEVEL_ORDER
from app.db import Database

ORDINARY_PETS = 30
PET_COUNT = 52
GROWTH_THRESHOLDS = (0, 6, 18, 36, 60, 90, 126)
TOTAL_LESSONS = sum(len(lessons) for lessons in LEVELS.values())
LOCATION_THRESHOLDS = (0, 6, 12, 18, 24, 30, 36, 42, 48, 54, 60, 66, 72, 84, 90, 102, 108, 120, 126, 144, 162, 180, 216, 48, 78, 96, 114, 132, 150, 168, 198, 156, 92, 104, 138, 36,
                       174, 26, 58, 112, 146, 34, 64, 82, 46, 70, 100, 154, 176, 190, 204, 216, 184)
FOODS = {
    "hay": (26, 2), "carrot": (17, 10), "apple": (14, 14), "oats": (21, 6), "brezel": (10, 18),
}
CARE_ACTIONS = {"feed", "play", "pet", "drink", "clean", "wash", "groom", "sleep", "wake", "walk", "checkup"}
MAX_MSG_GAP = 8 * 60 * 60
CRITICAL_NEED = 30


class GameError(ValueError):
    pass


class Needs(TypedDict):
    satiety: int
    mood: int
    hydration: int
    hygiene: int
    energy: int
    at: int
    sleepUntil: int


class Dropping(TypedDict):
    id: int
    x: float
    y: float


class StudyProgress(TypedDict):
    completed: int
    total: int
    levels: dict[str, int]
    level: str
    exams: int
    perfectExams: int
    due: int
    streak: int


class Game(TypedDict):
    owned: list[int]
    eggs: list[int]
    active: int | None
    location: int
    skins: dict[str, str]
    care: dict[str, Needs]
    growth: dict[str, int]
    mess: dict[str, list[Dropping]]
    readyForMess: dict[str, int]
    mastery: dict[str, dict[str, int]]
    mentor: int | None
    mentorDay: str
    growthDay: str
    growthCredits: list[str]
    foods: list[str]
    cleans: int
    balls: int
    drinks: int
    grooms: int
    sleeps: int
    inventory: dict[str, int]
    lastRestock: str


async def init_game_tables(database: Database) -> None:
    await database.db.execute(
        """
        CREATE TABLE IF NOT EXISTS miniapp_game (
            telegram_id INTEGER PRIMARY KEY REFERENCES users(telegram_id),
            state TEXT NOT NULL,
            notifications INTEGER NOT NULL DEFAULT 0,
            last_sent_at INTEGER NOT NULL DEFAULT 0
        )
        """
    )
    await database.db.commit()


def local_now(user: dict, at: int) -> datetime:
    try:
        zone = ZoneInfo(user.get("timezone") or "Europe/Moscow")
    except (TypeError, ZoneInfoNotFoundError):
        zone = ZoneInfo("Europe/Moscow")
    return datetime.fromtimestamp(at, tz=timezone.utc).astimezone(zone)


async def study_progress(database: Database, user: dict, at: int) -> StudyProgress:
    telegram_id = user["telegram_id"]
    done = await database.done_lesson_ids(telegram_id)
    per_level = {level: sum(item["id"] in done for item in LEVELS[level]) for level in LEVEL_ORDER}
    scores = [
        score
        for level in LEVEL_ORDER
        for score in (await database.exam_rows(telegram_id, level)).values()
        if score["passed"]
    ]
    level = user.get("level")
    return {
        "completed": sum(per_level.values()),
        "total": TOTAL_LESSONS,
        "levels": per_level,
        "level": level if level in LEVELS else "A1",
        "exams": len(scores),
        "perfectExams": sum(score["total"] > 0 and score["score"] >= score["total"] for score in scores),
        "due": await database.review_count(telegram_id, local_now(user, at).date().isoformat()),
        "streak": user.get("streak", 0),
    }


def new_game() -> Game:
    return {
        "owned": [], "eggs": [secrets.randbelow(ORDINARY_PETS)], "active": None, "location": 0,
        "skins": {}, "care": {}, "growth": {}, "mastery": {}, "mentor": None, "mentorDay": "", "growthDay": "", "growthCredits": [], "mess": {}, "readyForMess": {}, "foods": [], "cleans": 0, "balls": 0, "drinks": 0, "grooms": 0, "sleeps": 0,
        "inventory": {"hay": 3, "carrot": 2, "apple": 2, "oats": 2, "brezel": 2}, "lastRestock": "",
    }


def initial_needs(at: int) -> Needs:
    return {"satiety": 75, "mood": 70, "hydration": 78, "hygiene": 85, "energy": 82, "at": at, "sleepUntil": 0}


def effective_needs(needs: Needs, at: int) -> Needs:
    elapsed = max(0, at - needs["at"])
    ticks = min(72, elapsed // 900)
    energy = needs["energy"]
    until = needs["sleepUntil"]
    if until and at >= until:
        energy = min(100, energy + 48)
        until = 0
    if not ticks and until == needs["sleepUntil"]:
        return dict(needs)
    return {
        "satiety": max(0, needs["satiety"] - ticks * 2),
        "mood": max(0, needs["mood"] - ticks * 2),
        "hydration": max(0, needs["hydration"] - ticks * 2),
        "hygiene": max(0, needs["hygiene"] - ticks),
        "energy": energy if until else max(0, energy - ticks),
        "at": needs["at"] + ticks * 900,
        "sleepUntil": until,
    }


def unlocked_skin(skin: str, progress: StudyProgress) -> bool:
    return (skin == "classic" or (skin == "meadow" and progress["completed"] >= 18)
            or (skin == "festival" and progress["levels"]["A1"] == len(LEVELS["A1"])))


def refresh_rewards(game: Game, progress: StudyProgress, day: str) -> None:
    completed = progress["completed"]
    if game["lastRestock"] != day:
        for item in FOODS:
            game["inventory"][item] = max(game["inventory"].get(item, 0), 3 if item == "hay" else 2)
        game["lastRestock"] = day
    if not game["owned"]:
        starter = next((index for index in game["eggs"] if 0 <= index < ORDINARY_PETS), None)
        game["eggs"] = [starter if starter is not None else secrets.randbelow(ORDINARY_PETS)]
        game["location"] = 0
        return
    present = set(game["owned"]) | set(game["eggs"])
    regular = min(ORDINARY_PETS, 1 + max(0, (completed - 12) // 7 + 1))
    available = [index for index in range(ORDINARY_PETS) if index not in present]
    for _ in range(max(0, regular - sum(index < ORDINARY_PETS for index in present))):
        selected = secrets.choice(available)
        available.remove(selected)
        game["eggs"].append(selected)
    goals = (
        progress["perfectExams"] >= 1,
        completed >= 6 and len(game["foods"]) >= 3,
        completed >= 12 and game["cleans"] >= 3,
        completed >= 9 and game["balls"] >= 3,
        completed >= 18 and game["drinks"] >= 3,
        completed >= 24,
        completed >= 30 and game["grooms"] >= 5,
        completed >= 144,
        completed >= progress["total"],
        completed >= 30,
        completed >= 42,
        completed >= 54,
        completed >= 66,
        completed >= 90,
        completed >= 120,
        progress["exams"] >= 18,
        completed >= 192,
        completed >= 48,
        completed >= 156,
        completed >= 204,
        completed >= 72 and progress["perfectExams"] >= 8,
        completed >= progress["total"] and progress["exams"] >= 36,
    )
    game["eggs"].extend(index for index, unlocked in enumerate(goals, ORDINARY_PETS) if unlocked and index not in present)


def credit_activity(game: Game, kind: str, credit: str, day: str) -> bool:
    pet = game["active"]
    if pet is None:
        return False
    if game["growthDay"] != day:
        game["growthDay"] = day
        game["growthCredits"] = []
    if credit in game["growthCredits"]:
        return False
    key = str(pet)
    growth = game["growth"].get(key, 0)
    adult = growth >= GROWTH_THRESHOLDS[-1]
    if not adult and kind == "exam":
        return False
    game["growthCredits"].append(credit)
    if adult:
        mastery = game["mastery"].setdefault(key, {})
        mastery[kind] = mastery.get(kind, 0) + 1
    else:
        bonus = game["mentor"] is not None and game["mentor"] != pet and game["mentorDay"] != day
        game["growth"][key] = min(GROWTH_THRESHOLDS[-1], growth + 1 + int(bonus))
        if bonus:
            game["mentorDay"] = day
    return True


def apply_game(game: Game, progress: StudyProgress, body: dict, at: int) -> None:
    op = body.get("op")
    if op == "hatch":
        index = body.get("pet")
        if type(index) is not int or index not in game["eggs"]:
            raise GameError("Это яйцо пока закрыто.")
        game["eggs"].remove(index)
        game["owned"].append(index)
        game["active"] = index
        game["care"][str(index)] = initial_needs(at)
        game["growth"][str(index)] = 0
        game["readyForMess"][str(index)] = at + 45
        return
    if op == "selectPet":
        index = body.get("pet")
        if type(index) is not int or index not in game["owned"]:
            raise GameError("Этот питомец пока закрыт.")
        game["active"] = index
        return
    if op == "mentor":
        mentor = body.get("pet")
        if mentor is not None and (type(mentor) is not int or mentor not in game["owned"]
                                   or game["mastery"].get(str(mentor), {}).get("lesson", 0) < 6):
            raise GameError("Будущему наставнику нужно пройти шесть уроков после взросления.")
        game["mentor"] = mentor
        return
    if op == "selectLocation":
        location = body.get("location")
        if type(location) is not int or not 0 <= location < len(LOCATION_THRESHOLDS):
            raise GameError("Этой локации нет.")
        if location != 0 and (not game["owned"] or progress["completed"] < LOCATION_THRESHOLDS[location]):
            raise GameError("Эта локация пока закрыта.")
        game["location"] = location
        return
    if game["active"] is None:
        raise GameError("Сначала открой яйцо.")
    key = str(game["active"])
    pen = f"{key}:{game['location']}"
    if op == "drop":
        at_x, at_y = body.get("x"), body.get("y")
        if type(at_x) not in (int, float) or type(at_y) not in (int, float) or not 9 <= at_x <= 91 or not 55 <= at_y <= 96:
            raise GameError("Питомец сейчас не здесь.")
        needs = effective_needs(game["care"].get(key, initial_needs(at)), at)
        droppings = game["mess"].setdefault(pen, [])
        if needs["sleepUntil"] > at or len(droppings) >= 3 or at < game["readyForMess"].get(key, 0):
            raise GameError("Питомец занят.")
        droppings.append({"id": at, "x": at_x, "y": at_y})
        game["readyForMess"][key] = at + 180
        return
    if op == "selectSkin":
        skin = body.get("skin")
        if not isinstance(skin, str) or not unlocked_skin(skin, progress):
            raise GameError("Этот наряд пока закрыт.")
        game["skins"][key] = skin
        return
    action = body.get("action")
    if op != "care" or not isinstance(action, str) or action not in CARE_ACTIONS:
        raise GameError("Такого действия нет.")
    needs = effective_needs(game["care"].get(key, initial_needs(at)), at)
    if needs["sleepUntil"] > at and action not in ("wake", "pet"):
        raise GameError("Питомец спит.")
    if action == "feed":
        food = body.get("food")
        if not isinstance(food, str) or food not in FOODS or not game["inventory"].get(food):
            raise GameError("Этого корма больше нет.")
        game["inventory"][food] -= 1
        game["readyForMess"][key] = min(game["readyForMess"].get(key, at + 75), at + 75)
        if food not in game["foods"]:
            game["foods"].append(food)
        full, happy = FOODS[food]
        needs["satiety"] += full
        needs["mood"] += happy
    elif action == "drink":
        needs["hydration"] += 36
        game["drinks"] += 1
    elif action in ("clean", "wash"):
        needs["hygiene"] += 30 if action == "clean" else 45
        if action == "clean":
            if not game["mess"].get(pen):
                raise GameError("Здесь уже чисто.")
            game["mess"].pop(pen)
            game["cleans"] += 1
    elif action == "groom":
        needs["hygiene"] += 12
        needs["mood"] += 13
        game["grooms"] += 1
    elif action in ("pet", "play", "walk"):
        needs["mood"] += 8 if action == "pet" else 16
        if action == "play":
            game["balls"] += 1
        if action != "pet":
            needs["energy"] -= 6
    elif action == "sleep":
        needs["sleepUntil"] = at + 30 * 60
        game["sleeps"] += 1
    elif action == "wake":
        if needs["sleepUntil"] > at:
            needs["energy"] += 8
        needs["sleepUntil"] = 0
    else:
        needs["mood"] += 2
    for field in ("satiety", "mood", "hydration", "hygiene", "energy"):
        needs[field] = min(100, max(0, needs[field]))
    game["care"][key] = needs


async def read_game(database: Database, telegram_id: int) -> tuple[Game, bool]:
    cursor = await database.db.execute(
        "SELECT state, notifications FROM miniapp_game WHERE telegram_id = ?", (telegram_id,),
    )
    row = await cursor.fetchone()
    if not row:
        return new_game(), False
    state = json.loads(row["state"])
    state.setdefault("growth", {})
    state.setdefault("mess", {})
    state.setdefault("readyForMess", {})
    state.setdefault("mastery", {})
    state.setdefault("mentor", None)
    state.setdefault("mentorDay", "")
    state.setdefault("growthDay", "")
    state.setdefault("growthCredits", [])
    return state, bool(row["notifications"])


async def save_game(database: Database, telegram_id: int, game: Game, notifications: bool, *, commit: bool = True) -> None:
    await database.db.execute(
        """
        INSERT INTO miniapp_game (telegram_id,state,notifications) VALUES (?,?,?)
        ON CONFLICT(telegram_id) DO UPDATE SET state=excluded.state, notifications=excluded.notifications
        """,
        (telegram_id, json.dumps(game, ensure_ascii=False), int(notifications)),
    )
    if commit:
        await database.db.commit()


async def pending_notifications(database: Database, at: int | None = None) -> list[tuple[int, str]]:
    now = int(time.time()) if at is None else at
    cursor = await database.db.execute(
        """
        SELECT users.telegram_id, users.timezone, miniapp_game.state
        FROM miniapp_game JOIN users USING(telegram_id)
        WHERE notifications=1 AND last_sent_at <= ?
        """, (now - MAX_MSG_GAP,),
    )
    result = []
    for row in await cursor.fetchall():
        if not 8 <= local_now(dict(row), now).hour < 22:
            continue
        game = json.loads(row["state"])
        if game["active"] is None:
            continue
        needs = effective_needs(game["care"].get(str(game["active"]), initial_needs(now)), now)
        if needs["sleepUntil"] > now:
            continue
        alerts = [(value, message) for value, message in (
            (needs["hydration"], "Твой питомец хочет пить. Налей ему воды во дворе."),
            (needs["satiety"], "Твой питомец проголодался. Загляни во двор покормить его."),
            (needs["energy"], "Твой питомец устал. Уложи его поспать во дворе."),
            (needs["mood"], "Твой питомец соскучился. Зайдёшь поиграть?"),
            (needs["hygiene"], "Питомцу пора умыться. Загляни во двор на минутку."),
        ) if value <= CRITICAL_NEED]
        if not alerts:
            continue
        _, message = min(alerts, key=lambda alert: alert[0])
        result.append((row["telegram_id"], message))
    return result


async def claim_notification(database: Database, telegram_id: int, at: int) -> bool:
    cursor = await database.db.execute(
        "UPDATE miniapp_game SET last_sent_at=? WHERE telegram_id=? AND notifications=1 AND last_sent_at<=?",
        (at, telegram_id, at - MAX_MSG_GAP),
    )
    await database.db.commit()
    return cursor.rowcount == 1
