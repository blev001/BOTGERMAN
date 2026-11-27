from __future__ import annotations

import asyncio
import json
import logging
import re
from datetime import datetime, timedelta, timezone
from io import BytesIO
from zoneinfo import ZoneInfo

from aiogram import F, Router
from aiogram.exceptions import TelegramBadRequest
from aiogram.filters import CommandStart
from aiogram.fsm.context import FSMContext
from aiogram.fsm.state import State, StatesGroup
from aiogram.types import (
    BufferedInputFile,
    CallbackQuery,
    ErrorEvent,
    InlineKeyboardButton,
    InlineKeyboardMarkup,
    Message,
)

from app import cards
from app.config import Settings
from app.course import BY_ID, LEVELS
from app.course.encounters import ALTERNATIVES
from app.course.weekly_scenes import SCENES
from app.db import Database
from app.gemini import Gemini, GeminiError
from app.keyboards import (
    after_exam_keyboard,
    after_lesson_keyboard,
    coach_keyboard,
    dictation_keyboard,
    exam_keyboard,
    explain_keyboard,
    goals_keyboard,
    idk_keyboard,
    keep_keyboard,
    lesson_keyboard,
    level_up_keyboard,
    main_keyboard,
    order_keyboard,
    progress_coach_keyboard,
    quiz_keyboard,
    remind_keyboard,
    scold_keyboard,
)
from app.plan import WEEKS, level_name, next_level, next_step, pass_mark, talk_context
from app.scenes import GOALS, parse_goals
from app.scold import answer_scold, replies_to_scold
from app.progress import advance_streak
from app.render import (
    BTN_PROGRESS,
    BTN_REMIND,
    BTN_REVIEW,
    BTN_SCOLD,
    BTN_STOP,
    BTN_TALK,
    BTN_TODAY,
    MENU_ALL,
    MISSING_KEY,
    SCOLD_TONES,
    idk_result,
    order_result,
    order_text,
    scold_settings_text,
    TZ_LABELS,
    lesson_text,
    progress_text,
    question_text,
    ru_count,
    result_text,
    spoken_reply,
    talk_text,
    typed_result,
)
from app.speech import card_audio, lesson_audio, synthesize
from app.translit import de_block

log = logging.getLogger(__name__)
router = Router()
_locks: dict[int, asyncio.Lock] = {}
_NAME = re.compile(r"[A-Za-zÄÖÜäöüßА-Яа-яЁё][A-Za-zÄÖÜäöüßА-Яа-яЁё \-']{1,39}")
_TIME = re.compile(r"([01]\d|2[0-3]):[0-5]\d")


class Stage(StatesGroup):
    name = State()
    custom_time = State()
    scold_time = State()
    rename = State()
    phrasebook = State()
    shadow = State()
    roleplay = State()
    lesson_coach = State()


_MENU = MENU_ALL
_SCOLD_PRESETS = {"08:00", "13:00", "18:00", "21:00"}


def text_or_command(command: str, label: str):
    def check(message: Message) -> bool:
        value = message.text or ""
        return value == label or value == f"/{command}" or value.startswith(f"/{command}@")

    return check


def _lock(user_id: int) -> asyncio.Lock:
    lock = _locks.get(user_id)
    if lock is None:
        lock = asyncio.Lock()
        _locks[user_id] = lock
    return lock


def _today(user: dict):
    try:
        zone = ZoneInfo(user["timezone"])
    except Exception:
        zone = ZoneInfo("Europe/Moscow")
    return datetime.now(zone).date()


async def _require_user(message: Message, db: Database) -> dict | None:
    user = await db.get_user(message.from_user.id)
    if user is None:
        await message.answer("Сначала напишите /start — спрошу, как вас зовут.")
    return user


async def send_lesson(message: Message, lesson_id: str, settings: Settings) -> None:
    lesson = BY_ID[lesson_id]
    if parent_id := lesson.get("parent_id"):
        await message.answer(
            lesson_text(lesson), reply_markup=lesson_keyboard(lesson_id, parent_id, gemini=settings.has_gemini),
        )
        return
    await message.answer(lesson_text(lesson))
    await message.bot.send_chat_action(message.chat.id, "record_voice")
    try:
        audio = await lesson_audio(lesson_id)
    except Exception:
        log.exception("lesson audio failed")
        await message.answer(
            "Урок можно прочитать выше. Запись пока не удалось отправить — попробуйте произнести примеры самостоятельно или переходите к заданиям.",
            reply_markup=lesson_keyboard(lesson_id),
        )
        return
    await message.answer_voice(
        BufferedInputFile(audio, filename="lesson.ogg"),
        caption="Послушайте фразы: сначала немецкий вариант, затем перевод. Попробуйте повторить вслух.",
        reply_markup=lesson_keyboard(lesson_id),
    )


def _level(user: dict) -> str:
    return level_name(user.get("level"))


async def course_state(db: Database, user: dict) -> tuple[str, set[str], set[int]]:
    level = _level(user)
    done = await db.done_lesson_ids(user["telegram_id"])
    exams = await db.passed_weeks(user["telegram_id"], level)
    return level, done, exams


async def due_cards(db: Database, user: dict, limit: int) -> list[str]:
    ids = await db.review_ids(user["telegram_id"], limit, _today(user).isoformat())
    return [cid for cid in ids if cards.known(cid)]


async def load_card(db: Database, user: dict, card_id: str) -> dict | None:
    if card_id.startswith("p."):
        if not card_id[2:].isdigit():
            return None
        row = await db.get_phrase(user["telegram_id"], int(card_id[2:]))
        return cards.phrase_card(row) if row else None
    return cards.card(card_id)


async def ai_allowed(message: Message, db: Database, settings: Settings, user: dict, *, quiet: bool = False) -> bool:
    if not settings.has_gemini:
        if not quiet:
            await message.answer(MISSING_KEY)
        return False
    reserved = await db.reserve_ai(user["telegram_id"], _today(user).isoformat(), settings.gemini_daily_limit)
    if not reserved and not quiet:
        await message.answer("На сегодня лимит запросов к Gemini исчерпан. Можно продолжить уроки и повторение.")
    return reserved


async def begin_quiz(
    message: Message,
    db: Database,
    user: dict,
    kind: str,
    question_ids: list[str],
    then_lesson_id: str | None,
    settings: Settings,
    exam_week: int | None = None,
) -> None:
    await db.set_scold_waiting(user["telegram_id"], False)
    ids = [cid for cid in question_ids if cards.known(cid)]
    if not ids:
        await message.answer("Сюда пока нечего спросить.")
        return
    await db.save_quiz(user["telegram_id"], kind, then_lesson_id, ids, 0, 0, exam_week=exam_week)
    quiz = await db.get_quiz(user["telegram_id"])
    if quiz is not None:
        await send_question(message, db, user, quiz, settings)


async def send_question(message: Message, db: Database, user: dict, quiz: dict, settings: Settings) -> None:
    while quiz["q_index"] < len(quiz["question_ids"]):
        card_id = quiz["question_ids"][quiz["q_index"]]
        found = await load_card(db, user, card_id)
        if found is not None and await _show_card(message, quiz, found, settings):
            return
        quiz["question_ids"].pop(quiz["q_index"])
        await _store_quiz(db, user, quiz)
    await finish_quiz(message, db, user, quiz, settings)


