'use strict';
// The grid measures quarter notes. Each running instrument owns its origin.
function hasTransport(m){
 const spec=musicTypes.get(m.type);
 return !!(spec?.play||spec?.pulse||Object.hasOwn(patterns,m.type));
}
function gridSize(m){
 const d=m.music||{};
 return 4/(d.division||d.loops?.[d.selected]?.division||16);
}
const barSynced=m=>m.type==='seq'||m.type==='drums';
function localTransport(m,clock){
 let running=!m.paused,base=0,start=0;
 // Fresh purchases join the next grid line, not an arbitrary step in a song.
 if(!clock.resuming&&!clock.offline&&clock.now()>0){
  const step=barSynced(m)?4:gridSize(m);start=Math.ceil(clock.now()/step)*step;
 }
 function position(beat=clock.now()){return base+(running?Math.max(0,beat-start):0)}
 function change(reset=false,beat=clock.now()){
  const step=gridSize(m),active=!m.paused;
  if(!reset&&active===running)return false;
  base=reset?0:Math.ceil(position(beat)/step-1e-6)*step;
  const grid=barSynced(m)&&active?4:step;
  start=Math.ceil(beat/grid-1e-6)*grid;
  running=active;
  return true;
 }
 function tick(beat,resolution){
  if(!running||beat<start-1e-6)return;
  return Math.round(position(beat)/resolution);
 }
 return {change,tick,position,snapshot:()=>({running,base,start}),align(other){({running,base,start}=other.snapshot())},waiting:()=>running&&clock.now()<start};
}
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
 return PMCore.portSignal(k,outputPort(k)?musicTypes.get(endLeaf(m).type)?.signal:undefined);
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
 const cables=new Set(),incoming=new Set(),degree=new Map(items.map(m=>[m.id,0])),next=new Map();
 // Returns feed only the main bus. Model that join explicitly so a
 // send → effect → return path is valid but main → effect → return is not.
 const bus=id=>id+':main';
 function edge(from,to){
  degree.set(to,degree.get(to)+1);
  if(!next.has(from))next.set(from,[]);
  next.get(from).push(to);
 }
 for(const m of items)if(m.type==='mixPro'){
  degree.set(bus(m.id),0);edge(m.id,bus(m.id));
 }
 for(const l of links){
  if(!compatible(modules.get(l.from),l.source||'send',modules.get(l.to),l.port))throw Error('wrongSignal');
  const identity=JSON.stringify([l.from,l.source||'send',l.to,l.port]);
  if(cables.has(identity))throw Error('duplicateCable');
  cables.add(identity);
  if(exclusiveInput(l.port)){
   const key=l.to+':'+inputSlot(modules.get(l.to),l.port);
   if(incoming.has(key))throw Error('input');incoming.add(key);
  }
  const main=modules.get(l.from).type==='mixPro'&&(l.source||'send')==='send';
  const ret=modules.get(l.to).type==='mixPro'&&['returnA','returnB'].includes(l.port);
  edge(main?bus(l.from):l.from,ret?bus(l.to):l.to);
 }
 const queue=items.filter(m=>!degree.get(m.id)).map(m=>m.id);
 for(const id of queue)for(const to of next.get(id)||[]){
  degree.set(to,degree.get(to)-1);
  if(!degree.get(to))queue.push(to);
 }
 if(queue.length!==degree.size)throw Error('cycle');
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
  if(!offline&&ctx.state==="suspended")return;
  const until=offline?ctx.length/ctx.sampleRate/period:Math.min(api.beforeTick?.()??Infinity,now()+(api.liveControls?.018:.085)/period);
  // Interleave the lookahead by 32nd, so a later generation cannot
  // overwrite a phrase before earlier attacks have been scheduled.
  const entries=[...tracks.values()].sort((a,b)=>a.priority-b.priority);
  if(!offline||api.liveControls)for(let edge=Math.floor(now()*16)/16;edge<until;edge+=.0625)
   for(const entry of entries)entry.schedule(edge);
  for(const entry of entries)entry.schedule(until);
  api.flushBursts?.(until);
  api.flushChords?.();
 }
 function start(){
  if(!offline&&ctx.state==="suspended")return;
  tick();
  if(!offline&&!timer)timer=setInterval(tick,8);
 }
 function untrack(id){
  tracks.delete(id);views.delete(id);

 }
 function clear(){clearInterval(timer);timer=null;for(const id of tracks.keys())untrack(id)}
 const api={track,untrack,now,timeAt,beatAt,tempo,rebase,start,views,offline,tracks,clear,stop:clear};return api;
}
function transportView(){
 const active=sound.score.running;
 for(const [id,k] of [['rewind','resetStudio'],['scoreRewind','rewind'],['halt','halt'],['play',active?'pauseClock':'runClock']]){
  const el=$('#'+id);el.title=(id==='rewind'?'Sync · ':'')+tr(k);el.setAttribute('aria-label',el.title);
 }
 $('#play').setAttribute('aria-pressed',String(active));
 $('#play').innerHTML='<svg class="ico" viewBox="0 0 24 24" fill="currentColor">'+
 (active?'<path d="M7 5v14M17 5v14" stroke-width="4"/>':'<path d="M6 4v16l13-8z" fill="currentColor"/>')+'</svg>';
 $('#bpm').value=state.bpm;clockDisplay();
}
function paintAllocations(graph){
 for(const panel of document.querySelectorAll('[data-allocator]')){
  const rows=graph?.nodes.get(+panel.dataset.allocator)?.noteOutputs;
  for(const [i,row] of Array.from(panel.children).entries()){
   const held=rows?.get(allocationPorts[i])?.find(e=>e.time<=sound.ctx.currentTime&&e.end>sound.ctx.currentTime);
   const text=held?pitchName(Math.round(held.note)):'—';
   if(row.children[1].textContent===text)continue;
   row.children[1].textContent=text;
   row.classList.toggle('lit',!!held);
  }
 }
}
function clockDisplay(){
 for(const el of document.querySelectorAll('[data-local=running]')){
  const m=modOf(el);
  if(m&&barSynced(m))el.classList.toggle('awaitBar',!!sound.graph?.music.transports.get(m.id)?.waiting());
 }
 paintRolls();paintMixerLevels();
 paintAllocations(sound.graph||keyboardGraph);
 paintChords(sound.graph||keyboardGraph);
 const beat=Math.floor(sound.scorePosition()),out=$('#position');
 const label=String(Math.floor(beat/4)+1).padStart(3,'0')+'.'+(beat%4+1);
 if(out.textContent!==label)out.textContent=label;
 $('#pulseLamp').classList.toggle('lit',sound.powered&&sound.position()%1<.15);
 for(const field of document.querySelectorAll('[data-transpose]')){
  const n=sound.graph?.nodes.get(+field.dataset.transpose),note=n?.transpose;
  const delta=note==null?0:+(note-n.item.p.shiftReference).toFixed(2);
  const text=note==null?'—':pitchName(Math.round(note))+' → '+(delta>0?'+':'')+delta+' st';
  if(field.textContent!==text)field.textContent=text;
 }

 for(const m of visibleItems())if(m.type==='seq'&&!sound.graph?.clock.views.has(m.id))paintSequence(m);
 if(sound.graph)for(const [id,view] of sound.graph.clock.views){
  const m=byId(id);if(m)musicTypes.get(m.type)?.paint?.(m,view);
 }
}
function initClock(){
 rack.addEventListener('click',e=>{
  const b=e.target.closest('[data-local]');if(!b)return;
  const m=modOf(b),key=b.dataset.local;
  if(!momentsPanel.canTake(m,key))return;
  performAction(m,key,key==='running'?!!m.paused:true);
  if(!momentsPanel.take(m,key))save();
 });
 function move(run,restart){sound.moveScore(run,restart);transportView();momentsPanel.tick()}
 $('#play').onclick=()=>move(!sound.score.running,false);
 $('#halt').onclick=()=>move(false,true);
 $('#scoreRewind').onclick=()=>move(sound.score.running,true);
 $('#rewind').onclick=()=>{sound.resetStudio();resetPlayheads();paint();transportView()};
 $('#bpm').onchange=e=>{
  const bpm=clamp(Math.round(+e.target.value||state.bpm),1,300);
  if(state.bpm!==bpm){state.bpm=bpm;sound.sync();save()}
  e.target.value=bpm;
 };
 $('#bpm').onkeydown=e=>{if(e.key==='Enter')e.target.blur()};
}

