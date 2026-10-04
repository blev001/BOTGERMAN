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
BTN_SCOLD = "Ругань"

SCOLD_TONES = ("mild", "strict", "harsh")
SCOLD_TONE_RU = {"mild": "мягко", "strict": "строго", "harsh": "зло"}

MISSING_KEY = (
    "Чтобы я отвечала голосом, нужен ключ Gemini. Это не тот же вход, что в приложении.\n\n"
    "Зайдите на https://aistudio.google.com/apikey, создайте ключ и вставьте его в файл .env, "
    "в строку GEMINI_API_KEY. Потом перезапустите бота.\n\n"
    "Уроки, тесты, напоминания и озвучка слов уже работают — ключ для них не нужен."
)


def lesson_text(lesson: dict) -> str:
    number = lesson_number(lesson["id"])
    lines = [
        f"Неделя {lesson['week']}, урок {number} из {TOTAL}",
        f"{lesson['title_de']} — {lesson['title_ru']}",
        "",
        "Сначала правило.",
        lesson["grammar_de"],
        lesson["grammar_ru"],
        "",
        "Слова, которые пригодятся:",
    ]
    for word in lesson["vocab"]:
        lines.append(f"• {word['de']} — {word['ru']}")
    lines.append("")
    lines.append("Как это звучит:")
    for example in lesson["examples"]:
        lines.append(f"• {example['de']}")
        lines.append(f"  {example['ru']}")
    if lesson.get("tip_ru"):
        lines.append("")
        lines.append(lesson["tip_ru"])
    return "\n".join(lines)


def question_text(index: int, total: int, prompt: str) -> str:
    return f"{index} из {total}\n\n{prompt}"


def result_text(correct: bool, question: dict) -> str:
    if correct:
        return f"Да, так и есть.\n{question['why_de']}\n{question['why_ru']}"
    chosen_ok = question["options"][question["answer"]]
    return (
        "Не то.\n"
        f"Правильно будет: {chosen_ok}\n"
        f"{question['why_de']}\n"
        f"{question['why_ru']}"
    )


def _ru_count(n: int, one: str, few: str, many: str) -> str:
    n10 = n % 10
    n100 = n % 100
    if n10 == 1 and n100 != 11:
        word = one
    elif n10 in (2, 3, 4) and n100 not in (12, 13, 14):
        word = few
    else:
        word = many
    return f"{n} {word}"


def progress_text(user: dict, done: int, correct: int, attempts: int, review_count: int, today: date) -> str:
    streak = visible_streak(user["streak"], user["last_study_on"], today)
    if attempts:
        percent = round(100 * correct / attempts)
        if attempts % 10 == 1 and attempts % 100 != 11:
            answered = f"{attempts} ответа"
        else:
            answered = f"{attempts} ответов"
        accuracy = f"{percent}% верных из {answered}"
    else:
        accuracy = "тестов ещё не было"
    if streak == 0:
        streak_line = "Подряд пока ни дня. Серия начнётся, как пройдёте урок или тест."
    elif streak == 1:
        streak_line = "Сегодня первый день подряд."
    else:
        streak_line = f"Уже {_ru_count(streak, 'день', 'дня', 'дней')} подряд."
    if review_count == 0:
        review_line = "Повторять пока нечего."
    else:
        review_line = "На повтор осталось " + _ru_count(review_count, "вопрос", "вопроса", "вопросов") + "."
    if user["reminder_time"]:
        zone = TZ_LABELS.get(user["timezone"], user["timezone"])
        reminder = f"напишу в {user['reminder_time']}, время {zone}"
    else:
        reminder = "пока не стоит"
    lines = [
        f"{user['name']}, вот как идут дела.",
        "",
        f"Уроков позади: {done} из {TOTAL}.",
        streak_line,
        f"Ответы: {accuracy}.",
        review_line,
        f"Напоминание: {reminder}.",
        f"Ругань: {_scold_status(user)}.",
        "",
        "На курс 12 недель: примерно три новых урока в неделю и повтор того, где ошибались.",
    ]
    return "\n".join(lines)


