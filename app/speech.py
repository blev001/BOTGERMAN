from __future__ import annotations

import asyncio
import os
import tempfile
from pathlib import Path

import edge_tts
import imageio_ffmpeg

from app.course import BY_ID

DE_VOICE = "de-DE-KatjaNeural"
RU_VOICE = "ru-RU-SvetlanaNeural"


def script_de(lesson: dict) -> str:
    parts = [lesson["title_de"] + "."]
    parts.extend(item["de"] + "." for item in lesson["vocab"])
    parts.extend(item["de"] for item in lesson["examples"])
    return " ".join(parts)


def script_ru(lesson: dict) -> str:
    parts = [lesson["title_ru"] + "."]
    parts.extend(item["ru"] + "." for item in lesson["vocab"])
    parts.extend(item["ru"] for item in lesson["examples"])
    return " ".join(parts)


async def synthesize(text: str, lang: str, slow: bool) -> bytes:
    voice = DE_VOICE if lang == "de" else RU_VOICE
    rate = "-18%" if slow else "-6%"
    fd, mp3_name = tempfile.mkstemp(suffix=".mp3")
    os.close(fd)
    ogg_name = mp3_name[:-4] + ".ogg"
    try:
        await edge_tts.Communicate(text, voice, rate=rate).save(mp3_name)
        ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
        process = await asyncio.create_subprocess_exec(
            ffmpeg,
            "-y",
            "-i",
            mp3_name,
            "-c:a",
            "libopus",
            "-b:a",
            "48k",
            "-ac",
            "1",
            "-v",
            "error",
            ogg_name,
            stdout=asyncio.subprocess.DEVNULL,
            stderr=asyncio.subprocess.PIPE,
        )
        _, err = await process.communicate()
        if process.returncode != 0:
            detail = err.decode("utf-8", errors="replace")[:300]
            raise RuntimeError(detail or "ffmpeg не собрал голосовое")
        return Path(ogg_name).read_bytes()
    finally:
        for name in (mp3_name, ogg_name):
            try:
                os.remove(name)
            except OSError:
                pass


async def lesson_audio(lesson_id: str, lang: str, audio_dir: Path) -> bytes:
    audio_dir.mkdir(parents=True, exist_ok=True)
    path = audio_dir / f"{lesson_id}-{lang}.ogg"
    if path.exists() and path.stat().st_size > 0:
        return path.read_bytes()
    lesson = BY_ID[lesson_id]
    text = script_de(lesson) if lang == "de" else script_ru(lesson)
    data = await synthesize(text, lang, slow=True)
    path.write_bytes(data)
    return data
