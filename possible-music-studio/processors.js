'use strict';
// Reproducible noise and impulse responses keep offline and live signals consistent.
function randomSource(seed){
 return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2147483648-1};
}
function noiseBuffer(ctx,type,id){
 const buf=ctx.createBuffer(1,ctx.sampleRate*3,ctx.sampleRate),data=buf.getChannelData(0),rand=randomSource(id);
 let a=0,b=0,c=0;
 for(let i=0;i<data.length;i++){
  const w=rand();
  if(type==='white')data[i]=w;
  else if(type==='pink'){
    a=.99765*a+w*.099046;b=.963*b+w*.296516;c=.57*c+w*1.05269;
    data[i]=(a+b+c+w*.1848)*.21;
  }else{a=(a+.02*w)/1.02;data[i]=3.5*a}
 }
 return buf;
}
function impulse(ctx,seconds){
 const rand=randomSource(877);
 const buf=ctx.createBuffer(2,Math.floor(ctx.sampleRate*seconds),ctx.sampleRate);
 for(let c=0;c<2;c++){
  const data=buf.getChannelData(c);
  for(let i=0;i<data.length;i++)data[i]=rand()*Math.exp(-6*i/data.length);
 }
 return buf;
}
function distortion(type,p){
 return Float32Array.from({length:8193},(_,i)=>{
  const x=i/4096-1;
  if(type==='crush'){const steps=2**(p.bits-1);return Math.round(x*steps)/steps}
  if(type==='fuzz')return Math.max(-1,Math.min(1,x*(1+p.drive*.45)))*.57;
  return Math.tanh(x*(1+p.drive*.08))*.78;
 });
}
function percussion(ctx,type,step){
 // At 120 BPM the eight eighth notes occupy two seconds.
 const sr=ctx.sampleRate,buf=ctx.createBuffer(1,2*sr,sr),data=buf.getChannelData(0);
 const rand=randomSource(step+35),tau=Math.PI*2;
 let previous=0;
 for(let i=0;i<sr*.48;i++){
  const t=i/sr,w=rand(),hi=w-previous;
  previous=w;
  const sine=f=>Math.sin(tau*t*f);
  let y=0;
  switch(type){
   case 'kick':y=Math.sin(tau*(49*t+4.4*(1-Math.exp(-37*t))))*Math.exp(-9*t);break;
   case 'snare':y=.48*sine(186)*Math.exp(-22*t)+.64*w*Math.exp(-14*t);break;
   case 'hat':y=.43*hi*Math.exp(-42*t);break;
   case 'clap':y=.52*hi*(t<.046?Math.exp(-140*(t%.015)):Math.exp(-17*(t-.046)));break;
   case 'tom':y=.84*Math.sin(tau*(118*t+1.6*(1-Math.exp(-34*t))))*Math.exp(-11*t);break;
   case 'bell':y=.42*(Math.sign(sine(540))+.8*Math.sign(sine(800)))*Math.exp(-13*t);break;
   case 'arp':{
    const f=220*2**([0,3,7,10,12,10,7,3][step]/12);
    y=(.68*sine(f)+.17*sine(f*2))*Math.min(1,t*120)*Math.exp(-8*t);
   }
  }
  data[(i+Math.round(sr*step/4))%data.length]=y*Math.min(1,(.48-t)*110);
 }
 return buf;
}
function makeProcessor(ctx,item,n,gain,sources,ramp,bpm=120){
 const type=item.type,p=item.p;
 const bind=(key,param,convert=v=>v)=>{
  param.value=convert(p[key]);
  (n.params[key] ||= []).push(param);
  if(convert)n.transforms[key]=convert;
 };
 const oscillator=(shape,freq)=>{
  const o=ctx.createOscillator();o.type=shape;o.frequency.value=freq;sources.push(o);return o;
 };
 const pct=v=>v/100;
 if(type==='pulseOsc'||type==='operator'){
  const o=oscillator(type==='operator'?'sine':'triangle',p.freq);
  bind('freq',o.frequency);n.out=gain();bind('level',n.out.gain,pct);
  if(type==='operator'){
   // Detune scales the whole frequency sum. Compensate FM so the panel
   // deviation remains in output Hz even when the ratio changes.
   const trim=gain(1/p.fmRatio);
   o.detune.value=1200*Math.log2(p.fmRatio);
   n.bindings.fmRatio=[{param:o.detune,convert:v=>1200*Math.log2(v)},{param:trim.gain,convert:v=>1/v}];
   const fm=n.ins.fmIn=gain();bind('deviation',fm.gain);fm.connect(trim).connect(o.frequency);
   o.connect(n.out);
  }else{
   const bias=ctx.createConstantSource();sources.push(bias);
   bind('duty',bias.offset,v=>v/50-1);
   const limit=ctx.createWaveShaper();limit.curve=new Float32Array([-.9,0,.9]);
   const comparator=ctx.createWaveShaper();comparator.oversample='2x';
   comparator.curve=Float32Array.from({length:2049},(_,i)=>Math.tanh((i-1024)/12));
   const dc=ctx.createBiquadFilter();dc.type='highpass';dc.frequency.value=12;
   bias.connect(gain(1/.9)).connect(limit).connect(comparator);
   o.connect(comparator);comparator.connect(dc).connect(n.out);
  }
  return;
 }
 if(type==='smooth'){
  const rand=randomSource(3791+item.id),points=Array.from({length:2048},()=>rand());
  // Resample each 128-frame transition to the chosen glide time.
  const buffer=ctx.createBuffer(1,points.length*128,8192),data=buffer.getChannelData(0);
  for(let i=0;i<data.length;i++){
   const k=i>>7,t=(i%128)/128;
   data[i]=points[k]+(points[(k+1)%points.length]-points[k])*t*t*(3-2*t);
  }
  const src=ctx.createBufferSource();src.loop=true;src.buffer=buffer;sources.push(src);
  n.out=gain();src.connect(n.out);bind('level',n.out.gain,pct);bind('period',src.playbackRate,v=>1/(64*v));return;
 }
 if(type in patterns){
  n.out=gain();bind('level',n.out.gain,pct);
  const gates=[],run=gain(item.paused?0:1);
  run.connect(n.out);
  let paused=!!item.paused;
  for(let i=0;i<8;i++){
   const player=ctx.createBufferSource(),gate=gain(p.pattern&(1<<i)?1:0);
   player.buffer=percussion(ctx,type,i);player.loop=true;
   player.pmPattern=p.tempo/240;
   bind('tempo',player.playbackRate,v=>paused?0:v/120*bpm/120);
   player.connect(gate).connect(run);sources.push(player);gates.push(gate);
  }
  n.setBpm=value=>{
   bpm=value;
   for(const rate of n.params.tempo){
    rate.cancelScheduledValues(ctx.currentTime);
    rate.setValueAtTime(paused?0:p.tempo/120*bpm/120,ctx.currentTime);
   }
  };
  // Buffer sources are one-shot. On an explicit rewind replace only the
  // eight legacy players, retaining the buffers, faders and downstream FX.
  n.rewind=when=>{
   for(const [i,old] of sources.entries()){
    const src=ctx.createBufferSource();
    src.buffer=old.buffer;src.loop=true;src.pmPattern=p.tempo/240;
    src.playbackRate.value=paused?0:p.tempo/120*bpm/120;
    old.stop(when);src.connect(gates[i]);src.start(when);
    sources[i]=src;n.params.tempo[i]=src.playbackRate;
   }
  };
  n.runPattern=(reset,when)=>{
   const changed=paused!==!!item.paused;
   paused=!!item.paused;
   const at=paused?ctx.currentTime:Math.max(ctx.currentTime,when);
   if(changed){
    run.gain.cancelScheduledValues(ctx.currentTime);
    run.gain.setTargetAtTime(paused?0:1,at,.003);
    for(const rate of n.params.tempo){
     rate.cancelScheduledValues(ctx.currentTime);
     rate.setValueAtTime(paused?0:p.tempo/120*bpm/120,at);
    }
   }
   if(reset)n.rewind(at);
  };
  n.custom.tempo=v=>{if(!paused)for(const rate of n.params.tempo)ramp(rate,v/120*bpm/120)};
  n.custom.pattern=bits=>gates.forEach((g,i)=>ramp(g.gain,bits&(1<<i)?1:0));return;
 }
 if(type==='noise'||type==='noisePro'){
  n.out=gain();bind('level',n.out.gain,pct);
  const pro=type==='noisePro',join=ctx.createChannelMerger(2);
  const sum=n.out;
  for(let side=0;side<(pro?2:1);side++){
   const mix=gain();
   ['white','pink','brown'].forEach((colour,i)=>{
    const src=ctx.createBufferSource(),fader=gain();
    src.buffer=noiseBuffer(ctx,colour,item.id+side*12347+i*(pro?713:0));
    src.loop=true;sources.push(src);src.connect(fader).connect(mix);
    if(pro)bind(colour+'Mix',fader.gain,pct);
    else bind('noiseColour',fader.gain,v=>v===i?1:0);
   });
   if(!pro){mix.connect(sum);continue}
   for(let c=0;c<2;c++){
    const a=gain(),convert=v=>.5+(side===c?1:-1)*v/200;
    a.gain.value=convert(p.width);
    (n.bindings.width??=[]).push({param:a.gain,convert});
    mix.connect(a).connect(join,0,c);
   }
  }
  if(!pro){
   n.bindings.noiseColour=n.params.noiseColour.map((param,i)=>({param,convert:v=>v===i?1:0}));
   return;
  }
  const low=ctx.createBiquadFilter(),high=ctx.createBiquadFilter(),pulse=gain(1-p.swell/200),amount=gain();
  high.type='highpass';low.type='lowpass';bind('floorHz',high.frequency);bind('ceilingHz',low.frequency);
  const lfo=oscillator('sine',p.rate);bind('rate',lfo.frequency);
  amount.gain.value=p.swell/200;
  n.bindings.swell=[{param:amount.gain,convert:v=>v/200},{param:pulse.gain,convert:v=>1-v/200}];
  lfo.connect(amount).connect(pulse.gain);
  join.connect(high).connect(low).connect(pulse).connect(n.out);return;
 }
 if(type==='ambience'){
  n.out=gain();bind('level',n.out.gain,pct);
  createSoundscape(ctx,item,n,gain,sources,bind);return;
 }
 if(['pink','white','brown'].includes(type)){
  const src=ctx.createBufferSource();src.loop=true;src.buffer=noiseBuffer(ctx,type,item.id);
  n.out=gain();bind('level',n.out.gain,pct);src.connect(n.out);sources.push(src);return;
 }
 if(['organ','bass','unison','pad','fm'].includes(type)){
  n.out=gain(.55);
  if('level' in p)bind('level',n.out.gain,pct);
  const voice=(shape,ratio,vol)=>{
    const o=oscillator(shape,p.freq);
    bind('freq',o.frequency);
    o.detune.value=1200*Math.log2(ratio);
    const fader=gain(typeof vol==='number'?vol:1);
    if(typeof vol==='string')bind(vol,fader.gain,pct);
    o.connect(fader).connect(n.out);
    return o;
  };
  if(type==='fm'){
   const carrier=voice('sine',1,1),mod=oscillator('sine',p.freq),amount=gain(p.index*p.freq);
   bind('freq',mod.frequency);mod.detune.value=1200;
   mod.connect(amount).connect(carrier.frequency);
   n.custom.index=v=>ramp(amount.gain,v*p.freq);
   n.after.freq=v=>ramp(amount.gain,p.index*v);
   bind('fmRatio',mod.detune,v=>1200*Math.log2(v));
  }else if(type==='unison'){
   const stack=[-1,0,1].map(()=>voice(p.shape,1,.33));
   n.bindings.spread=stack.map((o,i)=>{
    o.detune.value=p.spread*(i-1);
    return {param:o.detune,convert:v=>v*(i-1)};
   });
   n.custom.shape=value=>{for(const o of stack)o.type=value};
  }else if(type==='organ'){
   for(const r of [1,2,3,4,6,8])voice('sine',r,'organ'+r);
  }else if(type==='bass'){
   voice('square',.5,'bassSquare');voice('sawtooth',1,'bassSaw');voice('sine',.5,'bassSub');
  }else{
   voice('triangle',1,.25);
   for(const k of ['intervalA','intervalB','intervalC'])bind(k,voice('triangle',1,.25).detune,v=>100*v);
  }
  return;
 }
 const input=n.ins.in=gain(),output=n.out=gain();
 if(type==='tape'||type==='tapePro')return makeTape(ctx,item,n,gain,sources,input,output);
 if(type==='ladder'){
  // Factor the linear ladder denominator (1+s)^4 + K into conjugate
  // pole pairs. Detune moves both pairs relative to the modulated cutoff.
  const pre=gain(),clip=ctx.createWaveShaper();
  clip.oversample='2x';clip.curve=Float32Array.from({length:4097},(_,i)=>Math.tanh((i-2048)/512));
  bind('drive',pre.gain,v=>.25*2**(v/28));
  input.connect(pre).connect(clip);
  const compensation=gain();clip.connect(compensation);
  const a=v=>.96*v/100;
  n.bindings.feedback=[{param:compensation.gain,convert:v=>1+4*a(v)**4}];
  let prev=compensation;
  for(const sign of [1,-1]){
   const f=ctx.createBiquadFilter(),radius=v=>Math.hypot(1+sign*a(v),a(v));
   bind('cutoff',f.frequency);
   n.bindings.feedback.push({param:f.detune,convert:v=>1200*Math.log2(radius(v))},
    {param:f.Q,convert:v=>20*Math.log10(radius(v)/(2*(1+sign*a(v))))});
   prev.connect(f);prev=f;
  }
  for(const b of n.bindings.feedback)b.param.value=b.convert(p.feedback);
  const safety=ctx.createWaveShaper();safety.curve=Float32Array.from({length:2049},(_,i)=>Math.tanh((i-1024)/512));
  prev.connect(gain(.42)).connect(safety).connect(output);return;
 }
 if(type in filters){
  const f=ctx.createBiquadFilter();f.type=filters[type];
  if('cutoff' in p){
   bind('cutoff',f.frequency);
   bind('res',f.Q,type==='high'||type==='filter'?v=>v:v=>10**(v/20));
  }else{bind('center',f.frequency);bind('boost',f.gain);f.Q.value=1.2}
  input.connect(f).connect(output);return;
 }
 if(type==='compress'||type==='limit'){
  const c=ctx.createDynamicsCompressor();bind('threshold',c.threshold);
  if(type==='limit'){
   c.ratio.value=20;c.knee.value=0;c.attack.value=.001;bind('release',c.release,v=>v/1000);
  }else{c.knee.value=10;bind('ratio',c.ratio)}
  input.connect(c).connect(output);return;
 }
 if(['gain','invert','stereo'].includes(type)){
  const stage=type==='stereo'?ctx.createStereoPanner():gain();
  if(type==='stereo')bind('pan',stage.pan,pct);
  if(type==='gain')bind('boost',stage.gain,v=>10**(v/20));
  if(type==='invert')bind('level',stage.gain,v=>-v/100);
  input.connect(stage).connect(output);return;
 }
 const wet=gain(1);
 wet.connect(output);
 if('wet' in p){
  const dry=gain(1-pct(p.wet));input.connect(dry).connect(output);
  wet.gain.value=pct(p.wet);
  n.bindings.wet=[{param:dry.gain,convert:v=>1-pct(v)},{param:wet.gain,convert:pct}];
 }
 if(['vinylBasic','vinyl','granular','verbPro'].includes(type)){
  makeTexture(ctx,item,n,gain,sources,input,wet);return;
 }
 if(type==='dualRing'){
  const product=gain(0);n.ins.carrier=gain();n.ins.carrier.connect(product.gain);
  input.connect(product).connect(wet);return;
 }
 if(type==='spring'){
  const tank=ctx.createConvolver(),sr=ctx.sampleRate,ir=ctx.createBuffer(2,Math.ceil(sr*2.7),sr);
  // Dispersive returns along two springs with unequal round trips.
  for(let ch=0;ch<2;ch++){
   const data=ir.getChannelData(ch),rand=randomSource(79+ch);
   for(const trip of [.043,.061]){
    for(let n=0;n*trip<2.6;n++){
     const start=Math.floor(sr*((n+.5)*trip*(1+ch*.012))),span=.048+.003*n;
     let phase=0;
     for(let j=0;j<sr*span&&j+start<data.length;j++){
      const t=j/(sr*span);
      phase+=2*Math.PI*(220+4900*Math.exp(-5*t))/sr;
      data[start+j]+=(Math.sin(phase)+.35*rand())*Math.sin(Math.PI*t)*Math.exp(-n*trip*2.7);
     }
    }
   }
  }
  tank.buffer=ir;
  const tone=ctx.createBiquadFilter();bind('springTone',tone.frequency);
  input.connect(tank).connect(tone).connect(wet);return;
 }
 if(type==='verb'){
  const reverb=ctx.createConvolver();reverb.buffer=impulse(ctx,p.size);
  input.connect(reverb).connect(wet);
  n.custom.size=v=>{clearTimeout(n.timer);n.timer=setTimeout(()=>{reverb.buffer=impulse(ctx,v)},85)};return;
 }
 if(type==='echo'||type==='slap'){
  const d=ctx.createDelay(1.2);bind('delay',d.delayTime,v=>v/1000);
  const tap=delay=>input.connect(delay).connect(wet);
  tap(d);n.bindings.delay=audioBindings(n,'delay');
  // Finite taps avoid feedback loops and allow the graph to release immediately.
  if(type==='echo'){
   for(let i=2;i<=6;i++){
    const tapDelay=ctx.createDelay(7);tapDelay.delayTime.value=p.delay*i/1000;
    input.connect(tapDelay).connect(gain(.49**(i-1))).connect(wet);
    n.bindings.delay.push({param:tapDelay.delayTime,convert:v=>v*i/1000});
   }
  }
  return;
 }
 if(type==='ring'){
  const carrier=oscillator('sine',p.freq),stage=gain(0);
  bind('freq',carrier.frequency);carrier.connect(stage.gain);input.connect(stage).connect(wet);return;
 }
 if(['saturate','fuzz','crush'].includes(type)){
  const shaper=ctx.createWaveShaper();shaper.curve=distortion(type,p);
  n.custom[type==='crush'?'bits':'drive']=()=>{shaper.curve=distortion(type,p)};
  input.connect(shaper).connect(wet);return;
 }
 const mod=oscillator('sine',p.rate),amount=gain();bind('rate',mod.frequency);mod.connect(amount);
 if(type==='autopan'){
   const pan=ctx.createStereoPanner();bind('depth',amount.gain,pct);
   amount.connect(pan.pan);input.connect(pan).connect(wet);
 }else if(type==='tremolo'){
   const stage=gain(1-p.depth/200);bind('depth',amount.gain,v=>v/200);
   n.bindings.depth=[...audioBindings(n,'depth'),{param:stage.gain,convert:v=>1-v/200}];
   amount.connect(stage.gain);
   input.connect(stage).connect(wet);
 }else if(type==='phaser'){
   let stage=input;
   bind('depth',amount.gain,v=>v*6);
   for(const f of [680,940,1400,2200]){
    const a=ctx.createBiquadFilter();a.type='allpass';a.frequency.value=f;
    amount.connect(a.frequency);stage=stage.connect(a);
   }
   input.connect(gain(.5)).connect(output);stage.connect(gain(.5)).connect(wet);
 }else{
   const d=ctx.createDelay(.1),duration={chorus:.018,flanger:.003,vibrato:.007}[type];
   d.delayTime.value=duration;
   bind('depth',amount.gain,v=>duration*.8*pct(v));amount.connect(d.delayTime);
   if(type!=='vibrato'){input.connect(gain(.55)).connect(output);wet.gain.value=.45}
   input.connect(d).connect(wet);
 }
}

