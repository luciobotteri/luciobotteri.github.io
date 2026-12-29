'use strict';
// A single local processor module, loaded only when one of the four instruments is present.
function resonatorClass(sr){
 return class Band{
 constructor(){this.x=0;this.y=0;this.last=0;this.before=0;this.env=0}
 tune(f,width){
 const w=2*Math.PI*f/sr,k=Math.sin(w)*width/(2*f),r=1/(1+k)
 this.g=k*r;this.a=2*Math.cos(w)*r;this.b=(k-1)*r
 }
 tick(x){let y=(x-this.before)*this.g+this.a*this.y+this.b*this.last
 this.before=this.x;this.x=x;this.last=this.y;this.y=y;return y}
}

}
function voiceEngine(sr){
 const clamp=x=>Math.max(0,Math.min(1,x))
 const vowels={a:[800,1210,2650],e:[480,2020,2650],i:[280,2290,3010],o:[500,850,2450],u:[315,790,2230]}

 function phrase(str){
 let a=str.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/0/g,' zero ').replace(/1/g,' uno ').replace(/2/g,' due ').replace(/3/g,' tre ').replace(/4/g,' quattro ').replace(/5/g,' cinque ').replace(/6/g,' sei ').replace(/7/g,' sette ').replace(/8/g,' otto ').replace(/9/g,' nove ')
 .replace(/gli(?=[aeou])/g,'Li').replace(/gn/g,'N').replace(/sch/g,'sk').replace(/sci(?=[aou])/g,'S').replace(/sc(?=[ie])/g,'S').replace(/ch/g,'k').replace(/gh/g,'G').replace(/ci(?=[aou])/g,'C').replace(/gi(?=[aou])/g,'J').replace(/c(?=[ie])/g,'C').replace(/g(?=[ie])/g,'J').replace(/c/g,'k').replace(/G/g,'g').replace(/q/g,'k').replace(/h/g,'').replace(/z/g,'Z').replace(/x/g,'ks').replace(/y/g,'i').replace(/w/g,'v').replace(/[^a-zA-Z.,!?;: ]/g,' ').replace(/ +/g,' ').trim()
 const list=[]
 const push=(ph,d,amp=1)=>list.push({ph,d,amp,f:vowels[ph]||({n:[270,1510,2520],N:[280,2040,2800],m:[250,980,2140],l:[380,1260,2750],L:[380,2100,2830],r:[420,1440,1980],v:[390,1100,2300],b:[260,880,2000],d:[310,1650,2470],g:[340,1550,2200],J:[380,1910,2630]})[ph]})
 for(const w of a.match(/[a-zA-Z]+|[.,!?;:]| +/g)||[]){
  if(!/^[a-zA-Z]/.test(w)){push('_',w===' '?35:260);continue}
  const indices=Array.from(w,(v,i)=>vowels[v]?i:-1).filter(i=>i>=0)
  const stress=indices[Math.max(0,indices.length-2)]
  for(let i=0;i<w.length;i++){
   let c=w[i],dbl=w[i+1]===c&&!vowels[c],len=dbl?1.55:1
   if(vowels[c])push(c,i===stress?149:98,i===stress?1:.84)
   else if('ptkbdg'.includes(c)){push('bdg'.includes(c)?c:'_',54*len,.4);push(({b:'p',d:'t',g:'k'})[c]||c,23)}
   else if('CJZ'.includes(c)){push('_',37*len);push(c==='Z'?'s':c==='C'?'S':'J',83)}
   else push(c,('sSf'.includes(c)?103:c==='r'?66:78)*len)
   if(dbl)i++
  }
 }
 push('_',340)
 return list
}

 let phase=0,base=122,clock=0,filterMem=0,ptr=0,progress=0,elapsed=0,total=1,phones=[],talking=false
 const Band=resonatorClass(sr)
 const speech=[new Band(),new Band(),new Band()],air=new Band()
 function tuneSpeech(c,n,t,mode){
 const g=c.f||n?.f||vowels.a,next=n?.f||g
 const u=c.f?clamp((t-.68)*3.125)*.52:0
 for(let k=0;k<3;k++)speech[k].tune((g[k]+(next[k]-g[k])*u)*(mode===2?1.2:1),[112,145,185][k])
 air.tune(({s:6500,S:3400,J:3000,f:4500,v:3100,t:5500,k:2500,p:1250})[c.ph]||4000,2100)
}

 function play(text){
  phones=phrase(text);total=phones.reduce((n,x)=>n+x.d,0);elapsed=ptr=progress=0;talking=true
 }
 function render(out,target,rate,mode,loop){
 if(!talking){out.fill(0);return}
 const speed=rate*1000/sr
 for(let i=0;i<out.length;i++){
  clock+=1/sr
  let noise=2*Math.random()-1,sp=0
  if(talking){
   const c=phones[ptr],t=elapsed/c.d,ph=c.ph
   if(i%48===0||elapsed<speed)tuneSpeech(c,phones[ptr+1],t,mode)
   base+=(target-base)*.004
   phase=(phase+base*(mode===1?1:.98+.065*Math.sin(progress/total*13)+.052*(c.amp-.8)+.018*Math.sin(clock*31))/sr)%1
   const pulse=mode===1?(phase<.23?1:-.3):(phase<.16?1-phase*6.25:0)-.08+noise*.009
   const voiced=c.f?pulse:0
   let sound=3.7*speech[0].tick(voiced)+2.5*speech[1].tick(voiced)+1.2*speech[2].tick(voiced)
   const hiss=air.tick(noise)
   if('sSJfvptk'.includes(ph))sound+=hiss*('ptk'.includes(ph)?.5*(1-t):ph==='f'||ph==='v'?.18:.36)
   if(ph==='r')sound*=.55+.45*Math.sin(elapsed*.2)
   if(ph==='m'||ph==='n')sound*=.68
   const gate=clamp(Math.min(elapsed/5,(c.d-elapsed)/6))
   sp=Math.tanh(sound*1.8*c.amp)*gate
   if(mode===2){filterMem+=.14*(sp-filterMem);sp=Math.tanh((sp-filterMem)*2.6)*.65}
   if(mode===1)sp=Math.round(sp*28)/28
   progress+=speed;elapsed+=speed
   if(elapsed>=c.d){elapsed-=c.d;ptr++;if(ptr===phones.length){ptr=0;progress=0;if(!loop)talking=false}}
  }

 out[i]=sp
 }
 }
 return {play,render,stop(){talking=false;progress=0},get playing(){return talking},get position(){return progress/total}}
}
function installVocalProcessors(){
 const sr=sampleRate,clamp=x=>Math.max(0,Math.min(1,x))
 const vowels={a:[800,1210,2650],e:[480,2020,2650],i:[280,2290,3010],o:[500,850,2450],u:[315,790,2230]}
const positions={i:[.09,.17],e:[.22,.55],a:[.5,.84],o:[.78,.55],u:[.91,.17]}

 function formants(x,y){
 let f=[0,0,0],sum=0
 for(const [v,[a,b]] of Object.entries(positions)){
  const w=1/((x-a)**2+(y-b)**2+.005)**1.45
  for(let k=0;k<3;k++)f[k]+=vowels[v][k]*w
  sum+=w
 }
 return f.map(t=>t/sum)
}

 const Band=resonatorClass(sr)
 const coeff=ms=>1-Math.exp(-1000/(ms*sr))
 const bank=n=>Array.from({length:n},()=>new Band())
 for(const [kind,parameters] of Object.entries({
  speech:['voicePitch','voiceRate','timbre','repeatText'],
  follower:['riseMs','fallMs','sense'],
  vocoder:['fallMs','wet'],
  vowel:['front','mouth','depth','wet']
 })){
  registerProcessor('studio-'+kind,class extends AudioWorkletProcessor{
   static get parameterDescriptors(){return parameters.map(name=>({name,automationRate:'k-rate'}))}
   constructor(){
    super()
    this.frames=0;this.env=0;this.peak=0;this.done=false
    if(kind==='speech')this.speaker=voiceEngine(sr)
    if(kind==='vowel')this.filters=bank(3)
    if(kind==='vocoder'){
     this.mod=bank(18);this.carrier=bank(18);this.bars=new Float32Array(36)
     for(let j=0;j<18;j++){const f=120*55**(j/17);this.mod[j].tune(f,f*.246);this.carrier[j].tune(f,f*.246)}
    }
    this.port.onmessage=({data})=>{
     if(data===null)this.done=true
     else if(data==='')this.speaker.stop()
     else this.speaker.play(data)
    }
   }
   process(inputs,outputs,p){
    if(this.done)return false
    const out=outputs[0][0],src=inputs[0]?.[0],car=inputs[1]?.[0]
    this.frames+=out.length
    const report=this.frames>=sr/30
    if(report)this.frames=0
    if(kind==='speech'){
     const v=this.speaker
     if(!v.playing&&!this.wasPlaying)return true
     v.render(out,p.voicePitch[0],p.voiceRate[0],Math.round(p.timbre[0]),p.repeatText[0]>.5)
     if(report||this.wasPlaying!==v.playing)this.port.postMessage([v.position,v.playing])
     this.wasPlaying=v.playing
    }else if(kind==='follower'){
     const a=coeff(p.riseMs[0]),r=coeff(p.fallMs[0]),gain=p.sense[0]
     for(let i=0;i<out.length;i++){
      const v=Math.abs(src?.[i]||0),goal=Math.min(1,v*gain)
      this.peak=Math.max(this.peak,v)
      this.env+=(goal-this.env)*(goal>this.env?a:r)
      out[i]=this.env
     }
     if(report){this.port.postMessage([this.peak,this.env]);this.peak=0}
    }else if(kind==='vocoder'){
     const wet=p.wet[0]/100,rise=coeff(3),fall=coeff(p.fallMs[0])
     for(let i=0;i<out.length;i++){
      let voc=0
      const signal=src?.[i]||0,tone=car?.[i]||0
      for(let j=0;j<18;j++){
       const b=this.mod[j],q=Math.abs(b.tick(signal))
       b.env+=(q-b.env)*(q>b.env?rise:fall)
       const wave=this.carrier[j].tick(tone)*b.env*(6+j*1.85)
       voc+=wave
       if((i&7)===0){
        this.bars[j]=Math.max(this.bars[j],b.env)
        this.bars[j+18]=Math.max(this.bars[j+18],Math.abs(wave))
       }
      }
      out[i]=Math.tanh(voc*2.7)*.7*wet+signal*(1-wet)
     }
     if(report){this.port.postMessage(this.bars);this.bars.fill(0)}
    }else{
     const x=clamp(p.front[0]/100),y=clamp(p.mouth[0]/100),wt=p.wet[0]/100,d=p.depth[0]/100
     const f=formants(x,y),b=this.filters
     for(let k=0;k<3;k++)b[k].tune(f[k],(1.7-d*1.35)*[160,180,200][k])
     for(let i=0;i<out.length;i++){
      const v=src?.[i]||0
      out[i]=Math.tanh((3.6*b[0].tick(v)+3*b[1].tick(v)+2*b[2].tick(v))*(1+d))*.7*wt+v*(1-wt)
     }
     if(report)this.port.postMessage([x,y])
    }
    return true
   }
  })
 }
}
const vocalContexts=new WeakMap()
function buildVocal({ctx,item,n,gain,sources,clock}){
 const kind=item.type
 if(!vocalContexts.has(ctx)){
  const source=resonatorClass.toString()+';'+voiceEngine.toString()+';('+installVocalProcessors.toString()+')()'
  vocalContexts.set(ctx,ctx.audioWorklet.addModule('data:text/javascript;charset=utf-8,'+encodeURIComponent(source)).catch(e=>{vocalContexts.delete(ctx);throw e}))
 }
 n.out=gain()
 if(kind!=='speech')n.ins.in=gain()
 if(kind==='vocoder')n.ins.carrier=gain()
 // Stable endpoints let cables and automation connect before the worklet is ready.
 const inlets={...n.ins},controls={}
 for(const [key,value] of Object.entries(item.p)){
  const control=controls[key]=ctx.createConstantSource()
  control.offset.value=value;n.params[key]=[control.offset];sources.push(control)
 }
 let disposed=false,node,pending
 if(kind==="speech")n.speak=text=>{if(node)node.port.postMessage(text);else pending=text}
 n.dispose=()=>{disposed=true;if(node){node.port.postMessage(null);node.port.close();node.disconnect()}}
 n.prepared=vocalContexts.get(ctx).then(()=>{
  if(disposed)return
  node=new AudioWorkletNode(ctx,'studio-'+kind,{numberOfInputs:Object.keys(n.ins).length,outputChannelCount:[1],channelCount:1,channelCountMode:'explicit'})
  for(const [key,control] of Object.entries(controls))control.connect(node.parameters.get(key))
  inlets.in?.connect(node,0,0);inlets.carrier?.connect(node,0,1)
  node.connect(n.out)
  if(pending)node.port.postMessage(pending)
  if(!clock.offline)node.port.onmessage=({data})=>{
   n.display=data
   if(kind==='follower'){
    n.history??=[]
    n.history.push(data)
    if(n.history.length>100)n.history.shift()
   }
  }
 }).catch(()=>{n.voiceError=true;if(!clock.offline)notice(tr('voiceUnavailable'))})
}

