'use strict';
// This document never loads the session, cloud or account scripts.
const sessionStore={saveCurrent(){},savePreferences(){},presets:()=>[],user:()=>null};
function saveView(){}
window.removeEventListener('resize',resize);
$field.onwheel=null;
document.addEventListener('pointerdown',e=>{
 if(e.target.closest('#field')&&!e.target.closest('button,input,textarea,select,[data-vowel],[data-key],[data-hit],[data-play]'))e.stopPropagation();
},true);
let focusId=0,serial=0,playing=false,trial;
function centerPanel(){
 // The single panel has its own stationary, viewport-sized paint area.
 // Only the overview uses the desk's global translation and scale.
 if(focusId){
  const m=byId(focusId);if(!m)return;
  let [w,h]=size(m);
  if(trial.scope){
   const [sw,sh]=size(trial.scope);
   const stacked=innerWidth<700;
   rack.style.flexDirection=stacked?'column':'row';
   [w,h]=stacked?[Math.max(w,sw),h+sh+28]:[w+sw+28,Math.max(h,sh)];
  }else rack.style.removeProperty('flex-direction');
  const z=Math.min(1,(innerWidth-32)/w,(innerHeight-30)/h);
  scene={z,x:(innerWidth-w*z)/2,y:(innerHeight-h*z)/2};
  world.style.removeProperty('transform');
  world.style.setProperty('--panel-scale',String(z));
  return;
 }
 const items=visibleItems().filter(m=>m!==trial?.hidden);if(!items.length)return;
 const x=Math.min(...items.map(m=>pos(m)[0])),y=Math.min(...items.map(m=>pos(m)[1]));
 const w=Math.max(...items.map(m=>pos(m)[0]+size(m)[0]))-x,h=Math.max(...items.map(m=>pos(m)[1]+size(m)[1]))-y;
 const z=Math.min(1,(innerWidth-32)/w,(innerHeight-30)/h);
 scene={z,x:(innerWidth-w*z)/2-x*z,y:(innerHeight-h*z)/2-y*z};apply();
}
rack.addEventListener('click',e=>{
 if(!focusId&&trial?.steps&&e.target.closest('.title')&&!e.target.closest('button')){
  window.dispatchEvent(new CustomEvent('partfocus',{detail:modOf(e.target).id}));
 }
},true);
rack.addEventListener('dblclick',e=>e.stopPropagation(),true);
function displayPanels(){
 world.classList.toggle('paired',!!trial?.scope);
 world.classList.toggle('singlePanel',!!focusId);
 rack.classList.toggle('overview',!!trial?.steps&&!focusId);
 world.classList.toggle('assemblyView',!!trial?.hidden);
 for(const panel of rack.children){
  const id=Number(panel.dataset.id);
  panel.hidden=focusId?id!==focusId&&id!==trial?.scope?.id:id===trial?.hidden?.id;
 }
 for(const jack of all('.jack'))jack.disabled=true;
 centerPanel();
}
function focusPart(id){
 focusId=id;
 displayPanels();paint();
}
function reportPlayback(value){
 playing=value;
 window.dispatchEvent(new CustomEvent('rehearsal',{detail:value}));
}
let trackEnd;
function silence(){
 clearInterval(trackEnd);
 serial++;
 endKeyboardAudio();endAudition();
 if(sound.graph)sound.stop();
 clearTimeout(sound.timer);sound.generation++;sound.offset=0;
 resetPlayheads();reportPlayback(false);transportView();
}
let interactive=false;
function startTrial(ctx,volume){
 interactive=true;
 sound.ctx=ctx;sound.setVolume(volume);
 return listen();
}
async function listen(){
 if(playing)return silence();
 const version=++serial;
 reportPlayback('loading');endKeyboardAudio();endAudition();
 try{
  const ctx=sound.ctx ||= new (window.AudioContext||window.webkitAudioContext)();
  await ctx.resume();
  if(version!==serial)return;
  if(trial.bars)for(const m of state.items)if(m.type==='pianoRoll'){
   delete m.paused;rollHeads.delete(m);
  }
  const graph=sound.graph=circuit(ctx,state,false,0,false,{volume:sound.volume,muted:sound.muted});
  sound.generation++;transportView();requestAnimationFrame(animate);
  await Promise.all([...graph.nodes.values()].map(n=>n.prepared));
  if(version!==serial)return;
  if(state.items.some(m=>bankStatus.get(m)==='bankError'))throw Error('SoundFont');
  for(const item of state.items)if(item.type==='speech'&&(!interactive||item!==trial.main))graph.nodes.get(item.id)?.speak?.(item.music.text);
  reportPlayback(true);
  if(trial.bars)trackEnd=setInterval(()=>{
   if(version===serial&&graph.clock.now()>=4*trial.bars)silence();
  },200);
  if(trial.main?.type==='voiceAllocator'){
   const keys=state.items.find(m=>m.type==='miniKeys');
   [48,55,60,64,67].forEach((note,i)=>setTimeout(()=>{
    if(serial!==version)return;
    const release=graph.keyDown(keys,note);
    setTimeout(()=>{if(serial===version)release()},2200);
   },i*380));
  }
  if(interactive)return;
  const media=trial.autoplay?state.items.find(m=>m.type===trial.autoplay):trial.main;
  if(['tapeDeck','sampler'].includes(media?.type))mediaClocks.get(media)?.play();
  if(trial.main?.type==='miniKeys'){
   const base=12*(trial.main.music.octave+1);
   [0,4,7].forEach((n,i)=>setTimeout(()=>{
    if(serial!==version||liveKeys.size)return;
    const up=graph.keyDown(trial.main,base+n);
    setTimeout(()=>{if(serial===version)up()},210);
   },i*240));
  }
 }catch(e){
  if(version===serial){silence();notice(tr('noaudio'));console.error(e)}
 }
}
function inspect(type,count=2,voice='osc'){
 silence();modal.close();termDialog.close();clearSelection();choose(null);
 sound.frozen.clear();clipClipboard=null;
 const lesson=examples.find(x=>x.id===type);
 if(lesson){
  const desk=rehearsal(lesson.bpm);
  trial={bars:lesson.track?lesson.bars:0,autoplay:lesson.autoplay,project:desk.project,steps:lesson.build(desk).map(([m,text])=>({id:m.id,text}))};
 }else trial=listeningPatch(type,count,voice);
 if(type==='drumMachine')trial.hidden=trial.project.items.find(m=>m.type==='out');
 state=sound.state=trial.project;
 renderDesk();
 focusPart(lesson?trial.steps[0].id:type==='drumMachine'?0:trial.main.id);
 return describeTrial();
}
function describeTrial(){
 const parts=state.items.map(m=>({id:m.id,label:displayName(m),type:m.type}));
 const paths=state.links.map(l=>{
  const a=byId(l.from),b=byId(l.to);
  return displayName(a)+(l.source&&l.source!=='send'?' '+(+l.source.slice(4)+(l.source.startsWith('trig')?1:0)):'')+' → '+displayName(b)+' · '+portLabel(b,l.port);
 });
 return {parts,paths,steps:trial.steps,hint:trial.hint,selectVoice:trial.selectVoice,selectSource:!!trial.sourceLink};
}
function swapSource(mode){
 const link=trial.sourceLink;
 if(!link)return;
 state.links=state.links.filter(l=>l!==link);
 if(mode==='notes')state.links.push(link);
 sound.sync();renderDesk();focusPart(focusId);
}
function swapVoice(type){
 const receiver=state.items.find(m=>m!==trial.main&&(m.type==='osc'||m.type==='soundModule'));
 if(!receiver||receiver.type===type)return describeTrial();
 const resume=playing;
 silence();
 const replacement=factory.purchase(receiver.id,type,1);
 if(type==='osc')Object.assign(replacement.p,{shape:'triangle',level:50});
 state.items[state.items.indexOf(receiver)]=replacement;
 for(const link of state.links)if(link.to===receiver.id){
 }
 renderDesk();focusPart(focusId);
 if(resume)listen();
 return describeTrial();
}
const resizePanels=new ResizeObserver(centerPanel);
function observePanels(){
 resizePanels.disconnect();
 for(const el of all('#rack>.unit'))resizePanels.observe(el);
 displayPanels();
}
new MutationObserver(observePanels).observe(rack,{childList:true});
window.addEventListener('resize',centerPanel);
window.addEventListener('pagehide',silence);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&!interactive)silence()});
document.addEventListener('keydown',e=>{
 if(modal.open||termDialog.open||e.target.closest('button,select,input,textarea'))return;
 if(e.code==='Escape'||e.code==='Space'){
  e.preventDefault();e.stopImmediatePropagation();
  if(interactive){if(e.code==='Escape')window.parent.document.querySelector('dialog[open]')?.close();return}
  if(!e.repeat){if(e.code==='Space')listen();else silence()}
 }
},true);
window.workshop=Object.freeze({
 actions:(type,count)=>registry.get(type).assembly?[]:actionCatalog(factory.configured(1,type,1,count)),
 categories:()=>groups.map(id=>[id,tr(id)]),
 studioCopy:name=>({format:'pm-studio',version:2,name,patch:encodeRecord({...state,cash:99999})}),
 startTrial,monitor:value=>sound.monitor(value),listen,silence,focusPart,swapSource,swapVoice,examples:examples.map(({build,...entry})=>entry),
 starterMix:()=>Object.values(registry.get("mix").p).map(n=>n+"%").join(" / "),
 studioLocales,translations,checks,linksFor,portIndex,extras, list:instrumentCatalog.getAll, get:instrumentCatalog.get,inspect,icon,setTheme,
 mixers:channels.slice(1).map((_,i)=>i+2),languages,locale(code){setLocale(code)}
});

