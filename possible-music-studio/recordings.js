'use strict';
// Immutable little-endian PCM. A patch owns all its media. Positions and
// sockets reference a single clip, never an instrument's copyable preset.
const mediaRate=24000;
const mediaClocks=new WeakMap();
function pcmWrite(data){
 const bytes=new Uint8Array(data.length*2),view=new DataView(bytes.buffer);
 for(let i=0;i<data.length;i++)view.setInt16(i*2,Math.max(-32768,Math.min(32767,Math.round(data[i]*32768))),true);
 let s='';
 for(let i=0;i<bytes.length;i+=16384)s+=String.fromCharCode(...bytes.subarray(i,i+16384));
 return btoa(s);
}
function pcmRead(s,seconds){
 if(typeof s!=='string'||s.length>seconds*64000||s.length%4)throw Error('PCM size');
 const raw=atob(s);
 if(raw.length%2||raw.length>seconds*48000)throw Error('PCM frames');
 return Float32Array.from({length:raw.length/2},(_,i)=>((raw.charCodeAt(2*i)|raw.charCodeAt(2*i+1)<<8)<<16>>16)/32768);
}
function mediaSlot(m,index=0,project=state){
 return project.fragments?.find(f=>f.owner===m.id&&f.slot===index);
}
function readMedia(raw,result){
 const all=definitions(result.items);
 for(const type of ['tapeDeck','sampler']){
  const units=all.filter(m=>m.type===type);
  if(units.length>1)throw Error('single recorder');
  const m=units[0];if(!m)continue;
  const from=definitions(raw.items).find(o=>o.id===m.id),deck=type==='tapeDeck';
  if(deck)m.shell=readInt(from.shell??0,0,9);
  if(from.pcm){
   const data=pcmRead(from.pcm,deck?10:5);
   if(!data.length||deck&&data.length!==10*mediaRate)throw Error('recording');
   m.pcm=from.pcm;
   if(!deck&&(m.music.end>data.length/mediaRate+.00001||m.music.start>=m.music.end))throw Error('sample range');
  }
 }
 if(!raw.fragments)return;
 if(!Array.isArray(raw.fragments)||raw.fragments.length>8)throw Error('fragment count');
 const ids=new Set(),places=new Set();
 result.fragments=raw.fragments.map(f=>{
  const id=readInt(f.id,1,8);
  if(ids.has(id)||!pcmRead(f.pcm,3).length)throw Error('fragment');
  ids.add(id);
  const clip={id,pcm:f.pcm,name:typeof f.name==='string'?f.name.slice(0,32):''};
  if(f.owner!=null){
   const m=all.find(m=>m.id===f.owner&&m.active);
   if(!m||!['samplePlayer','drumKit','drumKitPro','sampler'].includes(m.type))throw Error('socket');
   const slot=readInt(f.slot,0,isKit(m)?m.lanes-1:0),key=m.id+'/'+slot;
   if(places.has(key))throw Error('occupied');
   places.add(key);return {...clip,owner:m.id,slot};
  }
  if(![f.x,f.y].every(Number.isFinite))throw Error('position');
  return {...clip,x:f.x,y:f.y};
 });
}
function ejectMedia(m,selling=false){
 const ids=new Set(definitions([m]).map(o=>{
  mediaClocks.get(o)?.finish();
  if(!selling&&o.type==='sampler')delete o.pcm;
  return o.id;
 }));
 let i=0;
 for(const f of state.fragments||[])if(ids.has(f.owner)){
  delete f.owner;delete f.slot;f.x=m.x+110*(i%3);f.y=m.y+78*Math.floor(i++/3);
 }
}