async def _show_card(message: Message, quiz: dict, found: dict, settings: Settings) -> bool:
    index = quiz["q_index"] + 1
    total = len(quiz["question_ids"])
    kind = found["kind"]
    if kind == "choice":
        await message.answer(question_text(index, total, found["prompt"]), reply_markup=quiz_keyboard(found))
    elif kind == "type":
        instruction = "Ответьте сообщением или голосом." if found.get("spoken") and settings.has_gemini else "Ответ напишите сообщением."
        alternative = ""
        if quiz["kind"] == "lesson" and found["id"].startswith("play.") and found["lesson_id"] in ALTERNATIVES:
            alternative = ALTERNATIVES[found["lesson_id"]][0]
        prompt = f"{found['prompt']}\n\n{instruction}"
        if not found.get("reply") or quiz["kind"] == "exam":
            prompt = question_text(index, total, prompt)
        await message.answer(
            prompt,
            reply_markup=idk_keyboard(found["id"], listen=bool(found.get("listen")),
                                      alternative=alternative, exam=quiz["kind"] == "exam"),
        )
    elif kind == "order":
        await message.answer(
            order_text(index, total, found, quiz["picked"]),
            reply_markup=order_keyboard(found, quiz["picked"]),
        )
    elif kind == "dictation":
        await message.bot.send_chat_action(message.chat.id, "record_voice")
        try:
            audio = await card_audio(found, False)
        except Exception:
            log.exception("dictation audio failed")
            return False
        await message.answer_voice(
            BufferedInputFile(audio, filename="dictation.ogg"),
            caption=question_text(index, total, found["prompt"]),
            reply_markup=dictation_keyboard(found["id"]),
        )
    else:
        return False
    return True


async def _store_quiz(db: Database, user: dict, quiz: dict) -> None:
    await db.save_quiz(
        user["telegram_id"],
        quiz["kind"],
        quiz["then_lesson_id"],
        quiz["question_ids"],
        quiz["q_index"],
        quiz["correct_count"],
        missed=quiz["missed"],
        picked=quiz["picked"],
        exam_week=quiz.get("exam_week"),
    )


async def grade(
    message: Message,
    db: Database,
    user: dict,
    settings: Settings,
    quiz: dict,
    found: dict,
    correct: bool,
    feedback: str,
    edit: Message | None = None,
    markup=None,
) -> None:
    await db.record_answer(user["telegram_id"], found["id"], correct, _today(user).isoformat())
    retry = cards.lesson_retry(found["id"]) if not correct and quiz["kind"] == "lesson" else None
    if correct:
        quiz["correct_count"] += 1
    else:
        quiz["missed"].append(found["id"])
    if retry:
        quiz["question_ids"][quiz["q_index"]] = retry
        feedback += "\n\nПопробуйте ещё раз на другом примере."
    else:
        quiz["q_index"] += 1
    quiz["picked"] = []
    await _store_quiz(db, user, quiz)
    sent = False
    if edit is not None:
        try:
            await edit.edit_text(feedback, reply_markup=markup)
            sent = True
        except TelegramBadRequest:
            sent = False
    if not sent:
        await message.answer(feedback, reply_markup=markup)
    if quiz["q_index"] >= len(quiz["question_ids"]):
        await finish_quiz(message, db, user, quiz, settings)
    else:
        await send_question(message, db, user, quiz, settings)


async def current_card(db: Database, user: dict, card_id: str | None = None) -> tuple[dict | None, dict | None]:
    quiz = await db.get_quiz(user["telegram_id"])
    if quiz is None or quiz["q_index"] >= len(quiz["question_ids"]):
        return None, None
    current = quiz["question_ids"][quiz["q_index"]]
    if card_id is not None and current != card_id:
        return quiz, None
    return quiz, await load_card(db, user, current)


async def check_reply(
    message: Message, db: Database, user: dict, settings: Settings, quiz: dict, found: dict,
    given: str = "", audio: bytes | None = None,
) -> None:
    other = None
    if quiz["kind"] == "lesson" and found.get("reply") and found["lesson_id"] in ALTERNATIVES:
        path = "play" if found["id"].startswith("alt.") else "alt"
        other = cards.card(f"{path}.{found['lesson_id']}")
        if other and given and cards.grade_text(other, given) == "ok":
            found = other
            quiz["question_ids"][quiz["q_index"]] = found["id"]
    verdict = cards.grade_text(found, given)
    assessment = None
    if found.get("spoken") and (audio or (given and verdict != "ok")):
        if await ai_allowed(message, db, settings, user, quiet=True):
            try:
                assessment = await Gemini(settings, timeout=12).assess_answer(
                    BY_ID[found["lesson_id"]], found, given, audio,
                )
            except GeminiError:
                log.info("Gemini could not check a lesson reply")
    if audio:
        if not assessment or not assessment["transcript"]:
            await message.answer("Не удалось проверить запись. Можно отправить её ещё раз или написать ответ текстом.")
            return
        given = assessment["transcript"]
        if other and cards.grade_text(other, given) == "ok":
            found = other
            quiz["question_ids"][quiz["q_index"]] = found["id"]
            assessment["feedback_ru"] = ""
        verdict = cards.grade_text(found, given)
    correct = verdict in ("ok", "close") or bool(assessment and assessment["accepted"])
    if correct and found.get("reply"):
        feedback = f"— {de_block(found['reply'])}"
    elif assessment and correct and verdict != "ok":
        feedback = f"Подходит.\n{de_block(given[:300])}"
    else:
        feedback = typed_result(verdict, found, given)
    if assessment:
        explanation = assessment["feedback_ru"] if verdict != "ok" or assessment["accepted"] else ""
        for note in (explanation, assessment["pronunciation_ru"]):
            if note:
                feedback += f"\n\n{note}"
    if audio:
        feedback = f"Слышу: {given}\n\n{feedback}"
    if not correct and found.get("reply") and quiz["kind"] == "lesson":
        await db.record_answer(user["telegram_id"], found["id"], False, _today(user).isoformat())
        if found["id"] not in quiz["missed"]:
            quiz["missed"].append(found["id"])
            await _store_quiz(db, user, quiz)
        await message.answer(
            feedback + "\n\nМожно ответить ещё раз или вернуться к этой сцене позже.",
            reply_markup=idk_keyboard(found["id"], listen=True),
        )
        return
    await grade(message, db, user, settings, quiz, found, correct, feedback)


async def show_today(message: Message, db: Database, user: dict, settings: Settings, *, warmup: bool = True) -> None:
    await db.set_scold_waiting(user["telegram_id"], False)
    active = await db.get_quiz(user["telegram_id"])
    if active:
        await send_question(message, db, user, active, settings)
        return
    level, done, exams = await course_state(db, user)
    step = next_step(level, done, exams)
    reviews = await due_cards(db, user, 2) if warmup else []
    if reviews:
        await message.answer("Начнём с короткого повторения. Попробуйте вспомнить знакомые фразы.")
        await begin_quiz(message, db, user, "warmup", reviews, None, settings)
        return
    if step and step[0] == "lesson":
        lesson_id = str(step[1])
        await begin_quiz(message, db, user, "lesson", cards.lesson_quiz(lesson_id), lesson_id, settings)
        return
    if step and step[0] == "exam":
        week = int(step[1])
        title = SCENES[level][week - 1][0]
        await message.answer(
            f"Сценка недели {week} · {title}\n\n"
            "Две реплики в диалоге, один вопрос на понимание и короткая ситуация. Достаточно трёх верных ответов.",
            reply_markup=exam_keyboard(week),
        )
        return
    upper = next_level(level)
    if upper:
        await message.answer(
            f"Уровень {level} весь позади, зачёты тоже. Можно переходить на {upper}. "
            "Повторять и говорить можно и дальше.",
            reply_markup=level_up_keyboard(upper),
        )
        return
    await message.answer(
        f"Все уроки {level} позади. В «Повторении» можно перемешать старые вопросы — или просто нажмите «Поговорить»."
    )


