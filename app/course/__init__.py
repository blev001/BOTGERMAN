from __future__ import annotations

from app.course.a2_part1 import LESSONS as A2_1
from app.course.a2_part2 import LESSONS as A2_2
from app.course.a2_part3 import LESSONS as A2_3
from app.course.b1_part1 import LESSONS as B1_1
from app.course.b1_part2 import LESSONS as B1_2
from app.course.b1_part3 import LESSONS as B1_3
from app.course.part1 import LESSONS as A1_1
from app.course.part2 import LESSONS as A1_2
from app.course.part3 import LESSONS as A1_3

LEVEL_ORDER = ("A1", "A2", "B1")
LEVELS: dict[str, list[dict]] = {
    "A1": A1_1 + A1_2 + A1_3,
    "A2": A2_1 + A2_2 + A2_3,
    "B1": B1_1 + B1_2 + B1_3,
}
TOTAL = 36

for _level, _items in LEVELS.items():
    for _lesson in _items:
        _lesson["level"] = _level

LESSONS: list[dict] = [lesson for level in LEVEL_ORDER for lesson in LEVELS[level]]


def validate(lessons: list[dict], level: str = "A1") -> None:
    if len(lessons) != TOTAL:
        raise ValueError(f"{level}: ожидалось {TOTAL} уроков, сейчас {len(lessons)}")
    weeks: dict[int, int] = {}
    for lesson in lessons:
        lid = lesson["id"]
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
            raise ValueError(f"{level}, неделя {week}: уроков {weeks.get(week, 0)}")


def _validate_ids() -> None:
    ids: set[str] = set()
    qids: set[str] = set()
    for lesson in LESSONS:
        if lesson["id"] in ids:
            raise ValueError(f"повтор урока {lesson['id']}")
        ids.add(lesson["id"])
        for question in lesson["questions"]:
            if question["id"] in qids:
                raise ValueError(f"повтор вопроса {question['id']}")
            qids.add(question["id"])


for _level in LEVEL_ORDER:
    validate(LEVELS[_level], _level)
_validate_ids()

BY_ID = {lesson["id"]: lesson for lesson in LESSONS}
QUESTIONS: dict[str, dict] = {}
for _lesson in LESSONS:
    for _question in _lesson["questions"]:
        QUESTIONS[_question["id"]] = {**_question, "lesson_id": _lesson["id"]}


def level_of(lesson_id: str) -> str:
    return BY_ID[lesson_id]["level"]


def lesson_number(lesson_id: str) -> int:
    level = level_of(lesson_id)
    for index, lesson in enumerate(LEVELS[level], start=1):
        if lesson["id"] == lesson_id:
            return index
    raise KeyError(lesson_id)


def next_lesson_id(done: set[str], level: str = "A1") -> str | None:
    for lesson in LEVELS.get(level, LEVELS["A1"]):
        if lesson["id"] not in done:
            return lesson["id"]
    return None


def questions_for(lesson_id: str) -> list[str]:
    return [question["id"] for question in BY_ID[lesson_id]["questions"]]
