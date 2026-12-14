from __future__ import annotations

import json
from pathlib import Path

from app import cards

PICTURE_WORDS = json.loads(Path(__file__).with_name("picture_words.json").read_text(encoding="utf-8"))


def unlocked_pictures(completed: set[str]) -> dict:
    return {key: word for key, word in PICTURE_WORDS.items() if completed.intersection(word["lessons"])}


def picture_feedback(word: dict, answer: str, *, allow_typo: bool = True) -> dict:
    article, noun = cards.normalize(word["de"]).split()
    name = cards.normalize(answer).removeprefix("das ist ").removeprefix("das sind ")
    indefinite = "eine" if article == "die" else "ein"
    forms = [noun, f"{article} {noun}"]
    if noun not in ("buecher", "zaehne"):
        forms.append(f"{indefinite} {noun}")
    typo = next((form for form in forms if cards.has_typo(name, form)), None) if allow_typo and name not in forms else None
    return {
        "correct": name in forms or typo is not None,
        "articleMissing": (typo or name) == noun,
        "answer": answer,
        "de": word["de"],
        "ru": word["ru"],
        **({"typo": True} if typo else {}),
    }
