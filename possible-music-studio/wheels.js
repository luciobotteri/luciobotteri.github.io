'use strict';
const wheelState=new WeakMap();
function wheels(m){
 if(!wheelState.has(m))wheelState.set(m,{bend:0,mod:0});
 return wheelState.get(m);
}
function wheelPanel(m){
 return ['bend','mod'].map((k,i)=>'<label class="keyWheel">'+tr(i?'modWheel':'bendWheel')+
  '<input type="range" min="'+(i?0:-200)+'" max="'+(i?127:200)+'" value="'+wheels(m)[k]+'" data-wheel="'+k+'" aria-label="'+tr(i?'modWheel':'bendWheel')+'"><small>'+(i?'C V':'Z X')+'</small></label>').join('');
}
function turnWheel(m,k,value){
 const w=wheels(m),old=w[k];w[k]=value;
 const el=document.querySelector('#m'+m.id+' [data-wheel="'+k+'"]');
 if(el)el.value=value;
 if(k==='bend')(sound.graph||keyboardGraph)?.music.bend(m,value);
 else if(value!==old)controllers.move(m,value,old);
}
function initWheels(){
 const held=new Map();
 rack.addEventListener('input',e=>{
  const k=e.target.dataset.wheel;if(k)turnWheel(modOf(e.target),k,+e.target.value);
 });
 const touches=new Map();
 rack.addEventListener('pointerdown',e=>{
  const b=e.target.closest('[data-resize-keys],[data-wheel]');if(!b||e.button!==0)return;
  const m=modOf(b);
  b.setPointerCapture(e.pointerId);
  touches.set(e.pointerId,{m,b,x:e.clientX,y:e.clientY,size:size(m)});
 });
 rack.addEventListener('pointermove',e=>{
  const t=touches.get(e.pointerId);if(!t||t.b.dataset.wheel)return;
  const {m,b,x,y,size:[w,h]}=t,unit=b.closest('.unit');
  m.music.width=clamp(Math.round(w+(e.clientX-x)/scene.z),keyMinWidth(m),1540);
  m.music.height=clamp(Math.round(h+(e.clientY-y)/scene.z),256,500);
  unit.style.width=m.music.width+'px';unit.style.height=m.music.height+'px';cables();
 });
 function finish(e){
  const t=touches.get(e.pointerId);if(!t)return;
  touches.delete(e.pointerId);
  const k=t.b.dataset.wheel;
  if(k==='bend')turnWheel(t.m,k,0);
  if(!k){settleDesk([t.m],true);cables();save()}
 }
 for(const type of ['pointerup','pointercancel','lostpointercapture'])document.addEventListener(type,finish,true);
 document.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.metaKey||e.altKey||e.defaultPrevented||e.isComposing||e.target.closest('textarea,select,input:not([data-wheel]),[contenteditable]')||document.querySelector('dialog[open]:not(:has(#rollPanel))'))return;
  const i='zxcv'.indexOf(e.key.toLowerCase());if(i<0||e.key.length!==1)return;
  const panels=[...rack.querySelectorAll('.miniKeys')].filter(el=>el.getClientRects().length);
  const m=panels.length===1?modOf(panels[0]):panels.map(modOf).find(x=>x===computerKeys);
  if(!m)return;
  e.preventDefault();if(e.repeat||held.has(i))return;
  const k=i<2?'bend':'mod',sign=i%2?1:-1;
  function step(){turnWheel(m,k,clamp(wheels(m)[k]+sign*(i<2?20:5),i<2?-200:0,i<2?200:127))}
  step();held.set(i,{m,k,timer:setInterval(step,26)});
 });
 function release(i){
  const t=held.get(i);if(!t)return;
  clearInterval(t.timer);held.delete(i);
  if(t.k==='bend')turnWheel(t.m,'bend',0);
 }
 window.addEventListener('keyup',e=>release('zxcv'.indexOf(e.key.toLowerCase())));
 window.addEventListener('blur',()=>{for(const i of held.keys())release(i);for(const pointerId of touches.keys())finish({pointerId})});
}
