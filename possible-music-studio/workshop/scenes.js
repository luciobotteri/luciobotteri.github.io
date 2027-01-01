'use strict';
// A line is a separate instrument on the desk. Negative pitches are silent steps.
// [pitch, duration in steps, velocity] allows long tones without retriggering.
function workshopScene(id,name,genre,bpm,volume,icon,description,compose){
 examples.push({id,name,genre,bpm,icon,description,build(desk){
  const {add,wire,melody,output}=desk,tracks=[];
  function track(label,source,level,fx=[]){
   const y=tracks.length*660;
   const sourceAt=(type,p={})=>add(type,0,y,p);
   let seq,voice,extra;
   if(source.beats){
    seq=sourceAt('drums');
    bankLoop(seq).rows.forEach((row,i)=>{
     row.hits=Array.from(source.beats[i],v=>drumHit(v!=='.',v==='X'?108:v==='x'?76:51,v==='?'?38:100));
    });
    voice=wireRows(desk.project,seq,add('drumKit',790,y));
   }else if(source.live){
    extra=sourceAt('rhythmPulse');extra.music.hits=source.live;
    seq=wire(extra,add('generatorLive',448,y),'clockIn');
    Object.assign(seq.music,{cycle:28,division:8});
    Object.assign(seq.music.recipe,{shape:[2,4,8,6,9,5,3,7],freedom:17});
    voice=wire(seq,add('fm',910,y,{index:.63}),'notes');
   }else if(source.line){
    const steps=source.line.map(n=>Array.isArray(n)?n:[n]);
    seq=melody(sourceAt('seq'),steps.map(n=>n[0]));
    const clip=bankLoop(seq);clip.division=source.div||8;
    clip.notes.forEach((n,i)=>{n.length=steps[i][1]??1;n.velocity=steps[i][2]??86});
    voice=wire(seq,add(source.type||'soundModule',580,y,source.params),'notes');
    if(source.program!=null)voice.music.program=source.program;
   }else voice=sourceAt(source.type,source.params);
   if(seq)seq.alias=label;
   voice.alias=label+' · '+types[voice.type].label;
   let end=voice;
   const effects=fx.map(([type,p])=>end=wire(end,add(type,end.x+size(end)[0]+76,y+45,p)));
   tracks.push({end,level});
   return {seq,voice,extra,effects};
  }
  function drift(target,port,period,level,depth){
   const source=add('smooth',target.x,target.y+224,{period,level});
   wire(source,target,port,'send',depth);return source;
  }
  const steps=compose(track,drift);
  const x=Math.max(...tracks.map(t=>t.end.x+size(t.end)[0]))+104,y=(tracks.length-1)*330;
  const mix=add('mix',x,y,{},tracks.length);
  tracks.forEach(({end,level},i)=>{mix.p[channels[i]]=level;wire(end,mix,channels[i])});
  for(const key of inputs(mix))mix.p[key]=Math.min(100,Math.round(mix.p[key]*volume/32));
  output(mix,x+size(mix)[0]+80,y);
  return [...steps,[mix,'Solo each channel, then bring the other layers back one at a time.']];
 }});
}
const sceneVerb=(size,wet)=>['verb',{size,wet}],sceneEcho=(delay,wet)=>['echo',{delay,wet}],
 sceneLow=cutoff=>['filter',{cutoff,res:0}],sceneTape=wear=>['tape',{wear}],
 sceneChorus=(rate,depth)=>['chorus',{rate,depth}];

workshopScene('checkout','Late Checkout','Lo-fi',76,39,'Music',
 'A lazy electric piano over a dry kit. The last chord leaves a small gap for the pickup.',t=>{
 const keys=t('Window seat',{program:4,line:[[64,3],67,[71,2],-69,62,[60,3],64,[67,2],-67,59,[57,3],60,[64,2],67,-67,[59,2],62,66,[69,2],-69,62]},78,[sceneLow(3400),sceneTape(39),sceneVerb(2.2,17)]);
 t('Inside voice',{program:4,div:4,line:[[59,3],-59,[55,3],-55,[53,3],-53,[54,3],-54]},52,[sceneChorus(.27,23)]);
 t('Upright',{program:32,line:[[40,4],47,-47,43,38,[36,5],43,47,-47,[33,4],40,-40,43,45,[35,5],42,-42,39]},76);
 const beat=t('Brushes',{beats:['X.....x...X..x..','....x.......X..?','x.g.x.g.x.g.x.g.','.......?.......g']},48,[sceneLow(5400)]);
 return [[keys.effects[1],'Bypass Tape for one phrase. Bring it back during the high piano notes.'],[beat.seq,'Turn off the kick on step 7. Listen to the space before the second snare.'],[keys.seq,'Unmute step 4 to fill the gap after B4.']];
});

