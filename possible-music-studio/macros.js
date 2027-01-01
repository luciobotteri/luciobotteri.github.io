'use strict';
// Stable addresses point to original instruments, independent of panel order.
function macroTargets(r,c){
 const units=new Map(leaves(r.items).map(m=>[m.id,m]));
 return c.targets.map(t=>({...t,m:units.get(t.id)}));
}
function macroParams(r){
 return leaves(r.items).flatMap(m=>Object.keys(m.p).filter(k=>spec[k]&&!deskAction(m,k)?.choices&&k!=='pattern').map(k=>({m,id:m.id,k})));
}
function macroRule(c){
 const common={caption:c.label,timed:true,gesture:true};
 if(c.kind==='dial')return {...common,min:0,max:100,integer:true,unit:'%'};
 if(c.kind==='button')return {...common,choices:[true],command:true};
 return {...common,choices:c.kind==='toggle'?[false,true]:c.choices};
}
function readMacros(r,raw){
 if(!Array.isArray(raw))throw Error('macros');
 const ids=new Set(),owned=new Set(),params=new Set(macroParams(r).map(t=>t.id+':'+t.k));
 return raw.map(c=>{
  if(typeof c.id!=='string'||!/^macro[0-9]+$/.test(c.id)||ids.has(c.id)||typeof c.label!=='string'||!['dial','selector','button','toggle'].includes(c.kind)||!Array.isArray(c.targets)||!c.targets.length)throw Error('macro');
  ids.add(c.id);
  const a={id:c.id,label:c.label.slice(0,40),kind:c.kind,value:c.value,ends:[0,1].map(i=>String(c.ends?.[i]||'AB'[i]).slice(0,16))};
  const seen=new Set();
  a.targets=macroTargets(r,c).map(({m,id,k,lo,hi,v})=>{
   const rule=m&&deskAction(m,k),key=id+':'+k;
   if(typeof k!=='string'||!rule?.timed||rule.snapshot||seen.has(key))throw Error('macro target');
   seen.add(key);
   if(a.kind==='button'){
    if(!validAction(rule,v)||!['number','string','boolean'].includes(typeof v))throw Error('macro action');
    return {id,k,v};
   }
   if(a.kind==='toggle'){
    if(!rule.choices?.includes(true)||!rule.choices.includes(false))throw Error('macro switch');
    return {id,k};
   }
   if(owned.has(key))throw Error('shared macro target');
   owned.add(key);
   if(a.kind==='selector'){
    if(!rule.choices||rule.choices.length<2||a.choices&&(a.key!==k||JSON.stringify(rule.choices)!==JSON.stringify(a.choices)))throw Error('selector');
    a.choices=rule.choices.slice();a.key=k;return {id,k};
   }
   if(!params.has(key)||!validAction(rule,lo)||!validAction(rule,hi))throw Error('macro bounds');
   return {id,k,lo,hi};
  });
  if(!validAction(macroRule(a),a.value))throw Error('macro position');
  return a;
 });
}
function macroOutput(c,t,x){
 if(c.kind==='button')return t.v;
 if(c.kind!=='dial')return x;
 if(x===0||x===100)return x?t.hi:t.lo;
 return fromRatio(t.k,ratio(t.k,t.lo)+(ratio(t.k,t.hi)-ratio(t.k,t.lo))*x/100);
}
function setMacro(r,c,x,robot){
 const targets=macroTargets(r,c);
 if(targets.some(t=>!t.m||lockedInstrument(t.m)||!validAction(deskAction(t.m,t.k),macroOutput(c,t,x))))return false;
 c.value=x;
 for(const t of targets){
  const v=macroOutput(c,t,x);
  performAction(t.m,t.k,v,robot);
  if(robot)deskHistory.follow(t.m,t.k,v);
 }
 paintMacros(r);return true;
}
const macroKey=t=>t.id+':'+t.k;
const macroChanged=(r,c)=>c.kind!=='button'&&macroTargets(r,c).some(t=>actionValue(t.m,t.k)!==macroOutput(c,t,c.value));
function macroFace(r){
 return (r.macros||[]).map(c=>{
  const label=escapeName(c.label),key=c.id,attr=' data-mac="'+key+'" aria-label="'+label+'"';
  const point=i=>'<button data-macro-capture="'+key+'" data-end="'+i+'" title="'+escapeName(c.ends[i])+'">'+'AB'[i]+'</button>';
  const control=c.kind==='dial'?point(0)+'<label class="remoteRange remoteDial" style="--accent:var(--tone);--angle:'+c.value*2.8+'deg"><input type="range" min="0" max="100" value="'+c.value+'"'+attr+'></label>'+point(1):
   c.kind==='selector'?'<select'+attr+'>'+c.choices.map((v,i)=>'<option value="'+i+'" '+(v===c.value?'selected':'')+'>'+escapeName(String(momentsPanel.choiceLabel(c.key,v)))+'</option>').join('')+'</select>':
   '<button class="secondary"'+attr+(c.kind==='toggle'?' aria-pressed="'+c.value+'"':'')+'>'+label+'</button>';
  return '<div class="binding macroRow" data-mrow="'+key+'"><div class="bindingLabel"><b>'+label+'</b><small></small></div>'+control+'<button data-reapply="'+key+'" title="'+tr('macroAgain')+'">↺</button><button data-medit="'+key+'" aria-label="'+tr('edit')+'">'+icon('SlidersHorizontal')+'</button></div>'
 }).join('')
}
function paintMacros(r){
 for(const c of r.macros||[]){
  const row=document.querySelector('#m'+r.id+' [data-mrow="'+c.id+'"]');if(!row)continue;
  const control=row.querySelector('[data-mac]'),changed=macroChanged(r,c);
  row.querySelector('small').textContent=changed?tr(c.kind==='selector'?'macroMixed':'macroChanged'):c.kind==='dial'?c.value+'%':String(c.targets.length);
  row.querySelector('[data-reapply]').hidden=!changed;
  if(c.kind==='dial'){
   control.value=c.value;control.parentElement.style.setProperty('--angle',c.value*2.8+'deg');
  }else if(c.kind==='selector')control.selectedIndex=changed?-1:c.choices.indexOf(c.value);
  else if(c.kind==='toggle')control.setAttribute('aria-pressed',String(c.value));
 }
}
function commitMacro(r,c,apply=true){
 const list=(r.macros||[]).slice(),i=list.findIndex(a=>a.id===c.id);
 if(i<0)list.push(c);else list[i]=c;
 r.macros=readMacros(r,list);
 if(apply)setMacro(r,r.macros.find(a=>a.id===c.id),c.value,false);
 refresh();save();
}
function newMacro(r,kind){
 return {kind,id:'macro'+crypto.getRandomValues(new Uint32Array(2)).join(''),label:tr('macro'+kind),value:kind==='button'?true:kind==='toggle'?false:0,ends:['A','B'],targets:[]};
}
function removeMacro(r,c){
 if(state.automation?.some(b=>b.actions.some(a=>a.instrumentId===r.id&&a.parameter===c.id)))return notice(tr('inUse'));
 r.macros=r.macros.filter(x=>x.id!==c.id);modal.close();refresh();save()
}
let macroDraft=null;
function beginCapture(r,c,i=0){
 const draft=structuredClone(r),params=macroParams(draft),other=new Set((r.macros||[]).filter(a=>a.id!==c.id&&a.kind==='dial').flatMap(a=>a.targets.map(macroKey)));
 const values=()=>Object.fromEntries(params.filter(t=>!other.has(macroKey(t))&&!lockedInstrument(t.m)).map(t=>[macroKey(t),t.m.p[t.k]]));
 const original=values(),ends=[{...original},{...original}];
 for(const t of c.targets){ends[0][macroKey(t)]=t.lo;ends[1][macroKey(t)]=t.hi}
 function audition(data){
  for(const t of params){
   const v=data[macroKey(t)];
   if(v!==undefined&&v!==t.m.p[t.k])performAction(t.m,t.k,v,true);
  }
 }
 if(!Object.keys(original).length){modal.close();return notice(tr('macroNoDiff'))}
 const session={draft,r,c,ends,values,original,audition,i,params,first:!c.targets.length};
 modal.close();momentsPanel.cancel();macroDraft=session;
 enterRack(draft);audition(ends[i]);selectionUI();
}
function captureBar(bar,d){
 for(const x of all('#rack [data-key],#rack [data-edit]')){
  const m=modOf(x),k=x.dataset.key||x.dataset.edit;
  if(!m||!Object.hasOwn(d.original,m.id+':'+k)){
   x.setAttribute('aria-disabled','true');if(x.tagName==='BUTTON')x.disabled=true;
  }
 }
 const dot=i=>'<button data-take-end="'+i+'" class="'+(i===d.i?'primary':'secondary')+'">'+(i===d.i?'● ':'')+'AB'[i]+'</button>';
 bar.innerHTML='<button data-abort>'+tr('cancel')+'</button>'+dot(0)+'<b>'+tr('macroCapture')+' '+('AB'[d.i])+'</b>'+dot(1);
 bar.querySelector('[data-abort]').onclick=leaveRack;
 for(const b of bar.querySelectorAll('[data-take-end]'))b.onclick=()=>{
  const i=+b.dataset.takeEnd;
  if(i!==d.i){if(d.first)return;d.i=i;d.audition(d.ends[i]);selectionUI();return}
  d.ends[i]=d.values();
  if(d.first){d.first=false;d.i=1;d.ends[1]={...d.ends[0]};selectionUI();return}
  d.c.targets=d.params.filter(t=>d.ends[0][macroKey(t)]!==d.ends[1][macroKey(t)]).map(t=>({id:t.id,k:t.k,lo:d.ends[0][macroKey(t)],hi:d.ends[1][macroKey(t)]}));
  if(!d.c.targets.length){notice(tr('macroNoDiff'));return}
  d.c.value=100*i;leaveRack();editDial(d.r,d.c,true);
 };
}
function editDial(r,c,captured=false){
 const fresh=!r.macros?.some(x=>x.id===c.id);
 if(!c.targets.length)return beginCapture(r,c);
 const original=macroTargets(r,c).map(t=>({...t,v:t.m.p[t.k]}));
 const row=(t,i)=>{
  const [,min,max]=spec[t.k];
  return '<div class="macroLimits"><label><input type="checkbox" checked>'+moduleName(t.m)+' · '+escapeName(parameterName(t.k))+'</label>'+['lo','hi'].map(k=>'<input type="number" step="'+(integerParam(t.k)?1:'any')+'" min="'+min+'" max="'+max+'" value="'+t[k]+'" required>').join('')+'</div>'
 };
 dialog(tr('macrodial'),'<form id="macroEditor"><input id="macroName" maxlength="40" required value="'+escapeName(c.label)+'"><div class="macroLimits"><b>'+tr('macroInclude')+'</b>'+c.ends.map((v,i)=>'<input data-endname="'+i+'" maxlength="16" value="'+escapeName(v)+'">').join('')+'</div>'+original.map(row).join('')+'<div class="macroListen"><button type="button" data-listen="0">A</button><input id="macroPosition" type="range" min="0" max="100" value="'+c.value+'"><button type="button" data-listen="100">B</button></div><div class="actions">'+(!fresh?'<button type="button" id="removeMacro">'+tr('autoDelete')+'</button>':'')+'<button type="button" data-close>'+tr('cancel')+'</button><button class="primary">'+tr('done')+'</button></div></form>');
 const form=$('#macroEditor'),slider=$('#macroPosition');
 let previewed=false,closed=false;
 function read(){
  c.label=$('#macroName').value.trim()||tr('macrodial');c.value=+slider.value;
  c.ends=all('[data-endname]').map(x=>x.value);
  c.targets=all('#macroEditor .macroLimits').slice(1).flatMap((el,i)=>{
   const [use,a,b]=el.querySelectorAll('input'),{id,k}=original[i];
   return use.checked?[{id,k,lo:+a.value,hi:+b.value}]:[];
  });
 }
 function preview(){
  if(!form.checkValidity())return;
  read();previewed=true;
  for(const t of original){
   const target=c.targets.find(x=>macroKey(x)===macroKey(t));
   const v=target?macroOutput(c,target,c.value):t.v;
   sound.update(t.m.id,t.k,v);
  }
 }
 function restore(){
  if(closed)return;closed=true;modal.removeEventListener('close',restore);
  if(previewed)for(const t of original)sound.update(t.m.id,t.k,t.m.p[t.k]);
 }
 modal.addEventListener('close',restore);
 form.oninput=e=>{if(e.target.type!=='text')preview()};
 for(const b of form.querySelectorAll('[data-listen]'))b.onclick=()=>{slider.value=b.dataset.listen;preview()};
 if(!fresh)$('#removeMacro').onclick=()=>{restore();removeMacro(r,c)};
 form.onsubmit=e=>{e.preventDefault();read();if(!c.targets.length)return notice(tr('macroNoDiff'));restore();modal.close();commitMacro(r,c,fresh||captured||previewed||JSON.stringify(original.map(({id,k,lo,hi})=>({id,k,lo,hi})))!==JSON.stringify(c.targets))};
}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-addmacro],[data-medit],[data-macro-capture],[data-reapply],button[data-mac]');if(!b)return;
 const r=modOf(b),d=b.dataset;
 if(d.addmacro){
  dialog(tr('macroControl'),'<button class="option" id="macDirect">'+tr('macroDirect')+'</button>'+['dial','selector','button','toggle'].map(k=>'<button class="option" data-create-macro="'+k+'">'+tr('macro'+k)+'</button>').join(''));
  $('#macDirect').onclick=()=>editPanel(r);
  for(const btn of all('[data-create-macro]'))btn.onclick=()=>open(newMacro(r,btn.dataset.createMacro));
  return;
 }
 const c=r.macros.find(x=>x.id===(d.medit||d.macroCapture||d.reapply||d.mac));if(!c)return;
 if(d.macroCapture)return beginCapture(r,structuredClone(c),+d.end);
 if(d.medit)return open(structuredClone(c));
 musicalControl(r,c.id,d.reapply?c.value:c.kind==='toggle'?!c.value:true);
 function open(c){if(c.kind==='dial')editDial(r,c);else editDiscrete(r,c)}
});
document.addEventListener('input',e=>{
 if(!e.target.matches('input[data-mac]'))return;
 const r=modOf(e.target),k=e.target.dataset.mac;
 if(momentsPanel.canTake(r,k))performAction(r,k,+e.target.value)
});
document.addEventListener('change',e=>{
 if(!e.target.matches('[data-mac]'))return;
 const r=modOf(e.target),k=e.target.dataset.mac,c=r.macros.find(x=>x.id===k);
 if(c.kind==='selector')musicalControl(r,k,c.choices[+e.target.value]);
 else if(!momentsPanel.take(r,k))save()
});
function editDiscrete(r,c){
 const fresh=!r.macros?.some(x=>x.id===c.id),button=c.kind==='button',toggle=c.kind==='toggle';
 const owned=new Set((r.macros||[]).filter(x=>x.kind==='selector'&&x.id!==c.id).flatMap(x=>x.targets.map(macroKey)));
 const options=leaves(r.items).filter(m=>!lockedInstrument(m)).flatMap(m=>actionCatalog(m).map(({key:k,label})=>({id:m.id,k,label,m,rule:deskAction(m,k)}))).filter(t=>{
  const a=t.rule.choices;
  if(t.rule.snapshot)return false;
  if(button)return !!a||Number.isFinite(t.rule.min);
  if(toggle)return a?.includes(true)&&a.includes(false);
  return a?.length>=2&&!owned.has(macroKey(t))&&(!c.targets.length||c.targets[0].k===t.k&&JSON.stringify(a)===JSON.stringify(deskAction(leaves(r.items).find(m=>m.id===c.targets[0].id),t.k).choices));
 });
 const caption=t=>moduleName(t.m)+' · '+escapeName(String(t.label));
 const available=options.filter(t=>!c.targets.some(x=>macroKey(x)===macroKey(t)));
 const rows=c.targets.map((t,i)=>{
  const o=options.find(x=>macroKey(x)===macroKey(t));if(!o)return '';
  const domain=o.rule;
  const control=!button||domain.command?'':domain.choices?'<select data-mval="'+i+'">'+domain.choices.map((v,j)=>'<option value="'+j+'" '+(v===t.v?'selected':'')+'>'+escapeName(String(momentsPanel.choiceLabel(t.k,v)))+'</option>').join('')+'</select>':'<input data-mval="'+i+'" type="number" step="'+(domain.integer?1:'any')+'" min="'+domain.min+'" max="'+domain.max+'" value="'+t.v+'" required>';
  return '<div class="ctrlRow"><span>'+caption(o)+'</span>'+control+'<button type="button" class="square" data-mremove="'+i+'">'+icon('Trash2')+'</button></div>'
 }).join('');
 dialog(tr('macro'+c.kind),'<form id="macroEditor"><input id="macroName" maxlength="40" required value="'+escapeName(c.label)+'">'+rows+
 (available.length?'<select id="macOption"><option value="">+ '+tr('macroAssign')+'</option>'+available.map((o,i)=>'<option value="'+i+'">'+caption(o)+'</option>').join('')+'</select>':rows?'':tr('macroEmpty'))+
 '<div class="actions">'+(!fresh?'<button type="button" id="removeMacro">'+tr('autoDelete')+'</button>':'')+'<button data-close type="button">'+tr('cancel')+'</button><button class="primary" '+(!rows?'disabled':'')+'>'+tr('done')+'</button></div></form>');
 $('#macroName').oninput=e=>c.label=e.target.value;
 if(!fresh)$('#removeMacro').onclick=()=>removeMacro(r,c);
 for(const b of all('[data-mremove]'))b.onclick=()=>{c.targets.splice(+b.dataset.mremove,1);editDiscrete(r,c)};
 for(const input of all('[data-mval]'))input.onchange=()=>{
  const t=c.targets[+input.dataset.mval],o=options.find(x=>macroKey(x)===macroKey(t));
  t.v=o.rule.choices?o.rule.choices[+input.value]:+input.value;
 };
 if($('#macOption'))$('#macOption').onchange=e=>{
  const o=available[e.target.value];if(!o)return;
  const {m,id,k,rule}=o,now=actionValue(m,k);
  const v=rule.command?rule.choices[0]:validAction(rule,now)?now:rule.choices?.[0]??rule.min;
  if(!c.targets.length&&!button)c.value=v;
  c.targets.push({id,k,v});editDiscrete(r,c)
 };
 $('#macroEditor').onsubmit=e=>{
  e.preventDefault();
  try{commitMacro(r,c,false);modal.close()}catch{notice(tr('autoUnavailable'))}
 };
}
