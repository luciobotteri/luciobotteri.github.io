'use strict';
// Content travels by value. Rack compatibility uses relative socket topology,
// independent of project ids, instance names, coordinates and external cables.
function settingsKey(m){
 function shape(unit){
  if(isPercussion(unit))return unit.type+':'+unit.lanes;
  if(isEnv(unit))return 'envelope';
  if(types[unit.type].maxPorts)return unit.type+':'+portCount(unit);
  if(!unit.items)return unit.type;
  const ids=unit.items.map(c=>c.id);
  return [unit.items.map(shape),unit.links.map(l=>[ids.indexOf(l.from),l.source||'send',ids.indexOf(l.to),l.port]).sort()];
 }
 return m.items?JSON.stringify(shape(m)):shape(m);
}
function supportsSettings(m){
 return !['scope','spectrum','sampler'].includes(m.type)&&(m.type==='rack'||!!m.music||Object.keys(m.p).length>0);
}
function getSettings(m){
 const name=m.type==='rack'?m.configName:m.alias;
 const data={model:settingsKey(m),name:name||''};
 if(isMixer(m))data.strips=mixStrips(m);
 if(isEnv(m))return {...data,params:{...envelopeParams(m)},content:{curve:m.music.curve}};
 if(m.items)data.parts=m.items.map(getSettings);
 else {data.params={...m.p};if(m.music)data.content=structuredClone(m.music)}
 return data;
}
function checkedSettings(m,raw){
 if(!raw||raw.model!==settingsKey(m)||typeof raw.name!=='string')throw Error('Incompatible settings');
 const result={model:raw.model,name:raw.name.slice(0,m.items?80:60)};
 if(isEnv(m)){
  if(!raw.params)throw Error('shape');
  const {parameters,curve}=readShape({parameters:raw.params,curve:raw.content?.curve},true);
  return {...result,params:parameters,content:{curve}};
 }
 if(m.items){
  if(raw.parts?.length!==m.items.length)throw Error('parts');
  result.parts=m.items.map((c,i)=>checkedSettings(c,raw.parts[i]));
 }else{
  if(isMixer(m))result.strips=mixStrips(m,raw.strips||{});
  result.params={};
  for(const k of Object.keys(m.p)){
   const v=upgradedParameter(m.type,k)&&!Object.hasOwn(raw.params,k)?types[m.type].p[k]:raw.params[k],choices=isChoice(k)?selectorChoices(m):parameterOptions(m.type,k);
   if(choices?!choices.includes(v):!Number.isFinite(v)||integerParam(k)&&!Number.isInteger(v)||
    spec[k]&&(v<spec[k][1]||v>spec[k][2]))throw Error('parameter '+k);
   result.params[k]=v;
  }
  if(m.music)result.content=musicTypes.get(m.type).read(raw.content);
 }
 return result;
}
function installSettings(m,data,live){
 const nameKey=m.items?'configName':'alias';
 if(data.name)m[nameKey]=data.name;else delete m[nameKey];
 if(m.items){m.items.forEach((c,i)=>installSettings(c,data.parts[i],live));return}
 if(m.type==='envelope'){m.music={...data.content,parameters:{...data.params}};return}
 if(isMixer(m)){m.strips=mixStrips(m,data.strips||{});if(live)sound.update(m.id,'strips')}
 const prev={...m.p};Object.assign(m.p,data.params);
 if(m.type==='miniKeys')releaseKeyboard(m);
 if(m.type==='sampler')return; // A selection always describes its own take.
 if(m.type==='tapeDeck'){
  const c=mediaClocks.get(m);c?.finish();
  m.music={...data.content,position:m.music.position};c?.restore();
 }else if(m.music)m.music=structuredClone(data.content);
 if(!live)return;
 for(const k of Object.keys(m.p))if(m.p[k]!==prev[k])sound.update(m.id,k,m.p[k]);
 if(m.type==='soundModule')for(const k of ['bank','program'])sound.update(m.id,k,m.music[k]);
}
// Only sequence banks change the address space of stored gestures here.
function settingsTargets(m,data){
 if(m.items)return m.items.flatMap((c,i)=>settingsTargets(c,data.parts[i]));
 return m.music?.loops?[{...m,music:data.content}]:[];
}
function applySettings(m,data){
 if(lockedInstrument(m))return;
 const checked=checkedSettings(m,data);
 if(!confirmActionLoss(actionLoss(settingsTargets(m,checked))))return;
 installSettings(m,checked,true);
 alignMounts(state);sound.sync();refresh();save();
}
function presetButtons(m){
 if(!supportsSettings(m))return '';
 if(lockedInstrument(m))return '<hr><p>'+tr('proReadOnlyTape')+'</p><button class="option" data-view-pro="tapePro">'+tr('proView')+'</button>';
 return '<hr><button class="option" data-config="save">'+tr('saveSettings')+'</button>'+
 '<button class="option" data-config="load">'+tr('loadSettings')+'</button>';
}
function configActions(m){
 if(lockedInstrument(m))return;
 modal.querySelectorAll('[data-default]').forEach(b=>b.onclick=()=>{
  modal.close();
  if(b.dataset.default==='set'){m.defaultConfig=getSettings(m);save()}
  else applySettings(m,m.defaultConfig);
 });
 modal.querySelectorAll('[data-config]').forEach(b=>b.onclick=()=>{
  if(!canKeep())return;
  if(b.dataset.config==='save'){
   const data=getSettings(m);
   const form=musicForm(tr('saveSettings'),'<label class="pmWide">'+tr('presetTitle')+'<input name="name" required maxlength="'+(m.items?80:60)+'"  value="'+escapeName(data.name||displayName(m))+'"></label>',f=>{
    const title=f.get('name').trim();if(!title)return false;
    data.name=title;sessionStore.addRecord(title,sessionStore.storedSettings(data));
    m[m.items?'configName':'alias']=title;refresh();save();
   });
   form.querySelector('.primary').textContent=tr('saveSettings');
   form.querySelector('input').select();return;
  }
  const rows=sessionStore.settings().filter(r=>r.patch.settings.model===settingsKey(m));
  dialog(tr('loadSettings'),rows.map((r,i)=>'<button class="option" data-preset-row="'+i+'">'+escapeName(r.title)+'</button>').join('')||'<p>'+tr('noSettings')+'</p>');
  modal.querySelectorAll('[data-preset-row]').forEach(btn=>btn.onclick=()=>{
   try{applySettings(m,rows[btn.dataset.presetRow].patch.settings);modal.close()}
   catch{notice(tr('badSave'))}
  });
 });
}
function factorySettings(m){
 if(m.items)return m.defaultConfig;
 const fresh=factory.purchase(m.id,m.type,m.n,portCount(m));
 if(isPercussion(m))setLanes(fresh,m.lanes);
 return getSettings(fresh);
}
function resetForStorage(m,settings=factorySettings(m)){
 ejectMedia(m);
 for(const child of definitions([m]))if(child.type==='sampler')child.music={start:0,end:0};
 removeLinks(m.id);m.active=false;
 installSettings(m,checkedSettings(m,settings),false);
 for(const child of definitions([m])){delete child.mode;delete child.paused}
}
function rackDefaults(m){
 if(!m.items||lockedInstrument(m))return '';
 return '<button class="option" data-default="set">'+tr('setDefault')+'</button><button class="option" data-default="restore">'+tr('restoreDefault')+'</button>';
}
const cabinetWarning={
 key(){return 'pm.cabinetWarning.'+(sessionStore.user()?.id||'guest')},
 get hidden(){try{return localStorage.getItem(this.key())==='off'}catch{return false}},
 set hidden(v){try{if(v)localStorage.setItem(this.key(),'off');else localStorage.removeItem(this.key())}catch{}}
};
function storeInCabinet(items,everything=false){
 items=items.filter(m=>m.type!=='out');
 if(!items.length)return;
 const locked=items.some(lockedInstrument);
 const defaults=studioAccess.enabled()&&state.automation?items.map(factorySettings):null;
 const lost=defaults?actionLoss(items.flatMap((m,i)=>settingsTargets(m,defaults[i]))):0;
 const warning=(locked?'<p>'+tr('proStoreWarning')+'</p>':'')+(lost?'<p>'+tr('proActionLoss',lost)+'</p>':'');
 function commit(){
  items.forEach((item,i)=>resetForStorage(item,defaults?.[i]));
  clearSelection();sound.sync();save();refresh();
 }
 if(everything||warning){
  const title=tr(everything?'storeAll':'put');
  dialog(title,'<p>'+tr(everything?'storeAllTip':'resetWarning')+'</p>'+warning+(warning?backupButton():'')+
   '<div class="actions"><button class="secondary" data-close>'+tr('cancel')+'</button><button class="primary" id="storeParts">'+title+'</button></div>');
  $('#storeParts').onclick=()=>{modal.close();if(everything)endKeyboardAudio();commit()};
  return;
 }
 if(cabinetWarning.hidden)return commit();
 dialog(tr('put'),'<p>'+tr('resetWarning')+'</p><label class="checkRow"><input id="skipWarning" type="checkbox"> '+tr('skipWarning')+'</label>'+
 '<div class="actions"><button class="secondary" data-close>'+tr('cancel')+'</button><button id="storeParts" class="primary">'+tr('put')+'</button></div>');
 $('#storeParts').onclick=()=>{cabinetWarning.hidden=$('#skipWarning').checked;modal.close();commit()};
}

