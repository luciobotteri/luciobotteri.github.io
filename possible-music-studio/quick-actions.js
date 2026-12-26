'use strict';
function disconnectCables(links){
 if(!links.length||inside())return;
 state.links=state.links.filter(l=>!links.includes(l));
 for(const l of links)if(l.dock)releasePart(byId(l.to),byId(l.from));
 sound.sync();refresh();save();
}
function inspectPort({m,k}){
 const out=outputPort(k);
 const wires=state.links.filter(l=>out?l.from===m.id&&(l.source||'send')===k:l.to===m.id&&l.port===k);
 const kind=modKey(k)?'modulation':signal(m,k);
 const hint=kind==='notes'&&!out&&compatible(m,'trig0',m,k)?'triggerNotes':kind;
 const title=moduleName(m)+' · '+portLabel(m,k);
 const describe=l=>moduleName(byId(out?l.to:l.from))+' · '+portLabel(byId(out?l.to:l.from),out?l.port:l.source||'send');
 const busy=!out&&occupiedInput(m,k,state.links);
 dialog(title,'<p><b>'+tr(out?'socketOutput':'socketInput')+'</b> · '+tr('socket_'+hint)+'</p>'+
  '<button class="primary" id="connectTo" '+(busy?'disabled':'')+'>'+tr('connectTo')+'</button>'+
  (busy?' <small>'+tr('occupied')+'</small>':'')+
  wires.map((l,i)=>'<div class="portRow"><span>'+describe(l)+'</span><button class="secondary danger" data-unplug="'+i+'">'+tr('cut')+'</button></div>').join('')+
  (wires.length>1?'<button class="option danger" id="unplugAll">'+tr('cutAll')+'</button>':''));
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
  label:(m.items?displayName(m):types[m.type].label)+(m.type==='mix'?' · '+(m.inputs||2):'')+(count>1?' ('+count+')':'')+(lockedInstrument(m)?' · '+tr('proView'):''),
  group:types[m.type].group||'rack',run:()=>{
   if(lockedInstrument(m))return studioAccess.offer('tapePro');
   clearSelection();place(m,point);
  }
 })).sort((a,b)=>a.label.localeCompare(b.label));
}
function deskActions(point){
 const items=state.items.filter(m=>!m.active),rows=cabinetList(items,point);
 const children=items.length<=8?rows:[...new Set(rows.map(r=>r.group))].map(group=>({
  label:tr(group),children:rows.filter(r=>r.group===group)
 }));
 return [{label:tr('quickAdd'),disabled:!items.length,children}];
}
function unitActions(m){
 const list=selection.has(m.id)&&selection.size>1?visibleItems().filter(x=>selection.has(x.id)):[m];
 const actions=[],targets=list.filter(canMute),multi=list.length>1;
 const muted=targets.every(x=>x.mode==='mute');
 if(targets.length)actions.push({label:tr(muted?'unmute':'mute'),run(){
  deskHistory.batch(()=>{for(const x of targets)setAudioMode(x,muted?'':'mute')});
 }});
 if(!multi&&canBypass(m))actions.push({label:(m.mode==='bypass'?'✓ ':'')+tr('bypass'),run:()=>toggleMode(m,'bypass')});
 if(!multi)actions.push(...settingsActions(m));
 if(multi)actions.push({label:tr('fold'),disabled:!!analysis().reason,run:fold});
 const cables=state.links.filter(l=>list.some(x=>x.id===l.from||x.id===l.to));
 actions.push({label:tr('cutAll'),disabled:!cables.length,run:()=>disconnectCables(cables)});
 actions.push({label:tr('put'),run:()=>storeInCabinet(list)});
 return actions;
}
function initQuickActions(){
 const box=document.createElement('div');
 box.id='quickActions';box.popover='auto';document.body.append(box);
 box.addEventListener('keydown',e=>{
  e.stopPropagation();
  if(e.key==='Escape'){e.preventDefault();box.hidePopover()}
  if(['ArrowDown','ArrowUp'].includes(e.key)){
   e.preventDefault();const rows=[...box.querySelectorAll('button:enabled')];
   rows[(rows.indexOf(document.activeElement)+(e.key==='ArrowDown'?1:-1)+rows.length)%rows.length]?.focus();
  }
 });
 $field.addEventListener('contextmenu',e=>{
  if(inside()||window.workshop||e.defaultPrevented||e.target.closest('input,textarea,select,.jack,[data-link]'))return;
  e.preventDefault();choose(null);
  const el=e.target.closest('.unit');
  function show(rows,back){
   box.replaceChildren();
   if(back)rows=[{label:'‹ '+tr('quickAdd'),run:back},...rows];
   for(const action of rows){
    const button=document.createElement('button');
    button.textContent=action.label+(action.children?'   ›':'');button.disabled=!!action.disabled;
    button.onclick=()=>{
     if(action.children)show(action.children,()=>show(rows.slice(back?1:0),back));
     else{box.hidePopover();action.run()}
    };
    box.append(button);
   }
   box.showPopover();
   box.style.left=clamp(e.clientX,6,innerWidth-box.offsetWidth-6)+'px';
   box.style.top=clamp(e.clientY,6,innerHeight-box.offsetHeight-6)+'px';
   box.querySelector('button:enabled')?.focus({preventScroll:true});
  }
  show(el?unitActions(byId(el.dataset.id)):deskActions(canvasPoint(e)));
 });
}
