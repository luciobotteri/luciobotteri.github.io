'use strict';
// A cache hit is never evidence that this session owns a cloud copy.
const cloudMedia=(()=>{
 const limit=20000000,utf8=new TextEncoder();
 let opening;
 function cache(scope,key,value){
  opening??=new Promise((resolve,reject)=>{
   const request=indexedDB.open('pm.cloud-pcm.v1',1);
   request.onupgradeneeded=()=>request.result.createObjectStore('audio');
   request.onsuccess=()=>resolve(request.result);
   request.onerror=request.onblocked=()=>reject(Error('cache'));
  });
  return opening.then(db=>new Promise((resolve,reject)=>{
   const tx=db.transaction('audio',value===undefined?'readonly':'readwrite'),store=tx.objectStore('audio');
   const name=scope+'/'+key;
   const request=value===undefined?store.get(name):value===null?store.delete(name):store.put(value,name);
   tx.oncomplete=()=>resolve(request.result);tx.onabort=()=>reject(tx.error);
  })).catch(()=>undefined);
 }
 function fields(data,out=[]){
  if(data&&typeof data==='object'){
   if(Object.hasOwn(data,'pcm')&&data.pcm)out.push(data);
   for(const [key,value] of Object.entries(data))if(key!=='pcm'&&value&&typeof value==='object')fields(value,out);
  }
  return out;
 }
 const keys=patch=>[...new Set(fields(patch).map(f=>f.pcm.asset).filter(Boolean))];
 async function digest(pcm){
  const bytes=Uint8Array.from(atob(pcm),c=>c.charCodeAt(0));
  const result=await crypto.subtle.digest('SHA-256',bytes);
  return [...new Uint8Array(result)].map(n=>n.toString(16).padStart(2,'0')).join('');
 }
 async function pack(scope,row,patch){
  const uploads={},known=new Set(row.revision?row.mediaKeys:[]),previous=rowHashes.get(row),hashes=new Map();
  for(const field of fields(patch)){
   const pcm=field.pcm;
   const asset=hashes.get(pcm)||previous?.get(pcm)||await digest(pcm);
   if(!known.has(asset))uploads[asset]=pcm;
   if(!previous?.has(pcm)&&!hashes.has(pcm))cache(scope,asset,pcm);
   hashes.set(pcm,asset);field.pcm={asset};
  }
  rowHashes.set(row,hashes);
  return {uploads,keys:[...hashes.values()]};
 }
 const rowHashes=new WeakMap();
 async function hydrate(scope,db,row){
  const patch=structuredClone(row.patch),hashes=new Map();
  for(const field of fields(patch)){
   const key=field.pcm.asset;if(!key)continue;
   if(!/^[a-f0-9]{64}$/.test(key))throw Error('asset id');
   let pcm=hashes.get(key)||await cache(scope,key);
   if(!pcm||await digest(pcm)!==key){
    const {data,error}=await db.rpc('studio_load_media',{sid:row.id,asset_id:key});
    if(error)throw error;
    if(!data||await digest(data)!==key)throw Error('missing audio');
    pcm=data;cache(scope,key,pcm);
   }
   field.pcm=pcm;hashes.set(key,pcm);
  }
  return patch;
 }
 function estimate(row){
  let bytes=0;const seen=new Set();
  const patch=JSON.stringify(encodeRecord(row.patch),(k,v)=>{
   if(k==='pcm'&&typeof v==='string'&&v){
    if(!seen.has(v))bytes+=v.length*3/4-(v.endsWith('==')?2:v.endsWith('=')?1:0);
    seen.add(v);return {asset:'0'.repeat(64)};
   }
   return v;
  });
  return bytes+utf8.encode(row.title+patch).length;
 }
 function format(bytes){
  if(!bytes)return '0 B';
  if(bytes<1000)return bytes+' B';
  return bytes<1000000?(bytes/1000).toFixed(1)+' kB':(bytes/1000000).toFixed(2)+' MB';
 }
 return {limit,pack,hydrate,keys,estimate,format,forget:(scope,keys)=>keys?.forEach(k=>cache(scope,k,null))};
})();
