'use strict';
// Each trigger input owns a voice and an independent mix.
const directKeys=[35,38,42,46,41,39,51,49];
module('drumKit','phrases','Drum',{}, {group:'beat',tone:'orange',ports:{send:[100,50]}});
const emptyKit=()=>({mapping:Array(8).fill(null),voices:{}});
function decodeKit(value){
 if(!Array.isArray(value.mapping)||value.mapping.length!==8||!value.voices||typeof value.voices!=='object')throw Error('kit');
 const kit=emptyKit();
 kit.mapping=value.mapping.map(k=>k===null?null:readInt(k,0,127));
 for(const [code,v] of Object.entries(value.voices)){
  if(String(readInt(+code,0,127))!==code)throw Error('voice');
  kit.voices[code]={volume:readInt(v.volume,0,100),pan:readInt(v.pan,-100,100),mute:!!v.mute,solo:!!v.solo};
 }
 return kit;
}
const defaultKitMix=()=>({volume:100,pan:0,mute:false,solo:false});
const kitKey=(kit,channel,key)=>kit.music.mapping[channel-1]??key;
function buildKit({n,item,ctx,gain,project}){
 const ringing=new Map();
 // Bind to the internal bus before the registry adds the mute switch.
 const bus=n.out=gain(.65);
 const channels=new Map();
 function voicePath(channel,pan){
  const id=channel+'/'+pan;
  if(!channels.has(id)){
   const level=gain(),balance=ctx.createStereoPanner();
   level.connect(balance).connect(bus);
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
   const slider=(k,min)=>`<div class="pmWide mixSlider"><div class="fieldTitle"><label for="field-${k}">${tr(k)}</label>${termHelp(k)}</div><output>${v[k]}%</output>
    <input type="range" id="field-${k}" name="${k}" min="${min}" max="100" value="${v[k]}"></div>`;
   liveForm(kitName(key),slider('volume',0)+slider('pan',-100),(form,target)=>{
    target.parentElement.querySelector('output').textContent=target.value+'%';
    m.music.voices[channel]={...v,volume:+form.get('volume'),pan:+form.get('pan')};momentsPanel.take(m,target.name+'.'+channel);commit();
   });
  }
 }
}
musicTypes.set('drumKit',{signal:'audio',create:emptyKit,read:decodeKit,face:kitFace,click:changeKit,ports:drumPorts,size:m=>[312,drumHeight(m)],build:buildKit});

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
