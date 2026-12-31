import worlds from "../../app/worlds.json";
import {winter,winterLabel} from "./winter";
import rewardCatalog from "../../app/reward_catalog.json";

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
  {special:"hairless",name:"Лысая лошадь",coat:"pink",mark:"patches",accent:"purple",description:"У неё розовая кожа, графитовые пятна на крупе и белая звёздочка на лбу. Вместо гривы видна гладкая линия шеи."},
  {special:"deer",name:"Пятнистый олень",coat:"orange",mark:"dapples",accent:"yellow",description:"Белые пятнышки остаются на рыжей спине и после взросления. Первые маленькие рожки сменяются ветвистыми рогами."},
  {special:"moose",name:"Лось",coat:"gray",mark:"fringe",accent:"orange",description:"У лося тёмная шерсть и светлые ноги. По мере взросления над длинной мордой вырастают широкие рога."},
  {special:"fjord",name:"Норвежский фьорд",coat:"yellow",mark:"fringe",accent:"gray",description:"Некрупная выносливая лошадь с золотистой шерстью, стоячей двухцветной гривой и полосками на ногах."},
  {special:"marwari",name:"Марвари",coat:"orange",mark:"socks",accent:"red",description:"Медно-рыжую марвари легко узнать по загнутым навстречу друг другу ушам и белому носочку на задней ноге."},
  {special:"gypsy-silver",name:"Лошадь Скалистых гор",coat:"orange",mark:"dapples",accent:"yellow",description:"Шоколадная масть оттеняет длинную светлую гриву. На лбу белая отметина ромбом, а шаг мягкий и ровный."},
  {special:"noriker",name:"Норикер · чубарая",coat:"yellow",mark:"patches",accent:"gray",description:"Крепкий альпийский тяжеловоз с тёмными пятнами на светлой шерсти и густыми щётками над копытами."},
  {special:"akhal",name:"Ахалтекинская · золотистая",coat:"yellow",mark:"blaze",accent:"orange",description:"Стройная лошадь с шелковистой золотистой шерстью, длинными ногами и тёмной гривой."},
  {special:"elephant",name:"Азиатский слон",coat:"blue",mark:"dapples",accent:"pink",description:"У слона розовые крапинки на морде и подвижный хобот. С возрастом появляются небольшие бивни и тяжёлая неторопливая поступь."},
  {special:"dragon",name:"Дракон",coat:"green",mark:"patches",accent:"orange",description:"Зелёный дракон с медными пластинами, складными крыльями и огненным кончиком хвоста."},
  {special:"dinosaur",name:"Динозавр",coat:"blue",mark:"dapples",accent:"orange",description:"Синий трицератопс с бирюзовым воротником, светлыми рогами и оранжевыми пятнышками."},
  {special:"robot-horse",name:"Робот-лошадь",coat:"gray",mark:"waves",accent:"cyan",description:"Стальная лошадь с мятной подсветкой, янтарными пластинами и гривой из гибких кабелей."},
  {special:"rhinoceros",name:"Носорог",coat:"gray",mark:"dapples",accent:"yellow",description:"Серо-сиреневый носорог со светлыми крапинками на морде. У малыша едва виден бугорок, а у взрослого вырастают крепкий рог и широкие складки на плечах."},
  {special:"voxel-horse",hidden:true,name:"Кубический конь",coat:"orange",mark:"blaze",accent:"yellow",description:"Каштановый конь из маленьких кубиков. Его можно узнать по белому ромбику на лбу, светлым носочкам и тёмной ступенчатой гриве."},
  {special:"circus-horse",name:"Лошадь-клоун",coat:"gray",mark:"waves",accent:"cyan",description:"Звезда манежа с бирюзовыми кудрями, золотыми копытами и блестящим красным носом."},
];
export const shopHorses:Entry[]=worlds.land.map((e,i)=>({name:e.name,coat:"orange",accent:"yellow",mark:e.shape as Mark,special:"market-"+i,
  description:["Густая грива цвета серебра и мягкий четырёхтактный ход.","Пятнистый пони с россыпью тёмных пятен.","Завитки на шее и тёплая медная масть.","Полосы постепенно исчезают на спине.","Светлая лошадь из болот Камарга.","Тяжеловоз с золотистой гривой.","Стройная лошадь с атласным блеском шерсти.","Дымчатая шерсть и тёмная грива.","Мощный тяжеловоз с белыми чулками.","Мерцающая грива цвета полярного сияния."][i]}));
