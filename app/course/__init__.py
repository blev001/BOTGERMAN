from __future__ import annotations

from app.course.a2_part1 import LESSONS as A2_1
from app.course.a2_part2 import LESSONS as A2_2
from app.course.a2_part3 import LESSONS as A2_3
from app.course.b1_part1 import LESSONS as B1_1
from app.course.b1_part2 import LESSONS as B1_2
from app.course.b1_part3 import LESSONS as B1_3
from app.course.encounters import ENCOUNTERS, RECALL
from app.course.part1 import LESSONS as A1_1
from app.course.part2 import LESSONS as A1_2
from app.course.part3 import LESSONS as A1_3
from app.course.steps_a1 import STEPS as A1_STEPS
from app.course.steps_a2 import STEPS as A2_STEPS
from app.course.steps_b1 import STEPS as B1_STEPS

LEVEL_ORDER = ("A1", "A2", "B1")
BASE_LEVELS: dict[str, list[dict]] = {
    "A1": A1_1 + A1_2 + A1_3,
    "A2": A2_1 + A2_2 + A2_3,
    "B1": B1_1 + B1_2 + B1_3,
}
TOTAL = 72
STEPS = A1_STEPS | A2_STEPS | B1_STEPS
LEVELS: dict[str, list[dict]] = {}
STEP_IDS: dict[str, tuple[str, str]] = {}

for _level, _items in BASE_LEVELS.items():
    LEVELS[_level] = []
    for _lesson in _items:
        _lesson["level"] = _level
        _lid = _lesson["id"]
        STEP_IDS[_lid] = (f"{_lid}a", f"{_lid}b")
        if any(len(content[_lid]) != 2 for content in (STEPS, ENCOUNTERS, RECALL)):
            raise ValueError(f"{_lid}: должно быть два коротких урока")
        for _sid, (_title, _rule, _first, _second), _encounter, _recall in zip(
            STEP_IDS[_lid], STEPS[_lid], ENCOUNTERS[_lid], RECALL[_lid],
        ):
            _examples = [{"de": de, "ru": ru} for de, ru in (_first, _second)]
            if not all((_title, _rule, *_first, *_second)) or _first[0] == _second[0] or _first[1] == _second[1]:
                raise ValueError(f"{_sid}: нужны два разных примера с переводами и объяснение")
            LEVELS[_level].append({
                "id": _sid,
                "parent_id": _lid,
                "encounter": _encounter,
                "recall": _recall,
                "week": _lesson["week"],
                "level": _level,
                "title_de": _first[0],
                "title_ru": _title,
                "grammar_de": _first[0],
                "grammar_ru": _rule,
                "vocab": [],
                "examples": _examples,
                "questions": [
                    {
                        "id": f"m.{_sid}.{i + 1}",
                        "prompt": f"Что означает «{example['de']}»?",
                        "options": [item["ru"] for item in _examples],
                        "answer": i,
                        "why_ru": _rule,
                        "why_de": example["de"],
                    }
                    for i, example in enumerate(_examples)
                ],
            })

LESSONS = [lesson for level in LEVEL_ORDER for lesson in BASE_LEVELS[level] + LEVELS[level]]
NUMBERS = {
    lesson["id"]: index
    for course in (BASE_LEVELS, LEVELS)
    for items in course.values()
    for index, lesson in enumerate(items, start=1)
}


def validate(lessons: list[dict], level: str = "A1") -> None:
    if len(lessons) != TOTAL // 2:
        raise ValueError(f"{level}: ожидалось {TOTAL // 2} исходных уроков, сейчас {len(lessons)}")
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
    validate(BASE_LEVELS[_level], _level)
    for _week in range(1, 13):
        if sum(lesson["week"] == _week for lesson in LEVELS[_level]) != 6:
            raise ValueError(f"{_level}, неделя {_week}: должно быть шесть шагов")
if set(STEPS) != set(STEP_IDS):
    raise ValueError("Короткие уроки не совпадают с исходными темами")
_validate_ids()

BY_ID = {lesson["id"]: lesson for lesson in LESSONS}
QUESTIONS: dict[str, dict] = {}
for _lesson in LESSONS:
    for _question in _lesson["questions"]:
        QUESTIONS[_question["id"]] = {**_question, "lesson_id": _lesson["id"]}


def level_of(lesson_id: str) -> str:
    return BY_ID[lesson_id]["level"]


def lesson_number(lesson_id: str) -> int:
    return NUMBERS[lesson_id]


def expand_done(done: set[str]) -> set[str]:
    return done | {step_id for lesson_id in done for step_id in STEP_IDS.get(lesson_id, ())}


def next_lesson_id(done: set[str], level: str = "A1") -> str | None:
    done = expand_done(done)
    for lesson in LEVELS.get(level, LEVELS["A1"]):
        if lesson["id"] not in done:
            return lesson["id"]
    return None


def questions_for(lesson_id: str) -> list[str]:
    return [question["id"] for question in BY_ID[lesson_id]["questions"]]
