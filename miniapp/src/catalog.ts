type Color = "gray" | "purple" | "green" | "yellow" | "cyan" | "pink" | "blue" | "orange" | "red";
type Mark = "waves" | "blaze" | "fringe" | "dapples" | "socks" | "patches";

export type Entry = {
  name: string;
  coat: Color;
  mark: Mark;
  accent: Color;
  description: string;
  special?: string;
  hidden?: boolean;
};
type Line = [string, Color, Mark, Color, string];
const lines: Line[] = [
  ["Фризская · вороная","gray","waves","purple","Вороной жеребёнок с волнистой гривой. Сначала внимательно оглядывается, а потом сам идёт знакомиться."],
  ["Ганноверская · рыжая","orange","blaze","yellow","Рыжий жеребёнок со светлой полоской на морде. Любит прогулки и первым замечает, если его зовут."],
  ["Хафлингер · рыжая со светлой гривой","yellow","fringe","orange","Золотистый жеребёнок со светлой чёлкой. С удовольствием подставляет шею под щётку."],
  ["Ольденбургская · серая в яблоках","purple","dapples","gray","У этого серого жеребёнка на боках светлые яблоки. Он спокойно исследует домик и тихо фыркает."],
  ["Гольштинская · гнедая","orange","socks","yellow","Гнедой жеребёнок с тёмной гривой и светлыми носками. Быстро втягивается в игру с мячом."],
  ["Тинкер · вороно-пегая","gray","patches","yellow","Пегий жеребёнок с густой чёлкой и щётками на ногах. После прогулки любит спокойно постоять рядом."],
  ["Арабская · серая","gray","waves","yellow","Светло-серый жеребёнок с тонкой мордой и высоко поднятым хвостом. На новый звук сразу поворачивает уши."],
  ["Чистокровная верховая · тёмно-гнедая","red","blaze","gray","Поджарый тёмно-гнедой жеребёнок. На свободном месте с удовольствием переходит с шага на рысь."],
  ["Квотерхорс · рыжая","orange","socks","yellow","Крепкий рыжий жеребёнок. Может резко развернуться вслед за укатившимся мячом."],
  ["Липицианская · светло-серая","gray","fringe","yellow","Светлый жеребёнок с аккуратной гривой. Когда его зовут, он неторопливо подходит и останавливается рядом."],
  ["Андалузская · серебристая","purple","waves","gray","Серебристый жеребёнок с изогнутой шеей. Когда радуется, высоко поднимает передние ноги."],
  ["Лузитано · серая","gray","dapples","purple","Серый жеребёнок с густой гривой. При знакомстве сперва принюхивается, потом осторожно тянется к ладони."],
  ["Аппалуза · пятнистая","yellow","dapples","gray","На светлом крупе этого жеребёнка рассыпаны тёмные пятна. Он любит вынюхивать всё новое на прогулке."],
  ["Пейнтхорс · гнедо-пегая","orange","patches","yellow","Жеребёнок с крупными белыми и гнедыми пятнами. Обычно сразу замечает мяч и спешит за ним."],
  ["Першерон · серая","purple","socks","gray","Крупный серый жеребёнок с крепкими ногами. Часто задерживается у кормушки и ест не спеша."],
  ["Клейдесдаль · тёмно-гнедая","red","socks","yellow","Тёмно-гнедой жеребёнок со светлыми щётками на ногах. Его легко узнать по широкому, размеренному шагу."],
  ["Шайр · вороная","gray","socks","yellow","Высокий вороной жеребёнок со светлыми ногами. После прогулки любит потянуться и устроиться в уголке."],
  ["Бельгийский тяжеловоз · рыжая со светлой гривой","yellow","fringe","red","Массивный рыжий жеребёнок со светлой гривой. На ласку отвечает медленным кивком."],
  ["Суффолк-панч · тёмно-рыжая","red","waves","orange","Коренастый тёмно-рыжий жеребёнок. Если слышит, как насыпают корм, сразу поднимает голову."],
  ["Норвежская фьордская · буланая","yellow","blaze","gray","Светлый компактный жеребёнок с короткой полосатой гривой. На прогулке держится поближе к тебе."],
  ["Исландская · саврасая","yellow","fringe","gray","Пушистый небольшого роста жеребёнок с тёмной гривой. Помахивает хвостом, когда осматривает двор."],
  ["Шетлендский пони · вороная","gray","fringe","purple","Невысокий вороной жеребёнок с густой чёлкой. Любит энергично побегать и так же быстро устраивается на отдых."],
  ["Коннемара · серая","gray","dapples","blue","Серый пони с мягким взглядом. Иногда он сам подходит, чтобы его погладили."],
  ["Валлийский пони · рыжая","orange","blaze","pink","Рыжий пони с узкой светлой отметиной на морде. Любит короткие игры и внимательно следит за твоими руками."],
  ["Эксмурский пони · тёмно-гнедая","red","blaze","yellow","Небольшой тёмный пони со светлой мордой. В незнакомом месте сначала некоторое время прислушивается."],
  ["Фелл-пони · вороная","gray","waves","blue","Вороной пони с пушистыми щётками над копытами. После ухода за гривой охотно потягивается."],
  ["Ахалтекинская · золотистая","yellow","blaze","orange","Стройный золотистый жеребёнок. Особенно выразительно вытягивает шею, когда тянется к угощению."],
  ["Марвари · рыжая","orange","waves","red","Рыжий жеребёнок с загнутыми внутрь ушами. На прикосновение к гриве поворачивается и прислушивается."],
  ["Меренская · вороная","gray","fringe","green","Мускулистый тёмный жеребёнок. Выбирает тихое место, чтобы полежать после прогулки."],
  ["Шварцвальдская · тёмно-рыжая","red","fringe","yellow","У тёмно-рыжего жеребёнка длинная светлая грива. Он охотно пьёт после прогулки и встряхивается."],
];
const ordinary: Entry[] = lines.map(([name,coat,mark,accent,description]) => ({name,coat,mark,accent,description}));
const specialEntries: Entry[] = [
  {special:"pegasus",name:"Пегас",coat:"purple",mark:"waves",accent:"yellow",description:"Светлый крылатый жеребёнок. При встрече встряхивает перья, а во время игры может подпрыгнуть и взмахнуть крыльями."},
  {special:"mango",name:"Манго",coat:"yellow",mark:"patches",accent:"orange",description:"Светло-абрикосовый жеребёнок со светлой гривой и несколькими небольшими белыми отметинами. Оживляется, когда открываешь меню лакомств."},
  {special:"stinky",name:"Вонючка",coat:"gray",mark:"fringe",accent:"green",description:"Лохматый добряк с тёмной гривой. Иногда вокруг него проплывает маленькое облачко запаха, особенно после кувырка в траве."},
  {special:"donkey",name:"Ослик",coat:"gray",mark:"socks",accent:"yellow",description:"Серо-бурый ослик со светлой мордочкой и длинными ушами. Шевелит ими, когда его зовут или гладят по гриве."},
  {special:"camel",name:"Верблюд",coat:"yellow",mark:"waves",accent:"orange",description:"Песочный верблюжонок. Длинная шея качается в такт его неторопливым шагам."},
  {special:"zebra",name:"Зебра",coat:"gray",mark:"patches",accent:"yellow",description:"Полосатый жеребёнок с короткой гривой. Любопытно поворачивается на звук и быстро переходит на рысь."},
  {special:"mule",name:"Мул",coat:"red",mark:"fringe",accent:"gray",description:"Высокий каштановый мул с тёмной короткой гривой и умеренно длинными ушами. Держится прямо и делает широкие шаги."},
  {special:"unicorn",name:"Единорог",coat:"purple",mark:"blaze",accent:"pink",description:"Кремовый единорог с сиреневой гривой и перламутровым рогом. На бегу за ним остаются несколько светлых искр."},
  {special:"secret",name:"Ксения Собчак",coat:"purple",mark:"patches",accent:"yellow",description:"Секретный персонаж — узнаваемый пиксельный шарж с человеческим лицом, светлыми волосами, очками и лошадиным корпусом."},
  {special:"przewalski",name:"Лошадь Пржевальского",coat:"yellow",mark:"blaze",accent:"gray",description:"Песочный жеребёнок с короткой тёмной гривой и светлой мордой. Останавливается и внимательно прислушивается."},
  {special:"sorraia",name:"Соррайя",coat:"gray",mark:"socks",accent:"orange",description:"Серо-саврасая лошадь с тонкими полосками на ногах. Легко переходит с шага на рысь."},
  {special:"yakut",name:"Якутская лошадь",coat:"cyan",mark:"fringe",accent:"yellow",description:"Невысокий светлый жеребёнок с густой зимней шерстью. От ветра его пряди мягко дрожат."},
  {special:"falabella",name:"Фалабелла",coat:"orange",mark:"blaze",accent:"yellow",description:"Крошечная рыжая лошадка со светлой звёздочкой на лбу. Перебирает копытцами, когда радуется."},
  {special:"knabstrupper",name:"Кнабструппер",coat:"gray",mark:"dapples",accent:"purple",description:"Белый жеребёнок весь в контрастных тёмных пятнах. Смело подходит, когда его зовут."},
  {special:"curly",name:"Забайкальская кучерявая",coat:"red",mark:"waves",accent:"orange",description:"Крепкая тёмно-рыжая лошадь с завитками на шерсти и гриве. Любит, когда её расчёсывают."},
  {special:"skeleton",name:"Лошадь-скелет",coat:"gray",mark:"socks",accent:"yellow",description:"Дружелюбный костяной скакун. Движения копыт и повороты черепа хорошо видны даже на тёмной локации."},
  {special:"ghost",name:"Лошадь-призрак",coat:"blue",mark:"waves",accent:"purple",description:"Светящийся сиреневый скакун. Его грива колышется, а рядом на мгновение остаётся холодный свет."},
  {special:"sivka",name:"Сивка-бурка",coat:"gray",mark:"dapples",accent:"yellow",description:"У сказочного коня серебристая масть, рыжие ноги и золотая звезда на лбу. Когда радуется, в гриве мелькают искры."},
  {special:"fire-steed",name:"Огненный скакун",coat:"gray",mark:"blaze",accent:"orange",description:"Из-под гривы этого обсидианового скакуна вылетают угольки. На галопе огненный хвост тянется за ним."},
  {special:"symbiont",name:"Конь-симбионт",coat:"blue",mark:"waves",accent:"cyan",description:"У этого коня чернильная шерсть и светящиеся прожилки. Пряди его живой гривы шевелятся, когда он прислушивается."},
  {special:"wendy",hidden:true,name:"Венди",coat:"yellow",mark:"fringe",accent:"green",description:"Миниатюрная трёхлетняя британка окраса золотая шиншилла. Узнаётся по светлому подбородку, тонкому полосатому хвосту и зелёным глазам."},
  {special:"casper",hidden:true,name:"Каспер",coat:"orange",mark:"fringe",accent:"yellow",description:"Британский кот окраса золотая шиншилла. Ему почти десять, а его круглые щёки и широкий пушистый хвост легко узнать издалека."},
];
export const collection = [...ordinary,...specialEntries];
export const isCat=(special?:string)=>special==="wendy"||special==="casper";
export const rareGoals = [
  {id:"pegasus",target:1,label:"Сдать недельный зачёт без ошибок"},
  {id:"mango",target:3,lessons:6,label:"Угостить питомцев тремя видами корма"},
  {id:"stinky",target:3,lessons:12,label:"Трижды убрать за питомцем"},
  {id:"donkey",target:3,lessons:9,label:"Трижды поиграть с мячом"},
  {id:"camel",target:3,lessons:18,label:"Трижды напоить питомца"},
  {id:"zebra",target:24,label:"Пройти 24 урока"},
  {id:"mule",target:5,lessons:30,label:"Пять раз расчесать питомца"},
  {id:"unicorn",target:144,label:"Пройти 144 урока"},
  {id:"secret",target:216,label:"Завершить все 216 уроков"},
  {id:"przewalski",target:30,label:"Пройти 30 уроков"},
  {id:"sorraia",target:42,label:"Пройти 42 урока"},
  {id:"yakut",target:54,label:"Пройти 54 урока"},
  {id:"falabella",target:66,label:"Пройти 66 уроков"},
  {id:"knabstrupper",target:90,label:"Пройти 90 уроков"},
  {id:"curly",target:120,label:"Пройти 120 уроков"},
  {id:"skeleton",target:18,label:"Сдать 18 недельных зачётов"},
  {id:"ghost",target:192,label:"Пройти 192 урока"},
  {id:"sivka",target:48,label:"Пройти 48 уроков"},
  {id:"fire-steed",target:156,label:"Пройти 156 уроков"},
  {id:"symbiont",target:204,label:"Пройти 204 урока"},
  {id:"wendy",target:8,lessons:72,label:"Сдать 8 недельных зачётов без ошибок"},
  {id:"casper",target:36,lessons:216,label:"Сдать все 36 недельных зачётов"},
] as const;

export const lessonGate=(goal:typeof rareGoals[number])=>"lessons" in goal?goal.lessons:0;
export function ordinaryEggGoal(id:number) {
  const care=[null,["balls","поймай мяч"],["drinks","напои питомца"],["cleans","убери двор"],["grooms","расчеши питомца"]] as const;
  const task=care[id%care.length];
  const lessons=6+7*id;
  const count=task?3+Math.floor(id/10):0;
  return {lessons,key:task?.[0],count,label:`Уроки: ${lessons}${task?` · ${task[1]} ×${count}`:""}`};
}

export function petEggRequirement(id:number) {
  const rare=rareGoals[id-30];
  if(!rare)return ordinaryEggGoal(id).label;
  const lessons=lessonGate(rare);
  return lessons?`${rare.label} · Уроки: ${lessons}`:rare.label;
}

export function petUnlockDescription(id:number,firstPet:number|undefined) {
  return id===firstPet&&id<30?"Вылупился из случайного яйца, полученного в начале игры.":petEggRequirement(id);
}
