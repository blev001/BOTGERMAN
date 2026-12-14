from __future__ import annotations

import asyncio
import logging
import os
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import urlsplit
from zoneinfo import ZoneInfo

from aiogram import Bot, Dispatcher, F, Router
from aiogram import BaseMiddleware
from aiogram.exceptions import TelegramAPIError, TelegramBadRequest, TelegramForbiddenError, TelegramRetryAfter
from aiogram.filters import Command, CommandStart
from aiogram.fsm.storage.memory import MemoryStorage
from aiogram.types import BotCommand, CallbackQuery, FSInputFile, InlineKeyboardButton, InlineKeyboardMarkup, MenuButtonWebApp, Message, ReplyKeyboardRemove, TelegramObject, WebAppInfo
from aiohttp import web
from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.cron import CronTrigger

from app import cards
from app.config import Settings, load_settings
from app.course import QUESTIONS, next_lesson_id
from app.db import Database
from app.extras import router as extras_router
from app.handlers import router
from app.keyboards import start_keyboard
from app.miniapp import create_app
from app.miniapp_game import claim_notification, finish_notification, init_game_tables, pending_notifications, read_game, save_game
from app.miniapp_patch import PATCH_VERSION, announce_patch
from app.plan import WEEKS, level_name, next_step
from app.progress import missed_days, should_scold
from app.render import MENU_ALL, reminder_body, scold_pack, streak_for_reminder, weekly_summary_text
from app.scenes import goal_phrase, parse_goals
from app.scold import marmalade_scold, send_bilingual

log = logging.getLogger(__name__)


class ContextMiddleware(BaseMiddleware):
    def __init__(self, db: Database, settings: Settings) -> None:
        self.db = db
        self.settings = settings

    async def __call__(self, handler, event: TelegramObject, data: dict):
        data["db"] = self.db
        data["settings"] = self.settings
        user = None
        chat = None
        if isinstance(event, Message):
            user = event.from_user
            chat = event.chat
        elif isinstance(event, CallbackQuery):
            user = event.from_user
            if event.message is not None:
                chat = event.message.chat
        if chat is not None and chat.type != "private":
            return None
        if self.settings.allowed_ids and user is not None and user.id not in self.settings.allowed_ids:
            if isinstance(event, Message):
                await event.answer("Этот бот только для своих — вас в списке нет.")
            elif isinstance(event, CallbackQuery):
                await event.answer("Вас нет в списке", show_alert=True)
            return None
        return await handler(event, data)


class MenuResetMiddleware(BaseMiddleware):
    async def __call__(self, handler, event: TelegramObject, data: dict):
        if isinstance(event, Message) and event.text in MENU_ALL:
            state = data.get("state")
            if state is not None and data.get("raw_state") is not None:
                await state.clear()
                data["raw_state"] = None
        return await handler(event, data)


async def _send(bot: Bot, telegram_id: int, text: str, markup=None) -> bool:
    try:
        await bot.send_message(telegram_id, text, reply_markup=markup)
    except TelegramForbiddenError:
        log.info("user %s blocked the bot", telegram_id)
        return False
    except Exception:
        log.exception("message failed for %s", telegram_id)
        return False
    return True


async def remind_all(bot: Bot, db: Database) -> None:
    for user in await db.users_with_reminders():
        try:
            zone = ZoneInfo(user["timezone"])
        except Exception:
            log.warning("bad timezone for %s", user["telegram_id"])
            continue
        now = datetime.now(zone)
        if now.strftime("%H:%M") < user["reminder_time"]:
            continue
        today = now.date()
        today_iso = today.isoformat()
        level = level_name(user.get("level"))
        need_reminder = user["last_reminded_on"] != today_iso and user["last_study_on"] != today_iso
        need_summary = today.weekday() == 6 and user.get("last_summary_on") != today_iso
        if not need_reminder and not need_summary:
            continue
        done = await db.done_lesson_ids(user["telegram_id"])
        exams = await db.passed_weeks(user["telegram_id"], level)
        step = next_step(level, done, exams)
        due = await db.review_count(user["telegram_id"], today_iso)
        if need_reminder:
            body = reminder_body(
                user["name"],
                step,
                level,
                due,
                streak_for_reminder(user, today),
                goal_phrase(parse_goals(user.get("goals")), today),
            )
            if await _send(bot, user["telegram_id"], body, start_keyboard()):
                await db.mark_reminded(user["telegram_id"], today_iso)
        if need_summary:
            since = (now - timedelta(days=7)).astimezone(timezone.utc).replace(microsecond=0).isoformat()
            lessons = await db.lessons_passed_since(user["telegram_id"], since)
            correct, attempts = await db.attempt_stats(user["telegram_id"], since)
            mistakes = []
            for card_id in await db.top_mistakes(user["telegram_id"], since):
                found = cards.card(card_id)
                if found is not None:
                    mistakes.append(cards.label(found))
            body = weekly_summary_text(user["name"], lessons, correct, attempts, mistakes, due, step, level)
            if await _send(bot, user["telegram_id"], body):
                await db.mark_summary(user["telegram_id"], today_iso)


