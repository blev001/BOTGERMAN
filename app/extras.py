from __future__ import annotations

import json
import logging

from aiogram import F, Router
from aiogram.exceptions import TelegramBadRequest
from aiogram.fsm.context import FSMContext
from aiogram.types import BufferedInputFile, CallbackQuery, Message

from app.config import Settings
from app.course import BY_ID, LEVEL_ORDER, LEVELS
from app.course.weekly_scenes import SCENES as WEEKLY_SCENES
from app.db import Database
from app.gemini import Gemini, GeminiError
from app.handlers import (
    _NAME,
    Stage,
    _lock,
    _read_voice,
    _require_user,
    _today,
    ai_allowed,
    course_state,
    save_correction,
    text_or_command,
)
from app.keyboards import (
    goals_keyboard,
    keep_keyboard,
    levels_keyboard,
    main_keyboard,
    map_keyboard,
    place_confirm_keyboard,
    place_keyboard,
    roleplay_keyboard,
    scenes_keyboard,
    settings_keyboard,
    shadow_keyboard,
    slower_keyboard,
    week_keyboard,
    words_keyboard,
)
from app.plan import WEEKS, exam_open, lesson_open, level_name, next_step
from app.render import (
    BTN_LESSONS,
    BTN_PHRASES,
    BTN_SCENES,
    BTN_SETTINGS,
    MENU_ALL,
    ru_count,
    settings_text,
    week_text,
)
from app.scenes import GOALS, SCENARIOS, ordered_scenarios, parse_goals
from app.speech import DE_MALE, DE_VOICE, item_audio, item_text, remember, synthesize, synthesize_dialog
from app.translit import de_block, tr_line, with_tr

log = logging.getLogger(__name__)
router = Router()
_NOT_MENU = ~F.text.in_(MENU_ALL)


async def _user_for(callback: CallbackQuery, db: Database) -> dict | None:
    user = await db.get_user(callback.from_user.id)
    if user is None:
        await callback.answer("Сначала напишите /start", show_alert=True)
    return user


async def _edit_or_send(callback: CallbackQuery, text: str, markup) -> None:
    if callback.message is None:
        return
    try:
        await callback.message.edit_text(text, reply_markup=markup)
    except TelegramBadRequest:
        await callback.message.answer(text, reply_markup=markup)


# Карта уроков


async def _map_view(db: Database, user: dict, level: str) -> tuple[str, object]:
    done = await db.done_lesson_ids(user["telegram_id"])
    exams = await db.passed_weeks(user["telegram_id"], level)
    marks: dict[int, str] = {}
    lines = [f"Уроки {level}. Галочка — неделя сдана, точка — вы сейчас здесь.", ""]
    step = next_step(level, done, exams)
    for week, lesson_ids in WEEKS[level].items():
        count = sum(1 for lesson_id in lesson_ids if lesson_id in done)
        if week in exams:
            marks[week] = "✓"
        elif step and (
            (step[0] == "lesson" and BY_ID[str(step[1])]["week"] == week) or step == ("exam", week)
        ):
            marks[week] = "•"
        tail = ", зачёт сдан" if week in exams else ""
        lines.append(f"Неделя {week}: {count} из {len(lesson_ids)} уроков{tail}")
    lines.extend(["", "Нажмите неделю — покажу её уроки."])
    return "\n".join(lines), map_keyboard(level, marks, LEVEL_ORDER)


