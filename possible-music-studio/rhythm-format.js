'use strict';
// On disk a regular grid is a pattern plus named, one-based exceptions.
// Keep muted steps' edits and protected rests. A session owns all timbre settings.
function encodeClip(clip){
 if(clip.kind!=='drums')return clip;
 const rows=clip.rows.map(row=>{
  const data={channel:row.channel,midiKey:row.key,pattern:row.hits.map(h=>h.on?'x':'.').join('')};
  if(row.label)data.label=row.label;
  if(row.mute)data.mute=true;
  if(row.solo)data.solo=true;
  if(row.compat)data.compat={...row.compat};
  row.hits.forEach((h,i)=>{
   if(h.velocity===100&&h.chance===100&&!h.locked&&h.timing==null&&h.ratchet==null)return;
   const edit={};
   for(const k of ["timing","ratchet"])if(h[k]!=null)edit[k]=h[k];
   if(h.velocity!==100)edit.velocity=h.velocity;
   if(h.chance!==100)edit.probability=h.chance;
   if(h.locked)edit.locked=true;
   (data.overrides??={})[i+1]=edit;
  });
  return data;
 });
 return {kind:'drums',grid:2,name:clip.name,division:clip.division,steps:clip.rows[0].hits.length,rows};
}
function expandRhythm(clip){
 const count=readInt(clip.steps,1,128);
 const rows=clip.rows.map(row=>{
  if(typeof row.pattern!=='string'||row.pattern.length!==count||/[^x.]/.test(row.pattern)||row.hits!==undefined)throw Error('pattern');
  const hits=[...row.pattern].map(x=>drumHit(x==='x'));
  const edits=row.overrides??{};
  if(typeof edits!=='object'||Array.isArray(edits))throw Error('overrides');
  for(const [number,edit] of Object.entries(edits)){
   const index=readInt(+number,1,count);
   if(number!==String(index)||!edit||typeof edit!=='object'||Array.isArray(edit)||
      Object.keys(edit).some(k=>!['velocity','probability','locked','timing','ratchet'].includes(k)))throw Error('step');
   const h=hits[index-1];
   if('timing' in edit)h.timing=readInt(edit.timing,-49,49);
   if('ratchet' in edit)h.ratchet=readInt(edit.ratchet,1,8);
   if('velocity' in edit)h.velocity=readInt(edit.velocity,1,127);
   if('probability' in edit)h.chance=readInt(edit.probability,0,100);
   if('locked' in edit){
    if(typeof edit.locked!=='boolean')throw Error('lock');
    h.locked=edit.locked;
   }
  }
  return {...row,key:row.midiKey,hits};
 });
 return {...clip,rows};
}
function encodeRecord(patch){
 if(patch.clip)return {...patch,version:patch.clip.kind==='drums'?2:1,clip:encodeClip(patch.clip)};
 const {view,...project}=patch; // Ignore camera data from older sessions.
 return {...project,items:patch.items.map(item=>{
  // Version 2 readers before the unified desk expect a second pair.
  const m={...item,cx:item.x,cy:item.y};
  mediaClocks.get(item)?.snapshot(m);
  if(m.type==='rack')return encodeRecord(m);
  if(m.type!=='drums')return m;
  return {...m,music:{...m.music,loops:m.music.loops.map(encodeClip)}};
 })};
}
