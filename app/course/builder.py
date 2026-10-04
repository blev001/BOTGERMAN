from __future__ import annotations


def lesson(
    lid: str,
    week: int,
    title_de: str,
    title_ru: str,
    grammar_de: str,
    grammar_ru: str,
    vocab: list[tuple[str, str]],
    examples: list[tuple[str, str]],
    questions: list[tuple[str, str, list[str], int, str, str]],
    tip_ru: str = "",
) -> dict:
    return {
        "id": lid,
        "week": week,
        "title_de": title_de,
        "title_ru": title_ru,
        "grammar_de": grammar_de,
        "grammar_ru": grammar_ru,
        "tip_ru": tip_ru,
        "vocab": [{"de": de, "ru": ru} for de, ru in vocab],
        "examples": [{"de": de, "ru": ru} for de, ru in examples],
        "questions": [
            {
                "id": qid,
                "prompt": prompt,
                "options": options,
                "answer": answer,
                "why_ru": why_ru,
                "why_de": why_de,
            }
            for qid, prompt, options, answer, why_ru, why_de in questions
        ],
    }
