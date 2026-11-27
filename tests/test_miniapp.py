from __future__ import annotations

import hashlib
import hmac
import json
import tempfile
import time
import unittest
from pathlib import Path
from unittest.mock import AsyncMock
from urllib.parse import urlencode

from aiohttp.test_utils import TestClient, TestServer

from app.config import Settings
from app.miniapp import MAX_AGE_SECONDS, create_app, verified_user


TOKEN = "test-token"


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
        for food in ("hay", "brezel", "apple"):
            fed = await self.api(game_path, {"op": "care", "action": "feed", "food": food})
        self.assertNotIn(31, fed["game"]["eggs"])
        self.assertIsNone((await self.api(game_path, user=102))["game"]["active"])
        started = await self.api(study_path, {"op": "start", "mode": "course"})
        quiz = started["study"]
        self.assertEqual(quiz["card"]["kind"], "choice")
        self.assertEqual(len(quiz["intro"]["examples"]), 2)
        first_reply = {"op": "answer", "id": quiz["id"], "position": quiz["position"], "answer": 0}
        next_step = (await self.api(study_path, first_reply))["study"]
        resumed = (await self.api(study_path))["study"]
        self.assertEqual(next_step, resumed)
        await self.api(study_path, first_reply, expected=409)
        quiz_id = quiz["id"]
        for position, answer in ((1, 1), (2, "Guten Morgen!")):
            result = await self.api(study_path, {"op": "answer", "id": quiz_id, "position": position, "answer": answer})
        self.assertTrue(result["study"]["passed"])
        progress = await self.api(game_path)
        self.assertEqual(progress["study"]["completed"], 1)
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

        database = Database(self.settings.db_path)
        await database.connect()
        self.addAsyncCleanup(database.close)
        for lesson in LEVELS["A1"][1:6]:
            await database.save_lesson_result(101, lesson["id"], 3, 3, passed=True)
        new_pet = await self.api(game_path, {"op": "hatch", "pet": 31})
        self.assertEqual(new_pet["game"]["growth"][str(first_egg)], 1)
        self.assertEqual(new_pet["game"]["growth"]["31"], 0)

    async def test_berghain_and_final_character_gates(self):
        from app.course import LEVELS
        from app.db import Database

        await self.api("/api/game")
        database = Database(self.settings.db_path)
        await database.connect()
        self.addAsyncCleanup(database.close)
        lessons = [lesson["id"] for level in LEVELS.values() for lesson in level]
        for lesson in lessons[:47]:
            await database.save_lesson_result(101, lesson, 3, 3, passed=True)
        await self.api("/api/game", {"op": "selectLocation", "location": 23}, expected=409)
        await database.save_lesson_result(101, lessons[47], 3, 3, passed=True)
        changed = await self.api("/api/game", {"op": "selectLocation", "location": 23})
        self.assertEqual(changed["game"]["location"], 23)
        for lesson in lessons[48:-1]:
            await database.save_lesson_result(101, lesson, 3, 3, passed=True)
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
        from app.miniapp_game import claim_notification, pending_notifications

        state = await self.api("/api/game")
        await self.api("/api/game", {"op": "hatch", "pet": state["game"]["eggs"][0]})
        database = Database(self.settings.db_path)
        await database.connect()
        self.addAsyncCleanup(database.close)
        midday = int((datetime.now(timezone.utc) + timedelta(days=2)).replace(hour=9).timestamp())
        self.assertEqual(await pending_notifications(database, midday), [])
        await self.api("/api/game", {"op": "notify", "enabled": True})
        self.assertEqual(await pending_notifications(database, midday + 12 * 3600), [])
        reminders = await pending_notifications(database, midday)
        self.assertEqual(len(reminders), 1)
        self.assertIn("проголодался", reminders[0][1])
        self.assertTrue(await claim_notification(database, 101, midday))
        self.assertFalse(await claim_notification(database, 101, midday + 60))
        self.assertEqual(await pending_notifications(database, midday + 60), [])
