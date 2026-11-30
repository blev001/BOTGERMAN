from __future__ import annotations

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
            synth.assert_awaited_once_with("Guten Morgen!", True)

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

    async def test_unverified_data_cannot_read_or_send(self):
        response = await self.client.get("/api/horse-talk/chat")
        self.assertEqual(response.status, 401)
        response = await self.client.post(
            "/api/horse-talk/chat", headers={"X-Telegram-Init-Data": signed(3).replace("Lena", "Max")},
            json={"revision": 0, "text": "Hallo!"},
        )
        self.assertEqual(response.status, 401)
        self.provider.roleplay.assert_not_awaited()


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
        game["care"][str(game["active"])].update(at=midday, mood=25)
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
        needs.update(at=tomorrow, energy=30, mood=70)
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
