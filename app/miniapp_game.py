from __future__ import annotations

import json
import secrets
import time
from datetime import datetime, timedelta
from pathlib import Path
from random import Random
from typing import NamedTuple, TypedDict
from uuid import UUID
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from app.course import LEVELS, LEVEL_ORDER
from app.db import Database
from app.progress import visible_streak

REWARD_CATALOG = json.loads(Path(__file__).with_name("reward_catalog.json").read_text(encoding="utf-8"))
BILLIONAIRE = REWARD_CATALOG["billionaire"]
BALLOON_HORSE = REWARD_CATALOG["balloon-horse"]
ORDINARY_PETS = REWARD_CATALOG["ordinary"]["count"]
WINTER = REWARD_CATALOG["winter"]
PET_COUNT = max(ORDINARY_PETS + len(REWARD_CATALOG["rare"]), BALLOON_HORSE["id"] + 1, BILLIONAIRE["id"] + 1, WINTER["land"]["pet"] + 1)
GROWTH_THRESHOLDS = (0, 6, 18, 36, 60, 90, 126)
TOTAL_LESSONS = sum(len(lessons) for lessons in LEVELS.values())
LOCATION_THRESHOLDS = REWARD_CATALOG["locations"]
LOCATION_GOALS = REWARD_CATALOG.get("locationGoals", {})
WHEEL = REWARD_CATALOG["wheel"]
FOODS = {
    "hay": (26, 2), "carrot": (17, 10), "apple": (14, 14), "oats": (21, 6), "brezel": (10, 18),
}
FOOD_REWARDS = {"carrot": (1, 2), "apple": (3, 3), "oats": (5, 4), "brezel": (7, 6)}
FOOD_BOOST_USES = 3
HAY_CAP = 3
HAY_INTERVAL = 6 * 3600
HAY_LESSONS = 3
CARE_ACTIONS = {"feed", "play", "pet", "drink", "clean", "wash", "groom", "sleep", "wake", "walk", "checkup"}
MAX_MSG_GAP = 8 * 60 * 60
NOTIFICATION_LEASE = 300
CRITICAL_NEED = 40
MAX_DROPPINGS = 8
MESS_AGING_SECONDS = 3 * 3600
OFFLINE_MESS_POSITIONS = (50, 30, 70, 40, 60, 25, 75, 55)
BLANKETS = json.loads(Path(__file__).with_name("blankets.json").read_text(encoding="utf-8"))
YARD_ACTIVITIES = json.loads(Path(__file__).with_name("yard_activities.json").read_text(encoding="utf-8"))


def ordinary_egg_goal(index: int) -> tuple[int, str | None, int]:
    spec = REWARD_CATALOG["ordinary"]
    task = spec["care"][index % len(spec["care"])]
    lessons = spec["firstLesson"] + index * spec["lessonStep"]
    count = spec["baseCare"] + index // spec["careStep"] if task else 0
    return lessons, task[0] if task else None, count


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
    bestStreak: int
    dailyComplete: bool
    dailyReviewDone: bool
    practice: dict[str, int]


class FoodBoost(TypedDict):
    food: str
    uses: int


class TrickProgress(TypedDict):
    sessions: int
    lastDay: str


class PetYard(TypedDict, total=False):
    favoriteDiscovered: bool
    request: str
    requestDay: str
    requestDone: bool
    tricks: dict[str, TrickProgress]


class Game(TypedDict):
    owned: list[int]
    firstHatchedAt: int
    eggs: list[int]
    active: int | None
    location: int
    skins: dict[str, str]
    blankets: list[str]
    care: dict[str, Needs]
    growth: dict[str, int]
    mess: dict[str, list[Dropping]]
    readyForMess: dict[str, int]
    yardAt: dict[str, int]
    mastery: dict[str, dict[str, int]]
    mentor: int | None
    mentorDay: str
    growthDay: str
    growthCredits: list[str]
    petYard: dict[str, PetYard]
    foods: list[str]
    cleans: int
    balls: int
    drinks: int
    grooms: int
    sleeps: int
    inventory: dict[str, int]
    hayRestockAt: int
    hayLessons: int
    foodBoosts: dict[str, FoodBoost]
    foodStudyDay: str
    foodStudyDays: int
    dailyReviewDay: str
    careDay: str
    careSteps: int
    careRecoveries: int
    dirtyCleanups: int
    dailyTasksDone: int
    landTaskCounter: bool
    dailyTaskDays: dict[str, int]
    wheelSpins: dict[str, dict]
    wheelLocations: list[int]
    growthPotions: int
    wheelVisitDay: str
    wheelVisitDays: int
    wheelVisitRun: int
    wheelBestVisitRun: int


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
    columns = await database.db.execute("PRAGMA table_info(miniapp_game)")
    existing = {row["name"] for row in await columns.fetchall()}
    if "notify_after" not in existing:
        await database.db.execute("ALTER TABLE miniapp_game ADD COLUMN notify_after INTEGER NOT NULL DEFAULT 0")
    if "last_wake_at" not in existing:
        await database.db.execute("ALTER TABLE miniapp_game ADD COLUMN last_wake_at INTEGER NOT NULL DEFAULT 0")
    await database.db.execute("""
        CREATE TABLE IF NOT EXISTS miniapp_practice (
            telegram_id INTEGER NOT NULL REFERENCES users(telegram_id),
            mode TEXT NOT NULL,
            unit TEXT NOT NULL,
            PRIMARY KEY (telegram_id, mode, unit)
        )
    """)
    await database.db.commit()


