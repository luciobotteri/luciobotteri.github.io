'use strict';
// A binding connects a logical control to a desk gesture. Device handles stay local.
const controllers=(()=>{
 const behaviors={jump:(_binding,value)=>value};
 const sourcePattern=/^(wheel\.\d+\.(all|up|down)|midi\.\d{1,2}\.(cc|key|press)\.\d{1,3}|pad\.(axis|button)\.\d{1,3})$/;
 const unit=id=>definitions(active()).find(m=>m.id===+id);
 const continuous=source=>/\.(all|cc\.\d+|axis\.\d+)$/.test(source);
 const entries=()=>state.controls||[];
 const lookup=source=>entries().find(b=>b.source===source);
 const selector='[data-rep-field],[data-player=span],[data-strum],[data-player=inversion],[data-mac],.dial,.fader,.quickMode,[data-vocal],[data-say],[data-hits],[data-pitch],[data-edit],[data-local],[data-wave],[data-set],[data-free],[data-strip],[data-route],[data-music],[data-media],[data-medium],.laneBar';
 const devices=new Map();
 let armed,timer,owner;
 function read(raw){
  if(!Array.isArray(raw))throw Error('controls');
  return raw.map(({source,id,key,fixed})=>{
   if(typeof source!=='string'||!sourcePattern.test(source)||!Number.isSafeInteger(id)||typeof key!=='string'||!/^[a-zA-Z][a-zA-Z0-9.]{0,80}$/.test(key)||Object.hasOwn(Object.prototype,key))throw Error('binding');
   if(fixed!==undefined&&!Number.isFinite(fixed)&&!(typeof fixed==='string'&&/^[a-zA-Z]+$/.test(fixed)))throw Error('binding value');
   return {source,id,key,...(fixed==null?{}:{fixed})};
  });
 }
 function prune(project){
  if(!project.controls)return;
  const ids=new Set(definitions(project.items).map(m=>m.id));
  project.controls=project.controls.filter(b=>ids.has(b.id)&&(!b.source.startsWith('wheel.')||ids.has(+b.source.split('.')[1])));
  if(!project.controls.length)delete project.controls;
 }
 function label(source){
  const [kind,no,type,n]=source.split('.');
  if(kind==='wheel')return tr({all:'modFull',up:'modUp',down:'modDown'}[type]);
  if(kind==='pad')return 'Gamepad · '+no+' '+(+type+1);
  return 'MIDI '+no+' · '+(type==='key'?pitchName(+n):'CC '+n);
 }
 function destination(b){
  const m=unit(b.id);
  if(!m)return tr('controlMissing');
  return displayName(m)+' · '+(deskAction(m,b.key)?.caption||b.key)+(b.fixed!=null?' '+b.fixed:'');
 }
 function store(b){
  const prefix=b.source.split('.').slice(0,2).join('.')+'.';
  const other=b.source.replace(/\.(press|cc)\./,(_,k)=>k==='press'?'.cc.':'.press.');
  state.controls=entries().filter(x=>x.source!==other&&x.source!==b.source&&!(b.source.startsWith('wheel.')&&x.source.startsWith(prefix)&&(b.source.endsWith('.all')||x.source.endsWith('.all'))));
  if(b.id)state.controls.push(b);
  save();
 }
 function target(el){
  const m=modOf(el);if(!m||lockedInstrument(m))return;
  const a=el.dataset;
  let key=a.mac||a.key||a.vocal||a.say||a.edit||a.local||a.set||a.strip||a.music,fixed;
  if(el.matches('.quickMode'))key='mode';
  if(a.music==='chordPad')fixed=+a.padIndex;
  if(a.strum!=null)key='strum';
  if(a.repField)key=a.repField;
  if(a.player==='span')key='span';
  if(a.player==='inversion')key='inversion';
  if(a.hits!==undefined)key='hits';
  if(a.pitch!==undefined)key='value.'+m.music.selected+'.'+a.pitch;
  if(a.music==='protect'&&m.type==='seq')key='locked.'+m.music.selected+'.'+a.key;
  if(a.music==='soundStep')key='isPause.'+m.music.selected+'.'+a.step;
  if(a.music==='hit'||a.music==='muteRow'){
   const channel=bankLoop(m).rows[a.rowkey]?.channel;
   key=(a.music==='hit'?'on.':'muteRow.')+m.music.selected+'.'+channel+(a.music==='hit'?'.'+a.pos:'');
  }
  if(a.free!==undefined)key='freedom';
  if(a.wave){key='shape';fixed=a.wave}
  if(a.route){key=choiceKey(m);fixed=+a.route}
  if(a.media&&['rec','play','reverse'].includes(a.media))key='media.'+a.media;
  if(['speed','start','end'].includes(a.medium))key='media.'+a.medium;
  if(a.music==='rotate')fixed=+a.dir;
  if(a.music==='loop')fixed=+a.loop;
  if(el.matches('.laneBar'))key=(seqLanes.get(m)||"ratchet")+'.'+m.music.selected+'.'+a.column;
  const b={id:m.id,key,...(fixed==null?{}:{fixed})};
  if(!key)return;
  const r=deskAction(m,key);
  const local=['rollRec','rollLoop','rollMonitor','media.rec','media.play','media.reverse'].includes(key);
  if(armed?.analog){
   if(['media.speed','media.start','media.end'].includes(key)||(r&&!r.command&&fixed===undefined&&Number.isFinite(r.min)&&Number.isFinite(r.max)))return b;
  }else if(local||r?.choices&&(fixed!==undefined||r.choices.length<=2||key==='mode'))return b;
 }
 function cancel(){
  armed=null;document.getElementById('controlPrompt')?.remove();
  for(const el of rack.querySelectorAll('.controlTarget'))el.classList.remove('controlTarget');
 }
 function pick(source,done){
  cancel();modal.close();
  armed={source,analog:continuous(source),done,project:state};
  const panel=document.createElement('div');panel.id='controlPrompt';
  panel.innerHTML='<b>'+label(source)+'</b><span>'+tr(armed.analog?'chooseDial':'chooseButton')+'</span><button>'+tr('cancel')+'</button>';
  document.body.append(panel);panel.querySelector('button').onclick=cancel;
  for(const el of rack.querySelectorAll(selector))if(target(el))el.classList.add('controlTarget');
 }
 function bind(el){
  if(!armed||armed.project!==state)return cancel();
  const b=target(el);if(!b)return;
  const {source,done}=armed;cancel();store({...b,source});done();
 }
 function fire(source,value=1){
  const b=lookup(source),m=b&&unit(b.id);if(!m||lockedInstrument(m)||armed)return;
  const k=b.key,rule=deskAction(m,k);
  if(k.startsWith('media.')&&['sampler','tapeDeck'].includes(m.type)){
   const a=k.slice(6);
   if(a==='speed'&&m.type==='tapeDeck')return mediaSpeed(m,1+Math.round(19*value));
   if(m.type==='sampler'&&['start','end'].includes(a)){
    mediaZoom.delete(m);trimMedia(m,a,value*mediaSamples(m).length/mediaRate);queueSave();return;
   }
   if(['rec','play','reverse'].includes(a))mediaCommand(m,a);
   return;
  }
  if(m.type==='pianoRoll'&&['rollMonitor','rollRec','rollLoop'].includes(k))return rollAction(m,k);
  if(!rule)return;
  let v=b.fixed;
  if(continuous(source)){
   if(!Number.isFinite(rule.min)||!Number.isFinite(rule.max))return;
   const f=behaviors.jump(b,value);
   v=spec[k]&&!rule.musical?fromRatio(k,f):rule.min+(rule.max-rule.min)*f;
   if(rule.integer)v=Math.round(v);
   v=clamp(v,rule.min,rule.max);
  }else if(v===undefined){
   if(k==='mode')v=m.mode==='mute'?'':'mute';
   else if(rule.choices?.length===1)v=rule.choices[0];
   else if(rule.choices?.length===2)v=rule.choices.find(x=>x!==actionValue(m,k));
   else return;
  }
  if(!performAction(m,k,v))return;
  if(!continuous(source))return save();
  queueSave();
 }
 function queueSave(){
  const project=state;clearTimeout(timer);
  timer=setTimeout(()=>{if(state===project)save()},280);
 }
 function move(m,v,old){
  const w=wheels(m),dir=v>old?'up':'down',prefix='wheel.'+m.id+'.';
  if(lookup(prefix+'all'))fire(prefix+'all',v/127);
  else if(dir!==w.dir||performance.now()-w.last>300)fire(prefix+dir);
  w.dir=dir;w.last=performance.now();
 }
 const button=(k,text)=>'<button class="secondary" data-ctrl="'+k+'">'+text+'</button>';
 function wheel(m){
  const rows=['all','up','down'].map(k=>{
   const source='wheel.'+m.id+'.'+k,b=lookup(source);
   return '<div class="ctrlRow">'+button(source,label(source))+'<span>'+escapeName(b?destination(b):'—')+'</span>'+(b?button('remove'+source,icon('Trash2')):'')+'</div>';
  });
  dialog(tr('mapWheel'),'<p>'+tr('wheelHint')+'</p><div class="ctrlList">'+rows[0]+'<hr>'+rows.slice(1).join('')+'</div>');
  modal.querySelector('.ctrlList').onclick=e=>{
   const k=e.target.closest('button')?.dataset.ctrl;if(!k)return;
   if(k.startsWith('remove')){store({source:k.slice(6)});wheel(m)}else pick(k,()=>wheel(m));
  };
 }
 function init(){
  let swallow;
  document.addEventListener('pointerdown',e=>{
   if(!armed||!rack.contains(e.target))return;
   const el=e.target.closest(selector);
   if(!el)return;
   e.preventDefault();e.stopImmediatePropagation();swallow=el;
   if(el.classList.contains('controlTarget'))bind(el);
  },true);
  document.addEventListener('click',e=>{
   if(swallow&&swallow.contains(e.target)){swallow=null;e.preventDefault();e.stopImmediatePropagation();return}
   swallow=null;
   if(armed&&e.target.closest('.controlTarget')){e.preventDefault();e.stopImmediatePropagation();bind(e.target.closest('.controlTarget'))}
  },true);
  document.addEventListener('keydown',e=>{if(armed&&e.key==='Escape'){e.stopImmediatePropagation();e.preventDefault();cancel()}},true);
 }
 function sync(){
  if(owner===state)return;
  cancel();for(const d of devices.values())d.disconnect();owner=state;
 }
 return {queueSave,init,move,wheel,read,prune,fire,lookup,entries,store,pick,button,label,destination,devices,sync,unit};
})();
