from __future__ import annotations

from app.course.part1 import LESSONS as LESSONS_1
from app.course.part2 import LESSONS as LESSONS_2
from app.course.part3 import LESSONS as LESSONS_3

LESSONS: list[dict] = LESSONS_1 + LESSONS_2 + LESSONS_3
TOTAL = len(LESSONS)


def validate(lessons: list[dict] | None = None) -> None:
    items = LESSONS if lessons is None else lessons
    if len(items) != 36:
        raise ValueError(f"ожидалось 36 уроков, сейчас {len(items)}")
    ids: set[str] = set()
    qids: set[str] = set()
    weeks: dict[int, int] = {}
    for lesson in items:
        lid = lesson["id"]
        if lid in ids:
            raise ValueError(f"повтор урока {lid}")
        ids.add(lid)
        week = lesson["week"]
        weeks[week] = weeks.get(week, 0) + 1
        if not lesson["title_de"] or not lesson["title_ru"]:
            raise ValueError(f"{lid}: пустой заголовок")
        if not lesson["grammar_de"] or not lesson["grammar_ru"]:
            raise ValueError(f"{lid}: пустое правило")
        if not 6 <= len(lesson["vocab"]) <= 8:
            raise ValueError(f"{lid}: слов {len(lesson['vocab'])}")
        if len(lesson["examples"]) != 3:
            raise ValueError(f"{lid}: примеров {len(lesson['examples'])}")
        if len(lesson["questions"]) != 4:
            raise ValueError(f"{lid}: вопросов {len(lesson['questions'])}")
        for word in lesson["vocab"]:
            if not word["de"] or not word["ru"]:
                raise ValueError(f"{lid}: пустое слово")
        for example in lesson["examples"]:
            if not example["de"] or not example["ru"]:
                raise ValueError(f"{lid}: пустой пример")
        for question in lesson["questions"]:
            qid = question["id"]
            if qid in qids:
                raise ValueError(f"повтор вопроса {qid}")
            qids.add(qid)
            options = question["options"]
            if len(options) != 4 or len(set(options)) != 4:
                raise ValueError(f"{qid}: нужны 4 разных варианта")
            if not 0 <= question["answer"] < 4:
                raise ValueError(f"{qid}: неверный ответ")
            if not question["prompt"] or not question["why_ru"] or not question["why_de"]:
                raise ValueError(f"{qid}: пустой текст")
            for option in options:
                if len(option) > 70:
                    raise ValueError(f"{qid}: слишком длинная кнопка: {option}")
    for week in range(1, 13):
        if weeks.get(week) != 3:
            raise ValueError(f"неделя {week}: уроков {weeks.get(week, 0)}")


validate()

BY_ID = {lesson["id"]: lesson for lesson in LESSONS}
QUESTIONS: dict[str, dict] = {}
for _lesson in LESSONS:
    for _question in _lesson["questions"]:
        QUESTIONS[_question["id"]] = {**_question, "lesson_id": _lesson["id"]}


def lesson_number(lesson_id: str) -> int:
    for index, lesson in enumerate(LESSONS, start=1):
        if lesson["id"] == lesson_id:
            return index
    raise KeyError(lesson_id)


def next_lesson_id(done: set[str]) -> str | None:
    for lesson in LESSONS:
        if lesson["id"] not in done:
            return lesson["id"]
    return None


def questions_for(lesson_id: str) -> list[str]:
    return [question["id"] for question in BY_ID[lesson_id]["questions"]]
