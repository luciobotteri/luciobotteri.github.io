'use strict';
const chordShapes=[
 ['Maj',0,4,7],['Min',0,3,7],['Dim',0,3,6],['Aug',0,4,8],
 ['Maj7',0,4,7,11],['m7',0,3,7,10],['7',0,4,7,10],['ø7',0,3,6,10],
 ['sus2',0,2,7],['sus4',0,5,7],['6',0,4,7,9],['m6',0,3,7,9],
 ['Maj9',0,4,7,11,14],['m9',0,3,7,10,14],['9',0,4,7,10,14],['Power',0,7]
];
function chordNotes(d,root){
 const offsets=(d.chordPad<16?chordShapes[d.chordPad].slice(1):d.slots[d.chordPad-16].notes.slice());
 for(let i=0;i<d.inversion;i++){
  let first=offsets.shift()+12;
  while(first<=offsets.at(-1))first+=12;
  offsets.push(first);
 }
 const notes=offsets.map(v=>root+v).filter(n=>n>=0&&n<=127);
 return d.strum<0?notes.reverse():notes;
}
module('chordMaker','noteTools','KeyboardMusic',{},{
 tone:'violet',bypass:true,sockets:{notes:{accepts:['notes']}},ports:{notes:[0,21],send:[100,21]}
});
musicTypes.set('chordMaker',{
 signal:'notes',size:()=>[408,534],
 create:()=>({chordPad:4,inversion:0,strum:0,slots:Array.from('ABCD',name=>({name,notes:[0,4,7]}))}),
 read(d){
  if(!Array.isArray(d.slots)||d.slots.length!==4)throw Error('Chord slots');
  return {chordPad:readInt(d.chordPad,0,19),inversion:readInt(d.inversion,0,3),strum:readInt(d.strum,-120,120),slots:d.slots.map(({name,notes})=>{
   if(typeof name!=='string'||!Array.isArray(notes)||!notes.length||notes.length>21||notes.some((x,i)=>!Number.isInteger(x)||x<0||x>20||i&&x<=notes[i-1]))throw Error('Chord');
   return {name:name.slice(0,20),notes:notes.slice()};
  })};
 },
 face:chordFace,
 build({n}){n.noteOutputs=new Map([['send',[]]])},
 click(m,d){if(d.music==='chordPad')musicalControl(m,'chordPad',+d.padIndex);else editChord(m,d)}
});
// A stack owns held roots, and one output row owns all of the current chord's releases.
function chordVoice(n,ctx,deliver,release,offline){
 const row=n.noteOutputs.get('send'),roots=[],timed=[];
 let root,timer,attacks=[];
 function silence(){
  for(const out of row){out.end=ctx.currentTime;release(out)}
  row.length=0;attacks=[];
 }
 function emit(source,note,time,end){
  const out={item:n.item,key:n.item.id+':send',serial:source.serial,note,time,end,velocity:source.velocity,releases:offline?undefined:new Map()};
  row.push(out);deliver(out)
 }
 function update(force=false){
  clearTimeout(timer);
  const now=ctx.currentTime;
  for(let i=roots.length-1;i>=0;i--)if(roots[i].end<=now)roots.splice(i,1);
  const next=roots.filter(x=>x.time<=now).at(-1);
  if(next!==root||force){
   silence();root=next;n.rootNote=root?.note;
   if(root&&n.item.mode!=='mute'){
    const current=n.item.music,draft=chordDrafts.get(n.item);
    const d=draft&&draft.index===current.chordPad-16?{...current,slots:current.slots.map((s,i)=>i===draft.index?draft:s)}:current;
    const notes=n.item.mode==='bypass'?[root.note]:chordNotes(d,root.note);
    attacks=notes.map((note,i)=>({note,at:now+i*Math.abs(d.strum)/1000}));
   }
  }
  while(attacks.length&&attacks[0].at<=now)emit(root,attacks.shift().note,now,Infinity);
  const at=Math.min(attacks[0]?.at??Infinity,...roots.map(x=>x.time>now?x.time:x.end));
  if(Number.isFinite(at))timer=setTimeout(update,Math.max(1,(at-now)*1000));
 }
 n.receiveChord=event=>{
  if(offline){timed.push(event);return}
  roots.push(event);update();
  return ()=>{const i=roots.indexOf(event);if(i>=0){roots.splice(i,1);update()}}
 };
 n.renderChord=()=>{
  if(!timed.length)return;
  const times=[...new Set(timed.flatMap(e=>[e.time,e.end]))].sort((a,b)=>a-b);
  let prev,start;
  for(const time of times){
   const next=timed.findLast(e=>e.time<=time&&e.end>time);
   if(next===prev)continue;
   if(prev&&n.item.mode!=='mute'){
    const notes=n.item.mode==='bypass'?[prev.note]:chordNotes(n.item.music,prev.note);
    notes.forEach((v,i)=>{const at=start+i*Math.abs(n.item.music.strum)/1000;if(at<time)emit(prev,v,at,time)});
   }
   prev=next;start=time;
  }
  timed.length=0;
 };
 n.revoice=()=>update(true);
 n.clearChord=n.dispose=()=>{clearTimeout(timer);roots.length=timed.length=0;root=n.rootNote=undefined;silence()};
}

