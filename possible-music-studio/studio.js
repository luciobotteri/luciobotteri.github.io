'use strict';
const registry=PMCore.createRegistry(types);
const $=q=>document.querySelector(q);
const all=q=>[...document.querySelectorAll(q)];
const icon=(name)=>'<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">'+symbols[name]+'</svg>';
all('[data-i]').forEach(i=>i.outerHTML=icon(i.dataset.i));
const $field=$('#field'), world=$('#world'), rack=$('#rack'), svg=$('#cables'), modal=$('#modal');
const plots=['M1 10C5 -2 9 -2 14 10S23 22 27 10','M1 10L7.5 3 20.5 17 27 10','M1 4H14V16H27','M1 10L14 3V17L27 10'];
const clamp=(n,a,b)=>Math.max(a,Math.min(n,b));
const formatCredits=v=>new Intl.NumberFormat(lang,{maximumFractionDigits:0}).format(v)+'\u00a0₥';
const variable=t=>'var(--'+t+')';
const byId=id=>patch().items.find(i=>i.id===Number(id));
const active=()=>state.items.filter(i=>i.active);
const tone=m=>m.type==='osc'&&m.n%2===0?'orange':types[m.type].tone;
function escapeName(value){
  return value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
}
function displayName(m){
  return typeof m.alias==='string' && m.alias.trim() || defaultName(m);
}
// Names are interpolated into both text and attributes in module templates.
function moduleName(m){return escapeName(displayName(m))}
function defaultName(m){
  const base=types[m.type].label;
  const suffix=m.n<=26?String.fromCharCode(64+m.n):m.n;
  return base+(m.type==='rack'||m.type==='osc'||m.n>1?' '+suffix:'')+(types[m.type].maxPorts&&portCount(m)>2?' · '+portCount(m):'');
}
const factory=createInstrumentFactory(registry,musicTypes);
const make=factory.create;
const instrumentCatalog=PMCore.createCatalog({
 registry,pricing,build:(type,n)=>factory.configured(1,type,1,n),parts:assemblyParts,
 dimensions,ports:portDetails,labels:parameterName,translate:tr
});
function instrumentBase(){
  return {bpm:120,cash:99999,next:10,items:[
   make(1,'osc',1,0,0,0,0),make(2,'osc',2,0,252,0,230,{freq:330,level:60,shape:'triangle'}),
   make(3,'mix',1,405,87,242,0),make(4,'scope',1,735,0,0,485),make(5,'out',1,735,306,242,230)
  ],links:[[1,3,'a'],[2,3,'b'],[3,4,'in'],[3,5,'in']].map(([from,to,port],j)=>({id:6+j,from,to,port}))};
}
function initial(){
 const project=instrumentBase();
 for(let i=0;i<2;i++){
  const y=i*434,osc=project.items[i];
  const generator=make(project.next++,'generator',i+1,-930,y,-906,y);
  const seq=make(project.next++,'seq',i+1,-495,y,-484,y);
  osc.y=y+38;osc.p.freq=types.osc.noteReference;
  // Complementary registers keep the two voices distinct at concert tuning.
  const device=generator.music,clip=bankLoop(seq);
  if(i){device.recipe=bassRecipe();device.presetName='Mattino basso'}
  // A fresh patch has no previous edit to undo and no live receivers yet.
  clip.notes=generateOutput(device).map(n=>({...n,locked:false}));
  clip.recipe=structuredClone(device.recipe);
  const notes={id:project.next++,from:seq.id,to:osc.id,port:'notes'};
  project.items.push(generator,seq);
  project.links.push({id:project.next++,from:generator.id,to:seq.id,port:'phrases'},notes);
 }
 return project;
}
// Preserve old per-output mixes as inline stages. Their IDs and controls
// stay put so cables, exposed parameters and recorded gestures still work.
function singleOutput(raw){
 if(!Array.isArray(raw.items)||!Array.isArray(raw.links))throw Error('patch');
 const taps=[];
 let output;
 function visit(m,root,active,depth){
  if(depth>60)throw Error('depth');
  if(m.type==='rack')return {...m,items:m.items.map(child=>visit(child,root,active&&child.active,depth+1))};
  if(m.type!=='out')return m;
  if(!output&&root===m&&active&&!m.mode&&(m.p?.volume??32)===32&&
    !raw.links.some(l=>l.to===m.id&&l.port==='volume')&&
    !raw.automation?.some(t=>t.actions.some(a=>a.instrumentId===m.id))){
   output=m;
   return {...m,p:{}};
  }
  if(active)taps.push(root.id);
  return {...m,type:'outputTrim',p:{volume:32,...m.p}};
 }
 const items=raw.items.map(m=>visit(m,m,m.active,0));
 let next=raw.next;
 if(!output){
  const x=items.reduce((x,m)=>m.active?Math.max(x,m.x+Math.max(500,types[m.type]?.w||0)+60):x,0);
  output=make(next++,'out',1,x,0,0,0);
  items.push(output);
 }
 return {...raw,next:next+taps.length,items,links:[...raw.links,...taps.map(from=>({id:next++,from,to:output.id,port:'in'}))]};
}
function readPatch(raw){
 if(raw?.savedWith!==undefined&&raw.savedWith?.schema!==studioBuild.schema)throw Error('sessionFormat');
 // Rebuild only supported fields. A synced patch is data, never UI markup.
 const ids=new Set();
 const unique=id=>{
  if(!Number.isSafeInteger(id)||id<1||ids.has(id)||id>=raw.next)throw Error('id');
  ids.add(id);return id;
 };
 function decode(part,depth){
  if(depth>60||!Array.isArray(part.items)||!Array.isArray(part.links))throw Error('patch');
  const items=part.items.map(m=>{
   if(typeof m.type!=='string'||!Object.hasOwn(types,m.type)||types[m.type].assembly||!Number.isSafeInteger(m.n)||m.n<1||
      ![m.x,m.y].every(Number.isFinite)||typeof m.active!=='boolean')throw Error('module');
   const item=factory.restore(unique(m.id),m);
   item.active=m.active;
   if(typeof m.alias==='string')item.alias=m.alias.slice(0,60);
   if(m.mode==='mute'||m.mode==='bypass')item.mode=m.mode;
   if(m.paused===true&&hasTransport(item))item.paused=true;
   if(m.type==='rack'){
    if(m.items.length<2)throw Error('rack');
    Object.assign(item,decode(m,depth+1));
    item.controls=restoreControls(item,m.controls);
    if(m.macros)item.macros=readMacros(item,m.macros);
    if(typeof m.configName==='string')item.configName=m.configName.slice(0,80);
    item.defaultConfig=m.defaultConfig?checkedSettings(item,m.defaultConfig):getSettings(item);
   }
   if(types[m.type].maxPorts){
    const side=portSide(m),count=m[side]??2;
    if(!Number.isInteger(count)||count<2||count>types[m.type].maxPorts)throw Error('port count');
    item[side]=count;
    if(isMixer(m))item.p=newMixParams(item.inputs);
    if(m.strips)item.strips=mixStrips(item,m.strips);
   }
   for(const k of Object.keys(item.p)){
    if((k==='shiftReference'||upgradedParameter(m.type,k))&&!Object.hasOwn(m.p,k))continue;
    const v=m.p[k];
    if(['environment','noiseColour','shiftReference','timbre','repeatText'].includes(k)&&!parameterOptions(item.type,k).includes(v))throw Error(k);
    if(k==='shape'?!shapes.includes(v):!Number.isFinite(v))throw Error('value');
    if(isChoice(k)&&!selectorChoices(item).includes(v))throw Error(k);
    if(integerParam(k)&&!Number.isInteger(v))throw Error('integer');
    if(spec[k]&&(v<spec[k][1]||v>spec[k][2]))throw Error('range');
    if((k==='scale'||k==='time')&&(v<=0||v>20))throw Error('scale');
    item.p[k]=v;
   }
   return item;
  });
  const map=new Map(items.filter(m=>m.active).map(m=>[m.id,m]));
  for(const rawRoll of part.items)if(rawRoll.type==='pianoRoll'&&rawRoll.active){
   const a=map.get(rawRoll.id);
   for(const k of ['linkTop','linkBottom'])if(rawRoll[k]!=null){
    const b=map.get(rawRoll[k]);
    if(b?.type!=='pianoRoll'||b===a)throw Error('Roll link');
    a[k]=b.id;
    if(k==='linkTop'&&rawRoll.rollDockTop===true)a.rollDockTop=true;
   }
  }
  for(const a of map.values())if(a.type==='pianoRoll')for(const id of [a.linkTop,a.linkBottom])if(id){
   const b=map.get(id);
   if(a.linkTop===a.linkBottom||![b.linkTop,b.linkBottom].includes(a.id))throw Error('Roll chain');
  }
  for(const a of map.values())if(a.rollDockTop){
   if(map.get(a.linkTop)?.linkBottom!==a.id)throw Error('Roll joint');
   rollStack(a,{items});
  }
  const links=part.links.map(l=>{
   const port=migratePort(map.get(l.to),l.port);
   if(!map.has(l.from)||!map.has(l.to)||typeof (l.source??'send')!=='string'||
     !Object.hasOwn(portMap(map.get(l.from)),l.source??'send')||
     typeof l.port!=='string'||!Object.hasOwn(portMap(map.get(l.to)),port))throw Error('link');
   const edge={id:unique(l.id),from:l.from,to:l.to,port};
   if(l.source)edge.source=l.source;
   if(port.startsWith('hit')&&l.original===true)edge.original=true;
   if(l.dock===true)edge.dock=true;
   if(port==='notes'&&l.noteReceiver){
    let target=map.get(l.to);
    while(target.type==='rack'){
     target=firstOf(target);
     if(target.id===l.noteReceiver){edge.noteReceiver=target.id;break}
    }
   }
   if(modKey(port))edge.depth=modDepth(l);
   return edge;
  });
  validateEdges(items,links);
  const scope={items,links};
  for(const l of links)if(l.dock&&(!mountable(scope,l)||occupiedMount(scope,l)))throw Error('dock');
  for(const m of items.filter(isPercussion)){
   const linksHere=links.filter(l=>kitContact(l)&&(l.from===m.id||l.to===m.id));
   if(linksHere.length&&(linksHere.length!==m.lanes||linksHere.some(l=>l.to!==linksHere[0].to||l.from!==linksHere[0].from)))throw Error('Incomplete joint');
  }
  alignMounts(scope);
  return scope;
 }
 if(!Number.isSafeInteger(raw?.cash)||raw.cash<0||!Number.isSafeInteger(raw.next)||raw.next<=0)throw Error('state');
 raw=singleOutput(upgradeKitLinks(upgradeDrums(raw)));
 const result={bpm:readInt(raw.bpm??120,1,300),cash:raw.cash,next:raw.next,...decode(raw,0)};
 if(raw.savedWith)result.savedWith=raw.savedWith;
 if(raw.controls)result.controls=controllers.read(raw.controls);
 readMedia(raw,result);
 if(raw.automation!==undefined){
  const moments=readMoments(raw.automation,result.items);
  if(moments.length)result.automation=moments;
 }
 if(raw.repeats!==undefined){
  const sections=readRepeats(raw.repeats,result.automation);
  if(sections.length)result.repeats=sections;
 }
 return result;
}
const phone=()=>innerWidth<740&&innerHeight>innerWidth*.94;
function firstVisit(){
 if(location.hash==='#desk')return false;
 try{return location.hash==='#welcome'||!localStorage.getItem('possibleMusicStudio.welcome.v1')}catch{return true}
}
let state=firstVisit()?{items:[make(1,'out',1,0,0,0,0)],links:[],next:2,bpm:120,cash:99999}:initial(),tab='desk',scene={x:0,y:0,z:1},selected=null,drag=null,toastTimer,topIndex=3;
function notice(message,duration=2800){
 const toast=$('#message');clearTimeout(toastTimer);
 toast.textContent=message;toast.hidden=!message;
 if(duration)toastTimer=setTimeout(()=>toast.hidden=true,duration);
}
function save(){
 for(const v of state.items)if(v.type==='pianoRoll')for(const k of ['linkTop','linkBottom'])
  if(v[k]&&(!v.active||!state.items.some(p=>p.active&&p.id===v[k])))unlinkRoll(v,k);
 controllers.prune(state);
 pruneMoments(state);deskHistory.record();
}
const sound=new Sound(state,notice);
initPlayableKeys();controllers.init();remotePanel.init();
const size=m=>!m.type?[105,65]:isEnv(m)&&attached(patch(),m)?mountedSize():dimensions(m);
const pos=m=>[m.x,m.y];
function move(m,x,y){
 if(m.type==='rack'){
  const [a,b]=pos(m);
  for(const child of m.items){
   const [u,v]=pos(child);move(child,u+x-a,v+y-b);
  }
 }
 m.x=x;m.y=y;
}
function updateThemeColor(){
 const meta=$('meta[name="theme-color"]');
 if(meta)meta.content=getComputedStyle(document.documentElement).getPropertyValue('--face').trim();
}
function setTheme(next){
 document.documentElement.dataset.theme=next;updateThemeColor();
 paint();
}
function balance(){
 const wallet=$('#cash');
 wallet.hidden=studioAccess.enabled();
 if(!wallet.hidden)wallet.innerHTML=icon('Wallet')+formatCredits(state.cash);
}
let startPowered=true,showPower=false;
try{
 showPower=localStorage.getItem('pm.power.visible')==='1';
 const value=localStorage.getItem('pm.listen.volume');
 if(value!==null&&Number.isInteger(+value)&&+value>=0&&+value<=100)sound.setVolume(+value);
}catch{}
function bindVolume(input){
 input.value=sound.volume;
 input.setAttribute('aria-label',tr('monitorLevel'));
 input.title=tr('monitorLevel')+' · '+sound.volume+'%';
 input.oninput=()=>{
  sound.setVolume(+input.value);
  bindVolume($('#monitorVolume'));
  input.title=$('#monitorVolume').title;
  if(!studioAccess.preview())try{localStorage.setItem('pm.listen.volume',input.value)}catch{}
 };
}
try{startPowered=localStorage.getItem('pm.power.start')!=='0'}catch{}
let automaticPower=startPowered&&!studioAccess.preview()&&!document.querySelector('meta[name=studio-demo]')&&new URLSearchParams(location.search).get('power')!=='off';
let waitingForPower=false;
function powerOnOpen(){
 if(!automaticPower||sound.powered||$('#audio').disabled)return;
 try{
  sound.ctx ||= new (window.AudioContext||window.webkitAudioContext)();
  if(sound.ctx.state!=='running'&&!navigator.userActivation?.isActive){
   waitingForPower=true;audioLabel();return;
  }
 }catch{automaticPower=false;notice(tr('noaudio'));return}
 toggleAudio(true);
}
function wakeDesk(e){
 if(!waitingForPower||!e.isTrusted||e.type.startsWith('pointer')&&(e.button!==0||e.type==='pointerdown'&&e.pointerType!=='mouse')||modal.open||e.target.closest?.('#audio')||e.type==='keydown'&&[' ','Escape','Tab','Shift','Alt','Meta','Control'].includes(e.key))return;
 toggleAudio(true);
}
for(const event of ['pointerdown','pointerup','keydown','click'])document.addEventListener(event,wakeDesk,true);
const screenAwake=(()=>{
 let enabled=false,lock=null,pending=false,wanted=false,failed=false;
 const supported=!!navigator.wakeLock?.request;
 const available=()=>enabled&&sound.powered&&!document.hidden&&!studioAccess.preview()&&!document.querySelector('meta[name=studio-demo]');
 try{enabled=localStorage.getItem('pm.screen.awake')==='1'}catch{}
 function status(){
  const el=$('#awakeStatus');
  if(el)el.textContent=!supported||failed?tr('awakeDenied'):lock?tr('awakeActive'):'';
 }
 async function sync(){
  const next=available();
  if(next===wanted)return;
  wanted=next;failed=false;
  if(!wanted){
   const old=lock;lock=null;status();
   if(old)await old.release().catch(()=>{});
   return;
  }
  if(!supported||pending)return;
  pending=true;
  try{
   const acquired=await navigator.wakeLock.request('screen');
   if(!wanted){pending=false;acquired.release().catch(()=>{});return}
   lock=acquired;
   acquired.addEventListener('release',()=>{
    if(lock===acquired){lock=null;failed=wanted;status()}
   },{once:true});
  }catch{failed=wanted}
  finally{pending=false;status()}
 }
 document.addEventListener('visibilitychange',sync);
 return {sync,bind(){
  const input=$('#keepAwake');
  input.checked=enabled;input.disabled=!supported;
  input.onchange=()=>{
   enabled=input.checked;
   if(!studioAccess.preview())try{localStorage.setItem('pm.screen.awake',enabled?'1':'0')}catch{}
   sync();status();
  };
  status();
 }};
})();
function audioLabel(){
 screenAwake.sync();
 const on=sound.powered, b=$('#audio');
 b.hidden=on&&!showPower;
 bindVolume($('#monitorVolume'));
 b.title=tr(on?'turnOffDesk':'turnOnDesk');
 const mute=$('#monitor');
 mute.title=tr(sound.muted?'unmuteDesk':'monitorMute');mute.setAttribute('aria-label',mute.title);
 mute.setAttribute('aria-pressed',String(!!sound.muted));
 mute.innerHTML=icon(sound.muted?'VolumeX':'Volume2')+'<span>'+tr(sound.muted?'outputMuted':'outputMute')+'</span>';
 b.setAttribute('aria-label',b.title);b.setAttribute('aria-pressed',String(on));
 b.innerHTML='<svg class="ico" viewBox="0 0 24 24"><path d="M12 2v10M6 5a9 9 0 1 0 12 0"/></svg>'+'<span>'+tr(waitingForPower?'tapForAudio':on?'powerOnState':'powerOffState')+'</span>';
}
$('#monitor').onclick=()=>{sound.monitor(!sound.muted);audioLabel()};
async function toggleAudio(auto=false){
 const b=$('#audio');if(b.disabled)return;
 automaticPower=!sound.powered;waitingForPower=false;
 b.disabled=true;
 try{
  if(sound.powered){await sound.powerOff();paint()}
  else{
   endAudition();await sound.start();
   if(auto!==true&&!hasConnectedOutput())notice(tr('noout'));
   requestAnimationFrame(animate);
  }
 }catch(e){studioMetrics.problem('audio');console.error(e);notice(tr('noaudio'))}
 finally{b.disabled=false;audioLabel();transportView()}
}
$('#audio').onclick=toggleAudio;
window.addEventListener('pagehide',()=>{if(sound.graph){sound.stop();audioLabel();transportView()}});
let lastPaint=0;
function animate(t){
 if(!sound.powered)return;
 if(t-lastPaint>29){paint();lastPaint=t}
 requestAnimationFrame(animate);
}
function paint(){
 paintMedia();paintInputs();paintVocal();sound.graph?.player?.reflect();clockDisplay();momentsPanel.tick();
 if($('#desk').hidden)return;
 const color=getComputedStyle(document.documentElement).getPropertyValue('--trace');
 for(const canvas of all('.screen canvas')){
  const m=byId(canvas.dataset.id);
  if(m)(m.type==='spectrum'?drawSpectrum:drawScope)(canvas,sound.read(m.id),m.p,sound.graph?sound.ctx.sampleRate:48000,color);
 }
 for(const meter of all('.meter')){
  const node=sound.graph?.nodes.get(+meter.dataset.id);
  for(const [channel,bar] of [...meter.children].entries()){
   let peak=0;
   if(sound.powered&&node?.meters){
    node.meters[channel].getFloatTimeDomainData(node.samples);
    for(const v of node.samples)peak=Math.max(peak,Math.abs(v));
   }
   if(peak>.0001&&sound.volume&&!sound.muted&&!sound.previewing)studioMetrics.output();
   const value=peak?clamp(1+20*Math.log10(peak)/48,0,1):0;
   bar.style.setProperty('--lev',Math.round(value*16)*6.25+'%');
  }
 }
}
sound.repaint=paint;
const bottomDrawers=matchMedia('(max-width:800px)');
let panelSlide;
function setTab(next,full=false,{preserveView=false}={}){
 const panel=$('#catalog'),main=$('main'),show=next!=='desk';
 const opening=panel.hidden,closing=!show&&main.classList.contains('docked');
 if(!preserveView){editors.length=0;clearSelection()}
 if(show&&bottomDrawers.matches)momentsPanel.collapse();
 tab=next;choose(null);notice('');
 $('#sidebar').setAttribute('aria-expanded',String(show));
 for(const button of all('[data-drawer]'))button.setAttribute('aria-expanded',String(button.dataset.drawer===tab));
 $('#desk').hidden=show&&full;momentsPanel.render();
 const start=panelSlide?getComputedStyle(panel).transform:null;
 panelSlide?.cancel();panelSlide=null;
 const animate=!matchMedia('(prefers-reduced-motion: reduce)').matches&&panel.animate;
 const away=bottomDrawers.matches?'translateY(100%)':'translateX(100%)';
 function slide(from,to,done){
  const animation=panelSlide=panel.animate([{transform:from},{transform:to}],{duration:190,easing:'cubic-bezier(.2,.7,.25,1)'});
  animation.onfinish=()=>{if(panelSlide===animation){panelSlide=null;done?.()}};
 }
 function hide(){
  panel.hidden=true;panel.replaceChildren();main.classList.remove('docked');
 }
 main.classList.toggle('full',show&&full);
 panel.inert=!show;
 if(show){
  main.classList.toggle('docked',!full);
  panel.hidden=false;catalog();panel.scrollTop=0;
  if(animate&&!full&&(opening||start))slide(start||away,'none');
 }else if(closing&&animate)slide(start||'none',away,hide);
 else hide();
 if(!$('#desk').hidden&&!preserveView){renderDesk();fit()}
}
function removeLinks(id){
 const roll=byId(id);
 if(roll?.type==='pianoRoll')for(const k of ['linkTop','linkBottom'])if(roll[k])unlinkRoll(roll,k);
 for(const l of [...state.links])if(l.from===id&&l.dock)releasePart(byId(l.to),byId(id));
 state.links=state.links.filter(l=>l.from!==id&&l.to!==id)}
