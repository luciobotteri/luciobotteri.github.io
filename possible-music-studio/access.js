'use strict';
// A single release switch. This is a product preview, not a billing authority.
// Plan simulation is confined to the separate, account-free Workshop document.
const PAYWALLS_ENABLED=false;
const studioAccess=(()=>{
 const preview=!!document.querySelector('meta[name="studio-access-preview"]');
 const standardDemo=!!document.querySelector('meta[name="studio-demo"]');
 const plan=preview?new URLSearchParams(location.search).get('plan'):null;
 const enabled=()=>preview||PAYWALLS_ENABLED&&!standardDemo;
 const limited=()=>enabled()&&plan!=='pro';
 const isProItem=m=>['mixPro','drumKitPro','pianoRoll','repeaterPro','triggerRepeaterPro','tapePro','verbPro','vinyl','noisePro'].includes(m?.type)||m?.type==='rack'&&m.items.some(isProItem);
 function offer(feature,trigger){
  if(!limited())return;
  const tape=feature==='tapePro';
  const workshop='workshop/#paywalls?plan=pro&demo='+(tape?'nastro':'piano');
  dialog('Possible Music Studio Pro','<section id="proOffer"><p class="proFeature">'+tr(feature==='pianoRoll'?'offerRoll':tape?'offerTape':'offerAutomation')+
    '</p><p>'+tr('offerKeep')+'</p><p class="proPrice">'+tr('offerMonthly')+'</p><small>'+tr('offerPreview')+'</small>'+
    '<div class="actions"><button type="button" class="secondary" data-close>'+tr('offerLater')+'</button>'+
    (preview?'':'<a class="primary" href="'+workshop+'" target="_blank" rel="noopener">'+tr('offerTry')+'</a>')+'</div></section>');
  if(trigger?.isConnected)modal.addEventListener('close',()=>trigger.focus({preventScroll:true}),{once:true});
 }
 return Object.freeze({enabled,limited,offer,isProItem,preview:()=>preview});
})();
