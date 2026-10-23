from __future__ import annotations

import random
import re
from difflib import SequenceMatcher

from app.course import BY_ID, LESSONS

_ARTICLE = re.compile(r"^(der|die|das) ([A-ZÄÖÜ][\wäöüßÄÖÜ-]*)$")
_ARTICLES = ("der", "die", "das")
_PUNCT = re.compile(r"[^\w\s]")
EXTRA_KINDS = ("a", "t", "o", "d")


def normalize(text: str) -> str:
    value = text.lower().strip()
    for src, dst in (("ä", "ae"), ("ö", "oe"), ("ü", "ue"), ("ß", "ss")):
        value = value.replace(src, dst)
    value = _PUNCT.sub(" ", value)
    return " ".join(value.split())


def _build() -> dict[str, dict]:
    cards: dict[str, dict] = {}
    for lesson in LESSONS:
        lid = lesson["id"]
        for question in lesson["questions"]:
            cards[question["id"]] = {
                "id": question["id"],
                "kind": "choice",
                "lesson_id": lid,
                "prompt": question["prompt"],
                "options": question["options"],
                "answer": question["answer"],
                "why_ru": question["why_ru"],
                "why_de": question["why_de"],
            }
        for index, word in enumerate(lesson["vocab"]):
            de, ru = word["de"], word["ru"]
            match = _ARTICLE.match(de)
            if match:
                cid = f"a.{lid}.{index}"
                cards[cid] = {
                    "id": cid,
                    "kind": "choice",
                    "lesson_id": lid,
                    "prompt": f"Вспомните слово вместе с артиклем. Какой здесь нужен?\n\n___ {match.group(2)} — {ru}",
                    "options": list(_ARTICLES),
                    "answer": _ARTICLES.index(match.group(1)),
                    "why_ru": f"Здесь говорим {de}. Попробуйте произнести слово вместе с артиклем — так легче запомнить его род.",
                    "why_de": f"Es heißt: {de}.",
                }
            if "…" in de or "…" in ru:
                continue
            cid = f"t.{lid}.{index}"
            note = ", с артиклем" if match else ""
            cards[cid] = {
                "id": cid,
                "kind": "type",
                "lesson_id": lid,
                "prompt": f"Попробуйте написать это по-немецки{note}:\n{ru}",
                "de": de,
                "ru": ru,
                "lenient": False,
            }
        for index, example in enumerate(lesson["examples"]):
            de, ru = example["de"], example["ru"]
            words = [token.strip(".,!?;:") for token in de.split()]
            words = [token for token in words if token]
            if 3 <= len(words) <= 9:
                cid = f"o.{lid}.{index}"
                cards[cid] = {
                    "id": cid,
                    "kind": "order",
                    "lesson_id": lid,
                    "prompt": f"Передайте эту мысль по-немецки: нажимайте слова в нужном порядке.\n{ru}",
                    "de": de,
                    "ru": ru,
                    "words": words,
                    "shuffled": _shuffle(cid, words),
                }
            cid = f"d.{lid}.{index}"
            cards[cid] = {
                "id": cid,
                "kind": "dictation",
                "lesson_id": lid,
                "prompt": "Послушайте запись и напишите услышанную фразу. При необходимости включите её ещё раз медленнее.",
                "de": de,
                "ru": ru,
                "lenient": True,
            }
    return cards


def _shuffle(seed: str, words: list[str]) -> list[str]:
    rng = random.Random(seed)
    shuffled = list(words)
    for _ in range(5):
        rng.shuffle(shuffled)
        if shuffled != words:
            break
    return shuffled


CARDS = _build()


def card(cid: str) -> dict | None:
    return CARDS.get(cid)


def phrase_card(row: dict) -> dict:
    cid = f"p.{row['id']}"
    prompt = row.get("prompt") or f"Как сказать по-немецки:\n{row['ru']}"
    return {
        "id": cid,
        "kind": "type",
        "lesson_id": None,
        "prompt": prompt,
        "de": row["de"],
        "ru": row["ru"],
        "lenient": True,
    }


def known(cid: str) -> bool:
    return cid in CARDS or (cid.startswith("p.") and cid[2:].isdigit())


def lesson_of(cid: str) -> str | None:
    found = CARDS.get(cid)
    return found["lesson_id"] if found else None


def extras_for(lesson_id: str) -> list[str]:
    prefixes = tuple(f"{kind}.{lesson_id}." for kind in EXTRA_KINDS)
    return [cid for cid in CARDS if cid.startswith(prefixes)]


def of_kind(lesson_id: str, kind: str) -> list[str]:
    return [cid for cid in CARDS if cid.startswith(f"{kind}.{lesson_id}.")]


def lesson_quiz(lesson_id: str, rng: random.Random | None = None) -> list[str]:
    rng = rng or random.Random()
    ids = [question["id"] for question in BY_ID[lesson_id]["questions"]]
    extras = extras_for(lesson_id)
    if extras and rng.random() < 0.6:
        ids.append(rng.choice(extras))
    return ids


def exam_quiz(lesson_ids: list[str], rng: random.Random | None = None) -> list[str]:
    rng = rng or random.Random()
    ids: list[str] = []
    extras: list[str] = []
    for lesson_id in lesson_ids:
        questions = [question["id"] for question in BY_ID[lesson_id]["questions"]]
        ids.extend(rng.sample(questions, k=min(2, len(questions))))
        extras.extend(extras_for(lesson_id))
    if extras:
        ids.extend(rng.sample(extras, k=min(2, len(extras))))
    rng.shuffle(ids)
    return ids


def practice_mix(lesson_ids: list[str], rng: random.Random | None = None) -> list[str]:
    rng = rng or random.Random()
    pool = [question["id"] for lesson_id in lesson_ids for question in BY_ID[lesson_id]["questions"]]
    if not pool:
        return []
    picked = rng.sample(pool, k=min(4, len(pool)))
    extras = [cid for lesson_id in lesson_ids for cid in extras_for(lesson_id)]
    if extras and rng.random() < 0.7:
        picked.append(rng.choice(extras))
    return picked


def label(found: dict) -> str:
    if found["kind"] == "choice":
        first = found["prompt"].replace("\n", " ").strip()
        return first if len(first) <= 60 else first[:57] + "…"
    return found["de"]


def grade_text(found: dict, given: str) -> str:
    expected = found["de"]
    got = normalize(given)
    want = normalize(expected)
    if not got:
        return "no"
    if got == want:
        return "ok"
    match = _ARTICLE.match(expected)
    if match:
        if got == normalize(match.group(2)):
            return "article"
        first = got.split()[0]
        if first in _ARTICLES and first != match.group(1):
            return "no"
    ratio = SequenceMatcher(None, got, want).ratio()
    threshold = 0.85 if found.get("lenient") else 0.9
    if len(want) >= 6 and ratio >= threshold:
        return "close"
    return "no"


def grade_order(found: dict, picked: list[int]) -> bool:
    built = " ".join(found["shuffled"][index] for index in picked)
    return normalize(built) == normalize(found["de"])
