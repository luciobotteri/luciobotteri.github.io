'use strict';
// A single signal graph serves both the silent preview and the running studio.

const modulation = {duty:1,boost:1,pan:1,mouth:100,freq: 1000, level: 1, cutoff: 6000, volume: 1};
// The output chain and the transport belong to the running session.
function audioHost(ctx,state,offline,offset,muted=false,volume=32){
  const clock=timeline(ctx,state,offline,offset);
  const gain=(v=1)=>{const g=ctx.createGain();g.gain.value=v;return g};
  const ramp=(param,v)=>offline?param.value=v:param.setTargetAtTime(v,ctx.currentTime,.009);
  const bus=gain(),silent=gain(0),level=gain(volume/100),master=gain(0);
  if(!offline){
    const dc=ctx.createBiquadFilter();dc.type='highpass';dc.frequency.value=16;
    const limit=ctx.createWaveShaper();
    limit.curve=Float32Array.from({length:4097},(_,i)=>.68*Math.tanh((i/2048-1)*1.6));
    bus.connect(level).connect(dc).connect(gain(.65)).connect(limit).connect(master).connect(ctx.destination);
    silent.connect(ctx.destination);
    if(!muted)ramp(master.gain,1);
  }
  function stop(crossfade){
    clock.stop();if(!crossfade)ramp(master.gain,0);
    setTimeout(()=>{master.disconnect();silent.disconnect()},100);
  }
  return {clock,gain,ramp,bus,silent,master,level,stop};
}
function modDepth(link){
  return Number.isFinite(link.depth)?clamp(link.depth,-100,100):50;
}
function cablePath(link,nodes){
  if(PMCore.portSignal(link.port)!=='audio')return;
  const source=nodes.get(link.from),to=nodes.get(link.to);
  const from=link.source&&link.source!=='send'?source?.outputs?.[link.source]:source?.out;
  if(!from||!to)return;
  const input=to.ins[link.port],targets=input?[input]:to.params[link.port];
  if(targets)return {id:link.id??link,from,targets,link,key:input?null:modKey(link.port)};
}
function audioPaths(enabled,links,nodes,bus){
  const paths=[];
  for(const item of enabled){
    const from=nodes.get(item.id).sink;
    if(from)paths.push({id:'bus'+endLeaf(item).id,from,targets:[bus]});
  }
  for(const link of links){
    const path=cablePath(link,nodes);if(path)paths.push(path);
  }
  return paths;
}
function audioCables(ctx,host){
  const {gain,ramp}=host,edges=new Map(),retiring=new Set();
  const level=p=>p.key?modulation[p.key]*modDepth(p.link)/100:1;
  function detach(edge){
    // Disconnect this exact gain, never the source's other branches.
    edge.from.disconnect(edge.amp);edge.amp.disconnect();
    clearTimeout(edge.timer);retiring.delete(edge);
  }
  function fade(param,value,time=ctx.currentTime){
    const start=param.value;
    param.cancelScheduledValues(time);
    param.setValueAtTime(start,time);
    param.linearRampToValueAtTime(value,time+.008);
  }
  function remove(id,time){
    const edge=edges.get(id);if(!edge)return;
    edges.delete(id);retiring.add(edge);
    fade(edge.amp.gain,0,time);
    // Each callback owns the old edge, even if its ID is reused on the next edit.
    edge.timer=setTimeout(()=>detach(edge),24);
  }
  function add(path,initial=false){
    if(!path)return;
    const {id,from,targets}=path;
    const old=edges.get(id);
    if(old&&old.from===from&&old.targets.length===targets.length&&
       targets.every((t,i)=>t===old.targets[i])){
      if(old.key&&old.amount!==modDepth(path.link))depth(id,modDepth(path.link));
      return;
    }
    const amp=gain(initial?level(path):0);
    from.connect(amp);for(const target of targets)amp.connect(target);
    // Connect first, then schedule both sides on the same audio frame.
    const time=ctx.currentTime;
    if(old)remove(id,time);
    if(!initial)fade(amp.gain,level(path),time);
    edges.set(id,{...path,amp,amount:path.key?modDepth(path.link):null});
  }
  function reconcile(paths,initial,feed){
    // Prime the processor at unity before crossfading its output against the
    // old path. Ramping both new edges would multiply the ramps and dip.
    if(feed){
      const input=paths.find(p=>p.id===feed);
      if(input)add(input,true);
    }
    const keep=new Set(paths.map(p=>p.id));
    for(const id of edges.keys())if(!keep.has(id))remove(id);
    for(const path of paths)add(path,initial);
  }
  function depth(id,value){
    const edge=edges.get(id);
    if(edge?.key){
      edge.amount=value;
      const param=edge.amp.gain;
      param.cancelScheduledValues(ctx.currentTime);
      ramp(param,modulation[edge.key]*value/100);
    }
  }
  function clear(){
    for(const edge of edges.values())detach(edge);
    for(const edge of retiring)detach(edge);
    edges.clear();
  }
  return {edges,depth,reconcile,clear,add,remove,retiring};
}
function circuit(ctx,state,offline=false,offset=0,manual=false,options={}){
  const host=audioHost(ctx,state,offline,offset,options.muted||options.reset,options.volume);
  const {clock,bus}=host;clock.resuming=offset>0;
  const registry=instrumentRegistry(ctx,host,state),{nodes}=registry;
  const cables=audioCables(ctx,host),scopes=[];
  const music=musicRouter(ctx,nodes,clock);
  const player=manual?null:automationPlayer(ctx,clock,state,nodes,music,options.score);
  let bpm=state.bpm,first=true;
  function refreshRoutes(syncPlayer=true){
    const enabled=state.items.filter(m=>m.active);
    const links=[...state.links,...definitions(enabled).flatMap(m=>m.links||[])];
    music.reconcile(enabled,links);if(syncPlayer)player?.sync();
  }
  function reconcile(rewind=false,feed){
    const enabled=state.items.filter(m=>m.active);
    const links=[...state.links,...definitions(enabled).flatMap(m=>m.links||[])];
    const added=registry.reconcile(enabled);
    scopes.length=0;
    for(const [id,n] of nodes)if(n.an&&!n.sink)scopes.push(id);
    const tempo=bpm!==state.bpm;
    if(first)clock.rebase(offset,offline?0:options.reset ? .008 : .035);
    else if(rewind||state.bpm!==bpm){
      if(rewind)clock.rebase(0,.01);else clock.tempo();
      for(const n of nodes.values()){
        n.setBpm?.(state.bpm);
        if(rewind&&!added.includes(n))n.rewind?.(clock.timeAt(0));
      }
      bpm=state.bpm;
    }
    music.reconcile(enabled,links,first,rewind,tempo);
    player?.sync(first||rewind,tempo);
    cables.reconcile(audioPaths(enabled,links,nodes,bus),first,feed);
    if(offline&&first&&scopes.length){
      const merge=ctx.createChannelMerger(scopes.length);
      scopes.forEach((id,i)=>nodes.get(id).an.connect(merge,0,i));
      merge.connect(ctx.destination);
    }
    // A keyboard envelope can open a silent carrier even with transport stopped.
    const carriers=new Set();
    if(manual)for(const link of links){
      const env=nodes.get(link.from),voice=nodes.get(link.to);
      if(env?.item.type==='ahdsr'&&env.route&&link.port==='level'&&voice?.item.p.level===0)carriers.add(voice);
    }
    for(const n of added){
      if(manual&&n.gate&&!n.route&&!carriers.has(n))n.gate.gain.value=0;
      if(manual&&(patterns[n.item.type]||['noise','noisePro','ambience','white','pink','brown','lfo','smooth'].includes(n.item.type)))n.custom.mode('mute');
      n.start();
    }
    clock.resuming=false;
    if(!manual&&(!first||!options.score))clock.start();
    first=false;
  }
  reconcile();
  return {
    scopes,nodes,clock,host,cables,player,music,reconcile,refreshRoutes,keyDown:music.keyDown,
    update(id,k,v,robot=false){
      const n=nodes.get(id);
      if(!n){if(k==='depth')cables.depth(id,v);return}
      if(n.item.type==='rack'){reconcile();return}
      if(!robot&&player?.override(id,k,v))return;
      if(k==='freq'&&n.route)music.retune(n);
      else registry.update(n,k,v);
      if(isChoice(k)&&selectorSignals.get(n.item.type)!=='audio')refreshRoutes(false);
      else if(k==='mode'&&musicTypes.has(n.item.type))refreshRoutes();
    },
    fade(crossfade=false){
      music.stop();host.stop(crossfade);
      for(const n of nodes.values())n.release?.();
      setTimeout(cables.clear,100);
    }
  };
}
class Sound {
  constructor(state,notice){
    this.score={running:false,beat:0};this.offset=0;this.state=state;this.notice=notice;this.frozen=new Map();this.generation=0;
  }
  get powered(){return !!this.graph&&!this.suspended}
  position(){return this.graph?.clock.now()??this.offset}
  scoreLocation(){return scoreLocation(this.state,this.graph?.player?.clock.now()??this.score.beat)}
  scorePosition(){return this.scoreLocation().beat}
  moveScore(running,rewind=false){
    if(this.graph)this.graph.player.move(running,rewind);
    else{
      this.score.running=running;
      if(rewind)this.score.beat=0;
    }
  }
  volume=32;
  setVolume(value){
    this.volume=value;
    const host=this.graph?.host;
    if(host)host.ramp(host.level.gain,value/100);
  }
  exclusiveTrial(active){
    this.previewing=active;
    this.monitor(this.muted);
  }
  monitor(muted){
    this.muted=muted;
    if(this.graph){
      const gain=this.graph.host.master.gain;
      gain.cancelScheduledValues(this.ctx.currentTime);
      this.graph.host.ramp(gain,this.previewing||muted?0:1);
    }
  }
  async powerOff(){
    if(!this.powered)return;
    for(const n of this.graph.nodes.values())n.capture?.closeAll();
    paintInputs();
    await this.ctx.suspend();
    this.suspended=true;
    this.graph?.player?.reflect();
    this.offset=this.position();
  }
  resetStudio(){
    const old=this.graph;
    this.score.beat=0;this.score.resume=false;this.offset=0;this.frozen.clear();
    if(!old)return;
    old.player?.reflect();
    endKeyboardAudio();
    if(this.suspended){
      old.host.master.disconnect();old.fade();this.graph=null;
      return;
    }
    // A single reset replaces all delay lines, voices and phase origins.
    // Keep the old signal until the new sources share a start frame.
    const next=circuit(this.ctx,this.state,false,0,false,{reset:true,muted:this.muted||this.previewing,volume:this.volume,score:this.score});
    const edge=Math.max(this.ctx.currentTime,next.clock.timeAt(0));
    for(const [graph,to] of [[old,0],[next,this.previewing||this.muted?0:1]]){
      const p=graph.host.master.gain;
      p.cancelScheduledValues(edge);
      p.setValueAtTime(p.value,edge);
      p.linearRampToValueAtTime(to,edge+.006);
    }
    this.graph=next;old.fade(true);next.clock.start();
  }
  async start(){
    endKeyboardAudio();
    this.ctx ||= new (window.AudioContext||window.webkitAudioContext)();
    await this.ctx.resume();
    this.suspended=false;
    if(this.graph){
      this.graph.clock.start();return
    }
    this.graph=circuit(this.ctx,this.state,false,this.offset,false,{muted:this.muted||this.previewing,volume:this.volume,score:this.score});
    this.graph.clock.start();
    this.generation++;
  }
  stop(pause=false){
    endKeyboardAudio();
    const beat=this.position();
    this.graph?.player?.reflect();
    this.score={running:false,beat:0};this.suspended=false;
    this.offset=pause?beat:0;
    if(this.ctx?.state==="suspended")this.graph?.host.master.disconnect();
    this.graph?.fade();this.graph=null;
    if(this.state===state&&state.automation&&sessionStore.current?.()?.patch===state)sessionStore.saveCurrent();
    this.preview();
  }
  sync(rewind=false,feed){
    if(!this.graph){endKeyboardAudio();return this.preview()}
    this.graph.reconcile(rewind,feed);
  }
  cable(link,adding){
    if(!this.graph){endKeyboardAudio();return this.preview()}
    if(PMCore.portSignal(link.port)!=='audio')return this.graph.refreshRoutes();
    const {cables,nodes}=this.graph;
    if(adding)cables.add(cablePath(link,nodes));
    else cables.remove(link.id);
  }
  update(id,k,v,robot=false){
    if(this.graph)this.graph.update(id,k,v,robot);
    else if(keyboardGraph)keyboardGraph.update(id,k,v);
    else this.preview();
  }
  preview(){
    const generation=++this.generation;
    clearTimeout(this.timer);
    this.timer=setTimeout(async()=>{
      const count=leaves(this.state.items.filter(n=>n.active)).filter(n=>['scope','spectrum'].includes(n.type)).length;
      if(!count||this.graph)return;
      try{
        const ctx=new OfflineAudioContext(count,48000,48000);
        // A stopped scope shows the retained controls, not the next Play.
        const {scopes,nodes}=circuit(ctx,{...this.state,automation:undefined},true);
        await Promise.all([...nodes.values()].map(n=>n.prepared));
        if(generation!==this.generation||this.graph)return;
        const buf=await ctx.startRendering();
        if(generation!==this.generation)return;
        this.frozen=new Map(scopes.map((id,i)=>[id,buf.getChannelData(i).slice(-16384)]));
        this.repaint?.();
      }catch{this.notice(tr('nopreview'))}
    },35);
  }
  read(id){
    if(!this.graph)return this.frozen.get(id);
    const n=this.graph.nodes.get(id);
    if(!n?.an)return;
    n.an.getFloatTimeDomainData(n.samples);
    return n.samples;
  }
}
function drawScope(canvas, samples, p, rate, color){
  const W=Math.round(canvas.clientWidth*2),H=Math.round(canvas.clientHeight*2);
  if(!W||!H)return;
  if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H}
  const pen=canvas.getContext('2d');
  pen.clearRect(0,0,W,H);
  pen.strokeStyle=color;pen.lineWidth=4;pen.lineJoin='round';pen.beginPath();
  const length=Math.min(Math.floor(rate*p.time*.01),samples?samples.length-3:16380);
  let start=0;
  if(samples){
    const end=samples.length-length-2;
    start=end;
    let peak=0;
    for(let i=end-1;i>Math.max(1,end-5000);i--)peak=Math.max(peak,samples[i]);
    // Trigger on the rising edge that precedes a strong positive peak.
    let armed=false;
    for(let i=end-1;i>1;i--){
      if(samples[i]>.87*peak)armed=true;
      if(armed&&samples[i]<=0&&samples[i+1]>0){
        start=i-samples[i]/(samples[i+1]-samples[i]);break;
      }
    }
  }
  for(let x=0;x<=W;x++){
    const t=start+x/W*length,k=Math.floor(t);
    const a=samples?(samples[k]||0)*(1-t+k)+(samples[k+1]||0)*(t-k):0;
    pen.lineTo(x,H*(.5-a*.48*p.scale));
  }
  pen.stroke();
}

