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
function automationPlayer(ctx,clock,project,nodes,music){
 const parts=new Map();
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
  const {n,k}=part;
  if(n.atAttack){n.atAttack.delete(k);return}
  if(n.autoPitch&&k==='freq'){delete n.autoPitch;music.retune(n);return}
  for(const {param,convert} of audioBindings(n,k)){
   param.cancelScheduledValues(ctx.currentTime);
   param.setValueAtTime(convert(actionValue(n.item,k)),ctx.currentTime);
  }
 }
 function sync(restart=false,tempo=false,beat=clock.now()){
  if(!project.automation&&!parts.size)return;
  const next=new Map();
  for(const moment of project.automation||[])for(const action of moment.actions){
   const {instrumentId,parameter:k,value,duration}=action,key=addressOf(action),n=nodes.get(instrumentId);
   if(!n||!deskAction(n.item,k)?.timed)continue;
   if(!next.has(key))next.set(key,{n,k,events:[],routed:!!n.route});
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
   parts.set(key,part);program(part);
  }
 }
 function override(id,key,value){
  const part=parts.get(id+':'+key);
  if(!part)return false;
  // A real hand takes the control until the next written gesture.
  part.points=compilePart(part.events,clock.now(),value,true);
  program(part);return true;
 }
 function reflect(beat=clock.now()){
  if(clock.offline||project!==state)return;
  for(const {n,k,points} of parts.values()){
   const m=n.item,value=partValue(points,beat);
   if(actionValue(m,k)===value)continue;
   writeAction(m,k,value);deskHistory.follow(m,k,value);paintAction(m,k);
  }
 }
 return {sync,override,reflect};
}
