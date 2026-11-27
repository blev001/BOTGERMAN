from __future__ import annotations

import asyncio
import tempfile
import unittest
from datetime import date
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

import aiosqlite

from app import cards
from app.config import Settings
from app.course import BASE_LEVELS, BY_ID, LESSONS, LEVELS, QUESTIONS, TOTAL, lesson_number, next_lesson_id
from app.db import Database
from app.extras import _roleplay_scenario
from app.gemini import Gemini, GeminiError, parse_json_object
from app.handlers import (
    answer_cb, change_encounter_cb, encounter_hint_cb, coach_cb, exam_cb, fallback, finish_quiz, on_voice, quiz_start_cb, show_today, text_or_command,
    progress_coach_cb,
)
from app.plan import WEEKS, next_step, pass_mark
from app.progress import advance_streak, missed_days, next_streak, schedule, should_scold, visible_streak
from app.render import BTN_TODAY, lesson_text, scold_comeback, scold_pack, spoken_reply
from app.scold import answer_scold, marmalade_scold, replies_to_scold
from app.translit import tr_line, transcribe, with_tr
from app import speech
from app.speech import script_mix


class CourseTest(unittest.TestCase):
    def test_size(self) -> None:
        self.assertEqual(TOTAL, 72)
        self.assertEqual({level: len(items) for level, items in LEVELS.items()}, {"A1": 72, "A2": 72, "B1": 72})
        self.assertEqual(len(QUESTIONS), 864)
        self.assertEqual(lesson_number("l01"), 1)
        self.assertEqual(lesson_number("l36"), 36)
        self.assertEqual(lesson_number("a2l01"), 1)
        self.assertEqual(lesson_number("b1l36"), 36)
        self.assertEqual(lesson_number("b1l36b"), 72)

    def test_levels_start_fresh(self) -> None:
        self.assertEqual(next_lesson_id(set(), "A2"), "a2l01a")
        self.assertEqual(next_lesson_id({"l01"}, "B1"), "b1l01a")

    def test_lessons_fit_telegram_message(self) -> None:
        for lesson in LESSONS:
            with self.subTest(lesson=lesson["id"]):
                units = len(lesson_text(lesson).encode("utf-16-le")) // 2
                self.assertLessEqual(units, 4096)

    def test_next_lesson(self) -> None:
        self.assertEqual(next_lesson_id(set()), "l01a")
        self.assertEqual(next_lesson_id({"l01a"}), "l01b")
        self.assertEqual(next_lesson_id({"l01"}), "l02a")
        self.assertIsNone(next_lesson_id({lesson["id"] for lesson in LESSONS}))

    def test_steps_need_weekly_exam(self) -> None:
        week_one = set(WEEKS["A1"][1])
        self.assertEqual(next_step("A1", set(), set()), ("lesson", "l01a"))
        self.assertEqual(next_step("A1", week_one, set()), ("exam", 1))
        self.assertEqual(next_step("A1", {"l01", "l02", "l03"}, {1}), ("lesson", "l04a"))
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
            self.assertEqual(len(cards.of_kind(lesson["id"], "d")), len(lesson["examples"]))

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
        exam = cards.exam_quiz([item["id"] for item in BASE_LEVELS["A2"] if item["week"] == 3])
        self.assertEqual(len(exam), 8)
        self.assertTrue(all(cards.known(cid) for cid in exam))
        self.assertTrue(cards.known("p.12"))
        self.assertFalse(cards.known("p.x"))

    def test_short_lesson_questions_and_retries_stay_on_topic(self) -> None:
        for lessons in LEVELS.values():
            for lesson in lessons:
                lid = lesson["id"]
                with self.subTest(lesson=lid):
                    scene_id, = cards.lesson_quiz(lid)
                    scene = cards.card(scene_id)
                    self.assertTrue(scene["listen"] and scene["reply"])
                    self.assertEqual(scene["de"], cards.card(f"recall.play.{lid}")["de"])
                    recognize, produce = f"m.{lid}.1", f"s.{lid}.2"
                    retry_choice = cards.card(cards.lesson_retry(recognize))
                    retry_produce = cards.card(cards.lesson_retry(produce))
                    choice = cards.card(recognize)
                    response = cards.card(produce)
                    first, second = lesson["examples"]
                    self.assertEqual(choice["options"][choice["answer"]], first["ru"])
                    self.assertEqual(retry_choice["options"][retry_choice["answer"]], second["ru"])
                    self.assertEqual(response["de"], second["de"])
                    self.assertEqual(retry_produce["de"], first["de"])
                    self.assertIsNone(cards.lesson_retry(retry_choice["id"]))
                    self.assertIsNone(cards.lesson_retry(retry_produce["id"]))
                    self.assertEqual(cards.grade_text(response, first["de"]), "no")
                    self.assertEqual(cards.grade_text(response, second["de"]), "ok")

    def test_each_week_has_a_scene_and_compact_exam(self) -> None:
        for level, weeks in WEEKS.items():
            self.assertEqual(set(weeks), set(range(1, 13)))
            for week, lessons in weeks.items():
                with self.subTest(level=level, week=week):
                    ids = cards.exam_quiz(lessons)
                    self.assertEqual(len(ids), 4)
                    self.assertEqual(len(set(ids)), 4)
                    self.assertTrue(all(cards.lesson_of(cid) in lessons for cid in ids))
                    self.assertEqual(sum(cards.known(f"alt.{lid}") for lid in lessons), 1)
                    for cid in ids[:2]:
                        reply = cards.card(cid)
                        self.assertIn(reply["lesson_id"], lessons)
                        self.assertIn(reply["de"], [item["de"] for item in BY_ID[reply["lesson_id"]]["examples"]])
                        self.assertTrue(reply["listen"])
                    recall = cards.card(f"scene.{level}.{week}.3")
                    self.assertIn(recall["lesson_id"], lessons)
                    self.assertNotIn(recall["listen"], [cards.card(cid)["listen"] for cid in ids[:2]])
                    scenario = _roleplay_scenario(f"{level}.{week}")
                    self.assertEqual(scenario["level"], level)
                    self.assertEqual(scenario["week"], week)
                    for lid in lessons:
                        self.assertIn(BY_ID[lid]["examples"][0]["de"], scenario["course_context"])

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

    def test_marmalade_scold_is_bound_to_account_and_harsh_mode(self) -> None:
        settings = Settings("", "", "", 10, frozenset(), Path("test.db"), marmalade_user_id=21)
        darya = {"telegram_id": 21, "name": "Дарья", "scold_enabled": 1, "scold_tone": "harsh"}
        self.assertTrue(marmalade_scold(settings, darya))
        self.assertTrue(marmalade_scold(settings, {**darya, "name": "Даша"}))
        self.assertFalse(marmalade_scold(settings, {**darya, "telegram_id": 22}))
        self.assertFalse(marmalade_scold(settings, {**darya, "scold_enabled": 0}))
        self.assertFalse(marmalade_scold(settings, {**darya, "scold_tone": "mild"}))
        for days in (1, 2, 9):
            pack = scold_pack("Дарья", days, "harsh", "l01a", marmalade=True)
            self.assertIn("Stinkstiefel", pack["de"])
            self.assertIn("Fruchtgummi", pack["de"])
            self.assertIn("вонючка", pack["ru"])
            self.assertIn("мармелад", pack["ru"])
        self.assertIn("2 дня", scold_pack("Дарья", 2, "harsh", None, marmalade=True)["ru"])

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


