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
 if(result.length)project.automation=result;else delete project.automation;
}
// Use the very same validity rule for the warning and the eventual cleanup.
// "next" contains only the instruments about to change. Missing means removal.
function actionFits(m,a){
 return validAction(deskAction(m,a.parameter),a.value);
}
function actionLoss(next,removing=false){
 if(!studioAccess.enabled()||!state.automation)return 0;
 const parts=new Map(next.map(m=>[m.id,m]));
 let count=0;
 for(const {actions} of state.automation)for(const a of actions){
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
 if(!project.automation)return;
 const modules=activeMusic(project.items);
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
