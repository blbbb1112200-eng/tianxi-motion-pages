'use strict';
const $=id=>document.getElementById(id), form=document.querySelector('form'), submit=form.querySelector('[type=submit]');
const version='befbd29777a15f58', salt=Uint8Array.from('6a113a11db552676436357de4bbb5354ae3b9631934aeac7'.match(/../g),s=>parseInt(s,16));
const entry='/tianxi-motion-pages/m/组件库/组件.html';
const go=()=>location.replace(entry+location.hash);
let worker;
$('show').onclick=()=>{
 const visible=$('pw').type==='password';
 $('pw').type=visible?'text':'password';
 $('show').setAttribute('aria-label',visible?'隐藏密码':'显示密码');
 $('slash').setAttribute('visibility',visible?'visible':'hidden');
};
function call(data){
 return new Promise((resolve,reject)=>{
  const channel=new MessageChannel();
  const timeout=setTimeout(()=>reject(Error('timeout')),25000);
  channel.port1.onmessage=e=>{clearTimeout(timeout);channel.port1.close();resolve(e.data)};
  worker.postMessage({version,...data},[channel.port2]);
 });
}
async function init(){
 if(!navigator.serviceWorker||!crypto.subtle||!window.DecompressionStream)throw Error('unsupported');
 const reg=await navigator.serviceWorker.register('/tianxi-motion-pages/m/sw.js',{scope:'/tianxi-motion-pages/m/',updateViaCache:'none'});
 worker=reg.installing||reg.waiting||reg.active;
 if(worker.state!=='activated')await new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(Error('activation timeout')),18000);
  worker.addEventListener('statechange',()=>{if(worker.state==='activated'){clearTimeout(timer);resolve()}else if(worker.state==='redundant'){clearTimeout(timer);reject(Error('update'))}});
 });
 const exit=new URL(location.href).searchParams.has('exit');
 const status=await call({op:exit?'clear':'status'});
 if(exit)history.replaceState(null,'','/tianxi-motion-pages/');
 if(status==='ok')return go();
 if(status!=='locked')throw Error('unavailable');
 submit.disabled=false;
}
form.onsubmit=async e=>{
 e.preventDefault();if(submit.disabled)return;
 submit.disabled=true;submit.textContent='正在验证…';$('error').textContent='';
 try{
  const raw=await crypto.subtle.importKey('raw',new TextEncoder().encode($('pw').value.trim()),'PBKDF2',false,['deriveKey']);
  const key=await crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:600000},raw,{name:'AES-GCM',length:256},false,['decrypt']);
  const state=await call({op:'unlock',key,remember:$('remember').checked});
  $('pw').value='';
  if(state==='ok')return go();
  if(state!=='wrong')throw Error('unavailable');
  $('error').textContent='密码不正确，请重新输入。';$('pw').focus();
 }catch{$('error').textContent='暂时无法验证，请刷新页面后重试。'}
 finally{submit.disabled=false;submit.textContent='进入动效库'}
};
init().catch(()=>{$('error').textContent='请在电脑浏览器中打开链接，并允许网站存储数据。'});
