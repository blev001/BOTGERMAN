import {useState} from "react";
import {Icon} from "./adventure";
import yardActivities from "../../app/yard_activities.json";
import {trickSequence,type Trick,type TrickCue,type Yard} from "./game-client";

const tricks=Object.keys(yardActivities.tricks) as Trick[];
const labels={call:"Позвать",signal:"Жест",praise:"Похвалить"} satisfies Record<TrickCue,string>;
const cues=Object.keys(labels) as TrickCue[];

type Props={
  ocean?:boolean;yard:Yard;hint:boolean;sleeping:boolean;
  onOpen:()=>void;onCue:(cue:TrickCue)=>void;
  onPerform:(trick:Trick,sequence?:TrickCue[])=>Promise<string|undefined>;
};

export function YardTricks({ocean,yard,hint,sleeping,onOpen,onCue,onPerform}:Props){
  const [selected,setSelected]=useState<Trick>("nod");
  const [step,setStep]=useState<number|null>(null);
  const [help,setHelp]=useState(false);
  const [pending,setPending]=useState(false);
  const [message,setMessage]=useState("");
  const [waiting,wait]=useState(false);
  const used=tricks.filter(t=>yard.tricks[t].trainedToday).length;
  function pause(){wait(true);window.setTimeout(()=>wait(false),750);}
  const level=yardActivities.levels[selected];
  const progress=yard.tricks[selected];
  const learned=progress.sessions>=yardActivities.trickDays;
  const sequence=trickSequence(selected,progress.sessions);
  const learnedCount=tricks.filter(trick=>yard.tricks[trick].sessions>=yardActivities.trickDays).length;

  async function perform(entered?:TrickCue[]){
    setPending(true);
    try{
      setMessage(await onPerform(selected,entered)??"Не удалось сохранить. Попробуй ещё раз.");
    }finally{
      setPending(false);
      setStep(null);
    }
  }
  function chooseCue(cue:TrickCue){
    if(step===null||pending||waiting)return;
    pause();
    if(cue!==sequence[step]){
      setStep(null);
      setMessage("Порядок сбился. Посмотри команды и попробуй снова.");
      return;
    }
    if(step===sequence.length-1)void perform([...sequence.slice(0,step),cue]);
    else{
      setHelp(false);
      onCue(cue);
      setStep(step+1);
    }
  }

  return <details className="yard-trick-dock" data-playing={step!==null} onToggle={event=>{
    if(event.currentTarget.open)onOpen();
    else{setStep(null);setMessage("");}
  }}>
    <summary><strong><Icon name="star"/>Трюки</strong><small>{learnedCount}/{tricks.length} выучено</small></summary>
    <div className="arena-levels" aria-label="Сложность">
      {[1,2,3,4,5].map(n=><button type="button" key={n} disabled={pending} aria-pressed={level===n}
        onClick={()=>{setSelected(tricks.find(t=>yardActivities.levels[t]===n)!);setStep(null);setMessage("")}}>★ {n}</button>)}
    </div>
    <div className="yard-trick-picker" aria-label="Выбери трюк">
      {tricks.filter(t=>yardActivities.levels[t]===level).map(trick=><button type="button" className="soft-action" key={trick} aria-pressed={trick===selected} disabled={pending}
        onClick={()=>{setSelected(trick);setStep(null);setMessage("");}}>{yardActivities.tricks[trick]}<small>{yard.tricks[trick].sessions>=3?"✓ Выучено":yard.tricks[trick].trainedToday?"До завтра":yard.tricks[trick].sessions+"/3"}</small></button>)}
    </div>
    <p>Тренировки сегодня · {Math.min(3,used)}/3</p>
    {learned?<button type="button" className="soft-action yard-trick-main" disabled={sleeping||pending}
      onClick={()=>void perform()}>Показать трюк</button>:<>
      <div className="yard-trick-training">
        <strong>{progress.sessions}/{yardActivities.trickDays} тренировок</strong>
        <progress value={progress.sessions} max={yardActivities.trickDays} aria-label="Прогресс трюка"/>
      </div>
      {used>=3?<p role="status">Питомец устал. Новые тренировки завтра.</p>:progress.trainedToday?<p>Следующая тренировка завтра</p>:step!==null?
        <div className="yard-trick-round">
          <p role="status">{pending?"Засчитываю тренировку…":`Команда ${step+1} из ${sequence.length}`}</p>
          {hint&&<button type="button" className="soft-action" disabled={help} onClick={()=>setHelp(true)}>{help?"Подсказка · "+labels[sequence[step]]:"Подсказать команду"}</button>}
          <div className="yard-trick-picker">
            {cues.map(cue=><button type="button" key={cue} className="soft-action" disabled={sleeping||pending||waiting}
              onClick={()=>chooseCue(cue)}>{labels[cue]}</button>)}
          </div>
        </div>:<>
          <p className="trick-explanation"><small>{!ocean&&"За 15 разных трюков во всей коллекции — лошадь-клоун и цирковая попона."} При настроении и энергии от 70% доступна подсказка.</small></p>
          <p>Запомни порядок: <strong>{sequence.map(cue=>labels[cue]).join(" → ")}</strong></p>
          <button type="button" className="soft-action yard-trick-main" disabled={sleeping||pending}
            onClick={()=>{setHelp(false);setMessage("");pause();setStep(0);}}>Тренировать</button>
        </>}
    </>}
    {message&&<p role="status" className="yard-trick-message">{message}</p>}
  </details>;
}
