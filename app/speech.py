from __future__ import annotations

import asyncio
import os
import tempfile
import wave
from collections import OrderedDict
from pathlib import Path

import edge_tts
import imageio_ffmpeg

from app.course import BY_ID

EN_VOICE = "en-US-JennyNeural"
DE_VOICE = "de-DE-KatjaNeural"
DE_MALE = "de-DE-ConradNeural"
RU_VOICE = "ru-RU-SvetlanaNeural"
AUDIO_VERSION = "v3"
SLOW = "-25%"
NORMAL = "-6%"


def script_mix(lesson: dict) -> list[tuple[str, str]]:
    if lesson.get("parent_id"):
        return [(item["de"], item["ru"]) for item in lesson["examples"]]
    pairs = [(lesson["title_de"] + ".", lesson["title_ru"] + "."), (lesson["grammar_de"], lesson["grammar_ru"])]
    pairs.extend((item["de"] + ".", item["ru"] + ".") for item in lesson["vocab"])
    pairs.extend((item["de"], item["ru"]) for item in lesson["examples"])
    return pairs


def item_text(lesson: dict, key: str) -> tuple[str, str] | None:
    if len(key) < 2 or not key[1:].isdigit():
        return None
    index = int(key[1:])
    pool = lesson["vocab"] if key[0] == "v" else lesson["examples"] if key[0] == "e" else None
    if pool is None or index >= len(pool):
        return None
    return pool[index]["de"], pool[index]["ru"]


async def _ffmpeg(args: list[str], *, timeout: float | None = None) -> None:
    process = await asyncio.create_subprocess_exec(
        imageio_ffmpeg.get_ffmpeg_exe(),
        "-y",
        *args,
        "-v",
        "error",
        stdout=asyncio.subprocess.DEVNULL,
        stderr=asyncio.subprocess.PIPE,
    )
    try:
        _, err = await asyncio.wait_for(process.communicate(), timeout)
    except (asyncio.TimeoutError, asyncio.CancelledError):
        if process.returncode is None:
            process.kill()
        await process.communicate()
        raise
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


async def lesson_voice_wav(audio: bytes, mime: str) -> bytes:
    formats = {"audio/webm": "matroska", "audio/mp4": "mov", "audio/m4a": "mov",
               "audio/ogg": "ogg", "audio/wav": "wav", "audio/mp3": "mp3"}
    with tempfile.TemporaryDirectory() as folder:
        source, target = Path(folder) / "recording", Path(folder) / "voice.wav"
        source.write_bytes(audio)
        try:
            await _ffmpeg(["-protocol_whitelist", "file", "-f", formats[mime], "-i", str(source),
                           "-map", "0:a:0", "-af", "apad=whole_dur=2", "-t", "31", "-ac", "1", "-ar", "16000",
                           "-c:a", "pcm_s16le", str(target)], timeout=8)
            with wave.open(str(target), "rb") as audio_file:
                frames = audio_file.getnframes()
            if not 800 <= frames <= 488000:
                raise ValueError("Запиши короткую реплику продолжительностью до 30 секунд.")
        except (KeyError, OSError, RuntimeError, wave.Error, asyncio.TimeoutError) as error:
            raise ValueError("Не удалось прочитать запись. Запиши ответ ещё раз или напиши его.") from error
        return target.read_bytes()


_OPUS = ["-c:a", "libopus", "-b:a", "48k", "-ac", "1"]


async def synthesize(text: str, lang: str, slow: bool, voice: str | None = None) -> bytes:
    chosen = voice or (DE_VOICE if lang == "de" else RU_VOICE)
    rate = SLOW if slow else NORMAL
    mp3_name = _temp(".mp3")
    ogg_name = mp3_name[:-4] + ".ogg"
    try:
        await edge_tts.Communicate(text, chosen, rate=rate).save(mp3_name)
        await _ffmpeg(["-i", mp3_name, *_OPUS, ogg_name])
        return Path(ogg_name).read_bytes()
    finally:
        _cleanup([mp3_name, ogg_name])