async def show_review(message: Message, db: Database, user: dict, settings: Settings) -> None:
    await db.set_scold_waiting(user["telegram_id"], False)
    queued = await due_cards(db, user, 6)
    if queued:
        await message.answer("Давайте вернёмся к знакомым словам и фразам. Попробуйте вспомнить ответ самостоятельно, а я помогу с разбором.")
        await begin_quiz(message, db, user, "review", queued, None, settings)
        return
    level, done, _ = await course_state(db, user)
    passed = [lesson["id"] for lesson in LEVELS[level] if lesson["id"] in done]
    picked = cards.practice_mix(passed)
    if not picked:
        await message.answer("Сначала зайдите в «Сегодня» и пройдите тест. После этого будет что повторять.")
        return
    await message.answer("На сегодня всё повторено. Вот несколько вопросов из пройденных уроков, для разминки.")
    await begin_quiz(message, db, user, "practice", picked, None, settings)


def _weak_spots(rows: list[tuple[str, int]], level: str) -> list[tuple[str, int]]:
    stats: dict[str, list[int]] = {}
    for card_id, ok in rows:
        lesson_id = cards.lesson_of(card_id)
        if lesson_id is None or BY_ID[lesson_id]["level"] != level:
            continue
        stats.setdefault(lesson_id, []).append(ok)
    weak = []
    for lesson_id, marks in stats.items():
        if len(marks) < 3:
            continue
        percent = round(100 * sum(marks) / len(marks))
        if percent < 80:
            weak.append((percent, lesson_id))
    weak.sort()
    return [(BY_ID[lesson_id]["title_de"], percent) for percent, lesson_id in weak[:3]]


async def show_progress(message: Message, db: Database, user: dict, settings: Settings) -> None:
    level, done, exams = await course_state(db, user)
    in_level = len([lesson for lesson in LEVELS[level] if lesson["id"] in done])
    correct, attempts = await db.attempt_stats(user["telegram_id"])
    reviews = await db.review_count(user["telegram_id"])
    due = await db.review_count(user["telegram_id"], _today(user).isoformat())
    weak = _weak_spots(await db.attempt_rows(user["telegram_id"]), level)
    await message.answer(
        progress_text(user, in_level, correct, attempts, reviews, _today(user), due, len(exams), weak),
        reply_markup=progress_coach_keyboard() if settings.has_gemini else None,
    )


async def finish_quiz(message: Message, db: Database, user: dict, quiz: dict, settings: Settings) -> None:
    total = len(quiz["question_ids"])
    score = quiz["correct_count"]
    kind = quiz["kind"]
    then_lesson = quiz["then_lesson_id"]
    exam_week = quiz.get("exam_week")
    await db.set_last_missed(user["telegram_id"], quiz["missed"])
    fresh = await db.get_user(user["telegram_id"]) or user
    today = _today(fresh)
    streak, freeze = advance_streak(fresh["streak"], fresh["last_study_on"], today, fresh.get("freeze_used_on"))
    await db.mark_study(user["telegram_id"], today.isoformat(), streak, freeze)
    await db.set_scold_waiting(user["telegram_id"], False)
    need = pass_mark(total)
    passed = total > 0 and score >= need
    short_lesson = kind == "lesson" and then_lesson and BY_ID[then_lesson].get("parent_id")
    if total and kind == "lesson" and then_lesson:
        await db.save_lesson_result(user["telegram_id"], then_lesson, score, total, passed)
        if passed and short_lesson:
            last_card = cards.card(quiz["question_ids"][-1]) or {}
            recall = last_card.get("recall_id", f"s.{then_lesson}.1")
            await db.enqueue(user["telegram_id"], recall, today.isoformat())
    if total and kind == "exam" and exam_week:
        first_card = quiz["question_ids"][0]
        first_lesson = cards.lesson_of(first_card)
        level = BY_ID[first_lesson]["level"] if first_lesson else _level(fresh)
        await db.save_exam(user["telegram_id"], level, exam_week, score, total, passed)
        if passed and first_card.startswith("scene."):
            await db.enqueue(user["telegram_id"], f"scene.{level}.{exam_week}.3", today.isoformat())
    await db.clear_quiz(user["telegram_id"])
    if freeze and freeze != fresh.get("freeze_used_on"):
        await message.answer(
            f"Вчера был пропуск, но серия не сгорела: один такой день в неделю я прощаю. "
            f"Уже {ru_count(streak, 'день', 'дня', 'дней')} подряд."
        )
    if total == 0:
        return
    if kind == "lesson" and then_lesson:
        if passed and short_lesson:
            await message.answer(
                "Урок пройден. Завтра снова попробуем вспомнить фразу.",
                reply_markup=after_lesson_keyboard(then_lesson, True),
            )
            return
        if passed:
            tail = "Задания, в которых были ошибки, я добавила в «Повторение» — мы к ним ещё вернёмся." if score < total else "Вы справились со всеми заданиями без ошибок."
            await message.answer(
                f"Вы правильно ответили на {score} из {total}. Урок пройден, можно двигаться дальше.\n{tail}",
                reply_markup=after_lesson_keyboard(then_lesson, True),
            )
        else:
            await message.answer(
                f"Сейчас получилось {score} из {total}. Для прохождения нужно {need} из {total}.\n"
                "Предлагаю сначала разобрать трудные места, а затем повторить тест. Можно также перечитать урок.",
                reply_markup=after_lesson_keyboard(then_lesson, False),
            )
        return
    if kind == "exam" and exam_week:
        if passed:
            await message.answer(
                f"Зачёт недели {exam_week} сдан: {score} из {total}. Теперь можно переходить к следующей неделе.",
                reply_markup=after_exam_keyboard(exam_week, True, gemini_level=level if settings.has_gemini else ""),
            )
        else:
            await message.answer(
                f"Зачёт недели {exam_week}: {score} из {total}, а нужно {need}. "
                "Давайте ещё раз пройдём трудные места. После успешной повторной попытки откроется следующая неделя.",
                reply_markup=after_exam_keyboard(exam_week, False),
            )
        return
    if kind == "retry":
        if then_lesson:
            markup = InlineKeyboardMarkup(
                inline_keyboard=[[InlineKeyboardButton(text="Тест ещё раз", callback_data=f"quiz:{then_lesson}")]]
            )
        elif exam_week:
            markup = exam_keyboard(exam_week)
        else:
            markup = None
        await message.answer(f"Мы вернулись к ошибкам: сейчас получилось {score} из {total}. Когда будете готовы, пройдите тест целиком ещё раз.", reply_markup=markup)
        return
    await message.answer(f"Повторение закончено: верных ответов {score} из {total}. К тому, что пока не запомнилось, мы ещё вернёмся.")
    if kind == "warmup":
        await show_today(message, db, fresh, settings, warmup=False)


