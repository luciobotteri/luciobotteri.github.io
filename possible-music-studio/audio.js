'use strict';
// A single signal graph serves both the silent preview and the running studio.
const shapes = ['sine','triangle','square','sawtooth'];
const modulation = {freq: 1000, level: 1, cutoff: 6000, volume: 1};
function circuit(ctx, state, offline = false, offset = 0) {
  const clock=timeline(ctx,state,offline,offset);
  const nodes = new Map(), depths = new Map(), scopes = [], sources = [];
  const gain = (v=1) => {const g=ctx.createGain();g.gain.value=v;return g};
  const bus = gain(), silent = gain(0), master = gain(0);
  const ramp=(param,v)=>offline ? param.value=v : param.setTargetAtTime(v,ctx.currentTime,.009);
  // Crossfade between the processed and dry paths. The dry taps precede
  // all input gains, so bypassing a mixer ignores every channel fader.
  function switchOutput(item,front,back){
    const ports=Object.keys(front.ins);
    const processed=gain(item.mode?0:1), dry=gain(item.mode==='bypass'?1:0), output=gain();
    back.out.connect(processed).connect(output);
    for(const k of ports){
      const tap=gain();
      tap.connect(front.ins[k]);tap.connect(dry);front.ins[k]=tap;
    }
    dry.connect(output);
    back.out=output;
    return mode=>{
      ramp(processed.gain,mode?0:1);
      ramp(dry.gain,mode==='bypass'?1:0);
    };
  }
  const enabled=state.items.filter(x=>x.active);
  const composites=definitions(enabled).filter(m=>m.type==='rack');
  const links=[...state.links,...composites.flatMap(m=>m.links)];
  for(const item of leaves(enabled)) {
    const n={params:{},ins:{},voices:[],transforms:{},custom:{},after:{}}, p=item.p;
    nodes.set(item.id,n);
    if(musicTypes.has(item.type)){
      musicTypes.get(item.type).build?.({ctx,item,n,gain,clock,sources});
    }else if(item.type==='osc'||item.type==='lfo'){
      const pitch=item.type==='osc'?'freq':'rate';
      n.out=gain(p.level/100);
      n.params.level=[n.out.gain];
      n.params[pitch]=[];
      for(const type of shapes){
        const oscillator=ctx.createOscillator(), amp=gain(type===p.shape?1:0);
        oscillator.type=type;
        oscillator.frequency.value=p[pitch];
        n.params[pitch].push(oscillator.frequency);
        oscillator.connect(amp).connect(n.out);
        n.voices.push({type,amp});
        sources.push(oscillator);
      }
    } else if(item.type==='mix'){
      n.out=gain();
      for(const ch of inputs(item)){
        n.ins[ch]=gain(p[ch]/100);
        n.ins[ch].connect(n.out);
        n.params[ch]=[n.ins[ch].gain];
      }
    } else if(!['scope','out','spectrum'].includes(item.type)){
      makeProcessor(ctx,item,n,gain,sources,ramp,state.bpm||120);
    } else {
      n.ins.in=gain(item.type==='out'?p.volume/100:1);
      n.an=ctx.createAnalyser();
      n.an.fftSize=item.type==='out'?1024:16384;
      n.samples=new Float32Array(n.an.fftSize);
      n.ins.in.connect(n.an);
      if(item.type==='out'){
        n.params.volume=[n.ins.in.gain];
        const gate=gain(item.mode==='mute'?0:1);
        n.an.connect(gate);
        n.sink=gate;
        n.custom.mode=mode=>ramp(gate.gain,mode==='mute'?0:1);
      }else{
        scopes.push(item.id); n.an.connect(silent);
      }
    }
    if(n.out)n.custom.mode=switchOutput(item,n,n);
  }
  wireMusic(ctx,enabled,links,nodes,clock,gain);
  // Composite endpoints are projections of the first and last nodes. Keep
  // internal connections on the original nodes, including their mode switches.
  for(const m of composites){
    const first=nodes.get(firstOf(m).id),last=nodes.get(lastOf(m).id);
    const proxy={ins:{...first.ins},params:{},out:last.out,custom:{}};
    for(const c of m.controls||[]){
      const {moduleId,parameter}=c.targets[0];
      if(hasModJack(m,c))proxy.params[c.id]=nodes.get(moduleId).params[parameter];
    }
    if(proxy.out)proxy.custom.mode=switchOutput(m,proxy,proxy);
    if(last.sink){
      const gate=gain(m.mode==='mute'?0:1);
      last.sink.connect(gate);last.sink=null;proxy.sink=gate;
      proxy.custom.mode=mode=>ramp(gate.gain,mode==='mute'?0:1);
    }
    nodes.set(m.id,proxy);
  }
  for(const n of nodes.values())n.sink?.connect(bus);
  for(const link of links){
    const from=nodes.get(link.from), to=nodes.get(link.to);
    if(!from?.out||!to||link.source||['notes','phrases'].includes(link.port))continue;
    if(to.ins[link.port]) from.out.connect(to.ins[link.port]);
    else if(to.params[link.port]){
      const amount=gain(modulation[modKey(link.port)]*(link.depth??50)/100);
      from.out.connect(amount);
      for(const target of to.params[link.port])amount.connect(target);
      depths.set(link.id,amount.gain);
    }
  }
  if(offline){
    // Separate mono channels keep independent probes isolated during rendering.
    const merge=ctx.createChannelMerger(scopes.length);
    scopes.forEach((id,i)=>nodes.get(id).an.connect(merge,0,i));
    merge.connect(ctx.destination);
  }else{
    const dc=ctx.createBiquadFilter();dc.type='highpass';dc.frequency.value=16;
    const limit=ctx.createWaveShaper();
    limit.curve=Float32Array.from({length:4097},(_,i)=>.68*Math.tanh((i/2048-1)*1.6));
    bus.connect(dc).connect(gain(.65)).connect(limit).connect(master).connect(ctx.destination);
    silent.connect(ctx.destination);
    ramp(master.gain,1);
  }
  const start=ctx.currentTime;
  sources.forEach(s=>s.loop&&s.pmPattern?s.start(start+(offline?0:.035),offset*s.pmPattern%2):s.start(start));
  clock.start();
  return {
    scopes, nodes, clock,
    update(id,k,v){
      if(k==='depth'&&depths.has(id)){const a=depths.get(id),l=links.find(x=>x.id===id);if(a&&l)ramp(a,modulation[modKey(l.port)]*v/100);return}
      const n=nodes.get(id);
      if(!n)return;
      if(n.custom[k]){n.custom[k](v);return}
      if(k==='shape')for(const voice of n.voices)ramp(voice.amp.gain,voice.type===v?1:0);
      else for(const param of n.params[k]||[])ramp(param,n.transforms[k]?n.transforms[k](v):[...channels,'level','volume'].includes(k)?v/100:v);
      n.after[k]?.(v);
    },
    fade(){
      clock.stop();
      ramp(master.gain,0);
      for(const node of nodes.values())clearTimeout(node.timer);
      for(const o of sources)o.stop(ctx.currentTime+.065);
      setTimeout(()=>{master.disconnect();silent.disconnect()},100);
    }
  };
}
class Sound {
  constructor(state,notice){
    this.offset=0;this.state=state;this.notice=notice;this.frozen=new Map();this.generation=0;
  }
  position(){return this.graph?.clock.now()??this.offset}
  async start(){
    this.ctx ||= new (window.AudioContext||window.webkitAudioContext)();
    await this.ctx.resume();
    this.graph=circuit(this.ctx,this.state,false,this.offset);
    this.generation++;
  }
  stop(pause=false){
    this.offset=pause?this.position():0;
    this.graph?.fade();this.graph=null;
    this.preview();
  }
  sync(rewind=false){
    if(!this.graph)return this.preview();
    const previous=this.graph;
    this.graph=circuit(this.ctx,this.state,false,rewind?0:this.position());
    previous.fade();
  }
  update(id,k,v){
    if(this.graph)this.graph.update(id,k,v);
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
        const {scopes}=circuit(ctx,this.state,true);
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