workshopScene('atrium','Atrium 97','Vaporwave',66,73,'Disc',
 'A slow electric piano jingle drifts against sustained strings and a soft, half-time beat.',t=>{
 const lead=t('Advertisement',{program:5,line:[[68,3],65,63,-63,[60,2],[63,3],65,[58,3],-58,[61,3],60,[56,2],-56,53,[55,2],58,60,[63,2],[-63,2]]},84,[sceneChorus(.35,46),sceneTape(60),sceneEcho(682,26)]);
 t('Ceiling speakers',{program:50,div:2,line:[[56,2],[55,2],[53,2],51,55]},52,[sceneVerb(4,38)]);
 t('Escalator',{program:38,div:4,line:[[37,3],44,[36,3],43,[34,3],41,[39,2],46,39]},62,[sceneLow(970)]);
 const beat=t('Slow motion',{beats:['X......x..x.....','........X.......','..g...x...g...x.','..............?.']},38,[sceneVerb(2.8,28)]);
 return [[lead.effects[0],'Reduce Depth to zero, then widen the pitch movement again.'],[lead.effects[2],'Change the echo from 682 to 455 ms to move it onto eighth notes.'],[beat.effects[0],'Turn the kit almost completely wet to push it behind the strings.']];
});

workshopScene('pool','Indoor Pool','Dreamcore',84,43,'Waves',
 'Two music boxes answer across an empty pool. Their phrases meet in a different place each time.',t=>{
 const box=t('Diving board',{program:10,line:[74,-74,81,[78,2],-78,76,-76,[73,2],[-73,3],69,-69]},74,[sceneEcho(536,30),sceneVerb(4.9,57)]);
 const reply=t('Reflection',{program:8,div:4,line:[62,-62,69,-69,-69,64,66,-66]},56,[['stereo',{pan:32}],sceneVerb(4.6,48)]);
 t('Underwater',{type:'pad',params:{level:26},div:2,line:[[50,4],[47,4],[43,4],[45,4]]},68,[sceneLow(860),sceneChorus(.16,36)]);
 return [[box.effects[1],'Take the room from five seconds down to one. Listen for the separate echoes.'],[reply.seq,'Mute the last two sounding notes. Let the higher box finish alone.'],[box.seq,'Lengthen the last pause by one step to align the two loops.']];
});

workshopScene('between','Somewhere Between','Generative ambient',54,14,'Activity',
 'A slowly rising contour crosses a held fifth. A fourteen-beat bass phrase slips past the pulse.',t=>{
 const live=t('Glass',{live:3},24,[sceneEcho(833,33),sceneVerb(5,58)]);
 t('Undertow',{type:'osc',params:{shape:'sine',level:27},div:4,line:[[36,4],[43,3],[39,4],[34,3]]},68,[['tremolo',{rate:.08,depth:48}]]);
 t('Horizon',{program:89,div:2,line:[[55,4],[58,4],[53,4],[55,4]]},54,[sceneChorus(.09,42),sceneVerb(5,46)]);
 return [[live.seq,'Draw a valley in Contour and listen for seven bars. The pulse stays in place.'],[live.extra,'Reduce the number of hits to one. Let each echo die away.'],[live.effects[0],'Try 556 ms for eighth-note reflections.']];
});

workshopScene('vacant','Vacant','Liminalcore',60,26,'Radio',
 'Ventilation, a wavering electrical hum and a distant announcement. The room keeps running in the gaps.',t=>{
 const air=t('Air duct',{type:'noise',params:{noiseColour:2,level:24}},50,[['band',{cutoff:460,res:2}],['tremolo',{rate:.05,depth:38}]]);
 const hum=t('Fluorescent light',{type:'osc',params:{shape:'sine',freq:110,level:12}},42,[['vibrato',{rate:.19,depth:13}]]);
 const chime=t('Last call',{program:11,div:4,line:[76,71,[66,2],[-66,8],72,71,[-71,10]]},78,[['band',{cutoff:1300,res:0}],sceneTape(48),sceneVerb(5,62)]);
 return [[chime.effects[2],'Bypass the reverb just before the next announcement.'],[air.effects[0],'Sweep the filter slowly between 250 and 900 Hz to change the ventilation noise.'],[hum.voice,'Lower the hum from 110 to 55 Hz. Try headphones at low volume.']];
});

