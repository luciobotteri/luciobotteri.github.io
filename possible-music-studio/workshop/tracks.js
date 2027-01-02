'use strict';
// Each part is a full score in sixteenth-note units. No external soundtrack.
function studioTrack(id,name,genre,bpm,bars,description,compose){
 examples.push({id,name,genre,bpm,bars,track:true,icon:'Music',description,build(d){
  const {project,add,wire,output}=d;
  const lines=[],q=scoreQuarter/4,length=q*bars*16;
  const room=(wet,size=2.1)=>['verb',{wet,size}],pan=pan=>['stereo',{pan}],
   lp=(cutoff,res=0)=>['filter',{cutoff,res}],delay=(wet,steps=3)=>['echo',{delay:Math.round(15000*steps/bpm),wet}],
   chorus=(depth,rate=.38)=>['chorus',{depth,rate}];
  function lane(label,model,params,fader,fx=[],art){
   const y=lines.length*376,roll=add('pianoRoll',0,y);
   roll.alias=label;
   Object.assign(roll.music,{length,right:length,loop:false});
   let x=570;
   const node=(type,p)=>{const a=add(type,x,y,p);x+=size(a)[0]+80;return a};
   let mod,env;
   if(art){
    env=wire(roll,node('ahdsr',{attack:art.attack||3,decay:art.decay,sustain:art.sustain||0}),'notes');
    if(art.ratio){
     mod=wire(roll,node('operator',{fmRatio:art.ratio,level:0}),'notes');
     wire(env,mod,'level','send',95);
    }
   }
   const voice=wire(roll,node(model,params),'notes');
   if(mod)wire(mod,voice,'fmIn');
   else if(env)wire(env,voice,'level','send',art.depth);
   let tip=voice;
   for(const [type,p] of fx)tip=wire(tip,node(type,p));
   function hit(bar,step,note,len=1,v=100){
    const start=Math.round((16*bar+step)*q);
    roll.music.notes.push({start,note,duration:Math.round(len*q),velocity:Math.round(v)});
   }
   Object.assign(hit,{roll,voice,tip,fader,mod,env});lines.push(hit);return hit;
  }
  // Sample the Studio percussion synthesis once, keeping the four stems editable.
  const ctx=new OfflineAudioContext(1,1,mediaRate);
  project.fragments=[];
  function drum(label,key,fader,fx=[],layer,blend=0){
   const hit=lane(label,'samplePlayer',{level:94},fader,fx);
   const data=k=>drumBuffer(ctx,k).getChannelData(0),a=data(key),b=layer?data(layer):[];
   const sample=Float32Array.from({length:Math.max(a.length,b.length)},(_,i)=>(a[i]||0)*(1-blend)+(b[i]||0)*blend);
   project.fragments.push({id:project.fragments.length+1,owner:hit.voice.id,slot:0,name:label,pcm:pcmWrite(sample)});
   return (bar,steps,velocity=100,pitch=48)=>{for(const t of steps)hit(bar,t,pitch,.1,velocity)};
  }
  const guide=compose({lane,drum,lp,pan,room,delay,chorus});
  const x=Math.max(...lines.map(l=>l.tip.x+size(l.tip)[0]))+104,y=376*(lines.length-1)/2;
  const mix=add('mix',x,y,{},lines.length);
  mix.alias='Stems';
  lines.forEach(({roll,tip,fader},i)=>{
   roll.alias=channels[i].toUpperCase()+' · '+roll.alias;
   roll.music=readRoll(roll.music);mix.p[channels[i]]=fader;wire(tip,mix,channels[i]);
  });
  for(let i=1;i<lines.length;i++){
   lines[i-1].roll.linkBottom=lines[i].roll.id;
   lines[i].roll.linkTop=lines[i-1].roll.id;
  }
  const glue=wire(mix,add('compress',x+420,y,{threshold:-9,ratio:3}));
  output(glue,x+840,y);
  return [[mix,'Solo any stem. A–D are the drums. Each Piano Roll spans the entire track.'],...guide];
 }});
}