// A full transfer replaces the bank. Selective transfers work on the two
// current loops, never creating steps, loops or channels implicitly.
let settingsClipboard=null;
function noteFields(){
 return [['note.value',tr('notes')],['note.isPause',tr('restSteps')],['note.velocity',tr('velocity')],['note.length',tr('duration')],['note.ratchet',tr('ratchet')],['note.gate',tr('noteGate')],['note.locked',tr('stepLocks')]];
}
function copyNoteField(a,b,field){
 b.notes.forEach((note,i)=>{if(a.notes[i])note[field]=a.notes[i][field]});
}
function settingFields(m,data){
 const fields=[['name',tr('presetTitle')]];
 if(m.items)return fields.concat(m.items.map((c,i)=>['part.'+i,displayName(c)]));
 if(isMixer(m))fields.push(['strips',m.type==='mixPro'?'Channels and returns':'Mute / Solo']);
 for(const k in data.params)fields.push(['param.'+k,isMixer(m)?k.toUpperCase():parameterName(k)]);
 if(isEnv(m))fields.push(['content.curve',tr('curve')]);
 else if(m.type==='seq'||m.type==='drums'){
  fields.push(['loop.division',tr('stepDivision')]);
  if(m.type==='seq')fields.push(...noteFields());
  else fields.push(['drum.on',tr('hitPattern')],['drum.velocity',tr('velocity')],['drum.chance',tr('chanceStep')],['drum.locked',tr('stepLocks')]);
 }else if(m.type==='generator')fields.push(['recipe',tr('recipe')],['content.locks',tr('stepLocks')],['content.output',tr('lastDraw')],['content.count',tr('steps')],['content.auto',tr('everyCycle')],['content.variation',tr('variationAmount')]);
 else if(selectorSignals.get(m.type)==='notes')fields.push(['content.transferHeld',tr('transferHeld')]);
 else if(m.music&&!selectorSignals.has(m.type))fields.push(['music',tr('musicalData')]);
 return fields;
}
function mergeSettings(m,source,keys){
 const dest=getSettings(m);
 for(const key of keys){
  const [kind,field]=key.split('.');
  if(kind==='strips')dest.strips=source.strips;
  if(kind==='name')dest.name=source.name;
  if(kind==='part')dest.parts[field]=source.parts[field];
  if(kind==='param')dest.params[field]=source.params[field];
  if(kind==='music')dest.content=source.content;
  if(kind==='content')dest.content[field]=source.content[field];
  if(kind==='recipe'){
   dest.content.recipe=source.content.recipe;
   dest.content.presetName=source.content.presetName;
  }
  if(['loop','note','drum'].includes(kind)){
   const a=source.content.loops[source.content.selected],b=dest.content.loops[dest.content.selected];
   const copy=(from,to)=>to.forEach((v,i)=>{if(from[i])v[field]=from[i][field]});
   if(kind==='loop')b[field]=a[field];
   if(kind==='note')copyNoteField(a,b,field);
   if(kind==='drum')for(const row of b.rows){
    const from=a.rows.find(r=>r.channel===row.channel);
    if(from)copy(from.hits,row.hits);
   }
  }
 }
 return dest;
}
function settingsActions(m){
 if(!supportsSettings(m)||lockedInstrument(m))return [];
 const clip=settingsClipboard,disabled=clip?.data.model!==settingsKey(m);
 function copy(keys=null){settingsClipboard={data:getSettings(m),keys};notice(tr('copiedSettings'),1200)}
 function paste(keys=clip.keys){
  try{applySettings(m,keys?mergeSettings(m,clip.data,keys):clip.data)}
  catch{notice(tr('badSave'))}
 }
 function chooseFields(writing){
  const fields=settingFields(m,getSettings(m)).filter(([k])=>!writing||!clip.keys||clip.keys.includes(k));
  const title=tr(writing?'pasteSpecial':'copySpecial');
  const body=fields.map(([id,label])=>'<label class="checkRow"><input type="checkbox" name="keys" value="'+id+'" checked> '+escapeName(label)+'</label>').join('');
  const form=musicForm(title,(m.music?.loops?'<small class="pmWide">'+tr('matchingSteps')+'</small>':'')+body,data=>{
   const keys=data.getAll('keys');if(!keys.length)return false;
   if(writing)paste(keys);else copy(keys);
  });
  form.querySelector('.primary').textContent=tr(writing?'pasteSettings':'copySettings');
  form.onchange=()=>form.querySelector('.primary').disabled=!form.querySelector(':checked');
 }
 return [
  {icon:'Copy',label:tr('copySettings'),run:()=>copy()},
  {icon:'Clipboard',label:tr('pasteSettings'),run:()=>paste(),disabled},
  {icon:'CopyOptions',label:tr('copySpecial'),run:()=>chooseFields(false)},
  {icon:'PasteOptions',label:tr('pasteSpecial'),run:()=>chooseFields(true),disabled}
 ];
}
