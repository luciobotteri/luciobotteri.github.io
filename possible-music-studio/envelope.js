'use strict';
// A unipolar control signal, driven by discrete trigger events.
// Its time scale is independent of the sequencer grid and of the transport tempo.
module('envelope','modulators','Activity',{}, {tone:'blue',ports:{fire:[50,0],send:[50,100]}});
const envelopeCurve=[[.004,1],[.028,.62],[.082,.27],[.155,.09],[.24,.018],[.30,0]];
function buildEnvelope({n,ctx,sources,item}){
 const source=ctx.createConstantSource(),amount=source.offset;
 source.offset.value=0;sources.push(source);n.out=source;

 // Store the linear segments we actually scheduled, so even a future retrigger
 // starts from the level the previous strike will have reached at that instant.
 let points=[[0,0]];
 function cut(time){
  let i=points.findIndex(([at])=>at>=time);
  if(i<0)i=points.length;
  const [a,x]=points[i-1]||[0,0],[b,y]=points[i]||[time,x];
  const value=b===a?x:x+(y-x)*(time-a)/(b-a);
  amount.cancelScheduledValues(time);
  if(i<points.length&&i>0)amount.linearRampToValueAtTime(value,time);
  else amount.setValueAtTime(value,time);
  points.length=i;points.push([time,value]);
  // Only past segments can be discarded. Keep one point before the playhead.
  while(points.length>1&&points[1][0]<=ctx.currentTime)points.shift();
  return value;
 }
 function ramp(t,value){
  points.push([t,value]);amount.linearRampToValueAtTime(value,t);
 }
 n.fire=event=>{
  const t=event.time;
  cut(t);
  for(const [delta,level] of envelopeCurve)ramp(t+delta,level*event.velocity/127);
 };
 if(item?.type==='ahdsr'){
  let generation=0;
  function play(event,trigger){
   const p=item.p,peak=event.velocity/127,t=Math.max(ctx.currentTime,event.time);
   const top=t+p.attack/1000,fall=top+p.hold/1000,plateau=fall+p.decay/1000;
   const token=++generation;
   cut(t);
   ramp(top,peak);
   if(fall>top)ramp(fall,peak);
   ramp(plateau,peak*p.sustain/100);
   function release(at){
    if(token!==generation)return;
    cut(at);ramp(at+p.envRelease/1000,0);
   }
   if(trigger)release(plateau+p.envTime/1000);
   else if(Number.isFinite(event.end))release(event.end);
   return ()=>release(ctx.currentTime);
  }
  n.fire=event=>play(event,true);
  n.playNote=event=>play(event,false);
  n.silence=()=>{generation++;n.cancelPulses()};
 }
 n.cancelPulses=()=>{
  const t=ctx.currentTime;
  cut(t);ramp(t+.008,0);
 };
}
function envelopeFace(){
 return '<div class="envFace"><svg viewBox="0 0 96 24" preserveAspectRatio="none" aria-hidden="true"><path d="M1 22L5 2L14 10L32 17L54 21L92 22" fill="none" stroke="currentColor" stroke-width="2"/></svg><span>TRIG → ENV</span></div>';
}
musicTypes.set('envelope',{signal:'envelope',create:()=>({}),read:()=>({}),size:()=>[150,112],face:envelopeFace,build:buildEnvelope});

// A strike has no musical note-off. Its extra Time dial sets the sustain span.
module('ahdsr','modulators','Activity',{attack:12,hold:30,decay:125,sustain:45,envTime:95,envRelease:210},
 {tone:'blue',ports:{notes:[0,30],fire:[0,46],send:[100,38]}});
function envelopeHasNotes(m){
 return patch().links.some(l=>l.to===m.id&&l.port==='notes');
}
function ahdsrCurve(m){
 const p=m.p,notes=envelopeHasNotes(m);
 // Compress long phases for legibility. The plateau on Notes is illustrative.
 const spans=[p.attack,p.hold,p.decay,notes?180:p.envTime,p.envRelease].map(Math.sqrt);
 const scale=300/spans.reduce((a,b)=>a+b),level=80-.68*p.sustain;
 let x=0;
 const line=spans.map((span,i)=>{
  const prior=x;x+=scale*span;
  const y=[12,12,level,level,80][i];
  return '<path d="M'+prior+' '+[80,12,12,level,level][i]+' L'+x+' '+y+'"'+(notes&&i===3?' stroke-dasharray="4 4"':'')+'/>';
 }).join('');
 return '<g stroke="currentColor" stroke-width="2.5" stroke-linecap="round">'+line+'</g>';
}
function ahdsrFace(m){
 const notes=envelopeHasNotes(m);
 return '<div class="ahDisplay"><div><span>NOTE</span><span>TRIG</span></div>'+
  '<svg class="contourShape" viewBox="-4 0 308 92" preserveAspectRatio="none" aria-label="'+tr('curve')+'">'+ahdsrCurve(m)+'</svg><span>ENV</span></div>'+
  '<div class="ahControls">'+Object.keys(m.p).map(k=>notes&&k==='envTime'?'<div class="keyGate">Time<br>↔<br>Note</div>':knob(m,k,false,null,true)).join('')+'</div>';
}
musicTypes.set('ahdsr',{signal:'envelope',create:()=>({}),read:()=>({}),size:(_,small)=>small?[318,397]:[490,286],face:ahdsrFace,build:buildEnvelope});
