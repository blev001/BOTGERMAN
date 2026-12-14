from __future__ import annotations

import json
import secrets
from datetime import date

from app import cards
from app.config import Settings
from app.course import BY_ID, LEVEL_ORDER, LEVELS
from app.course.lesson_practice import PRACTICE
from app.course.textbook import exercise_view, explanation, lesson_guide
from app.db import Database
from app.gemini import Gemini, GeminiError
from app.miniapp_personal import card_topic, error_cards, focused_error_cards, init_personal_words, saved_word_cards, transfer_card
from app.plan import WEEKS, level_name, next_step, pass_mark
from app.progress import advance_streak
from app.speech import lesson_voice_wav


DIFFICULTIES = ("guided", "independent")
VOICE_LESSONS = frozenset(("l01a", "l01b", "l02a", "l02b", "l03a", "l03b"))
VOICE_PRACTICE_LESSONS = frozenset(week[-1] for weeks in WEEKS.values() for week in weeks.values())
VOICE_PROMPTS = {
    "l09b": "Показываешь другу план квартиры. Скажи по-немецки слово «комната» с определённым артиклем.",
    "l21b": "За завтраком тебя спрашивают, что ты обычно пьёшь. Скажи, что пьёшь кофе.",
    "l33b": "Звонишь другу из отпуска. Расскажи, что ехал на поезде.",
    "a2l30b": "Друг спрашивает, когда ты позвонишь. Скажи, что позвонишь завтра. Начни с Morgen и используй настоящее время.",
    "b1l12b": "Звонишь в компанию. Вежливо попроси собеседника прислать счёт. Используй würden.",
}


def allows_voice(quiz: dict, card: dict) -> bool:
    return (quiz["kind"] in ("lesson", "review") and card.get("lesson_id") in VOICE_LESSONS
            and card["id"].startswith(("play.", "recall.play.")))


def voice_practice_card(quiz: dict) -> dict | None:
    lesson_id = quiz["lesson"]
    if quiz["kind"] != "lesson" or lesson_id not in VOICE_PRACTICE_LESSONS or not passed_study(quiz):
        return None
    card = cards.CARDS[f"recall.play.{lesson_id}"]
    return {**card, "prompt": VOICE_PROMPTS.get(lesson_id, card["prompt"])}


def curriculum() -> list[dict]:
    return [
        {"level": level, "weeks": [
            {"number": week, "lessons": [
                {"id": uid, "title": BY_ID[uid]["title_ru"], "scene": BY_ID[uid]["encounter"][0],
                 "questions": PRACTICE[uid][0]}
                for uid in ids
            ]}
            for week, ids in WEEKS[level].items()
        ]}
        for level in LEVEL_ORDER
    ]


async def study_catalog(database: Database, telegram_id: int) -> dict:
    return {
        "levels": curriculum(),
        "completed": sorted(await database.done_lesson_ids(telegram_id)),
        "exams": {level: sorted(await database.passed_weeks(telegram_id, level)) for level in LEVEL_ORDER},
    }


class StudyError(ValueError):
    pass


async def init_study_table(database: Database) -> None:
    await database.db.execute(
        """
        CREATE TABLE IF NOT EXISTS miniapp_study (
            telegram_id INTEGER PRIMARY KEY REFERENCES users(telegram_id),
            state TEXT NOT NULL
        )
        """
    )
    await init_personal_words(database)
    await database.db.commit()


async def read_study(database: Database, telegram_id: int) -> dict | None:
    cursor = await database.db.execute("SELECT state FROM miniapp_study WHERE telegram_id=?", (telegram_id,))
    row = await cursor.fetchone()
    return json.loads(row["state"]) if row else None


async def save_study(database: Database, telegram_id: int, quiz: dict, *, commit: bool = True) -> None:
    await database.db.execute(
        """
        INSERT INTO miniapp_study (telegram_id,state) VALUES (?,?)
        ON CONFLICT(telegram_id) DO UPDATE SET state=excluded.state
        """,
        (telegram_id, json.dumps(quiz, ensure_ascii=False)),
    )
    if commit:
        await database.db.commit()


