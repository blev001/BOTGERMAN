from __future__ import annotations

import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock

from aiohttp.test_utils import TestClient, TestServer

from app.config import Settings
from app.miniapp import create_app
from app.miniapp_dialogues import DIALOGUES
from test_miniapp import TOKEN, signed


class StudyDialogueTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.assess = AsyncMock(return_value={"accepted": False, "feedback_ru": "Предложи именно субботу."})
        settings = Settings(TOKEN, "test-gemini", "test-model", 1, frozenset(), Path(directory.name) / "test.db")
        self.client = TestClient(TestServer(create_app(settings, gemini=SimpleNamespace(assess_answer=self.assess))))
        await self.client.start_server()
        self.addAsyncCleanup(self.client.close)
        self.auth = {"X-Telegram-Init-Data": signed(42)}
        self.root = "/api/study/dialogues"

    async def test_each_level_has_reachable_scenarios_without_an_ai_call(self):
        self.assertEqual({scene["level"] for scene in DIALOGUES.values()}, {"A1", "A2", "B1"})
        self.assertEqual((await self.client.get(self.root)).status, 401)
        for scene_id, scene in DIALOGUES.items():
            path = f"{self.root}/{scene_id}"
            for revision, step in enumerate(scene["steps"]):
                response = await self.client.post(path, headers=self.auth, json={
                    "revision": revision, "text": (step["alternatives"] or [step["sample"]])[0],
                })
                self.assertEqual(response.status, 200)
                state = await response.json()
                self.assertEqual(state["step"], revision + 1)
                self.assertEqual(state["turns"][-1]["reply"], step["reply"])
            self.assertTrue(state["completed"])
        overview = await (await self.client.get(self.root, headers=self.auth)).json()
        self.assertEqual(overview, dict.fromkeys(DIALOGUES, "done"))
        self.assess.assert_not_awaited()

    async def test_retry_preserves_goal_and_resume_is_private(self):
        path = f"{self.root}/viewing"
        rejected = await self.client.post(path, headers=self.auth, json={"revision": 0, "text": "Am Sonntag?"})
        state = await rejected.json()
        self.assertEqual(rejected.status, 200)
        self.assertEqual(state["step"], 0)
        self.assertFalse(state["turns"][-1]["accepted"])
        self.assertIn("субботу", state["turns"][-1]["feedback"])
        result = await self.client.post(path, headers=self.auth, json={"revision": 0, "text": "Am Sonntag?"})
        self.assertEqual(result.status, 409)
        self.assertEqual(await result.json(), state)
        self.assess.assert_awaited_once()

        limited = await self.client.post(path, headers=self.auth, json={"revision": 1, "text": "Am Montag?"})
        self.assertEqual(limited.status, 429)
        progress = await (await self.client.get(path, headers=self.auth)).json()
        self.assertEqual(progress, state)
        private = await (await self.client.get(path, headers={"X-Telegram-Init-Data": signed(43)})).json()
        self.assertEqual(private["turns"], [])

        for revision, step in enumerate(DIALOGUES["viewing"]["steps"], start=1):
            self.assertEqual((await self.client.post(
                path, headers=self.auth, json={"revision": revision, "text": step["sample"]},
            )).status, 200)
        restarted = await self.client.post(path, headers=self.auth, json={"revision": 3, "reset": True})
        state = await restarted.json()
        self.assertTrue(state["completed"])
        self.assertEqual(state["step"], 0)
        self.assertEqual(state["turns"], [])
        regular = await (await self.client.get("/api/study", headers=self.auth)).json()
        self.assertIsNone(regular["study"])

    async def test_a_natural_free_reply_can_advance_the_story(self):
        self.assess.return_value = {"accepted": True, "feedback_ru": "Смысл и вежливый тон сохранены."}
        response = await self.client.post(f"{self.root}/viewing", headers=self.auth, json={
            "revision": 0, "text": "Freitag klappt bei mir leider nicht. Hätten Sie am Samstag Zeit?",
        })
        self.assertEqual(response.status, 200)
        state = await response.json()
        self.assertEqual(state["step"], 1)
        self.assertIn("um elf Uhr", state["turns"][-1]["reply"])
        self.assertTrue(state["turns"][-1]["accepted"])
        self.assertIn(DIALOGUES["viewing"]["opening"], self.assess.call_args.args[1]["prompt"])
