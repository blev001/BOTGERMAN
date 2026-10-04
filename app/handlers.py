from __future__ import annotations

import asyncio
import logging
import random
import re
from datetime import datetime
from io import BytesIO
from zoneinfo import ZoneInfo

from aiogram import F, Router
from aiogram.exceptions import TelegramBadRequest
from aiogram.filters import CommandStart
from aiogram.fsm.context import FSMContext
from aiogram.fsm.state import State, StatesGroup
from aiogram.types import BufferedInputFile, CallbackQuery, ErrorEvent, Message

from app.config import Settings
from app.course import BY_ID, LESSONS, QUESTIONS, next_lesson_id, questions_for
from app.db import Database
from app.gemini import Gemini, GeminiError
from app.keyboards import (
    choice_keyboard,
    explain_keyboard,
    lesson_keyboard,
    main_keyboard,
    quiz_keyboard,
    remind_keyboard,
)
from app.progress import next_streak
from app.render import (
    BTN_PROGRESS,
    BTN_REMIND,
    BTN_REVIEW,
    BTN_STOP,
    BTN_TALK,
    BTN_TODAY,
    MISSING_KEY,
    TZ_LABELS,
    lesson_text,
    progress_text,
    question_text,
    result_text,
    spoken_reply,
    talk_text,
)
from app.speech import lesson_audio, synthesize

log = logging.getLogger(__name__)
router = Router()
_locks: dict[int, asyncio.Lock] = {}
_NAME = re.compile(r"[A-Za-zÄÖÜäöüßА-Яа-яЁё][A-Za-zÄÖÜäöüßА-Яа-яЁё \-']{1,39}")
_TIME = re.compile(r"([01]\d|2[0-3]):[0-5]\d")


class Stage(StatesGroup):
    name = State()
    custom_time = State()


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
        await message.answer("Сначала нажмите /start и напишите, как к вам обращаться.")
    return user


async def send_lesson(message: Message, lesson_id: str, settings: Settings) -> None:
    lesson = BY_ID[lesson_id]
    await message.answer(lesson_text(lesson))
    await message.bot.send_chat_action(message.chat.id, "record_voice")
    try:
        german = await lesson_audio(lesson_id, "de", settings.audio_dir)
        russian = await lesson_audio(lesson_id, "ru", settings.audio_dir)
    except Exception:
        log.exception("lesson audio failed")
        await message.answer(
            "Текст урока выше. Озвучку сейчас собрать не удалось, тест можно начать сразу.",
            reply_markup=lesson_keyboard(lesson_id),
        )
        return
    await message.answer_voice(BufferedInputFile(german, filename="de.ogg"), caption="Немецкий")
    await message.answer_voice(
        BufferedInputFile(russian, filename="ru.ogg"),
        caption="По-русски",
        reply_markup=lesson_keyboard(lesson_id),
    )


async def begin_quiz(
    message: Message,
    db: Database,
    user: dict,
    kind: str,
    question_ids: list[str],
    then_lesson_id: str | None,
) -> None:
    ids = [qid for qid in question_ids if qid in QUESTIONS]
    if not ids:
        await message.answer("Для этого шага пока нет вопросов.")
        return
    await db.save_quiz(user["telegram_id"], kind, then_lesson_id, ids, 0, 0)
    quiz = await db.get_quiz(user["telegram_id"])
    if quiz is not None:
        await send_question(message, quiz)


async def send_question(message: Message, quiz: dict) -> None:
    question_id = quiz["question_ids"][quiz["q_index"]]
    question = QUESTIONS[question_id]
    await message.answer(
        question_text(quiz["q_index"] + 1, len(quiz["question_ids"]), question["prompt"]),
        reply_markup=quiz_keyboard(question),
    )


async def show_today(message: Message, db: Database, user: dict, settings: Settings) -> None:
    done = await db.done_lesson_ids(user["telegram_id"])
    upcoming = next_lesson_id(done)
    reviews = [qid for qid in await db.review_ids(user["telegram_id"], 3) if qid in QUESTIONS]
    if upcoming and reviews:
        await message.answer(
            "Есть ошибки с прошлых тестов. Можно повторить три вопроса или сразу открыть урок.",
            reply_markup=choice_keyboard(True, upcoming),
        )
        return
    if upcoming:
        await send_lesson(message, upcoming, settings)
        return
    if reviews:
        await message.answer("Новых уроков больше нет. Повторяем ошибки.")
        await begin_quiz(message, db, user, "review", reviews, None)
        return
    await message.answer(
        "Все 36 уроков пройдены. Нажмите «Повторение», чтобы перемешать старые вопросы, или «Поговорить»."
    )


