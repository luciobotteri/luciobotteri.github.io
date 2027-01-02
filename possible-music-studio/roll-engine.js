'use strict';
// A score uses integer ticks. The tape head and armed keys belong to a live graph.
const rollHeads=new WeakMap(),rollQ=scoreQuarter,rollBar=4*rollQ;
function rollGrip(d,t,unit){
 const threshold=Math.min(9/unit,(d.right-d.left)*.32);
 if(Math.abs(t-d.left)<=threshold)return 'left';
 if(Math.abs(t-d.right)<=threshold)return 'right';
 return t>d.left&&t<d.right?'move':'draw';
}
function rollCursor(mode){
 return mode==='move'?'grab':mode==='draw'?'crosshair':'ew-resize';
}
// Both rulers use musical ticks. Keep the opposite edge fixed on resize.
function rollRange(d,a,t,step){
 const snap=v=>step*Math.round(v/step);
 let {left,right}=a;
 if(a.mode==='left')left=clamp(snap(t),0,right-rollBar);
 else if(a.mode==='right')right=clamp(snap(t),left+rollBar,d.length);
 else if(a.mode==='move'){
  const width=right-left;
  left=clamp(snap(left+t-a.t),0,d.length-width);right=left+width;
 }else{
  const anchor=clamp(snap(a.t),0,d.length);
  if(t<a.t){
   right=Math.max(rollBar,anchor);left=clamp(snap(t),0,right-rollBar);
  }else{
   left=Math.min(d.length-rollBar,anchor);right=clamp(snap(t),left+rollBar,d.length);
  }
 }
 return {left,right};
}
function blankRoll(){return {length:8*rollQ,notes:[],left:0,right:8*rollQ,loop:true,monitor:true,quant:0}}
function readRoll(d){
 const int=(x,min=0,max=Number.MAX_SAFE_INTEGER)=>readInt(x,min,max);
 const length=Math.max(rollBar,int(d.length,1)),left=Math.min(int(d.left,0,length-1),length-rollBar);
 const right=Math.max(left+rollBar,int(d.right,d.left+1,length));
 const ends=new Map();
 const notes=d.notes.map(n=>({note:int(n.note,0,127),start:int(n.start,0,length-1),duration:int(n.duration,1,length-n.start),velocity:int(n.velocity,1,127)})).sort((a,b)=>a.start-b.start);
 for(const n of notes){
  if(ends.get(n.note)>n.start)throw Error('Overlapping pitch');
  ends.set(n.note,n.start+n.duration);
 }
 const bend=readBend(d.bend??[],length);
 return {length,left,right,notes,...(bend.length?{bend}:{}),loop:!!d.loop,monitor:!!d.monitor,quant:[4,8,16,32].includes(d.quant)?d.quant:0};
}
function growRoll(d,end){
 if(end<=d.length)return;
 if(d.right===d.length)d.right=end;
 d.length=end;
}
function addToRoll(d,fragment,at){
 const {score,cursor}=overlayScore(d,fragment,at);
 growRoll(d,score.length);d.notes=score.notes;return cursor;
}
function rollWrap(d,x){
 return d.loop&&x>=d.right?d.left+(x-d.left)%(d.right-d.left):x;
}
function rollRuntime(m){
 let h=rollHeads.get(m);
 if(!h){h={punched:new Map(),offset:0,rec:false,down:new Set(),monitor:new Set()};rollHeads.set(m,h)}
 return h;
}
function rollPosition(m){
 const h=rollRuntime(m),d=m.music;
 if(m.paused&&h.cursor!=null)return Math.min(d.length,h.cursor);
 const x=Math.round((h.transport?.position()||0)*rollQ)+h.offset;
 return Math.min(d.length,rollWrap(d,Math.max(0,x)));
}
function rollSeek(m,x){
 const beat=sound.graph?.clock.now()??0;
 for(const v of rollGroup(m)){
  sound.graph?.music.control(v,false,beat,true);
  const h=rollRuntime(v);
  h.cursor=v.paused?Math.min(v.music.length,x):null;h.punched.clear();
  h.offset=Math.round(x-(h.transport?.position(beat)||0)*rollQ);
  h.chase=true;
 }
}
function captureRoll(m,start,length,note,velocity){
 const d=m.music,step=d.quant?4*rollQ/d.quant:1;
 let x=rollWrap(d,Math.round(start/step)*step),span=Math.max(step,Math.round(length/step)*step);
 if(d.loop)span=Math.min(span,d.right-x+d.right-d.left);
 while(span>0){
  const duration=d.loop?Math.min(span,d.right-x):span;
  addToRoll(d,{length:duration,notes:[{start:0,duration,note,velocity}]},x);
  span-=duration;x=d.left;
 }
}
function buildRoll({item:m,n,ctx,clock}){
 const h=clock.offline?{}:rollRuntime(m);
 n.playNote=()=>{};
 n.bindRoll=(transport,trigger,keyDown,bend)=>{
  h.sendBend=(value,time)=>bend(m,value,time);
  n.bend=(value,time,replay)=>{
   const d=m.music;
   if(h.rec&&!replay&&!m.paused&&!clock.offline&&byId(m.id)===m){
    const t=rollPosition(m);
    if(!h.tracing&&t>0)writeBend(d,t-1,0);
    h.tracing=value!==0;writeBend(d,t,value);
    if(value===0)save();else controllers.queueSave();
    rollEditor?.drawBend?.();
   }
   if(d.monitor){
    h.liveBend=value;h.lastBend=undefined;
    h.sendBend(value,time);
   }
  };
  h.transport=transport;h.chase=true;
  const seen=new WeakSet();
  n.playNote=e=>{
   if(seen.has(e))return;
   const d=m.music,live=!clock.offline&&byId(m.id)===m;
   const held=!Number.isFinite(e.end);
   let up;
   if(d.monitor){
    if(held){up=keyDown(m,e.note,e.velocity);h.monitor.add(up)}
    else trigger(m,'send',e.note,e.time,e.end-e.time,e.velocity);
   }
   if(!live||!h.rec||m.paused)return up&&(()=>{up();h.monitor.delete(up)});
   seen.add(e);
   const beat=clock.beatAt(e.time),start=Math.max(0,Math.round(transport.position(beat)*rollQ)+h.offset);
   let finished=false;
   function finish(){
    if(finished)return;
    finished=true;h.down.delete(finish);
    if(byId(m.id)!==m)return;
    const duration=(clock.beatAt(held?ctx.currentTime:e.end)-beat)*rollQ;
    captureRoll(m,start,duration,Math.max(0,Math.min(127,Math.round(e.note))),Math.max(1,Math.min(127,Math.round(e.velocity))));
    // A scheduled attack is already audible through Monitor. Its new
    // score entry becomes eligible only on the following pass.
    if(!held){
     const x=rollWrap(m.music,start);
     const step=m.music.quant?4*rollQ/m.music.quant:1;
     const at=rollWrap(m.music,Math.round(start/step)*step);
     h.punched.set(Math.round(e.note)+'@'+at,start+Math.max(0,at-x));
    }
    syncRollRange(m);save();refreshRoll(m);
   }
   if(!held){finish();return}
   h.down.add(finish);
   return ()=>{finish();up?.();h.monitor.delete(up)};
  };
 };
 n.silence=()=>{if(!clock.offline){for(const off of h.monitor)off();h.monitor.clear()}};
 n.rollHead=h;
}
function rollPulse({item:m,node,tick,seconds,time,trigger,offline}){
 const d=m.music,h=node.rollHead;
 let remaining=rollQ/8,elapsed=0,x=Math.max(0,tick*remaining+(h.offset||0));
 const unit=seconds/remaining;
 if(!d.loop&&x>=d.length){
  if(!h.rec){
   if(h.lastBend&&!h.liveBend){h.sendBend(0,time);h.lastBend=0}
   return;
  }
  growRoll(d,x+rollQ);syncRollRange(m);save();refreshRoll(m);
 }
 while(remaining>0){
  x=rollWrap(d,x);
  const span=Math.min(remaining,(d.loop?d.right:d.length)-x);
  if(span<=0)break;
  if(d.bend?.length&&!h.liveBend&&!h.rec){
   for(let delta=0;delta<span;delta+=rollQ/64){
    const value=bendAt(d,x+delta);
    if(value!==h.lastBend||h.chase)h.sendBend(value,time+(elapsed+delta)*unit);
    h.lastBend=value;
   }
  }
  // A note sounds only when the playhead crosses its attack.
  let a=0,b=d.notes.length;
  while(a<b){const mid=(a+b)>>1;if(d.notes[mid].start<x)a=mid+1;else b=mid}
  for(let i=a;i<d.notes.length;i++){
   const n=d.notes[i];if(n.start>=x+span)break;
   if(h.punched?.size){
    const id=n.note+'@'+n.start,until=h.punched.get(id);
    if(until!=null){
     if(tick*rollQ/8+h.offset+elapsed+n.start-x<=until+1)continue;
     h.punched.delete(id);
    }
   }
   const begin=Math.max(n.start,x),end=Math.min(n.start+n.duration,d.loop?d.right:d.length);
   if(end>begin)trigger(m,'send',n.note,time+(elapsed+begin-x)*unit,(end-begin)*unit,n.velocity);
  }
  h.chase=false;x+=span;remaining-=span;elapsed+=span;
 }
}
