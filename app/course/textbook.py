"""Mini App presentation of the shared course and its existing exercises."""

from __future__ import annotations

from random import Random

from app.course import BY_ID
from app.course.textbook_notes import APPLICATION_NOTES
from app.course.weekly_scenes import SCENES


def lesson_guide(uid: str) -> dict:
    lesson = BY_ID[uid]
    scene, opening, _ = lesson.get("encounter", ("В этой ситуации", "", ""))
    return {
        "scene": scene,
        "opening": opening,
        "rule": lesson["grammar_ru"],
        "application": APPLICATION_NOTES.get(uid, lesson.get("tip_ru", "")),
        "examples": lesson["examples"][:2],
    }


def exercise_view(card: dict) -> dict:
    kind = card["kind"]
    uid = card["id"]
    lesson = BY_ID.get(card.get("lesson_id"))
    listen = card["de"] if kind == "dictation" else card.get("listen", "")
    prompt = card["prompt"]
    scene, speaker, goal = "", "", ""
    if kind == "choice":
        instruction = "Выбери один вариант."
    elif kind == "order":
        prompt = "Собери немецкую фразу"
        goal = card["ru"]
        instruction = "Нажимай слова в нужном порядке. Чтобы убрать слово, нажми на него ещё раз."
    elif kind == "dictation":
        prompt = "Запиши то, что услышишь"
        instruction = "Сначала прослушай фразу целиком. Затем напиши её по-немецки. Можно включить запись медленнее."
    elif listen and lesson:
        if uid.startswith("scene."):
            _, level, week, _ = uid.split(".")
            scene = SCENES[level][int(week) - 1][0]
        else:
            scene = lesson.get("encounter", ("Ситуация",))[0]
        speaker = listen
        prompt = "Твой ход в разговоре"
        goal = card["ru"]
        instruction = "Представь, что собеседник ждёт ответа. Передай эту мысль по-немецки."
    elif uid.startswith("recall."):
        instruction = "Ответь на ситуацию одной фразой по-немецки."
    else:
        if lesson and card.get("ru"):
            prompt = "Вырази эту мысль по-немецки"
            goal = card["ru"]
        instruction = "Напиши ответ по-немецки."
    words = card.get("de", "").split() if kind == "type" else []
    word_bank = []
    if 2 <= len(words) <= 12:
        used = {word.casefold().strip(".,!?;:") for word in words}
        distractors = [word for word in ("heute", "bitte", "schon", "dort", "jetzt") if word not in used]
        rng = Random(uid)
        word_bank = words + rng.sample(distractors, min(2, len(distractors)))
        rng.shuffle(word_bank)
    return {
        "kind": kind,
        "prompt": prompt,
        "instruction": instruction,
        "scene": scene,
        "speaker": speaker,
        "goal": goal,
        "options": card.get("options", card.get("shuffled", [])),
        **({"wordBank": word_bank} if word_bank else {}),
        "listen": listen,
        "hint": "" if kind == "dictation" else card.get("rule") or card.get("why_ru", ""),
    }


def explanation(card: dict, correct: bool) -> str:
    if card["kind"] == "choice":
        return card.get("why_ru", "")
    if card["kind"] == "dictation":
        return "Сверь запись с образцом. Прослушай её ещё раз и проследи за словами, которые пропустил." if not correct else ""
    if not correct:
        return APPLICATION_NOTES.get(card.get("lesson_id"), card.get("rule", ""))
    return ""
