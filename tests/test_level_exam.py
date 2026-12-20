import unittest
from datetime import datetime
from zoneinfo import ZoneInfo

from app.level_exam import pairs, question, ENGLISH_FINALS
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
            if ocean:
                item = ENGLISH_FINALS[level][index]
                self.assertEqual(attempt["card"]["prompt"],item["prompt"])
                expected = item["answer"]
            else:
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

    def test_ocean_final_already_in_progress_keeps_original_questions(self):
        opts = dict(level="B2",world="ocean")
        self.send(op="world", world="ocean")
        sea = self.game["ocean"]
        sea["done"] = list(range(32,64))
        bank = pairs("B2", COURSE)
        answers = [question(bank,i,i%4)[1] for i in range(12)]
        saved = dict(id="old",indices=list(range(12)),responses=answers[:5],card=question(bank,5,1)[0])
        record = dict(best=10,paid=True,attempt=saved)
        sea["finals"] = {"B2":record}
        self.send(op="startFinal",**opts)
        self.assertEqual(record["attempt"],saved)
        for pos in range(5,12):
            self.send(op="answerFinal",id="old",position=pos,answer=answers[pos],**opts)
        self.assertEqual(record["result"]["score"],12)
        self.assertEqual(record["result"]["award"],0)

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
