'use strict';
// One timeline per transport. Its position is expressed in quarter notes.
// Clock state lives outside saved sessions, except for tempo.
const musicTypes=new Map();
const {outputPort,exclusiveInput}=PMCore;
const endLeaf=m=>m.type==='rack'?endLeaf(lastOf(m)):m;
const startLeaf=m=>m.type==='rack'?startLeaf(firstOf(m)):m;
// A grouped sequencer can still expose its numbered triggers beside the kit audio.
function triggerOwner(m){
 if(m.type!=='rack')return m;
 const sources=leaves(m.items).filter(x=>x.type==='drums');
 return sources.length===1?sources[0]:endLeaf(m);
}
function signal(m,k){
 return PMCore.portSignal(k,k==='send'?musicTypes.get(endLeaf(m).type)?.signal:undefined);
}
function socketRule(m,k){return types[startLeaf(m).type].sockets?.[k]}
function occupiedInput(m,k,links){
 return exclusiveInput(k)&&links.some(l=>l.to===m.id&&inputSlot(m,l.port)===inputSlot(m,k));
}
function compatible(a,k,b,p){
 return outputPort(k)&&!outputPort(p)&&PMCore.accepts(signal(a,k),signal(b,p),p,socketRule(b,p),!!modKey(p));
}
function portDetails(m){
 return Object.entries(portMap(m)).map(([key,[x,y]])=>({
  key,x,y,signal:signal(m,key),output:outputPort(key),exclusive:exclusiveInput(key),modulation:!!modKey(key)
 }));
}
function readInt(v,min,max){
 if(!Number.isInteger(v)||v<min||v>max)throw Error('range');
 return v;
}
// The two physical sockets drive one monophonic contour.
function inputSlot(m,port){
 return socketRule(m,port)?.slot??port;
}
function validateEdges(items,links){
 const modules=new Map(items.map(m=>[m.id,m]));
 const incoming=new Set(),degree=new Map(items.map(m=>[m.id,0])),next=new Map();
 for(const l of links){
  if(!compatible(modules.get(l.from),l.source||'send',modules.get(l.to),l.port))throw Error('wrongSignal');
  if(exclusiveInput(l.port)){
   const key=l.to+':'+inputSlot(modules.get(l.to),l.port);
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
 const tracks=new Map(),views=new Map();
 let origin,period,anchor,timer;
 const now=()=>anchor+Math.max(0,ctx.currentTime-origin)/period;
 const timeAt=beat=>origin+(beat-anchor)*period;
 const beatAt=time=>anchor+(time-origin)/period;
 function tempo(){
  const time=Math.max(ctx.currentTime,origin);
  anchor=beatAt(time);origin=time;period=60/(project.bpm||120);
 }
 function rebase(beat,lead=0){
  anchor=beat;period=60/(project.bpm||120);origin=ctx.currentTime+lead;
  for(const entry of tracks.values())entry.seek(beat);
  views.clear();
 }
 rebase(offset,offline?0:.035);
 function track(id,step,duration,event,priority=1){
  let i;
  const pending=[];
  function seek(beat){i=Math.max(0,Math.ceil(beat/step-1e-6));pending.length=0}
  function schedule(until){
   // Skip missed attacks on wake. Never replay a backlog in a burst.
   i=Math.max(i,Math.ceil((now()-.012/period)/step));
   while(i*step<until){
    const time=timeAt(i*step);
    const cursor=event(i,time,step*period,duration,offline);
    if(cursor&&!offline)pending.push({beat:i*step,cursor});
    i++;
   }
   while(pending.length&&timeAt(pending[0].beat)<=ctx.currentTime)views.set(id,pending.shift().cursor);
  }
  seek(now());tracks.set(id,{schedule,seek,priority});
 }
 function tick(){
  const until=offline?ctx.length/ctx.sampleRate/period:now()+.085/period;
  // Interleave the lookahead by 32nd, so a later generation cannot
  // overwrite a phrase before earlier attacks have been scheduled.
  const entries=[...tracks.values()].sort((a,b)=>a.priority-b.priority);
  if(!offline)for(let edge=Math.floor(now()*8)/8;edge<until;edge+=.125)
   for(const entry of entries)entry.schedule(edge);
  for(const entry of entries)entry.schedule(until);
 }
 function start(){
  tick();
  if(!offline&&tracks.size&&!timer)timer=setInterval(tick,20);
 }
 function untrack(id){
  tracks.delete(id);views.delete(id);
  if(!tracks.size){clearInterval(timer);timer=null}
 }
 function clear(){for(const id of tracks.keys())untrack(id)}
 return {track,untrack,now,timeAt,beatAt,tempo,rebase,start,views,offline,tracks,clear,stop:clear};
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
 refreshKitViews();
 if(sound.graph)for(const [id,view] of sound.graph.clock.views){
  const m=byId(id);if(m)musicTypes.get(m.type)?.paint?.(m,view);
 }
}
function initClock(){
 $('#play').onclick=()=>toggleAudio(true);
 $('#halt').onclick=()=>{endKeyboardAudio();if(sound.graph)toggleAudio();else{sound.offset=0;transportView()}};
 $('#rewind').onclick=()=>{sound.offset=0;sound.sync(true);clockDisplay()};
 $('#bpm').onchange=e=>{
  const bpm=clamp(Math.round(+e.target.value||state.bpm),1,300);
  if(state.bpm!==bpm){state.bpm=bpm;sound.sync();save()}
  e.target.value=bpm;
 };
 $('#bpm').onkeydown=e=>{if(e.key==='Enter')e.target.blur()};
}
