from __future__ import annotations

from aiogram.types import InlineKeyboardButton, InlineKeyboardMarkup, KeyboardButton, ReplyKeyboardMarkup

from app.render import BTN_PROGRESS, BTN_REMIND, BTN_REVIEW, BTN_STOP, BTN_TALK, BTN_TODAY


def main_keyboard(talk_active: bool) -> ReplyKeyboardMarkup:
    talk = BTN_STOP if talk_active else BTN_TALK
    return ReplyKeyboardMarkup(
        keyboard=[
            [KeyboardButton(text=BTN_TODAY), KeyboardButton(text=BTN_REVIEW)],
            [KeyboardButton(text=talk), KeyboardButton(text=BTN_PROGRESS)],
            [KeyboardButton(text=BTN_REMIND)],
        ],
        resize_keyboard=True,
    )


def lesson_keyboard(lesson_id: str) -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(
        inline_keyboard=[[InlineKeyboardButton(text="К тесту", callback_data=f"quiz:{lesson_id}")]]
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


def start_keyboard() -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(
        inline_keyboard=[[InlineKeyboardButton(text="Начать урок", callback_data="today")]]
    )
