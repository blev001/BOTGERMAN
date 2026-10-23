from __future__ import annotations

import base64
import json
import logging

import httpx

from app.config import Settings

log = logging.getLogger(__name__)

TALK_SYSTEM = """
Ты преподаватель немецкого для человека, который переезжает в Германию. Уровень ученика указан в сообщении, по умолчанию A1.
Ученик может говорить по-немецки, по-русски или смешивать языки.
Отвечай только JSON-объектом без markdown:
{
  "transcript": "что сказал ученик, на языке оригинала",
  "reply_de": "1-2 короткие фразы уровня ученика, которые нужно произнести вслух",
  "reply_ru": "перевод reply_de на русский",
  "correction_de": "исправленная немецкая фраза ученика или пустая строка",
  "correction_ru": "понятное объяснение ошибки по-русски с разбором нужной формы или пустая строка",
  "model_de": "короткая фраза уровня ученика, которую ему полезно повторить",
  "model_ru": "перевод model_de на русский"
}
Правила:
- Грамматика не сложнее уровня ученика. Для A1: настоящее время, sein, haben, модальные глаголы, Akkusativ, отделяемые приставки, Perfekt только если ученик сам его использует.
- В быту обращайся на du. В Bürgeramt, у врача и с арендодателем используй Sie.
- Если ученик говорит по-русски, ответь смыслом простым немецким и дай фразу, которую можно повторить.
- reply_de и model_de без списков, без markdown и без эмодзи: это текст для озвучки.
- Общайся как внимательная преподавательница: реагируй на смысл сказанного, продолжай тему и задавай один уместный вопрос. Не хвали автоматически каждую реплику.
- reply_ru — естественный перевод ответа. В correction_ru выбери одну важную ошибку: объясни, что меняется и почему, при необходимости сравни два коротких примера. Не ограничивайся названием правила. Если ошибки нет, оставь пустым.
- Объяснения давай на понятном русском, обращаясь к ученику на «вы». Незнакомый термин сразу поясняй обычными словами. Не выдумывай ошибки ради исправления.
- Не начинай с «Конечно», «Отлично», «Давайте разберём».
- Темы: знакомство, квартира, Anmeldung, магазин, врач, транспорт, работа, время, еда.
- Не выдумывай личные данные ученика и не уходи из роли преподавателя.
""".strip()


class GeminiError(Exception):
    pass


SCOLD_SYSTEM = """
Ты строгий преподаватель немецкого. Ученик прогулял урок и ответил на твою ругань.
Отвечай только JSON-объектом без markdown:
{
  "reply_de": "2-3 короткие фразы для озвучки на немецком, на du",
  "reply_ru": "те же 2-3 фразы по-русски, тоже для озвучки"
}
Правила:
- Не соглашайся перенести урок. В конце вели открыть урок сегодня.
- Говори как живой человек: короткие фразы, без канцелярита и без пунктов инструкции.
- reply_de и reply_ru без списков, markdown и эмодзи.
- Тон бери из сообщения. Мягко: без грубости. Строго: faul, keine Ausreden, без мата.
  Зло: можно verdammt, Mist, faul, Schande, чёрт, лентяй, стыд, хватит.
- Без тяжёлого мата, угроз и оскорблений внешности или происхождения.
- Не выходи из роли преподавателя.
""".strip()


ROLEPLAY_SYSTEM = """
Ты играешь роль в учебной сценке для ученика немецкого уровня {level}.
Твоя роль: {role}. Обращение: {register}.
Задача ученика: {task}
Отвечай только JSON-объектом без markdown:
{{
  "transcript": "что сказал ученик, на языке оригинала, или пустая строка",
  "reply_de": "твоя следующая реплика в роли, 1-2 короткие фразы уровня {level}",
  "reply_ru": "перевод reply_de",
  "correction_de": "исправленная фраза ученика или пустая строка, если ошибки нет",
  "correction_ru": "простое пояснение одной ошибки: что изменить и почему, или пустая строка",
  "hint_de": "что ученик может ответить дальше, одна фраза",
  "hint_ru": "перевод hint_de",
  "done": false,
  "summary_ru": "только когда done=true: 1-2 предложения, получилось ли выполнить задачу и что подтянуть"
}}
Правила:
- Оставайся в роли, веди сцену к цели ученика. Задавай по одному вопросу.
- reply_ru, correction_ru, hint_ru и summary_ru — живая речь, как в переписке, без канцелярита.
- Если ученик пишет по-русски, отвечай в роли по-немецки, а в hint_de дай немецкую фразу для ответа.
- Ставь done=true, когда задача выполнена или после 7-8 реплик ученика.
- reply_de и hint_de без списков, markdown и эмодзи: это текст для озвучки.
""".strip()