async def converse(
    message: Message,
    db: Database,
    settings: Settings,
    user: dict,
    text: str | None,
    audio: bytes | None,
) -> None:
    if not await ai_allowed(message, db, settings, user):
        return
    history = await db.recent_turns(user["telegram_id"])
    level, done, exams = await course_state(db, user)
    context = talk_context(level, done, exams, parse_goals(user.get("goals")))
    await message.bot.send_chat_action(message.chat.id, "record_voice")
    try:
        data = await Gemini(settings).talk(user["name"], history, text, audio, context)
    except GeminiError:
        log.exception("talk failed")
        await message.answer("Не получилось ответить. Скажите или напишите ещё раз, покороче.")
        return
    if not data["reply_de"]:
        await message.answer("Не разобрала. Скажите ещё раз, чуть медленнее.")
        return
    transcript = data["transcript"] or text or ""
    if transcript:
        await db.add_turn(user["telegram_id"], "user", transcript)
    await db.add_turn(user["telegram_id"], "tutor", data["reply_de"])
    saved = await save_correction(db, user, transcript, data["correction_de"], data["correction_ru"], "talk")
    markup = None
    if data["model_de"]:
        phrase_id = await db.add_phrase(
            user["telegram_id"], data["model_de"], data.get("model_ru") or data["model_de"], None, "talk"
        )
        markup = keep_keyboard(phrase_id)
    body = talk_text(data)
    if saved:
        body += "\n\nИсправление положила в «Повторение»."
    await message.answer(body, reply_markup=markup)
    spoken = spoken_reply(data)
    if not spoken:
        return
    try:
        voice = await synthesize(spoken[:500], "de", slow=False)
    except Exception:
        log.exception("reply audio failed")
        await message.answer("Ответ уже написан выше. Голос сейчас не собрался.")
        return
    await message.answer_voice(BufferedInputFile(voice, filename="reply.ogg"))


async def save_correction(
    db: Database, user: dict, transcript: str, correction_de: str, correction_ru: str, source: str
) -> bool:
    if not transcript or not correction_de:
        return False
    if cards.normalize(transcript) == cards.normalize(correction_de):
        return False
    prompt = f"Как бы вы исправили эту фразу?\n«{transcript[:200]}»"
    phrase_id = await db.add_phrase(user["telegram_id"], correction_de, correction_ru or correction_de, prompt, source)
    return await db.save_phrase(user["telegram_id"], phrase_id, _today(user).isoformat())


@router.message(CommandStart())
async def start(message: Message, db: Database, state: FSMContext) -> None:
    await state.clear()
    user = await db.get_user(message.from_user.id)
    if user:
        await message.answer(
            f"{user['name']}, с возвращением.",
            reply_markup=main_keyboard(bool(user["talk_active"])),
        )
        return
    await state.set_state(Stage.name)
    await message.answer("Я буду помогать вам с немецким: объяснять, давать задания и разбирать ответы. Как вас зовут?")


@router.message(Stage.name)
async def save_name(message: Message, db: Database, state: FSMContext) -> None:
    name = (message.text or "").strip()
    if not _NAME.fullmatch(name):
        await message.answer("Имя буквами, пожалуйста — от 2 до 40 знаков.")
        return
    user = await db.create_user(message.from_user.id, name)
    await state.clear()
    await message.answer(
        (
            f"{user['name']}, запомнила. Это только ваш прогресс, никому его не показываю.\n\n"
            "Начнём с A1. В каждом уроке я объясню тему на примерах, предложу полезные слова и дам задания для практики. "
            "Ошибки будем разбирать вместе, а знакомые фразы повторять с перерывами. В конце каждой недели разыграем короткую сценку и закрепим темы. "
            "Дальше есть A2 и B1.\n\n"
            "«Поговорить» — просто разговор по теме урока. «Сценки» — как в жизни: Bürgeramt, врач, квартира. "
            "«Разговорник» — напишите по-русски, что хотите сказать, и я дам немецкую фразу.\n\n"
            "«Ругань» — если забросите урок, пришлю голосовые по-немецки и по-русски. На них можно ответить.\n\n"
            "Если немецкий уже немного знаете, в «Настройках» можно начать не с первой недели.\n\n"
            "Когда будете готовы — «Сегодня»."
        ),
        reply_markup=main_keyboard(False),
    )
    await message.answer(
        "Зачем вам немецкий? Отметьте одно или несколько — подберу темы разговоров и фразы дня.",
        reply_markup=goals_keyboard([], GOALS),
    )


@router.message(Stage.custom_time)
async def save_custom_time(message: Message, db: Database, state: FSMContext) -> None:
    text = (message.text or "").strip()
    if not _TIME.fullmatch(text):
        await message.answer("Напишите время, например 09:30.")
        return
    await db.set_reminder(message.from_user.id, text)
    await state.clear()
    user = await db.get_user(message.from_user.id)
    if user:
        await _skip_today_if_past(db, user, text)
    talking = bool(user["talk_active"]) if user else False
    await message.answer(f"Хорошо, буду писать в {text}.", reply_markup=main_keyboard(talking))


@router.message(Stage.scold_time)
async def save_scold_time(message: Message, db: Database, state: FSMContext) -> None:
    text = (message.text or "").strip()
    if text in _MENU:
        await state.clear()
        await message.answer("Время ругани не записала. Нажмите кнопку ещё раз.")
        return
    if not _TIME.fullmatch(text):
        await message.answer("Напишите время, например 21:15.")
        return
    await db.set_scold_time(message.from_user.id, text)
    await state.clear()
    user = await db.get_user(message.from_user.id)
    talking = bool(user["talk_active"]) if user else False
    await message.answer(f"Хорошо, поругаю в {text}.", reply_markup=main_keyboard(talking))


@router.message(text_or_command("today", BTN_TODAY))
async def today_cmd(message: Message, db: Database, settings: Settings, state: FSMContext) -> None:
    user = await _require_user(message, db)
    if user:
        await state.clear()
        async with _lock(user["telegram_id"]):
            await show_today(message, db, user, settings)


@router.message(text_or_command("review", BTN_REVIEW))
async def review_cmd(message: Message, db: Database, settings: Settings) -> None:
    user = await _require_user(message, db)
    if user:
        await show_review(message, db, user, settings)


@router.message(text_or_command("progress", BTN_PROGRESS))
async def progress_cmd(message: Message, db: Database, settings: Settings) -> None:
    user = await _require_user(message, db)
    if user:
        await show_progress(message, db, user, settings)


@router.callback_query(F.data == "ai:progress")
async def progress_coach_cb(callback: CallbackQuery, db: Database, settings: Settings) -> None:
    await callback.answer()
    user = await db.get_user(callback.from_user.id)
    if callback.message is None or user is None:
        return
    if not await ai_allowed(callback.message, db, settings, user):
        return
    level, done, exams = await course_state(db, user)
    since = (datetime.now(timezone.utc) - timedelta(days=7)).replace(microsecond=0).isoformat()
    correct, total = await db.attempt_stats(user["telegram_id"], since)
    lesson_ids = dict.fromkeys(cards.lesson_of(cid) for cid in await db.top_mistakes(user["telegram_id"], since, 8))
    topics = [
        {"title": BY_ID[lid]["title_ru"], "rule": BY_ID[lid]["grammar_ru"]}
        for lid in [item for item in lesson_ids if item and BY_ID[item]["level"] == level][:4]
    ]
    step = next_step(level, done, exams)
    facts = {
        "level": level, "correct_in_7_days": correct, "answers_in_7_days": total,
        "due": await db.review_count(user["telegram_id"], _today(user).isoformat()),
        "recent_error_topics": topics,
        "next_lesson": BY_ID[str(step[1])]["title_ru"] if step and step[0] == "lesson" else None,
    }
    try:
        advice = await Gemini(settings).study_advice(facts)
    except GeminiError:
        await callback.message.answer("План сейчас не загрузился. Можно продолжить по кнопке «Сегодня».")
        return
    await callback.message.answer(advice)