workshopScene('drive','Night Drive','New retrowave',112,10,'AudioLines',
 'A sixteenth-note motor, a descending bass and a wide saw lead over four steady kicks.',t=>{
 const arp=t('Lane markers',{type:'osc',params:{shape:'triangle',level:35},div:16,line:[57,64,72,76,64,72,76,79,53,60,69,72,60,69,72,76,48,55,64,67,55,64,67,72,55,62,69,74,62,69,74,77]},58,[sceneEcho(402,24),['autopan',{rate:.21,depth:39}]]);
 const bass=t('Engine',{type:'bass',params:{level:45},line:[45,45,57,45,41,41,53,41,36,36,48,36,43,43,55,43]},72,[sceneLow(940)]);
 const lead=t('Tail lights',{type:'unison',params:{spread:11},line:[[69,3],71,[72,3],69,[67,3],64,[62,2],-62,64,[69,3],76,[72,3],69,[67,2],64,60,[62,3],-62]},36,[sceneLow(1900),sceneChorus(.48,38),sceneVerb(2.8,23)]);
 t('Road',{beats:['X...X...X...X...','....X.......X...','g.x.g.x.g.x.g.x.','......x.......x.']},66,[sceneVerb(1.3,13)]);
 return [[lead.effects[0],'Open the low-pass filter on the second half of the melody.'],[bass.seq,'Mute the octave jumps on steps 3 and 7 for a flatter bass line.'],[arp.effects[0],'Set the delay to 268 ms. Compare straight eighths with the dotted pulse.']];
});

workshopScene('groove','Side B','Vinyl',72,62,'Disc',
 'A worn record under a quiet piano. Listen for one scratch returning every revolution against the irregular dust.',t=>{
 const keys=t('Runout',{program:4,line:[60,63,[67,2],70,65,[-65,2],58,62,[65,2],[-65,4]]},82,
  [['vinyl',{dust:64,scratch:65,rumble:30,warp:44,groove:46,wet:100}]]);
 t('Felt',{program:32,div:4,line:[[36,3],43,[34,2],41,-41]},49);
 const vinyl=keys.effects[0];
 return [[vinyl,'Set Dust to zero. The scratch returns once every 1.8 seconds, even in the rests.'],
 [keys.seq,'Mute the first two notes. Listen to the surface underneath them.'],
 [vinyl,'Turn Scratch down, raise Warp, then compare with Bypass.']];
});

workshopScene('vault','Water Tower','Reverb Pro',60,28,'Waves',
 'A metal strike leaves a bright tail that hangs across the next phrase. A low pulse stays outside the room.',t=>{
 const metal=t('Railing',{type:'fm',params:{index:2.4},div:16,line:[72,[-72,11],79,[-79,3],75,[-75,15]]},35,
  [['verbPro',{room:87,tail:13,preDelay:91,damping:24,diffusion:65,width:100,motion:32,wet:72}]]);
 t('Outside',{type:'osc',params:{shape:'sine',level:14},div:4,line:[[36,2],[-36,2],[31,2],[-31,2]]},52);
 const room=metal.effects[0];
 return [[room,'Listen across two strikes. Reduce Decay to one second and compare the silence.'],
 [room,'Bring Decay back to 13 seconds. Raise Damping to take the shine off the tail.'],
 [metal.voice,'Mute the source just after a strike. The room keeps ringing.']];
});

workshopScene('tidal','Tidal Glass','Random Smooth',68,39,'Activity',
 'A held saw wave changes colour as the filter drifts. A second voice marks time without following the filter.',(t,drift)=>{
 const bed=t('Current',{type:'osc',params:{shape:'sawtooth',freq:110,level:19}},68,[sceneLow(1230),sceneChorus(.19,42),sceneVerb(4,36)]);
 const smooth=drift(bed.effects[0],'cutoff',4,75,25);
 const mark=t('Marker',{program:10,div:4,line:[69,-69,76,-76,-76,71,-71,-71]},44,[sceneEcho(662,25)]);
 return [[smooth,'Shorten Glide time to half a second. Each new destination is different.'],
 [bed.effects[0],'Move Cutoff to change the center of the drift.'],
 [mark.seq,'Mute the marker phrase to hear the continuous movement alone.']];
});

workshopScene('shards','Glass Negative','Granular',82,92,'Grid2x2',
 'A piano note splits into a second, higher phrase. The fragments recall different moments in the live input.',t=>{
 const pluck=t('Splinters',{program:4,line:[60,67,70,-70,63,[-63,3],58,65,68,[-68,2],62,-62,-62]},84,
  [['granular',{grainMs:166,grainPitch:12,scatter:74,historyMs:120,grainPan:90,wet:64}],sceneVerb(3.6,22)]);
 t('String',{program:42,div:2,line:[[36,2],[34,2],[32,2],[31,2]]},44);
 const cloud=pluck.effects[0];
 return [[cloud,'Move Wet to 100% to isolate the grains. Try Pitch at −12 instead of +12.'],
 [cloud,'Shrink the grains to 35 ms. Bring Scatter to zero to align the fragments.'],
 [pluck.seq,'Change the first note. Listen for it returning after a short delay.']];
});