// Preview is purely visual. Resolve the ports again on release.
function insertionPlan(m,link){
 if(['sampler','tapeDeck'].includes(m.type))return; // Neither passes the input through.
 if(!link||inside()||link.dock||link.from===m.id||link.to===m.id)return;
 const from=byId(link.from),to=byId(link.to),source=link.source||'send';
 const ports=Object.keys(portMap(m));
 const bank=selectorSignals.has(m.type)?selectorKeys(m):[];
 const candidates=ports.filter(k=>!bank.includes(k)||k===bank[m.p[choiceKey(m)]-1]);
 const inputs=candidates.filter(k=>k!=='transposeIn'&&!outputPort(k)&&!modKey(k)&&compatible(from,source,m,k)&&
  !state.links.some(l=>l.to===m.id&&l.port===k));
 if(isMixer(m)&&inputs.length>1)inputs.length=1;
 const outputs=candidates.filter(k=>outputPort(k)&&compatible(m,k,to,link.port));
 if(inputs.length!==1||outputs.length!==1)return;
 // Don't feed the new signal into other, already audible destinations.
 if(state.links.some(l=>l.from===m.id&&(l.source||'send')===outputs[0]))return;
 const first={id:state.next,from:link.from,to:m.id,port:inputs[0]};
 if(link.source)first.source=link.source;
 const last={...link,from:m.id};
 delete last.source;
 if(outputs[0]!=='send')last.source=outputs[0];
 try{validateEdges(m.active?active():[...active(),m],[...state.links.filter(l=>l!==link),first,last])}
 catch{return}
 return {first,last};
}
function previewInsertion(m,e){
 const old=svg.querySelector('.insertHere');
 const hits=m?document.elementsFromPoint(e.clientX,e.clientY).filter(el=>el.matches('#cables path.hit')):[];
 const options=hits.filter(el=>insertionPlan(m,state.links.find(l=>l.id===+el.dataset.link)));
 // A pushed endpoint can move the wire out from under the pointer.
 if(m&&!hits.length&&drag?.originalWires){
  const point=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse());
  for(const {line,id} of drag.originalWires)if(drag.hitTest.isPointInStroke(line,point.x,point.y)){
   const current=svg.querySelector('path.hit[data-link="'+id+'"]');
   if(current&&insertionPlan(m,state.links.find(l=>l.id===+id)))options.push(current);
  }
 }
 const hit=options.length===1?options[0]:null;
 if(old!==hit){old?.classList.remove('insertHere');hit?.classList.add('insertHere')}
 return hit?+hit.dataset.link:null;
}
function insertOnCable(m,id){
 const index=state.links.findIndex(l=>l.id===id);
 const plan=insertionPlan(m,state.links[index]);
 if(!plan)return;
 state.next++;
 state.links.splice(index,1,plan.first,plan.last);
 studioMetrics.instrument('insert',m.type);
 return plan.first.id;
}
function place(m,drop=null,wireId=null){
 if(!m.active&&lockedInstrument(m))return studioAccess.offer('tapePro');
 const reposition=!!drop&&m.active;
 const add=!!drop||!m.active;
 if(!add){resetForStorage(m)}
 else{
   const [w,h]=size(m),others=active().filter(o=>o!==m);
   const free=(x,y)=>others.every(o=>{
    const [a,b]=pos(o),[u,v]=size(o);
    return !collision({x,y,w,h},{x:a,y:b,w:u,h:v});
   });
   if(drop){
    move(m,drop[0]-w/2,drop[1]-h/2);
   }
   if(!drop&&!free(...pos(m))){
    let spots=[];
    for(const o of others){
     const [a,b]=pos(o),[u,v]=size(o);
     spots.push([a,b+v+deskGap],[a,b-h-deskGap],[a+u+deskGap,b],[a-w-deskGap,b]);
    }
    const aim=[545,225];
    const score=([x,y])=>Math.hypot((x+w/2-aim[0]),y+h/2-aim[1]);
    const point=spots.filter(p=>free(...p)).sort((a,b)=>score(a)-score(b))[0];
    if(point)move(m,...point);
   }
  m.active=true;settleDesk([m]);
  if(!reposition)studioMetrics.instrument('place',m.type);
  if(m.type==='soundModule'&&!sound.graph&&!reposition)primeBank(m);
 }
 const feed=wireId&&insertOnCable(m,wireId);
 if(!reposition||feed)sound.sync(false,feed);
 save();
 if(add){
  if(drop){
   refresh();
   const [x,y]=pos(m),[w,h]=size(m);
   if(x*scene.z+scene.x<6||y*scene.z+scene.y<6||(x+w)*scene.z+scene.x>$field.clientWidth-6||(y+h)*scene.z+scene.y>$field.clientHeight-45)fit();
  }else setTab('desk');
  const node=$('#m'+m.id);node.classList.add('flash');setTimeout(()=>node.classList.remove('flash'),1500);
 }
 else {refresh();notice(tr('placed',displayName(m)))}
}
function refresh(){
 balance();choose(null);
 if(!$('#desk').hidden)renderDesk();
 if(tab!=='desk')catalog();
}
function number(v){return v.toLocaleString(lang,{maximumFractionDigits:2,useGrouping:false})}
function value(m,k){
 if(m.type==='mixPro')return m.p[k]?(20*Math.log10(m.p[k]/100)).toFixed(1)+' dB':'−∞ dB';
 return number(m.p[k])+spec[k][3]}
