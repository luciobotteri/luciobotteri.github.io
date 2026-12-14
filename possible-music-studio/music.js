'use strict';
// A timeline is local to a graph. Its position is expressed in quarter notes.
// Clock state lives outside saved sessions, except for tempo.
const musicTypes=new Map();
const outputPort=k=>k==='send'||/^trig\d+$/.test(k);
const endLeaf=m=>m.type==='rack'?endLeaf(lastOf(m)):m;
const startLeaf=m=>m.type==='rack'?startLeaf(firstOf(m)):m;
function signal(m,k){
 if(k==='notes'||k==='phrases')return k;
 if(/^trig\d+$/.test(k))return 'trigger';
 if(k==='send')return musicTypes.get(endLeaf(m).type)?.signal||'audio';
 return 'audio';
}
function compatible(a,k,b,p){
 return outputPort(k)&&!outputPort(p)&&
   (signal(a,k)===signal(b,p)||signal(a,k)==='trigger'&&p==='notes');
}
function readInt(v,min,max){
 if(!Number.isInteger(v)||v<min||v>max)throw Error('range');
 return v;
}
function validateEdges(items,links){
 const incoming=new Set(),degree=new Map(items.map(m=>[m.id,0])),next=new Map();
 for(const l of links){
  if(l.port==='phrases'||l.port==='notes'){
   const key=l.to+':'+l.port;
   if(incoming.has(key))throw Error('input');incoming.add(key);
  }
  degree.set(l.to,degree.get(l.to)+1);
  if(!next.has(l.from))next.set(l.from,[]);
  next.get(l.from).push(l.to);
 }
 const queue=items.filter(m=>!degree.get(m.id)).map(m=>m.id);
 for(const id of queue)for(const to of next.get(id)||[]){
  degree.set(to,degree.get(to)-1);
  if(!degree.get(to))queue.push(to);
 }
 if(queue.length!==items.length)throw Error('cycle');
}
function timeline(ctx,project,offline,offset){
 const origin=ctx.currentTime+(offline?0:.035),period=60/(project.bpm||120);
 const now=()=>Math.max(offset,offset+(ctx.currentTime-origin)/period);
 const tracks=[],views=new Map(),cleanups=[];
 let timer;
 function track(id,step,duration,event){
  let i=Math.max(0,Math.ceil(offset/step-1e-6));
  const pending=[];
  tracks.push(until=>{
   // Skip missed attacks on wake. Never replay a backlog in a burst.
   i=Math.max(i,Math.ceil((now()-.012/period)/step));
   while(i*step<until){
    const time=origin+(i*step-offset)*period;
    const cursor=event(i,time,step*period,duration,offline);
    if(cursor&&!offline)pending.push({time,cursor});
    i++;
   }
   while(pending.length&&pending[0].time<=ctx.currentTime)views.set(id,pending.shift().cursor);
  });
 }
 function start(){
  const tick=()=>{const until=offline?ctx.length/ctx.sampleRate/period:now()+.085/period;for(const fn of tracks)fn(until)};
  tick();if(!offline&&tracks.length)timer=setInterval(tick,20);
 }
 return {track,now,start,views,offline,cleanups,stop(){clearInterval(timer);for(const stop of cleanups)stop()}};
}
function transportView(){
 const active=!!sound.graph;
 for(const [id,k] of [['rewind','rewind'],['halt','halt'],['play',active?'pauseClock':'runClock']]){
  const el=$('#'+id);el.title=tr(k);el.setAttribute('aria-label',el.title);
 }
 $('#play').setAttribute('aria-pressed',String(active));
 $('#play').innerHTML='<svg class="ico" viewBox="0 0 24 24" fill="currentColor">'+
 (active?'<path d="M7 5v14M17 5v14" stroke-width="4"/>':'<path d="M6 4v16l13-8z" fill="currentColor"/>')+'</svg>';
 $('#bpm').value=state.bpm;clockDisplay();
}
function clockDisplay(){
 const beat=Math.floor(sound.position()),out=$('#position');
 const label=String(Math.floor(beat/4)+1).padStart(3,'0')+'.'+(beat%4+1);
 if(out.textContent!==label)out.textContent=label;
 if(sound.graph)for(const [id,view] of sound.graph.clock.views){
  const m=byId(id);if(m)musicTypes.get(m.type)?.paint?.(m,view);
 }
}
function initClock(){
 $('#play').onclick=()=>toggleAudio(true);
 $('#halt').onclick=()=>{if(sound.graph)toggleAudio();else{sound.offset=0;transportView()}};
 $('#rewind').onclick=()=>{sound.offset=0;sound.sync(true);clockDisplay()};
 $('#bpm').onchange=e=>{
  const bpm=clamp(Math.round(+e.target.value||state.bpm),1,300);
  if(state.bpm!==bpm){state.bpm=bpm;sound.sync();save()}
  e.target.value=bpm;
 };
 $('#bpm').onkeydown=e=>{if(e.key==='Enter')e.target.blur()};
}
