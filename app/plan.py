from __future__ import annotations

import math

from app.course import BY_ID, LEVEL_ORDER, LEVELS, expand_done

WEEKS: dict[str, dict[int, list[str]]] = {}
for _level, _items in LEVELS.items():
    for _lesson in _items:
        WEEKS.setdefault(_level, {}).setdefault(_lesson["week"], []).append(_lesson["id"])
LAST_WEEK = 12


def level_name(value: str | None) -> str:
    return value if value in LEVELS else "A1"


def next_level(level: str) -> str | None:
    index = LEVEL_ORDER.index(level_name(level))
    return LEVEL_ORDER[index + 1] if index + 1 < len(LEVEL_ORDER) else None


def pass_mark(total: int) -> int:
    return max(1, math.ceil(total * 0.75))


def next_step(level: str, done: set[str], exams: set[int]) -> tuple[str, str | int] | None:
    done = expand_done(done)
    weeks = WEEKS[level_name(level)]
    for week in sorted(weeks):
        for lesson_id in weeks[week]:
            if lesson_id not in done:
                return ("lesson", lesson_id)
        if week not in exams:
            return ("exam", week)
    return None


def lesson_open(lesson_id: str, done: set[str], tried: set[str], exams: set[int]) -> bool:
    if lesson_id in expand_done(done) or lesson_id in tried:
        return True
    return next_step(BY_ID[lesson_id]["level"], done, exams) == ("lesson", lesson_id)


def exam_open(level: str, week: int, done: set[str]) -> bool:
    return set(WEEKS[level_name(level)][week]) <= expand_done(done)


def current_lesson(level: str, done: set[str], exams: set[int]) -> str | None:
    done = expand_done(done)
    step = next_step(level, done, exams)
    if step and step[0] == "lesson":
        return str(step[1])
    passed = [lesson["id"] for lesson in LEVELS[level_name(level)] if lesson["id"] in done]
    return passed[-1] if passed else None


def talk_context(level: str, done: set[str], exams: set[int], goals: list[str]) -> str:
    from app.scenes import GOALS

    level = level_name(level)
    lines = [f"Уровень ученика: {level}. Говори на этом уровне, не сложнее."]
    lesson_id = current_lesson(level, done, exams)
    if lesson_id:
        lesson = BY_ID[lesson_id]
        words = ", ".join(item["de"] for item in lesson["examples"])
        lines.append(f"Текущий урок, неделя {lesson['week']}: {lesson['title_de']} — {lesson['title_ru']}.")
        lines.append(f"Правило урока: {lesson['grammar_ru']}")
        lines.append(f"Примеры урока: {words}")
        lines.append("Строй реплики на словах и грамматике этого и прошлых уроков, чтобы ученик их повторял.")
    picked = [GOALS[key] for key in goals if key in GOALS]
    if picked:
        lines.append("Зачем ученику немецкий: " + ", ".join(picked) + ". Темы бери оттуда, если ученик сам не выбрал другую.")
    return "\n".join(lines)
