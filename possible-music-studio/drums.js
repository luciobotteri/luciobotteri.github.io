'use strict';
module('drums','phrases','ListMusic',{}, {mute:true,group:'beat',tone:'green'});
// GM key numbers identify the percussion voices. Waveforms are synthesized here.
const kitNames=['High Q','Slap','Scratch ↑','Scratch ↓','Sticks','Click','Metro','Bell','Kick','Kick 2','Rim','Snare','Clap','E. Snare','Floor Tom','Closed HH','Low Tom','Pedal HH','Mid Tom','Open HH','Tom','High Tom','Crash','High Tom 2','Ride','China','Ride Bell','Tamb.','Splash','Cowbell','Crash 2','Vibra','Ride 2','Hi Bongo','Lo Bongo','Mute Conga','Hi Conga','Lo Conga','Hi Timbale','Lo Timbale','Hi Agogo','Lo Agogo','Cabasa','Maracas','Whistle','Long Whistle','Guiro','Long Guiro','Claves','Hi Block','Lo Block','Mute Cuica','Cuica','Triangle','Triangle 2','Shaker','Jingle','Bell Tree','Castanet','Mute Surdo','Surdo'];
const kitName=code=>kitNames[code-27]||'GM '+code;
const drumHit=(on=false,velocity=100,chance=100,locked=false)=>({on,velocity,chance,locked});
const drumRow=(key,count,channel=1)=>({key,channel,label:'',mute:false,solo:false,hits:Array.from({length:count},()=>drumHit())});
function splitCell(h){
 const mode=readInt(h.mode,0,3),v=readInt(h.velocity,1,127),p=readInt(h.chance,0,100);
 return [1,2].map(bit=>drumHit(!!(mode&bit),v,p));
}
const drumPresets=[
 ['Pulse',[35,38,42,46],['10001000','00100010','11111111','00020002']],
 ['House',[36,39,42,46],['10101010','00100010','02020202','01010101']],
 ['Break',[35,40,44,37],['10020120','00100012','31313131','01000120']],
 ['Blank',[35,38,44,46],['00000000','00000000','00000000','00000000']]
];
function kitClip(index=0){
 const [,keys,beats]=drumPresets[index];
 return {kind:'drums',grid:2,name:'',division:16,rows:keys.map((key,i)=>({...drumRow(key,0,i+1),
  hits:[...beats[i]].flatMap(k=>splitCell({mode:+k,velocity:100,chance:100}))}))};
}
function decodeDrums(c){
 if(!Array.isArray(c.rows)||!(c.grid===undefined||c.grid===2))throw Error('drums');
 readInt(c.rows.length,1,8);
 if(c.grid===2&&c.steps!==undefined)c=expandRhythm(c);
 const legacy=c.grid===undefined,count=readInt(c.rows[0].hits.length,1,legacy?64:128);
 const used=new Set();
 return {grid:2,division:legacy?c.division*2:c.division,rows:c.rows.map((r,i)=>{
  if(!Array.isArray(r.hits)||r.hits.length!==count)throw Error('row');
  const hits=legacy?r.hits.flatMap(splitCell):r.hits.map(h=>{
   if(typeof h.on!=='boolean'||typeof h.locked!=='boolean')throw Error('hit');
   const hit=drumHit(h.on,readInt(h.velocity,1,127),readInt(h.chance,0,100),h.locked);
   if(h.timing!=null)hit.timing=readInt(h.timing,-49,49);
   if(h.ratchet!=null)hit.ratchet=readInt(h.ratchet,1,8);
   return hit;
  });
  const channel=legacy?i+1:readInt(r.channel,1,8);
  if(used.has(channel))throw Error('channel');
  used.add(channel);
  const label=typeof r.label==='string'?r.label.trim().slice(0,40):'';
  const row={...drumRow(readInt(r.key,0,127),0,channel),label,mute:!!r.mute,solo:!!r.solo,hits};
  const compat=legacy?r:r.compat;
  if(compat)row.compat={volume:readInt(compat.volume,0,100),pan:readInt(compat.pan,-100,100),silentKit:!legacy&&!!compat.silentKit};
  return row;
 })};
}
// Only the mobile projection pairs two consecutive positions. Studio keeps both.
function drumsPM(c){
 return {notes:c.rows.map(r=>Array.from({length:Math.ceil(r.hits.length/2)},(_,i)=>{
  const a=r.hits[2*i],b=r.hits[2*i+1];
  return {b:a.on?r.key:undefined,u:b?.on?r.key:undefined,v:!a.on&&b?.on?b.velocity:a.velocity};
 }))};
}
function drumsFromPM(d,title){
 const rows=d.sequence.notes.map((a,i)=>{
  const codes=new Set(a.flatMap(h=>[h.b,h.u]).filter(v=>v!=null));
  if(codes.size>1)throw Error('multiple keys');
  const row={volume:100,pan:0,...drumRow([...codes][0]??[35,38,44,46][i]??42,0)};
  row.hits=a.map(h=>({mode:(h.b!=null?1:0)+(h.u!=null?2:0),velocity:h.v??100,chance:100}));
  return row;
 });
 const clip=readClip({name:title,kind:'drums',division:8,rows},'drums');
 for(const row of clip.rows)delete row.compat;
 return clip;
}
const drumCache=new WeakMap();
function drumBuffer(ctx,key){
 if(!drumCache.has(ctx))drumCache.set(ctx,new Map());
 const cache=drumCache.get(ctx);if(cache.has(key))return cache.get(key);
 const sr=ctx.sampleRate,kick=[35,36,86,87].includes(key),snare=[38,40].includes(key);
 const cymbal=[42,44,46,49,51,52,55,57,59,82].includes(key);
 const tail=key===42?.105:key===44?.14:key===46?.52:cymbal?1.1:kick?.59:snare?.32:key===39?.28:.12+key%5*.055;
 const buf=ctx.createBuffer(1,Math.ceil(sr*tail),sr),data=buf.getChannelData(0),rand=randomSource(789+key);
 const freq=([41,43,45,47,48,50].includes(key)?80*2**((key-41)/10):170+((key*53)%660));
 let old=0;
 for(let i=0;i<data.length;i++){
  const t=i/sr,phase=2*Math.PI*t,env=Math.exp(-7*t/tail),w=rand(),hi=w-old;old=w;
  let y;
  if(kick)y=.9*Math.sin(phase*(key===35?48:56)+27*(1-Math.exp(-38*t)))+.24*w*Math.exp(-190*t);
  else if(snare)y=.49*Math.sin(phase*(key===38?184:218))+.68*w;
  else if(key===39)y=hi*.58*(t<.046?Math.exp(-120*(t%.015))*1.6:1);
  else if(cymbal)y=.43*hi+.08*Math.sin(phase*key*86)+.09*Math.sin(phase*key*127);
  else if([29,30,54,58,69,70,73,74].includes(key))y=hi*.5*Math.sin(phase*(key-16));
  else if([37,53,56,67,68,80,81,83,84].includes(key))y=.5*Math.sin(phase*freq)+.28*Math.sin(phase*freq*2.63)+.15*hi;
  else y=.76*Math.sin(freq*phase+5*(1-Math.exp(-62*t)))+.15*hi*Math.exp(-80*t);
  data[i]=y*env;
 }
 cache.set(key,buf);return buf;
}
// Schedule only attacks in the current clock window, including early hits
// from the next step. Keep a single probability decision for the whole roll.
function playKit({item,clip,index,pos,time,step,trigger,clock,muted,windowStart=-.5,windowEnd=1,first=false,decisions=new Map(),origin=0}){
 const events=[];
 const solo=clip.rows.some(r=>r.solo);
 if(!muted)for(const row of clip.rows){
  const h=row.hits[pos],old=row.compat;
  if(!h.on||row.mute||solo&&!row.solo||old?.volume===0)continue;
  const count=h.ratchet||1,offset=(h.timing||0)/100;
  const start=first?Math.max(0,offset):offset;
  const interval=(1-Math.max(0,start))/count;
  for(let j=0;j<count;j++){
   const at=start+j*interval;
   if(at<windowStart-1e-8||at>=windowEnd-1e-8)continue;
   const id=origin+'/'+row.channel;
   if(!decisions.has(id))decisions.set(id,h.chance>0&&(clock.offline||Math.random()*100<h.chance));
   if(!decisions.get(id))continue;
  const velocity=h.velocity*(old?.volume??100)/100;
  // Only oscillators on a direct trigger use the gate duration. A percussion
  // envelope or drum receiver supplies its own articulation.
  const gate=old?Math.min(.22,step*2*.42):.105;
  events.push([item,'trig'+(row.channel-1),null,time+at*step,count===1?gate:Math.min(gate,step*interval*.8),velocity,{
   channel:row.channel,pan:old?.pan??0,silentKit:!!old?.silentKit
  }]);
  }
 }
 for(const args of events.sort((a,b)=>a[3]-b[3]))trigger(...args);
 return {index,i:pos};
}
const isDrumSource=m=>m?.type==='drums'||m?.type==='drumMapper';
const isKit=m=>m?.type==='drumKit'||m?.type==='drumKitPro';
function isPercussion(m){return isDrumSource(m)||isKit(m)}
function patternCapacity(m){return Math.max(...m.music.loops.flatMap(c=>c.rows.map(r=>r.channel)))}
function fitRows(clip,n){
 const byChannel=new Map(clip.rows.map(r=>[r.channel,r])),length=countClip(clip);
 clip.rows=Array.from({length:n},(_,i)=>byChannel.get(i+1)||drumRow(directKeys[i],length,i+1));
 return clip;
}
function setLanes(m,n){
 m.lanes=n;
 if(m.type==='drums')for(const c of m.music.loops)fitRows(c,n);
}
const drumHeight=m=>214+44*m.lanes;
function drumPorts(m){
 const ports=isKit(m)?{send:[100,100*74/drumHeight(m)]}:m.type==='drumMapper'?{notes:[0,50]}:{};
 for(let i=0;i<m.lanes;i++){
  const y=100*(122+44*i)/drumHeight(m);
  if(isDrumSource(m))ports['trig'+i]=[100,y];else{
   ports['hit'+i]=[0,y];ports['send'+(i+1)]=[100*(i+1)/(m.lanes+1),100];
  }
 }
 return ports;
}
const channelName=row=>row.label||tr('channel')+' '+row.channel;
const availableChannels=(clip,current)=>Array.from({length:8},(_,i)=>i+1)
 .filter(channel=>!clip.rows.some(row=>row!==current&&row.channel===channel));