async def show_review(message: Message, db: Database, user: dict) -> None:
    queued = [qid for qid in await db.review_ids(user["telegram_id"], 6) if qid in QUESTIONS]
    if queued:
        await message.answer("Повтор по ошибкам.")
        await begin_quiz(message, db, user, "review", queued, None)
        return
    done = await db.done_lesson_ids(user["telegram_id"])
    pool: list[str] = []
    for lesson in LESSONS:
        if lesson["id"] in done:
            pool.extend(question["id"] for question in lesson["questions"])
    if not pool:
        await message.answer("Сначала откройте «Сегодня». Повтор включится после первого теста.")
        return
    picked = random.sample(pool, k=min(4, len(pool)))
    await message.answer("Ошибок в очереди нет. Вот смесь вопросов из пройденных уроков.")
    await begin_quiz(message, db, user, "practice", picked, None)


async def show_progress(message: Message, db: Database, user: dict) -> None:
    done = len(await db.done_lesson_ids(user["telegram_id"]))
    correct, attempts = await db.attempt_stats(user["telegram_id"])
    reviews = await db.review_count(user["telegram_id"])
    await message.answer(progress_text(user, done, correct, attempts, reviews, _today(user)))


async def finish_quiz(message: Message, db: Database, user: dict, quiz: dict, settings: Settings) -> None:
    total = len(quiz["question_ids"])
    score = quiz["correct_count"]
    kind = quiz["kind"]
    then_lesson = quiz["then_lesson_id"]
    lesson_id = QUESTIONS[quiz["question_ids"][0]]["lesson_id"] if quiz["question_ids"] else None
    await db.clear_quiz(user["telegram_id"])
    today = _today(user)
    streak = next_streak(user["streak"], user["last_study_on"], today)
    await db.mark_study(user["telegram_id"], today.isoformat(), streak)
    if kind == "lesson" and lesson_id:
        await db.save_lesson_result(user["telegram_id"], lesson_id, score, total)
        tail = "Ошибки вернутся в «Повторение»." if score < total else "Чисто."
        await message.answer(f"Тест урока: {score} из {total}.\n{tail}")
        return
    await message.answer(f"Повтор: {score} из {total}.")
    if kind == "warmup" and then_lesson:
        await send_lesson(message, then_lesson, settings)


async def converse(
    message: Message,
    db: Database,
    settings: Settings,
    user: dict,
    text: str | None,
    audio: bytes | None,
) -> None:
    if not settings.has_gemini:
        await message.answer(MISSING_KEY)
        return
    today = _today(user).isoformat()
    used = await db.ai_count_today(user["telegram_id"], today)
    if used >= settings.voice_daily_limit:
        await message.answer(
            "На сегодня ответов преподавателя уже достаточно. Завтра можно снова. Урок и тест работают как обычно."
        )
        return
    history = await db.recent_turns(user["telegram_id"])
    await message.bot.send_chat_action(message.chat.id, "record_voice")
    try:
        data = await Gemini(settings).talk(user["name"], history, text, audio)
    except GeminiError:
        log.exception("talk failed")
        await message.answer("Сейчас не получилось ответить. Пришлите фразу ещё раз, короче.")
        return
    if not data["reply_de"]:
        await message.answer("Я не разобрал фразу. Скажите ещё раз чуть медленнее.")
        return
    transcript = data["transcript"] or text or ""
    if transcript:
        await db.add_turn(user["telegram_id"], "user", transcript)
    await db.add_turn(user["telegram_id"], "tutor", data["reply_de"])
    await db.bump_ai(user["telegram_id"], today)
    await message.answer(talk_text(data))
    spoken = spoken_reply(data)
    if not spoken:
        return
    try:
        voice = await synthesize(spoken[:500], "de", slow=False)
    except Exception:
        log.exception("reply audio failed")
        await message.answer("Текст ответа выше. Голос сейчас не собрался.")
        return
    await message.answer_voice(BufferedInputFile(voice, filename="reply.ogg"))


