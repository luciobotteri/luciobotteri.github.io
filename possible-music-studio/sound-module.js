'use strict';
const gmPrograms=[
'Acoustic Grand Piano|Bright Acoustic Piano|Electric Grand Piano|Honky-tonk Piano|Electric Piano 1|Electric Piano 2|Harpsichord|Clavinet',
'Celesta|Glockenspiel|Music Box|Vibraphone|Marimba|Xylophone|Tubular Bells|Dulcimer',
'Drawbar Organ|Percussive Organ|Rock Organ|Church Organ|Reed Organ|Accordion|Harmonica|Tango Accordion',
'Acoustic Guitar (nylon)|Acoustic Guitar (steel)|Electric Guitar (jazz)|Electric Guitar (clean)|Electric Guitar (muted)|Overdriven Guitar|Distortion Guitar|Guitar Harmonics',
'Acoustic Bass|Electric Bass (finger)|Electric Bass (pick)|Fretless Bass|Slap Bass 1|Slap Bass 2|Synth Bass 1|Synth Bass 2',
'Violin|Viola|Cello|Contrabass|Tremolo Strings|Pizzicato Strings|Orchestral Harp|Timpani',
'String Ensemble 1|String Ensemble 2|Synth Strings 1|Synth Strings 2|Choir Aahs|Voice Oohs|Synth Voice|Orchestra Hit',
'Trumpet|Trombone|Tuba|Muted Trumpet|French Horn|Brass Section|Synth Brass 1|Synth Brass 2',
'Soprano Sax|Alto Sax|Tenor Sax|Baritone Sax|Oboe|English Horn|Bassoon|Clarinet',
'Piccolo|Flute|Recorder|Pan Flute|Blown Bottle|Shakuhachi|Whistle|Ocarina',
'Lead 1 (square)|Lead 2 (sawtooth)|Lead 3 (calliope)|Lead 4 (chiff)|Lead 5 (charang)|Lead 6 (voice)|Lead 7 (fifths)|Lead 8 (bass + lead)',
'Pad 1 (new age)|Pad 2 (warm)|Pad 3 (polysynth)|Pad 4 (choir)|Pad 5 (bowed)|Pad 6 (metallic)|Pad 7 (halo)|Pad 8 (sweep)',
'Rain|Soundtrack|Crystal|Atmosphere|Brightness|Goblins|Echoes|Sci-Fi',
'Sitar|Banjo|Shamisen|Koto|Kalimba|Bag Pipe|Fiddle|Shanai',
'Tinkle Bell|Agogo|Steel Drums|Woodblock|Taiko Drum|Melodic Tom|Synth Drum|Reverse Cymbal',
'Guitar Fret Noise|Breath Noise|Seashore|Bird Tweet|Telephone Ring|Helicopter|Applause|Gunshot'
].join('|').split('|');