function hitButton(r,j,i){
 const h=r.hits[i];
 return editButton('hit',(h.on?h.chance<100?'<span class="hitOdds" style="--chance:'+h.chance+'%">'+h.chance+'%</span>':h.ratchet>1?'×'+h.ratchet:'●':'·')+(h.locked?'<span style="color:#473408;background:#ffda64;border-radius:4px">'+lockGlyph(true)+'</span>':''),channelName(r)+' · '+(i+1)+' · '+tr(h.on?'hitOn':'hit0')+' · '+tr('chanceStep')+' '+h.chance+'%',
  'data-hit="'+Number(h.on)+'" aria-pressed="'+h.on+'" data-rowkey="'+j+'" data-pos="'+(i)+'"');
}
function refreshDrumNames(kit){
 const joint=kitJoint(kit);
 if(joint)redrawMusic(byId(joint.from));
}
function drumFace(m){
 const joint=kitJoint(m),kit=joint&&byId(joint.to);
 const name=r=>r.label||(kit?(mediaSlot(kit,r.channel-1)?.name||kitName(kitKey(kit,r.channel,directKeys[r.channel-1]))):'');

 const clip=bankLoop(m),span=pageSteps(clip),start=getPage(clip)*span;
 return `<div class="pmFace pmDrums">
 <div class="pmDrumHeading">${loopHeader(m)}<span class="pmBusLabel">${kit?'':'TRIG OUT'}</span></div>
 <div class="pmDrumGrid">${clip.rows.map((r,j)=>`<div class="pmDrumRow" style="--cols:${span}">
 ${editButton('row',r.channel+(name(r)?' · '+escapeName(name(r)):''),channelName(r)+' · '+tr('edit'),'data-rowkey="'+j+'"')}
 ${editButton('muteRow',r.mute?'▶':r.solo?'S':'Ⅱ',tr(r.mute?'runClock':'pauseClock'),'data-rowkey="'+j+'" aria-pressed="'+r.mute+'"')}
 ${r.hits.slice(start,start+span).map((h,i)=>hitButton(r,j,start+i)).join('')}</div>`).join('')}</div>
 <div class="pmLine">${loopBar(m)}${loopFooter(m)}</div>
 <div class="pmLine">${editButton('kit',tr('kit'),tr('kit'))}${clip.rows.length<8?btn('addRow','Plus','addRow'):''}${editButton('editHit',icon('Pencil')+' '+tr('detail'),tr('detail'),'aria-pressed="'+hitEditing.has(m)+'"')}</div>
 
 </div>`;
}
const hitEditing=new WeakSet();
function kitChange(m){changeMusic(m)}
// Edit the original step even if the playhead moves during a drag.
function quickHit(el,point){
 const box=$('#quickActions'),m=modOf(el),j=+el.dataset.rowkey,i=+el.dataset.pos;
 const loop=m.music.selected,row=bankLoop(m).rows[j],hit=row.hits[i];
 const key='chance.'+loop+'.'+row.channel+'.'+i;
 choose(null);
 box.innerHTML='<div class="hitQuick"><label>'+tr('chanceStep')+' <output></output>'+
  '<input type="range" min="0" max="100" step="1" name="chance"></label>'+
  '<div>'+[25,50,75].map(v=>'<button data-odds="'+v+'">'+v+'%</button>').join('')+'</div></div>'+
  '<hr><button data-hit-details>'+icon('Pencil')+tr('detail')+'</button>';
 const slider=box.querySelector('input');
 function update(value){
  if(byId(m.id)!==m||m.music.selected!==loop||bankLoop(m).rows[j]!==row){box.hidePopover();return}
  if(value!==hit.chance)musicalControl(m,key,value);
  slider.value=hit.chance;
  box.querySelector('output').textContent=hit.chance+'%';
  for(const b of box.querySelectorAll('[data-odds]'))b.setAttribute('aria-pressed',String(+b.dataset.odds===hit.chance));
 }
 slider.oninput=()=>update(+slider.value);
 for(const b of box.querySelectorAll('[data-odds]'))b.onclick=()=>update(+b.dataset.odds);
 box.querySelector('[data-hit-details]').onclick=()=>{box.hidePopover();editHit(m,j,i)};
 for(const [k,name,min,max,init] of [['ratchet','hitRepeat',1,8,1],['timing','hitTiming',-49,49,0]]){
  const label=document.createElement('label');
  label.innerHTML=tr(name)+' <output></output><input type="range" min="'+min+'" max="'+max+'">';
  box.querySelector('.hitQuick').append(label);
  const control=label.querySelector('input'),out=label.querySelector('output');
  control.value=out.value=hit[k]??init;
  control.oninput=()=>{out.value=control.value;musicalControl(m,key.replace('chance',k),+control.value)};
 }
 update(hit.chance);
 showQuickBox(box,point);
}
function initDrumGestures(){
 let stroke,timer,held;
 rack.addEventListener('click',e=>{
  if(held&&e.target.closest('[data-hit]')===held){e.stopImmediatePropagation();e.preventDefault();held=null}
 },true);
 const clear=()=>{clearTimeout(timer);stroke=null};
 rack.addEventListener('contextmenu',e=>{
  const hit=e.target.closest('[data-hit]');if(!hit)return;
  e.preventDefault();clear();
  if(!modal.open&&held!==hit)quickHit(hit,e);
 });
 rack.addEventListener('pointerdown',e=>{
  held=null;
  if(!e.isPrimary){clear();return}
  clear();
  const el=e.target.closest('[data-hit]');if(!el||e.button!==0||e.shiftKey)return;
  const m=modOf(el);if(hitEditing.has(m))return;
  const j=+el.dataset.rowkey,i=+el.dataset.pos,row=bankLoop(m).rows[j];
  // The face can be redrawn while the pointer is down. Keep the original cells.
  const cells=Array.from(el.parentElement.querySelectorAll('[data-hit]'),b=>({i:+b.dataset.pos,box:b.getBoundingClientRect()}));
  stroke={pointer:e.pointerId,m,row,j,i,cells,x:e.clientX,y:e.clientY,on:!row.hits[i].on};
  timer=setTimeout(()=>{
   if(el.isConnected&&!modal.open){held=el;quickHit(el,e)}
   clear();
  },440);
 });
 rack.addEventListener('pointermove',e=>{
  const s=stroke;if(!s||s.pointer!==e.pointerId)return;
  if(!s.painting&&Math.hypot(e.clientX-s.x,e.clientY-s.y)<5)return;
  clearTimeout(timer);
  if(bankLoop(s.m).rows[s.j]!==s.row||modal.open)return clear();
  const cell=s.cells.find(({box})=>e.clientX>=box.left&&e.clientX<=box.right&&e.clientY>=box.top&&e.clientY<=box.bottom);
  if(!cell||cell.i===s.i)return;
  if(!s.painting){rack.setPointerCapture(e.pointerId);s.painting=true}
  // Fill skipped cells even when a fast stroke produces just one move event.
  for(let i=Math.min(s.i,cell.i);i<=Math.max(s.i,cell.i);i++){
   if(s.row.hits[i].on!==s.on)musicalControl(s.m,'on.'+s.m.music.selected+'.'+s.row.channel+'.'+i,s.on);
  }
  s.i=cell.i;
 });
 for(const type of ['pointerup','pointercancel'])document.addEventListener(type,e=>{
  if(e.pointerId===stroke?.pointer)clear();
 },true);

}
function editDrumRow(m,j){
 const c=bankLoop(m),r=c.rows[j];
 const label='<label>'+tr('rename')+'<input name="label" maxlength="40" value="'+escapeName(r.label)+'" placeholder="'+tr('channel')+' '+r.channel+'"></label>';
 const form=liveForm(tr('channel')+' '+r.channel,label+
  checkField('mute','pauseClock',r.mute)+checkField('solo','soloRow',r.solo),f=>{
   Object.assign(r,{label:f.get('label').trim(),mute:f.has('mute'),solo:f.has('solo')});
   changeMusic(m);
  },editButton('saveRow',tr('saveRow'),tr('saveRow')));
 form.querySelector('[data-music=saveRow]').onclick=()=>saveClipDialog(m,r);
}
function editHit(m,j,i){
 const r=bankLoop(m).rows[j],h=r.hits[i];
 liveForm(escapeName(channelName(r))+' · '+(i+1),checkField('hit','hitOn',h.on)+checkField('lock','lockHit',h.locked)+
  numberField('vel','velocity',h.velocity,1,127)+numberField('chance','chance',h.chance,0,100)+
  numberField('ratchet','hitRepeat',h.ratchet??1,1,8)+numberField('timing','hitTiming',h.timing??0,-49,49),f=>{
   const values={on:f.has('hit'),locked:f.has('lock'),velocity:+f.get('vel'),chance:+f.get('chance'),timing:+f.get('timing'),ratchet:+f.get('ratchet')};
   const k=Object.keys(values).find(k=>values[k]!==(h[k]??(k==="timing"?0:1)));
   if(k)musicalControl(m,k+'.'+m.music.selected+'.'+r.channel+'.'+i,values[k]);
  });
}
function kitClick(m,d,e){
 if(modal.open)return;
 const c=bankLoop(m),j=+d.rowkey,i=+d.pos,r=c.rows[j];
 switch(d.music){
  case 'row':return editDrumRow(m,j);
  case 'muteRow':return musicalControl(m,'muteRow.'+m.music.selected+'.'+r.channel,!r.mute);
  case 'addRow':return expandDrum(m);
  case 'editHit':if(hitEditing.has(m))hitEditing.delete(m);else hitEditing.add(m);redrawMusic(m);return;
  case 'hit':
   if(hitEditing.has(m)||e.shiftKey)return editHit(m,j,i);
   return musicalControl(m,'on.'+m.music.selected+'.'+r.channel+'.'+i,!r.hits[i].on);
  case 'kit':
   dialog(tr('kit'),drumPresets.map(([label],k)=>`<button class="option" data-kit="${k}">${k===3?tr('emptyKit'):label}</button>`).join('')+'<p>'+tr('drumTip')+'</p>');
   for(const button of all('[data-kit]'))button.onclick=()=>{
    Object.assign(c,fitRows({...kitClip(+button.dataset.kit),name:c.name},m.lanes));modal.close();kitChange(m);
   };
   return;
 }
 kitChange(m);
}
musicTypes.set('drums',{signal:'trigger',create:()=>newBank(kitClip()),read:r=>readBank(r,'drums'),decode:decodeDrums,
 toPM:drumsPM,fromPM:drumsFromPM,ports:drumPorts,
 size:m=>[720,drumHeight(m)],face:drumFace,paint:markPlayhead,
 play:playKit,click:kitClick,empty:c=>({...kitClip(3),division:c.division,rows:c.rows.map(r=>({...r,hits:r.hits.map(()=>drumHit())}))}),
 resize(c,count){for(const r of c.rows)r.hits=Array.from({length:count},(_,i)=>r.hits[i]||drumHit())}
});