async def _week_view(db: Database, user: dict, level: str, week: int) -> tuple[str, object]:
    done = await db.done_lesson_ids(user["telegram_id"])
    exams = await db.passed_weeks(user["telegram_id"], level)
    results = await db.lesson_rows(user["telegram_id"])
    exam_results = await db.exam_rows(user["telegram_id"], level)
    tried = set(results)
    rows: list[tuple[dict, str]] = []
    buttons: list[tuple[str, str]] = []
    for lesson_id in WEEKS[level][week]:
        lesson = BY_ID[lesson_id]
        row = results.get(lesson_id)
        if row and row["passed"] and row["skipped"]:
            status = "✓ отметили как знакомый"
        elif row and row["passed"]:
            status = f"✓ сдан, {row['score']} из {row['total']}"
        elif lesson_id in done:
            status = "✓ зачтено по пройденной теме"
        elif row:
            status = f"пока не сдан, {row['score']} из {row['total']} — можно пересдать"
        elif lesson_open(lesson_id, done, tried, exams):
            status = "• следующий"
        else:
            status = "ещё закрыт, откроется по порядку"
        rows.append((lesson, status))
        if lesson_open(lesson_id, done, tried, exams):
            buttons.append((f"К уроку: {lesson['title_ru']}", f"open:{lesson_id}"))
    exam_row = exam_results.get(week)
    if week in exams:
        exam = "сдан" if not exam_row or not exam_row["total"] else f"сдан, {exam_row['score']} из {exam_row['total']}"
    elif exam_row:
        exam = f"не сдан, {exam_row['score']} из {exam_row['total']}"
    elif exam_open(level, week, done):
        exam = "можно сдавать"
    else:
        exam = "после уроков недели"
    if exam_open(level, week, done) and level == level_name(user.get("level")):
        buttons.append(("Сценка и зачёт недели" if week not in exams else "Повторить сценку и зачёт", f"exam:{week}"))
    return week_text(level, week, rows, exam), week_keyboard(level, buttons)


@router.message(text_or_command("lessons", BTN_LESSONS))
async def lessons_cmd(message: Message, db: Database) -> None:
    user = await _require_user(message, db)
    if user is None:
        return
    text, markup = await _map_view(db, user, level_name(user.get("level")))
    await message.answer(text, reply_markup=markup)


@router.callback_query(F.data.startswith("map:"))
async def map_cb(callback: CallbackQuery, db: Database) -> None:
    user = await _user_for(callback, db)
    if user is None or callback.data is None:
        return
    level = level_name(callback.data.split(":", 1)[1])
    await callback.answer()
    text, markup = await _map_view(db, user, level)
    if level != level_name(user.get("level")):
        text += f"\n\nСейчас вы занимаетесь на {level_name(user.get('level'))}. Сменить уровень — в «Настройках»."
    await _edit_or_send(callback, text, markup)


@router.callback_query(F.data.startswith("wk:"))
async def week_cb(callback: CallbackQuery, db: Database) -> None:
    user = await _user_for(callback, db)
    if user is None or callback.data is None:
        return
    parts = callback.data.split(":")
    if len(parts) != 3 or parts[1] not in LEVELS or not parts[2].isdigit() or int(parts[2]) not in WEEKS[parts[1]]:
        await callback.answer("Такой недели нет", show_alert=True)
        return
    await callback.answer()
    text, markup = await _week_view(db, user, parts[1], int(parts[2]))
    if parts[1] != level_name(user.get("level")):
        markup = None
        text += f"\n\nЧтобы заниматься этими уроками, переключитесь на {parts[1]} в «Настройках»."
    await _edit_or_send(callback, text, markup)


# Озвучка по одному слову и «Повторить за мной»


@router.callback_query(F.data.startswith("words:"))
async def words_cb(callback: CallbackQuery) -> None:
    if callback.message is None or callback.data is None:
        await callback.answer()
        return
    lesson = BY_ID.get(callback.data.split(":", 1)[1])
    if lesson is None:
        await callback.answer("Такого урока нет", show_alert=True)
        return
    await callback.answer()
    await callback.message.answer(
        "Выберите слово или фразу, которую хотите послушать. Я пришлю запись; попробуйте повторить за ней. Если нужно больше времени, нажмите «Медленнее».",
        reply_markup=words_keyboard(lesson),
    )