const vowelPad={i:[9,17],e:[22,55],a:[50,84],o:[78,55],u:[91,17]}
const vocalParts={
 speech:['source','Radio',{voicePitch:122,voiceRate:1,timbre:0,repeatText:1},[392,278],{send:[100,51]},'orange'],
 vocoder:['fx','Waves',{fallMs:65,wet:100},[354,258],{in:[0,38],carrier:[0,59],send:[100,49]},'blue'],
 follower:['modulators','Activity',{riseMs:8,fallMs:145,sense:7},[354,270],{in:[0,47],send:[100,47]},'green'],
 vowel:['filters','ListFilter',{front:50,mouth:84,depth:72,wet:100},[354,298],{in:[0,46],mouth:[0,78],send:[100,46]},'violet']
}
for(const [id,[family,ic,p,size,ports,tone]] of Object.entries(vocalParts)){
 module(id,family,ic,p,{ports,tone,bypass:id==='vocoder'||id==='vowel'})
 musicTypes.set(id,{signal:id==='follower'?'envelope':'audio',
  create:()=>id==='speech'?{text:'Ciao, mi senti? Sono la voce della tua macchina.'}:{},
  read:v=>id==='speech'?{text:typeof v?.text==='string'?v.text.slice(0,400):''}:{},
  face:vocalFace,size:()=>size,build:buildVocal})
}
function speechChoice(m,k){
 const names=k==='timbre'?['Terminale','Robot','Radio']:['Off','On']
 return '<select aria-label="'+tr(k)+'" data-set="'+k+'">'+names.map((name,i)=>'<option value="'+i+'" '+(m.p[k]===i?'selected':'')+'>'+name+'</option>').join('')+'</select>'
}
function vocalFace(m){
 const range=k=>'<label class="vocalRange">'+tr(k)+'<input type="range" min="'+spec[k][1]+'" max="'+spec[k][2]+'" step="'+(k==='voiceRate'||k==='sense'?.1:1)+'" value="'+m.p[k]+'" data-vocal="'+k+'"><output>'+value(m,k)+'</output></label>'
 let display=''
 if(m.type==='speech'){
  display='<textarea spellcheck="false" maxlength="400" data-words aria-label="'+tr('speechText')+'">'+escapeName(m.music.text)+'</textarea><div class="speechProgress"><i></i></div>'+
   '<div class="speechRow"><button data-say="speak">▶ '+tr('speak')+'</button><button data-say="stopSpeech">■ '+tr('stopSpeech')+'</button><button data-vocal="repeatText" aria-pressed="'+!!m.p.repeatText+'">↻ '+tr('repeatText')+'</button>'+speechChoice(m,'timbre')+'</div>'
 }else if(m.type==='vowel'){
  display='<div data-vowel>'+Object.entries(vowelPad).map(([v,[x,y]])=>'<button data-phoneme="'+v+'" style="left:'+x+'%;top:'+y+'%">'+v.toUpperCase()+'</button>').join('')+'<i></i></div>'
 }else display='<div class="voiceScope">'+(m.type==='vocoder'?'<small>VOICE</small><small>CARRIER</small>':'')+'<canvas width="500" height="150" data-bands></canvas></div>'
 const keys=Object.keys(m.p).filter(k=>!['front','mouth','repeatText','timbre'].includes(k))
 return '<div class="pmFace vocalFace">'+display+'<div>'+keys.map(range).join('')+'</div></div>'
}
function paintVocalControl(el,m,k){
 const input=el.querySelector('[data-vocal="'+k+'"]')
 if(k==='repeatText')input.setAttribute('aria-pressed',String(!!m.p[k]))
 else{input.value=m.p[k];input.nextElementSibling.textContent=value(m,k)}
}
function paintVocal(){
 for(const el of all('#rack .vocalFace')){
  const m=modOf(el),node=sound.graph?.nodes.get(m.id),data=node?.display
  if(m.type==='speech'){
   el.querySelector('.speechProgress i').style.transform='scaleX('+(data?.[0]||0)+')'
   el.querySelector('[data-say="speak"]').setAttribute('aria-pressed',String(!!data?.[1]))
  }else if(m.type==='vowel'){
   const dot=el.querySelector('[data-vowel] i')
   dot.style.left=(data?100*data[0]:m.p.front)+'%'
   dot.style.top=(data?100*data[1]:m.p.mouth)+'%'
  }else{
   const ctx=el.querySelector('canvas').getContext('2d'),css=getComputedStyle(el)
   ctx.clearRect(0,0,500,150)
   if(m.type==='vocoder'){
    for(let i=0;i<36;i++){
     ctx.fillStyle=css.getPropertyValue(i<18?'--orange':'--blue')
     const h=Math.min(68,3+Math.sqrt(data?.[i]||0)*165)
     ctx.fillRect(i%18*27+6,i<18?71-h:79,22,h)
    }
   }else{
    ctx.strokeStyle=css.getPropertyValue('--green');ctx.fillStyle=css.getPropertyValue('--dim')
    ctx.lineWidth=4;ctx.beginPath()
    const history=node?.history||[]
    history.forEach(([peak,v],i)=>{
     const x=500-(history.length-i)*5
     ctx.fillRect(x,75-peak*74,2,1+peak*148);ctx.lineTo(x,142-v*134)
    })
    ctx.stroke()
   }
  }
 }
}
document.addEventListener('click',e=>{
 const b=e.target.closest('#rack [data-say],#rack [data-vocal="repeatText"],#rack [data-phoneme]')
 if(!b)return
 const m=modOf(b)
 if(b.dataset.say){
  if(!sound.powered&&!momentsPanel.armed)return notice(tr('audioPower'))
  musicalControl(m,b.dataset.say,true)
 }else if(b.dataset.phoneme){
  const [x,y]=vowelPad[b.dataset.phoneme]
  positionVowel(m,x,y);save()
 }else{
  setParam(m,'repeatText',1-m.p.repeatText)
  if(!momentsPanel.take(m,'repeatText'))save()
 }
})
document.addEventListener('input',e=>{
 const el=e.target
 if(el.matches('#rack [data-words]')){modOf(el).music.text=el.value;save()}
 if(el.matches('#rack input[data-vocal]'))setParam(modOf(el),el.dataset.vocal,+el.value)
})
document.addEventListener('change',e=>{
 const el=e.target
 if(el.matches('#rack input[data-vocal]')&&!momentsPanel.take(modOf(el),el.dataset.vocal))save()
})
function positionVowel(m,x,y){
 setParam(m,'front',Math.round(clamp(x,0,100)))
 setParam(m,'mouth',Math.round(clamp(y,0,100)))
 paintVocal()
}
document.addEventListener('pointerdown',e=>{
 const pad=e.target.closest('#rack [data-vowel]')
 if(!pad||e.button!==0||pad.hasPointerCapture(e.pointerId))return
 const m=modOf(pad)
 const place=ev=>{
  if(ev.pointerId!==e.pointerId)return
  const r=pad.getBoundingClientRect()
  positionVowel(m,100*(ev.clientX-r.left)/r.width,100*(ev.clientY-r.top)/r.height)
 }
 pad.setPointerCapture(e.pointerId);place(e)
 pad.onpointermove=place
 pad.onlostpointercapture=()=>{pad.onpointermove=null;save()}
})
