from __future__ import annotations

import tempfile
import unittest
from datetime import date
from pathlib import Path

import aiosqlite

from app.course import BY_ID, LESSONS, QUESTIONS, TOTAL, lesson_number, next_lesson_id
from app.db import Database
from app.gemini import parse_json_object
from app.handlers import text_or_command
from app.progress import missed_days, next_streak, should_scold, visible_streak
from app.render import BTN_TODAY, scold_comeback, scold_pack, spoken_reply
from app.scold import replies_to_scold
from app.speech import script_de, script_ru


class CourseTest(unittest.TestCase):
    def test_size(self) -> None:
        self.assertEqual(TOTAL, 36)
        self.assertEqual(len(QUESTIONS), 144)
        self.assertEqual(lesson_number("l01"), 1)
        self.assertEqual(lesson_number("l36"), 36)

    def test_next_lesson(self) -> None:
        self.assertEqual(next_lesson_id(set()), "l01")
        self.assertEqual(next_lesson_id({"l01"}), "l02")
        self.assertIsNone(next_lesson_id({lesson["id"] for lesson in LESSONS}))

    def test_known_facts(self) -> None:
        half = QUESTIONS["q2301"]
        self.assertEqual(half["options"][half["answer"]], "8:30")
        ukraine = QUESTIONS["q0802"]
        self.assertIn("aus der Ukraine", ukraine["options"][ukraine["answer"]])
        self.assertIn("Anmeldung", BY_ID["l35"]["title_de"])

    def test_scripts_cover_words(self) -> None:
        lesson = BY_ID["l01"]
        german = script_de(lesson)
        russian = script_ru(lesson)
        self.assertIn("Guten Tag", german)
        self.assertIn("Добрый день", russian)

    def test_menu_filter(self) -> None:
        check = text_or_command("today", BTN_TODAY)

        class Msg:
            def __init__(self, text: str) -> None:
                self.text = text

        self.assertTrue(check(Msg("Сегодня")))
        self.assertTrue(check(Msg("/today")))
        self.assertTrue(check(Msg("/today@GermanBot")))
        self.assertFalse(check(Msg("привет")))


class ProgressTest(unittest.TestCase):
    def test_streak(self) -> None:
        today = date(2026, 10, 4)
        self.assertEqual(next_streak(0, None, today), 1)
        self.assertEqual(next_streak(3, "2026-10-04", today), 3)
        self.assertEqual(next_streak(3, "2026-10-03", today), 4)
        self.assertEqual(next_streak(3, "2026-10-01", today), 1)
        self.assertEqual(visible_streak(4, "2026-10-02", today), 0)
        self.assertEqual(visible_streak(4, "2026-10-03", today), 4)

    def test_scold_when_lesson_missed(self) -> None:
        today = date(2026, 10, 4)
        self.assertEqual(missed_days("2026-10-04", None, today), 0)
        self.assertEqual(missed_days("2026-10-02", None, today), 2)
        self.assertEqual(missed_days(None, "2026-10-03T12:00:00+00:00", today), 1)
        user = {
            "scold_enabled": 1,
            "scold_time": "21:00",
            "last_scolded_on": None,
            "scold_after_days": 1,
            "last_study_on": "2026-10-03",
            "created_at": "2026-09-01T00:00:00+00:00",
        }
        self.assertTrue(should_scold(user, today, "21:00"))
        self.assertFalse(should_scold(user, today, "20:00"))
        user["last_scolded_on"] = "2026-10-04"
        self.assertFalse(should_scold(user, today, "21:00"))
        user["last_scolded_on"] = None
        user["scold_after_days"] = 2
        self.assertFalse(should_scold(user, today, "21:00"))
        user["last_study_on"] = "2026-10-04"
        user["scold_after_days"] = 1
        self.assertFalse(should_scold(user, today, "21:00"))
        user["scold_enabled"] = 0
        user["last_study_on"] = None
        self.assertFalse(should_scold(user, today, "21:00"))

    def test_scold_pack_is_bilingual(self) -> None:
        harsh = scold_pack("Тимур", 1, "harsh", "l01")
        self.assertIn("Verdammt", harsh["de"])
        self.assertIn("Чёрт", harsh["ru"])
        self.assertIn("Тимур", harsh["de"])
        self.assertIn("Тимур", harsh["ru"])
        self.assertIn(harsh["de"], harsh["text"])
        self.assertIn(harsh["ru"], harsh["text"])
        self.assertIn("Begrüßung", harsh["text"])
        mild = scold_pack("Анна", 1, "mild", None)
        self.assertNotIn("Verdammt", mild["de"])
        self.assertIn("Анна", mild["ru"])
        german, russian = scold_comeback("harsh", 0)
        self.assertTrue(german)
        self.assertTrue(russian)
        self.assertNotEqual(german, russian)

    def test_spoken_reply(self) -> None:
        text = spoken_reply(
            {
                "reply_de": "Guten Tag.",
                "correction_de": "Ich heiße Anna.",
                "model_de": "Ich heiße Anna.",
            }
        )
        self.assertIn("Guten Tag.", text)
        self.assertIn("Besser: Ich heiße Anna.", text)
        self.assertEqual(text.count("Ich heiße Anna."), 1)


