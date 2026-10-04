from __future__ import annotations

from datetime import date, timedelta


def next_streak(previous: int, last_study_on: str | None, today: date) -> int:
    today_s = today.isoformat()
    if last_study_on == today_s:
        return previous
    if not last_study_on:
        return 1
    last = date.fromisoformat(last_study_on)
    if last == today - timedelta(days=1):
        return previous + 1 if previous else 1
    return 1


def visible_streak(streak: int, last_study_on: str | None, today: date) -> int:
    if not last_study_on:
        return 0
    last = date.fromisoformat(last_study_on)
    if last == today or last == today - timedelta(days=1):
        return streak
    return 0
