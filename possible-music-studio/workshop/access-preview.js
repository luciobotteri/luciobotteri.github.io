'use strict';
(()=>{
 if(!studioAccess.preview())return;
 const demo=new URLSearchParams(location.search).get('demo');
 // Keep “Don't show again” local to this preview, including for signed-out visitors.
 Object.defineProperty(cabinetWarning,'hidden',{value:false,writable:true});
 setLocale('en');
 let theme;
 try{if(parent!==window)theme=parent.document.documentElement.dataset.theme}
 catch{/* A cross-origin host cannot supply a theme. */}
 if(theme)setTheme(theme);
 function nastro(){
  const {project,add,wire,output}=rehearsal(92);
  const source=add('generatorLive',0,0);
  const osc=wire(source,add('osc',460,60,{shape:'triangle',level:42}),'notes');
  const tape=wire(osc,add('tapePro',810,32,{wow:14}));
  output(tape,1290,80);
  project.cash=99999;
  project.automation=[{beat:0,actions:[{instrumentId:tape.id,parameter:'wow',value:29}]},
   {beat:2,actions:[{instrumentId:tape.id,parameter:'wow',value:68}]}];
  return readPatch(project);
 }
 guestProjectName=demo==='piano'?'Piano':'Nastro';
 sessionStore.openGuest(demo==='piano'?starterPatch('piano'):nastro());
 if(phone()&&demo!=='piano')focusModule(state.items.find(m=>m.type==='tapePro'));
})();
