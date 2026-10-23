from __future__ import annotations

import tempfile
import unittest
from datetime import date
from pathlib import Path

import aiosqlite

from app import cards
from app.course import BY_ID, LESSONS, LEVELS, QUESTIONS, TOTAL, lesson_number, next_lesson_id
from app.db import Database
from app.gemini import parse_json_object
from app.handlers import text_or_command
from app.plan import WEEKS, next_step, pass_mark
from app.progress import advance_streak, missed_days, next_streak, schedule, should_scold, visible_streak
from app.render import BTN_TODAY, lesson_text, scold_comeback, scold_pack, spoken_reply
from app.scold import replies_to_scold
from app.translit import tr_line, transcribe, with_tr
from app import speech
from app.speech import script_mix


class CourseTest(unittest.TestCase):
    def test_size(self) -> None:
        self.assertEqual(TOTAL, 36)
        self.assertEqual({level: len(items) for level, items in LEVELS.items()}, {"A1": 36, "A2": 36, "B1": 36})
        self.assertEqual(len(QUESTIONS), 432)
        self.assertEqual(lesson_number("l01"), 1)
        self.assertEqual(lesson_number("l36"), 36)
        self.assertEqual(lesson_number("a2l01"), 1)
        self.assertEqual(lesson_number("b1l36"), 36)

    def test_levels_start_fresh(self) -> None:
        self.assertEqual(next_lesson_id(set(), "A2"), "a2l01")
        self.assertEqual(next_lesson_id({"l01"}, "B1"), "b1l01")

    def test_lessons_fit_telegram_message(self) -> None:
        for lesson in LESSONS:
            with self.subTest(lesson=lesson["id"]):
                units = len(lesson_text(lesson).encode("utf-16-le")) // 2
                self.assertLessEqual(units, 4096)

    def test_next_lesson(self) -> None:
        self.assertEqual(next_lesson_id(set()), "l01")
        self.assertEqual(next_lesson_id({"l01"}), "l02")
        self.assertIsNone(next_lesson_id({lesson["id"] for lesson in LESSONS}))

    def test_steps_need_weekly_exam(self) -> None:
        week_one = set(WEEKS["A1"][1])
        self.assertEqual(next_step("A1", set(), set()), ("lesson", "l01"))
        self.assertEqual(next_step("A1", week_one, set()), ("exam", 1))
        self.assertEqual(next_step("A1", week_one, {1}), ("lesson", "l04"))
        everything = {lesson["id"] for lesson in LEVELS["A1"]}
        self.assertEqual(next_step("A1", everything, set(range(1, 12))), ("exam", 12))
        self.assertIsNone(next_step("A1", everything, set(range(1, 13))))
        self.assertEqual(pass_mark(4), 3)
        self.assertEqual(pass_mark(5), 4)
        self.assertEqual(pass_mark(8), 6)

    def test_answers_are_not_always_first(self) -> None:
        from app.keyboards import quiz_keyboard

        question = cards.card("q0101")
        assert question is not None
        seen = set()
        for _ in range(30):
            first = quiz_keyboard(question).inline_keyboard[0][0].callback_data
            seen.add(first)
        self.assertGreater(len(seen), 1)


