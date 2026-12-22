'use strict';
// A unipolar control signal, driven by discrete trigger events.
// Its time scale is independent of the sequencer grid and of the transport tempo.
module('envelope','modulators','Activity',{}, {tone:'blue',ports:{fire:[50,0],send:[50,100]}});
const envelopeCurve=[[.004,1],[.028,.62],[.082,.27],[.155,.09],[.24,.018],[.30,0]];
const baseEnvelope={attack:4,hold:0,decay:296,sustain:0,envTime:0,envRelease:100};
const isEnv=m=>['ahdsr','envelope'].includes(m?.type);
const envelopeParams=m=>m.type==='ahdsr'?m.p:m.music.parameters;
function readShape(raw,simple){
 const curve=raw?.curve??(simple?1:0);
 if(!Number.isFinite(curve)||curve<0||curve>1)throw Error('curve');
 if(!simple)return {curve};
 const parameters={...baseEnvelope};
 if(raw?.parameters)for(const k in parameters){
  const v=raw.parameters[k],[min,max]=ranges[k];
  if(!Number.isFinite(v)||v<min||v>max)throw Error(k);
  parameters[k]=v;
 }
 return {curve,parameters};
}
function decayPoints(curve,emit){
 for(const [delta,level] of envelopeCurve.slice(1)){
  const phase=(delta-.004)/.296;
  emit(phase,curve*level+(1-curve)*(1-phase));
 }
}
function buildEnvelope({n,ctx,sources,item}){
 // Sample timed envelope controls once per strike, including future attacks.
 if(item.type==='ahdsr')n.atAttack=new Map();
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
 {
  let generation=0;
  function play(event,trigger){
   const peak=event.velocity/127,t=Math.max(ctx.currentTime,event.time);
   let p=envelopeParams(item);
   if(n.atAttack?.size){
    p={...p};
    for(const [key,read] of n.atAttack)p[key]=read(t);
   }
   const top=t+p.attack/1000,fall=top+p.hold/1000,plateau=fall+p.decay/1000;
   const token=++generation;
   cut(t);
   ramp(top,peak);
   if(fall>top)ramp(fall,peak);
   decayPoints(item.music.curve,(phase,level)=>{
    ramp(fall+(plateau-fall)*phase,peak*(level+(1-level)*p.sustain/100));
   });
   function release(at){
    if(token!==generation)return;
    cut(at);ramp(at+p.envRelease/1000,0);
   }
   if(trigger)release(plateau+p.envTime/1000);
   else if(Number.isFinite(event.end))release(event.end);
   return ()=>release(ctx.currentTime);
  }
  n.fire=event=>play(event,true);
  if(item.type==='ahdsr')n.playNote=event=>play(event,false);
  n.silence=()=>{generation++;n.cancelPulses()};
 }
 n.cancelPulses=()=>{
  const t=ctx.currentTime;
  cut(t);ramp(t+.008,0);
 };
}
function smallShape(m){
 return '<svg viewBox="-4 0 308 92" preserveAspectRatio="none" aria-hidden="true">'+ahdsrCurve(m)+'</svg>';
}
function envelopeFace(m){
 return '<div class="envFace">'+smallShape(m)+'<span>TRIG → ENV</span></div>';
}
musicTypes.set('envelope',{signal:'envelope',create:()=>readShape(null,true),read:v=>readShape(v,true),size:()=>[150,112],face:envelopeFace,build:buildEnvelope});
module('ahdsr','modulators','Activity',baseEnvelope,
 {tone:'blue',sockets:{notes:{accepts:['notes'],slot:'fire'}},ports:{notes:[0,30],fire:[0,46],send:[100,38]}});
