'use strict';
// Stateless kernels. The host supplies phase, previous event and protected fields.
const profileNotes=[48,51,53,55,58,60,63,65,67,70,72];
const multiples=[1,2,4,8];
function weighted(weights,random){
 let remaining=weights.reduce((sum,v)=>sum+v,0)*random();
 for(let i=0;i<weights.length;i++)if((remaining-=weights[i])<0)return i;
 return -1;
}
function profileAt(shape,phase){
 const x=Math.min(1,Math.max(0,phase))*(shape.length-1),i=Math.floor(x);
 return shape[i]+((shape[i+1]??shape[i])-shape[i])*(x-i);
}
function vector(values,size,max){
 if(!Array.isArray(values)||values.length!==size)throw Error('distribution');
 return values.map(v=>readInt(v,0,max));
}
const cartridgeTypes={
 Random:{simple:true,defaults:{scale:'chromatic',max:60}},
 Scale:{simple:true,defaults:{max:60}},
 Classic:{},
 Probability:{
  defaults:{max:60,weights:[[99,34,11,80,24,51],[15,100,32,12,4,2],[100,24,4,0]]},
  read(r){return {weights:[6,6,4].map((n,i)=>vector(r.weights[i],n,100))}},
  pitch(r,{previous,random}){
   const from=profileNotes.indexOf(previous?.value),[notes,jumps]=r.weights;
   return profileNotes[weighted(notes.map((v,i)=>v*(from<0||from>=notes.length?1:jumps[Math.abs(i-from)])),random)];
  },
  duration:(r,c)=>multiples[weighted(r.weights[2],c.random)]
 },
 Contour:{
  defaults:{max:72,shape:[0,2,5,7,9,6,3,0],freedom:20},
  read:r=>({shape:vector(r.shape,8,10),freedom:readInt(r.freedom,0,100)}),
  pitch(r,{phase,random}){
   const y=profileAt(r.shape,phase);
   const index=r.freedom?weighted(profileNotes.map((_,j)=>Math.exp(-.5*((j-y)/(r.freedom/27))**2)),random):Math.round(y);
   return profileNotes[index];
  }
 }
};
function defaultCartridge(kind){
 return readRecipe({...baseRecipe(),density:100,low:100,high:100,...cartridgeTypes[kind].defaults,kind});
}
function drawCartridge(r,c){
 const rule=cartridgeTypes[r.kind],{random,prior,locks={}}=c;
 const pick=a=>a[Math.floor(random()*a.length)];
 const value=locks.notes&&prior?prior.value:rule.pitch?rule.pitch(r,c):pick(c.pitches??allowedNotes(r));
 const isPause=locks.pauses?(prior?.isPause??false):!rule.simple&&r.density<100&&(r.density===0||random()*100>=r.density);
 const velocity=locks.intensity?(prior?.velocity??100):rule.simple?100:r.low+Math.floor(random()*(r.high-r.low+1));
 const length=locks.durations?(prior?.length??1):rule.duration?rule.duration(r,c):r.kind==='Classic'?pick(r.durations):1;
 if(value==null||!length)return null;
 return {value,isPause,velocity,length};
}