async def review_cards(database: Database, telegram_id: int, today: str, limit: int) -> tuple[list[str], dict]:
    ids = []
    custom = {}
    for uid in await database.review_ids(telegram_id, limit, today):
        if cards.card(uid) is not None:
            ids.append(uid)
        elif transfer := transfer_card(uid):
            ids.append(uid)
            custom[uid] = transfer
        elif uid.startswith("p.") and uid[2:].isdigit():
            phrase = await database.get_phrase(telegram_id, int(uid[2:]))
            if phrase is not None:
                custom[uid] = cards.phrase_card(phrase)
                ids.append(uid)
    return ids, custom


async def start_study(database: Database, user: dict, mode: str, today: str, *,
    requested_lesson: str | None = None, requested_level: str | None = None,
    requested_week: int | None = None, difficulty: str = "guided",
    daily_reviewed: bool = False, recall_index: int = 0,
    source_quiz: dict | None = None, requested_topic: str | None = None,
) -> dict:
    telegram_id = user["telegram_id"]
    level = level_name(user.get("level"))
    lesson = None
    week = None
    custom = {}
    daily = {}
    extra = {}
    if difficulty not in DIFFICULTIES:
        raise StudyError("Выбери режим занятия.")
    if requested_level is not None and requested_level not in LEVELS:
        raise StudyError("Выбери уровень A1, A2 или B1.")
    if mode == "daily":
        done = await database.done_lesson_ids(telegram_id)
        selected = requested_level or level
        offset = LEVEL_ORDER.index(selected)
        ordered = [item["id"] for candidate in (*LEVEL_ORDER[offset:], *LEVEL_ORDER[:offset]) for item in LEVELS[candidate]]
        next_lesson = next((uid for uid in ordered if uid not in done), None)
        ids, custom = ([], {}) if daily_reviewed else await review_cards(database, telegram_id, today, 3)
        if ids:
            kind = "review"
        else:
            kind = "lesson"
            course_order = [item["id"] for candidate in LEVEL_ORDER for item in LEVELS[candidate]]
            lesson = next_lesson or course_order[recall_index % len(course_order)]
            level = BY_ID[lesson]["level"]
            if next_lesson is None:
                difficulty = "independent"
        daily = {"dailyDay": today, "dailyLast": kind == "lesson" or next_lesson is None}
    elif mode == "errors":
        kind = "errors"
        if source_quiz is not None or requested_topic is not None:
            if source_quiz is not None:
                missed = list(dict.fromkeys(uid for uid in source_quiz.get("missedCards", []) if cards.card(uid)))
                if not missed or not source_quiz.get("lesson"):
                    raise StudyError("В этом уроке нет заданий для разбора.")
                requested_topic = card_topic({"lesson_id": source_quiz["lesson"]})
            else:
                missed = []
            if requested_topic not in BY_ID or BY_ID[requested_topic].get("parent_id"):
                raise StudyError("Тема для тренировки не найдена.")
            level = BY_ID[requested_topic]["level"]
            ids, custom, later = focused_error_cards(requested_topic, missed, lesson_cards)
            extra = {"title": f"{'Ошибки этого урока' if source_quiz else 'Тренировка'} · {BY_ID[requested_topic]['title_ru']}",
                     "followup": later, "skillPractice": source_quiz is None,
                     "repairCards": [uid for uid in ids if uid in missed]}
        else:
            ids, custom, topic = await error_cards(database, telegram_id, lesson_cards)
            if not ids:
                raise StudyError("Пока нет ошибок для разбора. После занятия они появятся здесь.")
            extra = {"title": f"Разобрать мои ошибки · {topic}", "repairCards": ids[:1]}
    elif mode == "words":
        kind = "words"
        custom = await saved_word_cards(database, telegram_id)
        if not custom:
            raise StudyError("Сначала сохрани слова или фразы из урока или переписки.")
        ids = secrets.SystemRandom().sample(list(custom), min(6, len(custom)))
        custom = {uid: custom[uid] for uid in ids}
        extra = {"title": "Мои слова"}
    elif mode == "review":
        kind = "review"
        ids, custom = await review_cards(database, telegram_id, today, 5)
        if not ids:
            raise StudyError("На сегодня повторений нет.")
    elif mode == "lesson":
        if requested_lesson not in BY_ID:
            raise StudyError("Урок не найден.")
        lesson = requested_lesson
        level = BY_ID[lesson]["level"]
        kind = "lesson"
    elif mode == "exam":
        done = await database.done_lesson_ids(telegram_id)
        level = requested_level or level
        if requested_week not in WEEKS[level]:
            raise StudyError("Зачёт не найден.")
        week = requested_week
        if not set(WEEKS[level][week]).issubset(done):
            raise StudyError("Сначала пройди уроки этой недели.")
        kind = "exam"
    else:
        done = await database.done_lesson_ids(telegram_id)
        remaining_levels = [requested_level] if requested_level else [*LEVEL_ORDER[LEVEL_ORDER.index(level):], *LEVEL_ORDER[:LEVEL_ORDER.index(level)]]
        for candidate in remaining_levels:
            step = next_step(candidate, done, await database.passed_weeks(telegram_id, candidate))
            if step:
                level = candidate
                break
        else:
            raise StudyError("Все уроки и зачёты пройдены. Можно повторить материал.")
        kind, value = step
        if kind == "exam":
            week = int(value)
        else:
            lesson = str(value)
    if kind == "exam":
        ids = cards.exam_quiz(WEEKS[level][week])
    elif kind == "lesson":
        ids = lesson_cards(lesson)
    return {
        "id": secrets.token_urlsafe(15), "kind": kind, "level": level, "week": week, "lesson": lesson,
        "cards": ids, "custom": custom, "position": 0, "score": 0, "answerStreak": 0, "feedback": None,
        "difficulty": difficulty, "mistakes": [], "change_level": mode == "course",
        **daily, **extra,
    }