// Wear moves the same eight controls as Tape Pro. Every mapping is affine
// so panel gestures and scheduled linear ramps use identical units.
function makeTape(ctx,item,n,gain,sources,input,output){
 function bind(key,param,amount,base=0){
  const control=item.type==='tape'?'wear':key,convert=v=>base+amount*v/100;
  param.value=convert(item.p[control]);
  (n.bindings[control]??=[]).push({param,convert});
 }
 function loop(buffer){
  const src=ctx.createBufferSource();
  src.buffer=buffer;src.loop=true;sources.push(src);return src;
 }
 input.channelCount=2;input.channelCountMode='explicit';
 const dry=gain(),colour=gain(),shape=ctx.createWaveShaper(),tone=ctx.createBiquadFilter();
 shape.curve=Float32Array.from({length:4097},(_,i)=>.65*Math.tanh(2.6*(i/2048-1)));
 shape.oversample='none';
 bind('saturation',dry.gain,-1,1);bind('saturation',colour.gain,1);
 tone.type='highshelf';tone.frequency.value=3100;bind('dullness',tone.gain,-18);
 input.connect(dry).connect(tone);input.connect(shape).connect(colour).connect(tone);

 // Non-negative, slowly varying read delay. Zero depth means zero delay.
 const transport=ctx.createDelay(.05);
 tone.connect(transport);
 function motion(key,depth,freqs){
  const mix=gain(),dc=ctx.createConstantSource();
  dc.offset.value=1;sources.push(dc);dc.connect(mix);
  freqs.forEach((hz,i)=>{
   const osc=ctx.createOscillator();osc.frequency.value=hz;sources.push(osc);
   osc.connect(gain([.58,.27,.15][i])).connect(mix);
  });
  bind(key,mix.gain,depth);mix.connect(transport.delayTime);
 }
 motion('wow',.008,[.54,.87,1.31]);motion('flutter',.00042,[6.7,10.9,14.4]);

 const noise=ctx.createBuffer(2,ctx.sampleRate*3,ctx.sampleRate),rand=randomSource(3847);
 for(let c=0;c<2;c++){
  const data=noise.getChannelData(c);
  for(let i=0;i<data.length;i++)data[i]=rand();
 }
 const hp=ctx.createBiquadFilter(),hiss=gain(),level=gain();
 hp.type='highpass';hp.frequency.value=1800;bind('hiss',hiss.gain,.012);
 transport.connect(level);loop(noise).connect(hp).connect(hiss).connect(level);
 // Short smooth losses of contact, with silence at both loop boundaries.
 const dips=ctx.createBuffer(1,8000*23,8000),data=dips.getChannelData(0),depth=gain();
 for(let i=4800;i<data.length-1000;i+=Math.floor(15200+rand()*10500)){
  const length=Math.floor(500+rand()*350),amount=.68+.3*rand();
  for(let j=0;j<length;j++)data[i+j]=-amount*Math.sin(Math.PI*j/length)**2;
 }
 bind('dropouts',depth.gain,1);loop(dips).connect(depth).connect(level.gain);

 const split=ctx.createChannelSplitter(2),join=ctx.createChannelMerger(2),lfo=ctx.createOscillator();
 lfo.frequency.value=.23;sources.push(lfo);level.connect(split);
 for(let c=0;c<2;c++){
  const side=gain(),balance=gain(),direct=gain(),cross=gain();
  bind('drift',balance.gain,c?.22:-.22);lfo.connect(balance).connect(side.gain);
  bind('bleed',direct.gain,-.32,1);bind('bleed',cross.gain,.32);
  split.connect(side,c);side.connect(direct).connect(join,0,c);side.connect(cross).connect(join,0,1-c);
 }
 join.connect(output);
}

