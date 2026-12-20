'use strict';
// A unipolar control signal, driven by discrete trigger events.
// Its time scale is independent of the sequencer grid and of the transport tempo.
module('envelope','modulators','Activity',{}, {tone:'blue',ports:{fire:[50,0],send:[50,100]}});
const envelopeCurve=[[.004,1],[.028,.62],[.082,.27],[.155,.09],[.24,.018],[.30,0]];
function buildEnvelope({n,ctx,sources}){
 const source=ctx.createConstantSource(),amount=source.offset;
 source.offset.value=0;sources.push(source);n.out=source;
 const shape=envelopeCurve;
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
  for(const [delta,level] of shape)ramp(t+delta,level*event.velocity/127);
 };
 n.cancelPulses=()=>{
  const t=ctx.currentTime;
  cut(t);ramp(t+.008,0);
 };
}
function envelopeFace(){
 return '<div class="envFace"><svg viewBox="0 0 96 24" preserveAspectRatio="none" aria-hidden="true"><path d="M1 22L5 2L14 10L32 17L54 21L92 22" fill="none" stroke="currentColor" stroke-width="2"/></svg><span>TRIG → ENV</span></div>';
}
musicTypes.set('envelope',{signal:'envelope',create:()=>({}),read:()=>({}),size:()=>[150,112],face:envelopeFace,build:buildEnvelope});
