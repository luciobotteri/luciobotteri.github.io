'use strict';
// A drum bus carries events, never an audio sum. Each receiver owns its sound.
const directKeys=[35,38,42,46,41,39,51,49];
const kitSockets=Object.fromEntries(directKeys.map((_,i)=>['hit'+i,[0,(96+37.8*i)*100/392]]));
module('drumKit','phrases','Drum',{}, {group:'beat',tone:'orange',ports:{kitIn:[0,16],...kitSockets,send:[100,50]}});
const emptyKit=()=>({mapping:Array(8).fill(null),voices:{}});
function decodeKit(value){
 if(!Array.isArray(value.mapping)||value.mapping.length!==8||!value.voices||typeof value.voices!=='object')throw Error('kit');
 const kit=emptyKit();
 kit.mapping=value.mapping.map(k=>k===null?null:readInt(k,0,127));
 for(const [code,v] of Object.entries(value.voices)){
  if(String(readInt(+code,0,127))!==code)throw Error('voice');
  kit.voices[code]={volume:readInt(v.volume,0,100),pan:readInt(v.pan,-100,100),mute:!!v.mute};
 }
 return kit;
}
const defaultKitMix=()=>({volume:100,pan:0,mute:false});
const kitKey=(kit,channel,key)=>kit.music.mapping[channel-1]??key;
function buildKit({n,item,ctx,gain,project}){
 const ringing=new Map();
 // Bind to the internal bus before the registry adds the mute switch.
 const bus=n.out=gain(.65);
 const channels=new Map();
 function voicePath(key,pan){
  const id=key+'/'+pan;
  if(!channels.has(id)){
   const level=gain(),balance=ctx.createStereoPanner();
   level.connect(balance).connect(bus);
   channels.set(id,{key,pan,level,balance});
   update(channels.get(id),true);
  }
  return channels.get(id);
 }
 function update({key,pan,level,balance},initial=false){
  const v=item.music.voices[key]||defaultKitMix();
  const set=(p,x)=>{if(initial)p.value=x;else p.setTargetAtTime(x,ctx.currentTime,.004)};
  set(level.gain,v.mute?0:v.volume/100);
  set(balance.pan,Math.max(-1,Math.min(1,(v.pan+pan)/100)));
 }
 n.custom.mix=()=>{for(const path of channels.values())update(path)};
 n.strike=(event,key)=>{
  const path=voicePath(key,event.drum.pan);
  const voice=ctx.createBufferSource(),amp=gain(event.velocity/127);
  const slot=event.drum.channel-1,clip=mediaSlot(item,slot,project);
  if(clip){
   ringing.get(slot)?.stop(event.time);ringing.set(slot,voice);
   voice.buffer=clipBuffer(ctx,clip);
  }else voice.buffer=drumBuffer(ctx,key);
  voice.connect(amp).connect(path.level);
  voice.onended=()=>{voice.disconnect();amp.disconnect()};
  voice.start(event.time);
  return ()=>{voice.stop();voice.disconnect()};
 };
}
function kitSource(part,kit){
 const wire=part.links.find(l=>l.to===kit.id&&l.port==='kitIn');
 if(wire)return endLeaf(part.items.find(m=>m.id===wire.from));
 // A kit at the front of a rack can be driven from the outer desk.
 for(const parent of [state,...definitions(active()).filter(x=>x.type==='rack')]){
  const incoming=parent.links.find(l=>l.port==='kitIn'&&startLeaf(parent.items.find(x=>x.id===l.to))===kit);
  if(incoming)return endLeaf(parent.items.find(x=>x.id===incoming.from));
 }
}
function directMask(m){
 let mask=0;
 for(const part of [state,...definitions(active()).filter(x=>x.type==='rack')]){
  for(const l of part.links)if(l.port.startsWith('hit')&&startLeaf(part.items.find(x=>x.id===l.to))===m)mask|=1<<Number(l.port.slice(3));
 }
 return mask;
}
const kitMasks=new WeakMap();
const kitDisplay=new WeakMap();
function kitPhrase(m){
 const source=kitSource(patch(),m);
 if(source?.type!=='drums')return;
 const view=sound.graph?.clock.views.get(source.id);
 if(source.music.chain&&view)return source.music.loops[view.index]||bankLoop(source);
 return bankLoop(source);
}
function refreshKitViews(){
 if($('#desk').hidden)return;
 for(const m of visibleItems())if(m.type==='drumKit'&&(kitDisplay.get(m)!==kitPhrase(m)||kitMasks.get(m)!==directMask(m)))redrawMusic(m);
}
function kitRows(m){
 const rows=kitPhrase(m)?.rows||[],mask=directMask(m);
 return m.music.mapping.map((_,i)=>{
  const row=rows.find(r=>r.channel===i+1);
  return {channel:i+1,direct:!!(mask&(1<<i)),key:kitKey(m,i+1,row?.key??(mask&(1<<i)||mediaSlot(m,i)?directKeys[i]:null)),row};
 });
}
function kitFace(m){
 kitDisplay.set(m,kitPhrase(m));kitMasks.set(m,directMask(m));
 return '<div class="pmFace pmKit"><div class="pmBusLabel">KIT IN <span>→ '+tr('send')+'</span></div>'+
  kitRows(m).map(({channel,key,row,direct})=>{
   const voice=m.music.voices[key],name=key===null?'—':kitName(key);
   const desc=escapeName((row?.label||tr('channel')+' '+channel)+' · '+name);
   return '<div class="pmVoice"><span class="pmCh" style="color:'+(direct?'var(--tone)':'')+'">'+(direct?'↯':'')+channel+'</span>'+
    clipSocket(m,channel-1,editButton('assign',escapeName(name),desc,'data-ch="'+channel+'"'))+
    editButton('voiceMix',key===null?'—':(voice?.volume??100)+'%',tr('volume')+' · '+tr('pan'),'data-ch="'+channel+'" '+(key===null?'disabled':''))+
    editButton('muteVoice','M',tr('mute')+' · '+name,'data-ch="'+channel+'" aria-pressed="'+!!voice?.mute+'" '+(key===null?'disabled':''))+'</div>';
  }).join('')+'</div>';
}
// Preview the dry voice only while stopped. Never emit a trigger or start the clock.
let auditionId=0,stopVoice=null;
function endAudition(){
 auditionId++;
 stopVoice?.();
 stopVoice=null;
}
async function auditionKit(m,key){
 endAudition();
 if(!window.workshop||sound.suspended||key===null||sound.graph||m.mode==='mute')return;
 const mix=m.music.voices[key]||defaultKitMix(),id=auditionId;
 if(mix.mute||!mix.volume)return;
 try{
  const ctx=sound.ctx ||= new (window.AudioContext||window.webkitAudioContext)();
  await ctx.resume();
  if(sound.graph||id!==auditionId)return;
  const source=ctx.createBufferSource(),amp=ctx.createGain(),pan=ctx.createStereoPanner();
  source.buffer=drumBuffer(ctx,key);
  amp.gain.value=.26*mix.volume/100;
  pan.pan.value=mix.pan/100;
  source.connect(amp).connect(pan).connect(ctx.destination);
  source.onended=()=>{
   source.disconnect();amp.disconnect();pan.disconnect();
   if(id===auditionId)stopVoice=null;
  };
  stopVoice=()=>{
   amp.gain.setTargetAtTime(0,ctx.currentTime,.003);
   source.stop(ctx.currentTime+.02);
  };
  source.start();
 }catch{notice(tr('noaudio'))}
}
function changeKit(m,d){
 const channel=+d.ch;
 const {key}=kitRows(m)[channel-1];
 function commit(){
  if(d.music==='assign'&&sound.graph)sound.graph.refreshRoutes();
  else sound.update(m.id,'mix');
  save();redrawMusic(m);
 }
 if(d.music==='assign'){
  const opts=[['',tr('followDrum')],...kitNames.map((name,i)=>[i+27,(i+27)+' · '+name])];
  const mapping=m.music.mapping[channel-1];
  if(mapping!==null&&!kitNames[mapping-27])opts.push([mapping,kitName(mapping)]);
  const choices=opts.map(([id,label])=>`<label><input type="radio" name="key" value="${id}" ${id===(mapping??'')?'checked':''}><span>${escapeName(label)}</span></label>`).join('');
  const form=liveForm(tr('channel')+' '+channel+' · '+tr('voice'),
   '<div class="pmWide voiceChoices">'+choices+'</div>',f=>{
    m.music.mapping[channel-1]=f.get('key')===''?null:+f.get('key');
    momentsPanel.take(m,'mapping.'+(channel-1));commit();
    if(!sound.graph)auditionKit(m,kitRows(m)[channel-1].key);
   });
  const selected=form.querySelector(':checked');
  selected.focus({preventScroll:true});
  selected.scrollIntoView({block:'nearest'});
 }else if(key!==null){
  const v=m.music.voices[key]||defaultKitMix();
  if(d.music==='muteVoice'){
   musicalControl(m,'mute.'+key,!v.mute);
  }else if(d.music==='voiceMix'){
   const slider=(k,min)=>`<div class="pmWide mixSlider"><div class="fieldTitle"><label for="field-${k}">${tr(k)}</label>${termHelp(k)}</div><output>${v[k]}%</output>
    <input type="range" id="field-${k}" name="${k}" min="${min}" max="100" value="${v[k]}"></div>`;
   liveForm(kitName(key),slider('volume',0)+slider('pan',-100),(form,target)=>{
    target.parentElement.querySelector('output').textContent=target.value+'%';
    m.music.voices[key]={...v,volume:+form.get('volume'),pan:+form.get('pan')};momentsPanel.take(m,target.name+'.'+key);commit();
   });
  }
 }
}
musicTypes.set('drumKit',{signal:'audio',create:emptyKit,read:decodeKit,face:kitFace,click:changeKit,size:()=>[260,392],build:buildKit});

