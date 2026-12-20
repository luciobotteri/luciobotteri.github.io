'use strict';
dictionary(`
generatorLive|Generator Live|Generator Live|Générateur Live|Generador Live|实时生成器|ライブジェネレーター|라이브 생성기|Generator Live
desc_generatorLive|Suona la cartuccia in tempo reale. Collega un oscillatore o Sound Module.|Play a cartridge live through an oscillator or Sound Module.|Jouez la cartouche avec un oscillateur ou Sound Module.|Toca el cartucho con un oscilador o Sound Module.|连接振荡器或音源实时演奏。|オシレーターや音源でリアルタイム演奏。|오실레이터나 음원으로 실시간 연주합니다.|Spiele die Karte live über Oszillator oder Sound Module.
liveCycle|Ciclo|Cycle|Cycle|Ciclo|周期|周期|주기|Zyklus
liveDivision|Divisione|Division|Division|División|时值|音価|음가|Teilung
`);
const cycles=[1,2,4,8,16,28,32],divisions=[1,2,4,8,16,32];
function choice(v,list){
 if(!list.includes(v))throw Error('choice');
 return v;
}
function playerSelect(key,label,value,options,format){
 return '<label>'+tr(label)+'<select data-player="'+key+'">'+options.map(v=>'<option value="'+v+'" '+(value===v?'selected':'')+'>'+format(v)+'</option>').join('')+'</select></label>';
}
function initPlayers(){
 rack.addEventListener('input',e=>{
  if(!e.target.matches('[data-hits]'))return;
  const d=modOf(e.target).music;delete e.target.closest(".pmFace").dataset.head;d.hits=e.target.valueAsNumber;
  e.target.closest('.pmFace').querySelector('.pulseRing').innerHTML=pulseRing(d);save();
 });
 rack.addEventListener('change',e=>{
  const field=e.target,key=field.dataset.player;
  if(!key)return;
  const m=modOf(field);
  m.music[key]=typeof m.music[key]==='number'?Number(field.value):field.value;
  if(field.value==="pulseRandom")m.music.order=shuffledSteps();
  changeMusic(m);
 });
}
function liveFace(m){
 const d=m.music;
 return '<div class="pmFace pmLive">'+cartridgeFace('recipe',d.presetName||d.recipe.kind,recipeCaption(m))+
  '<div class="liveSurface">'+liveSurface(m)+'</div><div class="liveClock">'+
  playerSelect('cycle','liveCycle',d.cycle,cycles,n=>n+' × ♩')+
  playerSelect('division','liveDivision',d.division,divisions,n=>'1/'+n)+'<output>—</output></div></div>';
}
function liveAttack({item,time,seconds,trigger,memory,beat}){
 const {recipe,cycle,division}=item.music;
 if(memory.recipe!==recipe||beat<=memory.beat)memory.previous=null;
 memory.recipe=recipe;memory.beat=beat;
 const note=drawCartridge(recipe,{phase:(beat%cycle)/cycle,previous:memory.previous,random:Math.random});
 const from=profileNotes.indexOf(memory.previous?.value);
 memory.jump=from<0||!note?null:Math.abs(profileNotes.indexOf(note.value)-from);
 memory.previous=note;
 if(note&&!note.isPause)trigger(item,'send',note.value,time,seconds*32/division*note.length*.97,note.velocity);
 return note?.length||1;
}
function liveTick(context){
 const {item,tick,memory}=context,step=32/item.music.division;
 if(context.external){
  memory.tick=undefined;
  return {jump:memory.jump,note:memory.previous,external:true};
 }
 if(memory.tick!==tick-1||step!==memory.step)memory.due=tick-tick%step;
 memory.tick=tick;memory.step=step;
 if(tick>=memory.due)memory.due=tick+step*liveAttack(context);
 return {jump:memory.jump,note:memory.previous};
}
function livePaint(m,{note,external,jump}){
 const unit=$('#m'+m.id+' .pmLive');if(!unit)return;
 const graph=unit.querySelector('svg.lawPlot'),line=graph.querySelector('line'),dot=graph.querySelector('circle');
 const d=m.music,r=d.recipe,phase=sound.position()%d.cycle/d.cycle;
 const contour=r.kind==='Contour',x=contour?26+phase*280:phase*312;
 graph.classList.add('running');
 for(const k of ['x1','x2'])line.setAttribute(k,x);
 dot.style.display=note&&!note.isPause?'':'none';
 if(note){
  const i=profileNotes.indexOf(note.value);
  const page=+graph.dataset.page,column=[i,jump,multiples.indexOf(note.length)][page];
  if(r.kind==='Probability'&&(column==null||column<0))dot.style.display='none';
  dot.setAttribute('cx',contour?x:r.kind==='Probability'?(column+.5)*312/r.weights[page].length:(note.value+.5)*312/128);
  dot.setAttribute('cy',contour?116-10.6*i:10);
 }
 const out=unit.querySelector('.liveClock output'),label=note&&!note.isPause?pitchName(note.value):'—';
 const status=(external?'↯ ':'')+label;
 if(out.textContent!==status)out.textContent=status;
}
module('generatorLive','generators','Activity',{}, {cartridge:true,tone:'violet',ports:{clockIn:[0,56],send:[100,56]}});
musicTypes.set('generatorLive',{
 signal:'notes',create:()=>({recipe:defaultCartridge('Contour'),presetName:'Contour',cycle:4,division:8}),
 read:d=>({recipe:readRecipe(d.recipe),cycle:choice(d.cycle,cycles),division:choice(d.division,divisions),
  presetName:typeof d.presetName==='string'?d.presetName.slice(0,100):undefined}),
 cartridge:editRecipe,size:()=>[396,380],face:liveFace,attack:liveAttack,pulse:liveTick,paint:livePaint,
 click(m,d){if(d.music==='layer'){weightPage.set(m,+d.layer);redrawMusic(m)}}
});

