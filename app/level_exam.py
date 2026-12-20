"""Course finals and learning calendar. State belongs to the individual world."""
import json
import re
from pathlib import Path
from datetime import date, datetime, timedelta
from secrets import SystemRandom, token_hex

from app.cards import normalize
from app.course import LEVELS
from app.miniapp_game import GameError, credit_coins

rng = SystemRandom()
ENGLISH_FINALS = json.loads(Path(__file__).with_name("english_finals.json").read_text())


def english_answer(text):
    text = text.lower().replace("’", "'").replace("don't", "do not").replace("haven't", "have not")
    return " ".join(re.findall(r"[a-z0-9']+", text))


def final_question(attempt, level, bank, pos):
    index = attempt["indices"][pos]
    if attempt.get("format") != "cases":
        return question(bank, index, pos % 4)
    item = ENGLISH_FINALS[level][index]
    options = item["options"]
    if options:
        return dict(kind="choice", prompt=item["prompt"], options=rng.sample(options, len(options))), item["answer"]
    return dict(kind="gap", prompt=item["prompt"], line=item["line"]), item["answer"]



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


def yard_task(target, day, action):
    if action["op"] in ("trainTrick", "showTrick"):
        target["trickDate"] = day
    elif action["op"] == "care" and action.get("action") in ("pet", "feed", "drink", "wash", "groom", "clean"):
        target["careDate"] = day


def credit_daily(target, game, day, bonus):
    money = game["wallet"]
    row = target.get("history", {}).get(day, {})
    if not (row.get("lesson") or row.get("weekly") or row.get("final")) or any(
        target.get(key) != day for key in ("trickDate", "careDate")
    ):
        return False
    if target.get("chestDate", "") >= day or day != money["day"]:
        return False
    target["chestDate"] = day
    credit_coins(game, bonus)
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
                for choice in (True, False):
                    pool = [i for i, item in enumerate(ENGLISH_FINALS[level]) if bool(item["options"]) == choice]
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
