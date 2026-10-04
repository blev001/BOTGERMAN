from __future__ import annotations

import tempfile
import unittest
from datetime import date
from pathlib import Path

from app.course import BY_ID, LESSONS, QUESTIONS, TOTAL, lesson_number, next_lesson_id
from app.db import Database
from app.gemini import parse_json_object
from app.handlers import text_or_command
from app.progress import next_streak, visible_streak
from app.render import BTN_TODAY, spoken_reply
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


if __name__ == "__main__":
    unittest.main()
