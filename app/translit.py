from __future__ import annotations

import re

_VOWELS = set("aeiouyäöü")
_DEVOICE_BEFORE = set("ptkfsßczx")
_WORD = re.compile(r"[A-Za-zÄÖÜäöüß]+")

_EXCEPTIONS = {
    "woher": "вохер",
    "wohin": "вохин",
    "daher": "дахер",
    "dahin": "дахин",
    "vorher": "форхер",
    "familie": "фамилие",
    "familien": "фамилиен",
    "visum": "визум",
    "video": "видео",
    "november": "новембер",
    "privat": "приват",
    "universität": "университет",
    "service": "сервис",
    "handy": "хэнди",
    "okay": "окей",
    "ok": "окей",
    "job": "джоб",
    "team": "тим",
    "computer": "компьютер",
    "email": "имейл",
    "online": "онлайн",
    "baby": "бэйби",
    "jeans": "джинс",
    "pizza": "пицца",
    "ticket": "тикет",
    "restaurant": "ресторан",
    "chef": "шеф",
    "chefin": "шефин",
    "café": "кафе",
    "cafe": "кафе",
}


def _word(word: str) -> str:
    if len(word) > 1 and word.isupper():
        return word
    w = word.lower()
    if w in _EXCEPTIONS:
        return _EXCEPTIONS[w]
    n = len(w)
    out: list[str] = []
    i = 0

    def at(k: int) -> str:
        return w[k] if 0 <= k < n else ""

    while i < n:
        c = w[i]
        prev = at(i - 1)
        nxt = at(i + 1)
        rest = w[i:]
        if rest.startswith("tsch") and prev != "n":
            out.append("ч")
            i += 4
        elif rest.startswith("sch"):
            out.append("ш")
            i += 3
        elif rest.startswith("chs"):
            out.append("кс")
            i += 3
        elif rest.startswith("ch"):
            if i == 0:
                out.append("ш" if at(2) in ("e", "i") else "к")
            elif prev in "aou" and not (prev == "u" and at(i - 2) in "eä"):
                out.append("х")
            elif at(i + 2) in _VOWELS:
                out.append("х")
            else:
                out.append("хь")
            i += 2
        elif rest == "ig" and i > 0:
            out.append("ихь")
            i += 2
        elif rest[:2] in ("ei", "ey", "ai", "ay"):
            out.append("ай")
            i += 2
        elif rest[:2] in ("eu", "äu"):
            out.append("ой")
            i += 2
        elif rest.startswith("ie"):
            if rest == "ien" and n > 4:
                out.append("иен")
                i += 3
            else:
                out.append("и")
                i += 2
        elif rest.startswith("au"):
            out.append("ау")
            i += 2
        elif c in "aeo" and nxt == c:
            out.append({"a": "а", "e": "э" if i == 0 or prev in _VOWELS else "е", "o": "о"}[c])
            i += 2
        elif c in "eä":
            out.append("э" if i == 0 or prev in _VOWELS else "е")
            i += 1
        elif c == "j":
            pair = {"a": "я", "u": "ю", "o": "йо", "e": "е", "ä": "е", "ü": "ю"}
            if nxt in pair:
                out.append(pair[nxt])
                i += 2
            else:
                out.append("й")
                i += 1
        elif c == "h":
            if prev in _VOWELS and not (nxt in _VOWELS and nxt != "e"):
                pass
            else:
                out.append("х")
            i += 1
        elif c == "s":
            if i == 0 and nxt in ("p", "t"):
                out.append("ш" + ("п" if nxt == "p" else "т"))
                i += 2
            elif nxt == "s":
                out.append("сс")
                i += 2
            elif nxt in _VOWELS and (i == 0 or prev in _VOWELS or prev in "lmnr"):
                out.append("з")
                i += 1
            else:
                out.append("с")
                i += 1
        elif c == "t":
            if rest.startswith("tion"):
                out.append("цион")
                i += 4
            elif nxt in ("h", "z"):
                out.append("т" if nxt == "h" else "ц")
                i += 2
            else:
                out.append("т")
                i += 1
        elif c == "d" and nxt == "t":
            out.append("т")
            i += 2
        elif c in "bdg":
            voiceless = nxt == "" or nxt in _DEVOICE_BEFORE
            if c == "g" and prev == "n":
                voiceless = False
            out.append({"b": "пб", "d": "тд", "g": "кг"}[c][0 if voiceless else 1])
            i += 1
        elif c == "c":
            if nxt == "k":
                out.append("к")
                i += 2
            else:
                out.append("ц" if nxt in ("e", "i", "ä") else "к")
                i += 1
        elif c == "p" and nxt == "h":
            out.append("ф")
            i += 2
        elif c == "q" and nxt == "u":
            out.append("кв")
            i += 2
        elif c == "r" and nxt == "h":
            out.append("р")
            i += 2
        elif c == "l":
            out.append("ль" if nxt == "" or (nxt not in _VOWELS and nxt != "l") else "л")
            i += 1
        else:
            out.append(
                {
                    "a": "а", "i": "и", "o": "о", "u": "у", "ö": "ё", "ü": "ю", "y": "ю",
                    "ß": "с", "z": "ц", "v": "ф", "w": "в", "f": "ф", "p": "п", "k": "к",
                    "x": "кс", "q": "к", "m": "м", "n": "н", "r": "р",
                }.get(c, c)
            )
            i += 1
    return "".join(out)


def transcribe(text: str) -> str:
    return _WORD.sub(lambda match: _word(match.group()), text).strip().rstrip(".").strip()


def has_german(text: str) -> bool:
    latin = any("a" <= ch.lower() <= "z" or ch in "äöüÄÖÜß" for ch in text)
    return latin and not any("а" <= ch.lower() <= "я" or ch in "ёЁ" for ch in text)


def with_tr(text: str) -> str:
    return f"{text} [{transcribe(text)}]" if has_german(text) else text


def tr_line(text: str) -> str:
    return f"[{transcribe(text)}]" if has_german(text) else ""


def de_block(text: str) -> str:
    line = tr_line(text)
    return f"{text}\n{line}" if line else text