// Original struck-glass test signal, printed into real, editable session media.
function glassTake(seconds){
 const data=new Float32Array(mediaRate*seconds);
 for(let i=0;i<data.length;i++){
  const t=i/mediaRate,step=Math.floor(t*2),phase=t-step/2;
  const f=2*Math.PI*[294,440,587,392][step%4]*phase;
  data[i]=.42*Math.min(1,phase*650)*Math.exp(-phase*7)*(Math.sin(f)+.38*Math.sin(2.71*f)*Math.exp(-phase*14));
 }
 return pcmWrite(data);
}
examples.push(
 {id:'turnover',name:'Turn the Glass',genre:'Tape study',bpm:120,icon:'AudioWaveform',autoplay:'tapeDeck',
  description:'A glass strike becomes a swell when the tape turns around. Bounce plays through both sides of the gesture.',
  build({add,wire,output}){
   const deck=add('tapeDeck');deck.pcm=glassTake(10);deck.music.loop=1;
   const echo=wire(deck,add('echo',490,95,{delay:375,wet:28}));
   output(echo,845,95);
   return [[deck,'Press Reverse mid-strike. Hold fast forward briefly, then release.'],[deck,'Try 0.5×. The notes drop one octave while the echoes stay in time.'],[echo,'Bypass the echo to hear the bare tape.']];
  }},
 {id:'cutglass',name:'Cut Glass',genre:'Sampling',bpm:120,icon:'AudioWaveform',autoplay:'sampler',
  description:'Slice a resonant hit out of a longer take. The FM voice is already wired for your next recording.',
  build({add,wire,melody,output}){
   const src=wire(melody(add('seq')),add('fm',510,74,{index:1.2}),'notes');
   const sampler=wire(src,add('sampler',855));sampler.pcm=glassTake(4);sampler.music.end=1.5;
   output(sampler,1320,100);
   return [[sampler,'Drag the right edge to 0.5 s. Press Listen on the Sampler to audition the cut.'],[sampler,'Extract the strike. Open in Studio to drag it onto the desk.'],[src,'Change the FM index, then record a new take on the Sampler.']];
  }},
 {id:'twolives',name:'One Strike, Two Lives',genre:'Sample instruments',bpm:96,icon:'Music',
  description:'Two independent cuts of the same sound. One follows notes, the other replaces a drum voice.',
  build({project,add,wire,melody,output}){
   const lead=wire(melody(add('seq')),add('samplePlayer',610),'notes');
   const kit=wireRows(project,add('drums',0,420),add('drumKit',790,420));
   project.fragments=[{id:1,name:'Glass',owner:lead.id,slot:0,pcm:glassTake(.5)},{id:2,name:'Tick',owner:kit.id,slot:1,pcm:glassTake(.12)}];
   const mix=add('mix',1100,300);wire(lead,mix,inputs(mix)[0]);wire(kit,mix,inputs(mix)[1]);output(mix,1510,300);
   return [[mix,'Solo each channel in turn to hear the two cuts.'],[lead,'Reverse the longer cut, then change Root to shift the whole line.'],[kit,'Mute row two. Listen for the missing glass tick.']];
  }}
);

workshopScene('concierge','Concierge FM','Vaporwave',72,48,'Radio',
 'A late-night request line. Muted guitar answers the electric keys just behind the snare.',t=>{
 const keys=t('Velvet',{program:4,line:[[69,3],72,-72,76,[74,2],[71,4],69,-69,64,67,[65,3],69,[72,2],71,-71,[67,2],64,62,[-62,2],64,68]},82,[sceneChorus(.24,34),sceneTape(53),sceneLow(2900)]);
 t('Extension 9',{program:28,line:[[-60,5],60,64,-64,[-60,5],59,62,-62,[-60,5],57,60,-60,[-60,4],59,-59,62,64]},57,[['stereo',{pan:30}],sceneEcho(625,24)]);
 t('Night clerk',{program:33,line:[[41,5],48,-48,52,[40,4],47,52,-52,40,[38,5],45,48,-48,[40,3],47,-47,52,47,44]},74,[sceneLow(1050)]);
 const beat=t('Velour',{beats:['X......x..x....g','....x.......X...','..x...g...x..gg.','..............?.']},47,[sceneLow(4300),sceneVerb(1.6,15)]);
 return [[keys.effects[1],'Bypass Tape and compare the tails of the keys.'],[beat.seq,'Mute the last kick to hear how it leads into beat one.'],[keys.effects[2],'Open the filter slowly to lift the keys above the guitar.']];
});

