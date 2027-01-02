'use strict';
let rollClipboard=null,rollEditor=null;
module('pianoRoll','noteTools','ListMusic',{},{
 tone:'violet',mute:true,sockets:{notes:{accepts:['notes']}},ports:{notes:[0,54],send:[100,54]}
});
musicTypes.set('pianoRoll',{
 signal:'notes',create:blankRoll,read:readRoll,size:m=>[488,m.rollDockTop?236:298],
 face:rollFace,click:(m,d)=>rollAction(m,d.music),pulse:rollPulse,build:buildRoll
});
function rollTime(x){
 const t=Math.floor(x*96/rollQ);
 return (1+Math.floor(t/384))+'.'+(1+Math.floor(t/96)%4)+'.'+String(t%96).padStart(2,'0');
}
function rollButtons(m,desk=false,local=false){
 const d=m.music;
 const button=(key,state,content=tr(key))=>editButton(key,content,tr(key),'aria-pressed="'+state+'"');
 const loop=button('rollLoop',d.loop,icon('RefreshCw')+' '+tr('rollLoop'));
 const rec=button('rollRec',rollRuntime(m).rec);
 const listen=button('rollMonitor',d.monitor,icon('Headphones'));
 if(!desk)return rec+listen+loop;
 const limits=loop+button('rollIn',d.left!==0)+button('rollOut',d.right!==d.length);
 if(local)return rec+listen+editButton('rollEdit',icon('Pencil'),tr('rollEdit'));
 if(rollBelow(m))return '<span class="rollCenter">'+limits+'</span>';
 return '<span class="rollCenter">'+rec+limits+listen+'</span>'+
  '<span class="rollLocal">'+editButton('rollEdit',icon('Pencil'),tr('rollEdit'))+'</span>';
}
function rollBand(d){
 const x=34+410*d.left/d.length,end=34+410*d.right/d.length;
 return '<g class="loopBand" fill="'+(d.loop?'#58dbc4':'#687587')+'"><rect x="'+x+'" y="4" width="'+(end-x)+'" height="4"/>'+
  [x,end].map(p=>'<rect x="'+(p-2)+'" y="1" width="4" height="10" rx="1"/>').join('')+'</g>';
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
 svg+=rollBand(d);
 for(const n of d.notes)svg+='<rect stroke="#caa5ff" fill="#caa5ff" fill-opacity="'+(.14+.8*n.velocity/127)+'" rx="2" x="'+(34+n.start*scale)+'" y="'+(12+(high-n.note)*height)+'" width="'+Math.max(.7,n.duration*scale-1)+'" height="'+Math.max(.8,height-1)+'"/>';
 const footer=m.rollDockTop?'':'<footer><output>'+rollTime(rollPosition(m))+'</output>'+rollButtons(m,true)+'</footer>';
 return '<div class="pmFace rollFace"><div><svg viewBox="0 0 450 160">'+svg+'</svg><i></i></div>'+footer+'</div>';
}
function paintRolls(){
 for(const el of document.querySelectorAll('.rollFace')){
  const m=modOf(el);if(!m?.music)continue;
  const x=rollPosition(m);
  if(!m.music.loop&&!m.paused&&!rollRuntime(m).rec&&x>=m.music.length&&sound.powered){
   setTransport(m,'running',false);rollSeek(m,m.music.length);return;
  }
  el.querySelector('i').style.left=(34+410*x/m.music.length)/4.5+'%';
  const o=el.querySelector('output'),t=rollTime(x);if(o&&o.textContent!==t)o.textContent=t;
 }
 rollEditor?.tick();
}
function refreshRoll(m){
 const local=$('#m'+m.id+' .rollFollower');
 if(local)local.innerHTML=rollButtons(m,true,true);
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
 }else if(['rollLoop','rollIn','rollOut'].includes(key)){
  const pos=rollPosition(m);
  if(key==='rollLoop')d.loop=!d.loop;
  if(key==='rollIn')d.left=d.left?0:rollRange(d,{...d,mode:'left'},pos,rollBar).left;
  if(key==='rollOut')d.right=d.right!==d.length?d.length:rollRange(d,{...d,mode:'right'},pos,rollBar).right;
  syncRollRange(m);rollSeek(m,pos);
 }
 save();refreshRoll(m);
}

