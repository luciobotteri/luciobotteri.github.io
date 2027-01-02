'use strict';
let group='all',query='';
// A shelf order for discovery. The registry still defines every product.
const shopFirst=['drumMachine','seq','pianoRoll','generator','generatorLive','soundModule','osc','audioInput','mix','miniKeys',
 'drums','drumKit','rhythmPulse','interplay','tapeDeck','sampler','samplePlayer','filter','echo','verb','tape','vinylBasic','ambience','noise'];
const shopStars=new Set();
try{
 const saved=JSON.parse(localStorage.getItem('pm.shop.stars')||'[]');
 if(Array.isArray(saved))for(const id of saved)if(typeof id==='string')shopStars.add(id);
}catch{}
function shopRank(id){
 const i=shopFirst.indexOf(id);
 return (shopStars.has(id)?0:shopFirst.length+1)+(i<0?shopFirst.length:i);
}
function starButton(t,id){
 const title=tr('shopStar',t.label);
 return '<button class="shopStar" data-star="'+id+'" title="'+title+'" aria-label="'+title+'" aria-pressed="'+shopStars.has(id)+'"><svg viewBox="0 0 24 24" class="ico" aria-hidden="true"><path d="m12 2 3 6.4 7 1-5 5 1.2 7-6.2-3.3-6.2 3.3 1.2-7-5-5 7-1Z"/></svg></button>';
}
const shopInputs=new Map(),inputCount=id=>shopInputs.get(id)||(isPercussion({type:id})?4:2);
// Subscription mode leaves the simulated wallet untouched, including for
// projects opened with an existing balance. Catalogue prices remain inspectable.
const deskCost=amount=>studioAccess.enabled()?0:amount;
const costLabel=amount=>studioAccess.enabled()?'':' · '+formatCredits(amount);
const addLabel=cost=>studioAccess.enabled()?tr('add'):tr('buy')+costLabel(cost);
const sellLabel=m=>studioAccess.enabled()?tr('proRemovePart'):tr('sell')+costLabel(pricing.resale(m));
const proBadge=()=>'<small class="proBadge">'+tr('proTag')+'</small>';
function proChoices(feature){
 const demo=feature==='tapePro'?'nastro':'piano';
 const trial=studioAccess.preview()?'':'<a target="_blank" rel="noopener" href="workshop/#paywalls?plan=pro&amp;demo='+demo+'">'+tr('proTry')+'</a>';
 return '<div class="proChoices">'+trial+'<button data-view-pro="'+feature+'">'+tr('proView')+'</button></div>';
}
function backupButton(){return '<button class="secondary" data-backup>'+tr('proBackup')+'</button>'}
function normalize(s){return s.toLocaleLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')}
function inputPicker(id,n,max=12,side="inputs",min=2){
 return '<label class="inputPicker">'+tr(side)+'<span class="pick"><select id="'+id+'" aria-label="'+tr(side)+'">'+
 Array.from({length:max-min+1},(_,i)=>'<option '+(i+min===n?'selected':'')+' value="'+(i+min)+'">'+(i+min)+'</option>').join('')+
 '</select>'+icon('ChevronDown')+'</span></label>';
}
function catalog(){
 balance();
 const shop=tab==='store',full=$('main').classList.contains('full');
 const categories=['all',...groups];
 const prompt=studioAccess.enabled()?(shop?'proShopIntro':'proCabinetIntro'):full?(shop?'purchases':'half'):(shop?'dragBuy':'dragPlace');
 const actions='<div class="panelActions"><button class="square" data-go="desk" aria-label="'+tr('close')+'" title="'+tr('close')+'">'+icon('X')+'</button></div>';
 const tabs='<nav aria-label="'+tr('app')+'">'+['shelf','store'].map(k=>'<button data-tab="'+k+'" aria-pressed="'+(k===tab)+'">'+icon(k==='shelf'?'Archive':'Store')+tr(k)+(k===tab?' <span class="count"></span>':'')+'</button>').join('')+'</nav>';
 $('#catalog').setAttribute('aria-label',tr(tab));
 $('#catalog').innerHTML='<div class="list"><div class="intro"><div class="panelTitle">'+tabs+($('#cash').hidden?'':'<span class="compactBalance">'+$('#cash').innerHTML+'</span>')+actions+'</div><p>'+tr(prompt)+'</p>'+
 (shop?'<div class="shopFilters"><label class="search">'+icon('Search')+'<input type="search" autocomplete="off" placeholder="'+tr('search')+'" aria-label="'+tr('search')+'"></label>'+
 '<span class="categoryPicker"><select class="shopCategory" aria-label="'+tr('shopCategory')+'">'+categories.map(k=>'<option value="'+k+'">'+tr(k)+'</option>').join('')+'</select>'+icon('ChevronDown')+'</span></div>':'')+'</div>'+
 (shop?'':'<button class="secondary" id="storeAll" '+(state.items.some(m=>m.active&&m.type!=='out')?'':'disabled')+'>'+icon('Archive')+tr('storeAll')+'</button>')+
 (shop?'<div class="groups">'+categories.map(g=>'<button data-group="'+g+'" aria-pressed="'+(g===group)+'">'+tr(g)+'</button>').join('')+'</div>':'')+
 '<div class="products'+(shop?' shop':'')+'"></div></div>';
 if(!shop)$('#storeAll').onclick=()=>storeInCabinet(state.items.filter(m=>m.active),true);
 if(shop){
  const search=$('.search input');search.value=query;
  search.oninput=()=>{query=search.value;chosenVariant.clear();showProducts()};
  const picker=$('.shopCategory');picker.value=group;
  picker.onchange=()=>$('.groups [data-group="'+picker.value+'"]').click();
  for(const button of all('[data-group]'))button.onclick=()=>{
   group=picker.value=button.dataset.group;
   for(const g of all('[data-group]'))g.setAttribute('aria-pressed',String(g===button));
   showProducts();
  };
 }
 showProducts();
}
// Families affect discovery only. Every variant keeps its product ID.
const shopFamilies=[
 ['mix','mixPro'],['drumKit','drumKitPro'],
 ['repeater','repeaterPro','triggerRepeater','triggerRepeaterPro'],
 ['audioSelector','noteSelector','phraseSelector','audioOutput','noteOutput','phraseOutput'],
 ['osc','pulseOsc'],['filter','ladder'],['ring','dualRing'],['fm','operator'],
 ['noise','noisePro'],['tape','tapePro'],['verb','verbPro','spring'],['vinylBasic','vinyl']
];
const chosenVariant=new Map();
function familyOf(id){return shopFamilies.find(f=>f.includes(id))}
function groupProducts(matches){
 const seen=new Set(),result=[];
 for(const m of matches){
  const family=familyOf(m.type);
  if(!family){result.push(m);continue}
  if(seen.has(family))continue;
  seen.add(family);
  const preferred=chosenVariant.get(family[0]);
  const selected=preferred&&family.includes(preferred)?{type:preferred,inputs:inputCount(preferred)}:m;
  result.push(selected);
 }
 return result;
}
function variantPicker(id){
 const family=familyOf(id);
 if(!family)return '';
 return '<label class="shopVariant">'+tr('shopVariant')+'<select data-family="'+family[0]+'">'+family.map(k=>
  '<option value="'+k+'" '+(id===k?'selected':'')+'>'+types[k].label+'</option>').join('')+'</select></label>';
}
function showProducts(){
 const shop=tab==='store',term=normalize(query.trim());
 const split=shop&&group!=='all'&&!!term;
 const matches=shop?instrumentCatalog.getAll().filter(t=>t.id!=='out')
  .filter(({id,name,description,category})=>normalize(name+' '+description+' '+category+' '+words[id][1]+(id==='noise'?' white pink brown bianco rosa marrone':id==='ambience'?' pioggia mare vento fuoco treno aereo notte temporale':id==='soundModule'?' midi soundfont piano guitar strings sampler gm':id==='miniKeys'?' tastiera keyboard piano':'')).includes(term))
  .sort((a,b)=>shopRank(a.id)-shopRank(b.id))
  .map(({id})=>({type:id,inputs:inputCount(id)})):state.items.filter(m=>m.type!=='out').sort((a,b)=>a.active-b.active);
 const results=shop?groupProducts(matches):matches;
 const items=shop&&group!=='all'?results.filter(m=>types[m.type].group===group):results;
 $('.count').textContent=split?results.length:items.length;
 function cards(list,suffix=''){
  return list.map(m=>{
  const t=types[m.type],id=m.id,cost=deskCost(price(m)),locked=lockedInstrument(m)&&!m.active;
  const badge='<span class="badge" style="--tone:'+variable(shop?t.tone:tone(m))+'">'+icon(t.ic)+'</span>';
  const trial=shop?'<button class="secondary tryProduct" data-try="'+m.type+'">'+icon('Volume2')+tr('tryInstrument')+'</button>':'';
  const title=familyOf(m.type)?.[0]==='audioSelector'?tr('selectorFamily'):t.label;
  if(shop&&locked)return '<article class="product proLocked" data-product="'+m.type+'"><div class="productTitle">'+badge+'<h2>'+title+'</h2>'+proBadge()+'</div>'+variantPicker(m.type)+'<p>'+(m.type==='tapePro'?tr('proTapeDescription'):t.desc)+'</p>'+'<div class="buyRow">'+trial+'<button data-view-pro="'+m.type+'">'+tr('proView')+'</button></div></article>';
  const grip=locked?'<span class="grip"></span>':'<span class="grip" title="'+tr('dragHere')+'">'+icon('GripVertical')+'</span>';
  if(shop)return '<article class="product" data-product="'+m.type+'"><div class="productTitle">'+grip+badge+'<h2>'+title+'</h2>'+starButton(t,m.type)+'</div>'+variantPicker(m.type)+'<p>'+t.desc+'</p>'+
   '<div class="buyRow">'+(isPercussion(m)?inputPicker(m.type+'Count'+suffix,m.inputs,8,'channel',1):t.maxPorts?inputPicker(m.type+'Count'+suffix,m.inputs,t.maxPorts,portSide(m)):'<span class="kind">'+(studioAccess.enabled()||m.type==='pianoRoll'?studioAccess.isProItem(m)?proBadge():tr('proIncluded'):tr(t.group))+'</span>')+
   trial+'<button class="primary" data-buy="'+m.type+'" '+(cost>state.cash?'disabled':'')+'>'+addLabel(cost)+'</button></div></article>';
  const placeButton=locked?'<button class="secondary" data-view-pro="tapePro">'+tr('proView')+'</button>':
   '<button class="primary" data-place="'+id+'">'+icon(m.active?'Archive':'ArchiveRestore')+tr(m.active?'put':'unarchive')+'</button>';
  return '<div class="row'+(locked?' proLocked':'')+'" data-owned="'+m.id+'">'+grip+badge+'<div class="info"><h2>'+moduleName(m)+' '+renameButton(m,true)+'</h2><p>'+(m.alias?defaultName(m)+' · ':'')+tr(m.active?'on':'off')+costLabel(cost)+(locked?' · '+tr('proRequired'):'')+'</p></div><div class="actions">'+
   placeButton+'<button class="secondary" data-sell="'+id+'">'+sellLabel(m)+'</button></div></div>';
  }).join('');
 }
 const empty='<p>'+tr(shop?'none':'nothing')+'</p>';
 $('.products').innerHTML=split?
  (cards(items)||'<p class="categoryEmpty">'+tr('noneInCategory',tr(group))+'</p>')+
  '<h2 class="globalMatches">'+tr('allInstruments')+'</h2>'+(cards(results,'Global')||empty)
  :cards(items)||empty;
 if(shop)for(const pick of all('[data-family]'))pick.onchange=()=>{
  chosenVariant.set(pick.dataset.family,pick.value);
  const top=pick.closest('article').getBoundingClientRect().top;
  showProducts();
  const next=all('[data-family="'+pick.dataset.family+'"]').sort((a,b)=>Math.abs(a.getBoundingClientRect().top-top)-Math.abs(b.getBoundingClientRect().top-top))[0];
  next?.focus({preventScroll:true});
 };
 // Apply new ranks on the next list render so the card stays under the pointer.
 if(shop)for(const star of all('[data-star]'))star.onclick=()=>{
  const id=star.dataset.star;
  if(!shopStars.delete(id))shopStars.add(id);
  for(const copy of all('[data-star="'+id+'"]'))copy.setAttribute('aria-pressed',String(shopStars.has(id)));
  try{localStorage.setItem('pm.shop.stars',JSON.stringify([...shopStars]))}catch{}
 };
 if(shop)for(const pick of all('.products .inputPicker select'))pick.onchange=()=>{
  const b=pick.closest('article').querySelector('[data-buy]'),id=b.dataset.buy;
  shopInputs.set(id,+pick.value);
  const cost=price({type:id,inputs:+pick.value});
  for(const copy of all('.products [data-buy="'+id+'"]')){
   copy.closest('article').querySelector('.inputPicker select').value=pick.value;
   copy.textContent=addLabel(cost);copy.disabled=state.cash<deskCost(cost);
  }
 };
}
function buy(type,drop=null,wireId=null,count=inputCount(type),shell){
 if(type==='out')return;
 if(['tapeDeck','sampler'].includes(type)&&definitions(state.items).some(m=>m.type===type))return notice(tr('oneRecorder'));
 if(type==='tapeDeck'&&shell===undefined)return chooseTape(i=>buy(type,drop,wireId,count,i));
 if(lockedInstrument({type}))return studioAccess.offer('tapePro');
 const cost=deskCost(price({type,inputs:count,shell}));if(state.cash<cost)return;
 if(type==='drumMachine')return buyMachine(drop);
 const n=1+Math.max(0,...definitions(state.items).filter(i=>i.type===type).map(i=>i.n));
 const m=factory.purchase(state.next++,type,n,count);
 if(isPercussion(m))setLanes(m,count);
 if(type==='tapeDeck')m.shell=shell;
 m.active=false;state.items.push(m);state.cash-=cost;studioMetrics.instrument('purchase',type);
 if(studioAccess.enabled())return place(m,drop,wireId);
 if(drop){place(m,drop,wireId);notice(displayName(m) +' · −'+formatCredits(cost));return}
 save();catalog();
 dialog(moduleName(m),'<p>'+tr('bought',formatCredits(cost))+'</p><div class="actions"><button data-close class="secondary">'+tr('stay')+'</button><button class="primary" data-place="'+m.id+'">'+tr('add')+'</button></div>');
}
function sell(m){
 if(m.type==='out')return;
 const refund=deskCost(pricing.resale(m)),access=studioAccess.enabled();
 const title=tr(access?'proRemoveNamed':'sale',moduleName(m));
 const wires=state.links.filter(l=>l.to===m.id||l.from===m.id).length;
 const lost=actionLoss(definitions([m]),true);
 const summary=access?tr('proRemoveSummary',wires,lost):tr('refund',formatCredits(refund),formatCredits(state.cash+refund))+(m.active?' '+tr('disconnect'):'');
 dialog(title,(definitions([m]).some(o=>o.pcm)?'<p>'+tr('loseRecording')+'</p>':'')+'<p>'+summary+'</p>'+(lockedInstrument(m)||lost?backupButton():'')+
  '<div class="actions"><button data-close class="secondary">'+tr('cancel')+'</button><button class="primary" data-confirm="'+m.id+'">'+sellLabel(m)+'</button></div>');
}
function confirmSale(m){
 if(!m)return;
 ejectMedia(m,true);state.cash+=deskCost(pricing.resale(m));removeLinks(m.id);state.items=state.items.filter(i=>i!==m);
 save();sound.sync();refresh();notice(studioAccess.enabled()?tr('proRemoved'):tr('sold',formatCredits(state.cash)));
}
function configure(m){
 const old=portCount(m),side=portSide(m),mixer=isMixer(m);
 dialog(moduleName(m),inputPicker('resizeMixer',old,types[m.type].maxPorts,side)+'<p id="cost"></p><p id="loss"></p><div class="actions"><button class="secondary" data-close>'+tr('cancel')+'</button><button class="primary" id="resizeOK">'+tr('apply')+'</button></div>');
 const pick=$('#resizeMixer'),ok=$('#resizeOK');
 function update(){
  const n=Number(pick.value);
  const charge=deskCost(pricing.resize(m,n));
  const lostPorts=(mixer?inputs(m):selectorKeys(m)).slice(n);
  const removed=state.links.filter(l=>side==='outputs'?l.from===m.id&&lostPorts.includes(l.source):l.to===m.id&&lostPorts.includes(l.port));
  $('#cost').hidden=studioAccess.enabled();
  $('#cost').textContent=tr('cash')+' · '+formatCredits(state.cash)+' → '+formatCredits(state.cash-charge);
  $('#loss').textContent=removed.length?tr('disconnect')+' '+removed.map(l=>portLabel(m,side==='outputs'?l.source:l.port)).join(', '):'';
  const key=choiceKey(m);
  const p=mixer?Object.fromEntries(inputs({inputs:n}).map(k=>[k,m.p[k]??65])):{[key]:Math.min(n,m.p[key])};
  if(!mixer&&m.p[key]>n)$('#loss').textContent+=' '+tr('switchToPort',n);
  const lost=actionLoss([{...m,[side]:n,p}]);
  if(lost)$('#loss').textContent+=' '+tr('proActionLoss',lost);
  ok.textContent=tr('apply')+(charge?' · '+(charge>0?'−':'+')+formatCredits(Math.abs(charge)):'');
  ok.disabled=old===n||state.cash<charge;
  ok.onclick=()=>{
    modal.close();state.cash-=charge;
    state.links=state.links.filter(l=>!removed.includes(l));m[side]=n;m.p=p;
    if(mixer)m.strips=mixStrips(m);
    settleDesk([m]);save();sound.sync();refresh();
  };
 }
 pick.onchange=update;update();
}
function setLocale(newLang){
 lang=Object.hasOwn(languages,newLang)?newLang:'en';relabel();momentsPanel.render();
 document.documentElement.lang=lang==='zh'?'zh-Hans':lang;
 document.title='Possible Music Studio · '+tr('app');$('meta[name=description]').content=tr('siteDescription');
 $('#sidebar span').textContent=tr('instruments');
 $('#sidebar').title=tr('shelf')+' / '+tr('store');
 for(const button of all('#drawerTabs [data-drawer]'))button.querySelector('span').textContent=tr(button.dataset.drawer);
 $('#desk').setAttribute('aria-label',tr('desk'));
 for(const k of ['less','more','fit','settings','help','cash']){
  const el=$('#'+k);el.title=tr(k);el.setAttribute('aria-label',el.title);
 }
 $('#zoom').title='100%';
 $('#empty h1').textContent=tr('empty');$('#empty p').textContent=tr('choose');$('#empty button').textContent=tr('open');
 balance();audioLabel();transportView();setTheme(document.documentElement.dataset.theme||'light');
}

let catalogDrag=null;
function cancelCatalogDrag(){
 const d=catalogDrag;
 catalogDrag=null;
 previewInsertion(null);
 if(d?.card.hasPointerCapture(d.id))d.card.releasePointerCapture(d.id);
 $('#dropGhost').hidden=true;
 $('#field').classList.remove('dropping');
}
function overDesk(e){
 const target=document.elementFromPoint(e.clientX,e.clientY);
 return !!target?.closest('#field,#empty')&&!target.closest('button[data-go]');
}
function initCatalogDrag(){
 const panel=$('#catalog'),ghost=$('#dropGhost');
 // WebKit can select line breaks between non-selectable cards during drag.
 panel.addEventListener('selectstart',e=>{
  if(!e.composedPath().some(el=>el.matches?.('input,textarea')))e.preventDefault();
 });
 // Browsing keeps the current rack in view. Inventory operations target the outer desk.
 function outerDesk(){
  if(!inside())return;
  scene=editors[0].scene;editors.length=0;renderDesk();apply();
 }
 panel.addEventListener('click',e=>{
  if(e.target.closest('[data-place],[data-sell],[data-buy],#storeAll'))outerDesk();
 },true);
 panel.addEventListener('pointerdown',e=>{
  if(e.button!==0||catalogDrag||!$('main').classList.contains('docked'))return;
  const card=e.target.closest('[data-product],[data-owned]');
  if(!card||e.target.closest('a,button,select,label,input'))return;
  if(e.pointerType==='touch'&&!e.target.closest('.grip,.badge'))return;
  const type=card.dataset.product,existing=card.dataset.owned?byId(card.dataset.owned):null;
  if(!existing?.active&&lockedInstrument(existing||{type}))return;
  if(type&&deskCost(price({type,inputs:inputCount(type)}))>state.cash)return;
  catalogDrag={card,type,existing,x:e.clientX,y:e.clientY,id:e.pointerId};
  card.setPointerCapture(e.pointerId);
 });
 panel.addEventListener('pointermove',e=>{
  const d=catalogDrag;
  if(!d||d.id!==e.pointerId)return;
  if(!d.started&&Math.hypot(e.clientX-d.x,e.clientY-d.y)<6)return;
  if(!d.started){
   outerDesk();
   d.started=true;
   ghost.textContent=d.type?types[d.type].label+costLabel(price({type:d.type,inputs:inputCount(d.type)})):displayName(d.existing);
   ghost.hidden=false;
   if(d.existing)d.preview=d.existing;
   else if(!types[d.type].assembly){
    d.preview=factory.configured(state.next,d.type,1,inputCount(d.type));
    if(isPercussion(d.preview))setLanes(d.preview,inputCount(d.type));
    d.preview.active=false;
   }
  }
  ghost.style.left=clamp(e.clientX+10,4,innerWidth-ghost.offsetWidth-6)+'px';
  ghost.style.top=clamp(e.clientY-52,4,innerHeight-ghost.offsetHeight-6)+'px';
  const ok=overDesk(e);
  d.wireId=previewInsertion(ok&&d.preview,e);
  ghost.classList.toggle('inserting',!!d.wireId);
  ghost.classList.toggle('valid',ok);
  $('#field').classList.toggle('dropping',ok);
 });
 panel.addEventListener('pointerup',e=>{
  const d=catalogDrag;
  if(!d||d.id!==e.pointerId)return;
  const accepted=d.started&&overDesk(e)&&d.card.isConnected;
  const wireId=accepted&&d.wireId&&previewInsertion(d.preview,e)===d.wireId?d.wireId:null;
  cancelCatalogDrag();
  if(!accepted)return;
  const point=canvasPoint(e);
  clearSelection();choose(null);
  if(d.type)buy(d.type,point,wireId);
  else place(d.existing,point,wireId);
 });
 for(const event of ['pointercancel','lostpointercapture'])panel.addEventListener(event,e=>{
  if(catalogDrag?.id===e.pointerId)cancelCatalogDrag();
 });
 window.addEventListener('blur',cancelCatalogDrag);
}
function chooseTape(done){
 const names=tr('tapeNames').split('|');
 const cost=i=>deskCost(price({type:'tapeDeck',shell:i}));
 const label=i=>names[i]+costLabel(cost(i));
 dialog(tr('tapeDeck'),'<div id="shellPreview"></div><div class="shellChoice">'+names.map((name,i)=>
  '<button aria-label="'+label(i)+'" data-shell="'+i+'">'+tapeArt(i)+'<small>'+formatCredits(cost(i))+'</small></button>').join('')+
  '</div><div class="actions"><button class="secondary" data-close>'+tr('cancel')+'</button><button class="primary" id="takeTape"></button></div>');
 function select(i){
  $('#shellPreview').innerHTML=tapeArt(i)+'<strong>'+names[i]+'</strong>';
  all('[data-shell]').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.shell===i)));
  const ok=$('#takeTape');ok.textContent=addLabel(cost(i));ok.disabled=state.cash<cost(i);
  ok.onclick=()=>{modal.close();done(i)};
 }
 all('[data-shell]').forEach(b=>b.onclick=()=>select(+b.dataset.shell));select(0);
}