async def credit_practice(database: Database, telegram_id: int, mode: str, unit: str) -> None:
    await database.db.execute(
        "INSERT OR IGNORE INTO miniapp_practice VALUES (?, ?, ?)", (telegram_id, mode, unit),
    )


def profile_zone(user: dict) -> ZoneInfo:
    try:
        return ZoneInfo(user.get("timezone") or "Europe/Moscow")
    except (TypeError, ZoneInfoNotFoundError):
        return ZoneInfo("Europe/Moscow")


def local_now(user: dict, at: int) -> datetime:
    return datetime.fromtimestamp(at, tz=profile_zone(user))


def night_schedule(at: int, zone: ZoneInfo) -> tuple[int, int]:
    local = datetime.fromtimestamp(at, tz=zone)
    bedtime = local.replace(hour=23, minute=0, second=0, microsecond=0)
    if local.hour < 8:
        bedtime -= timedelta(days=1)
    wake = (bedtime + timedelta(days=1)).replace(hour=8)
    return int(bedtime.timestamp()), int(wake.timestamp())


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
    today = local_now(user, at).date()
    streak = user.get("streak", 0)
    practiced = await database.db.execute(
        "SELECT mode, count(*) AS total FROM miniapp_practice WHERE telegram_id=? GROUP BY mode", (telegram_id,),
    )
    return {
        "completed": sum(per_level.values()),
        "total": TOTAL_LESSONS,
        "levels": per_level,
        "level": level if level in LEVELS else "A1",
        "exams": len(scores),
        "perfectExams": sum(score["total"] > 0 and score["score"] >= score["total"] for score in scores),
        "due": await database.review_count(telegram_id, today.isoformat()),
        "streak": visible_streak(streak, user.get("last_study_on"), today, user.get("freeze_used_on")),
        "bestStreak": max(streak, user.get("best_streak", 0)),
        "dailyComplete": False,
        "dailyReviewDone": False,
        "practice": {row["mode"]: row["total"] for row in await practiced.fetchall()},
    }


def new_game() -> Game:
    return {
        "owned": [], "firstHatchedAt": 0, "eggs": [secrets.randbelow(ORDINARY_PETS)], "active": None, "location": 0,
        "skins": {}, "blankets": [], "care": {}, "growth": {}, "mastery": {}, "mentor": None, "mentorDay": "", "growthDay": "", "growthCredits": [], "mess": {}, "readyForMess": {}, "foods": [], "cleans": 0, "balls": 0, "drinks": 0, "grooms": 0, "sleeps": 0,
        "inventory": {food: HAY_CAP if food == "hay" else 0 for food in FOODS},
        "hayRestockAt": 0, "hayLessons": 0,
        "foodBoosts": {}, "foodStudyDay": "", "foodStudyDays": 0, "dailyReviewDay": "", "yardAt": {},
        "careDay": "", "careSteps": 0, "careRecoveries": 0, "dirtyCleanups": 0, "petYard": {},
        "dailyTasksDone": 0, "dailyTaskDays": {}, "landTaskCounter": True,
        "wheelSpins": {}, "wheelLocations": [], "growthPotions": 0,
        "wheelVisitDay": "", "wheelVisitDays": 0,
    }


def initial_needs(at: int) -> Needs:
    return {"satiety": 75, "mood": 70, "hydration": 78, "hygiene": 85, "energy": 82, "at": at, "sleepUntil": 0}


def effective_needs(needs: Needs, at: int, zone: ZoneInfo | None = None) -> Needs:
    elapsed = max(0, at - needs["at"])
    hours = elapsed // 3600
    energy = needs["energy"]
    until = needs["sleepUntil"]
    start = needs["at"]
    # A week is enough for energy to settle into its repeating day and night cycle.
    for hour in range(max(0, hours - 168), hours):
        tick = start + (hour + 1) * 3600
        midpoint = tick - 1800
        if until and until <= tick:
            energy = min(100, energy + 48)
            until = 0
        elif until and midpoint < until:
            continue
        local_hour = datetime.fromtimestamp(midpoint, tz=zone).hour if zone is not None else 12
        asleep = local_hour >= 23 or local_hour < 8
        energy = min(100, energy + 7) if asleep else max(0, energy - 2)
    if until and at >= until:
        energy = min(100, energy + 48)
        until = 0
    return {
        "satiety": max(0, needs["satiety"] - 4 * hours),
        "mood": max(0, needs["mood"] - 2 * hours),
        "hydration": max(0, needs["hydration"] - 5 * hours),
        "hygiene": max(0, needs["hygiene"] - 2 * hours),
        "energy": energy,
        "at": start + hours * 3600,
        "sleepUntil": until,
    }


def care_visit(game: Game, at: int, zone: ZoneInfo | None = None) -> tuple[bool, int]:
    today = datetime.fromtimestamp(at, tz=zone).date()
    if not game.get("careDay"):
        return False, 0
    elapsed = (today - datetime.fromisoformat(game["careDay"]).date()).days
    remaining = max(0, min(2, elapsed - 1) - game.get("careSteps", 0))
    return elapsed <= 0, remaining