def _scold_status(user: dict) -> str:
    if not user.get("scold_enabled"):
        return "выключена"
    tone = SCOLD_TONE_RU.get(user.get("scold_tone") or "", "зло")
    days = int(user.get("scold_after_days") or 1)
    when = user.get("scold_time") or "время не выбрано"
    gap = _ru_count(days, "день", "дня", "дней")
    return f"{tone}, если {gap} без урока, в {when}"


def talk_text(data: dict) -> str:
    lines = []
    if data.get("transcript"):
        lines.append("Слышу: " + data["transcript"])
        lines.append("")
    if data.get("reply_de"):
        lines.append(data["reply_de"])
    if data.get("reply_ru"):
        lines.append(data["reply_ru"])
    if data.get("correction_de"):
        lines.append("")
        lines.append("Точнее будет: " + data["correction_de"])
    if data.get("correction_ru"):
        lines.append(data["correction_ru"])
    if data.get("model_de"):
        lines.append("")
        lines.append("Полезно сказать вслух: " + data["model_de"])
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
        return f"{name}, курс уже позади. Можно повторить старое или просто поговорить."
    lesson = BY_ID[lesson_id]
    return f"{name}, есть время на урок.\n{lesson['title_de']} — {lesson['title_ru']}"


def scold_settings_text(user: dict) -> str:
    enabled = "включена" if user.get("scold_enabled") else "выключена"
    days = int(user.get("scold_after_days") or 1)
    day_label = _ru_count(days, "день", "дня", "дней")
    when = user.get("scold_time") or "время ещё не выбрано"
    tone = SCOLD_TONE_RU.get(user.get("scold_tone") or "", "зло")
    zone = TZ_LABELS.get(user["timezone"], user["timezone"])
    return (
        f"Ругань сейчас {enabled}.\n\n"
        "Если забросите урок, пришлю два голосовых: сначала по-немецки, потом то же самое по-русски. "
        "Можно ответить текстом или голосом — я отвечу снова двумя голосами.\n\n"
        f"Жду {day_label} без урока.\n"
        f"Пишу в {when}.\n"
        f"Тон: {tone}.\n"
        f"Часы: {zone}.\n\n"
        "Один раз в день, пока бот запущен. Часовой пояс меняется в «Напоминание»."
    )


_SCOLD_LINES = {
    "mild": {
        "1": (
            "{name}, du warst heute nicht im Unterricht. Das ist schade. Komm bitte noch heute.",
            "{name}, сегодня тебя не было на уроке. Жаль. Зайди, пожалуйста, сегодня.",
        ),
        "2": (
            "{name}, schon zwei Tage ohne Deutsch. Das wird zu lang. Öffne den Unterricht.",
            "{name}, уже два дня без немецкого. Это слишком долго. Открой урок.",
        ),
        "few": (
            "{name}, schon {n} Tage keine Lektion. Ich warte. Komm zurück, bitte.",
            "{name}, уже {n} дней без урока. Я жду. Вернись, пожалуйста.",
        ),
        "long": (
            "{name}, {n} Tage ohne Unterricht. Bitte fang wieder an. Es ist noch nicht zu spät.",
            "{name}, {n} дней без урока. Начни снова, пожалуйста. Ещё не поздно.",
        ),
    },
    "strict": {
        "1": (
            "{name}, wo bist du? Heute kein Unterricht, das geht nicht. Sofort herkommen!",
            "{name}, где ты? Сегодня без урока, так нельзя. Сейчас же сюда!",
        ),
        "2": (
            "{name}, zwei Tage Faulheit! Setz dich hin und lern Deutsch. Keine Ausreden.",
            "{name}, два дня лени! Сядь и учи немецкий. Без оправданий.",
        ),
        "few": (
            "{name}, {n} Tage ohne Unterricht. Das ist eine Frechheit. Aufmachen, jetzt!",
            "{name}, {n} дней без урока. Это наглость. Открывай, сейчас!",
        ),
        "long": (
            "{name}, {n} Tage Pause. Genug! Deutsch lernt sich nicht von allein. Zum Unterricht.",
            "{name}, {n} дней перерыва. Хватит! Немецкий сам не выучится. На урок.",
        ),
    },
    "harsh": {
        "1": (
            "Verdammt, {name}! Kein Unterricht heute? Du bist faul. Schäme dich und öffne die Lektion, sofort!",
            "Чёрт, {name}! Сегодня без урока? Ты лентяй. Стыдись и открывай урок, немедленно!",
        ),
        "2": (
            "{name}, zwei Tage nichts, zum Teufel! Schluss mit der Faulheit. Beweg dich und lern Deutsch!",
            "{name}, два дня пусто, чёрт возьми! Хватит лениться. Шевелись и учи немецкий!",
        ),
        "few": (
            "{name}, {n} Tage? Das ist Mist und pure Faulheit! Hinsetzen und Deutsch lernen. Jetzt!",
            "{name}, {n} дней? Это дрянь и чистая лень! Сел и учишь немецкий. Сейчас!",
        ),
        "long": (
            "{name}, {n} Tage ohne ein Wort Deutsch. Eine Schande! Genug Ausreden. Sofort zum Unterricht, verdammt!",
            "{name}, {n} дней без единого слова по-немецки. Позор! Хватит оправданий. Немедленно на урок, чёрт!",
        ),
    },
}