function transportKeys(m){
 const local=m.type==='pianoRoll'&&(m.rollDockTop||rollBelow(m))?'<span class="rollFollower">'+rollButtons(m,true,true)+'</span>':'';
 if(m.rollDockTop)return local;
 if(!hasTransport(m))return '';
 const key=(action,label,path,pressed='')=>'<button class="localKey" data-local="'+action+'" title="'+tr(label)+'" aria-label="'+tr(label)+'" '+pressed+'><svg class="ico" viewBox="0 0 24 24"><path d="'+path+'"/></svg></button>';
 return '<span class="localKeys">'+key('running',barSynced(m)?'barPlay':'runLocal','M6 4v16l13-8Z','aria-pressed="'+!m.paused+'"')+key('reset','resetLocal','M5 5v14M19 5 8 12l11 7z')+'</span>'+local;
}
function setTransport(m,key,value,single=false){
 if(!single&&m.type==='pianoRoll'){
  const pos=key==='reset'||(key==='running'&&value&&!m.music.loop&&rollPosition(m)>=m.music.length)?0:rollPosition(m);
  for(const v of rollGroup(m))setTransport(v,key,value,true);
  rollSeek(m,pos);
  return;
 }
 writeAction(m,key,value);
 sound.graph?.music.control(m,key==='reset');
 const unit=$('#m'+m.id);
 unit?.querySelector('[data-local=running]')?.setAttribute('aria-pressed',String(!m.paused));
 if(m.type==='pianoRoll')refreshRoll(m);
 else if(key==='reset'&&unit&&m.music)redrawMusic(m);
}