def credit_care_visit(game: Game, action: str, at: int, zone: ZoneInfo | None = None) -> None:
    if action not in {"pet", "drink", "feed", "groom", "clean", "wash"}:
        return
    visited, remaining = care_visit(game, at, zone)
    if visited:
        return
    if remaining == 2:
        game["careSteps"] = 1
        return
    if remaining == 1:
        game["careRecoveries"] = game.get("careRecoveries", 0) + 1
    game["careDay"] = datetime.fromtimestamp(at, tz=zone).date().isoformat()
    game["careSteps"] = 0


def location_earned(index: int, game: Game, progress: StudyProgress) -> bool:
    if index == 0:
        return True
    if index in game.get("wheelLocations", ()) or index in game.get("purchases", ()):
        return True
    if goal := LOCATION_GOALS.get(str(index)):
        return (not goal.get("wheel") and meets_practice(progress, goal.get("practice", {}))
                and reward_counts(game, progress).get(goal.get("metric", ""), 0) >= goal.get("target", 0))
    return 0 <= index < len(LOCATION_THRESHOLDS) and progress["completed"] >= LOCATION_THRESHOLDS[index]


def location_unlocked(index: int, game: Game, progress: StudyProgress) -> bool:
    return (index == 0 or bool(game["owned"])) and location_earned(index, game, progress)


def reward_counts(game: Game, progress: StudyProgress) -> dict[str, int]:
    learned = {name for yard in game.get("petYard", {}).values()
               for name, record in yard.get("tricks", {}).items()
               if name in YARD_ACTIVITIES["tricks"] and record["sessions"] >= YARD_ACTIVITIES["trickDays"]}
    return {
        "tricks": len(learned),
        "lessons": progress["completed"], "studyDays": game["foodStudyDays"],
        "drinks": game["drinks"], "cleans": game["cleans"], "games": game["balls"], "balls": game["balls"],
        "sleeps": game["sleeps"], "grooms": game["grooms"], "foods": len(game["foods"]),
        "exams": progress["exams"], "perfectExams": progress["perfectExams"],
        "streak": progress.get("bestStreak", progress["streak"]), "pets": len(game["owned"]),
        "adults": sum(game["growth"].get(str(pet), 0) >= GROWTH_THRESHOLDS[-1] for pet in game["owned"]),
        "A1": progress["levels"]["A1"], "A2": progress["levels"]["A2"],
        "careRecoveries": game.get("careRecoveries", 0), "dirtyCleanups": game.get("dirtyCleanups", 0),
        "dailyTasks": game.get("dailyTasksDone", 0),
        **progress.get("practice", {}),
    }


def meets_practice(progress: StudyProgress, requirements: dict[str, int]) -> bool:
    return all(progress.get("practice", {}).get(mode, 0) >= target for mode, target in requirements.items())


def award_blankets(game: Game, progress: StudyProgress) -> None:
    counts = reward_counts(game, progress)
    owned = set(game["blankets"]) | set(game["skins"].values())
    game["blankets"] = [
        entry["id"] for entry in BLANKETS
        if entry["id"] in owned or (
            counts.get(entry["metric"], 0) >= entry["target"] and counts["lessons"] >= entry.get("minLessons", 0)
        )
    ] + sorted(s for s in owned if s.startswith("solid") or s == WINTER["hat"])


