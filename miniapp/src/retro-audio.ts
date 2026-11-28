type Cue="tap"|"happy"|"feed"|"sad"|"sleep"|"hatch"|"correct"|"retry"|"milestone";
const notes:Record<Cue,readonly number[]>={tap:[620],happy:[698,880,1047],feed:[440,554,659],sad:[523,392,330],sleep:[523,440,349],hatch:[523,659,784,1047],correct:[784,1047,1319],retry:[440,370],milestone:[523,659,784,1047,1319]};
let context:AudioContext|undefined;
function preference(){try{return localStorage.getItem("brezel-sounds")!=="off";}catch{return true;}}
export function soundPreference(enabled?:boolean){
  if(enabled!==undefined)try{localStorage.setItem("brezel-sounds",enabled?"on":"off");}catch{/* storage is optional */}
  return preference();
}
export function primeAudio(){
  if(!preference()||typeof AudioContext==="undefined")return;
  try{context??=new AudioContext();if(context.state==="suspended")void context.resume().catch(()=>{});}catch{/* audio may be unavailable in the host */}
}
export function playCue(cue:Cue){
  if(!preference())return;
  primeAudio();
  if(!context)return;
  const audio=context;
  const now=audio.currentTime;
  notes[cue].forEach((frequency,index)=>{
    const start=now+index*.078;
    const tone=audio.createOscillator(),envelope=audio.createGain();
    tone.type=cue==="sleep"?"triangle":"square";tone.frequency.value=frequency;
    tone.connect(envelope);envelope.connect(audio.destination);
    envelope.gain.setValueAtTime(.0001,start);
    envelope.gain.exponentialRampToValueAtTime(.038,start+.009);
    envelope.gain.exponentialRampToValueAtTime(.0001,start+.067);
    tone.start(start);tone.stop(start+.072);
    tone.onended=()=>{tone.disconnect();envelope.disconnect();};
  });
}
export function speakGerman(text:string,slow=false){
  if(!text||!("speechSynthesis" in window))return;
  const sound=new SpeechSynthesisUtterance(text);sound.lang="de-DE";sound.rate=slow?.7:.88;
  speechSynthesis.cancel();speechSynthesis.speak(sound);
}
