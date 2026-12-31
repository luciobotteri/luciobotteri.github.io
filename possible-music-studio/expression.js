'use strict';
// A single part-wide lane, in score ticks and cents, independent of note identities.
function readBend(raw,length){
 if(!Array.isArray(raw))throw Error('bend');
 let prev=-1;
 return raw.map(([t,v])=>[prev=readInt(t,prev+1,length),readInt(v,-200,200)]);
}
function bendIndex(points,t){
 let a=0,b=points.length;
 while(a<b){const m=(a+b)>>1;if(points[m][0]<t)a=m+1;else b=m}
 return a;
}
function writeBend(d,t,v){
 const points=d.bend??=[];t=clamp(Math.round(t),0,d.length);
 const i=bendIndex(points,t);
 points.splice(i,Number(points[i]?.[0]===t),[t,clamp(Math.round(v),-200,200)]);
}
function bendAt(d,t){
 const a=d.bend;if(!a?.length)return 0;
 const i=bendIndex(a,t);
 if(!i)return t===a[0][0]?a[0][1]:0;
 if(i===a.length)return a[i-1][1];
 const [x,y]=a[i-1],[u,v]=a[i];
 return y+(v-y)*(t-x)/(u-x);
}
function bendLane(m,canvas,view,saveEdit){
 let drag;
 const draw=()=>{
  const d=m.music,{origin,span}=view(),w=canvas.clientWidth,h=canvas.clientHeight;
  if(!w)return;
  const scale=Math.min(devicePixelRatio,3),c=canvas.getContext('2d');
  canvas.width=w*scale;canvas.height=h*scale;c.scale(scale,scale);
  const x=t=>44+(t-origin)*(w-44)/span,y=v=>h/2-(h-14)*v/400;
  c.fillStyle='#161922';c.fillRect(0,0,w,h);
  c.font='11px monospace';c.fillStyle='#bed0db';c.fillText('+2',10,13);c.fillText('Bend',6,h/2+4);c.fillText('−2',10,h-4);
  c.beginPath();c.rect(44,0,w-44,h);c.clip();
  c.fillStyle='#363e4e';c.fillRect(44,h/2,w,1);
  let grid=rollQ;while(grid*(w-44)/span<12)grid*=4;
  for(let t=Math.ceil(origin/grid)*grid;t<=origin+span;t+=grid)c.fillRect(x(t),0,1,h);
  if(drag){
   c.fillStyle='#baf5e9';c.fillText((drag.v>0?'+':'')+drag.v+' ct',w-57,14);
  }
  const a=d.bend||[],i=bendIndex(a,origin);
  c.beginPath();c.moveTo(44,y(bendAt(d,origin)));
  for(let j=i;j<a.length&&a[j][0]<=origin+span;j++){
   if(!j)c.lineTo(x(a[j][0]),y(0));
   c.lineTo(x(a[j][0]),y(a[j][1]));
  }
  c.lineTo(w,y(bendAt(d,origin+span)));c.strokeStyle='#59dfc8';c.lineWidth=2;c.stroke();
  c.fillStyle='#a1f2e4';
  for(let j=i;j<a.length&&a[j][0]<=origin+span;j++){
   c.beginPath();c.arc(x(a[j][0]),y(a[j][1]),3,0,Math.PI*2);c.fill();
  }
 };
 function point(e){
  const {origin,span}=view(),r=canvas.getBoundingClientRect();
  const t=clamp(Math.round(origin+(e.clientX-r.left-44)/(r.width-44)*span),0,m.music.length);
  const v=clamp(Math.round((r.height/2-e.clientY+r.top)*400/(r.height-14)),-200,200);
  return {t,v:Math.abs(v)<8?0:v,dx:span/(r.width-44),dy:400/(r.height-14)};
 }
 canvas.oncontextmenu=e=>e.preventDefault();
 canvas.onpointerdown=e=>{
  if(drag||e.offsetX<44)return;
  const d=m.music,{t,v,dx,dy}=point(e),a=d.bend??=[];
  let best=12,index=-1;
  for(let j=bendIndex(a,t-12*dx);j<a.length&&a[j][0]<=t+12*dx;j++){
   const dist=Math.hypot((a[j][0]-t)/dx,(a[j][1]-v)/dy);
   if(dist<best){best=dist;index=j}
  }
  if(e.button===2||view().tool==='rollErase'){
   if(index>=0){a.splice(index,1);saveEdit()}return;
  }
  canvas.setPointerCapture(e.pointerId);
  const [start,initial]=index<0?[t,v]:a[index];
  drag={id:e.pointerId,old:a.slice(),t:start,v:initial,start,initial,y:e.clientY};
  if(index<0)writeBend(d,t,v);draw();
 };
 canvas.onpointermove=e=>{
  if(e.pointerId!==drag?.id)return;
  const d=m.music,{t,v}=point(e);
  const i=bendIndex(d.bend,drag.t);
  if(d.bend[i]?.[0]===drag.t)d.bend.splice(i,1);
  // Shift locks time and changes pitch at one cent per vertical pixel.
  drag.t=e.shiftKey?drag.start:t;
  drag.v=e.shiftKey?clamp(Math.round(drag.initial+drag.y-e.clientY),-200,200):v;
  writeBend(d,drag.t,drag.v);draw();
 };
 canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>{
  if(drag?.id!==e.pointerId)return;
  if(e.type!=='pointerup')m.music.bend=drag.old;
  drag=null;saveEdit();
 };
 return draw;
}