def restock_hay(game: Game, at: int) -> None:
    inventory = game["inventory"]
    if inventory["hay"] >= HAY_CAP:
        game["hayRestockAt"] = 0
        return
    due = game.get("hayRestockAt") or at
    if due <= at:
        portions = min(HAY_CAP - inventory["hay"], 1 + (at - due) // HAY_INTERVAL)
        inventory["hay"] += portions
        due += portions * HAY_INTERVAL
    game["hayRestockAt"] = due if inventory["hay"] < HAY_CAP else 0


def credit_hay_lesson(game: Game, at: int) -> bool:
    restock_hay(game, at)
    game["hayLessons"] = (game["hayLessons"] + 1) % HAY_LESSONS
    if game["hayLessons"]:
        return False
    game["inventory"]["hay"] += 1
    if game["inventory"]["hay"] >= HAY_CAP:
        game["hayRestockAt"] = 0
    return True


def credit_coins(game, amount):
    money = game["wallet"]
    money["coins"] += amount
    money["lifetime"] += amount
    grant_billionaire(game)


def grant_billionaire(game):
    pet = BILLIONAIRE["id"]
    if (game.get("wallet", {}).get("lifetime", 0) >= BILLIONAIRE["target"]
            and pet not in game["eggs"] and pet not in game["owned"]):
        game["eggs"].append(pet)


def grant_balloon_horse(game):
    pet = BALLOON_HORSE["id"]
    if (game.get("dailyTasksDone", 0) >= BALLOON_HORSE["target"]
            and pet not in game["eggs"] and pet not in game["owned"]):
        game["eggs"].append(pet)


def refresh_rewards(game: Game, progress: StudyProgress) -> None:
    grant_billionaire(game)
    grant_balloon_horse(game)
    award_blankets(game, progress)
    if len(game.get("wheelSpins", {})) >= 3 and 69 not in game.setdefault("wheelLocations", []):
        game["wheelLocations"].append(69)
    completed = progress["completed"]
    if not game["owned"]:
        won_eggs = {prize["item"] for prize in game.get("wheelSpins", {}).values()
                    if prize["kind"] in ("horse", "secretHorse")}
        starter = next((index for index in game["eggs"] if 0 <= index < ORDINARY_PETS and index not in won_eggs), None)
        if starter is None:
            starter = secrets.choice([index for index in range(ORDINARY_PETS) if index not in won_eggs])
        reward_eggs = {BILLIONAIRE["id"], BALLOON_HORSE["id"]}
        game["eggs"] = [starter, *(index for index in game["eggs"]
                                   if index in won_eggs or index in reward_eggs)]
        game["location"] = 0
        return
    present = set(game["owned"]) | set(game["eggs"])
    care_counts = {"balls": game["balls"], "drinks": game["drinks"], "cleans": game["cleans"], "grooms": game["grooms"]}
    for index in range(ORDINARY_PETS):
        lessons, care, count = ordinary_egg_goal(index)
        if index not in present and completed >= lessons and (care is None or care_counts[care] >= count):
            game["eggs"].append(index)
    counts = reward_counts(game, progress)
    for index, goal in enumerate(REWARD_CATALOG["rare"], ORDINARY_PETS):
        pet = goal.get("pet", index)
        if (not goal.get("wheel") and pet not in present and completed >= goal.get("lessons", 0)
                and counts.get(goal["metric"], 0) >= goal["target"]
                and meets_practice(progress, goal.get("practice", {}))):
            game["eggs"].append(pet)


def credit_food(game: Game, kind: str, day: str) -> list[str]:
    if kind not in ("lesson", "review") or game["foodStudyDay"] >= day:
        return []
    game["foodStudyDay"] = day
    game["foodStudyDays"] += 1
    earned = [food for food, (days, _) in FOOD_REWARDS.items() if game["foodStudyDays"] % days == 0]
    for food in earned:
        game["inventory"][food] = game["inventory"].get(food, 0) + 1
    return earned


def age_yard_mess(game: Game, at: int, zone: ZoneInfo | None = None) -> None:
    if game["active"] is None:
        return
    if not game.get("careDay"):
        game["careDay"] = (datetime.fromtimestamp(at, tz=zone).date() - timedelta(days=1)).isoformat()
    key = str(game["active"])
    pen = f"{key}:{game['location']}"
    needs = game["care"].get(key, initial_needs(at))
    yard = game.setdefault("yardAt", {})
    piles = game["mess"].get(pen, [])
    yard_since = yard.setdefault(pen, needs["at"])
    latest_drop = max((pile["id"] for pile in piles), default=yard_since)
    since = max(yard_since, latest_drop)
    count = min(MAX_DROPPINGS - len(piles), max(0, (at - since) // MESS_AGING_SECONDS))
    if not count:
        return
    for offset in range(1, count + 1):
        x = max(OFFLINE_MESS_POSITIONS, key=lambda position: min(
            (abs(position - pile["x"]) for pile in piles), default=100,
        ))
        piles.append({"id": since + offset * MESS_AGING_SECONDS, "x": x, "y": 92.0})
    game["mess"][pen] = piles
    game["readyForMess"][key] = max(game["readyForMess"].get(key, 0), at + 180)
    needs = effective_needs(needs, at, zone)
    needs["mood"] = max(0, needs["mood"] - count * 3)
    needs["hygiene"] = max(0, needs["hygiene"] - count * 4)
    game["care"][key] = needs


def advance_care(game: Game, at: int, zone: ZoneInfo) -> None:
    age_yard_mess(game, at, zone)
    game["care"] = {pet: effective_needs(needs, at, zone) for pet, needs in game["care"].items()}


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
        bonus = game["mentor"] in game["owned"] and game["mentor"] != pet and game["mentorDay"] != day
        boost = game["foodBoosts"].get(key)
        multiplier = FOOD_REWARDS[boost["food"]][1] if boost else 1
        updated = min(GROWTH_THRESHOLDS[-1], growth + multiplier + int(bonus))
        game["growth"][key] = updated
        if boost:
            boost["uses"] -= 1
            if boost["uses"] == 0 or updated == GROWTH_THRESHOLDS[-1]:
                del game["foodBoosts"][key]
        if bonus:
            game["mentorDay"] = day
    return True


def favorite_treat(pet: int) -> str:
    favorites = YARD_ACTIVITIES["favorites"]
    return favorites[pet % len(favorites)]


def pet_yard(game: Game, at: int, zone: ZoneInfo | None = None) -> PetYard:
    pet = game["active"]
    if pet is None:
        return {}
    key = str(pet)
    state = game.setdefault("petYard", {}).setdefault(key, {})
    today = datetime.fromtimestamp(at, tz=zone).date()
    if state.get("requestDay") != today.isoformat():
        needs = effective_needs(game["care"].get(key, initial_needs(at)), at, zone)
        choices = {"drink": needs["hydration"], "groom": needs["hygiene"], "pet": needs["mood"]}
        if game["inventory"].get("hay", 0):
            choices["feed"] = needs["satiety"]
        lowest = min(choices, key=choices.get)
        action = lowest if choices[lowest] < 60 else list(choices)[(today.toordinal() + pet) % len(choices)]
        state.update(request=action, requestDay=today.isoformat(), requestDone=False)
    return state


def yard_view(game: Game, at: int, zone: ZoneInfo) -> dict | None:
    if game["active"] is None:
        return None
    state = pet_yard(game, at, zone)
    today = state["requestDay"]
    return {
        "request": state["request"], "requestDone": state["requestDone"],
        "favorite": favorite_treat(game["active"]) if state.get("favoriteDiscovered") else None,
        "tricks": {
            trick: {"sessions": progress.get("sessions", 0), "trainedToday": progress.get("lastDay") == today}
            for trick in YARD_ACTIVITIES["tricks"] for progress in [state.get("tricks", {}).get(trick, {})]
        },
    }


def wheel_visit_days(game: Game) -> int:
    if "wheelVisitDays" in game:
        return game["wheelVisitDays"]
    # A shorter current streak is necessarily separate from the previous best.
    best = game.get("wheelBestVisitRun", 0)
    current = game.get("wheelVisitRun", 0)
    return best + current if current < best else current


def credit_wheel_visit(game: Game, at: int, zone: ZoneInfo | None = None) -> None:
    today = datetime.fromtimestamp(at, tz=zone).date().isoformat()
    if today > game.get("wheelVisitDay", ""):
        game["wheelVisitDays"] = wheel_visit_days(game) + 1
        game["wheelVisitDay"] = today


def wheel_view(game: Game, progress: StudyProgress) -> dict:
    practice = progress.get("practice", {})
    goals = [
        ("welcome", 1, 1),
        *((level, progress["levels"].get(level, 0), len(LEVELS[level])) for level in LEVEL_ORDER),
        ("visits", wheel_visit_days(game), 100),
        ("reviews", practice.get("reviews", 0), 100),
        ("pictures", practice.get("pictures", 0), 100),
    ]
    return {
        "tokens": max(0, game.get("tickets", 0) + sum(count >= target for _, count, target in goals) - len(game.get("wheelSpins", {}))),
        "goals": [{"id": name, "count": min(count, target), "target": target} for name, count, target in goals],
    }


def spin_wheel(game: Game, progress: StudyProgress, spin_id: object) -> None:
    if not isinstance(spin_id, str) or len(spin_id) != 36:
        raise GameError("Не удалось начать вращение. Попробуй ещё раз.")
    try:
        if str(UUID(spin_id)) != spin_id:
            raise ValueError
    except ValueError:
        raise GameError("Не удалось начать вращение. Попробуй ещё раз.") from None
    spins = game.setdefault("wheelSpins", {})
    if spin_id in spins:
        return
    if wheel_view(game, progress)["tokens"] <= 0:
        raise GameError("Нужен жетон, чтобы покрутить колесо.")
    pets = set(game["owned"]) | set(game["eggs"])
    locations = game.setdefault("wheelLocations", [])
    locked_locations = [
        index for index in (*range(1, len(LOCATION_THRESHOLDS)), *map(int, LOCATION_GOALS))
        if not LOCATION_GOALS.get(str(index), {}).get("secret") and not location_earned(index, game, progress)
    ]
    pools = {
        "horse": [index for index in range(ORDINARY_PETS) if index not in pets],
        "location": locked_locations,
        "blanket": [entry["id"] for entry in BLANKETS if entry["metric"] != "tricks" and entry["id"] not in game["blankets"]],
        "potion": [None],
        "brezels": [None],
        "secretHorse": [] if WHEEL["secretPet"] in pets else [WHEEL["secretPet"]],
        "secretLocation": [] if WHEEL["secretLocation"] in locations else [WHEEL["secretLocation"]],
    }
    kind = secrets.choice([name for name in WHEEL["prizes"] if pools[name]])
    item = secrets.choice(pools[kind])
    if kind in ("horse", "secretHorse"):
        game["eggs"].append(item)
    elif kind in ("location", "secretLocation"):
        locations.append(item)
    elif kind == "blanket":
        game["blankets"].append(item)
    elif kind == "potion":
        game["growthPotions"] = game.get("growthPotions", 0) + 1
    else:
        game["inventory"]["brezel"] += 3
    spins[spin_id] = {"kind": kind, "item": item}
    if len(spins) >= 3 and 69 not in locations:
        locations.append(69)
        spins[spin_id]["bonus"] = 69


def apply_game(game: Game, progress: StudyProgress, body: dict, at: int, zone: ZoneInfo | None = None) -> None:
    op = body.get("op")
    if op == "spinWheel":
        spin_wheel(game, progress, body.get("spin"))
        return
    if op == "useGrowthPotion":
        pet = body.get("pet")
        if type(pet) is not int or pet not in game["owned"]:
            raise GameError("Выбери вылупившегося питомца.")
        if game["growth"].get(str(pet), 0) >= GROWTH_THRESHOLDS[-1]:
            raise GameError("Этот питомец уже взрослый.")
        if not game.get("growthPotions"):
            raise GameError("Зелье роста можно выиграть на колесе.")
        game["growthPotions"] -= 1
        game["growth"][str(pet)] = GROWTH_THRESHOLDS[-1]
        game["foodBoosts"].pop(str(pet), None)
        return
    if op == "hatch":
        index = body.get("pet")
        if type(index) is not int or index not in game["eggs"]:
            raise GameError("Это яйцо пока закрыто.")
        game["eggs"].remove(index)
        if not game["owned"]:
            game["firstHatchedAt"] = at
        game["owned"].append(index)
        game["active"] = index
        if not game.get("careDay"):
            credit_care_visit(game, "pet", at, zone)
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
        if type(location) is not int or not (0 <= location < len(LOCATION_THRESHOLDS) or str(location) in LOCATION_GOALS or 59 <= location <= WINTER["land"]["place"]):
            raise GameError("Этой локации нет.")
        if not location_unlocked(location, game, progress):
            raise GameError("Эта локация пока закрыта.")
        game["location"] = location
        return
    if game["active"] is None:
        raise GameError("Сначала открой яйцо.")
    key = str(game["active"])
    pen = f"{key}:{game['location']}"
    night_start, night_end = night_schedule(at, zone) if zone is not None else (0, 0)
    night_sleep = night_start <= at < night_end
    if op == "drop":
        at_x, at_y = body.get("x"), body.get("y")
        if type(at_x) not in (int, float) or type(at_y) not in (int, float) or not 9 <= at_x <= 91 or not 55 <= at_y <= 96:
            raise GameError("Питомец сейчас не здесь.")
        needs = effective_needs(game["care"].get(key, initial_needs(at)), at, zone)
        droppings = game["mess"].setdefault(pen, [])
        if night_sleep or needs["sleepUntil"] > at or len(droppings) >= MAX_DROPPINGS or at < game["readyForMess"].get(key, 0):
            raise GameError("Питомец занят.")
        droppings.append({"id": at, "x": at_x, "y": at_y})
        game["readyForMess"][key] = at + 180
        if len(droppings) >= 3:
            needs["mood"] = max(0, needs["mood"] - 4)
            needs["hygiene"] = max(0, needs["hygiene"] - 5)
            game["care"][key] = needs
        return
    if op == "selectSkin":
        skin = body.get("skin")
        if not isinstance(skin, str) or (skin != "classic" and skin not in game["blankets"]):
            raise GameError("Этот наряд пока закрыт.")
        game["skins"][key] = skin
        return
    if op in ("trainTrick", "showTrick"):
        trick = body.get("trick")
        if type(body.get("pet")) is not int or body["pet"] != game["active"] or not isinstance(trick, str) or trick not in YARD_ACTIVITIES["tricks"]:
            raise GameError("Выбери команду для питомца во дворе.")
        if night_sleep or game["care"].get(key, {}).get("sleepUntil", 0) > at:
            raise GameError("Питомец спит. Команды можно повторить, когда он проснётся.")
        state = pet_yard(game, at, zone)
        record = state.setdefault("tricks", {}).setdefault(trick, {"sessions": 0, "lastDay": ""})
        learned = record["sessions"] >= YARD_ACTIVITIES["trickDays"]
        if op == "showTrick":
            if not learned:
                raise GameError("Сначала разучи эту команду.")
            return
        if learned or record["lastDay"] == state["requestDay"]:
            raise GameError("Эту команду уже тренировали. Продолжи завтра.")
        if sum(item.get("lastDay") == state["requestDay"] for item in state["tricks"].values()) >= 3:
            raise GameError("Питомец устал после трёх тренировок. Вернись завтра.")
        expected = YARD_ACTIVITIES["trickSequences"][trick][:record["sessions"] + 1 + YARD_ACTIVITIES["levels"][trick]]
        if body.get("sequence") != expected:
            raise GameError("Повтори команды в том порядке, в котором они показаны.")
        record.update(sessions=record["sessions"] + 1, lastDay=state["requestDay"])
        return
    action = body.get("action")
    if op != "care" or not isinstance(action, str) or action not in CARE_ACTIONS:
        raise GameError("Такого действия нет.")
    needs = effective_needs(game["care"].get(key, initial_needs(at)), at, zone)
    if action == "play" and care_visit(game, at, zone)[1] + game.get("careSteps", 0) >= 2:
        raise GameError("Сначала позаботься о питомце. Потом снова можно играть с мячом.")
    if night_sleep and action != "pet":
        raise GameError("Питомец спит до 08:00.")
    if needs["sleepUntil"] > at and action not in ("wake", "pet"):
        raise GameError("Питомец спит.")
    yard = pet_yard(game, at, zone)
    if action == "feed":
        food = body.get("food")
        if not isinstance(food, str) or food not in FOODS or not game["inventory"].get(food):
            raise GameError("Этого корма больше нет.")
        if food in FOOD_REWARDS and game["growth"].get(key, 0) < GROWTH_THRESHOLDS[-1]:
            if key in game["foodBoosts"]:
                raise GameError("У питомца ещё действует угощение.")
            game["foodBoosts"][key] = {"food": food, "uses": FOOD_BOOST_USES}
        game["inventory"][food] -= 1
        if food == "hay" and game["inventory"][food] < HAY_CAP and not game.get("hayRestockAt"):
            game["hayRestockAt"] = at + HAY_INTERVAL
        game["readyForMess"][key] = min(game["readyForMess"].get(key, at + 75), at + 75)
        if food not in game["foods"]:
            game["foods"].append(food)
        full, happy = FOODS[food]
        needs["satiety"] += full
        needs["mood"] += happy
        if food == favorite_treat(game["active"]):
            needs["mood"] += YARD_ACTIVITIES["favoriteMood"]
            yard["favoriteDiscovered"] = True
    elif action == "drink":
        needs["hydration"] += 36
        game["drinks"] += 1
    elif action in ("clean", "wash"):
        needs["hygiene"] += 30 if action == "clean" else 45
        if action == "clean":
            piles = game["mess"].pop(pen, [])
            if not piles:
                raise GameError("Здесь уже чисто.")
            game.setdefault("yardAt", {})[pen] = at
            needs["mood"] += 3 * len(piles)
            game["cleans"] += 1
            if len(piles) >= 3:
                game["dirtyCleanups"] = game.get("dirtyCleanups", 0) + 1
    elif action == "groom":
        needs["hygiene"] += 12
        needs["mood"] += 13
        game["grooms"] += 1
    elif action in ("pet", "play", "walk"):
        needs["mood"] += 8 if action == "pet" else 16
        if action == "play":
            game["balls"] += 1
        if action != "pet":
            needs["energy"] -= 6 - 2 * (needs["satiety"] >= 70) - 2 * (needs["hydration"] >= 70)
            if needs["hygiene"] >= 70:
                needs["mood"] += 4
    elif action == "sleep":
        needs["sleepUntil"] = at + 30 * 60
        game["sleeps"] += 1
    elif action == "wake":
        if needs["sleepUntil"] > at:
            needs["energy"] += 8
        needs["sleepUntil"] = 0
    else:
        needs["mood"] += 2
    if not yard["requestDone"] and action == yard["request"]:
        yard["requestDone"] = True
        needs["mood"] += YARD_ACTIVITIES["requestMood"]
    for field in ("satiety", "mood", "hydration", "hygiene", "energy"):
        needs[field] = min(100, max(0, needs[field]))
    game["care"][key] = needs
    credit_care_visit(game, action, at, zone)


async def read_game(database: Database, telegram_id: int) -> tuple[Game, bool]:
    cursor = await database.db.execute(
        "SELECT state, notifications FROM miniapp_game WHERE telegram_id = ?", (telegram_id,),
    )
    row = await cursor.fetchone()
    if not row:
        return new_game(), False
    state = json.loads(row["state"])
    state.setdefault("firstHatchedAt", 0)
    state.setdefault("growth", {})
    state.setdefault("mess", {})
    state.setdefault("readyForMess", {})
    state.setdefault("mastery", {})
    state.setdefault("mentor", None)
    state.setdefault("mentorDay", "")
    state.setdefault("growthDay", "")
    state.setdefault("growthCredits", [])
    state.setdefault("foodBoosts", {})
    state.setdefault("foodStudyDay", "")
    state.setdefault("foodStudyDays", 0)
    state.setdefault("hayLessons", 0)
    state.pop("lastRestock", None)
    state.setdefault("dailyReviewDay", "")
    if "dailyTasksDone" not in state:
        from app.level_exam import migrate_daily_tasks
        migrate_daily_tasks(state)
    elif not state.get("landTaskCounter"):
        from app.level_exam import reconcile_daily_tasks
        reconcile_daily_tasks(state)
    state.setdefault("dailyTaskDays", {})
    for world in (state, state.get("ocean")):
        if world and world.get("mentor") not in world["owned"]:
            world["mentor"] = None
    state.setdefault("blankets", [])
    state.setdefault("yardAt", {})
    state.setdefault("petYard", {})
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


class PetReminder(NamedTuple):
    telegram_id: int
    message: str
    voice: bool
    wake_at: int = 0


async def pending_notifications(database: Database, at: int | None = None) -> list[PetReminder]:
    now = int(time.time()) if at is None else at
    cursor = await database.db.execute(
        """
        SELECT users.telegram_id, users.timezone, state, last_sent_at, last_wake_at
        FROM miniapp_game JOIN users USING(telegram_id)
        WHERE notifications=1 AND notify_after <= ?
        """, (now,),
    )
    result = []
    for row in await cursor.fetchall():
        profile = dict(row)
        zone = profile_zone(profile)
        local = datetime.fromtimestamp(now, tz=zone)
        if not 8 <= local.hour < 22:
            continue
        care_due = row["last_sent_at"] <= now - MAX_MSG_GAP
        wake_at = 0
        if local.hour == 8:
            midnight = local.replace(hour=0, minute=0, second=0, microsecond=0)
            _, wake_at = night_schedule(int(midnight.timestamp()), zone)
        wake_due = wake_at > row["last_wake_at"]
        if not wake_due and not care_due:
            continue
        game = json.loads(row["state"])
        ocean = game.get("world") == "ocean"
        if ocean:
            game = game["ocean"]
        if game["active"] is None:
            continue
        advance_care(game, now, zone)
        needs = game["care"].get(str(game["active"]), initial_needs(now))
        if needs["sleepUntil"] > now:
            continue
        if wake_due and game.get("firstHatchedAt", 0) < wake_at:
            result.append(PetReminder(row["telegram_id"],
                                      "Good morning! ☀️ I’m awake. Come for a swim!" if ocean else "Guten Morgen! Ich bin wach. Kommst du mit? ☀️\nТвой питомец проснулся после ночного сна. Заглянешь во двор?",
                                      False, wake_at))
            continue
        if not care_due:
            continue
        visited, remaining = care_visit(game, now, zone)
        last = local_now(profile, row["last_sent_at"])
        piles = len(game["mess"].get(f"{game['active']}:{game['location']}", []))
        alerts = [(value, message) for value, message in (
            (needs["hydration"], "Твой питомец хочет пить. Налей ему воды во дворе."),
            (needs["satiety"], "Твой питомец проголодался. Загляни во двор покормить его."),
            (needs["energy"], "Твой питомец устал. Уложи его поспать во дворе."),
            (needs["mood"], "Твой питомец соскучился. Зайдёшь поиграть?"),
            (needs["hygiene"], "Питомцу пора умыться. Загляни во двор на минутку."),
        ) if value < CRITICAL_NEED]
        urgent = bool(alerts) or piles >= 3
        if alerts:
            value, message = min(alerts, key=lambda alert: alert[0])
            if value == 0:
                message = f"Эй, где ты пропадаешь? Одна из потребностей уже на нуле! {message}"
        elif local.hour >= 18 and not visited and last.date() != local.date():
            message = ("Загляни во двор, питомец соскучился. Налей воды или погладь его."
                       if remaining else "Заглянешь налить воды? Уход займёт несколько секунд.")
            message = "🐠 I miss you! Come and play with me." if ocean else "Ich vermisse dich!\n"+message
            result.append(PetReminder(row["telegram_id"], message, False, 0))
            continue
        elif piles >= 3:
            message = "Во дворе грязно, и твоей лошади это не нравится. Загляни прибраться."
        else:
            last = local_now(profile, row["last_sent_at"])
            if not 11 <= local.hour < 20 or last.date() == local.date() or game.get("foodStudyDay") == local.date().isoformat():
                continue
            prompts = [
                "Давай вспомним одну немецкую фразу во дворе?",
                "Лошадка ждёт небольшой прогулки. Потом можно заглянуть в учебник.",
                "Во дворе тихо. Зайдёшь на короткое занятие по немецкому?",
            ]
            if game["eggs"]:
                prompts.append("В коллекции ждёт яйцо. Посмотрим, кто там?")
            if any(game["inventory"].get(food) for food in FOOD_REWARDS):
                prompts.append("Есть угощение в запасе. Оно ускорит рост на занятиях.")
            if game["growth"].get(str(game["active"]), 0) < GROWTH_THRESHOLDS[-1]:
                prompts.append("Одно короткое занятие приблизит питомца к следующей стадии.")
            random = Random(f"{row['telegram_id']}:{local.date()}")
            message = random.choice(prompts)
        random = Random(f"{row['telegram_id']}:{now // MAX_MSG_GAP}")
        if ocean:
            low = min(("hydration","satiety","energy","mood","hygiene"), key=needs.get)
            prompt = {"hydration":"Could you refresh my water?", "satiety":"I’m hungry. Can you feed me?",
                      "energy":"I need a little rest.", "mood":"Let’s play together!", "hygiene":"Can we clean the tank?"}
            message = prompt[low] if alerts else "My tank needs a clean!" if urgent else "Ready to practise English with me?"
            result.append(PetReminder(row["telegram_id"], "🐠 Hi! "+message, False))
            continue
        opener = random.choice(("Hallo!", "Na, wie geht’s?", "Guten Tag!", "Ich warte auf dich!", "Kommst du vorbei?"))
        if alerts:
            low = min(("hydration","satiety","energy","mood","hygiene"), key=needs.get)
            opener = {"hydration":"Ich habe Durst.", "satiety":"Ich habe Hunger.",
                      "energy":"Ich bin müde.", "mood":"Spielst du mit mir?", "hygiene":"Kannst du mich waschen?"}[low]
        elif piles >= 3:
            opener = "Kannst du den Hof sauber machen?"
        else:
            opener += " Lernen wir heute zusammen?"
        ending = random.choice(("Bis gleich!", "Dein Pferd", "Bis später!", "Wir sehen uns im Stall.", "Schön, wenn du kommst."))
        result.append(PetReminder(row["telegram_id"], f"{opener}\n{message}\n{ending}", not urgent and random.randrange(4) == 0))
    return result


async def claim_notification(database: Database, telegram_id: int, at: int, *, wake_at: int = 0) -> bool:
    if wake_at and not wake_at <= at < wake_at + 3600:
        return False
    cursor = await database.db.execute(
        """UPDATE miniapp_game SET notify_after=?
           WHERE telegram_id=? AND notifications=1 AND notify_after<=?
             AND ((? = 0 AND last_sent_at<=?) OR last_wake_at<?)""",
        (at + NOTIFICATION_LEASE, telegram_id, at, wake_at, at - MAX_MSG_GAP, wake_at),
    )
    await database.db.commit()
    return cursor.rowcount == 1


async def finish_notification(database: Database, telegram_id: int, claimed_at: int, *,
                              delivered_at: int = 0, retry_at: int = 0, blocked: bool = False, wake_at: int = 0) -> None:
    await database.db.execute(
        """UPDATE miniapp_game SET notify_after=?, last_sent_at=MAX(last_sent_at, ?),
                  last_wake_at=MAX(last_wake_at, ?),
                  notifications=CASE WHEN ? THEN 0 ELSE notifications END
           WHERE telegram_id=? AND notify_after=?""",
        (retry_at, 0 if wake_at else delivered_at, wake_at if delivered_at else 0,
         blocked, telegram_id, claimed_at + NOTIFICATION_LEASE),
    )
    await database.db.commit()
