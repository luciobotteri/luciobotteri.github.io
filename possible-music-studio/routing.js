'use strict';
// A player's clock registration survives every connection change. Only
// destinations whose source changed need their pending automation replaced.
function musicRouter(ctx,nodes,clock){
 let routes,players=new Map();
 let keySerial=0;
 const transports=new Map(),heldKeys=new Set();
 function control(item,reset=false,beat=clock.now()){
  if(Object.hasOwn(patterns,item.type)){
   const when=clock.timeAt(Math.ceil(beat*2-1e-6)/2);
   nodes.get(item.id)?.runPattern?.(reset,when);
   return;
  }
  const t=transports.get(item.id);
  if(!t?.change(reset,beat))return;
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
     if(n.playNote)n.silence();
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
  n.keys=[];n.route=route;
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
  const hz=n.item.p.freq;
  return Math.min(ctx.sampleRate*.46,note==null?hz:pitchHz(note)*hz/n.route.base);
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
 function retune(n){
  const now=ctx.currentTime,events=queues.get(n.route.key)||[];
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
    else param.setValueAtTime(freq,ev.time);
   }
  }
  n.after.freq?.(n.item.p.freq);
 }
 function dispatch(n,source){
  const event=shifted(n,source);
  if(!event)return;
  const {end,note,velocity}=event;
  const time=Math.max(ctx.currentTime,event.time),duration=end-time;
  if(duration<=0)return;
  if(n.playNote)return n.playNote(event);
  for(const param of n.params.freq){
   if(n.autoPitch)n.autoPitch(param,note,time,end);else param.setValueAtTime(pitch(n,note),time);
  }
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
  const event={item,key,note,time,end,velocity,drum,voices:note==null?new Map():null,beat:clock.beatAt(time),until:clock.beatAt(end)};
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
  for(const {m} of routes.notes.get(key)||[])dispatch(nodes.get(m.id),event);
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
   queues.set(key,[{key,item,note:note.value,velocity:note.velocity,beat:start,until,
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
 function register(item){
  if(item.type==='generator')return registerGenerator(item);
  const transport=localTransport(item,clock);
  transports.set(item.id,transport);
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
  const resolution=item.type==='drums'?2:1;
  local(.125/resolution,(i,time,seconds)=>{
   if(item.type==='seq')return melodyTick(item,i,time,seconds);
   const bank=item.music;
   const {index,pos}=locateLoop(bank,i/resolution),clip=bank.loops[index];
   const tickSize=32/clip.division;
   if(pos%tickSize!==0)return;
   return player({item,clip,index,pos:pos/tickSize,time,step:seconds*resolution*tickSize,
    trigger,ctx,n:nodes.get(item.id),clock,muted:routes.muted(item)});
  });
 }
 function reconcile(items,links,initial,reset,tempo){
  routes=musicRoutes(items,links);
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
   for(const t of targets)drivers.set(t.m.id,{key,base:t.base,shifts:t.shifts,switches:t.switches,muted:routes.muted(source)});
  }
  for(const [id,n] of nodes){
   if(n.fire){
    const route=routes.pulses.get(id);
    const key=route&&!routes.muted(route.src)?route.key:null;
    if(!initial&&(reset||tempo||key!==n.driver)){
     n.cancelPulses();
     for(const ev of queues.get(key)||[])if(ev.time>ctx.currentTime)n.fire(ev);
    }
    n.driver=key;
   }
   if(!n.gate&&!n.playNote)continue;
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
   if(!reset&&(!tempo||n.item.type==='noteShift')&&!changed.length&&route?.key===old?.key&&route?.muted===old?.muted){
    n.route=route;continue;
   }
   for(const press of heldKeys){
    press.releases.get(n)?.();press.releases.delete(n);
   }
   if(n.playNote){n.silence();n.route=route}
   else setVoice(n,route,initial);
   if(route&&!route.muted)for(const ev of queues.get(route.key)||[]){
    if(ev.end>ctx.currentTime&&ev.time>=route.since){ev.transposed?.delete(n);dispatch(n,ev)}
   }
   if(route&&!route.muted)for(const press of heldKeys)if(press.key===route.key&&press.serial>route.afterKey)playHeld(n,press);
  }
 }
 function stop(){
  heldKeys.clear();
  for(const queue of queues.values())for(const ev of queue)if(ev.time>ctx.currentTime)cancel(ev);
  queues.clear();players.clear();
 }
 function keyDown(item,note){
  if(routes.muted(item))return ()=>{};
  const press={serial:++keySerial,key:item.id+':send',note,releases:new Map()};
  heldKeys.add(press);
  for(const {m} of routes.notes.get(press.key)||[])playHeld(nodes.get(m.id),press);
  return ()=>{
   heldKeys.delete(press);
   for(const release of press.releases.values())release?.();
   press.releases.clear();
  };
 }
 function playHeld(n,{note,releases}){
   const time=ctx.currentTime;
   const played=shifted(n,{note,time,end:Infinity,velocity:100});
   if(!played)return;
   if(n.playNote){
    releases.set(n,n.playNote(played));
    return;
   }
   if(!n.gate||!n.route)return;
   // Oscillator destinations are monophonic, with last-key priority.
   const keys=n.keys??=[];
   const key={note:played.note};keys.push(key);
   const soundKey=v=>{
    for(const param of n.params.freq){
     if(n.autoPitch)n.autoPitch(param,v,ctx.currentTime);else param.setTargetAtTime(pitch(n,v),ctx.currentTime,.001);
    }
    n.gate.gain.setTargetAtTime(.78,ctx.currentTime,.003);
   };
   soundKey(key.note);
   releases.set(n,()=>{
    const i=keys.indexOf(key);if(i<0||n.keys!==keys)return;
    keys.splice(i,1);
    if(i!==keys.length)return;
    if(keys.length)soundKey(keys.at(-1).note);
    else n.gate.gain.setTargetAtTime(0,ctx.currentTime,.008);
   });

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
 return {reconcile,retune,stop,keyDown,control,transports,remapLoops};
}
