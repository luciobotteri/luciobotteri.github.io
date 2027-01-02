'use strict';
// A rack owns its original instruments and internal edges. External cables only
// reference the rack ID, so moving or renaming it never rewrites the audio patch.
const selection=new Set(), editors=[];
let selecting=false;
const inside=()=>editors.at(-1)?.rack;
const patch=()=>inside()||state;
const visibleItems=()=>patch().items.filter(m=>m.active);
const firstOf=m=>m.items[0],lastOf=m=>m.items.at(-1);
function leaves(items){
 return items.flatMap(m=>m.type==='rack'?leaves(m.items):[m]);
}
function definitions(items){
 return items.flatMap(m=>m.type==='rack'?[...definitions(m.items),m]:[m]);
}
function hasConnectedOutput(){
 const racks=definitions(active()).filter(m=>m.type==='rack');
 return [state,...racks].some(part=>part.links.some(link=>{
  if(link.port!=='in')return false;
  let target=part.items.find(m=>m.id===link.to);
  while(target?.type==='rack')target=firstOf(target);
  return target?.type==='out';
 }));
}
function analysis(){
 const list=state.items.filter(m=>m.active&&selection.has(m.id));
 const invalid=reason=>({reason});
 if(list.some(m=>m.type==='out'))return invalid('fixedOutput');
 if(list.length<2)return invalid('selectHint');
 if(list.some(m=>m.type==='pianoRoll'&&[m.linkTop,m.linkBottom].some(id=>id&&!selection.has(id))))return invalid('midCable');
 const inner=[],incoming=[],outgoing=[];
 for(const link of state.links){
  const a=selection.has(link.from),b=selection.has(link.to);
  if(a&&b)inner.push(link);
  else if(a)outgoing.push(link);
  else if(b)incoming.push(link);
 }
 const roots=list.filter(m=>!inner.some(l=>l.to===m.id));
 const exits=list.filter(m=>!inner.some(l=>l.from===m.id));
 // The patch is acyclic. A unique exit reachable from every member is required.
 if(!roots.length||exits.length!==1)return invalid('needChain');
 const last=exits[0],seen=new Set([last.id]);
 for(const id of seen)for(const edge of inner)if(edge.to===id)seen.add(edge.from);
 if(seen.size!==list.length)return invalid('needChain');
 const audioRoots=roots.filter(m=>Object.keys(portMap(m)).some(k=>!outputPort(k)&&!modKey(k)&&signal(m,k)==='audio'));
 if(audioRoots.length>1)return invalid('needChain');
 const first=audioRoots[0]||roots.find(m=>incoming.some(e=>e.to===m.id))||roots[0];
 const sources=leaves(list).filter(m=>m.type==='drums');
 const fromDrums=l=>sources.length===1&&l.source?.startsWith('trig')&&
  triggerOwner(list.find(m=>m.id===l.from))===sources[0];
 if(incoming.some(l=>l.to!==first.id&&!modKey(l.port))||
    outgoing.some(l=>l.from!==last.id&&!fromDrums(l)))return invalid('midCable');
 return {first,last,inner,incoming,outgoing,items:[first,...list.filter(m=>m!==first&&m!==last),last]};
}
function fold(){
 const result=analysis();
 if(result.reason)return notice(tr(result.reason));
 const required=result.incoming.filter(l=>modKey(l.port)).map(forwardedPort);
 panelDialog(result.items,'',[],(name,controls)=>createRack(result,name,controls),null,required);
}
function createRack(result,name,controls){
 const {first,last,inner,incoming,outgoing,items}=result;
 const n=1+Math.max(0,...definitions(state.items).filter(m=>m.type==='rack').map(m=>m.n));
 const composite=make(state.next++,'rack',n,first.x,first.y,0,0);
 if(name)composite.alias=name;
 composite.controls=controls;composite.items=items;composite.links=inner;composite.defaultConfig=getSettings(composite);
 state.items=state.items.filter(m=>!selection.has(m.id));
 state.items.push(composite);
 state.links=state.links.filter(l=>!inner.includes(l));
 // A group boundary cannot own a physical contact between two separate pieces.
 for(const l of [...incoming,...outgoing])delete l.dock;
 incoming.forEach(l=>{
  // A cable plugged into one voice before folding must keep that destination.
  if(l.port==='notes')l.noteReceiver??=l.to;
  l.port=forwardedPort(l);l.to=composite.id;
 });
 outgoing.forEach(l=>l.from=composite.id);
 clearSelection();sound.sync();refresh();fit();save();
}
function unfold(m){
 if(!m||m.type!=='rack')return;
 if(!confirmActionLoss(actionLoss([m],true)))return;
 if(inside()===m)leaveRack();
 const extra=[];
 for(const l of state.links){
  if(l.to===m.id){
   if(l.port==='notes'&&!l.noteReceiver){
    // A cable plugged into the whole rack plays its unoccupied voices.
    // Keep that fan-out when the rack disappears.
    const [first,...rest]=noteChildren(m);
    l.to=first.id;
    for(const child of rest)extra.push({...l,id:state.next++,to:child.id});
   }else{
    releasePort(m,l);
    if(l.noteReceiver===l.to)delete l.noteReceiver;
   }
  }
  if(l.from===m.id){
   const source=l.source?.startsWith('trig')&&triggerOwner(m);
   const child=source&&m.items.find(part=>leaves([part]).includes(source));
   l.from=(child||lastOf(m)).id;
  }
 }
 state.items.splice(state.items.indexOf(m),1,...m.items);
 state.links.push(...m.links,...extra);
 clearSelection();sound.sync();refresh();fit();save();
}
function enterRack(m){
 if(tab!=='desk')setTab('desk');
 clearSelection();editors.push({rack:m,scene:{...scene}});
 refresh();fit();
}
function leaveRack(){
 if(macroDraft?.draft===inside()&&macroDraft){
  const d=macroDraft;macroDraft=null;for(const t of macroParams(d.r))sound.update(t.m.id,t.k,t.m.p[t.k]);
 }
 const previous=editors.pop();
 if(!previous)return;
 scene=previous.scene;refresh();apply();
}
function rackFace(m){
 const controls=(m.controls||[]).map(c=>faceControl(m,c)).join('')+macroFace(m);
 const summary=m.items.map(moduleName).join(' → ');
 return (controls?'<div class="panelFace">'+controls+'</div>':'<div class="chain" title="'+summary+'">'+m.items.slice(0,5).map(x=>'<span style="--tone:'+variable(tone(x))+'" class="badge" title="'+moduleName(x)+'">'+icon(types[x.type].ic)+'</span>').join('')+
 (m.items.length>5?'<b>+'+(m.items.length-5)+'</b>':'')+'</div>')+
 '<div class="rackActions"><button class="primary" data-enter="'+m.id+'">'+icon('Boxes')+tr('enter')+'</button>'+
 '<button data-addmacro="'+m.id+'">+ '+tr('macroControl')+'</button>'+
 (!inside()?'<button class="secondary" data-unfold="'+m.id+'">'+tr('unfold')+'</button>':'')+'</div>';
}
function selectionUI(){
 for(const id of selection)if(!state.items.some(m=>m.id===id&&m.active))selection.delete(id);
 const current=inside();
 const bar=$('#selectionBar'),tool=$('#selectMode');
 tool.hidden=!!current;
 tool.title=tr('select')+' · '+tr('selectionKeys');tool.setAttribute('aria-label',tool.title);
 tool.setAttribute('aria-pressed',String(selecting));
 $('#field').classList.toggle('selecting',selecting);
 $('#field').classList.toggle('inside',!!current);
 for(const u of all('#rack .unit'))u.classList.toggle('picked',selection.has(+u.dataset.id));
 bar.hidden=!current&&!selecting&&!selection.size;
 if(bar.hidden)return;
 if(current&&macroDraft?.draft===current)return captureBar(bar,macroDraft);
 if(current){
  bar.innerHTML='<button data-leave class="secondary">'+icon('Undo2')+tr('back')+'</button><b>'+moduleName(current)+'</b>'+
   (editors.length===1?'<button data-unfold="'+current.id+'">'+tr('unfold')+'</button>':'');
  return;
 }
 const status=analysis();
 bar.innerHTML='<span class="selectionNote">'+(status.reason?tr(status.reason):tr('selected',selection.size))+'</span>'+
  '<button class="primary" data-fold '+(status.reason?'disabled':'')+'>'+icon('Boxes')+tr('fold')+(status.reason&&selection.size?' ('+selection.size+')':'')+'</button>'+
  '<button class="square" aria-label="'+tr('cancel')+'" data-clear>'+icon('X')+'</button>';
}
function clearSelection(){
 selection.clear();selecting=false;selectionUI();
}
function togglePicked(id){
 if(selection.has(id))selection.delete(id);else selection.add(id);
 choose(null);selectionUI();
}
function startBox(e,d){
 d.kind='box';d.keep=e.shiftKey||e.ctrlKey||e.metaKey?new Set(selection):new Set();
 d.start=canvasPoint(e);
 const box=$('#marquee');box.hidden=false;
 updateBox(e,d);
}
function updateBox(e,d){
 const [x,y]=canvasPoint(e),[a,b]=d.start;
 const left=Math.min(x,a),right=Math.max(x,a),top=Math.min(y,b),bottom=Math.max(y,b);
 Object.assign($('#marquee').style,{left:left+'px',top:top+'px',width:right-left+'px',height:bottom-top+'px'});
 selection.clear();for(const id of d.keep)selection.add(id);
 for(const m of active()){
  const [u,v]=pos(m),[w,h]=size(m);
  if(u<right&&u+w>left&&v<bottom&&v+h>top)selection.add(m.id);
 }
 selectionUI();
}
function initSelection(){
 $('#selectMode').onclick=()=>{
  choose(null);
  if(selecting)clearSelection();else{selecting=true;selectionUI()}
 };
}
