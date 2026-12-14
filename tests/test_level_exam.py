import unittest
from datetime import datetime
from zoneinfo import ZoneInfo

from app.level_exam import pairs, question
from app.miniapp_game import GameError, new_game
from app.worlds import COURSE, wallet, worlds


class LevelExamTests(unittest.TestCase):
    def setUp(self):
        self.zone = ZoneInfo("Europe/Moscow")
        self.now = int(datetime(2026, 12, 14, 14, tzinfo=self.zone).timestamp())
        self.game = new_game()
        self.progress = {"levels": dict(A1=72, A2=72, B1=72)}
        self.money = wallet(self.game, "2026-12-14")
        self.money["earned"] = 60

    def send(self, **kw):
        worlds(self.game, self.progress, kw, self.now, self.zone)

    def sit(self, level, correct):
        ocean = self.game.get("world") == "ocean"
        target = self.game["ocean"] if ocean else self.game
        opts = dict(level=level, world="ocean" if ocean else "land")
        self.send(op="startFinal", **opts)
        record = target["finals"][level]
        attempt = record["attempt"]
        bank = pairs(level, COURSE if ocean else None)
        self.assertEqual(len(set(attempt["indices"])), 12)
        for pos, index in enumerate(attempt["indices"]):
            _, expected = question(bank, index, pos % 4)
            self.send(op="startFinal", **opts)
            self.assertEqual(record["attempt"]["id"], attempt["id"])
            cmd = dict(op="answerFinal", id=attempt["id"], position=pos,
                       answer=expected if pos < correct else "?", **opts)
            self.send(**cmd)
            with self.assertRaises(GameError):
                self.send(**cmd)
        self.assertEqual(record["result"]["score"], correct)
        self.assertEqual(len(record["result"]["mistakes"]), 12-correct)
        return record["result"]["award"]

    def test_six_finals_have_separate_one_time_prizes(self):
        for world, levels in [("land", ["A1","A2","B1"]), ("ocean", ["B1","B2","C1"])]:
            if world == "ocean":
                self.send(op="world", world=world)
                self.game["ocean"]["done"] = list(range(96))
            for level, reward in zip(levels, [500,750,1000]):
                self.assertEqual(self.sit(level, 9), 0)
                self.assertEqual(self.sit(level, 10), reward)
                self.now += 86400
                self.assertEqual(self.sit(level, 12), 0)
        self.assertEqual(self.money["coins"], 4500)

    def test_incomplete_or_wrong_world(self):
        self.progress["levels"]["A1"] = 71
        for level in ("A1", "C1"):
            with self.assertRaises(GameError):
                self.send(op="startFinal", world="land", level=level)
        self.send(op="world", world="ocean")
        self.game["ocean"]["done"] = [*range(31), 95]
        for world in ("land", "ocean"):
            with self.assertRaises(GameError):
                self.send(op="startFinal", world=world, level="B1")
