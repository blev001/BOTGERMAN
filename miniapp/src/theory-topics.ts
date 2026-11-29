import type {Level} from "./study-data";

type Category = "Основа" | "Глагол и время" | "Падежи и предлоги" | "Порядок слов";
type Example = readonly [german:string, russian:string, why:string];
type Diagram = readonly (readonly [label:string, german:string])[];
export type Topic = {
  id:string;
  level:Level;
  category:Category;
  title:string;
  term:string;
  keywords:string;
  rules:readonly string[];
  examples:readonly Example[];
  notice?:string;
  diagram?:Diagram;
};

export const topics:readonly Topic[] = [
  {
    id:"articles",level:"A1",category:"Основа",title:"Род и артикли",term:"der, die, das · ein, eine",
    keywords:"артикль существительное определенный неопределенный мужской женский средний plural Artikel Genus",
    rules:[
      "У существительного есть род. В именительном падеже der — мужской, die — женский, das — средний. Запоминай слово вместе с артиклем и формой множественного числа.",
      "Когда предмет впервые появляется в разговоре или имеется в виду один из многих, используй ein или eine. Для уже известного или однозначно понятного предмета используй der, die или das.",
    ],
    diagram:[["Мужской","der Tisch"],["Женский","die Tasche"],["Средний","das Buch"],["Множественное число","die Bücher"]],
    examples:[
      ["Da ist ein Hund. Der Hund ist klein.","Там собака. Она маленькая.","Сначала знакомим с собакой, затем говорим о той же собаке."],
      ["Das ist eine Tasche. In der Tasche ist das Buch.","Это сумка. В сумке лежит книга.","Eine вводит новый предмет. Das Buch — книга, о которой уже известно."],
    ],
    notice:"В неопределённом множественном числе артикля нет: Ich kaufe Bücher. Артикль меняется по падежам: der Hund → Ich sehe den Hund.",
  },
  {
    id:"plural",level:"A1",category:"Основа",title:"Множественное число",term:"Plural",
    keywords:"много один число существительные окончание умлаут umlaut",
    rules:["У разных слов разные окончания: -e, -(e)n, -er, -s или без окончания. В некоторых словах меняется гласная: Buch → Bücher. Запоминай форму целиком.","В именительном и винительном падежах определённый артикль множественного числа — die. Во множественном числе нет формы ein."],
    examples:[
      ["Hier sind zwei Bücher.","Здесь две книги.","Buch получает -er и умлаут."],
      ["Die Kinder haben drei Taschen.","У детей три сумки.","Kind → Kinder, Tasche → Taschen."],
    ],
    notice:"В дательном множественного числа часто добавляется -n: mit den Kindern. Если форма уже заканчивается на -n/-s, дополнительное -n не нужно.",
  },
  {
    id:"pronouns",level:"A1",category:"Основа",title:"Личные и притяжательные местоимения",term:"ich, du, Sie · mein, dein",
    keywords:"Personalpronomen Possessivartikel мой твой ваш ее вежливое обращение ihr sein",
    rules:["Личное местоимение заменяет имя или существительное: ich, du, er/sie/es, wir, ihr, sie. Вежливое Sie пишется с заглавной буквы и согласуется как wir/sie во множественном числе.","Mein, dein, sein, ihr, unser, euer, ihr и Ihr показывают принадлежность. Их окончания зависят от рода, числа и падежа предмета, о котором говорим."],
    examples:[
      ["Wo wohnen Sie? — Ich wohne in Berlin.","Где вы живёте? — Я живу в Берлине.","Sie — вежливое «вы», wohnen — форма множественного числа."],
      ["Das ist mein Bruder. Das ist meine Schwester.","Это мой брат. Это моя сестра.","Mein относится к Bruder, meine — к Schwester."],
    ],
    notice:"Различай sie wohnt («она живёт»), sie wohnen («они живут») и Sie wohnen («вы живёте»).",
  },
  {
    id:"present",level:"A1",category:"Глагол и время",title:"Настоящее время и спряжение",term:"Präsens",
    keywords:"настоящее окончания глагол konjugation sprechen lesen fahren du sprichst",
    rules:["У большинства глаголов убери -en от начальной формы и добавь окончание: ich -e, du -st, er/sie/es -t, wir -en, ihr -t, sie/Sie -en.","У некоторых частых глаголов гласная основы меняется у du и er/sie/es. Например, fahren → du fährst, lesen → sie liest."],
    diagram:[["ich","lerne"],["du","lernst"],["er/sie/es","lernt"],["wir / sie / Sie","lernen"],["ihr","lernt"]],
    examples:[
      ["Ich lerne Deutsch. Lernst du auch Deutsch?","Я учу немецкий. Ты тоже учишь немецкий?","Lernen получает -e с ich и -st с du."],
      ["Wir fahren nach Hause. Er fährt nach Berlin.","Мы едем домой. Он едет в Берлин.","В er fährt меняется гласная, у wir её изменение не требуется."],
    ],
    notice:"После основы на -t или -d часто появляется дополнительное e: du arbeitest, er arbeitet.",
  },
  {
    id:"sein-haben",level:"A1",category:"Глагол и время",title:"Глаголы sein и haben",term:"sein · haben",
    keywords:"быть иметь я есть у меня bin bist ist sind seid habe hast hat Hilfsverben",
    rules:["Sein нужен, когда говорим, кто или какой человек, где он находится. Формы: ich bin, du bist, er/sie/es ist, wir sind, ihr seid, sie/Sie sind.","Haben нужен для принадлежности и выражений вроде Hunger haben. Формы: ich habe, du hast, er/sie/es hat, wir haben, ihr habt, sie/Sie haben."],
    examples:[
      ["Ich bin müde, aber wir sind schon zu Hause.","Я устал, но мы уже дома.","Müde и zu Hause употреблены с подходящими формами sein."],
      ["Hast du Zeit? — Ja, ich habe Zeit.","У тебя есть время? — Да, у меня есть время.","С du — hast, с ich — habe."],
    ],
  },
  {
    id:"main",level:"A1",category:"Порядок слов",title:"Глагол на втором месте",term:"Verbzweitstellung · V2",
    keywords:"порядок слов главное предложение инверсия предложение глагол второй Satzbau Satzklammer",
    rules:["В нейтральном утверждении спрягаемая часть глагола занимает вторую позицию. Первой может быть группа слов, например am Montag, или целое придаточное.","Если впереди стоит обстоятельство, подлежащее обычно идёт после глагола. Если у сказуемого две части, неспрягаемая часть обычно идёт к концу."],
    diagram:[["1 · Когда","Am Montag"],["2 · Глагол","fahre"],["Кто","ich"],["Куда","nach Berlin."]],
    examples:[
      ["Ich fahre morgen nach Berlin.","Я завтра еду в Берлин.","На первом месте ich, на втором fahre."],
      ["Morgen muss ich früh aufstehen.","Завтра мне надо рано встать.","Morgen занимает первое место. Muss стоит вторым, aufstehen — в конце."],
    ],
    notice:"Считай позиции, а не отдельные слова: Am frühen Morgen — одна смысловая группа.",
  },
  {
    id:"questions",level:"A1",category:"Порядок слов",title:"Вопросы с вопросительным словом и без него",term:"W-Frage · Ja/Nein-Frage",
    keywords:"вопрос кто что где куда почему как wann wer was warum wie wo wohin Wortstellung",
    rules:["В вопросе да/нет спрягаемый глагол обычно стоит первым: Kommst du?","Если нужно узнать деталь, поставь вопросительное слово первым и глагол вторым: wo — где, wohin — куда, wann — когда, wie — как, warum — почему, wer — кто, was — что."],
    examples:[
      ["Fährt der Zug heute?","Поезд сегодня идёт?","Вопрос начинается с fährt, можно ответить ja или nein."],
      ["Wann fährt der Zug?","Когда отправляется поезд?","Wann запрашивает время. Во второй позиции стоит fährt."],
    ],
    notice:"Wer может сам быть подлежащим: Wer kommt morgen?",
  },
  {
    id:"negative",level:"A1",category:"Порядок слов",title:"Отрицание nicht и kein",term:"Negation",
    keywords:"нет не kein keine keinen nicht отрицание",
    rules:["Kein отрицает существительное с ein или без выраженного артикля: ein Fahrrad → kein Fahrrad. Окончание меняется по роду, числу и падежу.","Nicht отрицает действие, признак или отдельную часть фразы. Перед прилагательным или специально выделенной частью ставь nicht непосредственно перед ней. При отрицании всего простого высказывания nicht часто стоит ближе к концу."],
    examples:[
      ["Ich habe kein Fahrrad.","У меня нет велосипеда.","Отрицание при предмете, который можно назвать ein Fahrrad."],
      ["Das Fahrrad ist nicht teuer. Ich kaufe es nicht.","Велосипед недорогой. Я его не покупаю.","В первой фразе отрицается teuer, во второй — действие."],
    ],
    notice:"В паре nicht heute, sondern morgen отрицается именно «сегодня».",
  },
  {
    id:"nominative-accusative",level:"A1",category:"Падежи и предлоги",title:"Кто действует и на что направлено действие",term:"Nominativ · Akkusativ",
    keywords:"именительный винительный аккузатив номинатив падеж прямое дополнение кого что den einen mich",
    rules:["Nominativ показывает, кто или что выполняет действие. Akkusativ часто обозначает предмет или человека, на которого направлено действие: видеть кого, покупать что.","В Akkusativ явно меняется форма мужского рода: der → den, ein → einen. У die и das формы совпадают с Nominativ."],
    diagram:[["Кто? · Nominativ","Der Hund"],["Действие","sieht"],["Кого? · Akkusativ","den Mann."]],
    examples:[
      ["Der Junge kauft einen Apfel.","Мальчик покупает яблоко.","Der Junge — подлежащее, einen Apfel — прямое дополнение."],
      ["Ich sehe die Frau und das Kind.","Я вижу женщину и ребёнка.","Die Frau и das Kind стоят в Akkusativ, хотя артикли выглядят как в Nominativ."],
    ],
    notice:"После sein существительное, которое называет подлежащее, остаётся в Nominativ: Das ist ein Arzt.",
  },
  {
    id:"modal",level:"A1",category:"Глагол и время",title:"Модальные глаголы",term:"können · müssen · wollen · dürfen · sollen · mögen",
    keywords:"могу надо должен можно хочу уметь modalverben möchte moechte",
    rules:["Модальный глагол выражает возможность, обязанность, желание или разрешение. Спрягается он, а основной глагол обычно уходит в конец в начальной форме без zu.","Können — мочь или уметь, müssen — быть должным по необходимости, sollen — быть должным по поручению или совету, dürfen — иметь разрешение, wollen — хотеть. Любезное möchte удобно для просьбы."],
    examples:[
      ["Ich kann heute nicht kommen.","Я сегодня не могу прийти.","Kann стоит вторым, kommen — в конце."],
      ["Darf ich hier sitzen? — Ja, natürlich.","Можно мне здесь сесть? — Да, конечно.","Darf в начале вопроса, sitzen остаётся начальной формой."],
    ],
    notice:"Du musst nicht gehen — «тебе не обязательно уходить». Du darfst nicht gehen — «тебе нельзя уходить».",
  },
  {
    id:"separable",level:"A1",category:"Глагол и время",title:"Отделяемые приставки",term:"Trennbare Verben",
    keywords:"приставка отделяемый отделяется aufstehen anrufen einkaufen anfangen",
    rules:["В простом главном предложении основа спрягается, а отделяемая приставка ставится в конец. Например, anrufen → ich rufe an.","В начальной форме и в придаточном с глаголом в конце приставка остаётся вместе с основой: anrufen, weil ich anrufe."],
    examples:[
      ["Der Film fängt um acht an.","Фильм начинается в восемь.","An- отделяется от fängt."],
      ["Ich möchte dich morgen anrufen.","Я хочу позвонить тебе завтра.","После möchte стоит начальная форма, поэтому anrufen пишется слитно."],
    ],
    notice:"У be-, ent-, er-, ver- и zer- приставка обычно не отделяется: Ich verstehe dich.",
  },
  {
    id:"imperative",level:"A1",category:"Глагол и время",title:"Просьбы и команды",term:"Imperativ",
    keywords:"императив повелительное наклонение приказ просьба bitte komm kommt kommen sie",
    rules:["К одному знакомому обращайся формой du без местоимения: Komm! К нескольким знакомым — формой ihr без ihr: Kommt!","С вежливым Sie сохрани местоимение после глагола: Kommen Sie bitte herein! У sein формы особые: sei, seid, seien Sie."],
    examples:[
      ["Ruf mich bitte morgen an!","Позвони мне завтра, пожалуйста!","У anrufen приставка остаётся в конце."],
      ["Lesen Sie bitte die Nachricht.","Прочитайте, пожалуйста, сообщение.","Вежливая просьба начинается с Lesen Sie."],
    ],
  },
  {
    id:"dative",level:"A2",category:"Падежи и предлоги",title:"Дательный падеж",term:"Dativ",
    keywords:"датив дательный падеж кому чему dem der den mir dir helfen danken gefallen geben",
    rules:["Dativ часто показывает получателя или адресата. Отдельные глаголы, например helfen, danken, antworten и gefallen, также требуют Dativ.","Определённые артикли в Dativ: dem для мужского и среднего рода, der для женского, den для множественного. В множественном к существительному обычно добавляется -n, если оно ещё не заканчивается на -n или -s."],
    diagram:[["Мужской","dem Mann"],["Женский","der Frau"],["Средний","dem Kind"],["Множественное число","den Kindern"]],
    examples:[
      ["Ich gebe dem Kind das Buch.","Я даю ребёнку книгу.","Dem Kind — кому даю, das Buch — что даю."],
      ["Kannst du mir helfen?","Можешь мне помочь?","Глагол helfen требует Dativ: ich → mir."],
    ],
  },
  {
    id:"fixed-prepositions",level:"A2",category:"Падежи и предлоги",title:"Предлоги с одним падежом",term:"Präpositionen mit Dativ oder Akkusativ",
    keywords:"предлог дательный винительный без с для из к у ab aus außer bei mit nach seit von zu durch für gegen ohne um",
    rules:["Частые предлоги с Dativ: aus, bei, mit, nach, seit, von, zu. Частые предлоги с Akkusativ: durch, für, gegen, ohne, um.","Учи предлог вместе с примером. Например, mit dem Zug — на поезде, für den Zug — для поезда."],
    examples:[
      ["Wir fahren mit dem Zug zur Arbeit.","Мы едем на работу на поезде.","Mit и zu требуют Dativ. Zur = zu der."],
      ["Das Geschenk ist für meinen Bruder.","Подарок для моего брата.","Für требует Akkusativ, поэтому meinen Bruder."],
    ],
    notice:"Предлог aus обычно описывает, откуда выходят или откуда кто-то родом: aus dem Haus, aus Deutschland.",
  },
  {
    id:"two-way",level:"A2",category:"Падежи и предлоги",title:"Где и куда с предлогами места",term:"Wechselpräpositionen · wo? wohin?",
    keywords:"предлоги места двухпадежные направление движение местоположение auf an in hinter neben über unter vor zwischen",
    rules:["У an, auf, hinter, in, neben, über, unter, vor, zwischen в пространственном значении возможны два падежа. Если место отвечает на «где?», нужен Dativ. Если это цель перемещения и ответ на «куда?», нужен Akkusativ.","Наличие движения само по себе падеж не определяет. Если действие происходит внутри указанного места, остаётся Dativ."],
    diagram:[["Куда? · Akkusativ","auf den Tisch"],["Где? · Dativ","auf dem Tisch"]],
    examples:[
      ["Ich lege das Buch auf den Tisch. Das Buch liegt auf dem Tisch.","Я кладу книгу на стол. Книга лежит на столе.","Lege — положение меняется, liegt — положение уже задано."],
      ["Wir gehen an den See. Jetzt sind wir am See.","Мы идём к озеру. Теперь мы у озера.","An den See обозначает цель пути, am See (= an dem See) — место, где мы уже находимся."],
    ],
    notice:"Im = in dem, ins = in das. Для сочетаний вроде warten auf запоминай падеж вместе с глаголом.",
  },
  {
    id:"time-prepositions",level:"A2",category:"Падежи и предлоги",title:"Время с am, im, um, seit и vor",term:"Temporale Präpositionen",
    keywords:"время когда часы дата месяц неделя времен года с тех пор назад seit vor von bis",
    rules:["Um обозначает точное время, am — день или дату, im — месяц или время года. Например, um acht, am Montag, im März.","Seit показывает, с каких пор продолжается действие. Vor обозначает, сколько времени прошло до текущего момента. Для интервала подойдёт von … bis …."],
    examples:[
      ["Am Montag beginnt der Kurs um acht Uhr.","В понедельник курс начинается в восемь часов.","Am привязан к дню, um — к часам."],
      ["Ich wohne seit zwei Jahren hier. Vor zwei Jahren bin ich umgezogen.","Я живу здесь уже два года. Два года назад я переехал.","Seit — продолжающаяся ситуация, vor — момент в прошлом."],
    ],
    notice:"Ночью — in der Nacht или nachts. Утром — am Morgen или morgens.",
  },
  {
    id:"perfect",level:"A2",category:"Глагол и время",title:"Прошедшее разговорное время",term:"Perfekt · Partizip II",
    keywords:"перфект прошедшее причастие второй партицип haben sein gemacht gegangen ge gesprochen",
    rules:["Для рассказа о прошлом в разговоре часто используют Perfekt: подходящая форма haben или sein плюс Partizip II. В главном предложении вспомогательный глагол стоит вторым, а Partizip II обычно в конце.","Большинство глаголов образуют Perfekt с haben. У многих непереходных глаголов перемещения или смены состояния, а также у sein, werden и bleiben, употребляется sein.","Частые формы лучше учить в тройках: machen – machte – gemacht, gehen – ging – gegangen. У глаголов на -ieren и с неотделяемой приставкой нет ge-: studiert, besucht."],
    diagram:[["Кто","Ich"],["Вспомогательный глагол","habe"],["Что","Deutsch"],["Partizip II","gelernt."]],
    examples:[
      ["Ich habe gestern Deutsch gelernt.","Вчера я учил немецкий.","Habe согласуется с ich, gelernt завершает предложение."],
      ["Wir sind früh aufgestanden und nach Hause gefahren.","Мы рано встали и поехали домой.","Для aufstehen и направленного fahren здесь подходит sein."],
    ],
  },
  {
    id:"preterite",level:"A2",category:"Глагол и время",title:"Простое прошедшее время",term:"Präteritum",
    keywords:"претеритум прошедшее war waren hatte konnte musste ging sagte слабый сильный",
    rules:["Präteritum часто встречается в рассказах и письменном повествовании. Формы war, hatte и формы модальных глаголов обычны и в повседневной речи.","У регулярных глаголов появляется -te: ich machte. У сильных часто меняется гласная основы: ich ging, ich las. Учить удобнее вместе с формой Perfekt."],
    examples:[
      ["Ich war krank und konnte nicht kommen.","Я болел и не мог прийти.","War и konnte естественны в разговорном объяснении."],
      ["Sie öffnete das Fenster und sah den Garten.","Она открыла окно и увидела сад.","Öffnete — регулярная форма, sah — форма сильного sehen."],
    ],
  },
  {
    id:"subordinate",level:"A2",category:"Порядок слов",title:"Придаточные с weil, dass и wenn",term:"Nebensatz · Verbletztstellung",
    keywords:"придаточное потому что что если когда подчинительный союз запятая obwohl als weil dass wenn",
    rules:["Weil вводит причину, dass передаёт содержание мысли или речи, wenn вводит условие или повторяющееся время. В обычном придаточном с этими союзами спрягаемый глагол стоит в конце.","Отделяй придаточное запятой. Если оно идёт первым, после запятой в главной части обычно сразу ставится спрягаемый глагол."],
    diagram:[["Главная часть","Ich bleibe zu Hause,"],["Союз","weil"],["Подлежащее","ich"],["Глагол в конце","krank bin."]],
    examples:[
      ["Ich glaube, dass der Zug pünktlich kommt.","Думаю, что поезд придёт вовремя.","Kommt завершает придаточную часть."],
      ["Wenn ich Zeit habe, rufe ich dich an.","Если у меня будет время, я тебе позвоню.","Habe завершает условие, rufe начинает главную часть после запятой."],
    ],
    notice:"Для однократного события в прошлом обычно используется als: Als ich klein war, wohnte ich in Bonn.",
  },
  {
    id:"adjectives",level:"A2",category:"Основа",title:"Окончания прилагательных",term:"Adjektivdeklination",
    keywords:"склонение прилагательных окончания слабое сильное смешанное guter guten gute gutes",
    rules:["Перед существительным прилагательное получает окончание. Оно зависит от падежа, рода и числа, а также от того, какой артикль стоит перед ним.","Если der/die/das уже чётко показывает форму, у прилагательного часто -e или -en: der kleine Hund, mit dem kleinen Hund. После ein в некоторых формах недостающий показатель несёт прилагательное: ein kleiner Hund, ein kleines Haus.","Без артикля прилагательное часто само показывает падеж или род: guter Kaffee, frische Milch, kaltes Wasser."],
    examples:[
      ["Das ist ein kleiner Hund. Ich sehe einen kleinen Hund.","Это маленькая собака. Я вижу маленькую собаку.","Именительный мужской — kleiner, винительный с einen — kleinen."],
      ["Ich trinke gern kaltes Wasser. Das Wasser ist kalt.","Я люблю пить холодную воду. Вода холодная.","Перед существительным нужно окончание -es. После ist форма kalt не меняется."],
    ],
    notice:"В Dativ после определённого или неопределённого артикля у прилагательного всегда -en: mit einer netten Frau, mit dem alten Rad.",
  },
  {
    id:"comparative",level:"A2",category:"Основа",title:"Сравнение прилагательных",term:"Komparativ · Superlativ",
    keywords:"сравнительная превосходная степени лучше больше меньше als wie am besser am besten so wie",
    rules:["Сравнительная степень обычно получает -er. Если есть разница, используй als. Равенство передаётся конструкцией so … wie.","Для превосходной степени после глагола часто подходит am …-(e)sten. У отдельных слов формы особые: gut → besser → am besten, viel → mehr → am meisten."],
    examples:[
      ["Der Zug ist schneller als der Bus.","Поезд быстрее автобуса.","Schneller показывает разницу, поэтому als."],
      ["Der Park ist genauso schön wie der Garten. Am schönsten ist es im Frühling.","Парк так же красив, как сад. Красивее всего весной.","Wie используется при равенстве, am schönsten выделяет максимум."],
    ],
  },
  {
    id:"reflexive",level:"A2",category:"Глагол и время",title:"Возвратные глаголы",term:"Reflexive Verben",
    keywords:"возвратное местоимение себя себе sich mich dich mir freue interessieren waschen",
    rules:["У возвратного глагола есть местоимение, которое относится к подлежащему: ich freue mich, du freust dich, sie freut sich. Для wir и ihr употребляются uns и euch.","Чаще местоимение стоит в Akkusativ. В некоторых конструкциях уже есть прямое дополнение, и возвратное местоимение стоит в Dativ: ich wasche mir die Hände."],
    examples:[
      ["Wir freuen uns auf das Wochenende.","Мы с радостью ждём выходных.","Sich freuen auf употребляется с возвратным местоимением и предлогом auf."],
      ["Ich wasche mir die Hände.","Я мою руки.","Die Hände — прямое дополнение, mir — Dativ."],
    ],
  },
  {
    id:"verb-prepositions",level:"B1",category:"Падежи и предлоги",title:"Глаголы с предлогами",term:"Verben mit Präpositionen · darauf, worauf",
    keywords:"управление ждать интересоваться warten auf denken an sprechen über sich interessieren für da wo wofür daran",
    rules:["Учи глагол сразу с его предлогом и падежом: warten auf + Akkusativ, sprechen mit + Dativ, sich interessieren für + Akkusativ.","Для вопроса о предмете употребляй wo(r) + предлог, для ссылки на него — da(r) + предлог. Перед гласной появляется r. Для людей используй отдельный предлог с кем/кого: auf wen, auf ihn, mit wem."],
    examples:[
      ["Worauf wartest du? — Ich warte auf den Bus.","Чего ты ждёшь? — Я жду автобус.","О предмете спрашиваем worauf, управление остаётся auf + Akkusativ."],
      ["Auf wen wartest du? — Auf meine Schwester.","Кого ты ждёшь? — Сестру.","Вопрос о человеке строится с auf wen."],
    ],
  },
  {
    id:"connectors",level:"B1",category:"Порядок слов",title:"Связки для причины, следствия и уступки",term:"denn · deshalb · obwohl · trotzdem",
    keywords:"союзы связки потому что поэтому хотя тем не менее следствие уступка konnektoren Konjunktion",
    rules:["Denn присоединяет самостоятельную часть с обычным порядком слов. Obwohl вводит придаточное и отправляет спрягаемый глагол в конец.","Deshalb («поэтому») и trotzdem («несмотря на это») могут занять первую позицию во второй части. Сразу за ними ставится спрягаемый глагол."],
    examples:[
      ["Ich bleibe zu Hause, denn ich bin krank. Ich bin krank, deshalb bleibe ich zu Hause.","Я остаюсь дома, потому что болен. Я болен, поэтому остаюсь дома.","После denn порядок ich bin, после deshalb — bleibe ich."],
      ["Obwohl es regnet, gehen wir spazieren. Es regnet, trotzdem gehen wir spazieren.","Хотя идёт дождь, мы идём гулять. Идёт дождь, но мы всё равно идём гулять.","Regnet завершает придаточное, gehen следует сразу за trotzdem."],
    ],
  },
  {
    id:"relative",level:"B1",category:"Порядок слов",title:"Относительные придаточные",term:"Relativsatz · Relativpronomen",
    keywords:"относительное местоимение который которую которая den dem denen dessen deren",
    rules:["Относительное придаточное уточняет, о ком или о чём речь. Его выделяют запятыми. Спрягаемый глагол стоит в конце.","Род и число относительного местоимения бери от уточняемого слова, падеж определяй по его роли внутри придаточного."],
    examples:[
      ["Der Mann, der dort steht, ist mein Lehrer.","Мужчина, который там стоит, — мой учитель.","В придаточном мужчина сам стоит, поэтому der."],
      ["Der Mann, den ich sehe, ist mein Lehrer.","Мужчина, которого я вижу, — мой учитель.","Внутри придаточного подлежащее ich. Мужчину вижу, поэтому den."],
    ],
    notice:"Для Dativ множественного числа используется denen: die Leute, mit denen ich arbeite.",
  },
  {
    id:"infinitive",level:"B1",category:"Порядок слов",title:"Инфинитив с zu и цель с um … zu",term:"Infinitiv mit zu · um … zu · damit",
    keywords:"инфинитив цель чтобы одной и той же конструкции zu lesen anzurufen начальная форма",
    rules:["После многих выражений намерения, попытки или оценки используй начальную форму с zu: Ich versuche, früher zu kommen. С отделяемой приставкой zu стоит внутри слова: anzurufen.","Um … zu обозначает цель, если действующее лицо обычно то же самое. Если действующие лица разные, используй damit с глаголом в конце. Перед um … zu и damit ставь запятую."],
    examples:[
      ["Ich rufe an, um einen Termin zu vereinbaren.","Я звоню, чтобы договориться о встрече.","Звоню и договариваюсь я."],
      ["Ich schreibe dir, damit du die Adresse hast.","Я пишу тебе, чтобы у тебя был адрес.","Пишу я, адрес будешь знать ты, поэтому damit."],
    ],
    notice:"После können, müssen и других модальных глаголов основной инфинитив обычно без zu: Ich muss gehen.",
  },
  {
    id:"subjunctive",level:"B1",category:"Глагол и время",title:"Вежливые просьбы и воображаемые ситуации",term:"Konjunktiv II",
    keywords:"конъюнктив условное наклонение сослагательное вежливость если бы würde wuerde hätte haette wäre waere könnte koennte",
    rules:["Для вежливой просьбы подойдут Könnten Sie …? и Ich hätte gern … . Для гипотетической ситуации употребляй wäre, hätte, könnte или würde с начальной формой.","В условии с wenn спрягаемая форма идёт в конец. Когда условие стоит первым, главная часть после запятой начинается с глагола."],
    examples:[
      ["Könnten Sie mir helfen? Ich hätte gern einen Döner.","Не могли бы вы мне помочь? Я хотел бы донер.","Könnten Sie смягчает просьбу. Hätte gern удобно для заказа."],
      ["Wenn ich mehr Zeit hätte, würde ich öfter lesen.","Если бы у меня было больше времени, я бы чаще читал.","Hätte завершает условие, würde … lesen описывает гипотетический результат."],
    ],
  },
  {
    id:"passive",level:"B1",category:"Глагол и время",title:"Пассивный залог",term:"Passiv · werden + Partizip II",
    keywords:"пассив страдательный залог пассив процесс состояние wird wurde worden geöffnet",
    rules:["Пассив действия образуется формой werden и Partizip II. Он ставит в центр действие или объект, с которым что-то происходит. Исполнителя можно назвать с von + Dativ.","Sein + Partizip II часто описывает состояние после действия, например открытую дверь. В прошедшем простом пассив действия использует wurde: Die Tür wurde geöffnet."],
    examples:[
      ["Die Tür wird geöffnet. Jetzt ist die Tür geöffnet.","Дверь открывают. Теперь дверь открыта.","Wird показывает действие, ist — его результат."],
      ["Der Brief wurde gestern verschickt.","Письмо отправили вчера.","Wurde и Partizip II показывают, что действие в прошлом."],
    ],
    notice:"В Perfekt пассива действия употребляется worden: Der Brief ist verschickt worden.",
  },
  {
    id:"past-perfect",level:"B1",category:"Глагол и время",title:"Что случилось раньше другого события",term:"Plusquamperfekt",
    keywords:"плюсквамперфект предпрошедшее раньше предыдущий nachdem bevor hatte war gelernt gegangen",
    rules:["Если описываешь два события прошлого и нужно явно показать, какое было раньше, используй hatte или war с Partizip II для более раннего события.","Вспомогательный глагол выбирается как в Perfekt, но ставится в Präteritum: hat gemacht → hatte gemacht, ist gegangen → war gegangen."],
    examples:[
      ["Als ich am Bahnhof ankam, war der Zug schon abgefahren.","Когда я приехал на вокзал, поезд уже ушёл.","Поезд ушёл раньше, поэтому war abgefahren."],
      ["Nachdem sie den Brief gelesen hatte, rief sie mich an.","После того как она прочитала письмо, она мне позвонила.","Сначала прочитала, затем позвонила. Gelesen hatte завершает придаточное."],
    ],
  },
  {
    id:"future",level:"B1",category:"Глагол и время",title:"Будущее и предположения",term:"Futur I · werden",
    keywords:"будущее футур завтра morgen буду werden wird план обещание",
    rules:["Futur I образуется формой werden и начальной формой смыслового глагола. В главном предложении начальная форма стоит ближе к концу.","Уточнённый план часто выражают Präsens с указанием времени. Futur I также может выражать обещание, прогноз или предположение о настоящем."],
    examples:[
      ["Morgen fahre ich nach Berlin. Ich werde dich anrufen.","Завтра я еду в Берлин. Я тебе позвоню.","В первой фразе будущее уже ясно из morgen. Во второй форма werde … anrufen звучит как обещание."],
      ["Er wird jetzt zu Hause sein.","Он, наверное, сейчас дома.","Jetzt указывает на настоящее. Wird … sein здесь выражает предположение."],
    ],
  },
  {
    id:"genitive",level:"B1",category:"Падежи и предлоги",title:"Родительный падеж и принадлежность",term:"Genitiv",
    keywords:"генитив родительный падеж чей des der wegen während trotz несмотря во время",
    rules:["Genitiv часто выражает принадлежность. Артикли: des для мужского и среднего рода, der для женского и множественного. У большинства существительных мужского и среднего рода добавляется -(e)s.","В стандартной письменной речи Genitiv часто идёт после während, trotz и wegen."],
    examples:[
      ["Das ist die Tür des Hauses.","Это дверь дома.","Haus среднего рода: des Hauses."],
      ["Wegen des Regens bleiben wir zu Hause.","Из-за дождя мы остаёмся дома.","После wegen в нейтральном письменном варианте подходит des Regens."],
    ],
    notice:"У некоторых существительных мужского рода другие окончания: der Student → des Studenten.",
  },
  {
    id:"indirect",level:"B1",category:"Порядок слов",title:"Косвенные вопросы",term:"Indirekte Fragen · ob",
    keywords:"косвенный вопрос ли скажите знаете ob wann wo wann kommt frage indirekte rede",
    rules:["Чтобы включить вопрос в более длинную фразу, оставь вопросительное слово и перенеси спрягаемый глагол в конец: Wann fährt der Zug? → Wissen Sie, wann der Zug fährt?","Для вопроса да/нет используй ob. Запятая разделяет главную часть и косвенный вопрос. В конце ставь вопросительный знак, если вопросительной является вся фраза."],
    examples:[
      ["Können Sie mir sagen, wo der Bahnhof ist?","Можете сказать, где вокзал?","Wo остаётся, ist стоит в конце косвенного вопроса."],
      ["Ich weiß nicht, ob das Geschäft heute geöffnet ist.","Я не знаю, открыт ли сегодня магазин.","Вопрос да/нет превращается в часть с ob. Вся фраза — утверждение."],
    ],
  },
];