@router.message(text_or_command("talk", BTN_TALK))
async def talk_cmd(message: Message, db: Database) -> None:
    user = await _require_user(message, db)
    if user is None:
        return
    await db.clear_quiz(user["telegram_id"])
    await db.set_talk(user["telegram_id"], True)
    await db.set_scold_waiting(user["telegram_id"], False)
    await message.answer(
        "Давайте поговорим. Напишите или запишите голосовое: можно начать с одной немецкой фразы. Если не хватает слов, добавьте по-русски — помогу выразить мысль и дам перевод.\n"
        "Когда захотите остановиться — «Закончить разговор».",
        reply_markup=main_keyboard(True),
    )


@router.message(F.text == BTN_STOP)
async def stop_talk(message: Message, db: Database) -> None:
    user = await _require_user(message, db)
    if user is None:
        return
    await db.set_talk(user["telegram_id"], False)
    await message.answer("Хорошо, на этом остановимся. К уроку можно вернуться в любой момент.", reply_markup=main_keyboard(False))


@router.message(text_or_command("remind", BTN_REMIND))
async def remind_cmd(message: Message, db: Database) -> None:
    user = await _require_user(message, db)
    if user is None:
        return
    current = user["reminder_time"] or "выключено"
    zone = TZ_LABELS.get(user["timezone"], user["timezone"])
    await message.answer(
        f"Сейчас напоминание {current}, часы {zone}.\n"
        "Когда вам удобно? Пока бот запущен, напишу сама.",
        reply_markup=remind_keyboard(),
    )


@router.message(text_or_command("scold", BTN_SCOLD))
async def scold_cmd(message: Message, db: Database) -> None:
    user = await _require_user(message, db)
    if user is None:
        return
    await message.answer(scold_settings_text(user), reply_markup=scold_keyboard(user))


def _reply_id(message: Message) -> int | None:
    reply = message.reply_to_message
    if reply is None:
        return None
    return reply.message_id


async def _read_voice(message: Message) -> bytes | None:
    if message.voice is None:
        return None
    if message.voice.duration and message.voice.duration > 60:
        await message.answer("Давайте попробуем запись до минуты: так я смогу внимательнее разобрать вашу фразу.")
        return None
    buffer = BytesIO()
    file = await message.bot.get_file(message.voice.file_id)
    if not file.file_path:
        await message.answer("Не получилось скачать голосовое. Пришлите ещё раз.")
        return None
    await message.bot.download_file(file.file_path, buffer)
    audio = buffer.getvalue()
    if len(audio) > 2_000_000:
        await message.answer("Попробуйте разделить рассказ на несколько коротких сообщений. Начнём с первой мысли.")
        return None
    return audio


async def coach_turn(
    message: Message, db: Database, settings: Settings, state: FSMContext, user: dict, lesson: dict,
    text: str = "", audio: bytes | None = None,
) -> None:
    if not await ai_allowed(message, db, settings, user):
        return
    data = await state.get_data()
    history = data.get("coach_history", []) if data.get("coach_lesson") == lesson["id"] else []
    try:
        result = await Gemini(settings).coach(lesson, history, text, audio)
    except GeminiError:
        await message.answer("Разбор сейчас не загрузился. Можно вернуться к уроку.", reply_markup=coach_keyboard(lesson["id"]))
        return
    body = result["reply_ru"]
    if result["example_de"]:
        body += f"\n\n{de_block(result['example_de'])}\n{result['example_ru']}"
    history.append({"question": text[:500] or result["question"], "reply": body})
    await state.set_state(Stage.lesson_coach)
    await state.update_data(coach_lesson=lesson["id"], coach_history=history[-6:])
    await message.answer(body + "\n\nМожно задать вопрос текстом или голосом.", reply_markup=coach_keyboard(lesson["id"]))


@router.callback_query(F.data.startswith("coach:"))
async def coach_cb(callback: CallbackQuery, db: Database, settings: Settings, state: FSMContext) -> None:
    await callback.answer()
    user = await db.get_user(callback.from_user.id)
    lesson = BY_ID.get((callback.data or "").partition(":")[2])
    if callback.message is not None and user and lesson and lesson.get("parent_id"):
        async with _lock(user["telegram_id"]):
            await coach_turn(callback.message, db, settings, state, user, lesson)


@router.message(Stage.lesson_coach, F.voice | (F.text & ~F.text.startswith("/") & ~F.text.in_(MENU_ALL)))
async def coach_message(message: Message, db: Database, settings: Settings, state: FSMContext) -> None:
    user = await _require_user(message, db)
    data = await state.get_data()
    lesson = BY_ID.get(data.get("coach_lesson", ""))
    if not user or not lesson:
        await state.clear()
        return
    audio = await _read_voice(message) if message.voice else None
    if message.voice and audio is None:
        return
    async with _lock(user["telegram_id"]):
        await coach_turn(message, db, settings, state, user, lesson, message.text or "", audio)


async def _answer_scold(message: Message, db: Database, settings: Settings, user: dict, text: str | None, audio: bytes | None) -> None:
    async with _lock(user["telegram_id"]):
        fresh = await db.get_user(user["telegram_id"])
        if fresh is None:
            return
        await answer_scold(message.bot, db, settings, fresh, text, audio, _today(fresh).isoformat())


@router.message(F.voice)
async def on_voice(message: Message, db: Database, settings: Settings) -> None:
    user = await _require_user(message, db)
    if user is None or message.voice is None:
        return
    explicit = replies_to_scold(user, _reply_id(message))
    quiz = await db.get_quiz(user["telegram_id"])
    if explicit or (user["scold_waiting"] and not user["talk_active"] and quiz is None):
        audio = await _read_voice(message)
        if audio is None:
            return
        await _answer_scold(message, db, settings, user, message.caption, audio)
        return
    if quiz is not None:
        async with _lock(user["telegram_id"]):
            quiz, found = await current_card(db, user)
            if quiz is None or found is None or not found.get("spoken"):
                await message.answer("В этом задании выберите вариант или напишите ответ по условию.")
                return
            if not settings.has_gemini:
                await message.answer("Сейчас можно ответить текстом.")
                return
            audio = await _read_voice(message)
            if audio is None:
                return
            await check_reply(message, db, user, settings, quiz, found, audio=audio)
        return
    if not user["talk_active"]:
        await db.set_talk(user["telegram_id"], True)
        await message.answer("Я слушаю. Начните с того, что хотите рассказать, а я помогу подобрать слова.", reply_markup=main_keyboard(True))
    audio = await _read_voice(message)
    if audio is None:
        return
    async with _lock(user["telegram_id"]):
        await converse(message, db, settings, user, None, audio)