@router.callback_query(F.data.startswith("say:"))
async def say_cb(callback: CallbackQuery, settings: Settings) -> None:
    if callback.message is None or callback.data is None:
        await callback.answer()
        return
    parts = callback.data.split(":")
    if len(parts) != 4 or parts[1] not in BY_ID:
        await callback.answer()
        return
    _, lesson_id, key, speed = parts
    found = item_text(BY_ID[lesson_id], key)
    if found is None:
        await callback.answer()
        return
    await callback.answer()
    try:
        audio = await item_audio(lesson_id, key, speed == "s")
    except Exception:
        log.exception("item audio failed")
        await callback.message.answer("Голос сейчас не собрался. Попробуйте ещё раз чуть позже.")
        return
    markup = None if speed == "s" else slower_keyboard(lesson_id, key)
    caption = f"{with_tr(found[0])} — {found[1]}"[:1000]
    await callback.message.answer_voice(BufferedInputFile(audio, filename="word.ogg"), caption=caption, reply_markup=markup)


@router.callback_query(F.data.startswith("sh:"))
async def shadow_cb(callback: CallbackQuery, db: Database, settings: Settings, state: FSMContext) -> None:
    if callback.message is None or callback.data is None:
        await callback.answer()
        return
    parts = callback.data.split(":")
    if len(parts) != 3 or parts[1] not in BY_ID or not parts[2].isdigit():
        await callback.answer()
        return
    user = await _user_for(callback, db)
    if user is None:
        return
    lesson_id, index = parts[1], int(parts[2])
    lesson = BY_ID[lesson_id]
    await callback.answer()
    if index >= len(lesson["examples"]):
        await state.clear()
        await callback.message.answer("Вы повторили все фразы урока. Теперь можно попробовать задания и проверить, как запомнилась тема.")
        return
    if not settings.has_gemini:
        await callback.message.answer(
            "Чтобы я слушала, как вы говорите, нужен ключ Gemini. Как его включить — в «Поговорить»."
        )
        return
    await db.clear_quiz(user["telegram_id"])
    await db.set_talk(user["telegram_id"], False)
    await state.set_state(Stage.shadow)
    await state.update_data(lesson_id=lesson_id, index=index)
    example = lesson["examples"][index]
    await callback.message.answer(
        f"Фраза {index + 1} из {len(lesson['examples'])}. Послушайте запись, затем повторите фразу своим голосом. Я подскажу, что уже получается и на что обратить внимание.\n\n"
        f"{de_block(example['de'])}\n{example['ru']}"
    )
    try:
        audio = await item_audio(lesson_id, f"e{index}", True)
    except Exception:
        log.exception("shadow audio failed")
        return
    await callback.message.answer_voice(BufferedInputFile(audio, filename="repeat.ogg"))


@router.message(Stage.shadow, F.voice)
async def shadow_voice(message: Message, db: Database, settings: Settings, state: FSMContext) -> None:
    user = await _require_user(message, db)
    if user is None:
        return
    data = await state.get_data()
    lesson = BY_ID.get(data.get("lesson_id", ""))
    index = int(data.get("index", 0))
    if lesson is None or index >= len(lesson["examples"]):
        await state.clear()
        return
    audio = await _read_voice(message)
    if audio is None:
        return
    target = lesson["examples"][index]["de"]
    await message.bot.send_chat_action(message.chat.id, "typing")
    async with _lock(user["telegram_id"]):
        if not await ai_allowed(message, db, settings, user):
            return
        try:
            result = await Gemini(settings).judge_repeat(target, audio)
        except GeminiError:
            log.exception("judge failed")
            await message.answer("Не получилось послушать. Пришлите голосовое ещё раз.")
            return
    head = {"ok": "Звучит хорошо.", "close": "Почти.", "retry": "Давайте ещё раз."}[result["verdict"]]
    lines = [head]
    if result["transcript"]:
        lines.append(f"Слышу: {result['transcript']}")
    lines.append(f"Так было: {de_block(target)}")
    if result["feedback_ru"]:
        lines.append(result["feedback_ru"])
    if result["focus_de"]:
        lines.append(f"Слушайте вот это: {result['focus_de']}")
    has_next = index + 1 < len(lesson["examples"])
    await message.answer("\n".join(lines), reply_markup=shadow_keyboard(lesson["id"], index, has_next))


