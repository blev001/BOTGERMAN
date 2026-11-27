from __future__ import annotations

import random

from aiogram.types import InlineKeyboardButton, InlineKeyboardMarkup, KeyboardButton, ReplyKeyboardMarkup

from app.render import (
    BTN_LESSONS,
    BTN_PHRASES,
    BTN_PROGRESS,
    BTN_REMIND,
    BTN_REVIEW,
    BTN_SCENES,
    BTN_SCOLD,
    BTN_SETTINGS,
    BTN_STOP,
    BTN_TALK,
    BTN_TODAY,
)


def _button(text: str, data: str) -> InlineKeyboardButton:
    return InlineKeyboardButton(text=text, callback_data=data)


def main_keyboard(talk_active: bool) -> ReplyKeyboardMarkup:
    talk = BTN_STOP if talk_active else BTN_TALK
    return ReplyKeyboardMarkup(
        keyboard=[
            [KeyboardButton(text=BTN_TODAY), KeyboardButton(text=BTN_REVIEW)],
            [KeyboardButton(text=talk), KeyboardButton(text=BTN_SCENES)],
            [KeyboardButton(text=BTN_LESSONS), KeyboardButton(text=BTN_PROGRESS)],
            [KeyboardButton(text=BTN_PHRASES), KeyboardButton(text=BTN_SETTINGS)],
            [KeyboardButton(text=BTN_REMIND), KeyboardButton(text=BTN_SCOLD)],
        ],
        resize_keyboard=True,
    )


def lesson_keyboard(
    lesson_id: str, parent_id: str | None = None, *, details: bool = False, gemini: bool = False,
) -> InlineKeyboardMarkup:
    if parent_id:
        rows = [
            [_button("Попробовать самому", f"quiz:{lesson_id}")],
            [_button("Послушать примеры", f"audio:{lesson_id}"), _button("Разобрать тему подробнее", f"details:{parent_id}")],
        ]
        if gemini:
            rows.append([_button("Разобрать с Gemini", f"coach:{lesson_id}")])
        return InlineKeyboardMarkup(inline_keyboard=rows)
    rows = [
        [_button("Послушать слова", f"words:{lesson_id}"), _button("Диктант", f"dict:{lesson_id}")],
        [_button("Повторить за мной", f"sh:{lesson_id}:0"), _button("Послушать диалог", f"scene:{lesson_id}")],
    ]
    if not details:
        rows.insert(0, [_button("Проверить себя", f"quiz:{lesson_id}")])
    return InlineKeyboardMarkup(inline_keyboard=rows)


def words_keyboard(lesson: dict) -> InlineKeyboardMarkup:
    rows = []
    for index, word in enumerate(lesson["vocab"]):
        rows.append([_button(word["de"][:40], f"say:{lesson['id']}:v{index}:n")])
    for index, example in enumerate(lesson["examples"]):
        rows.append([_button(example["de"][:40], f"say:{lesson['id']}:e{index}:n")])
    return InlineKeyboardMarkup(inline_keyboard=rows)


def slower_keyboard(lesson_id: str, key: str) -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(inline_keyboard=[[_button("Медленнее", f"say:{lesson_id}:{key}:s")]])


def idk_keyboard(card_id: str, listen: bool = False, alternative: str = "", exam: bool = False) -> InlineKeyboardMarkup:
    if not exam and card_id.startswith(("play.", "alt.")):
        return InlineKeyboardMarkup(inline_keyboard=[
            [_button("Послушать", f"hear:{card_id}"), _button("Как сказать?", f"hint:{card_id}")],
            *([[_button(alternative, f"path:{card_id}")]] if alternative else []),
            [_button("Пока пропустить", f"qz:{card_id}:x")],
        ])
    row = [_button("Не знаю", f"qz:{card_id}:x")]
    if listen:
        row.insert(0, _button("Послушать реплику", f"hear:{card_id}"))
    return InlineKeyboardMarkup(inline_keyboard=[row])


def dictation_keyboard(card_id: str) -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(
        inline_keyboard=[
            [_button("Ещё раз, медленно", f"dre:{card_id}")],
            [_button("Не знаю", f"qz:{card_id}:x")],
        ]
    )


