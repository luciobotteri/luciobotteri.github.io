'use strict';
// A Remote stores instant desk actions, with no transport or signal ports.
module('remote','utility','SlidersHorizontal',{},{ports:{},mute:false,wireless:true,tone:'violet'});
const remotePanel=(()=>{
 const colours=['#ff9861','#57d6c1','#c4a0ff','#829cff','#ffd365','#f184ad','#66c8ff','#b0d676'];
 const kinds={button:'remoteButton',dial:'remoteDial',slider:'remoteSlider'};
 const fresh=i=>({name:'',kind:'button',color:colours[i],actions:[]});
 const continuous=r=>r&&!r.command&&!r.choices&&Number.isFinite(r.min)&&Number.isFinite(r.max)&&r.max>r.min;
 function read({controls}){
  if(!Array.isArray(controls)||!controls.length||controls.length>8)throw Error('remote');
  return {controls:controls.map(({name,kind,color,actions})=>{
   if(typeof name!=='string'||typeof color!=='string'||!/^#[0-9a-f]{6}$/i.test(color)||!Object.hasOwn(kinds,kind)||
    !Array.isArray(actions)||actions.length>(kind==='button'?8:1))throw Error('remote control');
   const seen=new Set();
   return {name:name.slice(0,24),kind,color,actions:actions.map(({instrumentId,parameter,value})=>{
    if(!Number.isSafeInteger(instrumentId)||typeof parameter!=='string'||!/^[a-zA-Z][a-zA-Z0-9.]{0,80}$/.test(parameter))throw Error('remote action');
    const a={instrumentId,parameter,value};
    if(seen.has(addressOf(a)))throw Error('remote duplicate');
    seen.add(addressOf(a));return a;
   })};
  })};
 }
 function target(a){
  const m=controllers.unit(a.instrumentId);
  if(!m||m.type==='remote'||lockedInstrument(m))return;
  const rule=deskAction(m,a.parameter);
  if(rule?.timed&&validAction(rule,a.value))return {m,rule};
 }
 function position(c){
  const a=c.actions[0],t=a&&target(a);
  if(!continuous(t?.rule))return 0;
  const {m,rule}=t,k=a.parameter,v=actionValue(m,k);
  return clamp(spec[k]&&!rule.musical?ratio(k,v):(v-rule.min)/(rule.max-rule.min),0,1);
 }
 function face(m){
  const controls=m.music.controls;
  return '<div class="pmFace remoteFace"><div class="remoteBank">'+controls.map((c,i)=>{
   const name=escapeName(c.name||tr(kinds[c.kind])+' '+(i+1)),f=c.kind==='button'?0:position(c);
   const desc=c.actions.map(a=>controllers.destination({id:a.instrumentId,key:a.parameter})).join(' · ');
   const [red,green,blue]=c.color.slice(1).match(/../g).map(x=>parseInt(x,16));
   const ink=red*.299+green*.587+blue*.114<130?'white':'#151922';
   const pad='<button style="color:'+ink+'" data-pad="'+i+'" aria-label="'+name+'" title="'+escapeName(desc||tr('remoteEmpty'))+'">'+(c.actions.length||'+')+'</button>';
   const dial=c.kind==='dial';
   const range='<label class="remoteRange '+(dial?'remoteDial':'')+'" style="--angle:'+f*280+'deg">'+
    '<input aria-label="'+name+'" data-sweep="'+i+'" type="range" min="0" max="1" step=".001" value="'+f+'" '+(!c.actions.length?'disabled':'')+'></label>';
   return '<div class="remoteCell" style="--accent:'+c.color+'"><div>'+(c.kind==='button'?pad:range)+'</div>'+
    '<button data-pad-edit="'+i+'" title="'+tr('remoteEdit')+'"><span>'+name+'</span>'+icon('Gear')+'</button></div>';
  }).join('')+'</div><button class="secondary" data-pad-add '+(controls.length===8?'disabled':'')+'>+ '+tr('remoteAdd')+' · '+controls.length+'/8</button></div>';
 }
 function sync(){
  for(const field of rack.querySelectorAll('[data-sweep]')){
   const c=modOf(field)?.music.controls[field.dataset.sweep];if(!c)continue;
   const f=position(c);field.value=f;field.parentElement.style.setProperty('--angle',f*280+'deg');
  }
 }
 function edit(m,i){
  const list=m.music.controls,c=list[i],pad=c.kind==='button';
  const actions=c.actions.map((a,j)=>{
   const t=target(a),label=t?displayName(t.m)+' · '+momentsPanel.caption(a.parameter,t.m):tr('controlMissing');
   const value=pad&&t&&!t.rule.command&&!t.rule.snapshot?' · '+(t.rule.choices?momentsPanel.choiceLabel(a.parameter,a.value):a.value+(t.rule.unit||'')):'';
   return '<div class="ctrlRow"><span>'+escapeName(label+value)+'</span><button class="square" aria-label="'+tr('autoDelete')+'" data-unmap="'+j+'">'+icon('Trash2')+'</button></div>';
  }).join('');
  dialog(tr('remoteEdit')+' '+(i+1),'<div class="preferences"><label>'+tr('remoteName')+'<input maxlength="24" id="padName" value="'+escapeName(c.name)+'"></label>'+
   '<label>'+tr('remoteColor')+'<input type="color" id="padColor" value="'+c.color+'"></label>'+
   '<label>'+tr('remoteType')+'<select id="padKind">'+Object.keys(kinds).map(k=>'<option value="'+k+'" '+(c.kind===k?'selected':'')+' '+(pad!== (k==='button')&&c.actions.length?'disabled':'')+'>'+tr(kinds[k])+'</option>').join('')+'</select></label></div>'+
   actions+'<button class="option" id="padLearn" '+(c.actions.length>=(pad?8:1)?'disabled':'')+'>'+icon('Plus')+tr('remoteAssign')+' · '+c.actions.length+'/'+(pad?8:1)+'</button>'+
   '<div class="actions">'+(list.length>1?'<button class="danger secondary" id="padRemove">'+tr('remoteRemove')+'</button>':'')+'<button class="primary" data-close>'+tr('done')+'</button></div>');
  const update=()=>{redrawMusic(m);save()};
  for(const [id,key] of [['padColor','color'],['padName','name']])$('#'+id).onchange=e=>{c[key]=e.target.value;update()};
  $('#padKind').onchange=e=>{c.kind=e.target.value;update();edit(m,i)};
  for(const b of modal.querySelectorAll('[data-unmap]'))b.onclick=()=>{c.actions.splice(+b.dataset.unmap,1);update();edit(m,i)};
  if($('#padRemove'))$('#padRemove').onclick=()=>{list.splice(i,1);modal.close();refresh();save()};
  $('#padLearn').onclick=()=>momentsPanel.learn((item,k)=>item.type!=='remote'&&!lockedInstrument(item)&&(pad||continuous(deskAction(item,k))),a=>{
   if(!controllers.unit(m.id)||m.music.controls[i]!==c||!target(a)){save();return}
   const previous=c.actions.findIndex(old=>addressOf(old)===addressOf(a));
   if(previous<0)c.actions.push(a);else c.actions[previous]=a;
   update();edit(m,i);
  });
 }
 function fire(c){
  const targets=c.actions.map(target);
  let missing=false;
  deskHistory.batch(()=>{
   c.actions.forEach((a,i)=>{
    const t=targets[i];
    if(!t||!performAction(t.m,a.parameter,structuredClone(a.value)))missing=true;
   });
  });
  sync();if(missing)notice(tr('remoteMissing'));
 }
 function init(){
  rack.addEventListener('click',e=>{
   const b=e.target.closest('[data-pad],[data-pad-edit],[data-pad-add]');if(!b)return;
   const m=modOf(b),list=m.music.controls;
   if(b.hasAttribute('data-pad-add')){
    if(list.length===8)return;
    const c=fresh(list.length);
    c.color=colours.find(color=>!list.some(x=>x.color===color))||c.color;
    list.push(c);settleDesk([m],true);refresh();save();return edit(m,list.length-1);
   }
   const i=Number(b.dataset.pad??b.dataset.padEdit);
   if(b.dataset.pad===undefined||!list[i].actions.length)return edit(m,i);
   fire(list[i]);
  });
  rack.addEventListener('input',e=>{
   const field=e.target;if(!field.matches('[data-sweep]'))return;
   const a=modOf(field).music.controls[field.dataset.sweep].actions[0],t=a&&target(a);
   if(!continuous(t?.rule))return notice(tr('remoteMissing'));
   const {rule,m}=t,k=a.parameter,f=+field.value;
   const value=spec[k]&&!rule.musical?fromRatio(k,f):rule.min+f*(rule.max-rule.min);
   performAction(m,k,rule.integer?Math.round(value):value);sync();save();
  });
 }
 return {init,sync,read,face,create:()=>({controls:colours.slice(0,4).map((_,i)=>fresh(i))})};
})();
musicTypes.set('remote',{...remotePanel,size:m=>[Math.max(330,38+Math.min(4,m.music.controls.length)*108),m.music.controls.length>4?352:230]});
