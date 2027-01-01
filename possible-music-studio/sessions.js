'use strict';
function studioProfile(user){
 const data=user.user_metadata||{};
 const clean=(v,max)=>typeof v==='string'?v.trim().slice(0,max):'';
 return {name:clean(data.studio_name,60),username:clean(data.username,32)||'musician-'+user.id.replaceAll('-','').slice(0,23)};
}
const sessionStore=(()=>{
 const prefix='possibleMusicStudio.library.v1.';
 const uid=()=>crypto.randomUUID?.()||'10000000-1000-4000-8000-100000000000'.replace(/[018]/g,c=>
   (+c^crypto.getRandomValues(new Uint8Array(1))[0]&(15>>+c/4)).toString(16));
 const isSong=r=>!r.deleted&&!r.patch.clip&&!r.patch.preset&&!r.patch.settings;
 const current=()=>book.rows.find(row=>row.id===book.current&&isSong(row));
 const available=()=>book.rows.filter(isSong);
 const clips=()=>book.rows.filter(r=>!r.deleted&&r.patch.clip);
 // Same private owner/revision rules, distinct record type. The sentinel also
 // makes legacy clients reject a clip instead of saving it as an empty desk.
 const presets=()=>book.rows.filter(r=>!r.deleted&&r.patch.preset);
 function storedPreset(recipe){
  return {format:'pm-recipe',version:1,items:[{type:'pm-recipe'}],links:[],cash:0,next:1,preset:readRecipe(recipe)};
 }
 const settings=()=>book.rows.filter(r=>!r.deleted&&r.patch.settings);
 function storedSettings(data){
  if(typeof data?.model!=='string')throw Error('settings');
  return {format:'pm-settings',version:1,items:[{type:'pm-settings'}],links:[],cash:0,next:1,settings:structuredClone(data)};
 }
 function decodeRow(raw){
  if(raw?.format==='pm-settings'&&raw.version===1)return storedSettings(raw.settings);
  if(raw?.format==='pm-recipe'){
   if(raw.version!==1)throw Error('version');
   return storedPreset(raw.preset);
  }
  if(raw?.format!=='pm-clip')return readPatch(raw);
  if(![1,2].includes(raw.version)||!['seq','drums'].includes(raw.clip?.kind))throw Error('version');
  return storedClip(readClip(raw.clip,raw.clip.kind));
 }
 function storedClip(clip){
  return {format:'pm-clip',version:clip.kind==='drums'?2:1,items:[{type:'pm-clip'}],links:[],cash:0,next:1,clip:structuredClone(clip)};
 }
 function addRecord(title,patch){
  if(!book.user)return;
  const row=rowFor(title,patch);book.rows.push(row);changed(row);
  if(!patch.clip&&!patch.preset&&!patch.settings)activate(row);
  return row;
 }
 function editClip(row,title){
  if(!clips().includes(row))return;
  if(title){row.title=title;row.patch.clip.name=title}else row.deleted=true;
  changed(row);
 }
 function rowFor(title,patch,dirty=true){
  if(dirty&&isSong({patch}))patch.savedWith=studioBuild;
  return {id:uid(),title,patch,revision:0,stamp:Date.now(),dirty,change:uid()};
 }
 // Clean rows are a disposable read cache. Each unsent edit has its own key.
 // A tab may retire only the exact change it superseded or acknowledged.
 const draftKeys=new WeakMap();
 const draftPrefix=b=>b.storage+'.draft.';
 const draftKey=(b,row)=>draftPrefix(b)+row.change;
 function retireDraft(row){
  const key=draftKeys.get(row);
  if(key)try{localStorage.removeItem(key);draftKeys.delete(row)}catch{}
 }
 function readBook(user){
  // A visitor has a live workbench only. Never read old anonymous libraries.
  if(!user)return {user:null,rows:[],phase:'guest',persisted:true};
  const storage=prefix+studioCloud.url+':'+user.id;
  let saved=null;
  try{saved=JSON.parse(localStorage.getItem(storage))}catch{}
  const rows=[],recovery=[];
  function decode(entry,source){
   try{return {...entry,patch:decodeRow(entry.patch)}}
   catch{
    recovery.push({source,entry});
    return null;
   }
  }
  for(const entry of saved?.rows||[]){
   try{
    if(!/^[a-f0-9-]{36}$/.test(entry.id)||typeof entry.title!=='string'||!Number.isSafeInteger(entry.revision)||!Number.isFinite(entry.stamp))continue;
    const row=decode(entry,'cache');if(row)rows.push(row);
   }catch{notice(tr('badSave'))}
  }
  const scope=draftPrefix({storage}),drafts=[];
  try{
   for(let i=0;i<localStorage.length;i++){
    const key=localStorage.key(i);if(!key?.startsWith(scope))continue;
    try{
     const r=JSON.parse(localStorage.getItem(key));
     if(!r?.dirty||key!==scope+r.change||![r.id,r.change].every(id=>/^[a-f0-9-]{36}$/.test(id))||
      typeof r.title!=='string'||!Number.isSafeInteger(r.revision)||!Number.isFinite(r.stamp))continue;
     const draft=decode(r,'draft');if(!draft)continue;
     draftKeys.set(draft,key);drafts.push(draft);
    }catch{notice(tr('badSave'))}
   }
  }catch{}
  for(const draft of drafts.sort((a,b)=>b.stamp-a.stamp||a.change.localeCompare(b.change))){
   const index=rows.findIndex(r=>r.id===draft.id);
   if(index<0){rows.push(draft);continue}
   const previous=rows[index];
   if(!previous.dirty||previous.change===draft.change){rows[index]=draft;continue}
   // Stable ID even if two windows recover the same pair while offline.
   const copy=draft.deleted?previous:draft;
   if(draft.deleted)rows[index]=draft;
   delete copy.mediaKeys;delete copy.byte_size;delete copy.quota;
   copy.id=copy.change;copy.revision=0;copy.title=copy.title.slice(0,60)+' · '+tr('copyName');
   rows.push(copy);
  }
  if(!rows.some(isSong))rows.push(rowFor(tr('untitled'),initial(),false));
  const selected=rows.find(r=>r.id===saved?.current&&isSong(r))||rows.find(isSong);
  return {user,storage,rows,recovery,current:selected.id,phase:'pending',persisted:true};
 }
 let book=readBook(null),client=null,timer,deadline=0;
 // Only call changes local when every outstanding edit is recoverable.
 function atRisk(){
  const dirty=book.rows.filter(r=>r.dirty);if(!dirty.length)return [];
  try{
   return dirty.filter(row=>localStorage.getItem(draftKey(book,row))===null);
  }catch{return dirty}
 }
 function statusKey(){
  if(!book.user)return 'visitorOnly';
  if(book.rows.some(r=>r.dirty&&r.quota))return book.persisted?'quotaFull':'quotaRisk';
  if(book.rows.some(r=>r.dirty))return !book.persisted?'memoryOnly':book.phase==='saving'?'saving':'localPending';
  if(pendingRemote())return 'cloudChange';
  if(book.phase==='reloadCloud')return 'cloudRetry';
  if(book.phase==='saving')return 'saving';
  if(!current()?.revision)return 'newUnsaved';
  return book.phase==='offlinePending'?'lastSync':'synced';
 }
 function paintHeader(){
  const row=current();
  const btn=$('#library'),account=$('#account');
  btn.title=book.user?tr('sessions')+' · '+row.title:tr('localFiles');
  btn.setAttribute('aria-label',btn.title);
  btn.querySelector('span').textContent=book.user?row.title:guestProjectName||tr('untitled');
  const phase=statusKey();
  btn.dataset.phase=phase;
  let status=btn.querySelector('small');
  if(!status){status=document.createElement('small');btn.append(status)}
  status.textContent=tr(phase);
  btn.title+=' · '+status.textContent;btn.setAttribute('aria-label',btn.title);
  const profile=book.user&&studioProfile(book.user);
  const label=profile?profile.name||profile.username:tr('signIn');
  account.title=profile?tr('myAccount')+' · '+label:label;
  account.setAttribute('aria-label',account.title);
  account.innerHTML=icon('CircleUserRound')+'<span>'+escapeName(label)+'</span>';
  const badge=$('#syncState');
  if(badge)badge.textContent=tr(phase);
  if($('#cloudTotal')){
   const used=book.used;
   $('#cloudTotal').textContent=used==null?tr('cloudUnknown'):tr('cloudUsage',cloudMedia.format(used),cloudMedia.format(cloudMedia.limit-used));
   const bar=$('#cloudUsage');bar.hidden=used==null;if(!bar.hidden)bar.value=used;
   for(const el of all('[data-cloud-size]')){
    const r=book.rows.find(r=>r.id===el.dataset.cloudSize);if(!r)continue;
    const pending=r.dirty||!r.revision;
    el.textContent=(r.byte_size!=null?cloudMedia.format(r.byte_size):'')+
     (pending?(r.byte_size!=null?' · ':'')+tr('draftSize',cloudMedia.format(cloudMedia.estimate(r))):'');
    el.classList.toggle('overLimit',!!r.quota);
   }
  }
  for(const control of all('#cloudReview button'))control.disabled=!!book.running||book.phase==='saving';
 }
 function savePreferences(){
  if(!book.user)return;
  try{
   localStorage.setItem(book.storage+'.preferences',JSON.stringify({lang,theme:document.documentElement.dataset.theme}));
  }catch{notice(tr('nostore'))}
 }
 function restorePreferences(){
  let prefs;
  if(book.user){
   try{prefs=JSON.parse(localStorage.getItem(book.storage+'.preferences'))}catch{}
  }
  const system=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';
  document.documentElement.dataset.theme=['dark','light'].includes(prefs?.theme)?prefs.theme:system;updateThemeColor();
  setLocale(Object.hasOwn(languages,prefs?.lang)?prefs.lang:prefs?.lang?'en':'it');
 }
 function persist(){
  if(!book.user)return paintHeader();
  const {current,rows,storage}=book;
  const encode=row=>({...row,patch:encodeRecord(row.patch)});
  let protectedEdits=true;
  for(const row of rows){
   if(!row.dirty){retireDraft(row);continue}
   const key=draftKey(book,row);
   try{
    localStorage.setItem(key,JSON.stringify(encode(row)));
    if(draftKeys.get(row)!==key)retireDraft(row);
    draftKeys.set(row,key);
   }catch{protectedEdits=false}
  }
  // Without a durable replacement keep even the old cache (legacy edits).
  if(protectedEdits)try{
   // Keep the active desk and small records offline. Other audio is cached separately.
   const clean=rows.filter(r=>!r.dirty&&(r.id===current||!r.mediaKeys?.length));
   localStorage.setItem(storage,JSON.stringify({current,rows:clean.map(encode).concat(
    book.recovery.filter(r=>r.source==='cache').map(r=>r.entry))}));
  }catch{if(book.persisted)notice(tr('nostore'))}
  if(!protectedEdits&&book.persisted)notice(tr('memoryOnly'));
  book.persisted=protectedEdits;
  paintHeader();
 }
 function schedule(){
  if(!book.user)return;
  book.phase='pending';clearTimeout(timer);
  if(!deadline)deadline=Date.now()+5000;
  timer=setTimeout(sync,Math.max(0,Math.min(1800,deadline-Date.now())));
 }
 function changed(row){
  if(isSong(row))row.patch.savedWith=studioBuild;
  delete row.quota;row.stamp=Date.now();row.change=uid();row.dirty=true;schedule();persist();
 }
 function saveCurrent(){
  if(!book.user)return;
  const row=current();if(!row)return;
  row.patch=state;changed(row);
 }
 function activate(row,guest,start=true){
  for(const m of definitions(state.items))mediaClocks.get(m)?.finish();
  endKeyboardAudio();computerKeys=null;
  if(sound.graph){sound.stop();audioLabel()}
  drag=null;pointers.clear();cancelCatalogDrag();
  macroDraft=null;editors.length=0;selection.clear();selecting=false;
  if(row)book.current=row.id;
  state=row?row.patch:guest||initial();sound.state=state;sound.offset=0;sound.score={running:false,beat:0};sound.suspended=false;transportView();
  sound.frozen.clear();balance();setTab('desk');deskHistory.reset();
  sound.preview();persist();if(start)powerOnOpen();
 }
 function switchUser(user,db){
  if(book.user?.id===user?.id){
   if(user){book.user=user;paintHeader()}
   return;
  }
  clearTimeout(timer);
  if(modal.open)modal.close();
  if(book.user&&!book.rows.some(r=>r.dirty)&&!book.recovery.some(r=>r.source==='cache'&&r.entry.dirty)){
   try{localStorage.removeItem(book.storage)}catch{}
  }
  guestProjectName='';settingsClipboard=null;clipClipboard=null;client=db;book=readBook(user);
  restorePreferences();
  activate(current(),null,false);
  if(user){workshopCopy();sync().then(powerOnOpen)}
 }
 const stamp=v=>new Date(v).toLocaleString(lang,{dateStyle:'medium',timeStyle:'short'});
 function action(id,cmd,ic,label){
  return '<button class="square" title="'+tr(label)+'" aria-label="'+tr(label)+'" data-session="'+cmd+'" data-row="'+id+'">'+icon(ic)+'</button>';
 }
 function sessionActions(){
  return '<div class="sessionActions"><button class="primary" data-session="new">'+icon('Plus')+tr('newTemplate')+'</button><button class="secondary" data-session="save">'+tr('saveDesk')+'</button><button class="secondary" data-session="as">'+tr('saveDeskAs')+'</button></div><div class="sessionFooter"><button data-files="demo">'+icon('Music')+tr('musicDemo')+'</button><button data-files="library">'+icon('ListMusic')+tr('phrases')+'</button></div>';
 }
 // A suspended graph retains phase, transport and live processors. Never
 // dispose it as a side effect of refreshing the list.
 function pendingRemote(){
  const p=book.remote;
  return p&&p.row===current()&&!p.row.dirty&&p.change===p.row.change?p:null;
 }
 function reviewRemote(){
  const pending=pendingRemote();if(!pending)return '';
  if(sound.powered||inside()||drag)return '<p>'+tr('powerBeforeReview')+'</p>';
  return '<section id="cloudReview"><p>'+tr(pending.incoming?'cloudNewVersion':'cloudWasDeleted')+'</p>'+
   '<button class="option" data-session="copyLocal">'+tr('keepLocalCopy')+'</button>'+
   '<button class="option" data-session="acceptRemote">'+tr(pending.incoming?'openCloudVersion':'acceptDeletion')+'</button></section>';
 }
 function resolveRemote(keep){
  const pending=pendingRemote();
  if(!pending||sound.powered||inside()||drag||book.running)return;
  const {row,incoming}=pending;
  const next=keep?rowFor(row.title.slice(0,60)+' · '+tr('copyName'),structuredClone(row.patch)):incoming;
  book.remote=null;
  book.rows=book.rows.filter(r=>r!==row);
  if(incoming)book.rows.push(incoming);
  if(keep)book.rows.push(next);
  if(!available().length)book.rows.push(rowFor(tr('untitled'),initial(),false));
  book.phase='synced';modal.close();
  activate(next||available()[0]);
  if(keep)schedule();
  paintHeader();
 }
 function renderRecovery(target){
  for(const item of book.recovery){
   recoveryEntry(target,item.entry);
   item.shown=true;
  }
 }
 function alertRecovery(b){
  if(book!==b||!b.recovery.some(r=>!r.shown))return;
  if(modal.open){
   if(!b.waiting){
    b.waiting=true;
    modal.addEventListener('close',()=>{b.waiting=false;alertRecovery(b)},{once:true});
   }
   return;
  }
  dialog(tr('recoveryTitle'),'<section role="alert" id="recovery"></section>');
  renderRecovery($('#recovery'));
 }
 function library(){
  if(!book.user)return dialog(tr('sessions'),'<p class="guestTip">'+tr('guestCopyTip')+'</p>'+sessionActions()+'<button class="option" data-files="import">'+tr('openLocal')+'</button><button class="option" data-files="session">'+tr('saveLocal')+'</button><hr><button class="option" data-files="login">'+tr('signIn')+'</button>');
  const rows=available().sort((a,b)=>b.stamp-a.stamp);
  dialog(tr('sessions'),'<section id="sessionPanel"><div class="cloudSpace"><strong id="cloudTotal"></strong><progress hidden id="cloudUsage" aria-labelledby="cloudTotal" max="'+cloudMedia.limit+'"></progress><span id="syncState" role="status"></span></div>'+reviewRemote()+sessionActions()+'<section id="recovery" role="alert"></section><div class="sessionList">'+
   rows.map(r=>'<div class="sessionLine" data-active="'+(r.id===book.current)+'">'+
    '<button class="openSession" data-session="open" data-row="'+r.id+'"><strong>'+escapeName(r.title)+'</strong><small>'+stamp(r.stamp)+'</small><small>'+escapeName(buildLabel(r.patch.savedWith))+'</small><small data-cloud-size="'+r.id+'"></small></button>'+
    action(r.id,'rename','Pencil','rename')+action(r.id,'copy','Copy','duplicate')+
    action(r.id,'delete','Trash2','removeSession')+'</div>').join('')+'</div>'+
    '<div class="sessionFooter"><button data-files="import">'+tr('importStudioFile')+'</button><button data-files="session">'+tr('saveLocal')+'</button><button data-session="sync">'+icon('RefreshCw')+tr('syncNow')+'</button></div></section>');
  renderRecovery($('#recovery'));
  paintHeader();
 }
 function editSession(cmd,row){
  const renaming=cmd==='rename';
  const label=tr(renaming?'rename':'duplicate');
  dialog(label,'<form id="sessionEdit"><label for="sessionName">'+tr('sessionName')+'</label>'+
   '<input id="sessionName" maxlength="80" required type="text" autocomplete="off">'+
   '<div class="actions"><button type="button" class="secondary" data-session="list">'+tr('cancel')+'</button>'+
   '<button class="primary">'+tr('apply')+'</button></div></form>');
  const input=$('#sessionName');
  input.value=renaming?row.title:(row.title.slice(0,66)+' · '+tr('copyName')).slice(0,80);
  input.select();
  $('#sessionEdit').onsubmit=e=>{
   e.preventDefault();
   const title=input.value.trim();if(!title){input.focus();return}
   if(renaming){row.title=title;changed(row);library();return}
   const r=rowFor(title,structuredClone(row.patch));
   book.rows.push(r);modal.close();schedule();activate(r);
  };
 }
 function remove(row){
  dialog(tr('removeSession'),'<p>'+tr('confirmRemove',escapeName(row.title))+'</p><div class="actions">'+
   '<button class="secondary" data-session="list">'+tr('cancel')+'</button><button class="primary" id="removeSession">'+tr('removeSession')+'</button></div>');
  $('#removeSession').onclick=()=>{
   row.deleted=true;row.dirty=true;row.change=uid();schedule();
   if(!current()){
    if(!available().length)book.rows.push(rowFor(tr('untitled'),initial(),false));
    activate(available()[0]);
   }
   persist();library();
  };
 }
 modal.addEventListener('click',e=>{
  const b=e.target.closest('[data-session]');if(!b)return;
  if(b.dataset.session==='new')return newDesk();
  if(b.dataset.session==='save')return saveDesk();
  if(b.dataset.session==='as')return saveAs();
  if(!book.user)return;
  const cmd=b.dataset.session,r=available().find(row=>row.id===b.dataset.row);
  if(cmd==='open'&&r){modal.close();if(r!==current())activate(r)}
  else if(cmd==='acceptRemote'||cmd==='copyLocal')resolveRemote(cmd==='copyLocal');
  else if(cmd==='list')library();
  else if(cmd==='sync')sync();
  else if(cmd==='delete'&&r)remove(r);
  else if(r)editSession(cmd,r);
 });
 function starterCards(welcome=false){
  const cards=[['empty','Volume2'],['piano','KeyboardMusic'],['synth','AudioWaveform'],['band','Drum']];
  return '<div class="starterGrid">'+cards.map(([id,ic],i)=>{
   const key=id[0].toUpperCase()+id.slice(1);
   const face='<span>'+icon(ic)+'<strong>'+tr('start'+key)+'</strong><small>'+tr(id==='empty'?'startsSilent':'hint'+key)+'</small></span>';
   if(welcome)return '<button data-start="'+id+'">'+face+'</button>';
   return '<label><input type="radio" name="starter" value="'+id+'" '+(i?'':'checked')+'>'+face+'</label>';
  }).join('')+'</div>';
 }
 // Only an explicit same-tab handoff can create a copy. Consume before activation.
 function workshopCopy(){
  if(location.hash!=='#workshop-copy')return false;
  history.replaceState(null,'',location.pathname+location.search);
  try{
   const key='pm.workshop.copy',raw=sessionStorage.getItem(key);
   sessionStorage.removeItem(key);
   const {title,patch}=importDocument(JSON.parse(raw));
   if(!patch)throw Error('session');
   studioMetrics.milestone('workshop_copy');
   if(book.user)addRecord(title,patch);
   else{guestProjectName=title;activate(null,patch)}
   return true;
  }catch{notice(tr('badFile'));return false}
 }
 function welcome(){
  if(workshopCopy())return;
  if(book.user||modal.open)return;
  if(location.hash==='#desk'||deskHistory.canUndo())return powerOnOpen();
  const seen='possibleMusicStudio.welcome.v1';
  const preview=location.hash==='#welcome';
  if(preview)history.replaceState(null,'',location.pathname+location.search);
  try{if(!preview&&localStorage.getItem(seen))return powerOnOpen()}catch{}
  dialog('<span class="brandText">Possible Music <span>Studio</span></span>','<section id="welcome"><button id="openStarter">'+icon('FolderOpen')+'<strong>'+tr('haveSession')+'</strong><span>'+tr('dropSession')+'</span></button>'+
   '<p role="alert" hidden></p><h3>'+tr('startIdea')+'</h3>'+starterCards(true)+studioMetrics.option(true)+
   '<footer><span>'+tr('guestLocal')+'</span><button data-files="login">'+tr('signIn')+'</button></footer></section>');
  const mark=$('.brand img').cloneNode();mark.width=50;
  $('#modalName').before(mark);
  studioMetrics.bind();
  const panel=$('#welcome'),drop=$('#openStarter');
  function remember(){if(!modal.open&&!book.user)powerOnOpen();try{localStorage.setItem(seen,'1')}catch{}}
  modal.addEventListener('close',remember,{once:true});
  panel.onclick=e=>{
   const start=e.target.closest('[data-start]');
   if(start){
    const patch=starterPatch(start.dataset.start);studioMetrics.template(start.dataset.start);
    modal.close();guestProjectName=start.querySelector('strong').textContent;activate(null,patch);
   }
  };
  drop.onclick=()=>importFile(null,null,panel);
  drop.ondragover=e=>{if(e.dataTransfer.types.includes('Files')){e.preventDefault();drop.classList.add('over')}};
  drop.ondragleave=e=>{if(!drop.contains(e.relatedTarget))drop.classList.remove('over')};
  drop.ondrop=e=>{
   e.preventDefault();e.stopPropagation();drop.classList.remove('over');
   if(e.dataTransfer.files.length===1)importFile(null,e.dataTransfer.files[0],panel);
   else welcomeError(panel);
  };
  drop.focus({preventScroll:true});
 }
 function chooseTemplate(downloaded=false){
  dialog(tr('newSession'),'<form id="sessionEdit">'+(downloaded===true?'<p role="status">'+tr('checkFile')+'</p>':'')+starterCards()+'<label>'+tr('sessionName')+'<input id="sessionName" type="text" maxlength="80" required></label><div class="actions"><button type="button" class="secondary" data-close>'+tr('cancel')+'</button><button class="primary">'+tr('createDesk')+'</button></div></form>');
  $('#sessionName').value=tr('untitled')+' '+(available().length+1);
  $('#sessionEdit').onsubmit=e=>{
   e.preventDefault();
   const title=$('#sessionName').value.trim();if(!title)return;
   const kind=new FormData(e.target).get('starter'),patch=starterPatch(kind);studioMetrics.template(kind);
   modal.close();
   if(book.user)addRecord(title,patch);
   else{guestProjectName=title;activate(null,patch)}
  };
 }
 async function saveDesk(next){
  const before=state,b=book,source=modal.firstElementChild;
  if(!book.user){
   if(!await exportProject())return;
  }else{
   const row=current();saveCurrent();await sync();
   if(row.dirty&&!row.quota&&b===book&&before===state)await sync();
   if(row.dirty&&b===book&&source===modal.firstElementChild&&modal.open){dialog(tr('saveDesk'),'<p>'+tr(statusKey())+'</p><button class="option" data-files="session">'+tr('saveLocal')+'</button>');return}
  }
  if(b!==book||state!==before||!modal.open||source!==modal.firstElementChild)return;
  modal.close();if(next)next(!book.user);else if(book.user)notice(tr('synced'));
 }
 function saveAs(){
  dialog(tr('saveDeskAs'),'<form id="sessionEdit"><label>'+tr('sessionName')+'<input id="sessionName" type="text" required maxlength="80"></label><div class="actions"><button type="button" class="secondary" data-close>'+tr('cancel')+'</button><button class="primary">'+tr('saveDesk')+'</button></div></form>');
  const input=$('#sessionName');input.value=((current()?.title||guestProjectName||tr('untitled')).slice(0,66)+' · '+tr('copyName')).slice(0,80);input.select();
  $('#sessionEdit').onsubmit=async e=>{
   e.preventDefault();const title=input.value.trim();if(!title)return;
   if(book.user){
    modal.close();
    // Activating the copy stops the old graph. Commit its last frames before cloning.
    for(const m of definitions(state.items))mediaClocks.get(m)?.finish();
    addRecord(title,structuredClone(state));sync();
   }
   else if(await exportProject(title)){guestProjectName=title;paintHeader();modal.close()}
  };
 }
 function newDesk(){
  if(!deskHistory.canUndo())return chooseTemplate();
  dialog(tr('saveBefore'),'<p>'+tr(book.user?'keepAuto':'guestDownload')+'</p><div class="actions"><button class="secondary" data-close>'+tr('cancel')+'</button><button id="skipSave" class="secondary">'+tr(book.user?'skipDeskSave':'skipGuest')+'</button><button id="keepDesk" class="primary">'+tr('saveDesk')+'</button></div>');
  $('#skipSave').onclick=chooseTemplate;
  $('#keepDesk').onclick=()=>saveDesk(chooseTemplate);
 }
 document.addEventListener('keydown',e=>{
  if(!(e.ctrlKey||e.metaKey)||e.altKey||e.key.toLowerCase()!=='s'||modal.open||termDialog.open)return;
  e.preventDefault();
  if(e.repeat)return;
  if(e.shiftKey)saveAs();
  else if(book.user){library();saveDesk()}
  else exportProject();
 });
 $('#library').onclick=()=>{library();if(book.user)sync()};

 // Only a successful compare-and-set advances the local revision. If another
 // device won the race, keep our edited copy under a fresh id.
 function fork(row){
  const old=row.id;
  delete row.mediaKeys;delete row.byte_size;delete row.quota;
  row.id=uid();row.revision=0;row.dirty=true;
  row.title=row.title.slice(0,60)+' · '+tr('copyName');
  if(book.current===old)book.current=row.id;
  notice(tr('conflict'),5000);
 }
 async function push(b,row){
  // A stale local tab may still be editing the last readable revision.
  if(b.recovery.some(r=>r.source==='cloud'&&r.entry.id===row.id))fork(row);
  if(!row.revision&&row.deleted){
   retireDraft(row);b.rows=b.rows.filter(r=>r!==row);return;
  }
  const owner=b.user.id,change=row.change,deleted=row.deleted,db=client;
  const table=db.from('music_sessions');
  const payload=deleted?null:{title:row.title,patch:structuredClone(encodeRecord(row.patch))};
  const media=deleted?null:await cloudMedia.pack(b.storage,row,payload.patch);
  if(book!==b||row.change!==change)return;
  const request=media?.keys.length?
   db.rpc('studio_save_media',{sid:row.id,base_revision:row.revision,song_title:payload.title,document:payload.patch,uploads:media.uploads}):
   (row.revision?(deleted?table.delete():table.update(payload)).eq('owner_id',owner).eq('id',row.id).eq('revision',row.revision):
    table.insert({owner_id:owner,id:row.id,...payload})).select('revision,updated_at,byte_size');
  const {data,error}=await request.maybeSingle();
  if(book!==b)return;
  if(error?.code==='P0020'){
   if(row.change===change){row.quota=true;notice(tr('quotaFull'),6000)}
   return;
  }
  if(error&&error.code!=='23505')throw error;
  if(deleted){retireDraft(row);cloudMedia.forget(b.storage,row.mediaKeys);b.rows=b.rows.filter(r=>r!==row);if(!data)notice(tr('staleDelete'));return}
  if(!data){
   // A second tab may have sent the same recovered snapshot already.
   const latest=await db.from('music_sessions').select('id,title,patch,revision,updated_at,byte_size')
    .eq('owner_id',owner).eq('id',row.id).maybeSingle();
   if(book!==b)return;
   if(latest.error)throw latest.error;
   const remote=latest.data;
   if(remote&&row.change===change&&remote.title===payload.title){
    const patch=await cloudMedia.hydrate(b.storage,db,remote);
    if(b!==book)return;
    let decoded;
    try{decoded=decodeRow(patch)}catch{fork(row);return}
    if(row.change===change&&JSON.stringify(encodeRecord(decoded))===JSON.stringify(encodeRecord(row.patch))){
     row.mediaKeys=cloudMedia.keys(remote.patch);row.byte_size=remote.byte_size;delete row.quota;
     row.revision=remote.revision;row.dirty=false;row.stamp=Date.parse(remote.updated_at);return;
    }
   }
   fork(row);return;
  }
  cloudMedia.forget(b.storage,row.mediaKeys?.filter(k=>!media.keys.includes(k)));
  row.mediaKeys=media.keys;row.byte_size=data.byte_size;delete row.quota;
  row.revision=data.revision;studioMetrics.milestone('cloud_write');
  if(row.change===change){row.dirty=false;row.stamp=Date.parse(data.updated_at)}
 }
 async function synchronize(b){
  b.phase='saving';paintHeader();
  // Free space before retrying pending drafts.
  for(const row of b.rows.slice().sort((x,y)=>Number(!!y.deleted)-Number(!!x.deleted))){
   if(b!==book)return;
   if(row.dirty){await push(b,row);if(b!==book)return;persist()}
  }
  // Fetch only changed snapshots, and paginate metadata independently.
  const remote=[];
  for(let offset=0;;offset+=200){
   const {data,error}=await client.from('music_sessions').select('id,revision,byte_size')
     .eq('owner_id',b.user.id).order('id').range(offset,offset+199);
   if(b!==book)return;if(error)throw error;
   remote.push(...data);if(data.length<200)break;
  }
  b.used=remote.reduce((sum,r)=>sum+Number(r.byte_size||0),0);
  const ids=new Set(remote.map(r=>r.id));
  const before=current();
  let refreshed=false;
  const count=b.recovery.length;
  b.recovery=b.recovery.filter(r=>r.source!=='cloud'||ids.has(r.entry.id));
  refreshed=b.recovery.length!==count;
  for(const meta of remote){
   const local=b.rows.find(r=>r.id===meta.id);
   if(local)local.byte_size=meta.byte_size;
   if(local?.dirty||local?.revision===meta.revision)continue;
   if(b.recovery.some(r=>r.source==='cloud'&&r.entry.id===meta.id&&r.entry.revision===meta.revision))continue;
   const {data,error}=await client.from('music_sessions').select('id,title,patch,revision,updated_at,byte_size')
     .eq('owner_id',b.user.id).eq('id',meta.id).maybeSingle();
   if(b!==book)return;if(error)throw error;
   if(!data||local?.dirty)continue;
   const hydrated=await cloudMedia.hydrate(b.storage,client,data);
   if(b!==book)return;if(local?.dirty)continue;
   b.recovery=b.recovery.filter(r=>r.entry.id!==data.id||r.source==='draft'||r.entry.dirty);
   let patch;
   try{patch=decodeRow(hydrated)}
   catch{
    b.recovery.push({source:'cloud',entry:{...data,patch:hydrated}});
    if(b.remote?.row===local)b.remote=null;
    refreshed=true;continue;
   }
   {
    const incoming={id:data.id,title:data.title,revision:data.revision,byte_size:data.byte_size,mediaKeys:cloudMedia.keys(data.patch),patch,dirty:false,stamp:Date.parse(data.updated_at)};
    if(local&&local===current()&&(drag||sound.graph||inside()||modal.open&&!$('#sessionPanel')||pendingRemote())){
     b.remote={row:local,change:local.change,incoming};refreshed=true;continue;
    }
    if(local){
     cloudMedia.forget(b.storage,local.mediaKeys?.filter(k=>!incoming.mediaKeys.includes(k)));
     b.rows[b.rows.indexOf(local)]=incoming;
    }else b.rows.push(incoming);
    refreshed=true;
   }
  }
  if(b!==book)return;
  b.rows=b.rows.filter(r=>{
    if(r.dirty||!r.revision||ids.has(r.id))return true;
    cloudMedia.forget(b.storage,r.mediaKeys);
    if(r===current()&&(drag||sound.graph||inside()||modal.open&&!$('#sessionPanel')||pendingRemote())){
     b.remote={row:r,change:r.change,incoming:null};refreshed=true;return true;
    }
    return false;
  });
  if(b.rows.some(r=>r.revision&&isSong(r)))b.rows=b.rows.filter(r=>r.revision||r.dirty||r.patch.clip||r.patch.preset||r.patch.settings);
  if(!available().length)b.rows.push(rowFor(tr('untitled'),initial(),false));
  if(!current())b.current=available().sort((x,y)=>y.stamp-x.stamp)[0].id;
  if(current()!==before)activate(current());
  if(!pendingRemote())b.remote=null;
  b.phase=b.remote?'reloadCloud':b.rows.some(r=>r.dirty&&!r.quota)?'pending':b.rows.some(r=>r.dirty)?'quotaFull':'synced';
  persist();
  if($('#sessionPanel')&&modal.open&&(refreshed||before!==current()||all('.sessionLine').length!==available().length))library();
  if(b.phase==='pending')schedule();
 }
 async function sync(){
  const b=book;if(!b.user||!client)return;
  if(b.running){b.again=true;return b.running}
  clearTimeout(timer);deadline=0;
  b.running=synchronize(b).catch(()=>{
   studioMetrics.problem('sync');
   if(book!==b)return;
   b.phase='offlinePending';paintHeader();
   clearTimeout(timer);timer=setTimeout(sync,30000);
  }).finally(()=>{
   b.running=null;if(b===book){paintHeader();alertRecovery(b)}
   if(b.again&&b===book){b.again=false;schedule()}
  });
  return b.running;
 }
 window.addEventListener('online',sync);
 window.addEventListener('pagehide',()=>{
  if(book.user&&book.rows.some(r=>r.dirty))sync();
 });
 window.addEventListener('focus',()=>{if(book.user&&!book.running)sync()});
 document.addEventListener('visibilitychange',()=>{
  if(document.hidden&&book.user&&book.rows.some(r=>r.dirty))sync();
 });
 // Back/forward cache can resurrect a previous visit, even after sign-out in another tab.
 window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
 paintHeader();
 window.addEventListener('beforeunload',event=>{
  if(book.user&&atRisk().length){event.preventDefault();event.returnValue=true}
 });
 return {atRisk,welcome,settings,storedSettings,openGuest:patch=>{if(!book.user)activate(null,patch)},current,presets,storedPreset,clips,editClip,addRecord,storedClip,saveCurrent,savePreferences,switchUser,paintHeader,library,sync,
  user:()=>book.user,unsaved:()=>book.rows.some(r=>r.dirty),status:()=>book.phase};
})();
