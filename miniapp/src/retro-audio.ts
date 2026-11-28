import {telegram} from "./telegram-host";

type Cue="tap"|"happy"|"feed"|"sad"|"sleep"|"hatch"|"correct"|"retry"|"milestone";
const notes:Record<Cue,readonly number[]>={tap:[620],happy:[698,880,1047],feed:[440,554,659],sad:[523,392,330],sleep:[523,440,349],hatch:[523,659,784,1047],correct:[660,880,1047,1320],retry:[466,392,330],milestone:[523,659,784,1047,1319]};
const tune=[523,659,784,0,659,587,523,0,440,523,659,0,587,523,392,0,523,659,784,880,784,659,587,0,440,523,587,659,523,392,523,0];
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
  return choice===null?.65:Math.max(0,Math.min(1,Number(choice)||0));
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
  wave.connect(envelope);envelope.connect(audio.destination);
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
    context??=new Audio();
    if(context.state==="suspended")void context.resume().catch(()=>{});
    if(musicPreference()&&musicTimer===undefined){
      musicTimer=window.setInterval(()=>{
        const audio=context;
        if(!audio||document.hidden||audio.state!=="running")return;
        const volume=soundVolume()*.018;
        tone(audio,tune[note],audio.currentTime,.19,volume,"square");
        if(note%4===0)tone(audio,tune[note]/2,audio.currentTime,.29,volume*.72,"triangle");
        note=(note+1)%tune.length;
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
  notes[cue].forEach((frequency,index)=>tone(audio,frequency,now+index*.084,.081,soundVolume()*.05,cue==="sleep"?"triangle":"square"));
}
function systemSpeech(text:string,slow:boolean,preferNativeVoice:boolean){
  if(!("speechSynthesis" in window))return false;
  const engine=window.speechSynthesis;
  const voice=engine.getVoices().find(item=>item.lang.startsWith("de"));
  if(preferNativeVoice&&!voice)return false;
  const sound=new SpeechSynthesisUtterance(text);
  sound.lang="de-DE";sound.rate=slow?.7:.88;
  if(voice)sound.voice=voice;
  sound.onerror=event=>{
    if(event.error!=="canceled"&&event.error!=="interrupted")window.dispatchEvent(new Event("brezel-audio-error"));
  };
  engine.cancel();engine.speak(sound);
  return true;
}
export function speakGerman(text:string,slow=false){
  if(!text.trim())return;
  speechRequest?.abort();
  voice?.stop();
  voice=undefined;
  const initData=telegram()?.initData;
  if(!initData){
    if(!systemSpeech(text,slow,false))window.dispatchEvent(new Event("brezel-audio-error"));
    return;
  }
  primeAudio(true);
  const audio=context;
  if(!audio){
    if(!systemSpeech(text,slow,false))window.dispatchEvent(new Event("brezel-audio-error"));
    return;
  }
  const request=new AbortController();
  speechRequest=request;
  void fetch("/api/speech",{
    method:"POST",headers:{"Content-Type":"application/json","X-Telegram-Init-Data":initData},
    body:JSON.stringify({text,slow}),signal:request.signal,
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
    if(!request.signal.aborted&&!systemSpeech(text,slow,true))window.dispatchEvent(new Event("brezel-audio-error"));
  });
}