workshopScene('platinum','Platinum Card','Vaporwave',86,44,'Disc',
 'A polished department-store groove with a clipped slap bass and a brass sting that misses the downbeat.',t=>{
 const bass=t('Magnetic strip',{program:36,line:[34,-34,46,41,-41,44,41,34,31,43,-43,38,43,-43,41,38,36,-36,48,43,-43,46,43,36,41,48,-48,53,48,-48,45,41]},70,[sceneTape(36)]);
 const horns=t('Gold leaf',{program:61,line:[-65,65,[-65,3],69,[72,2],[-72,3],70,67,[-67,3],-63,63,[-63,3],67,[70,2],[-70,2],69,65,[-65,4]]},48,[sceneLow(2200),sceneVerb(2.4,28)]);
 t('Showroom',{program:5,div:4,line:[[62,3],60,[58,3],62,[63,3],62,[60,2],57,60]},74,[sceneChorus(.39,43),sceneEcho(349,24)]);
 t('Chrome',{beats:['X...x...X...x...','....X.......X...','g.x.g.x.g.x.g.xx','......g.......x.']},45,[sceneLow(5400)]);
 return [[bass.seq,'Mute the high octave on step 3. Compare the first two beats.'],[horns.effects[0],'Open the filter to bring out the brass attack.'],[horns.seq,'Turn on the first step to land the horns on the kick.']];
});

workshopScene('holdmusic','Please Stay on the Line','Vaporwave',62,47,'Music',
 'A mellow saxophone slips in and out of a narrow telephone band over a very slow soul vamp.',t=>{
 const sax=t('Operator',{program:65,line:[[-60,3],64,[67,3],69,[71,5],67,64,-64,[-60,2],62,65,[69,4],[67,3],64,[-64,4]]},61,[['band',{cutoff:1350,res:1}],sceneTape(64),sceneEcho(484,32)]);
 t('Waiting room',{program:4,div:4,line:[[60,3],64,[59,3],62,[57,3],60,[59,2],62,59]},77,[sceneChorus(.15,52),sceneVerb(3.8,29)]);
 t('Switchboard',{program:32,div:4,line:[[33,3],40,[36,3],43,[38,3],45,[40,2],47,44]},73);
 t('Half speed',{beats:['X.........x.....','........X.......','..g...x...g...x.','.......?.......g']},36,[sceneTape(56),sceneLow(2600)]);
 return [[sax.effects[0],'Bypass the band-pass to take the sax off the phone.'],[sax.effects[2],'Raise Wet until the pauses fill with replies.'],[sax.effects[1],'Lower Wear to steady the long note.']];
});

workshopScene('halocline','Halocline','Underwater ambient',75,38,'Waves',
 'Light bends where fresh water meets salt. A suspended flute line crosses two slow layers in C minor.',t=>{
 const flute=t('Surface light',{program:73,line:[[-67,4],[74,3],75,[70,6],[-70,2],[65,3],67,[72,4],[-72,3],70,[67,4]]},64,[sceneEcho(600,33),sceneVerb(5,52)]);
 t('Below',{type:'pad',params:{level:26},div:2,line:[[48,4],[44,4],[51,4],[46,4]]},61,[sceneLow(830),sceneChorus(.12,32)]);
 t('Above',{program:89,div:2,line:[[55,4],[58,4],[62,4],[60,4]]},49,[sceneVerb(5,60)]);
 const pearls=t('Suspension',{program:8,line:[72,-72,79,[-79,4],82,[-82,3],75,[-75,3]]},45,[['autopan',{rate:.14,depth:65}],sceneEcho(400,39),sceneVerb(4,45)]);
 return [[pearls.seq,'Extend the last rest by one step to lock the bells to two bars.'],[flute.effects[0],'Switch the delay from 600 to 400 ms for straight eighths.'],[pearls.effects[0],'Listen in headphones and narrow Depth until the bells stay still.']];
});

workshopScene('bathyal','Bathyal Relay','Underwater ambient',68,24,'Activity',
 'A distant sonar answers a bowed bass. The spaces between the pings slowly change as the current passes.',t=>{
 const sonar=t('Hydrophone',{type:'fm',params:{index:.48},line:[81,[-81,6],76,[-76,2],83,[-83,7]]},32,[sceneLow(1950),sceneEcho(662,42),sceneVerb(5,62)]);
 const cello=t('Cable',{program:42,div:4,line:[[38,6],45,[-45,1],[41,5],48,[50,2],[36,6],[43,2],[43,4],[40,3],-40]},76,[sceneChorus(.13,26),sceneVerb(4.6,42)]);
 t('Thermal vent',{type:'noise',params:{noiseColour:2,level:19}},42,[['band',{cutoff:550,res:1}],['tremolo',{rate:.09,depth:68}]]);
 t('Below the shelf',{program:50,div:2,line:[[57,3],60,[64,4],[55,3],57,[59,4]]},60,[sceneLow(1650),sceneVerb(5,50)]);
 return [[sonar.effects[1],'Bypass Echo to distinguish the three transmitted pulses from the reflections.'],[cello.effects[0],'Turn Depth down for a single steady bow.'],[sonar.seq,'Shorten the final rest by two steps. The pings now repeat every two bars.']];
});


