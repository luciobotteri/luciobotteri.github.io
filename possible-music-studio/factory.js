'use strict';
// IDs are allocated by the owning project. Only a new purchase plays the recipe.
function createInstrumentFactory(registry,behaviors){
 function create(id,type,n,x,y,cx,cy,params={},saved=null){
  const definition=registry.get(type);
  const m={id,type,n,active:true,x,y,p:type==='out'?{}:{...definition.p,...params}};
  const behavior=behaviors.get(type);
  if(behavior)m.music=saved?behavior.read(saved.music):behavior.create();
  if(isPercussion(m)){
   const count=saved?.lanes??(type==='drums'?patternCapacity(m):saved?8:4);
   if(saved&&type==='drums'&&count<patternCapacity(m))throw Error('Missing trigger lanes');
   setLanes(m,readInt(count,1,8));
  }
  return m;
 }
 function restore(id,m){return create(id,m.type,m.n,m.x,m.y,0,0,{},m)}
 function configured(id,type,n,count=2){
  const m=create(id,type,n,0,0,0,0);
  const limit=registry.get(type).maxPorts;
  if(limit){
   if(!Number.isInteger(count)||count<2||count>limit)throw RangeError('Instrument inputs');
   m[registry.get(type).outputSelector?'outputs':'inputs']=count;if(type==='mix'||type==='mixPro')m.p=newMixParams(count);
  }
  return m;
 }
 function purchase(...args){
  const m=configured(...args);
  behaviors.get(m.type)?.initialize?.(m);
  return m;
 }
 return Object.freeze({create,restore,configured,purchase});
}
