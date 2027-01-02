'use strict';
// A player's clock registration survives every connection change. Only
// destinations whose source changed need their pending automation replaced.
function musicRouter(ctx,nodes,clock){
 let routes,players=new Map();
 let keySerial=0;
 const bursts=burstQueue(clock,ctx,trigger);
 clock.flushBursts=bursts.flush;
 const transports=new Map(),heldKeys=new Set();
 function control(item,reset=false,beat=clock.now(),seek=false){
  if(Object.hasOwn(patterns,item.type)){
   const when=clock.timeAt(Math.ceil(beat*2-1e-6)/2);
   nodes.get(item.id)?.runPattern?.(reset,when);
   return;
  }
  const t=transports.get(item.id);
  if(!t?.change(reset,beat)&&!seek)return;
  if(item.type==='pianoRoll'){
   const h=nodes.get(item.id)?.rollHead;
   if(h){
    if(reset)h.offset=0;
    if(!h.liveBend){h.sendBend?.(0);h.lastBend=undefined}
    h.cursor=null;h.punched?.clear();h.chase=true;
    if(!seek&&item.paused&&h.down){for(const end of h.down)end();h.rec=false}
   }
  }
  heads.delete(item);
  const memory=memories.get(item);
  if(memory)for(const key of Object.keys(memory))delete memory[key];
  const track=clock.tracks.get(item.id);
  track?.seek(beat);clock.views.delete(item.id);
  for(const [key,q] of queues)if(key.startsWith(item.id+':')){
   for(const e of q)if(e.time>=ctx.currentTime)cancel(e);
   queues.delete(key);
   for(const n of nodes.values()){
    if(n.route?.key===key){
     if(n.noteOutputs)clearOutputs(n);else if(n.playNote)n.silence?.();
     else if(n.gate)setVoice(n,n.route,false);
    }
    if(n.driver===key)n.cancelPulses?.();
   }
  }
 }
 const queues=new Map(),memories=new WeakMap();
 function prune(queue){
  for(let i=queue.length-1;i>=0;i--)if(queue[i].end<=ctx.currentTime)queue.splice(i,1);
 }
 function hold(param){
  const time=ctx.currentTime,value=param.value;
  if(param.cancelAndHoldAtTime)param.cancelAndHoldAtTime(time);
  else {param.cancelScheduledValues(time);param.setValueAtTime(value,time)}
 }
 function setVoice(n,route,initial){
  n.keys=[];n.scheduled=[];n.route=route;n.glideStarted=false;
  const time=ctx.currentTime,env=n.gate.gain;
  hold(env);
  if(initial)env.setValueAtTime(route?0:1,time);
  else env.setTargetAtTime(route?0:1,time,.002);
  for(const param of n.params.freq){
   hold(param);
   if(!route)param.setTargetAtTime(n.item.p.freq,time,.002);
  }
 }
 function pitch(n,note){
  return tunedFrequency(n.item,note,n.item.p.freq,ctx.sampleRate);
 }
 // Snapshot per destination, including when a queued event is replayed.
 function shifted(n,event){
  if(event.note==null)return event;
  const path=n.route.shifts;
  if(!path.length)return event;
  const cache=event.transposed??=new Map();
  if(cache.has(n))return cache.get(n);
  let cents=event.note*100;
  for(const m of path){
   if(routes.muted(m)){cache.set(n,null);return null}
   if(m.mode!=='bypass')cents+=1200*m.p.shiftOct+100*(m.p.shiftSemi+((nodes.get(m.id)?.transpose??m.p.shiftReference)-m.p.shiftReference))+m.p.shiftFine;
  }
  const result=cents<0||cents>12700?null:{...event,note:cents/100,transposed:undefined};
  cache.set(n,result);
  return result;
 }
 function tuneVoice(n,param,hz,time,live=false){
  // Glide is the approximate time to settle to within 1% of the target.
  const glide=n.glideStarted&&n.item.p.glide;
  if(glide||live)param.setTargetAtTime(hz,time,glide?glide/4605:.001);
  else param.setValueAtTime(hz,time);
 }
 function retune(n){
  const now=ctx.currentTime,events=pendingAt(n.route.key).filter(e=>!e.releases);
  for(const param of n.params.freq){
   hold(param);
   if(n.keys?.length){
    const note=n.keys.at(-1).note;
    if(n.autoPitch)n.autoPitch(param,note,now);else param.setTargetAtTime(pitch(n,note),now,.009);
   }
   for(const ev of events)if(ev.end>now){
    const played=shifted(n,ev);if(!played)continue;
    if(n.autoPitch){n.autoPitch(param,played.note,Math.max(ev.time,now),ev.end);continue}
    const freq=pitch(n,played.note);
    if(ev.time<=now)param.setTargetAtTime(freq,now,.009);
    else tuneVoice(n,param,freq,ev.time);
   }
  }
  n.after.freq?.(n.item.p.freq);
 }
 // Both clocked and held notes carry an attack identity through every branch.
 // A held attack owns its releases. A clocked attack has an absolute end.
 function release(event){
  if(!event.releases||!event.releases.size)return;
  for(const off of event.releases.values())off?.();
  event.releases.clear();
 }
 function deliver(event){
  for(const {m} of routes.notes.get(event.key)||[]){
   const n=nodes.get(m.id),route=n?.route;
   if(route?.key!==event.key||route.muted)continue;
   if(event.releases?event.serial<=route.afterKey:event.time<route.since)continue;
   dispatch(n,event);
  }
 }
 function assign(n,event){
  const {port,row,old}=n.allocate(event);
  if(old){old.end=event.time;release(old)}
  const out={...event,item:n.item,key:n.item.id+':'+port,transposed:undefined,
   releases:event.releases?new Map():undefined};
  row.push(out);
  deliver(out);
  return ()=>{out.end=Math.min(out.end,ctx.currentTime);release(out)};
 }
 function clearAllocation(n){
  n.clearChord?.();n.clearRepeats?.();
  for(const row of n.noteOutputs.values()){
   for(const event of row)release(event);
   row.length=0;
  }
 }
 function pendingAt(key){
  const [id,port]=key.split(':');
  return nodes.get(+id)?.noteOutputs?.get(port)??queues.get(key)??[];
 }
 function dispatch(n,source){
  const event=shifted(n,source);
  if(!event||event.end<=ctx.currentTime)return;
  let off;
  if(n.repeatNote)off=n.repeatNote(event);
  else if(n.receiveChord)off=n.receiveChord(event);
  else if(n.noteOutputs)off=assign(n,event);
  else if(n.playNote)off=n.playNote(event);
  else if(event.releases)off=holdVoice(n,event);
  else scheduleMono(n,event);
  if(off&&source.releases)source.releases.set(n,off);
 }
 // Clocked note sources deliver attacks in time order. Rebuild only the
 // tail hidden by a shorter, higher-priority press. Retriggers retire the old key.
 function scheduleMono(n,event){
  const time=Math.max(ctx.currentTime,event.time);
  n.scheduled=n.scheduled.filter(e=>e.end>time&&e.note!==event.note);
  if(n.scheduled.length)for(const param of n.params.freq)param.cancelScheduledValues(time);
  scheduleVoice(n,event);
  let edge=event.end;
  for(let i=n.scheduled.length-1;i>=0;i--){
   const previous=n.scheduled[i];
   if(previous.end<=edge)continue;
   scheduleVoice(n,{...previous,time:edge});
   edge=previous.end;
  }
  n.scheduled.push(event);
 }
 function scheduleVoice(n,event){
  const {end,note,velocity}=event;
  const time=Math.max(ctx.currentTime,event.time),duration=end-time;
  for(const param of n.params.freq){
   if(n.autoPitch)n.autoPitch(param,note,time,end);else tuneVoice(n,param,pitch(n,note),time);
  }
  n.glideStarted=true;
  const env=n.gate.gain;
  const held=event.time<time?env.value:0;
  env.cancelScheduledValues(time);
  env.setValueAtTime(held,time);
  env.linearRampToValueAtTime(velocity/127,time+Math.min(.005,duration*.18));
  env.setValueAtTime(velocity/127,end-Math.min(.025,duration*.4));
  env.linearRampToValueAtTime(0,end);
 }
 // Reconcile only pending strikes. Other destinations share the same draw.
 function distribute(event){
  if(!event.voices)return;
  const wanted=new Map();
  function strike(kit,channel,fallback,hit){
   const key=kitKey(kit,channel,fallback),id=kit.id+':'+channel;
   wanted.set(id,key);
   const prior=event.voices.get(id);
   if(prior?.key===key)return;
   prior?.stop();
   event.voices.set(id,{key,stop:nodes.get(kit.id).strike(hit,key)});
  }
  if(!routes.muted(event.item)){
   for(const {kit,channel,original} of routes.direct.get(event.key)||[]){
    if(original&&event.drum?.silentKit)continue;
    strike(kit,channel,directKeys[channel-1],{...event,drum:{channel,pan:original?event.drum?.pan||0:0}});
   }
  }
  for(const [id,voice] of event.voices)if(!wanted.has(id)){
   voice.stop();event.voices.delete(id);
  }
 }
 function cancel(event){
  for(const voice of event.voices?.values()||[])voice.stop();
  event.voices?.clear();
 }
 function trigger(item,port,note,time,duration,velocity,drum){
  if(routes.muted(item))return;
  const key=item.id+':'+port,end=time+duration;
  const event={serial:++keySerial,item,key,note,time,end,velocity,drum,voices:note==null?new Map():null,beat:clock.beatAt(time),until:clock.beatAt(end)};
  if(!clock.offline){
   if(!queues.has(key))queues.set(key,[]);
   const queue=queues.get(key);prune(queue);queue.push(event);
  }
  distribute(event);
  // Switch before firing any musical attack driven by the very same pulse.
  if(note==null&&!clock.offline)for(const m of routes.steps.get(key)||[]){
   const k=choiceKey(m),value=m.p[k]%portCount(m)+1;
   if(performAction(m,k,value,true))deskHistory.follow(m,k,value);
  }
  if(note==null)for(const [id,route] of routes.pulses)if(route.key===key){
   const attack=musicTypes.get(route.env.type).attack;
   if(attack){
    if(route.env.paused)continue;
    const beat=transports.get(id)?.position(event.beat)??event.beat,seconds=clock.timeAt(event.beat+.125)-time;
    attack({item:route.env,time,seconds,trigger,beat,memory:memories.get(route.env)});
   }else nodes.get(id).fire(event);
  }
  deliver(event);
 }
 // On resume there is no previous queue. Recover the note covering the
 // playhead, preserving its original release beat and skipping rests.
 function resumeMelody(item){
  const beat=clock.now();
  if(item.type!=='seq'||beat<=0||routes.muted(item))return;
  const {index,pos}=locateLoop(item.music,beat*8);
  const clip=item.music.loops[index],step=4/clip.division;
  let elapsed=pos/8;
  for(const note of clip.notes){
   const length=step*note.length;
   if(elapsed>=length){elapsed-=length;continue}
   const span=length/(note.ratchet??1),gate=span*(note.gate??97)/100;
   elapsed%=span;
   if(note.isPause||elapsed<1e-6||elapsed>=gate)return;
   const start=beat-elapsed,until=start+gate,key=item.id+':send';
   queues.set(key,[{serial:++keySerial,key,item,note:note.value,velocity:note.velocity,beat:start,until,
    time:clock.timeAt(start),end:clock.timeAt(until)}]);
   return;
  }
 }
 const heads=new WeakMap();
 function registerGenerator(g){
  let start=0,last=-1;
  clock.track(g.id,.125,null,tick=>{
   const size=cycleTicks(g.music);
   if(tick<=last||tick>last+1)start=tick-tick%size;
   last=tick;
   if(tick-start<size)return;
   start=tick;
   if(!g.music.auto||routes.muted(g))return;
   const receivers=[];
   for(const [item,source] of routes.recipes)if(source===g){
    const head=heads.get(item);
    const bank=item.music;
    let index=head?.tick===tick-1&&bank.loops[head.index]?head.index:locateLoop(bank,tick).index;
    if(!bank.chain)index=bank.selected;
    else if(head?.due===tick&&head.i>=bank.loops[index].notes.length&&head.pass>=(bank.slots?.[index]?.plays??1))index=(index+1)%bank.loops.length;
    receivers.push([item,index]);
   }
   automaticPhrase(g,receivers);
  },0);
 }
 // Carry the next onset across phrase replacements. A sounding step
 // retains its release, even if its stored duration changes mid-note.
 function melodyTick(item,tick,time,seconds){
  const bank=item.music;
  let head=heads.get(item);
  if(!head||head.tick+1!==tick||head.clip!==bank.loops[head.index]||(!bank.chain&&head.index!==bank.selected)){
   const {index,pos,pass}=locateLoop(bank,tick),clip=bank.loops[index];
   let elapsed=pos,i=0;
   while(elapsed>=clip.notes[i].length*32/clip.division)elapsed-=clip.notes[i++].length*32/clip.division;
   head={index,i,due:tick-elapsed,pass,clip};heads.set(item,head);
  }
  head.tick=tick;
  if(tick>=head.due){
   if(head.i>=bank.loops[head.index].notes.length){
    if(bank.chain&&head.pass<(bank.slots?.[head.index]?.plays??1))head.pass++;
    else{head.pass=1;head.index=bank.chain?(head.index+1)%bank.loops.length:bank.selected}
    head.i=0;
   }
   head.clip=bank.loops[head.index];
   head.onset=tick;
   head.note={...head.clip.notes[head.i++]};
   head.length=head.note.length*32/head.clip.division;
   head.due+=head.length;
  }
  const offset=tick+head.length-head.due;
  playMelody({item,n:head.note,time,seconds,offset,length:head.length,trigger});
  if(tick!==head.onset)return;
  return {index:head.index,i:head.i-1,pass:head.pass,time,seconds,offset,length:head.length};
 }
 // Channel expression follows the same exclusive routes as notes.
 const bends=new Map();
 function bend(item,value,time=ctx.currentTime,port='send',seen=new Set()){
  const key=item.id+':'+port;
  if(seen.has(key)||!routes)return;
  seen.add(key);bends.set(key,value);
  for(const {m} of routes.notes.get(key)||[]){
   const n=nodes.get(m.id);
   if(n?.route?.key!==key||n.route.muted)continue;
   if(n.noteOutputs)for(const out of n.noteOutputs.keys())bend(m,value,time,out,seen);
   else n.bend?.(value,time);
  }
 }
 function register(item){
  if(item.type==='generator')return registerGenerator(item);
  const transport=localTransport(item,clock);
  transports.set(item.id,transport);
  nodes.get(item.id)?.bindRoll?.(transport,trigger,keyDown,bend);
  function local(step,fn,priority){
   clock.track(item.id,step,null,(i,...args)=>{
    const tick=transport.tick(i*step,step);
    if(tick!==undefined)return fn(tick,...args);
   },priority);
  }
  const pulse=musicTypes.get(item.type).pulse;
  if(pulse){
   const memory={};memories.set(item,memory);
   return local(.125,(tick,time,seconds)=>pulse({
    item,node:nodes.get(item.id),tick,time,seconds,memory,trigger,beat:tick/8,offline:clock.offline,external:routes.pulses.has(item.id)
   }),musicTypes.get(item.type).priority??(musicTypes.get(item.type).attack?2:1));
  }
  if(!item.paused&&clock.resuming)resumeMelody(item);
  const player=musicTypes.get(item.type).play;
  const decisions=new Map();
  const resolution=item.type==='drums'?2:1;
  local(.125/resolution,(i,time,seconds)=>{
   if(item.type==='seq')return melodyTick(item,i,time,seconds);
   const bank=item.music;
   const {index,pos}=locateLoop(bank,i/resolution),clip=bank.loops[index];
   const tickSize=32/clip.division;
   if(item.type==='drums'){
    const elapsed=pos%tickSize,origin=i/resolution-elapsed;
    const pending=[];
    for(const id of decisions.keys())if(+id.split('/')[0]<origin)decisions.delete(id);
    const candidates=[origin,origin+tickSize];
    // A longer first step of the next loop can anticipate several short steps.
    const boundary=i/resolution+phraseDuration(clip)-pos;
    if(boundary>origin+tickSize&&boundary-i/resolution<=8)candidates.push(boundary);
    for(const at of candidates){
     const cursor=locateLoop(bank,at),c=bank.loops[cursor.index],size=32/c.division;
     const delta=i/resolution-at;
     player({item,clip:c,index:cursor.index,pos:cursor.pos/size,clock,muted:routes.muted(item),
      origin:at,first:at===0,windowStart:delta/size,windowEnd:(delta+.5)/size,decisions,
      time:time-delta*seconds*resolution,step:seconds*resolution*size,trigger:(...args)=>pending.push(args)});
    }
    for(const args of pending.sort((a,b)=>a[3]-b[3]))trigger(...args);
    if(!elapsed)return {index,i:pos/tickSize};
    return;
   }
   if(pos%tickSize!==0)return;
   return player({item,clip,index,pos:pos/tickSize,time,step:seconds*resolution*tickSize,
    trigger,ctx,n:nodes.get(item.id),clock,muted:routes.muted(item)});
  });
 }
 function clearOutputs(n){
  clearAllocation(n);
  for(const port of n.noteOutputs.keys())for(const {m} of routes.notes.get(n.item.id+':'+port)||[]){
   const dest=nodes.get(m.id);
   if(dest.noteOutputs)clearOutputs(dest);
   else if(dest.playNote)dest.silence();
   else if(dest.gate)setVoice(dest,dest.route,false);
  }
 }
 function reconcile(items,links,initial,reset,tempo){
  routes=musicRoutes(items,links);
  for(const n of nodes.values())if(n.item?.type==='drumMapper'){
   n.silence=()=>{};
   n.playNote=e=>{
    for(let i=0;i<n.item.lanes;i++)if(n.item.music.keys[i]===Math.round(e.note))
     trigger(n.item,'trig'+i,null,e.time,.105,e.velocity);
   };
  }
  const chords=[];
  for(const n of nodes.values())if(musicTypes.get(n.item?.type)?.repeat==='notes'){
   if(!n.repeatNote)noteRepeater(n,ctx,clock,deliver,release,()=>++keySerial);
   n.updateRepeat();chords.push(n);
  }
  for(const n of nodes.values())if(n.item?.type==='chordMaker'){
   if(!n.receiveChord)chordVoice(n,ctx,deliver,release,clock.offline);
   chords.push(n);
  }
  if(clock.offline)clock.flushChords=()=>{for(const _ of chords)for(const n of chords)(n.flushNotes||n.renderChord)()};
  const next=new Map(leaves(items).filter(m=>musicTypes.get(m.type)?.play||musicTypes.get(m.type)?.pulse||(!clock.offline&&m.type==="generator")).map(m=>[m.id,m]));
  for(const id of players.keys())if(!next.has(id)){clock.untrack(id);transports.delete(id)}
  for(const [id,item] of next)if(!players.has(id))register(item);else control(item,reset);
  players=next;
  const controllers=new Set();
  for(const [key,targets] of routes.notes)if(targets.some(t=>t.m.type==='noteShift'))controllers.add(Number(key.split(':')[0]));
  clock.liveControls=routes.steps.size>0||controllers.size>0;
  const driversFirst=new Set([...routes.steps.keys()].map(k=>Number(k.split(':')[0])));
  for(const [id,t] of clock.tracks||[]){
   t.normalPriority??=t.priority;
   t.priority=driversFirst.has(id)?-2:controllers.has(id)?-1:t.normalPriority;
  }
  for(const [key,queue] of queues){
   prune(queue);
   if(reset||!players.has(queue[0]?.item.id)){
    for(const ev of queue)if(ev.time>ctx.currentTime)cancel(ev);
    queues.delete(key);continue;
   }
   for(const ev of queue){
    if(tempo){
     if(ev.time>ctx.currentTime){cancel(ev);ev.time=clock.timeAt(ev.beat)}
     ev.end=clock.timeAt(ev.until);
    }
    if(ev.time>ctx.currentTime)distribute(ev);
   }
  }
  const drivers=new Map();
  for(const [key,targets] of routes.notes){
   const source=nodes.get(Number(key.split(':')[0]))?.item;
   for(const t of targets)drivers.set(t.m.id,{key,shifts:t.shifts,switches:t.switches,muted:routes.muted(source)});
  }
  const changedNodes=new Set(),retimed=new Set();
  for(const [id,n] of nodes){
   if(musicTypes.get(n.item?.type)?.repeat==='trigger'&&!n.fire)bursts.attach(n);
   if(n.fire){
    const route=routes.pulses.get(id);
    const key=route&&!routes.muted(route.src)?route.key:null;
    if(!initial&&(reset||tempo||key!==n.driver)){
     n.cancelPulses(tempo&&!reset&&key===n.driver);
     for(const ev of queues.get(key)||[])if(ev.time>ctx.currentTime)n.fire(ev);
    }
    n.driver=key;
   }
   if(!n.gate&&!n.playNote&&!n.noteOutputs)continue;
   const route=drivers.get(id),old=n.route;
   if(!route&&!old)continue;
   // A change of socket can keep the same source. Only an explicit switch
   // gates old attacks. Refreshing cables or tempo must preserve that boundary.
   const changed=route?.switches.filter(s=>old?.switches.some(p=>p.item.id===s.item.id&&p.choice!==s.choice))||[];
   if(route){
    const wait=changed.some(s=>!s.item.music.transferHeld);
    route.since=wait?ctx.currentTime:changed.length?-Infinity:old?.since??-Infinity;
    route.afterKey=wait?keySerial:changed.length?0:old?.afterKey??0;
   }
   // A tempo edit moves deadlines in beats. Physical keys (including
   // monitor and allocator outputs) end only when their owner releases them.
   const retime=tempo&&route&&n.item.type!=='noteShift'&&pendingAt(route.key).some(e=>!e.releases);
   if(!reset&&!retime&&!changed.length&&route?.key===old?.key&&route?.muted===old?.muted){
    n.route=route;continue;
   }
   if(retime&&!reset&&!changed.length&&route.key===old?.key&&route.muted===old.muted)
    retimed.add(n);
   changedNodes.add(n);
   n.route=route;
  }
  // Invalidate derived notes before replay, irrespective of module creation order.
  function includeOutputs(n){
   for(const port of n.noteOutputs.keys())for(const {m} of routes.notes.get(n.item.id+':'+port)||[])
    changedNodes.add(nodes.get(m.id));
  }
  for(const n of changedNodes)if(n.noteOutputs)includeOutputs(n);
  for(const n of changedNodes){
   for(const press of heldKeys){
    press.releases.get(n)?.();press.releases.delete(n);
   }
   if(n.noteOutputs)clearAllocation(n);
   else if(n.playNote)n.silence();
   else setVoice(n,n.route,initial);
  }
  for(const n of changedNodes){
   const route=n.route;
   const value=route&&!route.muted?bends.get(route.key)||0:0;
   if(n.noteOutputs){for(const port of n.noteOutputs.keys())bend(n.item,value,ctx.currentTime,port)}
   else if(n.bend&&(value||!initial))n.bend(value,ctx.currentTime,true);
   if(!route||route.muted)continue;
   // A rebuilding allocator will deliver once from its own upstream replay.
   const upstream=nodes.get(Number(route.key.split(':')[0]));
   if(upstream?.noteOutputs&&changedNodes.has(upstream))continue;
   for(const ev of pendingAt(route.key)){
    if(ev.end<=ctx.currentTime||(ev.releases?ev.serial<=route.afterKey:ev.time<route.since))continue;
    ev.releases?.get(n)?.();ev.releases?.delete(n);
    if(!retimed.has(n))ev.transposed?.delete(n);
    else if(ev.transposed?.get(n))Object.assign(ev.transposed.get(n),{time:ev.time,end:ev.end});
    dispatch(n,ev);
   }
   for(const press of heldKeys)if(press.key===route.key&&press.serial>route.afterKey){
    if(!retimed.has(n))press.transposed?.delete(n);
    dispatch(n,press);
   }
  }
 }
 function stop(){
  for(const n of nodes.values()){n.clearChord?.();n.clearRepeats?.()}
  heldKeys.clear();
  for(const queue of queues.values())for(const ev of queue)if(ev.time>ctx.currentTime)cancel(ev);
  queues.clear();players.clear();
 }
 function keyDown(item,note,velocity=100){
  if(routes.muted(item))return ()=>{};
  const key=item.id+':send';
  let previous;
  for(const old of heldKeys)if(old.key===key&&old.note===note){
   previous=old.serial;heldKeys.delete(old);release(old);
  }
  const press={serial:++keySerial,previous,key,item,note,time:ctx.currentTime,end:Infinity,velocity,releases:new Map()};
  heldKeys.add(press);deliver(press);
  return ()=>{if(heldKeys.delete(press))release(press)};
 }
 function holdVoice(n,played){
   // Oscillator destinations are monophonic, with last-key priority.
   const keys=n.keys??=[];
   const key={note:played.note,velocity:played.velocity};keys.push(key);
   const soundKey=({note:v,velocity})=>{
    for(const param of n.params.freq){
     if(n.autoPitch)n.autoPitch(param,v,ctx.currentTime);else tuneVoice(n,param,pitch(n,v),ctx.currentTime,true);
    }
    n.glideStarted=true;
    n.gate.gain.setTargetAtTime(velocity/127,ctx.currentTime,.003);
   };
   soundKey(key);
   return ()=>{
    const i=keys.indexOf(key);if(i<0||n.keys!==keys)return;
    keys.splice(i,1);
    if(i!==keys.length)return;
    if(keys.length)soundKey(keys.at(-1));
    else n.gate.gain.setTargetAtTime(0,ctx.currentTime,.008);
   };
 }
 function remapLoops(item,reindex){
  const head=heads.get(item),view=clock.views.get(item.id);
  if(head){
   const next=reindex(head.index);
   if(next<0)heads.delete(item);else head.index=next;
  }
  if(view){
   const next=reindex(view.index);
   if(next<0)clock.views.delete(item.id);else view.index=next;
  }
 }
 return {reconcile,retune,stop,keyDown,bend,control,transports,remapLoops};
}