const searchText = (text:string):string[] => text.toLowerCase()
  .replace(/ё/g,"е").replace(/ß/g,"ss").replace(/ae|oe|ue|[äöü]/g,value=>({ae:"a",oe:"o",ue:"u",ä:"a",ö:"o",ü:"u"})[value]!)
  .match(/[\p{L}\p{N}]+/gu) ?? [];

const index = topics.map(topic=>({
  topic,
  heading:searchText([topic.title,topic.term,topic.category,topic.level].join(" ")),
  keywords:searchText(topic.keywords),
  body:searchText([...topic.rules,...topic.examples.flat(),...(topic.diagram??[]).flat(),topic.notice??""].join(" ")),
}));

export function findTopics(query:string,level:Level|"",onlySaved:boolean,saved:ReadonlySet<string>):readonly Topic[] {
  const words = [...new Set(searchText(query))];
  return index.flatMap(({topic,heading,keywords,body})=>{
    if ((level && level!==topic.level) || (onlySaved && !saved.has(topic.id))) return [];
    let score=0;
    for (const word of words) {
      if (heading.includes(word)) score+=12;
      else if (keywords.includes(word)) score+=8;
      else if (heading.some(item=>item.startsWith(word))) score+=5;
      else if (keywords.some(item=>item.startsWith(word))) score+=4;
      else if (body.includes(word)) score+=3;
      else if (body.some(item=>item.startsWith(word))) score+=1;
      else return [];
    }
    return [{topic,score}];
  }).sort((first,second)=>second.score-first.score).map(({topic})=>topic);
}
