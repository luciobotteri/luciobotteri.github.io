'use strict';
// Each docked assembly moves as one rigid body. Resolve the contact front
// first. A placed body never moves twice, even if a chain closes on itself.
function settleDesk(priority=[],paintNow=false){
 if(window.workshop)return;
 alignMounts(patch());
 const gap=56,units=new Map(),placed=[];
 for(const m of visibleItems()){
  const owner=attached(patch(),m)?.from??m.id;
  if(!units.has(owner))units.set(owner,[]);
  const [x,y]=pos(m),[w,h]=size(m);
  units.get(owner).push({m,x,y,w,h});
 }
 const waiting=[...units.values()];
 function collision(a,b,x=0,y=0){
  return a.x+x<b.x+b.w+gap-.001&&b.x<a.x+x+a.w+gap-.001&&
         a.y+y<b.y+b.h+gap-.001&&b.y<a.y+y+a.h+gap-.001;
 }
 function offset(parts,axis,sign){
  const length=axis==='x'?'w':'h';
  let delta=0,previous;
  do{
   previous=delta;
   for(const a of parts)for(const b of placed){
    if(collision(a,b,axis==='x'?delta:0,axis==='y'?delta:0))
     delta=b[axis]-a[axis]+(sign>0?b[length]+gap:-a[length]-gap);
   }
  }while(delta!==previous);
  return axis==='x'?[delta,0]:[0,delta];
 }
 const preferred=new Set(priority);
 for(let i=waiting.length-1;i>=0;i--)
  if(waiting[i].some(r=>preferred.has(r.m)))placed.push(...waiting.splice(i,1)[0]);
 const queue=[];
 let cursor=0;
 while(waiting.length||queue.length){
  for(;cursor<placed.length;cursor++){
   const b=placed[cursor];
   for(let i=waiting.length-1;i>=0;i--)
    if(waiting[i].some(a=>collision(a,b)))queue.push(waiting.splice(i,1)[0]);
  }
  if(!queue.length){if(waiting.length)placed.push(...waiting.shift());continue}
  const parts=queue.shift();
   const distance=([x,y])=>Math.abs(x)+Math.abs(y);
   const [dx,dy]=[offset(parts,'x',1),offset(parts,'x',-1),offset(parts,'y',1),offset(parts,'y',-1)]
    .sort((a,b)=>distance(a)-distance(b))[0];
   for(const r of parts){
    move(r.m,r.x+=dx,r.y+=dy);
    const el=paintNow&&$('#m'+r.m.id);
    if(el){el.style.left=r.x+'px';el.style.top=r.y+'px'}
   }
  placed.push(...parts);
 }
}