_SCOLD_COMEBACKS = {
    "mild": (
        (
            "Ich höre dich. Trotzdem wartet der Unterricht heute. Öffne ihn bitte.",
            "Я тебя слышу. И всё же урок ждёт сегодня. Открой его, пожалуйста.",
        ),
        (
            "Die Erklärung ist angekommen. Der Unterricht ist trotzdem noch zu. Mach ihn jetzt.",
            "Объяснение дошло. Урок всё равно ещё закрыт. Сделай его сейчас.",
        ),
    ),
    "strict": (
        (
            "Ausreden zählen nicht. Du hast den Unterricht verpasst. Mach ihn jetzt.",
            "Оправдания не считаются. Ты пропустил урок. Сделай его сейчас.",
        ),
        (
            "Ich will das nicht hören. Setz dich hin. Die Lektion macht sich nicht allein.",
            "Я это слышать не хочу. Сядь. Урок сам себя не сделает.",
        ),
    ),
    "harsh": (
        (
            "Verdammt, ich will keine Geschichte hören. Faul bleibt faul, bis du die Lektion öffnest. Sofort!",
            "Чёрт, я не хочу слушать историю. Лентяй остаётся лентяем, пока не откроешь урок. Немедленно!",
        ),
        (
            "Schluss! Dein Mist interessiert mich nicht. Mund zu, Lektion auf, und zwar jetzt!",
            "Хватит! Твоя ерунда меня не интересует. Рот закрыл, урок открыл, и прямо сейчас!",
        ),
    ),
}


def scold_tone(value: str | None) -> str:
    if value in SCOLD_TONES:
        return value
    return "harsh"


def _scold_band(days: int) -> str:
    if days <= 1:
        return "1"
    if days == 2:
        return "2"
    if days < 7:
        return "few"
    return "long"


def scold_pack(name: str, days: int, tone: str, lesson_id: str | None) -> dict[str, str]:
    picked = scold_tone(tone)
    german, russian = _SCOLD_LINES[picked][_scold_band(days)]
    german = german.format(name=name, n=days)
    russian = russian.format(name=name, n=days)
    lines = [german, "", russian]
    if lesson_id and lesson_id in BY_ID:
        lesson = BY_ID[lesson_id]
        lines.extend(["", f"Дальше по курсу: {lesson['title_de']} — {lesson['title_ru']}"])
    else:
        lines.extend(["", "Новых уроков нет. Можно открыть повтор."])
    lines.extend(["", "Можете ответить на голосовое — текстом или голосом. Отвечу и по-немецки, и по-русски."])
    return {"de": german, "ru": russian, "text": "\n".join(lines)}


def scold_comeback(tone: str, salt: int = 0) -> tuple[str, str]:
    pool = _SCOLD_COMEBACKS[scold_tone(tone)]
    return pool[salt % len(pool)]


def scold_reply_text(german: str, russian: str) -> str:
    return f"{german}\n\n{russian}\n\nМожно ответить ещё раз. Или всё-таки откройте урок."