const recordingProcessors=new WeakMap();
function prepareCapture(ctx){
 if(recordingProcessors.has(ctx))return recordingProcessors.get(ctx);
 const source=`class StudioInput extends AudioWorkletProcessor{
  constructor(){super();this.done=false;this.port.onmessage=()=>this.done=true}
  process(inputs){if(this.done)return false;
   const data=inputs[0]?.[0];
   this.port.postMessage(data||new Float32Array(128));
   return true;
  }
 }
 registerProcessor('studio-input',StudioInput)`;
 // Portable file URLs have an opaque origin; Chrome rejects blob:null modules.
 const url='data:text/javascript;charset=utf-8,'+encodeURIComponent(source);
 const ready=ctx.audioWorklet.addModule(url).catch(error=>{recordingProcessors.delete(ctx);throw error});
 recordingProcessors.set(ctx,ready);return ready;
}
// A signed tape position in frames. The sampler always advances in wall time.
// Average inputs over the width of each destination frame, including silence.
function recordFrames(buffer,head,input,ratio){
 for(const x of input){
  let remaining=Math.abs(ratio);
  while(remaining>1e-10){
   const i=ratio<0?Math.ceil(head.pos)-1:Math.floor(head.pos);
   if(i<0||i>=buffer.length)return true;
   const width=Math.min(remaining,ratio<0?head.pos-i:i+1-head.pos);
   if(head.frame!==i){head.frame=i;head.weight=0;head.sum=0}
   head.weight+=width;head.sum+=x*width;buffer[i]=head.sum/head.weight;
   head.pos+=ratio<0?-width:width;remaining-=width;
  }
 }
 return head.pos<=0||head.pos>=buffer.length;
}
function mediaBuffer(ctx,data,reverse=false){
 const buf=ctx.createBuffer(1,data.length,mediaRate);
 buf.copyToChannel(reverse?data.slice().reverse():data,0);return buf;
}
// Butterworth low-pass before changing the sample rate. All sections run
// inside Web Audio, and follow the destination bandwidth at tape speed.
function captureFilter(ctx,input){
 const stages=[];
 let out=input;
 for(let k=0;k<4;k++){
  const filter=ctx.createBiquadFilter();filter.type='lowpass';
  filter.Q.value=20*Math.log10(.5/Math.cos((2*k+1)*Math.PI/16));
  stages.push(filter);out=out.connect(filter);
 }
 let freq;
 return {out,rate(hz){
  if(freq===hz)return;freq=hz;
  for(const filter of stages)filter.frequency.value=Math.min(ctx.sampleRate*.499,hz*.43);
 }};
}
function buildRecorder({ctx,item:m,n,gain,silent,clock}){
 const deck=m.type==='tapeDeck',duration=deck?10:5,capacity=duration*mediaRate;
 const input=n.ins.in=gain(),output=n.out=gain();
 input.channelCount=1;input.channelCountMode='explicit';
 if(clock.offline)return;
 const filter=captureFilter(ctx,input);
 const head={pos:(m.music.position||0)*mediaRate};
 let data,encoded,tap,voice,mode='idle',since=0,base=0,direction=1,rate=1,timeout,token=0;
 function load(){
  if(!data||encoded!==m.pcm){
   encoded=m.pcm;data=encoded?pcmRead(encoded,duration):new Float32Array(capacity);
   if(deck)head.pos=m.music.position*mediaRate;
  }
  return data;
 }
 function position(){
  const elapsed=ctx.currentTime-since;
  if(mode==='play'||mode==='scan'||mode==='wind'||mode==='home')
   head.pos=clamp(base+elapsed*direction*rate*mediaRate,0,capacity);
  return head.pos/mediaRate;
 }
 function finish(){
  const wasActive=mode!=='idle';
  position();token++;clearTimeout(timeout);
  if(tap){filter.out.disconnect(tap);tap.port.onmessage=null;tap.port.postMessage(0);tap.port.close();tap.disconnect();tap=null}
  if(voice){voice.onended=null;voice.stop();voice.disconnect();voice=null}
  const recording=mode==='record';mode='idle';
  if(deck&&wasActive)m.music.position=position();
  if(recording&&!head.weight)data=null;
  if(recording&&head.weight){
   if(!deck){
    data=data.slice(0,Math.min(capacity,Math.ceil(head.pos)));
    Object.assign(m.music,{start:0,end:Math.min(3,data.length/mediaRate)});
   }
   m.pcm=encoded=pcmWrite(data);head.weight=0;save();redrawMusic(m);
  }
 }
 async function record(){
  finish();load();
  const id=token;mode='arming';
  try{
   await prepareCapture(ctx);
   if(id!==token)return;
   if(!deck){data=new Float32Array(capacity);head.pos=0}
   head.frame=-1;head.weight=0;mode='record';
   tap=new AudioWorkletNode(ctx,'studio-input',{channelCount:1,channelCountMode:'explicit'});
   tap.port.onmessage=e=>{
    if(token!==id)return;
    const speed=deck?m.music.speed*(m.music.reverse?-1:1):1;
    filter.rate(mediaRate*Math.abs(speed));
    if(recordFrames(data,head,e.data,mediaRate*speed/ctx.sampleRate))finish();
   };
   filter.rate(mediaRate*(deck?m.music.speed:1));
   filter.out.connect(tap);tap.connect(silent);
  }catch{finish();notice(tr('noaudio'))}
 }
 // A held key temporarily overrides direction and speed. Only a playing
 // deck monitors the tape. A later Stop or a new gesture invalidates release.
 function wind(sign,auto=false){
  if(!auto&&(mode==='play'||mode==='scan')){
   play(sign);
   const id=token;
   return ()=>{if(id===token&&mode==='scan')resumeScan()};
  }
  finish();base=head.pos;direction=sign;since=ctx.currentTime;rate=auto?10:4;
  mode=auto?'home':'wind';
  const id=token;
  function check(){
   if(id!==token)return;
   const p=position();
   if(sign>0?p>=duration:p<=0){
    finish();if(auto&&m.music.loop===2)play();
   }else timeout=setTimeout(check,16);
  }
  check();
  return ()=>{if(id===token&&mode==='wind')finish()};
 }
 function resumeScan(){
  finish();
  if(m.music.reverse?head.pos>0:head.pos<capacity)return play();
  tapeEnd(m.music.reverse);
 }
 function tapeEnd(rev){
  head.pos=rev?0:capacity;m.music.position=position();
  if(m.music.loop===1){m.music.reverse=!rev;play()}
  else if(m.music.loop===2)wind(rev?1:-1,true);
 }
 function play(scan=0){
  finish();load();
  const rev=scan?scan<0:deck&&m.music.reverse;
  if(deck&&!scan&&(rev?head.pos<=0:head.pos>=capacity))return wind(rev?1:-1,true);
  if(!deck&&!m.pcm)return;
  base=deck?head.pos:m.music.start*mediaRate;direction=rev?-1:1;rate=scan?4:deck?m.music.speed:1;
  since=ctx.currentTime;mode=scan?'scan':'play';
  if(scan&&(rev?base<=0:base>=capacity))return;
  voice=ctx.createBufferSource();voice.buffer=mediaBuffer(ctx,data,rev);
  voice.playbackRate.value=rate;voice.connect(output);
  const started=token;
  voice.onended=()=>{
   if(started!==token||scan)return; // Hold at the physical limit until release.
   if(!deck)return finish();
   finish();tapeEnd(rev);
  };
  if(deck)voice.start(0,(rev?capacity-base:base)/mediaRate);
  else voice.start(0,m.music.start,m.music.end-m.music.start);
 }
 const control={record,finish,play,wind,position,load,
  restore(){if(mode!=='idle')finish();data=null;load()},
  snapshot(copy){
   copy.music={...m.music};
   if(deck)copy.music.position=position();
   if(mode==='record'&&head.weight){
    const sample=deck?data:data.subarray(0,Math.ceil(head.pos));
    copy.pcm=pcmWrite(sample);
    if(!deck)Object.assign(copy.music,{start:0,end:Math.min(3,sample.length/mediaRate)});
   }
  },get mode(){return mode}};
 mediaClocks.set(m,control);
 n.dispose=()=>{finish();if(mediaClocks.get(m)===control)mediaClocks.delete(m)};
}
const clipBuffers=new WeakMap();
function clipBuffer(ctx,clip,reverse=false){
 let cache=clipBuffers.get(clip);
 if(!cache||cache.pcm!==clip.pcm)clipBuffers.set(clip,cache={pcm:clip.pcm});
 return cache[reverse]??=mediaBuffer(ctx,pcmRead(clip.pcm,3),reverse);
}
function buildSamplePlayer({ctx,item,n,gain,project}){
 const level=n.out=gain(item.p.level/100),voices=new Set();
 n.params.level=[level.gain];
 let bend=0;
 n.bend=(value,time)=>{bend=value;for(const v of voices)v.detune.setTargetAtTime(value,time,.004)};
 n.silence=()=>{for(const v of voices)v.stop();voices.clear()};
 n.dispose=n.silence;
 n.playNote=event=>{
  const clip=mediaSlot(item,0,project);
  if(!clip)return;
  const time=Math.max(ctx.currentTime,event.time),settings={...item.music};
  for(const old of voices)if(old.until>time){old.stop(time);old.until=time}
  const v=ctx.createBufferSource(),amp=gain(event.velocity/127);
  v.detune.value=bend;
  v.buffer=clipBuffer(ctx,clip,settings.reverse);v.loop=settings.mode===2;
  v.playbackRate.value=2**(((event.note??settings.root)-settings.root)/12);
  v.connect(amp).connect(level);voices.add(v);
  v.onended=()=>{voices.delete(v);v.disconnect();amp.disconnect()};
  v.start(time);v.until=settings.mode===0?Infinity:event.end;
  if(Number.isFinite(v.until))v.stop(v.until);
  return ()=>{if(v.loop||settings.mode!==0||ctx.currentTime<time)v.stop()};
 };
}

