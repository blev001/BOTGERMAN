from __future__ import annotations

import json
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import aiosqlite

from app.course import expand_done


def utc_now() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


class Database:
    def __init__(self, path: Path) -> None:
        self.path = path
        self._db: aiosqlite.Connection | None = None

    async def connect(self, *, initialize: bool = True) -> None:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self._db = await aiosqlite.connect(self.path)
        self._db.row_factory = aiosqlite.Row
        await self._db.execute("PRAGMA foreign_keys = ON")
        if initialize:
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
        cursor = await self.db.execute("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'week_exams'")
        self.new_exam_table = await cursor.fetchone() is None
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

            CREATE TABLE IF NOT EXISTS week_exams (
                telegram_id INTEGER NOT NULL,
                level TEXT NOT NULL,
                week INTEGER NOT NULL,
                score INTEGER NOT NULL,
                total INTEGER NOT NULL,
                passed INTEGER NOT NULL,
                finished_at TEXT NOT NULL,
                PRIMARY KEY (telegram_id, level, week)
            );

            CREATE TABLE IF NOT EXISTS phrases (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                telegram_id INTEGER NOT NULL,
                de TEXT NOT NULL,
                ru TEXT NOT NULL,
                prompt TEXT,
                source TEXT NOT NULL,
                saved INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL
            );
            """
        )
        await self._ensure_columns(
            "users",
            (
                ("scold_enabled", "INTEGER NOT NULL DEFAULT 0"),
                ("scold_after_days", "INTEGER NOT NULL DEFAULT 1"),
                ("scold_time", "TEXT"),
                ("scold_tone", "TEXT NOT NULL DEFAULT 'harsh'"),
                ("last_scolded_on", "TEXT"),
                ("scold_message_ids", "TEXT"),
                ("scold_waiting", "INTEGER NOT NULL DEFAULT 0"),
                ("level", "TEXT NOT NULL DEFAULT 'A1'"),
                ("goals", "TEXT NOT NULL DEFAULT ''"),
                ("freeze_used_on", "TEXT"),
                ("best_streak", "INTEGER NOT NULL DEFAULT 0"),
                ("last_summary_on", "TEXT"),
                ("last_missed", "TEXT"),
            ),
        )
        await self._ensure_columns(
            "lesson_results",
            (
                ("passed", "INTEGER NOT NULL DEFAULT 1"),
                ("skipped", "INTEGER NOT NULL DEFAULT 0"),
            ),
        )
        await self._ensure_columns(
            "review_queue",
            (
                ("due_on", "TEXT"),
                ("step", "INTEGER NOT NULL DEFAULT 0"),
            ),
        )
        await self._ensure_columns(
            "quiz_state",
            (
                ("missed", "TEXT"),
                ("picked", "TEXT"),
                ("exam_week", "INTEGER"),
            ),
        )

    async def _ensure_columns(self, table: str, columns: tuple[tuple[str, str], ...]) -> None:
        cursor = await self.db.execute(f"PRAGMA table_info({table})")
        have = {row["name"] for row in await cursor.fetchall()}
        for name, definition in columns:
            if name not in have:
                await self.db.execute(f"ALTER TABLE {table} ADD COLUMN {name} {definition}")
        await self.db.commit()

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

    async def done_lesson_ids(
        self, telegram_id: int, *, include_skipped: bool = True, expand_legacy: bool = True,
    ) -> set[str]:
        cursor = await self.db.execute(
            "SELECT lesson_id FROM lesson_results WHERE telegram_id = ? AND passed = 1 AND (? OR skipped = 0)",
            (telegram_id, include_skipped),
        )
        done = {row["lesson_id"] for row in await cursor.fetchall()}
        return expand_done(done) if expand_legacy else done

    async def lesson_rows(self, telegram_id: int) -> dict[str, dict]:
        cursor = await self.db.execute("SELECT * FROM lesson_results WHERE telegram_id = ?", (telegram_id,))
        return {row["lesson_id"]: dict(row) for row in await cursor.fetchall()}

    async def save_lesson_result(
        self,
        telegram_id: int,
        lesson_id: str,
        score: int,
        total: int,
        passed: bool = True,
        skipped: bool = False,
        *,
        commit: bool = True,
    ) -> None:
        await self.db.execute(
            """
            INSERT INTO lesson_results (telegram_id, lesson_id, score, total, finished_at, passed, skipped)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(telegram_id, lesson_id) DO UPDATE SET
                score = excluded.score,
                total = excluded.total,
                finished_at = excluded.finished_at,
                passed = excluded.passed,
                skipped = excluded.skipped
            WHERE excluded.passed > lesson_results.passed
               OR (excluded.passed = lesson_results.passed
                   AND excluded.score * lesson_results.total >= lesson_results.score * excluded.total)
            """,
            (telegram_id, lesson_id, score, total, utc_now(), 1 if passed else 0, 1 if skipped else 0),
        )
        if commit:
            await self.db.commit()

    async def passed_weeks(self, telegram_id: int, level: str) -> set[int]:
        cursor = await self.db.execute(
            "SELECT week FROM week_exams WHERE telegram_id = ? AND level = ? AND passed = 1",
            (telegram_id, level),
        )
        return {int(row["week"]) for row in await cursor.fetchall()}

    async def exam_rows(self, telegram_id: int, level: str) -> dict[int, dict]:
        cursor = await self.db.execute(
            "SELECT * FROM week_exams WHERE telegram_id = ? AND level = ?",
            (telegram_id, level),
        )
        return {int(row["week"]): dict(row) for row in await cursor.fetchall()}

    async def save_exam(self, telegram_id: int, level: str, week: int, score: int, total: int, passed: bool, *, commit: bool = True) -> None:
        await self.db.execute(
            """
            INSERT INTO week_exams (telegram_id, level, week, score, total, passed, finished_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(telegram_id, level, week) DO UPDATE SET
                score = excluded.score,
                total = excluded.total,
                passed = excluded.passed,
                finished_at = excluded.finished_at
            WHERE excluded.passed > week_exams.passed
               OR (excluded.passed = week_exams.passed
                   AND excluded.score * week_exams.total >= week_exams.score * excluded.total)
            """,
            (telegram_id, level, week, score, total, 1 if passed else 0, utc_now()),
        )
        if commit:
            await self.db.commit()

    async def backfill_exams(self, weeks: dict[str, dict[int, list[str]]]) -> None:
        cursor = await self.db.execute("SELECT telegram_id, lesson_id FROM lesson_results WHERE passed = 1")
        done: dict[int, set[str]] = {}
        for row in await cursor.fetchall():
            done.setdefault(int(row["telegram_id"]), set()).add(row["lesson_id"])
        for telegram_id, lessons in done.items():
            lessons = expand_done(lessons)
            for level, by_week in weeks.items():
                for week, lesson_ids in by_week.items():
                    if all(lesson_id in lessons for lesson_id in lesson_ids):
                        await self.db.execute(
                            """
                            INSERT OR IGNORE INTO week_exams
                                (telegram_id, level, week, score, total, passed, finished_at)
                            VALUES (?, ?, ?, 0, 0, 1, ?)
                            """,
                            (telegram_id, level, week, utc_now()),
                        )
        await self.db.commit()

    async def record_answer(
        self, telegram_id: int, question_id: str, correct: bool, today: str | None = None, *, commit: bool = True,
    ) -> None:
        from app.progress import schedule

        day = date.fromisoformat(today) if today else datetime.now(timezone.utc).date()
        await self.db.execute(
            "INSERT INTO attempts (telegram_id, question_id, is_correct, created_at) VALUES (?, ?, ?, ?)",
            (telegram_id, question_id, 1 if correct else 0, utc_now()),
        )
        cursor = await self.db.execute(
            "SELECT step, due_on FROM review_queue WHERE telegram_id = ? AND question_id = ?",
            (telegram_id, question_id),
        )
        row = await cursor.fetchone()
        if not correct:
            step, due = schedule(0, False, day)
            await self.db.execute(
                """
                INSERT INTO review_queue (telegram_id, question_id, wrong_count, due_on, step)
                VALUES (?, ?, 1, ?, ?)
                ON CONFLICT(telegram_id, question_id) DO UPDATE SET
                    wrong_count = wrong_count + 1,
                    due_on = excluded.due_on,
                    step = excluded.step
                """,
                (telegram_id, question_id, due, step),
            )
        elif row is not None and (not row["due_on"] or row["due_on"] <= day.isoformat()):
            step, due = schedule(int(row["step"] or 0), True, day)
            if due is None:
                await self.db.execute(
                    "DELETE FROM review_queue WHERE telegram_id = ? AND question_id = ?",
                    (telegram_id, question_id),
                )
            else:
                await self.db.execute(
                    "UPDATE review_queue SET step = ?, due_on = ? WHERE telegram_id = ? AND question_id = ?",
                    (step, due, telegram_id, question_id),
                )
        if commit:
            await self.db.commit()

    async def enqueue(self, telegram_id: int, card_id: str, today: str, *, days: int = 1, commit: bool = True) -> None:
        due = (date.fromisoformat(today) + timedelta(days=days)).isoformat()
        await self.db.execute(
            """
            INSERT OR IGNORE INTO review_queue (telegram_id, question_id, wrong_count, due_on, step)
            VALUES (?, ?, 0, ?, 0)
            """,
            (telegram_id, card_id, due),
        )
        if commit:
            await self.db.commit()

    async def review_ids(self, telegram_id: int, limit: int, today: str | None = None) -> list[str]:
        if today is None:
            cursor = await self.db.execute(
                """
                SELECT question_id FROM review_queue
                WHERE telegram_id = ?
                ORDER BY wrong_count DESC, rowid DESC
                LIMIT ?
                """,
                (telegram_id, limit),
            )
        else:
            cursor = await self.db.execute(
                """
                SELECT question_id FROM review_queue
                WHERE telegram_id = ? AND COALESCE(due_on, '') <= ?
                ORDER BY COALESCE(due_on, ''), wrong_count DESC, rowid DESC
                LIMIT ?
                """,
                (telegram_id, today, limit),
            )
        return [row["question_id"] for row in await cursor.fetchall()]

    async def review_count(self, telegram_id: int, today: str | None = None) -> int:
        if today is None:
            cursor = await self.db.execute(
                "SELECT COUNT(*) AS n FROM review_queue WHERE telegram_id = ?",
                (telegram_id,),
            )
        else:
            cursor = await self.db.execute(
                "SELECT COUNT(*) AS n FROM review_queue WHERE telegram_id = ? AND COALESCE(due_on, '') <= ?",
                (telegram_id, today),
            )
        row = await cursor.fetchone()
        return int(row["n"])

    async def attempt_stats(self, telegram_id: int, since: str | None = None) -> tuple[int, int]:
        cursor = await self.db.execute(
            """
            SELECT COALESCE(SUM(is_correct), 0) AS ok, COUNT(*) AS n FROM attempts
            WHERE telegram_id = ? AND created_at >= ?
            """,
            (telegram_id, since or ""),
        )
        row = await cursor.fetchone()
        return int(row["ok"]), int(row["n"])

    async def attempt_rows(self, telegram_id: int) -> list[tuple[str, int]]:
        cursor = await self.db.execute(
            "SELECT question_id, is_correct FROM attempts WHERE telegram_id = ?",
            (telegram_id,),
        )
        return [(row["question_id"], int(row["is_correct"])) for row in await cursor.fetchall()]

    async def top_mistakes(self, telegram_id: int, since: str, limit: int = 3) -> list[str]:
        cursor = await self.db.execute(
            """
            SELECT question_id, COUNT(*) AS n FROM attempts
            WHERE telegram_id = ? AND is_correct = 0 AND created_at >= ?
            GROUP BY question_id
            ORDER BY n DESC, MAX(id) DESC
            LIMIT ?
            """,
            (telegram_id, since, limit),
        )
        return [row["question_id"] for row in await cursor.fetchall()]

    async def lessons_passed_since(self, telegram_id: int, since: str) -> list[str]:
        cursor = await self.db.execute(
            """
            SELECT lesson_id FROM lesson_results
            WHERE telegram_id = ? AND passed = 1 AND skipped = 0 AND finished_at >= ?
            ORDER BY finished_at
            """,
            (telegram_id, since),
        )
        return [row["lesson_id"] for row in await cursor.fetchall()]

    async def mark_study(self, telegram_id: int, day: str, streak: int, freeze_used_on: str | None = None, *, commit: bool = True) -> None:
        await self.db.execute(
            """UPDATE users SET last_study_on = ?, best_streak = MAX(best_streak, streak, ?),
                      streak = ?, freeze_used_on = COALESCE(?, freeze_used_on) WHERE telegram_id = ?""",
            (day, streak, streak, freeze_used_on, telegram_id),
        )
        if commit:
            await self.db.commit()

    async def set_level(self, telegram_id: int, level: str, *, commit: bool = True) -> None:
        await self.db.execute("UPDATE users SET level = ? WHERE telegram_id = ?", (level, telegram_id))
        if commit:
            await self.db.commit()

    async def set_name(self, telegram_id: int, name: str) -> None:
        await self.db.execute("UPDATE users SET name = ? WHERE telegram_id = ?", (name, telegram_id))
        await self.db.commit()

    async def set_goals(self, telegram_id: int, goals: list[str]) -> None:
        await self.db.execute(
            "UPDATE users SET goals = ? WHERE telegram_id = ?",
            (",".join(goals), telegram_id),
        )
        await self.db.commit()

    async def set_last_missed(self, telegram_id: int, card_ids: list[str]) -> None:
        await self.db.execute(
            "UPDATE users SET last_missed = ? WHERE telegram_id = ?",
            (json.dumps(card_ids), telegram_id),
        )
        await self.db.commit()

    async def mark_summary(self, telegram_id: int, day: str) -> None:
        await self.db.execute("UPDATE users SET last_summary_on = ? WHERE telegram_id = ?", (day, telegram_id))
        await self.db.commit()

    async def add_phrase(self, telegram_id: int, de: str, ru: str, prompt: str | None, source: str) -> int:
        cursor = await self.db.execute(
            "INSERT INTO phrases (telegram_id, de, ru, prompt, source, created_at) VALUES (?, ?, ?, ?, ?, ?)",
            (telegram_id, de, ru, prompt, source, utc_now()),
        )
        await self.db.commit()
        return int(cursor.lastrowid)

    async def get_phrase(self, telegram_id: int, phrase_id: int) -> dict | None:
        cursor = await self.db.execute(
            "SELECT * FROM phrases WHERE telegram_id = ? AND id = ?",
            (telegram_id, phrase_id),
        )
        row = await cursor.fetchone()
        return dict(row) if row else None

    async def save_phrase(self, telegram_id: int, phrase_id: int, today: str) -> bool:
        phrase = await self.get_phrase(telegram_id, phrase_id)
        if phrase is None:
            return False
        await self.db.execute("UPDATE phrases SET saved = 1 WHERE id = ?", (phrase_id,))
        await self.db.commit()
        await self.enqueue(telegram_id, f"p.{phrase_id}", today)
        return True

    async def saved_phrases(self, telegram_id: int, limit: int = 10) -> list[dict]:
        cursor = await self.db.execute(
            "SELECT * FROM phrases WHERE telegram_id = ? AND saved = 1 ORDER BY id DESC LIMIT ?",
            (telegram_id, limit),
        )
        return [dict(row) for row in await cursor.fetchall()]

    async def get_quiz(self, telegram_id: int) -> dict | None:
        cursor = await self.db.execute("SELECT * FROM quiz_state WHERE telegram_id = ?", (telegram_id,))
        row = await cursor.fetchone()
        if row is None:
            return None
        data = dict(row)
        data["question_ids"] = json.loads(data["question_ids"])
        data["missed"] = json.loads(data.get("missed") or "[]")
        data["picked"] = json.loads(data.get("picked") or "[]")
        return data

    async def save_quiz(
        self,
        telegram_id: int,
        kind: str,
        then_lesson_id: str | None,
        question_ids: list[str],
        q_index: int,
        correct_count: int,
        missed: list[str] | None = None,
        picked: list[int] | None = None,
        exam_week: int | None = None,
    ) -> None:
        await self.db.execute(
            """
            INSERT INTO quiz_state
                (telegram_id, kind, then_lesson_id, question_ids, q_index, correct_count, missed, picked, exam_week)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(telegram_id) DO UPDATE SET
                kind = excluded.kind,
                then_lesson_id = excluded.then_lesson_id,
                question_ids = excluded.question_ids,
                q_index = excluded.q_index,
                correct_count = excluded.correct_count,
                missed = excluded.missed,
                picked = excluded.picked,
                exam_week = excluded.exam_week
            """,
            (
                telegram_id,
                kind,
                then_lesson_id,
                json.dumps(question_ids),
                q_index,
                correct_count,
                json.dumps(missed or []),
                json.dumps(picked or []),
                exam_week,
            ),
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

    async def reserve_ai(self, telegram_id: int, day: str, limit: int) -> bool:
        if limit <= 0:
            return False
        cursor = await self.db.execute(
            """
            UPDATE users
            SET voice_count = CASE WHEN voice_count_on = ? THEN voice_count + 1 ELSE 1 END,
                voice_count_on = ?
            WHERE telegram_id = ? AND (voice_count_on IS NOT ? OR voice_count < ?)
            """,
            (day, day, telegram_id, day, limit),
        )
        await self.db.commit()
        return cursor.rowcount == 1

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
