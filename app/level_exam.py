"""Course finals and learning calendar. State belongs to the individual world."""
from datetime import date, datetime, timedelta
from secrets import SystemRandom, token_hex

from app.cards import normalize
from app.course import LEVELS
from app.miniapp_game import GameError

rng = SystemRandom()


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


def claim_daily(target, money, day, bonus):
    row = target.get("history", {}).get(day, {})
    if not (row.get("lesson") or row.get("weekly") or row.get("final")) or any(
        target.get(key) != day for key in ("trickDate", "careDate")
    ):
        raise GameError("Сначала выполни все три задания.")
    if target.get("chestDate", "") >= day or day != money["day"]:
        raise GameError("Сегодня награда уже получена.")
    target["chestDate"] = day
    money["coins"] += bonus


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
            # One random lesson per slice covers the whole course, including every week.
            indices = [rng.randrange(i*len(bank)//total, (i+1)*len(bank)//total) for i in range(total)]
            rng.shuffle(indices)
            record["attempt"] = dict(id=token_hex(12), indices=indices, responses=[],
                                     card=question(bank, indices[0], 0)[0])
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
        attempt["card"] = question(bank, attempt["indices"][pos], pos % 4)[0]
        return
    mistakes = []
    for i, index in enumerate(attempt["indices"]):
        card, expected = question(bank, index, i % 4)
        actual = attempt["responses"][i]
        if normalize(actual) != normalize(expected):
            mistakes.append(dict(prompt=card["prompt"], answer=actual, expected=expected, phrase=bank[index][0]))
    score = total - len(mistakes)
    passed = score >= config["pass"]
    award = config["bonuses"][rank] if passed and not record["paid"] else 0
    game["wallet"]["coins"] += award
    record.update(best=max(score, record["best"]), paid=record["paid"] or passed,
                  result=dict(score=score, award=award, mistakes=mistakes, day=day))
    del record["attempt"]
    log_study(target, day, "final")
