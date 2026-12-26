'use strict';
module('seq','noteTools','ListMusic',{}, {tone:'violet',ports:{phrases:[0,54],send:[100,54]}});
const tones=['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'];
const pitchName=n=>tones[n%12]+(Math.floor(n/12)-1);
const pitchHz=n=>440*2**((n-69)/12);
const bankLoop=m=>m.music.loops[m.music.selected];
const loopName=(clip,i)=>clip.name||'Loop '+String.fromCharCode(65+i);
const loopText=m=>loopName(bankLoop(m),m.music.selected);
const noteAt=(value=60,isPause=false)=>({value,length:1,velocity:100,isPause,locked:false});
const newPhrase=()=>({kind:'seq',name:'',division:8,notes:Array.from({length:8},()=>noteAt(48))});
const newBank=loop=>({loops:[loop],selected:0,chain:false});
let clipClipboard=null;
const pageIndex=new WeakMap();
function readClip(raw,kind){
 if(!raw||raw.kind!==kind||!([2,4,8,16,32].includes(raw.division)||kind==='drums'&&raw.grid===2&&raw.division===64)||typeof raw.name!=='string')throw Error('clip');
 const out={kind,name:raw.name.trim().slice(0,80),division:raw.division};
 if(kind==='seq'){
  if(!Array.isArray(raw.notes))throw Error('sequence');
  readInt(raw.notes.length,1,64);
  out.notes=raw.notes.map(n=>({
   value:readInt(n.value,0,127),length:readInt(n.length,1,256),velocity:readInt(n.velocity,1,127),
   isPause:!!n.isPause,locked:!!n.locked
  }));
  if(raw.recipe)out.recipe=musicTypes.get('generator').readRecipe(raw.recipe);
 }else Object.assign(out,musicTypes.get(kind).decode(raw));
 return out;
}
function readBank(raw,kind){
 if(!Array.isArray(raw.loops))throw Error('loops');
 readInt(raw.loops.length,1,16);
 return {selected:readInt(raw.selected,0,raw.loops.length-1),chain:!!raw.chain,loops:raw.loops.map(c=>readClip(c,kind))};
}
function activeMusic(items){
 const map=new Map(definitions(items).map(m=>[m.id,m]));
 return map;
}
function noteChildren(m){
 const occupied=new Set(m.links.filter(l=>l.port==='notes').map(l=>l.to));
 return m.items.filter(child=>!occupied.has(child.id)&&portMap(child).notes);
}
function noteTargets(m,receiver){
 if(m.type!=='rack')return [m];
 if(receiver&&receiver!==m.id)return noteTargets(firstOf(m),receiver);
 return noteChildren(m).flatMap(child=>noteTargets(child));
}
// Preserve the reference even if the first voice in a chord is retuned.
// Older patches use the frequency that was current when they were opened.
function tuneCable(link,target,reference){
 if(link.port!=='notes'||link.source?.startsWith('trig'))return;
 const hz=noteTargets(target,link.noteReceiver).find(m=>m.p.freq)?.p.freq;
 if(hz)link.tuningHz=Number.isFinite(reference)&&reference>=spec.freq[1]&&reference<=spec.freq[2]?reference:hz;
}
function musicRoutes(items,links){
 const steps=new Map(),direct=new Map(),overrides=new Map(),kitSources=new Map();
 const map=activeMusic(items),incoming=new Map(),controls=new Map(),notes=new Map(),kits=new Map(),pulses=new Map(),recipes=new Map(),parents=new Map();
 for(const r of map.values())if(r.type==='rack')for(const c of r.items)parents.set(c.id,r);
 function muted(m){while(m){if(m.mode==='mute')return true;m=parents.get(m.id)}return false}
 // Read only the chosen socket. Resolve chains independently of cable order.
 const selectedSources=new Map();
 for(const l of links){
  if(!/^(notes|phrases)[1-8]$/.test(l.port))continue;
  const selector=startLeaf(map.get(l.to));
  if(types[selector.type].outputSelector||+l.port.slice(-1)===selector.p.inputChoice)
   selectedSources.set(selector,l);
 }
 function selectedSource(link){
  const switches=[];
  let from=endLeaf(map.get(link.from));
  while(selectorSignals.has(from.type)){
   const choice=from.p[choiceKey(from)];
   switches.push({item:from,choice});
   const upstream=selectedSources.get(from);
   if(muted(from)||!upstream||types[from.type].outputSelector&&link.source!=='send'+choice)
    return {from,key:from.id+':silent',switches};
   link=upstream;from=endLeaf(map.get(link.from));
  }
  if(link.source?.startsWith('trig'))from=triggerOwner(map.get(link.from));
  return {from,key:from.id+':'+(link.source||'send'),switches};
 }
 for(const l of links){
  if(l.port==='nextIn'){
   const src=l.source?.startsWith('trig')?triggerOwner(map.get(l.from)):endLeaf(map.get(l.from));
   const key=src.id+':'+(l.source||'send');
   if(!steps.has(key))steps.set(key,[]);
   steps.get(key).push(startLeaf(map.get(l.to)));
   continue;
  }
  if(l.port==='fire'||l.port==='clockIn'){
   const src=triggerOwner(map.get(l.from)),env=startLeaf(map.get(l.to));
   pulses.set(env.id,{key:src.id+':'+(l.source||'send'),src,env});
   continue;
  }
  if(l.port.startsWith('hit')){
   const src=triggerOwner(map.get(l.from)),kit=startLeaf(map.get(l.to));
   const key=src.id+':'+(l.source||'send'),channel=1+Number(l.port.slice(3));
   if(!direct.has(key))direct.set(key,[]);
   direct.get(key).push({kit,channel});
   if(!overrides.has(kit.id))overrides.set(kit.id,new Set());
   overrides.get(kit.id).add(channel);
   continue;
  }
  if(l.port==='kitIn'){
   const src=endLeaf(map.get(l.from)),kit=startLeaf(map.get(l.to));
   if(!kits.has(src.id))kits.set(src.id,[]);
   kitSources.set(kit.id,src);
   kits.get(src.id).push({kit,original:l.original});
   continue;
  }
  if(l.port!=='phrases'&&l.port!=='notes'&&l.port!=='transposeIn')continue;
  const {from,key,switches}=selectedSource(l),to=map.get(l.to);
  if(l.port==='phrases'){
   if(from.type==='generator')recipes.set(startLeaf(to),from);
   continue;
  }
  if(l.port==='transposeIn'){controls.set(startLeaf(to),{from,key,switches});continue}
  const targets=noteTargets(to,l.noteReceiver);
  const base=l.tuningHz??targets.find(t=>t.p.freq)?.p.freq;
  for(const m of targets)incoming.set(m,{from,key,base,switches});
 }
 // Resolve each exclusive note input back to its source, independent of cable order.
 for(const [m,edge] of [...controls,...incoming]){
  if(m.type==='noteShift'&&controls.get(m)!==edge)continue;
  let {key,from}=edge;
  const shifts=[],switches=[...edge.switches];
  while(from.type==='noteShift'){
   shifts.push(from);
   const previous=incoming.get(from);
   if(!previous)break;
   switches.push(...previous.switches);
   ({key,from}=previous);
  }
  if(!notes.has(key))notes.set(key,[]);
  notes.get(key).push({m,base:edge.base,shifts,switches});
 }
 return {steps,direct,overrides,kitSources,notes,kits,pulses,recipes,muted};
}
// Each clock pulse here is one 32nd. Integer arithmetic preserves phase for
// unequal loop lengths, including when a graph is rebuilt mid-phrase.
function phraseDuration(c){
 return (c.kind==='seq'?c.notes.reduce((sum,n)=>sum+n.length,0):c.rows[0].hits.length)*32/c.division;
}
function locateLoop(bank,tick){
 const order=bank.chain?bank.loops:[bank.loops[bank.selected]];
 const lengths=order.map(phraseDuration);
 let pos=tick%lengths.reduce((a,b)=>a+b,0),i=0;
 while(pos>=lengths[i])pos-=lengths[i++];
 return {index:bank.chain?i:bank.selected,pos};
}
function playMelody({item,clip,index,i,time,step,trigger}){
 const n=clip.notes[i];
 if(!n.isPause)trigger(item,'send',n.value,time,step*n.length*.97,n.velocity);
 return {index,i};
}
function resetPlayheads(){
 for(const el of all('.pulseNow'))el.classList.remove('pulseNow');
 for(const el of all('.pmFace[data-head]'))delete el.dataset.head;
 for(const el of all('.lawPlot.running'))el.classList.remove('running');
 for(const el of all('.liveClock output'))el.textContent='—';
 for(const el of all('.pmPlaying'))el.classList.remove('pmPlaying');
}
function markPlayhead(m,{index,i}){
 const el=$('#m'+m.id);if(!el)return;
 const key=index+':'+i;
 if(el.dataset.cursor===key&&el.querySelector('.pmPlaying'))return;
 el.dataset.cursor=key;
 for(const node of el.querySelectorAll('.pmPlaying'))node.classList.remove('pmPlaying');
 el.querySelector('[data-loop="'+index+'"]')?.classList.add('pmPlaying');
 if(m.music.selected===index)for(const step of el.querySelectorAll('[data-pos="'+i+'"]'))step.classList.add('pmPlaying');
}
function redrawMusic(m){
 const el=$('#m'+m.id+' .pmFace');
 if(el){
  const unit=el.closest('.unit'),h=size(m)[1];
  el.outerHTML=musicTypes.get(m.type).face(m);
  if(unit.style.height!==h+'px'){
   unit.style.height=h+'px';unit.style.zIndex=++topIndex;settleDesk([m],true);cables();
  }
 }
 const box=$('#cartridgeEditor');
 if(modal.open&&box?.source===m)box.refresh();
 if(m.type==='generator')for(const button of all('[data-source="'+m.id+'"] [data-music=auto]'))button.setAttribute('aria-pressed',String(m.music.auto));
}
function changeMusic(m,rebuild=false){
 if(m.type==='drums'){
  alignMounts(patch());
  const el=$('#m'+m.id);if(el)el.style.height=size(m)[1]+'px';
  for(const link of patch().links)if(link.dock&&link.from===m.id){
   const peer=byId(link.to),node=$('#m'+peer.id);
   if(node){const [x,y]=pos(peer);node.style.left=x+'px';node.style.top=y+'px'}
  }
  settleDesk([m],true);cables();
 }
 if(rebuild||!sound.graph)sound.sync();
 redrawMusic(m);save();
 if(m.type==='drums')for(const kit of visibleItems().filter(x=>x.type==='drumKit'))redrawMusic(kit);
}
// D32: the generator sends a complete value. Only a local step lock
// can protect an edit in the overlap. Never share mutable notes with the source.
function receivePhrase(m,index,output,recipe,automatic=false){
 const clip=m.music.loops[index];
 const count=Math.min(clip.notes.length,output.length);
 const changes=[];
 for(let i=0;i<count;i++){
  const n=clip.notes[i],incoming=output[i];
  if(n.locked)continue;
  if(n.value!==incoming.value||n.velocity!==incoming.velocity||
     n.length!==incoming.length||n.isPause!==incoming.isPause)changes.push(i);
 }
 // Avoid redrawing the receiver for an identical resend.
 if(!changes.length)return false;
 for(const i of changes)clip.notes[i]={...output[i],locked:false};
 clip.recipe=structuredClone(recipe);
 if(index===m.music.selected){
  const face=$('#m'+m.id+' .melody');
  if(automatic&&face?.querySelector('.stepStrip:focus-within')){
   // Keep the live slider under the pointer while the phrase changes.
   const copy=document.createElement('div');copy.innerHTML=seqFace(m);
   for(const selector of ['.pmHeader','.pmNotes','.pitchShift','.pmFooter','.stepStrip strong'])
    face.querySelector(selector).replaceWith(copy.querySelector(selector));
   for(const field of face.querySelectorAll('.stepStrip input')){
    const next=copy.querySelector('[name="'+field.name+'"]');
    field.value=next.value;
   }
   face.querySelector('output').textContent=copy.querySelector('output').textContent;
  }else redrawMusic(m);
 }
 return true;
}
function editButton(cmd,content,label,extra=''){
 const title=escapeName(label);
 return `<button type="button" data-music="${cmd}" title="${title}" aria-label="${title}" ${extra}>${content}</button>`;
}
const countClip=c=>c.kind==='seq'?c.notes.length:c.rows[0].hits.length;
const pageSteps=c=>c.kind==='drums'?16:8;
const getPage=c=>Math.min(Math.floor((countClip(c)-1)/pageSteps(c)),pageIndex.get(c)||0);
const btn=(k,name,label=k,attrs='')=>editButton(k,icon(name),tr(label),attrs);
function loopBar(m){
 const b=m.music;
 return `<div class="pmBar">
  ${b.loops.map((loop,i)=>editButton('loop',String.fromCharCode(i+65),loopName(loop,i),'data-loop="'+i+'" aria-pressed="'+(i===b.selected)+'"')).join('')}
  ${b.loops.length<16?btn('addLoop','Plus'):''}
  ${b.loops.length>1?editButton('chain',b.chain?'A→B':'↻ '+String.fromCharCode(65+b.selected),tr('chain'),'aria-pressed="'+b.chain+'"'):''}
 </div>`;
}
function loopHeader(m){
 const c=bankLoop(m),name=loopText(m);
 return `<div class="pmHeader">${editButton('configure',escapeName(name),name+' · '+tr('edit'),'class="pmName"')}
 ${editButton('configure',(c.kind==='seq'?countClip(c)+' · '+c.notes.reduce((sum,n)=>sum+n.length,0)+' × ':countClip(c)+' × ')+'1/'+c.division,tr('loopSetup'))}
 ${btn('configure','SlidersHorizontal','loopSetup')}</div>`;
}
function loopFooter(m){
 const c=bankLoop(m),pages=Math.ceil(countClip(c)/pageSteps(c)),page=getPage(c);
 return `<div class="pmFooter">
 ${pages>1?editButton('prev','‹',tr('back'))+(page+1)+'/'+pages+editButton('next','›',tr('more')):''}
 ${btn('files','FolderOpen','phrases')}
 ${btn('saveClip','Cloud','saveClip')}
 </div>`;
}
function canShift(clip,delta){
 return clip.notes.every(n=>n.value+delta>=0&&n.value+delta<=127);
}
function transposeLoop(m,delta){
 const clip=bankLoop(m);
 if(!canShift(clip,delta))return;
 musicalControl(m,'transpose',delta);
}
function seqFace(m){
 const clip=bankLoop(m),start=getPage(clip)*8;
 const shifts=[-12,-1,1,12].map(delta=>{
  const label=(delta>0?'+':'')+delta;
  return editButton('shift',label,tr('transpose')+' '+label,'data-delta="'+delta+'" '+(canShift(clip,delta)?'':'disabled'));
 }).join('');
 return `<div class="pmFace melody">${loopHeader(m)}
 <div class="pitchShift"><span>${tr('transpose')}</span>${shifts}</div>
 <div class="pmNotes">${clip.notes.slice(start,start+8).map((n,j)=>{
  const i=start+j,label=tr('step')+' '+(i+1);
  const open=expandedStep.get(clip)===i;
  return '<div class="noteSlot" data-pos="'+i+'">'+lockButton(i,n.locked,label)+
   '<button class="pitchButton '+(n.isPause?'restPitch':'')+'" data-pitch="'+i+'" aria-label="'+label+' · '+pitchName(n.value)+'">'+pitchName(n.value)+'</button>'+
   editButton('soundStep',icon(n.isPause?'VolumeX':'Volume2'),label+' · '+tr('rest'),'data-step="'+i+'" aria-pressed="'+!n.isPause+'"')+
   '<i style="width:'+n.velocity/1.27+'%"></i>'+
   editButton('note',open?icon('ChevronDown'):'…',label+' · '+tr('edit'),'data-index="'+i+'" aria-expanded="'+open+'"')+'</div>';
 }).join('')}</div>`+stepStrip(clip)+
 '<div class="pmLine">'+loopBar(m)+loopFooter(m)+'</div></div>';
}
const expandedStep=new WeakMap();
function stepStrip(c){
 const i=expandedStep.get(c),n=c.notes[i];
 if(!n||Math.floor(i/8)!==getPage(c))return '';
 return '<div class="stepStrip" data-index="'+i+'"><strong>'+tr('step')+' '+(i+1)+' · '+pitchName(n.value)+'</strong>'+
  '<label>'+tr('velocity')+' <output>'+n.velocity+'</output><input type="range" min="1" max="127" name="velocity" value="'+n.velocity+'"></label>'+
  '<label>'+tr('duration')+'<input type="number" min="1" max="256" required name="length" value="'+n.length+'"></label>'+
  '<label>'+tr('durationBars')+'<select data-bars><option value="" disabled '+(![1,2,4,8].includes(n.length/c.division)?'selected':'')+'>—</option>'+[1,2,4,8].map(v=>'<option value="'+v*c.division+'" '+(n.length===v*c.division?'selected':'')+'>'+v+'</option>').join('')+'</select></label></div>';
}
function musicField(key,label,control,check=false){
 const title='<label for="field-'+key+'">'+tr(label)+'</label>'+termHelp(label);
 return check?'<div class="pmCheck">'+control+title+'</div>':
  '<div class="musicField"><div class="fieldTitle">'+title+'</div>'+control+'</div>';
}
function numberField(key,label,v,min,max){
 return musicField(key,label,`<input id="field-${key}" name="${key}" type="number" min="${min}" max="${max}" required value="${v}">`);
}
function selectField(key,label,value,options,rows=0){
 return musicField(key,label,`<select id="field-${key}" name="${key}" ${rows?'size="'+rows+'"':''}>${options.map(([v,t])=>`<option value="${v}" ${value===v?'selected':''}>${escapeName(t)}</option>`).join('')}</select>`);
}
function checkField(key,label,on){
 return musicField(key,label,`<input id="field-${key}" type="checkbox" name="${key}" ${on?'checked':''}>`,true);
}
function musicForm(title,fields,onSave,actions=''){
 dialog(title,`<form id="pmForm"><div class="pmFields">${fields}</div><div class="pmOps">${actions}</div>
 <div class="actions"><button type="button" data-close class="secondary">${tr('cancel')}</button><button class="primary">${tr('apply')}</button></div></form>`);
 const form=$('#pmForm');
 form.onsubmit=e=>{e.preventDefault();if(onSave(new FormData(form))!==false)modal.close()};
 return form;
}
// Performance controls commit each valid gesture. Closing never plays it twice.
function liveForm(title,fields,onEdit,actions=''){
 dialog(title,`<form id="pmForm"><div class="pmFields">${fields}</div><div class="pmOps">${actions}</div>
 <div class="actions"><button type="submit" class="primary">${tr('done')}</button></div></form>`);
 modal.querySelector('.dialogHead button').remove();
 const form=$('#pmForm');
 form.updateLive=target=>{
  if(!form.checkValidity())return;
  onEdit(new FormData(form),target);
 };
 form.oninput=e=>form.updateLive(e.target);
 form.onsubmit=e=>{e.preventDefault();modal.close()};
 return form;
}
const pitchList=()=>Array.from({length:128},(_,i)=>[i,pitchName(i)]);
function editStep(m,i){
 const c=bankLoop(m);
 if(expandedStep.get(c)===i)expandedStep.delete(c);else expandedStep.set(c,i);
 redrawMusic(m);
 $('#m'+m.id+' button[data-index="'+i+'"]')?.focus({preventScroll:true});
}
function initStepControls(){
 rack.addEventListener('change',e=>{
  const strip=e.target.closest('.stepStrip');
  if(strip&&e.target.validity.valid){
   const m=modOf(strip);
   momentsPanel.take(m,(e.target.name||'length')+'.'+m.music.selected+'.'+strip.dataset.index);
  }
 });
rack.addEventListener('input',e=>{
 const field=e.target,strip=field.closest('.stepStrip');
 if(!strip||!field.validity.valid)return;
 const m=modOf(field),c=bankLoop(m),i=+strip.dataset.index,n=c.notes[i];
 const name=field.name||'length';
 n[name]=+field.value;
 if(name==='length'){
  strip.querySelector('[name=length]').value=n.length;
  strip.querySelector('[data-bars]').value=[1,2,4,8].includes(n.length/c.division)?n.length:'';
 }
 const face=strip.closest('.melody');
 strip.querySelector('output').textContent=n.velocity;
 face.querySelector('[data-pos="'+i+'"] i').style.width=n.velocity/1.27+'%';
 face.querySelector('.pmHeader').outerHTML=loopHeader(m);
 save();
});
rack.addEventListener('focusout',e=>{
 if(e.target.closest('.stepStrip')&&e.target.validity&&!e.target.validity.valid)redrawMusic(modOf(e.target));
});
}
function appendClip(m,c){
 if(m.music.loops.length>=16)return notice(tr('limitLoops'));
 m.music.selected=m.music.loops.push(structuredClone(c))-1;
 modal.close();changeMusic(m);
}
function configureLoop(m){
 const c=bankLoop(m),bank=m.music;
 const ops=editButton('duplicate',tr('duplicate'),tr('duplicate'))+
  editButton('clipCopy',tr('copyLoop'),tr('copyLoop'))+
  editButton('clipPaste',tr('pasteLoop'),tr('pasteLoop'),clipClipboard?.kind===m.type?'':'disabled')+
  (bank.loops.length>1?btn('deleteLoop','Trash2','removeClip'):'');
 // Recover the original tail when typing a multi-digit length, e.g. 16 → 1 → 12.
 const original=structuredClone(c);
 const form=liveForm(tr('loopSetup'),`<label class="pmWide">${tr('sequence')}<input type="text" name="name" maxlength="80" value="${escapeName(loopText(m))}"></label>`+
 numberField('count','steps',countClip(c),1,c.kind==='drums'?128:64)+selectField('division','speed',c.division,(c.kind==='drums'?[2,4,8,16,32,64]:[2,4,8,16,32]).map(v=>[v,'1/'+v]))+
 checkField('chain','chain',bank.chain),f=>{
  const previous=c.division;
  c.name=f.get('name').trim();c.division=+f.get('division');bank.chain=f.has('chain');
  if(previous!==c.division)momentsPanel.take(m,'division.'+bank.selected);
  const count=+f.get('count');
  if(count!==countClip(c)){
   const resized={...c};
   if(c.kind==='seq')resized.notes=Array.from({length:count},(_,i)=>original.notes[i]||noteAt(60,true));
   else{
    resized.rows=structuredClone(original.rows);
    musicTypes.get(c.kind).resize(resized,count);
   }
   const loops=bank.loops.map(loop=>loop===c?resized:loop);
   if(confirmActionLoss(actionLoss([{...m,music:{...bank,loops}}])))Object.assign(c,resized);
   else form.elements.count.value=countClip(c);
  }
  changeMusic(m);
 },ops);
 form.querySelector('[data-music=duplicate]').onclick=()=>appendClip(m,{...c,name:(loopText(m)+' · '+tr('copyName')).slice(0,80)});
 form.querySelector('[data-music=clipCopy]').onclick=()=>{clipClipboard=structuredClone(c);modal.close();notice(tr('copyLoop')+' ✓')};
 form.querySelector('[data-music=clipPaste]').onclick=()=>appendClip(m,clipClipboard);
 const del=form.querySelector('[data-music=deleteLoop]');
 if(del)del.onclick=()=>{
  const loops=bank.loops.filter(loop=>loop!==c);
  const lost=actionLoss([{...m,music:{...bank,loops}}]);
  if(!confirm(tr('confirmRemove',loopText(m))+(lost?'\n'+tr('proActionLoss',lost):'')))return;
  bank.loops.splice(bank.selected,1);bank.selected=0;if(bank.loops.length===1)bank.chain=false;
  modal.close();changeMusic(m);
 };
}
function musicClick(e){
 const b=e.target.closest('button[data-music]');if(!b)return;
 const m=modOf(b),d=b.dataset,action=d.music;
 if(action==='recipe'||action==='bank')return musicTypes.get(m.type).cartridge(m);
 if(!m.music.loops)return musicTypes.get(m.type).click?.(m,d);
 const c=bankLoop(m);
 if(action==='loop')musicalControl(m,'loop',+d.loop);
 else if(action==='addLoop')appendClip(m,musicTypes.get(m.type).empty(c));
 else if(action==='chain')musicalControl(m,'chain',!m.music.chain);
 else if(action==='configure')configureLoop(m);
 else if(action==='prev'||action==='next'){
  const pages=Math.ceil(countClip(c)/pageSteps(c));pageIndex.set(c,(getPage(c)+pages+(action==='next'?1:-1))%pages);redrawMusic(m);
 }
 else if(action==='protect'||action==='soundStep'){
  const n=c.notes[+(d.key??d.step)];
  const k=action==='protect'?'locked':'isPause';
  musicalControl(m,k+'.'+m.music.selected+'.'+(d.key??d.step),!n[k]);
 }
 else if(action==='note')editStep(m,+d.index);
 else if(action==='shift')transposeLoop(m,+d.delta);
 else if(action==='saveClip')saveClipDialog(m);
 else if(action==='files')phraseLibrary(m);
 else musicTypes.get(m.type).click?.(m,d,e);
}
musicTypes.set('seq',{signal:'notes',create:()=>newBank(newPhrase()),read:r=>readBank(r,'seq'),
 size:m=>[420,356+(stepStrip(bankLoop(m))?76:0)],face:seqFace,paint:markPlayhead,play:playMelody,
 empty:c=>({...newPhrase(),division:c.division,notes:c.notes.map(()=>noteAt(60,true))})});
