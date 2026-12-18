'use strict';
// A drum bus carries events, never an audio sum. Each receiver owns its sound.
module('drumKit','phrases',16,'Drum',{}, {tone:'orange',ports:{kitIn:[0,50],send:[100,50]}});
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
function buildKit({n,item,ctx,gain}){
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
  voice.buffer=drumBuffer(ctx,key);voice.connect(amp).connect(path.level);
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
 for(const m of visibleItems())if(m.type==='drumKit'&&kitDisplay.get(m)!==kitPhrase(m))redrawMusic(m);
}
function kitRows(m){
 const rows=kitPhrase(m)?.rows||[];
 return m.music.mapping.map((_,i)=>{
  const row=rows.find(r=>r.channel===i+1);
  return {channel:i+1,key:kitKey(m,i+1,row?.key??null),row};
 });
}
function kitFace(m){
 kitDisplay.set(m,kitPhrase(m));
 return '<div class="pmFace pmKit"><div class="pmBusLabel">KIT IN <span>→ '+tr('send')+'</span></div>'+
  kitRows(m).map(({channel,key,row})=>{
   const voice=m.music.voices[key],name=key===null?'—':kitName(key);
   const desc=escapeName((row?.label||tr('channel')+' '+channel)+' · '+name);
   return '<div class="pmVoice"><span class="pmCh">'+channel+'</span>'+
    editButton('assign',escapeName(name),desc,'data-ch="'+channel+'"')+
    editButton('voiceMix',key===null?'—':(voice?.volume??100)+'%',tr('volume')+' · '+tr('pan'),'data-ch="'+channel+'" '+(key===null?'disabled':''))+
    editButton('muteVoice','M',tr('mute')+' · '+name,'data-ch="'+channel+'" aria-pressed="'+!!voice?.mute+'" '+(key===null?'disabled':''))+'</div>';
  }).join('')+'</div>';
}
function changeKit(m,d){
 const channel=+d.ch;
 const {key}=kitRows(m)[channel-1];
 function commit(){
  sound.update(m.id,'mix');sound.graph?.refreshRoutes();save();redrawMusic(m);
 }
 if(d.music==='assign'){
  const opts=[['',tr('followDrum')],...kitNames.map((name,i)=>[i+27,(i+27)+' · '+name])];
  const mapping=m.music.mapping[channel-1];
  if(mapping!==null&&!kitNames[mapping-27])opts.push([mapping,kitName(mapping)]);
  musicForm(tr('channel')+' '+channel,selectField('key','voice',mapping??'',opts),form=>{
   m.music.mapping[channel-1]=form.get('key')===''?null:+form.get('key');commit();
  });
 }else if(key!==null){
  const v=m.music.voices[key]||defaultKitMix();
  if(d.music==='muteVoice'){
   m.music.voices[key]={...v,mute:!v.mute};commit();
  }else if(d.music==='voiceMix'){
   musicForm(kitName(key),numberField('volume','volume',v.volume,0,100)+numberField('pan','pan',v.pan,-100,100),form=>{
    m.music.voices[key]={...v,volume:+form.get('volume'),pan:+form.get('pan')};commit();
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
   const kit=make(project.next++,'drumKit',drum.n,drum.x+770,drum.y,drum.cx+540,drum.cy);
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