@router.message(CommandStart())
async def start(message: Message, db: Database, state: FSMContext) -> None:
    await state.clear()
    user = await db.get_user(message.from_user.id)
    if user:
        await message.answer(
            f"С возвращением, {user['name']}.",
            reply_markup=main_keyboard(bool(user["talk_active"])),
        )
        return
    await state.set_state(Stage.name)
    await message.answer("Как к вам обращаться? Напишите имя.")


@router.message(Stage.name)
async def save_name(message: Message, db: Database, state: FSMContext) -> None:
    name = (message.text or "").strip()
    if not _NAME.fullmatch(name):
        await message.answer("Напишите имя буквами, от 2 до 40 знаков.")
        return
    user = await db.create_user(message.from_user.id, name)
    await state.clear()
    await message.answer(
        (
            f"{user['name']}, я запомнил вас. Прогресс виден только вам.\n\n"
            "Курс немецкого A1 на 12 недель: 36 коротких уроков. "
            "В каждом — правило, слова, озвучка на двух языках и тест с кнопками. "
            "Ошибки возвращаются в повтор.\n\n"
            "«Поговорить» — разговор голосовыми: можно по-русски и простым немецким. "
            "Я отвечу голосом и напишу перевод.\n\n"
            "Нажмите «Сегодня»."
        ),
        reply_markup=main_keyboard(False),
    )


@router.message(Stage.custom_time)
async def save_custom_time(message: Message, db: Database, state: FSMContext) -> None:
    text = (message.text or "").strip()
    if not _TIME.fullmatch(text):
        await message.answer("Напишите время в формате 09:30.")
        return
    await db.set_reminder(message.from_user.id, text)
    await state.clear()
    user = await db.get_user(message.from_user.id)
    talking = bool(user["talk_active"]) if user else False
    await message.answer(f"Буду напоминать в {text}.", reply_markup=main_keyboard(talking))


@router.message(text_or_command("today", BTN_TODAY))
async def today_cmd(message: Message, db: Database, settings: Settings) -> None:
    user = await _require_user(message, db)
    if user:
        await show_today(message, db, user, settings)


@router.message(text_or_command("review", BTN_REVIEW))
async def review_cmd(message: Message, db: Database) -> None:
    user = await _require_user(message, db)
    if user:
        await show_review(message, db, user)


@router.message(text_or_command("progress", BTN_PROGRESS))
async def progress_cmd(message: Message, db: Database) -> None:
    user = await _require_user(message, db)
    if user:
        await show_progress(message, db, user)


@router.message(text_or_command("talk", BTN_TALK))
async def talk_cmd(message: Message, db: Database) -> None:
    user = await _require_user(message, db)
    if user is None:
        return
    await db.clear_quiz(user["telegram_id"])
    await db.set_talk(user["telegram_id"], True)
    await message.answer(
        "Можно говорить. Пришлите голосовое на немецком или русском, я отвечу голосом и напишу перевод.\n"
        "Текст тоже подойдёт. Чтобы выйти, нажмите «Закончить разговор».",
        reply_markup=main_keyboard(True),
    )


@router.message(F.text == BTN_STOP)
async def stop_talk(message: Message, db: Database) -> None:
    user = await _require_user(message, db)
    if user is None:
        return
    await db.set_talk(user["telegram_id"], False)
    await message.answer("Разговор на паузе. Урок на месте.", reply_markup=main_keyboard(False))


@router.message(text_or_command("remind", BTN_REMIND))
async def remind_cmd(message: Message, db: Database) -> None:
    user = await _require_user(message, db)
    if user is None:
        return
    current = user["reminder_time"] or "выключено"
    zone = TZ_LABELS.get(user["timezone"], user["timezone"])
    await message.answer(
        f"Сейчас: {current}, часовой пояс {zone}.\n"
        "Выберите время. Напоминание приходит, пока бот запущен.",
        reply_markup=remind_keyboard(),
    )