async def scold_all(bot: Bot, db: Database, settings: Settings) -> None:
    for user in await db.users_to_scold():
        try:
            zone = ZoneInfo(user["timezone"])
        except Exception:
            log.warning("bad timezone for %s", user["telegram_id"])
            continue
        now = datetime.now(zone)
        today = now.date()
        if not should_scold(user, today, now.strftime("%H:%M")):
            continue
        done = await db.done_lesson_ids(user["telegram_id"])
        upcoming = next_lesson_id(done, level_name(user.get("level")))
        missed = missed_days(user.get("last_study_on"), user.get("created_at"), today)
        pack = scold_pack(
            user["name"], missed, user.get("scold_tone") or "harsh", upcoming,
            marmalade=marmalade_scold(settings, user),
        )
        try:
            sent = await send_bilingual(bot, db, user["telegram_id"], pack["de"], pack["ru"], pack["text"])
        except Exception:
            log.exception("scold failed for %s", user["telegram_id"])
            continue
        if sent:
            await db.mark_scolded(user["telegram_id"], today.isoformat())


async def remind_pet_care(bot: Bot, db: Database, settings: Settings, url: str) -> None:
    now = int(time.time())
    markup = InlineKeyboardMarkup(inline_keyboard=[
        [InlineKeyboardButton(text="Открыть двор", web_app=WebAppInfo(url=url))],
    ]) if url.startswith("https://") else None
    # Public-domain horse recording: https://commons.wikimedia.org/wiki/File:Wiehern.ogg
    voice_file = Path(__file__).with_name("horse-neigh.ogg")
    for telegram_id, message, voice, wake_at in await pending_notifications(db, now):
        if settings.allowed_ids and telegram_id not in settings.allowed_ids:
            continue
        claimed = int(time.time())
        if not await claim_notification(db, telegram_id, claimed, wake_at=wake_at):
            continue
        try:
            if voice and voice_file.is_file():
                try:
                    await bot.send_voice(telegram_id, FSInputFile(voice_file), caption=message, reply_markup=markup)
                except TelegramBadRequest:
                    await bot.send_message(telegram_id, message, reply_markup=markup)
            else:
                await bot.send_message(telegram_id, message, reply_markup=markup)
        except TelegramForbiddenError:
            await finish_notification(db, telegram_id, claimed, blocked=True)
            log.info("Brezel care notifications disabled because Telegram rejected delivery")
        except TelegramRetryAfter as error:
            await finish_notification(db, telegram_id, claimed, retry_at=int(time.time()) + error.retry_after)
            log.warning("Brezel care notification delayed by Telegram")
            break
        except TelegramAPIError:
            await finish_notification(db, telegram_id, claimed, retry_at=int(time.time()) + 600)
            log.warning("Brezel care notification scheduled for retry")
        else:
            await finish_notification(db, telegram_id, claimed, delivered_at=int(time.time()), wake_at=wake_at)


def launch_router(url: str, locks: tuple[asyncio.Lock, ...] | None = None) -> Router:
    launch = Router(name="brezel-launch")
    locks = locks if locks is not None else tuple(asyncio.Lock() for _ in range(64))
    open_button = InlineKeyboardButton(text="Открыть Brezel Worlds", web_app=WebAppInfo(url=url))
    keyboard = InlineKeyboardMarkup(inline_keyboard=[[open_button]])

    def settings_keyboard(enabled: bool) -> InlineKeyboardMarkup:
        toggle = InlineKeyboardButton(
            text="Выключить напоминания" if enabled else "Включить напоминания",
            callback_data="brezel:mute" if enabled else "brezel:notify",
        )
        return InlineKeyboardMarkup(inline_keyboard=[[toggle], [open_button]])

    @launch.message(CommandStart())
    async def start_brezel(message: Message) -> None:
        await message.answer("В Brezel Worlds тебя ждут два мира. В Land учи немецкий с лошадьми, в Ocean практикуй разговорный английский с рыбками. Меняй мир в левом верхнем углу игры.", reply_markup=ReplyKeyboardRemove())
        await open_brezel(message)

    @launch.message(Command("settings"))
    async def settings_menu(message: Message, db: Database) -> None:
        if message.from_user is None:
            return
        _, enabled = await read_game(db, message.from_user.id)
        status = "включены" if enabled else "выключены"
        await message.answer(f"Уведомления Brezel {status}. Бот пишет об уходе, утреннем пробуждении, занятиях и обновлениях игры.",
                             reply_markup=settings_keyboard(enabled))

    @launch.message(F.text.in_(MENU_ALL))
    async def legacy_menu(message: Message, db: Database) -> None:
        if message.text == "Настройки":
            await message.answer("Настройки Brezel", reply_markup=ReplyKeyboardRemove())
            await settings_menu(message, db)
            return
        await start_brezel(message)

    @launch.callback_query(F.data.in_({"brezel:mute", "brezel:notify"}))
    async def set_notifications(callback: CallbackQuery, db: Database) -> None:
        telegram_id = callback.from_user.id
        enabled = callback.data == "brezel:notify"
        async with locks[telegram_id % len(locks)]:
            if await db.get_user(telegram_id) is None:
                await db.create_user(telegram_id, callback.from_user.first_name.strip()[:64] or "Ученик")
            game, previous = await read_game(db, telegram_id)
            if enabled != previous:
                await save_game(db, telegram_id, game, enabled)
        status = "включены" if enabled else "выключены"
        await callback.answer(f"Сообщения об уходе {status}")
        if isinstance(callback.message, Message):
            try:
                await callback.message.edit_text(f"Сообщения об уходе {status}.", reply_markup=settings_keyboard(enabled))
            except TelegramAPIError:
                log.info("Could not refresh the Brezel settings message")

    @launch.message()
    async def open_brezel(message: Message) -> None:
        await message.answer("Открой Brezel, чтобы продолжить с сохранённого места.", reply_markup=keyboard)

    @launch.callback_query()
    async def old_button(callback: CallbackQuery) -> None:
        await callback.answer()
        if isinstance(callback.message, Message):
            try:
                await callback.message.edit_reply_markup(reply_markup=keyboard)
            except TelegramAPIError:
                pass
            await start_brezel(callback.message)

    return launch