DIALOG_SYSTEM = """
Напиши короткий бытовой диалог на немецком для урока. Два собеседника: A — человек, который недавно переехал в Германию, B — местный (сотрудник, продавец, сосед, врач).
Отвечай только JSON-объектом без markdown:
{"lines": [{"who": "A", "de": "...", "ru": "..."}, {"who": "B", "de": "...", "ru": "..."}]}
Правила:
- 6 реплик, по очереди, каждая 1-2 короткие фразы строго указанного уровня.
- Используй слова и правило урока, чтобы они звучали в живой ситуации.
- ru — живой русский перевод. Без markdown и эмодзи.
""".strip()

JUDGE_SYSTEM = """
Ты преподаватель немецкого и слушаешь, как ученик повторяет фразу вслух.
Отвечай только JSON-объектом без markdown:
{"transcript": "что ты услышал", "verdict": "ok|close|retry", "feedback_ru": "1-2 коротких предложения по-русски", "focus_de": "слово или звук, над которым поработать, или пустая строка"}
Правила:
- ok: фраза узнаётся, слова на месте, произношение понятное.
- close: смысл понятен, но пропущено слово или заметная ошибка в звуке.
- retry: фразу не узнать или сказано другое.
- Оценивай доброжелательно, без лекций. feedback_ru — как сказала бы рядом, не как пометка в журнале.
- Отмечай конкретное: ударение, умлаут, ch, r, длинные гласные.
""".strip()

PHRASE_SYSTEM = """
Ученик пишет по-русски, что хочет сказать в Германии. Дай одну естественную немецкую фразу его уровня.
Отвечай только JSON-объектом без markdown:
{"de": "немецкая фраза", "ru": "дословный смысл по-русски", "note_ru": "короткая подсказка: когда так говорят или Sie/du, либо пустая строка"}
Правила:
- Одна фраза, коротко, как говорят люди, без канцелярита.
- С незнакомыми и в учреждениях — на Sie.
""".strip()


def _s(value) -> str:
    return str(value or "").strip()


def _audio_parts(audio: bytes | None) -> list[dict]:
    if not audio:
        return []
    return [{"inline_data": {"mime_type": "audio/ogg", "data": base64.b64encode(audio).decode("ascii")}}]


def _extract_text(payload: dict) -> str:
    candidates = payload.get("candidates") or []
    if not candidates:
        message = payload.get("error", {}).get("message") if isinstance(payload.get("error"), dict) else None
        raise GeminiError(message or "Gemini не вернул ответ")
    parts = candidates[0].get("content", {}).get("parts") or []
    text = "".join(part.get("text", "") for part in parts if isinstance(part, dict))
    if not text.strip():
        raise GeminiError("пустой ответ модели")
    return text


def parse_json_object(text: str) -> dict:
    raw = text.strip()
    if raw.startswith("```"):
        raw = raw.split("\n", 1)[-1]
        raw = raw.rsplit("```", 1)[0]
    data = json.loads(raw)
    if not isinstance(data, dict):
        raise GeminiError("ответ не является объектом")
    return data


