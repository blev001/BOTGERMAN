from __future__ import annotations

import re
from collections import defaultdict
from datetime import datetime, time, timedelta, timezone

from app import cards
from app.course import BY_ID
from app.db import Database
from app.miniapp_dialogues import DIALOGUES

# Irregular and common noun forms that occur in the course.
PLURALS = {
    "das Brot": "Brote", "das Ei": "Eier", "der Apfel": "Äpfel", "die Suppe": "Suppen",
    "die Jacke": "Jacken", "die Hose": "Hosen", "der Rucksack": "Rucksäcke",
    "der Laptop": "Laptops", "das Handy": "Handys", "der Schlüssel": "Schlüssel",
    "der Umschlag": "Umschläge", "das Paket": "Pakete", "der Kugelschreiber": "Kugelschreiber",
    "das Buch": "Bücher", "der Kalender": "Kalender", "die Uhr": "Uhren",
    "das Fenster": "Fenster", "die Tür": "Türen", "das Sofa": "Sofas", "das Bett": "Betten",
    "der Stuhl": "Stühle", "der Zug": "Züge", "der Bus": "Busse", "das Fahrrad": "Fahrräder",
    "das Auto": "Autos", "die Straßenbahn": "Straßenbahnen", "die Brücke": "Brücken",
    "das Haus": "Häuser", "das Zimmer": "Zimmer", "der Tisch": "Tische", "der Hund": "Hunde",
    "die Katze": "Katzen", "das Pferd": "Pferde", "der Mann": "Männer", "die Frau": "Frauen",
    "das Kind": "Kinder", "die Wohnung": "Wohnungen", "die Schule": "Schulen",
    "die Straße": "Straßen", "die Stadt": "Städte", "der Bahnhof": "Bahnhöfe",
    "das Ticket": "Tickets", "die Karte": "Karten", "der Preis": "Preise",
    "der Laden": "Läden", "die Bäckerei": "Bäckereien",
    "die Brezel": "Brezeln", "der Arzt": "Ärzte", "die Ärztin": "Ärztinnen",
    "der Termin": "Termine", "die Rechnung": "Rechnungen", "das Hotel": "Hotels",
    "der Freund": "Freunde", "die Freundin": "Freundinnen", "die Nacht": "Nächte",
    "der Tag": "Tage", "die Woche": "Wochen", "das Jahr": "Jahre", "das Wort": "Wörter",
    "die Frage": "Fragen", "die Antwort": "Antworten", "der Satz": "Sätze",
    "das Amt": "Ämter", "das Angebot": "Angebote", "das Anschreiben": "Anschreiben",
    "das Argument": "Argumente", "das Bad": "Bäder", "das Bein": "Beine", "das Bild": "Bilder",
    "das Bürgeramt": "Bürgerämter", "das Dokument": "Dokumente", "das Finanzamt": "Finanzämter",
    "das Formular": "Formulare", "das Geburtsdatum": "Geburtsdaten", "das Gehalt": "Gehälter",
    "das Gerät": "Geräte", "das Geschenk": "Geschenke", "das Gleis": "Gleise", "das Konto": "Konten",
    "das Missverständnis": "Missverständnisse", "das Rauchverbot": "Rauchverbote", "das Rezept": "Rezepte",
    "das Schlafzimmer": "Schlafzimmer", "das Vorstellungsgespräch": "Vorstellungsgespräche",
    "das Wartezimmer": "Wartezimmer", "das Wochenende": "Wochenenden", "das Wohnzimmer": "Wohnzimmer",
    "das Zertifikat": "Zertifikate", "das Zeugnis": "Zeugnisse", "das Ziel": "Ziele",
    "der Abholschein": "Abholscheine", "der Anhang": "Anhänge", "der Anrufbeantworter": "Anrufbeantworter",
    "der Antrag": "Anträge", "der Arbeitgeber": "Arbeitgeber", "der Arbeitsvertrag": "Arbeitsverträge",
    "der Aufenthaltstitel": "Aufenthaltstitel", "der Ausweis": "Ausweise", "der Auszug": "Auszüge",
    "der Balkon": "Balkone", "der Bauch": "Bäuche", "der Beitrag": "Beiträge", "der Bescheid": "Bescheide",
    "der Betreff": "Betreffe", "der Brief": "Briefe", "der Briefkasten": "Briefkästen", "der Bruder": "Brüder",
    "der Buchstabe": "Buchstaben", "der Cent": "Cent", "der Chef": "Chefs",
    "der Elternabend": "Elternabende", "der Feierabend": "Feierabende", "der Freitag": "Freitage",
    "der Geldautomat": "Geldautomaten", "der Grund": "Gründe", "der Hals": "Hälse",
    "der Handwerker": "Handwerker", "der Hausarzt": "Hausärzte", "der Hausmeister": "Hausmeister",
    "der Job": "Jobs", "der Kassenbon": "Kassenbons", "der Keller": "Keller", "der Kita-Platz": "Kita-Plätze",
    "der Kompromiss": "Kompromisse", "der Kopf": "Köpfe", "der Kostenvoranschlag": "Kostenvoranschläge",
    "der Kühlschrank": "Kühlschränke", "der Lebenslauf": "Lebensläufe", "der Mietvertrag": "Mietverträge",
    "der Mittwoch": "Mittwoche", "der Monat": "Monate", "der Montag": "Montage", "der Nachbar": "Nachbarn",
    "der Nachname": "Nachnamen", "der Nachteil": "Nachteile", "der Name": "Namen", "der Pass": "Pässe",
    "der Plan": "Pläne", "der Ratschlag": "Ratschläge", "der Regenschirm": "Regenschirme",
    "der Rücken": "Rücken", "der Schalter": "Schalter", "der Schrank": "Schränke", "der Sohn": "Söhne",
    "der Stau": "Staus", "der Steuerberater": "Steuerberater", "der Streik": "Streiks", "der Teppich": "Teppiche",
    "der Umzug": "Umzüge", "der Urlaub": "Urlaube", "der Urlaubsanspruch": "Urlaubsansprüche",
    "der Vater": "Väter", "der Vermieter": "Vermieter", "der Vertrag": "Verträge", "der Vorname": "Vornamen",
    "der Vorschlag": "Vorschläge", "der Vorteil": "Vorteile", "der Wasserhahn": "Wasserhähne",
    "der Wetterbericht": "Wetterberichte", "der Wunsch": "Wünsche", "der Zahn": "Zähne",
    "die Adresse": "Adressen", "die Ampel": "Ampeln", "die Ankunft": "Ankünfte", "die Anmeldung": "Anmeldungen",
    "die Anrede": "Anreden", "die Anzeige": "Anzeigen", "die Apotheke": "Apotheken", "die Arbeit": "Arbeiten",
    "die Ausbildung": "Ausbildungen", "die Auswahl": "Auswahlen", "die Bankkarte": "Bankkarten",
    "die Behörde": "Behörden", "die Bescheinigung": "Bescheinigungen", "die Besprechung": "Besprechungen",
    "die Bewerbung": "Bewerbungen", "die Biotonne": "Biotonnen", "die Briefmarke": "Briefmarken",
    "die Ecke": "Ecken", "die Einladung": "Einladungen", "die Einschulung": "Einschulungen",
    "die Erfahrung": "Erfahrungen", "die Erkältung": "Erkältungen", "die Fahrkarte": "Fahrkarten",
    "die Feier": "Feiern", "die Flasche": "Flaschen", "die Frist": "Fristen", "die Garantie": "Garantien",
    "die Gebühr": "Gebühren", "die Gehaltserhöhung": "Gehaltserhöhungen", "die Größe": "Größen",
    "die Haftpflichtversicherung": "Haftpflichtversicherungen", "die Haltestelle": "Haltestellen",
    "die Hausaufgabe": "Hausaufgaben", "die Hausnummer": "Hausnummern", "die Hausordnung": "Hausordnungen",
    "die Hausratversicherung": "Hausratversicherungen", "die Hausverwaltung": "Hausverwaltungen",
    "die Heizung": "Heizungen", "die Hilfe": "Hilfen", "die Hochzeit": "Hochzeiten", "die IBAN": "IBANs",
    "die Kaltmiete": "Kaltmieten", "die Kasse": "Kassen", "die Kaution": "Kautionen", "die Kita": "Kitas",
    "die Klassenlehrerin": "Klassenlehrerinnen", "die Klingel": "Klingeln", "die Kopie": "Kopien",
    "die Krankenkasse": "Krankenkassen", "die Krankheit": "Krankheiten", "die Krankmeldung": "Krankmeldungen",
    "die Krankschreibung": "Krankschreibungen", "die Küche": "Küchen", "die Kündigung": "Kündigungen",
    "die Kündigungsfrist": "Kündigungsfristen", "die Lampe": "Lampen", "die Meinung": "Meinungen",
    "die Meldebescheinigung": "Meldebescheinigungen", "die Miete": "Mieten", "die Minute": "Minuten",
    "die Mutter": "Mütter", "die Nachbarin": "Nachbarinnen", "die Nachricht": "Nachrichten",
    "die Nachzahlung": "Nachzahlungen", "die Nebenkostenabrechnung": "Nebenkostenabrechnungen",
    "die Nummer": "Nummern", "die Packstation": "Packstationen", "die Pause": "Pausen",
    "die Postleitzahl": "Postleitzahlen", "die Praxis": "Praxen", "die Probezeit": "Probezeiten",
    "die Reklamation": "Reklamationen", "die Reparatur": "Reparaturen", "die Ruhezeit": "Ruhezeiten",
    "die Rückmeldung": "Rückmeldungen", "die Sachbearbeiterin": "Sachbearbeiterinnen",
    "die Schicht": "Schichten", "die Schwester": "Schwestern", "die Schwäche": "Schwächen",
    "die Speisekarte": "Speisekarten", "die Sprache": "Sprachen", "die Sprachschule": "Sprachschulen",
    "die Steckdose": "Steckdosen", "die Stelle": "Stellen", "die Steuer-ID": "Steuer-IDs",
    "die Steuererklärung": "Steuererklärungen", "die Steuerklasse": "Steuerklassen", "die Stunde": "Stunden",
    "die Stärke": "Stärken", "die Tablette": "Tabletten", "die Tasche": "Taschen",
    "die Telefonnummer": "Telefonnummern", "die Tochter": "Töchter", "die Tüte": "Tüten",
    "die U-Bahn": "U-Bahnen", "die Umkleidekabine": "Umkleidekabinen", "die Verlängerung": "Verlängerungen",
    "die Vermieterin": "Vermieterinnen", "die Versichertenkarte": "Versichertenkarten",
    "die Verspätung": "Verspätungen", "die Wand": "Wände", "die Waschmaschine": "Waschmaschinen",
    "die Wohnungsgeberbestätigung": "Wohnungsgeberbestätigungen", "die Zeit": "Zeiten", "die Zeitung": "Zeitungen",
    "die Öffnungszeit": "Öffnungszeiten", "die Überstunde": "Überstunden", "die Überweisung": "Überweisungen",
}

