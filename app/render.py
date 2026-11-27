from __future__ import annotations

from datetime import date

from app.course import BY_ID, TOTAL, lesson_number
from app.progress import freeze_back_on, freeze_ready, streak_state, visible_streak
from app.translit import de_block, tr_line, with_tr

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
BTN_LESSONS = "Уроки"
BTN_SCENES = "Сценки"
BTN_PHRASES = "Разговорник"
BTN_SETTINGS = "Настройки"

MENU_ALL = {
    BTN_TODAY,
    BTN_REVIEW,
    BTN_TALK,
    BTN_STOP,
    BTN_PROGRESS,
    BTN_REMIND,
    BTN_SCOLD,
    BTN_LESSONS,
    BTN_SCENES,
    BTN_PHRASES,
    BTN_SETTINGS,
}

SCOLD_TONES = ("mild", "strict", "harsh")
SCOLD_TONE_RU = {"mild": "мягко", "strict": "строго", "harsh": "зло"}

MISSING_KEY = (
    "Чтобы я отвечала голосом, нужен ключ Gemini. Это не тот же вход, что в приложении.\n\n"
    "Зайдите на https://aistudio.google.com/apikey, создайте ключ и вставьте его в файл .env, "
    "в строку GEMINI_API_KEY. Потом перезапустите бота.\n\n"
    "Уроки, тесты, напоминания и озвучка слов уже работают — ключ для них не нужен."
)


def lesson_text(lesson: dict, *, details: bool = False) -> str:
    number = lesson_number(lesson["id"])
    if lesson.get("parent_id"):
        setting, opening, _ = lesson["encounter"]
        return (
            f"{lesson['level']} · неделя {lesson['week']} · {lesson['title_ru']}\n\n"
            f"{setting}\n— {with_tr(opening)}\n\n"
            f"Ваша задача: {lesson['examples'][1]['ru']}"
        )
    lines = [
        f"{lesson['level']} · неделя {lesson['week']} · полный разбор темы",
        f"{with_tr(lesson['title_de'])} — {lesson['title_ru']}",
        "",
        "Давайте разберёмся на примерах.",
        lesson["grammar_ru"],
        "",
        "Посмотрите, как это устроено в немецкой фразе:",
        lesson["grammar_de"],
        tr_line(lesson["grammar_de"]),
        "",
        "Слова, которые пригодятся:",
    ]
    for word in lesson["vocab"]:
        lines.append(f"• {with_tr(word['de'])} — {word['ru']}")
    lines.append("")
    lines.append("Теперь прочитайте фразы и попробуйте произнести их вслух:")
    for example in lesson["examples"]:
        lines.append(f"• {example['de']}")
        lines.append(f"  {tr_line(example['de'])}")
        lines.append(f"  {example['ru']}")
    if lesson.get("tip_ru"):
        lines.append("")
        lines.append(lesson["tip_ru"])
    if not details:
        lines.extend(["", "Когда будете готовы, нажмите «Проверить себя». После каждого ответа я объясню, почему подходит именно этот вариант."])
    return "\n".join(lines)


def question_text(index: int, total: int, prompt: str) -> str:
    return f"Задание {index} из {total}\n\n{prompt}"


