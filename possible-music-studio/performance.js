'use strict';
const weightPage=new WeakMap();
function graphSVG(r,page){
 const w=312,h=126;
 if(r.kind==='Contour'){
  const y=v=>116-v*10.6;
  let cells='';
  for(let j=0;j<40;j++){
   const center=profileAt(r.shape,j/39);
   for(let v=0;v<=10;v++){
    const a=.65*Math.exp(-.5*((center-v)/Math.max(.24,r.freedom/27))**2);
    if(a>.015)cells+='<rect x="'+(26+j*7)+'" y="'+(y(v)-4)+'" width="7" height="8" opacity="'+a.toFixed(2)+'"/>';
   }
  }
  return cells+[0,5,10].map(v=>'<text x="12" y="'+(y(v)+4)+'">'+pitchName(profileNotes[v])+'</text>').join('')+
   '<polyline fill="none" stroke="currentColor" stroke-width="2" points="'+r.shape.map((v,i)=>(26+i*40)+','+y(v)).join(' ')+'"/>';
 }
 if(r.kind==='Probability'){
  const values=r.weights[page],dx=w/values.length;
  return values.map((v,i)=>{
   const label=[pitchName(profileNotes[i]),i,'×'+multiples[i]][page],x=(i+.5)*dx;
   return '<rect x="'+(dx*i+2)+'" y="'+(104-v)+'" width="'+(dx-4)+'" height="'+Math.max(1,v)+'" rx="4"/><text x="'+x+'" y="120">'+label+'</text>';
  }).join('');
 }
 const span=128,dx=w/span,allowed=new Set(allowedNotes(r));
 return Array.from({length:span},(_,i)=>'<rect x="'+(dx*i+.25)+'" width="'+Math.max(1,dx-.5)+'" y="12" height="90" opacity="'+(allowed.has(i)?1:.12)+'"/>').join('')+
  '<text x="18" y="120">'+pitchName(r.min)+'</text><text x="290" y="120">'+pitchName(r.max)+'</text>';
}
function plotHTML(m,page=0){
 const r=m.music.recipe;
 return '<svg class="lawPlot" data-page="'+page+'" viewBox="0 0 312 126" preserveAspectRatio="none" aria-label="'+r.kind+'"><g>'+graphSVG(r,page)+'</g><line class="lawHead" y2="126"/><circle class="lawPoint" r="4"/></svg>';
}
function liveSurface(m){
 const r=m.music.recipe,page=r.kind==='Probability'?weightPage.get(m)||0:0;
 let bottom='';
 if(r.kind==='Probability')bottom=['notes','jumps','phraseLengths'].map((key,i)=>editButton('layer',tr(key),tr(key),'data-layer="'+i+'" aria-pressed="'+(page===i)+'"')).join('');
 else if(r.kind==='Contour')bottom=freedomSlider(r);
 else bottom=tr(r.scale)+' · '+pitchName(r.min)+' – '+pitchName(r.max);
 return plotHTML(m,page)+'<div class="pmLine lawTools">'+bottom+'</div>';
}
function freedomSlider(r){
 return '<div class="freedom">'+tr('freedom')+termHelp('freedom')+' <input aria-label="'+tr('freedom')+'"  type="range" min="0" max="100" data-free value="'+r.freedom+'"><output>'+r.freedom+'%</output></div>';
}
function redrawLaw(m){
 const unit=$('#m'+m.id),box=$('#cartridgeEditor');
 for(const host of [unit,box?.source===m?box:null]){
  if(!host)continue;
  for(const graph of host.querySelectorAll('.lawPlot'))graph.querySelector('g').innerHTML=graphSVG(m.music.recipe,+graph.dataset.page);
  for(const slider of host.querySelectorAll('[data-free]')){
   slider.value=m.music.recipe.freedom;slider.nextElementSibling.textContent=slider.value+'%';
  }
  const summary=host.querySelector('.pmRecipe small');
  if(summary){
   summary.innerHTML=recipeCaption(m);
   const button=summary.closest('button');
   button.title=tr('recipe')+' · '+button.querySelector('b').textContent+' · '+summary.textContent;
   button.setAttribute('aria-label',button.title);
  }
  const alert=host.querySelector('.cartridgeBody [role=alert]');
  if(alert&&m.music.recipe.weights)alert.textContent=m.music.recipe.weights.some(w=>!w.some(Boolean))?tr('noWeights'):'';
  const shelf=host.querySelector('.presetShelf');if(shelf)shelf.outerHTML=presetShelf(m);
 }
}
function initSurfaces(){
 document.addEventListener('change',e=>{
  if(e.target.matches('[data-free]'))momentsPanel.take(owner(e.target),'freedom');
 });
 const owner=el=>el.closest('#cartridgeEditor')?.source||modOf(el);
 document.addEventListener('input',e=>{
  if(!e.target.matches('[data-free]'))return;
  const m=owner(e.target);m.music.recipe.freedom=e.target.valueAsNumber;redrawLaw(m);save();
 });
 document.addEventListener('pointerdown',e=>{
  const svg=e.target.closest('.lawPlot');if(!svg||e.button!==0)return;
  e.stopPropagation();e.preventDefault();
  const m=owner(svg),r=m.music.recipe,rect=svg.getBoundingClientRect();
  const a=r.shape||r.weights?.[+svg.dataset.page];
  let prev,low;
  function paintPoint(event){
   const x=clamp((event.clientX-rect.left)/rect.width,0,1),y=126*(event.clientY-rect.top)/rect.height;
   if(!a){
    const value=Math.round(x*127);
    low??=Math.abs(value-r.min)<Math.abs(value-r.max);
    const changed={...r,[low?'min':'max']:low?Math.min(value,r.max):Math.max(value,r.min)};
    if(!allowedNotes(changed).length)return;
    Object.assign(r,changed);
    $('#m'+m.id+' .lawTools').textContent=tr(r.scale)+' · '+pitchName(r.min)+' – '+pitchName(r.max);
   }else{
    const j=r.shape?clamp(Math.round((x*312-26)/40),0,7):Math.min(a.length-1,Math.floor(x*a.length));
    const v=r.shape?clamp(Math.round((116-y)/10.6),0,10):clamp(Math.round(104-y),0,100);
    const start=prev?.j??j;
    for(let i=Math.min(j,start);i<=Math.max(j,start);i++)a[i]=start===j?v:Math.round(prev.v+(v-prev.v)*(i-start)/(j-start));
    prev={j,v};
   }
   redrawLaw(m);
  }
  svg.setPointerCapture(e.pointerId);paintPoint(e);
  svg.onpointermove=ev=>{if(ev.pointerId===e.pointerId)paintPoint(ev)};
  svg.onlostpointercapture=()=>{svg.onpointermove=null;momentsPanel.take(m,'recipe');save()};
 },true);
}
