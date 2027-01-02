'use strict';
// Each trigger input owns a voice and an independent mix.
const directKeys=[35,38,42,46,41,39,51,49];
module('drumKitPro','phrases','Drum',{}, {group:'beat',tone:'orange',ports:{send:[100,50]}});
module('drumKit','phrases','Drum',{}, {group:'beat',tone:'orange',ports:{send:[100,50]}});
const emptyKit=()=>({mapping:Array(8).fill(null),voices:{}});
function decodeKit(value){
 if(!Array.isArray(value.mapping)||value.mapping.length!==8||!value.voices||typeof value.voices!=='object')throw Error('kit');
 const kit=emptyKit();
 kit.mapping=value.mapping.map(k=>k===null?null:readInt(k,0,127));
 for(const [code,v] of Object.entries(value.voices)){
  if(String(readInt(+code,0,127))!==code)throw Error('voice');
  kit.voices[code]={volume:readInt(v.volume,0,100),pan:readInt(v.pan,-100,100),mute:!!v.mute,solo:!!v.solo};
  for(const [k,[min,max]] of Object.entries(kitRanges))if(v[k]!=null)kit.voices[code][k]=readInt(v[k],min,max);
 }
 return kit;
}
const defaultKitMix=()=>({volume:100,pan:0,mute:false,solo:false});
const kitKey=(kit,channel,key)=>kit.music.mapping[channel-1]??key;
const kitRanges={drumPitch:[-24,24,0,' st'],drumDecay:[10,200,100,'%'],drumAttack:[0,80,0,' ms'],drumTone:[0,100,100,'%'],drumNoise:[0,100,0,'%'],drumSnap:[0,100,0,'%'],layerMix:[0,100,0,'%'],layerKey:[27,87,39,'']};
function kitParams(m){return Object.keys(kitRanges).slice(0,m.type==='drumKitPro'?undefined:2)}
// Shape a voice once per setting change. Never alter the shared synthesis cache.
function shapeDrum(ctx,buffer,v,pro){
 const decay=(v.drumDecay??100)/100,layer=pro&&v.layerMix?drumBuffer(ctx,v.layerKey??39):null;
 if(decay===1&&!layer&&!(pro&&(v.drumAttack||v.drumNoise||v.drumSnap||v.drumTone<100)))return buffer;
 const rate=buffer.sampleRate,out=ctx.createBuffer(1,Math.max(buffer.length,Math.ceil((layer?.duration||0)*rate)),rate);
 const src=buffer.getChannelData(0),b=layer?.getChannelData(0),dest=out.getChannelData(0);
 const mix=layer?v.layerMix/100:0,rand=randomSource(342);
 const alpha=pro&&v.drumTone<100?1-Math.exp(-2*Math.PI*100*180**(v.drumTone/100)/rate):1;
 let z=0;
 for(let i=0;i<dest.length;i++){
  const t=i/rate,env=Math.exp(-7*i/dest.length);
  let sample=(src[i]||0)*(1-mix)+(b?.[Math.floor(t*ctx.sampleRate)]||0)*mix;
  if(pro)sample+=rand()*((v.drumNoise||0)*env+(v.drumSnap||0)*Math.exp(-180*t))*.008;
  if(pro&&v.drumAttack)sample*=Math.min(1,t*1000/v.drumAttack);
  sample*=Math.min(4,env**(1/decay-1));
  z+=alpha*(sample-z);dest[i]=z;
 }
 return out;
}
function buildKit({n,item,ctx,gain,project}){
 const shaped=new Map();
 n.outputs=Object.fromEntries(Array.from({length:8},(_,i)=>['send'+(i+1),gain()]));
 const ringing=new Map();
 // Bind to the internal bus before the registry adds the mute switch.
 const bus=n.out=gain(.65);
 const channels=new Map();
 function voicePath(channel,pan){
  const id=channel+'/'+pan;
  if(!channels.has(id)){
   const level=gain(),balance=ctx.createStereoPanner();
   level.connect(balance).connect(bus);balance.connect(n.outputs["send"+channel]);
   channels.set(id,{channel,pan,level,balance});
   update(channels.get(id),true);
  }
  return channels.get(id);
 }
 function update({channel,pan,level,balance},initial=false){
  const v=item.music.voices[channel]||defaultKitMix();
  const set=(p,x)=>{if(initial)p.value=x;else p.setTargetAtTime(x,ctx.currentTime,.004)};
  set(level.gain,v.mute||(!v.solo&&Object.values(item.music.voices).some(x=>x.solo))?0:v.volume/100);
  set(balance.pan,Math.max(-1,Math.min(1,(v.pan+pan)/100)));
 }
 n.custom.mix=()=>{for(const path of channels.values())update(path)};
 n.strike=(event,key)=>{
  const path=voicePath(event.drum.channel,event.drum.pan);
  const amp=gain(event.velocity/127);
  const slot=event.drum.channel-1,clip=mediaSlot(item,slot,project);
  if(clip)ringing.get(slot)?.stop(event.time);
  const buffer=clip?clipBuffer(ctx,clip):drumBuffer(ctx,key);
  const v=item.music.voices[slot+1]||defaultKitMix(),signature=JSON.stringify(v);
  let cached=shaped.get(slot);
  if(!cached||cached.source!==buffer||cached.signature!==signature){
   cached={source:buffer,signature,buffer:shapeDrum(ctx,buffer,v,item.type==='drumKitPro')};
   shaped.set(slot,cached);
  }
  const source=ctx.createBufferSource();
  source.buffer=cached.buffer;source.detune.value=(v.drumPitch||0)*100;
  if(clip)ringing.set(slot,source);
  source.connect(amp).connect(path.level);
  source.onended=()=>{source.disconnect();amp.disconnect()};
  source.start(event.time);
  return ()=>{source.stop();source.disconnect()};
 };
}

