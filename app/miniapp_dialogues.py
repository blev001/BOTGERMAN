from __future__ import annotations

import json
import re
import unicodedata
from pathlib import Path
from typing import Literal, TypedDict

from app.db import Database


class DialogueStep(TypedDict):
    prompt: str
    sample: str
    alternatives: list[str]
    repair: str
    reply: str


class Dialogue(TypedDict):
    id: str
    level: Literal["A1", "A2", "B1"]
    title: str
    partner: str
    goal: str
    opening: str
    result: str
    steps: list[DialogueStep]


class DialogueTurn(TypedDict):
    user: str
    reply: str
    accepted: bool
    feedback: str


class DialogueState(TypedDict):
    revision: int
    step: int
    completed: bool
    turns: list[DialogueTurn]


DIALOGUES: dict[str, Dialogue] = {
    scene["id"]: scene for scene in json.loads(Path(__file__).with_name("study_dialogues.json").read_text(encoding="utf-8"))
}
MAX_HISTORY = 16


def new_state() -> DialogueState:
    return {"revision": 0, "step": 0, "completed": False, "turns": []}


def matches(step: DialogueStep, message: str) -> bool:
    def normalized(value: str) -> str:
        return " ".join(re.findall(r"\w+", unicodedata.normalize("NFC", value).casefold()))

    return any(normalized(message) == normalized(answer) for answer in [step["sample"], *step["alternatives"]])


def advance(scene: Dialogue, state: DialogueState, message: str, accepted: bool, feedback: str) -> DialogueState:
    step = scene["steps"][state["step"]]
    next_step = state["step"] + int(accepted)
    turn: DialogueTurn = {
        "user": message, "reply": step["reply"] if accepted else step["repair"], "accepted": accepted, "feedback": feedback,
    }
    return {
        "revision": state["revision"] + 1, "step": next_step,
        "completed": state["completed"] or next_step == len(scene["steps"]),
        "turns": [*state["turns"], turn][-MAX_HISTORY:],
    }


async def init_dialogues(database: Database) -> None:
    await database.db.execute(
        """
        CREATE TABLE IF NOT EXISTS miniapp_study_dialogues (
            telegram_id INTEGER NOT NULL REFERENCES users(telegram_id),
            scene TEXT NOT NULL,
            revision INTEGER NOT NULL,
            state TEXT NOT NULL,
            PRIMARY KEY (telegram_id, scene)
        )
        """
    )
    await database.db.commit()


async def dialogue_overview(database: Database, telegram_id: int) -> dict[str, str]:
    cursor = await database.db.execute("SELECT scene,state FROM miniapp_study_dialogues WHERE telegram_id=?", (telegram_id,))
    overview = {}
    for row in await cursor.fetchall():
        state = json.loads(row["state"])
        overview[row["scene"]] = "done" if state["completed"] else "active" if state["turns"] else "new"
    return overview


async def read_dialogue_state(database: Database, telegram_id: int, scene: str) -> DialogueState:
    cursor = await database.db.execute(
        "SELECT state FROM miniapp_study_dialogues WHERE telegram_id=? AND scene=?", (telegram_id, scene),
    )
    row = await cursor.fetchone()
    return json.loads(row["state"]) if row else new_state()


async def save_dialogue_state(database: Database, telegram_id: int, scene: str, state: DialogueState) -> bool:
    cursor = await database.db.execute(
        """
        INSERT INTO miniapp_study_dialogues (telegram_id, scene, revision, state)
        VALUES (?, ?, ?, ?)
        ON CONFLICT (telegram_id, scene) DO UPDATE SET revision=excluded.revision, state=excluded.state
        WHERE miniapp_study_dialogues.revision=excluded.revision-1
        """,
        (telegram_id, scene, state["revision"], json.dumps(state, ensure_ascii=False)),
    )
    await database.db.commit()
    return cursor.rowcount == 1
