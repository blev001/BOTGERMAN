from __future__ import annotations

import argparse
import asyncio
import hashlib
import hmac
import json
import logging
import re
import secrets
import time
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
from typing import TypedDict
from urllib.parse import parse_qsl

import aiosqlite
from aiohttp import web

from app.level_exam import log_study, restore_history
from app.worlds import worlds, wallet, pay, COURSE, CASES, daily_reward
from app.config import Settings, load_settings
from app.db import Database
from app.gemini import Gemini, GeminiError
from app.miniapp_dialogues import (
    DIALOGUES, advance, dialogue_overview, init_dialogues, matches, new_state, read_dialogue_state, save_dialogue_state,
)
from app.miniapp_game import (
    FOOD_REWARDS, GameError, advance_care, apply_game, care_visit, credit_activity, credit_food, credit_hay_lesson, credit_practice,
    init_game_tables, local_now, night_schedule, profile_zone, read_game, refresh_rewards, restock_hay,
    credit_wheel_visit, save_game, study_progress, wheel_view, yard_view,
)
from app.miniapp_personal import personal_words, save_word, weekly_skills, word_source
from app.miniapp_pictures import picture_feedback, unlocked_pictures
from app.miniapp_study import (
    StudyError, assess_recording, init_study_table, read_study, save_study, start_study, study_catalog,
    study_view, submit_study, voice_practice_card,
)
from app.speech import web_audio

MAX_AGE_SECONDS = 3600
MAX_TURNS = 8
MAX_MESSAGE_LENGTH = 500
MAX_VOICE_BYTES = 2_000_000
log = logging.getLogger(__name__)


def voice_mime(audio: bytes) -> str | None:
    if audio.startswith(b"OggS"):
        return "audio/ogg"
    if audio.startswith(bytes.fromhex("1a45dfa3")):
        return "audio/webm"
    if audio[4:8] == b"ftyp":
        return "audio/mp4"
    if audio.startswith(b"RIFF") and audio[8:12] == b"WAVE":
        return "audio/wav"
    if audio.startswith(b"ID3") or len(audio) >= 2 and audio[0] == 255 and audio[1] & 224 == 224:
        return "audio/mp3"
    return None


async def read_voice_parts(request: web.Request, fields: tuple[str, ...]) -> tuple[dict[str, str], bytes, str]:
    if request.content_length and request.content_length > MAX_VOICE_BYTES + 24_576:
        raise ValueError("Запись слишком длинная. Максимум 2 МБ.")
    reader = await request.multipart()
    values = {}
    for field in fields:
        part = await reader.next()
        if part is None or part.name != field:
            raise ValueError("Открой задание и попробуй ещё раз.")
        raw = await part.read_chunk(8192)
        if not raw or len(raw) > 64 or not raw.isascii():
            raise ValueError("Открой задание и попробуй ещё раз.")
        values[field] = raw.decode("ascii")
    part = await reader.next()
    if part is None or part.name != "audio":
        raise ValueError("Прикрепи аудиозапись.")
    audio = bytearray()
    while True:
        chunk = await part.read_chunk()
        if not chunk:
            break
        audio.extend(chunk)
        if len(audio) > MAX_VOICE_BYTES:
            raise ValueError("Запись слишком длинная. Максимум 2 МБ.")
    mime = voice_mime(audio)
    if mime is None or len(audio) < 32:
        raise ValueError("Не получилось прочитать аудио. Попробуй записать ещё раз.")
    return values, bytes(audio), mime


async def read_voice(request: web.Request) -> tuple[int, bytes, str]:
    values, audio, mime = await read_voice_parts(request, ("revision",))
    raw = values["revision"]
    if not raw.isdigit() or len(raw) > 12:
        raise ValueError("Открой сцену и попробуй ещё раз.")
    return int(raw), audio, mime


@dataclass(frozen=True)
class Scene:
    role: str
    task: str
    register: str
    opening_de: str
    opening_ru: str
    hint_de: str


SCENES = {
    "chat": Scene(
        "Лошадь из Brezel, дружелюбный собеседник. Обсуди день ученика, увлечения или прогулку.",
        "Поддержать короткий разговор по-немецки.", "du",
        "Hallo! Wie geht es dir heute?", "Привет! Как у тебя сегодня дела?",
        "Mir geht es gut. Und dir?",
    ),
    "meet": Scene(
        "Новый знакомый на языковом курсе.", "Поздороваться, представиться и сказать, откуда ты.", "du",
        "Hallo, ich bin Mia. Wie heißt du?", "Привет, я Миа. Как тебя зовут?",
        "Ich heiße Lena.",
    ),
    "bakery": Scene(
        "Продавец в немецкой пекарне.", "Заказать выпечку, узнать цену и вежливо попрощаться.", "Sie",
        "Guten Morgen! Was darf es sein?", "Доброе утро! Что желаете?",
        "Ich hätte gern eine Brezel.",
    ),
    "station": Scene(
        "Сотрудник билетной кассы на вокзале.", "Купить билет до Берлина и спросить о времени отправления.", "Sie",
        "Guten Tag! Wohin möchten Sie fahren?", "Добрый день! Куда вы хотите поехать?",
        "Eine Fahrkarte nach Berlin, bitte.",
    ),
}


class Turn(TypedDict):
    user: str
    de: str
    ru: str
    hint: str
    correction: str
    summary: str
    done: bool


