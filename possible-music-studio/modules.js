'use strict';
const channels='abcdefghijkl'.split('');
const inputs=m=>channels.slice(0,m.inputs||2);
const mixPrice=n=>16+4*(n-2);
const price=m=>m.type==='rack'?m.items.reduce((sum,c)=>sum+price(c),0):m.type==='mix'?mixPrice(m.inputs||2):types[m.type].price;
const groups=['phrases','source','beat','filters','fx','utility'];
const filters={filter:'lowpass',high:'highpass',band:'bandpass',notch:'notch',allpass:'allpass',peak:'peaking',loweq:'lowshelf',higheq:'highshelf'};
const patterns={kick:17,snare:68,hat:170,clap:64,tom:36,bell:73,arp:255};
const spec={},labels={},types={};
// A custom instrument is an inventory item, never a product in the shop.
Object.defineProperty(types,'rack',{value:{tone:'violet',ic:'Boxes',p:{},get label(){return tr('rack')}}});
const ranges={
 shiftOct:[-4,4,''],shiftSemi:[-12,12,''],shiftFine:[-100,100,' ct'],
 tune:[-50,50,' ct'],freq:[.05,20000,' Hz',true],level:[0,100,'%'],volume:[0,100,'%'],cutoff:[20,20000,' Hz',true],
 res:[-10,22,' dB'],rate:[.05,20,' Hz',true],spread:[0,70,' ct'],index:[0,12,''],tempo:[40,240,' BPM'],
 center:[20,18000,' Hz',true],boost:[-24,24,' dB'],wet:[0,100,'%'],delay:[5,1100,' ms',true],
 size:[.2,5,' s'],depth:[0,100,'%'],drive:[1,100,'%'],bits:[2,12,' bit'],threshold:[-60,0,' dB'],
 ratio:[1,20,':1'],pan:[-100,100,'%'],release:[10,1000,' ms',true]
};
function module(type,group,price,ic,p,options={}){
 const tone={source:'blue',beat:'orange',filters:'violet',fx:'blue',utility:'green'}[group];
 let ports=group==='source'||group==='beat'?{send:[100,55]}:{in:[0,50],send:[100,50]};
 if('level' in p&&group==='source')ports.level=[0,80];
 if('freq' in p&&group==='source')ports.freq=[0,34];
 if('cutoff' in p)ports.cutoff=[0,80];
 types[type]={group,price,ic,p,ports,tone,w:310,h:158,...options};
}
module('soundModule','source',48,'Radio',{level:70,tune:0},{tone:'green',ports:{notes:[0,54],send:[100,54],level:[0,81]}});
module('noteShift','phrases',16,'Music',{shiftOct:0,shiftSemi:0,shiftFine:0},{tone:'violet',ports:{notes:[0,54],send:[100,54]}});
musicTypes.set('noteShift',{signal:'notes',create:()=>({}),read:()=>({}),
 size:(_,compact)=>[compact?288:320,190],
 face:m=>'<div class="params shiftParams">'+Object.keys(m.p).map(k=>knob(m,k)).join('')+'</div>'});