// Attach a separate receiver only to v1 batteries. All IDs come from the bank.
// Incoming JSON is never mutated. Racks retain their outer audio endpoint.
function upgradeDrums(raw){
 const legacy=m=>m.type==='drums'&&m.music?.loops?.some(c=>c.grid===undefined);
 function visit(part,depth=0){
  if(depth>60||!Array.isArray(part.items)||!Array.isArray(part.links))throw Error('patch');
  for(const m of part.items){
   if(m.id>=raw.next)throw Error('id');
   if(m.type==='rack')visit(m,depth+1);
  }
  for(const l of part.links)if(l.id>=raw.next)throw Error('id');
 }
 visit(raw);
 if(!definitions(raw.items).some(legacy))return raw;
 const project=structuredClone(raw);
 function convert(part,inherited=[]){
  for(const drum of [...part.items]){
   const outgoing=part.links.filter(l=>l.from===drum.id);
   const external=outgoing.filter(l=>l.source?.startsWith('trig')).map(l=>+l.source.slice(4)+1);
   if(lastOf(part)===drum)external.push(...inherited);
   if(drum.type==='rack'){convert(drum,external);continue}
   if(!legacy(drum))continue;
   const kit=make(project.next++,'drumKit',drum.n,drum.x+770,drum.y,0,0);
   kit.active=drum.active;
   const bank=readBank(drum.music,'drums');
   for(const c of bank.loops)for(const row of c.rows){
    if(external.includes(row.channel))row.compat.silentKit=true;
   }
   drum.music=bank;
   part.items.splice(part.items.indexOf(drum)+1,0,kit);
   if(!drum.active)continue;
   for(const l of outgoing)if(!l.source||l.source==='send')l.from=kit.id;
   part.links.push({id:project.next++,from:drum.id,to:kit.id,port:'kitIn',original:true,dock:true});
  }
 }
 convert(project);
 if(!Number.isSafeInteger(project.next))throw Error('id');
 return project;
}
