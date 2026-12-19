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

const gmGroups={
 it:'Pianoforti|Percussioni cromatiche|Organi|Chitarre|Bassi|Archi|Insiemi|Ottoni|Ance|Flauti|Synth lead|Synth pad|Effetti|Etnici|Percussivi|Rumori',
 en:'Pianos|Chromatic percussion|Organs|Guitars|Basses|Strings|Ensembles|Brass|Reeds|Pipes|Synth lead|Synth pad|Synth effects|World|Percussive|Sound effects',
 fr:'Pianos|Percussions chromatiques|Orgues|Guitares|Basses|Cordes|Ensembles|Cuivres|Anches|Flûtes|Synthés solo|Nappes|Effets synthé|Monde|Percussions|Bruitages',
 es:'Pianos|Percusión cromática|Órganos|Guitarras|Bajos|Cuerdas|Conjuntos|Metales|Lengüetas|Flautas|Sintetizadores|Pads|Efectos de sintetizador|Étnicos|Percusión|Efectos',
 zh:'钢琴|有调打击乐|风琴|吉他|贝斯|弦乐|合奏|铜管|簧管|笛类|合成主音|合成铺底|合成效果|民族乐器|打击乐|音效',
 ja:'ピアノ|音階打楽器|オルガン|ギター|ベース|弦楽器|アンサンブル|金管|リード|笛|シンセリード|シンセパッド|シンセ効果|民族楽器|打楽器|効果音',
 ko:'피아노|유율 타악기|오르간|기타|베이스|현악기|합주|금관악기|리드|피리|신스 리드|신스 패드|신스 효과|민속 악기|타악기|효과음',
 de:'Klaviere|Stabspiele|Orgeln|Gitarren|Bässe|Streicher|Ensembles|Blechbläser|Holzbläser|Flöten|Synth-Lead|Synth-Pad|Synth-Effekte|Weltmusik|Schlagwerk|Geräusche'
};
function bankMessage(item){
 const code=bankStatus.get(item);
 if(code==='bankError')return '<button data-reload>'+tr(code)+'</button>';
 return code?tr(code):'';
}
function gmCaption(p){return String(p+1).padStart(3,'0')+' · '+gmGroups[lang].split('|')[p>>3]}
function soundFace(m){
 const {bank,program}=m.music;
 const options=gmGroups[lang].split('|').map((family,i)=>'<optgroup label="'+family+'">'+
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
  bankRetries.delete(m);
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
 m.music.program=(p+128)%128;
 const face=$('#m'+m.id+' .soundFace');
 face.querySelector('[data-program]').value=m.music.program;
 face.querySelector('.gmInfo small').textContent=gmCaption(m.music.program);
 sound.update(m.id,'program',m.music.program);save();
}
musicTypes.set('soundModule',{
 signal:'audio',create:()=>({bank:'fluid-mono-2.312',program:0}),
 read:v=>{
  if(typeof v.bank!=='string'||!Object.hasOwn(gmCartridges,v.bank))throw Error('bank');
  return {bank:v.bank,program:readInt(v.program,0,127)};
 },
 cartridge:editSoundBank,face:soundFace,size:()=>[384,298],build:buildSoundModule
});
function keysFace(m){
 const oct=m.music.octave,base=(oct+1)*12;
 const key=(step,black,at)=>'<button data-play="'+(base+step)+'" aria-label="'+pitchName(base+step)+'" class="'+(black?'sharp':'natural')+'" style="left:'+at+'%">'+(step%12===0?pitchName(base+step):'')+'</button>';
 const naturals=[0,2,4,5,7,9,11,12].map((s,i)=>key(s,false,i*12.5)).join('');
 const sharps=[1,3,6,8,10].map((s,i)=>key(s,true,[1,2,4,5,6][i]*12.5-3.8)).join('');
 return '<div class="pmFace miniKeys"><div class="octave"><button data-oct="-1" '+(oct<=-1?'disabled':'')+' aria-label="'+tr('keyOctave')+' −1">−</button>'+
  tr('keyOctave')+' '+oct+'<button data-oct="1" '+(oct>=8?'disabled':'')+' aria-label="'+tr('keyOctave')+' +1">+</button></div><div class="piano">'+naturals+sharps+'</div></div>';
}
musicTypes.set('miniKeys',{signal:'notes',create:()=>({octave:4}),read:v=>({octave:readInt(v.octave,-1,8)}),face:keysFace,size:()=>[382,228]});
let keyboardGraph=null,keyboardIdle;
const liveKeys=new Map();
function endKeyboardAudio(){
 clearTimeout(keyboardIdle);
 for(const press of liveKeys.values())press.up?.();
 liveKeys.clear();
 for(const key of document.querySelectorAll('.piano .held'))key.classList.remove('held');
 keyboardGraph?.fade();keyboardGraph=null;
}
function releaseKey(id){
 const press=liveKeys.get(id);if(!press)return;
 press.up?.();liveKeys.delete(id);
 if(![...liveKeys.values()].some(p=>p.button===press.button))press.button.classList.remove('held');
 if(!liveKeys.size&&keyboardGraph)keyboardIdle=setTimeout(endKeyboardAudio,4500);
}
async function pressKey(id,button){
 if(liveKeys.get(id)?.button===button)return;
 releaseKey(id);clearTimeout(keyboardIdle);
 const item=modOf(button),press={button};
 liveKeys.set(id,press);button.classList.add('held');
 try{
  const ctx=sound.ctx ||= new (window.AudioContext||window.webkitAudioContext)();
  await ctx.resume();
  if(liveKeys.get(id)!==press)return;
  const graph=sound.graph||(keyboardGraph??=circuit(ctx,state,false,0,true));
  press.up=graph.keyDown(item,+button.dataset.play);
 }catch(e){releaseKey(id);notice(tr('noaudio'));console.warn(e)}
}
function initPlayableKeys(){
 rack.addEventListener('change',e=>{
  if(e.target.matches('[data-program]'))setProgram(modOf(e.target),+e.target.value);
 });
 rack.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  const d=b.dataset;
  if(d.gm)setProgram(modOf(b),modOf(b).music.program+(+d.gm));
  if('reload' in d)retryBank(modOf(b));
  if(d.oct){
   const m=modOf(b);endKeyboardAudio();m.music.octave=clamp(m.music.octave+(+d.oct),-1,8);
   redrawMusic(m);save();
  }
 });
 rack.addEventListener('pointerdown',e=>{
  const b=e.target.closest('[data-play]');if(!b||e.button!==0)return;
  e.preventDefault();b.setPointerCapture(e.pointerId);pressKey(e.pointerId,b);
 });
 rack.addEventListener('pointermove',e=>{
  if(!liveKeys.has(e.pointerId))return;
  const b=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-play]');
  if(b&&b.closest('.piano')===e.target.closest('.piano'))pressKey(e.pointerId,b);
 });
 for(const type of ['pointerup','pointercancel','lostpointercapture'])document.addEventListener(type,e=>releaseKey(e.pointerId),true);
 rack.addEventListener('keydown',e=>{
  if(e.target.matches('[data-play]')&&['Space','Enter'].includes(e.code)){
   e.preventDefault();if(!e.repeat)pressKey(e.code,e.target);
  }
 });
 document.addEventListener('keyup',e=>releaseKey(e.code));
 window.addEventListener('blur',endKeyboardAudio);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)endKeyboardAudio()});
}
