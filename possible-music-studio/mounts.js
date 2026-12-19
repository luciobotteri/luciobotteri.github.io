'use strict';
// A dock is a placement constraint on a real link. There is only one audio route.
function mountable(part,l){
 if(!l||!['kitIn','fire'].includes(l.port))return false;
 const a=part.items.find(m=>m.id===l.from),b=part.items.find(m=>m.id===l.to);
 return a?.type==='drums'&&b?.type===(l.port==='fire'?'envelope':'drumKit');
}
function occupiedMount(part,l){
 return part.links.some(other=>other!==l&&other.dock&&other.from===l.from&&(other.source||'send')===(l.source||'send'));
}
function attached(part,m){
 return part.links.find(l=>l.to===m.id&&l.dock);
}
function movingSet(items){
 const ids=new Set(items.map(x=>x.id));
 for(const l of patch().links)if(l.dock&&ids.has(l.to))ids.add(l.from);
 for(const l of patch().links)if(l.dock&&ids.has(l.from))ids.add(l.to);
 return visibleItems().filter(x=>ids.has(x.id));
}
function alignMounts(part){
 if(!part.links.some(l=>l.dock))return;
 const map=new Map(part.items.map(m=>[m.id,m]));
 for(const l of part.links)if(l.dock){
  const host=map.get(l.from),child=map.get(l.to);
  for(const small of [false,true]){
   const [w,h]=dimensions(host,small);
   const x=small?'cx':'x',y=small?'cy':'y';
   if(child.type==='drumKit'){
    child[x]=host[x]+w+(small?80:60);child[y]=host[y]+(h-dimensions(child,small)[1])/2;
   }else{
    const index=Number(l.source.slice(4));
    child[x]=host[x]+w*(index+1)/9-mountedSize(small)[0]/2;
    child[y]=host[y]+h+(small?60:44);
   }
  }
 }
}
const mountedSize=small=>[small?50:74,small?90:78];

// Only the link knows whether its endpoints can make physical contact.
function canChangeMount(l){
 return !inside()&&mountable(state,l)&&(l.dock||!occupiedMount(state,l));
}
function mountContact(l,a,b,color){
 const vertical=l.port==='fire',title=linkTitle(l);
 const length=vertical?b[1]-a[1]:b[0]-a[0];
 const x=(a[0]+b[0])/2,y=(a[1]+b[1])/2;
 const paint='translate('+x+' '+y+')'+(vertical?' rotate(90)':'');
 const inset=vertical?0:17; // Keep the sequencer's shared KIT OUT jack accessible.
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
 const border=24,foot=compact?75:80;
 const pan=(origin,extent,limit)=>extent<=limit-border?
  clamp(origin,border,limit-extent)-origin:0;
 scene.x+=pan(x*scene.z+scene.x,w*scene.z,$field.clientWidth-border);
 scene.y+=pan(y*scene.z+scene.y,h*scene.z,$field.clientHeight-foot);
 apply();save();
}
function releasePart(m,host){
  for(const small of [false,true]){
   const x=small?'cx':'x',y=small?'cy':'y';
   const [w,h]=dimensions(host,small);
   if(m.type==='drumKit')m[x]=host[x]+w+100;
   else {m[x]+=mountedSize(small)[0]/2-75;m[y]=host[y]+h+159}
   const [cw,ch]=dimensions(m,small);
   for(const other of active().filter(o=>o!==m).sort((a,b)=>a[y]-b[y])){
    const [ow,oh]=other.type==='envelope'&&attached(state,other)?mountedSize(small):dimensions(other,small);
    if(m[x]+cw+18>other[x]&&m[x]<other[x]+ow+18&&m[y]+ch+18>other[y]&&m[y]<other[y]+oh+18)m[y]=other[y]+oh+30;
   }
  }
}
function mountWires(m,keys){
 return keys.filter(k=>!patch().links.some(l=>l.dock&&
  (l.to===m.id&&l.port===k||l.from===m.id&&l.source===k&&k.startsWith('trig'))));
}
function dockedEnvelope(m,l){
 return '<div class="mountedEnv"><button data-menu class="caption" title="'+moduleName(m)+'">'+(m.alias?moduleName(m):'AD '+(+l.source.slice(4)+1))+
  '</button><div class="envState"><svg viewBox="0 0 42 17"><path d="M1 16L4 1Q9 15 41 16" stroke="currentColor" fill="none" stroke-width="2"/></svg>'+quickMode(m)+'</div></div>';
}
function addStandardParts(project,drum,kit){
 let serial=1+Math.max(0,...definitions(project.items).filter(m=>m.type==='envelope').map(m=>m.n));
 for(const row of bankLoop(drum).rows){
  const env=make(project.next++,'envelope',serial++,0,0,0,0);
  project.items.push(env);
  project.links.push({id:project.next++,from:drum.id,to:env.id,port:'fire',source:'trig'+(row.channel-1),dock:true});
 }
 project.links.find(l=>l.from===drum.id&&l.to===kit.id&&l.port==='kitIn').dock=true;
 alignMounts(project);
}
function buyMachine(drop){
 const cost=types.drumMachine.price;
 const nextN=type=>1+Math.max(0,...definitions(state.items).filter(m=>m.type===type).map(m=>m.n));
 const drum=make(state.next++,'drums',nextN('drums'),0,0,0,0);
 const kit=make(state.next++,'drumKit',nextN('drumKit'),0,0,0,0);
 for(const small of [false,true]){
  const x=small?'cx':'x',y=small?'cy':'y';
  const [w,h]=dimensions(drum,small);
  const point=small===compact?drop:null;
  drum[x]=point?point[0]-w/2:0;
  drum[y]=point?point[1]-h/2:0;
  for(const other of active().sort((a,b)=>a[y]-b[y])){
   const [ow,oh]=dimensions(other,small);
   if(drum[x]+w+320>other[x]&&drum[x]<other[x]+ow+36&&drum[y]+h+160>other[y]&&drum[y]<other[y]+oh+36)drum[y]=other[y]+oh+60;
  }
 }
 state.items.push(drum,kit);
 state.links.push({id:state.next++,from:drum.id,to:kit.id,port:'kitIn'});
 addStandardParts(state,drum,kit);state.cash-=cost;
 clearSelection();sound.sync();setTab('desk');fit();save();
}
// A catalogue assembly is never serialized as a synthetic item.
module('drumMachine','phrases',types.drums.price+types.drumKit.price+4*types.envelope.price,'Drum',{}, {tone:'green',assembly:true});
