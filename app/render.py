from __future__ import annotations

from datetime import date

from app.course import BY_ID, TOTAL, lesson_number
from app.progress import visible_streak

TZ_LABELS = {
    "Europe/Moscow": "Москва",
    "Europe/Berlin": "Берлин",
}

BTN_TODAY = "Сегодня"
BTN_REVIEW = "Повторение"
BTN_TALK = "Поговорить"
BTN_STOP = "Закончить разговор"
BTN_PROGRESS = "Прогресс"
BTN_REMIND = "Напоминание"

MISSING_KEY = (
    "Голосовой разговор идёт через Gemini API. Нужен ключ, это отдельная вещь от чата в приложении Gemini.\n\n"
    "1. Откройте https://aistudio.google.com/apikey\n"
    "2. Создайте ключ\n"
    "3. Впишите его в файл .env в строку GEMINI_API_KEY\n"
    "4. Перезапустите бота\n\n"
    "Уроки, тесты, напоминания и озвучка слов уже работают без ключа."
)


def lesson_text(lesson: dict) -> str:
    number = lesson_number(lesson["id"])
    lines = [
        f"Неделя {lesson['week']} · урок {number} из {TOTAL}",
        f"{lesson['title_de']} — {lesson['title_ru']}",
        "",
        "Правило",
        lesson["grammar_de"],
        lesson["grammar_ru"],
        "",
        "Слова",
    ]
    for word in lesson["vocab"]:
        lines.append(f"• {word['de']} — {word['ru']}")
    lines.append("")
    lines.append("Примеры")
    for example in lesson["examples"]:
        lines.append(f"• {example['de']}")
        lines.append(f"  {example['ru']}")
    if lesson.get("tip_ru"):
        lines.append("")
        lines.append(lesson["tip_ru"])
    return "\n".join(lines)


def question_text(index: int, total: int, prompt: str) -> str:
    return f"Вопрос {index} из {total}\n\n{prompt}"


def result_text(correct: bool, question: dict) -> str:
    if correct:
        return f"Верно.\n{question['why_de']}\n{question['why_ru']}"
    chosen_ok = question["options"][question["answer"]]
    return (
        "Пока нет.\n"
        f"Верно: {chosen_ok}\n"
        f"{question['why_de']}\n"
        f"{question['why_ru']}"
    )


def progress_text(user: dict, done: int, correct: int, attempts: int, review_count: int, today: date) -> str:
    streak = visible_streak(user["streak"], user["last_study_on"], today)
    if attempts:
        percent = round(100 * correct / attempts)
        accuracy = f"{percent}% по {attempts} ответам"
    else:
        accuracy = "тестов пока нет"
    if user["reminder_time"]:
        zone = TZ_LABELS.get(user["timezone"], user["timezone"])
        reminder = f"{user['reminder_time']} ({zone})"
    else:
        reminder = "выключено"
    lines = [
        user["name"],
        "",
        f"Уроки: {done} из {TOTAL}",
        f"Серия: {streak}",
        f"Точность: {accuracy}",
        f"В повторе: {review_count}",
        f"Напоминание: {reminder}",
        "",
        "Курс рассчитан на 12 недель: около 3 новых уроков в неделю плюс повтор ошибок.",
    ]
    return "\n".join(lines)


def talk_text(data: dict) -> str:
    lines = []
    if data.get("transcript"):
        lines.append("Вы сказали: " + data["transcript"])
        lines.append("")
    if data.get("reply_de"):
        lines.append(data["reply_de"])
    if data.get("reply_ru"):
        lines.append(data["reply_ru"])
    if data.get("correction_de"):
        lines.append("")
        lines.append("Лучше так: " + data["correction_de"])
    if data.get("correction_ru"):
        lines.append(data["correction_ru"])
    if data.get("model_de"):
        lines.append("")
        lines.append("Повторите: " + data["model_de"])
    return "\n".join(lines).strip()


def spoken_reply(data: dict) -> str:
    parts: list[str] = []
    reply = data.get("reply_de") or ""
    correction = data.get("correction_de") or ""
    model = data.get("model_de") or ""
    if reply:
        parts.append(reply)
    if correction and correction not in reply:
        parts.append("Besser: " + correction)
    if model and model not in reply and model != correction:
        parts.append(model)
    return " ".join(parts).strip()


def reminder_body(name: str, lesson_id: str | None) -> str:
    if lesson_id is None:
        return f"{name}, курс пройден. Можно открыть повторение или поговорить голосом."
    lesson = BY_ID[lesson_id]
    return f"{name}, время урока.\n{lesson['title_de']} — {lesson['title_ru']}"