// Links describe membership, never a path for notes or audio.
function rollGroup(m,items=patch().items){
 const group=new Set([m]);
 for(const x of group)for(const id of [x.linkTop,x.linkBottom]){
  const y=id&&items.find(v=>v.active&&v.type==='pianoRoll'&&v.id===id);
  if(y)group.add(y);
 }
 return [...group];
}
function unlinkRoll(m,k){
 const peer=patch().items.find(v=>v.id===m[k]);
 if(peer)for(const side of ['linkTop','linkBottom'])if(peer[side]===m.id){
  if(side==='linkTop')delete peer.rollDockTop;
  delete peer[side];
 }
 if(k==='linkTop')delete m.rollDockTop;
 delete m[k];
}
function syncRollRange(m){
 const d=m.music;
 for(const v of rollGroup(m))if(v!==m){
  Object.assign(v.music,{length:d.length,left:d.left,right:d.right,loop:d.loop});
  refreshRoll(v);
 }
}
function joinRolls(a,k,b,j,docking=false){
 if(!a||!b||a.type!=='pianoRoll'||b.type!=='pianoRoll'||a[k]||b[j]||rollGroup(a).includes(b))return;
 const pos=rollPosition(b),running=!b.paused;
 a[k]=b.id;b[j]=a.id;
 growRoll(b.music,Math.max(...rollGroup(b).map(v=>v.music.length)));
 syncRollRange(b);
 setTransport(b,'running',running);
 const target=rollRuntime(b).transport;
 if(target)for(const v of rollGroup(b))rollRuntime(v).transport?.align(target);
 rollSeek(b,pos);
 if(!docking){save();renderDesk()}
}
const rollLinkX=108;
function rollSockets(m){
 const joint=m.rollDockTop?'<button data-roll-joint class="rollJoint" title="'+tr('undockRoll')+'" aria-label="'+tr('undockRoll')+'">≡</button>':'';
 return joint+['linkTop','linkBottom'].filter(k=>k==='linkTop'?!m.rollDockTop:!rollBelow(m)).map(k=>'<button class="rollLink" style="left:'+rollLinkX+'px" data-roll-link="'+k+'" data-label="'+tr('rollLinkPort')+'" aria-label="'+tr('rollLinkPort')+' · '+tr(m[k]?'unlinkRoll':'linkRoll')+'" aria-pressed="'+!!m[k]+'"></button>').join('');
}
function rollWires(){
 let result='';
 for(const a of visibleItems())if(a.type==='pianoRoll')for(const k of ['linkTop','linkBottom']){
  const b=a[k]>a.id&&byId(a[k]);
  if(!b||(k==='linkTop'?a.rollDockTop:b.rollDockTop&&b.linkTop===a.id))continue;
  const x=a.x+rollLinkX,y=a.y+(k==='linkTop'?0:size(a)[1]),X=b.x+rollLinkX,Y=b.y+(b.linkTop===a.id?0:size(b)[1]);
  const r=Math.max(26,Math.min(150,Math.abs(Y-y)*.45));
  result+='<path class="wire" stroke="var(--violet)" stroke-dasharray="7 3" d="M'+x+' '+y+' C'+x+' '+(y+(k==='linkTop'?-r:r))+' '+X+' '+(Y+(b.linkTop===a.id?-r:r))+' '+X+' '+Y+'"/>';
 }
 return result;
}
document.addEventListener('pointerdown',e=>{
 const el=e.target.closest('[data-roll-link],.rollFace>div');
 if(!el||e.button!==0)return;
 e.stopPropagation();
 const m=modOf(el),k=el.dataset.rollLink;if(lockedInstrument(m))return;
 const box=el.getBoundingClientRect(),d=m.music;
 const at=ev=>Math.round(clamp(((ev.clientX-box.left)/box.width*450-34)/410,0,1)*d.length);
 const a=!k&&(e.clientY-box.top)*450/box.width<13?{left:d.left,right:d.right,t:at(e),mode:rollGrip(d,at(e),box.width*410/450/d.length)}:null;
 function move(ev){
  if(k){
   if(!m[k])cables('M'+(m.x+rollLinkX)+' '+(m.y+(k==='linkTop'?0:size(m)[1]))+'L'+canvasPoint(ev).join(' '));
  }else if(a){
   if(!a.moved&&Math.abs(ev.clientX-e.clientX)<3)return;
   a.moved=true;
   Object.assign(d,rollRange(d,a,at(ev),rollBar));
   el.querySelector('.loopBand').outerHTML=rollBand(d);
   syncRollRange(m);
  }else{
   rollSeek(m,at(ev));paintRolls();
  }
 }
 if(!k)move(e);
 el.setPointerCapture(e.pointerId);
 el.onpointermove=move;
 el.onlostpointercapture=()=>{
  el.onpointermove=null;
  if(k)cables();
  if(a?.moved&&!a.done){
   Object.assign(d,{left:a.left,right:a.right});syncRollRange(m);refreshRoll(m);
  }
 };
 el.onpointerup=ev=>{
  if(a?.moved){a.done=true;save();refreshRoll(m)}
  if(!k)return;
  const other=document.elementFromPoint(ev.clientX,ev.clientY)?.closest('[data-roll-link]');
  if(other===el&&m[k]){unlinkRoll(m,k);save();renderDesk()}
  else if(other&&other!==el)joinRolls(m,k,modOf(other),other.dataset.rollLink);
  cables();
 };
},true);