@router.message(F.voice)
async def on_voice(message: Message, db: Database, settings: Settings) -> None:
    user = await _require_user(message, db)
    if user is None or message.voice is None:
        return
    quiz = await db.get_quiz(user["telegram_id"])
    if quiz is not None:
        await message.answer("Сейчас идёт тест. Выберите вариант кнопкой. Голос откроется после теста.")
        return
    if message.voice.duration and message.voice.duration > 60:
        await message.answer("Пришлите голосовое короче одной минуты.")
        return
    if not user["talk_active"]:
        await db.set_talk(user["telegram_id"], True)
        await message.answer("Слушаю.", reply_markup=main_keyboard(True))
    buffer = BytesIO()
    file = await message.bot.get_file(message.voice.file_id)
    if not file.file_path:
        await message.answer("Не удалось скачать голосовое. Пришлите его ещё раз.")
        return
    await message.bot.download_file(file.file_path, buffer)
    audio = buffer.getvalue()
    if len(audio) > 2_000_000:
        await message.answer("Это голосовое слишком длинное. Скажите короче.")
        return
    async with _lock(user["telegram_id"]):
        await converse(message, db, settings, user, None, audio)


@router.message(F.text)
async def fallback(message: Message, db: Database, settings: Settings) -> None:
    user = await db.get_user(message.from_user.id)
    if user is None:
        await message.answer("Нажмите /start и напишите, как к вам обращаться.")
        return
    quiz = await db.get_quiz(user["telegram_id"])
    if quiz is not None:
        await message.answer("Сейчас идёт тест. Нажмите один из четырёх вариантов под вопросом.")
        return
    if user["talk_active"]:
        async with _lock(user["telegram_id"]):
            await converse(message, db, settings, user, message.text, None)
        return
    await message.answer("Выберите внизу: Сегодня, Повторение, Поговорить, Прогресс или Напоминание.")


@router.callback_query(F.data == "today")
async def today_cb(callback: CallbackQuery, db: Database, settings: Settings) -> None:
    if callback.message is None:
        await callback.answer()
        return
    user = await db.get_user(callback.from_user.id)
    if user is None:
        await callback.answer("Сначала напишите боту /start", show_alert=True)
        return
    await callback.answer()
    await show_today(callback.message, db, user, settings)


@router.callback_query(F.data == "warm")
async def warm_cb(callback: CallbackQuery, db: Database) -> None:
    if callback.message is None:
        await callback.answer()
        return
    user = await db.get_user(callback.from_user.id)
    if user is None:
        await callback.answer("Сначала напишите боту /start", show_alert=True)
        return
    done = await db.done_lesson_ids(user["telegram_id"])
    upcoming = next_lesson_id(done)
    reviews = [qid for qid in await db.review_ids(user["telegram_id"], 3) if qid in QUESTIONS]
    await callback.answer()
    if not reviews:
        await callback.message.answer("Ошибок в очереди уже нет.")
        return
    await begin_quiz(callback.message, db, user, "warmup", reviews, upcoming)


@router.callback_query(F.data.startswith("open:"))
async def open_cb(callback: CallbackQuery, db: Database, settings: Settings) -> None:
    if callback.message is None or callback.data is None:
        await callback.answer()
        return
    lesson_id = callback.data.split(":", 1)[1]
    if lesson_id not in BY_ID:
        await callback.answer("Урок не найден", show_alert=True)
        return
    user = await db.get_user(callback.from_user.id)
    if user is None:
        await callback.answer("Сначала напишите боту /start", show_alert=True)
        return
    await callback.answer()
    await send_lesson(callback.message, lesson_id, settings)


@router.callback_query(F.data.startswith("quiz:"))
async def quiz_start_cb(callback: CallbackQuery, db: Database) -> None:
    if callback.message is None or callback.data is None:
        await callback.answer()
        return
    lesson_id = callback.data.split(":", 1)[1]
    if lesson_id not in BY_ID:
        await callback.answer("Урок не найден", show_alert=True)
        return
    user = await db.get_user(callback.from_user.id)
    if user is None:
        await callback.answer("Сначала напишите боту /start", show_alert=True)
        return
    await callback.answer()
    await begin_quiz(callback.message, db, user, "lesson", questions_for(lesson_id), None)