function mediaNumber(x,min,max){
 if(!Number.isFinite(x)||x<min||x>max)throw Error('media range');
 return x;
}
function mediaSelect(key,label,value,options){
 return '<select aria-label="'+label+'" data-medium="'+key+'">'+options.map((name,i)=>'<option value="'+i+'" '+(i===value?'selected':'')+'>'+name+'</option>').join('')+'</select>';
}
function mediaKey(key,text,title,extra=''){
 return '<button data-media="'+key+'" aria-label="'+tr(title)+'" '+extra+'><span>'+text+'</span></button>';
}
// Preserve the pressed DOM target across animation frames, including in WebKit.
function mediaLabel(el,text){
 if(el.textContent!==text)el.textContent=text;
}
function deckFace(m){
 const d=m.music;
 return '<div class="pmFace recording deckFace">'+tapeArt(m.shell||0)+
 '<div class="tapeTrack"><canvas width="500" height="10"></canvas><i></i></div>'+
 '<div class="transportRow deckKeys">'+mediaKey('rec','●','mediaRecord')+mediaKey('back','◀◀','mediaBack')+
 mediaKey('play',d.reverse?'◀':'▶','mediaPlay')+mediaKey('forward','▶▶','mediaNext')+'<span class="timeCode"></span></div>'+
 '<div class="transportRow deckPorts"><small>IN</small>'+mediaKey('reverse',tr('mediaReverse'),'mediaReverse','aria-pressed="'+d.reverse+'"')+
 mediaSelect('loop','Loop',d.loop,tr('deckLoops').split('|'))+'<small>OUT</small></div>'+
 '<label class="transportRow">'+tr('mediaSpeed')+'<input type="range" min="1" max="20" value="'+Math.round(d.speed*10)+'" data-medium="speed"><b>'+d.speed.toFixed(1)+'×</b></label></div>';
}
function samplerFace(m){
 const clip=mediaSlot(m);
 const tray=clip?fragmentTile(clip)+'<span>'+icon('GripVertical')+tr('dragClip')+'</span>':
  '<div class="trimPreview"><canvas width="320" height="64"></canvas><b></b></div>';
 const print='<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2v12m-5-5 5 5 5-5M3 15v6h18v-6"/></svg>';
 return '<div class="pmFace recording samplerFace"><div class="transportRow captureKeys">'+mediaKey('rec','● Rec','mediaRecord')+
 '<span class="timeCode"></span>'+mediaKey('clear',tr('clipClear'),'clipClear')+'</div>'+
 '<div class="sampleWave"><canvas width="640" height="200"></canvas><i></i></div>'+
 ['start','end'].map((key,i)=>'<label class="transportRow trimRow">'+(i?'Out':'In')+'<input type="range" step=".001" min="0" data-medium="'+key+'"><b></b></label>').join('')+
 '<div class="transportRow trimActions">'+mediaKey('play',tr('clipListen'),'clipListen')+mediaKey('zoom',tr('mediaZoom'),'mediaZoom')+
 mediaKey('cut',print+tr('clipCut'),'clipCut')+'</div><div class="printTray">'+tray+'</div></div>';
}
function playerFace(m){
 const d=m.music;
 return '<div class="pmFace recording playerFace">'+clipSocket(m,0)+
 '<div class="transportRow playerOptions"><label>'+tr('mediaRoot')+' '+mediaSelect('root',tr('mediaRoot'),d.root,Array.from({length:128},(_,i)=>pitchName(i)))+'</label><label>'+tr('playbackMode')+
 mediaSelect('mode',tr('playbackMode'),d.mode,tr('sampleModes').split('|'))+'</label></div>'+
 '<div class="transportRow">'+knob(m,'level')+mediaKey('reverse',tr('mediaReverse'),'mediaReverse','aria-pressed="'+d.reverse+'"')+'</div></div>';
}
module('tapeDeck','utility','Radio',{},{group:'sampling',tone:'orange',ports:{in:[0,82.5],send:[100,82.5]}});
module('sampler','utility','AudioWaveform',{},{group:'sampling',tone:'violet',ports:{in:[0,42],send:[100,42]}});
module('samplePlayer','source','AudioWaveform',{level:75},{group:'sampling',tone:'violet',ports:{notes:[0,47],level:[0,81],send:[100,47]}});
musicTypes.set('tapeDeck',{signal:'audio',create:()=>({position:0,speed:1,reverse:false,loop:0}),
 read:v=>({position:mediaNumber(v.position,0,10),speed:readInt(Math.round(v.speed*10),1,20)/10,reverse:v.reverse===true,loop:readInt(v.loop,0,2)}),
 size:()=>[366,468],face:deckFace,build:buildRecorder});
