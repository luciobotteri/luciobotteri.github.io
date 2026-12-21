'use strict';
// Preview on the wheel. Only the chosen state reaches the audio graph.
(()=>{
 const wheel=document.createElement('div');
 wheel.className='modeWheel';wheel.id='modeWheel';wheel.hidden=true;wheel.tabIndex=-1;
 wheel.setAttribute('role','listbox');document.body.append(wheel);
 let trigger,item,modes,index,drag,timer;
 const wrap=i=>(i%modes.length+modes.length)%modes.length;
 function paint(animate=false){
  const before=[];
  for(const b of wheel.children)before[b.dataset.index]=b.offsetTop;
  const rows=[];
  for(const b of wheel.children)rows[b.dataset.index]=b;
  for(const n of [-1,0,1])wheel.append(rows[wrap(index+n)]);
  for(const b of wheel.children){
   const i=+b.dataset.index;
   b.setAttribute('aria-selected',String(index===i));
   b.toggleAttribute('data-original',(item.mode||'')===modes[i]);
   if(animate&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
    const shift=before[i]-b.offsetTop;
    if(Math.abs(shift)===44)b.animate([{transform:'translateY('+shift+'px)'},{transform:'none'}],{duration:110});
   }
  }
  wheel.setAttribute('aria-activedescendant','modeChoice'+index);
 }
 function close(commit=false,restore=true){
  if(wheel.hidden)return;
  clearTimeout(timer);timer=null;drag=null;wheel.hidden=true;
  trigger.setAttribute('aria-expanded','false');
  trigger.removeAttribute('aria-controls');
  if(trigger.isConnected&&byId(item.id)===item){
   if(commit)setAudioMode(item,modes[index]);
   if(restore)$('#m'+item.id+' .quickMode')?.focus({preventScroll:true});
  }
  trigger=item=null;
 }
 function open(b){
  trigger=b;item=modOf(b);
  modes=['','bypass','mute'];
  index=Math.max(0,modes.indexOf(item.mode||''));
  wheel.innerHTML=modes.map((mode,i)=>'<div role="option" data-index="'+i+'" data-state="'+mode+'" id="modeChoice'+i+'">'+modeIcon(mode)+modeLabel(mode)+'</div>').join('');
  wheel.setAttribute('aria-label',displayName(item));
  b.setAttribute('aria-expanded','true');b.setAttribute('aria-controls',wheel.id);
  wheel.hidden=false;paint();
  const r=b.getBoundingClientRect(),selected=wheel.querySelector('[aria-selected=true]');
  wheel.style.left=Math.max(4,Math.min(innerWidth-wheel.offsetWidth-4,r.left+(r.width-wheel.offsetWidth)/2))+'px';
  wheel.style.top=Math.max(4,Math.min(innerHeight-wheel.offsetHeight-4,r.top+r.height/2-selected.offsetTop-22))+'px';
  wheel.focus({preventScroll:true});
 }
 document.addEventListener('pointerdown',e=>{
  if(e.button!==0||drag)return;
  if(!wheel.contains(e.target)){
   close(false,false);
   const b=e.target.closest('.quickMode');if(!b||!b.hasAttribute('aria-haspopup'))return;
   open(b);
  }
  clearTimeout(timer);timer=null;e.preventDefault();e.stopPropagation();
  drag={id:e.pointerId,y:e.clientY,start:index,choice:e.target.closest('[data-index]')?.dataset.index};
  wheel.setPointerCapture(e.pointerId);
 },true);
 document.addEventListener('click',e=>{
  const b=e.target.closest('.quickMode');
  if(b&&!b.hasAttribute('aria-haspopup')){
   const m=modOf(b);
   toggleMode(m,'mute');
   $('#m'+m.id+' .quickMode')?.focus({preventScroll:true});
   return;
  }
  if(e.detail)return;
  if(b){close(false,false);open(b)}
  const row=e.target.closest('#modeWheel [data-index]');
  if(row&&!wheel.hidden){index=+row.dataset.index;close(true)}
 });
 wheel.onpointermove=e=>{
  if(drag?.id!==e.pointerId)return;
  const delta=drag.y-e.clientY;
  if(Math.abs(delta)>6)drag.moved=true;
  const next=wrap(drag.start+Math.round(delta/44));
  if(next!==index){index=next;paint(true)}
 };
 wheel.onpointerup=e=>{
  if(drag?.id!==e.pointerId)return;
  const d=drag;drag=null;
  if(d.moved)close(true);
  else if(d.choice!==undefined){index=+d.choice;close(true)}
 };
 wheel.onpointercancel=()=>close();
 wheel.onwheel=e=>{
  e.preventDefault();if(drag||!e.deltaY||timer)return;
  index=wrap(index+Math.sign(e.deltaY));paint(true);
  timer=setTimeout(()=>{timer=null;close(true)},230);
 };
 wheel.onkeydown=e=>{
  e.stopPropagation();
  if(e.key==='Tab')return close();
  e.preventDefault();clearTimeout(timer);timer=null;
  if(['Enter',' ','Escape'].includes(e.key))return close(e.key!=='Escape');
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){
   index=wrap(index+(e.key==='ArrowDown'?1:-1));paint(true);
  }
 };
 window.addEventListener('blur',()=>close(false,false));
 window.addEventListener('resize',()=>close(false,false));
})();
