'use strict';
// Every example is a temporary Studio graph, built entirely from catalog products.
function listeningPatch(type,count,voice){
 const {project,add,wire,melody,output}=rehearsal();
 const main=add(type==='drumMachine'?'drums':type,0,0,{},count);
 if(isPercussion(main)&&type!=='drumMachine')setLanes(main,count);
 const line=()=>melody(add('seq'));
 const synth=()=>add('osc',0,0,{shape:'triangle',level:50});
 function companion(id){
  const partner=add(id);
  setLanes(partner,main.lanes);
  return partner;
 }
 let hint='Muovi i controlli durante l’ascolto.',selectVoice=false;
 let end=main,scope,sourceLink;
 const tips={
  out:'Watch the two channels respond to the notes.',
  kick:'Turn on every other step, then add a second kick just before the loop repeats.',
  snare:'Move a backbeat one step earlier and listen for the change in emphasis.',
  hat:'Fill the row, then remove every other hit to halve the pulse.',
  clap:'Place two adjacent hits and increase Tempo until they nearly merge.',
  tom:'Try three hits in a row followed by a long gap.',
  bell:'Space the hits further apart to hear the full ring.',
  osc:'Switch from a steady tone to a sequence. Raise Glide to hear the pitch travel. Compare the four wave shapes on the scope.',
  unison:'Start with a fixed tone. Compare the triangle and saw waves, then increase Spread to hear the beating.',
  fm:'Try FM ratio at 1×, 2× and 2.4×. Raise Index slowly to bring out overtones.',
  bass:'Bring Saw down, then balance the square and sine one octave below.',
  pad:'Set Voice 2 to 3 or 4 semitones to hear minor or major against the root.',
  organ:'Start with 1× alone. Add 2× for the octave, then 3× and 6× for colour.',
  noise:'Switch from white to pink to brown. Watch the upper frequencies fade on the spectrum.',
  noisePro:'Solo one colour by turning the other two down. Narrow the band with Low cut and High cut. Raise Swell to hear the pulse.',
  ambience:'Choose Train. Turn Bed down to isolate the wheels, then increase Pace. Try Ocean to hear the same gesture shape a wave.',
  vinylBasic:'Turn Wear up slowly. Listen for the repeated scratch between notes.',
  spring:'Use Tone to darken the metallic tail. Turn Wet down to hear the dry strikes.',
  ladder:'Raise Resonance, then sweep Cutoff and compare low and high Drive.',
  filter:'Lower Cutoff to remove the high harmonics. Add resonance to emphasize the edge.',
  high:'Raise Cutoff until only the bright edge of the saw remains.',
  band:'Sweep Cutoff to isolate one narrow band, then increase resonance.',
  notch:'Increase resonance and sweep the gap through the saw harmonics.',
  allpass:'The dry signal plays in parallel. Sweep Cutoff to hear phase cancellation.',
  peak:'Boost a band, then sweep its center frequency.',
  loweq:'Raise the boost to bring out the body of the low notes.',
  higheq:'Cut the high shelf to soften the bright saw.',
  tape:'Turn Wear up slowly. Compare the drift and softened highs with Bypass.',
  tapePro:'Raise Wow alone, then add Flutter. Listen for slow drift and fast pitch wobble.',
  vinyl:'Bring up Dust and Scratch separately to compare random clicks and a repeating mark.',
  verbPro:'Lengthen the tail, then damp the highs. Listen in the gaps.',
  granular:'Set Wet to 100%, then shrink the grains and spread them in stereo.',
  echo:'Change the delay until the repeats fill the gaps.',
  slap:'Increase the mix to hear a close double of each note.',
  verb:'Increase the room size. Listen to the tail in the rests.',
  chorus:'Raise Depth to thicken a sustained note.',
  flanger:'Keep the speed low and raise Depth to hear the sweep.',
  phaser:'Change Rate to move the notches through the saw harmonics.',
  tremolo:'Raise Depth to hear the volume pulse, then change Rate.',
  vibrato:'Increase Depth slightly to hear the pitch move.',
  autopan:'Listen in headphones. Raise Depth to hear the full left-to-right travel.',
  ring:'Move the oscillator frequency slowly to hear the metallic sidebands.',
  saturate:'Raise Drive. Compare the rounded peaks with the original signal.',
  fuzz:'Bring up Drive to flatten the peaks, then blend back the dry tone.',
  crush:'Reduce Bits to hear steps appear on the quiet notes.',
  compress:'Lower Threshold, then increase Ratio to pull the accents closer to the quiet hits.',
  limit:'Lower Threshold to catch the loudest hits, then adjust Release.',
  gain:'Raise gain and watch the waveform grow. On the desk, connect an LFO to Boost for tremolo.',
  stereo:'Listen on headphones. On the desk, connect an LFO to Pan for automatic movement.'
 };
 function playNotes(m){
  selectVoice=true;
  return wire(m,voice==='soundModule'?add(voice):synth(),'notes');
 }
 switch(type){
  case 'dualRing':
   wire(wire(line(),synth(),'notes'),main);wire(add('osc',0,0,{freq:93,level:95}),main,'carrier');
   hint='Bring Wet from 0 to 100% to hear the carrier split the melody.';break;
  case 'pulseOsc':case 'operator':{
   const seq=line();wire(seq,main,'notes');sourceLink=project.links.at(-1);
   if(type==='pulseOsc'){
    wire(add('lfo',0,0,{rate:.37,level:75}),main,'duty','send',55);
    hint='Watch Width shift the pulse, then raise Glide to bend between notes.';
   }else{
    wire(add('operator',0,0,{freq:165,level:62}),main,'fmIn');
    hint='Set Deviation to zero, then bring in the other operator.';
   }
   break;
  }
  case 'remote':{
   const voice=synth();
   end=wire(wire(line(),voice,'notes'),add('filter',0,0,{cutoff:800}));
   const action=(m,parameter,value)=>({instrumentId:m.id,parameter,value});
   const [soft,bright,dial,slider]=main.music.controls;
   Object.assign(soft,{name:'Soft',actions:[action(voice,'shape','triangle'),action(end,'cutoff',420)]});
   Object.assign(bright,{name:'Bright',actions:[action(voice,'shape','sawtooth'),action(end,'cutoff',3600)]});
   Object.assign(dial,{name:'Cutoff',kind:'dial',actions:[action(end,'cutoff',800)]});
   Object.assign(slider,{name:'Level',kind:'slider',actions:[action(voice,'level',50)]});
   hint='Try Soft and Bright, then sweep Cutoff and adjust Level.';break;
  }
  case 'speech':
   hint='Change Pitch while speaking. Edit the Italian text, then press Play to restart.';break;
  case 'vocoder':
   wire(add('speech'),main);wire(add('osc',0,0,{shape:'sawtooth',freq:110,level:50}),main,'carrier');
   hint='Listen to Speech through a sawtooth. Reduce Wet to hear the original.';break;
  case 'follower':
   wire(add('speech'),main);
   end=wire(main,add('osc',0,0,{level:0,freq:165}),'level','send',70);
   hint='Speech opens the level of a silent oscillator. Lengthen Release to join syllables.';break;
  case 'vowel':
   wire(add('osc',0,0,{shape:'sawtooth',freq:110,level:45}),main);
   hint='Drag between vowels. Change Depth to sharpen the resonances.';break;
  case 'audioInput':
   hint='Use headphones. Enable Microphone, Computer or both. For Computer, share a different tab with audio.';
   break;
  case 'tapeDeck':case 'sampler':case 'samplePlayer':{
   const hit=Float32Array.from({length:12000},(_,i)=>.55*Math.sin(i*.0576)*Math.exp(-i/2650));
   if(type==='samplePlayer'){
    project.fragments=[{id:1,owner:main.id,slot:0,name:'Bell',pcm:pcmWrite(hit)}];
    wire(line(),main,'notes');hint='Try Reverse, then Loop and change Root.';
   }else{
    const tape=type==='tapeDeck',data=new Float32Array(mediaRate*(tape?10:4));
    for(let i=0;i<8;i++)data.set(hit,i*12000);
    main.pcm=pcmWrite(data);
    if(!tape)main.music.end=.5;
    wire(wire(line(),synth(),'notes'),main);
    hint=tape?'Try Bounce and change speed. Record replaces the tape at the head.':'Move the selection, audition it or record a fresh take.';
   }
   break;
  }
  case 'generator':{
   const seq=wire(main,add('seq'),'phrases');
   bankLoop(seq).notes=main.music.output.map(n=>({...n,locked:false}));
   end=playNotes(seq);hint='Premi Genera per cambiare la frase. Blocca Note per conservarne le altezze.';break;
  }
  case 'seq':{
   melody(main,[60,67,63,70,-65,63,58,55]);
   bankLoop(main).notes.forEach((note,i)=>Object.assign(note,{
    length:[2,1,1,4,1,2,1,4][i],ratchet:i===3?3:i===5?2:1,
    gate:i%2?70:95,velocity:i%2?76:106
   }));
   end=playNotes(main);hint='Listen to step 4. Change Ratchet to split the note, then shorten Gate to hear space between attacks.';break;
  }
  case 'pianoRoll':{
   const q=scoreQuarter;
   main.music.notes=[[0,48,3],[0,55,2],[1,60,1],[2,63,1],[4,53,3],[4,56,2],[5,60,1],[6,58,1]].map(([x,n,d])=>({note:n,start:x*q,duration:d*q,velocity:85}));
   wire(add('miniKeys'),main,'notes');
   end=wire(main,add('soundModule'),'notes');hint='Open Edit roll and drag a note. Arm Rec to layer the keyboard over the chords.';break;
  }
  case 'repeaterPro':case 'repeater':{
   if(type==='repeaterPro')Object.assign(main.music,{rush:60,rise:-75,hits:6});
   const source=melody(add('seq'),[48,55,53,52]);bankLoop(source).division=2;for(const note of bankLoop(source).notes)note.length=2;
   wire(source,main,'notes');end=wire(main,add('soundModule'),'notes');
   hint='Hold a chord on a keyboard or use these long notes. Try three hits, then shorten Gate.';break;
  }
  case 'chordMaker':{
   const source=melody(add('seq'),[48,53,50,55]);bankLoop(source).division=2;
   wire(source,main,'notes');
   end=wire(main,add('soundModule'),'notes');hint='Change pads, then move Strum left or right. Edit a custom pad to build your own chord.';break;
  }
  case 'voiceAllocator':{
   wire(add('miniKeys'),main,'notes');
   allocationPorts.forEach(port=>output(wire(main,add('osc',0,0,{shape:'triangle',level:22}),'notes',port)));
   end=null;hint='Watch four notes fill the outputs. The fifth replaces the oldest. Connect each output to a different voice.';break;
  }
  case 'noteArp':{
   const src=melody(add('seq'),[60,65,57,55]);bankLoop(src).division=2;
   wire(src,main,'notes');end=playNotes(main);hint='Long notes set the root. Try changing the scale and direction.';break;
  }
  case 'noteShift':{
   wire(line(),main,'notes');
   const control=melody(add('seq'),[48,45,51]),clip=bankLoop(control);
   clip.division=2;clip.notes.forEach((n,i)=>n.length=i?8:16);
   wire(control,main,'transposeIn');end=playNotes(main);
   hint='Il secondo Sequencer traspone la melodia di 0, −3 e +3 semitoni per 8, 4 e 4 battute.';break;
  }
  case 'generatorLive':end=playNotes(main);hint='Disegna una salita su Contour. Aumenta Libertà e ascolta il giro successivo.';break;
  case 'miniKeys':end=playNotes(main);hint='Suona direttamente i tasti.';break;
  case 'soundModule':wire(line(),main,'notes');hint='Cambia timbro con le frecce. Al primo ascolto attendi il caricamento della banca.';break;
  case 'triggerRepeaterPro':case 'triggerRepeater':{
   if(type==='triggerRepeaterPro')Object.assign(main.music,{rush:70,rise:-75,hits:7});
   const src=add('rhythmPulse');src.music.hits=2;
   wire(src,main,'clockIn');end=wire(main,add('drumKit'),'hit1');
   hint='Two pulses per bar feed the snare. Change Hits or bypass to hear the original pulses.';break;
  }
  case 'rhythmPulse':end=wire(main,add('drumKit'),'hit0');hint='Sposta i colpi toccando l’anello o varia il loro numero.';break;
  case 'interplay':{
   end=add('drumKit');
   main.music.rolls=[0,2,1,1,0,2,1,0,0,1,2,1,0,1,0,2].flatMap((v,i)=>[v,(i+1)%3,i%3]);
   for(let j=0;j<3;j++)wire(main,end,'hit'+j,'trig'+j);
   hint='A, B e C pilotano cassa, rullante e hi-hat. Cambia la relazione tra le voci.';break;
  }
  case 'drums':case 'drumMachine':
   end=wireRows(project,main,companion('drumKit'));
   if(type==='drumMachine')addStandardParts(project,main,end);
   hint='Attiva e disattiva i colpi nelle righe del sequencer.';break;
  case 'drumMapper':{
   const seq=melody(add('seq'),[36,38,42,46,36,42,38,42]);
   wire(seq,main,'notes');end=wireRows(project,main,companion('drumKit'));
   hint='Match a row to a note in the sequence. Each match fires its drum.';break;
  }
  case 'drumKitPro':case 'drumKit':wireRows(project,companion('drums'),main);hint='Tocca Kick per cambiare la cassa o M per silenziarla.';break;
  case 'ahdsr':
   wire(add('rhythmPulse'),main,'fire');end=wire(main,add('osc',0,0,{level:0}),'level','send',55);
   hint='Each pulse opens the oscillator level. Try a slow Attack, then shorten Time and Release.';break;
  case 'envelope':
   wire(add('rhythmPulse'),main,'fire');end=wire(main,add('osc',0,0,{level:0}),'level','send',55);
   hint='Ogni impulso apre il volume dell’oscillatore. Metti in mute per sentire la differenza.';break;
  case 'smooth':{
   const filter=wire(wire(line(),add('osc',0,0,{shape:'sawtooth',level:34}),'notes'),add('filter',0,0,{cutoff:1200}));
   wire(main,filter,'cutoff','send',27);end=filter;
   hint='Shorten the time between random targets. Listen to the tone move without repeating a fixed sweep.';break;
  }
  case 'lfo':
   end=wire(main,add('osc',0,0,{level:35}),'level','send',40);
   hint='Il movimento lento agisce sul volume. Varia la velocità e la forma d’onda.';break;
  case 'noteOutput':{
   wire(line(),main,'notes1');
   end=add('out');
   selectorKeys(main).forEach((port,i)=>{
    const voice=add('osc',0,0,{shape:shapes[i%4],level:30});
    wire(main,voice,'notes',port);wire(voice,end);
   });
   hint='Route the next note to a different oscillator.';end=null;break;
  }
  case 'audioOutput':{
   wire(wire(line(),synth(),'notes'),main,'audio1');
   const out=add('out');
   selectorKeys(main).forEach((port,i)=>wire(wire(main,add('filter',0,0,{cutoff:160*2**(i*.85)}),'in',port),out));
   hint='Each output routes the same sound through a different low-pass filter.';end=null;break;
  }
  case 'phraseOutput':{
   const g=add('generator'),out=add('out');g.music.auto=true;
   wire(g,main,'phrases1');
   selectorKeys(main).forEach((port,i)=>{
    const seq=melody(add('seq'),i?[-48,-48,-48,-48]:[48,55,60,55]);
    wire(main,seq,'phrases',port);
    wire(wire(seq,add('osc',0,0,{shape:shapes[i%4],level:Math.max(8,42/count)}),'notes'),out);
   });
   hint='Choose the sequencer that receives the next phrase. Others keep playing their loops.';end=null;break;
  }
  case 'audioSelector':
   selectorKeys(main).forEach((port,i)=>wire(add('osc',0,0,{level:32,freq:165+55*i}),main,port));
   hint='Select an input to hear its oscillator.';break;
  case 'noteSelector':
   selectorKeys(main).forEach((port,i)=>wire(melody(add('seq'),[48+i*3,55+i*3]),main,port));
   end=playNotes(main);hint='Switch between running sequences. Both keep time.';break;
  case 'phraseSelector':{
   const seq=wire(main,add('seq'),'phrases');
   selectorKeys(main).forEach((port,i)=>{
    const g=add('generator');g.music.auto=true;
    wire(g,main,port);
    if(!i)bankLoop(seq).notes=g.music.output.map(n=>({...n,locked:false}));
   });
   end=playNotes(seq);hint='The generators send new phrases each cycle. Select which one can write the next phrase.';break;
  }
  case 'mixPro':case 'mix':
   inputs(main).forEach((port,i)=>{
    const m=add('osc',0,0,{freq:[131,196,262,311,392,466,523,622,784,932,1047,1245][i],level:Math.max(7,Math.floor(58/count))});
    wire(m,main,port);
   });
   if(type==='mixPro'){
    main.strips=mixStrips(main);main.strips.a.fxA=42;main.strips.b.fxB=30;
    for(const [i,fx] of ['verb','echo'].entries()){
     const effect=add(fx);wire(main,effect,'in','send'+(i+1));wire(effect,main,'return'+'AB'[i]);
    }
    hint='FX 1 feeds reverb. FX 2 feeds echo. Try muting a channel or changing a return.';break;
   }
   hint='Ogni ingresso contiene una nota diversa. Abbassa i canali per isolare le voci.';break;
  case 'scope':case 'spectrum':case 'out':{
   const src=wire(line(),add('osc',0,0,{shape:'sawtooth',level:35}),'notes');
   wire(src,main);
   if(type==='out')end=null;
   else {end=src;hint='Il segnale raggiunge in parallelo lo schermo e l’uscita.'}
   break;
  }
  default:
   if(portMap(main).notes){
    wire(line(),main,'notes');sourceLink=project.links.at(-1);
   }
   else if(portMap(main).in){
    const gaps=['vinyl','vinylBasic','verb','verbPro','spring','echo','slap','granular'].includes(type);
    const sustained=['flanger','chorus','phaser','vibrato','tremolo','autopan'].includes(type);
    const src=add('osc',0,0,{shape:'sawtooth',level:48});
    if(!sustained)wire(gaps?melody(add('seq'),[60,-60,-60,67,-67,-67,-67,-67]):line(),src,'notes');
    if(['compress','limit','crush'].includes(type)){
     src.p.level=90;
     bankLoop(project.items.find(m=>m.type==='seq')).notes.forEach((n,i)=>n.velocity=i%2?34:120);
    }
    wire(src,main);
    if(type==='allpass'){end=wire(main,add('out',0,0));wire(src,end);end=null}
    hint='Confronta Attivo e Bypass dal pulsante audio dello strumento.';
    if(type==='invert'){
     const dry=wire(src,add('gain',0,0,{boost:-6}));
     end=wire(main,add('out',0,0));wire(dry,end);end=null;
     hint='La copia diretta è attenuata di 6 dB. Porta il livello vicino al 50% per sentire la cancellazione.';
    }
   }else if(types[type].group==='beat')hint='Tocca i passi e varia il tempo del pattern.';
 }
 if(end)output(end);
 if(end&&(sourceLink||['noise','noisePro','ambience','gain','fuzz','crush','saturate','compress','limit','tremolo'].includes(type)))
  scope=wire(end,add(['noise','noisePro','ambience'].includes(type)?'spectrum':'scope'));
 return {project,main,hint:tips[type]||hint,selectVoice,scope,sourceLink};
}