@router.message(F.text)
async def fallback(message: Message, db: Database, settings: Settings) -> None:
    user = await db.get_user(message.from_user.id)
    if user is None:
        await message.answer("Напишите /start — спрошу, как вас зовут.")
        return
    explicit = replies_to_scold(user, _reply_id(message))
    if explicit:
        await _answer_scold(message, db, settings, user, message.text, None)
        return
    quiz = await db.get_quiz(user["telegram_id"])
    if quiz is not None:
        async with _lock(user["telegram_id"]):
            quiz, found = await current_card(db, user)
            if quiz is None:
                pass
            elif found is not None and found["kind"] in ("type", "dictation"):
                given = (message.text or "").strip()
                await check_reply(message, db, user, settings, quiz, found, given)
                return
            elif found is not None and found["kind"] == "order":
                await message.answer("Соберите фразу кнопками со словами под вопросом.")
                return
            else:
                await message.answer("Сейчас тест. Нажмите один из вариантов под вопросом.")
                return
    if user["scold_waiting"] and not user["talk_active"]:
        await _answer_scold(message, db, settings, user, message.text, None)
        return
    if user["talk_active"]:
        async with _lock(user["telegram_id"]):
            await converse(message, db, settings, user, message.text, None)
        return
    await message.answer(
        "Не поняла. Внизу кнопки: Сегодня, Повторение, Поговорить, Сценки, Уроки, "
        "Прогресс, Разговорник, Настройки, Напоминание и Ругань."
    )


@router.callback_query(F.data.in_({"today", "next"}))
async def today_cb(callback: CallbackQuery, db: Database, settings: Settings, state: FSMContext) -> None:
    if callback.message is None:
        await callback.answer()
        return
    user = await db.get_user(callback.from_user.id)
    if user is None:
        await callback.answer("Сначала напишите /start", show_alert=True)
        return
    await callback.answer()
    await state.clear()
    warmup = callback.data == "today" or user["last_study_on"] != _today(user).isoformat()
    async with _lock(user["telegram_id"]):
        await show_today(callback.message, db, user, settings, warmup=warmup)


@router.callback_query(F.data == "warm")
async def warm_cb(callback: CallbackQuery, db: Database, settings: Settings) -> None:
    if callback.message is None:
        await callback.answer()
        return
    user = await db.get_user(callback.from_user.id)
    if user is None:
        await callback.answer("Сначала напишите /start", show_alert=True)
        return
    level, done, exams = await course_state(db, user)
    step = next_step(level, done, exams)
    upcoming = str(step[1]) if step and step[0] == "lesson" else None
    reviews = await due_cards(db, user, 3)
    await callback.answer()
    if not reviews:
        await callback.message.answer("На сегодня повторять уже нечего.")
        return
    await begin_quiz(callback.message, db, user, "warmup", reviews, upcoming, settings)


@router.callback_query(F.data.startswith("details:"))
async def details_cb(callback: CallbackQuery, db: Database) -> None:
    lesson = BY_ID.get((callback.data or "").partition(":")[2])
    await callback.answer()
    if callback.message is not None and lesson is not None and not lesson.get("parent_id"):
        if await db.get_user(callback.from_user.id) is not None:
            await callback.message.answer(
                lesson_text(lesson, details=True), reply_markup=lesson_keyboard(lesson["id"], details=True)
            )


@router.callback_query(F.data.startswith("path:"))
async def change_encounter_cb(callback: CallbackQuery, db: Database, settings: Settings) -> None:
    user = await db.get_user(callback.from_user.id)
    if not user or callback.message is None:
        await callback.answer()
        return
    async with _lock(user["telegram_id"]):
        quiz, found = await current_card(db, user, (callback.data or "").partition(":")[2])
        if not found or quiz["kind"] != "lesson" or found["lesson_id"] not in ALTERNATIVES or not found["id"].startswith("play."):
            await callback.answer("Эта развилка уже пройдена")
            return
        await callback.answer()
        quiz["question_ids"][quiz["q_index"]] = f"alt.{found['lesson_id']}"
        await _store_quiz(db, user, quiz)
        await send_question(callback.message, db, user, quiz, settings)


@router.callback_query(F.data.startswith("hint:"))
async def encounter_hint_cb(callback: CallbackQuery, db: Database) -> None:
    user = await db.get_user(callback.from_user.id)
    if callback.message is None or user is None:
        await callback.answer()
        return
    quiz, found = await current_card(db, user, (callback.data or "").partition(":")[2])
    if not found or not found.get("reply") or quiz["kind"] == "exam":
        await callback.answer("Эта сцена уже закончилась")
        return
    await callback.answer()
    lesson = BY_ID[found["lesson_id"]]
    await callback.message.answer(
        f"{found['rule']}\n\nМожно сказать так:\n{de_block(found['de'])}\n{found['ru']}",
        reply_markup=InlineKeyboardMarkup(inline_keyboard=[[
            InlineKeyboardButton(text="Послушать образец", callback_data=f"model:{found['id']}"),
            InlineKeyboardButton(text="Разбор темы", callback_data=f"details:{lesson['parent_id']}"),
        ]]),
    )


@router.callback_query(F.data.startswith("audio:") | F.data.startswith("hear:") | F.data.startswith("model:"))
async def course_audio_cb(callback: CallbackQuery, db: Database) -> None:
    action, _, target = (callback.data or "").partition(":")
    if callback.message is None or await db.get_user(callback.from_user.id) is None:
        await callback.answer()
        return
    await callback.answer()
    try:
        if action == "audio" and target in BY_ID:
            audio = await lesson_audio(target)
        elif action in ("hear", "model") and (card := cards.card(target)) and card.get("listen"):
            line = card["de"] if action == "model" else card["listen"]
            audio = await synthesize(line, "de", slow=True)
        else:
            return
    except Exception:
        log.exception("course audio failed")
        await callback.message.answer("Запись сейчас не загрузилась. Фраза есть в тексте.")
        return
    await callback.message.answer_voice(BufferedInputFile(audio, filename="german.ogg"))


@router.callback_query(F.data.startswith("open:"))
async def open_cb(callback: CallbackQuery, db: Database, settings: Settings, state: FSMContext) -> None:
    if callback.message is None or callback.data is None:
        await callback.answer()
        return
    lesson_id = callback.data.split(":", 1)[1]
    if lesson_id not in BY_ID:
        await callback.answer("Такого урока нет", show_alert=True)
        return
    user = await db.get_user(callback.from_user.id)
    if user is None:
        await callback.answer("Сначала напишите /start", show_alert=True)
        return
    await callback.answer()
    if await state.get_state() == Stage.lesson_coach.state:
        await state.clear()
    await db.set_scold_waiting(user["telegram_id"], False)
    await send_lesson(callback.message, lesson_id, settings)


@router.callback_query(F.data.startswith("quiz:"))
async def quiz_start_cb(
    callback: CallbackQuery, db: Database, settings: Settings, state: FSMContext | None = None,
) -> None:
    if callback.message is None or callback.data is None:
        await callback.answer()
        return
    lesson_id = callback.data.split(":", 1)[1]
    if lesson_id not in BY_ID:
        await callback.answer("Такого урока нет", show_alert=True)
        return
    user = await db.get_user(callback.from_user.id)
    if user is None:
        await callback.answer("Сначала напишите /start", show_alert=True)
        return
    await callback.answer()
    if state is not None:
        await state.clear()
    async with _lock(user["telegram_id"]):
        active = await db.get_quiz(user["telegram_id"])
        if active and active["kind"] == "lesson" and active["then_lesson_id"] == lesson_id:
            await send_question(callback.message, db, user, active, settings)
            return
        ids = cards.lesson_quiz(lesson_id)
        if not BY_ID[lesson_id].get("parent_id"):
            need = pass_mark(len(ids))
            await callback.message.answer(f"Для прохождения нужно хотя бы {need} верных ответов из {len(ids)}.")
        await begin_quiz(callback.message, db, user, "lesson", ids, lesson_id, settings)