function envelopeHasNotes(m){
 return patch().links.some(l=>l.to===m.id&&l.port==='notes');
}
function ahdsrCurve(m){
 const p=envelopeParams(m),notes=envelopeHasNotes(m);
 // Compress long phases for legibility. The plateau on Notes is illustrative.
 const spans=[p.attack,p.hold,p.decay,notes?180:p.envTime,p.envRelease].map(Math.sqrt);
 const scale=300/spans.reduce((a,b)=>a+b),level=80-.68*p.sustain;
 let x=0;
 const line=spans.map((span,i)=>{
  const prior=x;x+=scale*span;
  if(i===2){
   let d='M'+prior+' 12';
   decayPoints(m.music.curve,(phase,v)=>d+=' L'+(prior+(x-prior)*phase)+' '+(level-(level-12)*v));
   return '<path fill="none" d="'+d+'"/>';
  }
  const y=[12,12,level,level,80][i];
  return '<path d="M'+prior+' '+[80,12,12,level,level][i]+' L'+x+' '+y+'"'+(notes&&i===3?' stroke-dasharray="4 4"':'')+'/>';
 }).join('');
 return '<g stroke="currentColor" stroke-width="2.5" stroke-linecap="round">'+line+'</g>';
}
function ahdsrFace(m){
 const notes=envelopeHasNotes(m);
 return '<div class="ahDisplay"><div><span>NOTE</span><span>TRIG</span></div>'+
  '<svg class="contourShape" role="slider" tabindex="0" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+Math.round(m.music.curve*100)+'"  viewBox="-4 0 308 92" preserveAspectRatio="none" aria-label="'+tr('curve')+'" aria-description="'+tr('shapeHint')+'">'+ahdsrCurve(m)+'</svg><span>ENV</span></div>'+
  '<div class="ahControls">'+Object.keys(m.p).map(k=>notes&&k==='envTime'?'<div class="keyGate">Time<br>↔<br>Note</div>':knob(m,k,false,null,true)).join('')+'</div>';
}
musicTypes.set('ahdsr',{signal:'envelope',create:()=>({curve:1}),read:v=>readShape(v,false),size:(_,small)=>small?[318,397]:[490,286],face:ahdsrFace,build:buildEnvelope});

function upgradePrice(m){return pricing.getPrice('ahdsr')-pricing.resale(m)}
function upgradeButton(m){
 if(m.type!=='envelope')return '';
 const cost=upgradePrice(m);
 return '<hr><button class="option" id="upgradeEnv" '+(state.cash<cost?'disabled':'')+'>'+tr('upgradeAH')+' · '+formatCredits(cost)+'</button>';
}
function upgradeEnvelope(m){
 const cost=upgradePrice(m);
 if(inside()||m.type!=='envelope'||state.cash<cost)return;
 const n=1+Math.max(0,...definitions(state.items).filter(x=>x.type==='ahdsr').map(x=>x.n));
 const next=make(m.id,'ahdsr',n,m.x,m.y,m.cx,m.cy);
 installSettings(next,getSettings(m),false);
 if(m.mode)next.mode=m.mode;
 next.active=m.active;
 state.items[state.items.indexOf(m)]=next;state.cash-=cost;
 modal.close();settleDesk([next]);sound.sync();refresh();save();
}
function editEnvelopeCurve(svg,value){
 const m=modOf(svg);
 m.music.curve=clamp(value,0,1);
 svg.setAttribute('aria-valuenow',Math.round(m.music.curve*100));
 svg.innerHTML=ahdsrCurve(m);
}
document.addEventListener('pointerdown',e=>{
 const svg=e.target.closest('.ahDisplay .contourShape');
 if(!svg||e.button!==0)return;
 const initial=modOf(svg).music.curve;
 svg.setPointerCapture(e.pointerId);
 svg.onpointermove=ev=>editEnvelopeCurve(svg,initial+(ev.clientY-e.clientY)/90);
 svg.onlostpointercapture=()=>{svg.onpointermove=null;save()};
});
document.addEventListener('keydown',e=>{
 const svg=e.target.closest('.ahDisplay .contourShape');
 if(!svg||!['ArrowUp','ArrowDown','Home','End'].includes(e.key))return;
 e.preventDefault();
 editEnvelopeCurve(svg,e.key==='Home'?0:e.key==='End'?1:modOf(svg).music.curve+(e.key==='ArrowDown'?.05:-.05));
 save();
});
