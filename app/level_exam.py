"""Course finals and learning calendar. State belongs to the individual world."""
import json
import re
from pathlib import Path
from datetime import date, datetime, timedelta
from secrets import SystemRandom, token_hex

from app.cards import normalize
from app.course import LEVELS
from app.miniapp_game import BALLOON_HORSE, GameError, credit_coins, grant_balloon_horse

rng = SystemRandom()
ENGLISH_FINALS = json.loads(Path(__file__).with_name("english_finals.json").read_text())
DAILY_TASKS = json.loads(Path(__file__).with_name("daily_tasks.json").read_text())
CARE_TASK_ACTIONS = {"pet", "feed", "drink", "wash", "groom", "clean", "walk", "play", "checkup"}
CARE_TASK_TARGETS = {
    "care_drink": {"drink"},
    "care_pet": {"pet"},
    "care_checkup": {"checkup"},
    "care_wash": {"wash"},
    "care_groom": {"groom"},
    "care_walk": {"walk"},
    "care_play": {"play"},
}


def daily_task_ids(day, world="land"):
    ordinal = date.fromisoformat(day).toordinal()
    offset = 0 if world == "land" else 4
    chosen = []
    for slot, pool in enumerate(DAILY_TASKS["pools"]):
        task_id = pool[(ordinal + offset + slot * 2) % len(pool)]
        if slot == 2 and (
            task_id == chosen[1]
            or chosen[1] == "care_any" and DAILY_TASKS["tasks"][task_id]["category"] == "care"
        ):
            task_id = "trick_any"
        chosen.append(task_id)
    return chosen


def daily_task_reward(task_id):
    task = DAILY_TASKS["tasks"][task_id]
    return DAILY_TASKS["rewards"][task["difficulty"]]


def daily_total(day, world="land"):
    return sum(daily_task_reward(task_id) for task_id in daily_task_ids(day, world))


def daily_task_done(target, day, task_id):
    row = target.get("history", {}).get(day, {})
    actions = set(target.get("dailyActions", {}).get(day, []))
    care_actions = actions & CARE_TASK_ACTIONS
    if task_id == "study_any":
        return any(row.get(kind, 0) for kind in ("lesson", "practice", "weekly", "final"))
    if task_id == "study_lesson":
        return bool(row.get("lesson", 0))
    if task_id == "study_practice":
        return bool(row.get("practice", 0))
    if task_id == "care_any":
        return target.get("careDate") == day or bool(care_actions)
    if task_id in CARE_TASK_TARGETS:
        if care_actions:
            return bool(care_actions & CARE_TASK_TARGETS[task_id])
        # Days started before granular care actions were tracked still count.
        return target.get("careDate") == day
    if task_id == "trick_any":
        return target.get("trickDate") == day or bool(actions & {"trainTrick", "showTrick"})
    return False


def english_answer(text):
    text = text.lower().replace("’", "'").replace("don't", "do not").replace("haven't", "have not")
    return " ".join(re.findall(r"[a-z0-9']+", text))


def final_question(attempt, level, bank, pos):
    index = attempt["indices"][pos]
    if attempt.get("format") != "cases":
        return question(bank, index, pos % 4)
    item = ENGLISH_FINALS[level][index]
    options = item["options"]
    card = dict(kind="choice", prompt=item["prompt"], options=rng.sample(options, len(options)))
    if item["line"]:
        card.update(kind="gap", line=item["line"])
    return card, item["answer"]



def log_study(target, day, kind):
    history = target.setdefault("history", {})
    row = history.setdefault(day, {})
    row[kind] = row.get(kind, 0) + 1
    cutoff = (date.fromisoformat(day) - timedelta(days=89)).isoformat()
    for old in list(history):
        if old < cutoff:
            del history[old]


async def restore_history(db, uid, game, zone, day):
    if game.get("historyImported"):
        return
    cutoff = (date.fromisoformat(day) - timedelta(days=89)).isoformat()
    for row in (await db.lesson_rows(uid)).values():
        if row["passed"] and not row["skipped"]:
            stamp = datetime.fromisoformat(row["finished_at"]).astimezone(zone).date().isoformat()
            if cutoff <= stamp <= day:
                log_study(game, stamp, "archive")
    game["historyImported"] = True


