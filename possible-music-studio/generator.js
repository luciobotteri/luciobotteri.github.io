'use strict';
module('generator','phrases',40,'Orbit',{}, {tone:'orange',ports:{send:[100,56]}});
const intervals={
 majorScale:[0,2,4,5,7,9,11],minorScale:[0,2,3,5,7,8,10],
 penta:[0,2,4,7,9],minorPenta:[0,3,5,7,10],blues:[0,3,5,6,7,10],
 dorian:[0,2,3,5,7,9,10],chromatic:tones.map((_,i)=>i)
};
const baseRecipe=()=>({root:0,scale:'minorPenta',custom:[0,3,5,7,10],min:48,max:71,count:8,density:88,variation:100,low:85,high:115,durations:[1]});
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
 o.custom=[...new Set(r.custom.map(v=>readInt(v,0,11)))];o.scale=r.scale;
 if(!Array.isArray(r.durations))throw Error('durations');
 readInt(r.durations.length,1,32);
 o.durations=[...new Set(r.durations.map(v=>readInt(v,1,32)))];
 if(!allowedNotes(o).length)throw Error('empty');
 return o;
}
// A preset carries rules only. The device owns its locks and last output.
function newGenerator(){
 return {recipe:baseRecipe(),auto:false,
  locks:{notes:false,pauses:false,intensity:true,durations:false},output:[]};
}
function readGenerator(raw){
 const device=newGenerator();
 device.recipe=readRecipe(raw.recipe);
 if(typeof raw.presetName==='string')device.presetName=raw.presetName.slice(0,80);
 if(typeof raw.auto!=='boolean'||!Array.isArray(raw.output)||raw.output.length>64)throw Error('generator');
 device.auto=raw.auto;
 for(const key of Object.keys(device.locks)){
  if(typeof raw.locks?.[key]!=='boolean')throw Error('lock');
  device.locks[key]=raw.locks[key];
 }
 device.output=raw.output.map(n=>{
  if(typeof n.isPause!=='boolean')throw Error('pause');
  return {value:readInt(n.value,0,127),isPause:n.isPause,velocity:readInt(n.velocity,1,127),length:readInt(n.length,1,32)};
 });
 return device;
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
// D31–32: selection belongs to the generator. No graph or receiver is needed.
function generateOutput(device,random=Math.random){
 const {recipe:r,locks,output}=device;
 if(Object.values(locks).every(Boolean))return output;
 const pitches=allowedNotes(r);
 const pick=values=>values[Math.floor(random()*values.length)];
 const chance=pct=>pct===100||(pct>0&&random()*100<pct);
 device.output=Array.from({length:r.count},(_,i)=>{
  const prior=output[i];
  // Variation selects the entire position once. A new position needs initial values.
  if(prior&&!chance(r.variation))return prior;
  return {
   value:locks.notes&&prior?prior.value:pick(pitches),
   isPause:locks.pauses?(prior?.isPause??false):!chance(r.density),
   velocity:locks.intensity?(prior?.velocity??100):r.low+Math.floor(random()*(r.high-r.low+1)),
   length:locks.durations?(prior?.length??1):pick(r.durations)
  };
 });
 return device.output;
}
function cycleTicks(device){
 return 4*(device.output.reduce((sum,n)=>sum+n.length,0)||device.recipe.count);
}
function automaticPhrase(g,receivers){
 const output=generateOutput(g.music);
 for(const [item,index] of receivers)receivePhrase(item,index,output,g.music.recipe,true);
 const chart=$('#m'+g.id+' .phraseGraphs')||($('#rackRecipe')?.source===g&&$('#rackRecipe .phraseGraphs'));
 if(chart)chart.innerHTML=graphs(g);
 save();
}
function generateNow(g){
 if(g.mode==='mute')return notice(tr('mute'));
 const output=generateOutput(g.music);
 redrawMusic(g);
 let changed=false;
 for(const m of targetsOf(g)){
  if(receivePhrase(m,m.music.selected,output,g.music.recipe))changed=true;
 }
 if(changed&&!sound.graph)sound.preview();
 save();
}
function recipeName(r){
 return (r.scale==='customScale'?'':tones[r.root]+' ')+tr(r.scale);
}
const openRecipes=new WeakSet(),extraLengths=new WeakSet();
const tracksUI=[
 ['notes','notes','blue',n=>n.value],
 ['pauses','phrasePauses','orange',n=>+!n.isPause],
 ['intensity','velocity','green',n=>n.velocity],
 ['durations','phraseLengths','violet',n=>n.length]
];
function graphs(m){
 return tracksUI.map(([key,label,color,get])=>{
  const values=m.music.output.map(get),lo=Math.min(...values),hi=Math.max(...values);
  const fmt=v=>key==='notes'?pitchName(v):key==='durations'?'×'+v:v;
  const caption=!values.length?'—':key==='pauses'?values.filter(Boolean).length+'/'+values.length:
   fmt(lo)+(hi===lo?'':'–'+fmt(hi));
  const bars=values.map(v=>{
   const h=key==='notes'?15+80*(v-lo)/Math.max(1,hi-lo):key==='durations'?95*v/Math.max(3,hi):key==='pauses'?85*v:100*v/127;
   return '<i style="height:'+Math.max(5,h)+'%"></i>';
  }).join('');
  return '<section style="--bar:var(--'+color+')"><b>'+tr(label)+'</b>'+lockButton(key,m.music.locks[key],tr(label))+
   '<div class="spark">'+bars+'</div><small>'+caption+'</small></section>';
 }).join('');
}
function cartridgeFields(m){
 const r=m.music.recipe,center=Math.round((r.low+r.high)/2);
 const num=(key,label,value,min,max)=>phraseField(key,label,'<input type="number" min="'+min+'" max="'+max+'" required value="'+value+'">');
 const slider=(key,label,value)=>phraseField(key,label,'<input type="range" min="0" max="100" value="'+value+'"><output>'+value+'%</output>');
 const allowed=extraLengths.has(m)?Array.from({length:32},(_,i)=>i+1):[...new Set([1,2,4,8,...r.durations])];
 return '<div class="cartridgeBody">'+presetShelf(m)+
  '<div class="recipeGrid">'+phraseSelect('root','rootKey',r.root,tones.map((t,i)=>[i,t]))+
  phraseSelect('scale','scaleName',r.scale,[...Object.keys(intervals),'customScale'].map(k=>[k,tr(k)]))+
  num('count','steps',r.count,1,64)+
  '<div class="pmPitches">'+tones.map((t,i)=>editButton('tone',t,t,'data-tone="'+i+'" aria-pressed="'+scaleNotes(r).includes(i)+'"')).join('')+'</div></div>'+
  '<div class="recipePairs">'+phraseSelect('min','lowest',r.min,pitchList())+phraseSelect('max','highest',r.max,pitchList())+
  slider('density','densityPct',r.density)+slider('variation','variation',r.variation)+
  num('center','velocity',center,1,127)+num('spread','phraseSpread',r.high-center,0,63)+'</div>'+
  '<div class="lengthSet"><b>'+tr('phraseLengths')+'</b>'+allowed.map(v=>editButton('lengthChoice','×'+v,'×'+v,'data-value="'+v+'" aria-pressed="'+r.durations.includes(v)+'"')).join('')+
  editButton('otherLengths',tr('phraseOther'),tr('phraseOther'),'aria-expanded="'+extraLengths.has(m)+'"')+'</div>'+
  '<small role="alert"></small></div>';
}
function cartridges(){
 const base=baseRecipe();
 return [
  ['morning','Mattino',base],
  ['blue','Blu elettrico',{...base,root:2,scale:'blues',density:72,durations:[1,2]}],
  ['light','Luce',{...base,root:5,scale:'majorScale',min:60,max:83,density:96,variation:50}],
  ...sessionStore.presets().map(row=>[row.id,row.title,row.patch.preset])
 ];
}
function presetShelf(m){
 const list=cartridges(),r=m.music.recipe;
 const selected=list.find(([,name,v])=>name===(m.music.presetName||'Mattino')&&JSON.stringify(v)===JSON.stringify(r));
 return '<div class="presetShelf"><select name="preset" aria-label="'+tr('recipe')+'">'+
  (selected?'':'<option value="" disabled selected>'+escapeName(m.music.presetName||'Mattino')+' •</option>')+
  list.map(([id,name])=>'<option value="'+escapeName(id)+'" '+(id===selected?.[0]?'selected':'')+'>'+escapeName(name)+'</option>').join('')+
  '</select>'+editButton('keepPreset',tr('phraseSave'),tr('phraseSave'))+'</div>';
}
function loadPreset(m,id){
 const found=cartridges().find(([key])=>key===id);if(!found)return;
 m.music.presetName=found[1];m.music.recipe=readRecipe(found[2]);
 changeMusic(m);
}
function keepPreset(m){
 if(!canKeep())return;
 const snapshot=readRecipe(m.music.recipe);
 askTitle(tr('phraseSave'),m.music.presetName||'Mattino',title=>{
  sessionStore.addRecord(title,sessionStore.storedPreset(snapshot));
  m.music.presetName=title;modal.close();changeMusic(m);
 });
}
function recipeCaption(m){return escapeName(recipeName(m.music.recipe))+' · '+m.music.recipe.density+'%'}
function genFace(m){
 const open=openRecipes.has(m);
 return '<div class="pmFace pmGen"><section class="cartridge">'+
  '<div class="pmLine">'+editButton('recipe','<b>'+escapeName(m.music.presetName||'Mattino')+'</b><small>'+recipeCaption(m)+'</small>'+icon('ChevronDown'),tr('recipe'),'class="pmRecipe" aria-expanded="'+open+'"')+termHelp('density')+'</div>'+
  (open?cartridgeFields(m):'')+'</section>'+
  '<div class="phraseGraphs">'+graphs(m)+'</div><div class="pmLine">'+
  editButton('auto','↻ '+tr('autoLoop'),tr('autoLoop'),'aria-pressed="'+m.music.auto+'"')+termHelp('autoLoop')+
  editButton('generate',tr('generate'),tr('generate'),'class="primary"')+'</div></div>';
}
function editRecipe(m){
 if(!$('#m'+m.id+' .pmGen')){
  // The exposed cartridge on a closed rack uses the same controls.
  openRecipes.add(m);
  dialog(tr('recipe'),'<div id="rackRecipe">'+genFace(m)+'</div>');
  const box=$('#rackRecipe');box.source=m;
  box.onclick=e=>{
   const b=e.target.closest('[data-music]');if(!b)return;
   if(b.dataset.music==='recipe')modal.close();else generatorClick(m,b.dataset);
  };
  box.oninput=e=>recipeInput(m,e.target);
  return;
 }
 if(openRecipes.has(m))openRecipes.delete(m);else openRecipes.add(m);
 redrawMusic(m);
}
function recipeInput(m,field){
 const box=field.closest('.cartridgeBody');if(!box||!field.name)return;
 if(field.name==='preset')return loadPreset(m,field.value);
 if(field.name==='presetName')return;
 const r=structuredClone(m.music.recipe);
 const val=k=>box.querySelector('[name="'+k+'"]').value;
 if(field.type==='range')field.nextElementSibling.textContent=field.value+'%';
 for(const key of ['min','max','root','count','density','variation'])r[key]=Number(val(key));
 r.scale=val('scale');
 const center=Number(val('center')),spread=Number(val('spread'));
 r.low=center-spread;r.high=center+spread;
 const alert=box.querySelector('[role=alert]');
 try{
  if(box.querySelector(':invalid'))throw Error();
  m.music.recipe=readRecipe(r);
 }catch{alert.textContent=tr('badRecipe');return}
 alert.textContent='';save();
 box.querySelector('.presetShelf').outerHTML=presetShelf(m);
 box.parentNode.querySelector('.pmRecipe small').innerHTML=recipeCaption(m);
 box.querySelectorAll('[data-tone]').forEach(b=>b.setAttribute('aria-pressed',scaleNotes(r).includes(+b.dataset.tone)));
 box.querySelector('[name=root]').disabled=r.scale==='customScale';
}
document.addEventListener('input',e=>{
 if(e.target.closest('.unit .cartridgeBody'))recipeInput(modOf(e.target),e.target);
});
function generatorClick(m,d){
 const device=m.music,r=device.recipe;
 switch(d.music){
  case 'recipe':return editRecipe(m);
  case 'generate':return generateNow(m);
  case 'keepPreset':return keepPreset(m);
  case 'auto':device.auto=!device.auto;break;
  case 'protect':device.locks[d.key]=!device.locks[d.key];break;
  case 'otherLengths':if(extraLengths.has(m))extraLengths.delete(m);else extraLengths.add(m);break;
  case 'lengthChoice':{
   const set=new Set(r.durations),v=+d.value;
   if(!set.delete(v))set.add(v);
   if(set.size)r.durations=[...set].sort((a,b)=>a-b);
   break;
  }
  case 'tone':{
   const set=new Set(scaleNotes(r)),v=+d.tone;
   if(!set.delete(v))set.add(v);
   try{device.recipe=readRecipe({...r,scale:'customScale',custom:[...set]})}catch{return notice(tr('badRecipe'))}
   break;
  }
  default:return;
 }
 changeMusic(m);
}
musicTypes.set('generator',{signal:'phrases',create:newGenerator,read:readGenerator,readRecipe,toPM:recipePM,fromPM:recipeFromPM,
 size:m=>[396,290+(openRecipes.has(m)?383+((extraLengths.has(m)||m.music.recipe.durations.length>4)?144:0):0)],face:genFace,click:generatorClick});
