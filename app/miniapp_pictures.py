from __future__ import annotations

import json
from pathlib import Path

from app import cards

PICTURE_WORDS = json.loads(Path(__file__).with_name("picture_words.json").read_text(encoding="utf-8"))


def unlocked_pictures(completed: set[str]) -> dict:
    return {key: word for key, word in PICTURE_WORDS.items() if completed.intersection(word["lessons"])}


def picture_feedback(word: dict, answer: str) -> dict:
    article, noun = cards.normalize(word["de"]).split()
    name = cards.normalize(answer).removeprefix("das ist ").removeprefix("das sind ")
    indefinite = "eine" if article == "die" else "ein"
    if noun not in ("buecher", "zaehne") and name == f"{indefinite} {noun}":
        name = f"{article} {noun}"
    return {
        "correct": name in (noun, f"{article} {noun}"),
        "articleMissing": name == noun,
        "answer": answer,
        "de": word["de"],
        "ru": word["ru"],
    }
