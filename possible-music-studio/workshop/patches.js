'use strict';
// Every example is a temporary Studio graph, built entirely from catalog products.
function rehearsal(bpm=104){
 const project={items:[],links:[],next:1,bpm,cash:0};
 function add(type,x=0,y=0,params={},count=2){
  const n=1+project.items.filter(m=>m.type===type).length;
  const m=factory.purchase(project.next++,type,n,count);
  Object.assign(m,{x,y,cx:x,cy:y});Object.assign(m.p,params);
  project.items.push(m);
  return m;
 }
 function wire(a,b,port='in',source='send',depth){
  const l={id:project.next++,from:a.id,to:b.id,port,source};
  if(depth!=null)l.depth=depth;
  tuneCable(l,b);project.links.push(l);
  return b;
 }
 function melody(m,values=[60,67,63,70,65,63,58,55]){
  bankLoop(m).notes=values.map(n=>noteAt(Math.abs(n),n<0));
  return m;
 }
 function output(m,x=0,y=0){return wire(m,add('out',x,y,{volume:22}))}
 return {project,add,wire,melody,output};
}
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
  case 'generator':{
   const seq=wire(main,add('seq'),'phrases');
   bankLoop(seq).notes=main.music.output.map(n=>({...n,locked:false}));
   end=playNotes(seq);hint='Premi Genera per cambiare la frase. Blocca Note per conservarne le altezze.';break;
  }
  case 'seq':melody(main);end=playNotes(main);hint='Cambia una nota o silenzia un passo mentre il loop suona.';break;
  case 'noteShift':wire(line(),main,'notes');end=playNotes(main);hint='Prova un’ottava sopra, poi riporta la trasposizione a zero.';break;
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
  case 'lfo':
   end=wire(main,add('osc',0,0,{level:35}),'level','send',40);
   hint='Il movimento lento agisce sul volume. Varia la velocità e la forma d’onda.';break;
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
