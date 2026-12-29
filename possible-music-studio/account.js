'use strict';
(()=>{
 const config=studioCloud;
 const minPassword=15;
 const passwordHint=()=>tr('strongPw',minPassword);
 const secure=location.protocol==='https:'||['localhost','127.0.0.1'].includes(location.hostname);
 const configured=secure&&/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(config.url)&&/^sb_publishable_[\w-]+$/.test(config.publishableKey);
 const home=new URL('./',location.href).href;
 let client,loading,resetting=false;
 const account=$('#account');
 function showMessage(label){
  const area=$('#authStatus');if(area)area.textContent=label==='strongPw'?passwordHint():tr(label);
 }
 function unavailable(){
  dialog(tr('myAccount'),'<div id="accountPanel"><p>'+tr('notConnected')+'</p></div>');
 }
 function errorKey(error){
  if(error?.code==='email_address_not_authorized'||/^Email address not authorized\b/i.test(error?.message))return 'mailRestricted';
  if(error?.code==='taken')return 'usernameTaken';
  if(error?.code==='weak_password')return 'strongPw';
  if(error?.code==='email_not_confirmed')return 'verifyMail';
  if(error?.status===429)return 'tooMany';
  return 'authError';
 }
 async function request(fn,complete){
  const form=$('#accountPanel');if(!form||form.dataset.busy)return;
  form.dataset.busy='1';form.querySelectorAll('button').forEach(b=>b.disabled=true);
  showMessage('waiting');
  try{
   const result=await fn();if(result.error)throw result.error;
   if(form.isConnected&&modal.open)complete?.(result.data);
  }catch(e){if(form.isConnected)showMessage(errorKey(e))}
  finally{
   delete form.dataset.busy;form.querySelectorAll('button').forEach(b=>b.disabled=false);
  }
 }
 function profileFields(user){
  const values=user?studioProfile(user):{name:'',username:''};
  return '<label>'+tr('profileName')+'<input autocomplete="name" name="studio_name" maxlength="60" value="'+escapeName(values.name)+'"></label>'+
   '<label>'+tr('profileUsername')+'<input autocomplete="username" name="username" required pattern="\\S+" maxlength="32" title="'+tr('usernameHint')+'" value="'+escapeName(values.username)+'"></label>';
 }
 function profileData(values){
  return {studio_name:values.get('studio_name').trim(),username:values.get('username').trim()};
 }
 async function claim(data,send){
  const check=()=>client.rpc('studio_handle_available',{candidate:data.username});
  const busy={error:{code:'taken'}};
  if(/^musician-[0-9a-f]{23}$/i.test(data.username)&&data.username.toLowerCase()!=='musician-'+sessionStore.user()?.id.replaceAll('-','').slice(0,23))return busy;
  const result=await check();
  if(result.error)return result;
  if(!result.data)return busy;
  const saved=await send();
  if(saved.error&&saved.error.status>=500&&(await check()).data===false)return busy;
  return saved;
 }
 function profile(){
  const user=sessionStore.user();
  dialog(tr('myAccount'),'<section id="accountPanel"><p>'+escapeName(user.email||'')+'</p><p id="syncState"></p>'+
   '<form id="profileFields">'+profileFields(user)+'<button type="submit" class="primary wideAction">'+tr('saveProfile')+'</button></form><hr>'+
   '<button class="option" data-session="list">'+icon('FolderOpen')+tr('sessions')+'</button>'+
   '<hr><button class="option" id="logOut">'+icon('LogOut')+tr('signOut')+'</button><p id="authStatus" role="status"></p></section>');
  sessionStore.paintHeader();
  $('#profileFields').onsubmit=e=>{
   e.preventDefault();
   const data=profileData(new FormData(e.target));
   request(()=>claim(data,()=>client.auth.updateUser({data})),result=>{
    if(result.user.id!==sessionStore.user()?.id)return;
    sessionStore.switchUser(result.user,client);
    profile();showMessage('profileSaved');
   });
  };
  $('#logOut').onclick=async()=>{
   if(sessionStore.unsaved())await sessionStore.sync();
   if(sessionStore.user()?.id!==user.id||!modal.open||!$('#logOut'))return;
   if(sessionStore.unsaved())return exitWarning();
   signOut();
  };
 }
 function signOut(){
  request(()=>client.auth.signOut({scope:'local'}),()=>{modal.close();sessionStore.switchUser(null,null)});
 }
 function exitWarning(){
  const missing=sessionStore.atRisk(),active=sessionStore.current();
  const risk=missing.length>0;
  dialog(tr('signOut'),'<section id="accountPanel"><p id="exitRisk" role="alert">'+tr(risk?'volatileExit':'localExit')+'</p>'+
   (missing.some(r=>r!==active)?'<p>'+tr('otherUnsaved')+'</p>':'')+
   '<button class="primary wideAction" id="exitCopy">'+tr('downloadDesk')+'</button><p id="copyStatus" role="status"></p>'+
   '<button class="option" data-close>'+tr('backToDesk')+'</button>'+
   '<button class="option danger" id="confirmExit">'+tr(risk?'discardAndExit':'signOut')+'</button><p id="authStatus" role="status"></p></section>');
  const status=$('#copyStatus');
  $('#exitCopy').onclick=async()=>{if(await exportProject())status.textContent=tr('checkFile')};
  $('#confirmExit').onclick=()=>{
   if(sessionStore.atRisk().some(row=>!missing.includes(row)))return exitWarning();
   signOut();
  };
 }
 // A redirect and a local sign-in both replace the visitor's desk.
 // Permission lasts only for this open credential form, never a later tab event.
 let pendingUser=null,approvedPanel=null;
 const guestWork=()=>!sessionStore.user()&&(guestProjectName||deskHistory.canUndo());
 function protectGuest(){
  dialog(tr('keepGuest'),'<section id="guestExit"><p>'+tr('guestBeforeAuth')+'</p>'+
   '<button class="primary wideAction" id="guestCopy">'+tr('downloadDesk')+'</button>'+
   '<p role="status"></p><button class="option" id="leaveGuest">'+tr('skipGuestCopy')+'</button>'+
   '<button class="option" data-close>'+tr('backToDesk')+'</button></section>');
  const panel=$('#guestExit'),go=$('#leaveGuest');
  $('#guestCopy').onclick=async()=>{
   if(!await exportProject()||!panel.isConnected)return;
   panel.querySelector('[role=status]').textContent=tr('checkFile');
   go.textContent=tr('continueSignIn');
  };
  go.onclick=()=>{
   if(pendingUser){
    sessionStore.switchUser(pendingUser,client);pendingUser=null;
    sessionStore.library();
   }else form();
  };
 }
 function form(mode='signIn'){
  if(!configured||!client)return unavailable();
  const login=mode==='signIn',register=mode==='signUp',recover=mode==='recoverPw',reset=mode==='newPw';
  let social='';
  if(login||register)for(const provider of ['google','apple']){
   if(config[provider])social+='<button type="button" class="provider" data-provider="'+provider+'">'+tr('withProvider',provider==='google'?'Google':'Apple')+'</button>';
  }
  dialog(tr(mode),'<section id="accountPanel">'+
   (login||register?'<p class="guestTip">'+tr('guestFilesTip')+'</p>':'')+social+(social?'<hr>':'')+'<form id="credentials">'+
   (register?profileFields():'')+
   (!reset?'<label>'+tr('emailField')+'<input autocomplete="email" type="email" name="email" required maxlength="254"></label>':'')+
   (!recover?'<label>'+tr('passwordField')+'<input type="password" name="password" autocomplete="'+(login?'current-password':'new-password')+'" required '+(login?'':'minlength="'+minPassword+'"')+'></label>':'')+
   (register||reset?'<small>'+passwordHint()+'</small>':'')+
   '<button class="primary wideAction" type="submit">'+tr(recover?'sendEmail':reset?'apply':mode)+'</button></form>'+
   '<p id="authStatus" role="status"></p><div class="authLinks">'+
   (login?'<button data-auth="recoverPw">'+tr('recoverPw')+'</button><button data-auth="signUp">'+tr('signUp')+'</button>':
    reset?'':'<button data-auth="signIn">'+tr('signIn')+'</button>')+'</div></section>');
  $('#credentials').onsubmit=e=>{
   e.preventDefault();
   if(login||register)approvedPanel=$('#accountPanel');
   const values=new FormData(e.target);
   const email=values.get('email')?.trim(),password=values.get('password');
   // HTML minlength counts UTF-16 code units. Count code points for non-BMP characters.
   if((register||reset)&&Array.from(password).length<minPassword)return showMessage('strongPw');
   if(register)request(()=>claim(profileData(values),()=>client.auth.signUp({email,password,options:{emailRedirectTo:home,data:profileData(values)}})),data=>{
     studioMetrics.milestone('signup_requested');if(!data.session){e.target.reset();showMessage('verifyMail')}
   });
   if(login)request(()=>client.auth.signInWithPassword({email,password}));
   if(recover)request(()=>client.auth.resetPasswordForEmail(email,{redirectTo:home}),()=>showMessage('verifyMail'));
   if(reset)request(()=>client.auth.updateUser({password}),()=>{resetting=false;modal.close();notice(tr('updatedPw'))});
  };
  $('#accountPanel').onclick=e=>{
   const cmd=e.target.closest('button')?.dataset;
   if(cmd?.auth)form(cmd.auth);
   if(cmd?.provider)request(()=>client.auth.signInWithOAuth({provider:cmd.provider,options:{redirectTo:home}}));
  };
 }
 async function init(){
  if(!configured)return;
  await new Promise((resolve,reject)=>{
    const sdk=document.createElement('script');
    sdk.src='supabase-client.js';sdk.onload=resolve;sdk.onerror=reject;document.head.append(sdk);
  });
  client=window.supabase.createClient(config.url,config.publishableKey,{
    auth:{flowType:'pkce',persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}
  });
  const returned=new URL(location.href).searchParams;
  client.auth.onAuthStateChange((event,session)=>{
   // Leave the SDK auth lock before issuing database requests.
   setTimeout(()=>{
    if(event==='SIGNED_OUT'){
     resetting=false;pendingUser=approvedPanel=null;sessionStore.switchUser(null,null);return;
    }
    if(!session?.user||session.user.is_anonymous){
     sessionStore.switchUser(null,null);
     if(event==='INITIAL_SESSION'&&!returned.has('code')&&!returned.has('error'))sessionStore.welcome();
     return;
    }
    const different=sessionStore.user()?.id!==session.user.id;
    if(different&&guestWork()&&!(modal.open&&approvedPanel?.isConnected)){
     pendingUser=session.user;
     if(!modal.open)protectGuest();
     return;
    }
    if(different){pendingUser=approvedPanel=null;sessionStore.switchUser(session.user,client)}
    else if(event==='USER_UPDATED'||event==='SIGNED_IN'||event==='TOKEN_REFRESHED')sessionStore.switchUser(session.user,client);
    if(event==='PASSWORD_RECOVERY'){resetting=true;form('newPw');return}
    if(event==='SIGNED_IN'&&different&&!resetting)sessionStore.library();
   },0);
  });
  const response=await client.auth.initialize();
  if(returned.has('error')||returned.has('code')&&(response.error||new URL(location.href).searchParams.has('code'))){
   history.replaceState(null,'',location.pathname);notice(tr('authError'),6000);
  }
 }
 account.onclick=async()=>{
  if(!configured)return unavailable();
  try{await loading}catch{notice(tr('authError'));return}
  if(resetting)form('newPw');
  else if(sessionStore.user())profile();
  else if(guestWork()||pendingUser)protectGuest();
  else form();
 };
 if(configured){
  loading=init();loading.catch(()=>{notice(tr('authError'));sessionStore.welcome()});
 }else sessionStore.welcome();
})();
