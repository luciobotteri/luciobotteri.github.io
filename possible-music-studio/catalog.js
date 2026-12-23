'use strict';
let group='all',query='',mixCount=2;
function normalize(s){return s.toLocaleLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')}
function inputPicker(id,n){
 return '<label class="inputPicker">'+tr('inputs')+'<span class="pick"><select id="'+id+'" aria-label="'+tr('inputs')+'">'+
 Array.from({length:11},(_,i)=>'<option '+(i+2===n?'selected':'')+' value="'+(i+2)+'">'+(i+2)+'</option>').join('')+
 '</select>'+icon('ChevronDown')+'</span></label>';
}
function catalog(){
 balance();
 const shop=tab==='store',full=$('main').classList.contains('full');
 const actions='<div class="panelActions"><button class="square" data-expand aria-label="'+tr(full?'dock':'expand')+'" title="'+tr(full?'dock':'expand')+'">'+icon(full?'Boxes':'Maximize')+'</button>'+
 '<button class="square" data-go="desk" aria-label="'+tr('close')+'" title="'+tr('close')+'">'+icon('X')+'</button></div>';
 $('#catalog').setAttribute('aria-label',tr(tab));
 $('#catalog').innerHTML='<div class="list"><div class="intro"><div class="panelTitle"><h1>'+tr(tab)+' <span class="count"></span></h1>'+actions+'</div><p>'+tr(full?(shop?'purchases':'half'):(shop?'dragBuy':'dragPlace'))+'</p>'+
 (shop?'<label class="search">'+icon('Search')+'<input type="search" autocomplete="off" placeholder="'+tr('search')+'" aria-label="'+tr('search')+'"></label>':'')+'</div>'+
 (shop?'':'<button class="secondary" id="storeAll" '+(state.items.some(m=>m.active)?'':'disabled')+'>'+icon('Archive')+tr('storeAll')+'</button>')+
 (shop?'<div class="groups">'+['all',...groups].map(g=>'<button data-group="'+g+'" aria-pressed="'+(g===group)+'">'+tr(g)+'</button>').join('')+'</div>':'')+
 '<div class="products'+(shop?' shop':'')+'"></div></div>';
 if(!shop)$('#storeAll').onclick=()=>storeInCabinet(state.items.filter(m=>m.active),true);
 if(shop){
  const search=$('.search input');search.value=query;
  search.oninput=()=>{query=search.value;showProducts()};
  for(const button of all('[data-group]'))button.onclick=()=>{
   group=button.dataset.group;
   for(const g of all('[data-group]'))g.setAttribute('aria-pressed',String(g===button));
   showProducts();
  };
 }
 showProducts();
}
function showProducts(){
 const shop=tab==='store',items=shop?instrumentCatalog.getAll()
  .filter(t=>group==='all'||group===t.group)
  .filter(({id,name,description,category})=>normalize(name+' '+description+' '+category+' '+words[id][1]+(id==='soundModule'?' midi soundfont piano guitar strings sampler gm':id==='miniKeys'?' tastiera keyboard piano':'')).includes(normalize(query.trim())))
  .map(({id})=>({type:id,inputs:mixCount})):state.items.slice().sort((a,b)=>a.active-b.active);
 $('.count').textContent=items.length;
 $('.products').innerHTML=items.map(m=>{
  const t=types[m.type],id=m.id,cost=price(m);
  const badge='<span class="badge" style="--tone:'+variable(shop?t.tone:tone(m))+'">'+icon(t.ic)+'</span>';
  const grip='<span class="grip" title="'+tr('dragHere')+'">'+icon('GripVertical')+'</span>';
  if(shop)return '<article class="product" data-product="'+m.type+'"><div class="productTitle">'+grip+badge+'<h2>'+t.label+'</h2></div><p>'+t.desc+'</p>'+
   '<div class="buyRow">'+(m.type==='mix'?inputPicker('mixCount',mixCount):'<span class="kind">'+tr(t.group)+'</span>')+
   '<button class="primary" data-buy="'+m.type+'" '+(cost>state.cash?'disabled':'')+'>'+tr('buy')+' · '+formatCredits(cost)+'</button></div></article>';
  return '<div class="row" data-owned="'+m.id+'">'+grip+badge+'<div class="info"><h2>'+moduleName(m)+' '+renameButton(m,true)+'</h2><p>'+(m.alias?defaultName(m)+' · ':'')+tr(m.active?'on':'off')+' · '+formatCredits(cost)+'</p></div><div class="actions">'+
   '<button class="primary" data-place="'+id+'">'+icon(m.active?'Archive':'ArchiveRestore')+tr(m.active?'put':'add')+'</button><button class="secondary" data-sell="'+id+'">'+tr('sell')+' · '+formatCredits(cost/2)+'</button></div></div>';
 }).join('')+(!items.length?'<p>'+tr(shop?'none':'nothing')+'</p>':'');
 const pick=$('#mixCount');
 if(pick)pick.onchange=()=>{
  mixCount=Number(pick.value);
  const b=$('[data-buy=mix]');b.textContent=tr('buy')+' · '+formatCredits(mixPrice(mixCount));b.disabled=state.cash<mixPrice(mixCount);
 };
}
function buy(type,drop=null,wireId=null){
 const cost=price({type,inputs:mixCount});if(state.cash<cost)return;
 if(type==='drumMachine')return buyMachine(drop);
 const n=1+Math.max(0,...definitions(state.items).filter(i=>i.type===type).map(i=>i.n));
 const m=factory.purchase(state.next++,type,n,mixCount);
 m.active=false;state.items.push(m);state.cash-=cost;
 if(drop){place(m,drop,wireId);notice(displayName(m) +' · −'+formatCredits(cost));return}
 save();catalog();
 dialog(moduleName(m),'<p>'+tr('bought',formatCredits(cost))+'</p><div class="actions"><button data-close class="secondary">'+tr('stay')+'</button><button class="primary" data-place="'+m.id+'">'+tr('add')+'</button></div>');
}
function sell(m){
 const refund=pricing.resale(m);
 dialog(tr('sale',moduleName(m)), '<p>'+tr('refund',formatCredits(refund),formatCredits(state.cash+refund))+(m.active?' '+tr('disconnect'):'')+'</p><div class="actions"><button data-close class="secondary">'+tr('cancel')+'</button><button class="primary" data-confirm="'+m.id+'">'+tr('sell')+' · '+formatCredits(refund)+'</button></div>');
}
function confirmSale(m){
 if(!m)return;
 state.cash+=pricing.resale(m);removeLinks(m.id);state.items=state.items.filter(i=>i!==m);
 save();sound.sync();refresh();notice(tr('sold',formatCredits(state.cash)));
}
function configure(m){
 const old=m.inputs||2;
 dialog(moduleName(m),inputPicker('resizeMixer',old)+'<p id="cost"></p><p id="loss"></p><div class="actions"><button class="secondary" data-close>'+tr('cancel')+'</button><button class="primary" id="resizeOK">'+tr('apply')+'</button></div>');
 const pick=$('#resizeMixer'),ok=$('#resizeOK');
 function update(){
  const n=Number(pick.value);
  const charge=pricing.resize(m,n);
  const removed=state.links.filter(l=>l.to===m.id&&channels.indexOf(l.port)>=n);
  $('#cost').textContent=tr('cash')+' · '+formatCredits(state.cash)+' → '+formatCredits(state.cash-charge);
  $('#loss').textContent=removed.length?tr('disconnect')+' '+removed.map(l=>l.port.toUpperCase()).join(', '):'';
  ok.textContent=tr('apply')+(charge?' · '+(charge>0?'−':'+')+formatCredits(Math.abs(charge)):'');
  ok.disabled=old===n||state.cash<charge;
  ok.onclick=()=>{
    modal.close();state.cash-=charge;
    state.links=state.links.filter(l=>!removed.includes(l));m.inputs=n;
    m.p=Object.fromEntries(inputs(m).map(k=>[k,m.p[k]??65]));
    m.active=false;
    place(m);balance();
  };
 }
 pick.onchange=update;update();
}
function setLocale(newLang){
 lang=Object.hasOwn(languages,newLang)?newLang:'en';relabel();momentsPanel.render();
 document.documentElement.lang=lang==='zh'?'zh-Hans':lang;
 document.title='Possible Music Studio · '+tr('app');$('meta[name=description]').content=tr('siteDescription');
 $('nav').setAttribute('aria-label',tr('app'));$('#desk').setAttribute('aria-label',tr('desk'));
 for(const b of all('[data-tab]'))b.lastChild.textContent=tr(b.dataset.tab);
 for(const k of ['less','more','fit','help','cash','lang']){
  const el=$('#'+k);el.title=tr(k==='lang'?'language':k);el.setAttribute('aria-label',el.title);
 }
 $('#zoom').title='100%';
 $('#empty h1').textContent=tr('empty');$('#empty p').textContent=tr('choose');$('#empty button').textContent=tr('open');
 $('#langCode').textContent=lang.toUpperCase();
 $('#lang').innerHTML=Object.entries(languages).map(([k,label])=>'<option lang="'+k+'" value="'+k+'" '+(k===lang?'selected':'')+'>'+label+'</option>').join('');
 $('#lang').onchange=e=>{
  const v=e.target.value;
  query='';setLocale(v);refresh();sessionStore.paintHeader();sessionStore.savePreferences();
 };
 balance();audioLabel();transportView();musicToolbar();setTheme(document.documentElement.dataset.theme||'light');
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
 panel.addEventListener('pointerdown',e=>{
  if(e.button!==0||catalogDrag||!$('main').classList.contains('docked'))return;
  const card=e.target.closest('[data-product],[data-owned]');
  if(!card||e.target.closest('button,select,label,input'))return;
  if(e.pointerType==='touch'&&!e.target.closest('.grip,.badge'))return;
  const type=card.dataset.product,existing=card.dataset.owned?byId(card.dataset.owned):null;
  if(type&&price({type,inputs:mixCount})>state.cash)return;
  catalogDrag={card,type,existing,x:e.clientX,y:e.clientY,id:e.pointerId};
  card.setPointerCapture(e.pointerId);
 });
 panel.addEventListener('pointermove',e=>{
  const d=catalogDrag;
  if(!d||d.id!==e.pointerId)return;
  if(!d.started&&Math.hypot(e.clientX-d.x,e.clientY-d.y)<6)return;
  if(!d.started){
   d.started=true;
   ghost.textContent=d.type?types[d.type].label+' · '+formatCredits(price({type:d.type,inputs:mixCount})):displayName(d.existing);
   ghost.hidden=false;
   if(d.existing)d.preview=d.existing;
   else if(!types[d.type].assembly){
    d.preview=factory.configured(state.next,d.type,1,mixCount);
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
