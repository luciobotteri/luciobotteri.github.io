'use strict';
module('generator','phrases',40,'Orbit',{}, {tone:'orange',ports:{send:[100,56]}});
const intervals={
 majorScale:[0,2,4,5,7,9,11],minorScale:[0,2,3,5,7,8,10],
 penta:[0,2,4,7,9],minorPenta:[0,3,5,7,10],blues:[0,3,5,6,7,10],
 dorian:[0,2,3,5,7,9,10],chromatic:tones.map((_,i)=>i)
};
const baseRecipe=()=>({root:0,scale:'minorPenta',custom:[0,3,5,7,10],min:48,max:71,count:8,density:88,variation:100,low:84,high:110,auto:false});
const scaleNotes=r=>r.scale==='customScale'?r.custom:intervals[r.scale].map(n=>(n+r.root)%12);
function allowedNotes(r){
 const pcs=scaleNotes(r),values=[];
 for(let n=r.min;n<=r.max;n++)if(pcs.includes(n%12))values.push(n);
 return values;
}
function readRecipe(r){
 const o=baseRecipe();
 for(const [k,min,max] of [['root',0,11],['min',0,127],['max',0,127],['count',1,64],['density',0,100],['variation',0,100],['low',1,127],['high',1,127]])o[k]=readInt(r[k],min,max);
 if(typeof r.scale!=='string'||(!Object.hasOwn(intervals,r.scale)&&r.scale!=='customScale')||
   !Array.isArray(r.custom)||r.custom.length>12||o.low>o.high)throw Error('recipe');
 o.custom=[...new Set(r.custom.map(v=>readInt(v,0,11)))];o.scale=r.scale;o.auto=!!r.auto;
 if(!allowedNotes(o).length)throw Error('empty');
 return o;
}
function recipePM(r){
 const lowerOctave=Math.floor(r.min/12);
 return {scale:scaleNotes(r),range:{lowerOctave,numberOfOctaves:Math.floor(r.max/12)+1-lowerOctave}};
}
function recipeFromPM({scale,range}){
 const min=12*(range?.lowerOctave??3);
 return readRecipe({...baseRecipe(),min,max:Math.min(127,min+12*(range?.numberOfOctaves??2)-1),scale:'customScale',custom:scale});
}
function targetsOf(g){
 const items=active(),links=[...state.links,...definitions(items).flatMap(m=>m.links||[])];
 const {recipes}=musicRoutes(items,links);
 return [...recipes].filter(([,gen])=>gen===g).map(([m])=>m);
}
function generateNotes(clip,r,continuous=false,random=Math.random){
 const pitches=allowedNotes(r);
 // A fixed cycle in continuous mode keeps other loops in phase.
 const lastLock=clip.notes.findLastIndex(n=>n.locked);
 const count=continuous||!r.variation?clip.notes.length:Math.max(lastLock+1,r.count);
 const generated=Array.from({length:count},(_,i)=>{
  const old=clip.notes[i];
  if(old&&(old.locked||random()*100>=r.variation))return old;
  const n=noteAt(pitches[Math.floor(random()*pitches.length)],random()*100>=r.density);
  n.velocity=r.low+Math.floor(random()*(r.high-r.low+1));
  if(continuous&&old)n.length=old.length;
  return n;
 });
 clip.notes=generated;clip.recipe=structuredClone(r);
}
function vary(m,i,recipe){
 const clip=m.music.loops[i];rememberLoop(m,i);generateNotes(clip,recipe,true);
 if(m.music.selected===i)redrawMusic(m);
 save();
}
function generateNow(g){
 const targets=targetsOf(g);
 if(!targets.length)return notice(tr('plugGen'));
 if(g.mode==='mute')return notice(tr('mute'));
 for(const m of targets){
  rememberLoop(m);
  generateNotes(bankLoop(m),g.music);
  pageIndex.delete(bankLoop(m));redrawMusic(m);
 }
 if(!sound.graph)sound.preview();save();
}
function recipeName(r){
 return (r.scale==='customScale'?'':tones[r.root]+' ')+tr(r.scale);
}
function genFace(m){
 const r=m.music;
 return `<div class="pmFace pmGen">
  ${editButton('recipe','<b>'+recipeName(r)+'</b>'+icon('SlidersHorizontal'),tr('recipe'),'class="pmRecipe"')}
  <div class="pmKeys">${tones.map((t,i)=>'<span class="'+(scaleNotes(r).includes(i)?'inKey':'')+'">'+t+'</span>').join('')}</div>
  <div class="pmFacts"><b>${pitchName(r.min)} – ${pitchName(r.max)}</b><span>${r.count} · ${tr('steps')}</span><span>${tr('density')} ${r.density}%</span></div>
  <div class="pmLine">${editButton('auto','↻ '+tr('autoLoop'),tr('autoLoop'),'aria-pressed="'+r.auto+'"')}
   ${editButton('generate',tr('generate'),tr('generate'),'class="primary"')}</div>
 </div>`;
}
function editRecipe(m){
 const r=m.music,gen=targetsOf(m).find(t=>bankLoop(t).recipe);
 function fill(r){
  const form=musicForm(tr('recipe'),
    selectField('root','rootKey',r.root,tones.map((t,i)=>[i,t]))+
    selectField('scale','scaleName',r.scale,[...Object.keys(intervals),'customScale'].map(k=>[k,tr(k)]))+
    '<div class="pmWide pmPitches"></div>'+
    selectField('min','lowest',r.min,pitchList())+selectField('max','highest',r.max,pitchList())+
    numberField('count','steps',r.count,1,64)+numberField('density','densityPct',r.density,0,100)+
    numberField('low','minVel',r.low,1,127)+numberField('high','maxVel',r.high,1,127)+
    numberField('variation','variation',r.variation,0,100)+checkField('auto','autoLoop',r.auto)+
    '<small class="pmWide">'+tr('autoTip')+'</small><small class="pmWide" id="badRecipe" role="alert"></small>',f=>{
     const next={scale:f.get('scale'),auto:f.has('auto'),custom:all('.pmPitches [aria-pressed=true]').map(b=>+b.dataset.pitch)};
     for(const k of ['root','count','min','max','low','high','variation','density'])next[k]=+f.get(k);
     try{m.music=readRecipe(next)}catch{$('#badRecipe').textContent=tr('badRecipe');return false}
     changeMusic(m,false);
    },gen?'<button type="button" class="secondary" id="useRecipe">'+tr('useRecipe')+'</button>':'');
  const scale=form.elements.namedItem('scale'),root=form.elements.namedItem('root');
  function keys(){
   const pitches=scaleNotes({scale:scale.value,root:+root.value,custom:r.custom});
   root.disabled=scale.value==='customScale';
   $('.pmPitches').innerHTML=tones.map((t,i)=>`<button type="button" data-pitch="${i}" aria-pressed="${pitches.includes(i)}">${t}</button>`).join('');
  }
  $('.pmPitches').onclick=e=>{
   const b=e.target.closest('button');if(!b)return;
   scale.value='customScale';root.disabled=true;
   b.setAttribute('aria-pressed',String(b.getAttribute('aria-pressed')!=='true'));
  };
  root.onchange=scale.onchange=keys;keys();
  if(gen)$('#useRecipe').onclick=()=>fill(bankLoop(gen).recipe);
 }
 fill(r);
}
function generatorClick(m,d){
 if(d.music==='recipe')editRecipe(m);
 if(d.music==='generate')generateNow(m);
 if(d.music==='auto'){m.music.auto=!m.music.auto;changeMusic(m,false)}
}
musicTypes.set('generator',{signal:'phrases',create:baseRecipe,read:readRecipe,toPM:recipePM,fromPM:recipeFromPM,
 size:()=>[350,262],face:genFace,click:generatorClick,vary});
