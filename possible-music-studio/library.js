'use strict';
function canKeep(){
 if(sessionStore.user())return true;
 dialog(tr('signIn'),'<p>'+tr('guestFilesTip')+'</p><button class="primary" data-files="login">'+tr('signIn')+'</button>');return false;
}
function downloadPM(title,documentData){
 if(!canKeep())return;
 if(documentData.studio?.clip.kind==='drums')notice(tr('iosProjection'),6500);
 const url=URL.createObjectURL(new Blob([JSON.stringify(documentData,null,2)],{type:'application/json'}));
 const a=document.createElement('a');a.href=url;
 a.download=title.replace(/[^\p{L}\p{N} _.-]/gu,'_').slice(0,80)+'.json';
 document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
// Allow local rescue of a project beyond the 20 MB cloud quota, including Base64 expansion.
// The running tab owns the stamp. Never look up the latest release during a save.
function buildLabel(info,full=false){
 if(!info||typeof info.version!=='string')return tr('unknownVersion');
 const sha=typeof info.commit==='string'?info.commit.slice(0,full?40:8):'';
 return ['Studio '+info.version.slice(0,32),Number.isSafeInteger(info.build)?tr('buildNumber',info.build):tr('devBuild'),
  sha,Number.isSafeInteger(info.schema)?tr('dataSchema',info.schema):''].filter(Boolean).join(' · ');
}
const maxProjectBytes=32*1024*1024;
let guestProjectName='';
function downloadSession(name,file){
 const a=document.createElement('a');a.href=URL.createObjectURL(file);
 a.download=name.replace(/[^\p{L}\p{N} _.-]/gu,'_').slice(0,80)+'.pms';
 document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
// Recovery must not depend on the parser, encoder or the active desk.
function recoveryEntry(container,{title,patch,file}){
 const row=document.createElement('div');row.className='recoveryInfo';
 const info=document.createElement('p');
 info.textContent=title+' · '+tr('savedWith',buildLabel(patch?.savedWith))+'\n'+tr('recoveryReason')+'\n'+buildLabel(studioBuild);
 const button=document.createElement('button');button.className='secondary';
 button.textContent=tr('downloadOriginal');
 button.onclick=()=>downloadSession(title,file||new Blob([JSON.stringify({format:'pm-studio',version:2,name:title,patch})]));
 row.append(info,button);container.append(row);
}
async function exportProject(name=sessionStore.current()?.title||guestProjectName||'Session'){
 try{
  const doc={format:'pm-studio',version:2,name,patch:{...encodeRecord(state),savedWith:studioBuild}};
  importDocument(doc);
  const bytes=new Blob([JSON.stringify(doc)]);
  if(bytes.size>maxProjectBytes)throw Error('size');
  const file=typeof CompressionStream==='function'?await new Response(bytes.stream().pipeThrough(new CompressionStream('gzip'))).blob():bytes;
  downloadSession(name,file);
  studioMetrics.milestone('file_requested');notice(tr("checkFile"),5000);
  return true;
 }catch{studioMetrics.problem('export');notice(tr('badFile'));return false}
}
async function readProjectText(file){
 if(file.size>maxProjectBytes+65536)throw Error('size');
 const signature=new Uint8Array(await file.slice(0,2).arrayBuffer());
 if(signature[0]!==31||signature[1]!==139)return file.text();
 const reader=file.stream().pipeThrough(new DecompressionStream('gzip')).getReader();
 const chunks=[];let total=0;
 for(;;){
  const {done,value}=await reader.read();if(done)break;
  total+=value.length;if(total>maxProjectBytes){await reader.cancel();throw Error('size')}
  chunks.push(value);
 }
 return new Blob(chunks).text();
}
// Single playable in the 2025 PMSessionDTO envelope. Studio-only details
// (locks, subdivision, drum mix) live in a versioned extension.
function clipDocument(clip,name){
 const c=structuredClone(clip);c.name=name;
 const note=n=>n.length===1&&n.velocity===100&&!n.isPause?n.value:
  {value:n.value,length:n.length,velocity:n.velocity,isPause:n.isPause};
 const player={colorIndex:0,sampler:{instrument:{id:c.kind==='seq'?0:128},soundbank:0}};
 if(c.kind==='seq'){
  player.sequence={notes:c.notes.map(note)};
  if(c.recipe)player.recipe=musicTypes.get('generator').toPM(c.recipe);
 }else player.sequence=musicTypes.get('drums').toPM(c);
 const type=c.kind==='seq'?'player':'drum';
 return {name,createdAt:Date.now()/1000-978307200,players:[{type,[type]:player}],
  studio:{format:'pm-clip',version:c.kind==='drums'?2:1,clip:encodeClip(c)}};
}
function importDocument(doc){
 if(!doc||typeof doc!=='object')throw Error('file');
 const title=typeof doc.name==='string'&&doc.name.trim().slice(0,80)||tr('untitled');
 if(doc.format==='pm-studio'){
  if(![1,2].includes(doc.version)||doc.patch.clip)throw Error('version');
  const patch=readPatch(doc.patch);
  if(definitions(patch.items).length>300||patch.links.length>1200)throw Error('size');
  return {title,patch};
 }
 if(doc.studio){
  const c=doc.studio.clip;
  if(doc.studio.format!=='pm-clip'||![1,2].includes(doc.studio.version)||!['seq','drums'].includes(c?.kind))throw Error('version');
  return {title,clip:readClip({...c,name:title},c.kind)};
 }
 if(!Array.isArray(doc.players)||doc.players.length!==1)throw Error('player');
 const t=doc.players[0];
 if(t.type==='drum')return {title,clip:musicTypes.get('drums').fromPM(t.drum,title)};
 const raw=t.player?.sequence?.notes;
 if(t.type!=='player'||!Array.isArray(raw))throw Error('notes');
 const notes=raw.map(x=>{
  if(x?.chord)throw Error('chord');
  return typeof x==='number'?noteAt(x):{...noteAt(x.value),...x,value:x.value};
 });
 const c={kind:'seq',notes,division:8,name:title};
 if(t.player.recipe)c.recipe=musicTypes.get('generator').fromPM(t.player.recipe);
 return {title,clip:readClip(c,'seq')};
}
function askTitle(title,name,callback){
 const form=musicForm(title,`<label class="pmWide">${tr('sequence')}<input type="text" name="name" maxlength="80" required value="${escapeName(name)}"></label>`,f=>{
  const value=f.get('name').trim();if(!value)return false;
  callback(value);return false;
 });
 form.elements.namedItem('name').select();
}
function saveClipDialog(m,row,index=m.music.selected){
 if(!canKeep())return;
 const original=m.music.loops[index],snapshot=structuredClone(original);
 if(row)snapshot.rows=[{...structuredClone(row),channel:1}];
 askTitle(tr('saveClip'),row?channelName(row):loopName(original,index),title=>{
  if(!row)original.name=title;snapshot.name=title;
  sessionStore.addRecord(title,sessionStore.storedClip(snapshot));save();redrawMusic(m);
  modal.close();notice(tr('savedClip',title));
 });
}
function applyClip(c,m){
 if(m){
  if(c.kind!==m.type)return notice(tr('wrongSignal'));
  appendClip(m,c);return;
 }
 const lanes=c.kind==='drums'?Math.max(...c.rows.map(r=>r.channel)):undefined;
 const cost=deskCost(pricing.getPrice(c.kind,{lanes}));
 if(state.cash<cost)return;
 dialog(escapeName(c.name),'<p>'+(studioAccess.enabled()?types[c.kind].label:tr('clipPrice',types[c.kind].label,formatCredits(cost)))+'</p><div class="actions"><button class="secondary" data-close>'+tr('cancel')+'</button><button class="primary" id="addClip">'+tr('add')+'</button></div>');
 $('#addClip').onclick=()=>{
  const n=1+Math.max(0,...definitions(state.items).filter(m=>m.type===c.kind).map(m=>m.n));
  const module=make(state.next++,c.kind,n,0,0,0,0);
  module.music=newBank(structuredClone(c));if(lanes)setLanes(module,lanes);module.active=false;
  state.cash-=cost;state.items.push(module);modal.close();place(module);
 };
}
function welcomeError(panel){
 const message=panel.querySelector('[role=alert]');
 message.hidden=false;message.textContent=tr('badSession');
}
function importFile(m,dropped,welcome){
 if(m&&!canKeep())return;
 const user=sessionStore.user(),original=state,input=document.createElement('input');
 input.type='file';input.accept=m?'.json,application/json':'.pms,.json,application/json';
 input.onchange=async()=>{
  const file=dropped||input.files[0];if(!file)return;
  let doc;
  try{
   const raw=await readProjectText(file);
   if(user!==sessionStore.user()||original!==state)return;
   doc=JSON.parse(raw);
   const {title,patch,clip}=importDocument(doc);
   if(welcome){
    if(!modal.open||!welcome.isConnected||user)return;
    if(!patch)throw Error('session required');
    studioMetrics.milestone('file_opened');modal.close();guestProjectName=title;sessionStore.openGuest(patch);return;
   }
   if(clip&&!user)return canKeep();
   if(patch&&m||clip&&m&&clip.kind!==m.type)throw Error('kind');
   dialog(tr('importStudioFile'),`<p>${escapeName(title)} · ${patch?patch.items.length+' '+tr('unitCount')+' · '+patch.bpm+' BPM'+(!user?'<br>'+tr('guestReplace'):''):types[clip.kind].label+' · '+countClip(clip)+' '+tr('steps')}</p>
    <div class="actions"><button class="secondary" data-close>${tr('cancel')}</button><button id="acceptPM" class="primary">${tr('importCopy')}</button></div>`);
   $('#acceptPM').onclick=()=>{
    if(user!==sessionStore.user()||state!==original)return;
    modal.close();
    if(patch)studioMetrics.milestone('file_opened');
    if(!user){guestProjectName=title;sessionStore.openGuest(patch);return}
    sessionStore.addRecord(title,patch||sessionStore.storedClip(clip));
    if(clip){if(m)applyClip(clip,m);else phraseLibrary()}
   };
  }catch{
   if(user!==sessionStore.user()||original!==state||welcome&&!welcome.isConnected)return;
   studioMetrics.problem('import');
   if(!m&&(doc?.format==='pm-studio'||/\.pms$/i.test(file.name))){
    if(!welcome)dialog(tr('recoveryTitle'),'<div id="fileRecovery" role="alert"></div>');
    const target=welcome?.querySelector('[role=alert]')||$('#fileRecovery');
    target.hidden=false;target.replaceChildren();
    recoveryEntry(target,{title:file.name.replace(/\.pms$/i,''),patch:doc?.patch,file});
    return;
   }
   if(welcome)return welcomeError(welcome);
   dialog(tr('importStudioFile'),'<p>'+tr('badFile')+'</p>');
  }
 };
 if(dropped)input.onchange();else input.click();
}
function phraseLibrary(m){
 if(!canKeep())return;
 const rows=sessionStore.clips().filter(r=>!m||r.patch.clip.kind===m.type).sort((a,b)=>b.stamp-a.stamp);
 dialog(tr('phrases'),`<section id="clipList"><div class="pmOps">
  <button class="secondary" data-file="import">${tr('importFile')}</button>
  ${m?'<button class="secondary" data-file="current">'+tr('exportLoop')+'</button>':'<button class="secondary" data-session="list">'+tr('sessions')+'</button>'}
  </div><p>${tr(m?'clipHint':'clipTip')}</p>
  ${rows.map((r,i)=>`<div class="pmRecord" data-rec="${i}"><button data-file="use"><strong>${escapeName(r.title)}</strong><small>${types[r.patch.clip.kind].label} · ${countClip(r.patch.clip)} × 1/${r.patch.clip.division}</small></button>
   ${['rename','download','erase'].map((a,j)=>`<button class="square" title="${tr(['rename','exportLoop','removeClip'][j])}" aria-label="${tr(['rename','exportLoop','removeClip'][j])}" data-file="${a}">${icon(['Pencil','Download','Trash2'][j])}</button>`).join('')}</div>`).join('')||'<p>'+tr('nothing')+'</p>'}</section>`);
 $('#clipList').onclick=e=>{
  const b=e.target.closest('[data-file]');if(!b)return;
  const cmd=b.dataset.file,r=rows[+b.closest('[data-rec]')?.dataset.rec];
  if(cmd==='current')downloadPM(loopText(m),clipDocument(bankLoop(m),loopText(m)));
  else if(cmd==='import')importFile(m);
  else if(cmd==='use')applyClip(r.patch.clip,m);
  else if(cmd==='download')downloadPM(r.title,clipDocument(r.patch.clip,r.title));
  else if(cmd==='rename')askTitle(tr('rename'),r.title,title=>{sessionStore.editClip(r,title);phraseLibrary(m)});
  else if(cmd==='erase'&&confirm(tr('confirmRemove',r.title))){sessionStore.editClip(r,null);phraseLibrary(m)}
 };
}
function demoPatch(){
 const items=[make(1,'generator',1,0,0,0,0),make(2,'seq',1,425,0,415,0),
  make(3,'osc',1,910,0,890,0,{freq:220,shape:'triangle',level:48}),
  make(4,'drums',1,100,455,0,620),make(5,'out',1,1270,440,1160,530),
  make(11,'drumKit',1,875,330,545,660)];
 const seq=bankLoop(items[1]);
 seq.notes=[48,55,60,63,58,55,53,51].map((v,i)=>noteAt(v,i===4));
 items[0].music.output=seq.notes.map(({value,isPause,length,velocity})=>({value,isPause,length,velocity}));
 seq.name='Orbit';seq.recipe=structuredClone(items[0].music.recipe);
 bankLoop(items[3]).name='Pulse';
 const project={next:12,cash:99999-items.reduce((s,m)=>s+price(m),0),bpm:108,items,
  links:[[1,2,'phrases'],[2,3,'notes'],[3,5,'in'],[11,5,'in']].map(([from,to,port],i)=>{
   const link={from,to,port,id:6+i};return link;
  })};
 addStandardParts(project,items[3],items[5]);
 const env=make(project.next++,'envelope',1,1260,690,0,0);
 project.items.push(env);project.links.push({id:project.next++,from:4,to:env.id,source:'trig0',port:'fire'});
 const filter=make(project.next++,'filter',1,1280,0,1160,0,{cutoff:230,res:4});
 project.items.push(filter);
 const voice=project.links.find(l=>l.from===3);
 voice.to=filter.id;
 project.links.push({id:project.next++,from:filter.id,to:5,port:'in'},
  {id:project.next++,from:env.id,to:filter.id,port:'cutoff',depth:28});
 project.cash=99999-project.items.reduce((s,m)=>s+price(m),0);
 return project;
}
function demoDialog(){
 const member=sessionStore.user();
 dialog(tr('musicDemo'),'<p>'+tr('demoTip')+'</p><p>'+tr(member?'newSession':'guestDemo')+'</p><div class="actions"><button data-close class="secondary">'+tr('cancel')+'</button><button class="primary" id="startDemo">'+tr('runClock')+'</button></div>');
 $('#startDemo').onclick=()=>{
  modal.close();const patch=demoPatch();
  if(member)sessionStore.addRecord(tr('musicDemo'),patch);
  else{
   guestProjectName=tr("musicDemo");
   if(sound.graph)sound.stop();
   sound.state=state=patch;sound.offset=0;sound.score={running:false,beat:0};sound.suspended=false;sound.frozen.clear();
   setTab('desk');deskHistory.reset();balance();transportView();audioLabel();
  }
  toggleAudio();
 };
}
function initMusicTools(){
 if(!location.pathname.endsWith('/generated/preview.html')){
  document.addEventListener('dragover',e=>{if(e.dataTransfer.types.includes('Files'))e.preventDefault()});
  document.addEventListener('drop',e=>{
   const f=e.dataTransfer.files[0];if(!f)return;
   e.preventDefault();if(!modal.open)importFile(null,f);
  });
 }
 initStepControls();
 symbols.Upload='<path d="M12 16V4m-5 5 5-5 5 5M4 16v5h16v-5"/>';
 symbols.Download='<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>';
 initDrumGestures();rack.addEventListener('click',musicClick);
 document.addEventListener('click',e=>{
  const cmd=e.target.closest('[data-files]')?.dataset.files;
  if(cmd==='demo')demoDialog();
  if(cmd==='library')phraseLibrary();
  if(cmd==='import')importFile();
  if(cmd==='session')exportProject();
  if(cmd==='login')$('#account').click();
 });
}

// Shared patch builder for the Workshop and new sessions.
function rehearsal(bpm=104){
 const project={items:[],links:[],next:1,bpm,cash:0};
 function add(type,x=0,y=0,params={},count=2){
  const n=1+project.items.filter(m=>m.type===type).length;
  const m=factory.purchase(project.next++,type,n,count);
  Object.assign(m,{x,y});Object.assign(m.p,params);
  project.items.push(m);
  return m;
 }
 function wire(a,b,port='in',source='send',depth){
  const l={id:project.next++,from:a.id,to:b.id,port,source};
  if(depth!=null)l.depth=depth;
  project.links.push(l);
  return b;
 }
 function melody(m,values=[60,67,63,70,65,63,58,55]){
  bankLoop(m).notes=values.map(n=>noteAt(Math.abs(n),n<0));
  return m;
 }
 function output(m,x=0,y=0){return wire(m,project.items.find(item=>item.type==='out')||add('out',x,y))}
 return {project,add,wire,melody,output};
}

function starterPatch(kind){
 const {project,add,wire,output}=rehearsal(kind==='band'?100:120);
 function phrase(y,program,min,max,division,level,name){
  const g=add('generator',0,y),seq=wire(g,add('seq',456,y),'phrases');
  const voice=wire(seq,add('soundModule',936,y,{level}),'notes');
  voice.music.program=program;
  if(name)voice.alias=name;
  const device=g.music,clip=bankLoop(seq);
  Object.assign(device.recipe,{min,max,density:100});
  delete device.presetName;
  clip.division=division;
  clip.notes=generateOutput(device).map(n=>({...n,locked:false}));
  clip.recipe=structuredClone(device.recipe);
  return voice;
 }
 if(kind==='empty')add('out');
 else if(kind==='piano')output(phrase(0,0,48,72,8,70),1380,80);
 else if(kind==='synth'){
  const live=add('generatorLive',0,186),mix=add('mix',840,258,{},3);
  for(const [i,shape] of ['sawtooth','triangle','square'].entries()){
   const osc=add('osc',460,260*i,{shape,freq:[220,221,110][i],level:[52,48,26][i]});
   wire(live,osc,'notes');
   wire(osc,mix,channels[i]);
  }
  const low=wire(mix,add('filter',1130,255,{cutoff:1150,res:4}));
  const tape=wire(low,add('tape',1500,270,{wear:23}));
  wire(tape,add('scope',1840,60));output(tape,1840,390);
 }else if(kind==='band'){
  const mix=add('mix',1390,655,{},4);
  const gap=415;
  wire(phrase(0,73,60,79,8,46,'Lead'),mix,'a');
  wire(phrase(gap,24,48,60,8,51,'Rhythm'),mix,'b');
  wire(phrase(2*gap,48,36,55,4,43,'Strings'),mix,'c');
  const drum=add('drums',0,3*gap),kit=wireRows(project,drum,add('drumKit',936,3*gap));
  wire(kit,mix,'d');output(mix,1700,690);
 }else throw Error('Unknown template');
 project.cash=99999;
 return readPatch(project);
}