def lesson_cards(lesson: str) -> list[str]:
    unit = BY_ID[lesson]
    if not unit.get("parent_id"):
        return cards.lesson_quiz(lesson)

    practice = f"m.{lesson}.2"
    position = LEVELS[unit["level"]].index(unit)
    if position % 3 == 1:
        practice = f"d.{lesson}.0"
    elif position % 3 == 2:
        practice = next(iter(cards.of_kind(lesson, "o")), practice)

    count, examples = PRACTICE[lesson]
    transfer = []
    for index, _ in enumerate(examples, start=1):
        prefix = f"practice.{lesson}.{index}"
        order = f"{prefix}.order"
        transfer.append(order if cards.card(order) else f"{prefix}.dictation")
    ids = [f"m.{lesson}.1", practice, transfer[0], f"s.{lesson}.1"]
    if count >= 6:
        ids.append(f"practice.{lesson}.write")
    return [*ids, *transfer[1:], *cards.lesson_quiz(lesson)]


def quiz_card(quiz: dict, uid: str) -> dict | None:
    return cards.card(uid) or quiz.get("custom", {}).get(uid)


def passed_study(quiz: dict) -> bool:
    total = len(quiz["cards"])
    if quiz["position"] < total:
        return False
    if quiz["kind"] in ("errors", "words"):
        return quiz["score"] == total
    if quiz["kind"] == "lesson":
        if total == 3:
            return quiz["feedback"]["correct"] and quiz["score"] >= 2
        if total and quiz["cards"][-1].startswith("play."):
            return quiz["feedback"]["correct"] and quiz["score"] >= pass_mark(total)
    return quiz["score"] >= pass_mark(total)