@router.message(Stage.shadow, F.text, _NOT_MENU)
async def shadow_text(message: Message) -> None:
    await message.answer("В этом упражнении я слушаю произношение. Повторите фразу вслух и отправьте голосовое. Когда захотите закончить, нажмите любую кнопку меню внизу.")


@router.callback_query(F.data.startswith("keepx:"))
async def keep_example_cb(callback: CallbackQuery, db: Database) -> None:
    if callback.data is None:
        await callback.answer()
        return
    parts = callback.data.split(":")
    if len(parts) != 3 or parts[1] not in BY_ID or not parts[2].isdigit():
        await callback.answer()
        return
    user = await _user_for(callback, db)
    if user is None:
        return
    examples = BY_ID[parts[1]]["examples"]
    index = int(parts[2])
    if index >= len(examples):
        await callback.answer()
        return
    example = examples[index]
    phrase_id = await db.add_phrase(user["telegram_id"], example["de"], example["ru"], None, "shadow")
    await db.save_phrase(user["telegram_id"], phrase_id, _today(user).isoformat())
    await callback.answer("Запомнила, спрошу в повторе")


@router.callback_query(F.data.startswith("keep:"))
async def keep_cb(callback: CallbackQuery, db: Database) -> None:
    if callback.data is None:
        await callback.answer()
        return
    raw = callback.data.split(":", 1)[1]
    user = await _user_for(callback, db)
    if user is None:
        return
    if not raw.isdigit() or not await db.save_phrase(user["telegram_id"], int(raw), _today(user).isoformat()):
        await callback.answer("Эту фразу уже не найти", show_alert=True)
        return
    await callback.answer("Запомнила, спрошу в повторе")


# Сценка на два голоса


@router.callback_query(F.data.startswith("scene:"))
async def scene_cb(callback: CallbackQuery, db: Database, settings: Settings) -> None:
    if callback.message is None or callback.data is None:
        await callback.answer()
        return
    lesson = BY_ID.get(callback.data.split(":", 1)[1])
    if lesson is None:
        await callback.answer("Такого урока нет", show_alert=True)
        return
    await callback.answer()
    path = settings.db_path.parent / "scenes" / f"{lesson['id']}.json"
    lines: list[dict] | None = None
    if path.exists():
        try:
            lines = json.loads(path.read_text("utf-8"))
        except (OSError, json.JSONDecodeError):
            lines = None
    if lines is None:
        user = await db.get_user(callback.from_user.id)
        if not user or not await ai_allowed(callback.message, db, settings, user):
            return
        await callback.message.bot.send_chat_action(callback.message.chat.id, "typing")
        try:
            lines = await Gemini(settings).dialog(lesson)
        except GeminiError:
            log.exception("dialog failed")
            await callback.message.answer("Сценка сейчас не получилась. Попробуйте ещё раз чуть позже.")
            return
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(lines, ensure_ascii=False), "utf-8")
    text = [f"Сценка: {lesson['title_de']}", ""]
    for line in lines:
        who = "Вы" if line["who"] == "A" else "Собеседник"
        text.append(f"{who}: {line['de']}")
        if tr_line(line["de"]):
            text.append(f"   {tr_line(line['de'])}")
        if line.get("ru"):
            text.append(f"   {line['ru']}")
    await callback.message.answer("\n".join(text))
    await callback.message.bot.send_chat_action(callback.message.chat.id, "record_voice")
    voiced = [(DE_MALE if line["who"] == "A" else DE_VOICE, line["de"]) for line in lines]
    try:
        async def make() -> bytes:
            return await synthesize_dialog(voiced)

        audio = await remember(f"scene:{lesson['id']}", make)
    except Exception:
        log.exception("dialog audio failed")
        await callback.message.answer("Текст сценки выше. Голос сейчас не собрался.")
        return
    await callback.message.answer_voice(BufferedInputFile(audio, filename="scene.ogg"), caption="Два голоса")