const chordDrafts=new WeakMap();
function revoiceChord(m){(sound.graph||keyboardGraph)?.nodes.get(m.id)?.revoice?.()}
function strumLabel(v){return (v<0?'↓ ':v>0?'↑ ':'')+Math.abs(v)+' ms'}
function chordFace(m){
 const d=m.music,draft=chordDrafts.get(m);
 const button=(key,label,attrs='')=>'<button data-music="'+key+'" '+attrs+'>'+label+'</button>';
 const pad=(name,i)=>button('chordPad',escapeName(name),'data-pad-index="'+i+'" aria-pressed="'+(i===d.chordPad)+'" title="'+escapeName(name)+'"');
 const pads=draft?'<div class="chordEditor"><input maxlength="20" aria-label="'+tr('chordName')+'" value="'+escapeName(draft.name)+'"><small>'+tr('chordIntervals')+'</small><div>'+Array.from({length:21},(_,i)=>button('interval',i?'+'+i:'0','data-step="'+i+'" aria-pressed="'+draft.notes.includes(i)+'"')).join('')+'</div></div>':
 '<div class="chordPads">'+chordShapes.map(([name],i)=>pad(name,i)).join('')+'</div>';
 return '<div class="pmFace chordFace"><div data-chord-screen="'+m.id+'">'+chordScreen(null,[])+'</div>'+pads+
 '<div class="chordTitle"><strong>'+tr('chordCustom')+'</strong>'+(draft?button('cancelChord',tr('cancel'))+button('saveChord',tr('chordSave')):button('editChord',tr('edit'),d.chordPad<16?'disabled':''))+'</div>'+
 '<div class="chordPads" '+(draft?'inert':'')+'>'+d.slots.map((s,i)=>pad(s.name,i+16)).join('')+'</div>'+
 '<div class="chordControls">'+playerSelect('inversion','inversion',d.inversion,[0,1,2,3],v=>v?String(v):tr('chordRoot'))+
 '<label>'+tr('strum')+'<input data-strum type="range" min="-120" max="120" value="'+d.strum+'"><output>'+strumLabel(d.strum)+'</output></label></div></div>';
}
function chordScreen(root,notes){
 const base=Math.floor((root??48)/12)*12;
 let whites='',blacks='',x=0;
 for(let i=0;i<48;i++){
  const black=[1,3,6,8,10].includes(i%12),lit=notes.includes(base+i);
  const fill=lit?'var(--tone)':black?'#181c24':'#dae0eb';
  if(black)blacks+='<rect x="'+(x-3.5)+'" width="6" height="24" rx="1" stroke="#161922" stroke-width="1" fill="'+fill+'"/>';
  else{
   whites+='<rect x="'+x+'" width="9" height="40" rx="1" fill="'+fill+'"/>';
   x+=10;
  }
 }
 return '<div>IN<b>'+(root==null?'—':pitchName(root))+'</b></div><div><svg viewBox="0 0 279 40">'+whites+blacks+'</svg><div>'+notes.map(v=>pitchName(v)).join(' · ')+'</div></div>';
}
function paintChords(graph){
 for(const el of document.querySelectorAll('[data-chord-screen]')){
  const n=graph?.nodes.get(+el.dataset.chordScreen),root=n?.rootNote,notes=n?.noteOutputs?.get('send').map(e=>e.note)??[];
  const stamp=[root,...notes].join(',');
  if(el.dataset.stamp!==stamp){el.dataset.stamp=stamp;el.innerHTML=chordScreen(root==null?null:Math.round(root),notes.map(Math.round))}
 }
}
function editChord(m,a){
 const d=m.music,i=d.chordPad-16,draft=chordDrafts.get(m);
 if(a.music==='editChord'&&i>=0)chordDrafts.set(m,{...d.slots[i],index:i,notes:d.slots[i].notes.slice()});
 else if(!draft)return;
 else if(a.music==='interval'){
  const v=+a.step,at=draft.notes.indexOf(v);
  if(at<0)draft.notes.push(v);else if(draft.notes.length>1)draft.notes.splice(at,1);
  draft.notes.sort((a,b)=>a-b);
  revoiceChord(m);
 }else{
  chordDrafts.delete(m);
  if(a.music==='saveChord'){
   d.slots[draft.index]={name:draft.name.trim()||'ABCD'[draft.index],notes:draft.notes};
   save();
  }
  revoiceChord(m);
 }
 redrawMusic(m);
}
document.addEventListener('input',e=>{
 const el=e.target;
 if(el.matches('.chordEditor input'))chordDrafts.get(modOf(el)).name=el.value;
 if(el.matches('[data-strum]'))performAction(modOf(el),'strum',+el.value);
});
document.addEventListener('change',e=>{
 const el=e.target;
 if(el.matches('[data-strum]')&&!momentsPanel.take(modOf(el),'strum',+el.value))save();
});
