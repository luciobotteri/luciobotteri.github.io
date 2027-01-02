'use strict';
function openRoll(m){
 const Q=rollQ,clip=(v,a,b)=>Math.max(a,Math.min(v,b)),format=t=>+(t/Q).toFixed(6);
 let d=m.music,selected=new Set(),tool='rollDraw',snap=16,span=Math.min(8*Q,d.length),rows=19,top=64,origin=0,drag,geom;
 const command=(name,text)=>{
  const glyph={play:m.paused?'RollPlay':'RollPause',reset:'SkipBack',rollDraw:'Pencil',rollSelect:'MousePointer2',rollErase:'RollErase',all:'RollAll',copy:'Copy',paste:'Clipboard',delete:'Trash2',undo:'Undo2',redo:'Redo2'}[name];
  const label=escapeName(text);
  return '<button type="button" data-roll="'+name+'" title="'+label+'" aria-label="'+label+'">'+(glyph?icon(glyph):text)+'</button>';
 };
 const num=(key,label)=>'<label>'+tr(label)+'<input '+(['left','right','length'].includes(key)?'type="text" inputmode="decimal"':'type="number" step="any"')+' data-num="'+key+'"></label>';
 const choice=(k,label)=>'<label>'+tr(label)+'<select data-grid="'+k+'">'+[0,4,8,16,32].map(n=>'<option value="'+n+'">'+(n?'1/'+n:tr('rollFree'))+'</option>').join('')+'</select></label>';
 const range=(key,label)=>'<input aria-label="'+tr(label)+'" type="range" min="0" data-scroll="'+key+'">';
 const peers=rollGroup(m).filter(v=>v!==m),ghosts=new Set();
 dialog(tr('pianoRoll'),'<div id="rollPanel">'+
  '<div class="rollTools"><span data-controls></span>'+num('left','rollIn')+num('right','rollOut')+'</div>'+
  '<div class="rollTools">'+num('length','rollLength')+choice('snap','rollSnap')+choice('quant','rollQuant')+'</div>'+
  '<div class="rollTools">'+['rollDraw','rollSelect','rollErase'].map(k=>command(k,tr(k))).join('')+
  command('all',tr('rollSelectAll'))+command('copy',tr('rollCopySel'))+command('paste',tr('rollPaste'))+command('delete',tr('rollRemove'))+
  command('undo','Undo')+command('redo','Redo')+'</div>'+
  (peers.length?'<div class="rollGhosts">'+tr('ghostNotes')+peers.map(v=>'<label><input type="checkbox" data-ghost="'+v.id+'">'+moduleName(v)+'</label>').join('')+'</div>':'')+
  '<div class="rollWindow"><div class="rollGrid"><canvas aria-label="'+tr('pianoRoll')+'"></canvas><i></i></div>'+range('vertical','rollPitch')+'</div>'+
  '<div class="bendWindow"><canvas aria-label="'+tr('bendWheel')+'"></canvas><i></i></div>'+
  '<div class="rollTools rollNav">'+command('less','−')+range('time','rollTime')+command('more','+')+tr('rollPitch')+command('short','−')+command('tall','+')+'</div>'+
  '<div class="rollTools rollInspector">'+num('note','rollPitch')+num('start','rollStart')+num('duration','rollDuration')+'<label>'+tr('rollVelocity')+' <input type="range" min="1" max="127" data-num="velocity"><b></b></label></div></div>');
 const root=modal.querySelector('#rollPanel'),find=s=>root.querySelector(s),canvas=find('canvas'),ctx=canvas.getContext('2d');
 root.addEventListener('change',e=>{
  if(!e.target.dataset.ghost)return;
  ghosts[e.target.checked?'add':'delete'](+e.target.dataset.ghost);draw();
 });
 const drawBend=bendLane(m,find('.bendWindow canvas'),()=>({origin,span,tool}),()=>{
  const h=rollRuntime(m);h.chase=true;
  if(!m.music.bend?.length)h.sendBend?.(0);
  save();draw();
 });
 const key=k=>find('[data-roll="'+k+'"]'),input=k=>find('[data-num="'+k+'"]'),scroll=k=>find('[data-scroll="'+k+'"]');
 const full=document.createElement('button');
 full.className='square rollExpand';full.title=tr('rollFull');full.innerHTML=icon('Maximize');
 full.onclick=()=>root.classList.toggle('expanded');
 modal.querySelector('.dialogHead button').before(full);
 for(const [k,t] of Object.entries({undo:'Undo',redo:'Redo',less:'− '+tr('rollZoom'),more:'+ '+tr('rollZoom'),short:'− '+tr('rollPitchZoom'),tall:'+ '+tr('rollPitchZoom')}))key(k).setAttribute('aria-label',t);
 function focus(x){
  origin=clip(Math.floor(x/span)*span,0,d.length-span);
  let min=128,max=-1;
  for(const n of d.notes)if(n.start<origin+span&&n.start+n.duration>origin){
   min=Math.min(min,n.note);max=Math.max(max,n.note);
  }
  if(max>=0){
   rows=Math.min(35,Math.max(rows,max-min+3));top=Math.ceil((min+max+rows-1)/2);
  }
 }
 focus(rollPosition(m));
 function tick(){
  if(!geom)return;
  const x=rollPosition(m),head=find('.rollGrid i'),out=find('output');
  head.hidden=x<origin||x>origin+span;
  head.style.left=geom.X(x)+'px';
  const cursor=find('.bendWindow i');cursor.hidden=head.hidden;cursor.style.left=head.style.left;
  if(out&&out.textContent!==rollTime(x))out.textContent=rollTime(x);
 }
 function draw(){
  const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
  const scale=Math.min(3,devicePixelRatio||1);
  canvas.width=w*scale;canvas.height=h*scale;ctx.setTransform(scale,0,0,scale,0,0);
  span=clip(span,Math.min(Q/4,d.length),d.length);origin=clip(origin,0,d.length-span);top=clip(top,rows-1,127);
  scroll('time').max=d.length-span;scroll('time').value=origin;scroll('vertical').max=128-rows;scroll('vertical').value=top-rows+1;
  const left=44,bar=28,base=h-56,unit=(w-left)/span,rh=(base-bar)/rows,X=t=>left+(t-origin)*unit,Y=n=>bar+(top-n)*rh;
  geom={X,Y,left,bar,base,unit,rh};
  const rect=(x,y,b,a,c)=>{ctx.fillStyle=c;ctx.fillRect(x,y,b,a)};
  const text=(s,x,y,c)=>{ctx.fillStyle=c;ctx.fillText(s,x,y)};
  ctx.font='11px monospace';rect(0,0,w,h,'#161922');
  for(let i=0;i<rows;i++){
   const p=top-i,y=Y(p),black=[1,3,6,8,10].includes(p%12);
   rect(left,y,w,rh,black?'#151822':'#1e2330');
   rect(0,y,left-3,rh-1,black?'#39404d':'#d7dfed');
   if(rh>=13||p%12===0)text(pitchName(p),6,y+rh/2+4,black?'#eff4ff':'#222936');
  }
  ctx.save();ctx.beginPath();ctx.rect(left,0,w-left,h);ctx.clip();
  let grid=snap?4*Q/snap:Q/16;while(grid*unit<9)grid*=2;
  for(let x=Math.ceil(origin/grid)*grid;x<origin+span;x+=grid){
   rect(X(x),bar,1,h,x%(Q*4)===0?'#687587':x%Q===0?'#444d60':'#2e3644');
   if(x%Q===0&&(Q*unit>42||x%(4*Q)===0&&4*Q*unit>42||grid*unit>42))text(rollTime(x).split('.').slice(0,2).join('.'),X(x)+4,23,'#cfdbed');
  }
  const band=d.loop?'#58dbc4':'#687587';
  rect(X(d.left),2,(d.right-d.left)*unit,6,band);
  for(const t of [d.left,d.right])rect(X(t)-3,0,6,12,band);
  for(const v of peers)if(ghosts.has(v.id))for(const n of v.music.notes){
   const y=Y(n.note);
   if(y>=bar&&y<base)rect(X(n.start),y+1,n.duration*unit,rh-2,'#8bdad452');
  }
  const paint=(n,on)=>{
   const x=X(n.start),y=Y(n.note)+1,width=Math.max(2,n.duration*unit-1);
   if(x>w||x+width<left||y<bar||y>=base)return;
   ctx.beginPath();ctx.roundRect(x,y,width,Math.max(2,rh-2),3);
   ctx.fillStyle='rgba(195,153,255,'+(.22+n.velocity/180)+')';ctx.fill();
   ctx.lineWidth=on?2:1.2;ctx.strokeStyle=on?'#fff':'#caa7ff';ctx.stroke();
   if(width>34&&rh>15)text(pitchName(n.note),x+4,y+rh/2+3,n.velocity>65?'#211730':'#fff');
   if(on&&width>12)for(const edge of [x+1,x+width-3])rect(edge,y+1,2,rh-4,'white');
   rect(x,h-3-n.velocity*.37,Math.min(width,8),n.velocity*.37,on?'white':'#ae89df');
  };
  for(const n of d.notes)if(!selected.has(n))paint(n,false);
  for(const n of drag?.preview||selected)paint(n,true);
  if(drag?.box)rect(...drag.box,'#72ddda40');
  ctx.restore();drawBend();tick();
 }
 function refresh(){
  d=m.music;selected=new Set([...selected].filter(n=>d.notes.includes(n)));
  find('[data-controls]').innerHTML='<output></output>'+command('play',tr(m.paused?'rollPlay':'rollPause'))+command('reset',tr('rollRestart'))+rollButtons(m);
  for(const k of ['length','left','right'])input(k).value=format(d[k]/4);
  find('[data-grid=snap]').value=snap;find('[data-grid=quant]').value=d.quant;
  for(const k of ['rollDraw','rollSelect','rollErase'])key(k).setAttribute('aria-pressed',String(tool===k));
  for(const k of ['copy','delete'])key(k).disabled=!selected.size;
  key('paste').disabled=!rollClipboard;
  const first=[...selected][0];
  for(const k of ['note','start','duration','velocity']){
   const el=input(k);el.disabled=!first;
   el.value=first?(['start','duration'].includes(k)?format(first[k]):first[k]):'';
  }
  find('b').textContent=first?.velocity??'–';
  draw();
 }
 function apply(notes,remove=selected){
  const keep=d.notes.filter(n=>!remove.has(n));
  notes.sort((a,b)=>a.start-b.start);
  const ends=new Map();
  for(const n of notes){
   if(n.note<0||n.note>127||n.start<0||n.duration<1||ends.get(n.note)>n.start)return refresh();
   ends.set(n.note,n.start+n.duration);
  }
  const length=notes.reduce((v,n)=>Math.max(v,n.start+n.duration),0);
  const result=overlayScore({length:d.length,notes:keep},{length,notes},0);
  growRoll(d,result.score.length);d.notes=result.score.notes;
  const ids=new Set(notes.map(n=>n.note+'@'+n.start));
  selected=new Set(d.notes.filter(n=>ids.has(n.note+'@'+n.start)));
  syncRollRange(m);save();refreshRoll(m);
 }
 function alter(k,value){
  const first=[...selected][0];if(!first)return;
  const delta=value-first[k];
  apply([...selected].map(n=>({...n,[k]:k==='velocity'?clip(n[k]+delta,1,127):n[k]+delta})));
 }
 function commandRoll(k){
  if(k==='play'||k==='reset'){
   if(k==='play'&&m.paused&&!d.loop&&rollPosition(m)>=d.length)rollSeek(m,0);
   performAction(m,k==='play'?'running':'reset',k==='reset'||!!m.paused);save();
  }
  if(k==='undo'||k==='redo'){deskHistory.replay(k==='redo');return}
  if(k==='all')selected=new Set(d.notes);
  if(k==='delete'&&selected.size)return apply([]);
  if(k==='copy'&&selected.size){
   const start=[...selected].reduce((x,n)=>Math.min(x,n.start),Infinity);
   const notes=d.notes.filter(n=>selected.has(n)).map(n=>({...n,start:n.start-start}));
   rollClipboard={notes,length:notes.reduce((x,n)=>Math.max(x,n.start+n.duration),0)};
  }
  if(k==='paste'&&rollClipboard){
   const at=rollPosition(m),end=addToRoll(d,rollClipboard,at);
   selected.clear();syncRollRange(m);rollSeek(m,end);focus(end);save();refreshRoll(m);return;
  }
  if(k==='less'||k==='more')span*=k==='more'?.5:2;
  if(k==='short'||k==='tall'){const prev=rows;rows=clip(rows+(k==='short'?4:-4),7,35);top+=Math.round((rows-prev)/2)}
  if(['rollDraw','rollSelect','rollErase'].includes(k))tool=k;
  refresh();
 }
 root.onclick=e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.music)rollAction(m,b.dataset.music);
  else commandRoll(b.dataset.roll);
 };
 root.oninput=e=>{
  const k=e.target.dataset.scroll;
  if(k){if(k==='time')origin=+e.target.value;else top=+e.target.value+rows-1;draw()}
  if(e.target.dataset.num==='velocity')find('b').textContent=e.target.value;
 };
 root.onchange=e=>{
  const el=e.target,k=el.dataset.num;
  if(el.dataset.grid){if(el.dataset.grid==='snap')snap=+el.value;else{d.quant=+el.value;save()}return draw()}
  if(!k)return;
  const raw=el.value.trim().replace(',','.');
  if(!raw||!Number.isFinite(+raw))return refresh();
  const v=clip(+raw,0,1e8),x=Math.round(v*(['left','right','length'].includes(k)?rollBar:Q));
  if(k==='length'){
   const end=rollGroup(m).flatMap(v=>v.music.notes).reduce((a,n)=>Math.max(a,n.start+n.duration),rollBar);
   d.right=d.right===d.length?Math.max(end,x):Math.min(d.right,Math.max(end,x));
   d.left=Math.min(d.left,d.right-rollBar);d.length=Math.max(end,x);if(d.bend)d.bend=d.bend.filter(([t])=>t<=d.length);
  }else if(k==='left')d.left=Math.min(x,d.right-rollBar);
  else if(k==='right')d.right=clip(x,d.left+rollBar,d.length);
  else return alter(k,['note','velocity'].includes(k)?Math.round(v):x);
  syncRollRange(m);save();refreshRoll(m);
 };
 function point(e){
  const r=canvas.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;
  return {x,y,p:clip(top-Math.floor((y-geom.bar)/geom.rh),0,127),t:Math.max(0,Math.round(origin+(x-geom.left)/geom.unit))};
 }
 const grid=x=>snap?Math.round(x*snap/(4*Q))*4*Q/snap:Math.round(x);
 function noteGrip(n,t){
  const edge=Math.min(10/geom.unit,n.duration*.3);
  return t-n.start<edge?'start':n.start+n.duration-t<=edge?'resize':'move';
 }
 function noteAtPoint(p,t){
  const hit=n=>n.note===p&&n.start<=t&&t<n.start+n.duration;
  return [...selected].find(hit)||d.notes.find(hit)||
   d.notes.find(n=>n.note===p&&Math.min(Math.abs(t-n.start),Math.abs(t-n.start-n.duration))*geom.unit<=2);
 }
 canvas.tabIndex=0;
 canvas.onpointerdown=e=>{
  if(drag||e.button!==0)return;
  canvas.focus({preventScroll:true});
  const {p,t,x,y}=point(e);
  if(x<geom.left){
   const up=sound.graph?.keyDown(m,p);if(up)setTimeout(up,300);return;
  }
  if(y<13){
   drag={id:e.pointerId,action:'loop',mode:rollGrip(d,t,geom.unit),x,y,t,left:d.left,right:d.right};
   canvas.setPointerCapture(e.pointerId);e.preventDefault();return;
  }
  if(y<geom.bar){rollSeek(m,grid(t));tick();return}
  const velocity=y>=geom.base;
  const near=n=>Math.abs(n.start-t)*geom.unit<9;
  const n=velocity?([...selected].find(near)||d.notes.find(near)):noteAtPoint(p,t);
  if(velocity&&!n)return;
  if(tool==='rollErase'){if(n)apply([],new Set([n]));return}
  if(n&&e.shiftKey){if(selected.has(n))selected.delete(n);else selected.add(n);refresh();return}
  if(n&&!selected.has(n))selected=new Set([n]);
  if(!n&&!e.shiftKey)selected.clear();
  const action=velocity?'velocity':n?noteGrip(n,t):tool==='rollSelect'||e.shiftKey?'box':'draw';
  drag={id:e.pointerId,x,y,t,p,n,action,before:new Set(selected)};
  canvas.setPointerCapture(e.pointerId);e.preventDefault();
  if(action==='draw')drag.preview=[{note:p,start:grid(t),duration:snap?4*Q/snap:Q/4,velocity:95}];
  draw();
 };
 canvas.onpointermove=e=>{
  const {p,t,x,y}=point(e),a=drag;
  if(!a){
   const n=y>=geom.bar&&y<geom.base&&noteAtPoint(p,t);
   canvas.style.cursor=x<geom.left?'pointer':y<13?rollCursor(rollGrip(d,t,geom.unit)):y<geom.bar?'ew-resize':
    n&&tool!=='rollErase'?rollCursor(noteGrip(n,t)):'crosshair';
   return;
  }
  if(a.id!==e.pointerId)return;
  if(a.action==='loop'){
   if(!a.moved&&Math.abs(x-a.x)<3)return;
   a.moved=true;canvas.style.cursor=a.mode==='move'?'grabbing':rollCursor(a.mode);
   Object.assign(d,rollRange(d,a,t,Q));
   for(const k of ['left','right'])input(k).value=format(d[k]/4);
   syncRollRange(m);draw();return;
  }
  if(a.action==='move')canvas.style.cursor='grabbing';
  if(Math.abs(x-a.x)+Math.abs(y-a.y)<3)return;
  if(a.action==='box'){
   a.box=[a.x,a.y,x-a.x,y-a.y];selected=new Set(a.before);
   for(const n of d.notes)if(n.note>=Math.min(p,a.p)&&n.note<=Math.max(p,a.p)&&n.start<Math.max(t,a.t)&&n.start+n.duration>Math.min(t,a.t))selected.add(n);
  }else if(a.action==='draw'){
   const begin=grid(Math.min(t,a.t)),end=grid(Math.max(t,a.t));
   a.preview=[{...a.preview[0],start:begin,duration:Math.max(snap?4*Q/snap:1,end-begin)}];
  }else a.preview=[...selected].map(n=>{
   if(a.action==='velocity')return {...n,velocity:clip(n.velocity+Math.round((geom.base+53-y)/.37)-a.n.velocity,1,127)};
   if(a.action==='start'){
    const delta=clip(grid(t-a.t),-n.start,n.duration-1);
    return {...n,start:n.start+delta,duration:n.duration-delta};
   }
   if(a.action==='resize')return {...n,duration:Math.max(1,n.duration+grid(t-a.t))};
   return {...n,start:n.start+grid(t-a.t),note:n.note+p-a.p};
  });
  draw();
 };
 canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>{
  if(!drag||drag.id!==e.pointerId)return;
  const a=drag;drag=null;canvas.style.cursor='';
  if(a.action==='loop'){
   if(e.type!=='pointerup')Object.assign(d,{left:a.left,right:a.right});
   else if(a.moved)save();
   syncRollRange(m);refreshRoll(m);return;
  }
  if(e.type==='pointerup'&&a.preview)apply(a.preview,a.action==='draw'?new Set():selected);else refresh();
 };
 canvas.onwheel=e=>{
  e.preventDefault();
  if(e.ctrlKey||e.metaKey)span*=e.deltaY>0?1.2:.83;
  else if(e.shiftKey||Math.abs(e.deltaX)>Math.abs(e.deltaY))origin+=Math.round((e.deltaX||e.deltaY)/geom.unit);
  else top-=Math.sign(e.deltaY);
  draw();
 };
 function shortcut(e){
  if(!root.isConnected||!modal.open||e.target.closest('input:not([type=range]),select,textarea,[contenteditable]'))return;
  if(e.key==='Delete'||e.key==='Backspace'){
   if(selected.size&&!drag){e.preventDefault();e.stopImmediatePropagation();commandRoll('delete')}
   return;
  }
  const k=e.key.toLowerCase(),cmd=e.metaKey||e.ctrlKey;
  const action=cmd?({c:'copy',v:'paste',a:'all',z:e.shiftKey?'redo':'undo',y:'redo'})[k]:k===' '?'play':null;
  if(action){e.preventDefault();commandRoll(action)}
 }
 const observer=new ResizeObserver(draw);observer.observe(canvas);
 rollEditor={m,refresh,tick,drawBend};window.addEventListener('keydown',shortcut,true);
 modal.addEventListener('close',()=>{observer.disconnect();window.removeEventListener('keydown',shortcut,true);rollEditor=null},{once:true});
 refresh();
}
