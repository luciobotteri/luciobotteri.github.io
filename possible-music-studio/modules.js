'use strict';
const channels=PMCore.channels;
const inputs=m=>channels.slice(0,m.inputs||2);
function assemblyParts(type){
 if(type==='drumMachine')return [{type:'drums'},{type:'drumKit'}];
}
const pricing=PMCore.createPricing(assemblyParts);
const price=pricing.price,mixPrice=inputs=>pricing.getPrice('mix',{inputs});
const groups=['beat','noteTools','generators','sampling','source','fx','filters','modulators','utility','selectors'];
const filters={filter:'lowpass',high:'highpass',band:'bandpass',notch:'notch',allpass:'allpass',peak:'peaking',loweq:'lowshelf',higheq:'highshelf'};
const patterns={kick:17,snare:68,hat:170,clap:64,tom:36,bell:73,arp:255};
const spec={},labels={},types={};
// A custom instrument is an inventory item, never a product in the shop.
Object.defineProperty(types,'rack',{value:{tone:'violet',ic:'Boxes',p:{},get label(){return tr('rack')}}});
const {ranges,shapes,options:parameterOptions,isInteger:integerParam}=PMCore;
// The technical family sets defaults. The catalog group only controls discovery.
function module(type,family,ic,p,{group=family,mute,bypass=false,cartridge=false,...options}={}){
 const tone={source:'blue',beat:'orange',filters:'violet',fx:'blue',utility:'green'}[family];
 let ports=family==='source'||family==='beat'?{send:[100,55]}:{in:[0,50],send:[100,50]};
 if('level' in p&&family==='source')ports.level=[0,80];
 if('freq' in p&&family==='source')ports.freq=[0,34];
 if('cutoff' in p)ports.cutoff=[0,80];
 if(Object.hasOwn(types,type))throw Error('Duplicate instrument '+type);
 types[type]={group,ic,p,ports,tone,noteReference:family==='source'?p.freq:undefined,w:310,h:158,...options,
  capabilities:{mute:mute??(!options.assembly&&'send' in (options.ports||ports)),bypass,cartridge},
  get label(){return tr(type==='drums'?'triggerSequence':type==='arp'?'arpLoop':type)},
  get desc(){return family==='beat'&&type!=='arp'?tr('rhythm'):words['desc_'+type]?tr('desc_'+type):Object.keys(p).filter(a=>spec[a]).map(a=>spec[a][0]).join(' · ')}
 };
}
module('soundModule','source','Radio',{level:70,tune:0},{gestureControls:['tune'],cartridge:true,tone:'green',ports:{notes:[0,54],send:[100,54],level:[0,81]}});
module('noteShift','noteTools','Music',{shiftOct:0,shiftSemi:0,shiftFine:0,shiftReference:48},{gestureControls:['shiftReference','shiftOct','shiftSemi','shiftFine'],sockets:{notes:{accepts:['notes']}},bypass:true,tone:'violet',ports:{transposeIn:[50,0],notes:[0,54],send:[100,54]}});
musicTypes.set('noteShift',{signal:'notes',create:()=>({}),read:()=>({}),
 build({n}){
  n.playNote=event=>{n.transpose=event.note};
  n.silence=()=>{n.transpose=undefined};
 },
 size:()=>[320,234],
 face:m=>'<small class="nextSocket">TRANSPOSE</small><div class="params shiftParams">'+['shiftOct','shiftSemi','shiftFine'].map(k=>knob(m,k)).join('')+'</div><div class="referenceRow"><label>'+tr('shiftReference')+' '+referenceSelect(m)+'</label><output data-transpose="'+m.id+'">—</output></div>'});