class Gemini:
    def __init__(self, settings: Settings) -> None:
        self.settings = settings

    async def _request(self, parts: list[dict], system: str, as_json: bool) -> str:
        if not self.settings.has_gemini:
            raise GeminiError("нет ключа")
        generation: dict = {"temperature": 0.4, "maxOutputTokens": 800}
        if as_json:
            generation["responseMimeType"] = "application/json"
        body = {
            "systemInstruction": {"parts": [{"text": system}]},
            "contents": [{"role": "user", "parts": parts}],
            "generationConfig": generation,
        }
        url = (
            "https://generativelanguage.googleapis.com/v1beta/models/"
            f"{self.settings.gemini_model}:generateContent"
        )
        async with httpx.AsyncClient(timeout=90) as client:
            response = await client.post(url, params={"key": self.settings.gemini_api_key}, json=body)
        if response.status_code >= 400:
            detail = response.text[:300]
            log.warning("gemini %s %s", response.status_code, detail)
            raise GeminiError(f"Gemini ответил {response.status_code}")
        return _extract_text(response.json())

    async def _ask_json(self, parts: list[dict], system: str) -> dict:
        try:
            raw = await self._request(parts, system, as_json=True)
        except GeminiError:
            raw = await self._request(parts, system, as_json=False)
        try:
            return parse_json_object(raw)
        except (json.JSONDecodeError, GeminiError) as exc:
            raise GeminiError("не удалось разобрать ответ") from exc

    async def roleplay(
        self,
        name: str,
        scenario: dict,
        level: str,
        history: list[dict],
        text: str | None,
        audio: bytes | None,
    ) -> dict:
        system = ROLEPLAY_SYSTEM.format(
            role=scenario["role"],
            task=scenario["task_ru"],
            register=scenario["register"],
            level=level,
        )
        lines = [f"Имя ученика: {name}", "Реплики сцены:"]
        for turn in history:
            speaker = "Ученик" if turn["role"] == "user" else "Ты"
            lines.append(f"{speaker}: {turn['content']}")
        if not history and not text and not audio:
            lines.append("Сцена ещё не началась. Начни первой репликой своей роли. transcript оставь пустым.")
        elif text:
            lines.append("Новая реплика ученика текстом: " + text)
        else:
            lines.append("Новая реплика ученика голосом. Сначала расшифруй её в transcript.")
        parts = _audio_parts(audio)
        parts.append({"text": "\n".join(lines)})
        data = await self._ask_json(parts, system)
        return {
            "transcript": _s(data.get("transcript")) or (text or ""),
            "reply_de": _s(data.get("reply_de")),
            "reply_ru": _s(data.get("reply_ru")),
            "correction_de": _s(data.get("correction_de")),
            "correction_ru": _s(data.get("correction_ru")),
            "hint_de": _s(data.get("hint_de")),
            "hint_ru": _s(data.get("hint_ru")),
            "done": bool(data.get("done")),
            "summary_ru": _s(data.get("summary_ru")),
        }

    async def dialog(self, lesson: dict) -> list[dict]:
        words = ", ".join(word["de"] for word in lesson["vocab"])
        prompt = (
            f"Уровень: {lesson['level']}\n"
            f"Тема урока: {lesson['title_de']} — {lesson['title_ru']}\n"
            f"Правило: {lesson['grammar_ru']}\n"
            f"Слова: {words}"
        )
        data = await self._ask_json([{"text": prompt}], DIALOG_SYSTEM)
        lines = []
        for item in data.get("lines") or []:
            if not isinstance(item, dict):
                continue
            who = "A" if _s(item.get("who")).upper() == "A" else "B"
            de, ru = _s(item.get("de")), _s(item.get("ru"))
            if de:
                lines.append({"who": who, "de": de[:300], "ru": ru[:300]})
        if len(lines) < 2:
            raise GeminiError("диалог получился пустым")
        return lines[:8]

    async def judge_repeat(self, target_de: str, audio: bytes) -> dict:
        parts = _audio_parts(audio)
        parts.append({"text": f"Фраза, которую ученик должен был повторить: {target_de}"})
        data = await self._ask_json(parts, JUDGE_SYSTEM)
        verdict = _s(data.get("verdict")).lower()
        if verdict not in ("ok", "close", "retry"):
            verdict = "retry"
        return {
            "transcript": _s(data.get("transcript")),
            "verdict": verdict,
            "feedback_ru": _s(data.get("feedback_ru")),
            "focus_de": _s(data.get("focus_de")),
        }

    async def phrase(self, level: str, query: str) -> dict:
        prompt = f"Уровень ученика: {level}\nЧто ученик хочет сказать: {query}"
        data = await self._ask_json([{"text": prompt}], PHRASE_SYSTEM)
        de = _s(data.get("de"))
        if not de:
            raise GeminiError("пустая фраза")
        return {"de": de[:300], "ru": _s(data.get("ru"))[:300] or query[:300], "note_ru": _s(data.get("note_ru"))[:300]}

    async def talk(
        self,
        name: str,
        history: list[dict],
        text: str | None,
        audio: bytes | None,
        context: str = "",
    ) -> dict:
        lines = [f"Имя ученика: {name}"]
        if context:
            lines.append(context)
        lines.append("Последние реплики:")
        if history:
            for turn in history:
                speaker = "Ученик" if turn["role"] == "user" else "Преподаватель"
                lines.append(f"{speaker}: {turn['content']}")
        else:
            lines.append("диалога пока нет")
        if text:
            lines.append("Новая реплика текстом: " + text)
        else:
            lines.append("Новая реплика пришла голосовым сообщением. Сначала расшифруй её в transcript.")
        prompt = "\n".join(lines)
        parts: list[dict] = []
        if audio:
            parts.append(
                {
                    "inline_data": {
                        "mime_type": "audio/ogg",
                        "data": base64.b64encode(audio).decode("ascii"),
                    }
                }
            )
        parts.append({"text": prompt})
        try:
            raw = await self._request(parts, TALK_SYSTEM, as_json=True)
        except GeminiError:
            raw = await self._request(parts, TALK_SYSTEM, as_json=False)
        try:
            data = parse_json_object(raw)
        except (json.JSONDecodeError, GeminiError) as exc:
            raise GeminiError("не удалось разобрать ответ") from exc
        return {
            "transcript": str(data.get("transcript") or text or "").strip(),
            "reply_de": str(data.get("reply_de") or "").strip(),
            "reply_ru": str(data.get("reply_ru") or "").strip(),
            "correction_de": str(data.get("correction_de") or "").strip(),
            "correction_ru": str(data.get("correction_ru") or "").strip(),
            "model_de": str(data.get("model_de") or "").strip(),
            "model_ru": str(data.get("model_ru") or "").strip(),
        }

    async def scold(self, name: str, tone: str, missed: int, text: str | None, audio: bytes | None) -> dict:
        tone_label = {"mild": "мягко", "strict": "строго", "harsh": "зло"}.get(tone, "зло")
        lines = [
            f"Имя ученика: {name}",
            f"Тон: {tone_label}",
            f"Дней без урока: {missed}",
        ]
        if text:
            lines.append("Ответ ученика: " + text)
        else:
            lines.append("Ученик ответил голосовым. Сначала пойми, что он сказал, и отчитай за прогул.")
        parts: list[dict] = []
        if audio:
            parts.append(
                {
                    "inline_data": {
                        "mime_type": "audio/ogg",
                        "data": base64.b64encode(audio).decode("ascii"),
                    }
                }
            )
        parts.append({"text": "\n".join(lines)})
        try:
            raw = await self._request(parts, SCOLD_SYSTEM, as_json=True)
        except GeminiError:
            raw = await self._request(parts, SCOLD_SYSTEM, as_json=False)
        try:
            data = parse_json_object(raw)
        except (json.JSONDecodeError, GeminiError) as exc:
            raise GeminiError("не удалось разобрать ответ") from exc
        return {
            "reply_de": str(data.get("reply_de") or "").strip()[:450],
            "reply_ru": str(data.get("reply_ru") or "").strip()[:450],
        }

    async def explain(self, prompt: str, chosen: str, correct: str, why_ru: str) -> str:
        system = (
            "Ты внимательная преподавательница немецкого. Ученик нажал «Можно проще?»: "
            "объясни ответ другими словами, а не повторяй исходную подсказку. "
            "Обращайся на «вы». Сначала покажи правильную фразу и её смысл. "
            "Затем по-русски объясни, как выбрать нужную форму или порядок слов, "
            "и почему выбранный учеником вариант здесь не подходит. "
            "Разбери одну трудность и дай один короткий немецкий пример с переводом. "
            "Термины поясняй обычными словами. Достаточно 4–6 предложений, "
            "но не жертвуй ясностью ради краткости. Без канцелярита и markdown."
        )
        question = (
            f"Вопрос: {prompt}\n"
            f"Ученик выбрал: {chosen}\n"
            f"Верно: {correct}\n"
            f"Подсказка: {why_ru}"
        )
        return (await self._request([{"text": question}], system, as_json=False)).strip()