class GeminiTest(unittest.IsolatedAsyncioTestCase):
    def test_fenced_json(self) -> None:
        data = parse_json_object('```json\n{"reply_de": "Hallo."}\n```')
        self.assertEqual(data["reply_de"], "Hallo.")

    async def test_api_failure_does_not_repeat_the_request(self) -> None:
        settings = Settings("", "test-key", "test-model", 10, frozenset(), Path("test.db"))
        gemini = Gemini(settings)
        with patch.object(gemini, "_request", side_effect=GeminiError("Gemini ответил 429")) as request:
            with self.assertRaises(GeminiError):
                await gemini.study_advice({"level": "A1"})
        self.assertEqual(request.await_count, 1)


class DatabaseTest(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.db = Database(Path(self.tmp.name) / "bot.db")
        await self.db.connect()

    async def asyncTearDown(self) -> None:
        await self.db.close()
        self.tmp.cleanup()

    async def test_personal_scold_reply_keeps_the_requested_joke(self) -> None:
        user = await self.db.create_user(21, "Дарья")
        await self.db.set_scold_enabled(21, True)
        user = await self.db.get_user(21)
        settings = Settings("", "test-key", "test-model", 10, frozenset(), self.db.path, marmalade_user_id=21)
        with patch("app.scold.send_bilingual") as send, patch.object(Gemini, "scold") as gemini:
            await answer_scold(None, self.db, settings, user, "Иду!", None, "2026-11-06")
        self.assertEqual(send.await_args.args[2], 21)
        self.assertIn("Stinkstiefel", send.await_args.args[3])
        self.assertIn("мармелад", send.await_args.args[4])
        gemini.assert_not_awaited()

    async def test_today_recovers_from_error_and_revisits_the_phrase_tomorrow(self) -> None:
        user = await self.db.create_user(12, "Оля")
        message = SimpleNamespace(
            answer=AsyncMock(), edit_text=AsyncMock(), reply_to_message=None,
            from_user=SimpleNamespace(id=12), text="Guten Morgen!",
        )
        callback = SimpleNamespace(message=message, answer=AsyncMock(), from_user=message.from_user, data="quiz:l01a")
        settings = Settings("", "", "", 10, frozenset(), self.db.path)
        with patch("app.handlers._today", return_value=date(2026, 11, 6)):
            await show_today(message, self.db, user, settings)
            self.assertIn("Утро в пекарне", message.answer.call_args.args[0])
            await quiz_start_cb(callback, self.db, settings)
            callback.data = "hint:play.l01a"
            await encounter_hint_cb(callback, self.db)
            self.assertIn("Guten Morgen", message.answer.call_args.args[0])
            message.text = "Tschüss!"
            await fallback(message, self.db, settings)
            await show_today(message, self.db, user, settings)
            self.assertEqual((await self.db.get_quiz(12))["question_ids"], ["play.l01a"])
            message.text = "Guten Morgen!"
            await fallback(message, self.db, settings)
            self.assertEqual(await self.db.done_lesson_ids(12), {"l01a"})
            self.assertEqual(await self.db.review_ids(12, 5, "2026-11-06"), [])
        with patch("app.handlers._today", return_value=date(2026, 11, 7)):
            await show_today(message, self.db, user, settings)
            quiz = await self.db.get_quiz(12)
            self.assertEqual(quiz["kind"], "warmup")
            self.assertIn("recall.play.l01a", quiz["question_ids"])
            for _ in quiz["question_ids"]:
                await fallback(message, self.db, settings)
            self.assertEqual((await self.db.get_quiz(12))["question_ids"], ["play.l01b"])

    async def test_chosen_path_resumes_and_counts_towards_original_lesson(self) -> None:
        user = await self.db.create_user(22, "Оля")
        message = SimpleNamespace(answer=AsyncMock(), reply_to_message=None, from_user=SimpleNamespace(id=22))
        callback = SimpleNamespace(message=message, answer=AsyncMock(), from_user=message.from_user, data="quiz:l22a")
        settings = Settings("", "", "", 10, frozenset(), self.db.path)
        await quiz_start_cb(callback, self.db, settings)
        callback.data = "path:play.l22a"
        await change_encounter_cb(callback, self.db, settings)
        await show_today(message, self.db, user, settings)
        self.assertIn("кофе", message.answer.call_args.args[0])
        message.text = "Ich möchte einen Kaffee, bitte."
        await fallback(message, self.db, settings)
        self.assertEqual(await self.db.done_lesson_ids(22), {"l22a"})
        self.assertIn("Mit Milch", message.answer.await_args_list[-2].args[0])

    async def test_off_menu_branch_and_resume_older_exam(self) -> None:
        await self.db.create_user(23, "Лена")
        message = SimpleNamespace(answer=AsyncMock(), reply_to_message=None, from_user=SimpleNamespace(id=23))
        callback = SimpleNamespace(message=message, answer=AsyncMock(), from_user=message.from_user, data="quiz:a2l36b")
        settings = Settings("", "", "", 10, frozenset(), self.db.path)
        await quiz_start_cb(callback, self.db, settings)
        message.text = "Danke, ich komme gern!"
        await fallback(message, self.db, settings)
        self.assertIn("bis Samstag", message.answer.await_args_list[-2].args[0])
        self.assertEqual(await self.db.review_ids(23, 2), ["recall.alt.a2l36b"])
        older = ["scene.A1.1.1", "scene.A1.1.2", "m.l01a.1", "m.l01b.1",
                 "s.l02a.2", "m.l02b.1", "m.l03a.1", "s.l03b.1"]
        await self.db.save_quiz(23, "exam", None, older, 7, 5, exam_week=1)
        await show_today(message, self.db, await self.db.get_user(23), settings)
        self.assertEqual((await self.db.get_quiz(23))["question_ids"], older)
        message.text = cards.card(older[-1])["de"]
        await fallback(message, self.db, settings)
        self.assertEqual(await self.db.passed_weeks(23, "A1"), {1})

    async def test_short_lesson_accepts_a_transcribed_voice_answer(self) -> None:
        user = await self.db.create_user(13, "Аня")
        message = SimpleNamespace(
            answer=AsyncMock(), reply_to_message=None, voice=object(),
            from_user=SimpleNamespace(id=13),
        )
        settings = Settings("", "test-key", "test-model", 10, frozenset(), self.db.path)
        await self.db.save_quiz(13, "lesson", "l02a", ["m.l02a.1", "s.l02a.2"], 1, 1)
        response = {"accepted": True, "transcript": "Ich heiße Lena.", "feedback_ru": "", "pronunciation_ru": "Гласная в heiße хорошо различима."}
        with patch("app.handlers._read_voice", return_value=b"test audio"), patch(
            "app.handlers.Gemini.assess_answer", return_value=response,
        ) as assess:
            await on_voice(message, self.db, settings)
        assess.assert_awaited_once_with(BY_ID["l02a"], cards.card("s.l02a.2"), "", b"test audio")
        self.assertIn("Гласная в heiße", message.answer.await_args_list[0].args[0])
        self.assertEqual(await self.db.done_lesson_ids(user["telegram_id"]), {"l02a"})

    async def test_gemini_accepts_a_natural_written_answer_with_local_fallback(self) -> None:
        await self.db.create_user(15, "Лена")
        message = SimpleNamespace(
            answer=AsyncMock(), reply_to_message=None, from_user=SimpleNamespace(id=15), text="Mein Name ist Lena.",
        )
        settings = Settings("", "test-key", "test-model", 10, frozenset(), self.db.path)
        await self.db.save_quiz(15, "lesson", "l02a", ["m.l02a.1", "s.l02a.2"], 1, 1)
        response = {"accepted": True, "feedback_ru": "Так тоже представляются.", "pronunciation_ru": ""}
        with patch.object(Gemini, "assess_answer", return_value=response):
            await fallback(message, self.db, settings)
        self.assertEqual(await self.db.done_lesson_ids(15), {"l02a"})
        self.assertIn("Подходит", message.answer.await_args_list[0].args[0])
        await self.db.save_quiz(15, "lesson", "l01a", ["m.l01a.1", "s.l01a.2"], 1, 1)
        message.text = "Auf Wiedersehen."
        with patch.object(Gemini, "assess_answer", side_effect=GeminiError("test outage")) as model:
            await fallback(message, self.db, settings)
            self.assertEqual((await self.db.get_quiz(15))["question_ids"][1], "s.l01a.1")
            message.text = "Guten Tag!"
            await fallback(message, self.db, settings)
        self.assertEqual(model.await_count, 1)
        self.assertEqual(await self.db.done_lesson_ids(15), {"l01a", "l02a"})

    async def test_lesson_coach_preserves_the_active_quiz(self) -> None:
        await self.db.create_user(16, "Оля")
        await self.db.save_quiz(16, "lesson", "l01a", ["m.l01a.1", "s.l01a.2"], 1, 1)
        message = SimpleNamespace(answer=AsyncMock())
        callback = SimpleNamespace(data="coach:l01a", from_user=SimpleNamespace(id=16), answer=AsyncMock(), message=message)
        state = SimpleNamespace(get_data=AsyncMock(return_value={}), set_state=AsyncMock(), update_data=AsyncMock())
        settings = Settings("", "test-key", "test-model", 10, frozenset(), self.db.path)
        response = {"reply_ru": "Днём можно так.", "example_de": "Guten Tag, Frau Weber!", "example_ru": "Добрый день.", "question": ""}
        with patch.object(Gemini, "coach", return_value=response) as coach:
            await coach_cb(callback, self.db, settings, state)
        self.assertEqual(coach.await_args.args[0]["id"], "l01a")
        self.assertIn("Guten Tag, Frau Weber!", message.answer.await_args.args[0])
        self.assertEqual((await self.db.get_quiz(16))["q_index"], 1)

    async def test_gemini_quota_is_shared_across_concurrent_requests(self) -> None:
        await self.db.create_user(17, "Оля")
        reserved = await asyncio.gather(*(self.db.reserve_ai(17, "2026-11-06", 3) for _ in range(8)))
        self.assertEqual(sum(reserved), 3)
        self.assertEqual(await self.db.ai_count_today(17, "2026-11-06"), 3)
        self.assertTrue(await self.db.reserve_ai(17, "2026-11-07", 3))
        self.assertEqual(await self.db.ai_count_today(17, "2026-11-07"), 1)

    async def test_study_advice_uses_recent_attempts_and_the_current_lesson(self) -> None:
        await self.db.create_user(18, "Оля")
        await self.db.record_answer(18, "s.l01a.2", False)
        await self.db.record_answer(18, "m.l01a.1", True)
        message = SimpleNamespace(answer=AsyncMock())
        callback = SimpleNamespace(from_user=SimpleNamespace(id=18), answer=AsyncMock(), message=message)
        settings = Settings("", "test-key", "test-model", 10, frozenset(), self.db.path)
        with patch.object(Gemini, "study_advice", return_value="Потренируйте приветствие.") as advice:
            await progress_coach_cb(callback, self.db, settings)
        facts = advice.await_args.args[0]
        self.assertEqual((facts["correct_in_7_days"], facts["answers_in_7_days"]), (1, 2))
        self.assertEqual(facts["next_lesson"], BY_ID["l01a"]["title_ru"])
        self.assertEqual([item["title"] for item in facts["recent_error_topics"]], ["Поздороваться"])
        self.assertEqual(message.answer.await_args.args[0], "Потренируйте приветствие.")

    async def test_weekly_scene_opens_after_legacy_lessons_and_schedules_recall(self) -> None:
        user = await self.db.create_user(14, "Лена")
        for lesson_id in ("l01", "l02", "l03"):
            await self.db.save_lesson_result(14, lesson_id, 4, 4)
        message = SimpleNamespace(answer=AsyncMock(), from_user=SimpleNamespace(id=14))
        callback = SimpleNamespace(message=message, answer=AsyncMock(), from_user=message.from_user, data="exam:1")
        settings = Settings("", "", "", 10, frozenset(), self.db.path)
        with patch("app.handlers._today", return_value=date(2026, 11, 6)):
            await show_today(message, self.db, user, settings)
            self.assertIn("Первая встреча", message.answer.call_args.args[0])
            await exam_cb(callback, self.db, settings)
            quiz = await self.db.get_quiz(14)
            self.assertEqual(quiz["question_ids"][:2], ["scene.A1.1.1", "scene.A1.1.2"])
            quiz.update(q_index=4, correct_count=3)
            await finish_quiz(message, self.db, user, quiz, settings)
        self.assertEqual(await self.db.passed_weeks(14, "A1"), {1})
        self.assertEqual(await self.db.review_ids(14, 2, "2026-11-06"), [])
        self.assertEqual(await self.db.review_ids(14, 2, "2026-11-07"), ["scene.A1.1.3"])
        with patch("app.handlers._today", return_value=date(2026, 11, 7)):
            await show_today(message, self.db, user, settings)
            self.assertIn("Willkommen im Deutschkurs!", message.answer.call_args.args[0])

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
        self.assertEqual(await self.db.done_lesson_ids(1), {"l01", "l01a", "l01b"})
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
        self.assertTrue(await self.db.reserve_ai(1, "2026-10-04", 40))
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
        self.assertEqual(await self.db.done_lesson_ids(3), {"l01", "l01a", "l01b", "l02", "l02a", "l02b"})

    async def test_exams_and_backfill(self) -> None:
        await self.db.create_user(4, "Макс")
        for lesson_id in ("l01", "l02", "l03"):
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