// Radix-2 FFT with a Hann window. Plot the same logarithmic bands when stopped.
function drawSpectrum(canvas,samples,params,rate,color){
 const w=canvas.clientWidth*2,h=canvas.clientHeight*2;
 if(!w||!h)return;
 if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
 const pen=canvas.getContext('2d');pen.clearRect(0,0,w,h);
 if(!samples)return;
 const N=4096,re=new Float32Array(N),im=new Float32Array(N);
 for(let i=0,j=0;i<N;i++){
  re[j]=samples[samples.length-N+i]*(.5-.5*Math.cos(2*Math.PI*i/(N-1)));
  let bit=N>>1;while(j&bit){j^=bit;bit>>=1}j|=bit;
 }
 for(let len=2;len<=N;len*=2){
  const half=len/2;
  for(let k=0;k<half;k++){
   const a=-2*Math.PI*k/len,cr=Math.cos(a),ci=Math.sin(a);
   for(let j=k;j<N;j+=len){
    const t=j+half,x=re[t]*cr-im[t]*ci,y=im[t]*cr+re[t]*ci;
    re[t]=re[j]-x;im[t]=im[j]-y;re[j]+=x;im[j]+=y;
   }
  }
 }
 pen.fillStyle=color;
 for(let i=0;i<64;i++){
  const bin=x=>Math.round(20*1000**(x/64)*N/rate);
  let mag=0;
  for(let k=bin(i);k<Math.max(bin(i)+1,bin(i+1))&&k<N/2;k++)mag=Math.max(mag,Math.hypot(re[k],im[k]));
  const y=Math.min(1,Math.max(0,1+20*Math.log10(mag*4/N*params.scale)/72))*h;
  pen.fillRect(i*w/64,h-y,w/64-2,y);
 }
}
