'use strict';
// Reference pages use the same catalog as the audition frame.
const signalGuide={
 audio:{name:'Audio',text:'È la forma d’onda. Può attraversare effetti e mixer, arrivare all’uscita o alimentare uno schermo. Un analizzatore riceve una copia del suono e termina quel ramo.',example:'Oscillatore → Filtro → Uscita',shape:'Cerchio'},
 phrases:{name:'Frasi',text:'Una proposta di passi con altezze, pause, intensità e durate. Il Sequencer copia i passi comuni liberi. Con tutti i blocchi chiusi, Genera invia di nuovo l’ultima proposta.',example:'Generator → Sequencer',shape:'Rombo'},
 notes:{name:'Note',text:'Ogni evento indica altezza, attacco, durata e intensità. Una voce lo traduce in suono. Un Trigger può aprire alcune voci senza specificare l’altezza. Note Shifter richiede una nota con altezza.',example:'Sequencer → Note Shifter → Sound Module',shape:'Quadrato'},
 trigger:{name:'Trigger',text:'Un impulso comanda un attacco. Su Generator Live sostituisce gli attacchi interni e conserva la fase del ciclo. Sul kit sostituisce solo il canale cablato. Anche un cavo silenzioso ha la precedenza.',example:'Rhythm → Generator Live → Oscillatore',shape:'Rettangolo'},
 envelope:{name:'Inviluppo',text:'Trasforma ogni impulso in una curva di controllo. Collegala a un parametro oppure osservala sull’oscilloscopio. L’inviluppo si riattiva a ogni impulso.',example:'Rhythm → Inviluppo → Livello dell’oscillatore',shape:'Modulation · ◌'},
 modulation:{name:'Modulazione',text:'È una funzione degli ingressi Audio. Il segnale varia un parametro attorno al valore impostato. Seleziona il cavo per regolare profondità e segno. Le prese libere possono comparire solo al passaggio del puntatore o durante il cablaggio.',example:'LFO → Frequenza di taglio del filtro',shape:'Cerchio piccolo, tratteggiato se libero'}
};
const portKind=p=>p.modulation?'modulation':p.signal;
const symbolFor=k=>'<i aria-hidden="true" class="socket '+k+'"></i>';
let sockets,bySocket;
function initManual(){
 $('#locales').onclick=()=>location.hash='locales';
 $('#architecture').onclick=()=>location.hash='architettura';
 $('#portGuide').onclick=()=>location.hash='porte';
}
function openManual(route){
 const [page,query]=route.split('?');
 const technical=page==='architettura';
 if(page!=='porte'&&!technical&&page!=='locales')return false;
 api.silence();
 $('#workspace').hidden=$('#summary').hidden=$('#lessons').hidden=$('#inventory').hidden=true;
 $('#contents').hidden=$('#manual').hidden=false;
 for(const b of document.querySelectorAll('#mode button'))b.setAttribute('aria-pressed',String(b.id===(page==='locales'?'locales':technical?'architecture':'portGuide')));
 $('article').scrollTop=0;
 const params=new URLSearchParams(query);
 if(page==='locales')showLocales(params.get('lang'));
 else if(technical)showArchitecture(params.get('capitolo'));
 else showPorts(params);
 if(matchMedia('(max-width:680px)').matches)window.scrollTo(0,0);
 $('#contents [aria-current=true]')?.scrollIntoView({block:'nearest',inline:'nearest'});
 return true;
}
function showPorts(params){
 sockets??=api.portIndex().sort((a,b)=>a.name.localeCompare(b.name,'it'));
 bySocket??=new Map(sockets.map(p=>[p.id,p]));
 const section=params.get('tipo'),kind=Object.hasOwn(signalGuide,section)?section:'';
 const instrument=items.find(t=>t.id===params.get('strumento'));
 const keys=Object.keys(signalGuide);
 $('#contents').innerHTML='<h2>Segnali e funzioni</h2>'+[['','Tutte le porte'],...keys.map(k=>[k,signalGuide[k].name])].map(([k,name])=>
  '<a aria-current="'+(kind===k)+'" href="#porte'+(k?'?tipo='+k:'')+'">'+(k?symbolFor(k):'')+name+'<small>'+sockets.filter(p=>!k||portKind(p)===k).length+'</small></a>').join('');
 const info=signalGuide[kind];
 $('#manual').innerHTML='<small>Workshop / Guida alle porte</small><h1>'+(info?info.name:'Collegare gli strumenti')+'</h1>'+
  (info?'<p>'+info.text+'</p><div class="sample">'+symbolFor(kind)+info.shape+'<strong>'+info.example+'</strong></div>':
  '<p>Parti da un’uscita e scegli un ingresso. La forma della presa identifica il segnale. Apri una riga per vedere le prese compatibili. Il numero a destra indica quante sono.</p>'+
  '<div class="legend">'+keys.map(k=>'<a href="#porte?tipo='+k+'">'+symbolFor(k)+'<strong>'+signalGuide[k].name+'</strong><small>'+signalGuide[k].shape+'</small></a>').join('')+'</div>')+
  '<details class="rules"><summary>Quali collegamenti sono possibili?</summary>'+connectionMatrix(keys)+
  '<p>Per cablare in Studio seleziona la prima presa e poi la seconda. Puoi cominciare da entrambe le estremità. Per verificare un percorso, segui la forma delle prese e le etichette. Il colore del cavo richiama lo strumento che invia il segnale.</p>'+
  '<p>Una singola uscita può pilotare più ingressi. I cavi audio e di modulazione si sommano. Le altre prese di ingresso accettano una sorgente alla volta. Puoi usare due esemplari dello stesso modello, evitando di chiudere un ciclo.</p>'+
  '<p>Su Studio tocca il cavo per scollegarlo. Il bus del kit e il Trigger dal Drum Sequencer all’inviluppo possono anche diventare innesti se il contatto è libero. Il segnale resta lo stesso.</p>'+
  '<p>La lista considera porte libere e il mixer fino a 12 ingressi. La Drum Machine si esplora nei suoi componenti. Nei gruppi le porte dipendono da strumenti interni e controlli esposti. Il Workshop mostra i collegamenti in sola lettura.</p></details>'+
  '<div class="lookup"><input id="findSocket" type="search" aria-label="Cerca una porta" placeholder="Strumento, porta o segnale…"><select id="side" aria-label="Direzione"><option value="">Entrambe le direzioni</option><option value="in">Ingressi</option><option value="out">Uscite</option></select></div>'+
  '<div id="results"></div>';
 const find=$('#findSocket'),side=$('#side');
 find.value=instrument?.name||'';
 function update(){
  const terms=normalize(find.value).split(/\s+/);
  const hits=sockets.filter(p=>(!kind||portKind(p)===kind)&&(!side.value||p.output===(side.value==='out'))&&
   terms.every(t=>normalize([p.name,p.id,p.label,signalGuide[portKind(p)].name].join(' ')).includes(t)));
  $('#results').innerHTML='<small>'+hits.length+' porte · '+new Set(hits.map(p=>p.type)).size+' strumenti</small>'+
   hits.map(p=>'<details class="socketRow" data-socket="'+p.id+'"><summary>'+symbolFor(portKind(p))+'<span><b>'+html(p.name)+'</b><small>'+html(p.label)+' · <code>'+p.key+'</code></small></span><span>'+ (p.output?'Uscita':'Ingresso')+'<small>'+signalGuide[portKind(p)].name+'</small></span><span>'+p.peers.length+' ▾</span></summary></details>').join('');
 }
 update();find.oninput=side.onchange=update;
 $('#results').addEventListener('toggle',e=>{
  const el=e.target;if(!el.open||el.children.length>1)return;
  const p=bySocket.get(el.dataset.socket);
  if(p)el.insertAdjacentHTML('beforeend',socketDetails(p));
 },true);
}
function connectionMatrix(keys){
 const rows=keys.filter(k=>sockets.some(p=>portKind(p)===k&&p.output));
 return '<h2>Da uscita a ingresso</h2>'+rows.map(k=>{
  const to=new Set(sockets.filter(p=>portKind(p)===k&&p.output).flatMap(p=>p.peers.map(id=>portKind(bySocket.get(id)))));
  return '<div class="route"><a href="#porte?tipo='+k+'">'+symbolFor(k)+signalGuide[k].name+'</a> → <div>'+[...to].map(t=>'<a href="#porte?tipo='+t+'">'+signalGuide[t].name+'</a>').join(' · ')+'</div></div>';
 }).join('')+'<small>Almeno una coppia compatibile per percorso. Consulta la singola presa per le eccezioni.</small>';
}
function productLink(p){return '#'+p.type+(p.min?'-'+p.min:'')}
function socketDetails(p){
 const kind=portKind(p),rows=new Map();
 for(const id of p.peers){
  const peer=bySocket.get(id);
  if(!rows.has(peer.type))rows.set(peer.type,[]);
  rows.get(peer.type).push(peer);
 }
 const role=socketRole(p);
 return '<div class="socketBody"><p>'+html(role)+' '+(p.exclusive?'Un solo cavo in ingresso.':'Più collegamenti ammessi.')+(p.min>2?' Richiede almeno '+p.min+' ingressi.':'')+'</p>'+
 '<p>'+signalGuide[kind].text+'</p><a href="'+productLink(p)+'">Apri '+html(p.name)+' ↗</a><h2>'+(p.output?'Destinazioni':'Sorgenti')+' · '+p.peers.length+' porte</h2>'+
 [...rows.values()].map(group=>'<div class="peer"><b>'+html(group[0].name)+'</b><div>'+group.map(t=>'<a href="'+productLink(t)+'">'+html(t.label)+' <code>'+t.key+'</code></a>').join('')+'</div></div>').join('')+'</div>';
}
function socketRole(p){
 if(['repeater','repeaterPro'].includes(p.type))return p.output?
  'Each held pitch repeats independently. Gate sets the sounding part of each subdivision.':
  'Hold one or more notes. Sync aligns attacks to the desk grid. With Sync off, each key starts immediately.';
 if(['triggerRepeater','triggerRepeaterPro'].includes(p.type))return p.output?
  'Connect to a drum voice, envelope, external clock or selector. Each incoming pulse creates a finite burst.':
  'Send one trigger per burst. Bursts may overlap.';
 if(p.type==='voiceAllocator')return p.output?
  'Voice '+p.key.slice(4)+'. Connect an oscillator or another Note input. The LED follows the key, including when this socket is empty.':
  'Each incoming pitch takes one of four outputs. The oldest voice gives way when all four are busy.';
 if(p.key==='transposeIn')return 'The last incoming note sets a shift relative to the reference for future attacks.';
 if(p.type==='drumMapper')return p.output?'A matching note sends one trigger with its velocity.':'Each row listens for one pitch. Drag the mapper next to a kit to dock it.';
 if(['drumKit','drumKitPro'].includes(p.type)&&p.output)return p.key==='send'?'All voices mixed together.':'Individual post-fader voice. The main mix stays connected.';
 if(p.key==='nextIn')return 'Advance one socket per trigger, wrapping after the last socket.';
 if(p.key==='fire')return 'Ogni impulso riavvia la curva dal livello raggiunto.';
 if(p.key==='phrases')return 'Riceve i passi proposti dal Generator.';
 if(p.key==='notes'){
  if(p.type==='noteShift')return 'Trasporta le nuove note per ottave, semitoni e cent. Un impulso da solo è privo di altezza.';
  if(p.type==='soundModule')return 'Un Trigger senza altezza richiama C4 sul programma selezionato.';
  return 'Un Trigger senza altezza usa la frequenza impostata sulla voce.';
 }
 if(p.type==='mixPro')return ({send:'Full stereo mix including both returns.',send1:'Post-fader FX 1 send.',send2:'Post-fader FX 2 send.',returnA:'Stereo FX 1 return to the main mix.',returnB:'Stereo FX 2 return to the main mix.'})[p.key]||'Channel '+p.key.toUpperCase();
 if(p.type==='mix'&&!p.output)return 'Regola la somma dei segnali collegati al canale '+p.key.toUpperCase()+'.';
 if(p.type==='out'&&p.key==='in')return 'Porta il suono al bus di ascolto.';
 if(p.type==='scope')return 'Mostra la forma d’onda audio o la curva di un inviluppo.';
 if(p.type==='spectrum')return 'Mostra la distribuzione delle frequenze del segnale audio.';
 if(p.type==='lfo')return 'Collega questa oscillazione lenta a un ingresso di modulazione.';
 return p.modulation?'Modula '+p.label+'.':p.key==='clockIn'?'Il Trigger esterno sostituisce il ritmo interno.':p.key.startsWith('hit')?'Sostituisce il canale '+(+p.key.slice(3)+1)+' del bus.':p.key.startsWith('trig')?'Uscita indipendente '+(p.type==='interplay'?'ABC'[+p.key.slice(4)]:+p.key.slice(4)+1)+'.':'';
}