module('miniKeys','phrases',12,'KeyboardMusic',{},{tone:'violet',ports:{send:[100,56]}});
module('mix','utility',16,'SlidersVertical',{a:78,b:56},{w:222,h:282});
module('osc','source',24,'AudioWaveform',{freq:220,shape:'sine',level:70},{h:204});
module('filter','filters',20,'ListFilter',{cutoff:800,res:2},{h:210});
module('scope','utility',30,'Activity',{time:2,scale:1},{w:355,h:266,ports:{in:[0,52]}});
module('out','utility',10,'Volume2',{volume:32},{w:355,h:150,ports:{in:[0,54],volume:[0,83]}});
module('lfo','source',14,'Waves',{rate:.5,level:80,shape:'sine'},{h:204});
module('unison','source',32,'AudioLines',{freq:165,spread:14});
module('fm','source',38,'Radio',{freq:220,index:3});
module('organ','source',34,'KeyboardMusic',{freq:262,level:60});
module('bass','source',28,'Guitar',{freq:110,level:65});
module('pad','source',36,'Music',{freq:147,level:64});
for(const t of ['osc','unison','fm','organ','bass','pad'])types[t].ports.notes=[0,57];
for(const t of ['white','pink','brown'])module(t,'source',12,'ChartNoAxesColumn',{level:35});
for(const [t,bits] of Object.entries(patterns))module(t,'beat',t==='arp'?36:18,t==='arp'?'ListMusic':t==='hat'?'Disc':'Drum',{tempo:120,level:60,pattern:bits},{h:216,w:335});
for(const t of ['high','band','notch','allpass'])module(t,'filters',20,'ListFilter',{cutoff:800,res:2},{h:210});
for(const t of ['peak','loweq','higheq'])module(t,'filters',24,'ChartSpline',{center:t==='peak'?1000:t==='loweq'?250:3000,boost:6},{h:210});
module('echo','fx',26,'Copy',{delay:270,wet:38});
module('slap','fx',18,'Timer',{delay:90,wet:42});
module('verb','fx',36,'Waves',{size:2.4,wet:34});
for(const [t,rate] of Object.entries({chorus:.8,flanger:.3,phaser:.6,tremolo:4,vibrato:5,autopan:.4}))module(t,'fx',24,'Orbit',{rate,depth:55});
module('ring','fx',22,'CircleDot',{freq:80,wet:75});
module('saturate','fx',20,'Flame',{drive:28,wet:65});
module('fuzz','fx',24,'Zap',{drive:60,wet:55});
module('crush','fx',20,'Grid2x2',{bits:5,wet:82});
module('compress','utility',30,'SlidersHorizontal',{threshold:-22,ratio:4});
module('limit','utility',28,'Gauge',{threshold:-8,release:120});
module('gain','utility',12,'Volume2',{boost:3});
module('stereo','utility',14,'Headphones',{pan:0});
module('invert','utility',10,'FlipVertical2',{level:100});
module('spectrum','utility',34,'ChartColumn',{scale:1},{w:355,h:266,ports:{in:[0,52]}});
function relabel(){
 for(const [k,r] of Object.entries(ranges)){spec[k]=[tr(k),...r];labels[k]=tr(k)}
 for(const k of channels){
  labels[k]=tr('in')+' '+k.toUpperCase();
  spec[k]=[tr('channel')+' '+k.toUpperCase(),0,100,'%'];
 }
 labels.send=tr('send');labels.in=tr('in');
 for(const [k,t] of Object.entries(types)){
  t.label=tr(k);
  t.desc=t.group==='beat'&&k!=='arp'?tr('rhythm'):words['desc_'+k]?tr('desc_'+k):Object.keys(t.p).filter(a=>spec[a]).map(a=>spec[a][0]).join(' · ');
 }
}
relabel();
function portMap(m){
 if(m.type==='rack'){
  const ports={},keys=Object.keys(portMap(firstOf(m))).filter(k=>!outputPort(k)&&!modKey(k));
  const controls=m.controls||[];
  const height=rackHeight(controls.length,keys.length);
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
  if(source.type==='drums'&&!outputs.includes('trig0'))outputs.push(...Object.keys(drumPorts()).filter(k=>k!=='send'));
  outputs.forEach(k=>ports[k]=k==='send'?[100,50]:[(Number(k.slice(4))+1)*100/9,100]);
  return ports;
 }
 if(musicTypes.get(m.type)?.ports)return musicTypes.get(m.type).ports(m);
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
function dimensions(m,compact){
 if(musicTypes.has(m.type))return musicTypes.get(m.type).size(m,compact);
 if(m.type==='rack'){
  const audio=Object.keys(portMap(firstOf(m))).filter(k=>!outputPort(k)&&!modKey(k)).length;
  const count=m.controls?.length||0;
  return [count?(compact?306:350):(compact?264:310),rackHeight(count,audio)];
 }
 if(m.type==='mix'&&m.inputs>2)return [compact?250:310,87+m.inputs*38];
 const t=types[m.type];
 if(!compact)return [t.w,t.h];
 if(m.type in patterns)return [294,219];
 if(m.type==='scope'||m.type==='spectrum')return [422,170];
 return ({osc:[186,201],mix:[180,201],out:[180,201]})[m.type]||[240,t.h>=200?224:171];
}
function newMixParams(n){
 const p={};for(const k of channels.slice(0,n))p[k]=65;
 return p;
}