class CardsTest(unittest.TestCase):
    def test_every_lesson_has_extra_cards(self) -> None:
        for lesson in LESSONS:
            self.assertTrue(cards.extras_for(lesson["id"]), lesson["id"])
            self.assertEqual(len(cards.of_kind(lesson["id"], "d")), 3)

    def test_typed_answers(self) -> None:
        word = {"de": "der Vorname", "ru": "имя", "lenient": False}
        self.assertEqual(cards.grade_text(word, "Der Vorname"), "ok")
        self.assertEqual(cards.grade_text(word, "Vorname"), "article")
        self.assertEqual(cards.grade_text(word, "die Vorname"), "no")
        self.assertEqual(cards.grade_text(word, "der Vornahme"), "close")
        long = {"de": "die Meldebescheinigung", "ru": "", "lenient": False}
        self.assertEqual(cards.grade_text(long, "der Meldebescheinigung"), "no")
        umlaut = {"de": "Grüß Gott", "ru": "", "lenient": False}
        self.assertEqual(cards.grade_text(umlaut, "gruess gott"), "ok")
        self.assertEqual(cards.grade_text(umlaut, ""), "no")

    def test_order_card(self) -> None:
        found = next(c for c in cards.CARDS.values() if c["kind"] == "order")
        picked = []
        pool = list(range(len(found["shuffled"])))
        for word in found["words"]:
            index = next(i for i in pool if found["shuffled"][i] == word)
            pool.remove(index)
            picked.append(index)
        self.assertTrue(cards.grade_order(found, picked))
        self.assertFalse(cards.grade_order(found, list(reversed(picked))) and found["words"] != found["words"][::-1])

    def test_quiz_builders(self) -> None:
        quiz = cards.lesson_quiz("l05")
        self.assertIn(len(quiz), (4, 5))
        exam = cards.exam_quiz(WEEKS["A2"][3])
        self.assertEqual(len(exam), 8)
        self.assertTrue(all(cards.known(cid) for cid in exam))
        self.assertTrue(cards.known("p.12"))
        self.assertFalse(cards.known("p.x"))

    def test_known_facts(self) -> None:
        half = QUESTIONS["q2301"]
        self.assertEqual(half["options"][half["answer"]], "8:30")
        ukraine = QUESTIONS["q0802"]
        self.assertIn("aus der Ukraine", ukraine["options"][ukraine["answer"]])
        self.assertIn("Anmeldung", BY_ID["l35"]["title_de"])

    def test_scripts_cover_words(self) -> None:
        lesson = BY_ID["l01"]
        pairs = script_mix(lesson)
        self.assertIn(("Guten Tag.", "Добрый день, здравствуйте."), pairs)
        self.assertEqual(len(pairs), 2 + len(lesson["vocab"]) + len(lesson["examples"]))

    def test_transcription(self) -> None:
        self.assertEqual(transcribe("Guten Morgen, Herr Schmidt."), "гутен морген, херр шмит")
        self.assertEqual(transcribe("Ich heiße Olga."), "ихь хайсе ольга")
        self.assertEqual(transcribe("Entschuldigung"), "энтшульдигунг")
        self.assertEqual(transcribe("Tschüss"), "чюсс")
        self.assertEqual(with_tr("8:30"), "8:30")
        self.assertEqual(tr_line("Доброе утро"), "")

    def test_voice_cache_stays_small(self) -> None:
        speech._cache.clear()
        speech._cache_bytes = 0
        try:
            speech._store("a", b"12345", limit=8)
            speech._store("b", b"67890", limit=8)
            self.assertNotIn("a", speech._cache)
            self.assertEqual(bytes(speech._cache["b"]), b"67890")
            speech._store("c", b"x" * 20, limit=8)
            self.assertNotIn("c", speech._cache)
            self.assertEqual(speech._cache_bytes, 5)
        finally:
            speech._cache.clear()
            speech._cache_bytes = 0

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
        self.assertEqual(visible_streak(4, "2026-10-02", today, "2026-10-01"), 0)
        self.assertEqual(visible_streak(4, "2026-10-01", today), 0)
        self.assertEqual(visible_streak(4, "2026-10-03", today), 4)

    def test_streak_freeze(self) -> None:
        today = date(2026, 10, 4)
        self.assertEqual(advance_streak(5, "2026-10-02", today, None), (6, "2026-10-03"))
        self.assertEqual(advance_streak(5, "2026-10-02", today, "2026-09-30"), (1, "2026-09-30"))
        self.assertEqual(advance_streak(5, "2026-10-02", today, "2026-09-26"), (6, "2026-10-03"))
        self.assertEqual(advance_streak(5, "2026-10-01", today, None), (1, None))
        self.assertEqual(visible_streak(5, "2026-10-02", today, None), 5)

    def test_review_intervals(self) -> None:
        today = date(2026, 10, 4)
        self.assertEqual(schedule(3, False, today), (0, "2026-10-05"))
        self.assertEqual(schedule(0, True, today), (1, "2026-10-07"))
        self.assertEqual(schedule(1, True, today), (2, "2026-10-11"))
        self.assertEqual(schedule(4, True, today), (5, None))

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
        self.assertIn(BY_ID["l01"]["title_de"], harsh["text"])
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
        await self.db.record_answer(1, "q0101", False, "2026-10-04")
        await self.db.record_answer(1, "q0101", False, "2026-10-04")
        self.assertEqual(await self.db.review_ids(1, 5), ["q0101"])
        self.assertEqual(await self.db.review_ids(1, 5, "2026-10-04"), [])
        self.assertEqual(await self.db.review_ids(1, 5, "2026-10-05"), ["q0101"])
        self.assertEqual(await self.db.review_count(1, "2026-10-05"), 1)
        self.assertEqual(await self.db.review_count(1), 1)
        correct, total = await self.db.attempt_stats(1)
        self.assertEqual((correct, total), (0, 2))
        await self.db.record_answer(1, "q0101", True, "2026-10-04")
        self.assertEqual(await self.db.review_ids(1, 5), ["q0101"])
        for day in ("2026-10-06", "2026-10-10", "2026-10-20", "2026-11-10", "2026-12-20"):
            await self.db.record_answer(1, "q0101", True, day)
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
            self.assertEqual(user["level"], "A1")
        finally:
            await old.close()

    async def test_lesson_results_keep_the_best(self) -> None:
        await self.db.create_user(3, "Ира")
        await self.db.save_lesson_result(3, "l01", 2, 4, passed=False)
        self.assertEqual(await self.db.done_lesson_ids(3), set())
        await self.db.save_lesson_result(3, "l01", 4, 5, passed=True)
        await self.db.save_lesson_result(3, "l01", 1, 4, passed=False)
        rows = await self.db.lesson_rows(3)
        self.assertEqual((rows["l01"]["score"], rows["l01"]["passed"]), (4, 1))
        await self.db.save_lesson_result(3, "l02", 0, 0, passed=True, skipped=True)
        self.assertEqual(await self.db.done_lesson_ids(3), {"l01", "l02"})

    async def test_exams_and_backfill(self) -> None:
        await self.db.create_user(4, "Макс")
        for lesson_id in WEEKS["A1"][1]:
            await self.db.save_lesson_result(4, lesson_id, 4, 4)
        await self.db.backfill_exams(WEEKS)
        self.assertEqual(await self.db.passed_weeks(4, "A1"), {1})
        self.assertEqual(await self.db.passed_weeks(4, "A2"), set())
        await self.db.save_exam(4, "A2", 1, 3, 8, False)
        self.assertEqual(await self.db.passed_weeks(4, "A2"), set())
        await self.db.save_exam(4, "A2", 1, 7, 8, True)
        self.assertEqual(await self.db.passed_weeks(4, "A2"), {1})

    async def test_phrases_go_to_review(self) -> None:
        await self.db.create_user(5, "Аня")
        phrase_id = await self.db.add_phrase(5, "Ich möchte mich anmelden.", "Я хочу зарегистрироваться.", None, "talk")
        self.assertEqual(await self.db.saved_phrases(5), [])
        self.assertTrue(await self.db.save_phrase(5, phrase_id, "2026-10-04"))
        self.assertEqual(await self.db.review_ids(5, 5, "2026-10-05"), [f"p.{phrase_id}"])
        self.assertFalse(await self.db.save_phrase(6, phrase_id, "2026-10-04"))
        await self.db.save_quiz(5, "exam", None, ["q0101"], 0, 0, missed=["q0102"], picked=[2], exam_week=3)
        quiz = await self.db.get_quiz(5)
        assert quiz is not None
        self.assertEqual((quiz["missed"], quiz["picked"], quiz["exam_week"]), (["q0102"], [2], 3))


if __name__ == "__main__":
    unittest.main()