function kitRows(m){
 return Array.from({length:m.lanes},(_,i)=>({channel:i+1,key:kitKey(m,i+1,directKeys[i])}));
}
function kitFace(m){
 return '<div class="pmFace pmKit"><div class="pmBusLabel"><span></span><b>OUT</b></div>'+
  kitRows(m).map(({channel,key})=>{
   const v=m.music.voices[channel]||defaultKitMix(),name=kitName(key);
   const button=(cmd,text,active)=>editButton(cmd,text,escapeName(channel+' · '+name+' · '+text),'data-ch="'+channel+'"'+(active===undefined?'':' aria-pressed="'+!!active+'"'));
   return '<div class="pmVoice"><span class="pmCh">'+channel+'</span>'+
    clipSocket(m,channel-1,button('assign',escapeName(name)))+button('voiceMix',v.volume+'%')+
    button('muteVoice','M',v.mute)+button('soloVoice','S',v.solo)+'</div>';
  }).join('')+'<div class="pmLine">'+editButton('kitPreset',tr('kit'),tr('kit'))+
  (m.lanes<8?btn('addRow','Plus','addRow'):'')+'</div></div>';
}
// Preview the dry voice only while stopped. Never emit a trigger or start the clock.
let auditionId=0,stopVoice=null;
function endAudition(){
 auditionId++;
 stopVoice?.();
 stopVoice=null;
}
async function auditionKit(m,key,channel){
 endAudition();
 if(!window.workshop||sound.suspended||key===null||sound.graph||m.mode==='mute')return;
 const mix=m.music.voices[channel]||defaultKitMix(),id=auditionId;
 if(mix.mute||!mix.volume)return;
 try{
  const ctx=sound.ctx ||= new (window.AudioContext||window.webkitAudioContext)();
  await ctx.resume();
  if(sound.graph||id!==auditionId)return;
  const source=ctx.createBufferSource(),amp=ctx.createGain(),pan=ctx.createStereoPanner();
  source.buffer=shapeDrum(ctx,drumBuffer(ctx,key),mix,m.type==='drumKitPro');
  source.detune.value=(mix.drumPitch||0)*100;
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
 if(d.music==='addRow')return expandDrum(m);
 if(d.music==='kitPreset'){
  dialog(tr('kit'),drumPresets.slice(0,3).map(([name],i)=>'<button class="option" data-kit-voice="'+i+'">'+name+'</button>').join(''));
  for(const b of all('[data-kit-voice]'))b.onclick=()=>{
   const preset=drumPresets[+b.dataset.kitVoice][1];
   m.music.mapping=directKeys.map((key,i)=>preset[i]??key);
   modal.close();sound.graph?.refreshRoutes();refresh();save();
  };
  return;
 }
 const channel=+d.ch;
 const {key}=kitRows(m)[channel-1];
 function commit(){
  if(d.music==='assign'&&sound.graph)sound.graph.refreshRoutes();
  else sound.update(m.id,'mix');
  save();redrawMusic(m);refreshDrumNames(m);
 }
 if(d.music==='assign'){
  const opts=kitNames.map((name,i)=>[i+27,(i+27)+' · '+name]);
  const mapping=key;
  if(mapping!==null&&!kitNames[mapping-27])opts.push([mapping,kitName(mapping)]);
  const choices=opts.map(([id,label])=>`<label><input type="radio" name="key" value="${id}" ${id===(mapping??'')?'checked':''}><span>${escapeName(label)}</span></label>`).join('');
  const form=liveForm(tr('channel')+' '+channel+' · '+tr('voice'),
   '<div class="pmWide voiceChoices">'+choices+'</div>',f=>{
    m.music.mapping[channel-1]=f.get('key')===''?null:+f.get('key');
    momentsPanel.take(m,'mapping.'+(channel-1));commit();
    if(!sound.graph)auditionKit(m,kitRows(m)[channel-1].key,channel);
   });
  const selected=form.querySelector(':checked');
  selected.focus({preventScroll:true});
  selected.scrollIntoView({block:'nearest'});
 }else if(key!==null){
  const v=m.music.voices[channel]||defaultKitMix();
  if(d.music==='muteVoice'||d.music==='soloVoice'){
   const k=d.music==='muteVoice'?'mute':'solo';musicalControl(m,k+'.'+channel,!v[k]);
  }else if(d.music==='voiceMix'){
   const slider=k=>{
    if(k==='layerKey')return selectField(k,k,v[k]??39,kitNames.map((name,i)=>[i+27,name]));
    const [min,max,init,unit]=kitRanges[k]||[k==='volume'?0:-100,100,0,'%'];
    const value=v[k]??init;
    return `<div class="pmWide mixSlider"><div class="fieldTitle"><label for="field-${k}">${tr(k)}</label></div><output>${value}${unit}</output>
    <input type="range" id="field-${k}" name="${k}" min="${min}" max="${max}" value="${value}"></div>`;
   };
   liveForm(kitName(key),['volume','pan',...kitParams(m)].map(slider).join(''),(form,target)=>{
    const label=target.parentElement.querySelector('output');
    if(label)label.textContent=target.value+(kitRanges[target.name]?.[3]??'%');
    musicalControl(m,target.name+'.'+channel,+target.value);
   });
  }
 }
}
for(const type of ['drumKit','drumKitPro'])musicTypes.set(type,{signal:'audio',create:emptyKit,read:decodeKit,face:kitFace,click:changeKit,ports:drumPorts,size:m=>[312,drumHeight(m)],build:buildKit});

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

// The bus exists only in older files. Translate it before validating the graph.
function upgradeKitLinks(raw){
 if(!definitions(raw.items).some(m=>isPercussion(m)&&!m.lanes)&&!raw.links.some(l=>l.port==='kitIn')&&!raw.items.some(m=>m.type==='rack'))return raw;
 const project=structuredClone(raw);
 function visit(part){
  for(const m of part.items)if(m.type==='rack')visit(m);
  const old=part.links.filter(l=>l.port==='kitIn');
  part.links=part.links.filter(l=>l.port!=='kitIn');
  const get=id=>part.items.find(m=>m.id===id);
  for(const m of part.items){
   if(m.type==='drums'&&!m.lanes){
    const used=part.links.filter(l=>l.from===m.id&&l.source?.startsWith('trig')).map(l=>+l.source.slice(4)+1);
    m.lanes=Math.max(patternCapacity(m),...used);
   }
   if(m.type==='drumKit'&&!m.lanes){
    m.lanes=8;
    const source=old.find(l=>l.to===m.id),seq=source&&get(source.from);
    const voices=m.music.voices;
    m.music.voices={};
    for(let i=0;i<8;i++){
     const row=seq?.music?.loops[seq.music.selected]?.rows?.find(r=>r.channel===i+1);
     const key=m.music.mapping[i]??row?.midiKey??row?.key??directKeys[i];
     m.music.mapping[i]=key;
     if(voices[key])m.music.voices[i+1]=structuredClone(voices[key]);
    }
   }
  }
  const seen=new Set();
  for(const bus of old){
   const drum=get(bus.from),kit=get(bus.to);
   if(seen.has(bus.to)||!drum||!kit)throw Error('Invalid drum kit');
   seen.add(bus.to);
   const count=triggerOwner(drum).lanes;
   const targets=part.links.filter(l=>l.to===kit.id&&l.port.startsWith('hit'));
   if(bus.dock&&kit.type==='drumKit'&&!targets.length&&!project.fragments?.some(f=>f.owner===kit.id&&f.slot>=count))kit.lanes=count;
   for(let i=0;i<count;i++){
    if(targets.some(l=>l.port==='hit'+i))continue;
    const l={id:i?project.next++:bus.id,from:bus.from,to:bus.to,source:'trig'+i,port:'hit'+i};
    if(bus.original)l.original=true;
    if(bus.dock&&kit.lanes===count&&!targets.length)l.dock=true;
    part.links.push(l);
   }
  }
 }
 visit(project);return project;
}

module('drumMapper','phrases','ListMusic',{}, {group:'beat',tone:'green',mute:true,sockets:{notes:{accepts:['notes']}},ports:{notes:[0,50]}});
musicTypes.set('drumMapper',{
 signal:'trigger',create:()=>({keys:[36,38,42,46,41,39,51,49]}),
 read:d=>{
  if(d.keys.length!==8)throw Error('Mapper keys');
  return {keys:d.keys.map(v=>readInt(v,0,127))};
 },
 ports:drumPorts,size:m=>[312,drumHeight(m)],
 face(m){
  const joint=kitJoint(m),kit=joint&&byId(joint.to);
  return '<div class="pmFace pmKit"><div class="pmBusLabel">NOTE → TRIG</div>'+
   m.music.keys.slice(0,m.lanes).map((key,i)=>'<div class="pmVoice mapRow"><b>'+(i+1)+'</b>'+
    editButton('mapNote',pitchName(key),tr('notes'),'data-index="'+i+'"')+
    '<span>'+(kit?escapeName(mediaSlot(kit,i)?.name||kitName(kitKey(kit,i+1,directKeys[i]))):'TRIG '+(i+1))+'</span></div>').join('')+
   '<div class="pmLine">'+(m.lanes<8?btn('addRow','Plus','addRow'):'')+'</div></div>';
 },
 click(m,d){
  if(d.music==='addRow')return expandDrum(m);
  const i=+d.index;
  liveForm(tr('channel')+' '+(i+1),selectField('key','notes',m.music.keys[i],Array.from({length:128},(_,n)=>[n,pitchName(n)])),f=>{
   m.music.keys[i]=+f.get('key');redrawMusic(m);save();
  });
 }
});
