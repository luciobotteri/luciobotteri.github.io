'use strict';
function disconnectCables(links){
 if(!links.length||inside())return;
 state.links=state.links.filter(l=>!links.includes(l));
 for(const l of links)if(l.dock)releasePart(byId(l.to),byId(l.from));
 sound.sync();refresh();save();
}
// One input per existing cable. Prefer the smallest adequate cabinet mixer.
function mixerOption(m,k,wires){
 if(inside()||outputPort(k)||modKey(k)||signal(m,k)!=='audio'||!compatible({type:'mix'},'send',m,k))return;
 const count=Math.max(2,wires.length);
 if(count>channels.length)return {blocked:true};
 const stored=state.items.filter(i=>!i.active&&i.type==='mix'&&(i.inputs||2)>=count)
  .sort((a,b)=>(a.inputs||2)-(b.inputs||2))[0];
 const cost=stored?0:deskCost(mixPrice(count));
 const label=tr(stored?'useStoredMixer':cost?'buyMixerHere':'addMixerHere',stored?.inputs||count)+costLabel(cost);
 return {label,cost,insert(){
  if(cost>state.cash)return;
  const n=1+Math.max(0,...definitions(state.items).filter(i=>i.type==='mix').map(i=>i.n));
  const mixer=stored||factory.purchase(state.next++,'mix',n,count);
  if(!stored){mixer.active=false;state.items.push(mixer);state.cash-=cost}
  wires.forEach((wire,i)=>{
   mixer.p[channels[i]]=100;
   Object.assign(wire,{to:mixer.id,port:channels[i]});
  });
  state.links.push({id:state.next++,from:mixer.id,to:m.id,port:k});
  const [w]=size(mixer);
  modal.close();place(mixer,[m.x-w/2-70,m.y+size(m)[1]*portPos(m,k)[1]/100]);
 }};
}
function inspectPort({m,k}){
 const out=outputPort(k);
 const wires=state.links.filter(l=>!kitContact(l)&&(out?l.from===m.id&&(l.source||'send')===k:l.to===m.id&&l.port===k));
 const kind=modKey(k)?'modulation':signal(m,k);
 const hint=kind==='notes'&&!out&&compatible(m,'trig0',m,k)?'triggerNotes':kind;
 const title=moduleName(m)+' · '+portLabel(m,k);
 const describe=l=>moduleName(byId(out?l.to:l.from))+' · '+portLabel(byId(out?l.to:l.from),out?l.port:l.source||'send')+receiverText(l);
 const mix=mixerOption(m,k,wires);
 const busy=!out&&occupiedInput(m,k,state.links);
 dialog(title,'<p><b>'+tr(out?'socketOutput':'socketInput')+'</b> · '+tr('socket_'+(['nextIn','transposeIn'].includes(k)?k:hint))+'</p>'+
  '<button class="primary" id="connectTo" '+(busy?'disabled':'')+'>'+tr('connectTo')+'</button>'+
  (busy?' <small>'+tr('occupied')+'</small>':'')+
  (mix?.blocked?'<p>'+tr('tooManyInputs')+'</p>':mix?'<button class="option" id="insertMixer" '+(mix.cost>state.cash?'disabled':'')+'>'+icon('SlidersVertical')+mix.label+'</button>':'')+
  wires.map((l,i)=>'<div class="portRow"><span>'+describe(l)+'</span><button class="secondary danger" data-unplug="'+i+'">'+tr('cut')+'</button></div>').join('')+
  (wires.length>1?'<button class="option danger" id="unplugAll">'+tr('cutAll')+'</button>':''));
 if(mix?.insert)$('#insertMixer').onclick=mix.insert;
 $('#connectTo').onclick=()=>{
  modal.close();const el=$('#m'+m.id+' [data-port="'+k+'"]');
  el.focus({preventScroll:true});choose(endpoint(el));
 };
 for(const btn of modal.querySelectorAll('[data-unplug]'))btn.onclick=()=>{
  disconnectCables([wires[btn.dataset.unplug]]);inspectPort({m,k});
 };
 if($('#unplugAll'))$('#unplugAll').onclick=()=>{disconnectCables(wires);inspectPort({m,k})};
}
function cabinetList(items,point){
 const rows=new Map();
 for(const m of items){
  const key=m.items?m.id:settingsKey(m)+'/'+m.type;
  if(!rows.has(key))rows.set(key,{m,count:0});
  rows.get(key).count++;
 }
 return [...rows.values()].map(({m,count})=>({
  label:(m.items?displayName(m):types[m.type].label)+(types[m.type].maxPorts?' · '+portCount(m):'')+(count>1?' ('+count+')':'')+(lockedInstrument(m)?' · '+tr('proView'):''),
  icon:types[m.type].ic,group:types[m.type].group||'rack',run:()=>{
   if(lockedInstrument(m))return studioAccess.offer('tapePro');
   clearSelection();place(m,point);
  }
 })).sort((a,b)=>a.label.localeCompare(b.label));
}
function shopShortcuts(point){
 const product=id=>{
  const priceTag=deskCost(price({type:id,inputs:inputCount(id)})),locked=lockedInstrument({type:id});
  return {icon:types[id].ic,label:types[id].label,
   note:locked?'Pro':priceTag?formatCredits(priceTag):'',disabled:!locked&&state.cash<priceTag,
   run:()=>buy(id,point)};
 };
 const open={icon:'ShoppingBag',label:tr('openShop'),run:()=>{
  group='all';query='';setTab('store',false,{preserveView:true});
 }};
 // Leave room for Back and Open shop even in the longest submenu.
 const category=(label,ic,ids)=>({label:tr(label),icon:ic,children:[...ids.map(product),null,open]});
 return [
  category('quickRhythm','Drum',['seq','drumMachine','drums','drumKit','rhythmPulse','interplay']),
  category('noteSources','Music',['generator','generatorLive','miniKeys']),
  category('soundEngines','AudioWaveform',['soundModule','osc','fm','unison','bass','audioInput']),
  category('sampling','Radio',['tapeDeck','sampler','samplePlayer']),
  category('quickEffects','Waves',['filter','echo','verb','chorus','tape','vinylBasic']),
  null,open
 ];
}
function deskActions(point){
 const items=state.items.filter(m=>!m.active),rows=cabinetList(items,point);
 const shop=shopShortcuts(point);
 if(!items.length)return [{text:tr('nothing')},null,{heading:tr('store')},...shop];
 const available=items.length<=8?rows:[...new Set(rows.map(r=>r.group))].map(group=>({
  icon:'Boxes',label:tr(group),children:rows.filter(r=>r.group===group)
 }));
 return [{heading:tr('shelf')},...available,null,{icon:'ShoppingBag',label:tr('store'),children:shop}];
}
function portActions(end){
 const {m,k}=end,out=outputPort(k);
 const wires=state.links.filter(l=>!kitContact(l)&&(out?l.from===m.id&&(l.source||'send')===k:l.to===m.id&&l.port===k));
 const mix=mixerOption(m,k,wires);
 const actions=[{heading:portLabel(m,k)},
  {icon:'Cable',label:tr('connectTo'),disabled:!out&&occupiedInput(m,k,state.links),run:()=>choose(end)},
  {icon:'CircleHelp',label:tr('portDetails'),run:()=>inspectPort(end)}];
 if(mix?.insert)actions.push({icon:'SlidersVertical',label:mix.label,disabled:mix.cost>state.cash,run:mix.insert});
 if(wires.length){
  actions.push(null);
  for(const l of wires){
   const peer=byId(out?l.to:l.from);
   actions.push({icon:'Unplug',label:tr('cut')+' · '+displayName(peer)+' · '+portLabel(peer,out?l.port:l.source||'send'),run:()=>disconnectCables([l])});
  }
  if(wires.length>1)actions.push({icon:'Unplug',label:tr('cutAll'),run:()=>disconnectCables(wires)});
 }
 return actions;
}
function cableActions(l){
 const rows=[{heading:linkTitle(l)},{icon:'SlidersHorizontal',label:tr(modKey(l.port)?'depth':'cableDetails'),run:()=>editLink(l)}];
 if(canChangeMount(l))rows.push({icon:l.dock?'Cable':'Link2',label:tr(l.dock?'asWire':'attachPart'),run:()=>applyMount(l.id,l.dock?'wire':'attach')});
 return [...rows,{icon:'Unplug',label:tr('cut'),run:()=>disconnectCables([l])}];
}
function unitActions(m){
 const list=selection.has(m.id)&&selection.size>1?visibleItems().filter(x=>selection.has(x.id)):[m];
 const actions=[],targets=list.filter(canMute),multi=list.length>1;
 const muted=targets.every(x=>x.mode==='mute');
 if(targets.length)actions.push({icon:muted?'Volume2':'VolumeX',label:tr(muted?'unmute':'mute'),run(){
  deskHistory.batch(()=>{for(const x of targets)setAudioMode(x,muted?'':'mute')});
 }});
 if(!multi&&canBypass(m))actions.push({icon:'Bypass',checked:m.mode==='bypass',label:tr('bypass'),run:()=>toggleMode(m,'bypass')});
 if(!multi)actions.push(...settingsActions(m));
 if(multi)actions.push({icon:'Boxes',label:tr('fold'),disabled:!!analysis().reason,run:fold});
 const cables=state.links.filter(l=>!kitContact(l)&&list.some(x=>x.id===l.from||x.id===l.to));
 actions.push({icon:'Unplug',label:tr('cutAll'),disabled:!cables.length,run:()=>disconnectCables(cables)});
 if(list.some(x=>x.type!=='out'))actions.push({icon:'Archive',label:tr('put'),run:()=>storeInCabinet(list)});
 return actions;
}
function showQuickBox(box,e){
 if(!box.matches(':popover-open'))box.showPopover();
 box.scrollTop=0;box.style.left='0';box.style.top='0';
 box.style.left=clamp(e.clientX,6,innerWidth-box.offsetWidth-6)+'px';
 box.style.top=clamp(e.clientY,6,innerHeight-box.offsetHeight-6)+'px';
 box.querySelector('input,button:enabled')?.focus({preventScroll:true});
}
function initQuickActions(){
 const box=document.createElement('div');
 box.id='quickActions';box.popover='manual';document.body.append(box);
 box.addEventListener('keydown',e=>{
  e.stopPropagation();
  if(!e.target.matches('input')&&['ArrowDown','ArrowUp'].includes(e.key)){
   e.preventDefault();const rows=[...box.querySelectorAll('button:enabled')];
   rows[(rows.indexOf(document.activeElement)+(e.key==='ArrowDown'?1:-1)+rows.length)%rows.length]?.focus();
  }
 });
 // Keep touch gestures on musical controls, including the drum detail gesture.
 let hold,consumeTap=false;
 document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&box.matches(':popover-open')){
   e.preventDefault();e.stopPropagation();box.hidePopover();
  }
 },true);
 function cancelHold(){clearTimeout(hold?.timer);hold=null}
 document.addEventListener('pointerdown',e=>{
  cancelHold();consumeTap=false;
  if(box.matches(':popover-open')&&!box.contains(e.target))box.hidePopover();
  if(e.pointerType!=='touch'||!e.isPrimary||inside()||window.workshop||!$field.contains(e.target))return;
  const target=e.target;
  if(!target.closest('.jack,[data-link],.seqTabs [data-loop]')&&target.closest('button,input,textarea,select,a,.lawPlot,.piano,.ahDisplay .contourShape,.grabPanel,[data-key],[role=slider],[contenteditable]'))return;
  const {clientX,clientY,pointerId}=e;
  hold={clientX,clientY,timer:setTimeout(()=>{
   cancelHold();
   if(!target.isConnected||modal.open||drag?.kind==='pinch'||drag?.moved)return;
   if(drag?.id===pointerId){
    if(drag.kind==='box')$('#marquee').hidden=true;
    pointers.delete(pointerId);drag=null;
   }
   consumeTap=true;
   openAt({target,clientX,clientY});
  },440)};
 },true);
 document.addEventListener('pointermove',e=>{
  if(hold&&Math.hypot(e.clientX-hold.clientX,e.clientY-hold.clientY)>=4)cancelHold();
 },true);
 for(const type of ['pointerup','pointercancel','visibilitychange'])document.addEventListener(type,cancelHold,true);
 document.addEventListener('click',e=>{
  if(!consumeTap||!e.detail||!$field.contains(e.target))return;
  consumeTap=false;e.preventDefault();e.stopImmediatePropagation();
 },true);
 $field.addEventListener('contextmenu',e=>{
  if(inside()||window.workshop||e.defaultPrevented||e.target.closest('input,textarea,select'))return;
  e.preventDefault();
  if(hold||consumeTap||e.pointerType==='touch')return;
  openAt(e);
 });
 // Safari can dispatch contextmenu before pointerup. Only a new outside
 // press, Escape or an action dismisses the menu, regardless of input type.
 function openAt(e){
  choose(null);
  const el=e.target.closest('.unit');
  const jack=e.target.closest('.jack'),wire=e.target.closest('[data-link]');
  function show(rows,back,parentLabel){
   box.replaceChildren();
   const current=back?[{icon:'Back',label:parentLabel,back:true,run:back},null,...rows]:rows;
   for(const action of current){
    if(!action){box.append(document.createElement('hr'));continue}
    if(action.heading||action.text){
     const label=document.createElement(action.heading?'strong':'p');
     label.textContent=action.heading||action.text;box.append(label);continue;
    }
    const button=document.createElement('button');
    button.innerHTML=icon(action.icon||'Boxes');
    const label=document.createElement('span');label.textContent=action.label;button.append(label);
    if(action.checked!==undefined){
     button.setAttribute('aria-pressed',String(action.checked));
     if(action.checked)button.insertAdjacentHTML('beforeend',icon('Check'));
    }
    if(action.note){const note=document.createElement('small');note.textContent=action.note;button.append(note)}
    if(action.children)button.insertAdjacentHTML('beforeend',icon('Forward'));
    button.disabled=!!action.disabled;
    button.onclick=()=>{
     if(action.children)return show(action.children,()=>show(rows,back,parentLabel),action.label);
     if(!action.back)box.hidePopover();
     action.run();
    };
    button.onkeydown=ev=>{
     if(ev.key==='ArrowRight'&&action.children){ev.preventDefault();button.click()}
     if(ev.key==='ArrowLeft'&&back){ev.preventDefault();back()}
    };
    box.append(button);
   }
   showQuickBox(box,e);
  }
  const tab=e.target.closest('.seqTabs [data-loop]');
  if(tab)return show(loopOptions(modOf(tab),+tab.dataset.loop));
  const tile=e.target.closest('[data-frag]');
  show(tile?fragmentActions(+tile.dataset.frag):jack?portActions(endpoint(jack)):wire?cableActions(state.links.find(l=>l.id===+wire.dataset.link)):
   el?unitActions(byId(el.dataset.id)):deskActions(canvasPoint(e)));
 }
}
