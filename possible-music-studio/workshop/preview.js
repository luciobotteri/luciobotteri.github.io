'use strict';
// This document never loads the session, cloud or account scripts.
const sessionStore={saveCurrent(){},savePreferences(){},presets:()=>[],user:()=>null};
function saveView(){}
window.removeEventListener('resize',resize);
$field.onwheel=null;
document.addEventListener('pointerdown',e=>{
 if(e.target.closest('#field')&&!e.target.closest('button,input,select,[data-key],[data-hit],[data-play]'))e.stopPropagation();
},true);
function centerPanel(){
 const items=visibleItems();if(!items.length)return;
 const x=Math.min(...items.map(m=>pos(m)[0])),y=Math.min(...items.map(m=>pos(m)[1]));
 const w=Math.max(...items.map(m=>pos(m)[0]+size(m)[0]))-x,h=Math.max(...items.map(m=>pos(m)[1]+size(m)[1]))-y;
 const z=Math.min(1,(innerWidth-32)/w,(innerHeight-30)/h);
 scene={z,x:(innerWidth-w*z)/2-x*z,y:(innerHeight-h*z)/2-y*z};apply();
}
function inspect(type,count=2){
 if(modal.open)modal.close();
 if(termDialog.open)termDialog.close();
 endKeyboardAudio();endAudition();clearSelection();choose(null);
 compact=false;
 state=sound.state={bpm:120,cash:0,next:2,items:[],links:[]};
 if(type==='drumMachine'){
  const drum=make(1,'drums',1,0,0,0,0),kit=make(2,'drumKit',1,0,0,0,0);
  state.next=4;state.items.push(drum,kit);
  state.links.push({id:3,from:1,to:2,port:'kitIn'});addStandardParts(state,drum,kit);
 }else state.items.push(factory.purchase(1,type,1,count));
 renderDesk();centerPanel();
}
new MutationObserver(centerPanel).observe(rack,{subtree:true,childList:true});
window.addEventListener('resize',centerPanel);
window.workshop=Object.freeze({
 starterMix:()=>Object.values(registry.get("mix").p).map(n=>n+"%").join(" / "),
 translations,checks,linksFor,extras, list:instrumentCatalog.getAll, get:instrumentCatalog.get,inspect,icon,setTheme,
 mixers:channels.slice(1).map((_,i)=>i+2),languages,locale(code){setLocale(code)}
});

function linksFor(id,count,key){
 const m=factory.configured(1,id,1,count);
 const matches=[];
 for(const type of registry.ids){
  if(registry.get(type).assembly)continue;
  const other=factory.configured(2,type,1);
  const keys=Object.keys(portMap(other)).filter(k=>outputPort(key)?compatible(m,key,other,k):compatible(other,k,m,key));
  if(keys.length)matches.push({type,name:registry.get(type).label,keys});
 }
 return matches.sort((a,b)=>a.name.localeCompare(b.name,lang));
}
function extras(id){
 switch(id){
  case 'rhythmPulse':return {modes:pulseModes.map(tr)};
  case 'interplay':return {relations:relations.map(tr)};
  case 'generatorLive':
  case 'generator':return {cycles,divisions,presets:cartridges(),scales:Object.keys(intervals).map(trKey=>tr(trKey)),notes:tones};
  case 'drums':return {patterns:drumPresets.map(p=>p[0]),drums:kitNames};
  case 'drumKit':return {directKeys,drums:kitNames};
  case 'soundModule':return {banks:Object.values(gmCartridges).map(b=>b.title),programs:gmPrograms};
  case 'envelope':return {curve:envelopeCurve};
  default:return {};
 }
}
function translations(id){
 const desc='desc_'+id,definition=registry.get(id);
 return Object.values(languages).map((name,i)=>({
  name,title:words[id]?.[i],
  description:words[desc]?.[i]??(definition.group==='beat'?words.rhythm[i]:null)
 }));
}
function checks(id,count){
 const d=instrumentCatalog.get(id,count);
 const valid=p=>p.choices?p.choices.includes(p.value):p.value>=p.min&&p.value<=p.max&&(!p.integer||Number.isInteger(p.value));
 const names=translations(id);
 const results=[
  ['Prezzo valido',Number.isFinite(d.price)&&d.price>=0],
  ['Icona disponibile',!!symbols[d.icon]],
  ['Nomi in '+names.length+' lingue',names.every(t=>!!t.title)]
 ];
 if(d.assembly)results.push(['Componenti registrati',d.parts.length>0&&d.parts.every(p=>registry.ids.includes(p.type))]);
 else{
  results.push(['Porte sul pannello',d.ports.length>0&&d.ports.every(p=>p.x>=0&&p.x<=100&&p.y>=0&&p.y<=100)]);
  if(d.parameters.length)results.push(['Valori iniziali ammessi',d.parameters.every(valid)]);
  try{
   const m=factory.configured(1,id,1,count);
   const patch=readPatch(JSON.parse(JSON.stringify({bpm:120,next:2,cash:0,items:[m],links:[]})));
   results.push(['Rilettura istanza',patch.items[0].type===id]);
  }catch{results.push(['Rilettura istanza',false])}
 }
 return results;
}