// Native audio nodes run independently of pointer events and animation frames.
function makeTexture(ctx,item,n,gain,sources,input,wet){
 const random=randomSource(2713+item.id);
 const vinylScale={dust:1,scratch:.45,rumble:.62,warp:.54,groove:.8};
 function bind(key,param,convert){
  if(item.type==='vinylBasic'&&Object.hasOwn(vinylScale,key)){
   const fn=convert,scale=vinylScale[key];key='discWear';convert=v=>fn(v*scale);
  }
  param.value=convert(item.p[key]);
  (n.bindings[key]??=[]).push({param,convert});
 }
 function loop(data,rate){
  const b=ctx.createBuffer(1,data.length,rate);b.getChannelData(0).set(data);
  const s=ctx.createBufferSource();s.buffer=b;s.loop=true;sources.push(s);return s;
 }
 function modulate(hz,key,amount,param){
  const o=ctx.createOscillator(),depth=gain();
  o.frequency.value=hz;o.connect(depth).connect(param);sources.push(o);
  bind(key,depth.gain,v=>v*amount/100);
 }
 if(item.type==='vinyl'||item.type==='vinylBasic'){
  const delay=ctx.createDelay(.04),shelf=ctx.createBiquadFilter();
  if(item.type==='vinylBasic')bind('discWear',delay.delayTime,v=>v*.00008);
  else delay.delayTime.value=.008;
  modulate(1/1.8,'warp',.004,delay.delayTime);
  shelf.type='highshelf';shelf.frequency.value=2800;bind('groove',shelf.gain,v=>-.19*v);
  input.connect(delay).connect(shelf).connect(wet);
  // One periodic defect and independent irregular contact noise.
  for(const [key,seconds,count] of [['scratch',1.8,1],['dust',11,204]]){
   const data=new Float32Array(24000*seconds);
   for(let j=0;j<count;j++){
    const start=count===1?3400:Math.floor((random()+1)*.5*(data.length-240));
    const a=count===1?.19:.115*random()**3;
    for(let i=0;i<220;i++)data[start+i]+=a*random()*Math.exp(-i/(count===1?38:9));
   }
   const level=gain();loop(data,24000).connect(level).connect(wet);bind(key,level.gain,v=>v/100);
  }
  const rumble=ctx.createBiquadFilter(),level=gain();
  rumble.type='bandpass';rumble.frequency.value=47;rumble.Q.value=1.5;
  loop(Float32Array.from({length:81920},random),8192).connect(rumble).connect(level).connect(wet);
  bind('rumble',level.gain,v=>v*.0028);return;
 }
 if(item.type==='granular'){
  // Four Hann windows, staggered by a quarter grain. A delay ramp with
  // slope 1 - pitchRatio reads the live input at the desired pitch.
  const frames=512,cycles=61;
  for(let j=0;j<4;j++){
   const win=[],phase=[],offset=[],delay=ctx.createDelay(3.2);
   let location=(1+random())*.5;
   for(let i=0;i<frames*cycles;i++){
    const t=((i+j*frames/4)%frames)/frames;
    if(!t)location=(1+random())*.5;
    win.push(.25-.25*Math.cos(2*Math.PI*t));phase.push(t);offset.push(location);
   }
   const control=data=>{
    const s=loop(data,8192);
    bind('grainMs',s.playbackRate,v=>62.5/v);return s;
   };
   const pitch=gain(),duration=gain(),scatter=gain(),windowGain=gain(0),pan=ctx.createStereoPanner();
   control(win).connect(windowGain.gain);
   control(phase).connect(pitch).connect(duration).connect(delay.delayTime);
   control(offset).connect(scatter).connect(delay.delayTime);
   bind('historyMs',delay.delayTime,v=>.405+v/1000);
   bind('grainMs',duration.gain,v=>v/1000);
   bind('grainPitch',pitch.gain,v=>1-2**(v/12));
   bind('scatter',scatter.gain,v=>v*.008);
   bind('grainPan',pan.pan,v=>[-1,.35,1,-.35][j]*v/100);
   input.connect(delay).connect(windowGain).connect(pan).connect(wet);
  }
  return;
 }
 // Four independent damped combs. Keep movement outside the feedback
 // paths so changing it cannot inject energy back into the room.
 const start=ctx.createDelay(.3);input.connect(start);bind('preDelay',start.delayTime,v=>v/1000);
 const feed=gain(.45),early=gain(),direct=gain();
 start.connect(direct).connect(feed);bind('diffusion',direct.gain,v=>1-v/100);
 let smear=start;
 for(const ms of [3.7,6.1,11.3,17.9]){
  const tap=ctx.createDelay(.08);
  bind('room',tap.delayTime,v=>ms*(.25+v*.017)/1000);
  smear.connect(tap);
  const sum=gain();tap.connect(gain(.65)).connect(sum);smear.connect(gain(.35)).connect(sum);
  smear=sum;
 }
 smear.connect(early).connect(feed);bind('diffusion',early.gain,v=>v/100);
 const times=[.0371,.0437,.0533,.0617];
 const lines=times.map((sec,i)=>{
  const d=ctx.createDelay(.1),tone=ctx.createBiquadFilter(),loss=gain(),pan=ctx.createStereoPanner();
  d.delayTime.value=sec;
  tone.type='lowpass';tone.Q.value=-6;
  bind('damping',tone.frequency,v=>18000*2**(-v/21));
  bind('tail',loss.gain,v=>Math.min(.995,10**(-3*sec/v)));
  bind('width',pan.pan,v=>(i%2?1:-1)*v/100);
  const guard=ctx.createWaveShaper();
  guard.curve=Float32Array.from({length:4097},(_,k)=>Math.tanh(k/2048-1));
  feed.connect(d);d.connect(tone).connect(loss).connect(guard).connect(d);
  const driftDelay=ctx.createDelay(.02);driftDelay.delayTime.value=.004;
  modulate(.13+i*.057,'motion',.0012,driftDelay.delayTime);
  const diffuse=ctx.createBiquadFilter();diffuse.type='allpass';diffuse.frequency.value=370+i*331;
  tone.connect(driftDelay).connect(diffuse).connect(gain(.42)).connect(pan).connect(wet);
  return guard;
 });
 n.dispose=()=>lines.forEach(guard=>guard.disconnect());
}

