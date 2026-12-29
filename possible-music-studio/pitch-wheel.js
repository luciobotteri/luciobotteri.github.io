'use strict';
// A single transient wheel. Only settle writes to the live clip.
(()=>{
 const wheel=document.createElement('div');
 wheel.className='pitchWheel';wheel.tabIndex=-1;wheel.hidden=true;
 wheel.setAttribute('role','spinbutton');document.body.append(wheel);
 const clamp=v=>Math.min(127,Math.max(0,v));
 let source,clip,index,original,pos,drag,frame,timer;
 function halt(){cancelAnimationFrame(frame);clearTimeout(timer);frame=timer=0}
 function close(commit=false){
  if(wheel.hidden)return;
  halt();drag=null;wheel.hidden=true;
  const n=clip.notes[index],v=Math.round(pos);
  if(commit&&bankLoop(source)===clip&&n&&n.value!==v&&byId(source.id)===source){
   musicalControl(source,'value.'+source.music.selected+'.'+index,v);
  }
  $('#m'+source.id+' [data-pitch="'+index+'"]')?.focus({preventScroll:true});
  source=clip=null;
 }
 function paint(){
  const center=Math.round(pos);
  wheel.setAttribute('aria-valuenow',center);
  wheel.setAttribute('aria-valuetext',pitchName(center));
  let rows='';
  for(let v=Math.max(0,center-3);v<=Math.min(127,center+3);v++){
   // Higher pitches enter from below as the strip travels up with the pointer.
   const off=v-pos;
   rows+='<span data-value="'+v+'" class="'+(v===original?'origin ':'')+(v===center?'central':'')+'" style="top:'+(84+off*42)+'px;opacity:'+Math.max(.15,1-Math.abs(off)*.28)+'">'+pitchName(v)+'</span>';
  }
  wheel.innerHTML='<small>'+tr('phraseFrom')+' '+pitchName(original)+'</small><div>'+rows+'</div>';
 }
 function settle(target){
  halt();
  const start=pos,end=Math.round(clamp(target)),t=performance.now(),ms=Math.min(830,140+Math.abs(end-start)*65);
  function step(now){
   const f=Math.min(1,Math.max(0,(now-t)/ms));
   pos=end+(start-end)*(1-f)**3;paint();
   if(f<1)frame=requestAnimationFrame(step);
   else {frame=0;timer=setTimeout(()=>close(true),260)}
  }
  frame=requestAnimationFrame(step);
 }
 function open(b){
  source=modOf(b);index=+b.dataset.pitch;clip=bankLoop(source);original=pos=clip.notes[index].value;
  const rect=b.getBoundingClientRect();
  wheel.style.left=Math.max(4,Math.min(innerWidth-120,rect.left+rect.width/2-58))+'px';
  wheel.style.top=Math.max(4,Math.min(innerHeight-254,rect.top+rect.height/2-136))+'px';
  wheel.setAttribute('aria-label',b.getAttribute('aria-label'));
  wheel.hidden=false;paint();wheel.focus({preventScroll:true});
 }
 document.addEventListener('pointerdown',e=>{
  if(e.button!==0||drag)return;
  const b=e.target.closest('button[data-pitch]');
  if(!wheel.contains(e.target)){close();if(!b)return;open(b)}
  e.preventDefault();e.stopPropagation();
  drag={id:e.pointerId,y:e.clientY,last:e.clientY,t:e.timeStamp,s:0,start:pos,braking:!!frame,value:e.target.dataset.value};
  halt();wheel.setPointerCapture(e.pointerId);
 },true);
 document.addEventListener('click',e=>{
  const b=e.target.closest('button[data-pitch]');if(b&&!e.detail)open(b);
 });
 wheel.onpointermove=e=>{
  if(!drag||drag.id!==e.pointerId)return;
  const dy=drag.y-e.clientY;if(!drag.moved&&Math.abs(dy)<4)return;
  drag.moved=true;
  const dt=Math.max(4,e.timeStamp-drag.t);
  drag.s=(dt>70?0:.35*drag.s)+.65*(drag.last-e.clientY)/dt;
  drag.last=e.clientY;drag.t=e.timeStamp;pos=clamp(drag.start+dy/42);paint();
 };
 wheel.onpointerup=e=>{
  if(!drag||drag.id!==e.pointerId)return;
  const d=drag;drag=null;
  if(d.moved){
   const speed=e.timeStamp-d.t>75?0:d.s;
   settle(pos+(Math.abs(speed)<.28||Math.abs(d.last-d.y)<49?0:Math.sign(speed)*Math.min(16,(Math.abs(speed)-.28)*125/42)));
  }else if(d.braking)settle(pos);
  else if(d.value!==undefined)settle(+d.value);
 };
 wheel.onpointercancel=()=>close();
 wheel.onwheel=e=>{
  e.preventDefault();if(drag)return;
  halt();pos=clamp(pos+Math.max(-3,Math.min(3,e.deltaY*(e.deltaMode?1:1/42))));paint();
  timer=setTimeout(()=>settle(pos),130);
 };
 wheel.onkeydown=e=>{
  e.stopPropagation();if(e.key!=='Tab')e.preventDefault();
  if(['Escape','Tab','Enter',' '].includes(e.key))return close(e.key==='Enter'||e.key===' ');
  const d={ArrowUp:1,ArrowDown:-1,PageUp:12,PageDown:-12,Home:-127,End:127}[e.key];
  if(d){e.preventDefault();halt();pos=clamp(Math.round(pos)+d);paint()}
 };
 window.addEventListener('blur',()=>close());
})();