# Ролевые сценки


@router.message(text_or_command("scenes", BTN_SCENES))
async def scenes_cmd(message: Message, db: Database) -> None:
    user = await _require_user(message, db)
    if user is None:
        return
    goals = parse_goals(user.get("goals"))
    keys = ordered_scenarios(goals)
    marked = {key for key in keys if SCENARIOS[key]["goal"] in goals}
    titles = {key: SCENARIOS[key]["title"] for key in keys}
    hint = " Звёздочкой отмечены сценки под ваши цели." if marked else ""
    await message.answer(
        "Давайте разыграем разговор из жизни. Выберите ситуацию: я буду вашим собеседником, а вы можете отвечать текстом или голосом. "
        "Если не хватает слов, помогу с фразой. Если появится ошибка, объясню её по ходу разговора." + hint,
        reply_markup=scenes_keyboard(keys, titles, marked),
    )


def _roleplay_scenario(key: str) -> dict | None:
    if key in SCENARIOS:
        return SCENARIOS[key]
    level, _, raw_week = key.partition(".")
    if level not in WEEKLY_SCENES or not raw_week.isdigit() or not 1 <= int(raw_week) <= 12:
        return None
    week = int(raw_week)
    title, *_ = WEEKLY_SCENES[level][week - 1]
    lessons = [BY_ID[lid] for lid in WEEKS[level][week]]
    return {
        "title": title, "role": f"Собеседник в ситуации «{title}»",
        "task_ru": f"Разыграйте ситуацию «{title}» и попробуйте применить знакомые фразы.",
        "register": "выбирай du или Sie по ситуации", "voice": "female", "level": level, "week": week,
        "course_context": "\n".join(
            f"{item['title_ru']} — {item['examples'][0]['de']}" for item in lessons
        ),
    }


async def _roleplay_turn(
    message: Message,
    db: Database,
    settings: Settings,
    state: FSMContext,
    user: dict,
    text: str | None,
    audio: bytes | None,
) -> None:
    data = await state.get_data()
    scenario = _roleplay_scenario(data.get("scenario", ""))
    if scenario is None:
        await state.clear()
        return
    history: list[dict] = list(data.get("history") or [])
    level = scenario.get("level") or level_name(user.get("level"))
    await message.bot.send_chat_action(message.chat.id, "record_voice")
    try:
        reply = await Gemini(settings).roleplay(user["name"], scenario, level, history, text, audio)
    except GeminiError:
        log.exception("roleplay failed")
        await message.answer("Сейчас не удалось подготовить ответ. Попробуйте отправить одну короткую фразу — продолжим с неё.")
        return
    if not reply["reply_de"]:
        await message.answer("Не смогла расслышать фразу целиком. Повторите, пожалуйста, чуть медленнее.")
        return
    if reply["transcript"]:
        history.append({"role": "user", "content": reply["transcript"]})
    history.append({"role": "tutor", "content": reply["reply_de"]})
    await state.update_data(history=history[-16:])
    lines = []
    if reply["transcript"]:
        lines.extend([f"Слышу: {reply['transcript']}", ""])
    lines.append(de_block(reply["reply_de"]))
    if reply["reply_ru"]:
        lines.append(reply["reply_ru"])
    if reply["correction_de"]:
        lines.extend(["", f"Точнее будет: {de_block(reply['correction_de'])}"])
        if reply["correction_ru"]:
            lines.append(reply["correction_ru"])
    saved = await save_correction(
        db, user, reply["transcript"], reply["correction_de"], reply["correction_ru"], "roleplay"
    )
    if saved:
        lines.append("Исправление положила в «Повторение».")
    turn_limit = 4 if scenario.get("course_context") else 8
    done = reply["done"] or sum(turn["role"] == "user" for turn in history) >= turn_limit
    if not done and reply["hint_de"]:
        lines.extend(["", f"Можно ответить: {de_block(reply['hint_de'])}"])
        if reply["hint_ru"]:
            lines.append(reply["hint_ru"])
    if done:
        lines.extend(["", "На этом сценка закончилась."])
        if reply["summary_ru"]:
            lines.append(reply["summary_ru"])
        await state.clear()
    await message.answer("\n".join(lines), reply_markup=None if done else roleplay_keyboard())
    voice = DE_MALE if scenario["voice"] == "male" else DE_VOICE
    try:
        spoken = await synthesize(reply["reply_de"][:500], "de", slow=False, voice=voice)
    except Exception:
        log.exception("roleplay audio failed")
        return
    await message.answer_voice(BufferedInputFile(spoken, filename="role.ogg"))