// The museum uses ordinary editable desk instruments. No model-specific DSP.
function exhibit(id,name,genre,bpm,description,build){
 examples.push({id,name,genre,bpm,description,build,museum:true,icon:'AudioWaveform'});
}
function museumLine({add,melody},notes,division=8){
 const seq=melody(add('seq'),notes);
 bankLoop(seq).division=division;return seq;
}
function oscillatorBank(d,seq,voices){
 const mix=d.add('mix',1020,150,{},voices.length);
 const sources=voices.map(([shape,freq,level],i)=>{
  const src=shape==='noise'?d.add('noise',620,i*270,{level}):
   d.wire(seq,d.add('osc',620,i*270,{shape,freq,level}),'notes');
  d.wire(src,mix,channels[i]);return src;
 });
 return {mix,sources};
}
function sweep(d,seq,target,x,y,decay,depth,port='cutoff'){
 const env=d.wire(seq,d.add('ahdsr',x,y,{decay}),'notes');
 d.wire(env,target,port,'send',depth);
 return env;
}
exhibit('modeld','Three Oscillators','Minimoog Model D',92,
 'Three oscillators share a single phrase. Two envelopes shape brightness and level. Glide links the pitches. Ladder approximates the four-pole response with soft drive.',d=>{
 const seq=museumLine(d,[36,36,43,-43,46,48,39,43,34,-34,41,46,43,39,38,-38]);
 const {mix,sources}=oscillatorBank(d,seq,[['sawtooth',220,51],['square',221,35],['triangle',110,55],['noise',0,4]]);
 for(const osc of sources.slice(0,3))osc.p.glide=84;
 const low=d.wire(mix,d.add('ladder',1550,180,{cutoff:370,feedback:58,drive:34}));
 const amp=d.wire(low,d.add('gain',2070,180,{boost:-24}));
 const contour=sweep(d,seq,low,1440,570,230,31);
 const loud=sweep(d,seq,amp,1990,570,390,80,'boost');loud.p.sustain=45;
 d.output(amp,2500,180);
 return [[mix,'Solo A. Bring back B for beating, C for the lower octave and D for air.'],[sources[1],'Set 221 Hz to 220 Hz to remove the slow beating.'],[low,'Compare Drive at 10 and 60 while holding Cutoff fixed.'],[contour,'Lengthen Decay to keep the filter open.'],[loud,'Shorten the second envelope to turn each bass note into a pluck.']];
});
exhibit('dual','Narrow Passage','Korg MS-20',111,
 'Two oscillators pass through resonant high-pass and low-pass stages in series. Explore the moving band between them. The original filter circuits and external signal processor are outside this patch.',d=>{
 const seq=museumLine(d,[45,57,52,48,-48,55,52,43,41,53,48,-48,47,50,43,40]);
 const {mix}=oscillatorBank(d,seq,[['square',220,38],['sawtooth',440,26]]);
 const hp=d.wire(mix,d.add('high',1490,180,{cutoff:300,res:5}));
 const lp=d.wire(hp,d.add('filter',1990,180,{cutoff:680,res:5}));
 const env=sweep(d,seq,lp,1810,550,340,36);
 d.output(lp,2430,180);
 return [[hp,'Raise Cutoff until the low notes turn hollow.'],[lp,'Lower the upper edge until only a narrow nasal sound remains.'],[env,'Increase Attack to make the filter open after the note begins.']];
});
exhibit('patch','Copper Telephone','ARP 2600',81,
 'A semi-modular patch study. Mix a dry tone, a metallic ring-modulated branch and noise. A separate sine oscillator feeds the multiplier. A synthetic spring tail follows the filter.',d=>{
 const seq=museumLine(d,[57,-57,64,69,60,-60,67,62]);
 const {add,wire,output}=d;
 const dry=wire(seq,add('osc',620,0,{shape:'triangle',level:48}),'notes');
 const wet=wire(seq,add('osc',620,285,{shape:'sine',level:47}),'notes');
 const ring=wire(wet,add('dualRing',1010,285));
 const carrier=add('osc',1000,600,{freq:173,level:95});wire(carrier,ring,'carrier');
 const mix=add('mix',1410,220,{},3);
 [dry,ring,add('noise',620,570,{level:3})].forEach((m,i)=>wire(m,mix,channels[i]));
 const lp=wire(mix,add('filter',1880,220,{cutoff:510,res:3}));
 sweep(d,seq,lp,1770,570,480,47);
 const room=wire(lp,add('spring',2310,220,{springTone:5100,wet:35}));output(room,2760,220);
 return [[mix,'Solo B to isolate the metallic sidebands.'],[carrier,'Move Frequency slowly while the sequence repeats.'],[room,'Bypass Spring to hear the abrupt ends of the pulses.']];
});
exhibit('acid','Silver Steps','Roland TB-303 · study',126,
 'A gliding saw, a driven four-pole sweep and sixteen steps. Velocity marks the accents. Dedicated slide and the coupled accent circuit are missing.',d=>{
 const seq=museumLine(d,[36,48,-48,36,43,36,46,-46,36,39,48,36,-36,43,38,34],16);
 bankLoop(seq).notes.forEach((n,i)=>{n.velocity=[0,4,10,13].includes(i)?125:64;n.gate=i%3?58:93});
 const osc=d.wire(seq,d.add('osc',640,70,{shape:'sawtooth',level:31,glide:59}),'notes');
 const low=d.wire(osc,d.add('ladder',1120,70,{cutoff:280,feedback:77,drive:42}));
 const env=sweep(d,seq,low,1040,420,155,28);
 d.output(low,1570,70);
 return [[low,'Slowly lift Cutoff over four passes.'],[env,'Shorten Decay for a sharper bite.'],[osc,'Raise Glide to 180 ms, then compare saw and square waves.'],[seq,'Open Velocity and move an accent to a silent step after enabling it.']];
});
exhibit('bluevoices','Four in Blue','Roland Juno-60 · study',84,
 'Watch four voices take a chord, then listen to the chorus. A common LFO moves all four pulse widths. This reduction shares a filter and omits the two other voices and sub oscillators.',d=>{
 const roll=d.add('pianoRoll'),q=scoreQuarter;
 roll.music.notes=[[50,57,60,65],[46,53,57,62],[48,55,58,64],[45,52,55,60]].flatMap((chord,i)=>chord.map(note=>({note,start:i*2*q,duration:Math.round(1.82*q),velocity:84})));
 const allocator=d.wire(roll,d.add('voiceAllocator',600,270),'notes');
 const mix=d.add('mix',1560,270,{},4);
 const lfo=d.add('lfo',600,710,{rate:.23,level:65});
 allocationPorts.forEach((port,i)=>{
  const osc=d.wire(allocator,d.add('pulseOsc',1010,270*i,{duty:47,level:22}),'notes',port);
  d.wire(lfo,osc,'duty','send',58);
  d.wire(osc,mix,channels[i]);
 });
 const filter=d.wire(mix,d.add('filter',1890,270,{cutoff:1430,res:2}));
 const chorus=d.wire(filter,d.add('chorus',2310,270,{rate:.37,depth:58}));d.output(chorus,2740,270);
 return [[allocator,'Follow the four pitches as each chord changes.'],[lfo,'Turn Level down to stop the movement of all four pulse widths.'],[chorus,'Bypass Chorus for two chords, then bring it back.'],[filter,'Lower the cutoff for a darker pad.']];
});
exhibit('operators','Porcelain Keys','Yamaha DX7 · study',94,
 'Six sine operators in three pairs. A soft body, a tine and a high shimmer share a note. This is one editable routing with fixed Hz deviations, without DX feedback or dedicated operator contours.',d=>{
 const seq=museumLine(d,[53,60,64,69,-69,67,60,52,50,57,60,65,64,-64,57,55]);
 const mix=d.add('mix',1700,220,{},3);
 const pairs=[[1,1,125,44],[3,2,480,26],[7,4,820,12]].map(([ratio,base,deviation,level],i)=>{
  const mod=d.wire(seq,d.add('operator',630,i*280,{fmRatio:ratio,level:65}),'notes');
  const car=d.wire(seq,d.add('operator',1160,i*280,{fmRatio:base,deviation,level}),'notes');
  mod.alias='Mod '+(i+1);car.alias='Carrier '+(i+1);
  d.wire(mod,car,'fmIn');d.wire(car,mix,channels[i]);return {mod,car};
 });
 const room=d.wire(mix,d.add('verb',2080,220,{size:2.7,wet:26}));d.output(room,2500,220);
 return [[mix,'Solo B to isolate the tine.'],[pairs[1].car,'Start with Deviation at zero. Raise it to hear new partials.'],[pairs[1].mod,'Change Ratio from 3 to 2, then try a fractional ratio.']];
});
exhibit('ribbon','One Ribbon','Mellotron M400 · study',68,
 'One original bowed tone lives on a three-second fragment. Each key changes its speed. A real tape keyboard has an independent strip for every key.',d=>{
 const seq=museumLine(d,[48,55,58,53,51,50,46,43],4);
 bankLoop(seq).notes.forEach(n=>n.length=2);
 const player=d.wire(seq,d.add('samplePlayer',660,40),'notes');player.music.mode=1;
 const data=new Float32Array(3*mediaRate);
 for(let i=0;i<data.length;i++){
  const t=i/mediaRate,p=2*Math.PI*130.8128*t+.28*Math.sin(29*t)+.18*Math.sin(4*t);
  data[i]=Math.min(1,t*6,(3-t)*4)*(.28*Math.sin(p)+.12*Math.sin(2*p)+.08*Math.sin(3*p)+.04*Math.sin(5*p));
 }
 d.project.fragments=[{id:1,name:'Ribbon',owner:player.id,slot:0,pcm:pcmWrite(data)}];
 const tape=d.wire(player,d.add('tape',1110,40,{wear:53}));
 const room=d.wire(tape,d.add('verb',1530,40,{size:4,wet:38}));d.output(room,1980,40);
 return [[player,'Switch Reverse on to hear the other end of the fragment.'],[tape,'Compare the dry fragment with the unstable pitch of the tape.'],[seq,'Raise a note by an octave and listen for the fragment to run out sooner.']];
});