async def _joined(lines: list[tuple[str, str, str]], pause: float) -> bytes:
    names = [_temp(".mp3") for _ in lines]
    ogg_name = _temp(".ogg")
    gate = asyncio.Semaphore(4)

    async def one(name: str, voice: str, text: str, rate: str) -> None:
        async with gate:
            await edge_tts.Communicate(text, voice, rate=rate).save(name)

    try:
        await asyncio.gather(
            *(one(name, voice, text, rate) for name, (voice, text, rate) in zip(names, lines))
        )
        inputs: list[str] = []
        chain = []
        for index, name in enumerate(names):
            inputs.extend(["-i", name])
            chain.append(f"[{index}:a]apad=pad_dur={pause}[a{index}]")
        joined = "".join(f"[a{index}]" for index in range(len(names)))
        graph = ";".join(chain) + f";{joined}concat=n={len(names)}:v=0:a=1[out]"
        await _ffmpeg([*inputs, "-filter_complex", graph, "-map", "[out]", *_OPUS, ogg_name])
        return Path(ogg_name).read_bytes()
    finally:
        _cleanup([*names, ogg_name])


async def synthesize_dialog(lines: list[tuple[str, str]]) -> bytes:
    return await _joined([(voice, text, "-10%") for voice, text in lines], 0.5)


async def synthesize_pairs(pairs: list[tuple[str, str]], slow: bool) -> bytes:
    lines: list[tuple[str, str, str]] = []
    for german, russian in pairs:
        if german.strip():
            lines.append((DE_VOICE, german, SLOW if slow else NORMAL))
        if russian.strip():
            lines.append((RU_VOICE, russian, NORMAL))
    return await _joined(lines, 0.6)


# Голосовые не пишутся на диск: на маленьком сервере папка быстро забивается.
# В памяти держим только последние записи, и не больше этого объёма.
CACHE_LIMIT = 8 * 1024 * 1024
_cache: OrderedDict[str, bytes] = OrderedDict()
_cache_bytes = 0


def _store(key: str, data: bytes, limit: int = CACHE_LIMIT) -> None:
    global _cache_bytes
    if len(data) > limit:
        previous = _cache.pop(key, None)
        if previous is not None:
            _cache_bytes -= len(previous)
        return
    previous = _cache.pop(key, None)
    if previous is not None:
        _cache_bytes -= len(previous)
    _cache[key] = data
    _cache_bytes += len(data)
    while _cache and _cache_bytes > limit:
        _, old = _cache.popitem(last=False)
        _cache_bytes -= len(old)


async def remember(key: str, make) -> bytes:
    hit = _cache.get(key)
    if hit is not None:
        _cache.move_to_end(key)
        return hit
    data = await make()
    _store(key, data)
    return data


async def web_audio(text: str, slow: bool, lang: str = "de") -> bytes:
    voice = {"de": DE_VOICE, "en": EN_VOICE}[lang]

    async def make() -> bytes:
        audio = bytearray()
        async for part in edge_tts.Communicate(text, voice, rate=SLOW if slow else NORMAL).stream():
            if part["type"] == "audio":
                audio.extend(part["data"])
        return bytes(audio)

    return await remember(f"web:{voice}:{slow}:{text}", make)


async def lesson_audio(lesson_id: str) -> bytes:
    pairs = script_mix(BY_ID[lesson_id])

    async def make() -> bytes:
        return await synthesize_pairs(pairs, slow=True)

    return await remember(f"lesson:{lesson_id}:{AUDIO_VERSION}", make)


async def item_audio(lesson_id: str, key: str, slow: bool) -> bytes:
    found = item_text(BY_ID[lesson_id], key)
    if found is None:
        raise KeyError(key)
    speed = "s" if slow else "n"

    async def make() -> bytes:
        return await synthesize(found[0], "de", slow=slow)

    return await remember(f"item:{lesson_id}:{key}:{speed}", make)


async def card_audio(card: dict, slow: bool) -> bytes:
    speed = "s" if slow else "n"

    async def make() -> bytes:
        return await synthesize(card["de"], "de", slow=slow)

    return await remember(f"card:{card['id']}:{speed}", make)
