from __future__ import annotations

import asyncio
import os
import tempfile
from pathlib import Path

import edge_tts
import imageio_ffmpeg

from app.course import BY_ID

DE_VOICE = "de-DE-KatjaNeural"
DE_MALE = "de-DE-ConradNeural"
RU_VOICE = "ru-RU-SvetlanaNeural"
AUDIO_VERSION = "v2"


def script_de(lesson: dict) -> str:
    parts = [lesson["title_de"] + ".", lesson["grammar_de"]]
    parts.extend(item["de"] + "." for item in lesson["vocab"])
    parts.extend(item["de"] for item in lesson["examples"])
    return " ".join(parts)


def script_ru(lesson: dict) -> str:
    parts = [lesson["title_ru"] + ".", lesson["grammar_ru"]]
    parts.extend(item["ru"] + "." for item in lesson["vocab"])
    parts.extend(item["ru"] for item in lesson["examples"])
    return " ".join(parts)


def item_text(lesson: dict, key: str) -> tuple[str, str] | None:
    if len(key) < 2 or not key[1:].isdigit():
        return None
    index = int(key[1:])
    pool = lesson["vocab"] if key[0] == "v" else lesson["examples"] if key[0] == "e" else None
    if pool is None or index >= len(pool):
        return None
    return pool[index]["de"], pool[index]["ru"]


async def _ffmpeg(args: list[str]) -> None:
    process = await asyncio.create_subprocess_exec(
        imageio_ffmpeg.get_ffmpeg_exe(),
        "-y",
        *args,
        "-v",
        "error",
        stdout=asyncio.subprocess.DEVNULL,
        stderr=asyncio.subprocess.PIPE,
    )
    _, err = await process.communicate()
    if process.returncode != 0:
        detail = err.decode("utf-8", errors="replace")[:300]
        raise RuntimeError(detail or "ffmpeg не собрал голосовое")


def _temp(suffix: str) -> str:
    fd, name = tempfile.mkstemp(suffix=suffix)
    os.close(fd)
    return name


def _cleanup(names: list[str]) -> None:
    for name in names:
        try:
            os.remove(name)
        except OSError:
            pass


_OPUS = ["-c:a", "libopus", "-b:a", "48k", "-ac", "1"]


async def synthesize(text: str, lang: str, slow: bool, voice: str | None = None) -> bytes:
    chosen = voice or (DE_VOICE if lang == "de" else RU_VOICE)
    rate = "-25%" if slow else "-6%"
    mp3_name = _temp(".mp3")
    ogg_name = mp3_name[:-4] + ".ogg"
    try:
        await edge_tts.Communicate(text, chosen, rate=rate).save(mp3_name)
        await _ffmpeg(["-i", mp3_name, *_OPUS, ogg_name])
        return Path(ogg_name).read_bytes()
    finally:
        _cleanup([mp3_name, ogg_name])


async def synthesize_dialog(lines: list[tuple[str, str]]) -> bytes:
    names: list[str] = []
    ogg_name = _temp(".ogg")
    try:
        for voice, text in lines:
            name = _temp(".mp3")
            names.append(name)
            await edge_tts.Communicate(text, voice, rate="-10%").save(name)
        inputs: list[str] = []
        chain = []
        for index, name in enumerate(names):
            inputs.extend(["-i", name])
            chain.append(f"[{index}:a]apad=pad_dur=0.5[a{index}]")
        joined = "".join(f"[a{index}]" for index in range(len(names)))
        graph = ";".join(chain) + f";{joined}concat=n={len(names)}:v=0:a=1[out]"
        await _ffmpeg([*inputs, "-filter_complex", graph, "-map", "[out]", *_OPUS, ogg_name])
        return Path(ogg_name).read_bytes()
    finally:
        _cleanup([*names, ogg_name])


async def cached(path: Path, make) -> bytes:
    path.parent.mkdir(parents=True, exist_ok=True)
    if path.exists() and path.stat().st_size > 0:
        return path.read_bytes()
    data = await make()
    path.write_bytes(data)
    return data


async def lesson_audio(lesson_id: str, lang: str, audio_dir: Path) -> bytes:
    lesson = BY_ID[lesson_id]
    text = script_de(lesson) if lang == "de" else script_ru(lesson)
    return await cached(
        audio_dir / f"{lesson_id}-{lang}-{AUDIO_VERSION}.ogg",
        lambda: synthesize(text, lang, slow=True),
    )


async def item_audio(lesson_id: str, key: str, slow: bool, audio_dir: Path) -> bytes:
    found = item_text(BY_ID[lesson_id], key)
    if found is None:
        raise KeyError(key)
    speed = "s" if slow else "n"
    return await cached(
        audio_dir / f"{lesson_id}-{key}-{speed}.ogg",
        lambda: synthesize(found[0], "de", slow=slow),
    )


async def card_audio(card: dict, slow: bool, audio_dir: Path) -> bytes:
    speed = "s" if slow else "n"
    return await cached(
        audio_dir / f"card-{card['id']}-{speed}.ogg",
        lambda: synthesize(card["de"], "de", slow=slow),
    )
