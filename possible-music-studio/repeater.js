'use strict';
// All offsets are quarter notes. The right edge belongs to the next cycle.
const repeatSpans=[1,2,4,8,16];
function repeatPattern(d){
 const span=4/d.span,count=d.hits;
 // Blend linear and quadratic spacing. Even at full Rush the final gap stays positive.
 const skew=(d.rush||0)*.0075,rise=(d.rise||0)*.01;
 const edge=x=>span*x*(1+skew*(1-x));
 return Array.from({length:count},(_,i)=>{
  const at=edge(i/count),fraction=count===1?0:i/(count-1);
  const gain=count===1?1:1-.92*Math.abs(rise)*(rise>0?1-fraction:fraction);
  return {at,gap:edge((i+1)/count)-at,gain};
 });
}
function repeatChart(d){
 const span=4/d.span;
 return repeatPattern(d).map(({at,gap,gain})=>'<i style="left:'+at*100/span+'%;height:'+gain*100+'%;width:'+(d.gate?gap*d.gate/span+'%':'5px')+'"></i>').join('');
}
function repeatFace(m){
 const d=m.music;
 const range=k=>'<label>'+tr('rep_'+k)+'<input type="range" data-rep-field="'+k+'" min="'+(k==='hits'||k==='gate'?1:-100)+'" max="'+(k==='hits'?16:100)+'" value="'+d[k]+'"><output>'+repeatValue(k,d[k])+'</output></label>';
 return '<div class="pmFace repeatFace"><div class="repeatScope"><div>'+repeatChart(d)+'</div></div>'+
 '<div class="repeatRow">'+playerSelect('span','rep_span',d.span,repeatSpans,v=>'1/'+v)+
 ('sync' in d?'<button data-music="sync" aria-pressed="'+d.sync+'">'+tr('rep_sync')+'</button>':'')+'</div>'+
 ['hits','gate','rush','rise'].filter(k=>k in d).map(range).join('')+'</div>';
}
function repeatValue(k,v){return k==='hits'?String(v):v+'%'}
function repeatModule(type,trigger,pro){
 const defaults={span:trigger?4:1,hits:4,...(trigger?{}:{gate:60,sync:true}),...(pro?{rush:0,rise:0}:{})};
 module(type,'noteTools','Timer',{},{
  tone:trigger?'green':'violet',bypass:true,sockets:trigger?{}:{notes:{accepts:['notes']}},
  ports:{[trigger?'clockIn':'notes']:[0,trigger?(pro?31:41):(pro?27:35)],send:[100,trigger?(pro?31:41):(pro?27:35)]}
 });
 musicTypes.set(type,{
  repeat:trigger?'trigger':'notes',signal:trigger?'trigger':'notes',size:()=>[350,248+(trigger?0:44)+(pro?88:0)],
  create:()=>({...defaults}),face:repeatFace,
  read(d){
   const data={span:choice(d.span,repeatSpans),hits:readInt(d.hits,1,16)};
   if(!trigger){
    if(typeof d.sync!=='boolean')throw Error('Repeater sync');
    Object.assign(data,{gate:readInt(d.gate,1,100),sync:d.sync});
   }
   if(pro)Object.assign(data,{rush:readInt(d.rush,-100,100),rise:readInt(d.rise,-100,100)});
   return data;
  },
  click(m,a){if(a.music==='sync')musicalControl(m,'sync',!m.music.sync)},
  build({n}){if(!trigger)n.noteOutputs=new Map([['send',[]]])}
 });
}
document.addEventListener('input',e=>{
 const k=e.target.dataset.repField;
 if(k&&momentsPanel.canTake(modOf(e.target),k))performAction(modOf(e.target),k,+e.target.value);
});
document.addEventListener('change',e=>{
 const k=e.target.dataset.repField;
 if(k&&!momentsPanel.take(modOf(e.target),k,+e.target.value))save();
});

