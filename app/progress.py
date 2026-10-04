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


def missed_days(last_study_on: str | None, created_at: str | None, today: date) -> int:
    if last_study_on:
        start = date.fromisoformat(last_study_on[:10])
    elif created_at:
        start = date.fromisoformat(created_at[:10])
    else:
        return 0
    return max(0, (today - start).days)


def should_scold(user: dict, today: date, hm: str) -> bool:
    if not int(user.get("scold_enabled") or 0):
        return False
    if hm != (user.get("scold_time") or ""):
        return False
    if user.get("last_scolded_on") == today.isoformat():
        return False
    after = int(user.get("scold_after_days") or 1)
    if after < 1:
        after = 1
    missed = missed_days(user.get("last_study_on"), user.get("created_at"), today)
    return missed >= after
