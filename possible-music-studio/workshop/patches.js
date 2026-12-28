'use strict';
// Every example is a temporary Studio graph, built entirely from catalog products.
function listeningPatch(type,count,voice){
 const {project,add,wire,melody,output}=rehearsal();
 const main=add(type==='drumMachine'?'drums':type,0,0,{},count);
 const line=()=>melody(add('seq'));
 const synth=()=>add('osc',0,0,{shape:'triangle',level:50});
 const drums=()=>add('drums');
 let hint='Muovi i controlli durante l’ascolto.',selectVoice=false;
 let end=main;
 function playNotes(m){
  selectVoice=true;
  return wire(m,voice==='soundModule'?add(voice):synth(),'notes');
 }
 switch(type){
  case 'audioInput':
   hint='Use headphones. Press Listen, then enable Microphone, Computer or both. For Computer, share a different tab with audio.';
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
  case 'seq':melody(main);end=playNotes(main);hint='Cambia una nota o silenzia un passo mentre il loop suona.';break;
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
  case 'miniKeys':end=playNotes(main);hint='Suona direttamente i tasti. Ascolta esegue una breve prova di tre note.';break;
  case 'soundModule':wire(line(),main,'notes');hint='Cambia timbro con le frecce. Al primo ascolto attendi il caricamento della banca.';break;
  case 'rhythmPulse':end=wire(main,add('drumKit'),'hit0');hint='Sposta i colpi toccando l’anello o varia il loro numero.';break;
  case 'interplay':{
   end=add('drumKit');
   main.music.rolls=[0,2,1,1,0,2,1,0,0,1,2,1,0,1,0,2].flatMap((v,i)=>[v,(i+1)%3,i%3]);
   for(let j=0;j<3;j++)wire(main,end,'hit'+j,'trig'+j);
   hint='A, B e C pilotano cassa, rullante e hi-hat. Cambia la relazione tra le voci.';break;
  }
  case 'drums':case 'drumMachine':
   end=wire(main,add('drumKit'),'kitIn');
   if(type==='drumMachine')addStandardParts(project,main,end);
   hint='Attiva e disattiva i colpi nelle righe del sequencer.';break;
  case 'drumKit':wire(drums(),main,'kitIn');hint='Tocca Kick per cambiare la cassa o M per silenziarla.';break;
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
  case 'mix':
   inputs(main).forEach((port,i)=>{
    const m=add('osc',0,0,{freq:[131,196,262,311,392,466,523,622,784,932,1047,1245][i],level:Math.max(7,Math.floor(58/count))});
    wire(m,main,port);
   });
   hint='Ogni ingresso contiene una nota diversa. Abbassa i canali per isolare le voci.';break;
  case 'scope':case 'spectrum':case 'out':{
   const src=wire(line(),add('osc',0,0,{shape:'sawtooth',level:35}),'notes');
   wire(src,main);
   if(type==='out')end=null;
   else {end=src;hint='Il segnale raggiunge in parallelo lo schermo e l’uscita.'}
   break;
  }
  default:
   if(portMap(main).notes)wire(line(),main,'notes');
   else if(portMap(main).in){
    const src=wire(line(),add('osc',0,0,{shape:'sawtooth',level:48}),'notes');
    wire(src,main);
    hint='Confronta Attivo e Bypass dal pulsante audio dello strumento.';
    if(type==='invert'){
     const dry=wire(src,add('gain',0,0,{boost:-6}));
     end=wire(main,add('out',0,0,{volume:20}));wire(dry,end);end=null;
     hint='La copia diretta è attenuata di 6 dB. Porta il livello vicino al 50% per sentire la cancellazione.';
    }
   }else if(types[type].group==='beat')hint='Tocca i passi e varia il tempo del pattern.';
 }
 if(end)output(end);
 return {project,main,hint,selectVoice};
}