function gmFamilies(){return Array.from({length:16},(_,i)=>tr('gmFamily'+i))}
function bankMessage(item){
 const code=bankStatus.get(item);
 if(code==='bankError')return '<button data-reload>'+tr(code)+'</button>';
 return code?tr(code):'';
}
function gmCaption(p){return String(p+1).padStart(3,'0')+' · '+gmFamilies()[p>>3]}
function soundFace(m){
 const {bank,program}=m.music;
 const options=gmFamilies().map((family,i)=>'<optgroup label="'+family+'">'+
  gmPrograms.slice(8*i,8*i+8).map((name,j)=>'<option value="'+(8*i+j)+'" '+(8*i+j===program?'selected':'')+'>'+name+'</option>').join('')+'</optgroup>').join('');
 return '<div class="pmFace soundFace">'+cartridgeFace('bank',tr('gmBank'),gmCartridges[bank].title)+
  '<div class="gmInfo"><small>'+gmCaption(program)+'</small><span class="bankState" role="status">'+bankMessage(m)+'</span></div>'+
  '<div class="gmSelect"><button data-gm="-1" aria-label="'+tr('gmVoice')+' −1">‹</button><select data-program aria-label="'+tr('gmVoice')+'">'+options+
  '</select><button data-gm="1" aria-label="'+tr('gmVoice')+' +1">›</button></div><div class="params">'+knob(m,'level')+knob(m,'tune')+'</div></div>';
}
function editSoundBank(m){
 const box=openCartridge(m,item=>'<div class="cartridgeBody"><select data-bank aria-label="'+tr('gmBank')+'">'+
  Object.entries(gmCartridges).map(([id,c])=>'<option value="'+id+'" '+(id===item.music.bank?'selected':'')+'>'+c.title+'</option>').join('')+
  '</select><span class="bankState" role="status">'+bankMessage(item)+'</span></div>');
 box.onchange=e=>{
  if(!e.target.matches('[data-bank]'))return;
  m.music.bank=e.target.value;
  momentsPanel.take(m,'bank');bankRetries.delete(m);
  redrawMusic(m);
  updateBank(m);
 };
 box.onclick=e=>{if(e.target.closest('[data-reload]'))retryBank(m)};
}
function updateBank(m){
 if(!sound.graph&&!keyboardGraph)primeBank(m);
 sound.update(m.id,'bank',m.music.bank);save();
}
function retryBank(m){
 const id=bankRetries.get(m);
 if(id){m.music.bank=id;redrawMusic(m)}
 updateBank(m);
}
function setProgram(m,p){
 musicalControl(m,'program',(p+128)%128);
}
musicTypes.set('soundModule',{
 signal:'audio',create:()=>({bank:'fluid-mono-2.312',program:0}),
 read:v=>{
  if(typeof v.bank!=='string'||!Object.hasOwn(gmCartridges,v.bank))throw Error('bank');
  return {bank:v.bank,program:readInt(v.program,0,127)};
 },
 cartridge:editSoundBank,face:soundFace,size:()=>[384,298],build:buildSoundModule
});
const pianoLetters='AWSEDFTGYHUJK';
let computerKeys=null;
const keyMinWidth=m=>Math.max(456,190+164*(m.music?.span||1));
function keysFace(m){
 const span=m.music.span||1,oct=m.music.octave,base=(oct+1)*12,width=100/(7*span+1);
 const spans='<select data-keyspan aria-label="'+tr('keySpan')+'">'+Array.from({length:6},(_,i)=>'<option value="'+(i+1)+'" '+(i+1===span?'selected':'')+'>'+ (i+1)+' oct</option>').join('')+'</select>';
 const key=(step,black,at)=>'<button data-play="'+(base+step)+'" aria-label="'+pitchName(base+step)+'" class="'+(black?'sharp':'natural')+([...liveKeys.values()].some(p=>p.item===m&&p.note===base+step)?' held':'')+'" style="left:'+at+'%;width:calc('+width*(black?.61:1)+'% - 1px)">'+'<span>'+(pianoLetters[step]||'')+'</span>'+(step%12===0?pitchName(base+step):'')+'</button>';
 const naturals=Array.from({length:span*7+1},(_,i)=>key(12*Math.floor(i/7)+[0,2,4,5,7,9,11][i%7],false,i*width)).join('');
 const sharps=Array.from({length:span},(_,o)=>[1,3,6,8,10].map((n,i)=>key(n+12*o,true,(7*o+[1,2,4,5,6][i]-.305)*width)).join('')).join('');
 return '<div class="pmFace miniKeys'+(computerKeys===m?' keyTarget':'')+'"><div class="octave">'+editButton('mapWheel',tr('mapWheel'),tr('mapWheel'))+'<button data-oct="-1" '+(oct<=-1?'disabled':'')+' aria-label="'+tr('keyOctave')+' −1">−</button>'+
  spans+' C'+oct+'<button data-oct="1" '+(oct>=9-span?'disabled':'')+' aria-label="'+tr('keyOctave')+' +1">+</button>'+editButton('holdKeys',tr('arpHold'),tr('arpHold'),'aria-pressed="'+m.music.holdKeys+'"')+'</div><div class="keyBed">'+wheelPanel(m)+'<div class="piano">'+naturals+sharps+'</div></div><button data-resize-keys aria-label="'+tr('resizeKeys')+'"></button></div>';
}
musicTypes.set('miniKeys',{signal:'notes',create:()=>({octave:4,holdKeys:false}),read:v=>({span:readInt(v.span??1,1,6),octave:readInt(v.octave,-1,9-(v.span??1)),holdKeys:v.holdKeys===true,...(v.width?{width:readInt(v.width,456,1540),height:readInt(v.height,256,500)}:{})}),
 click(m,d){if(d.music==='mapWheel')return controllers.wheel(m);if(d.music==='holdKeys')musicalControl(m,'holdKeys',!m.music.holdKeys)},face:keysFace,size:m=>[Math.max(m.music?.width||456,keyMinWidth(m)),m.music?.height||256]});
