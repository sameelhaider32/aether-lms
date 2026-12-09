/* Content-side client for the on-disk document index held by the background worker. The page itself
   never sees the index: requests go through chrome.runtime messaging with the verified account. */
(() => {
 'use strict';if(window!==top||location.origin!=='https://lms.lums.edu.pk')return;
 let account='',token='';
 async function request(op,data={}){try{return (await chrome.runtime.sendMessage({type:'aether-content-index',op,account,token,...data}))||{ok:false,unavailable:true};}catch{return {ok:false,unavailable:true};}}
 async function connect(who){account=who;token='';const result=await request('connect');if(result.ok)token=result.token;return result;}
 // Another tab may have cleared the index, which issues a new token; reconnect once with the same account.
 async function call(op,data){if(!account)return {ok:false,stale:true};let result=token?await request(op,data):{stale:true};if(result.stale){const again=await connect(account);if(again.ok)result=await request(op,data);}return result;}
 function stamp(value){
  if(value&&typeof value==='object')value=value.time??value.epochMillis??value.value??value.display??'';
  const v=String(value||'').trim();if(!v||v==='[object Object]')return '';
  if(/^revision:/.test(v)||/^modified:\d+$/.test(v))return v;
  if(/^\d{10}(?:\d{3})?$/.test(v))return 'modified:'+(Number(v)*(v.length===10?1000:1));
  if(/^\d{4}-\d\d-\d\d(?:[T ].*)?$/.test(v)){const date=Date.parse(v);if(Number.isFinite(date))return 'modified:'+date;}
  return v.slice(0,160);
 }
 globalThis.AetherContentIndexClient={connect,stamp,disconnect(){account='';token='';},get account(){return account;},
  status:()=>call('status'),query:(q,site)=>call('query',{q,site}),lease:()=>call('lease'),release:()=>call('release'),roots:roots=>call('roots',{roots}),
  listing:(folder,files,folders,complete)=>call('listing',{folder,files,folders,complete}),folderFailed:folder=>call('folder-failed',{folder}),due:()=>call('due'),
  put:(file,units,partial)=>call('put',{file,units,partial}),mark:(id,state,reason)=>call('mark',{id,state,reason}),auto:value=>call('auto',{value}),clear:()=>call('clear')};
})();
