from __future__ import annotations

import asyncio
import logging
from datetime import datetime
from zoneinfo import ZoneInfo

from aiogram import Bot, Dispatcher
from aiogram import BaseMiddleware
from aiogram.exceptions import TelegramForbiddenError
from aiogram.fsm.storage.memory import MemoryStorage
from aiogram.types import CallbackQuery, Message, TelegramObject
from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.cron import CronTrigger

from app.config import Settings, load_settings
from app.course import QUESTIONS, next_lesson_id
from app.db import Database
from app.handlers import router
from app.keyboards import start_keyboard
from app.render import reminder_body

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
                await event.answer("Этот бот закрыт для вашего аккаунта.")
            elif isinstance(event, CallbackQuery):
                await event.answer("Нет доступа", show_alert=True)
            return None
        return await handler(event, data)


async def remind_all(bot: Bot, db: Database) -> None:
    for user in await db.users_with_reminders():
        try:
            zone = ZoneInfo(user["timezone"])
        except Exception:
            log.warning("bad timezone for %s", user["telegram_id"])
            continue
        now = datetime.now(zone)
        if now.strftime("%H:%M") != user["reminder_time"]:
            continue
        today = now.date().isoformat()
        if user["last_reminded_on"] == today:
            continue
        done = await db.done_lesson_ids(user["telegram_id"])
        upcoming = next_lesson_id(done)
        try:
            await bot.send_message(
                user["telegram_id"],
                reminder_body(user["name"], upcoming),
                reply_markup=start_keyboard(),
            )
        except TelegramForbiddenError:
            log.info("user %s blocked the bot", user["telegram_id"])
            continue
        except Exception:
            log.exception("reminder failed for %s", user["telegram_id"])
            continue
        await db.mark_reminded(user["telegram_id"], today)


async def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    settings = load_settings()
    if not settings.bot_token:
        raise SystemExit("В .env нет BOT_TOKEN. Создайте бота у @BotFather и вставьте токен.")
    if not QUESTIONS:
        raise SystemExit("Курс пустой.")
    db = Database(settings.db_path)
    await db.connect()
    bot = Bot(token=settings.bot_token)
    dispatcher = Dispatcher(storage=MemoryStorage())
    middleware = ContextMiddleware(db, settings)
    dispatcher.message.middleware(middleware)
    dispatcher.callback_query.middleware(middleware)
    dispatcher.include_router(router)
    scheduler = AsyncIOScheduler()
    scheduler.add_job(remind_all, CronTrigger(second=10), args=[bot, db])
    scheduler.start()
    log.info("bot started, gemini=%s", "on" if settings.has_gemini else "off")
    try:
        await dispatcher.start_polling(bot)
    finally:
        scheduler.shutdown(wait=False)
        await db.close()
        await bot.session.close()


if __name__ == "__main__":
    asyncio.run(main())