studioTrack('apogee','Apogee','Uplifting trance',140,112,
 '03:12 · A sixteenth-note figure gathers a full rhythm section, disappears into a long breakdown and returns under a second melody.',({lane,drum,lp,pan,room,delay,chorus})=>{
 const kick=drum('Floor',36,47,[],35,.23),snare=drum('Glass clap',39,90,[room(17,1.2)],38,.34);
 const hat=drum('Needle',42,62,[pan(-24)]),open=drum('Air',46,47,[pan(31),room(16)],49,.12);
 const bass=lane('Offbeat','bass',{level:82,bassSquare:16,bassSub:54,bassSaw:48},21,[lp(840,2)]);
 const arp=lane('Beacon','unison',{shape:'sawtooth',spread:9,level:22},94,[lp(3300),delay(31),pan(-26),room(16)],{decay:146,depth:58});
 const bell=lane('Afterimage','fm',{fmRatio:3,index:1.55,level:11},66,[pan(32),delay(35,5),room(36,3.8)],{decay:460,depth:53});
 const strings=[-45,12,48].map((x,i)=>lane('Horizon '+(i+1),'unison',{spread:16+i*3,level:14},69,[lp(1650+i*420),pan(x),room(39,3.6)],{attack:320,decay:650,sustain:69,depth:48}));
 const lead=lane('First light','unison',{spread:21,level:76},73,[lp(4350,1),chorus(24),delay(26),room(22,2.7)]);
 const high=lane('Halo','osc',{shape:'square',level:19},42,[lp(2800),pan(20),delay(34,2),room(27)]);
 // F# minor. The suspended fourth resolves only on the last beat of the answer.
 const chords=[[30,54,57,61],[26,54,57,62],[33,52,57,61],[28,52,56,59],[35,54,59,62],[26,54,57,62],[28,52,56,59],[25,53,56,61]];
 const refrain=[
 [[0,73,3],[3,76,2],[6,80,5],[12,78,2],[14,76,2]],
 [[0,73,6],[7,69,2],[10,71,2],[12,73,3]],
 [[0,76,3],[3,73,2],[6,71,3],[10,69,2],[12,68,4]],
 [[0,71,9],[10,68,2],[13,71,2]],
 [[0,74,3],[3,78,2],[6,81,5],[12,80,2],[14,78,2]],
 [[0,76,4],[5,74,2],[8,73,3],[12,69,3]],
 [[0,71,3],[3,73,2],[6,76,6],[13,71,2]],
 [[0,66,4],[4,68,3],[8,73,4],[12,65,3]]];
 for(let b=0;b<112;b++){
  const p=b%8,j=Math.floor(b/8),[r,a,c,e]=chords[b>=104?0:p],drive=j<5||j>=8&&j<13,cut=[31,39,63,79,95,103].includes(b);
  if(drive)kick(b,cut?[0,4,8]:[0,4,8,12],116);
  if(drive&&b>=4)snare(b,cut?[4]:[4,12],101);
  if(b>=56&&b<64){
   const rate=b<60?4:b<62?2:b===62?1:.5;
   for(let t=0;t<(b===63?11:16);t+=rate)snare(b,[t],46+(b-56)*9+t/2,46+b-56);
  }
  if(drive){
   for(let t=1;t<(cut?12:16);t+=2)hat(b,[t],t%4===1?52:78,48+(t%3));
   if(b>=8)open(b,cut?[2,6]:[2,6,10,14],97);
   if(p===7)kick(b,[11],76,51);
  }
  if([0,8,16,32,40,64,80,96,104].includes(b))open(b,[0],121,35);
  if(drive&&b>=8)for(let t=2;t<(cut?12:16);t+=4){
   bass(b,t,r+12,1.78,115);
   if(j>=2&&j<12)bass(b,t-1,r+24,.75,54);
  }
  if((b<40||b>=52&&b<104)&&!(b===63)){
   const notes=[a,e,c,e+12,a+12,e,c+12,e,a,e+12,c+12,e,a+12,e+12,c,e];
   const skip=b<8||b<56&&b>=52||j===12?2:1;
   for(let t=0;t<(cut?12:16);t+=skip)arp(b,t,notes[(t+(j===10?3:0))%16],.86,64+((t*7)%5)*9);
  }
  if(b>=16&&b<105)strings.forEach((s,i)=>s(b,0,[a,c,e][i],b===104?37:15.87,drive?87:104));
  if((b<16||j>=5&&j<8||b>=96)&&b<106){
   bell(b,0,e+12,4,96);bell(b,6,c+12,3,80);if(p%2)bell(b,11,a+12,4,77);
  }
  if(j===3||j===6||j>=8&&j<=11){
   const motif=refrain[p];
   for(const [t,n,l] of motif){
    if(j===3&&p%2&&t>3)continue;
    lead(b,t,n-(j===6?12:0),l*.92,j===6?64:104);
    if(j===9||j===11)high(b,t,n+12,l*.72,p%2?70:96);
   }
  }
  if(j===10||j===11)for(const [t,n] of [[2,a],[7,c],[11,e]])bell(b,t,n+12,2,88);
 }
 lead(104,0,66,15,78);bell(106,0,78,6,65);bell(108,0,73,4,50);bell(109,6,66,8,42);
 return [[arp.roll,'The beacon shifts three sixteenths on its final return.'],[lead.roll,'Compare bars 25, 49 and 65. The lower statement sets up the drop.'],[bass.voice,'Bring down the square wave to hear the sub on its own.']];
});

