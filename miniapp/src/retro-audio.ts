import {telegram} from "./telegram-host";

type Cue="tap"|"happy"|"feed"|"sad"|"sleep"|"hatch"|"correct"|"retry"|"milestone";
const notes:Record<Cue,readonly number[]>={tap:[620],happy:[698,880,1047],feed:[440,554,659],sad:[523,392,330],sleep:[523,440,349],hatch:[523,659,784,1047],correct:[660,880,1047,1320],retry:[466,392,330],milestone:[523,659,784,1047,1319]};
const phrases=[
 [76,79,81,0,79,76,74,0],[72,76,79,83,81,0,79,76],[74,77,81,0,84,81,79,0],[76,0,74,72,71,0,67,0],
 [72,74,76,79,0,84,83,79],[81,0,76,0,72,74,76,0],[77,81,79,74,0,71,74,0],[72,0,0,67,72,76,79,0]
];
const chords=[[48,55,64,71],[45,52,60,67],[41,48,57,64],[43,50,59,65],[48,55,64,71],[45,52,60,67],[43,50,59,65],[48,55,60,64]];
const hz=(m:number)=>440*2**((m-69)/12);
let bus:GainNode|undefined;
export function musicLevel(n?:number){
  const v=Number(stored("brezel-accompaniment",n===undefined?undefined:String(n))??.6);
  return Math.max(0,Math.min(1,v));
}
function beat(audio:AudioContext){
  const ocean=document.body.dataset.world==="ocean";
  const bar=Math.floor(note/8)%8,step=note%8,now=audio.currentTime;
  const gain=musicLevel()*(voice||window.speechSynthesis?.speaking?.2:1);
  const chord=chords[bar], melody=phrases[bar][step],shift=ocean?-5:0;
  if(step%4===0)tone(audio,hz(chord[step===4?1:0]+shift-12),now,1.14,.083*gain,"sine");
  tone(audio,hz(chord[[1,2,3,2,1,3,2,3][step]]+shift),now+.035,.6,.026*gain,"triangle");
  if(melody){
    const f=hz(melody+shift);
    tone(audio,f,now,ocean?1.12:.52,.052*gain,"sine");
    tone(audio,f*2.002,now,.17,.011*gain,"sine");
    tone(audio,f,now+.37,.51,.011*gain,"sine");
  }
  if(step%4===2&&!ocean)tone(audio,1650,now,.043,.012*gain,"triangle");
  note=(note+1)%64;
}
let context:AudioContext|undefined;
let musicTimer:number|undefined;
let note=0;
let voice:AudioBufferSourceNode|undefined;
let speechRequest:AbortController|undefined;
function stored(key:string,value?:string){
  try {
    if(value!==undefined)localStorage.setItem(key,value);
    return localStorage.getItem(key);
  }catch{return null;}
}
export function soundPreference(enabled?:boolean){
  return stored("brezel-sounds",enabled===undefined?undefined:enabled?"on":"off")!=="off";
}
export function soundVolume(value?:number){
  const choice=stored("brezel-volume",value===undefined?undefined:String(value));
  const gain=choice===null?.65:Math.max(0,Math.min(1,Number(choice)||0));
  if(bus&&context)bus.gain.setTargetAtTime(gain,context.currentTime,.018);
  return gain;
}
export function musicPreference(enabled?:boolean){
  const active=stored("brezel-music",enabled===undefined?undefined:enabled?"on":"off")==="on";
  if(enabled===true)primeAudio();
  if(!active&&musicTimer!==undefined){window.clearInterval(musicTimer);musicTimer=undefined;}
  return active;
}
function tone(audio:AudioContext,frequency:number,start:number,duration:number,loudness:number,shape:OscillatorType){
  if(!frequency||loudness<=0)return;
  const wave=audio.createOscillator(),envelope=audio.createGain();
  wave.type=shape;wave.frequency.value=frequency;
  wave.connect(envelope);envelope.connect(bus!);
  envelope.gain.setValueAtTime(.0001,start);
  envelope.gain.exponentialRampToValueAtTime(Math.max(.0001,loudness),start+.012);
  envelope.gain.exponentialRampToValueAtTime(.0001,start+duration);
  wave.start(start);wave.stop(start+duration+.006);
  wave.onended=()=>{wave.disconnect();envelope.disconnect();};
}
export function primeAudio(force=false){
  if(!force&&!soundPreference()&&!musicPreference())return;
  const Audio=(window as Window&{webkitAudioContext?:typeof AudioContext}).webkitAudioContext??window.AudioContext;
  if(!Audio)return;
  try{
    if(!context){
      context=new Audio();
      bus=context.createGain();
      bus.gain.value=soundVolume();
      bus.connect(context.destination);
    }
    if(context.state==="suspended")void context.resume().catch(()=>{});
    if(musicPreference()&&musicTimer===undefined){
      musicTimer=window.setInterval(()=>{
        const audio=context;
        if(!audio||document.hidden||audio.state!=="running")return;
        beat(audio);
      },265);
    }
  }catch{/* audio may be unavailable in the host */}
}
export function playCue(cue:Cue){
  if(!soundPreference())return;
  primeAudio();
  const audio=context;
  if(!audio)return;
  const now=audio.currentTime;
  const length=cue==="tap"?.084:cue==="sleep"?.85:cue==="milestone"||cue==="hatch"?.55:.31;
  notes[cue].forEach((f,i)=>{
    const at=now+i*(cue==="sleep"?.26:cue==="milestone"?.147:.097);
    tone(audio,f,at,length,.096,"sine");
    tone(audio,f*2.01,at+.008,length*.34,.021,"triangle");
    if(length>.4)tone(audio,f/2,at+.08,length,.04,"sine");
    if(cue==="feed"||cue==="happy")tone(audio,f*1.5,at+.048,.19,.021,"sine");
  });
}
type SpeechLanguage="de"|"en";
function systemSpeech(text:string,slow:boolean,preferNativeVoice:boolean,lang:SpeechLanguage){
  if(!window.speechSynthesis||!window.SpeechSynthesisUtterance)return false;
  const engine=window.speechSynthesis;
  const voice=engine.getVoices().find(item=>item.lang.startsWith(lang));
  if(preferNativeVoice&&!voice)return false;
  const sound=new SpeechSynthesisUtterance(text);
  sound.lang=lang==="en"?"en-US":"de-DE";sound.rate=slow?.7:.88;
  if(voice)sound.voice=voice;
  sound.onerror=event=>{
    if(event.error!=="canceled"&&event.error!=="interrupted")window.dispatchEvent(new Event("brezel-audio-error"));
  };
  engine.speak(sound);
  return true;
}
export function stopSpeech(){
  window.speechSynthesis?.cancel();
  speechRequest?.abort();
  voice?.stop();
  voice=undefined;
}
export function speakGerman(text:string,slow=false){
  speak(text,slow,"de");
}
export function speakEnglish(text:string,slow=false){
  speak(text,slow,"en");
}
function speak(text:string,slow:boolean,lang:SpeechLanguage){
  if(!text.trim())return;
  stopSpeech();
  const initData=telegram()?.initData;
  if(!initData){
    if(!systemSpeech(text,slow,false,lang))window.dispatchEvent(new Event("brezel-audio-error"));
    return;
  }
  primeAudio(true);
  const audio=context;
  if(!audio){
    if(!systemSpeech(text,slow,false,lang))window.dispatchEvent(new Event("brezel-audio-error"));
    return;
  }
  const request=new AbortController();
  speechRequest=request;
  void fetch("/api/speech",{
    method:"POST",headers:{"Content-Type":"application/json","X-Telegram-Init-Data":initData},
    body:JSON.stringify({text,slow,lang}),signal:request.signal,
  }).then(response=>{
    if(!response.ok)throw Error("Speech unavailable");
    return response.arrayBuffer();
  }).then(buffer=>audio.decodeAudioData(buffer)).then(buffer=>{
    if(request.signal.aborted)return;
    const source=audio.createBufferSource();
    source.buffer=buffer;source.connect(audio.destination);
    voice=source;
    source.onended=()=>{if(voice===source)voice=undefined;source.disconnect();};
    source.start();
  }).catch(()=>{
    if(!request.signal.aborted&&!systemSpeech(text,slow,true,lang))window.dispatchEvent(new Event("brezel-audio-error"));
  });
}
