'use strict';
dictionary(`
phrasePauses|Pause|Rests|Silences|Silencios|休止|休符|쉼표|Pausen
phraseLengths|Durate|Lengths|Durées|Duraciones|时值|音の長さ|길이|Dauern
phraseOther|Altro|Other|Autre|Otro|其他|その他|기타|Andere
phraseFrom|Da|From|Départ|Desde|原音|元の音|원음|Von
phraseSave|Salva ricetta|Save recipe|Enregistrer la recette|Guardar receta|保存配方|レシピを保存|레시피 저장|Rezept speichern
tip_phraseSpread|100 ±15 → da 85 a 115.|100 ±15 → 85 to 115.|100 ±15 → de 85 à 115.|100 ±15 → de 85 a 115.|100 ±15 → 85 到 115。|100 ±15 → 85～115。|100 ±15 → 85~115.|100 ±15 → 85 bis 115.
phraseSpread|Scarto|Spread|Écart|Margen|偏差|幅|편차|Streuung
`);
function lockGlyph(on){
 return '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0'+(on?'v3':'')+'M12 15v2"/></svg>';
}
function lockButton(key,on,label){
 return editButton('protect',lockGlyph(on),label+' · '+tr('lockNote'),
  'class="phraseLock" data-key="'+key+'" aria-pressed="'+on+'"');
}
function phraseField(key,label,html){
 const caption=['density','variation'].includes(key)?tr(label).replace(/\s*[%％]/g,'').trim():tr(label);
 return '<div class="phraseField"><span>'+caption+termHelp(label)+'</span>'+html.replace(/^<(input|select)/,'<$1 name="'+key+'" aria-label="'+escapeName(caption)+'"')+'</div>';
}
function phraseSelect(key,label,value,options){
 return phraseField(key,label,'<select>'+options.map(([v,t])=>'<option value="'+v+'" '+(v===value?'selected':'')+'>'+escapeName(t)+'</option>').join('')+'</select>');
}

// All cartridge slots open the same dialog, including controls on a rack.
function cartridgeFace(action,name,detail,help=''){
 const label=(action==='recipe'?tr('recipe')+' · ':'')+name+' · '+detail;
 return '<div class="cartridge pmLine">'+editButton(action,'<b>'+escapeName(name)+'</b><small>'+detail+'</small>'+icon('ChevronDown'),label,
  'class="pmRecipe" aria-haspopup="dialog" aria-controls="modal"')+help+'</div>';
}
function openCartridge(m,render){
 const trigger=document.activeElement;
 dialog(tr('gmBank')+' · '+moduleName(m),'<div class="pmFace" id="cartridgeEditor"></div>'+
  '<div class="actions"><button type="button" class="primary" data-close>'+tr('done')+'</button></div>');
 const box=$('#cartridgeEditor');
 box.source=m;
 box.refresh=()=>{
  const active=box.contains(document.activeElement)?document.activeElement:null;
  const key=active?.dataset.music,scroll=box.scrollTop;
  box.innerHTML=render(m);
  const tonic=box.querySelector('[name=root]');
  if(tonic)tonic.disabled=m.music.recipe.scale==='customScale';
  if(key){
   const next=[...box.querySelectorAll('button[data-music]')].find(b=>b.dataset.music===key&&b.dataset.tone===active.dataset.tone&&b.dataset.value===active.dataset.value);
   next?.focus({preventScroll:true});
  }
  if(active?.name)box.querySelector('[name="'+CSS.escape(active.name)+'"]')?.focus({preventScroll:true});
  if(active?.hasAttribute('data-bank'))box.querySelector('[data-bank]')?.focus({preventScroll:true});
  box.scrollTop=scroll;
 };
 box.refresh();
 modal.addEventListener('close',()=>{
  if(modal.open||!box.isConnected)return;
  box.remove();
  const opener=trigger?.isConnected?trigger:document.querySelector('#m'+m.id+' .pmRecipe');
  opener?.focus({preventScroll:true});
 },{once:true});
 return box;
}
