'use strict';
const hardware=(()=>{
 const c=controllers,held=new Map(),sustained=new Set(),pressed=new Set();
 let device,channel,keyboard,learning,pedal,frame;
 const button=(id,key)=>'<button class="secondary" id="'+id+'">'+tr(key)+'</button>';
 const name=()=>device?.name||device?.id||'MIDI';
 function release(n){
  held.get(n)?.();held.delete(n);sustained.delete(n);
  if(keyboard)$('#m'+keyboard.id+' [data-play="'+n+'"]')?.classList.remove('held');
 }
 function panic(){
  for(const n of held.keys())release(n);
  pedal=false;pressed.clear();
  if(keyboard&&wheels(keyboard).bend)turnWheel(keyboard,'bend',0);
 }
 function disconnect(){
  panic();cancelAnimationFrame(frame);
  if(channel&&device){device.onmidimessage=null;device.onstatechange=null;device.close?.().catch(()=>{})}
  device=keyboard=learning=channel=null;
 }
 function lost(){
  disconnect();if($('#controllerHome')&&modal.open)setup();
  notice(tr('lostInput'));
 }
 function learn(source){
  if(!learning||!modal.open||!$('#controllerHome'))return false;
  learning=false;c.pick(source,dashboard);return true;
 }
 function midi({data:[status,n,v]}){
  if(!channel||(status&15)+1!==channel||v===undefined)return;
  const type=status>>4,id='midi.'+channel+'.';
  if(keyboard&&c.unit(keyboard.id)!==keyboard){panic();keyboard=null}
  if(type===8||type===9&&!v){
   if(pedal&&held.has(n))sustained.add(n);else release(n);
  }else if(type===9){
   const source=id+'key.'+n;
   release(n);
   if(learning==='dial'||learn(source))return;
   if(c.lookup(source))return c.fire(source);
   if(!keyboard)return;
   writeSequenceNote(n);
   if(!sound.powered||!sound.graph)return;
   held.set(n,sound.graph.keyDown(keyboard,n,v));
   $('#m'+keyboard.id+' [data-play="'+n+'"]')?.classList.add('held');
  }else if(type===14&&keyboard){
   const raw=n+128*v-8192;
   turnWheel(keyboard,'bend',Math.round(raw*200/(raw<0?8192:8191)));
  }else if(type===11){
   if(n===120||n===123)return panic();
   if(n>119)return;
   const source=id+'cc.'+n,press=id+'press.'+n,down=v>=64,rise=down&&!pressed.has(n);
   if(down)pressed.add(n);else pressed.delete(n);
   if(learning){if(learning==='dial'||rise)learn(learning==='dial'?source:press);return}
   if(c.lookup(press)){if(rise)c.fire(press);return}
   if(c.lookup(source))return c.fire(source,v/127);
   if(n===1&&keyboard)turnWheel(keyboard,'mod',v);
   if(n===64){pedal=down;if(!down)for(const note of sustained)release(note)}
  }
 }
 function watchPad(pad){
  const axes=pad.axes.map(v=>Math.abs(v)<.045?0:v),buttons=pad.buttons.map(x=>x.pressed);
  function poll(){
   const p=navigator.getGamepads()[pad.index];
   if(!p||p.id!==pad.id)return lost();
   frame=requestAnimationFrame(poll);
   if(document.hidden)return;
   p.buttons.forEach(({pressed},i)=>{
    const source='pad.button.'+i;
    if(pressed&&!buttons[i]&&learning!=='dial'&&!learn(source))c.fire(source);
    buttons[i]=pressed;
   });
   p.axes.forEach((v,i)=>{
    if(Math.abs(v)<.045)v=0;
    const source='pad.axis.'+i;
    if(Math.abs(v-axes[i])<(learning ? .15 : .012)&&!(v===0&&axes[i]&&!learning))return;
    if(learning!=='button'&&!learn(source))c.fire(source,(v+1)/2);
    axes[i]=v;
   });
  }
  poll();
 }
 function dashboard(){
  if(!device)return setup();
  learning=null;
  const list=c.entries().filter(b=>b.source.startsWith(channel?'midi.'+channel+'.':'pad.'));
  dialog(tr('controllerSetup'),'<div id="controllerHome"><b>'+escapeName(name())+'</b><p>'+
   (channel?'CH '+channel+' → '+(keyboard?moduleName(keyboard):tr('controlsOnly'))+' · ':'')+'Jump</p>'+
   '<p id="learnHint">'+tr('learnHint')+'</p><div class="ctrlRow">'+button('learnDial','learnDial')+button('learnButton','learnButton')+'</div><hr>'+
   list.map(b=>'<div class="ctrlRow"><span>'+c.label(b.source)+' → '+escapeName(c.destination(b))+'</span>'+c.button(b.source,tr('removeMap'))+'</div>').join('')+
   '<div class="actions">'+(channel?button('panic','panic'):'')+button('disconnectInput','disconnectInput')+'<button class="primary" data-close>'+tr('close')+'</button></div></div>');
  $('#controllerHome').onclick=e=>{
   const b=e.target.closest('button');if(!b)return;
   if(b.id==='panic')panic();
   if(b.id==='disconnectInput'){disconnect();setup()}
   if(b.dataset.ctrl){c.store({source:b.dataset.ctrl});dashboard()}
   if(b.id==='learnDial'||b.id==='learnButton'){
    learning=b.id==='learnDial'?'dial':'button';
    $('#learnHint').textContent=tr(learning==='dial'?'moveInput':'pressInput');
   }
  };
 }
 function choose(devices,isMidi){
  if(!modal.open||!$('#findInput'))return;
  if(!devices.length){$('#inputStatus').textContent=tr(isMidi?'noMidi':'noPad');return}
  const keys=active().filter(m=>m.type==='miniKeys');
  dialog(tr('controllerSetup'),'<p>'+tr('pickDevice')+'</p><select id="portName" aria-label="'+tr('pickDevice')+'"></select>'+
   (isMidi?'<div class="ctrlRow"><label>CH <select id="midiChannel"></select></label><select id="keyTarget" aria-label="'+tr('miniTarget')+'"></select></div><p>'+tr('keyHint')+'</p>':'')+
   '<div class="actions"><button class="primary" id="connectInput">'+tr('connectInput')+'</button></div>');
  devices.forEach((p,i)=>$('#portName').add(new Option(p.name||p.id,i)));
  if(isMidi){
   for(let i=1;i<=16;i++)$('#midiChannel').add(new Option(i,i));
   keys.forEach(m=>$('#keyTarget').add(new Option(displayName(m),m.id)));
   $('#keyTarget').add(new Option(tr('controlsOnly'),''));
  }
  $('#connectInput').onclick=async()=>{
   device=devices[+$('#portName').value];
   if(isMidi){
    channel=+$('#midiChannel').value;keyboard=c.unit($('#keyTarget').value);
    device.onstatechange=()=>{if(device?.state==='disconnected')lost()};
    device.onmidimessage=midi;
    if(sound.powered)await sound.ctx.resume();
   }else watchPad(device);
   dashboard();
  };
 }
 function setup(){
  if(device)return dashboard();
  dialog(tr('controllerSetup'),'<div id="findInput"><p>'+tr('findInput')+'</p><div class="ctrlRow">'+button('findMidi','findMidi')+button('findPad','findPad')+'</div><p role="status" id="inputStatus"></p></div>');
  $('#findMidi').onclick=async()=>{
   const status=$('#inputStatus');
   if(!navigator.requestMIDIAccess){status.textContent=tr('unsupportedMidi');return}
   try{
    const access=await navigator.requestMIDIAccess({sysex:false});
    choose([...access.inputs.values()].filter(p=>p.state!=='disconnected'),true);
   }catch{status.textContent=tr('blockedMidi')}
  };
  $('#findPad').onclick=()=>{
   try{choose([...navigator.getGamepads()].filter(Boolean),false)}catch{$('#inputStatus').textContent=tr('noPad')}
  };
 }
 c.devices.set('input',{disconnect});
 window.addEventListener('blur',panic);
 document.addEventListener('close',e=>{if(e.target.id==='modal'&&!e.target.open)learning=null},true);
 return {setup};
})();
