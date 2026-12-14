from __future__ import annotations

import random
import re
from difflib import SequenceMatcher
from unicodedata import normalize as unicode_normalize

from app.course import BY_ID, LESSONS, LEVELS
from app.course.encounters import ALTERNATIVES
from app.course.lesson_practice import PRACTICE
from app.course.weekly_scenes import FOLLOWUPS, SCENES

_ARTICLE = re.compile(r"^(der|die|das) ([A-ZÄÖÜ][\wäöüßÄÖÜ-]*)$")
_ARTICLES = ("der", "die", "das")
_PUNCT = re.compile(r"[^\w\s]")
EXTRA_KINDS = ("a", "t", "o", "d")


def normalize(text: str) -> str:
    value = unicode_normalize("NFC", text).lower().strip()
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
        if lesson.get("parent_id"):
            for index, example in enumerate(lesson["examples"], start=1):
                cid = f"s.{lid}.{index}"
                cards[cid] = {
                    "id": cid,
                    "kind": "type",
                    "lesson_id": lid,
                    "prompt": f"Передайте по-немецки фразой из урока:\n{example['ru']}",
                    **example,
                    "rule": lesson["grammar_ru"],
                    "spoken": True,
                }
            setting, opening, reply = lesson["encounter"]
            model = cards[f"s.{lid}.2"]
            paths = [("play", model["de"], model["ru"], reply, lesson["recall"])]
            if lid in ALTERNATIVES:
                _, de, ru, reply, recall = ALTERNATIVES[lid]
                paths.append(("alt", de, ru, reply, recall))
            for path, de, ru, reply, recall in paths:
                cid = f"{path}.{lid}"
                recall_id = f"recall.{cid}"
                cards[recall_id] = {**model, "id": recall_id, "de": de, "ru": ru, "prompt": recall}
                cards[cid] = {
                    **model,
                    "id": cid, "de": de, "ru": ru,
                    "prompt": f"{setting}\n\n— {opening}\n\nВаша реплика: {ru}",
                    "listen": opening, "reply": reply, "recall_id": recall_id,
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
            cards.update(_example_cards(lid, f"o.{lid}.{index}", f"d.{lid}.{index}", **example))
        if lid in PRACTICE:
            count, examples = PRACTICE[lid]
            for index, (de, ru) in enumerate(examples, start=1):
                prefix = f"practice.{lid}.{index}"
                cards.update(_example_cards(lid, f"{prefix}.order", f"{prefix}.dictation", de, ru))
            if count >= 6:
                cid = f"practice.{lid}.write"
                de, ru = examples[0]
                cards[cid] = {
                    "id": cid, "kind": "type", "lesson_id": lid, "de": de, "ru": ru,
                    "prompt": f"Передай эту мысль по-немецки:\n{ru}", "spoken": True,
                    "rule": lesson["grammar_ru"],
                }
    return cards


def _example_cards(lid: str, order_id: str, dictation_id: str, de: str, ru: str) -> dict[str, dict]:
    variants = {}
    words = [word for token in de.split() if (word := token.strip(".,!?;:"))]
    if 3 <= len(words) <= 9:
        variants[order_id] = {
            "id": order_id, "kind": "order", "lesson_id": lid, "de": de, "ru": ru,
            "prompt": f"Передайте эту мысль по-немецки: нажимайте слова в нужном порядке.\n{ru}",
            "words": words, "shuffled": _shuffle(order_id, words),
        }
    variants[dictation_id] = {
        "id": dictation_id, "kind": "dictation", "lesson_id": lid, "de": de, "ru": ru,
        "prompt": "Послушайте запись и напишите услышанную фразу. При необходимости включите её ещё раз медленнее.",
        "lenient": True,
    }
    return variants


def _shuffle(seed: str, words: list[str]) -> list[str]:
    rng = random.Random(seed)
    shuffled = list(words)
    for _ in range(5):
        rng.shuffle(shuffled)
        if shuffled != words:
            break
    return shuffled


CARDS = _build()
COURSE_WORDS = frozenset(word for card in CARDS.values() for word in normalize(card.get("de", "")).split())

for _level, _weeks in SCENES.items():
    if len(_weeks) != 12 or len(FOLLOWUPS[_level]) != len(_weeks):
        raise ValueError(f"{_level}: нужна сценка и задание на повторение для каждой недели")
    for _week, (_title, *_turns) in enumerate(_weeks, start=1):
        _lessons = [item for item in LEVELS[_level] if item["week"] == _week]
        _followup = FOLLOWUPS[_level][_week - 1]
        for _index, (_step, _example, _line) in enumerate([*_turns, _followup], start=1):
            _model = CARDS[f"s.{_lessons[_step - 1]['id']}.{_example}"]
            _cid = f"scene.{_level}.{_week}.{_index}"
            CARDS[_cid] = {
                **_model,
                "id": _cid,
                "prompt": f"{_line}\n\nОтветьте фразой из урока: {_model['ru']}",
                "listen": _line,
            }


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
    lesson = BY_ID[lesson_id]
    if lesson.get("parent_id"):
        return [f"play.{lesson_id}"]
    rng = rng or random.Random()
    ids = [question["id"] for question in lesson["questions"]]
    extras = extras_for(lesson_id)
    if extras and rng.random() < 0.6:
        ids.append(rng.choice(extras))
    return ids


def lesson_retry(card_id: str) -> str | None:
    prefix, _, suffix = card_id.rpartition(".")
    if prefix.startswith("m.") and suffix == "1":
        return f"{prefix}.2"
    if prefix.startswith("s.") and suffix == "2":
        return f"{prefix}.1"
    return None


def _week_quiz(level: str, week: int, lesson_ids: list[str]) -> list[str]:
    turns = [f"scene.{level}.{week}.{index}" for index in (1, 2)]
    practiced = {CARDS[cid]["lesson_id"] for cid in turns}
    other = [lid for lid in lesson_ids if lid not in practiced]
    return turns + [f"m.{other[0]}.1", f"play.{other[-1]}"]


def exam_quiz(lesson_ids: list[str], rng: random.Random | None = None) -> list[str]:
    first = BY_ID[lesson_ids[0]] if lesson_ids else None
    if first and first.get("parent_id"):
        return _week_quiz(first["level"], first["week"], lesson_ids)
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
    if found.get("spoken"):
        return "no"
    ratio = SequenceMatcher(None, got, want).ratio()
    threshold = 0.85 if found.get("lenient") else 0.9
    if len(want) >= 6 and ratio >= threshold:
        return "close"
    return "no"


def grade_order(found: dict, picked: list[int]) -> bool:
    built = " ".join(found["shuffled"][index] for index in picked)
    return normalize(built) == normalize(found["de"])


def has_typo(given: str, expected: str) -> bool:
    got, want = normalize(given).split(), normalize(expected).split()
    if len(got) != len(want):
        return False
    changes = [(answer, model) for answer, model in zip(got, want) if answer != model]
    if len(changes) != 1:
        return False
    answer, model = changes[0]
    if len(model) < 4 or not answer.isalpha() or not model.isalpha() or answer in COURSE_WORDS:
        return False
    if len(answer) == len(model):
        indexes = [index for index, pair in enumerate(zip(answer, model)) if pair[0] != pair[1]]
        first = indexes[0]
        if len(indexes) == 1:
            return len(model) >= 5 and 0 < first < len(model) - 1
        return indexes == [first, first + 1] and answer[first:first + 2] == model[first:first + 2][::-1]
    if abs(len(answer) - len(model)) != 1:
        return False
    longer, shorter = (answer, model) if len(answer) > len(model) else (model, answer)
    return any(longer[:index] + longer[index + 1:] == shorter and (
        index < len(shorter) or longer[-1] == longer[-2] or longer[-1] not in "enst"
    ) for index in range(len(longer)))