# Transfer exercises cover the most common grammar contrasts with fresh sentences.
TRANSFER = {
    "l17": ("В мужском роде в Akkusativ der меняется на den.", (
        ("Я вижу собаку.", "Ich sehe den Hund."),
        ("Мы покупаем стул.", "Wir kaufen den Stuhl."),
        ("Она ищет ключ.", "Sie sucht den Schlüssel."),
    )),
    "a2l04": ("В Dativ мужской и средний род требуют dem, женский род — der.", (
        ("Я говорю с врачом.", "Ich spreche mit dem Arzt."),
        ("Мы едем на автобусе.", "Wir fahren mit dem Bus."),
        ("Она говорит с соседкой.", "Sie spricht mit der Nachbarin."),
    )),
    "l29": ("В главном предложении спрягаемый глагол стоит на втором месте.", (
        ("Сегодня я покупаю хлеб. Начни с Heute.", "Heute kaufe ich Brot."),
        ("Завтра мы едем в Берлин. Начни с Morgen.", "Morgen fahren wir nach Berlin."),
        ("В семь я встаю. Начни с Um sieben.", "Um sieben stehe ich auf."),
    )),
    "a2l13": ("После weil в придаточном спрягаемый глагол уходит в конец.", (
        ("Я остаюсь дома, потому что я болею.", "Ich bleibe zu Hause, weil ich krank bin."),
        ("Мы идём пешком, потому что автобус не едет.", "Wir gehen zu Fuß, weil der Bus nicht fährt."),
        ("Я пью воду, потому что хочу пить.", "Ich trinke Wasser, weil ich Durst habe."),
    )),
}


