from __future__ import annotations

from datetime import date

GOALS = {
    "office": "Anmeldung и ведомства",
    "flat": "квартира",
    "doctor": "врач",
    "work": "работа",
    "shop": "магазин и кафе",
    "transport": "транспорт",
}

GOAL_PHRASES = {
    "office": (
        ("Ich möchte mich anmelden.", "Я хочу зарегистрироваться по адресу."),
        ("Welche Unterlagen brauche ich?", "Какие документы мне нужны?"),
        ("Ich habe einen Termin um zehn Uhr.", "У меня запись на десять часов."),
        ("Können Sie das bitte langsam wiederholen?", "Можете, пожалуйста, медленно повторить?"),
    ),
    "flat": (
        ("Ist die Wohnung noch frei?", "Квартира ещё свободна?"),
        ("Wie hoch sind die Nebenkosten?", "Сколько составляют коммунальные платежи?"),
        ("Die Heizung funktioniert nicht.", "Отопление не работает."),
        ("Wann kann ich die Wohnung besichtigen?", "Когда можно посмотреть квартиру?"),
    ),
    "doctor": (
        ("Ich brauche einen Termin, bitte.", "Мне нужна запись, пожалуйста."),
        ("Ich habe seit gestern Fieber.", "У меня со вчерашнего дня температура."),
        ("Mir tut der Hals weh.", "У меня болит горло."),
        ("Brauche ich ein Rezept?", "Мне нужен рецепт?"),
    ),
    "work": (
        ("Ich fange morgen um acht an.", "Я начинаю завтра в восемь."),
        ("Können Sie mir das kurz erklären?", "Можете мне это коротко объяснить?"),
        ("Ich bin heute krank.", "Я сегодня болею."),
        ("Wann ist die Besprechung?", "Когда совещание?"),
    ),
    "shop": (
        ("Ich zahle mit Karte.", "Я плачу картой."),
        ("Brauchen Sie eine Tüte?", "Вам нужен пакет?"),
        ("Einen Kaffee zum Mitnehmen, bitte.", "Кофе с собой, пожалуйста."),
        ("Wo finde ich die Milch?", "Где найти молоко?"),
    ),
    "transport": (
        ("Eine Fahrkarte nach Mitte, bitte.", "Один билет до Митте, пожалуйста."),
        ("Wo muss ich umsteigen?", "Где мне пересесть?"),
        ("Fährt dieser Bus zum Bahnhof?", "Этот автобус идёт до вокзала?"),
        ("Der Zug hat Verspätung.", "Поезд опаздывает."),
    ),
}

SCENARIOS = {
    "anmeldung": {
        "title": "Anmeldung в Bürgeramt",
        "goal": "office",
        "role": "Sachbearbeiterin im Bürgeramt, freundlich, aber knapp",
        "task_ru": "Представьте, что пришли зарегистрироваться по новому адресу. Объясните цель визита, предъявите запрошенные документы и ответьте на вопросы сотрудницы.",
        "register": "Sie",
        "voice": "female",
    },
    "viewing": {
        "title": "Просмотр квартиры",
        "goal": "flat",
        "role": "Vermieter Herr Braun, zeigt eine Zweizimmerwohnung",
        "task_ru": "Вы осматриваете квартиру. Спросите об аренде, залоге и дополнительных расходах, затем уточните, когда можно въехать.",
        "register": "Sie",
        "voice": "male",
    },
    "doctor": {
        "title": "Запись к врачу по телефону",
        "goal": "doctor",
        "role": "Arzthelferin am Telefon in einer Hausarztpraxis",
        "task_ru": "Вы звоните в кабинет врача. Коротко объясните, что беспокоит, и договоритесь о подходящем времени приёма.",
        "register": "Sie",
        "voice": "female",
    },
    "checkout": {
        "title": "Касса в супермаркете",
        "goal": "shop",
        "role": "Kassierer im Supermarkt",
        "task_ru": "Ваши покупки уже на кассе. Скажите, что хотите оплатить картой, и ответьте, нужны ли вам пакет и чек.",
        "register": "Sie",
        "voice": "male",
    },
    "cafe": {
        "title": "Заказ в кафе",
        "goal": "shop",
        "role": "Kellnerin in einem Café",
        "task_ru": "Вы зашли в кафе. Закажите напиток и что-нибудь поесть, уточните цену и попросите счёт.",
        "register": "Sie",
        "voice": "female",
    },
    "ticket": {
        "title": "Вокзал: билет и пересадка",
        "goal": "transport",
        "role": "Mitarbeiter am Schalter der Deutschen Bahn",
        "task_ru": "Вы у билетной кассы. Купите билет и уточните, с какого пути отправляется поезд и где нужно пересесть.",
        "register": "Sie",
        "voice": "male",
    },
    "colleague": {
        "title": "Первый день на работе",
        "goal": "work",
        "role": "Kollegin Lena, duzt alle im Team",
        "task_ru": "Это ваш первый день в команде. Представьтесь коллеге, немного расскажите о себе и спросите о рабочем дне.",
        "register": "du",
        "voice": "female",
    },
    "neighbor": {
        "title": "Сосед на лестнице",
        "goal": "flat",
        "role": "Nachbar Herr Schulz aus dem dritten Stock",
        "task_ru": "Вы встретили соседа на лестнице. Представьтесь и расспросите, как в доме сортируют мусор и когда соблюдают тишину.",
        "register": "Sie",
        "voice": "male",
    },
}


def parse_goals(raw: str | None) -> list[str]:
    if not raw:
        return []
    return [key for key in raw.split(",") if key in GOALS]


def ordered_scenarios(goals: list[str]) -> list[str]:
    keys = list(SCENARIOS)
    return sorted(keys, key=lambda key: (SCENARIOS[key]["goal"] not in goals, keys.index(key)))


def goal_phrase(goals: list[str], day: date) -> tuple[str, str, str] | None:
    if not goals:
        return None
    goal = goals[day.toordinal() % len(goals)]
    phrases = GOAL_PHRASES[goal]
    de, ru = phrases[day.toordinal() % len(phrases)]
    return GOALS[goal], de, ru