def order_keyboard(card: dict, picked: list[int]) -> InlineKeyboardMarkup:
    rows: list[list[InlineKeyboardButton]] = []
    line: list[InlineKeyboardButton] = []
    for index, word in enumerate(card["shuffled"]):
        if index in picked:
            continue
        line.append(_button(word, f"ow:{card['id']}:{index}"))
        if len(line) == 3:
            rows.append(line)
            line = []
    if line:
        rows.append(line)
    controls = [_button("Не знаю", f"qz:{card['id']}:x")]
    if picked:
        controls.insert(0, _button("Стереть слово", f"ou:{card['id']}"))
    rows.append(controls)
    return InlineKeyboardMarkup(inline_keyboard=rows)


def after_lesson_keyboard(lesson_id: str, passed: bool) -> InlineKeyboardMarkup:
    if passed:
        return InlineKeyboardMarkup(inline_keyboard=[[_button("Дальше", "next")]])
    return InlineKeyboardMarkup(
        inline_keyboard=[
            [_button("Разобрать ошибки", f"retry:{lesson_id}")],
            [_button("Попробовать ещё раз", f"quiz:{lesson_id}"), _button("Перечитать урок", f"open:{lesson_id}")],
        ]
    )


def after_exam_keyboard(week: int, passed: bool, *, gemini_level: str = "") -> InlineKeyboardMarkup:
    if passed:
        rows = [[_button("Дальше", "today")]]
        if gemini_level:
            rows.append([_button("Сыграть новую сценку с Gemini", f"rp:{gemini_level}.{week}")])
        return InlineKeyboardMarkup(inline_keyboard=rows)
    return InlineKeyboardMarkup(
        inline_keyboard=[
            [_button("Разобрать ошибки", f"retry:w{week}")],
            [_button("Зачёт ещё раз", f"exam:{week}")],
        ]
    )


def exam_keyboard(week: int) -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(inline_keyboard=[[_button("К сценке и зачёту", f"exam:{week}")]])


def level_up_keyboard(level: str) -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(inline_keyboard=[[_button(f"Перейти на {level}", f"lvl:{level}")]])


def map_keyboard(level: str, marks: dict[int, str], levels: tuple[str, ...]) -> InlineKeyboardMarkup:
    rows: list[list[InlineKeyboardButton]] = []
    line: list[InlineKeyboardButton] = []
    for week in range(1, 13):
        line.append(_button(f"{week} {marks.get(week, '')}".strip(), f"wk:{level}:{week}"))
        if len(line) == 4:
            rows.append(line)
            line = []
    if line:
        rows.append(line)
    rows.append([_button(f"✓ {item}" if item == level else item, f"map:{item}") for item in levels])
    return InlineKeyboardMarkup(inline_keyboard=rows)


def week_keyboard(level: str, buttons: list[tuple[str, str]]) -> InlineKeyboardMarkup:
    rows = [[_button(text[:60], data)] for text, data in buttons]
    rows.append([_button("Все недели", f"map:{level}")])
    return InlineKeyboardMarkup(inline_keyboard=rows)


def settings_keyboard() -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(
        inline_keyboard=[
            [_button("Имя", "set:name"), _button("Цели", "set:goals")],
            [_button("Уровень", "set:level"), _button("Начать с недели", "set:place")],
        ]
    )


def goals_keyboard(goals: list[str], labels: dict[str, str]) -> InlineKeyboardMarkup:
    rows = []
    for key, text in labels.items():
        mark = "✓ " if key in goals else ""
        rows.append([_button(f"{mark}{text}", f"goal:{key}")])
    rows.append([_button("Готово", "goal:done")])
    return InlineKeyboardMarkup(inline_keyboard=rows)


def levels_keyboard(current: str, levels: tuple[str, ...]) -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(
        inline_keyboard=[[_button(f"✓ {item}" if item == current else item, f"lvl:{item}") for item in levels]]
    )


def place_keyboard() -> InlineKeyboardMarkup:
    rows = []
    line = []
    for week in range(1, 13):
        line.append(_button(str(week), f"place:{week}"))
        if len(line) == 6:
            rows.append(line)
            line = []
    if line:
        rows.append(line)
    return InlineKeyboardMarkup(inline_keyboard=rows)


def place_confirm_keyboard(week: int) -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(
        inline_keyboard=[[_button(f"Да, начать с недели {week}", f"placeok:{week}")]]
    )


def scenes_keyboard(keys: list[str], titles: dict[str, str], goals_first: set[str]) -> InlineKeyboardMarkup:
    rows = []
    for key in keys:
        mark = "★ " if key in goals_first else ""
        rows.append([_button(f"{mark}{titles[key]}", f"rp:{key}")])
    return InlineKeyboardMarkup(inline_keyboard=rows)


