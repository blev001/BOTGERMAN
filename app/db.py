from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path

import aiosqlite


def utc_now() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


class Database:
    def __init__(self, path: Path) -> None:
        self.path = path
        self._db: aiosqlite.Connection | None = None

    async def connect(self) -> None:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self._db = await aiosqlite.connect(self.path)
        self._db.row_factory = aiosqlite.Row
        await self._db.execute("PRAGMA foreign_keys = ON")
        await self._init()

    async def close(self) -> None:
        if self._db is not None:
            await self._db.close()
            self._db = None

    @property
    def db(self) -> aiosqlite.Connection:
        if self._db is None:
            raise RuntimeError("база не открыта")
        return self._db

    async def _init(self) -> None:
        await self.db.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (
                telegram_id INTEGER PRIMARY KEY,
                name TEXT NOT NULL,
                timezone TEXT NOT NULL DEFAULT 'Europe/Moscow',
                reminder_time TEXT,
                created_at TEXT NOT NULL,
                last_reminded_on TEXT,
                streak INTEGER NOT NULL DEFAULT 0,
                last_study_on TEXT,
                talk_active INTEGER NOT NULL DEFAULT 0,
                voice_count INTEGER NOT NULL DEFAULT 0,
                voice_count_on TEXT,
                scold_enabled INTEGER NOT NULL DEFAULT 0,
                scold_after_days INTEGER NOT NULL DEFAULT 1,
                scold_time TEXT,
                scold_tone TEXT NOT NULL DEFAULT 'harsh',
                last_scolded_on TEXT,
                scold_message_ids TEXT,
                scold_waiting INTEGER NOT NULL DEFAULT 0
            );

            CREATE TABLE IF NOT EXISTS lesson_results (
                telegram_id INTEGER NOT NULL,
                lesson_id TEXT NOT NULL,
                score INTEGER NOT NULL,
                total INTEGER NOT NULL,
                finished_at TEXT NOT NULL,
                PRIMARY KEY (telegram_id, lesson_id)
            );

            CREATE TABLE IF NOT EXISTS attempts (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                telegram_id INTEGER NOT NULL,
                question_id TEXT NOT NULL,
                is_correct INTEGER NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS review_queue (
                telegram_id INTEGER NOT NULL,
                question_id TEXT NOT NULL,
                wrong_count INTEGER NOT NULL DEFAULT 1,
                PRIMARY KEY (telegram_id, question_id)
            );

            CREATE TABLE IF NOT EXISTS quiz_state (
                telegram_id INTEGER PRIMARY KEY,
                kind TEXT NOT NULL,
                then_lesson_id TEXT,
                question_ids TEXT NOT NULL,
                q_index INTEGER NOT NULL,
                correct_count INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS talk_turns (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                telegram_id INTEGER NOT NULL,
                role TEXT NOT NULL,
                content TEXT NOT NULL,
                created_at TEXT NOT NULL
            );
            """
        )
        await self._ensure_user_columns()
        await self.db.commit()

    async def _ensure_user_columns(self) -> None:
        cursor = await self.db.execute("PRAGMA table_info(users)")
        have = {row["name"] for row in await cursor.fetchall()}
        columns = (
            ("scold_enabled", "INTEGER NOT NULL DEFAULT 0"),
            ("scold_after_days", "INTEGER NOT NULL DEFAULT 1"),
            ("scold_time", "TEXT"),
            ("scold_tone", "TEXT NOT NULL DEFAULT 'harsh'"),
            ("last_scolded_on", "TEXT"),
            ("scold_message_ids", "TEXT"),
            ("scold_waiting", "INTEGER NOT NULL DEFAULT 0"),
        )
        for name, definition in columns:
            if name not in have:
                await self.db.execute(f"ALTER TABLE users ADD COLUMN {name} {definition}")

    async def get_user(self, telegram_id: int) -> dict | None:
        cursor = await self.db.execute("SELECT * FROM users WHERE telegram_id = ?", (telegram_id,))
        row = await cursor.fetchone()
        return dict(row) if row else None

    async def create_user(self, telegram_id: int, name: str, timezone_name: str = "Europe/Moscow") -> dict:
        await self.db.execute(
            """
            INSERT INTO users (telegram_id, name, timezone, created_at)
            VALUES (?, ?, ?, ?)
            """,
            (telegram_id, name, timezone_name, utc_now()),
        )
        await self.db.commit()
        user = await self.get_user(telegram_id)
        if user is None:
            raise RuntimeError("не удалось сохранить пользователя")
        return user

    async def set_reminder(self, telegram_id: int, reminder_time: str | None, timezone_name: str | None = None) -> None:
        if timezone_name is None:
            await self.db.execute(
                "UPDATE users SET reminder_time = ? WHERE telegram_id = ?",
                (reminder_time, telegram_id),
            )
        else:
            await self.db.execute(
                "UPDATE users SET reminder_time = ?, timezone = ? WHERE telegram_id = ?",
                (reminder_time, timezone_name, telegram_id),
            )
        await self.db.commit()

    async def set_timezone(self, telegram_id: int, timezone_name: str) -> None:
        await self.db.execute(
            "UPDATE users SET timezone = ? WHERE telegram_id = ?",
            (timezone_name, telegram_id),
        )
        await self.db.commit()

    async def set_talk(self, telegram_id: int, active: bool) -> None:
        await self.db.execute(
            "UPDATE users SET talk_active = ? WHERE telegram_id = ?",
            (1 if active else 0, telegram_id),
        )
        await self.db.commit()

    async def set_scold_enabled(self, telegram_id: int, enabled: bool) -> None:
        if enabled:
            await self.db.execute(
                """
                UPDATE users
                SET scold_enabled = 1,
                    scold_time = CASE
                        WHEN scold_time IS NULL OR scold_time = '' THEN '21:00'
                        ELSE scold_time
                    END
                WHERE telegram_id = ?
                """,
                (telegram_id,),
            )
        else:
            await self.db.execute(
                "UPDATE users SET scold_enabled = 0, scold_waiting = 0 WHERE telegram_id = ?",
                (telegram_id,),
            )
        await self.db.commit()

    async def set_scold_days(self, telegram_id: int, days: int) -> None:
        await self.db.execute(
            "UPDATE users SET scold_after_days = ? WHERE telegram_id = ?",
            (days, telegram_id),
        )
        await self.db.commit()

    async def set_scold_time(self, telegram_id: int, scold_time: str) -> None:
        await self.db.execute(
            "UPDATE users SET scold_time = ? WHERE telegram_id = ?",
            (scold_time, telegram_id),
        )
        await self.db.commit()

    async def set_scold_tone(self, telegram_id: int, tone: str) -> None:
        await self.db.execute(
            "UPDATE users SET scold_tone = ? WHERE telegram_id = ?",
            (tone, telegram_id),
        )
        await self.db.commit()

    async def set_scold_waiting(self, telegram_id: int, waiting: bool) -> None:
        await self.db.execute(
            "UPDATE users SET scold_waiting = ? WHERE telegram_id = ?",
            (1 if waiting else 0, telegram_id),
        )
        await self.db.commit()

    async def mark_scolded(self, telegram_id: int, day: str) -> None:
        await self.db.execute(
            "UPDATE users SET last_scolded_on = ?, scold_waiting = 1 WHERE telegram_id = ?",
            (day, telegram_id),
        )
        await self.db.commit()

    async def users_to_scold(self) -> list[dict]:
        cursor = await self.db.execute(
            """
            SELECT * FROM users
            WHERE scold_enabled = 1 AND scold_time IS NOT NULL AND scold_time != ''
            """
        )
        return [dict(row) for row in await cursor.fetchall()]

    async def remember_scold_messages(self, telegram_id: int, message_ids: list[int]) -> None:
        user = await self.get_user(telegram_id)
        current: list[int] = []
        raw = user.get("scold_message_ids") if user else None
        if raw:
            try:
                parsed = json.loads(raw)
            except json.JSONDecodeError:
                parsed = []
            if isinstance(parsed, list):
                current = [int(item) for item in parsed if isinstance(item, int)]
        current.extend(message_ids)
        await self.db.execute(
            "UPDATE users SET scold_message_ids = ?, scold_waiting = 1 WHERE telegram_id = ?",
            (json.dumps(current[-15:]), telegram_id),
        )
        await self.db.commit()

    async def mark_reminded(self, telegram_id: int, day: str) -> None:
        await self.db.execute(
            "UPDATE users SET last_reminded_on = ? WHERE telegram_id = ?",
            (day, telegram_id),
        )
        await self.db.commit()

    async def users_with_reminders(self) -> list[dict]:
        cursor = await self.db.execute(
            "SELECT * FROM users WHERE reminder_time IS NOT NULL AND reminder_time != ''"
        )
        return [dict(row) for row in await cursor.fetchall()]

    async def done_lesson_ids(self, telegram_id: int) -> set[str]:
        cursor = await self.db.execute(
            "SELECT lesson_id FROM lesson_results WHERE telegram_id = ?",
            (telegram_id,),
        )
        return {row["lesson_id"] for row in await cursor.fetchall()}

    async def save_lesson_result(self, telegram_id: int, lesson_id: str, score: int, total: int) -> None:
        await self.db.execute(
            """
            INSERT INTO lesson_results (telegram_id, lesson_id, score, total, finished_at)
            VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(telegram_id, lesson_id) DO UPDATE SET
                score = excluded.score,
                total = excluded.total,
                finished_at = excluded.finished_at
            """,
            (telegram_id, lesson_id, score, total, utc_now()),
        )
        await self.db.commit()

    async def record_answer(self, telegram_id: int, question_id: str, correct: bool) -> None:
        await self.db.execute(
            "INSERT INTO attempts (telegram_id, question_id, is_correct, created_at) VALUES (?, ?, ?, ?)",
            (telegram_id, question_id, 1 if correct else 0, utc_now()),
        )
        if correct:
            await self.db.execute(
                "DELETE FROM review_queue WHERE telegram_id = ? AND question_id = ?",
                (telegram_id, question_id),
            )
        else:
            await self.db.execute(
                """
                INSERT INTO review_queue (telegram_id, question_id, wrong_count)
                VALUES (?, ?, 1)
                ON CONFLICT(telegram_id, question_id) DO UPDATE SET
                    wrong_count = wrong_count + 1
                """,
                (telegram_id, question_id),
            )
        await self.db.commit()

    async def review_ids(self, telegram_id: int, limit: int) -> list[str]:
        cursor = await self.db.execute(
            """
            SELECT question_id FROM review_queue
            WHERE telegram_id = ?
            ORDER BY wrong_count DESC, rowid DESC
            LIMIT ?
            """,
            (telegram_id, limit),
        )
        return [row["question_id"] for row in await cursor.fetchall()]

    async def review_count(self, telegram_id: int) -> int:
        cursor = await self.db.execute(
            "SELECT COUNT(*) AS n FROM review_queue WHERE telegram_id = ?",
            (telegram_id,),
        )
        row = await cursor.fetchone()
        return int(row["n"])

    async def attempt_stats(self, telegram_id: int) -> tuple[int, int]:
        cursor = await self.db.execute(
            "SELECT COALESCE(SUM(is_correct), 0) AS ok, COUNT(*) AS n FROM attempts WHERE telegram_id = ?",
            (telegram_id,),
        )
        row = await cursor.fetchone()
        return int(row["ok"]), int(row["n"])

    async def mark_study(self, telegram_id: int, day: str, streak: int) -> None:
        await self.db.execute(
            "UPDATE users SET last_study_on = ?, streak = ? WHERE telegram_id = ?",
            (day, streak, telegram_id),
        )
        await self.db.commit()

    async def get_quiz(self, telegram_id: int) -> dict | None:
        cursor = await self.db.execute("SELECT * FROM quiz_state WHERE telegram_id = ?", (telegram_id,))
        row = await cursor.fetchone()
        if row is None:
            return None
        data = dict(row)
        data["question_ids"] = json.loads(data["question_ids"])
        return data

    async def save_quiz(
        self,
        telegram_id: int,
        kind: str,
        then_lesson_id: str | None,
        question_ids: list[str],
        q_index: int,
        correct_count: int,
    ) -> None:
        await self.db.execute(
            """
            INSERT INTO quiz_state (telegram_id, kind, then_lesson_id, question_ids, q_index, correct_count)
            VALUES (?, ?, ?, ?, ?, ?)
            ON CONFLICT(telegram_id) DO UPDATE SET
                kind = excluded.kind,
                then_lesson_id = excluded.then_lesson_id,
                question_ids = excluded.question_ids,
                q_index = excluded.q_index,
                correct_count = excluded.correct_count
            """,
            (telegram_id, kind, then_lesson_id, json.dumps(question_ids), q_index, correct_count),
        )
        await self.db.commit()

    async def clear_quiz(self, telegram_id: int) -> None:
        await self.db.execute("DELETE FROM quiz_state WHERE telegram_id = ?", (telegram_id,))
        await self.db.commit()

    async def ai_count_today(self, telegram_id: int, day: str) -> int:
        user = await self.get_user(telegram_id)
        if user is None or user["voice_count_on"] != day:
            return 0
        return int(user["voice_count"])

    async def bump_ai(self, telegram_id: int, day: str) -> None:
        current = await self.ai_count_today(telegram_id, day)
        await self.db.execute(
            "UPDATE users SET voice_count = ?, voice_count_on = ? WHERE telegram_id = ?",
            (current + 1, day, telegram_id),
        )
        await self.db.commit()

    async def add_turn(self, telegram_id: int, role: str, content: str) -> None:
        await self.db.execute(
            "INSERT INTO talk_turns (telegram_id, role, content, created_at) VALUES (?, ?, ?, ?)",
            (telegram_id, role, content, utc_now()),
        )
        await self.db.execute(
            """
            DELETE FROM talk_turns
            WHERE telegram_id = ?
              AND id NOT IN (
                SELECT id FROM talk_turns
                WHERE telegram_id = ?
                ORDER BY id DESC
                LIMIT 20
              )
            """,
            (telegram_id, telegram_id),
        )
        await self.db.commit()

    async def recent_turns(self, telegram_id: int, limit: int = 8) -> list[dict]:
        cursor = await self.db.execute(
            """
            SELECT role, content FROM talk_turns
            WHERE telegram_id = ?
            ORDER BY id DESC
            LIMIT ?
            """,
            (telegram_id, limit),
        )
        rows = [dict(row) for row in await cursor.fetchall()]
        rows.reverse()
        return rows