const chapterUrl=id=>'#architettura'+(id?'?capitolo='+id:'');
function showArchitecture(id){
 const selected=architecture.find(c=>c.id===id);
 const index=$('#contents'),body=$('#manual');
 index.innerHTML='<h2>Architettura</h2><a href="#architettura" aria-current="'+!selected+'">Indice dei flussi</a>'+
  architecture.map(c=>'<a href="'+chapterUrl(c.id)+'" aria-current="'+(c===selected)+'"><code>'+c.id+'</code>'+html(c.title)+'</a>').join('');
 if(selected)return chapterPage(selected);
 body.innerHTML='<small>Workshop / Documentazione tecnica</small><h1>Architettura di Studio</h1>'+
  '<p>Segui un gesto dal pannello al motore audio, oppure cerca il file, il comportamento o la prova da cui partire.</p>'+
  '<section id="graph"><div id="nodes"></div><div id="edges" aria-live="polite"></div></section>'+
  '<input type="search" id="findFlow" placeholder="Cerca nei capitoli, nei sorgenti e nei test…" aria-label="Cerca un flusso"><div id="flowList"></div>';
 const nodes=$('#nodes');
 nodes.innerHTML=architecture.map(c=>'<button data-node="'+c.id+'"><small>'+c.id+'</small>'+html(c.title)+'</button>').join('');
 function focusNode(id){
  const c=architecture.find(n=>n.id===id);
  const incoming=architecture.flatMap(n=>n.edges.filter(e=>e.to===id).map(e=>({to:n.id,label:e.label})));
  for(const b of nodes.children){
   b.setAttribute('aria-pressed',String(b.dataset.node===id));
   b.classList.toggle('peer',[...incoming,...c.edges].some(e=>e.to===b.dataset.node));
  }
  const peers=edges=>edges.map(e=>'<button data-node="'+e.to+'">'+html(architecture.find(n=>n.id===e.to).title)+'<small>'+html(e.label)+'</small></button>').join('');
  $('#edges').innerHTML='<div>Incoming'+peers(incoming)+'</div><b>→</b><a href="'+chapterUrl(id)+'">'+html(c.title)+'<small>Open flow ↗</small></a><b>→</b><div>Outgoing'+peers(c.edges)+'</div>';
 }
 $('#graph').onclick=e=>{const b=e.target.closest('[data-node]');if(b)focusNode(b.dataset.node)};
 focusNode(architecture[0].id);
 const find=$('#findFlow');
 function filter(){
  const terms=normalize(find.value).split(/\s+/);
  const hits=architecture.filter(c=>terms.every(t=>normalize(JSON.stringify(c)).includes(t)));
  $('#flowList').innerHTML=hits.map(c=>'<a class="chapter" href="'+chapterUrl(c.id)+'"><small>'+c.id+'</small><strong>'+html(c.title)+'</strong><p>'+html(c.summary)+'</p></a>').join('')||'<p>Nessun flusso trovato.</p>';
 }
 find.oninput=filter;filter();
}
function chapterPage(c){
 const body=$('#manual'),i=architecture.indexOf(c);
 const sources=files=>files.map(f=>'<a href="https://github.com/luciobotteri/Possible-Music-Studio/blob/main/'+encodeURI(f)+'" target="_blank" rel="noopener"><code>'+html(f)+'</code> ↗</a>').join('');
 const jump=(chapter,direction)=>chapter?'<a href="'+chapterUrl(chapter.id)+'">'+direction+' · '+html(chapter.title)+'</a>':'';
 body.innerHTML='<a href="#architettura">← Indice dei flussi</a><h1>'+html(c.title)+'</h1><p class="lead">'+html(c.summary)+'</p>'+
 '<h2>Segui il flusso</h2><div class="flowSteps">'+c.flow.map(([name],j)=>'<button data-stage="'+j+'" aria-controls="explanation"><small>0'+(j+1)+'</small>'+html(name)+'</button>').join('<i aria-hidden="true">→</i>')+'</div>'+
 '<div id="explanation" aria-live="polite"></div><h2>Come è costruito</h2>'+c.technical.map(p=>'<p>'+html(p)+'</p>').join('')+
 '<div class="diagnose"><b>Dove intervenire</b><p>'+html(c.debug)+'</p></div>'+
 '<h2>File di riferimento</h2><div class="sourceFiles">'+sources(c.files)+'</div><h2>Test</h2><div class="sourceFiles">'+sources(c.tests)+'</div>'+
 '<div class="pager">'+jump(architecture[i-1],'← Precedente')+jump(architecture[i+1],'Successivo →')+'</div>';
 const steps=[...body.querySelectorAll('[data-stage]')];
 function stage(j){
  steps.forEach((b,k)=>b.setAttribute('aria-pressed',String(j===k)));
  $('#explanation').textContent=c.flow[j][1];
 }
 steps.forEach((b,j)=>b.onclick=()=>stage(j));stage(0);
}
function showLocales(code){
 const {data,report}=api.studioLocales;
 if(!Object.hasOwn(data,code))code='en';
 const keys=Object.keys(data.en),{lastUpdate,missing}=report[code],lang=api.languages[code];
 const edit='https://github.com/luciobotteri/Possible-Music-Studio/edit/main/locales/'+code+'.json';
 $('#contents').innerHTML='<h2>Languages · missing keys</h2>'+Object.entries(api.languages).map(([id,name])=>
  '<a href="#locales?lang='+id+'" aria-current="'+(id===code)+'">'+html(name)+'<small>'+report[id].missing.length+'</small></a>').join('');
 $('#manual').innerHTML='<small>Studio / Languages</small><h1>'+html(lang)+'</h1><p>'+missing.length+' missing of '+keys.length+' · Last file commit '+html(lastUpdate?.slice(0,10)||'unavailable')+'</p>'+
 '<p>Missing or blank text uses English. Coverage checks keys, not translation quality. The first date records the file migration.</p>'+
 '<a target="_blank" rel="noopener" href="'+edit+'">Edit '+code+'.json on GitHub ↗</a><p>Find the key, change its text and keep placeholders such as @0.</p>'+
 '<div class="lookup"><input id="findText" type="search" placeholder="Search keys or text…" aria-label="Search keys or text"><label><input id="onlyMissing" type="checkbox"> Missing only</label></div><div id="strings"></div>';
 function render(){
  const q=normalize($('#findText').value);
  const hits=($('#onlyMissing').checked?missing:keys).filter(k=>normalize([k,data.en[k],data[code][k]].join(' ')).includes(q));
  $('#strings').innerHTML=hits.map(k=>'<div class="translation"><code>'+html(k)+'</code><span lang="en">'+html(data.en[k])+'</span>'+
   (code==='en'?'':'<span lang="'+code+'">'+(data[code][k]?html(data[code][k]):'<b>Using English</b>')+'</span>')+'</div>').join('')||'<p>No matching keys.</p>';
 }
 $('#findText').oninput=$('#onlyMissing').onchange=render;
 render();
}
