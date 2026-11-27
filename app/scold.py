from __future__ import annotations

import json
import logging
import random
from datetime import date

from aiogram import Bot
from aiogram.exceptions import TelegramForbiddenError
from aiogram.types import BufferedInputFile

from app.config import Settings
from app.db import Database
from app.gemini import Gemini, GeminiError
from app.keyboards import start_keyboard
from app.progress import missed_days
from app.render import scold_comeback, scold_reply_text, scold_tone
from app.speech import synthesize_pairs

log = logging.getLogger(__name__)


def marmalade_scold(settings: Settings, user: dict) -> bool:
    return (
        settings.marmalade_user_id is not None
        and user["telegram_id"] == settings.marmalade_user_id
        and bool(user.get("scold_enabled"))
        and scold_tone(user.get("scold_tone")) == "harsh"
    )


def scold_message_ids(user: dict) -> set[int]:
    raw = user.get("scold_message_ids")
    if not raw:
        return set()
    try:
        parsed = json.loads(raw)
    except json.JSONDecodeError:
        return set()
    if not isinstance(parsed, list):
        return set()
    return {int(item) for item in parsed if isinstance(item, int)}


def replies_to_scold(user: dict, reply_message_id: int | None) -> bool:
    if reply_message_id is None:
        return False
    return reply_message_id in scold_message_ids(user)


async def send_bilingual(bot: Bot, db: Database, telegram_id: int, german: str, russian: str, text: str) -> bool:
    try:
        sent = await bot.send_message(telegram_id, text, reply_markup=start_keyboard())
    except TelegramForbiddenError:
        log.info("user %s blocked the bot", telegram_id)
        return False
    ids = [sent.message_id]
    await bot.send_chat_action(telegram_id, "record_voice")
    try:
        audio = await synthesize_pairs([(german[:500], russian[:500])], slow=False)
        voice = await bot.send_voice(
            telegram_id,
            BufferedInputFile(audio, filename="scold.ogg"),
            caption="По-немецки, потом по-русски",
        )
        ids.append(voice.message_id)
    except TelegramForbiddenError:
        log.info("user %s blocked the bot", telegram_id)
    except Exception:
        log.exception("scold voice failed for %s", telegram_id)
    await db.remember_scold_messages(telegram_id, ids)
    return True


async def answer_scold(
    bot: Bot,
    db: Database,
    settings: Settings,
    user: dict,
    text: str | None,
    audio: bytes | None,
    today_iso: str,
) -> None:
    tone = scold_tone(user.get("scold_tone"))
    marmalade = marmalade_scold(settings, user)
    german, russian = scold_comeback(tone, random.randrange(2), marmalade=marmalade)
    missed = missed_days(user.get("last_study_on"), user.get("created_at"), date.fromisoformat(today_iso))
    if not marmalade and settings.has_gemini and (text or audio) and await db.reserve_ai(
        user["telegram_id"], today_iso, settings.gemini_daily_limit,
    ):
        try:
            data = await Gemini(settings).scold(user["name"], tone, missed, text, audio)
        except GeminiError:
            log.exception("scold reply failed")
        else:
            if data["reply_de"] and data["reply_ru"]:
                german, russian = data["reply_de"], data["reply_ru"]
    await send_bilingual(bot, db, user["telegram_id"], german, russian, scold_reply_text(german, russian))