musicTypes.set('sampler',{signal:'audio',create:()=>({start:0,end:0}),
 read:v=>({start:mediaNumber(v.start,0,5),end:mediaNumber(v.end,v.start,Math.min(5,v.start+3.000001))}),
 size:()=>[386,442],face:samplerFace,build:buildRecorder});
musicTypes.set('samplePlayer',{signal:'audio',create:()=>({root:48,mode:0,reverse:false}),
 read:v=>({root:readInt(v.root,0,127),mode:readInt(v.mode,0,2),reverse:v.reverse===true}),
 size:()=>[326,298],face:playerFace,build:buildSamplePlayer});

const emptyPCM=new Float32Array(0);
const mediaZoom=new WeakSet(),mediaCache=new WeakMap();
function mediaSamples(m){
 if(!m.pcm)return emptyPCM;
 let cache=mediaCache.get(m);
 if(cache?.source!==m.pcm){cache={source:m.pcm,data:pcmRead(m.pcm,10)};mediaCache.set(m,cache)}
 return cache.data;
}
function mediaWave(c,data,start=0,end=data.length,track=false,force=false){
 if(!force&&c.data===data&&start===c.begin&&end===c.finish)return;
 c.data=data;c.begin=start;c.finish=end;
 const g=c.getContext('2d'),w=c.width,h=c.height;
 g.clearRect(0,0,w,h);g.fillStyle=track?'#ffcd8b':getComputedStyle(c).color;
 const step=track?1:4;
 for(let x=0;x<w;x+=step){
  let peak=0;
  const to=Math.min(data.length,Math.ceil(start+(end-start)*(x+step)/w));
  for(let i=Math.floor(start+(end-start)*x/w);i<to;i++)peak=Math.max(peak,Math.abs(data[i]));
  const height=track?(peak?h:0):Math.max(2,Math.sqrt(peak)*h);
  g.fillRect(x,(h-height)/2,track?1:3,height);
 }
}
const trimmingWindow=new WeakMap();
function sampleWindow(m){
 if(trimmingWindow.has(m))return trimmingWindow.get(m);
 const {start,end}=m.music,len=mediaSamples(m).length/mediaRate;
 const width=mediaZoom.has(m)?Math.min(len,Math.max(.05,(end-start)*1.6)):len;
 return [clamp((start+end-width)/2,0,len-width),width||5];
}
function paintMedia(){
 for(const el of all('#rack .recording')){
  const m=modOf(el);if(!m||m.type==='samplePlayer')continue;
  const d=m.music,c=mediaClocks.get(m),deck=m.type==='tapeDeck',mode=c?.mode||'idle';
  const rec=mode==='record'||mode==='arming',pos=c?.position()??d.position??0;
  const data=rec?c.load():mediaSamples(m);
  const recBtn=el.querySelector('[data-media=rec]'),play=el.querySelector('[data-media=play]');
  recBtn.setAttribute('aria-pressed',String(rec));
  mediaLabel(recBtn.firstElementChild,deck?'●':rec?'■ Stop':'● Rec');
  el.querySelector('.timeCode').textContent=deck?pos.toFixed(2)+' s':(rec?pos:data.length/mediaRate).toFixed(2)+' / 5 s';
  if(deck){
   const f=pos/10;
   el.querySelectorAll('.spool').forEach((t,i)=>{
    const r=Math.sqrt(i?.2+.8*f:1-.8*f);
    t.setAttribute('transform','scale('+r+')');
    t.nextElementSibling.setAttribute('transform','rotate('+(-3800*(i?r-Math.sqrt(.2):1-r))+')');
   });
   el.querySelector('.tapeTrack i').style.left=f*100+'%';
   mediaWave(el.querySelector('canvas'),data,0,10*mediaRate,true,rec);
   mediaLabel(play.firstElementChild,mode!=='idle'&&mode!=='wind'?'■':(d.reverse?pos<=0:pos>=10)?(d.reverse?'▶|':'|◀'):d.reverse?'◀':'▶');
   el.querySelector('[data-media=reverse]').setAttribute('aria-pressed',String(d.reverse));
  }else{
   const [x,width]=rec?[0,5]:sampleWindow(m),w=el.querySelector('.sampleWave'),p=w.querySelector('i');
   mediaWave(w.firstChild,data,x*mediaRate,(x+width)*mediaRate,false,rec);
   p.hidden=!data.length||rec;p.style.left=100*(d.start-x)/width+'%';p.style.width=100*(d.end-d.start)/width+'%';
   for(const input of el.querySelectorAll('input')){
    input.max=data.length/mediaRate;input.value=d[input.dataset.medium];input.nextElementSibling.textContent=(+input.value).toFixed(3);
   }
   const preview=el.querySelector('.trimPreview');
   if(preview){
    mediaLabel(preview.lastChild,(d.end-d.start).toFixed(2)+' / 3 s');
    mediaWave(preview.firstChild,data,d.start*mediaRate,d.end*mediaRate);
   }
   for(const b of el.querySelectorAll('[data-media]:not([data-media=rec]),input')){
    const disabled=rec||!data.length||(b.dataset.media==='cut'&&(!preview||state.fragments?.length>=8));
    if(b.disabled!==disabled)b.disabled=disabled;
   }
   mediaLabel(play.firstElementChild,mode==='play'?'■':tr('clipListen'));
  }
 }
 for(const canvas of all('#rack [data-frag] canvas')){
  const clip=state.fragments?.find(f=>f.id===+canvas.parentNode.dataset.frag);
  if(clip)mediaWave(canvas,mediaSamples(clip));
 }
}
function trimMedia(m,key,x){
 const d=m.music,len=mediaSamples(m).length/mediaRate,min=Math.min(.01,len);
 if(key==='start')d.start=clamp(x,Math.max(0,d.end-3),d.end-min);
 else d.end=clamp(x,d.start+min,Math.min(len,d.start+3));
 paintMedia();
}
function mediaSpeed(m,v){
 if(m.music.speed===v/10)return;
 const c=mediaClocks.get(m),playing=c?.mode==='play';
 if(playing)c.finish();
 m.music.speed=v/10;
 const el=$('#m'+m.id+' [data-medium=speed]');
 if(el){el.value=v;el.nextElementSibling.textContent=m.music.speed.toFixed(1)+'×'}
 if(playing)c.play();
 controllers.queueSave();
}
function mediaCommand(m,k){
 const c=mediaClocks.get(m),d=m.music,b=$('#m'+m.id+' [data-media=reverse]');
 if(k==='reverse'){
  const playing=c?.mode==='play';if(playing)c.finish();
  d.reverse=!d.reverse;if(playing)c.play();b?.setAttribute('aria-pressed',String(d.reverse));save();
 } else if(k==='play'||k==='rec'){
  if(!sound.powered||!c)return notice(tr('audioPower'));
  if(k==='rec'&&!['record','arming'].includes(c.mode)){mediaZoom.delete(m);c.record()}
  else if(c.mode!=='idle'){c.finish();save()}
  else c.play();
 }
 paintMedia();
}
document.addEventListener('input',e=>{
 const k=e.target.dataset.medium;if(!k)return;
 const m=modOf(e.target),v=+e.target.value;
 if(k==='speed'){
  return mediaSpeed(m,v);
 }else if(k==='start'||k==='end'){mediaZoom.delete(m);trimMedia(m,k,v)}
 else m.music[k]=v;
 save();
});
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-media]');if(!b)return;
 const m=b.dataset.recorder?byId(b.dataset.recorder):modOf(b);
 const c=mediaClocks.get(m),k=b.dataset.media,d=m.music;
 if(k==='erase'||k==='clear'){
  dialog(moduleName(m),'<p>'+tr('tapeConfirm')+'</p><div class="actions"><button data-close>'+tr('cancel')+'</button><button class="primary" id="eraseMedia">'+tr(k==='erase'?'eraseTape':'clipClear')+'</button></div>');
  $('#eraseMedia').onclick=()=>{modal.close();c?.finish();delete m.pcm;if(k==='clear')d.start=d.end=0;save();redrawMusic(m);paintMedia()};
 }else if(k==='zoom'){
  if(mediaZoom.has(m))mediaZoom.delete(m);else mediaZoom.add(m);
  b.setAttribute('aria-pressed',String(mediaZoom.has(m)));
 }else if(k==='cut')extractMedia(m);
 else return mediaCommand(m,k);
 paintMedia();
});
function mediaEdge(e,el,m){
 const r=el.getBoundingClientRect(),[x,w]=sampleWindow(m),v=x+w*clamp((e.clientX-r.left)/r.width,0,1);
 const a=v-m.music.start,b=m.music.end-v;
 const radius=Math.min(w*9/r.width,(a+b)*.22);
 if(Math.min(Math.abs(a),Math.abs(b))<=radius)return {v,k:a<b?'start':'end'};
 return {v,k:a<0||b<0?'new':'move'};
}
document.addEventListener('pointermove',e=>{
 const el=e.target.closest('.sampleWave');
 if(el&&!el.hasPointerCapture(e.pointerId)){
  const {k}=mediaEdge(e,el,modOf(el));
  el.style.cursor=k==='move'?'grab':k==='new'?'crosshair':'ew-resize';
 }
});
document.addEventListener('pointerdown',e=>{
 if(e.button)return;
 const el=e.target.closest('.sampleWave,[data-media=back],[data-media=forward]');if(!el)return;
 e.stopPropagation();const m=modOf(el),c=mediaClocks.get(m);
 let release;
 if(el.dataset.media){
  if(!c||!sound.powered)return notice(tr('audioPower'));
  release=c.wind(el.dataset.media==='back'?-1:1);
  el.setAttribute('aria-pressed','true');
 }else{
  if(!m.pcm||c?.mode==='record'||!e.isPrimary||trimmingWindow.has(m))return;
  const {start,end}=m.music,{k,v}=mediaEdge(e,el,m),x=e.clientX,len=mediaSamples(m).length/mediaRate;
  const view=sampleWindow(m),scale=view[1]/el.getBoundingClientRect().width;
  trimmingWindow.set(m,view);
  release=()=>trimmingWindow.delete(m);
  el.style.cursor=k==='move'?'grabbing':k==='new'?'crosshair':'ew-resize';
  el.onpointermove=ev=>{
   if(ev.pointerId!==e.pointerId)return;
   const dx=(ev.clientX-x)*scale;
   if(k==='new'){
    // Anchor either end. Allow crossing the anchor without restarting the gesture.
    const min=Math.min(.01,len),tip=clamp(v+clamp(dx,-3,3),0,len);
    const left=clamp(Math.min(v,tip),0,len-min);
    m.music.start=left;m.music.end=Math.max(left+min,Math.max(v,tip));
    paintMedia();
   }else if(k==='move'){
    m.music.start=clamp(start+dx,0,len-(end-start));m.music.end=m.music.start+(end-start);paintMedia();
   }else trimMedia(m,k,(k==='start'?start:end)+dx);
  };
  if(k==='new')el.onpointermove(e);
 }
 el.setPointerCapture(e.pointerId);
 el.onlostpointercapture=ev=>{
  if(ev.pointerId!==e.pointerId)return;
  release?.();el.onlostpointercapture=null;
  if(el.dataset.media)el.setAttribute('aria-pressed','false');
  el.onpointermove=null;el.style.cursor='';save();paintMedia();
 };
},true);
function clipSocket(m,index=0,fallback=''){
 const clip=mediaSlot(m,index);
 return '<div class="clipSocket" data-socket="'+index+'">'+(clip?fragmentTile(clip):fallback||tr('clipDrop'))+'</div>';
}