function referenceSelect(m){
 return '<select data-set="shiftReference" aria-label="'+tr('shiftReference')+'">'+pitchList().map(([i,label])=>'<option value="'+i+'" '+(i===m.p.shiftReference?'selected':'')+'>'+label+'</option>').join('')+'</select>';
}
// Four independent Note jacks. Wiring a jack never changes the allocation.
const allocationPorts=['send1','send2','send3','send4'];
module('voiceAllocator','noteTools','ListMusic',{},{
 tone:'violet',mute:true,sockets:{notes:{accepts:['notes']}},
 ports:{notes:[0,58],send1:[100,32],send2:[100,50],send3:[100,68],send4:[100,86]}
});
musicTypes.set('voiceAllocator',{
 signal:'notes',create:()=>({}),read:()=>({}),size:()=>[276,250],
 face:m=>'<div class="allocationPanel" data-allocator="'+m.id+'">'+allocationPorts.map((port,i)=>
  '<div style="top:'+types.voiceAllocator.ports[port][1]+'%"><span>0'+(i+1)+'</span><output>—</output><i></i></div>'
 ).join('')+'</div>',
 build({n,ctx,clock}){
  const rows=allocationPorts.map(()=>[]);
  n.noteOutputs=new Map(allocationPorts.map((port,i)=>[port,rows[i]]));
  n.allocate=event=>{
   const retrigger=event.previous&&rows.findIndex(row=>row.at(-1)?.serial===event.previous);
   // Keep the sounding note visible while Web Audio prepares the next one.
   const before=clock.offline?event.time:Math.min(ctx.currentTime,event.time);
   for(const row of rows)while(row.length&&row[0].end<=before)row.shift();
   const active=rows.map(row=>row.at(-1)).map(e=>e&&e.end>event.time?e:null);
   let i=active.findIndex(e=>e?.note===event.note);
   if(i<0&&retrigger>=0&&!active[retrigger])i=retrigger;
   if(i<0)i=active.indexOf(null);
   if(i<0)i=active.reduce((old,e,j)=>e.serial<active[old].serial?j:old,0);
   return {port:allocationPorts[i],row:rows[i],old:active[i]};
  };
 }
});
module('miniKeys','noteTools','KeyboardMusic',{},{tone:'violet',ports:{send:[100,56]}});
const selectorSignals=new Map([['phraseSelector','phrases'],['noteSelector','notes'],['audioSelector','audio'],
 ['phraseOutput','phrases'],['noteOutput','notes'],['audioOutput','audio']]);