async def init_personal_words(database: Database) -> None:
    await database.db.execute("""
        CREATE TABLE IF NOT EXISTS miniapp_words (
            telegram_id INTEGER NOT NULL REFERENCES users(telegram_id),
            source TEXT NOT NULL,
            entry INTEGER NOT NULL,
            PRIMARY KEY (telegram_id, source, entry)
        )
    """)


def word_source(source: str) -> list[dict]:
    if source.startswith("dialogue:"):
        scene = DIALOGUES.get(source.removeprefix("dialogue:"))
        if not scene:
            return []
        return [
            {"de": step["sample"], "ru": step["prompt"], "example": step["reply"], "title": scene["title"]}
            for step in scene["steps"]
        ]
    lesson = BY_ID.get(source)
    if not lesson:
        return []
    parent = BY_ID.get(lesson.get("parent_id"), lesson)
    bank = [*lesson["examples"], *parent["examples"]]
    if lesson.get("encounter"):
        bank.append({"de": lesson["encounter"][1]})
    result = []
    for word in parent["vocab"]:
        german = word["de"]
        article, _, noun = german.partition(" ")
        term = noun if article in ("der", "die", "das") else german
        pattern = rf"(?<!\w){re.escape(term)}(?!\w)"
        example = next((item["de"] for item in bank if re.search(pattern, item["de"], re.IGNORECASE)), "")
        result.append({**word, "example": example, "title": lesson["title_ru"],
                       "plural": "die " + PLURALS[german] if german in PLURALS else ""})
    return result