def study_view(quiz: dict | None, *, voice: bool = False) -> dict | None:
    if quiz is None:
        return None
    ids = quiz["cards"]
    index = quiz["position"]
    complete = index >= len(ids)
    result = {
        "id": quiz["id"], "kind": quiz["kind"], "level": quiz["level"], "position": index,
        "total": len(ids), "score": quiz["score"], "ended": complete,
        "answerStreak": quiz.get("answerStreak", 0), "repairedCount": quiz.get("repairedCount", 0),
        "passed": passed_study(quiz),
        "title": quiz.get("title") or (BY_ID[quiz["lesson"]]["title_ru"] if quiz["lesson"] else
        (f"Зачёт · Неделя {quiz['week']}" if quiz["kind"] == "exam" else "Повторение")),
        "feedback": quiz["feedback"], "card": None, "intro": None,
        "lessonId": quiz["lesson"], "week": quiz["week"], "difficulty": quiz.get("difficulty", "guided"),
        "mistakes": quiz.get("mistakes", []) if complete else [],
    }
    if quiz["lesson"] is not None and quiz.get("difficulty", "guided") == "guided":
        result["intro"] = lesson_guide(quiz["lesson"])
    if complete and "reward" in quiz:
        result["reward"] = quiz["reward"]
    if complete and quiz["kind"] == "lesson" and quiz.get("missedCards"):
        result["lessonRepair"] = True
    if quiz.get("followupDue"):
        result["followupDue"] = quiz["followupDue"]
    practice = voice_practice_card(quiz) if voice and complete else None
    if practice is not None:
        result["voicePractice"] = {"prompt": practice["prompt"], "feedback": quiz.get("voicePracticeFeedback")}
    if "dailyDay" in quiz:
        result.update(daily=True, dailyLast=quiz["dailyLast"])
    if not complete:
        item = quiz_card(quiz, ids[index])
        if item is not None:
            exercise = exercise_view(item)
            if voice and allows_voice(quiz, item):
                exercise["voice"] = True
            if quiz["kind"] == "exam" or quiz.get("difficulty", "guided") != "guided":
                exercise["hint"] = ""
                exercise.pop("wordBank", None)
            result["card"] = exercise
    return result


async def assess_recording(
    database: Database, settings: Settings, gemini: Gemini, user: dict, card: dict, today: str,
    audio: tuple[bytes, str],
) -> dict:
    if not settings.has_gemini:
        raise StudyError("Проверка голоса сейчас недоступна.")
    if not await database.reserve_ai(user["telegram_id"], today, settings.gemini_daily_limit):
        raise StudyError("Дневной лимит проверки голоса исчерпан.")
    try:
        recording = await lesson_voice_wav(*audio)
    except ValueError as error:
        raise StudyError(str(error)) from error
    try:
        verdict = await gemini.assess_answer(BY_ID[card["lesson_id"]], card, audio=recording, audio_mime="audio/wav")
    except GeminiError as error:
        raise StudyError("Проверка голоса временно недоступна. Попробуй отправить ещё раз.") from error
    if not verdict["transcript"].strip():
        raise StudyError("Не удалось разобрать речь. Попробуй записать ещё раз.")
    return verdict