@router.callback_query(F.data.startswith("qz:"))
async def answer_cb(callback: CallbackQuery, db: Database, settings: Settings) -> None:
    if callback.message is None or callback.data is None:
        await callback.answer()
        return
    _, question_id, raw_index = callback.data.split(":")
    index = int(raw_index)
    user = await db.get_user(callback.from_user.id)
    if user is None:
        await callback.answer("Сначала напишите боту /start", show_alert=True)
        return
    async with _lock(user["telegram_id"]):
        quiz = await db.get_quiz(user["telegram_id"])
        if quiz is None or quiz["q_index"] >= len(quiz["question_ids"]):
            await callback.answer("Этот вопрос уже закрыт", show_alert=True)
            return
        if quiz["question_ids"][quiz["q_index"]] != question_id or question_id not in QUESTIONS:
            await callback.answer("Этот вопрос уже закрыт", show_alert=True)
            return
        question = QUESTIONS[question_id]
        if index < 0 or index >= len(question["options"]):
            await callback.answer("Нет такого варианта", show_alert=True)
            return
        correct = index == question["answer"]
        await db.record_answer(user["telegram_id"], question_id, correct)
        score = quiz["correct_count"] + (1 if correct else 0)
        nxt = quiz["q_index"] + 1
        await db.save_quiz(
            user["telegram_id"],
            quiz["kind"],
            quiz["then_lesson_id"],
            quiz["question_ids"],
            nxt,
            score,
        )
        await callback.answer("Верно" if correct else "Мимо")
        markup = None
        if not correct and settings.has_gemini:
            markup = explain_keyboard(question_id, index)
        try:
            await callback.message.edit_text(result_text(correct, question), reply_markup=markup)
        except TelegramBadRequest:
            await callback.message.answer(result_text(correct, question), reply_markup=markup)
        quiz["q_index"] = nxt
        quiz["correct_count"] = score
        if nxt >= len(quiz["question_ids"]):
            await finish_quiz(callback.message, db, user, quiz, settings)
        else:
            await send_question(callback.message, quiz)


@router.callback_query(F.data.startswith("ex:"))
async def explain_cb(callback: CallbackQuery, settings: Settings) -> None:
    if callback.data is None:
        await callback.answer()
        return
    if not settings.has_gemini:
        await callback.answer("Для разбора нужен ключ Gemini", show_alert=True)
        return
    _, question_id, raw_index = callback.data.split(":")
    question = QUESTIONS.get(question_id)
    if question is None:
        await callback.answer("Вопрос уже не в курсе", show_alert=True)
        return
    index = int(raw_index)
    chosen = question["options"][index] if 0 <= index < len(question["options"]) else "—"
    correct = question["options"][question["answer"]]
    await callback.answer()
    if callback.message is None:
        return
    try:
        text = await Gemini(settings).explain(question["prompt"], chosen, correct, question["why_ru"])
    except GeminiError:
        log.exception("explain failed")
        await callback.message.answer("Сейчас не удалось разобрать ошибку. Короткое объяснение уже есть выше.")
        return
    await callback.message.answer(text)


@router.callback_query(F.data.startswith("rm:"))
async def remind_set_cb(callback: CallbackQuery, db: Database, state: FSMContext) -> None:
    if callback.data is None:
        await callback.answer()
        return
    user = await db.get_user(callback.from_user.id)
    if user is None:
        await callback.answer("Сначала напишите боту /start", show_alert=True)
        return
    value = callback.data.split(":", 1)[1]
    if value == "custom":
        await state.set_state(Stage.custom_time)
        await callback.answer()
        if callback.message is not None:
            await callback.message.answer("Напишите время в формате 09:30.")
        return
    if value == "off":
        await db.set_reminder(user["telegram_id"], None)
        await callback.answer("Напоминание выключено")
        return
    await db.set_reminder(user["telegram_id"], value)
    await callback.answer(f"Напоминание в {value}")


@router.callback_query(F.data.startswith("tz:"))
async def timezone_cb(callback: CallbackQuery, db: Database) -> None:
    if callback.data is None:
        await callback.answer()
        return
    user = await db.get_user(callback.from_user.id)
    if user is None:
        await callback.answer("Сначала напишите боту /start", show_alert=True)
        return
    zone = callback.data.split(":", 1)[1]
    if zone not in TZ_LABELS:
        await callback.answer("Неизвестный часовой пояс", show_alert=True)
        return
    await db.set_timezone(user["telegram_id"], zone)
    await callback.answer(TZ_LABELS[zone])


@router.error()
async def on_error(event: ErrorEvent) -> None:
    log.exception("handler failed", exc_info=event.exception)
    message = event.update.message
    if message is None and event.update.callback_query is not None:
        message = event.update.callback_query.message
    if message is None:
        return
    try:
        await message.answer("Этот шаг не получился. Нажмите «Сегодня» ещё раз.")
    except Exception:
        log.exception("failed to notify user")
