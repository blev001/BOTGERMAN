from __future__ import annotations

import logging
import time

from aiogram import Bot
from aiogram.exceptions import TelegramAPIError, TelegramBadRequest, TelegramForbiddenError, TelegramRetryAfter
from aiogram.types import InlineKeyboardButton, InlineKeyboardMarkup, WebAppInfo

from app.db import Database

log = logging.getLogger(__name__)

# Change the version and message together when a release needs a Telegram announcement.
PATCH_VERSION = "2026-12-28-brezel-update"
PATCH_MESSAGE = """✨ Большое обновление Brezel: новый вид, горизонтальный режим и исправления игры!

📱 Горизонтальный режим и ноутбуки
Телефон сам переключается на удобный полноэкранный вид при повороте. На ноутбуке в настройках можно выбрать «Авто», «Вертикально» или «Горизонтально» — выбор запоминается. Переключатель 2D/3D теперь всегда под рукой в шапке главного экрана.

🎨 Новый единый стиль
Тёплые бумажные карточки, свои цвета у каждого мира и единый набор иконок. Во дворе остались три главных действия ухода, остальные собраны в раскрывающийся лист. В коллекции появились цели альбома, на главной — карточка путешествия, а учебник и прогресс оформлены как журнал.

🎈 Лошадка из шариков и задания дня
Выполни 30 ежедневных заданий в Land — и получишь уникальное розовое яйцо с голубым завитком и звёздочкой-заплаткой, а затем и все семь стадий роста с объёмной 3D-моделью. Задания дня теперь разнообразнее: каждый день по три разных задания в каждом мире с наградой 8, 12 и 16 BC.

🛠 Исправления игры
• Экзамены в Ocean теперь засчитываются во взрослое мастерство.
• Практика и разбор ошибок в Ocean считаются отдельно.
• Бонус наставника работает, только если наставник всё ещё у тебя.
• Прогресс заданий дня считается один раз — потерянные питомцы и локации не блокируются заново.
• Изображения питомцев и миниатюры коллекции стали чётче.

Прогресс, баланс, питомцы и локации сохранились."""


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
