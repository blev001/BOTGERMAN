"""Mini App presentation of the shared course and its existing exercises."""

from __future__ import annotations

from random import Random

from app.course import BY_ID
from app.course.textbook_dialogue import OPENING_TRANSLATIONS
from app.course.textbook_notes import APPLICATION_NOTES
from app.course.textbook_terms import explain_terms
from app.course.weekly_scenes import SCENES


def lesson_guide(uid: str) -> dict:
    lesson = BY_ID[uid]
    scene, opening, _ = lesson.get("encounter", ("В этой ситуации", "", ""))
    rule = lesson["grammar_ru"]
    application = APPLICATION_NOTES.get(uid, lesson.get("tip_ru", ""))
    return {
        "scene": scene,
        "opening": opening,
        "openingTranslation": OPENING_TRANSLATIONS.get(uid, ""),
        "objective": lesson["title_ru"],
        "rule": rule,
        "application": application,
        "terms": explain_terms(f"{rule} {application}"),
        "examples": lesson["examples"][:2],
    }


def exercise_view(card: dict) -> dict:
    kind = card["kind"]
    uid = card["id"]
    lesson = BY_ID.get(card.get("lesson_id"))
    listen = card["de"] if kind == "dictation" else card.get("listen", "")
    prompt = card["prompt"]
    scene, speaker, goal = "", "", ""
    hint = ""
    notes = APPLICATION_NOTES.get(card.get("lesson_id"), "")
    if kind == "choice":
        instruction = "Прочитай вопрос, выбери ответ и нажми «Проверить ответ»."
        if prompt.startswith("Что означает «"):
            instruction = "Прочитай немецкую фразу и выбери перевод, который передаёт всю её мысль."
            hint = "Сначала найди главное действие. Затем проверь детали: кто действует, что именно происходит, где и когда. Выбирай вариант, в котором совпадают все названные детали."
        elif uid.startswith("a."):
            hint = "Вспомни, с каким артиклем ты учил это слово. Для одного предмета der указывает на мужской род, die — на женский, das — на средний. Во множественном числе в словарной форме используется die."
        else:
            hint = card.get("why_ru", "")
    elif kind == "order":
        prompt = "Собери немецкую фразу"
        goal = card["ru"]
        instruction = "Передай смысл русской фразы. Используй все предложенные слова. Чтобы изменить порядок, нажми на слово в собранной фразе и выбери его снова."
        hint = notes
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
        instruction = "Прочитай или послушай собеседника. Ответь ему по-немецки, передав мысль из русской фразы ниже."
        translation = OPENING_TRANSLATIONS.get(lesson["id"]) if listen == lesson.get("encounter", ("", ""))[1] else None
        hint = f"Собеседник говорит: «{translation}»\n\n{notes}".strip() if translation else notes
    elif uid.startswith("recall."):
        instruction = "Прочитай ситуацию. Вспомни подходящее выражение и напиши, что бы ты сказал по-немецки."
        hint = notes
    elif uid.startswith("transfer."):
        instruction = "Напиши немецкую фразу и примени то же правило в новой ситуации."
        hint = card["rule"]
    elif uid.startswith(("t.", "p.")):
        if uid.startswith("t."):
            prompt = "Вспомни слово или выражение"
            goal = card["ru"]
        article = card["de"].partition(" ")[0] in ("der", "die", "das")
        instruction = "Напиши по-немецки то, что указано ниже."
        if article:
            instruction += " Напиши существительное вместе с артиклем."
            hint = "Вспомни слово вместе с тем артиклем, с которым оно дано в словаре. Немецкие существительные пишутся с заглавной буквы."
        else:
            hint = "Вспомни, как это звучит по-немецки. Если это выражение из нескольких слов, напиши его целиком."
    else:
        if lesson and card.get("ru"):
            prompt = "Вырази эту мысль по-немецки"
            goal = card["ru"]
            instruction = "Прочитай русскую фразу ниже и передай её смысл по-немецки."
            hint = notes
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
        "hint": hint,
    }


def explanation(card: dict, correct: bool) -> str:
    if card["kind"] == "choice":
        return card.get("why_ru", "")
    if card["kind"] == "dictation":
        return "Послушай образец ещё раз и прочитай фразу вслед за диктором." if correct else (
            "Включи образец и сравни его со своей записью слово за словом. Проверь порядок слов, окончания и короткие слова вроде артиклей."
        )
    if card["id"].startswith(("t.", "p.")):
        return "Сохрани в памяти выражение целиком. Если в образце есть артикль, произнеси его вместе с существительным."
    return APPLICATION_NOTES.get(card.get("lesson_id"), card.get("rule", ""))