function ratio(k,v){
 const [,a,b,,log]=spec[k];
 if(k==='freq')return v<=20?.2*Math.log(v/a)/Math.log(20/a):.2+.8*Math.log(v/20)/Math.log(b/20);
 return log?Math.log(v/a)/Math.log(b/a):(v-a)/(b-a);
}
function fromRatio(k,f){
 const [,a,b,,log]=spec[k];
 const v=k==='freq'?(f<=.2?a*(20/a)**(f/.2):20*(b/20)**((f-.2)/.8)):log?a*(b/a)**f:a+(b-a)*f;
 return ['res','index','size'].includes(k)||(log&&v<20)?Math.round(v*100)/100:Math.round(v);
}
function stripButtons(m,k){
 return '<span class="stripButtons">'+['mute','solo'].map(mode=>{
  const label=tr(mode==='mute'?'stripMute':'stripSolo',k.toUpperCase());
  return '<button data-strip="'+mode+'.'+k+'" aria-label="'+label+'" title="'+label+'" aria-pressed="'+!!m.strips?.[k]?.[mode]+'">'+(mode==='mute'?'M':'S')+'</button>';
 }).join('')+'</span>';
}
function pitchHint(m,k){
 const reference=k==='freq'&&types[m.type].noteReference;
 if(!reference)return '';
 const cents=Math.round(1200*Math.log2(m.p.freq/reference)*10)/10;
 return tr('noteOffset',reference,(cents>0?'+':'')+number(cents));
}
function knob(m,k,rail=false,caption,help=false){
 const [native,min,max]=spec[k],label=caption||native,v=m.p[k],str=value(m,k);
 const locked=lockedInstrument(m);
 const slider='<div role="slider" '+(locked?'aria-disabled="true"':'tabindex="0"')+' aria-label="'+label+' · '+moduleName(m)+'" aria-valuemin="'+min+'" aria-valuemax="'+max+'" aria-valuenow="'+v+'" aria-valuetext="'+str+'" data-key="'+k+'" class="'+(rail?'fader':'dial')+'" style="--arc:'+ratio(k,v)*280+'deg;--amt:'+v+'%"><i></i></div>';
 const val='<button class="num" '+(locked?'disabled ':'')+'data-edit="'+k+'" title="'+tr("edit")+" "+label+(pitchHint(m,k)?' · '+pitchHint(m,k):'')+'">'+str+'</button>';
 if(caption)return '<div class="bindingDial">'+val+slider+'</div>';
 const title=help?'<span>'+label+termHelp(k)+'</span>':k==='freq'?tr('short'):label;
 return rail?'<div class="channel" style="--tone:'+variable(k==='a'?'blue':'orange')+'"><b>'+k.toUpperCase()+'</b>'+slider+val+stripButtons(m,k)+'</div>':
 '<div class="param">'+slider+'<div class="value">'+title+val+'</div></div>';
}
function pick(m,k,options){
 const time=k==='time';
 return '<div class="pick"><select data-set="'+k+'" aria-label="'+(time?tr('time'):tr('scale'))+'">'+options.map(v=>'<option value="'+v+'" '+(m.p[k]===v?'selected':'')+'>'+(time?number(v)+' ms/div':'×'+number(v))+'</option>').join('')+'</select>'+icon('ChevronDown')+'</div>';
}
function waveButtons(p){return '<div class="shapes">'+plots.map((d,i)=>'<button data-wave="'+shapes[i]+'" title="'+tr(shapes[i])+'" aria-label="'+tr(shapes[i])+'" aria-pressed="'+(shapes[i]===p.shape)+'"><svg viewBox="0 0 28 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="'+d+'"/></svg></button>').join('')+'</div>'}
function stepButtons(p){return '<div class="steps">'+Array.from({length:8},(_,i)=>'<button data-step="'+i+'" aria-pressed="'+!!(p.pattern&(1<<i))+'" aria-label="'+tr('step')+' '+(i+1)+'">'+(i+1)+'</button>').join('')+'</div>'}
function soundSelect(m,k){
 return '<div class="pick"><select data-set="'+k+'" aria-label="'+tr(k)+'">'+soundOptions(k).map((name,i)=>
  '<option value="'+i+'" '+(m.p[k]===i?'selected':'')+'>'+tr(name)+'</option>').join('')+'</select>'+icon('ChevronDown')+'</div>';
}
function voiceDials(m,columns){
 const keys=Object.keys(types[m.type].p).filter(k=>spec[k]);
 return '<div class="ahControls voiceDials" style="grid-template-columns:repeat('+columns+',minmax(0,1fr))">'+keys.map(k=>knob(m,k,false,undefined,['swell','pace','bedMix','detailMix','fmRatio','spread','index'].includes(k))).join('')+'</div>';
}
function contents(m){
 const p=m.p;
 if(musicTypes.has(m.type))return musicTypes.get(m.type).face(m);
 switch(m.type){
 case 'noise':return '<div class="params noiseFace">'+soundSelect(m,'noiseColour')+knob(m,'level')+'</div>';
 case 'ambience':return soundSelect(m,'environment')+voiceDials(m,4);
 case 'noisePro':return voiceDials(m,3);
 case 'organ':case 'fm':return voiceDials(m,4);
 case 'bass':case 'pad':return voiceDials(m,5);
 case 'unison':return waveButtons(p)+voiceDials(m,3);
 case 'vinylBasic':return '<div class="ahControls tapeWear"><span>'+tr('tapeClean')+'</span>'+knob(m,'discWear',false,undefined,true)+'<span>'+tr('tapeWorn')+'</span></div>';
 case 'tape':return '<div class="ahControls tapeWear"><span>'+tr('tapeClean')+'</span>'+knob(m,'wear',false,undefined,true)+'<span>'+tr('tapeWorn')+'</span></div>';
 case 'vinyl':case 'granular':case 'verbPro':case 'tapePro':return '<div class="ahControls '+(Object.keys(p).length===6?'grainPanel':'tapePanel')+'">'+Object.keys(types[m.type].p).map(k=>knob(m,k,false,undefined,true)).join('')+'</div>';
 case 'rack':return rackFace(m);
 case 'osc':return waveButtons(p)+voiceDials(m,4);
 case 'pulseOsc':case 'operator':return voiceDials(m,4);
 case 'ladder':return voiceDials(m,3);
 case 'lfo':return waveButtons(p)+'<div class="params">'+knob(m,m.type==='osc'?'freq':'rate')+knob(m,'level')+'</div>';
 case 'mixPro':return proMixerFace(m);
 case 'mix':return '<div class="pair'+(m.inputs>2?' multi':'')+'">'+inputs(m).map(k=>knob(m,k,true)).join('')+'</div>';
 case 'high':case 'band':case 'notch':case 'allpass':case 'peak':case 'loweq':case 'higheq':case 'filter':return '<svg class="curve" viewBox="0 0 260 54" preserveAspectRatio="none" aria-label="'+tr("curve")+'"><path fill="none" stroke="var(--tone)" stroke-width="2.5"/></svg><div class="params">'+Object.keys(p).map(k=>knob(m,k)).join('')+'</div>';
 case 'scope':case 'spectrum':{
  const sources=patch().links.filter(l=>l.to===m.id).map(l=>byId(l.from));
  const source=sources.length===0?tr('free'):sources.length>1?tr('sum'):moduleName(sources[0]);
  return '<div class="screen"><canvas data-id="'+m.id+'" aria-label="'+tr(m.type==='spectrum'?'spectrum':'wave')+' · '+source+'"></canvas></div><div class="scales">'+(m.type==='spectrum'?'<span>20 Hz</span>'+pick(m,'scale',parameterOptions(m.type,'scale'))+'<span>20 kHz</span>':pick(m,'time',parameterOptions(m.type,'time'))+pick(m,'scale',parameterOptions(m.type,'scale'))+'<span class="source" title="'+source+'">'+source+'</span>')+'</div>';
 }
 case 'outputTrim':return knob(m,'volume');
 case 'out':return '<div class="vol"><div class="meter" data-id="'+m.id+'"><i></i><i></i></div></div>';
 default:{
   const seq=m.type in patterns?stepButtons(p):'';
   const knobs=Object.keys(p).filter(k=>spec[k]).map(k=>knob(m,k)).join('');
   return seq+'<div class="params extra">'+knobs+'</div>';
 }
 }
}
let curveNode;
function filterCurve(m){
 const {cutoff,res,center,boost}=m.p;
 const f=curveNode ||= new OfflineAudioContext(1,1,48000).createBiquadFilter();
 f.type=filters[m.type];f.frequency.value=cutoff||center;
 f.gain.value=boost||0;
 f.Q.value=res===undefined?1.2:['filter','high'].includes(m.type)?res:10**(res/20);
 const freq=Float32Array.from({length:131},(_,i)=>20*1000**(i/130)),mag=new Float32Array(131),phase=new Float32Array(131);
 f.getFrequencyResponse(freq,mag,phase);
 let d='';
 for(let i=0;i<131;i++){
  const y=m.type==='allpass'?27-phase[i]*7:25-Math.log10(mag[i])*18;
  d+=(i?'L':'M')+i*2+' '+clamp(y,2,53);
 }
 $('#m'+m.id+' .curve path').setAttribute('d',d);
}
function setParam(m,k,v){performAction(m,k,v)}