dictionary(`
rhythmPulse|Rhythm|Rhythm|Rhythm|Rhythm|Rhythm|Rhythm|Rhythm|Rhythm
desc_rhythmPulse|Distribuisci i colpi su 16 passi e ruota l’anello.|Spread hits over 16 steps and rotate the ring.|Répartissez les coups sur 16 pas et tournez l’anneau.|Reparte golpes en 16 pasos y gira el anillo.|在16步中分配节拍并旋转圆环。|16ステップに拍を置きリングを回す。|16스텝에 박자를 배치하고 링을 회전하세요.|Schläge auf 16 Schritte verteilen und Ring drehen.
pulseEuclid|Euclidea|Euclidean|Euclidienne|Euclídea|欧几里得|ユークリッド|유클리드|Euklidisch
pulseCluster|A gruppi|Clusters|Groupée|En grupos|分组|グループ|그룹|Gruppen
pulseRandom|Casuale|Random|Aléatoire|Aleatoria|随机|ランダム|무작위|Zufällig
pulseTurn|Ruota|Rotate|Tourner|Girar|旋转|回転|회전|Drehen
pulseShuffle|Mescola|Shuffle|Mélanger|Mezclar|打乱|シャッフル|섞기|Mischen
`);
const pulseModes=['pulseEuclid','pulseCluster','pulseRandom'];
const sixteen=()=>Array.from({length:16},(_,i)=>i);
function shuffledSteps(){
 const a=sixteen();
 for(let i=15;i>0;i--){
  const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];
 }
 return a;
}
function pulsePattern(d){
 const mode=pulseModes.indexOf(d.distribution);
 return new Set(Array.from({length:d.hits},(_,i)=>{
  const pos=mode===0?Math.floor(i*16/d.hits):mode===1?(i%2)*8+Math.floor(i/2):d.order[i];
  return (pos+d.turn)%16;
 }));
}
function pulseRing(d){
 const active=pulsePattern(d);
 return sixteen().map(i=>{
  const angle=i*Math.PI/8;
  return editButton('turnTo','','↻ '+(i+1),'data-pos="'+i+'" style="left:'+(50+42*Math.sin(angle))+'%;top:'+(50-42*Math.cos(angle))+'%" aria-pressed="'+active.has(i)+'"');
 }).join('')+'<b>'+d.hits+' / 16</b>';
}
function rhythmFace(m){
 const d=m.music;
 return '<div class="pmFace rhythmFace"><div class="pulseRing">'+pulseRing(d)+'</div><div class="ringOptions">'+
  playerSelect('distribution','rhythmPulse',d.distribution,pulseModes,tr)+
  '<input type="range" min="1" max="16" data-hits value="'+d.hits+'" aria-label="'+tr('trigger')+'">'+
  editButton('turn','↻ '+tr('pulseTurn'),tr('pulseTurn'))+editButton('shuffle',tr('pulseShuffle'),tr('pulseShuffle'))+'</div></div>';
}
function paintPulse(m,{i}){
 const face=$('#m'+m.id+' .pmFace');
 if(!face||face.dataset.head===String(i))return;
 face.dataset.head=i;
 for(const el of face.querySelectorAll('[data-pos]'))el.classList.toggle('pulseNow',+el.dataset.pos===i);
}
module('rhythmPulse','phrases','Orbit',{}, {group:'beat',tone:'orange',ports:{send:[100,55]}});
musicTypes.set('rhythmPulse',{
 signal:'trigger',create:()=>({hits:5,turn:0,distribution:pulseModes[0],order:sixteen()}),
 read(d){
  const order=vector(d.order,16,15);
  if(new Set(order).size!==16)throw Error('order');
  return {order,turn:readInt(d.turn,0,15),hits:readInt(d.hits,1,16),distribution:choice(d.distribution,pulseModes)};
 },
 face:rhythmFace,size:()=>[386,266],paint:paintPulse,
 click(m,b){
  const d=m.music;
  if(b.music==='shuffle'){d.order=shuffledSteps();d.distribution='pulseRandom'}
  else d.turn=b.music==='turnTo'?+b.pos:(d.turn+1)%16;
  changeMusic(m);
 },
 pulse({tick,item,time,trigger}){
  if(tick%2)return;
  const i=tick/2%16;
  if(pulsePattern(item.music).has(i))trigger(item,'send',null,time,.105,100);
  return {i};
 }
});

