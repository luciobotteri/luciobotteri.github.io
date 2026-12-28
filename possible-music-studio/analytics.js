'use strict';
// Public ingestion token only. Empty keeps both UI and transport off.
const studioMetrics=(()=>{
 const token='phc_pcHs4JBRmjd7qvCTH7YPdfjemZEzSNvqdqucTNUKXvaf';
 const key='pm.studio.analytics.v1',root='/possible-music-studio/';
 const page=location.pathname.replace(/index\.html$/,'');
 const workshop=page===root+'workshop/';
 const available=/^phc_[a-zA-Z0-9_-]+$/.test(token)&&window.top===window.self&&
  location.origin==='https://luciobotteri.github.io'&&(page===root||workshop)&&
  !navigator.webdriver&&!navigator.globalPrivacyControl&&navigator.doNotTrack!=='1';
 // Only the adapter knows the provider. No SDK, DOM capture, URL or referrer.
 function deliver(id,event,properties){
  fetch('https://eu.i.posthog.com/i/v0/e/',{
   method:'POST',credentials:'omit',referrerPolicy:'no-referrer',keepalive:true,
   headers:{'Content-Type':'text/plain;charset=UTF-8'},
   body:JSON.stringify({api_key:token,distinct_id:id,event,properties:{...properties,$process_person_profile:false}})
  }).catch(()=>{});
 }
 let id='',since=0,visit='',seen=new Set(),total=0;
 function track(event,props={},dedup=event){
  if(!id||seen.has(dedup)||total>=100)return;
  try{
   if(localStorage.getItem(key)!==id)return;
   seen.add(dedup);total++;
   deliver(id,event,{...props,visit,surface:workshop?'workshop':'studio',
    seconds:Math.floor((performance.now()-since)/1000)});
  }catch{}
 }
 function context(){
  const language=workshop?'it':typeof lang==='string'?lang:document.documentElement.lang;
  const theme=document.documentElement.dataset.theme;
  return {language:['it','en','fr','de','es','ja','ko','zh'].includes(language)?language:'other',
   theme:['dark','light'].includes(theme)?theme:matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'};
 }
 function start(){
  if(!available)return;
  try{
   const value=localStorage.getItem(key);
   if(!/^[a-f0-9-]{36}$/.test(value)||value===id)return;
   visit=crypto.randomUUID();since=performance.now();id=value;seen.clear();total=0;
   track('opened',{...context(),controls:typeof matchMedia==='function'&&matchMedia('(pointer:coarse)').matches?'touch':'fine'});
  }catch{}
 }
 function consent(on){
  if(!available)return;
  try{
   if(on){localStorage.setItem(key,crypto.randomUUID());start()}
   else{id='';localStorage.setItem(key,'off')}
  }catch{}
 }
 if(available){
  window.addEventListener('storage',e=>{if(e.key===key||!e.key){id='';start()}});
  document.addEventListener('visibilitychange',()=>{
   if(!document.hidden)start();
  });
  window.addEventListener('error',e=>{if(e.target===window)problem('script')});
  window.addEventListener('unhandledrejection',()=>problem('promise'));
  document.addEventListener('DOMContentLoaded',start);
 }
 function option(welcome=false){
  if(!available||welcome&&id)return '';
  return '<label class="checkRow"><input type="checkbox" id="shareUsage" '+(id?'checked':'')+'> '+tr('shareUsage')+'</label><small>'+tr('usageDetails')+'</small>';
 }
 function bind(){
  const input=document.getElementById('shareUsage');
  if(input)input.onchange=()=>{consent(input.checked);input.checked=!!id};
 }
 function problem(reason){
  if(['audio','bank','import','export','sync','script','promise'].includes(reason))track('problem',{reason},'problem/'+reason);
 }
 function unit(type){
  return typeof types!=='undefined'&&Object.hasOwn(types,type)?type:'other';
 }
 function instrument(action,type){
  if(!id||!['purchase','edit','generate','place','insert'].includes(action))return;
  const instrument=unit(type);
  track(action,{instrument},action+'/'+instrument);
 }
 function cable(a,b,issue){
  if(!id)return;
  try{
   const result=['wrongSignal','occupied','cycle'].includes(issue)?issue:'connected';
   const props={source:unit(a.m.type),target:unit(b.m.type),signal:signal(a.m,a.k),
    input:modKey(b.k)?'modulation':signal(b.m,b.k),result};
   track('cable',props,JSON.stringify(props));
  }catch{}
 }
 function output(){
  if(id&&!seen.has('output_signal'))track('output_signal');
 }
 function milestone(name){
  if(['output_signal','cloud_write','file_requested','file_opened','signup_requested','workshop_copy'].includes(name))track(name);
 }
 return {option,output,bind,instrument,cable,problem,milestone,
  preferences(){if(id)track('preferences',context(),JSON.stringify(context()))},
  template(kind){if(['empty','piano','synth','band'].includes(kind))track('starter',{kind},'starter/'+kind)},
  trial(action,lesson){
   if(!workshop||!id||!['listen','transfer'].includes(action))return;
   const example=lesson?.id||'instrument';
   if(/^[a-zA-Z0-9-]{1,32}$/.test(example))track(action,{example},action+'/'+example);
  }};
})();