function linksFor(id,count,key){
 const m=factory.configured(1,id,1,count);
 const matches=[];
 for(const type of registry.ids){
  if(registry.get(type).assembly)continue;
  const other=factory.configured(2,type,1);
  const keys=Object.keys(portMap(other)).filter(k=>outputPort(key)?compatible(m,key,other,k):compatible(other,k,m,key));
  if(keys.length)matches.push({type,name:registry.get(type).label,keys});
 }
 return matches.sort((a,b)=>a.name.localeCompare(b.name,lang));
}
function extras(id){
 switch(id){
  case 'rhythmPulse':return {modes:pulseModes.map(tr)};
  case 'interplay':return {relations:relations.map(tr)};
  case 'generatorLive':
  case 'generator':return {cycles,divisions,presets:cartridges(),scales:Object.keys(intervals).map(trKey=>tr(trKey)),notes:tones};
  case 'drums':return {patterns:drumPresets.map(p=>p[0]),drums:kitNames};
  case 'drumKitPro':case 'drumKit':return {directKeys,drums:kitNames};
  case 'soundModule':return {banks:Object.values(gmCartridges).map(b=>b.title),programs:gmPrograms};
  case 'envelope':return {curve:envelopeCurve};
  default:return {};
 }
}
function translations(id){
 const desc='desc_'+id,definition=registry.get(id);
 return Object.values(languages).map((name,i)=>({
  name,title:words[id]?.[i],
  description:words[desc]?.[i]??(definition.group==='beat'?words.rhythm[i]:null)
 }));
}
function checks(id,count){
 const d=instrumentCatalog.get(id,count);
 const valid=p=>p.choices?p.choices.includes(p.value):p.value>=p.min&&p.value<=p.max&&(!p.integer||Number.isInteger(p.value));
 const names=translations(id);
 const results=[
  ['Prezzo valido',Number.isFinite(d.price)&&d.price>=0],
  ['Icona disponibile',!!symbols[d.icon]],
  ['Nomi in '+names.length+' lingue',names.every(t=>!!t.title)]
 ];
 if(d.assembly)results.push(['Componenti registrati',d.parts.length>0&&d.parts.every(p=>registry.ids.includes(p.type))]);
 else{
  if(types[id].wireless)results.push(['Wireless',d.ports.length===0]);
  else results.push(['Porte sul pannello',d.ports.length>0&&d.ports.every(p=>p.x>=0&&p.x<=100&&p.y>=0&&p.y<=100)]);
  if(d.parameters.length)results.push(['Valori iniziali ammessi',d.parameters.every(valid)]);
  try{
   const m=factory.configured(1,id,1,count);
   const patch=readPatch(JSON.parse(JSON.stringify({bpm:120,next:2,cash:0,items:[m],links:[]})));
   results.push(['Rilettura istanza',patch.items[0].type===id]);
  }catch{results.push(['Rilettura istanza',false])}
 }
 return results;
}

// Enumerate the largest mixer once. Each channel records its minimum size.
// Use Studio's own directional predicate, including its cross-signal rules.
function portIndex(){
 const list=[];
 for(const type of registry.ids){
  if(registry.get(type).assembly)continue;
  const m=factory.configured(1,type,1,types[type].maxPorts||2);
  for(const p of portDetails(m)){
   const min=isMixer({type})?Math.max(2,channels.indexOf(p.key)+1):selectorSignals.has(type)?Math.max(2,parseInt(p.key.slice(-1))||2):0;
   list.push({...p,type,min,id:type+'.'+p.key,name:registry.get(type).label,
    label:portLabel(m,p.key),peers:[],m});
  }
 }
 for(const a of list.filter(x=>x.output))for(const b of list){
  if(!b.output&&compatible(a.m,a.key,b.m,b.key)){
   a.peers.push(b.id);b.peers.push(a.id);
  }
 }
 return list.map(({m,...p})=>p);
}