export const billionaire=rewardCatalog.billionaire;
export const balloonHorse=rewardCatalog["balloon-horse"];
const billionaireHorse:Entry={name:billionaire.name,coat:"blue",accent:"yellow",mark:"waves",special:"billionaire",
  description:"Вороной жеребёнок с золотой гривой, изумрудной бабочкой и маленьким цилиндром. Повзрослев, носит очки в золотой оправе."};
const balloonHorsePet:Entry={name:balloonHorse.name,coat:"pink",accent:"cyan",mark:"patches",special:"balloon-horse",
  description:"Лошадка из глянцевых розовых шариков с голубой скрученной гривой, звёздочкой-заплаткой на боку и мягкими шариками-копытами. Любит покачиваться и легко подпрыгивать."};
const santa:Entry={special:"santa",name:winter.horseName,coat:"orange",accent:"yellow",mark:"blaze",
  description:"В красном костюме Санта-Клауса с белой опушкой. Любит первый снег и хруст морковки."};
export const collection = [...ordinary,...specialEntries,...shopHorses,billionaireHorse,balloonHorsePet,santa];
export const isCat=(special?:string)=>special==="wendy"||special==="casper";
type CareMetric="balls"|"drinks"|"cleans"|"grooms";
export const practiceNames={pictures:"Слова по картинкам",reviews:"Повторения",errors:"Разборы ошибок",dialogues:"Переписки",voice:"Голосовые задания"} as const;
export type PracticeMode=keyof typeof practiceNames;
export type PracticeCounts=Partial<Record<PracticeMode,number>>;
export const practiceMet=(counts:PracticeCounts|undefined,required:PracticeCounts|undefined)=>
  Object.entries(required??{}).every(([mode,target])=>(counts?.[mode as PracticeMode]??0)>=target);
export const practiceStatus=(counts:PracticeCounts|undefined,required:PracticeCounts)=>
  (Object.keys(required) as PracticeMode[]).map(mode=>`${practiceNames[mode]}: ${Math.min(counts?.[mode]??0,required[mode]??0)}/${required[mode]}`);
export type RecoveryMetric="careRecoveries"|"dirtyCleanups";
type RareGoal={id:string;label:string;lessons?:number;practice?:PracticeCounts;pet?:number} & (
  {wheel:true;target?:never;metric?:never}
  | {wheel?:false;target:number;metric:"tricks"|RecoveryMetric|CareMetric|"lessons"|"foods"|"exams"|"perfectExams"|"dailyTasks"|PracticeMode}
);
export const rareGoals=rewardCatalog.rare as readonly RareGoal[];
export const ordinaryPetCount=rewardCatalog.ordinary.count;
export const rarePetId=(goal:{pet?:number},index:number)=>goal.pet??ordinaryPetCount+index;
export const lessonGate=(goal:RareGoal)=>goal.lessons??0;
export function ordinaryEggGoal(id:number) {
  const spec=rewardCatalog.ordinary;
  const task=spec.care[id%spec.care.length] as [CareMetric,string]|null;
  const lessons=spec.firstLesson+id*spec.lessonStep;
  const count=task?spec.baseCare+Math.floor(id/spec.careStep):0;
  return {lessons,key:task?.[0],count,label:`Уроки: ${lessons}${task?` · ${task[1]} ×${count}`:""}`};
}

export const careRecoveryHint="Один день не выполняй действия ухода, а на следующий накорми, напои или погладь питомца. Если пропустил больше одного дня — сделай два действия ухода.";
export function goalHint(goal:{metric?:string}) {
  return goal.metric==="careRecoveries"?careRecoveryHint:undefined;
}
export function petEggRequirement(id:number) {
  if(id===winter.land.pet)return winterLabel;
  if(id===balloonHorse.id)return rareGoals.find(goal=>goal.pet===id)?.label??"Выполнить "+balloonHorse.target+" ежедневных заданий в Land";
  if(id===billionaire.id)return "Заработать "+billionaire.target+" BC в Land и Ocean суммарно";
  if(id>=67&&id<67+worlds.land.length)return "Магазин · "+worlds.land[id-67].price+" BC";
  const rare=rareGoals[id-ordinaryPetCount];
  if(!rare)return ordinaryEggGoal(id).label;
  const lessons=lessonGate(rare);
  return lessons?`${rare.label} · Уроки: ${lessons}`:rare.label;
}

export function petUnlockDescription(id:number,firstPet:number|undefined) {
  return id===firstPet&&id<ordinaryPetCount?"Вылупился из случайного яйца, полученного в начале игры.":petEggRequirement(id);
}
