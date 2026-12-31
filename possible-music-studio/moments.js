'use strict';
// Integer sixteenths on the editor grid, quarter notes in the transport.
// A missing duration is a Set. A positive duration is a linear ramp to value.
const lastBeat=4*65536;
const addressOf=a=>a.instrumentId+':'+a.parameter;
function readMoments(raw,items){
 if(!Array.isArray(raw))throw Error('automation');
 const modules=activeMusic(items),until=new Map();
 let previous=-1;
 const beatValue=n=>Number.isInteger(n*4)&&Number.isFinite(n)&&n>=0&&n<=lastBeat;
 return raw.map(({beat,actions})=>{
  if(!beatValue(beat)||beat<=previous||!Array.isArray(actions)||!actions.length)throw Error('moment');
  previous=beat;
  const seen=new Set();
  const clean=actions.map(({instrumentId,parameter,value,duration})=>{
   const rule=deskAction(modules.get(instrumentId),parameter);
   if(!rule?.timed||!validAction(rule,value))throw Error('action');
   const a={instrumentId,parameter,value:rule.snapshot?{name:value.name,recipe:readRecipe(value.recipe)}:value};
   if(duration!==undefined){
    if(rule.choices||rule.discrete||!beatValue(duration)||!duration||duration+beat>lastBeat)throw Error('duration');
    a.duration=duration;
   }
   const key=addressOf(a),event=key+(duration?':ramp':':set');
   if(seen.has(event)||beat<(until.get(key)??0))throw Error('overlap');
   seen.add(event);
   return a;
  });
  // An explicit starting value always precedes the ramp, regardless of UI order.
  for(const a of clean)if(a.duration)until.set(addressOf(a),beat+a.duration);
  return {beat,actions:clean.sort((a,b)=>Number(!!a.duration)-Number(!!b.duration))};
 });
}
function momentAt(project,beat){return project.automation?.find(m=>m.beat===beat)?.actions||[]}
function actionWindow(project,beat,target){
 const key=addressOf(target);
 let end=lastBeat;
 for(const m of project.automation||[]){
  const match=m.actions.filter(a=>addressOf(a)===key);
  if(!match.length)continue;
  if(m.beat>beat){end=m.beat;break}
  if(m.beat<beat&&match.some(a=>m.beat+(a.duration||0)>beat))return null;
 }
 for(const r of project.repeats||[])if(r.end>beat){end=Math.min(end,beat<r.start?r.start:r.end);break}
 return end-beat;
}
// Replace atomically. Never truncate another gesture to make room.
function reviseMoments(project,old,beat,action){
 const moments=(project.automation||[]).map(m=>({beat:m.beat,actions:m.actions.filter(a=>a!==old)}));
 if(action){
  const at=moments.find(m=>m.beat===beat);
  if(at)at.actions.push(action);else moments.push({beat,actions:[action]});
 }
 const result=readMoments(moments.filter(m=>m.actions.length).sort((a,b)=>a.beat-b.beat),project.items);
 if(project.repeats)readRepeats(project.repeats,result);
 if(result.length)project.automation=result;else delete project.automation;
}
// Use the very same validity rule for the warning and the eventual cleanup.
// "next" contains only the instruments about to change. Missing means removal.
function actionFits(m,a){
 return validAction(deskAction(m,a.parameter),a.value);
}
function remoteControls(items){
 return definitions(items).filter(m=>m.type==='remote').flatMap(m=>m.music.controls);
}
function actionLoss(next,removing=false){
 const parts=new Map(next.map(m=>[m.id,m]));
 let count=0;
 for(const {actions} of [...(state.automation||[]),...remoteControls(state.items)])for(const a of actions){
  const m=parts.get(a.instrumentId);
  if(m&&(removing||!actionFits(m,a)))count++;
 }
 return count;
}
function confirmActionLoss(count){
 return !count||confirm(tr('proActionLoss',count));
}
// Storage only suspends the part. Selling or removing a mixer strip removes
// its targets in the same undo entry as the physical change.
function pruneMoments(project){
 const controls=remoteControls(project.items);
 if(!project.automation&&!controls.length)return;
 const modules=activeMusic(project.items);
 for(const c of controls){
  const keep=c.actions.filter(a=>actionFits(modules.get(a.instrumentId),a));
  if(keep.length!==c.actions.length)c.actions=keep;
 }
 if(!project.automation)return;
 let changed=false;
 for(const m of project.automation){
  const keep=m.actions.filter(a=>actionFits(modules.get(a.instrumentId),a));
  if(keep.length!==m.actions.length){m.actions=keep;changed=true}
 }
 if(changed){
  project.automation=project.automation.filter(m=>m.actions.length);
  if(!project.automation.length)delete project.automation;
 }
}

// Repeat boundaries are half-open in score time. Transport time only moves forward.
function readRepeats(raw,moments=[]){
 if(!Array.isArray(raw))throw Error('repeats');
 const valid=n=>Number.isFinite(n)&&Number.isInteger(n*4)&&n>=0&&n<=lastBeat;
 let previous=0;
 const repeats=raw.map(({start,end,passes})=>{
  if(!valid(start)||!valid(end)||start<previous||end<=start||!Number.isInteger(passes)||passes<2||passes>999)throw Error('section');
  previous=end;
  return {start,end,passes};
 });
 let i=0,expanded=0;
 for(const {beat,actions} of moments){
  while(repeats[i]?.end<=beat)i++;
  const r=repeats[i],inside=r&&beat>=r.start;
  const boundary=inside?r.end:r?.start;
  if(r&&actions.some(a=>beat+(a.duration||0)>boundary))throw Error('boundary');
  expanded+=actions.length*(inside?r.passes-1:0);
  if(expanded>50000)throw Error('capacity');
 }
 return repeats;
}
function* scoreMoments(project){
 const moments=project.automation||[];
 let offset=0,i=0;
 function at(index){const m=moments[index];return {beat:m.beat+offset,actions:m.actions}}
 for(const {start,end,passes} of project.repeats||[]){
  while(moments[i]?.beat<start)yield at(i++);
  const first=i;
  while(moments[i]?.beat<end)i++;
  if(first===i){offset+=(passes-1)*(end-start);continue}
  for(let pass=0;pass<passes;pass++){
   if(pass)offset+=end-start;
   for(let j=first;j<i;j++)yield at(j);
  }
 }
 while(i<moments.length)yield at(i++);
}
function scoreLocation(project,elapsed){
 let beat=elapsed;
 for(const section of project.repeats||[]){
  const {start,end,passes}=section,length=end-start;
  if(beat<start)break;
  if(beat<start+passes*length)return {beat:start+(beat-start)%length,section,pass:1+Math.floor((beat-start)/length)};
  beat-=(passes-1)*length;
 }
 return {beat};
}