def result_text(correct: bool, question: dict) -> str:
    if correct:
        return f"Да, вы выбрали верно. Вот почему:\n{question['why_ru']}\n\n{de_block(question['why_de'])}"
    chosen_ok = question["options"][question["answer"]]
    return (
        "Здесь нужен другой вариант. Давайте посмотрим почему.\n"
        f"Подойдёт: {with_tr(chosen_ok)}\n\n"
        f"{question['why_ru']}\n\n"
        f"{de_block(question['why_de'])}"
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


ru_count = _ru_count


def _freeze_line(user: dict, today: date) -> str:
    used = user.get("freeze_used_on")
    if freeze_ready(used, today):
        return "Один пропуск в неделю серию не собьёт — он ещё не использован."
    back = freeze_back_on(used)
    when = back.strftime("%d.%m") if back else "скоро"
    return f"Пропуск на этой неделе уже был. Следующий такой день — {when}."


def progress_text(
    user: dict,
    done: int,
    correct: int,
    attempts: int,
    review_count: int,
    today: date,
    due: int = 0,
    exams: int = 0,
    weak: list[tuple[str, int]] | None = None,
) -> str:
    streak = visible_streak(user["streak"], user["last_study_on"], today, user.get("freeze_used_on"))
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
        streak_line = "Начнём с одного занятия: пройдите урок или тест, и появится первый день серии."
    elif streak == 1:
        streak_line = "Сегодня первый день подряд."
    else:
        streak_line = f"Уже {_ru_count(streak, 'день', 'дня', 'дней')} подряд."
    if review_count == 0:
        review_line = "Пока карточек для повторения нет. Они появятся по мере занятий."
    else:
        review_line = (
            "В повторе " + _ru_count(review_count, "карточка", "карточки", "карточек")
            + f", на сегодня {due}."
        )
    if user["reminder_time"]:
        zone = TZ_LABELS.get(user["timezone"], user["timezone"])
        reminder = f"напишу в {user['reminder_time']}, время {zone}"
    else:
        reminder = "пока не стоит"
    level = user.get("level") or "A1"
    lines = [
        f"{user['name']}, вот как идут дела.",
        "",
        f"Уровень {level}: уроков позади {done} из {TOTAL}, зачётов {exams} из 12.",
        streak_line,
        _freeze_line(user, today),
        f"Ответы: {accuracy}.",
        review_line,
    ]
    if weak:
        lines.append("")
        lines.append("Этим темам стоит уделить ещё немного внимания:")
        for title, percent in weak:
            lines.append(f"• {title} — {percent}% верных")
    lines.extend(
        [
            "",
            f"Напоминание: {reminder}.",
            f"Ругань: {_scold_status(user)}.",
            "",
            "На каждом уровне 12 недель. В каждой неделе шесть коротких уроков, сценка и зачёт.",
        ]
    )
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
        lines.append(de_block(data["reply_de"]))
    if data.get("reply_ru"):
        lines.append(data["reply_ru"])
    if data.get("correction_de"):
        lines.append("")
        lines.append("Точнее будет: " + de_block(data["correction_de"]))
    if data.get("correction_ru"):
        lines.append(data["correction_ru"])
    if data.get("model_de"):
        lines.append("")
        lines.append("Полезно сказать вслух: " + de_block(data["model_de"]))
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


def step_line(step: tuple[str, str | int] | None, level: str) -> str:
    if step is None:
        return f"Уровень {level} пройден целиком."
    if step[0] == "exam":
        return f"Дальше зачёт недели {step[1]}."
    lesson = BY_ID[str(step[1])]
    return f"Дальше урок {lesson_number(lesson['id'])}: {lesson['title_de']} — {lesson['title_ru']}."


def reminder_body(
    name: str,
    step: tuple[str, str | int] | None,
    level: str = "A1",
    due: int = 0,
    streak: tuple[int, str] | None = None,
    phrase: tuple[str, str, str] | None = None,
) -> str:
    lines = [f"{name}, давайте немного позанимаемся немецким.", step_line(step, level)]
    if due:
        lines.append("На повтор сегодня " + _ru_count(due, "карточка", "карточки", "карточек") + ".")
    if streak:
        count, state = streak
        if state == "open":
            lines.append(f"Серия {_ru_count(count, 'день', 'дня', 'дней')} — сегодня её можно продлить.")
        elif state == "frozen":
            lines.append(
                f"Вчера был пропуск, но серию из {_ru_count(count, 'день', 'дня', 'дней')} я пока держу. "
                "Позанимайтесь сегодня — и она продолжится."
            )
        elif state == "broken":
            lines.append("После перерыва можно начать с небольшого повторения. А сегодняшнее занятие начнёт новую серию.")
    if phrase:
        goal, de, ru = phrase
        lines.extend(["", f"Фраза дня ({goal}):", de_block(de), ru])
    return "\n".join(lines)


def streak_for_reminder(user: dict, today: date) -> tuple[int, str]:
    state = streak_state(user["streak"], user["last_study_on"], today, user.get("freeze_used_on"))
    return int(user["streak"] or 0), state


def weekly_summary_text(
    name: str,
    lessons: list[str],
    correct: int,
    attempts: int,
    mistakes: list[str],
    due: int,
    step: tuple[str, str | int] | None,
    level: str,
) -> str:
    lines = [f"{name}, давайте посмотрим, что получилось за эту неделю."]
    if lessons:
        titles = ", ".join(BY_ID[lid]["title_de"] for lid in lessons if lid in BY_ID)
        lines.append(f"Новых уроков {len(lessons)}: {titles}.")
    else:
        lines.append("Новых уроков на этой неделе не было.")
    if attempts:
        lines.append(f"Ответов {attempts}, верных {round(100 * correct / attempts)}%.")
    if mistakes:
        lines.append("")
        lines.append("Чаще всего ошибались здесь:")
        lines.extend(f"• {item}" for item in mistakes)
    lines.append("")
    if due:
        lines.append("На повтор осталось " + _ru_count(due, "карточка", "карточки", "карточек") + ".")
    lines.append(step_line(step, level))
    return "\n".join(lines)


def week_text(level: str, week: int, rows: list[tuple[dict, str]], exam: str) -> str:
    lines = [f"{level} · неделя {week}", ""]
    for lesson, status in rows:
        lines.append(f"{lesson_number(lesson['id'])}. {lesson['title_de']} — {lesson['title_ru']}")
        lines.append(f"   {status}")
    lines.extend(["", f"Зачёт недели: {exam}"])
    return "\n".join(lines)


def settings_text(user: dict, goals: list[str]) -> str:
    from app.scenes import GOALS

    zone = TZ_LABELS.get(user["timezone"], user["timezone"])
    picked = ", ".join(GOALS[key] for key in goals) if goals else "не выбраны"
    return (
        f"{user['name']}, вот что сейчас настроено.\n\n"
        f"Имя — {user['name']}\n"
        f"Уровень — {user.get('level') or 'A1'}\n"
        f"Зачем немецкий — {picked}\n"
        f"Часы — {zone}\n\n"
        "Уровень можно сменить когда угодно: прогресс на каждом хранится отдельно. "
        "Если начало уже знакомо, выберите «Начать с недели»."
    )


def typed_result(verdict: str, card: dict, given: str) -> str:
    if card.get("spoken"):
        answer = de_block(card["de"])
        if verdict == "ok":
            return f"Да, верно.\n{answer}"
        return f"Ваша фраза: {given[:300]}\nМодель из урока: {answer}\n{card['rule']}"
    answer = de_block(card["de"])
    tail = card.get("ru") or ""
    if verdict == "ok":
        return f"Да, вы написали верно.\n{answer}\n{tail}".strip()
    if verdict == "close":
        return f"Слово узнала, ответ засчитываю. Обратите внимание на написание:\n{answer}\n{tail}".strip()
    if verdict == "article":
        return f"Само слово вы вспомнили. Здесь нужен ещё артикль — запомним их вместе:\n{answer}\n{tail}".strip()
    return f"Давайте сравним ваш ответ с нужной фразой.\nУ вас: {given}\nНужный вариант: {answer}\n{tail}".strip()


def idk_result(card: dict) -> str:
    if card["kind"] == "choice":
        answer = with_tr(card["options"][card["answer"]])
        extra = f"{de_block(card['why_de'])}\n{card['why_ru']}"
    else:
        answer = de_block(card["de"])
        extra = card.get("ru") or ""
    return f"Пока можно подсмотреть и запомнить.\nНужный вариант: {answer}\n{extra}\nЗавтра я спрошу ещё раз, чтобы помочь закрепить.".strip()


def order_text(index: int, total: int, card: dict, picked: list[int]) -> str:
    built = " ".join(card["shuffled"][i] for i in picked) or "…"
    return f"Задание {index} из {total}\n\n{card['prompt']}\n\nВаша фраза: {built}"


def order_result(correct: bool, card: dict, picked: list[int]) -> str:
    built = " ".join(card["shuffled"][i] for i in picked)
    if correct:
        return f"Да, слова стоят на своих местах. Прочитайте фразу целиком:\n{de_block(card['de'])}\n{card['ru']}"
    return f"Давайте сверим порядок слов.\nУ вас получилось: {built}\nНужный порядок: {de_block(card['de'])}\n{card['ru']}"


def scold_settings_text(user: dict) -> str:
    enabled = "включена" if user.get("scold_enabled") else "выключена"
    days = int(user.get("scold_after_days") or 1)
    day_label = _ru_count(days, "день", "дня", "дней")
    when = user.get("scold_time") or "время ещё не выбрано"
    tone = SCOLD_TONE_RU.get(user.get("scold_tone") or "", "зло")
    zone = TZ_LABELS.get(user["timezone"], user["timezone"])
    return (
        f"Ругань сейчас {enabled}.\n\n"
        "Если забросите урок, пришлю голосовое: сначала по-немецки, потом то же самое по-русски. "
        "Можно ответить текстом или голосом — я отвечу так же.\n\n"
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

_MARMALADE_SCOLD = {
    "1": (
        "Verdammt, {name}, du Stinkstiefel! Den Deutschunterricht geschwänzt? "
        "Mach die Lektion sofort auf, sonst kassiere ich alle deine Fruchtgummis ein. Jedes einzelne!",
        "Чёрт, {name}, вонючка! Прогуляла немецкий? Открывай урок немедленно, "
        "иначе я отберу весь твой мармелад. До последней мармеладки!",
    ),
    "many": (
        "{name}, du Stinkstiefel! Schon {n} Tage ohne Deutsch? Schluss mit den Ausreden! "
        "Ab zur Lektion, sonst beschlagnahme ich deinen ganzen Fruchtgummi-Vorrat!",
        "{name}, вонючка! Уже {n} {days_ru} без немецкого? Хватит отговорок! "
        "Бегом на урок, иначе конфискую весь твой запас мармелада!",
    ),
}

_MARMALADE_COMEBACKS = (
    (
        "Du Stinkstiefel, die Fruchtgummis retten sich nicht von allein! "
        "Mach die Lektion auf, sonst kassiere ich sie alle ein!",
        "Вонючка, мармеладки сами себя не спасут! Открывай урок, иначе отберу их все!",
    ),
    (
        "Schluss mit den Ausreden, du Stinkstiefel! Sofort zum Deutschunterricht, "
        "sonst wandern alle deine Fruchtgummis in meine Schublade!",
        "Хватит отговорок, вонючка! Немедленно на немецкий, иначе весь твой мармелад окажется в моём ящике!",
    ),
)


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


def scold_pack(name: str, days: int, tone: str, lesson_id: str | None, *, marmalade: bool = False) -> dict[str, str]:
    if marmalade:
        german, russian = _MARMALADE_SCOLD["1" if days <= 1 else "many"]
    else:
        german, russian = _SCOLD_LINES[scold_tone(tone)][_scold_band(days)]
    german = german.format(name=name, n=days)
    russian = russian.format(name=name, n=days, days_ru=ru_count(days, "день", "дня", "дней"))
    lines = [de_block(german), "", russian]
    if lesson_id and lesson_id in BY_ID:
        lesson = BY_ID[lesson_id]
        lines.extend(["", f"Дальше по курсу: {lesson['title_de']} — {lesson['title_ru']}"])
    else:
        lines.extend(["", "Новых уроков нет. Можно открыть повтор."])
    lines.extend(["", "Можете ответить на голосовое — текстом или голосом. Отвечу и по-немецки, и по-русски."])
    return {"de": german, "ru": russian, "text": "\n".join(lines)}


def scold_comeback(tone: str, salt: int = 0, *, marmalade: bool = False) -> tuple[str, str]:
    pool = _MARMALADE_COMEBACKS if marmalade else _SCOLD_COMEBACKS[scold_tone(tone)]
    return pool[salt % len(pool)]


def scold_reply_text(german: str, russian: str) -> str:
    return f"{de_block(german)}\n\n{russian}\n\nМожно ответить ещё раз. Или всё-таки откройте урок."