def record_daily_action(target, day, action):
    actions = target.setdefault("dailyActions", {})
    row = actions.setdefault(day, [])
    if action not in row:
        row.append(action)
    cutoff = (date.fromisoformat(day) - timedelta(days=7)).isoformat()
    for old in list(actions):
        if old < cutoff:
            del actions[old]


def yard_task(target, day, action):
    op = action.get("op")
    if op in ("trainTrick", "showTrick"):
        target["trickDate"] = day
        record_daily_action(target, day, op)
    elif op == "care":
        name = action.get("action")
        if name in ("pet", "feed", "drink", "wash", "groom", "clean"):
            target["careDate"] = day
        if name in CARE_TASK_ACTIONS:
            record_daily_action(target, day, name)


def credit_daily_tasks(target, game, day, world="land"):
    tasks = daily_task_ids(day, world)
    completed = sum(bool(daily_task_done(target, day, task_id)) for task_id in tasks)
    days = game.setdefault("dailyTaskDays", {})
    key = f"{world}:{day}"
    previous = days.get(key, 0)
    if completed > previous:
        days[key] = completed
        if world == "land":
            game["dailyTasksDone"] = game.get("dailyTasksDone", 0) + completed - previous
    cutoff = (date.fromisoformat(day) - timedelta(days=14)).isoformat()
    for old in list(days):
        if old.split(":", 1)[-1] < cutoff:
            del days[old]
    grant_balloon_horse(game)
    return completed


def migrate_daily_tasks(game):
    days = {}
    total = 0
    for world, target in (("land", game), ("ocean", game.get("ocean"))):
        if not isinstance(target, dict):
            continue
        candidates = set(target.get("dailyActions", {})) | set(target.get("history", {}))
        for field in ("careDate", "trickDate", "chestDate", "foodStudyDay", "dailyDay"):
            value = target.get(field)
            if isinstance(value, str) and value:
                candidates.add(value)
        for day in sorted(candidates):
            try:
                date.fromisoformat(day)
            except (TypeError, ValueError):
                continue
            completed = sum(bool(daily_task_done(target, day, task_id))
                            for task_id in daily_task_ids(day, world))
            if target.get("chestDate") == day:
                completed = max(completed, 3)
            if completed:
                days[f"{world}:{day}"] = completed
                if world == "land":
                    total += completed
    game["dailyTaskDays"] = days
    game["dailyTasksDone"] = total
    game["landTaskCounter"] = True
    grant_balloon_horse(game)
    return total


def reconcile_daily_tasks(game):
    """Migrate once. The rolling deduplication log cannot reconstruct lifetime progress."""
    total = game.get("dailyTasksDone", 0)
    if game.get("landTaskCounter"):
        return total
    days = game.get("dailyTaskDays") or {}
    land = sum(max(0, min(3, value)) for key, value in days.items()
               if key.startswith("land:") and isinstance(value, int))
    # Unversioned saves may contain Ocean credit. Never revoke earned rewards
    # or infer the missing portion of a lifetime counter from a partial log.
    game["dailyTasksDone"] = max(total, land)
    game["landTaskCounter"] = True
    grant_balloon_horse(game)
    return game["dailyTasksDone"]


def credit_daily(target, game, day, bonus=None, *, world="land"):
    credit_daily_tasks(target, game, day, world)
    tasks = daily_task_ids(day, world)
    if not all(daily_task_done(target, day, task_id) for task_id in tasks):
        return False
    money = game["wallet"]
    if target.get("chestDate", "") >= day or day != money["day"]:
        return False
    reward = bonus if bonus is not None else daily_total(day, world)
    target["chestDate"] = day
    target["chestReward"] = reward
    credit_coins(game, reward)
    return True


