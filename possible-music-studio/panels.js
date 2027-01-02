'use strict';
// A direct binding is an ordered, single-target control. Parameter values
// always live on the original node. Never use a translated label as an ID.
function directControl(moduleId,parameter){
 return {id:'c'+moduleId+'_'+parameter,kind:'direct',targets:[{moduleId,parameter}]};
}
function optionsFor(m){
 if(m.type==='rack')return (m.controls||[]).map(c=>directControl(c.targets[0].moduleId,c.targets[0].parameter));
 if(m.type==='generator')return ['recipe','generate','autoLoop'].map(k=>directControl(m.id,k));
 return Object.keys(m.p).map(k=>directControl(m.id,k));
}
function restoreControls(rack,raw){
 if(!Array.isArray(raw))return [];
 const valid=new Map(rack.items.flatMap(optionsFor).map(c=>[c.id,c]));
 const controls=[];
 for(const entry of raw){
  const c=valid.get(entry?.id),t=entry?.targets?.[0];
  if(!c||entry.kind!=='direct'||entry.targets.length!==1||
    t?.moduleId!==c.targets[0].moduleId||t.parameter!==c.targets[0].parameter)continue;
  valid.delete(c.id);
  if(typeof entry.label==='string')c.label=entry.label.trim().slice(0,40);
  controls.push(c);
 }
 return controls;
}
function parameterName(k){
 return spec[k]?.[0]||tr(k==='shape'?'wave':k==='pattern'?'sequence':k);
}
function faceControl(r,c){
 const {moduleId,parameter:k}=c.targets[0];
 const m=leaves(r.items).find(item=>item.id===moduleId);
 const title=escapeName(controlName(r.items,c));
 const source=moduleName(m);
 const label='<div class="bindingLabel"><b>'+title+'</b><small>'+source+'</small></div>';
 let field;
 if(m.type==='generator')field=editButton(k==='autoLoop'?'auto':k,k==='recipe'?icon('SlidersHorizontal'):k==='autoLoop'?'↻':icon('Orbit'),tr(k),k==='autoLoop'?'aria-pressed="'+m.music.auto+'"':'');
 else if(soundOptions(k))field=soundSelect(m,k);
 else if(k==="timbre"||k==="repeatText")field=speechChoice(m,k);
 else if(k==="shiftReference")field=referenceSelect(m);
 else if(isChoice(k))field='<select data-set="'+k+'"  aria-label="'+title+'">'+selectorChoices(m).map(v=>'<option '+(v===m.p[k]?'selected':'')+'>'+v+'</option>').join('')+'</select>';
 else if(spec[k])field=knob(m,k,false,title);
 else if(k==='shape')field=waveButtons(m.p);
 else if(k==='pattern')field=stepButtons(m.p);
 else field=pick(m,k,k==='time'?[.1,.2,.5,1,2,5,10,20]:m.type==='scope'?[.25,.5,1,1.5,2,4,8]:[.25,.5,1,2,4,8]);
 return '<div class="binding" role="group" data-source="'+moduleId+'" data-control="'+c.id+
  '" aria-label="'+title+' · '+source+'" title="'+title+' · '+source+'">'+label+field+'</div>';
}
function panelButton(m){
 return m.type==='rack'?'<button class="option" data-panel="'+m.id+'">'+icon('SlidersHorizontal')+tr('editPanel')+'</button>':'';
}
function editPanel(m){
 panelDialog(m.items,m.alias||'',m.controls||[],(name,controls)=>{
  if(name)m.alias=name;else delete m.alias;
  m.controls=controls;sound.sync();refresh();fit();save();
 },m);
}
function panelDialog(items,alias,initialControls,apply,editing=null,required=[]){
 const locked=new Set(required);
 if(editing){
  for(const l of patch().links)if(l.to===editing.id)locked.add(l.port);
  for(const c of inside()?.controls||[])locked.add(c.id);
 }
 const options=items.map(m=>[m,optionsFor(m)]).filter(([,opts])=>opts.length);
 const draft=new Map(initialControls.map(c=>[c.id,structuredClone(c)]));
 for(const [,opts] of options)for(const c of opts)if(locked.has(c.id)&&!draft.has(c.id))draft.set(c.id,c);
 const choices=options.map(([m,opts])=>'<details open><summary>'+moduleName(m)+'</summary>'+
  opts.map(c=>'<label class="bindingChoice"><input type="checkbox" value="'+c.id+'" '+
   (draft.has(c.id)?'checked ':'')+(locked.has(c.id)?'disabled':'')+'>'+
   escapeName(controlName(items,c))+(m.type==='rack'?' · '+moduleName(leaves(m.items).find(x=>x.id===c.targets[0].moduleId)):'')+
   (locked.has(c.id)?'<small>'+tr('inUse')+'</small>':'')+'</label>').join('')+'</details>').join('');
 dialog(tr(editing?'editPanel':'createRack'),'<form id="panelForm"><label for="rackName">'+tr('rackName')+'</label>'+
  '<input type="text" maxlength="60" autocomplete="off" id="rackName" placeholder="'+tr('rack')+'">'+
  '<div class="panelTabs"><button type="button" aria-pressed="true" id="selectBindings">'+tr('panelControls')+'</button>'+
  '<button type="button" aria-pressed="false" id="orderBindings">'+tr('panelOrder')+' <span id="panelCount"></span></button></div>'+
  '<div id="panelChoices">'+choices+'</div><div id="panelOrder" hidden></div>'+
  '<div class="actions"><button type="button" class="secondary" data-close>'+tr('cancel')+'</button>'+
  '<button class="primary" type="submit">'+tr(editing?'apply':'fold')+'</button></div></form>');
 $('#rackName').value=alias;
 const pool=new Map(options.flatMap(([,opts])=>opts).map(c=>[c.id,c]));
 const order=$('#panelOrder'),choicesBox=$('#panelChoices');
 const selectTab=$('#selectBindings'),orderTab=$('#orderBindings');
 function showOrder(on){
  choicesBox.hidden=on;order.hidden=!on;
  selectTab.setAttribute('aria-pressed',!on);orderTab.setAttribute('aria-pressed',on);
 }
 selectTab.onclick=()=>showOrder(false);
 orderTab.onclick=()=>showOrder(true);
 function redraw(){
  $('#panelCount').textContent=draft.size;
  orderTab.disabled=!draft.size;
  order.innerHTML='<p>'+tr('nameHint')+'</p>'+[...draft.values()].map((c,i)=>{
   const {moduleId,parameter}=c.targets[0];
   const origin=moduleName(leaves(items).find(m=>m.id===moduleId));
   const label=escapeName(controlName(items,directControl(moduleId,parameter)));
   return '<div class="orderRow" data-bind="'+c.id+'"><span class="grabPanel" aria-hidden="true">⠿</span>'+
    '<label><small>'+origin+' · '+label+'</small><input type="text" autocomplete="off" maxlength="40" placeholder="'+label+'" value="'+escapeName(c.label||'')+'"></label>'+
    '<button type="button" data-shift="-1" aria-label="'+tr('moveUp')+'" '+(i===0?'disabled':'')+'>↑</button>'+
    '<button type="button" data-shift="1" aria-label="'+tr('moveDown')+'" '+(i===draft.size-1?'disabled':'')+'>↓</button></div>';
  }).join('');
 }
 order.oninput=e=>{
  const c=draft.get(e.target.closest('.orderRow').dataset.bind);
  c.label=e.target.value;
 };
 function moveRow(row,to){
  const entries=[...draft.entries()],from=entries.findIndex(([id])=>id===row.dataset.bind);
  if(to<0||to>=entries.length||from===to)return;
  entries.splice(to,0,entries.splice(from,1)[0]);
  draft.clear();for(const [id,c] of entries)draft.set(id,c);
  redraw();
  order.querySelector('[data-bind="'+row.dataset.bind+'"]').scrollIntoView({block:'nearest'});
 }
 order.onclick=e=>{
  const b=e.target.closest('[data-shift]');if(!b)return;
  const row=b.closest('.orderRow');
  moveRow(row,[...draft.keys()].indexOf(row.dataset.bind)+Number(b.dataset.shift));
  order.querySelector('[data-bind="'+row.dataset.bind+'"] [data-shift="'+b.dataset.shift+'"]:enabled')?.focus();
 };
 let dragged;
 order.onpointerdown=e=>{
  if(!e.target.closest('.grabPanel')||e.button!==0)return;
  dragged=e.target.closest('.orderRow');order.setPointerCapture(e.pointerId);
  dragged.classList.add('lifting');
 };
 order.onpointermove=e=>{
  if(!dragged)return;
  const box=order.getBoundingClientRect();
  if(e.clientY<box.top+25)order.scrollTop-=14;
  if(e.clientY>box.bottom-25)order.scrollTop+=14;
  const before=[...order.querySelectorAll('.orderRow')].find(row=>{
   const r=row.getBoundingClientRect();return row!==dragged&&e.clientY<r.top+r.height/2;
  });
  order.insertBefore(dragged,before||null);
 };
 order.onpointerup=()=>{
  if(!dragged)return;
  dragged.classList.remove('lifting');
  moveRow(dragged,[...order.querySelectorAll('.orderRow')].indexOf(dragged));
  dragged=null;
 };
 order.onpointercancel=()=>{dragged=null;redraw()};
 if(editing&&draft.size)showOrder(true);
 $('#panelChoices').onchange=e=>{
  const id=e.target.value;
  if(e.target.checked)draft.set(id,pool.get(id));else{pool.set(id,draft.get(id));draft.delete(id)}
  redraw();
 };
 redraw();
 $('#panelForm').onsubmit=e=>{
  e.preventDefault();
  const name=$('#rackName').value.trim();
  for(const c of draft.values()){
   if(c.label?.trim())c.label=c.label.trim();else delete c.label;
  }
  modal.close();apply(name,[...draft.values()]);
 };
}