function portPos(m,k){
 if(isDrumSource(m)&&k.startsWith('trig')&&kitJoint(m))return [100+100*312/dimensions(m)[0],portMap(m)[k][1]];
 if(isEnv(m)&&attached(patch(),m))return k==='send'?[50,100]:[50,0];
 return portMap(m)[k];
}
function ports(m){
 const joint=isPercussion(m)&&kitJoint(m);
 const keys=joint?Object.keys(portMap(m)).filter(k=>!k.startsWith('hit')&&!k.startsWith('trig')):mountWires(m,Object.keys(portMap(m)));
 const extra=joint&&isKit(m)?'<button class="kitJoint" data-kit-joint="'+joint.id+'" aria-label="'+tr('detachKit')+'">Ⅲ</button>'+
  Object.keys(portMap(byId(joint.from))).filter(k=>k.startsWith("trig")).map((k,i)=>'<button class="jack trigger" data-port="'+k+'" data-owner="'+joint.from+'" data-label="'+tr('trigger')+' '+(i+1)+'" aria-label="'+tr('trigger')+' '+(i+1)+'" style="--wire:var(--green);--x:100%;--y:'+(122+i*44)+'px"></button>').join(''):'';

 return extra+keys.map(k=>{
  const [x,y]=portPos(m,k),edge=patch().links.find(l=>l.to===m.id&&l.port===k);
  const c=edge?tone(byId(edge.from)):tone(m),mod=modKey(k);
  const label=portLabel(m,k)+(mod?' · '+tr('mod'):'');
  return '<button class="jack '+signal(m,k)+(mod?' mod':'')+(edge?' wired':'')+'" data-port="'+k+'" data-label="'+label+'" aria-label="'+label+' · '+moduleName(m)+'" style="--wire:'+variable(c)+';--x:'+x+'%;--y:'+y+'%"></button>';
 }).join('');
}
function canMute(m){return registry.get(endLeaf(m).type).capabilities.mute}
function canBypass(m){
 if(m.type!=='rack')return registry.get(m.type).capabilities.bypass;
 const ports=portMap(m);
 return signal(m,'send')==='audio'&&'send' in ports&&Object.keys(ports).some(k=>!outputPort(k)&&!modKey(k)&&signal(m,k)==='audio');
}
function modeIcon(mode){
 return mode==='bypass'?'<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12h20m-6-6 6 6-6 6"/></svg>':icon(mode==='mute'?'VolumeX':'Volume2');
}
function modeLabel(mode){return tr(mode==='mute'?'modeMuted':mode||'modeActive')}
function quickMode(m){
 if(!canMute(m))return '';
 const state=canBypass(m)?'aria-haspopup="listbox" aria-expanded="false"':'aria-pressed="'+(m.mode==='mute')+'"';
 return '<button type="button" class="quickMode" '+state+' aria-label="'+(canBypass(m)?modeLabel(m.mode):tr('mute'))+' · '+moduleName(m)+'">'+modeIcon(m.mode)+'</button>';
}
function toggleMode(m,kind){setAudioMode(m,m.mode===kind?'':kind)}
function setAudioMode(m,kind){
 if(!momentsPanel.canTake(m,'mode'))return;
 if(momentsPanel.armed&&actionValue(m,'mode')===kind){momentsPanel.take(m,'mode');return}
 if(actionValue(m,'mode')===kind||!performAction(m,'mode',kind))return;
 if(!momentsPanel.take(m,'mode'))save();
 if(modal.open)modal.close();
}
rack.addEventListener('click',e=>{
 const joint=e.target.closest('[data-kit-joint]');
 if(joint){e.stopImmediatePropagation();openKitJoint(patch().links.find(l=>l.id===+joint.dataset.kitJoint))}
},true);
function renderDesk(){
 controllers.sync();
 momentsPanel.render();
 settleDesk();
 $('#empty').hidden=active().length>0;
 rack.innerHTML=visibleItems().map(m=>{
  const [x,y]=pos(m),[w,h]=size(m);
  const mount=isEnv(m)&&attached(patch(),m);
  const access=lockedInstrument(m)?'<button class="proInspect" data-view-pro="tapePro" title="'+tr('proReadOnlyTape')+'">'+tr('proReadOnly')+'</button>':'';
  const face=mount?dockedEnvelope(m,mount):'<div class="title"><span class="badge">'+icon(types[m.type].ic)+'</span><span class="caption" title="'+moduleName(m)+'">'+moduleName(m)+'</span>'+access+transportKeys(m)+quickMode(m)+'<button class="square" title="'+tr("manage")+" "+moduleName(m)+'" aria-label="'+tr("manage")+" "+moduleName(m)+'" data-menu>'+icon('Ellipsis')+'</button></div>'+contents(m);
  return '<article class="unit'+(isPercussion(m)&&kitJoint(m)?' joined-'+m.type:'')+'" data-mode="'+(m.mode||'')+'" id="m'+m.id+'" data-id="'+m.id+'" aria-label="'+moduleName(m)+'" style="--tone:'+variable(tone(m))+';left:'+x+'px;top:'+y+'px;width:'+w+'px;height:'+h+'px">' +face+ports(m)+(m.type==='pianoRoll'?rollSockets(m):'')+'</article>';
 }).join('');
 if(!inside())rack.insertAdjacentHTML('beforeend',(state.fragments||[]).filter(f=>!f.owner).map(fragmentTile).join(''));
 for(const m of visibleItems())if(m.macros)paintMacros(m);
 rack.classList.toggle('capturing',!!macroDraft);
 paintMedia();momentsPanel.highlight();selectionUI();
 focusTools();
 for(const m of visibleItems())if(m.type in filters)filterCurve(m);
 cables();paint();
}
function point(m,k){
 const [x,y]=pos(m),[w,h]=size(m),[a,b]=portPos(m,k);
 return [x+w*a/100,y+h*b/100];
}
// Axis 0 is horizontal, 1 vertical. All sends face right/down, inputs left/up.
function cableAxis(m,k){
 const [x,y]=portPos(m,k);
 return y===0||y===100?1:0;
}
function cableGeometry(a,b,from,source,to,port){
 const i=from?cableAxis(from,source):to?cableAxis(to,port):0;
 const j=to?cableAxis(to,port):i;
 const shift=(p,axis,n)=>p.map((v,k)=>k===axis?v+n:v);
 const xy=p=>p.join(' ');
 // Short straight strain relief. Share the gap on closely opposed sockets.
 const gap=b[i]-a[i];
 const lead=i===j&&gap>0?Math.min(22,gap/3):22;
 const s=shift(a,i,from?lead:0),t=shift(b,j,to?-lead:0);
 let d='M'+xy(a)+' L'+xy(s);
 const curve=(p,q,r)=>{d+=' C'+xy(p)+' '+xy(q)+' '+xy(r)};
 const bounds=(m,k)=>[pos(m)[k],pos(m)[k]+size(m)[k]];
 if(from&&to&&i===j&&gap<=0){
  // The return run can pass between staggered panels. Only go around
  // both when their projections overlap on the perpendicular axis.
  const k=1-i,[lo,hi]=bounds(from,k),[low,high]=bounds(to,k);
  const cost=v=>Math.abs(v-s[k])+Math.abs(v-t[k]);
  const near=Math.min(lo,low)-36,far=Math.max(hi,high)+36;
  const lane=hi<low?(hi+low)/2:high<lo?(high+lo)/2:cost(near)<cost(far)?near:far;
  const p=shift(s,k,lane-s[k]),q=shift(t,k,lane-t[k]);
  curve(shift(s,i,38),shift(p,i,38),p);
  d+=' L'+xy(q);
  curve(shift(q,i,-38),shift(t,i,-38),t);
 }else if(from&&to&&i!==j&&(t[i]<s[i]||t[j]<s[j])){
  // A bottom trigger going back up must first clear its own panel.
  const forward=t[j]-s[j];
  if(forward>0){
   const distance=Math.min(96,forward/2);
   const p=shift(shift(t,j,-distance),i,s[i]-t[i]+32);
   curve(shift(s,i,42),shift(p,j,-(forward-distance)*.45),p);
   curve(shift(p,j,distance*.55),shift(t,j,-distance*.55),t);
  }else if(bounds(to,i)[0]>s[i]){
   // Turn through the gap before the receiving panel. The same geometry
   // works with the axes swapped for right-facing sends and top inputs.
   const bend=Math.min(32,(bounds(to,i)[0]-s[i])*.5,(t[i]-s[i])/3,-forward/2);
   const elbow=shift(s,i,bend),corner=shift(elbow,j,forward);
   // Finish the cross-run outside the inlet before turning toward its face.
   curve(shift(s,i,bend*.55),shift(elbow,j,-bend*.45),shift(elbow,j,-bend));
   d+=' L'+xy(corner);
   const turn=Math.min(38,(t[i]-corner[i])*.5);
   curve(shift(corner,j,-turn),shift(t,j,-turn),t);
  }else{
   const lane=Math.min(bounds(from,j)[0],t[j])-40;
   const level=Math.max(s[i],bounds(to,i)[1])+36;
   const p=shift(shift(s,i,level-s[i]),j,lane-s[j]+32);
   const q=shift(p,j,-32);
   curve(shift(s,i,level-s[i]),shift(p,j,32),p);
   curve(shift(p,j,-24),shift(q,i,-8),shift(q,i,-32));
   curve(shift(q,i,-(level-t[i])*.7),shift(t,j,lane-t[j]),t);
  }
 }else{
  const reach=k=>Math.max(0,(t[k]-s[k])*.52);
  curve(shift(s,i,reach(i)),shift(t,j,-reach(j)),t);
 }
 return d+' L'+xy(b);
}
function linkTitle(l){
 return tr(modKey(l.port)?'mod':l.dock?'jointName':'link');
}
function linkAttributes(l,title){
 return 'data-link="'+l.id+'" tabindex="0" role="button" aria-haspopup="dialog" aria-label="'+title+' · '+linkText(l)+'"';
}
function openLink(target){
 editLink(patch().links.find(l=>l.id===+target.dataset.link));
}
function cables(tmp){
 // Paint the physical contacts last.
 const links=patch().links;
 const ordered=[...links.filter(l=>!l.dock),...links.filter(l=>l.dock)];
 svg.innerHTML=rollWires()+ordered.map(l=>{
  const from=byId(l.from),to=byId(l.to);
  const a=point(from,l.source||'send'),b=point(to,l.port);
  if(kitContact(l))return '';
  if(l.dock)return mountContact(l,[b[0],from.y+size(from)[1]],b,variable(tone(from)));
  const d=cableGeometry(a,b,from,l.source||'send',to,l.port);
  const title=linkTitle(l);
  return '<path class="hit" '+linkAttributes(l,title)+' d="'+d+'"><title>'+title+'</title></path><path class="wire" '+(modKey(l.port)?'stroke-dasharray="6 5"':'')+' stroke="'+variable(tone(from))+'" d="'+d+'"/>';
 }).join('')+(tmp?'<path class="wire" stroke="var(--blue)" stroke-dasharray="5 6" d="'+tmp+'"/>':'');
}
function apply(){
 world.style.transform='translate('+scene.x+'px,'+scene.y+'px) scale('+scene.z+')';
 $('#zoom').textContent=Math.round(scene.z*100)+'%';
}
function fit(){
 const items=visibleItems();if(!inside())items.push(...(state.fragments||[]).filter(f=>!f.owner));if(!items.length){scene={x:0,y:0,z:1};apply();return}
 const a=Math.min(...items.map(m=>pos(m)[0])),b=Math.min(...items.map(m=>pos(m)[1]));
 const w=Math.max(...items.map(m=>pos(m)[0]+size(m)[0]))-a,h=Math.max(...items.map(m=>pos(m)[1]+size(m)[1]))-b;
 const head=inside()?68:0;
 const compact=phone(),W=$field.clientWidth,H=$field.clientHeight-head,foot=items.some(isEnv)?128:compact?68:74;
 const z=Math.max(.15,Math.min((W-(compact?34:88))/w,(H-foot-28)/h,compact?1.12:1.26));
 scene={x:(W-w*z)/2-a*z,y:head+(H-foot*(foot===128?1:.7)-h*z)/2-b*z,z};apply();
}
function focusTools(){
 const tools=$('#pmFocus'),items=visibleItems();
 tools.hidden=items.length<2;
 tools.setAttribute('aria-label',tr('instrumentTabs'));
 if(tools.hidden)return;
 tools.innerHTML=items.map(m=>'<button data-zoom-to="'+m.id+'" title="'+moduleName(m)+'">'+icon(types[m.type].ic)+'<span>'+moduleName(m)+'</span></button>').join('');
 tools.onclick=e=>{
  const btn=e.target.closest('button');
  if(btn){focusModule(byId(btn.dataset.zoomTo));btn.scrollIntoView({block:'nearest',inline:'center'})}
 };
}
function focusModule(m){
 const [x,y]=pos(m),[w,h]=size(m),W=$field.clientWidth,H=$field.clientHeight;
 // Leave room for the connection itself when zooming to either end on a phone.
 const link=phone()&&patch().links.find(l=>kitContact(l)&&(l.from===m.id||l.to===m.id));
 const extra=link?76:0,dx=link?.to===m.id?-extra:extra;
 const z=clamp(Math.min((W-(link?16:36))/(w+extra),(H-(inside()?145:90))/h),.15,1.45);
 scene={x:W/2-(x+(w+dx)/2)*z,y:(H-34)/2-(y+h/2)*z,z};apply();
}
rack.addEventListener('dblclick',e=>{if(e.target.closest('.caption'))focusModule(modOf(e.target))});
function zoom(z,x=$field.clientWidth/2,y=$field.clientHeight/2){
 const n=clamp(z,.15,2.4),ratio=n/scene.z;
 scene={x:x-(x-scene.x)*ratio,y:y-(y-scene.y)*ratio,z:n};apply();
}
$('#less').onclick=()=>zoom(scene.z/1.18);$('#more').onclick=()=>zoom(scene.z*1.18);
$('#fit').onclick=fit;$('#zoom').onclick=()=>zoom(1);
$field.onwheel=e=>{
 e.preventDefault();
 const rect=$field.getBoundingClientRect();
 zoom(scene.z*Math.exp(-e.deltaY*.0018),e.clientX-rect.left,e.clientY-rect.top);
};
function resize(){
 if(!$('#desk').hidden)fit();
}
window.addEventListener('resize',resize);
function endpoint(j){return {m:byId(j.dataset.owner||j.closest('.unit').dataset.id),k:j.dataset.port,el:j}}
// A hint and a completed gesture must agree. Never redirect a plug.
function connectionIssue(a,b){
 if(!compatible(a.m,a.k,b.m,b.k))return 'wrongSignal';
 try{
  validateEdges(active(),[...state.links,{from:a.m.id,source:a.k,to:b.m.id,port:b.k}]);
 }catch(error){
  if(error.message==='input'||error.message==='duplicateCable')return 'occupied';
  if(error.message==='cycle'||error.message==='wrongSignal')return error.message;
  throw error;
 }
}
function choose(j){
 selected?.el.classList.remove('selected');selected=j;
 world.classList.toggle('wiring',!!j);
 for(const el of rack.querySelectorAll('.jack')){
  const other=j&&endpoint(el);
  el.classList.toggle('available',!!j&&!(outputPort(j.k)?connectionIssue(j,other):connectionIssue(other,j)));
 }
 if(j){j.el.classList.add('selected');notice(outputPort(j.k)?tr('inputHint'):tr('outputHint'),5000)}
 else notice('');
}
function connect(a,b){
 choose(null);if(inside())return;
 if(!outputPort(a.k))[a,b]=[b,a];
 const from=a.m.id,to=b.m.id,port=b.k;
 const existing=state.links.find(l=>l.from===from&&l.to===to&&l.port===port&&(l.source||"send")===a.k);
 if(existing)return editLink(existing);
 const issue=connectionIssue(a,b);
 studioMetrics.cable(a,b,issue);
 if(issue)return notice(tr(issue));
 const item={id:state.next++,from,to,port};
 if(modKey(port))item.depth=modKey(port)==='freq'?2:50;
 if(a.k!=='send')item.source=a.k;
 state.links.push(item);sound.cable(item,true);save();refresh();
 if(modKey(port))editLink(item);
 else notice(tr('connected'),1400);
}
function pickJack(j){
 if(inside())return;
 const next=endpoint(j);
 if(selected?.el===j)choose(null);
 else if(selected)connect(selected,next);
 else inspectPort(next);
}
function receiverText(l){
 const rack=l.port==='notes'&&byId(l.to);
 if(rack?.type!=='rack')return '';
 return ' → '+noteTargets(rack,l.noteReceiver).map(m=>moduleName(m)).join(', ');
}
function linkText(l){
 const from=byId(l.from),to=byId(l.to);
 const channel=l.source&&l.source!=='send'?' · '+portLabel(from,l.source):'';
 const input=l.port==='fire'&&channel?'':' · '+portLabel(to,l.port);
 return moduleName(from)+channel+' → '+moduleName(to)+input+receiverText(l);
}
function dialog(title,body){
 choose(null);
 modal.innerHTML='<div class="dialogHead"><h2 id="modalName">'+title+'</h2><button class="square" aria-label="'+tr("close")+'" data-close>'+icon('X')+'</button></div>'+body;
 if(!modal.open)modal.showModal();
}
modal.onclick=e=>{if(e.target===modal){const r=modal.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)modal.close()}};
function editLink(l){
 if(!l)return;
 const mod=modKey(l.port);
 const depth=mod?'<div class="endpoints"><label for="depth">'+tr('depth')+'</label><b id="amount"></b></div><input id="depth" type="range" min="-100" max="100" step=".1" value="'+l.depth+'">':'';
 const convert=canChangeMount(l)?'<button class="secondary" data-convert="'+(l.dock?'wire':'attach')+'">'+
  icon(l.dock?'Cable':'Link2')+tr(l.dock?'asWire':'attachPart')+'</button>':'';
 const cut=inside()?'':'<button class="danger secondary" data-cut="'+l.id+'">'+icon('Unplug')+tr('cut')+'</button>';
 dialog(linkTitle(l),'<p>'+linkText(l)+'</p>'+depth+
  '<div class="linkOptions">'+convert+cut+'</div><div class="actions"><button data-close class="primary">'+tr('done')+'</button></div>');
 if(convert){
  const button=modal.querySelector('[data-convert]');
  button.onclick=e=>{
   modal.close();
   applyMount(l.id,button.dataset.convert);
   if(e.detail===0)svg.querySelector('[data-link="'+l.id+'"]')?.focus({preventScroll:true});
  };
 }
 if(mod){
  const show=()=>$('#amount').textContent=number(l.depth)+'%';
  $('#depth').oninput=e=>{l.depth=+e.target.value;show();sound.update(l.id,'depth',l.depth);save()};
  show();
 }
}
function rename(m){
 const original=defaultName(m);
 dialog(tr('rename'),'<form id="renameForm"><label for="alias">'+tr('nameHint')+'</label>'+
   '<input id="alias" maxlength="60" type="text" autocomplete="off">'+
   '<div class="actions"><button type="button" class="secondary" data-close>'+tr('cancel')+'</button>'+
   '<button class="primary" type="submit">'+tr('apply')+'</button></div></form>');
 const input=$('#alias');
 input.placeholder=original;
 input.value=m.alias||'';
 input.select();
 $('#renameForm').onsubmit=e=>{
   e.preventDefault();
   const text=input.value.trim();
   if(text)m.alias=text;else delete m.alias;
   modal.close();save();refresh();
 };
}
function renameButton(m,compactButton=false){
 const label=tr('rename')+' · '+moduleName(m);
 return '<button class="'+(compactButton?'square rename':'option')+'" data-rename="'+m.id+'" aria-label="'+label+'" title="'+label+'">'+icon('Pencil')+(compactButton?'':tr('rename'))+'</button>';
}
function menu(m){
 const erase=m.type==='tapeDeck'?'<button class="option danger" data-media="erase" data-recorder="'+m.id+'">'+tr('eraseTape')+'</button>':'';
 const switchOption=erase+(selectorSignals.get(m.type)==='notes'?'<label class="checkRow"><input type="checkbox" id="transferHeld" '+(m.music.transferHeld?'checked':'')+'> '+tr('transferHeld')+'</label><p>'+tr('switchHint')+'</p>':'');
 function bindSettings(){
  configActions(m);
  const option=$('#transferHeld');
  if(option)option.onchange=e=>{m.music.transferHeld=e.target.checked;save()};
 }
 if(inside()){
  dialog(moduleName(m),renameButton(m)+panelButton(m)+presetButtons(m)+rackDefaults(m)+switchOption);bindSettings();
  return;
 }
 const links=state.links.filter(l=>!kitContact(l)&&(l.from===m.id||l.to===m.id));
 const options=mountWires(m,Object.keys(portMap(m))).map(k=>'<button class="secondary" data-terminal="'+m.id+'" data-k="'+k+'">'+portLabel(m,k)+(modKey(k)?' · '+tr('mod'):'')+'</button>').join('');
 dialog(moduleName(m),renameButton(m)+panelButton(m)+presetButtons(m)+rackDefaults(m)+upgradeButton(m)+switchOption+(types[m.type].maxPorts?'<button class="option secondary" data-resize="'+m.id+'">'+icon('SlidersHorizontal')+tr(portSide(m))+' · '+portCount(m)+'</button>':'')+'<p class="section">'+tr('ports')+'</p><div class="group">'+options+'</div>'+(links.length?'<hr><p class="section">'+tr('links')+'</p>'+links.map(l=>'<button class="option" data-link="'+l.id+'">'+icon('Cable')+linkText(l)+'</button>').join(''):'')+(m.type==='out'?'':'<hr><button class="option" data-place="'+m.id+'">'+icon('Archive') +tr('put')+'</button><button class="option danger" data-sell="'+m.id+'">'+icon('ShoppingBag')+sellLabel(m)+'</button>'));
 bindSettings();
 if($('#upgradeEnv'))$('#upgradeEnv').onclick=()=>upgradeEnvelope(m);
}
function edit(m,k){
 if(lockedInstrument(m)||!momentsPanel.canTake(m,k))return;
 const recording=momentsPanel.armed;
 const [label,a,b,unit]=spec[k];
 const form=liveForm(label,'<label class="pmWide" for="value">'+number(a)+' – '+number(b)+unit+(pitchHint(m,k)?'<small id="pitchHint">'+pitchHint(m,k)+'</small>':'')+
  '<input id="value" type="text" inputmode="decimal" autocomplete="off" required value="'+number(m.p[k])+'"></label>',()=>{
   const n=Number(input.value.trim().normalize('NFKC').replace(',','.'));
   if(!input.value.trim()||!Number.isFinite(n)||n<a||n>b||integerParam(k)&&!Number.isInteger(n)){
    input.setCustomValidity(tr('range',number(a),number(b)));return;
   }
   setParam(m,k,Math.round(n*100)/100);if($('#pitchHint'))$('#pitchHint').textContent=pitchHint(m,k);
   if(!recording)save();
  });
 const input=form.querySelector('#value');input.select();
 if(recording)modal.addEventListener('close',()=>{
  if(!momentsPanel.take(m,k)&&definitions(state.items).includes(m))save();
 },{once:true});
 input.oninput=()=>input.setCustomValidity('');
}
$('#help').onclick=()=>{
 dialog(tr('help'),[1,2,3,4].map(i=>'<p><b>'+i+'.</b> '+tr('guide'+i)+'</p>').join('')+
 '<div class="actions"><button class="primary" data-close>'+tr('close')+'</button></div>');
};
let pushLive=false;
try{pushLive=localStorage.getItem('pm.drag.push')==='1'}catch{}
function installHelp(){
 if(!document.querySelector('link[rel=manifest]')||navigator.standalone||!matchMedia('(display-mode: browser)').matches)return '';
 const apple=/iPhone|iPad|iPod/.test(navigator.userAgent)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1;
 const key=apple?'installApple':/Android/.test(navigator.userAgent)?'installAndroid':'installComputer';
 return '<hr><details><summary>'+tr('installStudio')+'</summary><p>'+tr(key)+'</p></details>';
}
$('#settings').onclick=()=>{
 const languagesMenu=Object.entries(languages).map(([k,label])=>'<option lang="'+k+'" value="'+k+'" '+(k===lang?'selected':'')+'>'+label+'</option>').join('');
 const themeMenu=['light','dark'].map(k=>'<option value="'+k+'" '+(document.documentElement.dataset.theme===k?'selected':'')+'>'+tr(k)+'</option>').join('');
 dialog(tr('settings'),'<div class="preferences"><label>'+icon('Globe')+tr('language')+'<select id="lang">'+languagesMenu+'</select></label>'+
 '<label>'+icon('Sun')+tr('appearance')+'<select id="theme">'+themeMenu+'</select></label></div><hr>'+
 '<button class="secondary" id="controllerSetup">'+tr('controllerSetup')+'</button><hr>'+
 '<label class="checkRow">'+tr('monitorLevel')+' <input id="settingsVolume" type="range" min="0" max="100"></label>'+
 '<label class="checkRow"><input id="showPower" type="checkbox"> '+tr('showPower')+'</label>'+
 '<button class="secondary" id="settingsPower">'+tr(sound.powered?'turnOffDesk':'turnOnDesk')+'</button>'+
 '<label class="checkRow"><input id="startPowered" type="checkbox"> '+tr('startPowered')+'</label>'+
 '<label class="checkRow"><input id="keepAwake" type="checkbox" aria-describedby="awakeStatus"> '+tr('keepAwake')+'</label><small id="awakeStatus" role="status"></small><label class="checkRow"><input id="pushLive" type="checkbox"> '+tr('pushLive')+'</label><p>'+tr('dragHelp')+'</p>'+
 '<label class="checkRow"><input id="warnCabinet" type="checkbox"> '+tr('showWarning')+'</label>'+studioMetrics.option()+installHelp()+'<small id="buildInfo"></small><div class="actions"><button class="primary" data-close>'+tr('close')+'</button></div>');
 $('#buildInfo').textContent=buildLabel(studioBuild,true);
 $('#controllerSetup').onclick=hardware.setup;
 studioMetrics.bind();
 $('#lang').onchange=e=>{
  query='';setLocale(e.target.value);studioMetrics.preferences();refresh();sessionStore.paintHeader();sessionStore.savePreferences();
  $('#settings').onclick();$('#lang').focus();
 };
 $('#theme').onchange=e=>{setTheme(e.target.value);studioMetrics.preferences();sessionStore.savePreferences()};
 screenAwake.bind();
 bindVolume($('#settingsVolume'));
 $('#settingsPower').onclick=()=>{modal.close();toggleAudio()};
 $('#showPower').checked=showPower;
 $('#showPower').onchange=e=>{
  showPower=e.target.checked;audioLabel();
  if(!studioAccess.preview())try{localStorage.setItem('pm.power.visible',showPower?'1':'0')}catch{}
 };
 $('#startPowered').checked=startPowered;
 $('#startPowered').onchange=e=>{
  startPowered=e.target.checked;
  if(!studioAccess.preview())try{localStorage.setItem('pm.power.start',startPowered?'1':'0')}catch{}
 };
 $('#pushLive').checked=pushLive;
 $('#pushLive').onchange=e=>{
  pushLive=e.target.checked;
  if(!studioAccess.preview())try{localStorage.setItem('pm.drag.push',pushLive?'1':'0')}catch{}
 };
 $('#warnCabinet').checked=!cabinetWarning.hidden;
 $('#warnCabinet').onchange=e=>cabinetWarning.hidden=!e.target.checked;
};
function modOf(el){
 const m=byId(el.closest('.unit')?.dataset.id);
 const binding=el.closest('[data-source]');
 return binding?leaves(m.items).find(x=>x.id===+binding.dataset.source):m;
}
document.addEventListener('click',e=>{
 const b=e.target.closest('button,[data-link]');if(!b)return;
 const d=b.dataset;
 if(d.viewPro)studioAccess.offer(d.viewPro,b);
 else if(d.backup!==undefined)exportProject();
 else if(b.id==='sidebar')setTab(tab!=='desk'?'desk':state.items.some(m=>!m.active)?'shelf':'store',false,{preserveView:true});
 else if(d.drawer)setTab(d.drawer===tab?'desk':d.drawer,$('main').classList.contains('full'),{preserveView:true});
 else if(d.tab||d.go)setTab(d.tab||d.go,!!d.tab&&$('main').classList.contains('full'),{preserveView:true});
 else if('fold' in d)fold();
 else if('clear' in d)clearSelection();
 else if('leave' in d)leaveRack();
 else if(d.panel)editPanel(byId(d.panel));
 else if(d.enter)enterRack(byId(d.enter));
 else if(d.unfold)unfold(inside()||byId(d.unfold));

 else if(d.rename)rename(byId(d.rename));
 else if(d.try)tryProduct(d.try);
 else if(d.buy)buy(d.buy);
 else if(d.place){modal.close();const m=byId(d.place);if(m.active)storeInCabinet([m]);else place(m)}
 else if(d.sell)sell(byId(d.sell));
 else if(d.confirm){modal.close();confirmSale(byId(d.confirm))}
 else if('close' in d)modal.close();
 else if(d.link)openLink(b);
 else if(d.cut){
  modal.close();
  const link=state.links.find(l=>l.id===+d.cut);
  if(link?.dock)return applyMount(link.id,'undock');
  if(link){state.links=state.links.filter(l=>l!==link);sound.cable(link,false);save();refresh()}
 }
 else if('step' in d&&b.closest('.steps')){
  const m=modOf(b),bit=1<<Number(d.step);
  performAction(m,'pattern',m.p.pattern^bit);if(!momentsPanel.take(m,'pattern'))save();
 }
 else if(d.route){const m=modOf(b);musicalControl(m,choiceKey(m),+d.route)}
 else if(d.strip){
  const m=modOf(b);
  musicalControl(m,d.strip,!actionValue(m,d.strip));
 }
 else if(d.resize)configure(byId(d.resize));
 else if(d.wave){
  const m=modOf(b);
  if(!momentsPanel.canTake(m,'shape'))return;
  setParam(m,'shape',d.wave);if(!momentsPanel.take(m,'shape'))save();
 }
 else if(d.edit)edit(modOf(b),d.edit);
 else if('menu' in d)menu(modOf(b));
 else if(d.terminal){modal.close();pickJack($('[data-owner="'+d.terminal+'"][data-port="'+d.k+'"]')||$('#m'+d.terminal+' [data-port="'+d.k+'"]'))}
 else if(d.port&&e.detail===0)pickJack(b);
});
rack.onchange=e=>{if(e.target.dataset.set){const m=modOf(e.target),k=e.target.dataset.set;setParam(m,k,+e.target.value);if(!momentsPanel.take(m,k))save()}};
document.addEventListener('keydown',e=>{
 if(modal.open||termDialog.open||e.target.closest('textarea'))return;
 const target=e.target.closest('#cables [data-link]');
 if(target&&['Enter',' ','Delete','Backspace'].includes(e.key)){
  e.preventDefault();
  if(e.repeat)return;
  openLink(target);
  return;
 }
 if(e.key==='Escape'&&momentsPanel.cancel())return;
 if(e.key==='Escape'&&catalogDrag){cancelCatalogDrag();return}
 if(!inside()&&tab==='desk'&&(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='g'&&selection.size){
  e.preventDefault();fold();return;
 }
 if(e.key==='Escape'&&(selection.size||selecting)){clearSelection();return}
 if(e.key==='Escape'&&inside()){leaveRack();return}
 if(e.key==='Escape'){choose(null);if(sound.powered)toggleAudio();return}
 const el=e.target,k=el.dataset.key;
 if(k&&el.getAttribute('aria-disabled')==='true')return;
 if(k&&['ArrowDown','ArrowUp','ArrowLeft','ArrowRight','Home','End'].includes(e.key)){
  e.preventDefault();
  const m=modOf(el),[,a,b]=spec[k],step=integerParam(k)?1:(e.shiftKey?.1:1)*(['rate','size','index'].includes(k)||k==='freq'&&m.p[k]<20?.1:1);
  const v=e.key==='Home'?a:e.key==='End'?b:m.p[k]+step*(['ArrowUp','ArrowRight'].includes(e.key)?1:-1);
  if(!momentsPanel.canTake(m,k))return;
  setParam(m,k,clamp(Math.round(v*100)/100,a,b));if(!momentsPanel.take(m,k))save();
 }else if(e.code==='Space'&&!e.repeat&&!el.closest('input,button,select')){
   e.preventDefault();toggleAudio();
 }
});

const pointers=new Map();
function canvasPoint(e){
 const r=$field.getBoundingClientRect();
 return [(e.clientX-r.left-scene.x)/scene.z,(e.clientY-r.top-scene.y)/scene.z];
}
function pinch(){
 const [a,b]=pointers.values();
 const field=$field.getBoundingClientRect();
 return {x:(a[0]+b[0])/2-field.left,y:(a[1]+b[1])/2-field.top,
  distance:Math.max(1,Math.hypot(a[0]-b[0],a[1]-b[1]))};
}
$field.addEventListener('pointerdown',e=>{
 if(e.button!==0)return;
 const t=e.target,j=t.closest('.jack'),m=j?endpoint(j).m:modOf(t),slider=t.closest('[data-key]');
 if(j&&inside()||slider?.getAttribute('aria-disabled')==='true')return;
 if(!j&&t.closest('button,select,input,textarea,[data-vowel],.hit'))return;
 pointers.set(e.pointerId,[e.clientX,e.clientY]);
 if(pointers.size===2){
   if(drag?.recording){setParam(drag.m,drag.k,drag.original);momentsPanel.cancel()}
   if(drag?.targets){clearJointPreview();restoreDrag(drag,true)}
   for(const target of drag?.targets||[])target.el.classList.remove('moving','inserting','overlapping');
   previewInsertion(null);
   if(drag?.targets||drag?.kind==='wire')cables();
   $('#marquee').hidden=true;
   if(drag?.kind==='wire')choose(null);
   const p=pinch();
   drag={kind:'pinch',distance:p.distance,z:scene.z,
    anchorX:(p.x-scene.x)/scene.z,anchorY:(p.y-scene.y)/scene.z};
   $field.setPointerCapture(e.pointerId);return;
 }
 if(pointers.size>2){pointers.delete(e.pointerId);return}
 const d={id:e.pointerId,x:e.clientX,y:e.clientY,m,unit:t.closest('.unit')};
 const multi=!inside()&&(selecting||e.shiftKey||e.metaKey||e.ctrlKey);
 if(!m&&multi){
   startBox(e,d);
 }else if(j){
   d.kind='wire';d.j=j;d.first=endpoint(j);
 }else if(slider){
   if(!momentsPanel.canTake(m,slider.dataset.key)){pointers.delete(e.pointerId);return}
   d.recording=momentsPanel.armed;d.original=m.p[slider.dataset.key];
   d.kind='control';d.k=slider.dataset.key;d.rail=slider.classList.contains('fader');
   d.horizontal=!!slider.closest('.multi');d.rect=slider.getBoundingClientRect();d.start=ratio(d.k,m.p[d.k]);
   slider.focus({preventScroll:true});
 }else if(t.closest('.title,.mountedEnv')){
   d.toggle=multi;d.moved=false;
   if(!multi&&!selection.has(m.id))clearSelection();
   d.kind='move';
   const moving=selection.has(m.id)?visibleItems().filter(x=>selection.has(x.id)):[m];
   d.targets=movingSet(moving).map(item=>({item,start:pos(item),el:$('#m'+item.id)}));
   d.origins=visibleItems().map(item=>({item,x:item.x,y:item.y}));
   d.moving=new Set(d.targets.map(t=>t.item));
   if(d.targets.length===1&&!multi){
    d.hitTest=document.createElement('canvas').getContext('2d');
    d.hitTest.lineWidth=20;
    d.originalWires=[...svg.querySelectorAll('path.hit')].map(path=>({id:path.dataset.link,line:new Path2D(path.getAttribute('d'))}));
   }
   for(const target of d.targets)target.el.style.zIndex=++topIndex;
 }else if(!m){
   d.kind='pan';d.start={...scene};choose(null);clearSelection();
 }else{pointers.delete(e.pointerId);return}
 drag=d;$field.setPointerCapture(e.pointerId);
 if(d.rail)handleMove(e);
});
function handleMove(e){
 const d=drag;
 if(!d||!pointers.has(e.pointerId))return;
 pointers.set(e.pointerId,[e.clientX,e.clientY]);
 if(d.kind==='pinch'){
   if(pointers.size===2){
    const p=pinch(),z=clamp(d.z*p.distance/d.distance,.15,2.4);
    scene={x:p.x-d.anchorX*z,y:p.y-d.anchorY*z,z};
    apply();
   }
   return;
 }
 if(e.pointerId!==d.id)return;
 const dx=e.clientX-d.x,dy=e.clientY-d.y;
 if(d.kind==='box')updateBox(e,d);
 else if(d.kind==='pan'){scene.x=d.start.x+dx;scene.y=d.start.y+dy;apply()}
 else if(d.kind==='move'){
   if(!d.moved&&Math.hypot(dx,dy)<4)return;
   d.moved=true;
   for(const {item,start,el} of d.targets){
    const x=start[0]+dx/scene.z,y=start[1]+dy/scene.z;
    move(item,x,y);el.classList.add('moving');el.style.left=x+'px';el.style.top=y+'px';
   }
   previewMove(d,e.altKey);
   if(d.targets.length===1&&!d.toggle){
    d.lastX=e.clientX;d.lastY=e.clientY;d.wireId=d.join?previewInsertion(null):previewInsertion(d.m,e);
    d.unit.classList.toggle('inserting',!!d.wireId);
   }
 }else if(d.kind==='control'){
   const f=d.rail?(d.horizontal?(e.clientX-d.rect.left)/d.rect.width:(d.rect.bottom-e.clientY)/d.rect.height):d.start+(dx-dy)/(e.shiftKey?1350:180);
   setParam(d.m,d.k,fromRatio(d.k,clamp(f,0,1)));
 }else if(d.kind==='wire'&&(d.moved||Math.hypot(dx,dy)>5)){
   if(!d.moved){choose(d.first);d.moved=true}
   const pt=point(d.m,d.first.k),end=canvasPoint(e);
   cables(outputPort(d.first.k)?cableGeometry(pt,end,d.m,d.first.k):cableGeometry(end,pt,null,null,d.m,d.first.k));
 }
}
$field.addEventListener('pointermove',handleMove);
function finish(e){
 pointers.delete(e.pointerId);
 const d=drag;
 if(!d)return;
 if(d.kind==='pinch'){if(pointers.size===0)drag=null;return}
 if(d.id!==e.pointerId)return;
 drag=null;
 if(d.kind==='box')$('#marquee').hidden=true;
 if(d.kind==='move'){
  for(const target of d.targets)target.el.classList.remove('moving','inserting','overlapping');
  const accepted=d.wireId&&e.type==='pointerup'&&svg.querySelector('.insertHere')?.dataset.link===String(d.wireId)&&
   Math.hypot(e.clientX-d.lastX,e.clientY-d.lastY)<6;
  previewInsertion(null);
  clearJointPreview();
  if(d.join?.upper&&e.type==='pointerup'){
   const found=rollDockCandidate(d);
   if(found?.upper===d.join.upper&&found.lower===d.join.lower)return dropRollStack(d);
  }
  if(d.join&&!d.join.upper&&e.type==='pointerup'&&dockCandidate(d)?.seq===d.join.seq&&dockCandidate(d)?.kit===d.join.kit)return joinDrop(d);
  if(d.moved&&e.type==='pointercancel'){restoreDrag(d,true);cables();return}
  if(accepted)return place(d.m,canvasPoint(e),d.wireId);
  if(d.moved){settleDesk([...d.moving],true);cables()}
  if(!d.moved&&d.toggle&&e.type==='pointerup')togglePicked(d.m.id);
 }
 if(d.kind==='wire'){
   cables();
   if(e.type==='pointercancel')choose(null);
   else if(d.moved){
    const j=document.elementFromPoint(e.clientX,e.clientY)?.closest('.jack');
    if(j&&j!==d.j)connect(d.first,endpoint(j));
    else choose(null);
   }else pickJack(d.j);
 }
 if(d.kind==='control'&&d.recording){
  if(e.type==='pointercancel'){setParam(d.m,d.k,d.original);momentsPanel.cancel();return}
  if(momentsPanel.take(d.m,d.k))return;
 }
 if(d.kind==='control'||(d.kind==='move'&&d.moved))save();
}
$field.addEventListener('pointerup',finish);
$field.addEventListener('pointercancel',finish);
momentsPanel.init();deskHistory.init();initQuickActions();initPlayers();initSurfaces();initDeviceControls();initMusicTools();initClock();initCatalogDrag();initSelection();setLocale(lang);
renderDesk();fit();deskHistory.reset();sound.preview();

function setupPanelEdge(){
 const edge=$('#catalogEdge'),panel=$('#catalog'),main=$('main');
 const vertical=()=>!bottomDrawers.matches;
 const extent=el=>vertical()?el.offsetWidth:el.offsetHeight;
 const axis=e=>vertical()?e.clientX:e.clientY;
 let drag=null;
 function describe(){
  edge.setAttribute('aria-orientation',vertical()?'vertical':'horizontal');
  edge.setAttribute('aria-label',tr('resizeShelf'));
  edge.setAttribute('aria-valuenow',Math.round(100*extent(panel)/Math.max(1,extent(main))));
 }
 function dock(full){
  main.classList.toggle('docked',!full);
  main.classList.toggle('full',full);
  $('#desk').hidden=full;
 }
 function resizeTo(px,commit){
  const max=extent(main);
  if(commit&&px<Math.min(max*.33,vertical()?280:150)){
   setTab('desk',false,{preserveView:true});return;
  }
  const full=commit&&px>=max*.9;
  dock(full);
  if(!full)main.style.setProperty('--custom-panel',clamp(px,0,max)/max*100+'%');
  describe();
 }
 edge.onpointerdown=e=>{
  if(e.button||drag)return;
  e.preventDefault();edge.setPointerCapture(e.pointerId);
  drag={id:e.pointerId,at:axis(e),px:extent(panel),start:main.style.getPropertyValue('--custom-panel'),full:main.classList.contains('full')};
 };
 function finish(cancel){
  if(!drag)return;
  const {start,full,now}=drag;drag=null;
  main.style.setProperty('--custom-panel',start);
  if(tab==='desk')return;
  if(cancel||now==null)dock(full);else resizeTo(now,true);
 }
 edge.onpointermove=e=>{
  if(e.pointerId!==drag?.id)return;
  drag.now=drag.px+drag.at-axis(e);resizeTo(drag.now,false);
 };
 edge.onpointerup=e=>{if(e.pointerId===drag?.id)finish(false)};
 edge.onlostpointercapture=edge.onpointercancel=e=>{if(e.pointerId===drag?.id)finish(true)};
 edge.onkeydown=e=>{
  const delta={Home:-Infinity,End:Infinity,ArrowLeft:32,ArrowUp:32,ArrowDown:-32,ArrowRight:-32}[e.key];
  if(delta==null)return;
  e.preventDefault();resizeTo(extent(panel)+delta,true);
 };
 bottomDrawers.addEventListener('change',()=>{finish(true);main.style.removeProperty('--custom-panel');describe()});
 new ResizeObserver(describe).observe(panel);
}
setupPanelEdge();

function proMixerFace(m){
 const s=mixStrips(m);
 function control(k,label,mode){
  const v=s[k][mode];
  return '<label>'+label+'<input '+(lockedInstrument(m)?'disabled ':'')+'type="range" min="'+(mode==='pan'?-100:0)+'" max="100" data-aux="'+mode+'.'+k+'" value="'+v+'"><output>'+v+'</output></label>';
 }
 const rows=inputs(m).map(k=>'<div class="proStrip"><input '+(lockedInstrument(m)?'disabled ':'')+'maxlength="14" aria-label="Channel '+k.toUpperCase()+'" data-strip-name="'+k+'" placeholder="'+k.toUpperCase()+'" value="'+escapeName(s[k].name)+'">'+
  '<div class="multi">'+knob(m,k,true)+'<div class="peakTrack"><i data-peak="'+k+'"></i></div></div>'+
  control(k,'Pan','pan')+control(k,'FX 1','fxA')+control(k,'FX 2','fxB')+'</div>');
 return '<div class="mixPanel">'+rows.join('')+['A','B'].map((k,i)=>'<div class="mixReturn">'+control('fx','FX '+(i+1)+' Return',k)+'<b>FX '+(i+1)+' Send'+'</b></div>').join('')+'<strong>MAIN</strong></div>';
}
document.addEventListener('input',e=>{
 const k=e.target.dataset.aux;
 if(k)musicalControl(modOf(e.target),k,+e.target.value);
});
document.addEventListener('change',e=>{
 const k=e.target.dataset.stripName;
 if(!k)return;
 const m=modOf(e.target);
 if(lockedInstrument(m))return;
 m.strips=mixStrips(m);m.strips[k].name=e.target.value.trim().slice(0,14);save();
});
function paintMixerLevels(){
 for(const el of document.querySelectorAll('[data-peak]')){
  const s=(sound.graph||keyboardGraph)?.nodes.get(modOf(el)?.id)?.meters?.get(el.dataset.peak);
  let peak=0;
  if(s){
   s.meter.getFloatTimeDomainData(s.data);
   for(const v of s.data)peak=Math.max(peak,Math.abs(v));
   peak=s.last=Math.max(peak,(s.last||0)*.92);
  }
  el.style.backgroundColor=peak>=1?'#ff7669':peak>.8?'#efae32':'var(--green)';
  el.style.transform='scaleX('+clamp(1+Math.log10(peak||1e-5)/3,0,1)+')';
 }
}
