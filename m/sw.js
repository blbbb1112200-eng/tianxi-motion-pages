'use strict';
const version='befbd29777a15f58', folder='/tianxi-motion-pages/v/'+version+'/';
self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
let active=null, restoring=null;
function storage(op,data){
 return new Promise((resolve,reject)=>{
  const open=indexedDB.open('tx-motion-pages',1);
  open.onupgradeneeded=()=>open.result.createObjectStore('access');
  open.onerror=()=>reject(open.error);
  open.onsuccess=()=>{
   const db=open.result,tx=db.transaction('access','readwrite'),s=tx.objectStore('access');
   const q=op==='save'?s.put(data,'session'):op==='clear'?s.delete('session'):s.get('session');
   tx.oncomplete=()=>{db.close();resolve(q.result)};
   tx.onabort=()=>{db.close();reject(tx.error)};
  };
 });
}
async function decrypt(key,id,path){
 const r=await fetch(folder+id+'.bin'+(id==='manifest'?'?rev=54abb500138571a925458503f714ede1':''),{cache:'no-store',redirect:'error'});
 if(!r.ok)throw Error('unavailable');
 const b=new Uint8Array(await r.arrayBuffer());
 return crypto.subtle.decrypt({name:'AES-GCM',iv:b.subarray(0,12),additionalData:new TextEncoder().encode(path)},key,b.subarray(12));
}
async function readManifest(key){
 return JSON.parse(new TextDecoder().decode(await decrypt(key,'manifest','manifest')));
}
async function restore(){
 const saved=await storage('read');
 if(!saved)return null;
 if(saved.version!==version||saved.until<=Date.now()){await storage('clear');return null}
 const files=await readManifest(saved.key);
 return active={...saved,files};
}
async function session(){
 if(active&&active.until>Date.now())return active;
 active=null;
 if(!restoring)restoring=restore().finally(()=>{restoring=null});
 return restoring;
}
async function handle(msg){
 if(msg.version!==version)return 'stale';
 if(msg.op==='status')return await session()?'ok':'locked';
 if(msg.op==='clear'){
  await restoring;active=null;await storage('clear');
  const tabs=await self.clients.matchAll({type:'window'});
  await Promise.allSettled(tabs.filter(c=>c.frameType==='top-level'&&new URL(c.url).pathname.startsWith('/tianxi-motion-pages/m/')).map(c=>c.navigate('/tianxi-motion-pages/')));
  return 'locked';
 }
 if(msg.op!=='unlock')return 'locked';
 let files;
 try{files=await readManifest(msg.key)}catch(e){if(e.name==='OperationError')return 'wrong';throw e}
 const record={version,key:msg.key,until:Date.now()+(msg.remember?30*86400000:8*3600000)};
 await storage(msg.remember?'save':'clear',record);
 active={...record,files};
 return 'ok';
}
self.addEventListener('message',e=>{
 if(!e.ports[0]||e.origin!==self.location.origin)return;
 e.waitUntil(handle(e.data).then(r=>e.ports[0].postMessage(r)).catch(()=>e.ports[0].postMessage('error')));
});
async function serve(req,url){
 const s=await session();
 if(!s)return req.mode==='navigate'?Response.redirect(self.location.origin+'/tianxi-motion-pages/',302):new Response(null,{status:401});
 const path=decodeURIComponent(url.pathname.slice('/tianxi-motion-pages/m/'.length)).normalize('NFC');
 if(!Object.hasOwn(s.files,path))return new Response(null,{status:404});
 const [id,type,gz]=s.files[path];
 const h=new Headers({'Content-Type':type,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Cross-Origin-Resource-Policy':'same-origin','Content-Security-Policy':"frame-ancestors 'self'"});
 const bytes=await decrypt(s.key,id,path);
 let body=gz?new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')):bytes;
 if(!gz){
  h.set('Accept-Ranges','bytes');h.set('Content-Length',bytes.byteLength);
  const range=/^bytes=(\d*)-(\d*)$/.exec(req.headers.get('range')||'');
  if(range){
   const size=bytes.byteLength, start=range[1]?+range[1]:Math.max(0,size-Number(range[2])),end=range[1]&&range[2]?Math.min(size-1,+range[2]):size-1;
   if(start>end||start>=size)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+size}});
   h.set('Content-Range','bytes '+start+'-'+end+'/'+size);h.set('Content-Length',end-start+1);
   return new Response(req.method==='HEAD'?null:bytes.slice(start,end+1),{headers:h,status:206});
  }
 }
 return new Response(req.method==='HEAD'?null:body,{headers:h});
}
self.addEventListener('fetch',e=>{
 const url=new URL(e.request.url);
 if(url.origin!==self.location.origin||!url.pathname.startsWith('/tianxi-motion-pages/m/')||url.pathname==='/tianxi-motion-pages/m/sw.js')return;
 e.respondWith(serve(e.request,url).catch(()=>new Response(null,{status:503})));
});
