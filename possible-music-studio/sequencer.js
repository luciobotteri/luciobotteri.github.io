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
   isPause:!!n.isPause,locked:!!n.locked,gate:readInt(n.gate??97,1,100),ratchet:readInt(n.ratchet??1,1,8)
  }));
  if(raw.recipe)out.recipe=musicTypes.get('generator').readRecipe(raw.recipe);
 }else Object.assign(out,musicTypes.get(kind).decode(raw));
 return out;
}
// One occurrence owns its playback count. Shared clips own the musical data.
function sequenceSlots(bank){
 const slots=bank.slots??=[];
 while(slots.length<bank.loops.length){
  const id=(bank.nextSlot??=1);
  bank.nextSlot++;
  slots.push({id,source:id,plays:1});
 }
 return slots;
}
function restoreSlots(bank,raw){
 if(!raw.slots)return bank;
 if(raw.slots.length!==bank.loops.length)throw Error('slots');
 bank.nextSlot=readInt(raw.nextSlot,2,Number.MAX_SAFE_INTEGER);
 const owners=new Map(),sources=new Map();
 bank.slots=raw.slots.map(({id,source,plays},i)=>{
  readInt(id,1,bank.nextSlot-1);
  if(owners.has(id)||(!owners.has(source)&&source!==id))throw Error('loop identity');
  if(source!==id)bank.loops[i]=bank.loops[owners.get(source)];
  owners.set(id,i);
  sources.set(id,source===id?id:sources.get(source));
  return {id,source:sources.get(id),plays:readInt(plays,1,999)};
 });
 return bank;
}
const slotLetter=i=>String.fromCharCode(65+i);
function sourceIndex(bank,i){
 const slots=sequenceSlots(bank);
 return slots.findIndex(x=>x.id===slots[i].source);
}
function addOccurrence(m,mode){
 const bank=m.music,i=sourceIndex(bank,bank.selected),slots=sequenceSlots(bank);
 if(slots.length>=16)return;
 const clip=bank.loops[i];
 bank.selected=bank.loops.push(mode==='link'?clip:mode==='copy'?structuredClone(clip):musicTypes.get('seq').empty(clip))-1;
 const slot=sequenceSlots(bank)[bank.selected];
 if(writeCursors.has(m))writeCursors.set(m,0);
 if(mode==='link')slot.source=slots[i].id;
 if(mode==='copy')slot.plays=slots[i].plays;
 changeMusic(m);
}
function unlinkOccurrence(m,i){
 const bank=m.music,slot=sequenceSlots(bank)[i];
 if(slot.id===slot.source)return;
 bank.loops[i]=structuredClone(bank.loops[i]);
 slot.source=slot.id;
 changeMusic(m);
}
function removeOccurrence(m,i){
 const order=m.music.loops.map((_,j)=>j);
 if(order.length<2)return false;
 order.splice(i,1);
 return arrangeOccurrences(m,order,i);
}
function moveOccurrence(m,from,to){
 const order=m.music.loops.map((_,i)=>i);
 if(from===to||!order.includes(from)||!order.includes(to))return false;
 order.splice(to,0,order.splice(from,1)[0]);
 return arrangeOccurrences(m,order);
}
function arrangeOccurrences(m,order,removedIndex){
 const bank=m.music,slots=sequenceSlots(bank);
 const keep=order.map(i=>slots[i]),loops=order.map(i=>bank.loops[i]);
 // Automation addresses use compact indexes. Resolve through identity before renumbering.
 const reindex=index=>keep.findIndex(slot=>slot.id===slots[index]?.id);
 let lost=0;
 const remap=actions=>actions.flatMap(a=>{
  if(a.instrumentId!==m.id)return [a];
  const parts=a.parameter.split('.'),select=a.parameter==='loop';
  if(!select&&!['division','value','velocity','length','isPause','locked','gate','ratchet','plays'].includes(parts[0]))return [a];
  const index=reindex(select?a.value:+parts[1]);
  if(index<0){lost++;return []}
  if(select)return [{...a,value:index}];
  parts[1]=index;
  return [{...a,parameter:parts.join('.')}];
 });
 const plan=(state.automation||[]).map(moment=>({...moment,actions:remap(moment.actions)})).filter(moment=>moment.actions.length);
 const mapped=definitions(state.items).filter(m=>m.type==='remote').map(remote=>
  [remote,remote.music.controls.map(c=>remap(c.actions))]);
 if(removedIndex!==undefined&&!confirm(tr('confirmRemove',loopName(bank.loops[removedIndex],removedIndex))+
    (lost?'\n'+tr('proActionLoss',lost):'')))return false;
 if(plan.length)state.automation=plan;else delete state.automation;
 for(const [remote,actions] of mapped){
  remote.music.controls.forEach((c,i)=>c.actions=actions[i]);
  if(remote.active)redrawMusic(remote);
 }
 bank.selected=bank.selected===removedIndex?Math.min(removedIndex,keep.length-1):reindex(bank.selected);
 // The earliest occurrence represents each phrase, including after a move
 // across its old source. This also keeps saved references backward-only.
 bank.slots=keep.map((slot,i)=>({...slot,source:keep[loops.indexOf(loops[i])].id}));
 bank.loops=loops;
 if(keep.length===1)bank.chain=false;
 sound.graph?.music.remapLoops(m,reindex);
 if(modal.open&&!modal.querySelector('.loopOrder'))modal.close();
 changeMusic(m,true);
 return true;
}
function showLoopOrder(m){
 dialog(tr('orderLoops'),'<div class="loopOrder"></div><div class="actions"><button class="primary" data-close>'+tr('done')+'</button></div>');
 const list=modal.querySelector('.loopOrder'),bank=m.music;
 function render(focus){
  list.innerHTML=bank.loops.map((clip,i)=>{
   const src=bank.loops.indexOf(clip),letter=slotLetter(i),title=clip.name||tr('seqLoop')+' '+slotLetter(src);
   const plays=bank.slots?.[i]?.plays??1;
   const pitches=clip.notes.map(n=>n.value),low=Math.min(...pitches),span=Math.max(12,Math.max(...pitches)-low);
   const miniature=clip.notes.map(n=>'<i style="flex:'+n.length+';bottom:'+((n.value-low)/span*76)+'%;opacity:'+(n.isPause?0:n.velocity/127)+'"></i>').join('');
   return '<div class="loopPosition" data-order="'+i+'">'+
    '<button class="square orderGrip" aria-label="'+tr('moveLoop',letter)+'" title="'+tr('moveLoop',letter)+'">'+icon('GripVertical')+'</button>'+
    '<strong>'+letter+'</strong><div class="orderInfo"><b>'+escapeName(title)+'</b><div class="orderPreview" aria-hidden="true">'+miniature+'</div></div>'+
    '<small>'+(src===i?'':icon('Link2')+slotLetter(src))+'</small><small>×'+plays+'</small>'+
    '<button class="square" data-delete-loop aria-label="'+tr('deleteOccurrence',letter)+'" '+(bank.loops.length===1?'disabled':'')+'>'+icon('Trash2')+'</button></div>';
  }).join('');
  if(focus!==undefined)list.children[focus]?.querySelector('.orderGrip').focus({preventScroll:true});
 }
 let drag;
 list.onclick=e=>{
  const del=e.target.closest('[data-delete-loop]');if(!del)return;
  const i=+del.parentElement.dataset.order;
  if(removeOccurrence(m,i))render(Math.min(i,bank.loops.length-1));
 };
 list.onkeydown=e=>{
  if(!e.target.matches('.orderGrip')||!['ArrowUp','ArrowDown'].includes(e.key))return;
  e.preventDefault();
  const i=+e.target.parentElement.dataset.order,to=i+(e.key==='ArrowDown'?1:-1);
  if(moveOccurrence(m,i,to)){render(to);list.children[to].scrollIntoView({block:'nearest'})}
 };
 list.onpointerdown=e=>{
  const handle=e.target.closest('.orderGrip');if(!handle||e.button||!e.isPrimary||drag)return;
  const row=handle.parentElement,rect=row.getBoundingClientRect();
  const from=+row.dataset.order;
  drag={id:e.pointerId,row,from,to:from,y:e.clientY,dy:e.clientY-rect.top,h:rect.height};
  list.setPointerCapture(e.pointerId);
  row.classList.add('lifting');e.preventDefault();
 };
 function position(){
  const {row,y,h,dy,from}=drag,rect=list.getBoundingClientRect();
  const top=clamp(y-dy,rect.top,rect.bottom-h);
  const local=top-rect.top+list.scrollTop;
  drag.to=clamp(Math.round(local/h),0,bank.loops.length-1);
  for(const [i,el] of [...list.children].entries()){
   const offset=i===from?local-i*h:i>from&&i<=drag.to?-h:i<from&&i>=drag.to?h:0;
   el.style.transform='translateY('+offset+'px)';
  }
 }
 function scroll(){
  if(!drag)return;
  const {top,bottom}=list.getBoundingClientRect();
  const delta=drag.y<top+26?-6:drag.y>bottom-26?6:0;
  if(delta){list.scrollTop+=delta;position()}
  drag.frame=requestAnimationFrame(scroll);
 }
 list.onpointermove=e=>{
  if(drag?.id!==e.pointerId)return;
  drag.y=e.clientY;position();if(!drag.frame)scroll();
 };
 function finish(e){
  if(e.pointerId!==drag?.id)return;
  const {from,to,frame}=drag;drag=null;cancelAnimationFrame(frame);
  if(e.type==='pointerup'&&modal.open)moveOccurrence(m,from,to);
  render();
 }
 list.onpointerup=list.onpointercancel=list.onlostpointercapture=finish;
 render();
}
function readBank(raw,kind){
 if(!Array.isArray(raw.loops))throw Error('loops');
 readInt(raw.loops.length,1,16);
 const bank={selected:readInt(raw.selected,0,raw.loops.length-1),chain:!!raw.chain,loops:raw.loops.map(c=>readClip(c,kind))};
 return kind==="seq"?restoreSlots(bank,raw):bank;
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
// A Note cable carries pitch. The model defines the neutral knob position.
function tunedFrequency(item,note,hz,sampleRate){
 const reference=types[item.type].noteReference;
 return Math.min(sampleRate*.46,note==null?hz:pitchHz(note)*(hz/reference));
}
function musicRoutes(items,links){
 const steps=new Map(),direct=new Map();
 const map=activeMusic(items),incoming=new Map(),controls=new Map(),notes=new Map(),pulses=new Map(),recipes=new Map(),parents=new Map();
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
   direct.get(key).push({kit,channel,original:l.original});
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
  for(const m of targets)incoming.set(m,{from,key,switches});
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
  notes.get(key).push({m,shifts,switches});
 }
 return {steps,direct,notes,pulses,recipes,muted};
}
// Each clock pulse here is one 32nd. Integer arithmetic preserves phase for
// unequal loop lengths, including when a graph is rebuilt mid-phrase.
function phraseDuration(c){
 return (c.kind==='seq'?c.notes.reduce((sum,n)=>sum+n.length,0):c.rows[0].hits.length)*32/c.division;
}
function locateLoop(bank,tick){
 const order=bank.chain?bank.loops:[bank.loops[bank.selected]];
 const lengths=order.map((c,i)=>phraseDuration(c)*(bank.chain?bank.slots?.[i]?.plays??1:1));
 let pos=tick%lengths.reduce((a,b)=>a+b,0),i=0;
 while(pos>=lengths[i])pos-=lengths[i++];
 const size=phraseDuration(order[i]);
 return {index:bank.chain?i:bank.selected,pos:pos%size,pass:1+Math.floor(pos/size)};
}
// Score time is musical. 8 subdivisions × lcm(1..8) × 100 Gate values.
// Integer bounds keep consecutive attacks adjacent even after many repeats.
const scoreQuarter=8*840*100;
function scoreFromSequence(bank){
 let length=0;
 const notes=[];
 bank.loops.forEach((clip,i)=>{
  const plays=bank.slots?.[i]?.plays??1;
  for(let pass=0;pass<plays;pass++)for(const step of clip.notes){
   const duration=step.length*4*scoreQuarter/clip.division;
   if(!step.isPause){
    const hits=step.ratchet??1,span=duration/hits;
    for(let j=0;j<hits;j++)notes.push({
     note:step.value,start:length+j*span,duration:span*(step.gate??97)/100,velocity:step.velocity
    });
   }
   length+=duration;
  }
 });
 return {length,notes};
}
// Ordered, non-overlapping intervals per pitch. New material only replaces
// its sounding intervals. Preserve both sides of any old note it cuts.
function overlayScore(score,fragment,cursor){
 const lanes=new Map(),notes=[];
 for(const n of fragment.notes){
  if(!lanes.has(n.note))lanes.set(n.note,{incoming:[],index:0});
  const copy={...n,start:n.start+cursor};
  lanes.get(n.note).incoming.push(copy);notes.push(copy);
 }
 for(const n of score.notes){
  const lane=lanes.get(n.note);
  if(!lane){notes.push({...n});continue}
  let start=n.start;
  const end=start+n.duration;
  while(lane.index<lane.incoming.length){
   const next=lane.incoming[lane.index];
   if(next.start>=end)break;
   if(next.start>start)notes.push({...n,start,duration:next.start-start});
   start=Math.max(start,next.start+next.duration);
   if(start>=end)break;
   lane.index++;
  }
  if(start<end)notes.push({...n,start,duration:end-start});
 }
 notes.sort((a,b)=>a.start-b.start||a.note-b.note);
 const position=cursor+fragment.length;
 return {score:{length:Math.max(score.length,position),notes},cursor:position};
}
// Schedule only attacks in the current clock slice. A long step never
// commits future repeats beyond the transport's lookahead.
function playMelody({item,n,time,seconds,offset,length,trigger}){
 if(n.isPause)return;
 const count=n.ratchet??1,span=length/count;
 for(let j=0;j<count;j++){
  const delta=j*length-offset*count;
  if(delta>=0&&delta<count)trigger(item,'send',n.value,time+seconds*delta/count,seconds*span*(n.gate??97)/100,n.velocity);
 }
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
  const scroll=el.querySelector(".seqTabs")?.scrollLeft;
  el.outerHTML=musicTypes.get(m.type).face(m);
  const rail=unit.querySelector('.seqTabs');
  if(rail){
   rail.scrollLeft=scroll||0;
   const tab=rail.querySelector('[aria-pressed=true]');
   if(tab){
    const r=tab.getBoundingClientRect(),q=rail.getBoundingClientRect();
    rail.scrollLeft+=(Math.min(0,r.left-q.left)+Math.max(0,r.right-q.right))*rail.offsetWidth/q.width||0;
   }
  }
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
 for(const i of changes)Object.assign(clip.notes[i],output[i],{locked:false});
 clip.recipe=structuredClone(recipe);
 if(clip===bankLoop(m))redrawMusic(m);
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
 ${m.type==='seq'?'':btn('files','FolderOpen','phrases')+btn('saveClip','Cloud','saveClip')}
 </div>`;
}
function canShift(clip,delta){
 return clip.notes.every(n=>n.value+delta>=0&&n.value+delta<=127);
}
const seqShifts=[-12,-5,-3,-1,1,3,5,12];
function transposeLoop(m,delta){
 const clip=bankLoop(m);
 if(!canShift(clip,delta))return;
 musicalControl(m,'transpose',delta);
}
function pianoDisplay(m){
 const c=bankLoop(m),notes=c.notes,total=notes.reduce((s,n)=>s+n.length,0);
 const low=Math.min(115,...notes.map(n=>n.value)),range=Math.max(12,Math.max(...notes.map(n=>n.value))-low);
 let x=0;
 const bars=notes.map(n=>{
  const left=x*100/total;x+=n.length;
  const hit='<i><b style="width:'+(n.gate??97)+'%;opacity:'+(.08+.92*n.velocity/127)+'"></b></i>';
  return '<span class="'+(n.isPause?'silent':'')+'" style="left:'+left+'%;width:'+n.length*100/total+'%;bottom:'+((n.value-low)*100/range)+'%">'+(n.isPause?'':hit.repeat(n.ratchet??1))+'</span>';
 }).join('');
 const stride=Math.ceil(total/48);
 const guides=[low,low+Math.floor(range/2),range>12&&range<=16?low+12:low+range].map(p=>
  '<div class="rollGuide" style="bottom:'+((p-low)*100/range)+'%"><small>'+pitchName(p)+'</small></div>').join('');
 return '<div class="seqRoll"><div style="--grid:'+(100*stride/total)+'%">'+guides+bars+'<em></em></div></div>';
}
function paintSequence(m,view){
 const face=$('#m'+m.id+' .melody');if(!face)return;
 const bank=m.music,clock=sound.graph?.music.transports.get(m.id);
 const fallback=!view||m.paused||!bank.loops[view.index];
 const loc=fallback?locateLoop(bank,(clock?.position()||0)*8):view;
 const c=bank.loops[loc.index];
 let i=loc.i,position;
 if(fallback){
  position=loc.pos/phraseDuration(c);
  let t=loc.pos;
  i=0;while(i<c.notes.length-1&&t>=c.notes[i].length*32/c.division)t-=c.notes[i++].length*32/c.division;
 }else{
  const fraction=clamp((loc.offset+(sound.ctx.currentTime-loc.time)/loc.seconds)/loc.length,0,1);
  position=(c.notes.slice(0,i).reduce((s,n)=>s+n.length,0)+(c.notes[i]?.length||0)*fraction)*32/c.division/phraseDuration(c);
 }
 const cursor=face.querySelector('.seqRoll em');
 cursor.hidden=bank.selected!==loc.index;
 cursor.style.left=position*100+'%';
 for(const tab of face.querySelectorAll('[data-loop]')){
  const index=+tab.dataset.loop,active=index===loc.index;
  tab.classList.toggle('running',active);
  tab.style.setProperty('--played',(active?position*100:0)+'%');
  const times=bank.slots?.[index]?.plays??1;
  const count=tab.querySelector('small'),label=(active&&bank.chain?loc.pass+'/':'×')+times;
  if(count&&count.textContent!==label)count.textContent=label;
 }
 for(const step of face.querySelectorAll('.noteSlot'))step.classList.toggle('pmPlaying',!cursor.hidden&&+step.dataset.pos===i);
}
const seqLanes=new WeakMap(),writeCursors=new WeakMap();
const seqFields={length:['duration',256],ratchet:['ratchet',8],velocity:['velocity',127],gate:['noteGate',100]};
function seqFace(m){
 const clip=bankLoop(m),start=getPage(clip)*8,notes=clip.notes.slice(start,start+8);
 const lane=seqLanes.get(m)||'ratchet',max=seqFields[lane][1],at=writeCursors.get(m);
 const columns=notes.map((n,j)=>{
  const i=start+j,label=tr('step')+' '+(i+1);
  return '<div class="noteSlot" data-pos="'+i+'">'+lockButton(i,n.locked,label)+
   '<button class="pitchButton '+(n.isPause?'restPitch':'')+'" data-pitch="'+i+'" aria-label="'+label+' · '+pitchName(n.value)+'">'+pitchName(n.value)+'</button>'+
   editButton('soundStep','',label+' · '+tr('rest'),'data-step="'+i+'" aria-pressed="'+!n.isPause+'"')+
   editButton('target',i+1,label,'data-index="'+i+'" '+(at===undefined?'disabled':'aria-pressed="'+(at===i)+'"'))+'</div>';
 }).join('');
 const params=Object.entries(seqFields).map(([key,[label]])=>editButton('lane',tr(label),tr(label),'data-lane="'+key+'" aria-pressed="'+(lane===key)+'"')).join('');
 const bars=notes.map((n,j)=>{
  const v=n[lane]??(lane==='gate'?97:1),i=start+j;
  const scale=lane==='length'?Math.max(8,2*clip.division):max;
  return '<div><button class="laneBar" role="slider" aria-label="'+tr(seqFields[lane][0])+' '+(i+1)+'" aria-valuemin="1" aria-valuemax="'+max+'" aria-valuenow="'+v+'" data-column="'+i+'" style="--level:'+Math.min(100,v*100/scale)+'%"><span>'+v+(lane==='gate'?'%':'')+'</span></button>'+
   (lane==='length'?'<input type="number" aria-label="'+tr('duration')+' '+(i+1)+'" data-duration="'+i+'" name="length" min="1" max="256" value="'+v+'">':'')+'</div>';
 }).join('');
 return '<div class="pmFace melody">'+seqBank(m)+pianoDisplay(m)+'<div class="pmNotes">'+columns+'</div><div class="seqFields">'+params+'</div><div class="seqBars '+lane+'">'+bars+'</div>'+seqFoot(m)+'</div>';
}
function seqBank(m){
 const bank=m.music,i=bank.selected,letter=slotLetter(i),plays=bank.slots?.[i]?.plays??1;
 const tabs=bank.loops.map((clip,j)=>{
  const src=bank.loops.indexOf(clip);
  const link=src!==j?icon('Link2')+slotLetter(src):bank.loops.lastIndexOf(clip)!==j?icon('Link2'):'';
  return editButton('loop',slotLetter(j)+link+'<small>×'+(bank.slots?.[j]?.plays??1)+'</small>',loopName(clip,j),'data-loop="'+j+'" aria-pressed="'+(i===j)+'"');
 }).join('');
 const chain=bank.chain?'A → '+slotLetter(bank.loops.length-1):letter+' ↻';
 return '<div class="seqTabs">'+tabs+'</div><div class="pmLine seqControls">'+
  editButton('chain',chain,tr('chain'),'aria-pressed="'+bank.chain+'" '+(bank.loops.length===1?'disabled':''))+
  editButton('plays',letter+' · '+tr(plays===1?'seqOnce':'seqTimes',plays)+' ⌄',tr('seqPlayCount'))+
  btn('orderLoops','ListMusic','orderLoops')+editButton('rollCopy',icon('Copy'),tr('rollCopy'))+loopFooter(m)+
  editButton('addLoop','+ '+tr('seqLoop'),tr('addLoop'),bank.loops.length>=16?'disabled':'')+'</div>';
}
function loopClipboardActions(m,i){
 const bank=m.music,target=bank.loops[i],clip=clipClipboard?.kind==='seq'?clipClipboard:null;
 function copy(keys=null){
  clipClipboard={kind:'seq',phrase:structuredClone(target),keys};
  notice(tr('copyLoop')+' ✓',1200);
 }
 function paste(keys=clip.keys){
  const source=clip.phrase,next=structuredClone(target);
  if(keys){
   for(const key of keys){
    if(key==='loop.division')next.division=source.division;
    else copyNoteField(source,next,key.split('.')[1]);
   }
  }else{
   next.division=source.division;
   next.notes=structuredClone(source.notes);
   if(source.recipe)next.recipe=structuredClone(source.recipe);else delete next.recipe;
  }
  const loops=bank.loops.map(c=>c===target?next:c);
  if(next.notes.length<target.notes.length&&!confirmActionLoss(actionLoss([{...m,music:{...bank,loops}}])))return;
  // All linked occurrences retain their identity, names and play counts.
  if(!next.recipe)delete target.recipe;
  Object.assign(target,next);
  if(bankLoop(m)===target&&writeCursors.get(m)>=next.notes.length)writeCursors.set(m,0);
  changeMusic(m);
 }
 function special(writing){
  const fields=[['loop.division',tr('stepDivision')],...noteFields()]
   .filter(([key])=>!writing||!clip.keys||clip.keys.includes(key));
  const body=fields.map(([id,label])=>'<label class="checkRow"><input type="checkbox" name="keys" value="'+id+'" checked> '+escapeName(label)+'</label>').join('');
  const form=musicForm(tr(writing?'pasteSpecial':'copySpecial')+' · '+slotLetter(i),
   '<small class="pmWide">'+tr('seqMatch')+'</small>'+body,data=>{
    const keys=data.getAll('keys');if(!keys.length)return false;
    if(writing)paste(keys);else copy(keys);
   });
  const submit=form.querySelector('.primary');
  submit.textContent=tr(writing?'seqPaste':'copyLoop');
  form.onchange=()=>submit.disabled=!form.querySelector(':checked');
  const rhythm=['loop.division','note.isPause','note.length','note.ratchet','note.gate'];
  for(const [label,keys] of [['notes',['note.value']],['seqRhythm',rhythm]]){
   if(!fields.some(([key])=>keys.includes(key)))continue;
   const button=document.createElement('button');
   button.type='button';button.className='secondary';button.textContent=tr(label);
   button.onclick=()=>{
    for(const input of form.querySelectorAll('[name=keys]'))input.checked=keys.includes(input.value);
    form.onchange();
   };
   form.querySelector('.pmOps').append(button);
  }
 }
 return [
  {icon:'Copy',label:tr('copyLoop'),run:()=>copy()},
  {icon:'Clipboard',label:tr('seqPaste'),disabled:!clip,run:()=>paste()},
  {icon:'CopyOptions',label:tr('copySpecial'),run:()=>special(false)},
  {icon:'PasteOptions',label:tr('pasteSpecial'),disabled:!clip,run:()=>special(true)}
 ];
}
function loopOptions(m,i){
 const bank=m.music,c=bank.loops[i],title=loopName(c,i),src=bank.loops.indexOf(c);
 const rows=[{heading:title+(src!==i?' ↗ '+slotLetter(src):'')},
  {icon:'Pencil',label:tr('rename'),run:()=>askTitle(tr('rename'),title,name=>{
   c.name=name;modal.close();changeMusic(m);
  })},
  {icon:'SlidersHorizontal',label:tr('seqSettings'),run:()=>configureLoop(m,i)},
  null,...loopClipboardActions(m,i),null,
  {icon:'Cloud',label:tr('seqSaveLibrary'),run:()=>saveClipDialog(m,null,i)},
  {icon:'Download',label:tr('seqExport'),run:()=>downloadPM(title,clipDocument(c,title))},null];
 if(src!==i)rows.push({icon:'Unplug',label:tr('seqUnlink'),run:()=>unlinkOccurrence(m,i)});
 rows.push({icon:'Trash2',label:tr('seqDelete'),disabled:bank.loops.length===1,run:()=>removeOccurrence(m,i)});
 return rows;
}
function sequenceMenu(m,b,rows,count=false){
 let box=$('#quickActions');
 if(!box){box=document.createElement('div');box.id='quickActions';box.popover='auto';document.body.append(box)}
 box.replaceChildren();
 for(const row of rows){
  if(!row){box.append(document.createElement('hr'));continue}
  const button=document.createElement('button');
  if(row.icon)button.innerHTML=icon(row.icon);
  button.append(row.label);button.disabled=!!row.disabled;
  button.onclick=()=>{box.hidePopover();row.run()};
  box.append(button);
 }
 if(count){
  const field=document.createElement('input'),ok=document.createElement('button');
  field.type='number';field.min=1;field.max=999;field.required=true;field.placeholder=tr('seqOther');field.setAttribute('aria-label',tr('seqPlayCount'));
  ok.textContent='OK';ok.onclick=()=>{if(field.reportValidity()){box.hidePopover();count(+field.value)}};
  field.onkeydown=e=>{if(e.key==='Enter')ok.click()};box.append(field,ok);
 }
 const r=b.getBoundingClientRect();showQuickBox(box,{clientX:r.left,clientY:r.bottom});
}
function seqMenu(m,b){
 const bank=m.music,i=bank.selected,letter=slotLetter(bank.loops.indexOf(bankLoop(m)));
 if(b.dataset.music==='transposeMenu')return sequenceMenu(m,b,seqShifts.map(v=>({
  label:(v>0?'+':'')+v,disabled:!canShift(bankLoop(m),v),run:()=>transposeLoop(m,v)
 })));
 if(b.dataset.music==='addLoop')return sequenceMenu(m,b,[
  {label:tr('seqSilent'),icon:'Plus',run:()=>addOccurrence(m,'empty')},
  {label:tr('seqCopy',letter),icon:'Copy',run:()=>addOccurrence(m,'copy')},
  {label:tr('seqLink',letter),icon:'Link2',run:()=>addOccurrence(m,'link')},null,
  {label:tr('seqFromLibrary'),icon:'FolderOpen',run:()=>phraseLibrary(m)},
  {label:tr('seqImport'),icon:'Upload',run:()=>importFile(m)}
 ]);
 if(b.dataset.music==='plays'){
  const choose=v=>musicalControl(m,'plays.'+i,v);
  return sequenceMenu(m,b,[1,2,3,4,8].map(n=>({label:tr(n===1?'seqOnce':'seqTimes',n),run:()=>choose(n)})),choose);
 }
}

function seqFoot(m){
 const at=writeCursors.get(m),c=bankLoop(m);
 const timing=seqLanes.get(m)==='length'?'<small class="seqSummary">'+c.notes.reduce((s,n)=>s+n.length,0)+' × 1/'+c.division+'</small>':'';
 return '<div class="seqFoot">'+editButton('transposeMenu',tr('transpose')+' ⌄',tr('transpose'))+
  '<span>'+tr('seqRotate')+'</span>'+editButton('rotate','←',tr('seqLeft'),'data-dir="-1"')+editButton('rotate','→',tr('seqRight'),'data-dir="1"')+
  (at===undefined?timing:editButton('writeRest',tr('seqRest'),tr('seqRest')))+
  editButton('write','● '+tr('stepWrite')+(at===undefined?'':' · '+(at+1)),tr('stepWrite'),'aria-pressed="'+(at!==undefined)+'"')+'</div>';
}
let writingSequence;
function toggleWriting(m){
 const old=writingSequence;
 if(old){writeCursors.delete(old);if(byId(old.id)===old)redrawMusic(old)}
 writingSequence=old===m?null:m;
 if(writingSequence){writeCursors.set(m,getPage(bankLoop(m))*8);redrawMusic(m)}
}
function writeSequenceNote(value){
 const m=writingSequence;
 if(!m||byId(m.id)!==m||!$('#m'+m.id+' .melody'))return false;
 const c=bankLoop(m),i=writeCursors.get(m)%c.notes.length,n=c.notes[i];
 n.isPause=value===null;
 if(value!==null)n.value=value;
 const next=(i+1)%c.notes.length;
 writeCursors.set(m,next);pageIndex.set(c,Math.floor(next/8));
 changeMusic(m);return true;
}

function initStepControls(){
 rack.addEventListener('wheel',e=>{
  const rail=e.target.closest('.seqTabs');if(!rail||e.ctrlKey||rail.scrollWidth<=rail.clientWidth)return;
  rail.scrollLeft+=Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY;
  e.stopPropagation();e.preventDefault();
 },{capture:true,passive:false});
 let drag;
 function set(m,i,value){
  const lane=seqLanes.get(m)||'ratchet';
  musicalControl(m,lane+'.'+m.music.selected+'.'+i,value);
 }
 function slide(e){
  const {m,rect,start,max}=drag;
  const i=start+clamp(Math.floor((e.clientX-rect.left)*8/rect.width),0,7);
  const v=clamp(Math.ceil((rect.bottom-e.clientY)*max/rect.height),1,max);
  if(!bankLoop(m).notes[i]||drag.i===i&&drag.v===v)return;
  const from=drag.i??i;
  for(let j=Math.min(from,i);j<=Math.max(from,i);j++)set(m,j,from===i?v:Math.round(drag.v+(v-drag.v)*(j-from)/(i-from)));
  drag.i=i;drag.v=v;
 }
 rack.addEventListener('pointerdown',e=>{
  const bar=e.target.closest('.laneBar');if(!bar||e.button||!e.isPrimary)return;
  e.preventDefault();e.stopPropagation();
  const m=modOf(bar),c=bankLoop(m),lane=seqLanes.get(m)||'ratchet';
  const rect=bar.getBoundingClientRect(),row=bar.closest('.seqBars').getBoundingClientRect();
  drag={m,id:e.pointerId,start:getPage(c)*8,rect:{bottom:rect.bottom,height:rect.height,left:row.left,width:row.width},max:lane==='length'?Math.max(8,c.division*2):seqFields[lane][1]};
  rack.setPointerCapture(e.pointerId);slide(e);
 },true);
 rack.addEventListener('pointermove',e=>{if(drag?.id===e.pointerId)slide(e)});
 for(const type of ['pointerup','pointercancel','lostpointercapture'])rack.addEventListener(type,e=>{if(drag?.id===e.pointerId)drag=null});
 rack.addEventListener('keydown',e=>{
  const bar=e.target.closest('.laneBar');
  if(!bar||!['ArrowUp','ArrowDown'].includes(e.key))return;
  e.preventDefault();const m=modOf(bar),i=+bar.dataset.column;
  set(m,i,clamp(+bar.getAttribute('aria-valuenow')+(e.key==='ArrowUp'?1:-1),1,+bar.getAttribute('aria-valuemax')));
  $('#m'+m.id+' [data-column="'+i+'"]')?.focus({preventScroll:true});
 });
 rack.addEventListener('input',e=>{
  const input=e.target;if(!input.matches('[data-duration]')||!input.value||!input.validity.valid)return;
  const m=modOf(input),i=+input.dataset.duration;
  set(m,i,+input.value);
 });
 rack.addEventListener('change',e=>{if(e.target.matches('[data-duration]'))e.target.value=bankLoop(modOf(e.target)).notes[+e.target.dataset.duration].length});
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
function appendClip(m,c){
 if(m.music.loops.length>=16)return notice(tr('limitLoops'));
 if(m.type==='drums'){
  const n=Math.max(...c.rows.map(r=>r.channel));
  if(n>m.lanes)return expandDrum(m,n,()=>{m.music.selected=m.music.loops.push(fitRows(structuredClone(c),n))-1});
  c=fitRows(structuredClone(c),m.lanes);
 }
 m.music.selected=m.music.loops.push(structuredClone(c))-1;
 if(m.type==="seq")sequenceSlots(m.music);
 modal.close();changeMusic(m);
}
function configureLoop(m,index=m.music.selected){
 const bank=m.music,c=bank.loops[index],seq=m.type==='seq';
 const ops=seq?'':editButton('duplicate',tr('duplicate'),tr('duplicate'))+
  editButton('clipCopy',tr('copyLoop'),tr('copyLoop'))+
  editButton('clipPaste',tr('pasteLoop'),tr('pasteLoop'),clipClipboard?.kind===m.type?'':'disabled')+
  (bank.loops.length>1?btn('deleteLoop','Trash2','removeClip'):'');
 // Recover the original tail when typing a multi-digit length, e.g. 16 → 1 → 12.
 const original=structuredClone(c);
 const form=liveForm(seq?tr('seqSettings')+' · '+slotLetter(index):tr('loopSetup'),(seq?'':`<label class="pmWide">${tr('sequence')}<input type="text" name="name" maxlength="80" value="${escapeName(loopText(m))}"></label>`)+
 numberField('count','steps',countClip(c),1,c.kind==='drums'?128:64)+selectField('division','speed',c.division,(c.kind==='drums'?[2,4,8,16,32,64]:[2,4,8,16,32]).map(v=>[v,'1/'+v]))+
 (seq?'':checkField('chain','chain',bank.chain)),f=>{
  const previous=c.division;
  if(!seq){c.name=f.get('name').trim();bank.chain=f.has('chain')}
  c.division=+f.get('division');
  if(previous!==c.division)momentsPanel.take(m,'division.'+index);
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
 if(seq)return;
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
 if(action==='rollCopy'){rollClipboard=scoreFromSequence(m.music);notice(tr('rollCopied'));return}
 if(action==='orderLoops')return showLoopOrder(m);
 if(action==='recipe'||action==='bank')return musicTypes.get(m.type).cartridge(m);
 if(!m.music.loops)return musicTypes.get(m.type).click?.(m,d);
 const c=bankLoop(m);
 if(m.type==='seq'&&['addLoop','plays','transposeMenu'].includes(action))return seqMenu(m,b);
 if(action==='loop'){
  if(writeCursors.has(m))writeCursors.set(m,getPage(m.music.loops[+d.loop])*8);
  musicalControl(m,'loop',+d.loop);
 }
 else if(action==='addLoop')appendClip(m,musicTypes.get(m.type).empty(c));
 else if(action==='chain')musicalControl(m,'chain',!m.music.chain);
 else if(action==='configure')configureLoop(m);
 else if(action==='prev'||action==='next'){
  const pages=Math.ceil(countClip(c)/pageSteps(c));pageIndex.set(c,(getPage(c)+pages+(action==='next'?1:-1))%pages);if(writeCursors.has(m))writeCursors.set(m,getPage(c)*8);redrawMusic(m);
 }
 else if(action==='protect'||action==='soundStep'){
  const n=c.notes[+(d.key??d.step)];
  const k=action==='protect'?'locked':'isPause';
  musicalControl(m,k+'.'+m.music.selected+'.'+(d.key??d.step),!n[k]);
 }
 else if(action==='lane'){seqLanes.set(m,d.lane);redrawMusic(m)}
 else if(action==='rotate')musicalControl(m,'rotate',+d.dir);
 else if(action==='write')toggleWriting(m);
 else if(action==='writeRest')writeSequenceNote(null);
 else if(action==='target'){writeCursors.set(m,+d.index);redrawMusic(m)}
 else if(action==='saveClip')saveClipDialog(m);
 else if(action==='files')phraseLibrary(m);
 else musicTypes.get(m.type).click?.(m,d,e);
}
musicTypes.set('seq',{signal:'notes',create:()=>newBank(newPhrase()),read:r=>readBank(r,'seq'),
 size:m=>[510,590],face:seqFace,paint:paintSequence,play:playMelody,
 empty:c=>({...newPhrase(),division:c.division,notes:c.notes.map(()=>noteAt(60,true))})});
