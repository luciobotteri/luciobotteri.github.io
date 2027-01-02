'use strict';
const deskGap=28;
const contactEpsilon=.001;
// A forbidden rectangle describes translations that put a within b's clearance.
function blockedArea(a,b){
 return {left:b.x-a.x-a.w-deskGap,right:b.x+b.w+deskGap-a.x,
         top:b.y-a.y-a.h-deskGap,bottom:b.y+b.h+deskGap-a.y};
}
function overlapsAt(v,min,max){return min+contactEpsilon<v&&v<max-contactEpsilon}
function collision(a,b){
 const r=blockedArea(a,b);
 return overlapsAt(0,r.left,r.right)&&overlapsAt(0,r.top,r.bottom);
}
// Find the nearest free translation of the whole body. The closest point
// outside the union lies on x=0 or a vertical edge. At each such x, merge
// blocked vertical spans and leave the span containing zero by its nearer end.
function resolvePush(parts,placed){
 const blocks=[],xs=new Set([0]);
 for(const a of parts)for(const b of placed){
  const r=blockedArea(a,b);
  blocks.push(r);xs.add(r.left);xs.add(r.right);
 }
 blocks.sort((a,b)=>a.top-b.top);
 let best=Infinity,moveBy;
 for(const x of xs){
  if(x*x>=best)continue;
  let top=Infinity,bottom=-Infinity;
  for(const r of blocks){
   if(!overlapsAt(x,r.left,r.right))continue;
   if(r.top>=bottom-contactEpsilon){
    if(bottom>contactEpsilon||r.top>=-contactEpsilon)break;
    top=r.top;
   }
   bottom=Math.max(bottom,r.bottom);
  }
  const y=bottom<=contactEpsilon?0:-top<bottom?top:bottom;
  const distance=x*x+y*y;
  if(distance<best){best=distance;moveBy=[x,y]}
 }
 return moveBy;
}

// Each docked assembly moves as one rigid body. Resolve the contact front
// first. A placed body never moves twice, even if a chain closes on itself.
function settleDesk(priority=[],paintNow=false){
 if(window.workshop)return;
 alignMounts(patch());
 const units=new Map(),placed=[];
 for(const m of visibleItems()){
  const owner=m.rollDockTop?rollStack(m)[0].id:attached(patch(),m)?.from??m.id;
  if(!units.has(owner))units.set(owner,[]);
  const [x,y]=pos(m),[w,h]=size(m);
  units.get(owner).push({m,x,y,w,h});
 }
 const waiting=[...units.values()];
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
  const [dx,dy]=resolvePush(parts,placed);
  for(const r of parts){
   move(r.m,r.x+=dx,r.y+=dy);
   const el=paintNow&&$('#m'+r.m.id);
   if(el){el.style.left=r.x+'px';el.style.top=r.y+'px'}
  }
  placed.push(...parts);
 }
}

function restoreDrag(d,all=false){
 for(const {item,x,y} of d.origins){
  if(!all&&d.moving.has(item)||x===item.x&&y===item.y)continue;
  move(item,x,y);
  const el=$('#m'+item.id);el.style.left=x+'px';el.style.top=y+'px';
 }
}
function previewMove(d,alt){
 clearJointPreview();
 const live=pushLive!==alt&&!dockCandidate(d);
 if(d.live&&!live)restoreDrag(d);
 d.live=live;
 let overlap=false;
 if(live)settleDesk([...d.moving],true);
 else{
  const box=m=>{const [w,h]=size(m);return {x:m.x,y:m.y,w,h}};
  const fixed=visibleItems().filter(m=>!d.moving.has(m)).map(box);
  overlap=d.targets.some(({item})=>{const b=box(item);return fixed.some(f=>collision(b,f))});
 }
 for(const t of d.targets)t.el.classList.toggle('overlapping',overlap);
 cables();previewJoint(d);
}
for(const event of ['keydown','keyup'])window.addEventListener(event,e=>{
 if(e.key==='Alt'&&!e.repeat&&drag?.kind==='move'&&drag.moved){
  e.preventDefault();previewMove(drag,e.type==='keydown');
 }
});
