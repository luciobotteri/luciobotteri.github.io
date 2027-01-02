'use strict';
// A dock is a placement constraint on a real link. There is only one audio route.
const kitContact=l=>!!l.dock&&/^hit[0-7]$/.test(l.port);
function kitJoint(m,part=patch()){
 return part.links.find(l=>kitContact(l)&&(l.from===m.id||l.to===m.id));
}
function mountable(part,l){
 if(!l)return false;
 const a=part.items.find(m=>m.id===l.from),b=part.items.find(m=>m.id===l.to);
 if(!isDrumSource(a))return false;
 if(l.port==='fire')return a.type==='drums'&&isEnv(b);
 return isKit(b)&&kitContact(l)&&l.source==='trig'+l.port.slice(3)&&a.lanes===b.lanes;
}
function occupiedMount(part,l){
 return part.links.some(other=>other!==l&&other.dock&&other.from===l.from&&other.source===l.source&&kitContact(other)===kitContact(l));
}
function attached(part,m){
 return part.links.find(l=>l.to===m.id&&l.dock);
}
function movingSet(items){
 const ids=new Set(items.map(x=>x.id));
 for(const m of items)if(m.type==='pianoRoll')for(const v of rollStack(m))ids.add(v.id);
 for(const l of patch().links)if(l.dock&&ids.has(l.to))ids.add(l.from);
 for(const l of patch().links)if(l.dock&&ids.has(l.from))ids.add(l.to);
 return visibleItems().filter(x=>ids.has(x.id));
}
function alignMounts(part){
 for(const m of part.items)if(m.type==='pianoRoll'&&!m.rollDockTop&&m.linkBottom){
  let y=m.y;
  for(const v of rollStack(m,part)){v.x=m.x;v.y=y;y+=dimensions(v)[1]}
 }
 if(!part.links.some(l=>l.dock))return;
 const map=new Map(part.items.map(m=>[m.id,m]));
 for(const l of part.links)if(l.dock){
  const host=map.get(l.from),child=map.get(l.to);
  const [w,h]=dimensions(host);

  if(isKit(child)){
   child.x=host.x+w;child.y=host.y;
  }else{
   const index=Number(l.source.slice(4));
   child.x=host.x+w*(index+1)/9-mountedSize()[0]/2;
   child.y=host.y+h+44;
  }
 }
}
const mountedSize=()=>[74,102];

