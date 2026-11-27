from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite"
load_dotenv(ROOT / ".env")


@dataclass(frozen=True)
class Settings:
    bot_token: str
    gemini_api_key: str
    gemini_model: str
    gemini_daily_limit: int
    allowed_ids: frozenset[int]
    db_path: Path
    marmalade_user_id: int | None = None

    @property
    def has_gemini(self) -> bool:
        return bool(self.gemini_api_key)


def _storage_root() -> Path:
    if os.getenv("AMVERA") == "1":
        return Path("/data")
    return ROOT / "data"


def load_settings() -> Settings:
    raw_ids = os.getenv("ALLOWED_TELEGRAM_IDS", "").strip()
    allowed: set[int] = set()
    if raw_ids:
        allowed = {int(part.strip()) for part in raw_ids.split(",") if part.strip()}
    limit = int(os.getenv("GEMINI_DAILY_LIMIT", os.getenv("VOICE_DAILY_LIMIT", "40")))
    root = _storage_root()
    marmalade_id = os.getenv("SCOLD_MARMALADE_USER_ID", "").strip()
    return Settings(
        bot_token=os.getenv("BOT_TOKEN", "").strip(),
        gemini_api_key=os.getenv("GEMINI_API_KEY", "").strip(),
        gemini_model=os.getenv("GEMINI_MODEL", DEFAULT_GEMINI_MODEL).strip() or DEFAULT_GEMINI_MODEL,
        gemini_daily_limit=limit,
        allowed_ids=frozenset(allowed),
        db_path=root / "bot.db",
        marmalade_user_id=int(marmalade_id) if marmalade_id.isascii() and marmalade_id.isdecimal() else None,
    )
