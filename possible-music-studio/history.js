'use strict';
// Keep a comparison baseline, then retain only changed paths for each gesture.
// Structural edits keep a copy of the changed list. Reuse live module objects
// by id on replay so clocks, voices and held keys still refer to the same owner.
const deskHistory=(()=>{
 const back=[],forward=[],limit=16*1024*1024;
 let base,reference,baselineItems,owner,pointer,pending=false,bytes=0;
 const model=()=>({items:state.items,controls:state.controls,fragments:state.fragments,links:state.links,cash:state.cash,next:state.next,bpm:state.bpm,automation:state.automation,repeats:state.repeats});
 function diff(a,b,path,out){
  if(Object.is(a,b))return;
  // Link identity cannot be inferred by diffing two arrays of equal notes.
  if(path.at(-1)==='music'&&(a?.slots||b?.slots)&&JSON.stringify(a?.slots)!==JSON.stringify(b?.slots)){
   out.push({path,values:[a,structuredClone(b)]});return;
  }
  if(a&&b&&typeof a==='object'&&typeof b==='object'&&Array.isArray(a)===Array.isArray(b)){
   if(!Array.isArray(a)?a.type===b.type:a.length===b.length&&a.every((v,i)=>v?.id===b[i]?.id)){
    for(const k of new Set([...Object.keys(a),...Object.keys(b)]))diff(a[k],b[k],[...path,k],out);
    return;
   }
  }
  out.push({path,values:[a,structuredClone(b)]});
 }
 function display(){
  for(const [id,list] of [['undoDesk',back],['redoDesk',forward]]){
   const el=document.getElementById(id);
   if(el){el.disabled=!list.length;el.title=(id==='undoDesk'?'Undo':'Redo')+(list.length?' · '+list.at(-1).label:'')}
  }
 }
 function reset(){
  back.length=forward.length=bytes=0;reference=baselineItems=null;owner=state;base=structuredClone(model());pending=false;display();
 }
 let batching=false;
 function batch(fn){batching=true;try{fn()}finally{batching=false;record()}}
 function record(){
  if(batching)return;
  if(owner!==state)return reset();
  if(pointer!=null){pending=true;return}
  pending=false;
  const changes=[];diff(base,model(),[],changes);
  if(!changes.length)return;
  const label=changes.some(c=>['automation','repeats'].includes(c.path[0]))?'Automation':changes.some(c=>c.path[0]==='cash')?'Inventory':changes.some(c=>c.path[0]==='links')?'Connections':
   changes.some(c=>c.path.includes('music'))?'Music':changes.some(c=>c.path.includes('p'))?'Parameter':
   changes.some(c=>['x','y'].includes(c.path.at(-1)))?'Move':'Edit';
  const size=JSON.stringify(changes).length*2;
  for(const entry of forward)bytes-=entry.size;
  forward.length=0;back.push({changes,label,size});bytes+=size;
  while(back.length>100||bytes>limit&&back.length>1)bytes-=back.shift().size;
  base=structuredClone(model());display();
  // One project change per completed gesture or batch, even at the undo size limit.
  sessionStore.saveCurrent();
 }
 // A transport tick must not become part of the next user gesture.
 function follow(m,key,value){
  if(owner!==state)return;
  if(reference!==base){reference=base;baselineItems=activeMusic(base.items)}
  const copy=baselineItems.get(m.id);
  if(copy&&copy.type===m.type){
   if(m.type==='mix'&&key.includes('.'))copy.strips=structuredClone(m.strips);
   else if(deskAction(m,key)?.musical)copy.music=structuredClone(m.music);
   else writeAction(copy,key,value);
  }
 }
 function ignoreDraw(g,receivers){
  if(state!==owner)return;
  const items=definitions(base.items);
  for(const m of [g,...receivers.map(([item])=>item)]){
   const old=items.find(v=>v.id===m.id);
   if(old)old.music=structuredClone(m.music);
  }
 }
 function replay(redo=false){
  if(owner!==state)return reset();
  if(drag||pointer!=null)return;
  for(const m of definitions(state.items)){
   const c=mediaClocks.get(m);
   if(c?.mode==='record'||c?.mode==='arming')return;
  }
  const src=redo?forward:back,dest=redo?back:forward,entry=src.pop();
  if(!entry)return;
  dest.push(entry);
  const roll=modal.open&&rollEditor&&entry.changes.every(({path})=>path[0]==='items'&&state.items[path[1]]===rollEditor.m&&path[2]==='music')?rollEditor:null;
  if(modal.open&&!roll)modal.close();
  choose(null);clearSelection();
  const live=new Map(definitions(state.items).map(m=>[m.id,m]));
  const affected=new Set(),slots=new Set();
  for(const {path,values} of entry.changes){
   if(path[0]==='items'){
    if(path.length===1||path.slice(2).includes('items')){
     for(const m of live.values())affected.add(m.id);
    }else if(path.length===2||['music','pcm','stored'].includes(path[2]))affected.add(state.items[path[1]]?.id);
   }
   if(path[0]==='fragments'){
    if(path.length===1)for(const list of values)for(const f of list||[])slots.add(f.owner);
    else if(path[2]==='owner')for(const id of values)slots.add(id);
    else if(path[2]==='pcm')slots.add(state.fragments[path[1]]?.owner);
   }
  }
  for(const id of affected)mediaClocks.get(live.get(id))?.finish();
  const restore=copy=>{
   const old=live.get(copy.id);
   if(copy.items)copy.items=copy.items.map(restore);
   if(!old||old.type!==copy.type)return copy;
   for(const k of Object.keys(old))if(!(k in copy))delete old[k];
   if(old.p&&copy.p){
    for(const k in old.p)if(!(k in copy.p))delete old.p[k];
    copy.p=Object.assign(old.p,copy.p);
   }
   return Object.assign(old,copy);
  };
  for(const {path,values} of entry.changes){
   const target=path.slice(0,-1).reduce((o,k)=>o[k],state),k=path.at(-1);
   const v=structuredClone(values[Number(redo)]);
   if(v===undefined)delete target[k];else target[k]=k==='items'?v.map(restore):v;
  }
  for(const m of definitions(state.items)){
   if(affected.has(m.id))mediaClocks.get(m)?.restore();
   if(m.type==='samplePlayer'&&(slots.has(m.id)||affected.has(m.id)))sound.graph?.nodes.get(m.id)?.silence();
  }
  while(inside()&&!definitions(state.items).includes(inside()))editors.pop();
  const simple=entry.changes.every(({path})=>['x','y','alias','defaultConfig','configName'].includes(path.at(-1)));
  if(!simple){
   sound.sync();
   for(const m of leaves(active())){
    const old=definitions(base.items).find(o=>o.id===m.id);
    if(!old||old.type!==m.type)continue;
    for(const k of Object.keys(m.p))if(m.p[k]!==old.p[k])sound.update(m.id,k,m.p[k]);
    if(m.paused!==old.paused&&hasTransport(m))sound.graph?.music.control(m);
    if(old.mode!==m.mode)sound.update(m.id,'mode',m.mode||'');
    if(m.type==='miniKeys'&&!m.music.holdKeys)releaseKeyboard(m,true);
    if(m.type==='soundModule')for(const k of ['bank','program'])if(old.music[k]!==m.music[k])sound.update(m.id,k,m.music[k]);
   }
   for(const l of state.links)if(l.depth!=null&&base.links.find(o=>o.id===l.id)?.depth!==l.depth)sound.update(l.id,'depth',l.depth);
  }
  base=structuredClone(model());refresh();transportView();sessionStore.saveCurrent();display();roll?.refresh();
 }
 function init(){
  reset();
  $('#undoDesk').onclick=()=>replay();$('#redoDesk').onclick=()=>replay(true);
  document.addEventListener('keydown',e=>{
   if(!(e.ctrlKey||e.metaKey)||e.altKey||e.target.closest('input,textarea,select,[contenteditable]')||modal.open||termDialog.open)return;
   const k=e.key.toLowerCase();if(k!=='z'&&k!=='y')return;
   e.preventDefault();replay(k==='y'||e.shiftKey);
  });
  document.addEventListener('pointerdown',e=>{if(e.isPrimary&&e.button===0)pointer=e.pointerId},true);
  const finish=e=>{if(e.pointerId===pointer){pointer=null;if(pending)record()}};
  for(const name of ['pointerup','pointercancel'])document.addEventListener(name,finish);
 }
 return {canUndo:()=>back.length>0,init,reset,record,follow,ignoreDraw,replay,batch};
})();
