import unittest
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

from app.level_exam import pairs, question, ENGLISH_FINALS, english_answer
from app.miniapp_game import GameError, new_game
from app.worlds import CASES, COURSE, wallet, worlds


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
        if ocean:
            self.assertEqual(sum(bool(ENGLISH_FINALS[level][i]["line"]) for i in attempt["indices"]), 6)
        for pos, index in enumerate(attempt["indices"]):
            if ocean:
                item = ENGLISH_FINALS[level][index]
                self.assertEqual(attempt["card"]["prompt"],item["prompt"])
                card = attempt["card"]
                self.assertEqual(card.get("line", ""), item["line"])
                self.assertCountEqual(card["options"], item["options"])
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

    def test_mobile_choices_have_one_valid_answer(self):
        for case in CASES:
            wrong = set(map(english_answer, case["distractors"]))
            self.assertEqual(len(wrong), 3)
            self.assertTrue(wrong.isdisjoint(map(english_answer, [case["key"], *case["also"]])))
        for bank in ENGLISH_FINALS.values():
            for item in bank:
                options = list(map(english_answer, item["options"]))
                self.assertEqual(len(set(options)), 4 if item["line"] else 3)
                self.assertEqual(options.count(english_answer(item["answer"])), 1)

    def test_mobile_upgrade_keeps_saved_typed_answer_and_current_gap(self):
        opts = dict(level="C1", world="ocean")
        self.send(op="world", world="ocean")
        sea = self.game["ocean"]
        sea["done"] = list(range(64,96))
        bank = ENGLISH_FINALS["C1"]
        indices = [*range(8,14), *range(6)]
        saved = dict(id="typed", format="cases", indices=indices, responses=[bank[8]["answer"]],
                     card=dict(kind="gap", prompt=bank[9]["prompt"], line=bank[9]["line"]))
        record = dict(best=0, paid=False, attempt=saved)
        sea["finals"] = {"C1":record}
        self.send(op="startFinal", **opts)
        self.assertEqual(record["attempt"]["responses"], [bank[8]["answer"]])
        for pos, i in enumerate(indices[1:], 1):
            if pos > 1:
                self.assertIn(bank[i]["answer"], record["attempt"]["card"]["options"])
            self.send(op="answerFinal", id="typed", position=pos, answer=bank[i]["answer"], **opts)
        self.assertEqual(record["result"]["score"], 12)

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