async def personal_words(database: Database, telegram_id: int, source: str | None = None) -> list[dict]:
    cursor = await database.db.execute(
        "SELECT source, entry FROM miniapp_words WHERE telegram_id=? ORDER BY rowid DESC", (telegram_id,),
    )
    keys = [(row["source"], row["entry"]) for row in await cursor.fetchall()]
    if source is not None:
        saved = set(keys)
        return [{**word, "source": source, "entry": i, "saved": (source, i) in saved}
                for i, word in enumerate(word_source(source))]
    result = []
    sources: dict[str, list[dict]] = {}
    for key, index in keys:
        if key not in sources:
            sources[key] = word_source(key)
        if 0 <= index < len(sources[key]):
            result.append({**sources[key][index], "source": key, "entry": index, "saved": True})
    return result


async def save_word(database: Database, telegram_id: int, source: str, entry: int, saved: bool) -> None:
    sql = ("INSERT OR IGNORE INTO miniapp_words (telegram_id, source, entry) VALUES (?, ?, ?)" if saved else
           "DELETE FROM miniapp_words WHERE telegram_id=? AND source=? AND entry=?")
    await database.db.execute(sql, (telegram_id, source, entry))
    await database.db.commit()


def transfer_cards(topic: str) -> dict:
    if topic not in TRANSFER:
        return {}
    rule, examples = TRANSFER[topic]
    return {
        f"transfer.{topic}.{index}": {"id": f"transfer.{topic}.{index}", "kind": "type",
                                    "lesson_id": None, "topic": topic, "prompt": ru, "ru": ru, "de": de, "rule": rule}
        for index, (ru, de) in enumerate(examples)
    }


def transfer_card(uid: str) -> dict | None:
    return transfer_cards(uid.split(".")[1]).get(uid) if uid.startswith("transfer.") else None


def card_topic(item: dict) -> str | None:
    if item.get("topic"):
        return item["topic"]
    lesson = BY_ID.get(item["lesson_id"])
    return (lesson.get("parent_id") or lesson["id"]) if lesson else None


