'use strict';
let rollClipboard=null,rollEditor=null;
module('pianoRoll','noteTools','ListMusic',{},{
 tone:'violet',mute:true,sockets:{notes:{accepts:['notes']}},ports:{notes:[0,54],send:[100,54]}
});
musicTypes.set('pianoRoll',{
 signal:'notes',create:blankRoll,read:readRoll,size:()=>[488,298],
 face:rollFace,click:(m,d)=>rollAction(m,d.music),pulse:rollPulse,build:buildRoll
});
function rollTime(x){
 const t=Math.floor(x*96/rollQ);
 return (1+Math.floor(t/384))+'.'+(1+Math.floor(t/96)%4)+'.'+String(t%96).padStart(2,'0');
}
function rollButtons(m){
 const button=(key,state)=>editButton(key,tr(key),tr(key),'aria-pressed="'+state+'"');
 return button('rollRec',rollRuntime(m).rec)+button('rollLoop',m.music.loop)+button('rollMonitor',m.music.monitor);
}
function rollFace(m){
 const d=m.music;
 let low=48,high=60;
 for(const n of d.notes){low=Math.min(low,n.note);high=Math.max(high,n.note)}
 const height=134/(high-low+1),scale=410/d.length;
 let svg='';
 for(let i=0;i<16;i++)svg+='<path stroke="#394152" d="M'+(34+i*410/16)+' 12v136"/>';
 for(const p of [high,Math.round((high+low)/2),low]){
  const y=12+(high-p+.5)*height;
  svg+='<text x="2" y="'+(y+4)+'" fill="#bac4d7">'+pitchName(p)+'</text><path stroke="#394152" d="M34 '+y+'h410"/>';
 }
 for(const n of d.notes)svg+='<rect stroke="#caa5ff" fill="#caa5ff" fill-opacity="'+(.14+.8*n.velocity/127)+'" rx="2" x="'+(34+n.start*scale)+'" y="'+(12+(high-n.note)*height)+'" width="'+Math.max(.7,n.duration*scale-1)+'" height="'+Math.max(.8,height-1)+'"/>';
 return '<div class="pmFace rollFace"><div><svg viewBox="0 0 450 160">'+svg+'</svg><i></i></div><footer><output>'+rollTime(rollPosition(m))+'</output>'+rollButtons(m)+editButton('rollEdit',tr('rollEdit'),tr('rollEdit'))+'</footer></div>';
}
function paintRolls(){
 for(const el of document.querySelectorAll('.rollFace')){
  const m=modOf(el);if(!m?.music)continue;
  const x=rollPosition(m);
  if(!m.music.loop&&!m.paused&&!rollRuntime(m).rec&&x>=m.music.length&&sound.powered){
   setTransport(m,'running',false);rollSeek(m,m.music.length);return;
  }
  el.querySelector('i').style.left=(34+410*x/m.music.length)/4.5+'%';
  const o=el.querySelector('output'),t=rollTime(x);if(o.textContent!==t)o.textContent=t;
 }
 rollEditor?.tick();
}
function refreshRoll(m){
 redrawMusic(m);
 if(rollEditor?.m===m)rollEditor.refresh();
}
function rollAction(m,key){
 if(lockedInstrument(m))return studioAccess.offer('pianoRoll');
 const h=rollRuntime(m),d=m.music;
 if(key==='rollEdit')return openRoll(m);
 if(key==='rollRec'){
  h.rec=!h.rec;
  if(h.rec){
   if(m.paused)performAction(m,'running',true);
   if(!d.loop&&rollPosition(m)>=d.length)rollSeek(m,d.length);
  }else{for(const close of h.down)close();h.tracing=false;h.lastBend=undefined}
 }else if(key==='rollMonitor'){
  d.monitor=!d.monitor;
  if(!d.monitor){h.liveBend=0;h.sendBend?.(0);h.chase=true;for(const off of h.monitor)off();h.monitor.clear()}
 }else if(key==='rollLoop'){
  const pos=rollPosition(m);d.loop=!d.loop;rollSeek(m,pos);
 }
 save();refreshRoll(m);
}