// A dock is a vertical constraint on a bottom-to-top link. Loose links
// outside the stack share transport but never participate in a move.
function rollBelow(m,part=patch()){
 if(m.linkBottom)return part.items.find(v=>v.rollDockTop&&v.id===m.linkBottom&&v.linkTop===m.id);
}
function rollStack(m,part=patch()){
 const seen=new Set();
 while(m.rollDockTop){
  if(seen.has(m))throw Error('Circular roll joint');
  seen.add(m);
  m=part.items.find(v=>v.id===m.linkTop);
 }
 const stack=[];
 for(let v=m;v;v=rollBelow(v,part))stack.push(v);
 return stack;
}
function rollDockCandidate(d){
 if(inside()||d.toggle||lockedInstrument(d.m))return;
 const stack=rollStack(d.m);
 if(stack.length!==d.targets.length)return;
 let best,dist=Infinity;
 for(const fixed of active()){
  if(fixed.type!=='pianoRoll'||d.moving.has(fixed))continue;
  for(const [upper,lower] of [[fixed,stack[0]],[stack.at(-1),fixed]]){
   const dx=lower.x-upper.x,dy=lower.y-upper.y-dimensions(upper)[1];
   const r=Math.hypot(dx,dy);
   if(Math.abs(dx)>36||dy< -32||dy>54||r>=dist)continue;
   if(upper.linkBottom!==lower.id||lower.linkTop!==upper.id){
    if(upper.linkBottom||lower.linkTop||rollGroup(upper).includes(lower))continue;
   }
   best={upper,lower};dist=r;
  }
 }
 return best;
}
function dropRollStack(d){
 const {upper,lower}=d.join,above=d.moving.has(upper);
 if(!lower.linkTop){
  if(above)joinRolls(upper,'linkBottom',lower,'linkTop',true);
  else joinRolls(lower,'linkTop',upper,'linkBottom',true);
 }
 if(lower.linkTop!==upper.id||upper.linkBottom!==lower.id)return;
 if(above){
  const first=rollStack(upper)[0];
  first.x=lower.x;first.y=lower.y-(upper.y-first.y)-dimensions(upper)[1];
 }
 lower.rollDockTop=true;
 settleDesk([upper]);renderDesk();save();
}
document.addEventListener('click',e=>{
 const joint=e.target.closest('[data-roll-joint]');
 if(!joint||inside())return;
 const lower=modOf(joint),upper=byId(lower.linkTop);
 dialog(tr('undockRoll'),'<div class="linkOptions"><button class="secondary" id="keepRoll">'+icon('Cable')+tr('keepRollLink')+'</button><button class="secondary danger" id="breakRoll">'+icon('Unplug')+tr('breakRollLink')+'</button></div><div class="actions"><button data-close>'+tr('cancel')+'</button></div>');
 function release(keep){
  modal.close();delete lower.rollDockTop;
  if(!keep)unlinkRoll(lower,'linkTop');
  lower.y+=76;settleDesk([upper,lower]);renderDesk();save();
 }
 $('#keepRoll').onclick=()=>release(true);
 $('#breakRoll').onclick=()=>release(false);
});