class DailyTaskTests(unittest.TestCase):
    def test_daily_tasks_rotate_and_rewards_follow_difficulty(self):
        from app.level_exam import DAILY_TASKS, daily_task_ids, daily_task_reward, daily_total
        task_ids = set(DAILY_TASKS["tasks"])
        self.assertEqual(len(set(DAILY_TASKS["rewards"].values())), 3)
        totals = set()
        start = date(2026, 12, 1)
        for world in ("land", "ocean"):
            days = [(start + timedelta(days=n)).isoformat() for n in range(30)]
            sets = [daily_task_ids(day, world) for day in days]
            self.assertEqual(daily_task_ids(days[0], world), sets[0])
            for day, ids in zip(days, sets):
                self.assertEqual(len(ids), 3)
                self.assertEqual(len(set(ids)), 3)
                self.assertTrue(set(ids) <= task_ids)
                total = sum(daily_task_reward(task_id) for task_id in ids)
                self.assertEqual(daily_total(day, world), total)
                totals.add(total)
            self.assertGreaterEqual(len({tuple(ids) for ids in sets}), 20)
            for previous, current in zip(sets, sets[1:]):
                self.assertNotEqual(previous, current)
                self.assertLessEqual(len(set(previous) & set(current)), 1)
        self.assertGreaterEqual(len(totals), 3)
        self.assertTrue(any(total != 30 for total in totals))

    def test_daily_tasks_require_selected_actions_and_use_daily_reward(self):
        from app.level_exam import credit_daily, daily_total, log_study, yard_task
        from app.miniapp_game import new_game
        from app.worlds import wallet
        day = "2026-12-01"
        self.assertEqual(daily_total(day, "land"), 28)
        game = new_game()
        wallet(game, day)
        log_study(game, day, "lesson")
        yard_task(game, day, dict(op="care", action="pet"))
        yard_task(game, day, dict(op="showTrick"))
        self.assertFalse(credit_daily(game, game, day))
        yard_task(game, day, dict(op="care", action="drink"))
        self.assertTrue(credit_daily(game, game, day))
        self.assertEqual(game["chestDate"], day)
        self.assertEqual(game["chestReward"], 28)
        self.assertEqual(game["wallet"]["coins"], 28)
        self.assertFalse(credit_daily(game, game, day))

    def test_daily_tasks_keep_existing_care_progress_for_the_day(self):
        from app.level_exam import credit_daily, daily_total, log_study
        from app.miniapp_game import new_game
        from app.worlds import wallet
        day = "2026-12-01"
        game = new_game()
        wallet(game, day)
        log_study(game, day, "lesson")
        game["careDate"] = day
        self.assertTrue(credit_daily(game, game, day))
        self.assertEqual(game["chestReward"], daily_total(day, "land"))

    def test_balloon_horse_grants_only_for_land_daily_tasks(self):
        from app.level_exam import credit_daily, daily_task_ids, daily_total, log_study, yard_task
        from app.miniapp_game import BALLOON_HORSE, apply_game, new_game, refresh_rewards
        from app.worlds import wallet
        self.assertEqual((BALLOON_HORSE["id"], BALLOON_HORSE["target"]), (78, 30))
        game = new_game()
        game["ocean"] = dict(new_game(), eggs=[0], done=[], exams=[], practice={}, purchases=[], tickets=0)
        care_actions = dict(care_drink="drink", care_pet="pet", care_checkup="checkup",
                            care_wash="wash", care_groom="groom", care_walk="walk", care_play="play")

        def complete(target, day, world):
            for task_id in daily_task_ids(day, world):
                if task_id in ("study_any", "study_lesson"):
                    log_study(target, day, "lesson")
                elif task_id == "study_practice":
                    log_study(target, day, "practice")
                elif task_id == "trick_any":
                    yard_task(target, day, dict(op="showTrick"))
                elif task_id == "care_any":
                    yard_task(target, day, dict(op="care", action="pet"))
                else:
                    yard_task(target, day, dict(op="care", action=care_actions[task_id]))

        # Thirty Ocean tasks pay their chest reward but never count toward the balloon horse.
        for offset in range(10):
            day = (date(2026, 12, 1) + timedelta(days=offset)).isoformat()
            wallet(game, day)
            complete(game["ocean"], day, "ocean")
            self.assertTrue(credit_daily(game["ocean"], game, day, world="ocean"))
            self.assertEqual(game["ocean"]["chestReward"], daily_total(day, "ocean"))
            self.assertEqual(game["dailyTasksDone"], 0)
            self.assertNotIn(78, game["eggs"])
        self.assertEqual(game["dailyTaskDays"]["ocean:2026-12-10"], 3)
        for offset in range(10):
            day = (date(2026, 12, 11) + timedelta(days=offset)).isoformat()
            wallet(game, day)
            if offset == 9:
                self.assertNotIn(78, game["eggs"])
            complete(game, day, "land")
            self.assertTrue(credit_daily(game, game, day, world="land"))
            self.assertEqual(game["chestReward"], daily_total(day, "land"))
        self.assertEqual(game["dailyTasksDone"], 30)
        self.assertEqual(game["eggs"].count(78), 1)
        for offset in range(10):
            day = (date(2026, 12, 11) + timedelta(days=offset)).isoformat()
            self.assertFalse(credit_daily(game, game, day, world="land"))
        for offset in range(10):
            day = (date(2026, 12, 1) + timedelta(days=offset)).isoformat()
            self.assertFalse(credit_daily(game["ocean"], game, day, world="ocean"))
        self.assertEqual(game["dailyTasksDone"], 30)
        progress = dict(completed=0, streak=0, exams=0, perfectExams=0,
                        levels={"A1": 0, "A2": 0}, practice={})
        refresh_rewards(game, progress)
        self.assertEqual(game["dailyTasksDone"], 30)
        self.assertEqual(game["eggs"].count(78), 1)
        apply_game(game, progress, dict(op="hatch", pet=78), 100)
        refresh_rewards(game, progress)
        self.assertEqual(game["owned"].count(78), 1)
        self.assertNotIn(78, game["eggs"])

    def test_legacy_daily_task_migration_counts_only_land_and_grants_egg(self):
        from app.level_exam import credit_daily_tasks, daily_task_ids, migrate_daily_tasks
        from app.miniapp_game import new_game
        game = new_game()
        game.pop("dailyTasksDone")
        game.pop("dailyTaskDays")
        game["history"] = {}
        game["dailyActions"] = {}
        game["ocean"] = dict(new_game(), eggs=[], done=[], exams=[], practice={}, purchases=[], tickets=0)
        game["ocean"].pop("dailyTasksDone")
        game["ocean"].pop("dailyTaskDays")
        game["ocean"]["history"] = {}
        game["ocean"]["dailyActions"] = {}
        care_actions = ["pet", "feed", "drink", "wash", "groom", "clean", "walk", "play", "checkup"]
        # A legacy chest day counts as all three tasks even without granular actions.
        first = "2026-12-01"
        game["history"][first] = {"lesson": 1}
        game["chestDate"] = first
        game["careDate"] = first
        game["trickDate"] = first
        for n in range(1, 10):
            day = (date(2026, 12, 1) + timedelta(days=n)).isoformat()
            game["history"][day] = {"lesson": 1, "practice": 1}
            game["dailyActions"][day] = [*care_actions, "trainTrick", "showTrick"]
        # Ocean days are tracked in dailyTaskDays but excluded from the balloon horse total.
        ocean_days = []
        for n in range(1, 4):
            day = (date(2026, 12, 1) + timedelta(days=n)).isoformat()
            ocean_days.append(day)
            game["ocean"]["history"][day] = {"lesson": 1, "practice": 1}
            game["ocean"]["dailyActions"][day] = [*care_actions, "trainTrick", "showTrick"]
        # A partial legacy day counts only its matching study task.
        partial_day = "2026-12-20"
        partial_tasks = daily_task_ids(partial_day, "ocean")
        partial_kind = "lesson" if partial_tasks[0] == "study_lesson" else "practice"
        game["ocean"]["history"][partial_day] = {partial_kind: 1}
        self.assertEqual(migrate_daily_tasks(game), 30)
        self.assertEqual(game["dailyTasksDone"], 30)
        self.assertEqual(game["dailyTaskDays"][f"land:{first}"], 3)
        self.assertEqual(game["dailyTaskDays"][f"ocean:{partial_day}"], 1)
        self.assertEqual(game["dailyTaskDays"][f"ocean:{ocean_days[0]}"], 3)
        self.assertEqual(game["eggs"].count(78), 1)
        for n in range(10):
            day = (date(2026, 12, 1) + timedelta(days=n)).isoformat()
            self.assertEqual(credit_daily_tasks(game, game, day, "land"), 3)
        for day in ocean_days:
            self.assertEqual(credit_daily_tasks(game["ocean"], game, day, "ocean"), 3)
        self.assertEqual(credit_daily_tasks(game["ocean"], game, partial_day, "ocean"), 1)
        self.assertEqual(game["dailyTasksDone"], 30)
        self.assertEqual(game["eggs"].count(78), 1)

    def test_reconcile_daily_tasks_preserves_lifetime_progress_and_pet(self):
        from app.level_exam import reconcile_daily_tasks
        from app.miniapp_game import new_game
        game = new_game()
        game["dailyTaskDays"] = {
            "ocean:2026-12-01": 3, "ocean:2026-12-02": 3, "ocean:2026-12-03": 3,
            "land:2026-12-01": 3, "land:2026-12-02": 3, "land:2026-12-03": 3,
            "land:2026-12-04": 3, "land:2026-12-05": 3, "land:2026-12-06": 3,
            "land:2026-12-07": 3, "land:2026-12-08": 3, "land:2026-12-09": 3,
        }
        game.pop("landTaskCounter", None)
        game["dailyTasksDone"] = 31
        game["owned"] = [0, 78]
        game["active"] = 78
        game["growth"] = {"0": 10, "78": 10}
        game["care"] = {"0": {}, "78": {}}
        self.assertEqual(reconcile_daily_tasks(game), 31)
        game["dailyTaskDays"] = {"land:2026-12-27": 1}
        self.assertEqual(reconcile_daily_tasks(game), 31)
        self.assertEqual(game["owned"], [0, 78])
        self.assertEqual(game["active"], 78)
        self.assertEqual(game["growth"], {"0": 10, "78": 10})
        self.assertEqual(game["care"], {"0": {}, "78": {}})
        self.assertNotIn(78, game["eggs"])