async def weekly_skills(database: Database, telegram_id: int, now: datetime) -> list[dict]:
    def boundary(days: int) -> str:
        day = now.date() - timedelta(days=days)
        return datetime.combine(day, time.min, now.tzinfo).astimezone(timezone.utc).isoformat()

    cursor = await database.db.execute("""
        SELECT question_id, created_at >= ? AS current, SUM(is_correct) AS correct, COUNT(*) AS total
        FROM attempts WHERE telegram_id=? AND created_at>=? AND created_at<?
        GROUP BY question_id, current
    """, (boundary(6), telegram_id, boundary(13), boundary(-1)))
    skills = {}
    for row in await cursor.fetchall():
        uid = row["question_id"]
        item = cards.card(uid) or transfer_card(uid)
        if not item or not (topic := card_topic(item)):
            continue
        skill = skills.setdefault(topic, {"id": topic, "title": BY_ID[topic]["title_ru"],
            "current": {"correct": 0, "total": 0}, "previous": {"correct": 0, "total": 0}})
        week = skill["current" if row["current"] else "previous"]
        week["correct"] += row["correct"]
        week["total"] += row["total"]
    return sorted(skills.values(), key=lambda entry: (not entry["current"]["total"], entry["title"]))


async def error_cards(database: Database, telegram_id: int, lesson_cards) -> tuple[list[str], dict, str]:
    cursor = await database.db.execute("""
        WITH last_correct AS (
            SELECT question_id, MAX(id) AS id FROM attempts
            WHERE telegram_id=? AND is_correct=1 GROUP BY question_id
        )
        SELECT missed.question_id, COUNT(*) AS misses, MAX(missed.id) AS latest
        FROM attempts AS missed LEFT JOIN last_correct AS ok USING(question_id)
        WHERE missed.telegram_id=? AND missed.is_correct=0 AND missed.id > COALESCE(ok.id, 0)
        GROUP BY missed.question_id
        ORDER BY misses DESC, latest DESC
    """, (telegram_id, telegram_id))
    topics = defaultdict(list)
    for row in await cursor.fetchall():
        item = cards.card(row["question_id"])
        if item and (topic := card_topic(item)):
            topics[topic].append((row["question_id"], row["misses"], row["latest"]))
    if not topics:
        return [], {}, ""
    topic, missed = max(topics.items(), key=lambda pair: (
        sum(row[1] for row in pair[1]), max(row[2] for row in pair[1]),
    ))
    title = BY_ID[topic]["title_ru"]
    first = missed[0][0]
    if topic in TRANSFER:
        custom = transfer_cards(topic)
        # Retry the original once to clear it from the error queue, then apply the rule to fresh phrases.
        return [first, *custom], custom, title
    related = lesson_cards(cards.card(first)["lesson_id"])
    ids = list(dict.fromkeys([*(item[0] for item in missed), *related]))[:3]
    return ids, {}, title


def focused_error_cards(topic: str, missed: list[str], lesson_cards) -> tuple[list[str], dict, str | None]:
    custom = transfer_cards(topic)
    if custom:
        first, second, later = custom
        return [*missed[:1], first, second], custom, later
    units = [lesson["id"] for lesson in BY_ID.values() if lesson.get("parent_id") == topic]
    source = cards.card(missed[0])["lesson_id"] if missed else None
    related = [uid for lesson in units or [topic] if lesson != source for uid in lesson_cards(lesson)]
    related = [uid for uid in related if uid not in missed]
    if source and len(related) < 3:
        related += [uid for uid in lesson_cards(source) if uid not in missed and uid not in related]
    ids = [*missed[:2], *related[:max(1, 3 - len(missed[:2]))]]
    later = next((uid for uid in related if uid not in ids and cards.card(uid)["kind"] != "choice"), None)
    return ids, {}, later


async def saved_word_cards(database: Database, telegram_id: int) -> dict:
    entries = await personal_words(database, telegram_id)
    unique: dict[str, dict] = {}
    for row in entries:
        unique.setdefault(row["de"].casefold(), row)
    custom = {}
    for row in unique.values():
        uid = f"p.word.{row['source']}.{row['entry']}"
        custom[uid] = {"id": uid, "kind": "type", "lesson_id": None, "prompt": row["ru"],
                       "de": row["de"], "ru": row["ru"]}
    return custom