// Only the link knows whether its endpoints can make physical contact.
function canChangeMount(l){
 return !kitContact(l)&&!inside()&&mountable(state,l)&&(l.dock||!occupiedMount(state,l));
}
function mountContact(l,a,b,color){
 const vertical=l.port==='fire',title=linkTitle(l);
 const length=vertical?b[1]-a[1]:b[0]-a[0];
 const x=(a[0]+b[0])/2,y=(a[1]+b[1])/2;
 const paint='translate('+x+' '+y+')'+(vertical?' rotate(90)':'');
 const inset=0;
 return '<g transform="'+paint+'" style="--contact:'+color+'">'+
  '<rect class="hit joint" '+linkAttributes(l,title)+' x="'+(inset-length/2)+'" y="-25" width="'+(length-inset)+'" height="50" rx="6"><title>'+title+'</title></rect>'+
  '<g class="jointBody" aria-hidden="true">'+
   '<path stroke="currentColor" stroke-width="9" d="M'+(-length/2)+' 0H'+length/2+'"/>'+
   '<rect x="-13" y="-10" width="26" height="20" rx="4" fill="currentColor"/>'+
   '<path d="M-5 -5V5M0 -5V5M5 -5V5" stroke="var(--face)" stroke-linecap="round" stroke-width="2.2"/>'+
  '</g></g>';
}
function applyMount(id,action){
 if(inside())return;
 const l=state.links.find(x=>x.id===+id);
 if(!mountable(state,l))return;
 const m=byId(l.to),host=byId(l.from);
 if(action==='attach'){
  if(l.dock||occupiedMount(state,l))return;
  l.dock=true;
 }else{
  if(!l.dock)return;
  delete l.dock;
  // Leave the other end of every cable, including the envelope output, alone.
  if(action==='undock'){
   state.links=state.links.filter(x=>x!==l);sound.cable(l,false);
  }
  releasePart(m,host);
 }
 refresh();
 // Keep the current scale and bring the moved part into view if needed.
 const [x,y]=pos(m),[w,h]=size(m);
 const border=24,foot=phone()?75:80;
 const pan=(origin,extent,limit)=>extent<=limit-border?
  clamp(origin,border,limit-extent)-origin:0;
 scene.x+=pan(x*scene.z+scene.x,w*scene.z,$field.clientWidth-border);
 scene.y+=pan(y*scene.z+scene.y,h*scene.z,$field.clientHeight-foot);
 apply();save();
}
function releasePart(m,host){
  const [w,h]=dimensions(host);
  if(isKit(m))m.x=host.x+w+100;
  else {m.x+=mountedSize()[0]/2-75;m.y=host.y+h+159}
  const [cw,ch]=dimensions(m);
  for(const other of active().filter(o=>o!==m).sort((a,b)=>a.y-b.y)){
   const [ow,oh]=isEnv(other)&&attached(state,other)?mountedSize():dimensions(other);
   if(m.x+cw+18>other.x&&m.x<other.x+ow+18&&m.y+ch+18>other.y&&m.y<other.y+oh+18)m.y=other.y+oh+30;
  }
}
function mountWires(m,keys){
 if(isKit(m)&&kitJoint(m))return keys.filter(k=>k.startsWith('send'));
 if(isEnv(m)&&attached(patch(),m))return ['send'];
 return keys.filter(k=>!patch().links.some(l=>l.dock&&!kitContact(l)&&
  (l.to===m.id&&l.port===k||l.from===m.id&&l.source===k&&k.startsWith('trig'))));
}
function dockedEnvelope(m,l){
 return '<div class="mountedEnv"><button data-menu class="caption" title="'+moduleName(m)+'">'+(m.alias?moduleName(m):(m.type==='ahdsr'?'AHDSR ':'AD ')+(+l.source.slice(4)+1))+
  '</button>'+smallShape(m)+quickMode(m)+'</div>';
}
function wireRows(project,seq,kit,dock=false){
 for(let i=0;i<Math.min(seq.lanes,kit.lanes);i++){
  const source='trig'+i,port='hit'+i;
  let l=project.links.find(l=>l.from===seq.id&&l.source===source&&l.to===kit.id&&l.port===port);
  if(!l){l={id:project.next++,from:seq.id,to:kit.id,source,port};project.links.push(l)}
  if(dock)l.dock=true;
 }
 return kit;
}
function addStandardParts(project,seq,kit){
 wireRows(project,seq,kit,true);
 alignMounts(project);
}
function dockCandidate(d){
 if(d.m.type==='pianoRoll')return rollDockCandidate(d);
 if(inside()||d.targets.length!==1||d.toggle||!isPercussion(d.m)||kitJoint(d.m))return;
 let nearest,dist=Infinity;
 for(const other of active()){
  if(!isPercussion(other)||isKit(other)===isKit(d.m)||kitJoint(other))continue;
  const [seq,kit]=isDrumSource(d.m)?[d.m,other]:[other,d.m];
  const dx=kit.x-seq.x-dimensions(seq)[0],dy=kit.y-seq.y;
  if(dx< -36||dx>80||Math.abs(dy)>36||Math.hypot(dx,dy)>=dist)continue;
  const wires=state.links.filter(l=>l.from===seq.id||l.to===kit.id);
  if(wires.some(l=>l.from!==seq.id||l.to!==kit.id||l.source!=='trig'+l.port.slice(3)||l.dock))continue;
  nearest={seq,kit,wires};dist=Math.hypot(dx,dy);
 }
 return nearest;
}
function previewJoint(d){
 d.join=dockCandidate(d);
 if(!d.join)return;
 if(d.join.upper){
  const {upper,lower}=d.join;
  for(const v of [upper,lower])$('#m'+v.id).classList.add('joining');
  const x=upper.x+rollLinkX,y=upper.y+dimensions(upper)[1];
  svg.insertAdjacentHTML('beforeend','<path class="wire jointPreview" stroke="var(--violet)" stroke-dasharray="6 5" d="M'+x+' '+y+' L'+(lower.x+rollLinkX)+' '+lower.y+'"/>');
  return;
 }
 const {seq,kit,wires}=d.join;
 // Keep the pending links visible even when the pointer crosses the seam.
 const gap=kit.x-seq.x-dimensions(seq)[0];
 if(gap<44){
  d.m.x+=(d.m===kit?1:-1)*(44-gap);
  $('#m'+d.m.id).style.left=d.m.x+'px';
  cables();
 }
 const count=Math.max(seq.lanes,kit.lanes);
 for(let i=0;i<count;i++){
  const source='trig'+i;if(wires.some(l=>l.source===source))continue;
  const x=seq.x+dimensions(seq)[0],y=seq.y+122+44*i,b=kit.y+122+44*i;
  const mid=(x+kit.x)/2;
  svg.insertAdjacentHTML('beforeend','<path class="wire jointPreview" stroke="var(--green)" stroke-dasharray="6 5" d="M'+x+' '+y+' C'+mid+' '+y+' '+mid+' '+b+' '+kit.x+' '+b+'"/>');
 }
 for(const m of [seq,kit])$('#m'+m.id).classList.add('joining');
}
function clearJointPreview(){
 for(const el of all('.joining'))el.classList.remove('joining');
 for(const el of all('.jointPreview'))el.remove();
}
function joinDrop(d){
 const {seq,kit}=d.join;
 const x=d.m===seq?kit.x-dimensions(seq)[0]:seq.x,y=d.m===seq?kit.y:seq.y;
 // Restore the pre-drag bank before asking. Escape, backdrop and Cancel are identical.
 restoreDrag(d,true);cables();
 resizePercussion([seq,kit],Math.max(seq.lanes,kit.lanes),()=>{
  seq.x=x;seq.y=y;addStandardParts(state,seq,kit);
 },true);
}
function resizePercussion(items,n,after,joining=false){
 if(n>8||inside())return;
 const delta=items.reduce((sum,m)=>sum+pricing.getPrice(m.type,{lanes:n})-price(m),0);
 const cost=deskCost(delta);
 function commit(){
  if(cost>state.cash||items.some(m=>byId(m.id)!==m))return;
  state.cash-=cost;
  for(const m of items)setLanes(m,n);
  after?.();
  settleDesk(items);sound.sync();refresh();save();
 }
 if(!delta)return commit();
 const summary=items.filter(m=>m.lanes<n).map(m=>'<p>'+tr(m.type)+'　'+m.lanes+' → '+n+costLabel(deskCost(pricing.getPrice(m.type,{lanes:n})-price(m)))+'</p>').join('');
 dialog(tr(joining?'matchRows':'expandRows'),(joining?'<p>'+tr('matchHint')+'</p>':'')+summary+
  (cost>state.cash?'<p>'+tr('noRowCash')+'</p>':'')+'<div class="actions"><button class="secondary" data-close>'+tr('cancel')+'</button><button class="primary" id="confirmRows" '+(cost>state.cash?'disabled':'')+'>'+tr('add')+costLabel(cost)+'</button></div>');
 $('#confirmRows').onclick=()=>{modal.close();commit()};
}
function expandDrum(m,n=m.lanes+1,after){
 const joint=kitJoint(m);
 resizePercussion(joint?[byId(joint.from),byId(joint.to)]:[m],n,()=>{
  if(joint)wireRows(state,byId(joint.from),byId(joint.to),true);
  after?.();
 });
}
function openKitJoint(link){
 if(!link||inside())return;
 const seq=byId(link.from),kit=byId(link.to);
 dialog(tr('detachKit'),'<div class="linkOptions"><button class="secondary" id="keepTriggers">'+icon('Cable')+tr('keepTriggers')+'</button><button class="secondary danger" id="removeTriggers">'+icon('Unplug')+tr('removeTriggers')+'</button></div><div class="actions"><button data-close>'+tr('cancel')+'</button></div>');
 function release(keep){
  modal.close();
  const wires=new Set(state.links.filter(l=>kitContact(l)&&l.from===seq.id&&l.to===kit.id));
  if(keep)for(const l of wires)delete l.dock;
  else state.links=state.links.filter(l=>!wires.has(l));
  releasePart(kit,seq);settleDesk([seq,kit]);sound.sync();refresh();save();
 }
 $('#keepTriggers').onclick=()=>release(true);
 $('#removeTriggers').onclick=()=>release(false);
}
function buyMachine(drop){
 const cost=deskCost(pricing.getPrice('drumMachine'));
 const nextN=type=>1+Math.max(0,...definitions(state.items).filter(m=>m.type===type).map(m=>m.n));
 const drum=make(state.next++,'drums',nextN('drums'),0,0,0,0);
 const kit=make(state.next++,'drumKit',nextN('drumKit'),0,0,0,0);
 {
  const [w,h]=dimensions(drum);
  const point=drop;
  drum.x=point?point[0]-w/2:0;
  drum.y=point?point[1]-h/2:0;
  if(!point)for(const other of active().sort((a,b)=>a.y-b.y)){
   const [ow,oh]=dimensions(other);
   if(drum.x+w+320>other.x&&drum.x<other.x+ow+36&&drum.y+h+160>other.y&&drum.y<other.y+oh+36)drum.y=other.y+oh+60;
  }
 }
 state.items.push(drum,kit);

 addStandardParts(state,drum,kit);settleDesk([drum]);state.cash-=cost;
 clearSelection();sound.sync();setTab('desk');fit();save();
}
// A catalogue assembly is never serialized as a synthetic item.
module('drumMachine','phrases','Drum',{}, {group:'beat',tone:'green',assembly:true});