// Sync uses the desk origin. Free gives each key its own origin.
function nextRepeat(d,origin,from){
 const span=4/d.span,base=d.sync?0:origin;
 const cycle=base+Math.floor((from-base+1e-8)/span)*span;
 const pattern=repeatPattern(d);
 const hit=pattern.find(h=>cycle+h.at>=from-1e-8);
 return hit?{...hit,at:cycle+hit.at}:{...pattern[0],at:cycle+span};
}
function noteRepeater(n,ctx,clock,deliver,release,serial){
 const row=n.noteOutputs.get('send'),held=new Set(),pending=[];
 let timer;
 function end(v){
  if(!v.out)return;
  v.out.end=ctx.currentTime;
  release(v.out);row.splice(row.indexOf(v.out),1);v.out=null;
 }
 function output(e,time,until,gain){
  const out={item:n.item,key:n.item.id+':send',note:e.note,serial:serial(),time,end:until,
   velocity:Math.max(1,Math.round(e.velocity*gain)),releases:Number.isFinite(until)?undefined:new Map()};
  row.push(out);deliver(out);return out;
 }
 function update(){
  clearTimeout(timer);
  const now=clock.now(),d=n.item.music;
  // The browser's nested timers can be slower than a complete hit.
  // Schedule short gates directly on the audio clock, in attack order.
  const seconds=clock.timeAt(1)-clock.timeAt(0);
  const gap=seconds*4/d.span/d.hits;
  const timed=gap*(1+.0075*Math.abs(d.rush||0))*d.gate/100<=.025;
  const horizon=now+.012/seconds;
  for(let i=row.length-1;i>=0;i--)if(!row[i].releases&&row[i].end<=ctx.currentTime)row.splice(i,1);
  let wake=Infinity;
  for(const v of held){
   const e=v.e;
   if(e.end<=ctx.currentTime){end(v);held.delete(v);continue}
   if(v.mode!==n.item.mode){end(v);v.mode=n.item.mode;v.from=Math.max(now,v.origin)}
   if(v.out&&v.off<=now+1e-8)end(v);
   if(v.mode==='mute'){wake=Math.min(wake,clock.beatAt(e.end));continue}
   if(v.mode==='bypass'){
    if(!v.out&&v.origin<=now){v.off=Infinity;v.out=output(e,ctx.currentTime,Infinity,1)}
    wake=Math.min(wake,v.out?clock.beatAt(e.end):v.origin);continue;
   }
   let hit=nextRepeat(d,v.origin,v.from);
   // Always advance the cursor past missed attacks, even when the next
   // grid point is still in the future. Otherwise every wake can skip it.
   if(hit.at+hit.gap<=now){
    v.from=now;hit=nextRepeat(d,v.origin,v.from);
   }
   if(timed){
    end(v);
    while(hit.at<=horizon&&clock.timeAt(hit.at)<e.end){
     const time=Math.max(ctx.currentTime,clock.timeAt(hit.at));
     const until=Math.min(e.end,clock.timeAt(hit.at+hit.gap*d.gate/100));
     if(time<until)pending.push([e,time,until,hit.gain]);
     v.from=hit.at+1e-6;hit=nextRepeat(d,v.origin,v.from);
    }
    wake=Math.min(wake,clock.timeAt(hit.at)<e.end?hit.at-.012/seconds:clock.beatAt(e.end));
    continue;
   }
   if(hit.at<=now+1e-8){
     end(v);v.off=hit.at+hit.gap*d.gate/100;
     if(v.off>now)v.out=output(e,ctx.currentTime,Infinity,hit.gain);
     v.from=hit.at+1e-6;hit=nextRepeat(d,v.origin,v.from);
   }
   wake=Math.min(wake,hit.at,v.out?v.off:Infinity,clock.beatAt(e.end));
  }
  if(pending.length)n.flushNotes();
  // Retire short events even after the last source key has been released.
  if(!held.size&&row.length)wake=clock.beatAt(Math.max(...row.map(e=>e.end)));
  if(Number.isFinite(wake))timer=setTimeout(update,Math.max(1,Math.min(20,(clock.timeAt(wake)-ctx.currentTime)*1000)));
 }
 n.repeatNote=e=>{
  const origin=Math.max(0,clock.beatAt(e.time));
  if(clock.offline){
   if(n.item.mode==='mute')return;
   if(n.item.mode==='bypass'){pending.push([e,e.time,e.end,1]);return}
   const d=n.item.music,until=Math.min(e.end,ctx.length/ctx.sampleRate);
   for(let h=nextRepeat(d,origin,origin);clock.timeAt(h.at)<until-1e-8;h=nextRepeat(d,origin,h.at+1e-6))
    pending.push([e,clock.timeAt(h.at),Math.min(until,clock.timeAt(h.at+h.gap*d.gate/100)),h.gain]);
   return;
  }
  const v={e,origin,from:origin,mode:n.item.mode,off:Infinity};
  held.add(v);update();
  return ()=>{end(v);held.delete(v);update()};
 };
 n.flushNotes=()=>{
  pending.sort((a,b)=>a[1]-b[1]);
  for(const hit of pending)output(...hit);
  pending.length=0;
 };
 n.updateRepeat=update;
 n.clearRepeats=n.dispose=()=>{clearTimeout(timer);for(const v of held)end(v);held.clear();pending.length=row.length=0};
}
repeatModule('repeater',false,false);
repeatModule('repeaterPro',false,true);

// A trigger owns a finite burst. Deadlines stay in beats across tempo edits.
function burstQueue(clock,ctx,trigger){
 let queue=[],dirty=false;
 function attach(n){
  n.fire=event=>{
   if(n.item.mode==='mute')return;
   const pattern=n.item.mode==='bypass'?[{at:0,gap:0,gain:1}]:repeatPattern(n.item.music);
   for(const {at,gap,gain} of pattern)queue.push({n,event,beat:event.beat+at,gap,gain});
   dirty=true;
  };
  n.cancelPulses=n.dispose=(tempo=false)=>{
   const now=clock.now();
   queue=queue.filter(h=>h.n!==n||tempo&&h.event.beat<=now);
  };
 }
 function flush(until){
  while(queue.length){
   if(dirty){queue.sort((a,b)=>b.beat-a.beat);dirty=false}
   if(queue.at(-1).beat>=until)break;
   const {n,event,beat,gap,gain}=queue.pop(),time=clock.timeAt(beat);
   if(time<ctx.currentTime-.012||gap&&n.item.mode==='bypass')continue;
   const length=gap?Math.min(event.end-event.time,(clock.timeAt(beat+gap)-time)*.8):event.end-event.time;
   trigger(n.item,'send',null,time,length,event.velocity*gain,event.drum);
  }
 }
 return {attach,flush};
}
repeatModule('triggerRepeater',true,false);
repeatModule('triggerRepeaterPro',true,true);