@router.callback_query(F.data.startswith("dict:"))
async def dictation_cb(callback: CallbackQuery, db: Database, settings: Settings) -> None:
    if callback.message is None or callback.data is None:
        await callback.answer()
        return
    lesson_id = callback.data.split(":", 1)[1]
    if lesson_id not in BY_ID:
        await callback.answer("Такого урока нет", show_alert=True)
        return
    user = await db.get_user(callback.from_user.id)
    if user is None:
        await callback.answer("Сначала напишите /start", show_alert=True)
        return
    await callback.answer()
    await callback.message.answer("Послушайте фразы из урока и напишите, что услышали. Можно включить запись медленнее.")
    await begin_quiz(callback.message, db, user, "practice", cards.of_kind(lesson_id, "d"), None, settings)


@router.callback_query(F.data.startswith("exam:"))
async def exam_cb(callback: CallbackQuery, db: Database, settings: Settings) -> None:
    if callback.message is None or callback.data is None:
        await callback.answer()
        return
    user = await db.get_user(callback.from_user.id)
    if user is None:
        await callback.answer("Сначала напишите /start", show_alert=True)
        return
    raw = callback.data.split(":", 1)[1]
    level = _level(user)
    if not raw.isdigit() or int(raw) not in WEEKS[level]:
        await callback.answer("Такой недели нет", show_alert=True)
        return
    week = int(raw)
    done = await db.done_lesson_ids(user["telegram_id"])
    if not all(lesson_id in done for lesson_id in WEEKS[level][week]):
        await callback.answer("Сначала закончите уроки этой недели", show_alert=True)
        return
    await callback.answer()
    async with _lock(user["telegram_id"]):
        active = await db.get_quiz(user["telegram_id"])
        if active and active["kind"] == "exam" and active["exam_week"] == week:
            await send_question(callback.message, db, user, active, settings)
            return
        ids = cards.exam_quiz(WEEKS[level][week])
        title = SCENES[level][week - 1][0]
        await callback.message.answer(
            f"Сценка «{title}» и зачёт. Для перехода дальше нужно {pass_mark(len(ids))} верных ответов из {len(ids)}."
        )
        await begin_quiz(callback.message, db, user, "exam", ids, None, settings, exam_week=week)


@router.callback_query(F.data.startswith("retry:"))
async def retry_cb(callback: CallbackQuery, db: Database, settings: Settings) -> None:
    if callback.message is None or callback.data is None:
        await callback.answer()
        return
    user = await db.get_user(callback.from_user.id)
    if user is None:
        await callback.answer("Сначала напишите /start", show_alert=True)
        return
    target = callback.data.split(":", 1)[1]
    try:
        missed = json.loads(user.get("last_missed") or "[]")
    except json.JSONDecodeError:
        missed = []
    missed = list(dict.fromkeys(cid for cid in missed if isinstance(cid, str)))
    await callback.answer()
    if not missed:
        await callback.message.answer("В этой попытке ошибок не было. Если хотите закрепить тему, можно пройти тест ещё раз.")
        return
    if target.startswith("w") and target[1:].isdigit():
        await begin_quiz(callback.message, db, user, "retry", missed, None, settings, exam_week=int(target[1:]))
    elif target in BY_ID:
        await begin_quiz(callback.message, db, user, "retry", missed, target, settings)


@router.callback_query(F.data.startswith("qz:"))
async def answer_cb(callback: CallbackQuery, db: Database, settings: Settings) -> None:
    if callback.message is None or callback.data is None:
        await callback.answer()
        return
    parts = callback.data.split(":")
    if len(parts) != 3:
        await callback.answer()
        return
    _, card_id, raw_index = parts
    user = await db.get_user(callback.from_user.id)
    if user is None:
        await callback.answer("Сначала напишите /start", show_alert=True)
        return
    async with _lock(user["telegram_id"]):
        quiz, found = await current_card(db, user, card_id)
        if quiz is None or found is None:
            await callback.answer("На этот вопрос уже ответили", show_alert=True)
            return
        edit = callback.message if found["kind"] in ("choice", "order") else None
        if raw_index == "x" and found.get("reply") and quiz["kind"] == "lesson":
            await callback.answer()
            await db.record_answer(user["telegram_id"], card_id, False, _today(user).isoformat())
            await db.clear_quiz(user["telegram_id"])
            await callback.message.answer(f"Вернёмся к сцене в «Сегодня». Вариант ответа:\n{de_block(found['de'])}")
            return
        if raw_index == "x":
            await callback.answer("Запомним")
            await grade(callback.message, db, user, settings, quiz, found, False, idk_result(found), edit)
            return
        if found["kind"] != "choice" or not raw_index.isdigit():
            await callback.answer()
            return
        index = int(raw_index)
        if index >= len(found["options"]):
            await callback.answer("Такого варианта нет", show_alert=True)
            return
        correct = index == found["answer"]
        await callback.answer("Верно" if correct else "Посмотрим объяснение")
        markup = None
        if not correct and settings.has_gemini:
            markup = explain_keyboard(card_id, index)
        await grade(callback.message, db, user, settings, quiz, found, correct, result_text(correct, found), edit, markup)


@router.callback_query(F.data.startswith("ow:") | F.data.startswith("ou:"))
async def order_cb(callback: CallbackQuery, db: Database, settings: Settings) -> None:
    if callback.message is None or callback.data is None:
        await callback.answer()
        return
    parts = callback.data.split(":")
    card_id = parts[1] if len(parts) > 1 else ""
    user = await db.get_user(callback.from_user.id)
    if user is None:
        await callback.answer("Сначала напишите /start", show_alert=True)
        return
    async with _lock(user["telegram_id"]):
        quiz, found = await current_card(db, user, card_id)
        if quiz is None or found is None or found["kind"] != "order":
            await callback.answer("На этот вопрос уже ответили", show_alert=True)
            return
        picked = list(quiz["picked"])
        if parts[0] == "ou":
            if picked:
                picked.pop()
        elif len(parts) == 3 and parts[2].isdigit():
            index = int(parts[2])
            if index < len(found["shuffled"]) and index not in picked:
                picked.append(index)
        quiz["picked"] = picked
        if len(picked) == len(found["shuffled"]):
            correct = cards.grade_order(found, picked)
            await callback.answer("Верно" if correct else "Посмотрим объяснение")
            feedback = order_result(correct, found, picked)
            await grade(callback.message, db, user, settings, quiz, found, correct, feedback, callback.message)
            return
        await _store_quiz(db, user, quiz)
        await callback.answer()
        position = quiz["q_index"] + 1
        try:
            await callback.message.edit_text(
                order_text(position, len(quiz["question_ids"]), found, picked),
                reply_markup=order_keyboard(found, picked),
            )
        except TelegramBadRequest:
            pass


@router.callback_query(F.data.startswith("dre:"))
async def dictation_replay_cb(callback: CallbackQuery, db: Database, settings: Settings) -> None:
    if callback.message is None or callback.data is None:
        await callback.answer()
        return
    found = cards.card(callback.data.split(":", 1)[1])
    if found is None or found["kind"] != "dictation":
        await callback.answer()
        return
    await callback.answer()
    try:
        audio = await card_audio(found, True)
    except Exception:
        log.exception("dictation replay failed")
        await callback.message.answer("Голос сейчас не собрался. Попробуйте ответить по первой записи.")
        return
    await callback.message.answer_voice(BufferedInputFile(audio, filename="slow.ogg"), caption="Медленно")