def pairs(level, english):
    if english:
        start = ("B1", "B2", "C1").index(level) * 32
        return [(c["line"].replace("___", c["word"]), c["ru"]) for c in english[start:start+32]]
    return [(u["examples"][0]["de"], u["examples"][0]["ru"]) for u in LEVELS[level]]


def question(bank, index, mode):
    phrase, ru = bank[index]
    if mode == 2 and len(phrase.split()) > 1:
        words = phrase.split()
        rng.shuffle(words)
        if words == phrase.split():
            words = words[1:] + words[:1]
        return dict(kind="order", prompt=ru, options=words), phrase
    if mode == 3:
        words = phrase.split()
        pos = max(range(len(words)), key=lambda n: len(words[n]))
        answer = words[pos]
        words[pos] = "___"
        return dict(kind="gap", prompt=ru, line=" ".join(words)), answer
    side = int(mode == 0)
    answer = bank[index][side]
    options = rng.sample(sorted({p[side] for p in bank} - {answer}), 3) + [answer]
    rng.shuffle(options)
    return dict(kind="choice", prompt=bank[index][1-side], options=options), answer


def level_exam(game, progress, body, day, config, english):
    ocean = game.get("world") == "ocean"
    target = game["ocean"] if ocean else game
    levels = ("B1", "B2", "C1") if ocean else tuple(LEVELS)
    level = body.get("level")
    if level not in levels:
        raise GameError("Выбери уровень своего курса.")
    rank = levels.index(level)
    bank = pairs(level, english if ocean else None)
    ready = (set(range(rank*32, rank*32+32)).issubset(target["done"]) if ocean
             else progress["levels"].get(level, 0) == len(bank))
    if not ready:
        raise GameError("Сначала пройди все уроки уровня.")
    record = target.setdefault("finals", {}).setdefault(level, {"best": 0, "paid": False})
    total = config["total"]
    if body["op"] == "startFinal":
        if "attempt" not in record:
            attempt = dict(id=token_hex(12), responses=[])
            if ocean:
                # Unversioned attempts keep their original bank and scoring, including answers already saved.
                attempt["format"] = "cases"
                indices = []
                for gap in (True, False):
                    pool = [i for i, item in enumerate(ENGLISH_FINALS[level]) if bool(item["line"]) == gap]
                    indices.extend(rng.sample(pool, total // 2))
            else:
                indices = [rng.randrange(i*len(bank)//total, (i+1)*len(bank)//total) for i in range(total)]
            rng.shuffle(indices)
            attempt["indices"] = indices
            attempt["card"] = final_question(attempt, level, bank, 0)[0]
            record["attempt"] = attempt
        return
    attempt = record.get("attempt")
    if not attempt or attempt["id"] != body.get("id") or body.get("position") != len(attempt["responses"]):
        raise GameError("Ответ уже принят. Открой экзамен заново.")
    answer = body.get("answer")
    if not isinstance(answer, str) or not answer.strip() or len(answer) > 500:
        raise GameError("Укажи ответ.")
    attempt["responses"].append(answer.strip())
    pos = len(attempt["responses"])
    if pos < total:
        attempt["card"] = final_question(attempt, level, bank, pos)[0]
        return
    mistakes = []
    for i, index in enumerate(attempt["indices"]):
        card, expected = final_question(attempt, level, bank, i)
        actual = attempt["responses"][i]
        cases = attempt.get("format") == "cases"
        clean = english_answer if cases else normalize
        if clean(actual) != clean(expected):
            phrase = card.get("line", "").replace("___", expected) if cases else bank[index][0]
            error = dict(prompt=card["prompt"], answer=actual, expected=expected, phrase=phrase)
            if cases:
                error["why"] = ENGLISH_FINALS[level][index]["why"]
            mistakes.append(error)
    score = total - len(mistakes)
    passed = score >= config["pass"]
    award = config["bonuses"][rank] if passed and not record["paid"] else 0
    credit_coins(game, award)
    record.update(best=max(score, record["best"]), paid=record["paid"] or passed,
                  result=dict(score=score, award=award, mistakes=mistakes, day=day))
    del record["attempt"]
    log_study(target, day, "final")