@router.callback_query(F.data.startswith("rp:"))
async def roleplay_start_cb(callback: CallbackQuery, db: Database, settings: Settings, state: FSMContext) -> None:
    if callback.message is None or callback.data is None:
        await callback.answer()
        return
    key = callback.data.split(":", 1)[1]
    scenario = _roleplay_scenario(key)
    user = await _user_for(callback, db)
    if user is None:
        return
    if scenario is None:
        await callback.answer("Такой сценки нет.", show_alert=True)
        return
    if "week" in scenario and scenario["week"] not in await db.passed_weeks(user["telegram_id"], scenario["level"]):
        await callback.answer("Сценка откроется после зачёта этой недели.", show_alert=True)
        return
    await callback.answer()
    async with _lock(user["telegram_id"]):
        if "week" in scenario and await db.get_quiz(user["telegram_id"]):
            await callback.message.answer("Сначала закончите начатое задание через «Сегодня».")
            return
        if not await ai_allowed(callback.message, db, settings, user):
            return
        await db.clear_quiz(user["telegram_id"])
        await db.set_talk(user["telegram_id"], False)
        await state.set_state(Stage.roleplay)
        await state.update_data(scenario=key, history=[])
        await callback.message.answer(
            f"{scenario['title']}\n{scenario['task_ru']}\n\nНачинаю. Закончить можно кнопкой «Закончить сценку».",
            reply_markup=main_keyboard(False),
        )
        await _roleplay_turn(callback.message, db, settings, state, user, None, None)


@router.callback_query(F.data == "rpstop")
async def roleplay_stop_cb(callback: CallbackQuery, state: FSMContext) -> None:
    await state.clear()
    await callback.answer("Закончили")
    if callback.message is not None:
        await callback.message.answer("Хорошо, закончили. Можно выбрать другую в «Сценках».")


@router.message(Stage.roleplay, F.voice)
async def roleplay_voice(message: Message, db: Database, settings: Settings, state: FSMContext) -> None:
    user = await _require_user(message, db)
    if user is None:
        return
    audio = await _read_voice(message)
    if audio is None:
        return
    async with _lock(user["telegram_id"]):
        if await ai_allowed(message, db, settings, user):
            await _roleplay_turn(message, db, settings, state, user, None, audio)


@router.message(Stage.roleplay, F.text, _NOT_MENU, ~F.text.startswith("/"))
async def roleplay_text(message: Message, db: Database, settings: Settings, state: FSMContext) -> None:
    user = await _require_user(message, db)
    if user is None or not await ai_allowed(message, db, settings, user):
        return
    async with _lock(user["telegram_id"]):
        await _roleplay_turn(message, db, settings, state, user, message.text, None)


# Разговорник


