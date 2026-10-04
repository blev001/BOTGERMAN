from __future__ import annotations

import base64
import json
import logging

import httpx

from app.config import Settings

log = logging.getLogger(__name__)

TALK_SYSTEM = """
Ты преподаватель немецкого на уровне A1 для человека, который переезжает в Германию.
Ученик может говорить по-немецки, по-русски или смешивать языки.
Отвечай только JSON-объектом без markdown:
{
  "transcript": "что сказал ученик, на языке оригинала",
  "reply_de": "1-2 короткие фразы A1, которые нужно произнести вслух",
  "reply_ru": "перевод reply_de на русский",
  "correction_de": "исправленная немецкая фраза ученика или пустая строка",
  "correction_ru": "одно короткое пояснение ошибки по-русски или пустая строка",
  "model_de": "короткая фраза A1, которую ученику полезно повторить"
}
Правила:
- Грамматика A1: настоящее время, sein, haben, модальные глаголы, Akkusativ, отделяемые приставки, Perfekt только если ученик сам его использует.
- В быту обращайся на du. В Bürgeramt, у врача и с арендодателем используй Sie.
- Если ученик говорит по-русски, ответь смыслом простым немецким и дай фразу, которую можно повторить.
- reply_de и model_de без списков, без markdown и без эмодзи: это текст для озвучки.
- Говори как человек рядом, не как учебник и не как объявление. Короткие фразы.
- reply_ru — живой русский, как пересказ другу. correction_ru — одно замечание, без лекции. Если ошибки нет, оставь пустым.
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

    async def talk(self, name: str, history: list[dict], text: str | None, audio: bytes | None) -> dict:
        lines = [f"Имя ученика: {name}", "Последние реплики:"]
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
            "Объясни ошибку ученику A1 очень просто. "
            "Сначала одно короткое немецкое предложение, затем одно русское. "
            "Без markdown и без списков."
        )
        question = (
            f"Вопрос: {prompt}\n"
            f"Ученик выбрал: {chosen}\n"
            f"Верно: {correct}\n"
            f"Подсказка: {why_ru}"
        )
        return (await self._request([{"text": question}], system, as_json=False)).strip()
