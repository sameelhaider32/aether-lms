/* Automatic document indexing for Spotlight. While an LMS tab is open, Aether walks the student's course
   Resources folders, reads each supported file once (one at a time, paced), extracts its text with the
   packaged helper and hands it to the on-disk index in the background worker. Only new or changed files
   are read again. Copyright-notice files wait until the student accepts the notice in the reader.
   Searching asks the worker; nothing is fetched for a query. */
(() => {
 'use strict';if(window!==top||location.origin!=='https://lms.lums.edu.pk')return;
 const client=globalThis.AetherContentIndexClient,store=()=>globalThis.AetherAcademicStore;
 const LIMITS=Object.freeze({timeout:30000,startDelay:8000,pace:1200,hiddenPace:3000,retry:60000,idle:30*60000,answers:40});
 const supported=new Set('pdf docx pptx xlsx txt md markdown csv json log py js ts jsx tsx java c cpp h hpp css html xml yml yaml sql sh r rb go rs ipynb'.split(' '));
 const listeners=new Set(),answers=new Map(),notify=()=>{for(const fn of listeners)try{fn();}catch{}};
 let scope='',epoch=0,connected=false,status=null,running=false,current=null,abort=null,departing=false,timer=0,source=()=>[],note='',revision=-1,asking=0,lastAnswer=null,lock=Promise.resolve(),rootsDone=false;
 const enabled=()=>document.documentElement.classList.contains('aether-enabled')&&!document.body?.classList.contains('is-logged-out')&&!document.querySelector('#loginForm input[type=password]');
 const exclusive=fn=>{const task=lock.then(fn,fn);lock=task.catch(()=>{});return task;};
 const ceiling=ext=>ext==='pdf'?12*1024**2:['docx','pptx','xlsx'].includes(ext)?8*1024**2:128*1024;
 function descriptor(row){
  const m=row.metadata||row;try{
   const url=globalThis.AetherDownloadSelection?.contentURL(m.url||m.u?.href,m.id),u=url&&new URL(url);
   if(!u||String(m.id).endsWith('/'))return null;
   const title=String(m.title||m.name||row.title||'Document').slice(0,300),extension=(m.extension||title.match(/\.([a-z0-9]{1,10})$/i)?.[1]||decodeURIComponent(u.pathname).match(/\.([a-z0-9]{1,10})$/i)?.[1]||({'application/pdf':'pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document':'docx','application/vnd.openxmlformats-officedocument.presentationml.presentation':'pptx','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':'xlsx'}[String(m.mime||'').split(';')[0].trim().toLowerCase()]||'')).toLowerCase();
   return {id:m.id,url:u.href,u,title,extension,scope,version:client?.stamp(m.version??m.modified)||'',course:String(row.course||m.course||'Course document').slice(0,300),siteId:row.siteId||m.siteId||String(m.id).split('/')[2],mime:String(m.mime||''),size:Number.isSafeInteger(m.size)?m.size:null};
  }catch{return null;}
 }
 const wire=d=>({id:d.id,url:d.url,title:d.title,extension:d.extension,version:d.version,course:d.course,mime:d.mime,size:d.size});
 function available(){return source().map(row=>row.type==='folder'?{...row,folder:true}:descriptor(row)).filter(Boolean).slice(0,3000);}

 async function verify(){
  const who=await store()?.verify();
  if(!enabled()||!who||store().snapshot().blocked){if(scope||connected)lockout();return '';}
  if(scope&&scope!==who){lockout();return '';}
  scope=who;return who;
 }
 /* Sign-out, Aether OFF or a session change stop work and forget the connection; the index stays on disk
    and is only reachable again with the same verified account. A different account wipes it in the worker. */
 function lockout(){epoch++;abort?.abort();abort=null;clearTimeout(timer);timer=0;connected=false;status=null;scope='';rootsDone=false;current=null;answers.clear();lastAnswer=null;client?.disconnect();notify();}
 async function connect(){
  const who=await verify();if(!who||!client)return '';
  if(!connected){const result=await client.connect(who);if(!result.ok||scope!==who)return '';connected=true;accept(result);}
  return who;
 }
 function accept(result){if(!result?.ok)return;if(result.revision!==revision){revision=result.revision;answers.clear();}status=result;notify();}
 async function refresh(){if(!connected)return;accept(await client.status());}
 function sleep(ms,generation){return new Promise(resolve=>{const id=setTimeout(resolve,ms);const stop=()=>{clearTimeout(id);resolve();};if(generation!==epoch)stop();abort?.signal.addEventListener('abort',stop,{once:true});});}

 function extract(bytes,extension,signal){
  return new Promise((resolve,reject)=>{
   const token=crypto.randomUUID(),frame=document.createElement('iframe'),url=chrome.runtime.getURL('preview/content.html'),helperOrigin=new URL(url).origin;let sent=false;
   frame.hidden=true;frame.setAttribute('aria-hidden','true');frame.src=url+'#'+new URLSearchParams({token,origin:location.origin});
   const clean=()=>{clearTimeout(timeout);window.removeEventListener('message',receive);signal.removeEventListener('abort',cancel);frame.remove();};
   const fail=error=>{clean();reject(error);},cancel=()=>fail(new DOMException('Cancelled','AbortError'));
   const timeout=setTimeout(()=>fail(Error('Extraction timed out.')),LIMITS.timeout);
   function receive(e){
    if(e.source!==frame.contentWindow||e.origin!==helperOrigin||e.data?.type!=='aether-content-result'||e.data.token!==token)return;
    if(e.data.state==='ready'&&!sent){sent=true;const copy=bytes.slice().buffer;frame.contentWindow.postMessage({type:'aether-content-data',token,bytes:copy,extension},helperOrigin,[copy]);}
    else if(e.data.state==='done'&&sent){const r=e.data;if(!Array.isArray(r.units)||r.units.length>2000||r.units.reduce((n,u)=>n+String(u.text||'').length,0)>200000)return fail(Error('Invalid extraction result.'));clean();resolve(r);}
    else if(e.data.state==='error'&&sent)fail(Error(String(e.data.message||'Extraction failed.').slice(0,180)));
   }
   if(signal.aborted){cancel();return;}signal.addEventListener('abort',cancel,{once:true});window.addEventListener('message',receive);document.body.append(frame);
  });
 }
 const loginPage=result=>{const prefix=new TextDecoder().decode(result.bytes.slice(0,1024));return /text\/html|application\/xhtml/i.test(result.mime)&&/(?:id\s*=\s*["']loginForm|type\s*=\s*["']?password)/i.test(prefix);};

 /* Reads, extracts and stores one file. Returns false when the session ended and work must stop. */
 async function indexOne(meta,generation,bytes=null){
  if(!supported.has(meta.extension)){await client.mark(meta.id,'unsupported','');return true;}
  const local=new AbortController(),stop=()=>local.abort();abort?.signal.addEventListener('abort',stop,{once:true});
  let timedOut=false;const timeout=setTimeout(()=>{timedOut=true;local.abort();},LIMITS.timeout);
  current={title:meta.title,course:meta.course,phase:'Reading'};notify();
  try{
   const result=bytes||await globalThis.AetherResourceAccess.resource(meta,local.signal,ceiling(meta.extension));
   if(local.signal.aborted||generation!==epoch)return true;
   if(result.bytes.length>ceiling(meta.extension)){await client.mark(meta.id,'large','Too large for indexing');return true;}
   if(meta.extension!=='html'&&loginPage(result)){lockout();return false;}
   current={...current,phase:'Extracting'};notify();
   const extracted=await extract(result.bytes,meta.extension,local.signal);
   if(local.signal.aborted||generation!==epoch||await verify()!==scope)return true;
   const saved=await client.put(wire(meta),extracted.empty?[]:extracted.units,!!extracted.partial);
   if(!saved.ok&&!saved.stale)await client.mark(meta.id,'failed',String(saved.error||'Could not store the text').slice(0,160));return true;
  }catch(error){
   if(generation!==epoch)return true;
   if(error.httpStatus===401){lockout();return false;}
   if(local.signal.aborted&&!timedOut)return true;// navigation or pause: the file stays pending
   const state=error.notice?'notice':error.httpStatus===403?'denied':/too large|oversiz|limit/i.test(error.message||'')?'large':'failed';
   await client.mark(meta.id,state,timedOut?'Timed out':String(error.message||'Failed').slice(0,160));return true;
  }finally{clearTimeout(timeout);abort?.signal.removeEventListener('abort',stop);current=null;notify();}
 }
 function folderNode(controller,folder){
  const S=globalThis.AetherDownloadSelection,root=controller.tree.root(folder.siteId,folder.course,'document index');if(!root)return null;let node=root;
  for(const part of folder.id.slice(root.id.length).split('/').filter(Boolean)){const id=node.id+part+'/';node=controller.tree.nodes.get(id)||controller.tree.put(S.normalize({resourceId:id,title:part},node));if(!node)return null;}
  return node;
 }
 async function listOne(controller,folder,generation){
  current={title:folder.id.split('/').filter(Boolean).slice(2).join(' / ')||folder.course,course:folder.course,phase:'Listing'};notify();
  try{
   const node=folderNode(controller,folder);if(!node){await client.folderFailed(folder.id);return true;}
   await controller.discovery.load(node,abort.signal,true);if(generation!==epoch)return true;
   const children=node.children.map(id=>controller.tree.nodes.get(id)).filter(n=>n&&n.available);
   const files=children.filter(n=>n.type==='file').map(n=>descriptor({metadata:{id:n.id,url:n.url,title:n.name,mime:n.mime,version:n.modified,size:n.size},course:folder.course,siteId:folder.siteId})).filter(Boolean).map(wire);
   const saved=await client.listing(folder.id,files,children.filter(n=>n.type==='folder').map(n=>n.id),node.complete===true);
   if(!saved.ok&&!saved.stale)await client.folderFailed(folder.id);return true;
  }catch(error){
   if(generation!==epoch||abort?.signal.aborted)return true;
   if(error.httpStatus===401){lockout();return false;}
   await client.folderFailed(folder.id);return !/limit reached/i.test(error.message||'');
  }finally{current=null;notify();}
 }
 /* The courses in the LMS navigation (the sites Sakai shows the student, normally the current ones) are
    indexed. Sakai's accessible-site list, which can include past semesters, is used only when the
    navigation shows no course. */
 async function registerRoots(controller,generation){
  if(rootsDone)return;
  const nav=new Map();
  for(const a of document.querySelectorAll('#toolMenu li.site-list-item a.sidebar-site-title,#toolMenu .site-link-block a[href]')){
   try{const u=new URL(a.href),m=u.pathname.match(/^\/+portal\/site\/([^/]+)\/?$/);if(u.origin===location.origin&&m){const id=decodeURIComponent(m[1]);if(id!=='home'&&!id.startsWith('~')&&!nav.has(id))nav.set(id,{siteId:id,course:a.textContent.trim()||id});}}catch{}
  }
  let courses=[...nav.values()];
  if(!courses.length)courses=(store()?.snapshot().courses||[]).map(c=>({siteId:c.id,course:c.title}));
  if(!courses.length){
   try{await controller.discovery.courses(abort.signal,{maxPages:4});}catch{}
   if(generation!==epoch)return;
   courses=controller.tree.roots.map(id=>controller.tree.nodes.get(id)).filter(Boolean).map(n=>({siteId:n.site,course:n.name}));
  }
  if(courses.length){await client.roots(courses);rootsDone=true;}
 }
 async function crawl(){
  clearTimeout(timer);timer=0;if(running||departing||!enabled())return;
  const generation=epoch;running=true;abort=new AbortController();notify();
  let again=0;
  try{
   const who=await connect();if(!who||generation!==epoch||!status?.auto)return;
   while(generation===epoch&&!departing&&enabled()){
    const lease=await client.lease();if(!lease.ok||!lease.granted){again=LIMITS.retry;break;}
    const controller=globalThis.AetherDownloads?.get();
    if(!controller||controller.task){again=LIMITS.retry;break;}
    if(await controller.identity()!==who){lockout();break;}
    await registerRoots(controller,generation);if(generation!==epoch)break;
    const next=await client.due();if(!next.ok||generation!==epoch)break;
    let go=true;
    if(next.folders.length)go=await listOne(controller,next.folders[0],generation);
    else if(next.files.length){const meta=descriptor({metadata:next.files[0],course:next.files[0].course,siteId:next.files[0].siteId});go=meta?await exclusive(()=>indexOne(meta,generation)):(await client.mark(next.files[0].id,'failed','Invalid descriptor'),true);}
    else{again=LIMITS.idle;break;}// up to date: look for new or changed files again later
    if(!go||generation!==epoch)break;
    await refresh();await sleep(document.hidden?LIMITS.hiddenPace:LIMITS.pace,generation);
   }
  }catch{again=LIMITS.retry;}
  finally{
   running=false;if(generation===epoch){client.release();await refresh();if(again&&!departing)schedule(again);}
   notify();
  }
 }
 function schedule(delay=LIMITS.startDelay){clearTimeout(timer);if(departing||!enabled())return;timer=setTimeout(()=>{timer=0;crawl();},delay);}

 /* Queries are answered by the worker. The palette renders synchronously, so the last answer is shown
    until the new one arrives, then listeners re-render. */
 function rows(list){return list.map(r=>{const d=descriptor({metadata:r,course:r.course,siteId:r.siteId});return d&&{key:'content:'+r.id,type:'content',title:r.title,course:r.course,siteId:r.siteId,url:r.url,metadata:d,fileType:r.extension,location:r.location,snippet:r.snippet,score:r.score,count:r.count,partial:r.partial,related:r.related,words:r.words,meta:(r.extension||'').toUpperCase()+' · '+r.location+(r.related?' · Related: '+r.words.slice(0,3).join(', '):' · '+r.count+' matching passage'+(r.count===1?'':'s'))+(r.partial?' · Partially indexed':'')};}).filter(Boolean);}
 function ask(key){
  const ticket=++asking,generation=epoch;
  setTimeout(async()=>{
   // A verified connection is reused: session events and the indexer's own checks lock it on any change.
   if(ticket!==asking||generation!==epoch)return;if(!(connected||await connect())||generation!==epoch)return;
   const result=await client.query(key);if(generation!==epoch||!result.ok)return;
   const answer={results:rows(result.results),related:rows(result.related),terms:result.terms||[]};
   answers.set(key,answer);if(answers.size>LIMITS.answers)answers.delete(answers.keys().next().value);if(ticket===asking)lastAnswer=answer;notify();
  },90);
 }
 function lookup(value){const key=String(value||'').trim();if(!key||key.startsWith('>'))return null;const hit=answers.get(key);if(hit){lastAnswer=hit;return hit;}ask(key);return lastAnswer;}
 function query(value){return lookup(value)?.results||[];}
 function related(value){const a=lookup(value);return a?{results:a.related,terms:a.terms}:{results:[],terms:[]};}

 /* A file the student opened in the reader is indexed from the bytes already downloaded, including files
    behind a copyright notice the student accepted there. */
 async function opened(info,result=null){
  if(!result?.bytes||departing)return;const generation=epoch;if(!await connect()||generation!==epoch)return;
  const meta=descriptor({...info,url:info.url||info.u?.href,version:info.version||(info.card&&info.a?globalThis.AetherFileState?.version(info):'')||''});
  if(!meta||!supported.has(meta.extension)||result.bytes.length>ceiling(meta.extension))return;
  if(!abort)abort=new AbortController();
  await exclusive(()=>indexOne(meta,generation,result));await refresh();
 }
 async function setAuto(value){if(!await connect())return;const result=await client.auto(value);if(result.ok){status={...status,auto:result.auto};if(!value){abort?.abort();}else{abort=null;crawl();}}notify();}
 async function clear(){if(!await connect())return;abort?.abort();const result=await client.clear();if(result.ok){await client.auto(false);answers.clear();lastAnswer=null;rootsDone=false;accept({...result,auto:false});}notify();}
 function snapshot(){const s=status||{};return {connected,documents:s.docs||0,files:s.files||0,counts:s.counts||{},folders:s.folders||0,unlisted:s.unlisted||0,notices:s.notices||[],auto:s.auto!==false,running,current,note};}

 document.addEventListener('aether-document-departure',()=>{departing=true;abort?.abort();});
 document.addEventListener('aether-session-change',()=>{lockout();schedule();});document.addEventListener('aether-preview-session-change',()=>{lockout();schedule();});
 window.addEventListener('aether-settings-change',()=>{if(!enabled())lockout();else schedule();});
 window.addEventListener('pagehide',()=>{departing=true;abort?.abort();clearTimeout(timer);observer.disconnect();},{capture:true});
 window.addEventListener('pageshow',e=>{if(!e.persisted)return;departing=false;observe();schedule();});
 const observer=new MutationObserver(()=>{if(!enabled()&&(scope||connected))lockout();});
 function observe(){observer.observe(document.documentElement,{attributes:true,attributeFilter:['class'],subtree:true,childList:true});}observe();
 store()?.subscribe(()=>{const s=store().snapshot();if((scope||connected)&&(s.blocked||scope&&s.scope&&s.scope!==scope))lockout();});
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>schedule(),{once:true});else schedule();
 globalThis.AetherSpotlightContent={LIMITS,supported,descriptor,available,query,related,opened,snapshot,verify,
  restore:()=>connect().then(refresh),refresh,pause:()=>setAuto(false),resume:()=>setAuto(true),clear,crawl,
  setSource(fn){source=fn;},subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn);}};
})();