async def submit_study(
    database: Database, settings: Settings, gemini: Gemini, user: dict, quiz: dict, answer: object, today: str,
    *, audio: tuple[bytes, str] | None = None,
) -> None:
    position = quiz["position"]
    ids = quiz["cards"]
    if position >= len(ids):
        raise StudyError("Это занятие уже закончено.")
    uid = ids[position]
    item = quiz_card(quiz, uid)
    if item is None:
        raise StudyError("Это задание устарело. Открой урок заново.")
    kind = item["kind"]
    comment = ""
    pronunciation = ""
    typo = False
    if audio is not None:
        if not settings.has_gemini or not allows_voice(quiz, item):
            raise StudyError("В этом задании можно ответить текстом.")
        try:
            verdict = await assess_recording(database, settings, gemini, user, item, today, audio)
        except StudyError as error:
            raise StudyError(f"{error} Можно ответить текстом.") from error
        answer = verdict["transcript"].strip()
        correct = verdict["accepted"]
        sample = item["de"]
        comment = verdict["feedback_ru"]
        pronunciation = verdict["pronunciation_ru"]
    elif kind == "choice":
        if type(answer) is not int or not 0 <= answer < len(item["options"]):
            raise StudyError("Выбери один ответ.")
        correct = answer == item["answer"]
        sample = item["options"][item["answer"]]
    elif kind == "order":
        if (not isinstance(answer, list) or len(answer) != len(item["shuffled"])
                or any(type(value) is not int or not 0 <= value < len(item["shuffled"]) for value in answer)
                or len(set(answer)) != len(answer)):
            raise StudyError("Собери фразу из всех слов.")
        correct = cards.grade_order(item, answer)
        sample = item["de"]
    else:
        bank = exercise_view(item).get("wordBank") if isinstance(answer, list) and quiz["kind"] != "exam" and quiz.get("difficulty", "guided") == "guided" else None
        from_bank = isinstance(answer, list)
        if from_bank:
            if (not bank or not answer or any(type(index) is not int or not 0 <= index < len(bank) for index in answer)
                    or len(set(answer)) != len(answer)):
                raise StudyError("Собери фразу из предложенных слов.")
            answer = " ".join(bank[index] for index in answer)
        if not isinstance(answer, str) or not 1 <= len(answer.strip()) <= 500:
            raise StudyError("Напиши от 1 до 500 символов.")
        sample = item["de"]
        alternate = cards.card(f"alt.{item['lesson_id']}") if uid.startswith("play.") else None
        variants = [sample, alternate["de"]] if alternate else [sample]
        matched = next((variant for variant in variants if cards.normalize(answer) == cards.normalize(variant)), None)
        if matched is None and not from_bank:
            matched = next((variant for variant in variants if cards.has_typo(answer, variant)), None)
            typo = matched is not None
        correct = matched is not None
        if matched is not None:
            sample = matched
        if not correct and not from_bank and kind == "type" and item["lesson_id"] is not None and settings.has_gemini:
            if await database.reserve_ai(user["telegram_id"], today, settings.gemini_daily_limit):
                try:
                    verdict = await gemini.assess_answer(BY_ID[item["lesson_id"]], item, answer.strip())
                    correct = verdict["accepted"]
                    comment = verdict["feedback_ru"]
                except GeminiError:
                    comment = ""
    if not uid.startswith("p.word."):
        await database.record_answer(user["telegram_id"], uid, correct, today, commit=False)
    previous_streak = quiz.get("answerStreak", position if quiz["score"] == position else 0)
    quiz["answerStreak"] = previous_streak + 1 if correct else 0
    quiz["position"] = position + 1
    quiz["score"] += int(correct)
    if not comment:
        comment = explanation(item, correct)
    if typo:
        comment = "Засчитано. Проверь написание по образцу." + (f" {comment}" if comment else "")
    display = exercise_view(item)
    if isinstance(answer, int):
        submitted = item["options"][answer]
    elif isinstance(answer, list):
        submitted = " ".join(item["shuffled"][index] for index in answer)
    else:
        submitted = answer.strip()
    quiz["feedback"] = {
        "correct": correct, "sample": sample, "comment": comment,
        "language": "ru" if kind == "choice" else "de",
        "prompt": " · ".join(part for part in (display["scene"], display["goal"]) if part) or display["prompt"],
        "answer": submitted, "reply": item.get("reply", "") if correct else "",
    }
    if audio is not None:
        quiz["feedback"].update(spoken=True, pronunciation=pronunciation)
    if typo:
        quiz["feedback"]["typo"] = True
    if correct and uid in quiz.get("repairCards", []):
        quiz["feedback"]["repaired"] = True
        quiz["repairedCount"] = quiz.get("repairedCount", 0) + 1
    if not correct:
        quiz.setdefault("mistakes", []).append(quiz["feedback"])
        if quiz["kind"] == "lesson":
            quiz.setdefault("missedCards", []).append(uid)

    if quiz["position"] == len(ids):
        telegram_id = user["telegram_id"]
        passed = passed_study(quiz)
        if later := quiz.get("followup"):
            await database.enqueue(telegram_id, later, today, days=3, commit=False)
            quiz["followupDue"] = True
        if quiz["kind"] == "lesson":
            await database.save_lesson_result(telegram_id, quiz["lesson"], quiz["score"], len(ids), passed=passed, commit=False)
            if passed:
                recall = item.get("recall_id")
                if recall:
                    await database.enqueue(telegram_id, recall, today, commit=False)
        if quiz["kind"] == "exam":
            await database.save_exam(telegram_id, quiz["level"], quiz["week"], quiz["score"], len(ids), passed, commit=False)
        if passed and quiz["kind"] not in ("errors", "words"):
            streak, freeze = advance_streak(
                user.get("streak", 0), user.get("last_study_on"), date.fromisoformat(today), user.get("freeze_used_on"),
            )
            await database.mark_study(telegram_id, today, streak, freeze, commit=False)
            if quiz.get("change_level", quiz["kind"] != "review") and quiz["level"] != level_name(user.get("level")):
                await database.set_level(telegram_id, quiz["level"], commit=False)
