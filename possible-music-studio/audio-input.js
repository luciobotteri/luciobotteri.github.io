'use strict';
// Consent and live tracks belong to the running graph, never to a patch.
module('audioInput','source','Microphone',{level:50},{
 tone:'green',ports:{send:[100,51],level:[0,78]}
});
const inputKinds=['microphone','computerAudio'];
function inputFace(item){
 const buttons=inputKinds.map(k=>'<button data-capture="'+k+'" aria-pressed="false">'+
  icon(k==='microphone'?'Microphone':'ComputerAudio')+'<span>'+tr(k)+'</span><i></i>'+
  '<span class="inputMeter"><b></b></span></button>').join('');
 return '<div class="pmFace liveInput"><div>'+buttons+'</div><div class="transportRow">'+
  knob(item,'level')+'<small role="status">'+tr('liveInputHint')+'</small></div></div>';
}
function paintInputs(){
 for(const el of all('#rack .liveInput')){
  const input=sound.graph?.nodes.get(modOf(el).id)?.capture;
  const status=el.querySelector('small');
  mediaLabel(status,tr(input?.message||'liveInputHint'));
  for(const b of el.querySelectorAll('[data-capture]')){
   const slot=input?.slots.get(b.dataset.capture);
   const active=!!slot?.node,pending=!!slot&&!active;
   if(b.ariaPressed!==String(active))b.setAttribute('aria-pressed',String(active));
   b.classList.toggle('requesting',pending);
   let peak=0;
   if(active){
    slot.meter.getFloatTimeDomainData(slot.samples);
    for(const v of slot.samples)peak=Math.max(peak,Math.abs(v));
   }
   b.querySelector('b').style.transform='scaleX('+Math.min(1,Math.sqrt(peak))+')';
  }
 }
}
// Sync rebuilds the DSP graph. Keep the existing permission and sources
// alive across its short crossfade, while the same instrument owns them.
const liveInputs=new WeakMap();
function buildInput({ctx,item,n,gain,clock}){
 const level=n.out=gain(item.p.level/100);
 n.params.level=[level.gain];
 if(clock.offline)return;
 const capture=liveInputs.get(item)||createCapture(ctx,gain());
 liveInputs.set(item,capture);
 n.capture=capture;
 capture.outputs.add(level);
 capture.bus.connect(level);
 n.dispose=()=>{
  capture.outputs.delete(level);
  if(!capture.outputs.size){
   capture.closeAll();capture.bus.disconnect();liveInputs.delete(item);
  }else setTimeout(()=>{if(capture.outputs.size)capture.bus.disconnect(level)},100);
 };
}
function createCapture(ctx,bus){
 const slots=new Map();
 function stop(stream){stream?.getTracks().forEach(track=>track.stop())}
 function close(key){
  const slot=slots.get(key);slots.delete(key);
  slot?.node?.disconnect();slot?.meter?.disconnect();stop(slot?.stream);
 }
 function closeAll(){
  for(const key of slots.keys())close(key);
  capture.message=null;
 }
 async function toggle(key){
  capture.message=null;
  if(slots.has(key)){close(key);paintInputs();return}
  const computer=key==='computerAudio',devices=navigator.mediaDevices;
  if(!devices?.[computer?'getDisplayMedia':'getUserMedia']){
   capture.message=computer?'noComputerAudio':'noMicrophone';paintInputs();return;
  }
  const slot={};slots.set(key,slot);
  try{
   // Invoke directly in the button gesture. The browser requires a video
   // track for display capture. Stop it immediately, before routing any audio.
   const stream=computer?await devices.getDisplayMedia({
    video:true,audio:true,systemAudio:'include',selfBrowserSurface:'exclude'
   }):await devices.getUserMedia({video:false,audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}});
   if(slots.get(key)!==slot){stop(stream);return}
   slot.stream=stream;
   for(const t of stream.getVideoTracks())t.stop();
   const track=stream.getAudioTracks().find(t=>t.readyState==='live');
   if(!track){
    close(key);capture.message=computer?'missingShareAudio':'noMicrophone';return;
   }
   track.addEventListener('ended',()=>{
    if(slots.get(key)===slot){close(key);paintInputs()}
   },{once:true});
   slot.node=ctx.createMediaStreamSource(new MediaStream([track]));
   slot.meter=ctx.createAnalyser();slot.meter.fftSize=512;
   slot.samples=new Float32Array(slot.meter.fftSize);
   slot.node.connect(slot.meter).connect(bus);
  }catch(error){
   if(slots.get(key)!==slot)return;
   close(key);
   capture.message=['NotAllowedError','AbortError'].includes(error.name)?'captureDenied':computer?'noComputerAudio':'noMicrophone';
  }finally{paintInputs()}
 }
 const capture={bus,outputs:new Set(),slots,toggle,closeAll};
 return capture;
}
musicTypes.set('audioInput',{signal:'audio',create:()=>({}),read:()=>({}),
 size:()=>[350,228],face:inputFace,build:buildInput});
document.addEventListener('click',e=>{
 const button=e.target.closest('#rack [data-capture]');if(!button)return;
 const capture=sound.graph?.nodes.get(modOf(button).id)?.capture;
 if(!sound.powered||!capture)return notice(tr('audioPower'));
 capture.toggle(button.dataset.capture);paintInputs();
});
window.addEventListener('pagehide',()=>{
 for(const node of sound.graph?.nodes.values()||[])node.capture?.closeAll();
});
