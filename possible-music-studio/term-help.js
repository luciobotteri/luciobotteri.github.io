'use strict';
// A registered tip is enough for all standard fields with the same label.
// Custom panels can append termHelp('density') beside any non-interactive caption.
const termDialog=document.getElementById('termHelp');
function tipKey(term){
 return 'tip_'+({densityPct:'density',minVel:'velocity',maxVel:'velocity',lowest:'register',highest:'register'}[term]||term);
}
function termHelp(term){
 if(!Object.hasOwn(words,tipKey(term)))return '';
 const name=escapeName(tr('explainTerm',tr(term)));
 return '<button type="button" class="termHelp" data-explain="'+term+'" aria-haspopup="dialog" aria-controls="termHelp" aria-label="'+name+'"><span aria-hidden="true">?</span></button>';
}
// Static illustrations only. Opening help never consumes a musical random draw.
const termExamples={
 tip_jumps:[['0','C C'],['1','C E♭'],['2','C F']],
 tip_freedom:[['0%','C E♭ F G'],['40%','C F E♭ G']],
 tip_phraseSpread:[['±0','▆ ▆ ▆ ▆'],['±15','▅ ▇ ▆ ▅']],
 tip_density:[['100%','11111111'],['75%','11011101'],['50%','10011001'],['25%','10001000'],['0%','00000000']],
 tip_variation:[['0%','C D E F G A G E'],['25%','C D *G F G *C G E']],
 tip_rootKey:[['C','*C D E F G A B'],['D','*D E F♯ G A B C♯']],
 tip_scaleName:[['C','*C D E F G A B'],['Cm','*C D E♭ F G A♭ B♭']],
 tip_register:[['↓ ↑','C2 C3 C4 C5 C6']],
 tip_steps:[['8','11010110']],
 tip_velocity:[['100','▆ ▆ ▆ ▆ ▆ ▆'],['40–120','▃ ▅ ▇ ▄ ▆ ▃']],
 tip_autoLoop:[['↻ 1','C E G D C E G F'],['↻ 2','C E *A D C E G F'],['↻ 3','C E A D C *F G F']],
 tip_chance:[['50%','10110001']],
 tip_pan:[['−100','1000000'],['0','0001000'],['+100','0000001']],
 tip_midiHint:[['35','Kick'],['38','Snare'],['42','Hi-Hat']]
};
function drawTermExample(key){
 const box=document.getElementById('termExample');
 box.replaceChildren();
 for(const [caption,pattern] of termExamples[key]||[]){
  const row=document.createElement('div'),label=document.createElement('b');
  label.textContent=caption;row.append(label);
  const hits=/^[01]+$/.test(pattern);
  for(const token of hits?[...pattern]:pattern.split(' ')){
   const cell=document.createElement('span');
   cell.textContent=hits?(token==='1'?'●':'·'):token.replace(/^\*/,'');
   if(hits?token==='1':token.startsWith('*'))cell.className='accent';
   row.append(cell);
  }
  box.append(row);
 }
 box.hidden=!box.childElementCount;
}
document.addEventListener('click',e=>{
 const button=e.target.closest('button[data-explain]');
 if(!button)return;
 const key=button.dataset.explain;
 termDialog.querySelector('h2').textContent=tr(key);
 drawTermExample(tipKey(key));
 termDialog.querySelector('p').textContent=tr(tipKey(key));
 termDialog.querySelector('button').textContent=tr('close');
 termDialog.showModal();
});
termDialog.querySelector('button').onclick=()=>termDialog.close();
termDialog.onclick=e=>{
 if(e.target!==termDialog)return;
 const r=termDialog.getBoundingClientRect();
 if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)termDialog.close();
};
