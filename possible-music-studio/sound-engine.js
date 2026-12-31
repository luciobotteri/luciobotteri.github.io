'use strict';
// A SoundFont stays outside the session. A pool is scoped to an AudioContext
// and exact bank version. MIDI channel 10 is reserved for percussion.
const gmCartridges={
 'fluid-mono-2.312':{title:'Studio GM · FluidR3',file:'FluidR3Mono_GM.sf3',digest:'cfcd66d89e8386823400eca64934b14fbea7bf48ba1f00d21189af1262794ec2'},
 'generaluser-2.0.3':{title:'GeneralUser GS',file:'GeneralUser-GS.sf2',digest:'9575028c7a1f589f5770fccc8cff2734566af40cd26ed836944e9a5152688cfe'}
};
const bankPools=new WeakMap(),bankDownloads=new Map(),bankStatus=new WeakMap();
const bankBase=new URL('banks/',document.baseURI);
const embeddedBankFiles=globalThis.studioBankFiles;
const processorURL=embeddedBankFiles?'data:text/javascript;base64,'+embeddedBankFiles['processor.js']:new URL('processor.js?v=shift1',bankBase);
async function readBankFile(file){
 if(embeddedBankFiles)return Uint8Array.from(atob(embeddedBankFiles[file]),ch=>ch.charCodeAt(0)).buffer;
 const response=await fetch(new URL(file,bankBase),{signal:AbortSignal.timeout(60000)});
 if(!response.ok)throw Error('SoundFont '+response.status);
 return response.arrayBuffer();
}
function fetchSamples(id){
 if(!bankDownloads.has(id)){
  const {file,digest}=gmCartridges[id];
  const request=readBankFile(file).then(async data=>{
   const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',data));
   if(Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join('')!==digest)throw Error('SoundFont checksum');
   return data;
  }).catch(e=>{bankDownloads.delete(id);throw e});
  bankDownloads.set(id,request);
 }
 return bankDownloads.get(id);
}
function reportBank(item,status){
 bankStatus.set(item,status);
 const el=document.querySelector('#m'+item.id+' .bankState');
 if(el)el.innerHTML=bankMessage(item);
 const editor=document.querySelector('#cartridgeEditor');
 if(editor?.source===item)editor.querySelector('.bankState').innerHTML=bankMessage(item);
}
// Prime downloads while the musician wires the module on a stopped desk.
const bankRetries=new WeakMap();
function primeBank(item){
 const id=item.music.bank;
 reportBank(item,'bankLoading');
 const finish=status=>{
  if(item.music.bank===id&&!sound.graph&&!keyboardGraph)reportBank(item,status);
 };
 fetchSamples(id).then(()=>finish(''),()=>finish('bankError'));
}
function openPool(ctx){
 let pool=bankPools.get(ctx);
 if(!pool){
  const module=ctx.audioWorklet.addModule(processorURL).catch(e=>{bankPools.delete(ctx);throw e});
  pool={module,engines:[]};bankPools.set(ctx,pool);
 }
 return pool;
}
async function loadEngine(ctx,pool,engine){
 const [samples]=await Promise.all([fetchSamples(engine.id),pool.module]);
 const node=new AudioWorkletNode(ctx,'studio-bank',{numberOfInputs:0,numberOfOutputs:16,outputChannelCount:Array(16).fill(2)});
 try{
  await new Promise((ok,fail)=>{
   const timer=setTimeout(()=>fail(Error('SoundFont timeout')),30000);
   node.port.onmessage=({data})=>{clearTimeout(timer);data.ready?ok():fail(Error(data.error))};
   node.onprocessorerror=()=>{clearTimeout(timer);fail(Error('SoundFont processor'))};
   const bank=samples.slice(0);node.port.postMessage({bank},[bank]);
  });
  return node;
 }catch(e){node.disconnect();node.port.close();throw e}
}
async function takeVoice(ctx,id,input){
 const pool=openPool(ctx);
 let engine=pool.engines.find(e=>e.id===id&&e.free.length);
 if(!engine){
  engine={id,free:Array.from({length:16},(_,i)=>15-i).filter(i=>i!==9)};
  pool.engines.push(engine);
  engine.ready=loadEngine(ctx,pool,engine);
 }
 clearTimeout(engine.cleanup);
 const ch=engine.free.pop();
 let node;
 try{node=await engine.ready}catch(e){pool.engines=pool.engines.filter(x=>x!==engine);throw e}
 node.connect(input,ch);
 let closed=false;
 const send=data=>{if(!closed)node.port.postMessage({ch,time:ctx.currentTime,...data})};
 function free(){
  if(closed)return;
  send({reset:true});closed=true;node.disconnect(input,ch);engine.free.push(ch);
  if(engine.free.length===15)engine.cleanup=setTimeout(()=>{
   pool.engines=pool.engines.filter(x=>x!==engine);
   node.port.postMessage({dispose:true});node.port.close();node.disconnect();
  },30000);
 }
 return {id,send,free};
}
function buildSoundModule({ctx,item,n,gain,clock}){
 const input=gain(item.p.level/100);n.out=input;n.params.level=[input.gain];
 let voice,revision=0,dead=false,serial=0;
 const pending=new Map(),tails=new Set();
 let expression=0;
 const setup=()=>voice?.send({program:item.music.program,cents:item.p.tune+expression});
 n.bend=(cents,time)=>{expression=cents;voice?.send({time,cents:item.p.tune+cents})};
 function play(event){
  const id=++serial,note=Math.round(event.note??60);
  const entry={id,note,event};
  pending.set(id,entry);
  for(const [k,p] of pending)if(p.event.end<=ctx.currentTime)pending.delete(k);
  if(voice)strike(entry);
  return ()=>{
   pending.delete(id);
   entry.owner?.send({off:true,id,note});
  };
 }
 function strike(entry){
  const {event,id,note}=entry;
  if(event.end<=ctx.currentTime)return;
  entry.owner=voice;
  const detune=Math.round(((event.note??note)-note)*100);
  voice.send({id,on:true,time:event.time,note,detune,velocity:Math.max(1,Math.round(event.velocity))});
  if(Number.isFinite(event.end))voice.send({id,off:true,time:event.end,note});
 }
 async function load(){
  const rev=++revision,id=item.music.bank;
  if(voice?.id===id){reportBank(item,'');return}
  if(!clock.offline)reportBank(item,'bankLoading');
  try{
   const next=await takeVoice(ctx,id,input);
   if(dead||rev!==revision){next.free();return}
   if(voice){
    const old=voice;
    old.send({release:true});tails.add(old);
    setTimeout(()=>{old.free();tails.delete(old)},12000);
   }
   voice=next;setup();
   if(!clock.offline)bankRetries.delete(item);
   for(const p of pending.values())if(!p.owner||p.event.time>ctx.currentTime)strike(p);
   if(!clock.offline)reportBank(item,'');
  }catch(e){
   if(dead||revision!==rev)return;
   console.warn('Sound Module',e);
   if(voice){bankRetries.set(item,id);item.music.bank=voice.id;save();redrawMusic(item)}
   if(!clock.offline){studioMetrics.problem('bank');reportBank(item,'bankError')}
  }
 }
 n.playNote=play;n.custom.tune=setup;n.custom.program=setup;n.custom.bank=load;
 n.silence=()=>{
  pending.clear();voice?.send({reset:true});
  for(const v of tails)v.free();tails.clear();
 };
 n.dispose=()=>{dead=true;n.silence();voice?.free();if(!clock.offline&&bankStatus.get(item)==='bankLoading')reportBank(item,'')};
 n.prepared=load();
}
