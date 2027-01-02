'use strict';
// A registry lives for one running session (or one offline render).
// Node ownership follows the module ID, independently of rack membership.
function instrumentRegistry(ctx,host,state){
  const {gain,ramp,silent,clock}=host;
  const nodes=new Map();
  function outputSwitch(item,n){
    const processed=gain(item.mode?0:1),dry=gain(item.mode==='bypass'?1:0),output=gain();
    n.out.connect(processed).connect(output);dry.connect(output);n.out=output;
    function tap(input){
      const port=gain();port.connect(input);if(input!==n.ins.carrier&&input!==n.ins.fmIn)port.connect(dry);return port;
    }
    for(const k of Object.keys(n.ins))n.ins[k]=tap(n.ins[k]);
    n.bindings.mode=[{param:processed.gain,convert:mode=>mode?0:1},
      {param:dry.gain,convert:mode=>mode==='bypass'?1:0}];
    if(isKit(item)||item.type==="mixPro")for(const direct of Object.values(n.outputs)){
      direct.gain.value=item.mode?0:1;
      n.bindings.mode.push({param:direct.gain,convert:mode=>mode?0:1});
    }
    n.custom.mode=mode=>{for(const b of n.bindings.mode)ramp(b.param,b.convert(mode))};
    return tap;
  }
  function create(item){
    const sources=[],p=item.p;
    const n={item,bindings:{},params:{},ins:{},voices:[],transforms:{},custom:{},after:{},sources};
    if(musicTypes.has(item.type)){
      musicTypes.get(item.type).build?.({ctx,item,n,gain,clock,sources,silent,project:state});
    }else if(item.type==='osc'||item.type==='lfo'){
      const pitch=item.type==='osc'?'freq':'rate';
      n.out=gain(p.level/100);
      n.params.level=[n.out.gain];
      n.params[pitch]=[];
      for(const type of shapes){
        const oscillator=ctx.createOscillator(), amp=gain(type===p.shape?1:0);
        oscillator.type=type;
        oscillator.frequency.value=p[pitch];
        if(item.type==='osc'){oscillator.detune.value=p.shiftFine??0;(n.params.shiftFine??=[]).push(oscillator.detune)}
        n.params[pitch].push(oscillator.frequency);
        oscillator.connect(amp).connect(n.out);
        n.voices.push({type,amp});
        sources.push(oscillator);
      }
    } else if(item.type==='outputTrim'){
      n.ins.in=gain(p.volume/100);
      n.params.volume=[n.ins.in.gain];
      n.out=gain(1/.32);
      n.ins.in.connect(n.out);
    } else if(isMixer(item)){
      n.out=gain();
      if(item.type==='mixPro'){
        n.outputs={send1:gain(),send2:gain()};n.meters=new Map();
        n.returns=['A','B'].map(k=>{
          const input=n.ins['return'+k]=gain((item.strips?.fx?.[k]??100)/100);
          input.connect(n.out);return input;
        });
      }
    } else if(!['scope','out','spectrum'].includes(item.type)){
      makeProcessor(ctx,item,n,gain,sources,ramp,state.bpm||120);
    } else {
      n.ins.in=gain();
      n.an=ctx.createAnalyser();
      n.an.fftSize=item.type==='out'?1024:16384;
      n.samples=new Float32Array(n.an.fftSize);
      n.ins.in.connect(n.an);
      if(item.type==='out'){
        n.ins.in.channelCount=2;
        n.ins.in.channelCountMode='explicit';
        n.sink=n.an;
        const split=ctx.createChannelSplitter(2);
        n.ins.in.connect(split);
        n.meters=[0,1].map(channel=>{
          const tap=ctx.createAnalyser();
          tap.fftSize=n.samples.length;
          split.connect(tap,channel);
          return tap;
        });
      }else{
        n.an.connect(silent);
      }
    }
    if(n.voices.length)n.bindings.shape=n.voices.map(voice=>({param:voice.amp.gain,convert:v=>voice.type===v?1:0}));
    if(n.out){
      const sum=n.out,tap=outputSwitch(item,n);
      if(isMixer(item)){
        const channels=new Map();
        n.custom.strips=()=>{
          for(const [k,gate] of channels)ramp(gate.gain,audibleStrip(item,k)?1:0);
          if(n.meters){
            const strips=mixStrips(item);
            for(const [k,s] of n.meters){
              ramp(s.pan.pan,strips[k].pan/100);
              ramp(s.a.gain,strips[k].fxA/100);ramp(s.b.gain,strips[k].fxB/100);
            }
            n.returns.forEach((g,i)=>ramp(g.gain,strips.fx['AB'[i]]/100));
          }
        };
        n.resize=()=>{
          const wanted=inputs(item);
          for(const [k,gate] of channels)if(!wanted.includes(k)){
            const port=n.ins[k];
            delete n.ins[k];delete n.params[k];channels.delete(k);n.meters?.delete(k);
            setTimeout(()=>{port.disconnect();gate.disconnect()},60);
          }
          for(const k of wanted)if(!channels.has(k)){
            const fader=gain(item.p[k]/100);
            const gate=gain(audibleStrip(item,k)?1:0);
            channels.set(k,gate);fader.connect(gate);
            if(n.meters){
              const strip=mixStrips(item)[k],pan=ctx.createStereoPanner(),meter=ctx.createAnalyser();
              const a=gain(strip.fxA/100),b=gain(strip.fxB/100);
              pan.pan.value=strip.pan/100;meter.fftSize=1024;
              gate.connect(pan).connect(sum);pan.connect(meter);
              pan.connect(a).connect(n.outputs.send1);pan.connect(b).connect(n.outputs.send2);
              n.meters.set(k,{pan,a,b,meter,data:new Float32Array(meter.fftSize)});
            }else gate.connect(sum);
            n.ins[k]=tap(fader);n.params[k]=[fader.gain];
          }
          n.custom.strips();
        };
      }
      if(types[item.type].ports.notes&&!n.playNote){
        n.gate=gain();n.out.connect(n.gate);n.out=n.gate;
      }
    }
    // Add pitch expression without replacing tuning, unison or FM offsets.
    if(n.params.freq?.length&&types[item.type].ports.notes){
      const offset=ctx.createConstantSource();offset.offset.value=0;
      for(const src of sources)if(src.detune&&n.params.freq.includes(src.frequency))offset.connect(src.detune);
      sources.push(offset);
      n.bend=(cents,time)=>offset.offset.setTargetAtTime(cents,time,.004);
    }
    n.start=()=>{
      const beat=clock.now(),time=Math.max(ctx.currentTime,clock.timeAt(beat));
      for(const src of sources){
        if(src.pmPattern)src.start(time,beat*src.pmPattern%2);
        else src.start(time);
      }
    };
    n.release=()=>{
      n.dispose?.();clearTimeout(n.timer);
      for(const src of sources)src.stop(ctx.currentTime+.065);
      if(n.an&&!n.sink)n.an.disconnect();
    };
    return n;
  }
  // An ordinary rack aliases its real endpoints. Grouping and ungrouping
  // therefore require no extra copy of a voice or its audio path.
  function projectRack(m){
    const first=nodes.get(firstOf(m).id),last=nodes.get(lastOf(m).id);
    const proxy=nodes.get(m.id)||{item:m,custom:{},through:gain()};
    proxy.outputs=m.mode==='mute'?undefined:last.outputs;proxy.ins=first.ins;proxy.out=last.out;proxy.sink=last.sink;
    if(m.mode==='mute'){proxy.out=undefined;proxy.sink=undefined}
    if(m.mode==='bypass'&&last.out){
      proxy.ins=Object.fromEntries(Object.keys(first.ins).map(k=>[k,proxy.through]));
      proxy.out=proxy.through;
    }
    proxy.params={};
    for(const c of m.controls||[]){
      const {moduleId,parameter}=c.targets[0];
      if(hasModJack(m,c))proxy.params[c.id]=nodes.get(moduleId).params[parameter];
    }
    nodes.set(m.id,proxy);
  }
  function reconcile(enabled){
    const all=definitions(enabled),wanted=new Map(all.map(m=>[m.id,m])),added=[];
    for(const [id,n] of nodes)if(!wanted.has(id)||n.item&&n.item!==wanted.get(id)){
      n.release?.();nodes.delete(id);
    }
    for(const m of all){
      if(m.type==='rack'){projectRack(m);continue}
      if(!nodes.has(m.id)){
        const n=create(m);nodes.set(m.id,n);added.push(n);
      }
      nodes.get(m.id).resize?.();
    }
    return added;
  }
  function update(n,k,v){
    if(n.custom[k]){n.custom[k](v);return}
    for(const {param,convert} of audioBindings(n,k))ramp(param,convert(v));
    n.after[k]?.(v);
  }
  return {nodes,reconcile,update};
}
