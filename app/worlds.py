"""Brezel Worlds. The existing game row owns both collections and one wallet."""
import json
import secrets
from datetime import date, datetime, timedelta
from pathlib import Path
from uuid import UUID

from app.level_exam import credit_daily, english_answer, level_exam, log_study, yard_task
from app.miniapp_game import WINTER, GROWTH_THRESHOLDS, GameError, apply_game, credit_activity, credit_food, credit_coins, grant_billionaire, new_game

CAT = json.loads(Path(__file__).with_name("worlds.json").read_text())
WINTER_END = datetime.fromisoformat(WINTER["until"]).timestamp()
COURSE = json.loads(Path(__file__).with_name("english.json").read_text())
CASES = json.loads(Path(__file__).with_name("english_cases.json").read_text())
FOOD = {"hay": 4, "carrot": 8, "apple": 14, "oats": 24, "brezel": 36}


def previous_earnings(game):
    # Old wallets retained purchase count and permanent items, but no prices or food receipts.
    # Only places and pets went on sale between launch and this update.
    money = game["wallet"]
    spent = count = bonuses = 0
    for target, offset, first, pets in ((game, 59, 67, CAT["land"]),
                                         (game.get("ocean", {}), 28, 44, CAT["fish"][44:])):
        tickets = target.get("tickets", 0)
        spent += tickets * 180
        count += tickets
        for location in target.get("purchases", []):
            spent += (120 + 55 * (location-offset)) * 4 // 5
            count += 1
        for pet in target.get("eggs", []) + target.get("owned", []):
            if first <= pet < first + len(pets):
                spent += pets[pet-first]["price"] * 4 // 5
                count += 1
        for skin in target.get("blankets", []):
            if isinstance(skin, str) and skin.startswith("solid"):
                spent += CAT["solids"][int(skin[5:])]["price"]
                count += 1
        for level, record in target.get("finals", {}).items():
            if record.get("paid"):
                levels = ("A1","A2","B1") if target is game else ("B1","B2","C1")
                bonuses += CAT["finals"]["bonuses"][levels.index(level)]
        if target.get("chestDate"):
            bonuses += target.get("chestReward") or CAT["finals"]["daily"]
    spent += max(0, money["seq"]-count) * min(FOOD.values())
    confirmed = bonuses + money["earned"] + 20 * sum(k.startswith("first:") for k in money["credits"])
    return max(confirmed, money["coins"] + spent)


def wallet(game, day):
    money = game.setdefault("wallet", dict(coins=0, seq=0, day="", earned=0, credits=[]))
    if "lifetime" not in money:
        money["lifetime"] = previous_earnings(game)
        grant_billionaire(game)
    if day > money["day"]:
        money.update(day=day, earned=0, credits=[])
    return money


def pay(game, day, key, amount=10, *, first=False):
    money = wallet(game, day)
    claim = "first:" + key if first else key
    if claim in money["credits"] or money["day"] != day:
        return 0
    award = 20 if first else max(0, min(amount, 60 - money["earned"]))
    if award > 0:
        money["credits"].append(claim)
        credit_coins(game, award)
        if not first:
            money["earned"] += award
        elif key not in money["credits"]:
            money["credits"].append(key)
    return award


