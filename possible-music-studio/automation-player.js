'use strict';
// A part is compiled in musical time. Only the audio scheduling boundary
// converts positions to seconds. No DOM timer drives an audible ramp.
function compilePart(events,beat,initial,manual=false){
 const points=[{beat,value:initial}];
 for(const {at,value,duration=0} of events){
  if(at<beat&&(manual||at+duration<=beat)||manual&&at===beat)continue;
  if(duration){
   if(at>beat)points.push({beat:at,value:points.at(-1).value});
   points.push({beat:at+duration,value,ramp:true});
  }else points.push({beat:at,value});
 }
 return points;
}
function pointAfter(points,beat){
 let l=0,r=points.length;
 while(l<r){
  const mid=(l+r)>>1;
  if(points[mid].beat>beat+1e-9)r=mid;else l=mid+1;
 }
 return l;
}
function partValue(points,beat){
 const i=pointAfter(points,beat),a=points[Math.max(0,i-1)],b=points[i];
 if(!b?.ramp||beat<=a.beat)return a.value;
 return a.value+(b.value-a.value)*(beat-a.beat)/(b.beat-a.beat);
}
// The score observes the grid but owns its cursor. Pausing never rebases the grid.
function scoreClock(grid,transport){
 let origin=grid.now()-transport.beat;
 const now=()=>transport.running?Math.max(0,grid.now()-origin):transport.beat;
 function move(running,beat){
  transport.beat=beat;
  transport.running=running;
  origin=grid.now()-beat;
 }
 return {now,move,get running(){return transport.running},offline:grid.offline,
  beatAt:time=>grid.beatAt(time)-origin,timeAt:beat=>grid.timeAt(beat+origin)};
}
function automationPlayer(ctx,grid,project,nodes,music,transport={running:true,beat:0}){
 const clock=scoreClock(grid,transport);
 const parts=new Map();
 let applying=false,deadline=Infinity;
 // Commands run once. Bound audio curves stay on the Web Audio clock.
 function gestures(){
  if(applying||!clock.running||clock.offline||project!==state)return;
  applying=true;
  try{
   const beat=clock.now();deadline=Infinity;
   for(const part of parts.values()){
    const {n,k,rule,events}=part;
    if(!rule.gesture)continue;
    while(part.next<events.length&&clock.timeAt(events[part.next].at)<=ctx.currentTime+.015){
     const event=events[part.next++];
     if(!event.duration)applyGesture(n.item,k,event.value);
    }
    if(events[part.next])deadline=Math.min(deadline,grid.beatAt(clock.timeAt(events[part.next].at)));
    const last=events[part.next-1];
    if(last?.duration){
     let v=partValue(part.points,beat);
     if(rule.integer)v=Math.round(v);
     if(v!==actionValue(n.item,k))applyGesture(n.item,k,v);
    }
   }
  }finally{applying=false}
 }
 function applyGesture(m,k,v){
  if(performAction(m,k,v,true)){
   deskHistory.follow(m,k,v);
  }
 }
 grid.beforeTick=()=>{
  if(applying||!clock.running)return Infinity;
  gestures();return deadline;
 };
 function schedule(part,{param,convert},time,end=Infinity){
  const {points,n,k}=part;
  const start=Math.max(points[0].beat,clock.beatAt(time));
  // dB controls already convert to linear amplitude on the audio thread.
  const exp=(k==='boost'&&n.item.type==='gain')||(k==='res'&&!['filter','high'].includes(n.item.type));
  const ramp=(v,t)=>exp?param.exponentialRampToValueAtTime(v,t):param.linearRampToValueAtTime(v,t);
  if(param.cancelAndHoldAtTime)param.cancelAndHoldAtTime(time);
  else param.cancelScheduledValues(time);
  param.setValueAtTime(convert(partValue(points,start)),time);
  for(let i=pointAfter(points,start);i<points.length;i++){
   const point=points[i],when=clock.timeAt(point.beat);
   if(when>end){
    if(point.ramp)ramp(convert(partValue(points,clock.beatAt(end))),end);
    break;
   }
   if(point.ramp)ramp(convert(point.value),when);
   else if(k==='mode'||k==='shape')param.setTargetAtTime(convert(point.value),when,.003);
   else param.setValueAtTime(convert(point.value),when);
  }
 }
 function program(part){
  if(part.rule.gesture)return;
  const {n,k}=part;
  if(n.atAttack){
   n.atAttack.set(k,time=>partValue(part.points,clock.beatAt(time)));
   return;
  }
  if(k==='freq'&&n.route){
   n.autoPitch=(param,note,time,end)=>{
    const ratio=note==null?1:pitchHz(note)/n.route.base;
    schedule(part,{param,convert:v=>Math.min(ctx.sampleRate*.46,v*ratio)},time,end);
   };
   music.retune(n);
  }else{
   if(k==='freq')delete n.autoPitch;
   for(const binding of audioBindings(n,k))schedule(part,binding,Math.max(ctx.currentTime,clock.timeAt(part.points[0].beat)));
  }
 }
 function clear(part){
  if(part.rule.gesture)return;
  const {n,k}=part;
  if(n.atAttack){n.atAttack.delete(k);return}
  if(n.autoPitch&&k==='freq'){delete n.autoPitch;music.retune(n);return}
  for(const {param,convert} of audioBindings(n,k)){
   param.cancelScheduledValues(ctx.currentTime);
   param.setValueAtTime(convert(actionValue(n.item,k)),ctx.currentTime);
  }
 }
 function sync(restart=false,tempo=false){
  if(applying||!clock.running||!project.automation&&!parts.size)return;
  const beat=clock.now();
  const next=new Map();
  for(const moment of project.automation||[])for(const action of moment.actions){
   const {instrumentId,parameter:k,value,duration}=action,key=addressOf(action),n=nodes.get(instrumentId);
   if(!n||!deskAction(n.item,k)?.timed)continue;
   if(!next.has(key))next.set(key,{n,k,rule:deskAction(n.item,k),events:[],routed:!!n.route});
   next.get(key).events.push({at:moment.beat,value,duration});
  }
  for(const [key,old] of parts)if(!next.has(key)){
   if(old.n===nodes.get(old.n.item.id))clear(old);
   parts.delete(key);
  }
  for(const [key,part] of next){
   const old=parts.get(key),{n,k}=part;
   part.signature=JSON.stringify(part.events);
   if(!restart&&old?.n===n&&old.signature===part.signature){
    if(tempo||old.routed!==part.routed){old.routed=part.routed;program(old)}
    continue;
   }
   part.points=compilePart(part.events,beat,actionValue(n.item,k));
   part.next=part.events.findIndex(e=>e.at>=beat-1e-6||e.at+e.duration>beat);
   if(part.rule.gesture&&part.events[part.next]?.at===beat&&transport.resume&&!part.events[part.next].duration)part.next++;
   if(part.next<0)part.next=part.events.length;
   parts.set(key,part);program(part);
  }
 }
 function override(id,key,value){
  const part=parts.get(id+':'+key);
  if(!part)return false;
  // A real hand takes the control until the next written gesture.
  part.points=compilePart(part.events,clock.now(),value,true);
  if(part.rule.gesture){
   part.next=pointAfter(part.events.map(e=>({beat:e.at})),clock.now());
   if(part.events[part.next-1]?.duration)part.events[part.next-1].duration=0;
   return false;
  }
  program(part);return true;
 }
 function reflect(beat=clock.now()){
  if(clock.offline||project!==state)return;
  for(const {n,k,points,rule} of parts.values()){
   if(rule.gesture)continue;
   const m=n.item,value=partValue(points,beat);
   if(actionValue(m,k)===value)continue;
   writeAction(m,k,value);deskHistory.follow(m,k,value);paintAction(m,k);
  }
 }
 function move(running,rewind=false){
  const beat=clock.now();
  reflect(beat);
  for(const part of parts.values())clear(part);
  parts.clear();
  transport.resume=!rewind&&beat>0;
  clock.move(running,rewind?0:beat);
  if(running){sync(true);if(ctx.state!=="suspended")gestures()}
 }
 return {sync,override,reflect,move,clock};
}