class GeminiParseTest(unittest.TestCase):
    def test_fenced_json(self) -> None:
        data = parse_json_object('```json\n{"reply_de": "Hallo."}\n```')
        self.assertEqual(data["reply_de"], "Hallo.")


class DatabaseTest(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.db = Database(Path(self.tmp.name) / "bot.db")
        await self.db.connect()

    async def asyncTearDown(self) -> None:
        await self.db.close()
        self.tmp.cleanup()

    async def test_answer_and_review(self) -> None:
        user = await self.db.create_user(1, "Тимур")
        self.assertEqual(user["name"], "Тимур")
        await self.db.record_answer(1, "q0101", False)
        await self.db.record_answer(1, "q0101", False)
        self.assertEqual(await self.db.review_ids(1, 5), ["q0101"])
        self.assertEqual(await self.db.review_count(1), 1)
        correct, total = await self.db.attempt_stats(1)
        self.assertEqual((correct, total), (0, 2))
        await self.db.record_answer(1, "q0101", True)
        self.assertEqual(await self.db.review_ids(1, 5), [])
        await self.db.save_lesson_result(1, "l01", 3, 4)
        self.assertEqual(await self.db.done_lesson_ids(1), {"l01"})
        await self.db.save_quiz(1, "lesson", None, ["q0101", "q0102"], 1, 1)
        quiz = await self.db.get_quiz(1)
        self.assertIsNotNone(quiz)
        assert quiz is not None
        self.assertEqual(quiz["question_ids"], ["q0101", "q0102"])
        await self.db.set_reminder(1, "09:30", "Europe/Berlin")
        fresh = await self.db.get_user(1)
        assert fresh is not None
        self.assertEqual(fresh["reminder_time"], "09:30")
        self.assertEqual(fresh["timezone"], "Europe/Berlin")
        self.assertEqual(await self.db.ai_count_today(1, "2026-10-04"), 0)
        await self.db.bump_ai(1, "2026-10-04")
        self.assertEqual(await self.db.ai_count_today(1, "2026-10-04"), 1)
        self.assertEqual(await self.db.ai_count_today(1, "2026-10-05"), 0)

    async def test_scold_settings_and_reply_ids(self) -> None:
        await self.db.create_user(2, "Оля")
        fresh = await self.db.get_user(2)
        assert fresh is not None
        self.assertEqual(fresh["scold_enabled"], 0)
        self.assertEqual(fresh["scold_tone"], "harsh")
        await self.db.set_scold_enabled(2, True)
        await self.db.set_scold_days(2, 2)
        await self.db.set_scold_tone(2, "mild")
        await self.db.remember_scold_messages(2, [10, 11])
        fresh = await self.db.get_user(2)
        assert fresh is not None
        self.assertEqual(fresh["scold_time"], "21:00")
        self.assertEqual(fresh["scold_after_days"], 2)
        self.assertEqual(fresh["scold_tone"], "mild")
        self.assertEqual(fresh["scold_waiting"], 1)
        self.assertTrue(replies_to_scold(fresh, 11))
        self.assertFalse(replies_to_scold(fresh, 99))
        due = await self.db.users_to_scold()
        self.assertEqual([row["telegram_id"] for row in due], [2])
        await self.db.mark_scolded(2, "2026-10-04")
        fresh = await self.db.get_user(2)
        assert fresh is not None
        self.assertEqual(fresh["last_scolded_on"], "2026-10-04")
        await self.db.set_scold_enabled(2, False)
        fresh = await self.db.get_user(2)
        assert fresh is not None
        self.assertEqual(fresh["scold_waiting"], 0)
        self.assertEqual(await self.db.users_to_scold(), [])

    async def test_old_database_gains_scold_columns(self) -> None:
        path = Path(self.tmp.name) / "old.db"
        async with aiosqlite.connect(path) as raw:
            await raw.execute(
                """
                CREATE TABLE users (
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
                    voice_count_on TEXT
                )
                """
            )
            await raw.execute(
                "INSERT INTO users (telegram_id, name, created_at) VALUES (7, 'Оля', '2026-10-01T00:00:00+00:00')"
            )
            await raw.commit()
        old = Database(path)
        await old.connect()
        try:
            user = await old.get_user(7)
            assert user is not None
            self.assertEqual(user["scold_enabled"], 0)
            self.assertEqual(user["scold_tone"], "harsh")
            await old.set_scold_enabled(7, True)
            user = await old.get_user(7)
            assert user is not None
            self.assertEqual(user["scold_time"], "21:00")
        finally:
            await old.close()


if __name__ == "__main__":
    unittest.main()