const portCount=m=>m.outputs??m.inputs??2;
const portSide=m=>types[m.type].outputSelector?'outputs':'inputs';
const choiceKey=m=>types[m.type].outputSelector?'outputChoice':'inputChoice';
const isChoice=k=>k==='inputChoice'||k==='outputChoice';
const selectorChoices=m=>parameterOptions(m.type,choiceKey(m)).slice(0,portCount(m));
const selectorKeys=m=>selectorChoices(m).map(i=>(types[m.type].outputSelector?'send':selectorSignals.get(m.type))+i);
const selectorHeight=m=>82+42*portCount(m);
for(const [type,signal] of selectorSignals){
 const outputSelector=type.endsWith('Output'),param=outputSelector?'outputChoice':'inputChoice';
 const fixed=outputSelector?signal+'1':'send';
 module(type,'utility',outputSelector?'Forward':'ListMusic',{[param]:1},{group:'selectors',tone:signal==='audio'?'green':signal==='notes'?'violet':'orange',maxPorts:8,outputSelector});
 const settings=raw=>signal==='notes'?{transferHeld:raw?.transferHeld===true}:{};
 musicTypes.set(type,{signal,create:()=>settings(),read:settings,size:m=>[300,selectorHeight(m)],
  ports:m=>Object.fromEntries([['nextIn',[50,0]],[fixed,[outputSelector?0:100,50]],...selectorKeys(m).map((k,i)=>[k,[outputSelector?100:0,100*(85+42*i)/selectorHeight(m)]])]),
  face:m=>'<small class="nextSocket">NEXT</small><div class="inputSelector'+(outputSelector?' toOutput':'')+'">'+selectorChoices(m).map(i=>'<button data-route="'+i+'" aria-pressed="'+(m.p[param]===i)+'"><b></b>'+tr(outputSelector?'outputLabel':'in')+' '+i+'</button>').join('')+'</div>',
  build({item,n,gain,ctx}){
   if(signal!=='audio')return;
   // Keep the switching nodes alive while the visible socket count changes.
   const bus=gain();
   if(outputSelector){n.ins[fixed]=bus;n.outputs={}}
   else n.out=bus;
   const gates=selectorKeys({...item,[portSide(item)]:types[type].maxPorts}).map((key,i)=>{
    const g=gain(i+1===item.p[param]?1:0);
    if(outputSelector){bus.connect(g);n.outputs[key]=g}
    else{n.ins[key]=g;g.connect(bus)}
    return g.gain;
   });
   if(outputSelector){
    bus.gain.value=item.mode==='mute'?0:1;
    n.bindings.mode=[{param:bus.gain,convert:v=>v==='mute'?0:1}];
   }
   let selected=item.p[param];
   n.custom[param]=value=>{
    if(selected===value)return;
    selected=value;
    const time=ctx.currentTime;
    gates.forEach((g,i)=>{
     g.cancelScheduledValues(time);g.setValueAtTime(g.value,time);
     g.linearRampToValueAtTime(0,time+.002);
     if(i+1===value)g.linearRampToValueAtTime(1,time+.004);
    });
   };
   n.resize=()=>n.custom[param](item.p[param]);
  }
 });
}
const isMixer=m=>m.type==='mix'||m.type==='mixPro';
module('mixPro','utility','SlidersVertical',{a:65,b:65},{maxPorts:12,w:660,h:240});
module('mix','utility','SlidersVertical',{a:78,b:56},{maxPorts:12,bypass:true,w:222,h:282});
module('osc','source','AudioWaveform',{freq:220,shape:'sine',level:70,glide:0,shiftFine:0},{h:240,gestureControls:['glide']});
module('pulseOsc','source','AudioWaveform',{freq:220,level:45,duty:50,glide:0},{w:408,h:182,gestureControls:['glide'],ports:{freq:[0,18],duty:[0,40],level:[0,85],send:[100,55]}});
module('operator','source','Radio',{freq:220,fmRatio:1,deviation:450,level:50},{w:432,h:182,ports:{freq:[0,18],fmIn:[0,39],level:[0,85],send:[100,55]}});
module('dualRing','fx','CircleDot',{wet:100},{bypass:true,ports:{in:[0,35],carrier:[0,76],send:[100,50]}});
module('ladder','filters','ListFilter',{cutoff:900,feedback:35,drive:28},{w:345,h:185,bypass:true});
module('spring','fx','Waves',{springTone:4100,wet:38},{bypass:true,h:180});
module('filter','filters','ListFilter',{cutoff:800,res:2},{bypass:true,h:210});
module('scope','utility','Activity',{time:2,scale:1},{w:355,h:266,sockets:{in:{accepts:['audio','envelope']}},ports:{in:[0,52]}});
// Old output stages with musical gain, automation or modulation stay editable.
module('outputTrim','utility','Volume2',{volume:32},{w:355,h:150,ports:{in:[0,54],volume:[0,83],send:[100,54]}});
Object.defineProperty(types,'outputTrim',{enumerable:false});
module('out','utility','Volume2',{},{mute:false,w:300,h:130,ports:{in:[0,65]}});
module('lfo','source','Waves',{rate:.5,level:80,shape:'sine'},{group:'modulators',h:204});
module('unison','source','AudioLines',{freq:165,spread:14,shape:'sawtooth',level:55},{gestureControls:['shape'],w:366,h:240});
module('fm','source','Radio',{freq:220,index:3,fmRatio:2,level:55},{w:432,h:182,gestureControls:['freq','index','fmRatio']});
module('organ','source','KeyboardMusic',{freq:262,organ1:46,organ2:21,organ3:17,organ4:8,organ6:5,organ8:3,level:60},{w:430,h:302});
module('bass','source','Guitar',{freq:110,bassSaw:32,bassSquare:40,bassSub:28,level:65},{w:490,h:184});
module('pad','source','Music',{freq:147,intervalA:5,intervalB:7,intervalC:12,level:64},{w:490,h:184});
for(const t of ['osc','pulseOsc','operator','unison','fm','organ','bass','pad'])types[t].ports.notes=[0,57];
// Old files and rack presets retain their exact noise generators.
for(const t of ['white','pink','brown']){
 module(t,'source','ChartNoAxesColumn',{level:35});
 Object.defineProperty(types,t,{enumerable:false});
}
const sceneNames=['rainScene','seaScene','fireScene','windScene','trainScene','jetScene','stormScene','nightScene'];
function soundOptions(key){
 if(key==='environment')return sceneNames;
 if(key==='noiseColour')return ['white','pink','brown'];
}
// Only parameters added after the original instruments shipped have implicit defaults.
function upgradedParameter(type,key){
 if(type==='osc'&&['glide','shiftFine'].includes(key))return true;
 return ({unison:['level','shape'],bass:['bassSaw','bassSquare','bassSub'],organ:['organ1','organ2','organ3','organ4','organ6','organ8'],
  fm:['level','fmRatio'],pad:['intervalA','intervalB','intervalC']})[type]?.includes(key);
}
module('noise','source','ChartNoAxesColumn',{noiseColour:0,level:35},{w:320,h:174});
module('noisePro','source','ChartNoAxesColumn',{whiteMix:16,pinkMix:60,brownMix:24,width:65,floorHz:40,ceilingHz:13500,rate:.3,swell:18,level:45},{w:370,h:416});
module('ambience','source','Waves',{environment:0,bedMix:68,detailMix:65,pace:1,level:55},{w:410,h:244});
module('vinylBasic','fx','Disc',{discWear:40},{bypass:true,w:280,h:182});
for(const [t,bits] of Object.entries(patterns))module(t,'beat',t==='arp'?'ListMusic':t==='hat'?'Disc':'Drum',{tempo:120,level:60,pattern:bits},{gestureControls:['tempo'],group:t==='arp'?'noteTools':'beat',h:216,w:335});
// Keep old standalone loops playable in saved sessions, outside the catalog.
for(const type of Object.keys(patterns))Object.defineProperty(types,type,{enumerable:false});
for(const t of ['high','band','notch','allpass'])module(t,'filters','ListFilter',{cutoff:800,res:2},{bypass:true,h:210});
for(const t of ['peak','loweq','higheq'])module(t,'filters','ChartSpline',{center:t==='peak'?1000:t==='loweq'?250:3000,boost:6},{bypass:true,h:210});
module('tape','fx','Disc',{wear:40},{bypass:true,w:280,h:182});
module('tapePro','fx','Disc',{saturation:40,dullness:40,wow:40,flutter:40,hiss:40,dropouts:40,drift:40,bleed:40},{bypass:true,w:422,h:302});
module('vinyl','fx','Disc',{dust:36,scratch:16,rumble:24,warp:26,groove:24,wet:90},{bypass:true,w:386,h:302});
module('verbPro','fx','Waves',{room:58,tail:8,preDelay:22,damping:42,diffusion:74,width:84,motion:22,wet:35},{bypass:true,w:458,h:302});
module('granular','fx','Grid2x2',{grainMs:135,grainPitch:7,scatter:42,historyMs:60,grainPan:58,wet:58},{bypass:true,w:386,h:302});
module('smooth','source','Activity',{period:3,level:40},{group:'modulators',ports:{send:[100,55]}});
module('echo','fx','Copy',{delay:270,wet:38},{bypass:true});
module('slap','fx','Timer',{delay:90,wet:42},{bypass:true});
module('verb','fx','Waves',{size:2.4,wet:34},{gestureControls:['size'],bypass:true});
for(const [t,rate] of Object.entries({chorus:.8,flanger:.3,phaser:.6,tremolo:4,vibrato:5,autopan:.4}))module(t,'fx','Orbit',{rate,depth:55},{bypass:true});
module('ring','fx','CircleDot',{freq:80,wet:75},{bypass:true});
module('saturate','fx','Flame',{drive:28,wet:65},{gestureControls:['drive'],bypass:true});
module('fuzz','fx','Zap',{drive:60,wet:55},{gestureControls:['drive'],bypass:true});
module('crush','fx','Grid2x2',{bits:5,wet:82},{gestureControls:['bits'],bypass:true});
module('compress','utility','SlidersHorizontal',{threshold:-22,ratio:4},{bypass:true});
module('limit','utility','Gauge',{threshold:-8,release:120},{bypass:true});
module('gain','utility','Volume2',{boost:3},{bypass:true,ports:{in:[0,45],boost:[0,81],send:[100,50]}});
module('stereo','utility','Headphones',{pan:0},{bypass:true,ports:{in:[0,45],pan:[0,81],send:[100,50]}});
module('invert','utility','FlipVertical2',{level:100},{bypass:true});
module('spectrum','utility','ChartColumn',{scale:1},{w:355,h:266,ports:{in:[0,52]}});
function relabel(){
 for(const [k,r] of Object.entries(ranges)){spec[k]=[tr(k),...r];labels[k]=tr(k)}
 for(const k of channels){
  labels[k]=tr('in')+' '+k.toUpperCase();
  spec[k]=[tr('channel')+' '+k.toUpperCase(),0,100,'%'];
 }
 labels.fmIn=tr('fmIn');labels.carrier=tr('carrier');labels.send=tr('send');labels.in=tr('in');

}
relabel();
function portMap(m){
 if(m.type==='rack'){
  const ports={},keys=Object.keys(portMap(firstOf(m))).filter(k=>!outputPort(k)&&!modKey(k));
  const controls=m.controls||[];
  const height=rackHeight(controls.length+(m.macros?.length||0),keys.length);
  const taken=[];
  controls.forEach((c,i)=>{
   if(!hasModJack(m,c))return;
   const y=95+62*i;
   taken.push(y);ports[c.id]=[0,100*y/height];
  });
  // Space audio inputs around the dedicated control jacks.
  let previous=0;
  keys.forEach((k,i)=>{
   let y=taken.length?previous+37:height*(i+1)/(keys.length+1);
   for(const occupied of taken)if(Math.abs(y-occupied)<35)y=occupied+35;
   ports[k]=[0,100*y/height];previous=y;
  });
  const outputs=Object.keys(portMap(lastOf(m))).filter(outputPort);
  const source=triggerOwner(m);
  if(source.type==='drums'&&!outputs.includes('trig0'))outputs.push(...Object.keys(drumPorts(source)).filter(k=>k!=='send'));
  outputs.forEach(k=>ports[k]=k==='send'?[100,50]:k.startsWith('send')?[100,100*Number(k.slice(4))/(outputs.length+1)]:[(Number(k.slice(4))+1)*100/9,100]);
  return ports;
 }
 if(musicTypes.get(m.type)?.ports)return musicTypes.get(m.type).ports(m);
 if(m.type==='mixPro'){
  const h=dimensions(m)[1],ports={send:[100,100*(h-26)/h]};
  for(const [i,k] of inputs(m).entries())ports[k]=[0,(96+54*i)*100/h];
  for(const [i,k] of ['A','B'].entries()){
   const y=100*(h-115+i*38)/h;
   ports['return'+k]=[0,y];ports['send'+(i+1)]=[100,y];
  }
  return ports;
 }
 if(m.type!=='mix')return types[m.type].ports;
 const keys=inputs(m);
 const ports={send:[100,50]};
 for(const [i,k] of keys.entries()){
  const y=keys.length===2?30+40*i:100*(62+38*i)/(87+keys.length*38);
  ports[k]=[0,y];
 }
 return ports;
}
function rackHeight(count,audio){
 return count?146+62*count+Math.max(0,audio-2)*38:Math.max(176,(audio+1)*38);
}
function dimensions(m){
 if(musicTypes.has(m.type))return musicTypes.get(m.type).size(m);
 if(m.type==='rack'){
  const audio=Object.keys(portMap(firstOf(m))).filter(k=>!outputPort(k)&&!modKey(k)).length;
  const count=(m.controls?.length||0)+(m.macros?.length||0);
  return [count?350:310,rackHeight(count,audio)];
 }
 if(m.type==='mixPro')return [676,202+54*inputs(m).length];
 if(m.type==='mix'&&m.inputs>2)return [310,87+m.inputs*38];
 const t=types[m.type];
 return [t.w,t.h];
}
function newMixParams(n){
 const p={};for(const k of channels.slice(0,n))p[k]=65;
 return p;
}

function mixStrips(m,raw=m.strips){
 const result={};
 for(const k of inputs(m))result[k]={mute:raw?.[k]?.mute===true,solo:raw?.[k]?.solo===true};
 if(m.type==='mixPro'){
  for(const k of inputs(m)){
   const r=raw?.[k]||{};
   Object.assign(result[k],{name:typeof r.name==='string'?r.name.slice(0,14):'',pan:readInt(r.pan??0,-100,100),
    fxA:readInt(r.fxA??0,0,100),fxB:readInt(r.fxB??0,0,100)});
  }
  result.fx={A:readInt(raw?.fx?.A??100,0,100),B:readInt(raw?.fx?.B??100,0,100)};
 }
 return result;
}
function audibleStrip(m,k){
 return !m.strips?.[k]?.mute&&(m.strips?.[k]?.solo||!inputs(m).some(ch=>m.strips?.[ch]?.solo));
}
