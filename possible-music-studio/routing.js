'use strict';
// A player's clock registration survives every connection change. Only
// destinations whose source changed need their pending automation replaced.
function musicRouter(ctx,nodes,clock){
 let routes,players=new Map();
 const queues=new Map();
 function prune(queue){
  for(let i=queue.length-1;i>=0;i--)if(queue[i].end<=ctx.currentTime)queue.splice(i,1);
 }
 function hold(param){
  const time=ctx.currentTime,value=param.value;
  if(param.cancelAndHoldAtTime)param.cancelAndHoldAtTime(time);
  else {param.cancelScheduledValues(time);param.setValueAtTime(value,time)}
 }
 function setVoice(n,route,initial){
  n.route=route;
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
 function retune(n){
  const now=ctx.currentTime,events=queues.get(n.route.key)||[];
  for(const param of n.params.freq){
   hold(param);
   for(const ev of events)if(ev.end>now){
    const freq=pitch(n,ev.note);
    if(ev.time<=now)param.setTargetAtTime(freq,now,.009);
    else param.setValueAtTime(freq,ev.time);
   }
  }
  n.after.freq?.(n.item.p.freq);
 }
 function dispatch(n,event){
  const {end,note,velocity}=event;
  const time=Math.max(ctx.currentTime,event.time),duration=end-time;
  if(duration<=0)return;
  for(const param of n.params.freq)param.setValueAtTime(pitch(n,note),time);
  const env=n.gate.gain;
  const held=event.time<time?env.value:0;
  env.cancelScheduledValues(time);
  env.setValueAtTime(held,time);
  env.linearRampToValueAtTime(velocity/127,time+Math.min(.005,duration*.18));
  env.setValueAtTime(velocity/127,end-Math.min(.025,duration*.4));
  env.linearRampToValueAtTime(0,end);
 }
 function fallback(event){
  const useKit=event.kit&&!routes.notes.has(event.key)&&!routes.muted(event.item);
  if(event.cancel&&!useKit){event.cancel();event.cancel=null}
  if(useKit&&!event.cancel)event.cancel=event.kit(event.time);
 }
 function trigger(item,port,note,time,duration,velocity,kit){
  if(routes.muted(item))return;
  const key=item.id+':'+port,end=time+duration;
  const event={item,key,note,time,end,velocity,kit,beat:clock.beatAt(time),until:clock.beatAt(end)};
  if(!clock.offline){
   if(!queues.has(key))queues.set(key,[]);
   const queue=queues.get(key);prune(queue);queue.push(event);
  }
  fallback(event);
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
   if(note.isPause||elapsed<1e-6||elapsed>=length*.97)return;
   const start=beat-elapsed,until=start+length*.97,key=item.id+':send';
   queues.set(key,[{key,item,note:note.value,velocity:note.velocity,beat:start,until,
    time:clock.timeAt(start),end:clock.timeAt(until)}]);
   return;
  }
 }
 function register(item){
  resumeMelody(item);
  const player=musicTypes.get(item.type).play;
  clock.track(item.id,.125,null,(tick,time,seconds)=>{
   const bank=item.music,gen=routes.recipes.get(item);
   const {index,pos}=locateLoop(bank,tick),clip=bank.loops[index];
   if(gen&&!clock.offline&&gen.music.auto&&!routes.muted(gen)&&!routes.muted(item)&&tick>0&&!pos&&
    !(modal.open&&$('#pmForm')?.dataset.clip===String(item.id)))
    musicTypes.get('generator').vary(item,index,gen.music);
   const tickSize=32/clip.division;
   if(pos%tickSize!==0)return;
   return player({item,clip,index,pos:pos/tickSize,time,step:seconds*tickSize,
    trigger,ctx,n:nodes.get(item.id),clock,muted:routes.muted(item)});
  });
 }
 function reconcile(items,links,initial,reset,tempo){
  routes=musicRoutes(items,links);
  const next=new Map(leaves(items).filter(m=>musicTypes.get(m.type)?.play).map(m=>[m.id,m]));
  for(const id of players.keys())if(!next.has(id))clock.untrack(id);
  for(const [id,item] of next)if(!players.has(id))register(item);
  players=next;
  for(const [key,queue] of queues){
   prune(queue);
   if(reset||!players.has(queue[0]?.item.id)){
    for(const ev of queue)if(ev.time>ctx.currentTime)ev.cancel?.();
    queues.delete(key);continue;
   }
   for(const ev of queue){
    if(tempo){
     if(ev.time>ctx.currentTime){ev.cancel?.();ev.cancel=null;ev.time=clock.timeAt(ev.beat)}
     ev.end=clock.timeAt(ev.until);
    }
    if(ev.time>ctx.currentTime)fallback(ev);
   }
  }
  const drivers=new Map();
  for(const [key,targets] of routes.notes){
   const source=players.get(Number(key.split(':')[0]));
   for(const t of targets)drivers.set(t.m.id,{key,base:t.base,muted:routes.muted(source)});
  }
  for(const [id,n] of nodes){
   if(!n.gate)continue;
   const route=drivers.get(id),old=n.route;
   if(!route&&!old)continue;
   if(!reset&&!tempo&&route?.key===old?.key&&route?.muted===old?.muted)continue;
   setVoice(n,route,initial);
   if(route&&!route.muted)for(const ev of queues.get(route.key)||[]){
    if(ev.end>ctx.currentTime)dispatch(n,ev);
   }
  }
 }
 function stop(){
  for(const queue of queues.values())for(const ev of queue)if(ev.time>ctx.currentTime)ev.cancel?.();
  queues.clear();players.clear();
 }
 return {reconcile,retune,stop};
}