// Continuous carriers, filtered noise and synthetic control voltages.
// Pace affects the envelopes only. The pitch of the engines stays independent.
function createSoundscape(ctx,item,n,gain,sources,bind){
 const rnd=randomSource(923+item.id);
 const bed=gain(),detail=gain();
 for(const [bus,key] of [[bed,'bedMix'],[detail,'detailMix']]){
  bind(key,bus.gain,v=>v/100);bus.connect(n.out);
 }
 function loop(data,rate){
  const src=ctx.createBufferSource();
  src.buffer=ctx.createBuffer(1,data.length,rate);src.buffer.copyToChannel(data,0);
  src.loop=true;sources.push(src);return src;
 }
 function noise(seconds){
  return loop(Float32Array.from({length:seconds*24000},rnd),24000);
 }
 function tone(hz){
  const o=ctx.createOscillator();o.frequency.value=hz;sources.push(o);return o;
 }
 function filter(src,hz,q=1,type='bandpass'){
  const f=ctx.createBiquadFilter();f.type=type;f.frequency.value=hz;f.Q.value=q;
  return src.connect(f);
 }
 const air=noise(5),grit=noise(7),slow=noise(11);
 const low=filter(slow,180,.7,'lowpass');
 const swells=(hz,depth)=>t=>1-depth/2+depth/2*Math.sin(2*Math.PI*hz*t);
 function events(seconds,count,decay){
  // Sparse independent impulses with exponential tails, at control rate.
  const a=new Float32Array(seconds*2048);
  for(let j=0;j<count;j++){
   const start=Math.floor((rnd()+1)*.5*a.length),amp=.2+.8*rnd()**2;
   for(let i=0;i<decay*2048*6;i++)a[(start+i)%a.length]+=amp*Math.exp(-i/(decay*2048));
  }
  return t=>a[Math.floor(t*2048)%a.length];
 }
 function layer(scene,source,bus,level,env,seconds=8,pan=0){
  const gate=gain(),a=gain(level);
  const convert=v=>v===scene?level:0;
  a.gain.value=convert(item.p.environment);
  (n.bindings.environment??=[]).push({param:a.gain,convert});
  source.connect(gate).connect(a);
  if(pan){const side=ctx.createStereoPanner();side.pan.value=pan;a.connect(side).connect(bus)}
  else a.connect(bus);
  if(!env)return;
  gate.gain.value=0;
  // 4x oversampling of control signals keeps Web Audio's minimum rate.
  const data=Float32Array.from({length:seconds*2048},(_,i)=>env(i/2048));
  const lfo=loop(data,8192);
  bind('pace',lfo.playbackRate,v=>v/4);lfo.connect(gate.gain);
 }
 // Rain on two surfaces, surf with an aerated crest, and a crackling fire.
 layer(0,filter(air,2200,.5),bed,.58,swells(.125,.25));
 layer(0,filter(grit,3700,3),detail,1.3,events(9,280,.022),9,-.6);
 layer(0,filter(slow,1020,6),detail,2,events(11,154,.038),11,.62);
 const tide=swells(.125,.94);
 layer(1,filter(grit,325,.65),bed,1.9,tide);
 layer(1,filter(air,2600,.45),detail,.78,t=>tide(t-.84)**3,8,.35);
 layer(1,low,bed,1.4,swells(1/13,.84),13,-.34);
 layer(2,filter(grit,410,.42),bed,.87,swells(.625,.38));
 layer(2,filter(air,4100,1.8),detail,1.55,events(7,102,.006),7,.35);
 layer(2,low,detail,3,events(11,46,.045),11,-.38);
 // Wind and a narrow whistle. Rails repeat in pairs over wheel rumble.
 layer(3,filter(air,500,.64),bed,1.4,swells(1/9,.92),9);
 layer(3,filter(grit,795,25),detail,2.1,swells(1/7,.96),7,-.46);
 layer(3,filter(slow,420,18),detail,2.6,swells(1/11,.92),11,.48);
 layer(4,low,bed,2.8,swells(2,.21));
 layer(4,tone(68),bed,.08);
 for(const [offset,hz] of [[0,480],[.13,850]]){
  layer(4,filter(grit,hz,1),detail,2.8,t=>Math.exp(-((t+.6-offset)%.6)*27),6,offset ? .45:-.45);
 }
 // Engine harmonics and the slow beating of two slightly different turbines.
 layer(5,low,bed,2.5);
 layer(5,filter(air,1450,.56),bed,.32);
 for(const hz of [86,87,172,510,1020])layer(5,tone(hz),detail,hz<200?.07:.021,swells(.125,.52),8,hz===87?.5:-.2);
 // A distant thunder roll, then independent clusters of chirps.
 layer(6,filter(air,1950,.65),bed,.36,swells(.125,.65));
 const thunder=t=>Math.exp(-(t%12)*.77);
 layer(6,low,detail,4,t=>thunder(t)+.54*thunder(t+11.41)+.45*thunder(t+10.64),12);
 layer(6,filter(slow,560,.6),detail,1.4,t=>thunder(t)**7,12);
 layer(7,filter(grit,1800,.9),bed,.16,swells(.125,.5));
 for(const [hz,period,pan] of [[3680,.8,-.52],[4450,1.25,.58]]){
  layer(7,tone(hz),detail,.09,t=>{
   const f=(t%period)/period;
   return f<.4?Math.sin(10*Math.PI*f)**4*Math.sin(2.5*Math.PI*f):0;
  },period*8,pan);
 }
}
