from __future__ import annotations

import asyncio
import hashlib
import hmac
import json
import tempfile
import time
import unittest
import io
import wave
from datetime import datetime
from pathlib import Path
from unittest.mock import AsyncMock, patch
from urllib.parse import urlencode
from zoneinfo import ZoneInfo

from aiohttp import FormData
from aiohttp.test_utils import TestClient, TestServer

from app.config import Settings
from app.miniapp import MAX_AGE_SECONDS, create_app, verified_user


TOKEN = "test-token"


def lesson_answers(lesson_id: str) -> list:
    from app import cards
    from app.miniapp_study import lesson_cards

    answers = []
    for uid in lesson_cards(lesson_id):
        card = cards.CARDS[uid]
        if card["kind"] == "choice":
            answers.append(card["answer"])
        elif card["kind"] == "order":
            available = list(enumerate(card["shuffled"]))
            ordered = []
            for word in card["words"]:
                offset = next(i for i, (_, candidate) in enumerate(available) if candidate == word)
                ordered.append(available.pop(offset)[0])
            answers.append(ordered)
        else:
            answers.append(card["de"])
    return answers


def signed(telegram_id: int, timestamp: int | None = None) -> str:
    fields = {
        "auth_date": str(int(time.time()) if timestamp is None else timestamp),
        "user": json.dumps({"id": telegram_id, "first_name": "Lena"}),
    }
    check = "\n".join(f"{key}={fields[key]}" for key in sorted(fields))
    key = hmac.digest(b"WebAppData", TOKEN.encode(), "sha256")
    fields["hash"] = hmac.new(key, check.encode(), hashlib.sha256).hexdigest()
    return urlencode(fields)


class TelegramInitDataTests(unittest.TestCase):
    def test_signature_freshness_and_duplicate_fields(self):
        now = 10000
        good = signed(123, now)
        self.assertEqual(verified_user(good, TOKEN, now=now)["id"], 123)
        self.assertIsNone(verified_user(good.replace("Lena", "Max"), TOKEN, now=now))
        self.assertIsNone(verified_user(good + "&auth_date=10000", TOKEN, now=now))
        self.assertIsNone(verified_user(signed(123, now - MAX_AGE_SECONDS - 1), TOKEN, now=now))
        self.assertIsNone(verified_user(signed(123, now + 61), TOKEN, now=now))


class TelegramLaunchTests(unittest.IsolatedAsyncioTestCase):
    @patch("app.miniapp_patch.PATCH_VERSION", "2026-12-31-winter")
    async def test_worlds_launch_once_to_registered_users(self):
        from types import SimpleNamespace
        from app.db import Database
        from app.miniapp_game import init_game_tables
        from app.miniapp_patch import announce_patch
        with tempfile.TemporaryDirectory() as directory:
            db = Database(Path(directory) / "test.db")
            await db.connect()
            try:
                await init_game_tables(db)
                for uid in (201,202,203):
                    await db.create_user(uid, "Demo")
                bot = SimpleNamespace(send_message=AsyncMock())
                with patch("app.miniapp_patch.time.time", return_value=1800000000):
                    await announce_patch(bot,db,frozenset({201,202}),"https://brezel.example",all_users=True)
                bot.send_message.assert_not_awaited()
                with patch("app.miniapp_patch.time.time", return_value=1798743000):
                    for _ in range(2):
                        await announce_patch(bot,db,frozenset({201,202}),"https://brezel.example",all_users=True)
                self.assertEqual([x.args[0] for x in bot.send_message.await_args_list],[201,202])
            finally:
                await db.close()

    async def test_patch_notifies_subscribers_once_and_retries_rate_limits(self):
        from types import SimpleNamespace

        from aiogram.exceptions import TelegramRetryAfter
        from aiogram.methods import SendMessage

        from app.db import Database
        from app.miniapp_game import init_game_tables, new_game, save_game
        from app.miniapp_patch import PATCH_MESSAGE, announce_patch

        with tempfile.TemporaryDirectory() as directory:
            db = Database(Path(directory) / "test.db")
            await db.connect()
            try:
                await init_game_tables(db)
                for telegram_id, enabled in ((101, True), (102, False), (103, True)):
                    await db.create_user(telegram_id, "Lena")
                    await save_game(db, telegram_id, new_game(), enabled)
                limited = TelegramRetryAfter(method=SendMessage(chat_id=101, text=PATCH_MESSAGE),
                                             message="Rate limited", retry_after=30)
                bot = SimpleNamespace(send_message=AsyncMock(side_effect=[limited, None]))
                url = "https://brezel.example"
                with patch("app.miniapp_patch.time.time", return_value=1000):
                    await announce_patch(bot, db, frozenset({101, 102}), url)
                    await announce_patch(bot, db, frozenset({101, 102}), url)
                self.assertEqual(bot.send_message.await_count, 1)
                await save_game(db, 102, new_game(), True)
                with patch("app.miniapp_patch.time.time", return_value=1030):
                    await announce_patch(bot, db, frozenset({101, 102}), url)
                    await announce_patch(bot, db, frozenset({101, 102}), url)
                self.assertEqual([call.args for call in bot.send_message.await_args_list],
                                 [(101, PATCH_MESSAGE), (101, PATCH_MESSAGE)])
            finally:
                await db.close()

    async def test_start_replaces_legacy_keyboard_with_inline_mini_app(self):
        from types import SimpleNamespace

        from aiogram.types import ReplyKeyboardRemove

        from app.main import launch_router

        url = "https://brezel.example"
        router = launch_router(url)
        message = SimpleNamespace(answer=AsyncMock())
        await router.message.handlers[0].callback(message)
        first, second = message.answer.await_args_list
        self.assertIsInstance(first.kwargs["reply_markup"], ReplyKeyboardRemove)
        button = second.kwargs["reply_markup"].inline_keyboard[0][0]
        self.assertEqual(button.web_app.url, url)
        legacy = next(handler.callback for handler in router.message.handlers if handler.callback.__name__ == "legacy_menu")
        message.answer.reset_mock()
        message.text = "Сегодня"
        await legacy(message, None)
        first, second = message.answer.await_args_list
        self.assertIsInstance(first.kwargs["reply_markup"], ReplyKeyboardRemove)
        self.assertEqual(second.kwargs["reply_markup"].inline_keyboard[0][0].web_app.url, url)

    async def test_chat_settings_control_the_same_notification_flag(self):
        from types import SimpleNamespace

        from app.db import Database
        from app.main import launch_router
        from app.miniapp_game import init_game_tables, read_game

        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        db = Database(Path(directory.name) / "test.db")
        await db.connect()
        self.addAsyncCleanup(db.close)
        await init_game_tables(db)
        router = launch_router("https://brezel.example")
        user = SimpleNamespace(id=123, first_name="Лена")
        callback = SimpleNamespace(data="brezel:notify", from_user=user, message=None, answer=AsyncMock())
        await router.callback_query.handlers[0].callback(callback, db)
        state, enabled = await read_game(db, user.id)
        self.assertTrue(enabled)
        callback.data = "brezel:mute"
        await router.callback_query.handlers[0].callback(callback, db)
        self.assertEqual(await read_game(db, user.id), (state, False))


class HorseTalkTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.addCleanup(self.directory.cleanup)
        self.provider = type("Provider", (), {})()
        self.provider.roleplay = AsyncMock(return_value={
            "reply_de": "Gerne. Möchten Sie noch etwas?",
            "reply_ru": "С удовольствием. Хотите ещё что-нибудь?",
            "hint_de": "Nein, danke.",
            "correction_ru": "",
            "summary_ru": "",
            "done": False,
        })
        settings = Settings(TOKEN, "test-gemini", "test-model", 1, frozenset(), Path(self.directory.name) / "test.db")
        self.client = TestClient(TestServer(create_app(settings, gemini=self.provider)))
        await self.client.start_server()
        self.addAsyncCleanup(self.client.close)

    def auth(self, user: int) -> dict:
        return {"X-Telegram-Init-Data": signed(user)}

    async def test_picture_cards_require_completed_lessons_and_accept_text_and_voice(self):
        from app.db import Database
        from app.miniapp_pictures import PICTURE_WORDS

        endpoint = "/api/study/pictures"
        bread = next(key for key, word in PICTURE_WORDS.items() if word["de"] == "das Brot")
        endpoint_card = f"{endpoint}/{bread}"
        auth = self.auth(11)
        unauthenticated = await self.client.get(endpoint)
        self.assertEqual(unauthenticated.status, 401)
        start = await self.client.get(endpoint, headers=auth)
        self.assertEqual((await start.json())["cards"], [])
        blocked = await self.client.post(endpoint_card, headers=auth, json={"answer": "Brot"})
        self.assertEqual(blocked.status, 404)

        db = Database(Path(self.directory.name) / "test.db")
        await db.connect()
        try:
            await db.create_user(11, "Lena")
            first, second, *_ = PICTURE_WORDS[bread]["lessons"]
            await db.save_lesson_result(11, first, 0, 5, passed=False)
            await db.save_lesson_result(11, second, 0, 5, skipped=True)
            still_locked = await self.client.get(endpoint, headers=auth)
            self.assertEqual((await still_locked.json())["cards"], [])
            await db.save_lesson_result(11, first, 5, 5)
        finally:
            await db.close()

        unlocked = await self.client.get(endpoint, headers=auth)
        deck = await unlocked.json()
        self.assertTrue(deck["voice"])
        self.assertIn({"id": bread, "image": PICTURE_WORDS[bread]["image"]}, deck["cards"])
        self.assertTrue(all(set(card) == {"id", "image"} for card in deck["cards"]))
        other = await self.client.get(endpoint, headers=self.auth(12))
        self.assertEqual((await other.json())["cards"], [])
        typed = await self.client.post(endpoint_card, headers=auth, json={"answer": "Brot"})
        self.assertEqual(await typed.json(), {"correct": True, "articleMissing": True, "answer": "Brot",
                                             "de": "das Brot", "ru": "хлеб"})
        wrong = await self.client.post(endpoint_card, headers=auth, json={"answer": "die Brot"})
        self.assertFalse((await wrong.json())["correct"])

        self.provider.assess_answer = AsyncMock(return_value={"transcript": "Das ist ein Brot."})
        buffer = io.BytesIO()
        with wave.open(buffer, "wb") as recording:
            recording.setparams((1, 2, 8_000, 0, "NONE", "not compressed"))
            recording.writeframes(bytes(1600))
        form = FormData()
        form.add_field("audio", buffer.getvalue(), filename="voice.wav")
        spoken = await self.client.post(endpoint_card, headers=auth, data=form)
        self.assertEqual(spoken.status, 200, await spoken.text())
        self.assertTrue((await spoken.json())["correct"])
        self.provider.assess_answer.assert_awaited_once()
        progress = await self.client.get("/api/game", headers=auth)
        self.assertEqual((await progress.json())["study"]["practice"]["pictures"], 1)

    async def test_picture_cards_use_exact_word_forms_and_actual_lesson_ids(self):
        from app.db import Database

        endpoint = "/api/study/pictures"
        auth = self.auth(11)
        db = Database(Path(self.directory.name) / "test.db")
        await db.connect()
        try:
            await db.create_user(11, "Lena")
            await db.save_lesson_result(11, "l03a", 5, 5)  # Eier
            await db.save_lesson_result(11, "l20a", 5, 5)  # Äpfel
            await db.save_lesson_result(11, "l04", 4, 4)  # Not the newer l04b, which uses Zug.
            self.assertIn("l04b", await db.done_lesson_ids(11))

            deck = await self.client.get(endpoint, headers=auth)
            ids = {card["id"] for card in (await deck.json())["cards"]}
            self.assertIn("w04", ids)  # Wasser in l20a
            self.assertTrue(ids.isdisjoint({"w08", "w09", "w29"}))
            blocked = await self.client.post(f"{endpoint}/w08", headers=auth, json={"answer": "Ei"})
            self.assertEqual(blocked.status, 404)

            await db.save_lesson_result(11, "l20", 4, 4)  # The old vocabulary lists Ei and Apfel.
            deck = await self.client.get(endpoint, headers=auth)
            ids = {card["id"] for card in (await deck.json())["cards"]}
            self.assertTrue({"w08", "w09"} <= ids)
            self.assertNotIn("w29", ids)
        finally:
            await db.close()

    async def test_speech_returns_audio_only_to_signed_sessions(self):
        from unittest.mock import patch

        path = "/api/speech"
        payload = {"text": "Guten Morgen!", "slow": True}
        denied = await self.client.post(path, json=payload)
        self.assertEqual(denied.status, 401)
        with patch("app.miniapp.web_audio", new_callable=AsyncMock, return_value=b"ID3-speech") as synth:
            valid = await self.client.post(path, headers=self.auth(1), json=payload)
            self.assertEqual(valid.content_type, "audio/mpeg")
            self.assertEqual(await valid.read(), b"ID3-speech")
            synth.assert_awaited_once_with("Guten Morgen!", True, "de")
            line = "We are fixing a login issue right now."
            for slow in (False, True):
                response = await self.client.post(path, headers=self.auth(1), json={"text": line, "lang": "en", "slow": slow})
                self.assertEqual(await response.read(), b"ID3-speech")
                synth.assert_awaited_with(line, slow, "en")
            invalid = await self.client.post(path, headers=self.auth(1), json={"text": line, "lang": "xx"})
            self.assertEqual(invalid.status, 400)
            self.assertEqual(synth.await_count, 3)

    async def test_scene_persists_and_quota_is_shared(self):
        scene = "/api/horse-talk/bakery"
        start = await self.client.get(scene, headers=self.auth(1))
        self.assertEqual((await start.json())["opening"]["de"], "Guten Morgen! Was darf es sein?")
        response = await self.client.post(
            scene, headers=self.auth(1), json={"revision": 0, "text": "Ich hätte gern eine Brezel."},
        )
        self.assertEqual(response.status, 200)
        payload = await response.json()
        self.assertEqual(payload["revision"], 1)
        self.assertIn("Gerne.", payload["turns"][0]["de"])
        self.provider.roleplay.assert_awaited_once()
        arguments = self.provider.roleplay.await_args.args
        self.assertEqual(arguments[2], "A1")
        self.assertEqual(arguments[1]["register"], "Sie")
        replay = await self.client.post(scene, headers=self.auth(1), json={"revision": 0, "text": "Noch eine."})
        self.assertEqual(replay.status, 409)
        limited = await self.client.post(
            "/api/horse-talk/chat", headers=self.auth(1), json={"revision": 0, "text": "Hallo!"},
        )
        self.assertEqual(limited.status, 429)
        persisted = await self.client.get(scene, headers=self.auth(1))
        self.assertEqual(await persisted.json(), payload)
        other = await self.client.get(scene, headers=self.auth(2))
        self.assertEqual((await other.json())["turns"], [])
        reset = await self.client.post(scene, headers=self.auth(1), json={"revision": 1, "reset": True})
        self.assertEqual((await reset.json())["turns"], [])
        self.provider.roleplay.assert_awaited_once()

    async def test_voice_upload_uses_signed_session_and_persists_the_transcript(self):
        buffer = io.BytesIO()
        with wave.open(buffer, "wb") as wav:
            wav.setparams((1, 2, 8_000, 0, "NONE", "not compressed"))
            wav.writeframes(bytes(64))
        voice = buffer.getvalue()
        self.provider.roleplay.return_value["transcript"] = "Eine Brezel, bitte."
        scene = "/api/horse-talk/bakery"
        form = FormData()
        form.add_field("revision", "0")
        form.add_field("audio", voice, filename="voice.wav", content_type="application/octet-stream")
        response = await self.client.post(scene, headers=self.auth(1), data=form)
        self.assertEqual(response.status, 200)
        dialogue = await response.json()
        self.assertEqual(dialogue["turns"][0]["user"], "Eine Brezel, bitte.")
        self.assertEqual(self.provider.roleplay.await_args.args[-1], voice)
        self.assertEqual(self.provider.roleplay.await_args.kwargs, {"audio_mime": "audio/wav"})
        form = FormData()
        form.add_field("revision", "1")
        form.add_field("audio", b"not an audio recording" * 2, filename="voice.wav", content_type="audio/wav")
        invalid = await self.client.post(scene, headers=self.auth(1), data=form)
        self.assertEqual(invalid.status, 400)
        persisted = await self.client.get(scene, headers=self.auth(1))
        self.assertEqual(await persisted.json(), dialogue)
        self.provider.roleplay.assert_awaited_once()

    async def test_first_a1_dialogue_accepts_voice_and_recovers_a_saved_answer(self):
        self.provider.assess_answer = AsyncMock(return_value={
            "transcript": "Guten Morgen!", "accepted": True, "feedback_ru": "Подходящее приветствие.",
            "pronunciation_ru": "Хорошо слышно окончание слова Morgen.",
        })
        path = "/api/study"
        auth = self.auth(11)
        response = await self.client.post(path, headers=auth, json={"op": "start", "mode": "lesson", "lesson": "l01a"})
        self.assertEqual(response.status, 200)
        study = (await response.json())["study"]
        uid = study["id"]
        buffer = io.BytesIO()
        with wave.open(buffer, "wb") as wav:
            wav.setparams((1, 2, 8_000, 0, "NONE", "not compressed"))
            wav.writeframes(bytes(1600))

        def form(position: int) -> FormData:
            payload = FormData()
            payload.add_field("id", uid)
            payload.add_field("position", str(position))
            payload.add_field("audio", buffer.getvalue(), filename="voice.wav")
            return payload

        wrong_card = await self.client.post(path, headers=auth, data=form(0))
        self.assertEqual(wrong_card.status, 409)
        self.provider.assess_answer.assert_not_awaited()
        answers = lesson_answers("l01a")
        for position, answer in enumerate(answers[:-1]):
            result = await self.client.post(path, headers=auth, json={
                "op": "answer", "id": uid, "position": position, "answer": answer,
            })
            self.assertEqual(result.status, 200)
            study = (await result.json())["study"]
        self.assertTrue(study["card"]["voice"])
        last = len(answers) - 1
        denied = await self.client.post(path, data=form(last))
        self.assertEqual(denied.status, 401)
        response = await self.client.post(path, headers=auth, data=form(last))
        self.assertEqual(response.status, 200)
        result = (await response.json())["study"]
        self.assertTrue(result["passed"])
        self.assertTrue(result["feedback"]["spoken"])
        self.assertEqual(result["feedback"]["answer"], "Guten Morgen!")
        self.assertIn("Morgen", result["feedback"]["pronunciation"])
        duplicate = await self.client.post(path, headers=auth, data=form(last))
        self.assertEqual(duplicate.status, 409)
        self.assertEqual((await duplicate.json())["study"], result)
        self.provider.assess_answer.assert_awaited_once()
        self.assertEqual(self.provider.assess_answer.await_args.kwargs["audio_mime"], "audio/wav")

    async def test_optional_voice_practice_is_offered_once_per_week_on_all_levels(self):
        from app.course import BY_ID
        from app.db import Database
        from app.miniapp_study import lesson_cards, save_study, study_view
        from app.plan import WEEKS

        def completed(uid: str) -> dict:
            ids = lesson_cards(uid)
            return {"id": uid, "kind": "lesson", "level": BY_ID[uid]["level"], "lesson": uid, "week": None,
                    "position": len(ids), "cards": ids, "score": len(ids), "feedback": {"correct": True}}

        for weeks in WEEKS.values():
            for ids in weeks.values():
                offered = [uid for uid in ids if "voicePractice" in study_view(completed(uid), voice=True)]
                self.assertEqual(offered, ids[-1:])

        self.provider.assess_answer = AsyncMock(return_value={
            "transcript": "Die Gäste waren schon gegangen.", "accepted": True,
            "feedback_ru": "Понятная фраза.", "pronunciation_ru": "",
        })
        database = Database(Path(self.directory.name) / "test.db")
        await database.connect()
        self.addAsyncCleanup(database.close)
        await database.create_user(42, "Lena")
        final_lesson = WEEKS["B1"][1][-1]
        quiz = completed(final_lesson)
        await save_study(database, 42, quiz)
        buffer = io.BytesIO()
        with wave.open(buffer, "wb") as wav:
            wav.setparams((1, 2, 8_000, 0, "NONE", "not compressed"))
            wav.writeframes(bytes(1600))

        def form(attempt: str) -> FormData:
            payload = FormData()
            payload.add_field("id", attempt)
            payload.add_field("audio", buffer.getvalue(), filename="voice.wav")
            return payload

        path = "/api/study/voice-practice"
        denied = await self.client.post(path, data=form(final_lesson))
        self.assertEqual(denied.status, 401)
        stale = await self.client.post(path, headers=self.auth(42), data=form("old"))
        self.assertEqual(stale.status, 409)
        result = await self.client.post(path, headers=self.auth(42), data=form(final_lesson))
        self.assertEqual(result.status, 200)
        completed_study = (await result.json())["study"]
        self.assertEqual(completed_study["score"], quiz["score"])
        self.assertEqual(completed_study["position"], quiz["position"])
        self.assertTrue(completed_study["passed"])
        self.assertEqual(completed_study["voicePractice"]["feedback"]["answer"], "Die Gäste waren schon gegangen.")
        progress = await self.client.get("/api/study?catalog=1", headers=self.auth(42))
        self.assertEqual((await progress.json())["completed"], [])
        retry = await self.client.post(path, headers=self.auth(42), data=form(final_lesson))
        self.assertEqual((await retry.json())["study"], completed_study)
        self.provider.assess_answer.assert_awaited_once()

    async def test_ocean_coached_reply_requires_success_and_matching_lesson(self):
        from app.worlds import CASES
        auth = self.auth(42)
        await self.client.post("/api/game", headers=auth, json={"op":"world","world":"ocean"})
        self.provider.english_case = AsyncMock(return_value=dict(accepted=True, transcript="My answer", tip="Разбор", model="Example"))
        response = await self.client.post("/api/ocean-talk", headers=auth, json={"mode":"case", "lesson":64, "text":"My answer"})
        reply = await response.json()
        self.assertEqual(response.status, 200, reply)
        self.provider.english_case.assert_awaited_once_with("C1", CASES[64], "My answer", None, "audio/ogg")
        for i, status in [(65, 409), (64, 200), (64, 409)]:
            answers = [*case_answers(CASES[i])[:2], reply["receipt"]]
            response = await self.client.post("/api/game", headers=auth, json={
                "op":"ocean","action":dict(op="learn",lesson=i,mode="lesson",answers=answers)})
            self.assertEqual(response.status, status)
            if status == 200:
                self.assertEqual((await response.json())["game"]["ocean"]["done"], [64])

    async def test_unverified_data_cannot_read_or_send(self):
        response = await self.client.get("/api/horse-talk/chat")
        self.assertEqual(response.status, 401)
        response = await self.client.post(
            "/api/horse-talk/chat", headers={"X-Telegram-Init-Data": signed(3).replace("Lena", "Max")},
            json={"revision": 0, "text": "Hallo!"},
        )
        self.assertEqual(response.status, 401)
        self.provider.roleplay.assert_not_awaited()


def case_answers(case):
    return [case["inference"], case["key"], case["model"]]


class MiniAppGameTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        afternoon = datetime(2026, 11, 29, 12, tzinfo=ZoneInfo("Europe/Moscow")).timestamp()
        clock = patch("app.miniapp.time.time", return_value=afternoon)
        clock.start()
        self.addCleanup(clock.stop)
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.settings = Settings(TOKEN, "", "test-model", 1, frozenset(), Path(directory.name) / "test.db")
        self.client = TestClient(TestServer(create_app(self.settings)))
        await self.client.start_server()
        self.addAsyncCleanup(self.client.close)

    async def api(self, path, payload=None, *, user=101, expected=200):
        headers = {"X-Telegram-Init-Data": signed(user)}
        response = await (self.client.get(path, headers=headers) if payload is None
                          else self.client.post(path, headers=headers, json=payload))
        data = await response.json()
        self.assertEqual(response.status, expected, data)
        return data

    async def test_launch_log_is_scoped_and_redacted(self):
        headers = {"X-Telegram-Init-Data": signed(101), "X-Brezel-Platform": "android",
                   "X-Brezel-Device": "0123456789abcdef", "X-Brezel-Session": "aaaaaaaaaaaaaaaa",
                   "X-Brezel-Attempt": "2"}
        with self.assertLogs("app.miniapp", level="INFO") as records:
            self.assertEqual((await self.client.get("/api/game", headers=headers)).status, 200)
            await self.api("/api/game")
            headers.update({"X-Telegram-Init-Data": "invalid", "X-Brezel-Device": "private-value"})
            self.assertEqual((await self.client.get("/api/game", headers=headers)).status, 401)
        self.assertEqual(len(records.output), 4)
        self.assertIn("platform=android device=0123456789abcdef", records.output[0])
        self.assertIn("attempt=2 event=response status=200", records.output[1])
        self.assertIn("user=anonymous platform=android device=unknown", records.output[2])
        self.assertIn("status=401", records.output[3])
        for secret in ("user=101 ", "Lena", "auth_date", "private-value", TOKEN):
            self.assertNotIn(secret, str(records.output))
        worker = await self.client.get("/launch-worker.js")
        self.assertEqual(worker.status, 200)
        self.assertEqual(worker.content_type, "text/javascript")
        self.assertIn("navigate", await worker.text())

    async def test_worlds_separate_progress_and_shop_replay(self):
        from app.worlds import CASES
        path = "/api/game"
        initial = (await self.api(path))["game"]
        await self.api(path, {"op":"world","world":"ocean"})
        async def sea(cmd, expected=200):
            return await self.api(path, {"op":"ocean","action":cmd}, expected=expected)
        await sea({"op":"hatch","pet":0})
        await sea({"op":"selectLocation","location":28},409)
        await sea({"op":"learn","lesson":50,"mode":"lesson","answers":[]},409)
        for i in range(4):
            card = CASES[i]
            cmd = {"op":"learn","lesson":i,"mode":"lesson","answers":case_answers(card)}
            await sea(cmd)
            result = (await sea(cmd))["game"]
            self.assertEqual(result["wallet"]["coins"],(i+1)*20)
            self.assertEqual(result["ocean"]["growth"]["0"],i+1)
        self.assertIn(1,result["ocean"]["eggs"])
        self.assertIn("0",result["ocean"]["blankets"])
        self.assertEqual(result["ocean"]["done"],list(range(4)))
        await sea({"op":"selectLocation","location":1})
        purchase = {"op":"buy","sku":"food:apple","world":"ocean","seq":0,"price":14}
        await self.api(path,dict(purchase,price=0),expected=409)
        await self.api(path,purchase)
        await self.api(path,purchase,expected=409)
        land = (await self.api(path,{"op":"world","world":"land"}))["game"]
        self.assertEqual(land["wallet"]["coins"],66)
        for key in ["eggs","active","growth","inventory","location"]:
            self.assertEqual(land[key],initial[key])
        self.assertEqual(land["ocean"]["inventory"]["apple"],1)
        await sea({"op":"care","action":"pet"},409)

    async def test_daily_chest_and_history_are_world_specific(self):
        from app.level_exam import daily_total
        from app.worlds import CASES
        path = "/api/game"
        claim = {"op":"claimDaily","world":"ocean"}
        initial = (await self.api(path))["game"]
        day = initial["wallet"]["day"]
        reward = daily_total(day, "ocean")
        await self.api(path, {"op":"world","world":"ocean"})
        async def ocean(**action):
            return (await self.api(path, {"op":"ocean","action":action}))["game"]
        await ocean(op="hatch", pet=0)
        card = CASES[0]
        await ocean(op="learn", lesson=0, mode="lesson", answers=case_answers(card))
        await self.api(path, claim, expected=409)
        game = await ocean(op="care", action="checkup")
        self.assertNotIn("chestDate", game["ocean"])
        game = await ocean(op="care", action="wash")
        self.assertEqual(game["ocean"]["chestDate"], day)
        self.assertEqual(game["ocean"]["chestReward"], reward)
        self.assertEqual(game["dailyTasksDone"], 0)
        self.assertFalse((await self.api(path))["paidDaily"])
        self.assertEqual(game["ocean"]["history"][day]["lesson"], 1)
        self.assertEqual(game["wallet"]["coins"], 20 + reward)
        await self.api(path, claim, expected=409)
        await self.api(path, {"op":"world","world":"land"})
        await self.api(path, dict(claim, world="land"), expected=409)
        await self.api(path, claim, expected=409)
        self.assertEqual((await self.api(path))["game"]["wallet"]["coins"], 20 + reward)

    async def test_balloon_horse_egg_is_saved_hatched_and_ids_stay_stable(self):
        from app.db import Database
        from app.miniapp_game import (BALLOON_HORSE, BILLIONAIRE, PET_COUNT, REWARD_CATALOG,
                                      read_game, save_game)
        self.assertEqual((BILLIONAIRE["id"], BALLOON_HORSE["id"], PET_COUNT), (77, 78, 80))
        rare = REWARD_CATALOG["rare"]
        self.assertEqual([goal.get("pet", 30 + index) for index, goal in enumerate(rare)],
                         [*range(30, 67), 78])
        self.assertEqual(len(REWARD_CATALOG["locations"]), 53)
        self.assertEqual(REWARD_CATALOG["locations"][:3], [0, 6, 12])
        path = "/api/game"
        await self.api(path)
        database = Database(self.settings.db_path)
        await database.connect(initialize=False)
        self.addAsyncCleanup(database.close)
        game, notifications = await read_game(database, 101)
        starter = game["eggs"][0]
        game["dailyTasksDone"] = 29
        await save_game(database, 101, game, notifications)
        self.assertNotIn(78, (await self.api(path))["game"]["eggs"])
        game, notifications = await read_game(database, 101)
        game["dailyTasksDone"] = 30
        await save_game(database, 101, game, notifications)
        saved = (await self.api(path))["game"]
        self.assertIn(starter, saved["eggs"])
        self.assertEqual(saved["eggs"].count(78), 1)
        again = (await self.api(path))["game"]
        self.assertEqual(again["eggs"].count(78), 1)
        hatched = (await self.api(path, dict(op="hatch", pet=78)))["game"]
        self.assertIn(78, hatched["owned"])
        self.assertNotIn(78, hatched["eggs"])
        final = (await self.api(path))["game"]
        self.assertEqual(final["owned"].count(78), 1)
        self.assertNotIn(78, final["eggs"])
        self.assertIn(starter, final["eggs"])

    async def test_land_lesson_pays_last_daily_task_in_answer_transaction(self):
        from app.db import Database
        from app.level_exam import daily_total
        from app.miniapp_game import read_game
        path = "/api/game"
        moment = datetime(2026, 12, 1, 12, tzinfo=ZoneInfo("Europe/Moscow")).timestamp()
        with patch("app.miniapp.time.time", return_value=moment):
            egg, = (await self.api(path))["game"]["eggs"]
            await self.api(path, dict(op="hatch", pet=egg))
            await self.api(path, dict(op="care", action="drink"))
            await self.api(path, dict(op="care", action="pet"))
            quiz = (await self.api("/api/study", dict(op="start",mode="daily")))["study"]
            self.assertEqual(quiz["kind"], "lesson")
            for pos, answer in enumerate(lesson_answers(quiz["lessonId"])):
                await self.api("/api/study",dict(op="answer",id=quiz["id"],position=pos,answer=answer))
            day = "2026-12-01"
            reward = daily_total(day, "land")
            self.assertEqual(reward, 28)
            database = Database(self.settings.db_path)
            await database.connect(initialize=False)
            self.addAsyncCleanup(database.close)
            game, _ = await read_game(database,101)
            self.assertEqual(game["chestDate"], day)
            self.assertEqual(game["chestReward"], reward)
            self.assertEqual(game["wallet"]["coins"], 20 + reward)
            self.assertEqual((await self.api(path))["game"]["wallet"]["coins"], 20 + reward)

    async def test_ocean_rejects_old_shortcut_and_preserves_saved_progress(self):
        from app.worlds import COURSE, CASES
        from app.db import Database
        from app.miniapp_game import read_game, save_game
        path = "/api/game"
        await self.api(path, dict(op="world", world="ocean"))
        db = Database(self.settings.db_path)
        await db.connect(initialize=False)
        self.addAsyncCleanup(db.close)
        game, notifications = await read_game(db,101)
        old = dict(done=[*range(32),95],exams=[7,15],bookmarks=[32,76],errors=[48],
                   finals={"B1":{"best":11,"paid":True}},reviews={"32":{"due":"2026-12-25","level":4}})
        game["ocean"].update(old)
        await save_game(db,101,game,notifications)
        c = COURSE[64]
        action = dict(op="learn",lesson=64,mode="lesson")
        for wrong in [[c["word"],c["line"].replace("___",c["word"])], [*case_answers(CASES[64])[:2],"ok"]]:
            await self.api(path,dict(op="ocean",action=dict(action,answers=wrong)),expected=409)
        updated = (await self.api(path,dict(op="ocean",action=dict(action,answers=case_answers(CASES[64])))))["game"]["ocean"]
        self.assertEqual(updated["done"], [*old["done"],64])
        self.assertEqual(updated["reviews"]["32"], old["reviews"]["32"])
        for key in ("bookmarks","exams","errors","finals"):
            self.assertEqual(updated[key],old[key])

    async def test_ocean_can_start_at_c1_and_exam_requires_its_eight_lessons(self):
        from app.worlds import CASES
        path = "/api/game"
        await self.api(path, {"op":"world","world":"ocean"})

        async def submit(action, status=200):
            result = await self.api(path, {"op":"ocean","action":action}, expected=status)
            return result.get("game")

        await submit({"op":"hatch","pet":0})
        bookmark = {"op":"bookmark","lesson":95,"saved":True}
        await submit(bookmark)
        saved = await submit(bookmark)
        self.assertEqual(saved["ocean"]["bookmarks"], [95])
        self.assertEqual(saved["wallet"]["coins"], 0)
        await submit(dict(bookmark,lesson=96),409)
        exam = {"op":"learn","lesson":95,"mode":"exam","answers":[c["key"] for c in CASES[88:]]}
        for n,i in enumerate([95,89,92,88,93,91,90,94]):
            await submit(exam,409)
            c = CASES[i]
            action = {"op":"learn","lesson":i,"mode":"lesson","answers":case_answers(c)}
            await submit(action)
            game = await submit(action)
            self.assertEqual(game["wallet"]["coins"], 20*(n+1))
            self.assertEqual(len(game["ocean"]["done"]), n+1)
        self.assertEqual((await submit(exam))["ocean"]["exams"], [95])
        self.assertEqual((await submit(dict(bookmark,saved=False)))["ocean"]["bookmarks"], [])

    async def test_long_break_preserves_horse_and_clears_missing_mentor(self):
        from app.db import Database
        from app.miniapp_game import new_game, read_game, save_game, credit_activity
        await self.api("/api/game")
        db = Database(self.settings.db_path)
        await db.connect(initialize=False)
        self.addAsyncCleanup(db.close)
        game = dict(new_game(), dailyTasksDone=31, dailyTaskDays={"land:2026-12-27": 1},
                    owned=[0, 78], active=78, eggs=[], growth={"78": 126},
                    mastery={"78": {"lesson": 7}}, mentor=54)
        game.pop("landTaskCounter", None)
        for _ in range(2):
            await save_game(db, 101, game, False)
            game, _ = await read_game(db, 101)
            self.assertEqual((game["dailyTasksDone"], game["active"], game["mastery"]["78"]["lesson"]), (31, 78, 7))
            self.assertIsNone(game["mentor"])
        game.update(mentor=54, active=0)
        credit_activity(game, "lesson", "unit", "2026-12-27")
        self.assertEqual(game["growth"]["0"], 1)

    def test_ocean_practice_counts_separately_from_growth(self):
        from app.worlds import CASES, learn
        from app.miniapp_game import new_game
        game, day = new_game(), "2026-12-27"
        sea = dict(new_game(), done=list(range(24)), practice={}, exams=[], active=0,
                   owned=[0], eggs=[], growth={"0": 126})
        for i in (7, 15, 23):
            learn(game, sea, dict(mode="exam", lesson=i, answers=[c["key"] for c in CASES[i-7:i+1]]), day)
        self.assertEqual(sea["mastery"]["0"], {"exam": 3})
        sea.update(active=1, owned=[0, 1])
        for mode in ("lesson", "errors"):
            learn(game, sea, dict(mode=mode, lesson=0, answers=case_answers(CASES[0])), day)
        self.assertEqual(sea["practice"]["errors"], 1)
        self.assertEqual(sea["growth"]["1"], 1)
        sea["active"] = None
        learn(game, sea, dict(mode="review", lesson=0, answers=case_answers(CASES[0])), day)
        self.assertEqual(sea["practice"]["review"], 1)

    def test_lesson_income_is_independent_of_growth_and_daily_practice(self):
        from app.worlds import CASES, wallet, pay, learn
        from app.miniapp_game import new_game
        game = new_game()
        day = "2026-12-13"
        sea = dict(new_game(), done=[], practice={}, exams=[])
        for i in range(7):
            self.assertEqual(pay(game, day, f"de:{i}"), 10 if i < 6 else 0)
        card = CASES[0]
        body = dict(lesson=0, mode="lesson", answers=case_answers(card))
        learn(game, sea, body, day)
        learn(game, sea, body, day)
        self.assertEqual(wallet(game, day)["coins"], 80)
        learn(game, sea, body, "2026-12-14")
        learn(game, sea, body, "2026-12-14")
        self.assertEqual(game["wallet"]["coins"], 90)
        self.assertEqual(pay(game, "2026-12-14", "en:1"), 10)
        self.assertEqual(pay(game, "2026-12-14", "en:1", first=True), 20)
        self.assertEqual(pay(game, "2026-12-14", "en:1", first=True), 0)

    def test_billionaire_preserves_spending_and_grants_once_across_worlds(self):
        from app.worlds import wallet, purchase, pay
        from app.miniapp_game import new_game, refresh_rewards, apply_game
        day = "2026-12-20"
        game = new_game()
        game["wallet"] = dict(day=day, coins=800, seq=1, earned=0, credits=[])
        game["tickets"] = 1
        money = wallet(game, day)
        self.assertEqual(money["lifetime"], 980)
        purchase(game, dict(sku="food:apple", price=14, seq=1, world="land"), day)
        self.assertNotIn(77, game["eggs"])
        game["world"] = "ocean"
        pay(game, day, "ocean:0", first=True)
        self.assertEqual((money["coins"], money["lifetime"]), (806, 1000))
        self.assertEqual(game["eggs"].count(77), 1)
        progress = dict(levels={"A1":0,"A2":0,"B1":0},streak=0,completed=0,exams=0,perfectExams=0)
        game["world"] = "land"
        refresh_rewards(game, progress)
        self.assertEqual(len(game["eggs"]), 2)
        apply_game(game, progress, dict(op="hatch", pet=77), 1780000000)
        pay(game, day, "land:0", first=True)
        refresh_rewards(game, progress)
        self.assertNotIn(77, game["eggs"])
        self.assertIn(77, game["owned"])
        self.assertEqual(wallet(game, "2026-12-21")["lifetime"], 1020)

    def test_daily_last_care_and_existing_eligible_wallet(self):
        from app.worlds import wallet
        from app.level_exam import credit_daily, daily_task_ids, daily_total, log_study, yard_task
        from app.miniapp_game import new_game
        game = new_game()
        game["wallet"] = dict(day="2026-12-19", coins=1010, seq=0, earned=10, credits=[])
        care_actions = dict(care_drink="drink", care_pet="pet", care_checkup="checkup",
                            care_wash="wash", care_groom="groom", care_walk="walk", care_play="play")
        def complete(day, task_id):
            if task_id == "study_any" or task_id == "study_lesson":
                log_study(game, day, "lesson")
            elif task_id == "study_practice":
                log_study(game, day, "practice")
            elif task_id == "care_any":
                yard_task(game, day, dict(op="care", action="pet"))
            elif task_id == "trick_any":
                yard_task(game, day, dict(op="showTrick"))
            else:
                yard_task(game, day, dict(op="care", action=care_actions[task_id]))
        expected = 1010
        for day in ("2026-12-20", "2026-12-21"):
            wallet(game, day)
            self.assertEqual(day, game["wallet"]["day"])
            self.assertEqual(game["eggs"].count(77), 1)
            tasks = daily_task_ids(day, "land")
            for task_id in tasks[:-1]:
                complete(day, task_id)
            self.assertFalse(credit_daily(game, game, day))
            complete(day, tasks[-1])
            self.assertTrue(credit_daily(game, game, day))
            reward = daily_total(day, "land")
            self.assertEqual(game["chestReward"], reward)
            expected += reward
            self.assertFalse(credit_daily(game, game, day))
        self.assertEqual(game["wallet"]["coins"], expected)
        self.assertEqual(game["wallet"]["lifetime"], expected)

    def test_winter_shop(self):
        from app.worlds import purchase, wallet, price
        from app.miniapp_game import GameError, new_game, refresh_rewards, apply_game
        from datetime import datetime
        end = int(datetime.fromisoformat("2027-01-11T00:00:00+03:00").timestamp())
        day = "2027-01-09"
        game = dict(new_game(), active=0, owned=[0], eggs=[])
        game["ocean"] = dict(new_game(), active=0, owned=[0], eggs=[], purchases=[])
        money = wallet(game, day)
        money["coins"] = 900
        for world, pet, place in [("land",79,70), ("ocean",54,38)]:
            game["world"] = world
            target = game if world == "land" else game["ocean"]
            for kind in ("pet", "place", "skin"):
                body = dict(seq=money["seq"], world=world, sku=kind+":winter", price=150)
                for now, cost in [(end,150),(end-1,120)]:
                    with self.assertRaises(GameError):
                        purchase(game, dict(body, price=cost), day, now)
                purchase(game, body, day, end-1)
                with self.assertRaises(GameError):
                    purchase(game, dict(body,seq=money["seq"]), day, end-1)
            self.assertEqual(target["eggs"], [pet])
            self.assertEqual(target["purchases"], [place])
            progress = dict(levels={"A1":0,"A2":0,"B1":0},streak=0,completed=0,exams=0,perfectExams=0)
            refresh_rewards(game, progress)
            apply_game(target, progress, dict(op="hatch", pet=pet), end+1)
            apply_game(target, progress, dict(op="selectSkin", skin="santa_hat"), end+2)
            self.assertEqual(target["skins"][str(pet)], "santa_hat")
            if world == "land":
                apply_game(game, progress, dict(op="selectLocation", location=place), end+3)
        self.assertEqual((money["coins"], money["seq"]), (0,6))
        self.assertEqual(price("pet","9",True,"2027-01-10"),1140)

    def test_worlds_entire_catalog_and_wheel(self):
        from app.worlds import CAT, CASES, COURSE, price, purchase, wallet, pay, learn
        from app.miniapp_game import GameError, new_game, refresh_rewards, spin_wheel
        from uuid import uuid4
        game = new_game()
        day = "2026-12-13"
        game.update(active=0,eggs=[],owned=[0])
        progress = dict(levels={"A1":0,"A2":0,"B1":0},streak=0,completed=0,exams=0,perfectExams=0)
        w = wallet(game,day)
        w["coins"] = 100000
        sea = game["ocean"] = dict(new_game(),owned=[0],active=0,eggs=[],done=[],practice={},exams=[])
        self.assertEqual((len(CAT["land"]),len(CAT["fish"]),len(CAT["sea"]),len(CAT["earth"]),len(CAT["gems"])),(10,55,39,12,20))
        self.assertEqual(len(COURSE),96)
        self.assertEqual(len(CASES),96)
        for i,c in enumerate(CASES):
            self.assertIn("___",c["line"])
            learn(game,sea,dict(lesson=i,mode="lesson",answers=case_answers(c)),day)
        self.assertEqual(len(sea["eggs"]),43)
        self.assertEqual(len(sea["blankets"]),20)
        for world,target in [("land",game),("ocean",sea)]:
            game["world"] = world
            for kind in ("pet","skin","place"):
                for i in range(10):
                    amount = price(kind,str(i),world=="ocean",day)
                    body = dict(seq=w["seq"],sku=kind+":"+str(i),price=amount,world=world)
                    purchase(game,body,day)
                    with self.assertRaises(GameError):
                        purchase(game,dict(body,seq=w["seq"]),day)
            self.assertEqual(len(target["purchases"]),10)
            self.assertIn("solid9",target["blankets"])
        refresh_rewards(game,progress)
        self.assertIn("solid9",game["blankets"])
        self.assertIn(76,game["eggs"])
        game["tickets"] = 2
        for i in range(3):
            spin_wheel(game,progress,str(uuid4()))
        self.assertIn(69,game["wheelLocations"])
        self.assertEqual(len(game["wheelSpins"]),3)
        self.assertEqual(pay(game, "2026-12-14","a",10),10)
        self.assertEqual(pay(game, "2026-12-14","a",10),0)

    async def test_wheel_keeps_secret_egg_and_charges_a_spin_once(self):
        from uuid import uuid4

        path = "/api/game"
        initial = await self.api(path)
        starter, = initial["game"]["eggs"]
        self.assertEqual(initial["wheel"]["tokens"], 1)
        action = {"op": "spinWheel", "spin": str(uuid4())}
        with patch("app.miniapp_game.secrets.choice", side_effect=["secretHorse", 65]):
            first, retry = await asyncio.gather(self.api(path, action), self.api(path, action))
        for result in (first, retry):
            self.assertEqual(result["wheel"]["tokens"], 0)
            self.assertEqual(result["game"]["eggs"], [starter, 65])
            self.assertEqual(result["game"]["wheelSpins"], {action["spin"]: {"kind": "secretHorse", "item": 65}})
        await self.api(path, {"op": "spinWheel", "spin": str(uuid4())}, expected=409)
        await self.api(path, {"op": "selectLocation", "location": 58}, expected=409)
        self.assertEqual((await self.api(path))["game"]["eggs"], [starter, 65])
        self.assertEqual((await self.api(path, {"op": "hatch", "pet": 65}))["game"]["active"], 65)

    def test_wheel_counts_distinct_local_days_across_gaps(self):
        from app.miniapp_game import credit_wheel_visit, wheel_visit_days

        zone = ZoneInfo("Europe/Moscow")
        game = {"wheelVisitDay": "2026-11-01", "wheelVisitRun": 3, "wheelBestVisitRun": 94}
        self.assertEqual(wheel_visit_days(game), 97)
        for day, hour, count in [(2, 20, 98), (2, 20, 98), (2, 21, 99), (7, 12, 100), (7, 15, 100)]:
            at = int(datetime(2026, 11, day, hour, tzinfo=ZoneInfo("UTC")).timestamp())
            credit_wheel_visit(game, at, zone)
            self.assertEqual(wheel_visit_days(game), count)

    async def test_wheel_grants_tokens_for_persisted_goals_and_potion_advances_to_adult(self):
        from uuid import uuid4

        from app.course import LEVELS
        from app.db import Database
        from app.miniapp_game import credit_practice, read_game, save_game

        path = "/api/game"
        initial = await self.api(path)
        pet, = initial["game"]["eggs"]
        await self.api(path, {"op": "hatch", "pet": pet})
        database = Database(self.settings.db_path)
        await database.connect(initialize=False)
        self.addAsyncCleanup(database.close)
        game, notifications = await read_game(database, 101)
        game.pop("wheelVisitDays", None)
        game.update(wheelVisitDay="2026-11-10", wheelVisitRun=99, wheelBestVisitRun=99)
        for mode in ("reviews", "pictures"):
            for index in range(100):
                await credit_practice(database, 101, mode, str(index))
        await save_game(database, 101, game, notifications)
        self.assertEqual((await self.api(path))["wheel"]["tokens"], 4)
        self.assertEqual((await self.api(path))["game"]["wheelVisitDays"], 100)
        for expected, lessons in enumerate(LEVELS.values(), start=5):
            for lesson in lessons:
                await database.save_lesson_result(101, lesson["id"], 3, 3, passed=True)
            self.assertEqual((await self.api(path))["wheel"]["tokens"], expected)
        with patch("app.miniapp_game.secrets.choice", side_effect=["potion", None, "secretLocation", 58]):
            await self.api(path, {"op": "spinWheel", "spin": str(uuid4())})
            await self.api(path, {"op": "spinWheel", "spin": str(uuid4())})
        grown = await self.api(path, {"op": "useGrowthPotion", "pet": pet})
        self.assertEqual(grown["game"]["growth"][str(pet)], 126)
        self.assertEqual(grown["game"]["growthPotions"], 0)
        await self.api(path, {"op": "useGrowthPotion", "pet": pet}, expected=409)
        selected = await self.api(path, {"op": "selectLocation", "location": 58})
        self.assertEqual(selected["game"]["location"], 58)
        self.assertEqual(selected["wheel"]["tokens"], 5)

    async def test_care_recovery_waits_for_two_actions_and_credits_the_return_once(self):
        from app.db import Database
        from app.miniapp_game import read_game, save_game

        game = (await self.api("/api/game"))["game"]
        hatched = await self.api("/api/game", {"op": "hatch", "pet": game["eggs"][0]})
        pet = hatched["game"]["active"]
        database = Database(self.settings.db_path)
        await database.connect(initialize=False)
        self.addAsyncCleanup(database.close)
        game, notifications = await read_game(database, 101)
        game["careDay"] = "2026-11-25"
        game["growth"][str(pet)] = 18
        game["dirtyCleanups"] = 2
        await save_game(database, 101, game, notifications)

        snapshot = await self.api("/api/game")
        self.assertEqual(snapshot["careVisit"], {"done": False, "remaining": 2, "ballPaused": True})
        await self.api("/api/game", {"op": "selectLocation", "location": 56}, expected=409)
        await self.api("/api/game", {"op": "care", "action": "play"}, expected=409)
        first = await self.api("/api/game", {"op": "care", "action": "drink"})
        self.assertEqual(first["careVisit"], {"done": False, "remaining": 1, "ballPaused": True})
        second = await self.api("/api/game", {"op": "care", "action": "pet"})
        self.assertEqual(second["careVisit"], {"done": True, "remaining": 0, "ballPaused": False})
        self.assertIn("night-velvet", second["game"]["blankets"])
        self.assertEqual(second["game"]["growth"][str(pet)], 18)
        again = await self.api("/api/game", {"op": "care", "action": "pet"})
        self.assertEqual(again["game"]["careRecoveries"], 1)
        await self.api("/api/game", {"op": "care", "action": "play"})

        game, notifications = await read_game(database, 101)
        now = int(time.time())
        game["mess"][f"{pet}:0"] = [{"id": now - offset, "x": 40 + offset, "y": 92}
                                    for offset in range(3)]
        await save_game(database, 101, game, notifications)
        cleaned = await self.api("/api/game", {"op": "care", "action": "clean"})
        self.assertEqual(cleaned["game"]["dirtyCleanups"], 3)
        visible = await self.api("/api/game", {"op": "selectLocation", "location": 56})
        self.assertEqual(visible["game"]["location"], 56)

    async def test_my_words_are_private_idempotent_and_practice_grades_the_article(self):
        path = "/api/study/words"
        response = await self.client.get(path)
        self.assertEqual(response.status, 401)
        source = await self.api(path + "?source=l09a")
        word = next(word for word in source["words"] if word["plural"] and word["de"].startswith("der "))
        selection = {key: word[key] for key in ("source", "entry")}
        for _ in range(2):
            await self.api(path, {**selection, "saved": True})
        self.assertEqual(len((await self.api(path))["words"]), 1)
        self.assertEqual((await self.api(path, user=102))["words"], [])
        quiz = (await self.api("/api/study", {"op": "start", "mode": "words"}))["study"]
        self.assertEqual(quiz["kind"], "words")
        result = await self.api("/api/study", {"op": "answer", "id": quiz["id"], "position": 0,
                                               "answer": word["de"].removeprefix("der ")})
        self.assertFalse(result["study"]["passed"])
        self.assertEqual(result["study"]["feedback"]["sample"], word["de"])
        await self.api(path, {**selection, "saved": False})
        self.assertEqual((await self.api(path))["words"], [])

    async def test_error_drill_prioritizes_repeat_misses_and_adds_fresh_exercises(self):
        from app import cards
        from app.db import Database
        from app.miniapp_game import credit_practice
        from app.miniapp_personal import TRANSFER

        initial = await self.api("/api/game")
        await self.api("/api/game", {"op": "hatch", "pet": initial["game"]["eggs"][0]})
        database = Database(self.settings.db_path)
        await database.connect(initialize=False)
        self.addAsyncCleanup(database.close)
        for index in range(49):
            await credit_practice(database, 101, "errors", f"completed-drill-{index}")
        await database.db.commit()
        self.assertNotIn(64, (await self.api("/api/game"))["game"]["eggs"])
        await self.api("/api/game", {"op": "selectLocation", "location": 57}, expected=409)
        first = "m.l17a.1"
        for uid in ("m.l01a.1", first, first):
            await database.record_answer(101, uid, False, "2026-11-29")
        quiz = (await self.api("/api/study", {"op": "start", "mode": "errors"}))["study"]
        self.assertEqual(quiz["card"]["prompt"], cards.card(first)["prompt"])
        self.assertEqual(quiz["total"], 4)
        answers = [cards.card(first)["answer"], *(de for _, de in TRANSFER["l17"][1])]
        for position, answer in enumerate(answers):
            answer_request = {"op": "answer", "id": quiz["id"], "position": position, "answer": answer}
            quiz = (await self.api("/api/study", answer_request))["study"]
        self.assertTrue(quiz["passed"])
        self.assertNotIn("reward", quiz)
        await self.api("/api/study", answer_request, expected=409)
        game = await self.api("/api/game")
        self.assertEqual(game["study"]["practice"]["errors"], 50)
        self.assertEqual(game["study"]["completed"], 0)
        self.assertEqual(game["game"]["eggs"].count(64), 1)
        selected = await self.api("/api/game", {"op": "selectLocation", "location": 57})
        self.assertEqual(selected["game"]["location"], 57)
        hatched = await self.api("/api/game", {"op": "hatch", "pet": 64})
        self.assertIn(64, hatched["game"]["owned"])
        self.assertNotIn(64, hatched["game"]["eggs"])
        following = (await self.api("/api/study", {"op": "start", "mode": "errors"}))["study"]
        self.assertEqual(following["card"]["prompt"], cards.card("m.l01a.1")["prompt"])

    async def test_lesson_repair_typo_followup_and_weekly_skill(self):
        from app import cards
        from app.course import BY_ID
        from app.db import Database

        database = Database(self.settings.db_path)
        await database.connect(initialize=False)
        self.addAsyncCleanup(database.close)
        path = "/api/study"

        async def submit(quiz, answer):
            return (await self.api(path, {"op": "answer", "id": quiz["id"],
                                         "position": quiz["position"], "answer": answer}))["study"]

        with patch("app.db.utc_now", return_value="2026-11-29T09:00:00+00:00"):
            quiz = (await self.api(path, {"op": "start", "mode": "lesson", "lesson": "l17a"}))["study"]
            answer, *other = lesson_answers("l17a")
            for value in [(answer + 1) % len(quiz["card"]["options"]), *other]:
                quiz = await submit(quiz, value)
            self.assertTrue(quiz["lessonRepair"])
            await self.api(path, {"op": "start", "mode": "errors", "source": "other-lesson"}, expected=409)
            drill = (await self.api(path, {"op": "start", "mode": "errors", "source": quiz["id"]}))["study"]
            self.assertEqual(drill["total"], 3)
            drill = await submit(drill, answer)
            self.assertTrue(drill["feedback"]["repaired"])
            self.assertEqual(drill["repairedCount"], 1)
            self.assertEqual(drill["answerStreak"], 1)
            drill = await submit(drill, "Ich sehe den Hnud.")
            self.assertTrue(drill["feedback"]["correct"])
            self.assertNotIn("repaired", drill["feedback"])
            self.assertTrue(drill["feedback"]["typo"])
            self.assertEqual((await self.api(path))["study"]["answerStreak"], 2)
            self.assertEqual(drill["feedback"]["sample"], "Ich sehe den Hund.")
            drill = await submit(drill, "Wir kaufen dem Stuhl.")
            self.assertFalse(drill["feedback"]["correct"])
            self.assertEqual(drill["answerStreak"], 0)
            self.assertEqual(drill["repairedCount"], 1)
            self.assertTrue(drill["followupDue"])
        self.assertNotIn("transfer.l17.2", await database.review_ids(101, 100, "2026-12-01"))
        self.assertIn("transfer.l17.2", await database.review_ids(101, 100, "2026-12-02"))
        with patch("app.db.utc_now", return_value="2026-11-22T09:00:00+00:00"):
            await database.record_answer(101, "m.l17a.1", False, "2026-11-22")
        overview = (await self.api(path + "?skills=1"))["skills"]
        row, = [item for item in overview if item["id"] == "l17"]
        self.assertEqual(row["title"], BY_ID["l17"]["title_ru"])
        self.assertEqual(row["previous"], {"correct": 0, "total": 1})
        self.assertEqual(row["current"], {"correct": len(other) + 2, "total": len(other) + 4})
        trained = (await self.api(path, {"op": "start", "mode": "errors", "topic": "l17"}))["study"]
        self.assertIn(BY_ID["l17"]["title_ru"], trained["title"])
        self.assertFalse(cards.has_typo("Ich sehe Hund den.", "Ich sehe den Hund."))
        self.assertFalse(cards.has_typo("Ich komm nach Hause.", "Ich komme nach Hause."))

    async def test_yard_tricks_requests_and_favorite_persist_per_pet(self):
        from app.db import Database
        from app.miniapp_game import favorite_treat, read_game, save_game

        path = "/api/game"
        initial = await self.api(path)
        pet = initial["game"]["eggs"][0]
        snapshot = await self.api(path, {"op": "hatch", "pet": pet})
        self.assertEqual(snapshot["yard"]["tricks"]["nod"]["sessions"], 0)
        self.assertIsNone(snapshot["yard"]["favorite"])
        self.assertFalse(snapshot["yard"]["requestDone"])
        action = snapshot["yard"]["request"]
        care = {"op": "care", "action": action, "food": "hay"}
        self.assertTrue((await self.api(path, care))["yard"]["requestDone"])
        self.assertTrue((await self.api(path))["yard"]["requestDone"])

        database = Database(self.settings.db_path)
        await database.connect(initialize=False)
        self.addAsyncCleanup(database.close)
        game, notifications = await read_game(database, 101)
        treat = favorite_treat(pet)
        game["inventory"][treat] = 1
        game["care"][str(pet)]["mood"] = 20
        await save_game(database, 101, game, notifications)
        fed = await self.api(path, {"op": "care", "action": "feed", "food": treat})
        self.assertEqual(fed["yard"]["favorite"], treat)
        self.assertGreaterEqual(fed["game"]["care"][str(pet)]["mood"], 34)

        train = {"op": "trainTrick", "pet": pet, "trick": "nod"}
        show = {**train, "op": "showTrick"}
        await self.api(path, show, expected=409)
        await self.api(path, {**train, "pet": pet + 1}, expected=409)
        for day, count in [(29, 1), (30, 2), (1, 3)]:
            now = datetime(2026, 12 if day == 1 else 11, day, 12, tzinfo=ZoneInfo("Europe/Moscow"))
            with patch("app.miniapp.time.time", return_value=now.timestamp()):
                sequence = ["call", "signal", "praise", "signal"][:count + 1]
                await self.api(path, {**train, "sequence": sequence[::-1]}, expected=409)
                self.assertEqual((await self.api(path))["yard"]["tricks"]["nod"]["sessions"], count - 1)
                yard = (await self.api(path, {**train, "sequence": sequence}))["yard"]
                self.assertEqual(yard["tricks"]["nod"], {"sessions": count, "trainedToday": True})
                self.assertEqual(yard["tricks"]["prance"]["sessions"], 0)
                self.assertEqual(yard["requestDone"], count == 1)
                await self.api(path, {**train, "sequence": sequence}, expected=409)
                if count == 3:
                    self.assertEqual((await self.api(path, show))["yard"]["tricks"]["nod"]["sessions"], 3)

    async def test_night_schedule_and_offline_care_from_a_clean_yard(self):
        path = "/api/game"
        zone = ZoneInfo("Europe/Moscow")
        evening = int(datetime(2026, 11, 29, 22, 55, tzinfo=zone).timestamp())
        bedtime = evening + 5 * 60
        wake = bedtime + 9 * 3600
        with patch("app.miniapp.time.time", return_value=evening):
            pet, = (await self.api(path))["game"]["eggs"]
            initial = await self.api(path, {"op": "hatch", "pet": pet})
            self.assertEqual(initial["nightStartsAt"], bedtime)
        with patch("app.miniapp.time.time", return_value=bedtime):
            rejected = await self.api(path, {"op": "care", "action": "wake"}, expected=409)
            self.assertIn("08:00", rejected["error"])
        with patch("app.miniapp.time.time", return_value=wake):
            morning = await self.api(path)
            care = morning["game"]["care"][str(pet)]
            self.assertEqual(care["satiety"], 39)
            self.assertEqual(care["hydration"], 33)
            self.assertGreater(care["energy"], initial["game"]["care"][str(pet)]["energy"])
            piles = morning["game"]["mess"][f"{pet}:0"]
            self.assertEqual(len(piles), 3)
            self.assertEqual(len({pile["x"] for pile in piles}), 3)
            self.assertEqual(morning["game"], (await self.api(path))["game"])
            await self.api(path, {"op": "care", "action": "drink"})

    async def test_yard_timer_survives_refreshes_and_restarts_after_cleaning(self):
        path = "/api/game"
        start = int(datetime(2026, 11, 29, 8, tzinfo=ZoneInfo("Europe/Moscow")).timestamp())
        hour = 3600
        with patch("app.miniapp.time.time", return_value=start):
            pet, = (await self.api(path))["game"]["eggs"]
            await self.api(path, {"op": "hatch", "pet": pet})
        pen = f"{pet}:0"
        for elapsed in (1, 2):
            with patch("app.miniapp.time.time", return_value=start + elapsed * hour):
                self.assertFalse((await self.api(path))["game"]["mess"].get(pen))
        with patch("app.miniapp.time.time", return_value=start + 9 * hour):
            dirty = (await self.api(path))["game"]
            self.assertEqual(len(dirty["mess"][pen]), 3)
            cleaned = (await self.api(path, {"op": "care", "action": "clean"}))["game"]
            self.assertEqual(cleaned["care"][str(pet)]["mood"], dirty["care"][str(pet)]["mood"] + 9)
            self.assertNotIn(pen, cleaned["mess"])
        with patch("app.miniapp.time.time", return_value=start + 12 * hour - 1):
            self.assertNotIn(pen, (await self.api(path))["game"]["mess"])
        with patch("app.miniapp.time.time", return_value=start + 12 * hour):
            self.assertEqual(len((await self.api(path))["game"]["mess"][pen]), 1)
        with patch("app.miniapp.time.time", return_value=start + 48 * hour):
            self.assertEqual(len((await self.api(path))["game"]["mess"][pen]), 8)

    async def test_current_streak_expires_but_record_and_reward_survive(self):
        from app.db import Database

        await self.api("/api/game")
        database = Database(self.settings.db_path)
        await database.connect()
        self.addAsyncCleanup(database.close)
        await database.mark_study(101, "2026-11-21", 14)
        study = (await self.api("/api/game"))["study"]
        self.assertEqual(study["streak"], 0)
        self.assertEqual(study["bestStreak"], 14)
        await database.mark_study(101, "2026-11-29", 1)
        snapshot = await self.api("/api/game")
        self.assertEqual(snapshot["study"]["streak"], 1)
        self.assertEqual(snapshot["study"]["bestStreak"], 14)
        self.assertIn("fortnight", snapshot["game"]["blankets"])

    async def test_blanket_unlocks_through_care_and_is_equipped_per_pet(self):
        path = "/api/game"
        first_egg, = (await self.api(path))["game"]["eggs"]
        await self.api(path, {"op": "hatch", "pet": first_egg})
        await self.api(path, {"op": "selectSkin", "skin": "splash"}, expected=409)
        for _ in range(5):
            state = await self.api(path, {"op": "care", "action": "drink"})
        self.assertEqual(state["game"]["blankets"], ["splash"])
        await self.api(path, {"op": "selectSkin", "skin": "splash"})
        self.assertEqual((await self.api(path))["game"]["skins"][str(first_egg)], "splash")
        self.assertEqual((await self.api(path, user=102))["game"]["blankets"], [])
        await self.api(path, {"op": "selectSkin", "skin": "invalid"}, expected=409)
        removed = await self.api(path, {"op": "selectSkin", "skin": "classic"})
        self.assertEqual(removed["game"]["skins"][str(first_egg)], "classic")
        self.assertEqual(removed["game"]["blankets"], ["splash"])

    async def test_care_and_study_progress_stay_with_the_same_user(self):
        game_path, study_path = "/api/game", "/api/study"
        state = await self.api(game_path)
        first_egg, = state["game"]["eggs"]
        self.assertLess(first_egg, 30)
        self.assertEqual(state["study"]["total"], 216)
        await self.api(game_path, {"op": "selectLocation", "location": 23}, expected=409)
        await self.api(game_path, {"op": "hatch", "pet": first_egg})
        asleep = await self.api(game_path, {"op": "care", "action": "sleep"})
        self.assertGreater(asleep["game"]["care"][str(first_egg)]["sleepUntil"], asleep["serverTime"])
        await self.api(game_path, {"op": "care", "action": "feed", "food": "brezel"}, expected=409)
        await self.api(game_path, {"op": "care", "action": "wake"})
        fed = await self.api(game_path, {"op": "care", "action": "feed", "food": "hay"})
        self.assertNotIn(31, fed["game"]["eggs"])
        self.assertIsNone((await self.api(game_path, user=102))["game"]["active"])
        started = await self.api(study_path, {"op": "start", "mode": "daily"})
        quiz = started["study"]
        self.assertEqual(quiz["card"]["kind"], "choice")
        self.assertEqual(len(quiz["intro"]["examples"]), 2)
        first_reply = {"op": "answer", "id": quiz["id"], "position": quiz["position"], "answer": 0}
        next_step = (await self.api(study_path, first_reply))["study"]
        resumed = (await self.api(study_path))["study"]
        self.assertEqual(next_step, resumed)
        await self.api(study_path, first_reply, expected=409)
        quiz_id = quiz["id"]
        for position, answer in enumerate(lesson_answers(quiz["lessonId"])[1:], start=1):
            result = await self.api(study_path, {"op": "answer", "id": quiz_id, "position": position, "answer": answer})
        self.assertTrue(result["study"]["passed"])
        progress = await self.api(game_path)
        self.assertEqual(progress["study"]["completed"], 1)
        self.assertEqual(result["study"]["reward"]["foods"], ["carrot"])
        self.assertEqual(progress["game"]["inventory"]["carrot"], 1)
        await self.api(game_path, {"op": "drop", "x": 44, "y": 80}, expected=409)
        from unittest.mock import patch

        with patch("app.miniapp.time.time", return_value=progress["serverTime"] + 50):
            dropped = await self.api(game_path, {"op": "drop", "x": 44, "y": 80})
        stored = await self.api(game_path)
        pen = f"{first_egg}:0"
        self.assertEqual(dropped["game"]["mess"][pen], stored["game"]["mess"][pen])
        cleared = await self.api(game_path, {"op": "care", "action": "clean"})
        self.assertNotIn(pen, cleared["game"]["mess"])
        await self.api(game_path, {"op": "care", "action": "clean"}, expected=409)
        self.assertEqual(progress["game"]["growth"][str(first_egg)], 1)
        from app.course import LEVELS
        from app.db import Database
        from app.miniapp_game import read_game, save_game

        database = Database(self.settings.db_path)
        await database.connect()
        self.addAsyncCleanup(database.close)
        game, notifications = await read_game(database, 101)
        game["foods"].extend(("brezel", "apple"))
        await save_game(database, 101, game, notifications)
        for lesson in LEVELS["A1"][1:6]:
            await database.save_lesson_result(101, lesson["id"], 3, 3, passed=True)
        new_pet = await self.api(game_path, {"op": "hatch", "pet": 31})
        self.assertEqual(new_pet["game"]["growth"][str(first_egg)], 1)
        self.assertEqual(new_pet["game"]["growth"]["31"], 0)

    async def test_word_bank_only_for_guided_practice(self):
        for user, difficulty in ((101, "guided"), (102, "independent")):
            payload = await self.api("/api/study", {"op": "start", "mode": "course", "difficulty": difficulty}, user=user)
            quiz = payload["study"]
            for position, answer in enumerate(lesson_answers(quiz["lessonId"])[:-1]):
                payload = await self.api("/api/study", {
                    "op": "answer", "id": quiz["id"], "position": position, "answer": answer,
                }, user=user)
            card = payload["study"]["card"]
            self.assertEqual(card["kind"], "type")
            if difficulty == "guided":
                self.assertIn("Guten", card["wordBank"])
                self.assertIn("Morgen!", card["wordBank"])
                self.assertGreater(len(card["wordBank"]), 2)
            else:
                self.assertNotIn("wordBank", card)

    async def test_daily_study_resumes_recall_then_grants_food_once(self):
        from datetime import date, timedelta

        from app import cards
        from app.course import LEVELS
        from app.db import Database
        from app.miniapp import user_day
        from app.miniapp_study import lesson_cards

        game_path, path = "/api/game", "/api/study"
        initial = await self.api(game_path)
        await self.api(game_path, {"op": "hatch", "pet": initial["game"]["eggs"][0]})
        db = Database(self.settings.db_path)
        await db.connect()
        self.addAsyncCleanup(db.close)
        first_lesson = LEVELS["A1"][0]["id"]
        review_id = next(uid for uid in lesson_cards(first_lesson) if cards.card(uid)["kind"] == "choice")
        yesterday = (date.fromisoformat(user_day(await db.get_user(101))) - timedelta(days=1)).isoformat()
        await db.record_answer(101, review_id, False, yesterday)
        start = {"op": "start", "mode": "daily"}
        review = (await self.api(path, start))["study"]
        self.assertTrue(review["daily"])
        self.assertFalse(review["dailyLast"])
        self.assertEqual(review["kind"], "review")
        self.assertEqual((await self.api(path, start))["study"]["id"], review["id"])
        await self.api(path, {"op": "answer", "id": review["id"], "position": 0, "answer": cards.card(review_id)["answer"]})
        midway = await self.api(game_path)
        self.assertEqual(midway["study"]["practice"]["reviews"], 1)
        self.assertTrue(midway["study"]["dailyReviewDone"])
        self.assertEqual(midway["game"]["inventory"]["carrot"], 0)
        lesson = (await self.api(path, start))["study"]
        self.assertTrue(lesson["dailyLast"])
        for position, answer in enumerate(lesson_answers(first_lesson)):
            response = await self.api(path, {"op": "answer", "id": lesson["id"], "position": position, "answer": answer})
        self.assertEqual(response["study"]["reward"]["foods"], ["carrot"])
        await self.api(path, start, expected=409)
        self.assertTrue((await self.api(game_path))["study"]["dailyComplete"])
        repeated = (await self.api(path, {"op": "start", "mode": "lesson", "lesson": first_lesson}))["study"]
        for position, answer in enumerate(lesson_answers(first_lesson)):
            await self.api(path, {"op": "answer", "id": repeated["id"], "position": position, "answer": answer})
        self.assertEqual((await self.api(game_path))["game"]["inventory"]["carrot"], 1)

    async def test_three_new_lessons_award_one_extra_hay_including_at_full_stock(self):
        from app.course import LEVELS

        path = "/api/study"
        ids = [lesson["id"] for lesson in LEVELS["A1"][:3]]
        for lesson_id, expected_count in zip([ids[0], *ids], [1, 1, 2, 0]):
            quiz = (await self.api(path, {"op": "start", "mode": "lesson", "lesson": lesson_id}))["study"]
            for position, answer in enumerate(lesson_answers(lesson_id)):
                result = await self.api(path, {"op": "answer", "id": quiz["id"], "position": position, "answer": answer})
            state = (await self.api("/api/game"))["game"]
            self.assertEqual(state["hayLessons"], expected_count)
            self.assertEqual(state["wallet"]["coins"], (ids.index(lesson_id)+1)*20)
            self.assertEqual(state["inventory"]["hay"], 4 if expected_count == 0 else 3)
        self.assertEqual(result["study"]["reward"]["foods"], ["hay"])

    async def test_study_answer_can_retry_after_database_failure(self):
        from unittest.mock import patch

        import aiosqlite

        from app.db import Database

        path = "/api/study"
        state = await self.api("/api/game")
        pet, = state["game"]["eggs"]
        await self.api("/api/game", {"op": "hatch", "pet": pet})
        quiz = (await self.api(path, {"op": "start", "mode": "course"}))["study"]
        answers = lesson_answers(quiz["lessonId"])
        for position, answer in enumerate(answers[:-1]):
            await self.api(path, {"op": "answer", "id": quiz["id"], "position": position, "answer": answer})
        last = len(answers) - 1
        final_answer = {"op": "answer", "id": quiz["id"], "position": last, "answer": answers[-1]}
        with (patch("app.miniapp.save_study", side_effect=aiosqlite.OperationalError("simulated write failure")),
              self.assertLogs("app.miniapp", "ERROR")):
            await self.api(path, final_answer, expected=503)
        self.assertEqual((await self.api(path))["study"]["position"], last)
        self.assertEqual((await self.api("/api/game"))["study"]["completed"], 0)
        result = await self.api(path, final_answer)
        self.assertTrue(result["study"]["passed"])
        self.assertEqual((await self.api("/api/game"))["game"]["growth"][str(pet)], 1)
        database = Database(self.settings.db_path)
        await database.connect()
        self.addAsyncCleanup(database.close)
        cursor = await database.db.execute("SELECT count(*) FROM attempts WHERE telegram_id = 101")
        self.assertEqual((await cursor.fetchone())[0], len(answers))

    async def test_existing_three_question_lesson_can_finish_with_old_pass_rule(self):
        from app.db import Database
        from app.miniapp_study import read_study, save_study

        path = "/api/study"
        start = {"op": "start", "mode": "lesson", "lesson": "l01a"}
        lesson = (await self.api(path, start))["study"]
        self.assertEqual(lesson["total"], 5)
        database = Database(self.settings.db_path)
        await database.connect()
        self.addAsyncCleanup(database.close)
        stored = await read_study(database, 101)
        stored.update(cards=stored["cards"][:2] + stored["cards"][-1:], position=2, score=1)
        await save_study(database, 101, stored)
        resumed = (await self.api(path))["study"]
        self.assertEqual((resumed["position"], resumed["total"]), (2, 3))
        result = (await self.api(path, {"op": "answer", "id": lesson["id"], "position": 2,
                                        "answer": lesson_answers("l01a")[-1]}))["study"]
        self.assertTrue(result["passed"])
        self.assertEqual((result["score"], result["total"]), (2, 3))
        self.assertEqual((await self.api(path, start))["study"]["total"], 5)

    async def test_berghain_and_lesson_reward_gates(self):
        from app.course import LEVELS
        from app.db import Database
        from app.miniapp_game import read_game, save_game

        first_egg, = (await self.api("/api/game"))["game"]["eggs"]
        database = Database(self.settings.db_path)
        await database.connect()
        self.addAsyncCleanup(database.close)
        lessons = [lesson["id"] for level in LEVELS.values() for lesson in level]
        for lesson in lessons[:47]:
            await database.save_lesson_result(101, lesson, 3, 3, passed=True)
        game, notifications = await read_game(database, 101)
        game["eggs"].append((first_egg + 1) % 30)
        game["location"] = 1
        await save_game(database, 101, game, notifications)
        await self.api("/api/game", {"op": "selectLocation", "location": 1}, expected=409)
        await self.api("/api/game", {"op": "hatch", "pet": (first_egg + 1) % 30}, expected=409)
        state = await self.api("/api/game")
        self.assertEqual(state["study"]["completed"], 47)
        self.assertEqual(state["game"]["location"], 0)
        self.assertEqual(state["game"]["eggs"], [first_egg])
        hatched = await self.api("/api/game", {"op": "hatch", "pet": first_egg})
        self.assertTrue(hatched["game"]["eggs"])
        await self.api("/api/game", {"op": "selectLocation", "location": 23}, expected=409)
        self.assertNotIn(47, (await self.api("/api/game"))["game"]["eggs"])
        await database.save_lesson_result(101, lessons[47], 3, 3, passed=True)
        changed = await self.api("/api/game", {"op": "selectLocation", "location": 23})
        self.assertEqual(changed["game"]["location"], 23)
        self.assertIn(47, changed["game"]["eggs"])
        unlocked = await self.api("/api/game", {"op": "hatch", "pet": 47})
        self.assertIn(47, unlocked["game"]["owned"])
        for completed, lesson in enumerate(lessons[48:-1], start=49):
            if completed in (156, 204):
                pet = 48 if completed == 156 else 49
                self.assertNotIn(pet, (await self.api("/api/game"))["game"]["eggs"])
            await database.save_lesson_result(101, lesson, 3, 3, passed=True)
            if completed in (156, 204):
                self.assertIn(pet, (await self.api("/api/game"))["game"]["eggs"])
        state = await self.api("/api/game")
        self.assertNotIn(38, state["game"]["eggs"])
        await database.save_lesson_result(101, lessons[-1], 3, 3, passed=True)
        state = await self.api("/api/game")
        self.assertIn(38, state["game"]["eggs"])
        self.assertEqual(len(set(state["game"]["eggs"])), len(state["game"]["eggs"]))
        self.assertEqual(state["study"]["completed"], 216)

    async def test_pet_reminders_require_consent_and_respect_quiet_hours(self):
        from datetime import datetime, timedelta, timezone

        from app.db import Database
        from app.miniapp_game import claim_notification, pending_notifications, read_game, save_game

        state = await self.api("/api/game")
        await self.api("/api/game", {"op": "hatch", "pet": state["game"]["eggs"][0]})
        database = Database(self.settings.db_path)
        await database.connect()
        self.addAsyncCleanup(database.close)
        midday = int((datetime.now(timezone.utc) + timedelta(days=2)).replace(hour=9).timestamp())
        self.assertEqual(await pending_notifications(database, midday), [])
        await self.api("/api/game", {"op": "notify", "enabled": True})
        game, notifications = await read_game(database, 101)
        game["care"][str(game["active"])].update(at=midday, mood=39)
        await save_game(database, 101, game, notifications)
        self.assertEqual(await pending_notifications(database, midday + 12 * 3600), [])
        reminders = await pending_notifications(database, midday)
        self.assertEqual(len(reminders), 1)
        self.assertIn("соскучился", reminders[0][1])
        self.assertTrue(await claim_notification(database, 101, midday))
        self.assertFalse(await claim_notification(database, 101, midday + 60))
        self.assertEqual(await pending_notifications(database, midday + 60), [])
        tomorrow = midday + 24 * 3600
        game, notifications = await read_game(database, 101)
        needs = game["care"][str(game["active"])]
        needs.update(at=tomorrow, energy=40, mood=70)
        await save_game(database, 101, game, notifications)
        self.assertFalse(any("устал" in item.message for item in await pending_notifications(database, tomorrow)))
        needs["energy"] = 39
        await save_game(database, 101, game, notifications)
        self.assertIn("устал", (await pending_notifications(database, tomorrow))[0][1])
        needs["sleepUntil"] = tomorrow + 1800
        await save_game(database, 101, game, notifications)
        self.assertEqual(await pending_notifications(database, tomorrow), [])
        needs.update(energy=0, sleepUntil=0)
        await save_game(database, 101, game, notifications)
        self.assertIn("уже на нуле", (await pending_notifications(database, tomorrow))[0][1])

    async def test_notification_retry_uses_offline_dirt_and_only_success_starts_cooldown(self):
        from app.db import Database
        from app.miniapp_game import claim_notification, finish_notification, pending_notifications, read_game, save_game

        state = await self.api("/api/game")
        pet = state["game"]["eggs"][0]
        await self.api("/api/game", {"op": "hatch", "pet": pet})
        await self.api("/api/game", {"op": "notify", "enabled": True})
        database = Database(self.settings.db_path)
        await database.connect()
        self.addAsyncCleanup(database.close)
        now = state["serverTime"]
        game, notifications = await read_game(database, 101)
        game["yardAt"][f"{pet}:0"] = now - 9 * 3600
        await save_game(database, 101, game, notifications)
        reminders = await pending_notifications(database, now)
        self.assertIn("Во дворе грязно", reminders[0].message)
        self.assertTrue(await claim_notification(database, 101, now))
        await finish_notification(database, 101, now, retry_at=now+600)
        self.assertEqual(await pending_notifications(database, now+599), [])
        self.assertEqual(len(await pending_notifications(database, now+600)), 1)
        self.assertTrue(await claim_notification(database, 101, now+600))
        await finish_notification(database, 101, now+600, delivered_at=now+610)
        self.assertEqual(await pending_notifications(database, now+3600), [])

    async def test_night_wake_reminder_retries_and_sends_once_per_morning(self):
        from aiogram.exceptions import TelegramRetryAfter
        from aiogram.methods import SendMessage

        from app.db import Database
        from app.main import remind_pet_care
        from app.miniapp_game import claim_notification, finish_notification, pending_notifications

        zone = ZoneInfo("Europe/Berlin")
        bedtime = int(datetime(2026, 10, 24, 23, tzinfo=zone).timestamp())
        wake = int(datetime(2026, 10, 25, 8, tzinfo=zone).timestamp())
        path = "/api/game"
        with patch("app.miniapp.time.time", return_value=bedtime):
            pet, = (await self.api(path))["game"]["eggs"]
            await self.api(path, {"op": "hatch", "pet": pet})
        database = Database(self.settings.db_path)
        await database.connect()
        self.addAsyncCleanup(database.close)
        await database.set_timezone(101, zone.key)
        self.assertEqual(await pending_notifications(database, wake), [])
        with patch("app.miniapp.time.time", return_value=wake - 1):
            await self.api(path, {"op": "notify", "enabled": True})
            await self.api(path, {"op": "notify", "enabled": True}, user=102)
        with patch("app.miniapp.time.time", return_value=wake):
            pet, = (await self.api(path, user=103))["game"]["eggs"]
            await self.api(path, {"op": "hatch", "pet": pet}, user=103)
            await self.api(path, {"op": "notify", "enabled": True}, user=103)
        await database.set_timezone(102, zone.key)
        await database.set_timezone(103, zone.key)
        self.assertEqual(await pending_notifications(database, wake - 1), [])
        self.assertTrue(await claim_notification(database, 101, wake - 60))
        await finish_notification(database, 101, wake - 60, delivered_at=wake - 60)
        reminder, = await pending_notifications(database, wake)
        self.assertEqual(reminder.wake_at, wake)
        self.assertEqual(reminder.telegram_id, 101)
        self.assertFalse(await claim_notification(database, 101, wake + 3600, wake_at=wake))

        bot = AsyncMock()
        url = "https://brezel.example"
        bot.send_message.side_effect = [TelegramRetryAfter(SendMessage(chat_id=101, text=reminder.message), "", 600), None]
        with patch("app.main.time.time", return_value=wake):
            await remind_pet_care(bot, database, self.settings, url)
        self.assertEqual(await pending_notifications(database, wake + 599), [])
        with patch("app.main.time.time", return_value=wake + 600):
            await remind_pet_care(bot, database, self.settings, url)
        self.assertEqual(bot.send_message.await_count, 2)
        sent = bot.send_message.await_args
        self.assertIn("проснулся", sent.args[1])
        self.assertEqual(sent.kwargs["reply_markup"].inline_keyboard[0][0].web_app.url, url)
        self.assertEqual(await pending_notifications(database, wake + 1200), [])
        self.assertFalse(await claim_notification(database, 101, wake + 1200, wake_at=wake))
        care, = [item for item in await pending_notifications(database, wake + 8 * 3600 - 60)
                 if item.telegram_id == 101]
        self.assertEqual(care.wake_at, 0)
        self.assertTrue(any(item.telegram_id == 101 and item.wake_at == wake + 86400
                            for item in await pending_notifications(database, wake + 86400)))


    async def test_textbook_selects_any_level_and_keeps_exam_requirements(self):
        catalog = await self.api("/api/study?catalog=1")
        self.assertEqual([group["level"] for group in catalog["levels"]], ["A1", "A2", "B1"])
        self.assertEqual(sum(len(group["weeks"]) for group in catalog["levels"]), 36)
        unit = catalog["levels"][2]["weeks"][3]
        await self.api("/api/study", {"op": "start", "mode": "exam", "level": "B1", "week": 4}, expected=409)
        lesson = unit["lessons"][0]["id"]
        data = await self.api("/api/study", {"op": "start", "mode": "lesson", "lesson": lesson, "difficulty": "independent"})
        self.assertEqual(data["study"]["level"], "B1")
        self.assertEqual(data["study"]["lessonId"], lesson)
        self.assertIsNone(data["study"]["intro"])
        self.assertEqual(data["study"]["card"]["hint"], "")