@router.message(text_or_command("phrases", BTN_PHRASES))
async def phrases_cmd(message: Message, db: Database, state: FSMContext) -> None:
    user = await _require_user(message, db)
    if user is None:
        return
    await state.set_state(Stage.phrasebook)
    saved = await db.saved_phrases(user["telegram_id"], 8)
    lines = ["Напишите или скажите по-русски, что хотите сказать и кому. Я подберу естественную фразу по-немецки и озвучу её."]
    if saved:
        lines.extend(["", "Последние сохранённые:"])
        lines.extend(f"• {with_tr(row['de'])} — {row['ru']}" for row in saved)
    lines.extend(["", "Выйти — любая кнопка меню внизу."])
    await message.answer("\n".join(lines))


@router.message(Stage.phrasebook, F.voice | (F.text & _NOT_MENU & ~F.text.startswith("/")))
async def phrasebook_text(message: Message, db: Database, settings: Settings) -> None:
    user = await _require_user(message, db)
    if user is None:
        return
    audio = await _read_voice(message) if message.voice else None
    if message.voice and audio is None:
        return
    query = (message.text or "").strip()[:300]
    if not query and not audio:
        return
    if not await ai_allowed(message, db, settings, user):
        return
    await message.bot.send_chat_action(message.chat.id, "typing")
    level, _, _ = await course_state(db, user)
    try:
        result = await Gemini(settings).phrase(level, query, audio)
    except GeminiError:
        log.exception("phrase failed")
        await message.answer("Сейчас не удалось подобрать фразу. Попробуйте описать одну конкретную мысль и ситуацию, в которой хотите её сказать.")
        return
    phrase_id = await db.add_phrase(user["telegram_id"], result["de"], result["ru"], None, "phrasebook")
    lines = [de_block(result["de"]), result["ru"]]
    if result["note_ru"]:
        lines.extend(["", result["note_ru"]])
    await message.answer("\n".join(lines), reply_markup=keep_keyboard(phrase_id))
    try:
        audio = await synthesize(result["de"], "de", slow=True)
    except Exception:
        log.exception("phrase audio failed")
        return
    await message.answer_voice(BufferedInputFile(audio, filename="phrase.ogg"))


# Настройки


@router.message(text_or_command("settings", BTN_SETTINGS))
async def settings_cmd(message: Message, db: Database) -> None:
    user = await _require_user(message, db)
    if user is None:
        return
    await message.answer(settings_text(user, parse_goals(user.get("goals"))), reply_markup=settings_keyboard())


@router.callback_query(F.data.startswith("set:"))
async def settings_cb(callback: CallbackQuery, db: Database, state: FSMContext) -> None:
    user = await _user_for(callback, db)
    if user is None or callback.data is None or callback.message is None:
        return
    action = callback.data.split(":", 1)[1]
    await callback.answer()
    if action == "name":
        await state.set_state(Stage.rename)
        await callback.message.answer("Как вас называть? Напишите имя.")
    elif action == "goals":
        await callback.message.answer(
            "Отметьте, зачем вам немецкий. Можно несколько.",
            reply_markup=goals_keyboard(parse_goals(user.get("goals")), GOALS),
        )
    elif action == "level":
        await callback.message.answer(
            "Выберите уровень. Прогресс на каждом хранится отдельно, можно переключаться туда и обратно.",
            reply_markup=levels_keyboard(level_name(user.get("level")), LEVEL_ORDER),
        )
    elif action == "place":
        level = level_name(user.get("level"))
        await callback.message.answer(
            f"С какой недели {level} начать? Уроки и зачёты до неё отмечу как знакомые. "
            "Ошибки не страшны: любой урок можно открыть в «Уроках».",
            reply_markup=place_keyboard(),
        )


@router.message(Stage.rename, F.text, _NOT_MENU)
async def rename_text(message: Message, db: Database, state: FSMContext) -> None:
    name = (message.text or "").strip()
    if not _NAME.fullmatch(name):
        await message.answer("Имя буквами, пожалуйста — от 2 до 40 знаков.")
        return
    await db.set_name(message.from_user.id, name)
    await state.clear()
    await message.answer(f"Хорошо, {name}.")


