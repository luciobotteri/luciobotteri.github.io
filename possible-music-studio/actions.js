'use strict';
// A target belongs to a physical instrument, even behind a forwarded control.
// The description is independent of audio context, display language and position.
function deskAction(m,key){
 if(!m||typeof key!=='string')return;
 if(key==='mode'){
  if(!canMute(m))return;
  return {choices:['','mute',...(canBypass(m)?['bypass']:[])],timed:m.type!=='rack'&&signal(m,'send')==='audio'};
 }
 if(m.type==='rack'||!Object.hasOwn(m.p,key))return;
 const [label,min,max,unit]=spec[key]||[];
 const choices=parameterOptions(m.type,key);
 const timed=!(types[m.type].manualOnly||[]).includes(key);
 if(choices)return {choices,timed:timed&&key==='shape'};
 if(label)return {min,max,unit,integer:integerParam(key),timed};
}
function validAction(rule,value){
 return !!rule&&(rule.choices?rule.choices.includes(value):
  Number.isFinite(value)&&(!rule.integer||Number.isInteger(value))&&value>=rule.min&&value<=rule.max);
}
function actionValue(m,k){return k==='mode'?m.mode||'':m.p[k]}
function writeAction(m,k,v){
 if(k!=='mode')m.p[k]=v;
 else if(v)m.mode=v;
 else delete m.mode;
}
function performAction(m,k,v){
 if(!validAction(deskAction(m,k),v))return false;
 writeAction(m,k,v);
 if(['scope','spectrum'].includes(m.type))paint();else sound.update(m.id,k,v);
 paintAction(m,k);
 return true;
}
function paintAction(m,k){
 const el=$('#m'+m.id)||$('[data-control="'+directControl(m.id,k).id+'"]');
 if(!el)return;
 if(k==='mode'){
  el.dataset.mode=m.mode||'';
  const quick=el.querySelector('.quickMode');if(quick)quick.outerHTML=quickMode(m);
 }else if(spec[k]){
  const slider=el.querySelector('[data-key="'+k+'"]'),v=m.p[k];
  if(!slider)return;
  slider.style.setProperty('--arc',ratio(k,v)*280+'deg');slider.style.setProperty('--amt',v+'%');
  slider.setAttribute('aria-valuenow',v);slider.setAttribute('aria-valuetext',value(m,k));
  el.querySelector('[data-edit="'+k+'"]').textContent=value(m,k);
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
