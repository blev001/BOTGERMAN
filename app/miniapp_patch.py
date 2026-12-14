from __future__ import annotations

import logging
import time

from aiogram import Bot
from aiogram.exceptions import TelegramAPIError, TelegramBadRequest, TelegramForbiddenError, TelegramRetryAfter
from aiogram.types import InlineKeyboardButton, InlineKeyboardMarkup, WebAppInfo

from app.db import Database

log = logging.getLogger(__name__)

# Change the version and message together when a release needs a Telegram announcement.
PATCH_VERSION = "brezel-worlds-2.0"
PATCH_MESSAGE = """🥨 BREZEL WORLDS 2.0  ·  Два мира в одной игре

Сегодня у конюшни появился выход к океану. В левом верхнем углу игры нажми 🐴 Land и выбери 🐠 Ocean. Там уже ждёт первое яйцо. А когда захочешь вернуться, твоя лошадь, уроки немецкого и вся коллекция будут на месте.

🎙 Сможешь провести встречу на английском?
Представь, что релиз в пятницу, а тестировщикам нужен ещё день. Как сказать об этом заказчику, услышать команду и договориться о новом плане?

В Ocean тебя ждут 96 ситуаций от B1 до C1. Вспоминай грамматику, собирай фразы, слушай, отвечай голосом и пробуй вести встречи. Есть тренировки по работе в IT, разговоры о жизни, разбор ошибок, повторения и 12 зачётов.

🫧 Загляни под воду
От Мальдив до льдов Арктики, от Волги до озера на Луне. В Ocean 38 локаций, 54 питомца и 30 украшений. Вырасти малька, попробуй приручить мегалодона и отыщи космическую рыбку. Включи 3D и проведи по воде, чтобы сменить ракурс.

🐴 Новости Land
В магазине появились ещё десять питомцев, десять попон и путешествия по Греции и Москве. У всех 70 мест в Land теперь есть объёмные сцены. Поверни камеру у Кёльнского собора или посмотри на отражения в воде у моста Обербаумбрюкке.
🎪 У питомца теперь три тренировки в день. Запоминай команды и дай ему время закончить номер. Если повезёт, он сам покажет любимый трюк во дворе.

🛍 Открываем магазин
Занимайся в любом мире и зарабатывай до 30 Bretzel Coin в день. Кошелёк общий. Выбирай корм, яйца, локации, наряды или билет на колесо фортуны. По вторникам и субботам на одну из категорий действует скидка 20%.

🎡 За третье вращение в Land получишь Патриаршие пруды в дополнение к выигрышу. Для жетона за 100 дней можно делать перерывы.

👑 У каждой награды есть редкость. Попробуй фильтр «Легендарная» и выбери следующую цель. За все 15 трюков в Land тебя ждут лошадь-клоун и цирковая попона.

🎵 У игры новое звучание. Громкость игры и музыки можно настроить в разделе «Прогресс».

С чего начнёшь сегодня — с немецкого во дворе или с первого заплыва в Ocean?"""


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