class AdultPetTests(unittest.TestCase):
    def test_practice_rewards_require_all_milestones_and_keep_ids_stable(self):
        from app.miniapp_game import GameError, apply_game, new_game, refresh_rewards

        game = new_game()
        apply_game(game, {}, {"op": "hatch", "pet": game["eggs"][0]}, 100)
        practice = {"pictures": 50, "reviews": 49, "dialogues": 3, "voice": 3}
        progress = {"completed": 0, "streak": 0, "exams": 0, "perfectExams": 0,
                    "levels": {"A1": 0, "A2": 0}, "practice": practice}
        refresh_rewards(game, progress)
        self.assertEqual(game["eggs"], list(range(52, 60)))
        self.assertNotIn(60, game["eggs"])
        self.assertTrue({"picture-book", "reminder-ribbon", "lettercloth", "voice-wave"} <= set(game["blankets"]))
        apply_game(game, progress, {"op": "selectLocation", "location": 53}, 100)
        with self.assertRaises(GameError):
            apply_game(game, progress, {"op": "selectLocation", "location": 54}, 100)
        with self.assertRaises(GameError):
            apply_game(game, progress, {"op": "selectLocation", "location": 55}, 100)
        practice.update(reviews=50, dialogues=5)
        refresh_rewards(game, progress)
        refresh_rewards(game, progress)
        self.assertEqual(game["eggs"], list(range(52, 61)))
        for location in (54, 55):
            apply_game(game, progress, {"op": "selectLocation", "location": location}, 100)
            self.assertEqual(game["location"], location)

    def test_three_trainings_per_pet_day(self):
        from app.miniapp_game import YARD_ACTIVITIES, apply_game, new_game, GameError
        game = new_game()
        game.update(active=0, owned=[0], eggs=[])
        for i, trick in enumerate(list(YARD_ACTIVITIES["tricks"])[:4]):
            sequence = YARD_ACTIVITIES["trickSequences"][trick][:1 + YARD_ACTIVITIES["levels"][trick]]
            body = {"op": "trainTrick", "pet": 0, "trick": trick, "sequence": sequence}
            if i < 3:
                apply_game(game, {}, body, 43200)
            else:
                with self.assertRaisesRegex(GameError, "устал"):
                    apply_game(game, {}, body, 43200)
                apply_game(game, {}, body, 43200+86400)

    def test_circus_requires_all_distinct_tricks_and_awards_once(self):
        from app.miniapp_game import YARD_ACTIVITIES, apply_game, new_game, refresh_rewards

        game = new_game()
        progress = {"completed": 0, "streak": 0, "exams": 0, "perfectExams": 0, "levels": {"A1": 0, "A2": 0}}
        game.update(active=0, owned=[0, 1], eggs=[])
        self.assertEqual(len(YARD_ACTIVITIES["tricks"]), 15)
        for day in range(3):
            for i, trick in enumerate(YARD_ACTIVITIES["tricks"]):
                if day == 2 and trick == "finale":
                    game["petYard"]["1"]["tricks"]["nod"] = {"sessions": 3}
                    refresh_rewards(game, progress)
                    self.assertNotIn(66, game["eggs"])
                    self.assertNotIn("circus", game["blankets"])
                game["active"] = i % 2
                sequence = YARD_ACTIVITIES["trickSequences"][trick][:2 + i // 3 + day]
                apply_game(game, progress, {"op": "trainTrick", "pet": i % 2, "trick": trick,
                                            "sequence": sequence}, 43200 + (day * 5 + i // 3) * 86400)
        for _ in range(2):
            refresh_rewards(game, progress)
        self.assertEqual(game["eggs"].count(66), 1)
        self.assertEqual(game["blankets"].count("circus"), 1)

    def test_care_bonuses_start_at_seventy(self):
        from app.miniapp_game import apply_game, initial_needs, new_game

        for value, energy, mood in [(69, 74, 56), (70, 78, 60)]:
            game = new_game()
            game.update(active=0, owned=[0], eggs=[])
            game["care"]["0"] = dict(initial_needs(43200), mood=40, energy=80, satiety=value,
                                     hydration=value, hygiene=value)
            apply_game(game, {}, {"op": "care", "action": "walk"}, 43200)
            self.assertEqual(game["care"]["0"]["energy"], energy)
            self.assertEqual(game["care"]["0"]["mood"], mood)

    def test_secret_blanket_requires_full_course_and_perfect_exams(self):
        from app.miniapp_game import award_blankets, new_game

        game = new_game()
        progress = {"completed": 215, "perfectExams": 18, "exams": 18, "streak": 0,
                    "levels": {"A1": 72, "A2": 72}}
        award_blankets(game, progress)
        self.assertNotIn("engraving", game["blankets"])
        progress.update(completed=216, perfectExams=17)
        award_blankets(game, progress)
        self.assertNotIn("engraving", game["blankets"])
        progress["perfectExams"] = 18
        award_blankets(game, progress)
        self.assertIn("engraving", game["blankets"])

    def test_streak_blanket_stays_unlocked_after_streak_resets(self):
        from app.miniapp_game import new_game, refresh_rewards

        game = new_game()
        progress = {"completed": 0, "total": 216, "streak": 14, "exams": 0,
                    "perfectExams": 0, "levels": {"A1": 0, "A2": 0}}
        refresh_rewards(game, progress)
        progress["streak"] = 0
        refresh_rewards(game, progress)
        self.assertEqual(game["blankets"], ["fortnight"])

    def test_named_ordinary_egg_and_dirty_yard_thresholds(self):
        from app.miniapp_game import age_yard_mess, apply_game, new_game, refresh_rewards

        game = new_game()
        game["eggs"] = [10]
        apply_game(game, {}, {"op": "hatch", "pet": 10}, 1)
        progress = {"completed": 13, "total": 216, "streak": 0, "levels": {"A1": 13, "A2": 0}, "exams": 0, "perfectExams": 0}
        refresh_rewards(game, progress)
        self.assertIn(0, game["eggs"])
        self.assertNotIn(1, game["eggs"])
        game["balls"] = 3
        refresh_rewards(game, progress)
        self.assertEqual(game["eggs"], [0, 1, 33])
        apply_game(game, {}, {"op": "drop", "x": 49, "y": 90}, 50)
        age_yard_mess(game, 50 + 6 * 3600)
        self.assertEqual(len(game["mess"]["10:0"]), 3)
        self.assertLess(game["care"]["10"]["mood"], 70)
        apply_game(game, {}, {"op": "care", "action": "clean"}, 50 + 6 * 3600)
        self.assertNotIn("10:0", game["mess"])

    def test_treats_reward_practice_days_and_boost_only_credited_growth(self):
        from datetime import date, timedelta

        from app.miniapp_game import GameError, apply_game, credit_activity, credit_food, effective_needs, new_game

        game = new_game()
        first = game["eggs"][0]
        apply_game(game, {}, {"op": "hatch", "pet": first}, 1)
        after_day = effective_needs(game["care"][str(first)], 24 * 3600 + 1)
        self.assertEqual(after_day["satiety"], 0)
        self.assertEqual(after_day["hydration"], 0)
        day = date(2026, 11, 1)
        for i in range(7):
            today = (day + timedelta(days=i * 2)).isoformat()
            self.assertIn("carrot", credit_food(game, "lesson", today))
            self.assertEqual(credit_food(game, "review", today), [])
        self.assertEqual(game["inventory"], {"hay": 3, "carrot": 7, "apple": 2, "oats": 1, "brezel": 1})
        apply_game(game, {}, {"op": "care", "action": "feed", "food": "brezel"}, 1)
        with self.assertRaises(GameError):
            apply_game(game, {}, {"op": "care", "action": "feed", "food": "carrot"}, 1)
        second = (first + 1) % 30
        game["eggs"].append(second)
        apply_game(game, {}, {"op": "hatch", "pet": second}, 1)
        self.assertTrue(credit_activity(game, "lesson", "other", today))
        self.assertEqual(game["growth"][str(second)], 1)
        apply_game(game, {}, {"op": "selectPet", "pet": first}, 1)
        self.assertFalse(credit_activity(game, "exam", "exam", today))
        for i in range(3):
            self.assertTrue(credit_activity(game, "lesson", f"l{i}", today))
            self.assertFalse(credit_activity(game, "lesson", f"l{i}", today))
        self.assertEqual(game["growth"][str(first)], 18)
        self.assertEqual(game["foodBoosts"], {})

    def test_secret_cats_require_their_full_learning_goals(self):
        from app.miniapp_game import apply_game, new_game, refresh_rewards

        game = new_game()
        progress = {"completed": 71, "total": 216, "streak": 0, "levels": {"A1": 71, "A2": 0}, "exams": 8, "perfectExams": 8}
        apply_game(game, progress, {"op": "hatch", "pet": game["eggs"][0]}, 0)
        refresh_rewards(game, progress)
        self.assertNotIn(50, game["eggs"])
        progress.update(completed=72, perfectExams=7)
        refresh_rewards(game, progress)
        self.assertNotIn(50, game["eggs"])
        progress.update(perfectExams=8)
        refresh_rewards(game, progress)
        self.assertIn(50, game["eggs"])
        progress.update(completed=216, exams=35)
        refresh_rewards(game, progress)
        self.assertNotIn(51, game["eggs"])
        progress.update(exams=36)
        refresh_rewards(game, progress)
        self.assertIn(51, game["eggs"])
        refresh_rewards(game, progress)
        self.assertEqual(game["eggs"].count(50), 1)
        self.assertEqual(game["eggs"].count(51), 1)

    def test_hay_refills_offline_from_first_use_and_caps_only_automatic_portions(self):
        from app.miniapp_game import HAY_INTERVAL, apply_game, new_game, restock_hay

        game = new_game()
        at = 100
        apply_game(game, {}, {"op": "hatch", "pet": game["eggs"][0]}, at)
        for _ in range(3):
            apply_game(game, {}, {"op": "care", "action": "feed", "food": "hay"}, at)
        for elapsed, expected in ((HAY_INTERVAL - 1, 0), (HAY_INTERVAL, 1), (4 * HAY_INTERVAL, 3)):
            restock_hay(game, at + elapsed)
            self.assertEqual(game["inventory"]["hay"], expected)
        self.assertEqual(game["hayRestockAt"], 0)
        game["inventory"]["hay"] = 4
        restock_hay(game, at + 5 * HAY_INTERVAL)
        self.assertEqual(game["inventory"]["hay"], 4)
        del game["hayRestockAt"]
        game["inventory"]["hay"] = 0
        restock_hay(game, at)
        self.assertEqual((game["inventory"]["hay"], game["hayRestockAt"]), (1, at + HAY_INTERVAL))

    def test_adult_awards_mentor_bonus_once_per_day_and_only_after_qualification(self):
        from app.miniapp_game import GameError, apply_game, credit_activity, new_game

        game = new_game()
        game["active"] = 4
        game["owned"] = [4, 6]
        game["growth"]["4"] = 126
        with self.assertRaises(GameError):
            apply_game(game, {}, {"op": "mentor", "pet": 4}, 1)
        for number in range(6):
            self.assertTrue(credit_activity(game, "lesson", f"l{number}", "2026-11-28"))
            self.assertFalse(credit_activity(game, "lesson", f"l{number}", "2026-11-28"))
        self.assertEqual(game["mastery"]["4"]["lesson"], 6)
        apply_game(game, {}, {"op": "mentor", "pet": 4}, 1)
        game["active"] = 6
        self.assertTrue(credit_activity(game, "lesson", "different", "2026-11-28"))
        self.assertEqual(game["growth"]["6"], 2)
        self.assertTrue(credit_activity(game, "review", "review:1", "2026-11-28"))
        self.assertEqual(game["growth"]["6"], 3)
        self.assertTrue(credit_activity(game, "lesson", "different", "2026-11-29"))
        self.assertEqual(game["growth"]["6"], 5)


class TextbookPresentationTests(unittest.TestCase):
    def test_lesson_lengths_match_catalog_and_expanded_lessons_require_final_reply(self):
        from app import cards
        from app.course import LEVELS
        from app.course.lesson_practice import PRACTICE
        from app.miniapp_study import curriculum, lesson_cards, passed_study

        self.assertEqual(set(PRACTICE), {unit["id"] for units in LEVELS.values() for unit in units})
        for level in curriculum():
            counts = set()
            for week in level["weeks"]:
                for unit in week["lessons"]:
                    ids = lesson_cards(unit["id"])
                    counts.add(len(ids))
                    self.assertEqual(len(set(ids)), unit["questions"])
                    self.assertEqual(len(ids), unit["questions"])
                    self.assertEqual(ids[-1], f"play.{unit['id']}")
                    self.assertTrue(all(cards.CARDS[uid]["lesson_id"] == unit["id"] for uid in ids))
            self.assertEqual(counts, {5, 6, 7})

        for uid, score in (("l01a", 4), ("a2l03a", 5), ("b1l07a", 6)):
            ids = lesson_cards(uid)
            state = {"kind": "lesson", "cards": ids, "position": len(ids), "score": score,
                     "feedback": {"correct": True}}
            self.assertTrue(passed_study(state))
            self.assertFalse(passed_study({**state, "score": score - 1}))
            self.assertFalse(passed_study({**state, "feedback": {"correct": False}}))

    def test_all_published_lessons_have_a_guide_and_clear_exercises(self):
        from app import cards
        from app.course import LEVELS
        from app.course.textbook import exercise_view, explanation, lesson_guide
        from app.course.textbook_notes import APPLICATION_NOTES
        from app.miniapp_study import lesson_cards

        units = [item for lessons in LEVELS.values() for item in lessons]
        self.assertEqual(set(APPLICATION_NOTES), {item["id"] for item in units})
        for lesson in units:
            with self.subTest(lesson=lesson["id"]):
                guide = lesson_guide(lesson["id"])
                self.assertTrue(all(guide[name] for name in (
                    "scene", "opening", "openingTranslation", "objective", "rule", "application",
                )))
                self.assertRegex(guide["openingTranslation"], r"[А-Яа-яЁё]")
                self.assertEqual(len(guide["examples"]), 2)
                for uid in lesson_cards(lesson["id"]):
                    exercise = exercise_view(cards.CARDS[uid])
                    self.assertTrue(exercise["instruction"])
                    if uid.startswith("play."):
                        self.assertEqual(exercise["speaker"], lesson["encounter"][1])
                        self.assertTrue(exercise["goal"])
                        self.assertIn(guide["openingTranslation"], exercise["hint"])
                    if exercise["kind"] == "dictation":
                        self.assertEqual(exercise["hint"], "")
                        self.assertNotIn(exercise["listen"], exercise["prompt"])
                    self.assertTrue(explanation(cards.CARDS[uid], False))
                    self.assertTrue(explanation(cards.CARDS[uid], True))

    def test_guides_explain_terms_and_hints_distinguish_exercise_types(self):
        from app import cards
        from app.course.textbook import exercise_view, lesson_guide

        guide = lesson_guide("l15a")
        self.assertIn("винительном падеже", guide["rule"])
        self.assertIn("Винительный падеж", [item["title"] for item in guide["terms"]])
        choice = exercise_view(cards.CARDS["m.l01a.1"])
        self.assertIn("выбери перевод", choice["instruction"])
        self.assertNotIn(choice["options"][0], choice["hint"])
        self.assertEqual(exercise_view(cards.CARDS["d.l01a.0"])["hint"], "")