let keyboardGraph=null,keyboardIdle;
const liveKeys=new Map();
function endKeyboardAudio(){
 clearTimeout(keyboardIdle);
 for(const press of liveKeys.values())press.up?.();
 liveKeys.clear();
 for(const key of document.querySelectorAll('.piano .held'))key.classList.remove('held');
 keyboardGraph?.fade();keyboardGraph=null;
}
function releaseKeyboard(item,latchedOnly=false){
 for(const [id,p] of liveKeys)if(p.item===item&&(!latchedOnly||p.latched))releaseKey(id,true);
}
function releaseKey(id,force=false){
 const press=liveKeys.get(id);if(!press)return;
 if(!force&&press.item.music.holdKeys){press.latched=true;return}
 press.up?.();liveKeys.delete(id);
 if(![...liveKeys.values()].some(p=>p.item===press.item&&p.note===press.note)){
  press.button.classList.remove('held');
  document.querySelector('#m'+press.item.id+' [data-play="'+press.note+'"]')?.classList.remove('held');
 }
 if(!liveKeys.size&&keyboardGraph)keyboardIdle=setTimeout(endKeyboardAudio,Math.max(4500,...[...keyboardGraph.nodes.values()].map(n=>(n.item?.p.envRelease||0)+100)));
}
async function pressKey(id,button){
 const item=modOf(button),press={button,item,note:+button.dataset.play};
 writeSequenceNote(press.note);
 if(!sound.powered&&!window.workshop)return;
 releaseKeyboard(item,true);
 if(liveKeys.get(id)?.button===button)return;
 releaseKey(id,true);clearTimeout(keyboardIdle);
 liveKeys.set(id,press);button.classList.add('held');
 try{
  const ctx=sound.ctx ||= new (window.AudioContext||window.webkitAudioContext)();
  await ctx.resume();
  if(liveKeys.get(id)!==press)return;
  const graph=sound.graph||(keyboardGraph??=circuit(ctx,state,false,0,true));
  press.up=graph.keyDown(item,+button.dataset.play);
 }catch(e){releaseKey(id,true);notice(tr('noaudio'));console.warn(e)}
}
function initPlayableKeys(){
 rack.addEventListener('change',e=>{
  if(!e.target.matches('[data-keyspan]'))return;
  const m=modOf(e.target),span=+e.target.value;
  releaseKeyboard(m);m.music.span=span;m.music.octave=Math.min(9-span,m.music.octave);
  settleDesk([m],true);refresh();save();
 });
 initWheels();
 function target(e){
  const unit=e.target.closest('.unit');
  if(!unit?.querySelector('.miniKeys'))return;
  computerKeys=modOf(unit);
  for(const el of rack.querySelectorAll('.miniKeys'))el.classList.toggle('keyTarget',unit.contains(el));
 }
 rack.addEventListener('pointerdown',target,true);
 rack.addEventListener('focusin',target);
 document.addEventListener('keydown',e=>{
  if(e.defaultPrevented||e.metaKey||e.ctrlKey||e.altKey||e.isComposing||termDialog.open||
     e.target.closest('input:not([data-wheel]),textarea,select,[contenteditable]')||document.querySelector('dialog[open]:not(:has(#rollPanel))'))return;
  const step=pianoLetters.indexOf(e.key.toUpperCase());
  if(step<0||e.key.length!==1)return;
  const panels=[...rack.querySelectorAll('.miniKeys')].filter(el=>el.getClientRects().length);
  const panel=panels.length===1?panels[0]:panels.find(el=>modOf(el)===computerKeys);
  if(!panel&&!panels.length&&!e.repeat&&writeSequenceNote(48+step)){e.preventDefault();return}
  if(!panel){if(panels.length>1&&!e.repeat)notice(tr('pickKeyboard'));return}
  e.preventDefault();
  if(!e.repeat)pressKey(e.code||pianoLetters[step],panel.querySelector('[data-play="'+((modOf(panel).music.octave+1)*12+step)+'"]'));
 });
 rack.addEventListener('change',e=>{
  if(e.target.matches('[data-program]'))setProgram(modOf(e.target),+e.target.value);
 });
 rack.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  const d=b.dataset;
  if(d.gm)setProgram(modOf(b),modOf(b).music.program+(+d.gm));
  if('reload' in d)retryBank(modOf(b));
  if(d.oct){
   const m=modOf(b);releaseKeyboard(m);musicalControl(m,'octave',clamp(m.music.octave+(+d.oct),-1,9-(m.music.span||1)));
  }
 });
 rack.addEventListener('pointerdown',e=>{
  const b=e.target.closest('[data-play]');if(!b||e.button!==0)return;
  e.preventDefault();b.setPointerCapture(e.pointerId);pressKey(e.pointerId,b);
 });
 rack.addEventListener('pointermove',e=>{
  if(!liveKeys.has(e.pointerId)||liveKeys.get(e.pointerId).latched)return;
  const b=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-play]');
  if(b&&b.closest('.piano')===e.target.closest('.piano'))pressKey(e.pointerId,b);
 });
 for(const type of ['pointerup','pointercancel','lostpointercapture'])document.addEventListener(type,e=>releaseKey(e.pointerId),true);
 rack.addEventListener('keydown',e=>{
  if(e.target.matches('[data-play]')&&['Space','Enter'].includes(e.code)){
   e.preventDefault();if(!e.repeat)pressKey(e.code,e.target);
  }
 });
 document.addEventListener('keyup',e=>releaseKey(e.code||e.key.toUpperCase()));
 window.addEventListener('blur',endKeyboardAudio);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)endKeyboardAudio()});
}
