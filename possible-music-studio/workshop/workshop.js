'use strict';
const $=q=>document.querySelector(q);
const frame=$('#bench iframe');
let api,items,details,selected='noteShift',count=2,section='Generale';
const tabs=['Generale','Parametri','Porte','Prezzi','Dati','Automation'];
const html=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const row=(label,value)=>'<div class="row"><span>'+html(label)+'</span><span>'+html(value)+'</span></div>';
const badge=t=>'<span class="tag" style="--tone:var(--'+t.tone+')">'+api.icon(t.icon)+'</span>';
const credits=n=>n.toLocaleString('it-IT')+' ₥';
function theme(dark){
 document.documentElement.dataset.theme=dark?'dark':'light';
 api.setTheme(document.documentElement.dataset.theme);
 $('#accessDesk')?.contentWindow.setTheme?.(document.documentElement.dataset.theme);
 $('#theme').innerHTML=api.icon(dark?'Sun':'Moon');
}
const normalize=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim();
function list(filter=false){
 const q=normalize($('#search').value).split(/\s+/),group=$('#group').value;
 const shown=items.filter(t=>(!group||group===t.group)&&q.every(term=>t.search.includes(term)));
 $('#total').textContent=shown.length+' / '+items.length;
 $('#list').innerHTML=shown.map(t=>'<button data-id="'+t.id+'" aria-current="'+(t.id===selected)+'">'+badge(t)+html(t.name)+'<span class="num">'+(t.maxPorts?'da ':'')+credits(t.price)+'</span></button>').join('')||'<p>Nessun risultato</p>';
 if(filter&&shown.length&&!shown.some(t=>t.id===selected))show(shown[0].id);

}
let lesson=null,trialInfo,voice='osc';
function expandAccess(wide){
 $('main').classList.toggle('accessWide',wide);
 $('#accessExpand').setAttribute('aria-expanded',String(wide));
 $('#accessExpand').textContent=wide?'Show sidebar':'Expand';
}
function closeAccess(){
 if($('#accessPanel').hidden)return;
 $('#accessDesk')?.remove();
 $('#accessOptions').hidden=$('#accessPanel').hidden=true;
 expandAccess(false);
}
function loadAccess(){
 const plan=$('#accessPlan'),demo=$('#accessDemo'),pro=plan.value==='pro';
 const params=new URLSearchParams({plan:plan.value,demo:demo.value});
 history.replaceState(null,'','#paywalls?'+params);
 const label=demo.selectedOptions[0].text+' · '+plan.selectedOptions[0].text;
 $('#accessStatus').textContent=label;
 $('#accessHint').textContent=demo.value==='nastro'
  ?'Power on the desk. Open Automation and press Play. Watch Wow change on Tape Pro, then try editing it. '+(pro?'You can edit both.':'Playback stays available. Editing requires Pro.')
  :'Open the shop and search for Tape. '+(pro?'Add Tape Pro to the desk.':'Compare Tape with Tape Pro and open the Pro offer.');
 // A fresh Studio instance for each case. Removing the old frame stops its audio.
 $('#accessDesk')?.remove();
 const desk=document.createElement('iframe');
 desk.id='accessDesk';
 desk.title='Studio demo · '+label;
 desk.src='../generated/access-preview.html?'+params;
 $('#accessPanel').append(desk);
}
function openAccess(query){
 api.silence();
 $('#workspace').hidden=$('#summary').hidden=$('#lessons').hidden=$('#inventory').hidden=$('#contents').hidden=$('#manual').hidden=true;
 $('#accessOptions').hidden=$('#accessPanel').hidden=false;
 for(const b of document.querySelectorAll('#mode button'))b.setAttribute('aria-pressed',String(b.id==='paywalls'));
 $('article').scrollTop=0;
 const params=new URLSearchParams(query);
 for(const [id,key] of [['#accessPlan','plan'],['#accessDemo','demo']]){
  const select=$(id);
  select.value=params.get(key);
  if(!select.value)select.selectedIndex=0;
 }
 loadAccess();
}
function switchView(example){
 closeAccess();
 $('#manual').hidden=$('#contents').hidden=true;
 $('#summary').hidden=$('#workspace').hidden=false;
 for(const b of document.querySelectorAll('#mode button'))b.setAttribute('aria-pressed','false');
 lesson=example;
 $('#openStudio').hidden=!lesson;
 $('#inventory').hidden=$('#details').hidden=!!lesson;
 $('#lessons').hidden=$('#guide').hidden=!lesson;
 for(const id of ['sessions','scenes','museum'])$('#'+id).setAttribute('aria-pressed',String(!!lesson&&collection(lesson)===id));
 if(lesson){
  $('#lessons').querySelector('h2').textContent=lesson.museum?'Synth Museum':lesson.genre?'Scenes':'Sessioni di esempio';
  for(const b of document.querySelectorAll('[data-lesson]'))b.hidden=b.dataset.collection!==collection(lesson);
 }
 $('#instruments').setAttribute('aria-pressed',String(!lesson));
}
function collection(ex){return ex.museum?'museum':ex.genre?'scenes':'sessions'}
function showLesson(example){
 switchView(example);
 const url=new URL(location.href);url.hash=(lesson.museum?'museum-':lesson.genre?'scenes-':'sessione-')+lesson.id;history.replaceState(null,'',url);
 $('article').scrollTop=0;
 for(const b of document.querySelectorAll('[data-lesson]'))b.setAttribute('aria-current',String(b.dataset.lesson===lesson.id));
 $('#summary').innerHTML='<div class="identity">'+badge({...lesson,tone:'violet'})+'<div><h1>'+html(lesson.name)+'</h1><small>'+html(lesson.genre||'Sessione di esempio')+' · '+lesson.bpm+' BPM</small></div></div><p>'+html(lesson.description)+'</p>';
 frame.style.height='450px';loadTrial();
}
function guidePart(id,step){
 api.focusPart(id);
 for(const b of document.querySelectorAll('#guide button'))b.setAttribute('aria-pressed',String(step!=null?+b.dataset.step===step:+b.dataset.part===id));
}
function renderTrial(info){
 trialInfo=info;
 const path='<details><summary>Collegamenti · '+info.paths.length+'</summary>'+info.paths.map(t=>'<p>'+html(t)+'</p>').join('')+'</details>';
 const picker=info.selectVoice?'<label>Suona con <select id="voice"><option value="osc">Oscillatore</option><option value="soundModule">Pianoforte · Sound Module</option></select></label>':'';
 const source=info.selectSource?'<label>Ingresso <select id="trialSource"><option value="notes">Sequenza</option><option value="fixed">Nota fissa</option></select></label>':'';
 $('#audition').innerHTML=lesson?'':source+picker+'<p>'+html(info.hint)+'</p>'+path;
 if(source)$('#trialSource').onchange=e=>api.swapSource(e.target.value);
 if(picker){
  $('#voice').value=voice;
  $('#voice').onchange=e=>{voice=e.target.value;renderTrial(api.swapVoice(voice));$('#voice').focus()};
 }
 if(lesson){
  const name=id=>html(info.parts.find(m=>m.id===id).label);
  $('#guide').innerHTML='<h2>Prova a suonare</h2><p>Premi Ascolta e scegli un passo per aprire il suo pannello.</p>'+
   info.steps.map(({id,text},i)=>'<button data-step="'+i+'"><b>'+(i+1)+'</b><span><strong>'+name(id)+'</strong>'+html(text)+'</span></button>').join('')+
   '<h2>Banco</h2><div class="parts"><button data-part="0">Vista completa</button>'+
   info.parts.map(m=>'<button data-part="'+m.id+'">'+name(m.id)+'</button>').join('')+'</div>'+path;
  guidePart(info.steps[0].id,0);
 }
}
function loadTrial(){renderTrial(api.inspect(lesson?.id||selected,count,voice))}
function show(id){
 switchView(null);
 selected=id;
 const limit=items.find(t=>t.id===id)?.maxPorts;
 if(limit)count=Math.min(count,limit);
 const url=new URL(location.href);url.hash=id+(limit?'-'+count:'');
 history.replaceState(null,'',url);
 $('article').scrollTop=0;
 details=api.get(id,count);
 const d=details;
 $('#summary').innerHTML='<div class="summary"><div class="identity">'+badge(d)+'<div><h1>'+html(d.name)+'</h1><small>'+html(d.category)+' · <code>'+d.id+'</code></small></div></div><div class="price"><small>Acquisto</small><strong>'+credits(d.price)+'</strong></div><div class="price"><small>Rivendita</small><strong>'+credits(d.resale)+'</strong></div></div><p>'+html(d.description)+'</p>';
 for(const b of document.querySelectorAll('#list button'))b.setAttribute('aria-current',String(b.dataset.id===id));
 if(limit){
  $('#summary .identity').insertAdjacentHTML('afterend','<label class="price"><small>'+(d.outputSelector?'Outputs':'Ingressi')+'</small><select id="inputs">'+api.mixers.filter(n=>n<=limit).map(n=>'<option '+(count===n?'selected':'')+'>'+n+'</option>').join('')+'</select></label>');
  $('#inputs').onchange=e=>{count=+e.target.value;show(id);$('#inputs').focus()};
 }
 frame.style.height=(d.assembly?510:Math.min(690,Math.max(300,d.size[1]+60)))+'px';
 loadTrial();
 sheet();
}
function sheet(){
 $('nav').innerHTML=tabs.map(t=>'<button aria-pressed="'+(section===t)+'">'+t+'</button>').join('');
 const d=details;
 const sheet=$('#sheet');
 const parts=Array.from(new Set(d.parts.map(p=>p.type))).map(type=>{
  const child=api.get(type),qty=d.parts.filter(p=>p.type===type).length;
  return '<button class="part" data-target="'+type+'">'+qty+' × '+html(child.name)+'<span>'+credits(qty*child.price)+' ↗</span></button>';
 }).join('');
 const composition=parts?'<h2>Componenti separabili</h2>'+parts:'';
 if(section==='Generale'){
  const modes=['Attivo',d.capabilities.bypass&&'Bypass',d.capabilities.mute&&'Muto'].filter(Boolean);
  sheet.innerHTML=row('ID tecnico',d.id)+row('Tipo',d.assembly?'Assemblaggio':'Elementare')+composition+
   (d.assembly?'':row('Stati',modes.join(' · '))+row('Cartuccia',d.capabilities.cartridge?'Sì':'No')+
   row('Ingressi / uscite',d.ports.filter(p=>!p.output).length+' / '+d.ports.filter(p=>p.output).length)+
   row('Pannello',d.size.join(' × ')+' px'))+
   row('Icona',d.icon)+row('Colore',d.tone);
 }else if(section==='Dati'){
  sheet.innerHTML='<h2>Controlli della definizione</h2>'+api.checks(d.id,count).map(([name,ok])=>row(name,ok?'✓ OK':'⚠ Da verificare')).join('')+
   '<h2>Traduzioni</h2>'+api.translations(d.id).map(t=>'<details><summary>'+html(t.name)+' · '+html(t.title||'—')+'</summary><p>'+html(t.description||'Descrizione dai parametri')+'</p></details>').join('')+
   '<h2>Scheda tecnica · JSON</h2>'+json(d);
 }else if(section==='Parametri')sheet.innerHTML=composition||parameters(d);
 else if(section==='Automation'){
  sheet.innerHTML=composition||'<h2>Automation</h2><p>Each row shows the supported gesture. Repeated controls use one example step or channel.</p>'+
    api.actions(d.id,count).map(a=>row(a.label,a.kind)).join('');
 }
 else if(section==='Porte')sheet.innerHTML=composition||ports(d);
 else if(section==='Prezzi'){
  sheet.innerHTML=row('Acquisto',credits(d.price))+row('Rivendita',credits(d.resale))+composition+
   (d.id==='mix'?'<h2>Varianti del mixer</h2>'+api.mixers.map(n=>'<button class="part" aria-pressed="'+(count===n)+'" data-inputs="'+n+'">'+n+' ingressi<span>'+credits(api.get('mix',n).price)+'</span></button>').join(''):'');
 }
}
function selectItem(id){
 const t=items.find(t=>t.id===id);
 if(!t)return;
 if(!$('#list [data-id="'+id+'"]')){$('#search').value='';$('#group').value='';list()}
 show(id);
 $('#list [data-id="'+id+'"]').scrollIntoView({block:'nearest'});
}
function readHash(){
 const [page,query]=location.hash.slice(1).split('?');
 if(page==='paywalls')return openAccess(query);
 closeAccess();
 if(openManual(location.hash.slice(1)))return;
 const [id,n]=location.hash.slice(1).split('-');
 const example=api.examples.find(x=>collection(x)===(id==='sessione'?'sessions':id)&&(!n||x.id===n));
 if(example)return showLesson(example);
 if(items.find(t=>t.id===id)?.maxPorts&&api.mixers.includes(+n))count=+n;
 selectItem(items.some(t=>t.id===id)?id:'noteShift');
}
function start(){
 if(api)return;
 api=frame.contentWindow.workshop;
 if(!api){$('#summary').textContent='Catalogo non disponibile. Ricarica la pagina.';return}
 theme(matchMedia('(prefers-color-scheme: dark)').matches);
 $('#theme').onclick=()=>theme(document.documentElement.dataset.theme!=='dark');
 items=api.list().sort((a,b)=>a.name.localeCompare(b.name,'it'));
 for(const t of items){
  const d=api.get(t.id);
  t.search=normalize([t.name,t.id,t.category,t.description,...d.parameters.flatMap(p=>[p.label,p.key]),...d.ports.flatMap(p=>[p.signal,p.key,p.modulation?'modulazione':'']),...api.translations(t.id).map(t=>t.title),t.capabilities.cartridge?'cartuccia':'',...Object.keys(t.capabilities).filter(k=>t.capabilities[k])].join(' '));
 }
 $('#group').innerHTML='<option value="">Tutte le categorie</option>'+api.categories().map(([key,name])=>'<option value="'+key+'">'+html(name)+'</option>').join('');
 $('#group').onchange=$('#search').oninput=()=>list(true);
 $('#list').onclick=e=>{const b=e.target.closest('button');if(b)show(b.dataset.id)};
 $('nav').onclick=e=>{if(e.target.matches('button')){section=e.target.textContent;sheet()}};
 $('#enlarge').onclick=e=>{
  const big=$('#workspace').classList.toggle('large');
  e.target.textContent=big?'Riduci':'Allarga';
  e.target.setAttribute('aria-pressed',String(big));
 };
 $('#reset').onclick=loadTrial;
 frame.contentWindow.addEventListener('partfocus',e=>guidePart(e.detail));
 $('#openStudio').onclick=()=>{
  if(!lesson)return;
  try{
   sessionStorage.setItem('pm.workshop.copy',JSON.stringify(api.studioCopy(lesson.name)));
   studioMetrics.trial('transfer',lesson);api.silence();location.assign('../#workshop-copy');
  }catch{alert('Could not open this copy. Allow temporary tab storage and try again.')}
 };
 $('#listen').disabled=false;
 $('#listen').onclick=()=>api.listen();
 frame.contentWindow.addEventListener('rehearsal',e=>{
  if(e.detail===true)studioMetrics.trial('listen',lesson);
  $('#listen').textContent=e.detail==='loading'?'■ Attendi…':e.detail?'■ Ferma':'▶ Ascolta';
  $('#listen').setAttribute('aria-pressed',String(!!e.detail));
 });
 initManual();
 $('#paywalls').onclick=()=>{if($('#accessPanel').hidden)location.hash='paywalls'};
 $('#accessPlan').onchange=$('#accessDemo').onchange=$('#accessReset').onclick=loadAccess;
 $('#accessExpand').onclick=()=>expandAccess(!$('main').classList.contains('accessWide'));
 $('#instruments').onclick=()=>{if(lesson||$('#workspace').hidden)selectItem(selected)};
 for(const id of ['sessions','scenes','museum'])$('#'+id).onclick=()=>{
  if(!lesson||collection(lesson)!==id||$('#workspace').hidden)showLesson(api.examples.find(x=>collection(x)===id));
 };
 $('#lessons').innerHTML='<h2>Sessioni di esempio</h2>'+api.examples.map(ex=>'<button data-collection="'+collection(ex)+'" '+(ex.genre&&!ex.museum?'data-scene ':'')+'data-lesson="'+ex.id+'">'+badge({...ex,tone:'violet'})+'<span>'+html(ex.name)+'<small>'+(ex.genre?html(ex.genre)+' · ':'')+ex.bpm+' BPM</small></span></button>').join('');
 $('#lessons').onclick=e=>{
  const b=e.target.closest('button');
  if(b)showLesson(api.examples.find(x=>x.id===b.dataset.lesson));
 };
 $('#guide').onclick=e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.hasAttribute('data-step'))guidePart(trialInfo.steps[b.dataset.step].id,+b.dataset.step);
  else guidePart(+b.dataset.part);
 };
 window.addEventListener('pagehide',api.silence);
 window.addEventListener('pagehide',closeAccess);
 window.addEventListener('pageshow',e=>{if(e.persisted&&location.hash.startsWith('#paywalls'))readHash()});
 $('#sheet').onclick=e=>{
  const b=e.target.closest('button');
  if(b?.dataset.target)selectItem(b.dataset.target);
  if(b?.dataset.port){
   const el=b.nextElementSibling;
   el.hidden=!el.hidden;
   b.setAttribute('aria-expanded',String(!el.hidden));
   if(!el.hidden&&!el.children.length)el.innerHTML=api.linksFor(selected,count,b.dataset.port).map(t=>'<button class="part" data-target="'+t.type+'">'+html(t.name)+'<span>'+t.keys.join(', ')+'</span></button>').join('')||'Nessuna porta compatibile';
  }
  if(b?.dataset.inputs){count=+b.dataset.inputs;show('mix')}
 };
 window.addEventListener('hashchange',readHash);
 list();readHash();
}
frame.addEventListener('load',start);
if(frame.contentWindow.workshop)start();
function options(title,values,start=0){
 return '<details><summary>'+html(title)+' · '+values.length+'</summary>'+values.map((v,i)=>row(i+start,v)).join('')+'</details>';
}
function parameters(d){
 const extra=api.extras(d.id),state=d.state;
 let body=d.parameters.map(p=>{
  const unit=p.unit?' '+p.unit:p.key==='time'?' ms/div':'';
  const range=p.choices?p.choices.join(' · '):p.min+' … '+p.max+unit;
  const kind=p.choices?'Elenco':p.key==='pattern'?'8 bit':p.integer?'Intero':'Numero';
  const scale=p.choices?'':({log:' · log',frequency:' · log a tratti',linear:' · lineare'})[p.scale];
  return '<div class="parameter"><div><b>'+html(p.label)+'</b> <code>'+p.key+'</code><br><small>'+html(range)+'</small></div><div><b>'+html(p.value+unit)+'</b><br><small>'+kind+scale+'</small></div></div>';
 }).join('');
 if(body)body='<div class="heading muted"><span>Parametro · intervallo</span><span>Default · tipo</span></div>'+body;
 if(d.id==='mix'){
  body+=row('Ingressi scelti',count);
  if(count===2)body+=row('Banco iniziale · A / B',api.starterMix());
 }
 if(extra.modes)body+=row('Colpi',state.hits+' / 16')+row('Rotazione',state.turn)+options('Distribuzioni',extra.modes,1);
 if(extra.relations)body+=row('Uscite','A · B · C')+row('Relazione',extra.relations.at(-1))+options('Relazioni',extra.relations,1);
 if(extra.directKeys)body+=options('Trigger senza bus · suoni di base',extra.directKeys.map(k=>extra.drums[k-27]),1);
 if(extra.presets){
  const r=state.recipe;
  if(state.locks)body+='<small>All’acquisto la ricetta genera subito una proposta casuale.</small>'+
   row('Passi',state.count)+row('Variazione',state.variation+'%')+row('Blocchi attivi',Object.keys(state.locks).filter(k=>state.locks[k]).join(', '));
  else body+=row('Ciclo',state.cycle+' × ♩')+row('Divisione','1/'+state.division)+row('Trigger esterno','Sostituisce gli attacchi interni')+
   row('Cicli in quarti',extra.cycles.join(' · '))+row('Divisioni',extra.divisions.map(v=>'1/'+v).join(' · '));
  body+=row('Cartuccia',r.kind)+row('Scala',extra.notes[r.root]+' · '+r.scale)+row('Note MIDI',r.min+' … '+r.max)+row('Densità',r.density+'%')+row('Intensità',r.low+' … '+r.high)+row('Durate',r.durations.join(', '))+options('Scale di base',extra.scales,1);
  body+='<h2>Cartucce di fabbrica</h2>'+extra.presets.map(([,name,v])=>'<details><summary>'+html(name)+'</summary>'+json(v)+'</details>').join('');
 }
 if(extra.banks)body+=row('Timbro iniziale',extra.programs[state.program])+options('Banchi',extra.banks,1)+options('Programmi GM',extra.programs,1);
 if(extra.curve)body+='<h2>Inviluppo · tempo e livello</h2>'+extra.curve.map(([t,l])=>row(t*1000+' ms',l)).join('');
 if(state?.loops){
  const clip=state.loops[0];
  body+=row('Divisione','1/'+clip.division)+row('Passi',clip.notes?.length??clip.rows[0].hits.length)+row('Loop',state.loops.length);
  if(clip.notes)body+=row('Note MIDI',clip.notes.map(n=>n.value).join(' · '))+row('Intensità',clip.notes.map(n=>n.velocity).join(' · '))+row('Durate',clip.notes.map(n=>n.length).join(' · '));
  if(clip.rows)body+=clip.rows.map(r=>row(extra.drums[r.key-27],r.hits.map(h=>h.on?'●':'·').join(' '))).join('');
 }
 if(extra.drums)body+=options('Suoni · numero MIDI',extra.drums,27);
 if(extra.patterns)body+=options('Pattern',extra.patterns,1);
 if(state?.mapping)body+=row('Canali',state.mapping.length)+row('Assegnazione iniziale','Segui la riga');
 if(state?.octave!==undefined)body+=row('Ottava iniziale',state.octave);
 return body||'<p>Nessun parametro regolabile.</p>';
}
function json(value){return '<pre>'+html(JSON.stringify(value,null,2))+'</pre>'}
function ports(d){
 let out='<p class="muted">Apri una porta per vedere gli strumenti compatibili sul banco. Le posizioni sono espresse in percentuale da sinistra e dall’alto.</p>';
 for(const output of [false,true]){
  const list=d.ports.filter(p=>p.output===output);
  out+='<h2>'+(output?'Uscite':'Ingressi')+' · '+list.length+'</h2>';
  for(const p of list){
   const signal=signalGuide[portKind(p)].name;
   out+='<button class="port" data-port="'+p.key+'" aria-expanded="false"><span>'+signal+(p.modulation?' · Modulazione':'')+' <code>'+p.key+'</code><br><small>'+(p.exclusive?'Un collegamento':'Più collegamenti')+' · '+Math.round(p.x)+'%, '+Math.round(p.y)+'%</small></span></button><div class="matches" hidden></div>';
  }
 }
 return out+'<a class="manualLink" href="#porte?strumento='+d.id+'">Guida alle porte di '+html(d.name)+' →</a>';
}