const fragmentColors=['#ed8744','#0ba88c','#9972dd','#538df0','#d46089','#c69b33','#378980','#bc69cd'];
function fragmentTile(f){
 const name=escapeName(f.name||'F0'+f.id),loose=f.owner==null;
 return '<button class="fragment '+(loose?'loose':'')+'" data-frag="'+f.id+'" style="--clip:'+fragmentColors[f.id-1]+';'+(loose?'left:'+f.x+'px;top:'+f.y+'px':'')+'">'+
  '<canvas width="220" height="70"></canvas><span>'+name+'</span><small>'+(mediaSamples(f).length/mediaRate).toFixed(2)+'s</small></button>';
}
function finishPlacement(){
 save();renderDesk();
}
function slotChange(owner){
 const m=owner&&definitions(state.items).find(o=>o.id===owner);
 if(m?.type==='samplePlayer')sound.graph?.nodes.get(owner)?.silence();
}
function moveFragment(clip,location){
 const prior=clip.owner==null?{x:clip.x,y:clip.y}:{owner:clip.owner,slot:clip.slot};
 const occupant=location.owner&&state.fragments.find(f=>f.owner===location.owner&&f.slot===location.slot);
 if(occupant===clip)return;
 function put(f,to){
  slotChange(f.owner);
  for(const key of ['owner','slot','x','y'])delete f[key];
  Object.assign(f,to);
 }
 if(occupant)put(occupant,prior);
 put(clip,location);finishPlacement();
}
function extractMedia(m){
 if(!m.pcm||mediaSlot(m)||mediaClocks.get(m)?.mode==='record')return;
 const parts=state.fragments??=[];
 if(parts.length>=8)return notice(tr('clipFull'));
 const {start,end}=m.music;
 const data=mediaSamples(m).slice(Math.round(start*mediaRate),Math.round(end*mediaRate));
 if(!data.length||data.length>3*mediaRate)return;
 let id=1;while(parts.some(f=>f.id===id))id++;
 parts.push({id,name:'',pcm:pcmWrite(data),owner:m.id,slot:0});
 finishPlacement();
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches)
  document.querySelector('#m'+m.id+' .printTray .fragment')?.animate(
   [{transform:'translateY(-105%)'},{transform:'translateY(0)'}],{duration:340,easing:'ease-out'});
}
function fragmentActions(id){
 const clip=state.fragments.find(f=>f.id===id);
 return [{label:tr('rename'),icon:'Pencil',run(){
  dialog(tr('clipName'),'<input id="fragmentName" maxlength="32" value="'+escapeName(clip.name)+'"><button class="primary" id="renameClip">'+tr('rename')+'</button>');
  $('#renameClip').onclick=()=>{clip.name=$('#fragmentName').value.trim();modal.close();finishPlacement()};
 }},{label:tr('clipDelete'),icon:'Trash2',run(){
  slotChange(clip.owner);state.fragments=state.fragments.filter(f=>f!==clip);finishPlacement();
 }}];
}
let fragmentAudio;
async function auditionFragment(f){
 if(sound.muted||sound.previewing)return;
 const ctx=sound.ctx|| (fragmentAudio??=new AudioContext());
 if(ctx.state==='suspended'&&ctx===sound.ctx){
  fragmentAudio??=new AudioContext();
  return previewFragment(fragmentAudio,f);
 }
 return previewFragment(ctx,f);
}
async function previewFragment(ctx,f){
 await ctx.resume();const src=ctx.createBufferSource(),g=ctx.createGain();
 if(sound.previewing||sound.muted)return;
 const host=sound.powered&&sound.ctx===ctx?sound.graph.host:null;
 g.gain.value=.45*(host?1:sound.volume/32);
 src.buffer=clipBuffer(ctx,f);
 src.connect(g).connect(host?host.bus:ctx.destination);
 src.start();
}
document.addEventListener('pointerdown',e=>{
 const target=e.target.closest('#rack [data-frag]')||e.target.closest('#rack .printTray')?.querySelector('[data-frag]');
 if(!target||target.disabled||e.button||!e.isPrimary)return;
 e.stopPropagation();
 const owner=state,clip=owner.fragments?.find(f=>f.id===+target.dataset.frag);
 if(!clip)return;
 const printed=!!target.closest('.printTray');
 let ghost,hover,long=false;
 const timer=clip&&e.pointerType==='touch'?setTimeout(()=>{
  long=true;target.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:e.clientX,clientY:e.clientY}));
 },480):0;
 target.setPointerCapture(e.pointerId);
 target.onpointermove=ev=>{
  if(long||Math.hypot(ev.clientX-e.clientX,ev.clientY-e.clientY)<4&&!ghost)return;
  clearTimeout(timer);
  if(!ghost){
   ghost=target.cloneNode(true);ghost.className='fragment floating';
   ghost.removeAttribute('data-frag');document.body.append(ghost);
   ghost.querySelector('canvas').getContext('2d').drawImage(target.querySelector('canvas'),0,0);
   target.style.opacity='.32';
  }
  ghost.style.left=ev.clientX+'px';ghost.style.top=ev.clientY+'px';
  hover?.classList.remove('clipOver');
  hover=document.elementFromPoint(ev.clientX,ev.clientY)?.closest('[data-socket]');
  if(hover&&(!printed||!hover.querySelector('[data-frag]')))hover.classList.add('clipOver');
 };
 function done(ev){
  target.onpointermove=target.onpointerup=target.onlostpointercapture=null;
  clearTimeout(timer);target.style.opacity='';ghost?.remove();hover?.classList.remove('clipOver');
  if(long||owner!==state||ev.type!=='pointerup')return;
  if(!ghost){auditionFragment(clip);return}
  const under=document.elementFromPoint(ev.clientX,ev.clientY);
  if(!under?.closest('#field'))return;
  const slot=under.closest('[data-socket]'),[x,y]=canvasPoint(ev);
  if(!slot&&under.closest('.unit'))return;
  const where=slot?{owner:modOf(slot).id,slot:+slot.dataset.socket}:{x:x-52,y:y-35};
  // The printer is output-only. Never swap a different clip back into it.
  if(printed&&slot?.querySelector('[data-frag]'))return;
  moveFragment(clip,where);
 }
 target.onpointerup=target.onlostpointercapture=done;
},true);