async def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    settings = load_settings()
    if not settings.bot_token:
        raise SystemExit("В .env нет BOT_TOKEN. Создайте бота у @BotFather и вставьте токен.")
    if not QUESTIONS:
        raise SystemExit("Курс пустой.")
    db = Database(settings.db_path)
    await db.connect()
    if db.new_exam_table:
        await db.backfill_exams(WEEKS)
    await init_game_tables(db)
    bot = Bot(token=settings.bot_token)
    dispatcher = Dispatcher(storage=MemoryStorage())
    middleware = ContextMiddleware(db, settings)
    dispatcher.message.outer_middleware(MenuResetMiddleware())
    dispatcher.message.middleware(middleware)
    dispatcher.callback_query.middleware(middleware)
    scheduler = AsyncIOScheduler()
    game_locks = tuple(asyncio.Lock() for _ in range(64))
    index = Path(os.getenv("MINIAPP_INDEX", "miniapp/dist/index.html"))
    runner = None
    miniapp_url = os.getenv("MINIAPP_URL", "").strip()
    try:
        parsed_url = urlsplit(miniapp_url)
        app_first = parsed_url.scheme == "https" and bool(parsed_url.hostname) and parsed_url.username is None
    except ValueError:
        app_first = False
    if app_first:
        dispatcher.include_router(launch_router(miniapp_url, game_locks))
    else:
        dispatcher.include_router(extras_router)
        dispatcher.include_router(router)
        scheduler.add_job(remind_all, CronTrigger(second=10), args=[bot, db])
        scheduler.add_job(scold_all, CronTrigger(second=25), args=[bot, db, settings])
    try:
        if index.is_file():
            runner = web.AppRunner(create_app(settings, index=index, locks=game_locks), access_log=None)
            await runner.setup()
            port = int(os.getenv("MINIAPP_PORT", "80" if os.getenv("AMVERA") == "1" else "8080"))
            await web.TCPSite(runner, "0.0.0.0", port).start()
            log.info("Brezel Mini App listening on port %s", port)
            scheduler.add_job(
                remind_pet_care, CronTrigger(minute="*/10", second=40),
                args=[bot, db, settings, miniapp_url], max_instances=1,
            )
            if app_first:
                scheduler.add_job(
                    announce_patch, CronTrigger(minute="*", second=50),
                    args=[bot, db, settings.allowed_ids, miniapp_url], kwargs={"all_users": PATCH_VERSION == "brezel-worlds-2.0"}, max_instances=1,
                )
                try:
                    current_menu = await bot.get_chat_menu_button()
                    if not isinstance(current_menu, MenuButtonWebApp) or current_menu.web_app.url != miniapp_url or current_menu.text != "Brezel Worlds":
                        await bot.set_chat_menu_button(
                            menu_button=MenuButtonWebApp(text="Brezel Worlds", web_app=WebAppInfo(url=miniapp_url)),
                        )
                except TelegramAPIError:
                    log.warning("Telegram did not accept the Brezel Mini App menu configuration")
                try:
                    commands = [BotCommand(command="start", description="Открыть Brezel Worlds"),
                                BotCommand(command="settings", description="Настройки уведомлений")]
                    if await bot.get_my_commands() != commands:
                        await bot.set_my_commands(commands)
                except TelegramAPIError:
                    log.warning("Telegram did not accept the Brezel app commands")
        scheduler.start()
        log.info("bot started, gemini=%s", "on" if settings.has_gemini else "off")
        await dispatcher.start_polling(bot)
    finally:
        if scheduler.running:
            scheduler.shutdown(wait=False)
        if runner is not None:
            await runner.cleanup()
        await db.close()
        await bot.session.close()


if __name__ == "__main__":
    asyncio.run(main())
