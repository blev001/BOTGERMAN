from __future__ import annotations

from aiogram.types import InlineKeyboardButton, InlineKeyboardMarkup, KeyboardButton, ReplyKeyboardMarkup

from app.render import BTN_PROGRESS, BTN_REMIND, BTN_REVIEW, BTN_SCOLD, BTN_STOP, BTN_TALK, BTN_TODAY


def main_keyboard(talk_active: bool) -> ReplyKeyboardMarkup:
    talk = BTN_STOP if talk_active else BTN_TALK
    return ReplyKeyboardMarkup(
        keyboard=[
            [KeyboardButton(text=BTN_TODAY), KeyboardButton(text=BTN_REVIEW)],
            [KeyboardButton(text=talk), KeyboardButton(text=BTN_PROGRESS)],
            [KeyboardButton(text=BTN_REMIND), KeyboardButton(text=BTN_SCOLD)],
        ],
        resize_keyboard=True,
    )


def lesson_keyboard(lesson_id: str) -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(
        inline_keyboard=[[InlineKeyboardButton(text="Проверить себя", callback_data=f"quiz:{lesson_id}")]]
    )


def choice_keyboard(reviews_waiting: bool, lesson_id: str) -> InlineKeyboardMarkup:
    rows = []
    if reviews_waiting:
        rows.append([InlineKeyboardButton(text="Повторить ошибки", callback_data="warm")])
    rows.append([InlineKeyboardButton(text="Открыть урок", callback_data=f"open:{lesson_id}")])
    return InlineKeyboardMarkup(inline_keyboard=rows)


def quiz_keyboard(question: dict) -> InlineKeyboardMarkup:
    rows = []
    for index, option in enumerate(question["options"]):
        rows.append(
            [InlineKeyboardButton(text=option, callback_data=f"qz:{question['id']}:{index}")]
        )
    return InlineKeyboardMarkup(inline_keyboard=rows)


def explain_keyboard(question_id: str, choice: int) -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(
        inline_keyboard=[
            [InlineKeyboardButton(text="Объяснить проще", callback_data=f"ex:{question_id}:{choice}")]
        ]
    )


def remind_keyboard() -> InlineKeyboardMarkup:
    times = ["08:00", "09:00", "13:00", "18:00", "20:30"]
    rows = [[InlineKeyboardButton(text=item, callback_data=f"rm:{item}") for item in times[:3]]]
    rows.append([InlineKeyboardButton(text=item, callback_data=f"rm:{item}") for item in times[3:]])
    rows.append(
        [
            InlineKeyboardButton(text="Своё время", callback_data="rm:custom"),
            InlineKeyboardButton(text="Выключить", callback_data="rm:off"),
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
            [InlineKeyboardButton(text="Выключить" if enabled else "Включить", callback_data="sc:off" if enabled else "sc:on")],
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
        inline_keyboard=[[InlineKeyboardButton(text="Начать урок", callback_data="today")]]
    )
