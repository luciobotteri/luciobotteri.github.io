'use strict';
// Each guide points to an instance. Navigating a guide never rebuilds the graph.
const examples=[
 {id:'profilo',name:'Disegnare il tempo',bpm:96,icon:'Activity',
  description:'La stessa curva produce melodie diverse quando sposti gli attacchi.',
  build({add,wire,output}){
   const rhythm=add('rhythmPulse',0,50),live=add('generatorLive',460),osc=add('osc',930,80,{shape:'triangle'});
   live.music.recipe.freedom=0;
   wire(rhythm,live,'clockIn');wire(live,osc,'notes');output(osc,1310,107);
   return [[live,'Disegna una salita da sinistra a destra. A ogni giro sentirai la melodia ripartire dal basso.'],
    [rhythm,'Premi Ruota. Ascolta quali note della curva cadono ora sui cinque colpi.'],
    [live,'Alza Libertà al 30%. La direzione rimane riconoscibile anche quando cambiano le singole note.']];
  }},
 {id:'dialogo',name:'Tre voci, un gesto',bpm:108,icon:'AudioLines',
  description:'Un solo Interplay dirige cassa, rullante e una melodia pentatonica.',
  build({add,wire,output}){
   const director=add('interplay',0,185),kit=add('drumKit',475),live=add('generatorLive',475,450);
   director.music.rolls=[0,2,1,1,0,1,1,1,0,1,0,1,0,1,1,1].flatMap((v,i)=>[v,(i+2)%3,i%3]);
   wire(director,kit,'hit0','trig0');wire(director,kit,'hit1','trig1');wire(director,live,'clockIn','trig2');
   const osc=wire(live,add('osc',940,530,{shape:'triangle'}),'notes');
   const mix=wire(kit,add('mix',1320,245),'a');wire(osc,mix,'b');output(mix,1610,300);
   return [[director,'Passa da Eco a cascata a Insieme. I tre attacchi coincidono. Prova poi Alternati.'],
    [kit,'Cambia il timbro della seconda riga. I tempi restano quelli di Interplay.'],
    [live,'Disegna una curva breve e ripetitiva per far emergere la terza voce.'],
    [director,'Attiva Ogni giro per rinnovare il dialogo a ogni battuta.']];
  }},
 {id:'frase',name:'Trattieni una frase',bpm:92,icon:'ListMusic',
  description:'Da una piccola idea melodica a un loop personale, con pause e note protette.',
  build({add,wire,output,melody}){
   const g=add('generator'),seq=melody(add('seq',470)),voice=add('organ',970,45,{level:40});
   g.music.output=bankLoop(seq).notes.map(({locked,...v})=>v);
   wire(g,seq,'phrases');wire(seq,voice,'notes');output(voice,1350,45);
   return [[g,'Premi Genera più volte. Fermati su una frase che ti piace.'],
    [seq,'Chiudi il lucchetto del primo passo e cambiane la nota.'],
    [g,'Blocca Note. Apri Mattino, abbassa la densità e premi Genera. Le pause cambiano, il primo passo resta tuo.']];
  }},
 {id:'sottrazione',name:'Luce nel filtro',bpm:112,icon:'Waves',
  description:'Parti da una forma ricca di armoniche e ascolta il filtro scolpire il suono.',
  build({add,wire,output,melody}){
   const seq=melody(add('seq'),[48,55,60,63,67,63,60,55]);
   const osc=wire(seq,add('osc',490,50,{shape:'sawtooth',level:40}),'notes');
   const filter=wire(osc,add('filter',875,50,{cutoff:650,res:3}));
   const scope=wire(filter,add('spectrum',1260));output(filter,1260,320);
   return [[filter,'Apri lentamente il filtro da 650 fino a circa 5.000 Hz. Ascolta emergere le frequenze acute.'],
    [scope,'Osserva i picchi dello spettro. Tornando al filtro puoi richiuderlo e confrontare il risultato.'],
    [osc,'Passa dalla forma a dente di sega alla sinusoide. Ripeti il movimento sul filtro.']];
  }},
 {id:'spazio',name:'Tra un suono e l’altro',bpm:100,icon:'Copy',
  description:'Lascia spazio nella frase per distinguere le ripetizioni dell’eco dalla coda del riverbero.',
  build({add,wire,output,melody}){
   const seq=melody(add('seq'),[60,-60,67,70,-60,-60,63,-60]);
   const voice=wire(seq,add('fm',490,60,{index:1.4,level:40}),'notes');
   const delay=wire(voice,add('echo',865,60,{delay:450,wet:42}));
   const verb=wire(delay,add('verb',1240,60,{size:3,wet:24}));output(verb,1610,60);
   return [[seq,'Ascolta le pause. Silenzia anche il terzo passo e senti cosa rimane al suo posto.'],
    [delay,'Porta il ritardo da 450 a 300 ms. A 100 BPM le ripetizioni cadono ora sugli ottavi.'],
    [verb,'Alza la quantità di effetto. Confronta la coda con il suono in Bypass.']];
  }}
];