class Session(TypedDict):
    revision: int
    turns: list[Turn]


def verified_user(init_data: str, token: str, *, now: int | None = None) -> dict | None:
    if not token or not init_data or len(init_data) > 8192:
        return None
    try:
        pairs = parse_qsl(init_data, keep_blank_values=True, strict_parsing=True, errors="strict", max_num_fields=24)
        fields = dict(pairs)
        if len(fields) != len(pairs):
            return None
        received = fields.pop("hash")
        if not re.fullmatch("[0-9a-f]{64}", received):
            return None
        check = "\n".join(f"{key}={fields[key]}" for key in sorted(fields))
        secret = hmac.digest(b"WebAppData", token.encode(), "sha256")
        expected = hmac.new(secret, check.encode(), hashlib.sha256).hexdigest()
        if not hmac.compare_digest(expected, received):
            return None
        timestamp = int(fields["auth_date"])
        age = (int(time.time()) if now is None else now) - timestamp
        if not -60 <= age <= MAX_AGE_SECONDS:
            return None
        user = json.loads(fields["user"])
        if not isinstance(user, dict) or type(user.get("id")) is not int or not 0 < user["id"] < 2**52:
            return None
        return user
    except (KeyError, ValueError, UnicodeError):
        return None


def user_day(user: dict) -> str:
    return local_now(user, int(time.time())).date().isoformat()


def normalize_turn(message: str, response: dict, *, last: bool) -> Turn:
    def line(field: str, maximum: int = 350) -> str:
        value = response.get(field)
        return value.strip()[:maximum] if isinstance(value, str) else ""

    return {
        "user": message,
        "de": line("reply_de"),
        "ru": line("reply_ru"),
        "hint": line("hint_de"),
        "correction": line("correction_ru"),
        "summary": line("summary_ru", 500),
        "done": last or response.get("done") is True,
    }


def reply_error(status: int, error: str) -> web.Response:
    return web.json_response({"error": error}, status=status)