@router.callback_query(F.data.startswith("goal:"))
async def goal_cb(callback: CallbackQuery, db: Database) -> None:
    user = await _user_for(callback, db)
    if user is None or callback.data is None:
        return
    key = callback.data.split(":", 1)[1]
    goals = parse_goals(user.get("goals"))
    if key == "done":
        await callback.answer("Сохранила")
        picked = ", ".join(GOALS[item] for item in goals) if goals else "пока без целей"
        await _edit_or_send(callback, f"Цели: {picked}. Поменять можно в «Настройках».", None)
        return
    if key not in GOALS:
        await callback.answer()
        return
    goals = [item for item in goals if item != key] if key in goals else goals + [key]
    await db.set_goals(user["telegram_id"], goals)
    await callback.answer()
    if callback.message is not None:
        try:
            await callback.message.edit_reply_markup(reply_markup=goals_keyboard(goals, GOALS))
        except TelegramBadRequest:
            pass


@router.callback_query(F.data.startswith("lvl:"))
async def level_cb(callback: CallbackQuery, db: Database) -> None:
    user = await _user_for(callback, db)
    if user is None or callback.data is None:
        return
    level = callback.data.split(":", 1)[1]
    if level not in LEVELS:
        await callback.answer("Такого уровня нет", show_alert=True)
        return
    async with _lock(user["telegram_id"]):
        if level != level_name(user.get("level")):
            await db.clear_quiz(user["telegram_id"])
        await db.set_level(user["telegram_id"], level)
    await callback.answer(f"Уровень {level}")
    done = await db.done_lesson_ids(user["telegram_id"])
    count = len([lesson for lesson in LEVELS[level] if lesson["id"] in done])
    await _edit_or_send(
        callback,
        f"Теперь {level}. Пройдено {count} из {len(LEVELS[level])}. Когда будете готовы — «Сегодня».\n"
        "Если начало уже знакомо, в «Настройках» есть «Начать с недели».",
        None,
    )


@router.callback_query(F.data.startswith("place:"))
async def place_cb(callback: CallbackQuery, db: Database) -> None:
    user = await _user_for(callback, db)
    if user is None or callback.data is None:
        return
    raw = callback.data.split(":", 1)[1]
    if not raw.isdigit() or not 1 <= int(raw) <= 12:
        await callback.answer()
        return
    week = int(raw)
    level = level_name(user.get("level"))
    await callback.answer()
    if week == 1:
        await _edit_or_send(callback, f"Хорошо, {level} с самого начала. Нажмите «Сегодня».", None)
        return
    await _edit_or_send(
        callback,
        f"Отмечу недели 1–{week - 1} на {level} как уже знакомые: "
        f"это {ru_count(3 * (week - 1), 'урок', 'урока', 'уроков')} и "
        f"{ru_count(week - 1, 'зачёт', 'зачёта', 'зачётов')}. Так и сделать?",
        place_confirm_keyboard(week),
    )


@router.callback_query(F.data.startswith("placeok:"))
async def place_ok_cb(callback: CallbackQuery, db: Database) -> None:
    user = await _user_for(callback, db)
    if user is None or callback.data is None:
        return
    raw = callback.data.split(":", 1)[1]
    if not raw.isdigit() or not 2 <= int(raw) <= 12:
        await callback.answer()
        return
    week = int(raw)
    level = level_name(user.get("level"))
    done = await db.done_lesson_ids(user["telegram_id"])
    exams = await db.passed_weeks(user["telegram_id"], level)
    for earlier in range(1, week):
        for lesson_id in WEEKS[level][earlier]:
            if lesson_id not in done:
                await db.save_lesson_result(user["telegram_id"], lesson_id, 0, 0, passed=True, skipped=True)
        if earlier not in exams:
            await db.save_exam(user["telegram_id"], level, earlier, 0, 0, True)
    await db.clear_quiz(user["telegram_id"])
    await callback.answer("Готово")
    await _edit_or_send(callback, f"Готово: начинаем {level} с недели {week}. Нажмите «Сегодня».", None)
