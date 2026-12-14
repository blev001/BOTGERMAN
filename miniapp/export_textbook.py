"""Refresh the JSON sources used by the offline textbook preview.

Run from the repository root with python -m miniapp.export_textbook.
"""

import json
from pathlib import Path

from app import cards
from app.course import BY_ID, LEVELS
from app.course.textbook import exercise_view, explanation, lesson_guide
from app.miniapp_personal import word_source
from app.miniapp_study import curriculum, lesson_cards
from app.plan import WEEKS


def preview_card(uid: str) -> dict:
    card = cards.CARDS[uid]
    return {
        **exercise_view(card),
        "correct": card.get("answer", card.get("words", card.get("de"))),
        "ruleFeedback": explanation(card, False),
        "correctFeedback": explanation(card, True),
        "reply": card.get("reply", ""),
    }


def main() -> None:
    units = {
        lesson["id"]: {
            "intro": lesson_guide(lesson["id"]),
            "cards": [preview_card(uid) for uid in lesson_cards(lesson["id"])],
        }
        for lessons in LEVELS.values()
        for lesson in lessons
    }
    units.update({
        f"{level}:{week}": {"cards": [preview_card(uid) for uid in cards.exam_quiz(lessons)]}
        for level, weeks in WEEKS.items()
        for week, lessons in weeks.items()
    })
    directory = Path(__file__).parent / "src"
    vocabulary = {uid: word_source(uid) for uid in BY_ID}
    for name, body in (("course-index.json", curriculum()), ("preview-lessons.json", units),
                       ("preview-words.json", vocabulary)):
        (directory / name).write_text(
            json.dumps(body, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8",
        )


if __name__ == "__main__":
    main()