def create_app(settings: Settings, *, index: Path | None = None, gemini: Gemini | None = None,
               locks: tuple[asyncio.Lock, ...] | None = None) -> web.Application:
    database = Database(settings.db_path)
    provider = gemini if gemini is not None else Gemini(settings)
    locks = locks if locks is not None else tuple(asyncio.Lock() for _ in range(64))
    speech_slots = asyncio.Semaphore(3)
    html = index.read_text(encoding="utf-8") if index is not None else None
    if html is not None:
        launch = Path(__file__).with_name("launch.html").read_text(encoding="utf-8")
        html = html.replace("</title>", "</title>" + launch, 1)

    async def launch_worker(_: web.Request) -> web.Response:
        return web.FileResponse(Path(__file__).with_name("launch-worker.js"),
                                headers={"Cache-Control": "no-cache", "Content-Type": "text/javascript"})

    async def storage(app: web.Application):
        await database.connect()
        try:
            await database.db.execute(
                """
                CREATE TABLE IF NOT EXISTS miniapp_horse_talk (
                    telegram_id INTEGER NOT NULL REFERENCES users(telegram_id),
                    scene TEXT NOT NULL,
                    revision INTEGER NOT NULL,
                    turns TEXT NOT NULL,
                    PRIMARY KEY (telegram_id, scene)
                )
                """
            )
            await database.db.commit()
            await init_game_tables(database)
            await init_study_table(database)
            await init_dialogues(database)
            yield
        finally:
            await database.close()

    async def read_dialogue(telegram_id: int, scene: str) -> Session:
        cursor = await database.db.execute(
            "SELECT revision, turns FROM miniapp_horse_talk WHERE telegram_id = ? AND scene = ?",
            (telegram_id, scene),
        )
        row = await cursor.fetchone()
        return {"revision": row["revision"], "turns": json.loads(row["turns"])} if row else {"revision": 0, "turns": []}

    async def write_dialogue(telegram_id: int, scene: str, previous: int, turns: list[Turn]) -> bool:
        cursor = await database.db.execute(
            """
            INSERT INTO miniapp_horse_talk (telegram_id, scene, revision, turns)
            VALUES (?, ?, ?, ?)
            ON CONFLICT (telegram_id, scene) DO UPDATE SET revision = excluded.revision, turns = excluded.turns
            WHERE miniapp_horse_talk.revision = excluded.revision - 1
            """,
            (telegram_id, scene, previous + 1, json.dumps(turns, ensure_ascii=False)),
        )
        await database.db.commit()
        return cursor.rowcount == 1

    def respond(scene: Scene, session: Session) -> web.Response:
        return web.json_response(
            {
                **session,
                "opening": {"de": scene.opening_de, "ru": scene.opening_ru, "hint": scene.hint_de},
            },
            headers={"Cache-Control": "no-store"},
        )

    def authorized(request: web.Request) -> tuple[dict | None, web.Response | None]:
        user = verified_user(request.headers.get("X-Telegram-Init-Data", ""), settings.bot_token)
        if user is None:
            return None, reply_error(401, "Открой Brezel заново в Telegram.")
        if settings.allowed_ids and user["id"] not in settings.allowed_ids:
            return None, reply_error(403, "Этот аккаунт не имеет доступа к Brezel.")
        return user, None

    async def get_profile(user: dict) -> dict:
        telegram_id = user["id"]
        profile = await database.get_user(telegram_id)
        if profile is not None:
            return profile
        name = user.get("first_name")
        try:
            return await database.create_user(
                telegram_id, name.strip()[:64] if isinstance(name, str) and name.strip() else "Ученик",
            )
        except aiosqlite.IntegrityError:
            profile = await database.get_user(telegram_id)
            if profile is None:
                raise
            return profile

    async def game_route(request: web.Request) -> web.Response:
        user, rejection = authorized(request)
        if rejection is not None:
            return rejection
        assert user is not None
        telegram_id = user["id"]
        body: dict = {}
        if request.method == "POST":
            try:
                incoming = await request.json()
                if not isinstance(incoming, dict):
                    raise ValueError
                body = incoming
            except (ValueError, UnicodeError):
                return reply_error(400, "Не удалось прочитать действие.")
        async with locks[telegram_id % len(locks)]:
            profile = await get_profile(user)
            now = int(time.time())
            progress = await study_progress(database, profile, now)
            progress["practice"]["dialogues"] = list((await dialogue_overview(database, telegram_id)).values()).count("done")
            game, notifications = await read_game(database, telegram_id)
            zone = profile_zone(profile)
            day = datetime.fromtimestamp(now, tz=zone).date().isoformat()
            await restore_history(database, telegram_id, game, zone, day)
            credit_wheel_visit(game, now, zone)
            wallet(game, day)
            active_world = game["ocean"] if game.get("world") == "ocean" else game
            advance_care(active_world, now, zone)
            if active_world is not game:
                restock_hay(active_world, now)
            previous_yard = (game["active"], game["location"])
            progress["dailyComplete"] = game["foodStudyDay"] == day
            progress["dailyReviewDone"] = game["dailyReviewDay"] == day
            restock_hay(game, now)
            refresh_rewards(game, progress)
            paid_daily = False
            if request.method == "POST":
                if body.get("op") == "notify":
                    if type(body.get("enabled")) is not bool:
                        return reply_error(400, "Выбери настройку уведомлений.")
                    notifications = body["enabled"]
                else:
                    try:
                        paid_daily = worlds(game, progress, body, now, zone)
                    except GameError as error:
                        return reply_error(409, str(error))
                    refresh_rewards(game, progress)
            else:
                paid_daily = daily_reward(game, day)
            if game["active"] is not None and previous_yard != (game["active"], game["location"]):
                game["yardAt"][f"{game['active']}:{game['location']}"] = now
            yard = yard_view(game, now, zone) if game.get("world") != "ocean" else None
            if game.get("world") == "ocean":
                sea = game["ocean"]
                sea["yard"] = yard_view(sea, now, zone)
            await save_game(database, telegram_id, game, notifications)
            night_start, night_end = night_schedule(now, zone)
            visit_world = game["ocean"] if game.get("world") == "ocean" else game
            visited, remaining = care_visit(visit_world, now, zone)
            return web.json_response(
                {"paidDaily": paid_daily, "careVisit": {"done": visited, "remaining": remaining,
                               "ballPaused": remaining + visit_world.get("careSteps", 0) >= 2}, "game": game, "yard": yard, "study": progress, "notifications": notifications, "serverTime": now,
                 "nightStartsAt": night_start, "nightEndsAt": night_end, "wheel": wheel_view(game, progress)},
                headers={"Cache-Control": "no-store"},
            )

    async def record_practice(db, uid, day, *, commit=True):
        game, notifications = await read_game(db, uid)
        log_study(game, day, "practice")
        wallet(game, day)
        daily_reward(game, day, land=True)
        await save_game(db, uid, game, notifications, commit=commit)

    async def study_route(request: web.Request) -> web.Response:
        user, rejection = authorized(request)
        if rejection is not None:
            return rejection
        assert user is not None
        telegram_id = user["id"]
        audio = None
        if request.method == "POST":
            try:
                if request.content_type == "multipart/form-data":
                    values, recording, mime = await read_voice_parts(request, ("id", "position"))
                    position = values["position"]
                    if not position.isdigit() or len(position) > 4:
                        raise ValueError("Открой задание и попробуй ещё раз.")
                    body = {"op": "answer", "id": values["id"], "position": int(position)}
                    audio = (recording, "audio/m4a" if mime == "audio/mp4" else mime)
                else:
                    body = await request.json()
                    if not isinstance(body, dict):
                        raise ValueError
            except (ValueError, UnicodeError, AssertionError) as error:
                return reply_error(400, (str(error) or "Не удалось прочитать ответ.") if request.content_type == "multipart/form-data" else "Не удалось прочитать ответ.")
        async with locks[telegram_id % len(locks)]:
            quiz = await read_study(database, telegram_id)
            if request.method == "GET":
                if request.query.get("catalog") == "1":
                    return web.json_response(await study_catalog(database, telegram_id), headers={"Cache-Control": "no-store"})
                if request.query.get("skills") == "1":
                    profile = await get_profile(user)
                    skills = await weekly_skills(database, telegram_id, local_now(profile, int(time.time())))
                    return web.json_response({"skills": skills}, headers={"Cache-Control": "no-store"})
                return web.json_response({"study": study_view(quiz, voice=settings.has_gemini)}, headers={"Cache-Control": "no-store"})
            profile = await get_profile(user)
            today = user_day(profile)
            try:
                if body.get("op") == "start":
                    mode = body.get("mode", "course")
                    requested_lesson, requested_level = body.get("lesson"), body.get("level")
                    requested_week = body.get("week")
                    difficulty = body.get("difficulty", "guided")
                    source, topic = body.get("source"), body.get("topic")
                    if (mode not in ("daily", "course", "review", "lesson", "exam", "errors", "words") or not isinstance(difficulty, str)
                        or requested_lesson is not None and not isinstance(requested_lesson, str)
                        or requested_level is not None and not isinstance(requested_level, str)
                        or source is not None and (mode != "errors" or not isinstance(source, str) or topic is not None)
                        or topic is not None and (mode != "errors" or not isinstance(topic, str))
                        or requested_week is not None and type(requested_week) is not int):
                        raise StudyError("Выбери занятие.")
                    options = {}
                    if source is not None:
                        if not quiz or quiz["id"] != source or quiz["kind"] != "lesson" or quiz["position"] != len(quiz["cards"]):
                            raise StudyError("Открой итоги нужного урока, чтобы разобрать ошибки.")
                        options["source_quiz"] = quiz
                    if topic is not None:
                        options["requested_topic"] = topic
                    if mode == "daily":
                        game, _ = await read_game(database, telegram_id)
                        if game["foodStudyDay"] == today:
                            raise StudyError("Занятие на сегодня уже выполнено. Следующее будет завтра.")
                        if quiz and quiz.get("dailyDay") == today and quiz["position"] < len(quiz["cards"]):
                            return web.json_response({"study": study_view(quiz, voice=settings.has_gemini)}, headers={"Cache-Control": "no-store"})
                        options = {"daily_reviewed": game["dailyReviewDay"] == today,
                                   "recall_index": game["foodStudyDays"]}
                    quiz = await start_study(database, profile, mode, today, requested_lesson=requested_lesson,
                                             requested_level=requested_level, requested_week=requested_week,
                                             difficulty=difficulty, **options)
                    await save_study(database, telegram_id, quiz)
                elif body.get("op") == "answer":
                    if not quiz or body.get("id") != quiz["id"] or type(body.get("position")) is not int or body["position"] != quiz["position"]:
                        return web.json_response(
                            {"error": "Задание уже изменилось.", "study": study_view(quiz, voice=settings.has_gemini)},
                            status=409, headers={"Cache-Control": "no-store"},
                        )
                    answers = Database(settings.db_path)
                    try:
                        await answers.connect(initialize=False)
                        new_lesson = (quiz["kind"] == "lesson" and quiz["position"] + 1 == len(quiz["cards"])
                                      and quiz["lesson"] not in await answers.done_lesson_ids(telegram_id))
                        await submit_study(answers, settings, provider, profile, quiz, body.get("answer"), today, audio=audio)
                        result = study_view(quiz)
                        if result and result["passed"] and (quiz["kind"] == "words" or
                                                            quiz["kind"] == "errors" and not quiz.get("skillPractice")):
                            if quiz["kind"] == "errors":
                                await credit_practice(answers, telegram_id, "errors", quiz["id"])
                            await record_practice(answers, telegram_id, today, commit=False)
                        elif result and result["passed"]:
                            if quiz["kind"] == "review":
                                await credit_practice(answers, telegram_id, "reviews", quiz["id"])
                            game, notifications = await read_game(answers, telegram_id)
                            credit = (quiz["lesson"] or f"{quiz['level']}:{quiz['week']}"
                                      if quiz["kind"] != "review" else f"review:{quiz['cards'][0]}")
                            pet = game["active"]
                            key = str(pet)
                            before = game["growth"].get(key, 0)
                            boost = game["foodBoosts"].get(key)
                            daily = quiz.get("dailyDay") == today
                            reviewed = daily and quiz["kind"] == "review"
                            if reviewed:
                                game["dailyReviewDay"] = today
                            earned = credit_food(game, quiz["kind"], today) if daily and quiz["dailyLast"] else []
                            if new_lesson and credit_hay_lesson(game, int(time.time())):
                                earned.append("hay")
                            credit_activity(game, quiz["kind"], credit, today)
                            coins = pay(game, today, "de:"+credit, first=new_lesson)
                            grown = game["growth"].get(key, 0) - before
                            if earned or grown or coins:
                                quiz["reward"] = {
                                    "foods": earned, "coins": coins, "growth": grown, "pet": pet,
                                    "multiplier": FOOD_REWARDS[boost["food"]][1] if boost and grown else 1,
                                }
                            log_study(game, today, {"lesson":"lesson", "exam":"weekly"}.get(quiz["kind"], "practice"))
                            daily_reward(game, today, land=True)
                            await save_game(answers, telegram_id, game, notifications, commit=False)
                        await save_study(answers, telegram_id, quiz, commit=False)
                        await answers.db.commit()
                    finally:
                        await answers.close()
                else:
                    raise StudyError("Выбери занятие.")
            except StudyError as error:
                return reply_error(409, str(error))
            except aiosqlite.Error:
                log.exception("Could not save a Mini App study attempt")
                return reply_error(503, "Ответ пока не сохранился. Попробуй отправить ещё раз.")
            return web.json_response({"study": study_view(quiz, voice=settings.has_gemini)}, headers={"Cache-Control": "no-store"})

    async def study_words(request: web.Request) -> web.Response:
        user, rejection = authorized(request)
        if rejection is not None:
            return rejection
        assert user is not None
        telegram_id = user["id"]
        async with locks[telegram_id % len(locks)]:
            if request.method == "POST":
                try:
                    body = await request.json()
                    source, entry, saved = body["source"], body["entry"], body["saved"]
                    if (not isinstance(source, str) or type(entry) is not int or type(saved) is not bool
                            or not 0 <= entry < len(word_source(source))):
                        raise ValueError
                except (TypeError, KeyError, ValueError):
                    return reply_error(400, "Выбери слово или фразу из Учебника.")
                await get_profile(user)
                await save_word(database, telegram_id, source, entry, saved)
            else:
                source = request.query.get("source")
            return web.json_response({"words": await personal_words(database, telegram_id, source)},
                                     headers={"Cache-Control": "no-store"})

    async def study_dialogue(request: web.Request) -> web.Response:
        user, rejection = authorized(request)
        if rejection is not None:
            return rejection
        assert user is not None
        telegram_id = user["id"]
        headers = {"Cache-Control": "no-store"}
        scene_id = request.match_info.get("scene")
        if scene_id is None:
            return web.json_response(await dialogue_overview(database, telegram_id), headers=headers)
        scene = DIALOGUES.get(scene_id)
        if scene is None:
            return reply_error(404, "Такого диалога нет.")
        if request.method == "GET":
            return web.json_response(await read_dialogue_state(database, telegram_id, scene_id), headers=headers)
        try:
            body = await request.json()
        except (ValueError, UnicodeError):
            body = None
        if not isinstance(body, dict) or type(body.get("revision")) is not int or body["revision"] < 0:
            return reply_error(400, "Сначала открой диалог.")
        reset = body.get("reset") is True
        raw = body.get("text")
        if not reset and (not isinstance(raw, str) or not 1 <= len(raw.strip()) <= MAX_MESSAGE_LENGTH):
            return reply_error(400, "Напиши от 1 до 500 символов.")

        async with locks[telegram_id % len(locks)]:
            state = await read_dialogue_state(database, telegram_id, scene_id)
            if state["revision"] != body["revision"]:
                return web.json_response(state, status=409, headers=headers)
            profile = await get_profile(user)
            if reset:
                updated = new_state()
                updated.update(revision=state["revision"] + 1, completed=state["completed"])
            elif state["step"] >= len(scene["steps"]):
                return web.json_response(state, status=409, headers=headers)
            else:
                message = raw.strip()
                step = scene["steps"][state["step"]]
                accepted = matches(step, message)
                feedback = ""
                if not accepted:
                    if not settings.has_gemini:
                        return reply_error(503, "Свободный ответ сейчас проверить не получится. Можно отправить фразу из подсказки.")
                    if not await database.reserve_ai(telegram_id, user_day(profile), settings.gemini_daily_limit):
                        return reply_error(429, "Лимит свободных ответов на сегодня исчерпан. Можно отправить фразу из подсказки.")
                    try:
                        previous = state["turns"][-1]["reply"] if state["turns"] else scene["opening"]
                        verdict = await provider.assess_answer(
                            {"level": scene["level"], "title_ru": step["prompt"],
                             "grammar_ru": "Оцени выполнение текущего действия и уместность обращения."},
                            {"prompt": f"Собеседник: {previous} Задание: {step['prompt']}", "de": step["sample"]},
                            message,
                        )
                    except GeminiError:
                        return reply_error(503, "Свободный ответ пока не удалось проверить. Попробуй ещё раз или открой подсказку.")
                    accepted, feedback = verdict["accepted"], verdict["feedback_ru"]
                updated = advance(scene, state, message, accepted, feedback)
            if not await save_dialogue_state(database, telegram_id, scene_id, updated):
                latest = await read_dialogue_state(database, telegram_id, scene_id)
                return web.json_response(latest, status=409, headers=headers)
            if not reset and updated["completed"] and not state["completed"]:
                await record_practice(database, telegram_id, user_day(profile))
            return web.json_response(updated, headers=headers)

    async def ocean_talk(request: web.Request) -> web.Response:
        user, rejection = authorized(request)
        if rejection is not None:
            return rejection
        assert user is not None
        audio, mime = None, "audio/ogg"
        try:
            if request.content_type == "multipart/form-data":
                body, audio, mime = await read_voice_parts(request, ("lesson", "mode"))
                body["lesson"] = int(body["lesson"])
            else:
                body = await request.json()
            if not isinstance(body, dict):
                raise ValueError
            i, mode, text = body.get("lesson"), body.get("mode"), body.get("text", "")
            if type(i) is not int or not 0 <= i < len(COURSE) or mode not in ("meeting","repeat","phrase","chat","case"):
                raise ValueError
            if not isinstance(text, str) or len(text)>800 or not (audio or text.strip()):
                raise ValueError
        except (ValueError, AssertionError, UnicodeError):
            return reply_error(400, "Проверь реплику или голосовую запись.")
        if not settings.has_gemini:
            return reply_error(503, "Разговор временно недоступен. Можно пройти тренажёр без микрофона.")
        uid = user["id"]
        async with locks[uid % len(locks)]:
            profile = await get_profile(user)
            game, notifications = await read_game(database, uid)
            if game.get("world") != "ocean":
                return reply_error(409, "Сначала открой Ocean.")
            sea = game["ocean"]
            day = user_day(profile)
            if not await database.reserve_ai(uid, day, settings.gemini_daily_limit):
                return reply_error(429, "Дневной лимит разговоров исчерпан.")
            if mode == "case":
                try:
                    result = await provider.english_case(("B1","B2","C1")[i//32], CASES[i], text, audio, mime)
                except GeminiError:
                    return reply_error(503, "Не получилось проверить ответ. Можно собрать реплику из частей.")
                if not result["transcript"].strip():
                    return reply_error(409, "Не расслышал. Попробуй ещё раз или напиши ответ.")
                if result["accepted"]:
                    result["receipt"] = secrets.token_hex(16)
                    sea["checkedReply"] = dict(lesson=i, receipt=result["receipt"])
                if audio:
                    sea["practice"]["voice"] = sea["practice"].get("voice", 0) + 1
                await save_game(database, uid, game, notifications)
                return web.json_response(result, headers={"Cache-Control":"no-store"})
            card = COURSE[i]
            scenario = f"{mode}:{i}"
            history = sea.get("talk", {}).get(scenario, [])
            task = {"meeting":"Simulate a difficult IT meeting", "repeat":"Evaluate repetition",
                    "phrase":"Translate the requested phrase", "chat":"Chat as the student's friendly pet fish"}[mode]
            challenges = ["Negotiate a release date when QA needs another day", "Find the cause of a delay and agree an owner",
                          "Compare two rollout plans and secure a decision", "Bring the meeting back to scope and agree next steps"]
            challenge = challenges[i % 4] if mode=="meeting" else ""
            context = json.dumps([task, challenge, ("B1","B2","C1")[i//32], card["question"],
                                  card["line"].replace("___",card["word"]), history[-4:]], ensure_ascii=False)
            try:
                reply = await provider.english_coach(context, text, audio, mime)
            except GeminiError:
                return reply_error(503, "Не получилось разобрать ответ. Попробуй ещё раз.")
            if not reply["reply"] or not (text or reply["transcript"]):
                return reply_error(409, "Не расслышал. Попробуй ещё раз.")
            if mode != "phrase":
                sea.setdefault("talk", {})[scenario] = (history + [[text or reply["transcript"], reply["reply"]]])[-4:]
            if audio:
                sea["practice"]["voice"] = sea["practice"].get("voice", 0) + 1
            if mode == "meeting" and len(history) >= 2 and i not in sea.setdefault("meetings", []):
                sea["meetings"].append(i)
            log_study(sea, day, "practice")
            wallet(game, day)
            daily_reward(game, day)
            await save_game(database, uid, game, notifications)
            return web.json_response(reply, headers={"Cache-Control":"no-store"})

    async def voice_practice(request: web.Request) -> web.Response:
        user, rejection = authorized(request)
        if rejection is not None:
            return rejection
        assert user is not None
        try:
            fields, recording, mime = await read_voice_parts(request, ("id",))
        except (ValueError, AssertionError) as error:
            return reply_error(400, str(error) or "Не удалось прочитать запись.")
        telegram_id = user["id"]
        async with locks[telegram_id % len(locks)]:
            quiz = await read_study(database, telegram_id)
            card = voice_practice_card(quiz) if quiz and quiz["id"] == fields["id"] else None
            if card is None or not settings.has_gemini:
                return reply_error(409, "Голосовое задание сейчас недоступно.")
            assert quiz is not None
            if "voicePracticeFeedback" not in quiz:
                profile = await get_profile(user)
                try:
                    verdict = await assess_recording(database, settings, provider, profile, card, user_day(profile), (recording, mime))
                except StudyError as error:
                    return reply_error(409, str(error))
                quiz["voicePracticeFeedback"] = {
                    "correct": verdict["accepted"], "answer": verdict["transcript"].strip(), "sample": card["de"],
                    "comment": verdict["feedback_ru"], "pronunciation": verdict["pronunciation_ru"],
                }
                await save_study(database, telegram_id, quiz, commit=False)
                if verdict["accepted"]:
                    await credit_practice(database, telegram_id, "voice", quiz["lesson"])
                    await record_practice(database, telegram_id, user_day(profile), commit=False)
                await database.db.commit()
            return web.json_response({"study": study_view(quiz, voice=True)}, headers={"Cache-Control": "no-store"})

    async def study_pictures(request: web.Request) -> web.Response:
        user, rejection = authorized(request)
        if rejection is not None:
            return rejection
        assert user is not None
        telegram_id = user["id"]
        completed = await database.done_lesson_ids(telegram_id, include_skipped=False, expand_legacy=False)
        unlocked = unlocked_pictures(completed)
        headers = {"Cache-Control": "no-store"}
        if request.method == "GET":
            cursor = await database.db.execute(
                "SELECT unit FROM miniapp_practice WHERE telegram_id=? AND mode='pictures'", (telegram_id,),
            )
            seen = {row["unit"] for row in await cursor.fetchall()}
            fresh = [key for key in unlocked if key not in seen]
            familiar = [key for key in unlocked if key in seen]
            rng = secrets.SystemRandom()
            picked = rng.sample(fresh, min(10, len(fresh)))
            picked.extend(rng.sample(familiar, min(10 - len(picked), len(familiar))))
            return web.json_response(
                {"cards": [{"id": key, "image": unlocked[key]["image"]} for key in picked],
                 "voice": settings.has_gemini}, headers=headers,
            )

        key = request.match_info["card"]
        word = unlocked.get(key)
        if word is None:
            return reply_error(404, "Эта карточка пока недоступна.")
        if request.content_type == "multipart/form-data":
            try:
                _, recording, mime = await read_voice_parts(request, ())
            except (ValueError, AssertionError) as error:
                return reply_error(400, str(error) or "Не удалось прочитать запись.")
            async with locks[telegram_id % len(locks)]:
                profile = await get_profile(user)
                source = next(lesson for lesson in word["lessons"] if lesson in completed)
                card = {"lesson_id": source, "prompt": f"Назови по-немецки, что изображено ({word['ru']}).",
                        "de": word["de"]}
                try:
                    verdict = await assess_recording(database, settings, provider, profile, card, user_day(profile), (recording, mime))
                except StudyError as error:
                    return reply_error(409, str(error))
            answer = verdict["transcript"].strip()
        else:
            try:
                payload = await request.json()
                answer = payload.get("answer") if isinstance(payload, dict) else None
                if not isinstance(answer, str) or len(answer) > 120:
                    raise ValueError
            except (ValueError, UnicodeError):
                return reply_error(400, "Не удалось прочитать ответ.")
            answer = answer.strip()
        feedback = picture_feedback(word, answer, allow_typo=request.content_type != "multipart/form-data")
        if feedback["correct"]:
            async with locks[telegram_id % len(locks)]:
                profile = await get_profile(user)
                await credit_practice(database, telegram_id, "pictures", key)
                await record_practice(database, telegram_id, user_day(profile), commit=False)
                await database.db.commit()
        return web.json_response(feedback, headers=headers)

    async def horse_talk(request: web.Request) -> web.Response:
        user, rejection = authorized(request)
        if rejection is not None:
            return rejection
        assert user is not None
        telegram_id = user["id"]
        scene_id = request.match_info["scene"]
        scene = SCENES.get(scene_id)
        if scene is None:
            return reply_error(404, "Сцена не найдена.")
        if request.method == "GET":
            return respond(scene, await read_dialogue(telegram_id, scene_id))

        audio = None
        audio_options: dict[str, str] = {}
        message = ""
        reset = False
        if request.content_type == "multipart/form-data":
            try:
                revision, audio, mime = await read_voice(request)
            except (ValueError, AssertionError) as error:
                return reply_error(400, str(error) or "Не удалось прочитать аудио.")
            audio_options["audio_mime"] = mime
        else:
            try:
                body = await request.json()
            except (ValueError, UnicodeError):
                return reply_error(400, "Не удалось прочитать реплику.")
            if not isinstance(body, dict) or type(body.get("revision")) is not int or body["revision"] < 0:
                return reply_error(400, "Сначала открой сцену.")
            revision = body["revision"]
            reset = body.get("reset") is True
            raw_message = body.get("text")
            if not reset and (not isinstance(raw_message, str) or not 1 <= len(raw_message.strip()) <= MAX_MESSAGE_LENGTH):
                return reply_error(400, "Напиши от 1 до 500 символов.")
            if isinstance(raw_message, str):
                message = raw_message.strip()

        async with locks[telegram_id % len(locks)]:
            session = await read_dialogue(telegram_id, scene_id)
            if session["revision"] != revision:
                return reply_error(409, "Диалог обновился. Открой его ещё раз.")
            profile = await get_profile(user)

            if reset:
                if not await write_dialogue(telegram_id, scene_id, revision, []):
                    return reply_error(409, "Диалог обновился. Открой его ещё раз.")
                return respond(scene, {"revision": revision + 1, "turns": []})

            turns = session["turns"]
            if len(turns) >= MAX_TURNS or (turns and turns[-1]["done"]):
                return reply_error(409, "Сцена закончилась. Начни новый разговор.")
            if not settings.has_gemini:
                return reply_error(503, "Живой разговор сейчас недоступен.")
            if not await database.reserve_ai(telegram_id, user_day(profile), settings.gemini_daily_limit):
                return reply_error(429, "Дневной лимит разговоров исчерпан.")

            history = [{"role": "assistant", "content": scene.opening_de}]
            for turn in turns[-4:]:
                history.extend((
                    {"role": "user", "content": turn["user"]},
                    {"role": "assistant", "content": turn["de"]},
                ))
            level = profile.get("level")
            if level not in ("A1", "A2", "B1"):
                level = "A1"
            try:
                output = await provider.roleplay(
                    profile["name"], {"role": scene.role, "task_ru": scene.task, "register": scene.register},
                    level, history, message or None, audio, **audio_options,
                )
            except GeminiError:
                return reply_error(502, "Лошадь не смогла ответить. Попробуй ещё раз.")
            if audio:
                transcript = output.get("transcript")
                if not isinstance(transcript, str) or not transcript.strip():
                    return reply_error(422, "Не удалось разобрать речь. Запиши реплику ещё раз.")
                message = transcript.strip()[:MAX_MESSAGE_LENGTH]
            turn = normalize_turn(message, output, last=len(turns) + 1 >= MAX_TURNS)
            if not turn["de"] or not turn["ru"]:
                return reply_error(502, "Ответ пришёл не полностью. Попробуй ещё раз.")
            updated = [*turns, turn]
            if not await write_dialogue(telegram_id, scene_id, revision, updated):
                return reply_error(409, "Диалог обновился. Открой его ещё раз.")
            await record_practice(database, telegram_id, user_day(profile))
            return respond(scene, {"revision": revision + 1, "turns": updated})

    async def home(_: web.Request) -> web.Response:
        if html is None:
            return web.json_response({"service": "Brezel Horse Talk"})
        response = web.Response(text=html, content_type="text/html", headers={"Cache-Control": "no-cache"})
        response.enable_compression()
        return response

    async def health(_: web.Request) -> web.Response:
        return web.json_response({"service": "brezel-miniapp", "frontend": html is not None}, status=200 if html is not None else 503)

    async def speech(request: web.Request) -> web.Response:
        _, rejection = authorized(request)
        if rejection is not None:
            return rejection
        try:
            body = await request.json()
            text = body.get("text") if isinstance(body, dict) else None
        except (ValueError, UnicodeError):
            text = None
        if not isinstance(text, str) or not 1 <= len(text.strip()) <= 350:
            return reply_error(400, "Не удалось прочитать реплику.")
        lang = body.get("lang", "de")
        if lang not in ("de", "en"):
            return reply_error(400, "Выбери язык озвучки.")
        if speech_slots.locked():
            return reply_error(429, "Озвучка занята. Попробуй ещё раз.")
        try:
            async with speech_slots:
                audio = await asyncio.wait_for(web_audio(text.strip(), body.get("slow") is True, lang), timeout=9)
        except Exception:
            return reply_error(503, "Озвучка временно недоступна.")
        if not audio:
            return reply_error(503, "Озвучка временно недоступна.")
        return web.Response(body=audio, content_type="audio/mpeg", headers={"Cache-Control": "no-store"})

    @web.middleware
    async def launch_log(request: web.Request, handler):
        session = request.headers.get("X-Brezel-Session", "")
        if (request.method != "GET" or request.path != "/api/game"
                or not re.fullmatch(r"[a-f0-9]{16}", session)):
            return await handler(request)
        user, rejection = authorized(request)
        identity = "anonymous"
        if user and rejection is None:
            identity = hmac.new(settings.bot_token.encode(), f"launch:{user['id']}".encode(),
                                hashlib.sha256).hexdigest()[:16]
        platform = request.headers.get("X-Brezel-Platform", "")
        if platform not in {"android", "android_x", "ios", "macos", "tdesktop", "web", "weba", "webk", "unigram"}:
            platform = "other"
        device = request.headers.get("X-Brezel-Device", "")
        attempt = request.headers.get("X-Brezel-Attempt", "")
        context = (identity, platform, device if re.fullmatch(r"[a-f0-9]{16}", device) else "unknown",
                   session, attempt if attempt in ("1", "2", "3") else "?")
        fields = "brezel_launch user=%s platform=%s device=%s session=%s attempt=%s"
        started = time.monotonic()
        log.info(fields + " event=start", *context)
        status = 500
        try:
            response = await handler(request)
            status = response.status
            return response
        except asyncio.CancelledError:
            status = 499
            raise
        finally:
            log.info(fields + " event=response status=%d ms=%d", *context, status,
                     int((time.monotonic() - started) * 1000))

    @web.middleware
    async def response_headers(request: web.Request, handler):
        response = await handler(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        if request.path.startswith("/assets/") and re.search(r"-[A-Z0-9]{8}\.[a-z0-9]+$", request.path):
            response.headers["Cache-Control"] = "public, max-age=31536000, immutable"
        return response

    app = web.Application(client_max_size=24 * 1024, middlewares=[response_headers, launch_log])
    app.cleanup_ctx.append(storage)
    app.router.add_get("/", home)
    app.router.add_get("/launch-worker.js", launch_worker)
    app.router.add_get("/healthz", health)
    app.router.add_post("/api/speech", speech)
    app.router.add_get("/api/horse-talk/{scene}", horse_talk, allow_head=False)
    app.router.add_post("/api/horse-talk/{scene}", horse_talk)
    app.router.add_post("/api/ocean-talk", ocean_talk)
    app.router.add_get("/api/game", game_route, allow_head=False)
    app.router.add_post("/api/game", game_route)
    app.router.add_get("/api/study", study_route, allow_head=False)
    app.router.add_post("/api/study", study_route)
    app.router.add_get("/api/study/words", study_words, allow_head=False)
    app.router.add_post("/api/study/words", study_words)
    app.router.add_post("/api/study/voice-practice", voice_practice)
    app.router.add_get("/api/study/pictures", study_pictures, allow_head=False)
    app.router.add_post("/api/study/pictures/{card}", study_pictures)
    app.router.add_get("/api/study/dialogues", study_dialogue, allow_head=False)
    app.router.add_get("/api/study/dialogues/{scene}", study_dialogue, allow_head=False)
    app.router.add_post("/api/study/dialogues/{scene}", study_dialogue)
    if index is not None:
        app.router.add_static("/assets", index.parent)
    return app


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8080)
    parser.add_argument("--index", type=Path)
    args = parser.parse_args()
    if args.index is not None and not args.index.is_file():
        parser.error("HTML Mini App не найден")
    settings = load_settings()
    if not settings.bot_token:
        parser.error("BOT_TOKEN не задан")
    web.run_app(create_app(settings, index=args.index), host=args.host, port=args.port, access_log=None)


if __name__ == "__main__":
    main()