def price(kind, index, ocean, day):
    if kind == "food" and index in FOOD:
        base = FOOD[index]
    elif kind == "ticket" and index == "0":
        base = 180
    elif index in {str(n) for n in range(10)} and kind in ("pet", "place", "skin"):
        i = int(index)
        base = {"pet": (CAT["fish"][44+i] if ocean else CAT["land"][i])["price"],
                "place": 120+55*i, "skin": CAT["solids"][i]["price"]}[kind]
    else:
        raise GameError("Выбери товар из каталога.")
    d = date.fromisoformat(day)
    offer = ("food", "skin", "place", "pet")[(d.toordinal()//7*2 + (d.weekday() == 5)) % 4]
    return base * 4 // 5 if d.weekday() in (1, 5) and kind == offer else base


def purchase(game, body, day, now=None):
    ocean = game.get("world") == "ocean"
    target = game["ocean"] if ocean else game
    money = wallet(game, day)
    if body.get("world") != ("ocean" if ocean else "land") or money["seq"] != body.get("seq"):
        raise GameError("Обнови магазин и проверь покупки.")
    sku = body.get("sku")
    if not isinstance(sku, str) or sku.count(":") != 1:
        raise GameError("Неизвестный товар.")
    kind, index = sku.split(":")
    if index == "winter" and kind in ("pet", "place", "skin"):
        if now is None or now >= WINTER_END:
            raise GameError("Новогодняя акция завершилась.")
        total = WINTER["price"]
    else:
        total = price(kind, index, ocean, day)
    if body.get("price") != total:
        raise GameError("Цена обновилась. Открой магазин заново.")
    if money["coins"] < total:
        raise GameError("Не хватает монет. Пройди занятие.")
    if kind == "food":
        target["inventory"][index] += 1
    elif kind == "ticket":
        target["tickets"] = target.get("tickets", 0) + 1
    else:
        if not target["owned"]:
            raise GameError("Сначала открой первое яйцо.")
        key = {"pet":"eggs", "place":"purchases", "skin":"blankets"}[kind]
        if index == "winter":
            value = WINTER["hat"] if kind == "skin" else WINTER[body["world"]][kind]
        else:
            i = int(index)
            value = {"pet": i+(44 if ocean else 67), "place": i+(28 if ocean else 59),
                     "skin": "solid"+index}[kind]
        if value in target.setdefault(key, []) or (kind == "pet" and value in target["owned"]):
            raise GameError("Уже есть в коллекции.")
        target[key].append(value)
    money["coins"] -= total
    money["seq"] += 1


def refresh_ocean(sea):
    count = len(sea["done"])
    if not sea["owned"]:
        return
    for i, spec in enumerate(CAT["fish"][:44]):
        if count >= spec["need"] and i not in sea["owned"] + sea["eggs"]:
            sea["eggs"].append(i)
    for i in range(20):
        if count >= 2 + i*4 and str(i) not in sea["blankets"]:
            sea["blankets"].append(str(i))


def learn(game, sea, body, day):
    index = body.get("lesson")
    ans = body.get("answers")
    mode = body.get("mode")
    done = sea["done"]
    if (type(index) is not int or not 0 <= index < len(COURSE)
            or not isinstance(ans, list) or not all(isinstance(a, str) for a in ans)):
        raise GameError("Выбери доступный урок.")
    card = COURSE[index]
    model = card["line"].replace("___", card["word"])
    case = CASES[index]
    if mode == "exam":
        if index % 8 != 7 or not set(range(index-7,index+1)).issubset(done):
            raise GameError("Сначала закончи раздел.")
        expected = [[c["key"], *c["also"]] for c in CASES[index-7:index+1]]
    elif mode in ("lesson", "review", "errors"):
        replies = [case["model"]]
        checked = sea.get("checkedReply", {})
        if checked.get("lesson") == index:
            replies.append(checked["receipt"])
        expected = [[case["inference"]], [case["key"], *case["also"]], replies]
    elif mode in ("pictures", "dialogue", "listening", "words"):
        expected = [[card["word"]], [model]]
    else:
        raise GameError("Выбери режим.")
    if len(ans) != len(expected) or any(
        english_answer(a) not in map(english_answer, options) for a, options in zip(ans, expected)
    ):
        raise GameError("Проверь ответы и повтори задание.")
    if mode in ("lesson", "review", "errors") and sea.get("checkedReply", {}).get("lesson") == index:
        del sea["checkedReply"]
    first = mode == "lesson" and index not in done
    if first:
        done.append(index)
        sea["dailyDay"] = day
    if mode == "exam" and index not in sea["exams"]:
        sea["exams"].append(index)
    if mode in ("lesson","review","errors") and (index in done or str(index) in sea.get("reviews", {})):
        record = sea.setdefault("reviews", {}).setdefault(str(index), {"level":0,"due":day})
        if record["due"] <= day:
            gap = (1,3,7,14,30)[min(4,record["level"])]
            record.update(due=(date.fromisoformat(day)+timedelta(days=gap)).isoformat(), level=record["level"]+1)
    if mode in ("lesson","review","errors") and index in sea.get("errors", []):
        sea["errors"].remove(index)
    log_study(sea, day, "weekly" if mode == "exam" else "lesson" if mode == "lesson" else "practice")
    stats = sea["practice"]
    key = f"en:{index}"
    if mode == "exam":
        key = "test:"+str(index)
    stats[mode] = stats.get(mode, 0) + 1
    kind = "lesson" if mode == "lesson" else "review"
    if mode == "exam" and sea["growth"].get(str(sea["active"]), 0) >= GROWTH_THRESHOLDS[-1]:
        kind = "exam"
    if credit_activity(sea, kind, key, day):
        credit_food(sea, "lesson", day)
    pay(game, day, key, first=first)
    refresh_ocean(sea)


def spin_ocean(sea, body):
    token = body.get("spin")
    try:
        if not isinstance(token, str) or str(UUID(token)) != token:
            raise ValueError
    except ValueError:
        raise GameError("Обнови колесо.") from None
    if token in sea["wheelSpins"]:
        return
    if sea["tickets"] + 1 + len(sea["exams"]) <= len(sea["wheelSpins"]):
        raise GameError("Нужен билет.")
    pools = {"egg": [i for i in range(1,44) if i not in sea["owned"]+sea["eggs"]],
             "gem": [str(i) for i in range(20) if str(i) not in sea["blankets"]],
             "reef": [i for i in range(1,28) if i*3 > len(sea["done"]) and i not in sea["wheelLocations"]],
             "brezel": [3], "potion": [1]}
    kind = secrets.choice([k for k in pools if pools[k]])
    item = secrets.choice(pools[kind])
    if kind == "brezel":
        sea["inventory"]["brezel"] += item
    elif kind == "potion":
        sea["growthPotions"] += item
    else:
        sea[{"reef":"wheelLocations", "gem":"blankets", "egg":"eggs"}[kind]].append(item)
    sea["wheelSpins"][token] = dict(kind=kind, item=item)


def daily_reward(game, day, *, land=False):
    world = "land" if land or game.get("world") != "ocean" else "ocean"
    target = game["ocean"] if world == "ocean" else game
    return credit_daily(target, game, day, world=world)


def worlds(game, progress, body, now, zone):
    apply_world_action(game, progress, body, now, zone)
    return daily_reward(game, datetime.fromtimestamp(now, tz=zone).date().isoformat())


def apply_world_action(game, progress, body, now, zone):
    day = datetime.fromtimestamp(now, tz=zone).date().isoformat()
    wallet(game, day)
    op = body.get("op")
    if op == "world":
        world = body.get("world")
        if world not in ("land", "ocean"):
            raise GameError("Выбери мир.")
        if world == "ocean" and "ocean" not in game:
            game["ocean"] = dict(new_game(), eggs=[0], done=[], exams=[], practice={}, purchases=[], tickets=0)
        if world != game.get("world", "land"):
            previous = game if world == "ocean" else game["ocean"]
            previous["paused"] = now
            active = game if world == "land" else game["ocean"]
            delta = max(0, now-active.pop("paused", now))
            for needs in active["care"].values():
                needs["at"] += delta
                if needs["sleepUntil"]:
                    needs["sleepUntil"] += delta
            if active["careDay"] and delta:
                active["careDay"] = min(day, (date.fromisoformat(active["careDay"]) + timedelta(seconds=delta)).isoformat())
            for key in active["yardAt"]:
                active["yardAt"][key] += delta
            game["world"] = world
        return
    if op in ("startFinal", "answerFinal", "claimDaily"):
        if body.get("world") != game.get("world", "land"):
            raise GameError("Открой нужный мир.")
        if op == "claimDaily":
            # A client left open before the update may still show the claim button.
            if not daily_reward(game, day):
                raise GameError("Заверши задания дня или проверь, получена ли уже награда.")
        else:
            level_exam(game, progress, body, day, CAT["finals"], COURSE)
        return
    if op == "buy":
        purchase(game, body, day, now)
        return
    if op != "ocean":
        if game.get("world") == "ocean":
            raise GameError("Вернись в Land.")
        apply_game(game, progress, body, now, zone)
        yard_task(game, day, body)
        return
    sea = game.get("ocean")
    if game.get("world") != "ocean" or not sea:
        raise GameError("Выбери Ocean.")
    action = body.get("action")
    if not isinstance(action, dict):
        raise GameError("Выбери действие.")
    kind = action.get("op")
    if kind == "bookmark":
        i = action.get("lesson")
        if type(i) is not int or not 0 <= i < len(COURSE) or type(action.get("saved")) is not bool:
            raise GameError("Выбери фразу из курса.")
        saved = sea.setdefault("bookmarks", [])
        if action["saved"] and i not in saved:
            saved.append(i)
        elif not action["saved"] and i in saved:
            saved.remove(i)
    elif kind == "mistake":
        i = action.get("lesson")
        if type(i) is int and 0 <= i < len(COURSE) and i not in sea.setdefault("errors", []):
            sea["errors"].append(i)
            sea.setdefault("reviews", {})[str(i)] = {"level":0,"due":day}
    elif kind == "learn":
        learn(game,sea,action,day)
    elif kind == "spinWheel":
        spin_ocean(sea,action)
    elif kind == "selectLocation":
        loc = action.get("location")
        if type(loc) is not int or not (0 <= loc < 28 and loc*3 <= len(sea["done"])
                                       or loc in sea["purchases"] + sea["wheelLocations"]):
            raise GameError("Локация закрыта.")
        if sea["location"] != loc:
            sea["yardAt"][f"{sea['active']}:{loc}"] = now
        sea["location"] = loc
    elif kind in ("hatch","selectPet","care","showTrick","trainTrick","selectSkin","useGrowthPotion","mentor","drop"):
        previous = sea["active"], sea["location"]
        apply_game(sea, progress, action, now, zone)
        yard_task(sea, day, action)
        if previous != (sea["active"], sea["location"]):
            sea["yardAt"][f"{sea['active']}:{sea['location']}"] = now
    else:
        raise GameError("Выбери действие.")
    refresh_ocean(sea)