dictionary(`
interplay|Interplay|Interplay|Interplay|Interplay|Interplay|Interplay|Interplay|Interplay
desc_interplay|Tre uscite Trigger con una relazione ritmica comune.|Three Trigger outputs with a shared rhythmic relationship.|Trois sorties Trigger liées par le rythme.|Tres salidas Trigger con una relación rítmica.|三路相互关联的触发输出。|連動する3つのトリガー出力。|서로 연동되는 트리거 출력 3개.|Drei rhythmisch verknüpfte Trigger-Ausgänge.
pulseTogether|Insieme|Together|Ensemble|Juntas|同步|同時|동시에|Zusammen
pulseApart|Indipendenti|Independent|Indépendantes|Independientes|独立|独立|독립|Unabhängig
pulseAlternate|Alternati|Alternating|En alternance|Alternas|轮流|交互|교대로|Abwechselnd
pulseEcho|Eco a cascata|Cascading echo|Écho en cascade|Eco en cascada|级联回声|連鎖エコー|연쇄 에코|Kaskadenecho
pulseDraw|Nuova estrazione|Draw again|Nouveau tirage|Nuevo sorteo|重新抽取|再抽選|다시 뽑기|Neu würfeln
`);
const relations=['pulseTogether','pulseApart','pulseAlternate','pulseEcho'];
// Each cell needs just three equiprobable outcomes.
const drawRolls=()=>Array.from({length:48},()=>Math.floor(3*Math.random()));
function plays(d,i,j){
 switch(d.relation){
  case 'pulseTogether':return !d.rolls[i*3];
  case 'pulseApart':return !d.rolls[i*3+j];
  case 'pulseAlternate':return d.rolls[i*3]===j;
  case 'pulseEcho':return !d.rolls[((i-j+16)%16)*3];
 }
}
function interplayGrid(d){
 return [0,1,2].map(j=>'<div class="pulseRow">'+
  editButton('lane','ABC'[j],tr('mute')+' '+(j+1),'data-lane="'+j+'" aria-pressed="'+!!d.silent[j]+'"')+
  sixteen().map(i=>'<span class="pulseCell '+(plays(d,i,j)?'on':'')+'" data-pos="'+i+'"></span>').join('')+'</div>').join('');
}
function interplayFace(m){
 const d=m.music;
 return '<div class="pmFace pmInterplay">'+playerSelect('relation','interplay',d.relation,relations,tr)+
  '<div class="pulseGrid">'+interplayGrid(d)+'</div><div class="pmLine">'+
  editButton('redraw',tr('pulseDraw'),tr('pulseDraw'),'class="primary"')+
  editButton('auto','↻ '+tr('autoLoop'),tr('autoLoop'),'aria-pressed="'+d.auto+'"')+'</div></div>';
}
module('interplay','phrases','AudioLines',{}, {group:'beat',mute:true,tone:'green',ports:{trig0:[100,42],trig1:[100,56],trig2:[100,70]}});
musicTypes.set('interplay',{
 signal:'trigger',create:()=>({relation:'pulseEcho',rolls:drawRolls(),silent:[0,0,0],auto:false}),
 read:d=>({relation:choice(d.relation,relations),rolls:vector(d.rolls,48,2),silent:vector(d.silent,3,1),auto:!!d.auto}),
 face:interplayFace,size:()=>[396,306],
 click(m,b){
  const d=m.music;
  if(b.music==='lane')d.silent[b.lane]^=1;
  if(b.music==='redraw')d.rolls=drawRolls();
  if(b.music==='auto')d.auto=!d.auto;
  changeMusic(m);
 },
 pulse({tick,item,time,trigger,offline}){
  if(tick%2)return;
  const i=tick/2%16,d=item.music;
  if(!i&&tick&&d.auto&&!offline)d.rolls=drawRolls();
  for(let j=0;j<3;j++)if(!d.silent[j]&&plays(d,i,j))trigger(item,'trig'+j,null,time,.105,100);
  return {i,rolls:d.rolls};
 },
 paint(m,view){
  const grid=$('#m'+m.id+' .pulseGrid');
  if(grid&&grid.rolls!==view.rolls){
   grid.rolls=view.rolls;grid.innerHTML=interplayGrid({...m.music,rolls:view.rolls});
   delete grid.parentElement.dataset.head;
  }
  paintPulse(m,view);
 }
});