studioTrack('six','After Six','FM pop',112,80,
 '02:51 · A bright electric piano, a rubbery bass and a reed trading phrases. The middle eight drops the backbeat before the last chorus rises a whole tone.',({lane,drum,lp,pan,room,delay,chorus})=>{
 const kick=drum('Linn low',35,41,[],36,.35),snare=drum('Chrome',40,90,[room(39,.8)],39,.39);
 const hat=drum('Pedal',44,56,[pan(-36)]),tom=drum('Hex tom',45,79,[pan(39),room(34,1.3)]);
 const bass=lane('Snap bass','operator',{level:73,deviation:255},18,[lp(2100)],{ratio:2,decay:144,sustain:13});
 const keys=[-38,4,36].map((p,i)=>lane(['Felt','Tines','Chime'][i],'operator',{level:48,deviation:[380,635,895][i]},45,
  [pan(p),chorus(22,.6),room(24,2.1)],{ratio:[2,3,7][i],decay:340+i*117,sustain:9}));
 const lead=lane('Electric reed','operator',{level:56,deviation:430},23,[['vibrato',{rate:5,depth:8}],delay(19),room(22)],{ratio:2,attack:12,decay:314,sustain:42});
 const answer=lane('Answer','fm',{fmRatio:4,index:2.1,level:9},78,[pan(27),delay(30),room(29)],{depth:68,decay:470});
 const velvet=lane('Velvet','unison',{shape:'triangle',spread:12,level:10},51,[chorus(47),room(38)],{attack:225,depth:55,decay:410,sustain:72});
 const guitar=lane('Mute guitar','fm',{fmRatio:1,index:1.75,level:9},61,[pan(-44),delay(22,2)],{depth:71,decay:105});
 const verse=[[38,54,57,61],[37,52,57,61],[35,54,57,62],[33,54,57,62],[31,54,59,62],[30,52,57,61],[40,55,59,62],[33,55,59,61]];
 const chorusLine=[[31,54,59,62],[33,55,61,64],[30,52,57,61],[35,54,57,62],[40,55,59,62],[33,55,59,61],[38,54,57,61],[38,52,54,57]];
 const bridge=[[34,53,57,62],[36,55,58,64],[33,55,60,64],[38,54,60,64],[31,54,59,62],[35,54,57,63],[40,55,59,62],[33,55,57,61]];
 const hook=[
 [[0,71,4],[5,69,2],[8,66,2],[10,67,4]],
 [[1,69,2],[4,73,4],[9,76,6]],
 [[0,73,5],[6,69,1],[8,68,2],[11,66,4]],
 [[0,62,7],[10,66,2],[13,69,2]],
 [[0,71,4],[5,74,2],[8,78,5],[14,76,2]],
 [[0,73,3],[4,71,3],[8,69,6]],
 [[0,66,6],[7,64,2],[10,62,5]],
 [[2,64,3],[6,66,8]]];
 const talk=[[[3,61,2],[6,64,4],[12,66,2]],[[0,69,7],[9,64,3]],[[2,66,2],[5,69,3],[10,71,4]],[[0,69,3],[6,66,6]],
 [[1,62,3],[5,66,1],[7,67,5]],[[0,69,5],[8,64,3]],[[3,62,3],[6,66,3],[11,67,3]],[[1,64,8],[12,61,2],[14,64,1]]];
 for(let b=0;b<80;b++){
  const j=b>>3,p=b%8,hooked=[3,5,7,8].includes(j),up=b>=64?2:0,
   [r,a,c,e]=(j===6?bridge:hooked?chorusLine:verse)[p].map(n=>n+up),fill=p===7,breakdown=j===6&&p<4;
  if(b>=76)break;
  if(b>=4&&!breakdown){
   kick(b,fill?[0,7,10]:hooked?[0,3,8,10,14]:p%2?[0,6,9,14]:[0,7,8,11],111);
   snare(b,fill?[4.08]:[4.08,12.08],108);
   if(p===3||p===6)snare(b,[10.92],39,51);
   for(let i=0;i<16;i+=2)hat(b,[i+.06],i%4?85:55,i%4?47:51);
   if(fill||p===3)for(const [i,t] of [10,11,12.5,14,15].entries())tom(b,[t],76+i*8,56-i*3);
  }
  if(b>=4){
   const groove=breakdown?[[0,0,9],[12,7,3]]:[[0,0,2.55],[3,12,.78],[6,0,1.42],[8,0,2.7],[11,7,.88],[13,12,1.38],[15,p%2?-1:7,.7]];
   groove.forEach(([t,n,l],i)=>bass(b,t,r+n,l,i===0?112:i%2?78:99));
  }
  const attacks=b<4||breakdown?[[0,7,104],[10,5,77]]:hooked?[[0,5,104],[6,1.7,79],[10,4,94]]:[[0,2.7,94],[3,1.35,74],[7,4,87],[13,1.65,79]];
  keys.forEach((s,i)=>attacks.forEach(([t,l,v])=>s(b,t+.044*i,[a,c,e][i],l,v-2*i)));
  if(hooked||breakdown)velvet(b,.1,c+12,15.4,82);
  if(j===1||j===2||j===4||hooked||j===6){
   const phrase=j===6?[[0,e+12,5],[7,c+12,3],[12,a+12,3]]:(hooked?hook:talk)[p];
   for(const [t,n,l] of phrase)if(!(j===1&&p%2&&t>6))lead(b,t,n+up+(j===4&&p<4?12:0),l*.92,hooked?102:91);
  }
  if(j===0||p%2||b>=72){
   answer(b,2,e+12,2,91);answer(b,5,c+12,3,82);
   if(j===0||b>=72)answer(b,11,a+12,4,92);
  }
  if(b>=12&&!breakdown&&b<72)for(const t of [2,5,10,14])guitar(b,t+.11,(t===5?c:e)+12,.8,85);
 }
 kick(76,[0],103);bass(76,0,40,9,104);
 keys.forEach((s,i)=>s(76,i*.14,[56,59,63][i],19,87));
 answer(76,4,78,7,88);lead(76,0,64,14,76);
 return [[keys[2].mod,'The top key uses a 7:1 modulator. Listen for its short metallic attack.'],[bass.env,'Shorten the modulation decay to soften the slap without shortening the bass note.'],[lead.roll,'The melody changes register in verse two. The last chorus moves from D to E.']];
});

