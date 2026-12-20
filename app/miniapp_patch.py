from __future__ import annotations

import logging
import time

from aiogram import Bot
from aiogram.exceptions import TelegramAPIError, TelegramBadRequest, TelegramForbiddenError, TelegramRetryAfter
from aiogram.types import InlineKeyboardButton, InlineKeyboardMarkup, WebAppInfo

from app.db import Database

log = logging.getLogger(__name__)

# Change the version and message together when a release needs a Telegram announcement.
PATCH_VERSION = "2026-12-20-ocean-billionaire"
PATCH_MESSAGE = """🎩 В Brezel появилась Лошадь-миллиардер!

Заработай 1 000 BC в Land и Ocean в сумме. Яйцо появится в коллекции Land автоматически. Монеты можно тратить по пути. Из прошлых заработков мы учли баланс и те траты, которые удалось восстановить.

🌊 Все 96 уроков Ocean стали сложнее. Теперь на B1, B2 и C1 ты слушаешь коллегу, разбираешь, что он имел в виду, и отвечаешь по-английски голосом или текстом. После ответа увидишь разбор на русском. Обновили и экзамены. Пройденные уроки и результаты сохранились.

🎁 За задания дня теперь сразу приходят 30 BC и уведомление. Пройди занятие, позаботься о питомце и потренируй с ним трюк. Если сделаешь это в обоих мирах, получишь 60 BC за день.

✨ А вечером загляни на Патриаршие пруды. На верандах горят огни, у воды собираются компании. Самое время выгулять цилиндр!"""


async def announce_patch(bot: Bot, db: Database, allowed_ids: frozenset[int], url: str, *, all_users: bool = False) -> None:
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
                SELECT ?, telegram_id FROM users WHERE ? OR EXISTS
                (SELECT 1 FROM miniapp_game g WHERE g.telegram_id=users.telegram_id AND g.notifications=1)
            """, (PATCH_VERSION, all_users))
        await delivery.db.commit()
        if activated.rowcount:
            log.info("Brezel patch %s activated for %s subscribers", PATCH_VERSION, recipients.rowcount)

        markup = InlineKeyboardMarkup(inline_keyboard=[
            [InlineKeyboardButton(text="Открыть Brezel Worlds", web_app=WebAppInfo(url=url))],
        ])
        now = int(time.time())
        pending = await delivery.db.execute("""
            SELECT telegram_id FROM miniapp_patch_delivery
            LEFT JOIN miniapp_game USING (telegram_id)
            WHERE version=? AND finished=0 AND ready_at<=? AND (? OR notifications=1)
        """, (PATCH_VERSION, now, all_users))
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
                  AND (? OR EXISTS (SELECT 1 FROM miniapp_game WHERE telegram_id=? AND notifications=1))
            """, (lease, PATCH_VERSION, telegram_id, now, all_users, telegram_id))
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
