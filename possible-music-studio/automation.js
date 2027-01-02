'use strict';
// Cursor edits the score. Only the transport performs it.
const momentsPanel=(()=>{
 let capture;
 function learn(accept,done){
  cancel();owner=state;armed=true;capture={accept,done};
  modal.close();highlight();
  const bar=document.createElement('div');bar.id='controlPrompt';
  bar.innerHTML='<b>'+tr('remote')+'</b><span>'+tr('autoPick')+'</span><button>'+tr('cancel')+'</button>';
  document.body.append(bar);bar.querySelector('button').onclick=cancel;
 }
 function clearCapture(){
  if(capture)$('#controlPrompt')?.remove();
  capture=null;armed=false;
 }
 let owner,open=false,beat=0,grid=1,armed=false;
 function highlight(){
  const controls=['sync','chordPad','generate','loop','chain','protect','soundStep','transposeMenu','rotate','plays','hit','muteRow','shuffle','turn','turnTo','redraw','lane','auto','muteVoice'];
  const selectors=controls.map(k=>'[data-music="'+k+'"]').join(',')+',[data-rep-field],[data-strum],[data-vocal],[data-say],[data-route],[data-strip],[data-oct],[data-pitch],[data-player],[data-device],[data-hits],[data-free],[data-program],.laneBar,[data-duration]';
  for(const el of all('#rack .autoEligible'))el.classList.remove('autoEligible');
  if(!armed)return;
  for(const el of rack.querySelectorAll(selectors))el.classList.add('autoEligible');
  for(const el of all('#rack [data-mac],#rack .dial,#rack .fader,#rack .quickMode,#rack [data-wave],#rack [data-local],#rack [data-set],#rack .steps button')){
   const m=modOf(el),parameter=el.dataset.mac||el.dataset.local||el.dataset.set||(el.closest('.steps')?'pattern':el.dataset.key)||(el.dataset.wave?'shape':'mode');
   if(deskAction(m,parameter)?.timed&&(capture?capture.accept(m,parameter):actionWindow(state,beat,{instrumentId:m.id,parameter})!==null))
    el.classList.add('autoEligible');
  }
 }
 function canTake(m,k){
  if(!armed)return true;
  if(!deskAction(m,k)?.timed){notice(tr('autoUnavailable'));return false}
  if(capture){
   if(capture.accept(m,k))return true;
   notice(tr('autoUnavailable'));return false;
  }
  if(actionWindow(state,beat,{instrumentId:m.id,parameter:k})===null){
   notice(tr('autoOverlap'));return false;
  }
  return true;
 }
 function take(m,k,chosen){
  if(!armed||owner!==state||!canTake(m,k))return false;
  const action={instrumentId:m.id,parameter:k,value:chosen===undefined?actionValue(m,k):chosen};
  if(capture){
   const {done}=capture;clearCapture();render();done(action);return true;
  }
  // Recording another pass at the same address edits its destination.
  const prior=momentAt(state,beat).findLast(a=>addressOf(a)===addressOf(action));
  if(prior?.duration)action.duration=prior.duration;
  armed=false;
  return commit(prior,action);
 }
 function cancel(){if(!armed)return false;clearCapture();render();return true}
 const bar=n=>(n<4&&n>0?'':String(Math.floor(n/4)))+['','¹⁄₁₆','⅛','³⁄₁₆','¼','⁵⁄₁₆','⅜','⁷⁄₁₆','½','⁹⁄₁₆','⅝','¹¹⁄₁₆','¾','¹³⁄₁₆','⅞','¹⁵⁄₁₆'][Math.round(n*4)%16];
 const timeName=t=>tr('autoBar')+' '+bar(t);
 const lanes=()=>innerWidth<600?8:innerWidth<990?16:32;
 const visible=()=>Math.min(lastBeat,Math.max(4,lanes()*grid));
 const origin=()=>Math.floor(beat/visible())*visible();
 const color=m=>variable(tone(m));
 function select(t){
  beat=clamp(Math.round(t*4)/4,0,lastBeat);
  render();
 }
 function tick(){
  if(!open)return;
  const marker=$('#momentPlayhead');if(!marker)return;
  const location=sound.scoreLocation(),x=(location.beat-origin())/visible();
  const status=$('#repeatStatus');
  if(status){
   const text=location.section&&sound.score.running?location.pass+'/'+location.section.passes:'';
   if(status.textContent!==text)status.textContent=text;
  }
  marker.hidden=!sound.score.running||x<0||x>=1;
  if(!marker.hidden)marker.style.left=x*100+'%';
 }
 function repeatLane(){
  if(!state.repeats?.length)return '';
  const first=origin(),last=first+visible();
  return '<div class="repeatLane">'+state.repeats.map(({start,end,passes},i)=>{
   if(start>=last||end<=first)return '';
   const left=Math.max(0,start-first)*100/visible(),right=Math.max(0,last-end)*100/visible();
   const title=tr('repeatEdit',start/4,end/4,passes);
   return '<button data-repeat="'+i+'" title="'+title+'" aria-label="'+title+'" style="left:'+left+'%;right:'+right+'%;border-left-width:'+(start>=first?3:0)+'px;border-right-width:'+(end<=last?3:0)+'px">'+passes+'×</button>';
  }).join('')+'</div>';
 }
 function editRepeat(index){
  if(studioAccess.limited())return;
  const sections=state.repeats||[],current=sections[index];
  const start=current?.start??Math.min(beat,lastBeat-grid);
  const end=current?.end??Math.min(lastBeat,start+4,sections.find(r=>r.start>start)?.start??lastBeat);
  const field=(id,value,min,max,step)=>'<label>'+tr(id)+'<input required type="number" id="'+id+'" min="'+min+'" max="'+max+'" step="'+step+'" value="'+value+'"></label>';
  dialog(tr('repeatTitle'),'<form id="repeatForm"><div class="repeatFields">'+
   field('repeatStart',start/4,0,lastBeat/4,.0625)+field('repeatEnd',end/4,0,lastBeat/4,.0625)+field('repeatTimes',current?.passes??2,2,999,1)+
   '</div><p>'+tr('repeatHelp')+'</p><p role="alert"></p><div class="actions">'+
   (current?'<button type="button" class="secondary danger" id="removeRepeat">'+tr('repeatRemove')+'</button>':'')+
   '<button class="primary" type="submit">'+tr('repeatDone')+'</button></div></form>');
  function update(section){
   const next=sections.filter(r=>r!==current);
   if(section)next.push(section);
   try{readRepeats(next.sort((a,b)=>a.start-b.start),state.automation)}
   catch(error){$('#repeatForm [role=alert]').textContent=tr(error.message==='capacity'?'repeatCapacity':'repeatConflict');return}
   if(next.length)state.repeats=next;else delete state.repeats;
   modal.close();armed=false;
   sound.graph?.player?.sync();save();select(section?.start??beat);
  }
  $('#repeatForm').onsubmit=e=>{
   e.preventDefault();
   update({start:4*$('#repeatStart').valueAsNumber,end:4*$('#repeatEnd').valueAsNumber,passes:$('#repeatTimes').valueAsNumber});
  };
  if(current)$('#removeRepeat').onclick=()=>update();
 }
 function ruler(modules){
  const first=origin(),span=visible(),width=100/span;
  const addresses=new Map(),dashes=[],spots=[];
  for(const moment of state.automation||[]){
   const left=(moment.beat-first)*width;
   if(left>=100)break;
   const titles=[];
   for(const action of moment.actions){
    const m=modules.get(action.instrumentId);
    if(!m||left<0&&moment.beat+(action.duration||0)<=first)continue;
    const key=addressOf(action);
    if(!addresses.has(key))addresses.set(key,addresses.size);
    const y=addresses.get(key)%4;
    titles.push(displayName(m)+' · '+caption(action.parameter,m));
    dashes.push('<i class="autoDash" style="--tone:'+color(m)+';top:'+(38+7*y)+'px;left:'+left+'%;width:'+((action.duration||0)*width)+'%"></i>');
   }
   if(left>=0)spots.push('<button data-at="'+moment.beat+'" title="'+escapeName(titles.join(' · '))+'" aria-label="'+
    timeName(moment.beat)+' · '+tr('autoCount',moment.actions.length)+'" aria-pressed="'+(moment.beat===beat)+'" style="left:'+left+'%">'+moment.actions.length+'</button>');
  }
  let ticks='';
  for(let t=0;t<span;t+=4)ticks+='<span style="left:'+t*width+'%">'+(t+first)/4+'</span>';
  return '<div id="momentRuler" style="--small:'+grid*width+'%;--large:'+4*width+'%" role="slider" tabindex="0" aria-label="'+tr('autoPosition')+'" aria-valuemin="0" aria-valuemax="'+lastBeat+'" aria-valuenow="'+beat+'" aria-valuetext="'+timeName(beat)+'">'+
   ticks+dashes.join('')+'<i class="autoCursor" style="left:'+(beat-first)*width+'%"></i>'+spots.join('')+'<i id="momentPlayhead" hidden></i></div>';
 }
 function caption(k,m){return deskAction(m,k)?.caption||(k==='mode'?tr('autoMode'):k==='running'?tr('runLocal'):k==='reset'?tr('resetLocal'):parameterName(k))}
 function option(v,name,on){return '<option value="'+v+'" '+(on?'selected':'')+'>'+name+'</option>'}
  function choiceLabel(k,v){
   if(soundOptions(k))return tr(soundOptions(k)[v]);
   if(k==='mode')return modeLabel(v);
   if(k==='loop')return String.fromCharCode(65+v);
   if(k==='shiftReference')return pitchName(v);
   if(k==='program')return gmPrograms[v];
   if(k==='bank')return gmCartridges[v].title;
   if(k==='lane.0'||k==='lane.1'||k==='lane.2')return v?'On':'Off';
   if(k.startsWith('mapping.'))return v===null?tr('followDrum'):kitName(v);
   if(k==='division'||k.startsWith('division.'))return '1/'+v;
   if(typeof v==='boolean')return v?'On':'Off';
   return typeof v==='number'?v:words[v]?tr(v):String(v);
  }
 function row(a,i,m,stored){
  if(!m)return '';
  const k=a.parameter,rule=deskAction(m,k);
  if(!rule?.timed)return '';
  const name=moduleName(m),safeCaption=escapeName(String(caption(k,m))),label=name+' · '+safeCaption;
  const title='<span class="autoTarget" style="--tone:'+color(m)+'">'+icon(types[m.type].ic)+'<b title="'+label+'">'+name+'</b><small>'+safeCaption+'</small>'+(stored?icon('Archive'):'')+'</span>';
  const remove='<button class="autoDelete" title="'+tr('autoDelete')+'" aria-label="'+tr('autoDelete')+' · '+label+'" data-drop-action>'+icon('Trash2')+'</button>';
  const siblings=momentAt(state,beat).filter(b=>addressOf(a)===addressOf(b));
  const max=actionWindow(state,beat,a);
  const kind=rule.choices||rule.discrete?'<span class="autoKind">'+tr('autoSet')+'</span>':
   '<select aria-label="'+tr('autoKind')+'" data-change="kind" '+(siblings.length>1||!max?'disabled':'')+'>'+
    option('set',tr('autoSet'),!a.duration)+option('ramp',tr('autoRamp'),a.duration)+'</select>';
  const choiceText=v=>escapeName(String(choiceLabel(k,v)));
  if(studioAccess.limited()){
   const value=rule.snapshot?escapeName(a.value.name||a.value.recipe.kind):
    rule.command&&rule.choices.length===1?'':rule.choices?choiceText(a.value):number(a.value)+rule.unit;
   const duration=a.duration?' · '+number(a.duration/4)+' '+tr(a.duration===4?'autoOneBar':'autoBars'):'';
   return '<div class="autoRow proEvent">'+title+'<span>'+tr(a.duration?'autoRamp':'autoSet')+' '+value+duration+'</span></div>';
  }
  const value=rule.snapshot?'<span>'+escapeName(a.value.name||a.value.recipe.kind)+'</span>':
   rule.command&&rule.choices.length===1?'<span>'+rule.caption+'</span>':
   rule.choices?'<select data-change="choice" aria-label="'+label+'">'+rule.choices.map(v=>option(v,choiceText(v),a.value===v)).join('')+'</select>':
   '<label><input aria-label="'+label+'" type="number" step="any" min="'+rule.min+'" max="'+rule.max+'" value="'+a.value+'" data-change="value">'+rule.unit+'</label>';
  const duration=a.duration?'<label><input data-change="duration" type="number" min=".0625" max="'+max/4+'" step=".0625" value="'+a.duration/4+'" aria-label="'+tr('autoLength')+'">'+tr(a.duration===4?'autoOneBar':'autoBars')+'</label>':'';
  const start=a.duration&&siblings.length===1?'<button data-add-start>'+tr('autoStart')+'</button>':'';
  return '<div class="autoRow" data-action-index="'+i+'">'+title+kind+value+duration+start+remove+'</div>';
 }
 function render(){
  const panel=$('#moments');if(!panel)return;
  if(owner!==state){owner=state;beat=0;open=false;grid=1;clearCapture()}
  panel.hidden=$('#desk').hidden&&!bottomDrawers.matches;
  const limited=studioAccess.limited();
  if(!capture&&(!open||panel.hidden||limited))armed=false;
  const add=$('#momentAdd');
  add.hidden=!open||limited;add.setAttribute('aria-pressed',String(armed));
  add.innerHTML=icon(armed?'X':'Plus')+tr(armed?'cancel':'autoAdd');
  add.title=armed?tr('cancel'):tr('autoAt',timeName(beat));
  highlight();
  const actions=momentAt(state,beat),moments=state.automation||[];
  const stamp=String(Math.floor(beat/4)+1).padStart(3,'0')+'.'+(beat%4+1);
  const toggle=$('#momentsToggle');
  toggle.setAttribute('aria-expanded',String(open));
  toggle.innerHTML=icon(open?'ChevronDown':'ChevronUp')+tr('autoTitle')+(studioAccess.enabled()?proBadge():'');
  $('#momentSummary').textContent=moments.length?tr('autoTotal',moments.length,moments.reduce((n,m)=>n+m.actions.length,0)):'';
  $('#momentBody').hidden=!open;
  $('#scoreDeck').hidden=$('#momentTools').hidden=!open||limited&&!moments.length;
  if(!open)return;
  // Playback and inspection stay available. Only a deliberate request opens the offer.
  const info=limited?'<div class="proAutomation"><p>'+tr(moments.length?'proPlayback':'proCompose')+'</p>'+
   proChoices('automation')+(moments.length?'<button class="danger" data-remove-score>'+tr('proRemoveScore')+'</button>':'')+'</div>':'';
  if(limited&&!moments.length){$('#momentBody').innerHTML=info;return}
  const modules=activeMusic(state.items),enabled=activeMusic(active());
  $('#momentTools').innerHTML='<span id="repeatStatus"></span>'+(limited?'':'<button id="newRepeat" title="'+tr('repeatTitle')+'">↻ '+tr('repeatNew')+'</button>')+'<label>'+tr('autoGrid')+'<select id="momentGrid">'+[1,.5,.25].map(step=>option(step,'1/'+4/step,grid===step)).join('')+'</select></label>'+
   '<button data-page="-1" aria-label="'+tr('autoPrev')+'" '+(origin()===0?'disabled':'')+'>‹</button>'+
   '<label>'+tr('autoBar')+'<input id="momentBar" aria-label="'+tr('autoPosition')+'" type="number" min="0" max="'+lastBeat/4+'" step="'+grid/4+'" value="'+beat/4+'"></label>'+
   '<button data-page="1" aria-label="'+tr('autoNext')+'" '+(origin()+visible()>lastBeat?'disabled':'')+'>›</button>';
  $('#momentBody').innerHTML=repeatLane()+ruler(modules)+'<div class="momentDetails"><div class="autoWhen">'+timeName(beat)+'<small>'+stamp+'</small></div><div class="momentRows">'+
   (armed?'<span class="noMoment autoPrompt">'+tr('autoPick')+'</span>':actions.length?actions.map((a,i)=>row(a,i,modules.get(a.instrumentId),!enabled.has(a.instrumentId))).join(''):'<span class="noMoment">'+tr(limited?'proNoEvents':'autoEmpty')+'</span>')+'</div></div>'+info;
  tick();
 }
 function removeScore(){
  if(!state.automation?.length)return;
  const actions=state.automation.flatMap(m=>m.actions);
  const targets=new Set(actions.map(a=>a.instrumentId));
  dialog(tr('proRemoveScore'),'<p>'+tr('proConfirmScore',actions.length,targets.size)+'</p>'+backupButton()+
   '<div class="actions"><button class="secondary" data-close>'+tr('cancel')+'</button>'+
   '<button class="secondary danger" id="removeAutomation">'+tr('proRemoveScore')+'</button></div>');
  $('#removeAutomation').onclick=()=>{
   modal.close();
   sound.moveScore(false,true);
   delete state.automation;delete state.repeats;
   save();render();transportView();
  };
 }
 function commit(old,action){
  if(studioAccess.limited())return false;
  try{reviseMoments(state,old,beat,action)}
  catch{notice(tr('autoOverlap'));render();return false}
  sound.graph?.player?.sync();save();render();
  return true;
 }
 function onChange(e){
  const field=e.target;
  if(field.id==='momentGrid'){grid=Number(field.value);render();return}
  if(field.id==='momentBar'){
   if(Number.isFinite(field.valueAsNumber))select(field.valueAsNumber*4);else render();
   return;
  }
  if(studioAccess.limited())return;
  const line=field.closest('[data-action-index]');if(!line)return;
  const a=momentAt(state,beat)[+line.dataset.actionIndex],copy={...a};
  switch(field.dataset.change){
   case 'choice':copy.value=deskAction(activeMusic(state.items).get(a.instrumentId),a.parameter).choices[field.selectedIndex];break;
   case 'kind':
    if(field.value==='set')delete copy.duration;
    else copy.duration=Math.min(4,actionWindow(state,beat,a));
    break;
   case 'value':case 'duration':
    if(!field.validity.valid||!Number.isFinite(field.valueAsNumber)){
     notice(tr('range',field.min,field.max));render();return;
    }
    if(field.dataset.change==='duration')copy.duration=field.valueAsNumber*4;
    else copy.value=field.valueAsNumber;
    break;
   default:return;
  }
  commit(a,copy);
 }
 // Only visibility changes. Keep the score cursor, grid and player running independently.
 function setOpen(next){
  if(open===next)return;
  const oldHeight=$field.clientHeight;
  open=next;render();
  if(!$('#desk').hidden){
   scene.y+=($field.clientHeight-oldHeight)/2;apply();
  }
 }
 function onClick(e){
  const b=e.target.closest('button');
  if(b?.hasAttribute('data-remove-score'))return removeScore();
  if(b?.id==='newRepeat')return editRepeat();
  if(b?.dataset.repeat!==undefined)return editRepeat(+b.dataset.repeat);
  if(b?.id==='momentAdd'){
   if(studioAccess.limited())return;
   if(capture)return cancel();
   armed=!armed;render();return;
  }
  if(b?.id==='momentsToggle'){
   if(bottomDrawers.matches&&tab!=='desk')setTab('desk',false,{preserveView:true});
   setOpen(!open);
   return;
  }
  if(b?.dataset.page)return select(origin()+visible()*Number(b.dataset.page));
  if(b?.dataset.at)return select(+b.dataset.at);
  const track=e.target.closest('#momentRuler');
  if(track){
   const r=track.getBoundingClientRect();
   const step=visible()/grid;
   return select(origin()+clamp(Math.round((e.clientX-r.left)/r.width*step),0,step-1)*grid);
  }
  if(studioAccess.limited())return;
  const line=b?.closest('[data-action-index]');
  if(!line)return;
  const a=momentAt(state,beat)[+line.dataset.actionIndex];
  if('dropAction' in b.dataset)commit(a);
  if('addStart' in b.dataset){
   const {instrumentId,parameter}=a;
   const value=actionValue(activeMusic(state.items).get(instrumentId),parameter);
   commit(null,{instrumentId,parameter,value});
  }
 }
 function init(){
  const panel=$('#moments');
  panel.onclick=onClick;panel.onchange=onChange;
  panel.onkeydown=e=>{
   if(e.target.matches('input')&&e.key==='Enter'){e.target.blur();return}
   if(e.target.id!=='momentRuler')return;
   const to={ArrowLeft:beat-grid,ArrowRight:beat+grid,Home:0}[e.key];
   if(to!=null){e.preventDefault();select(to);$('#momentRuler').focus()}
  };
  bottomDrawers.addEventListener('change',()=>{
   if(bottomDrawers.matches&&tab!=='desk'&&open)setOpen(false);
   else render();
  });
  window.addEventListener('resize',()=>{if(open)render()});
  render();
 }
 return {init,render,tick,highlight,caption,choiceLabel,learn,canTake,take,cancel,collapse:()=>setOpen(false),get armed(){return armed}};
})();
