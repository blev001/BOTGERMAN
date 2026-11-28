import {useEffect,useRef,useState} from "react";

const maxBytes=2_000_000;
const supported=["audio/webm;codecs=opus","audio/mp4","audio/ogg;codecs=opus"];
type Props={disabled:boolean;live:boolean;send:(audio:Blob)=>Promise<boolean>};

export function VoiceMessage({disabled,live,send}:Props){
  const recorder=useRef<MediaRecorder|null>(null);
  const stream=useRef<MediaStream|null>(null);
  const alive=useRef(false);
  const [recording,setRecording]=useState(false);
  const [requesting,setRequesting]=useState(false);
  const [draft,setDraft]=useState<Blob|null>(null);
  const [preview,setPreview]=useState("");
  const [error,setError]=useState("");
  useEffect(()=>{
    alive.current=true;
    return()=>{alive.current=false;stream.current?.getTracks().forEach(track=>track.stop());};
  },[]);
  useEffect(()=>{
    if(!draft){setPreview("");return;}
    const url=URL.createObjectURL(draft);
    setPreview(url);
    return()=>URL.revokeObjectURL(url);
  },[draft]);
  useEffect(()=>{
    if(!recording)return;
    const timer=window.setTimeout(()=>{if(recorder.current?.state==="recording")recorder.current.stop();},30_000);
    return()=>window.clearTimeout(timer);
  },[recording]);
  function keep(blob:Blob){
    if(blob.size>maxBytes){setError("Запись больше 2 МБ. Запиши более короткую реплику.");return;}
    if(!blob.size){setError("В записи ничего нет.");return;}
    setError("");setDraft(blob);
  }
  async function start(){
    setError("");setRequesting(true);
    try {
      const microphone=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true}});
      if(!alive.current){microphone.getTracks().forEach(track=>track.stop());return;}
      stream.current=microphone;
      const format=supported.find(type=>MediaRecorder.isTypeSupported(type));
      const current=new MediaRecorder(microphone,{...(format?{mimeType:format}:{}),audioBitsPerSecond:32000});
      const chunks:Blob[]=[];
      current.ondataavailable=event=>{if(event.data.size)chunks.push(event.data);};
      current.onstop=()=>{
        microphone.getTracks().forEach(track=>track.stop());
        stream.current=null;recorder.current=null;
        if(alive.current){setRecording(false);keep(new Blob(chunks,{type:current.mimeType}));}
      };
      current.onerror=()=>{
        microphone.getTracks().forEach(track=>track.stop());
        if(alive.current){setRecording(false);setError("Не удалось записать звук. Можно прикрепить аудиофайл.");}
      };
      recorder.current=current;current.start();setRecording(true);
    }catch{
      stream.current?.getTracks().forEach(track=>track.stop());
      stream.current=null;
      if(alive.current)setError("Микрофон недоступен. Разреши запись в настройках или прикрепи аудиофайл.");
    }finally{if(alive.current)setRequesting(false);}
  }
  const canRecord=typeof MediaRecorder!=="undefined"&&Boolean(navigator.mediaDevices?.getUserMedia);
  return <div className="voice-message">
    {draft?<><audio controls src={preview||undefined} aria-label="Прослушать запись"/>
      <div className="voice-controls"><button type="button" disabled={disabled||!live} onClick={async()=>{if(await send(draft))setDraft(null);}}>Отправить голосовое</button>
        <button type="button" disabled={disabled} onClick={()=>setDraft(null)}>Удалить запись</button></div>
      {live&&<small>Голосовое отправится в Gemini для расшифровки и ответа.</small>}
      {!live&&<small>В макете можно записать и прослушать голос. Ответ по записи работает в подключённом приложении.</small>}
    </>:<div className="voice-controls">
      {canRecord&&<button type="button" disabled={disabled||requesting} aria-pressed={recording}
        onClick={()=>recording?recorder.current?.stop():void start()}>{recording?"■ Остановить":"● Записать голос"}</button>}
      {!recording&&<label className="voice-upload">Аудиофайл<input type="file" accept="audio/*,.webm,.m4a" aria-label="Прикрепить аудиофайл" disabled={disabled||requesting}
        onChange={event=>{const file=event.currentTarget.files?.[0];if(file)keep(file);event.currentTarget.value="";}}/></label>}
    </div>}
    {recording&&<small role="status">Идёт запись · до 30 секунд</small>}
    {error&&<small role="alert">{error}</small>}
  </div>;
}