function labScene(id,name,bpm,description,build){
 examples.push({id,name,bpm,description,build,icon:'Waves',genre:'Signal lab'});
}
labScene('tideline','Tidal Neon',88,'A gliding bass line changes colour between the notes. One slow wave bends the pulse width while the pitch catches up.',d=>{
 const s=museumLine(d,[36,48,43,51,34,41,46,53,32,44,-44,48,39,43,41,38]);
 const pulse=d.wire(s,d.add('pulseOsc',705,0,{glide:260,duty:46,level:31}),'notes');
 const tide=d.add('lfo',220,690,{rate:.18,level:80});d.wire(tide,pulse,'duty','send',70);
 const echo=d.wire(pulse,d.add('echo',1240,0,{delay:511,wet:23}));
 d.wire(pulse,d.add('scope',1240,340));d.output(echo,1640,0);
 return [[pulse,'Compare 0 and 260 ms of Glide.'],[tide,'Turn Level down to stop the width sweep.'],[pulse,'Try Width at 15% with the sweep stopped.']];
});
labScene('intersection','Two Keys, One Lock',96,'A five-step melody multiplies a seven-step rhythm. The ring only sounds where both lines overlap.',d=>{
 const a=d.wire(museumLine(d,[57,64,-64,60,67]),d.add('osc',640,0,{level:62}),'notes');
 const second=museumLine(d,[43,-43,46,48,50,-50,55]);second.y=670;
 const b=d.wire(second,d.add('osc',640,670,{level:83,shape:'triangle'}),'notes');
 const product=d.wire(a,d.add('dualRing',1100,345));d.wire(b,product,'carrier');
 const space=d.wire(product,d.add('spring',1510,345,{wet:24}));d.output(space,1930,345);
 return [[product,'Turn Wet down to hear the five steps alone.'],[b,'Mute this oscillator at 100% wet. Both tones disappear.'],[second,'Change a single rest and listen for the full 35-step cycle.']];
});
labScene('gutter','Rain on a Fire Escape',73,'A burst of pink noise opens a driven filter. The metallic decay belongs to the spring, not the noise.',d=>{
 const clock=d.add('rhythmPulse');clock.music.hits=5;
 const env=d.wire(clock,d.add('ahdsr',510,0,{decay:74}),'fire');
 const noise=d.add('noise',1040,480,{noiseColour:1,level:0});
 d.wire(env,noise,'level','send',65);
 const filter=d.wire(noise,d.add('ladder',1510,480,{feedback:72,drive:51,cutoff:430}));
 d.wire(env,filter,'cutoff','send',49);
 const tank=d.wire(filter,d.add('spring',1940,480,{springTone:6400,wet:56}));
 d.output(tank,2350,480);
 return [[tank,'Bypass Spring to uncover the tiny noise bursts.'],[filter,'Raise Resonance and sweep Cutoff to tune the ringing.'],[env,'Stretch Decay until separate drops become a shower.']];
});
labScene('kiln','Glass Kiln',77,'Three FM operators in series. A slow second pattern reshapes the bright edge of the melody.',d=>{
 const seq=museumLine(d,[53,60,67,69,64,60,55,57]);
 const slow=museumLine(d,[41,45,48,43,46],2);slow.y=680;
 const top=d.wire(slow,d.add('operator',650,680,{fmRatio:5,level:52}),'notes');
 const mid=d.wire(seq,d.add('operator',1180,370,{fmRatio:2,deviation:280,level:63}),'notes');
 const end=d.wire(seq,d.add('operator',1710,0,{deviation:440,level:34}),'notes');
 d.wire(top,mid,'fmIn');d.wire(mid,end,'fmIn');
 const room=d.wire(end,d.add('verb',2260,0,{size:3.3,wet:34}));d.output(room,2680,0);
 return [[end,'Take Deviation to zero to isolate the final sine. Restore it to 440 Hz.'],[mid,'Raise Deviation to let the slower line colour the first.'],[top,'Mute this operator to hear the two-operator version.']];
});

