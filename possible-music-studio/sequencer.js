'use strict';
module('seq','phrases',24,'ListMusic',{}, {tone:'violet',ports:{phrases:[0,54],send:[100,54]}});
const tones=['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'];
const pitchName=n=>tones[n%12]+(Math.floor(n/12)-1);
const pitchHz=n=>440*2**((n-69)/12);
const bankLoop=m=>m.music.loops[m.music.selected];
const loopName=(clip,i)=>clip.name||'Loop '+String.fromCharCode(65+i);
const loopText=m=>loopName(bankLoop(m),m.music.selected);
const noteAt=(value=60,isPause=false)=>({value,length:1,velocity:100,isPause,locked:false});
const newPhrase=()=>({kind:'seq',name:'',division:8,notes:[60,64,67,72,71,67,64,62].map(v=>noteAt(v))});
const newBank=loop=>({loops:[loop],selected:0,chain:false});
let clipClipboard=null;
const pageIndex=new WeakMap(),undoSteps=new WeakMap();
function readClip(raw,kind){
 if(!raw||raw.kind!==kind||!([2,4,8,16,32].includes(raw.division)||kind==='drums'&&raw.grid===2&&raw.division===64)||typeof raw.name!=='string')throw Error('clip');
 const out={kind,name:raw.name.trim().slice(0,80),division:raw.division};
 if(kind==='seq'){
  if(!Array.isArray(raw.notes))throw Error('sequence');
  readInt(raw.notes.length,1,64);
  out.notes=raw.notes.map(n=>({
   value:readInt(n.value,0,127),length:readInt(n.length,1,32),velocity:readInt(n.velocity,1,127),
   isPause:!!n.isPause,locked:!!n.locked
  }));
  if(raw.recipe)out.recipe=musicTypes.get('generator').read(raw.recipe);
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
 const hz=noteTargets(target,link.noteReceiver)[0]?.p.freq;
 if(hz)link.tuningHz=Number.isFinite(reference)&&reference>=spec.freq[1]&&reference<=spec.freq[2]?reference:hz;
}
function musicRoutes(items,links){
 const map=activeMusic(items),notes=new Map(),kits=new Map(),pulses=new Map(),recipes=new Map(),parents=new Map();
 for(const r of map.values())if(r.type==='rack')for(const c of r.items)parents.set(c.id,r);
 function muted(m){while(m){if(m.mode==='mute')return true;m=parents.get(m.id)}return false}
 for(const l of links){
  if(l.port==='fire'){
   const src=triggerOwner(map.get(l.from)),env=startLeaf(map.get(l.to));
   pulses.set(env.id,{key:src.id+':'+l.source,src});
   continue;
  }
  if(l.port==='kitIn'){
   const src=endLeaf(map.get(l.from)),kit=startLeaf(map.get(l.to));
   if(!kits.has(src.id))kits.set(src.id,[]);
   kits.get(src.id).push({kit,original:l.original});
   continue;
  }
  if(l.port!=='phrases'&&l.port!=='notes')continue;
  const origin=map.get(l.from),from=l.source?.startsWith('trig')?triggerOwner(origin):endLeaf(origin),to=map.get(l.to);
  if(l.port==='phrases'){
   recipes.set(startLeaf(to),from);continue;
  }
  const key=from.id+':'+(l.source||'send');
  const targets=noteTargets(to,l.noteReceiver);
  notes.set(key,[...(notes.get(key)||[]),...targets.map(m=>({m,base:l.tuningHz??targets[0].p.freq}))]);
 }
 return {notes,kits,pulses,recipes,muted};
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
function playMelody({item,clip,index,pos,time,step,trigger}){
 for(const [i,n] of clip.notes.entries()){
  if(pos===0){
   if(!n.isPause)trigger(item,'send',n.value,time,step*n.length*.97,n.velocity);
   return {index,i};
  }
  pos-=n.length;if(pos<0)break;
 }
}
function resetPlayheads(){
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
 if(el)el.outerHTML=musicTypes.get(m.type).face(m);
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
  cables();
 }
 if(rebuild||!sound.graph)sound.sync();
 save();redrawMusic(m);
 if(m.type==='drums')for(const kit of visibleItems().filter(x=>x.type==='drumKit'))redrawMusic(kit);
}
function rememberLoop(m,i=m.music.selected){
 const loop=m.music.loops[i];undoSteps.set(loop,structuredClone(loop));
}
function restoreLoop(m){
 const c=bankLoop(m),previous=undoSteps.get(c);
 if(previous){undoSteps.set(previous,c);m.music.loops[m.music.selected]=previous;changeMusic(m)}
}
function editButton(cmd,content,label,extra=''){
 const title=escapeName(label);
 return `<button type="button" data-music="${cmd}" title="${title}" aria-label="${title}" ${extra}>${content}</button>`;
}
const countClip=c=>c.kind==='seq'?c.notes.length:c.rows[0].hits.length;
const pageSteps=c=>c.kind==='drums'&&!compact?16:8;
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
 ${editButton('configure',countClip(c)+' × 1/'+c.division,tr('loopSetup'))}
 ${btn('configure','SlidersHorizontal','loopSetup')}</div>`;
}
function loopFooter(m){
 const c=bankLoop(m),pages=Math.ceil(countClip(c)/pageSteps(c)),page=getPage(c);
 return `<div class="pmFooter">
 ${pages>1?editButton('prev','‹',tr('back'))+(page+1)+'/'+pages+editButton('next','›',tr('more')):''}
 ${btn('undo','Undo2','undo',undoSteps.has(c)?'':'disabled')}
 ${btn('files','FolderOpen','phrases')}
 ${btn('saveClip','Cloud','saveClip')}
 </div>`;
}
function seqFace(m){
 const clip=bankLoop(m),start=getPage(clip)*8;
 return `<div class="pmFace">${loopHeader(m)}
 <div class="pmNotes">${clip.notes.slice(start,start+8).map((n,j)=>{
  const i=start+j,pitch=n.isPause?'—':pitchName(n.value);
  return editButton('note',`<small>${i+1}${n.locked?' ◆':''}</small><b>${pitch}</b><i style="width:${n.velocity/1.27}%"></i>${n.length>1?'<small>×'+n.length+'</small>':''}`,
    tr('step')+' '+(i+1)+' · '+pitch,'data-pos="'+i+'"');
 }).join('')}</div>
 <div class="pmLine">${loopBar(m)}${loopFooter(m)}</div></div>`;
}
function numberField(key,label,v,min,max){
 return `<label>${tr(label)}<input name="${key}" type="number" min="${min}" max="${max}" required value="${v}"></label>`;
}
function selectField(key,label,value,options){
 return `<label>${tr(label)}<select name="${key}">${options.map(([v,t])=>`<option value="${v}" ${value===v?'selected':''}>${escapeName(t)}</option>`).join('')}</select></label>`;
}
function checkField(key,label,on){
 return `<label class="pmCheck"><input type="checkbox" name="${key}" ${on?'checked':''}>${tr(label)}</label>`;
}
function musicForm(title,fields,onSave,actions=''){
 dialog(title,`<form id="pmForm"><div class="pmFields">${fields}</div><div class="pmOps">${actions}</div>
 <div class="actions"><button type="button" data-close class="secondary">${tr('cancel')}</button><button class="primary">${tr('apply')}</button></div></form>`);
 const form=$('#pmForm');
 form.onsubmit=e=>{e.preventDefault();if(onSave(new FormData(form))!==false)modal.close()};
 return form;
}
const pitchList=()=>Array.from({length:128},(_,i)=>[i,pitchName(i)]);
function editStep(m,i){
 const n=bankLoop(m).notes[i];
 const form=musicForm(tr('step')+' '+(i+1),selectField('value','notes',n.value,pitchList())+
  numberField('length','duration',n.length,1,32)+numberField('velocity','velocity',n.velocity,1,127)+
  checkField('rest','rest',n.isPause)+checkField('lock','lockNote',n.locked),f=>{
   rememberLoop(m);
   Object.assign(n,{value:+f.get('value'),length:+f.get('length'),velocity:+f.get('velocity'),isPause:f.has('rest'),locked:f.has('lock')});
   changeMusic(m);
  });
 form.dataset.clip=m.id;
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
 const form=musicForm(tr('loopSetup'),`<label class="pmWide">${tr('sequence')}<input type="text" name="name" maxlength="80" value="${escapeName(loopText(m))}"></label>`+
 numberField('count','steps',countClip(c),1,c.kind==='drums'?128:64)+selectField('division','speed',c.division,(c.kind==='drums'?[2,4,8,16,32,64]:[2,4,8,16,32]).map(v=>[v,'1/'+v]))+
 checkField('chain','chain',bank.chain),f=>{
  rememberLoop(m);c.name=f.get('name').trim();c.division=+f.get('division');bank.chain=f.has('chain');
  const count=+f.get('count');
  if(c.kind==='seq')c.notes=Array.from({length:count},(_,i)=>c.notes[i]||noteAt(60,true));
  else musicTypes.get(c.kind).resize(c,count);
  changeMusic(m);
 },ops);
 form.querySelector('[data-music=duplicate]').onclick=()=>appendClip(m,{...c,name:(loopText(m)+' · '+tr('copyName')).slice(0,80)});
 form.querySelector('[data-music=clipCopy]').onclick=()=>{clipClipboard=structuredClone(c);modal.close();notice(tr('copyLoop')+' ✓')};
 form.querySelector('[data-music=clipPaste]').onclick=()=>appendClip(m,clipClipboard);
 const del=form.querySelector('[data-music=deleteLoop]');
 if(del)del.onclick=()=>{
  if(!confirm(tr('confirmRemove',loopText(m))))return;
  bank.loops.splice(bank.selected,1);bank.selected=0;if(bank.loops.length===1)bank.chain=false;
  modal.close();changeMusic(m);
 };
}
function musicClick(e){
 const b=e.target.closest('button[data-music]');if(!b)return;
 const m=modOf(b),d=b.dataset,action=d.music;
 if(m.type==='generator'||m.type==='drumKit')return musicTypes.get(m.type).click(m,d);
 const c=bankLoop(m);
 if(action==='loop'){m.music.selected=+d.loop;changeMusic(m)}
 else if(action==='addLoop')appendClip(m,musicTypes.get(m.type).empty(c));
 else if(action==='chain'){m.music.chain=!m.music.chain;changeMusic(m)}
 else if(action==='configure')configureLoop(m);
 else if(action==='undo')restoreLoop(m);
 else if(action==='prev'||action==='next'){
  const pages=Math.ceil(countClip(c)/pageSteps(c));pageIndex.set(c,(getPage(c)+pages+(action==='next'?1:-1))%pages);redrawMusic(m);
 }
 else if(action==='note')editStep(m,+d.pos);
 else if(action==='saveClip')saveClipDialog(m);
 else if(action==='files')phraseLibrary(m);
 else musicTypes.get(m.type).click?.(m,d,e);
}
musicTypes.set('seq',{signal:'notes',create:()=>newBank(newPhrase()),read:r=>readBank(r,'seq'),
 size:()=>[408,252],face:seqFace,paint:markPlayhead,play:playMelody,
 empty:c=>({...newPhrase(),division:c.division,notes:c.notes.map(()=>noteAt(60,true))})});