// The Workshop runs the circuit in its own document. Nothing enters the desk.
async function tryProduct(type){
 if(modal.open)return;
 // Unlock an independent audio context during the original Shop gesture.
 let ctx;
 try{
  ctx=new (window.AudioContext||window.webkitAudioContext)();
  ctx.resume().catch(()=>{});
 }catch{notice(tr('trialFailed'));return}
 sound.exclusiveTrial(true);
 const title=tr('trialTitle',types[type].label);
 dialog(title,'<section id="shopTrial"><div class="trialControls"><button class="primary" data-listen disabled>'+tr('trialListen')+'</button>'+
  '<select hidden></select><button class="secondary" data-reset-trial disabled>'+tr('trialReset')+'</button></div>'+
  '<p role="status"></p></section>');
 const box=$('#shopTrial'),frame=document.createElement('iframe');
 const listen=box.querySelector('[data-listen]'),reset=box.querySelector('[data-reset-trial]');
 const select=box.querySelector('select'),help=box.querySelector('p');
 let api,muted=false;
 frame.inert=true;
 function syncMonitor(){
  api.monitor(muted);
  listen.textContent=tr(muted?'unmute':'mute');
  listen.setAttribute('aria-pressed',String(muted));
 }
 function failed(){help.textContent=tr('trialFailed');listen.disabled=true}
 function setup(){
  const info=api.inspect(type,inputCount(type));
  help.textContent=info.hint;
  select.hidden=!info.selectSource&&!info.selectVoice;
  if(!select.hidden){
   const choices=info.selectSource?[['notes',tr('trialNotes')],['fixed',tr('trialFixed')]]:
    [['osc',types.osc.label],['soundModule',types.soundModule.label]];
   select.replaceChildren(...choices.map(([id,text])=>new Option(text,id)));
   select.setAttribute('aria-label',info.selectSource?tr('trialInput'):tr('trialVoice'));
   select.onchange=()=>info.selectSource?api.swapSource(select.value):api.swapVoice(select.value);
  }
  reset.disabled=false;
  api.startTrial(ctx,sound.volume);
  syncMonitor();
 }
 frame.title=title;
 if(type==='audioInput')frame.allow='microphone; display-capture';
 frame.onload=()=>{
  if(!box.isConnected||!modal.open)return;
  try{
   api=frame.contentWindow.workshop;
   api.locale(lang);api.setTheme(document.documentElement.dataset.theme);
   frame.contentWindow.addEventListener('rehearsal',({detail})=>{
    frame.inert=detail!==true;
    listen.disabled=detail==='loading'&&ctx.state==='running';
    if(detail===true)syncMonitor();
    else listen.textContent=tr('trialListen');
   });
   setup();
   listen.onclick=()=>{
    if(ctx.state!=='running'){ctx.resume().catch(failed);return}
    if(frame.inert){api.startTrial(ctx,sound.volume);return}
    muted=!muted;syncMonitor();
   };
   reset.onclick=setup;
  }catch{failed()}
 };
 frame.onerror=failed;
 modal.addEventListener('close',()=>{try{api?.silence()}finally{
  frame.remove();box.remove();ctx.close().catch(()=>{});sound.exclusiveTrial(false);
 }},{once:true});
 if(window.studioTrialHtml)frame.srcdoc=window.studioTrialHtml;
 else frame.src='generated/preview.html?v=desk54';
 box.insertBefore(frame,help);
}
