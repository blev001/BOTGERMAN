from __future__ import annotations

import logging
import time

from aiogram import Bot
from aiogram.exceptions import TelegramAPIError, TelegramBadRequest, TelegramForbiddenError, TelegramRetryAfter
from aiogram.types import InlineKeyboardButton, InlineKeyboardMarkup, WebAppInfo

from app.db import Database

log = logging.getLogger(__name__)

# Change the version and message together when a release needs a Telegram announcement.
PATCH_VERSION = "2026-11-29-practice-collection"
PATCH_MESSAGE = (
    "Обновление Brezel 🐴\n\n"
    "• За слова по картинкам и повторения теперь можно получить девять новых питомцев. "
    "Самое редкое яйцо — азиатский слон.\n"
    "• Новые попоны открываются за карточки, повторения, переписки и дополнительные голосовые задания.\n"
    "• В коллекции появились три московские локации: «Азбука вкуса» на проспекте Мира, "
    "Ozon на Бочкова и ЖК iLove у Алексеевской. Условия открытия видны на карточках."
)


async def announce_patch(bot: Bot, db: Database, allowed_ids: frozenset[int], url: str) -> None:
    delivery = Database(db.path)
    try:
        await delivery.connect(initialize=False)
        await delivery.db.executescript("""
            CREATE TABLE IF NOT EXISTS miniapp_patches (
                version TEXT PRIMARY KEY
            );
            CREATE TABLE IF NOT EXISTS miniapp_patch_delivery (
                version TEXT NOT NULL REFERENCES miniapp_patches(version),
                telegram_id INTEGER NOT NULL,
                ready_at INTEGER NOT NULL DEFAULT 0,
                finished INTEGER NOT NULL DEFAULT 0,
                PRIMARY KEY (version, telegram_id)
            );
        """)
        activated = await delivery.db.execute("INSERT OR IGNORE INTO miniapp_patches VALUES (?)", (PATCH_VERSION,))
        if activated.rowcount:
            recipients = await delivery.db.execute("""
                INSERT INTO miniapp_patch_delivery (version, telegram_id)
                SELECT ?, telegram_id FROM miniapp_game WHERE notifications=1
            """, (PATCH_VERSION,))
        await delivery.db.commit()
        if activated.rowcount:
            log.info("Brezel patch %s activated for %s subscribers", PATCH_VERSION, recipients.rowcount)

        markup = InlineKeyboardMarkup(inline_keyboard=[
            [InlineKeyboardButton(text="Открыть Brezel", web_app=WebAppInfo(url=url))],
        ])
        now = int(time.time())
        pending = await delivery.db.execute("""
            SELECT telegram_id FROM miniapp_patch_delivery
            JOIN miniapp_game USING (telegram_id)
            WHERE version=? AND finished=0 AND ready_at<=? AND notifications=1
        """, (PATCH_VERSION, now))
        sent = 0
        for row in await pending.fetchall():
            telegram_id = row["telegram_id"]
            if allowed_ids and telegram_id not in allowed_ids:
                continue
            now = int(time.time())
            lease = now + 300
            claim = await delivery.db.execute("""
                UPDATE miniapp_patch_delivery SET ready_at=?
                WHERE version=? AND telegram_id=? AND finished=0 AND ready_at<=?
                  AND EXISTS (SELECT 1 FROM miniapp_game WHERE telegram_id=? AND notifications=1)
            """, (lease, PATCH_VERSION, telegram_id, now, telegram_id))
            await delivery.db.commit()
            if claim.rowcount != 1:
                continue
            retry_at = 0
            throttled = False
            try:
                await bot.send_message(telegram_id, PATCH_MESSAGE, reply_markup=markup)
            except (TelegramBadRequest, TelegramForbiddenError):
                log.info("Brezel patch %s could not be delivered to %s", PATCH_VERSION, telegram_id)
            except TelegramRetryAfter as error:
                retry_at = int(time.time()) + error.retry_after
                throttled = True
            except TelegramAPIError:
                retry_at = int(time.time()) + 600
                log.warning("Brezel patch %s scheduled for retry", PATCH_VERSION)
            else:
                sent += 1
            await delivery.db.execute("""
                UPDATE miniapp_patch_delivery SET ready_at=?, finished=?
                WHERE version=? AND telegram_id=? AND ready_at=?
            """, (retry_at, int(not retry_at), PATCH_VERSION, telegram_id, lease))
            await delivery.db.commit()
            if throttled:
                break
        if sent:
            log.info("Brezel patch %s delivered to %s subscribers", PATCH_VERSION, sent)
    finally:
        await delivery.close()
