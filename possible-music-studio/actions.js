'use strict';
// A target belongs to a physical instrument, even behind a forwarded control.
// The description is independent of audio context, display language and position.
function deskAction(m,key){
 if(!m||typeof key!=='string')return;
 if(hasTransport(m)){
  if(key==='running')return {choices:[true,false],timed:true,gesture:true};
  if(key==='reset')return {choices:[true],timed:true,gesture:true,command:true,caption:tr('resetLocal')};
 }
 if(key==='mode'){
  if(!canMute(m))return;
  return {choices:['','mute',...(canBypass(m)?['bypass']:[])],timed:true,gesture:m.type==='rack'||signal(m,'send')!=='audio'};
 }
 if(m.type==='rack'){const c=m.macros?.find(c=>c.id===key);return c&&macroRule(c)}
 if(!Object.hasOwn(m.p,key)){
  const rule=musicalGesture(m,key);
  return rule&&{...rule,timed:true,gesture:true,musical:true};
 }
 const [label,min,max,unit]=spec[key]||[];
 const choices=isChoice(key)?selectorChoices(m):parameterOptions(m.type,key);
 const gesture=(types[m.type].gestureControls||[]).includes(key);
 if(choices)return {choices,timed:true,gesture:key!=='shape'||gesture};
 if(key==='pattern')return {min:0,max:255,integer:true,unit:'',timed:true,gesture:true,discrete:true};
 if(label)return {min,max,unit,integer:integerParam(key),timed:true,gesture,discrete:gesture&&integerParam(key)};
}
function validAction(rule,value){
 return !!rule&&(rule.validate?rule.validate(value):rule.choices?rule.choices.includes(value):
  Number.isFinite(value)&&(!rule.integer||Number.isInteger(value))&&value>=rule.min&&value<=rule.max);
}
function actionValue(m,k){
 if(m.type==="rack"&&k.startsWith("macro"))return m.macros?.find(c=>c.id===k)?.value;
 if(!Object.hasOwn(m.p,k)){const rule=musicalGesture(m,k);if(rule)return rule.read()}
 if(k==='running')return !m.paused;
 if(k==='reset')return true;
 return k==='mode'?m.mode||'':m.p[k];
}
function writeAction(m,k,v){
 if(m.type==="rack"&&k.startsWith("macro")){const c=m.macros?.find(c=>c.id===k);if(c)c.value=v;return}
 if(k==='running'){if(v)delete m.paused;else m.paused=true;return}
 if(k==='reset')return;
 if(k!=='mode')m.p[k]=v;
 else if(v)m.mode=v;
 else delete m.mode;
}
// Check the leaf when playing a panel knob. Whole-item operations also
// check the rack, so wrapping the part never grants a right to duplicate it.
function lockedInstrument(m){
 return studioAccess.limited()&&studioAccess.isProItem(m);
}
function performAction(m,k,v,robot=false){
 if(!robot&&k!=='mode'&&m?.type!=='rack'&&lockedInstrument(m))return false;
 const rule=deskAction(m,k);
 if(!validAction(rule,v))return false;
 if(!robot&&k!=='generate')studioMetrics.instrument('edit',m.type);
 if(m.type==="rack"&&k.startsWith("macro"))return setMacro(m,m.macros.find(c=>c.id===k),v,robot);
 if(rule.musical){
  const done=performMusic(m,k,v,rule,robot);
  if(rack.querySelector('[data-mrow]'))for(const r of visibleItems())if(r.macros)paintMacros(r);
  return done;
 }
 if(k==='running'||k==='reset'){setTransport(m,k,v);return true}
 writeAction(m,k,v);
 if(m.type==='chordMaker'&&k==='mode')revoiceChord(m);
 if(['scope','spectrum'].includes(m.type))paint();else sound.update(m.id,k,v,robot);
 paintAction(m,k);
 return true;
}
function paintAction(m,k){
 if(rack.querySelector('[data-mrow]'))for(const r of visibleItems())if(r.macros?.some(c=>c.targets.some(t=>t.id===m.id&&t.k===k)))paintMacros(r);
 if(rack.querySelector('[data-sweep]'))remotePanel.sync();
 const el=$('#m'+m.id)||$('[data-control="'+directControl(m.id,k).id+'"]');
 if(!el)return;
 if(k==='mode'){
  el.dataset.mode=m.mode||'';
  const quick=el.querySelector('.quickMode');if(quick)quick.outerHTML=quickMode(m);
 }else if(el.querySelector('[data-vocal="'+k+'"]')){
  paintVocalControl(el,m,k);
 }else if(isChoice(k)&&el.querySelector('[data-route]')){
  for(const button of el.querySelectorAll('[data-route]'))button.setAttribute('aria-pressed',String(+button.dataset.route===m.p[k]));
 }else if(k==='pattern'){
  el.querySelectorAll('.steps [data-step]').forEach(b=>b.setAttribute('aria-pressed',String(!!(m.p.pattern&(1<<b.dataset.step)))));
 }else if(el.querySelector('[data-set="'+k+'"]')){
  el.querySelector('[data-set="'+k+'"]').value=m.p[k];
 }else if(spec[k]){
  const slider=el.querySelector('[data-key="'+k+'"]'),v=m.p[k];
  if(!slider)return;
  slider.style.setProperty('--arc',ratio(k,v)*280+'deg');slider.style.setProperty('--amt',v+'%');
  slider.setAttribute('aria-valuenow',v);slider.setAttribute('aria-valuetext',value(m,k));
  const field=el.querySelector('[data-edit="'+k+'"]');
  field.textContent=value(m,k);
  if(pitchHint(m,k))field.title=tr('edit')+' '+spec[k][0]+' · '+pitchHint(m,k);
  if(m.type in filters&&el.classList.contains('unit'))filterCurve(m);
  if(m.type==='ahdsr'&&el.classList.contains('unit'))el.querySelector('.contourShape').innerHTML=ahdsrCurve(m);
 }else if(k==='shape')el.querySelectorAll('[data-wave]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.wave===m.p.shape)));
}
// Each audio binding translates panel units into the units of one AudioParam.
function audioBindings(n,k){
 if(n.bindings?.[k])return n.bindings[k];
 const convert=n.transforms[k]||([...channels,'level','volume'].includes(k)?v=>v/100:v=>v);
 return (n.params[k]||[]).map(param=>({param,convert}));
}

// Musical controls have their own bounded addresses. Never walk arbitrary
// object paths supplied by an imported score.
function musicalGesture(m,key){
 if(isMixer(m)){
  const [mode,k]=key.split('.');
  if(m.type==='mixPro'&&key===mode+'.'+k&&
    ((['fxA','fxB','pan'].includes(mode)&&inputs(m).includes(k))||(k==='fx'&&['A','B'].includes(mode)))){
   return {min:mode==='pan'?-100:0,max:100,integer:true,unit:'%',caption:k==='fx'?(mode==='A'?'FX 1':'FX 2')+' Return':k.toUpperCase()+' · '+({fxA:'FX 1',fxB:'FX 2',pan:'Pan'})[mode],
    read:()=>mixStrips(m)[k][mode],apply:v=>{m.strips=mixStrips(m);m.strips[k][mode]=v}};
  }
  if(!/^(mute|solo)\.[a-l]$/.test(key)||!inputs(m).includes(k))return;
  return {choices:[true,false],caption:tr(mode==='mute'?'stripMute':'stripSolo',k.toUpperCase()),
   read:()=>!!m.strips?.[k]?.[mode],apply:v=>{m.strips=mixStrips(m);m.strips[k][mode]=v}};
 }
 const d=m.music;
 if(!d)return;
 const [k,a,b,c,extra]=key.split('.');
 if(extra!==undefined||[a,b,c].some(v=>v!==undefined&&!/^(0|[1-9]\d{0,2})$/.test(v)))return;
 const field=(target,name,domain,caption,after)=>({
  ...domain,caption,read:()=>target[name],apply:v=>{target[name]=v;after?.(v)}
 });
 const num=(min,max)=>({min,max,integer:true,discrete:true,unit:''});
 if(musicTypes.get(m.type)?.repeat&&Object.hasOwn(d,key)){
  const domain=key==='sync'?{choices:[true,false]}:key==='span'?{choices:repeatSpans}:
   key==='hits'?num(1,16):{min:key==='gate'?1:-100,max:100,integer:true,unit:'%'};
  return field(d,key,domain,tr('rep_'+key));
 }
 if(m.type==='chordMaker'){
  if(key==='chordPad')return field(d,key,{choices:Array.from({length:20},(_,i)=>i)},tr('chordPad'));
  if(key==='inversion')return field(d,key,num(0,3),tr('inversion'));
  if(key==='strum')return field(d,key,{min:-120,max:120,unit:' ms',integer:true},tr('strum'));
 }
 const bool={choices:[true,false]};
 const command=(caption,apply,choices=[true])=>({caption,apply,command:true,choices,read:()=>choices[0]});
 if(m.type==='speech'&&['speak','stopSpeech'].includes(key))return command(tr(key),()=>{
  const n=sound.graph?.nodes.get(m.id);
  if(n?.speak)n.speak(key==='speak'?m.music.text:'');
 });
 if(d.loops){
  if(m.type==='seq'&&k==='plays'&&d.loops[a]&&b===undefined)return field(sequenceSlots(d)[a],'plays',num(1,999),slotLetter(+a)+' · Plays');
  if(key==='loop')return field(d,'selected',{choices:d.loops.map((_,i)=>i)},'Loop');
  if(key==='chain')return field(d,'chain',bool,'Chain');
  if(key==='transpose'&&m.type==='seq')return command('Transpose',v=>{
   const clip=bankLoop(m);
   if(canShift(clip,v))for(const note of clip.notes)note.value+=v;
  },seqShifts);
  if(key==='rotate'&&m.type==='seq')return command('Rotate',v=>{
   const notes=bankLoop(m).notes;
   if(v>0)notes.unshift(notes.pop());else notes.push(notes.shift());
  },[-1,1]);
  const clip=d.loops[a];if(!clip)return;
  const prefix=String.fromCharCode(65+Number(a))+' · ';
  if(k==='division'&&b===undefined)return field(clip,'division',{choices:m.type==='seq'?[2,4,8,16,32]:[2,4,8,16,32,64]},prefix+'Division');
  const note=clip.notes?.[b];
  if(note&&c===undefined){
   const domain=new Map([['value',num(0,127)],['length',num(1,256)],['gate',num(1,100)],['ratchet',num(1,8)],['velocity',num(1,127)],['isPause',bool],['locked',bool]]).get(k);
   if(domain)return {...field(note,k,domain,prefix+(+b+1)+' · '+({value:'Pitch',length:'Duration',gate:'Gate',ratchet:'Ratchet',velocity:'Velocity',isPause:'Rest',locked:'Lock'})[k]),read:()=>note[k]??(k==='gate'?97:1)};
  }
  const row=clip.rows?.find(r=>r.channel===+b);
  if(!row)return;
  if(k==='muteRow'&&c===undefined)return field(row,'mute',bool,prefix+b+' · Mute');
  const hit=row.hits[c];
  if(hit&&(k==='timing'||k==='ratchet')){
   const timing=k==='timing';
   return {...field(hit,k,timing?num(-49,49):num(1,8),prefix+b+' / '+(+c+1)+' · '+k),read:()=>hit[k]??(timing?0:1)};
  }
  if(hit&&['on','velocity','locked','chance'].includes(k))
   return field(hit,k,k==='velocity'?num(1,127):k==='chance'?num(0,100):bool,prefix+b+' / '+(+c+1)+' · '+k);
  return;
 }
 if(isKit(m)&&+a<128&&b===undefined){
  if(k==='mapping'&&+a<m.lanes)return field(d.mapping,a,{choices:[null,...Array.from({length:128},(_,i)=>i)]},'Voice '+(+a+1));
  if(kitParams(m).includes(k)&&+a>=1&&+a<=m.lanes){
   const v=d.voices[a]||defaultKitMix(),[lo,hi,init]=kitRanges[k];
   return {...field(v,k,num(lo,hi),'Voice '+a+' · '+tr(k),()=>d.voices[a]=v),read:()=>v[k]??init};
  }
  if(['volume','pan','mute','solo'].includes(k)&&+a>=1&&+a<=m.lanes){
   const v=d.voices[a]||defaultKitMix();
   return field(v,k,['mute','solo'].includes(k)?bool:num(k==='pan'?-100:0,100),'Voice '+a+' · '+k,()=>d.voices[a]=v);
  }
 }
 if(m.type==='interplay'&&k==='lane'&&+a<3&&b===undefined)return field(d.silent,a,{choices:[0,1]},'Mute '+ 'ABC'[a]);
 if(a!==undefined)return;
 if(m.type==='generator'){
  if(k==='generate')return command(tr('generate'),robot=>generateNow(m,robot,false));
  if(k==='variation'||k==='count')return field(d,k,k==='count'?num(1,64):num(0,100),k==='count'?'Steps':'Variation');
  if(Object.hasOwn(d.locks,k))return field(d.locks,k,bool,'Lock '+k);
 }
 if(['generator','interplay'].includes(m.type)&&k==='auto')return field(d,'auto',bool,'Every loop');
 if(m.type==='generatorLive'){
  if(k==='cycle'||k==='division')return field(d,k,{choices:k==='cycle'?cycles:divisions},k==='cycle'?'Cycle':'Division');
 }
 if(d.recipe&&['generator','generatorLive'].includes(m.type)){
  if(k==='recipe')return {
   caption:'Cartridge',snapshot:true,discrete:true,
   read:()=>({recipe:structuredClone(d.recipe),name:d.presetName||''}),
   validate:v=>{try{return typeof v.name==='string'&&v.name.length<=80&&!!readRecipe(v.recipe)}catch{return false}},
   apply:v=>{d.recipe=readRecipe(v.recipe);d.presetName=v.name}
  };
  if(['density','freedom','root','min','max'].includes(k))return {
   ...num(0,k==='root'?11:k==='min'||k==='max'?127:100),caption:k,
   read:()=>d.recipe[k],
   apply:v=>{try{d.recipe=readRecipe({...d.recipe,[k]:v})}catch{/* The current cartridge rejects that setting. */}}
  };
 }
 if(m.type==='rhythmPulse'){
  if(k==='hits'||k==='turn')return field(d,k,k==='hits'?num(1,16):num(0,15),k==='hits'?'Hits':'Rotation');
  if(k==='distribution')return field(d,k,{choices:pulseModes},'Distribution',v=>{if(v==='pulseRandom')d.order=shuffledSteps()});
  if(k==='shuffle')return command('Shuffle',()=>{d.order=shuffledSteps();d.distribution='pulseRandom'});
 }
 if(m.type==='interplay'){
  if(k==='relation')return field(d,k,{choices:relations},'Relation');
  if(k==='redraw')return command('Draw',()=>d.rolls=drawRolls());
 }
 if(m.type==='noteArp'){
  const options={order:arpOrders,count:arpCounts,arpScale:Object.keys(intervals),stride:arpSteps,division:divisions};
  if(k==='holdRoot')return field(d,k,bool,tr('arpHold'));
  if(Object.hasOwn(options,k))return field(d,k,{choices:options[k]},tr({order:'arpOrder',count:'arpCount',arpScale:'scale',stride:'arpSteps',division:'liveDivision'}[k]));
 }
 if(m.type==='miniKeys'&&k==='holdKeys')return field(d,k,bool,tr('arpHold'),v=>{if(!v)releaseKeyboard(m,true)});
 if(m.type==='miniKeys'&&k==='octave')return field(d,k,num(-1,9-(d.span||1)),tr('keyOctave'));
 if(m.type==='soundModule'){
  if(k==='program')return field(d,k,{choices:gmPrograms.map((_,i)=>i)},'Program');
  if(k==='bank')return field(d,k,{choices:Object.keys(gmCartridges)},'Soundbank');
 }
}
function musicalControl(m,key,value){
 if(!momentsPanel.canTake(m,key))return;
 if(performAction(m,key,value)&&!momentsPanel.take(m,key,value))save();
}
function performMusic(m,key,v,rule,robot){
 if(key==='generate'){rule.apply(robot);return true}
 rule.apply(v);
 if(musicTypes.get(m.type)?.repeat){
  const face=$('#m'+m.id+' .repeatFace'),slider=face?.querySelector('[data-rep-field="'+key+'"]');
  if(slider){
   slider.value=v;slider.nextElementSibling.textContent=repeatValue(key,v);
   face.querySelector('.repeatScope>div').innerHTML=repeatChart(m.music);
   return true;
  }
 }
 if(m.type==='chordMaker'){
  if(key!=='strum')revoiceChord(m);
  const slider=$('#m'+m.id+' [data-strum]');
  if(key==='strum'&&slider){slider.value=v;slider.nextElementSibling.textContent=strumLabel(v);return true}
 }
 if(m.type==='speech')return true;
 if(isMixer(m)){
  sound.update(m.id,'strips');
  const control=$('#m'+m.id+' [data-aux="'+key+'"]');
  if(control){control.value=v;control.nextElementSibling.value=v}
  $('#m'+m.id+' [data-strip="'+key+'"]')?.setAttribute('aria-pressed',String(v));
  return true;
 }
 if(m.type==='drums'&&key.startsWith('on.')){
  const [,loop,channel,pos]=key.split('.');
  if(+loop===m.music.selected){
   const rows=bankLoop(m).rows,j=rows.findIndex(r=>r.channel===+channel);
   const target=$('#m'+m.id+' [data-hit][data-rowkey="'+j+'"][data-pos="'+pos+'"]');
   if(target){
    const playing=target.classList.contains('pmPlaying');
    const template=document.createElement('template');
    template.innerHTML=hitButton(rows[j],j,+pos);
    const next=template.content.firstElementChild;
    if(playing)next.classList.add('pmPlaying');
    const focus=document.activeElement===target;
    target.replaceWith(next);if(focus)next.focus({preventScroll:true});
   }
  }
  return true;
 }
 if(m.type==='seq'&&key.startsWith('length.')&&document.activeElement?.matches('[data-duration]')&&modOf(document.activeElement)===m){
  const face=document.activeElement.closest('.melody'),copy=document.createElement('div');
  copy.innerHTML=seqFace(m);
  for(const selector of ['.seqRoll','.seqSummary'])if(face.querySelector(selector))face.querySelector(selector).replaceWith(copy.querySelector(selector));
  for(const b of face.querySelectorAll('.laneBar'))b.replaceWith(copy.querySelector('[data-column="'+b.dataset.column+'"]'));
  return true;
 }
 if(m.type==='soundModule')sound.update(m.id,key,v);
 if(isKit(m)){
  if(key.startsWith('mapping.')){sound.graph?.refreshRoutes();refreshDrumNames(m)}
  else sound.update(m.id,'mix');
 }
 redrawMusic(m);
 return true;
}

// The inspector probes real controls on a factory instance. Indexed controls
// use the first step, row or channel as their example.
function actionCatalog(m){
 const keys=new Set([...Object.keys(m.p),'mode','running','reset',...Object.keys(m.music||{}),
  ...Object.keys(m.music?.locks||{}),'generate','shuffle','redraw','freedom','root','min','max','density']);
 for(const c of m.macros||[])keys.add(c.id);
 if(m.type==='speech')keys.add('speak').add('stopSpeech');
 if(isMixer(m))for(const k of inputs(m))keys.add('mute.'+k).add('solo.'+k);
 if(m.type==='mixPro'){
  keys.add('A.fx').add('B.fx');
  for(const k of inputs(m))keys.add('pan.'+k).add('fxA.'+k).add('fxB.'+k);
 }
 if(m.music?.loops)keys.add('loop').add('division.0');
 if(m.type==='seq'){
  keys.add('transpose');
  for(const key of Object.keys(bankLoop(m).notes[0]))keys.add(key+'.0.0');
 }
 if(m.type==='drums'){
  const row=bankLoop(m).rows[0];
  keys.add('muteRow.0.'+row.channel);
  for(const key of Object.keys(row.hits[0]))keys.add(key+'.0.'+row.channel+'.0');
 }
 if(isKit(m))keys.add('mapping.0').add('volume.1').add('pan.1').add('mute.1').add('solo.1');
 if(m.type==='interplay')keys.add('lane.0');
 const actions=[];
 for(const key of keys){
  const rule=deskAction(m,key);
  if(!rule)continue;
  actions.push({key,label:rule.caption||(key==='mode'?tr('autoMode'):key==='running'?tr('runLocal'):parameterName(key)),
    kind:rule.command?'Command':rule.snapshot?'Snapshot':rule.choices||rule.discrete?'Set':'Set / Ramp'});
 }
 return actions;
}