def roleplay_keyboard() -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(inline_keyboard=[[_button("Закончить сценку", "rpstop")]])


def coach_keyboard(lesson_id: str) -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(inline_keyboard=[
        [_button("К заданиям", f"quiz:{lesson_id}"), _button("Вернуться к уроку", f"open:{lesson_id}")],
    ])


def progress_coach_keyboard() -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(inline_keyboard=[[_button("Что лучше потренировать?", "ai:progress")]])


def keep_keyboard(phrase_id: int) -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(inline_keyboard=[[_button("Запомнить фразу", f"keep:{phrase_id}")]])


def shadow_keyboard(lesson_id: str, index: int, has_next: bool) -> InlineKeyboardMarkup:
    rows = [[_button("Ещё раз", f"sh:{lesson_id}:{index}")]]
    if has_next:
        rows[0].append(_button("Следующая фраза", f"sh:{lesson_id}:{index + 1}"))
    rows.append([_button("Запомнить фразу", f"keepx:{lesson_id}:{index}")])
    return InlineKeyboardMarkup(inline_keyboard=rows)


def quiz_keyboard(question: dict) -> InlineKeyboardMarkup:
    order = list(range(len(question["options"])))
    if not question["id"].startswith("a."):
        random.shuffle(order)
    rows = [[_button(question["options"][index], f"qz:{question['id']}:{index}")] for index in order]
    rows.append([_button("Не знаю", f"qz:{question['id']}:x")])
    return InlineKeyboardMarkup(inline_keyboard=rows)


def explain_keyboard(question_id: str, choice: int) -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(
        inline_keyboard=[
            [InlineKeyboardButton(text="Можно проще?", callback_data=f"ex:{question_id}:{choice}")]
        ]
    )


def remind_keyboard() -> InlineKeyboardMarkup:
    times = ["08:00", "09:00", "13:00", "18:00", "20:30"]
    rows = [[InlineKeyboardButton(text=item, callback_data=f"rm:{item}") for item in times[:3]]]
    rows.append([InlineKeyboardButton(text=item, callback_data=f"rm:{item}") for item in times[3:]])
    rows.append(
        [
            InlineKeyboardButton(text="Своё время", callback_data="rm:custom"),
            InlineKeyboardButton(text="Не напоминать", callback_data="rm:off"),
        ]
    )
    rows.append(
        [
            InlineKeyboardButton(text="Москва", callback_data="tz:Europe/Moscow"),
            InlineKeyboardButton(text="Берлин", callback_data="tz:Europe/Berlin"),
        ]
    )
    return InlineKeyboardMarkup(inline_keyboard=rows)


def scold_keyboard(user: dict) -> InlineKeyboardMarkup:
    enabled = bool(user.get("scold_enabled"))
    days = int(user.get("scold_after_days") or 1)
    tone = user.get("scold_tone") or "harsh"
    current = user.get("scold_time") or ""

    def mark(label: str, active: bool) -> str:
        return f"✓ {label}" if active else label

    times = ["08:00", "13:00", "18:00", "21:00"]
    return InlineKeyboardMarkup(
        inline_keyboard=[
            [InlineKeyboardButton(text="Хватит ругать" if enabled else "Буду ругать", callback_data="sc:off" if enabled else "sc:on")],
            [
                InlineKeyboardButton(text=mark("1 день", days == 1), callback_data="scdays:1"),
                InlineKeyboardButton(text=mark("2 дня", days == 2), callback_data="scdays:2"),
                InlineKeyboardButton(text=mark("3 дня", days == 3), callback_data="scdays:3"),
            ],
            [InlineKeyboardButton(text=mark(item, item == current), callback_data=f"sctime:{item}") for item in times],
            [InlineKeyboardButton(text="Своё время", callback_data="sctime:custom")],
            [
                InlineKeyboardButton(text=mark("Мягко", tone == "mild"), callback_data="sctone:mild"),
                InlineKeyboardButton(text=mark("Строго", tone == "strict"), callback_data="sctone:strict"),
                InlineKeyboardButton(text=mark("Зло", tone == "harsh"), callback_data="sctone:harsh"),
            ],
        ]
    )


def start_keyboard() -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(
        inline_keyboard=[[InlineKeyboardButton(text="К уроку", callback_data="today")]]
    )