studioTrack('index','Index of Hours','Analog synthwave',92,72,
 '03:08 · A skipping bass line under a drifting four-part chord. A half-time interlude strips the beat down to toms before the last refrain.',({lane,drum,lp,pan,room,delay,chorus})=>{
 const kick=drum('Punch',35,57,[],36,.41),snap=drum('Foil',40,97,[room(24,1.3)],39,.44);
 const hat=drum('Shutter',44,70,[pan(-25)],42,.32),tom=drum('Rubber',45,87,[pan(29),room(26,1.8)]);
 const low=lane('Offset','bass',{level:82,bassSquare:21,bassSaw:49,bassSub:53},19,[lp(680,2)]);
 const pad=[-55,24,-22,54].map((x,i)=>lane('Drift '+(i+1),'unison',{shape:i===2?'square':'sawtooth',spread:14+i*4,level:57},[89,84,48,88][i],[lp(1080+280*i,1),chorus(25,.28+i*.07),pan(x),room(32,3.8)]));
 const hook=lane('Bent light','osc',{shape:'square',level:35,glide:75},39,[lp(1680),['vibrato',{rate:1.2,depth:12}],delay(23),room(23)]);
 const foil=lane('Polaroid','fm',{fmRatio:2,index:1.8,level:13},91,[pan(37),delay(31,5),room(36)],{attack:3,depth:65,decay:235,sustain:21});
 const reply=lane('Reflection','unison',{shape:'triangle',spread:22,level:64},51,[lp(2150),pan(-36),delay(27),room(29)]);
 // F minor, with a detour through Db and a C dominant pedal.
 const changes=[[29,53,56,63,67],[25,53,56,60,63],[32,51,55,60,70],[27,55,58,62,65],
  [34,53,56,61,72],[25,53,56,60,65],[29,51,56,60,67],[24,52,55,58,61]];
 const motif=[
  [[1,72,3],[6,68,1.5],[9,67,4],[14,63,1]],
  [[0,65,6],[8,60,2],[11,63,4]],
  [[2,67,2],[5,68,2],[8,72,5]],
  [[0,70,3],[4,67,4],[10,65,2],[13,62,2]],
  [[1,65,2],[5,68,6],[12,72,2]],
  [[0,73,5],[6,72,3],[10,68,5]],
  [[2,67,5],[9,63,3],[13,65,2]],
  [[0,64,7],[10,60,2],[13,67,2]]];
 const swing=t=>t+(t%2?.21:0);
 for(let b=0;b<68;b++){
  const i=b%8,j=Math.floor(b/8),half=j===4,fill=i===7,bridge=j===3||half;
  const k=bridge?[4,1,6,7,4,5,3,7][i]:b>=64?[1,3,7,0][i]:i;
  const [r,...ch]=changes[k];
  pad.forEach((s,v)=>{
   const at=b<4||half||b>=64?0:i%2?2:1;
   s(b,at+v*.08,ch[v],b===67?37:half||b<4||b>=64?15:6.4,87);
   if(b>=4&&b<64&&!half)s(b,i%2?11.2:10,ch[v],fill?1.3:4,70);
  });
  if(b>=4&&b<67){
   const pattern=half?[0,7]:i%2?[0,3,6,10]:[0,6,9,10,15];
   for(const t of pattern)if(!fill||t<10)kick(b,[swing(t)],t===0?119:t===9?65:99,46);
   snap(b,half?[8.2]:fill?[4.14]:[4.14,12.14],105,46);
   if(i===2||i===6)snap(b,[11.27],44,52);
   if(!half&&b<64)for(let t=0;t<(fill?10:16);t++)if(t%2===0||t===7||j===6&&t%4===1)hat(b,[swing(t)],t%4===2?98:t%2?42:66,t===14?43:48);
   if(fill||half||b===66)for(const [t,n] of [[10,55],[11,52],[13,48],[15,41]])tom(b,[swing(t)],96-t%3*12,n);
   else if(i%2)tom(b,[14],71,43);
   const riff=half?[[0,0,6],[7,12,5]]:i%2?[[0,0,2],[3,12,1],[6,0,3],[10,7,1],[13,0,2]]:[[0,0,4],[6,0,1.4],[9,12,.65],[10,0,3],[15,7,.6]];
   for(const [t,n,l] of riff)if(!fill||t<10)low(b,swing(t),r+12+n,l,n?84:110);
  }
  if(j===2||j===5||j===6||j===1&&i<4||b>=64){
   for(const [t,n,l] of motif[k])hook(b,swing(t),n+(j===6&&i>=4?12:0),l*.96,94);
  }
  if(bridge||j===6||j===7){
   reply(b,0,ch[3],5,95);reply(b,7.2,ch[1]+12,3,83);reply(b,12,ch[2],3.7,79);
  }
  if(j!==2&&j!==5)for(const t of [3,6,11,14])if(!fill||t<10)foil(b,swing(t),ch[(t+i)%4]+12,1.4,t===6?84:61);
 }
 low(67,0,41,20,104);kick(67,[0],105);
 foil(68,6,75,3,66);foil(69,0,72,6,61);reply(69,5,65,13,72);
 return [[low.roll,'The sixteenths lean late against the snare. Compare the bass with just the kick.'],[pad[3].voice,'Four slightly different spreads pull the chord apart.'],[hook.roll,'The square wave jumps an octave halfway through the last refrain.']];
});