@router.callback_query(F.data.startswith("ex:"))
async def explain_cb(callback: CallbackQuery, settings: Settings, db: Database) -> None:
    if callback.data is None:
        await callback.answer()
        return
    if not settings.has_gemini:
        await callback.answer("Чтобы объяснить подробнее, нужен ключ Gemini", show_alert=True)
        return
    parts = callback.data.split(":")
    if len(parts) != 3 or not parts[2].isdigit():
        await callback.answer()
        return
    _, question_id, raw_index = parts
    question = cards.card(question_id)
    if question is None or question["kind"] != "choice":
        await callback.answer("Этого вопроса в курсе уже нет", show_alert=True)
        return
    index = int(raw_index)
    chosen = question["options"][index] if 0 <= index < len(question["options"]) else "—"
    correct = question["options"][question["answer"]]
    await callback.answer()
    if callback.message is None:
        return
    user = await db.get_user(callback.from_user.id)
    if user is None or not await ai_allowed(callback.message, db, settings, user):
        return
    try:
        text = await Gemini(settings).explain(question["prompt"], chosen, correct, question["why_ru"])
    except GeminiError:
        log.exception("explain failed")
        await callback.message.answer("Сейчас не удалось подготовить дополнительный разбор. Выше есть объяснение ответа; можно также вернуться к правилу в уроке.")
        return
    await callback.message.answer(text)


@router.callback_query(F.data.startswith("rm:"))
async def remind_set_cb(callback: CallbackQuery, db: Database, state: FSMContext) -> None:
    if callback.data is None:
        await callback.answer()
        return
    user = await db.get_user(callback.from_user.id)
    if user is None:
        await callback.answer("Сначала напишите /start", show_alert=True)
        return
    value = callback.data.split(":", 1)[1]
    if value == "custom":
        await state.set_state(Stage.custom_time)
        await callback.answer()
        if callback.message is not None:
            await callback.message.answer("Напишите время, например 09:30.")
        return
    if value == "off":
        await db.set_reminder(user["telegram_id"], None)
        await callback.answer("Хорошо, больше не буду писать")
        return
    await db.set_reminder(user["telegram_id"], value)
    await _skip_today_if_past(db, user, value)
    await callback.answer(f"Напишу в {value}")


async def _skip_today_if_past(db: Database, user: dict, value: str) -> None:
    try:
        now = datetime.now(ZoneInfo(user["timezone"]))
    except Exception:
        return
    if now.strftime("%H:%M") > value:
        await db.mark_reminded(user["telegram_id"], now.date().isoformat())


@router.callback_query(F.data.startswith("tz:"))
async def timezone_cb(callback: CallbackQuery, db: Database) -> None:
    if callback.data is None:
        await callback.answer()
        return
    user = await db.get_user(callback.from_user.id)
    if user is None:
        await callback.answer("Сначала напишите /start", show_alert=True)
        return
    zone = callback.data.split(":", 1)[1]
    if zone not in TZ_LABELS:
        await callback.answer("Такого часового пояса нет", show_alert=True)
        return
    await db.set_timezone(user["telegram_id"], zone)
    await callback.answer(TZ_LABELS[zone])


async def _refresh_scold(callback: CallbackQuery, user: dict, note: str) -> None:
    await callback.answer(note)
    if callback.message is None:
        return
    try:
        await callback.message.edit_text(scold_settings_text(user), reply_markup=scold_keyboard(user))
    except TelegramBadRequest:
        await callback.message.answer(scold_settings_text(user), reply_markup=scold_keyboard(user))


@router.callback_query(F.data.startswith("sc:"))
async def scold_toggle_cb(callback: CallbackQuery, db: Database) -> None:
    if callback.data is None:
        await callback.answer()
        return
    user = await db.get_user(callback.from_user.id)
    if user is None:
        await callback.answer("Сначала напишите /start", show_alert=True)
        return
    enabled = callback.data.split(":", 1)[1] == "on"
    await db.set_scold_enabled(user["telegram_id"], enabled)
    fresh = await db.get_user(user["telegram_id"])
    if fresh is None:
        await callback.answer()
        return
    await _refresh_scold(callback, fresh, "Хорошо, буду ругать" if enabled else "Хорошо, ругать не буду")


@router.callback_query(F.data.startswith("scdays:"))
async def scold_days_cb(callback: CallbackQuery, db: Database) -> None:
    if callback.data is None:
        await callback.answer()
        return
    user = await db.get_user(callback.from_user.id)
    if user is None:
        await callback.answer("Сначала напишите /start", show_alert=True)
        return
    raw = callback.data.split(":", 1)[1]
    if raw not in {"1", "2", "3"}:
        await callback.answer("Такого срока нет", show_alert=True)
        return
    await db.set_scold_days(user["telegram_id"], int(raw))
    fresh = await db.get_user(user["telegram_id"])
    if fresh is None:
        await callback.answer()
        return
    notes = {"1": "Поругаю, если день без урока", "2": "Поругаю через два дня", "3": "Поругаю через три дня"}
    await _refresh_scold(callback, fresh, notes[raw])


@router.callback_query(F.data.startswith("sctime:"))
async def scold_time_cb(callback: CallbackQuery, db: Database, state: FSMContext) -> None:
    if callback.data is None:
        await callback.answer()
        return
    user = await db.get_user(callback.from_user.id)
    if user is None:
        await callback.answer("Сначала напишите /start", show_alert=True)
        return
    value = callback.data.split(":", 1)[1]
    if value == "custom":
        await state.set_state(Stage.scold_time)
        await callback.answer()
        if callback.message is not None:
            await callback.message.answer("Напишите, во сколько ругать. Например, 21:15.")
        return
    if value not in _SCOLD_PRESETS:
        await callback.answer("Такого времени нет", show_alert=True)
        return
    await db.set_scold_time(user["telegram_id"], value)
    fresh = await db.get_user(user["telegram_id"])
    if fresh is None:
        await callback.answer()
        return
    await _refresh_scold(callback, fresh, f"Поругаю в {value}")


@router.callback_query(F.data.startswith("sctone:"))
async def scold_tone_cb(callback: CallbackQuery, db: Database) -> None:
    if callback.data is None:
        await callback.answer()
        return
    user = await db.get_user(callback.from_user.id)
    if user is None:
        await callback.answer("Сначала напишите /start", show_alert=True)
        return
    tone = callback.data.split(":", 1)[1]
    if tone not in SCOLD_TONES:
        await callback.answer("Такого тона нет", show_alert=True)
        return
    await db.set_scold_tone(user["telegram_id"], tone)
    fresh = await db.get_user(user["telegram_id"])
    if fresh is None:
        await callback.answer()
        return
    await _refresh_scold(callback, fresh, "Тон поменяла")


@router.error()
async def on_error(event: ErrorEvent) -> None:
    log.exception("handler failed", exc_info=event.exception)
    message = event.update.message
    if message is None and event.update.callback_query is not None:
        message = event.update.callback_query.message
    if message is None:
        return
    try:
        await message.answer("Что-то пошло не так. Нажмите «Сегодня» ещё раз.")
    except Exception:
        log.exception("failed to notify user")
