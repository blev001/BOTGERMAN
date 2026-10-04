from __future__ import annotations

from datetime import date, timedelta


INTERVALS = (1, 3, 7, 14, 30)
FREEZE_EVERY = 7


def freeze_ready(freeze_used_on: str | None, today: date) -> bool:
    if not freeze_used_on:
        return True
    return (today - date.fromisoformat(freeze_used_on)).days >= FREEZE_EVERY


def freeze_back_on(freeze_used_on: str | None) -> date | None:
    if not freeze_used_on:
        return None
    return date.fromisoformat(freeze_used_on) + timedelta(days=FREEZE_EVERY)


def advance_streak(
    previous: int, last_study_on: str | None, today: date, freeze_used_on: str | None
) -> tuple[int, str | None]:
    if last_study_on == today.isoformat():
        return previous, freeze_used_on
    if not last_study_on:
        return 1, freeze_used_on
    gap = (today - date.fromisoformat(last_study_on)).days
    if gap == 1:
        return (previous + 1 if previous else 1), freeze_used_on
    if gap == 2 and previous and freeze_ready(freeze_used_on, today):
        return previous + 1, (today - timedelta(days=1)).isoformat()
    return 1, freeze_used_on


def next_streak(previous: int, last_study_on: str | None, today: date, freeze_used_on: str | None = None) -> int:
    return advance_streak(previous, last_study_on, today, freeze_used_on)[0]


def streak_state(streak: int, last_study_on: str | None, today: date, freeze_used_on: str | None) -> str:
    if not last_study_on or not streak:
        return "none"
    gap = (today - date.fromisoformat(last_study_on)).days
    if gap == 0:
        return "done"
    if gap == 1:
        return "open"
    if gap == 2 and freeze_ready(freeze_used_on, today):
        return "frozen"
    return "broken"


def visible_streak(streak: int, last_study_on: str | None, today: date, freeze_used_on: str | None = None) -> int:
    if streak_state(streak, last_study_on, today, freeze_used_on) in ("done", "open", "frozen"):
        return streak
    return 0


def schedule(step: int, correct: bool, today: date) -> tuple[int, str | None]:
    if not correct:
        return 0, (today + timedelta(days=INTERVALS[0])).isoformat()
    step += 1
    if step >= len(INTERVALS):
        return step, None
    return step, (today + timedelta(days=INTERVALS[step])).isoformat()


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
