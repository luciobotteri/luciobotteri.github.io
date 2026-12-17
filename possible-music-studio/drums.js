'use strict';
module('drums','phrases',48,'Drum',{}, {tone:'green'});
// GM key numbers identify the percussion voices. Waveforms are synthesized here.
const kitNames=['High Q','Slap','Scratch ↑','Scratch ↓','Sticks','Click','Metro','Bell','Kick','Kick 2','Rim','Snare','Clap','E. Snare','Floor Tom','Closed HH','Low Tom','Pedal HH','Mid Tom','Open HH','Tom','High Tom','Crash','High Tom 2','Ride','China','Ride Bell','Tamb.','Splash','Cowbell','Crash 2','Vibra','Ride 2','Hi Bongo','Lo Bongo','Mute Conga','Hi Conga','Lo Conga','Hi Timbale','Lo Timbale','Hi Agogo','Lo Agogo','Cabasa','Maracas','Whistle','Long Whistle','Guiro','Long Guiro','Claves','Hi Block','Lo Block','Mute Cuica','Cuica','Triangle','Triangle 2','Shaker','Jingle','Bell Tree','Castanet','Mute Surdo','Surdo'];
const kitName=code=>kitNames[code-27]||'GM '+code;
const drumHit=(mode=0)=>({mode,velocity:100,chance:100});
const drumRow=(key,count)=>({key,volume:80,pan:0,mute:false,solo:false,hits:Array.from({length:count},()=>drumHit())});
const drumPresets=[
 ['Pulse',[35,38,42,46],['10001000','00100010','11111111','00020002']],
 ['House',[36,39,42,46],['10101010','00100010','02020202','01010101']],
 ['Break',[35,40,44,37],['10020120','00100012','31313131','01000120']],
 ['Blank',[35,38,44,46],['00000000','00000000','00000000','00000000']]
];
function kitClip(index=0){
 const [,keys,beats]=drumPresets[index];
 return {kind:'drums',name:'',division:8,rows:keys.map((key,i)=>({...drumRow(key,8),hits:[...beats[i]].map(k=>drumHit(+k))}))};
}
function decodeDrums(c){
 if(!Array.isArray(c.rows))throw Error('drums');
 readInt(c.rows.length,1,8);
 const count=readInt(c.rows[0].hits.length,1,64);
 return {rows:c.rows.map(r=>{
  if(!Array.isArray(r.hits)||r.hits.length!==count)throw Error('row');
  return {key:readInt(r.key,0,127),volume:readInt(r.volume,0,100),pan:readInt(r.pan,-100,100),mute:!!r.mute,solo:!!r.solo,
   hits:r.hits.map(h=>({mode:readInt(h.mode,0,3),velocity:readInt(h.velocity,1,127),chance:readInt(h.chance,0,100)}))};
 })};
}
function drumsPM(c){
 return {notes:c.rows.map(r=>r.hits.map(h=>({b:h.mode&1?r.key:undefined,u:h.mode&2?r.key:undefined,v:h.velocity})))};
}
function drumsFromPM(d,title){
 const rows=d.sequence.notes.map((a,i)=>{
  const codes=new Set(a.flatMap(h=>[h.b,h.u]).filter(v=>v!=null));
  if(codes.size>1)throw Error('multiple keys');
  const row=drumRow([...codes][0]??[35,38,44,46][i]??42,0);
  row.hits=a.map(h=>({...drumHit((h.b!=null?1:0)+(h.u!=null?2:0)),velocity:h.v??100}));
  return row;
 });
 return readClip({name:title,kind:'drums',division:8,rows},'drums');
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
function buildKit({n,ctx,gain}){
 n.out=gain(.65);
 n.rows=Array.from({length:8},()=>{
  const pan=ctx.createStereoPanner();pan.connect(n.out);return pan;
 });
}
function playKit({item,clip,index,pos,time,step,trigger,ctx,n,clock,muted}){
 const solo=clip.rows.some(r=>r.solo);
 if(!muted)clip.rows.forEach((row,i)=>{
  const h=row.hits[pos];
  if(!h.mode||row.mute||solo&&!row.solo||!row.volume)return;
  for(const beat of [1,2]){
   if(!(h.mode&beat)||h.chance<=0||!clock.offline&&Math.random()*100>=h.chance)continue;
   const at=time+(beat===2?step/2:0),velocity=h.velocity*row.volume/100;
   const source='trig'+i;
   // Choose the internal kit or an external voice at dispatch. Pending
   // hits can change destination without rolling the chance a second time.
   const key=row.key,pan=row.pan;
   trigger(item,source,null,at,Math.min(.22,step*.42),velocity,when=>{
    const voice=ctx.createBufferSource(),amp=ctx.createGain();
    amp.gain.value=velocity/127;
    n.rows[i].pan.setValueAtTime(pan/100,when);
    voice.buffer=drumBuffer(ctx,key);
    voice.connect(amp).connect(n.rows[i]);voice.start(when);
    return ()=>{voice.stop();voice.disconnect()};
   });
  }
 });
 return {index,i:pos};
}
function drumPorts(){
 const ports={send:[100,14]};
 for(let i=0;i<8;i++)ports['trig'+i]=[(i+1)*100/9,100];
 return ports;
}
const hitMark=['·','●','◐','●●'];
function drumFace(m){
 const clip=bankLoop(m),start=getPage(clip)*8;
 return `<div class="pmFace pmDrums">
 ${loopHeader(m)}
 <div class="pmDrumGrid">${clip.rows.map((r,j)=>`<div class="pmDrumRow">
 ${editButton('row',(j+1)+' '+escapeName(kitName(r.key)),kitName(r.key)+' · '+tr('edit'),'data-rowkey="'+j+'"')}
 ${editButton('muteRow',r.solo?'S':'M',tr('mute'),'data-rowkey="'+j+'" aria-pressed="'+r.mute+'"')}
 ${r.hits.slice(start,start+8).map((h,i)=>editButton('hit',hitMark[h.mode],kitName(r.key)+' · '+(start+i+1)+' · '+tr('hit'+h.mode),
  'data-hit="'+h.mode+'" data-rowkey="'+j+'" data-pos="'+(start+i)+'"')).join('')}</div>`).join('')}</div>
 <div class="pmLine">${loopBar(m)}${loopFooter(m)}</div>
 <div class="pmLine">${editButton('kit',tr('kit'),tr('kit'))}${clip.rows.length<8?btn('addRow','Plus','addRow'):''}${editButton('editHit',icon('Pencil')+' '+tr('detail'),tr('detail'),'aria-pressed="'+hitEditing.has(m)+'"')}</div>
 <div class="pmOutputs">${Array.from({length:8},(_,i)=>'<small>'+(i+1)+'</small>').join('')}</div>
 </div>`;
}
const hitEditing=new WeakSet();
function kitChange(m){changeMusic(m)}
// Long press opens the same editor as a shift-click.
function initDrumGestures(){
 let timer;
 rack.addEventListener('pointerdown',e=>{
  clearTimeout(timer);
  const el=e.target.closest('[data-hit]');if(!el||e.button!==0)return;
  timer=setTimeout(()=>{
   if(el.isConnected&&!modal.open)editHit(modOf(el),+el.dataset.rowkey,+el.dataset.pos);
  },440);
 });
 for(const type of ['pointerup','pointercancel','pointermove'])rack.addEventListener(type,e=>{
  if(type!=='pointermove'||Math.abs(e.movementX)+Math.abs(e.movementY)>5)clearTimeout(timer);
 });
 rack.addEventListener('contextmenu',e=>{if(e.target.closest('[data-hit]'))e.preventDefault()});
}
function editDrumRow(m,j){
 const c=bankLoop(m),r=c.rows[j],opts=kitNames.map((name,i)=>[i+27,(i+27)+' · '+name]);
 if(!kitNames[r.key-27])opts.unshift([r.key,kitName(r.key)]);
 const form=musicForm(tr('channel')+' '+(j+1),selectField('key','voice',r.key,opts)+
  numberField('vol','volume',r.volume,0,100)+numberField('pan','pan',r.pan,-100,100)+checkField('mute','mute',r.mute)+checkField('solo','soloRow',r.solo),f=>{
   rememberLoop(m);Object.assign(r,{key:+f.get('key'),volume:+f.get('vol'),pan:+f.get('pan'),mute:f.has('mute'),solo:f.has('solo')});
   changeMusic(m);
  },c.rows.length>1?btn('deleteRow','Trash2','removeRow'):'');
 const del=form.querySelector('[data-music=deleteRow]');
 if(del)del.onclick=()=>{
  if(!confirm(tr('removeRow')+'?'))return;
  rememberLoop(m);c.rows.splice(j,1);modal.close();kitChange(m);
 };
}
function editHit(m,j,i){
 const r=bankLoop(m).rows[j],h=r.hits[i];
 musicForm(kitName(r.key)+' · '+(i+1),selectField('hit','beat',h.mode,[0,1,2,3].map(k=>[k,tr('hit'+k)]))+
  numberField('vel','velocity',h.velocity,1,127)+numberField('chance','chance',h.chance,0,100),f=>{
   rememberLoop(m);Object.assign(h,{mode:+f.get('hit'),velocity:+f.get('vel'),chance:+f.get('chance')});changeMusic(m);
  });
}
function kitClick(m,d,e){
 if(modal.open)return;
 const c=bankLoop(m),j=+d.rowkey,i=+d.pos,r=c.rows[j];
 switch(d.music){
  case 'row':return editDrumRow(m,j);
  case 'muteRow':rememberLoop(m);r.mute=!r.mute;break;
  case 'addRow':rememberLoop(m);c.rows.push(drumRow(39,countClip(c)));break;
  case 'editHit':if(hitEditing.has(m))hitEditing.delete(m);else hitEditing.add(m);redrawMusic(m);return;
  case 'hit':
   if(hitEditing.has(m)||e.shiftKey)return editHit(m,j,i);
   rememberLoop(m);r.hits[i].mode=(r.hits[i].mode+1)%4;break;
  case 'kit':
   dialog(tr('kit'),drumPresets.map(([label],k)=>`<button class="option" data-kit="${k}">${k===3?tr('emptyKit'):label}</button>`).join('')+'<p>'+tr('drumTip')+'</p>');
   for(const button of all('[data-kit]'))button.onclick=()=>{
    rememberLoop(m);c.rows=kitClip(+button.dataset.kit).rows;modal.close();kitChange(m);
   };
   return;
 }
 kitChange(m);
}
musicTypes.set('drums',{signal:'audio',create:()=>newBank(kitClip()),read:r=>readBank(r,'drums'),decode:decodeDrums,
 toPM:drumsPM,fromPM:drumsFromPM,ports:drumPorts,
 size:m=>[490,248+bankLoop(m).rows.length*36],face:drumFace,paint:markPlayhead,
 play:playKit,build:buildKit,click:kitClick,empty:c=>({...kitClip(3),division:c.division,rows:c.rows.map(r=>({...r,hits:r.hits.map(()=>drumHit())}))}),
 resize(c,count){for(const r of c.rows)r.hits=Array.from({length:count},(_,i)=>r.hits[i]||drumHit())}
});