// A forwarded control retains its leaf ID across every panel boundary.
function childBinding(items,id){
 for(const child of items){
  const control=child.controls?.find(c=>c.id===id);
  if(control)return {child,control};
 }
}
function controlName(items,c){
 if(c.label)return c.label;
 const nested=childBinding(items,c.id);
 return nested?controlName(nested.child.items,nested.control):parameterName(c.targets[0].parameter);
}
function modKey(port){
 const key=/^c\d+_([a-z]+)$/.exec(port)?.[1]||port;
 return Object.hasOwn(modulation,key)?key:null;
}
function hasModJack(m,c){
 const {moduleId,parameter}=c.targets[0];
 const leaf=leaves(m.items).find(x=>x.id===moduleId);
 return modKey(parameter)&&leaf&&Object.hasOwn(portMap(leaf),parameter);
}
function portLabel(m,k){
 if(m.type==='mixPro')return ({send:'Main',send1:'FX 1 Send',send2:'FX 2 Send',returnA:'FX 1 Return',returnB:'FX 2 Return'})[k]||escapeName(m.strips?.[k]?.name||k.toUpperCase());
 const kind=signal(m,k);
 if(k==='transposeIn')return 'TRANSPOSE';
 if(k==='nextIn')return 'NEXT';
 if(/^send[1-8]$/.test(k))return tr('outputLabel')+' '+k.slice(-1);
 if(types[startLeaf(m).type].outputSelector&&k.endsWith('1'))return tr('in');
 if(/^(audio|notes|phrases)[1-8]$/.test(k))return tr('in')+' '+k.slice(-1);
 if(/^hit[0-7]$/.test(k))return tr('trigger')+' '+(+k.slice(3)+1);
 if(kind!=='audio')return tr(kind)+(kind==='trigger'&&/^trig[0-9]+$/.test(k)?' '+(+k.slice(4)+1):'');
 const c=m.controls?.find(c=>c.id===k);
 if(!c)return labels[k];
 const leaf=leaves(m.items).find(x=>x.id===c.targets[0].moduleId);
 return escapeName(controlName(m.items,c))+' · '+moduleName(leaf);
}
function forwardedPort(edge){
 return Object.hasOwn(modulation,edge.port)?directControl(edge.to,edge.port).id:edge.port;
}
function releasePort(r,edge){
 const c=r.controls?.find(c=>c.id===edge.port);
 if(!c){edge.to=firstOf(r).id;return}
 const nested=childBinding(r.items,c.id);
 if(nested)edge.to=nested.child.id;
 else {edge.to=c.targets[0].moduleId;edge.port=c.targets[0].parameter}
}
// Pre-panel racks inherited the first module's modulation jacks. Promote only
// the ones actually wired in a saved patch, recursively, before validating it.
function migratePort(m,k){
 if(m?.type!=='rack'||!Object.hasOwn(modulation,k))return k;
 const child=firstOf(m);
 const key=migratePort(child,k);
 if(!Object.hasOwn(portMap(child),key))return k;
 const control=child.type==='rack'?child.controls.find(c=>c.id===key):directControl(child.id,k);
 if(!m.controls.some(c=>c.id===control.id))m.controls.push(directControl(control.targets[0].moduleId,k));
 return control.id;
}
