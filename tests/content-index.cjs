/* Document index: search core in Node, then the background worker in a real Chromium with the unpacked
   extension (IndexedDB, sender checks, account scope, persistence across a browser restart). Fictional data. */
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),vm=require('node:vm');
const {chromium}=require('playwright');
const root=path.resolve(process.env.AETHER_EXTENSION||path.join(__dirname,'..'));
let passed=0;const pass=name=>{passed++;console.log('PASS '+name);};

const scope={};vm.runInNewContext(fs.readFileSync(path.join(root,'src/content-search-core.js'),'utf8'),scope);const C=scope.AetherContentSearchCore;
for(const group of [['cluster','clusters','clustering','clustered'],['cache','caches','caching','cached'],['container','containers'],['compute','computing','computed'],['policy','policies'],['replica','replicas']])
 assert.equal(new Set(group.map(C.stem)).size,1,group.join(' '));
assert.notEqual(C.stem('pods'),C.stem('podcast'));assert.equal(C.stem('k8s'),'k8s');assert.equal(C.stem('día'),'día');assert.equal(C.stem('bus'),'bus');
pass('stemming joins inflections and leaves short, numeric and non-English words alone');
const q=C.parse('The Kubernetes  clu');assert.deepEqual([...q.words].map(w=>w.word),['kubernetes','clu']);assert.equal(q.open,true);assert.equal(C.parse('kubernetes ').open,false);assert.equal(C.parse('the of and').words.length,0);
assert.equal(C.parse(Array.from({length:30},(_,i)=>'word'+i).join(' ')).words.length,10);
assert.equal(C.distance('kubernets','kubernetes',2),1);assert.equal(C.distance('kubrenetes','kubernetes',2),1);assert(C.distance('docker','kubernetes',2)>2);assert.equal(C.typoBudget('pod'),0);
pass('query parsing drops stop words, caps length, knows when the last word is still being typed; bounded typo distance');
const tops=[[['pod',5,'pods'],['contain',4,'containers'],['lectur',3,'lecture']],[['pod',2,'pods'],['lectur',2,'lecture'],['helm',1,'helm']],[['contain',1,'containers'],['lectur',1,'lecture']]];
const dfs=new Map([['pod',3],['contain',4],['lectur',40],['helm',1]]),picked=Array.from(C.related(tops,dfs,40,new Set(['kubernet'])),r=>r.word);
assert.deepEqual(picked,['pods','containers'],'Common words (lecture) and words only in one place (helm) are not related terms');
assert(C.bm25(5,100,100)>C.bm25(1,100,100));assert(C.bm25(2,50,100)>C.bm25(2,400,100));assert(C.idf(100,2)>C.idf(100,60));
pass('related terms come from shared, uncommon words of the best matches; BM25 and IDF behave');

(async()=>{
 const profile=fs.mkdtempSync(path.join(os.tmpdir(),'aether-index-'));
 const launch=()=>chromium.launchPersistentContext(profile,{channel:'chromium',executablePath:process.env.AETHER_CHROMIUM,headless:true,ignoreDefaultArgs:['--disable-extensions'],args:[`--disable-extensions-except=${root}`,`--load-extension=${root}`]});
 const worker=async ctx=>ctx.serviceWorkers()[0]||ctx.waitForEvent('serviceworker');
 let ctx=await launch();
 try{
  let sw=await worker(ctx);
  const result=await sw.evaluate(async()=>{
   const A='a'.repeat(64),B='b'.repeat(64),tab={id:7},portal={id:chrome.runtime.id,frameId:0,tab,url:'https://lms.lums.edu.pk/portal/site/home'};
   const out={};const send=(message,sender=portal)=>handle(message,sender);
   out.trusted=[trusted(portal),trusted({...portal,frameId:2}),trusted({...portal,url:'https://lms.lums.edu.pk/access/content/group/x/a.html'}),trusted({...portal,url:'https://example.invalid/portal'}),trusted({...portal,id:'other'}),trusted({...portal,tab:undefined})];
   out.noAccount=await send({op:'connect',account:'fictional'}).then(()=>'accepted',e=>e.message);
   const a=await send({op:'connect',account:A}),token=a.token;
   out.wrongToken=await send({op:'query',account:A,token:'x',q:'kubernetes'});
   await send({op:'roots',account:A,token,roots:[{siteId:'cs200',course:'Fictional Cloud'},{siteId:'../x',course:'Bad'}]});
   const file=(name,extra={})=>({id:'/group/cs200/'+name,url:'https://lms.lums.edu.pk/access/content/group/cs200/'+encodeURIComponent(name),title:name,extension:name.split('.').pop(),course:'Fictional Cloud',version:'modified:1',...extra});
   out.listing=await send({op:'listing',account:A,token,folder:'/group/cs200/',complete:true,folders:['/group/cs200/week2/','/group/other/'],files:[file('k.pdf'),file('big.pdf',{size:50*1024**2}),file('pic.png'),{...file('evil.pdf'),url:'https://example.invalid/access/content/group/cs200/evil.pdf'},{...file('x.pdf'),id:'/group/cs200/../x.pdf'}]});
   out.due=(await send({op:'due',account:A,token})).files.map(f=>f.title);
   out.status=(await send({op:'status',account:A,token})).counts;
   out.put=await send({op:'put',account:A,token,file:file('k.pdf'),units:[{text:'Kubernetes orchestrates containers. Kubernetes pods.',location:'Page 1'}]});
   out.badPut=await send({op:'put',account:A,token,file:{...file('k.pdf'),url:'https://example.invalid/x'},units:[]}).then(()=>'accepted',e=>e.message);
   out.huge=await send({op:'put',account:A,token,file:file('k.pdf'),units:[{text:'x'.repeat(400000)}]}).then(()=>'accepted',e=>e.message);
   out.query=(await send({op:'query',account:A,token,q:'kubernetes'})).results.map(r=>[r.title,r.location]);
   out.empty=await send({op:'query',account:A,token,q:'the of'});
   out.other=await send({op:'query',account:B,token,q:'kubernetes'});
   const b=await send({op:'connect',account:B});out.afterSwitch=(await send({op:'query',account:B,token:b.token,q:'kubernetes'})).results.length;
   out.oldToken=await send({op:'query',account:A,token,q:'kubernetes'});
   const a2=await send({op:'connect',account:A});await send({op:'roots',account:A,token:a2.token,roots:[{siteId:'cs200',course:'Fictional Cloud'}]});
   await send({op:'listing',account:A,token:a2.token,folder:'/group/cs200/',complete:true,files:[file('k.pdf')],folders:[]});
   await send({op:'put',account:A,token:a2.token,file:file('k.pdf'),units:[{text:'Kubernetes survives restarts.',location:'Page 1'}]});
   out.lease=[(await send({op:'lease',account:A,token:a2.token})).granted,(await send({op:'lease',account:A,token:a2.token},{...portal,tab:{id:8}})).granted];
   await send({op:'release',account:A,token:a2.token});out.leaseAfterRelease=(await send({op:'lease',account:A,token:a2.token},{...portal,tab:{id:8}})).granted;
   const keys=await chrome.storage.session.get(null),local=await chrome.storage.local.get(null);out.storage=JSON.stringify([keys,local]).includes('Kubernetes');
   return out;
  });
  assert.deepEqual(result.trusted,[true,false,false,false,false,false]);assert.match(result.noAccount,/Authenticated/);assert.deepEqual(result.wrongToken,{ok:false,stale:true});
  pass('only Aether\'s own top-level LMS portal frame is trusted; requests need the hashed account and the current token');
  assert.deepEqual(result.due,['k.pdf']);assert.equal(result.status.large,1);assert.equal(result.status.unsupported,1);assert.equal(result.status.pending,1);
  pass('folder listings ignore foreign URLs, path traversal and other courses\' folders; oversize and unsupported files are never queued');
  assert.equal(result.put.state,'indexed');assert.match(result.badPut,/Invalid file URL/);assert.match(result.huge,/too large/);assert.deepEqual(result.query,[['k.pdf','Page 1']]);assert.deepEqual(result.empty.results,[]);
  pass('text is stored and searchable; foreign URLs and oversized extractions are rejected; stop-word queries return nothing');
  assert.deepEqual(result.other,{ok:false,stale:true});assert.equal(result.afterSwitch,0);assert.deepEqual(result.oldToken,{ok:false,stale:true});
  pass('another account cannot read the index, and connecting as another account wipes it and revokes the old token');
  assert.deepEqual(result.lease,[true,false]);assert.equal(result.leaseAfterRelease,true);assert.equal(result.storage,false);
  pass('one tab indexes at a time; no document text in chrome.storage');
  await ctx.close();ctx=await launch();sw=await worker(ctx);
  const restart=await sw.evaluate(async()=>{const s=await AetherContentIndex.state();return {docs:s.docs,found:(await AetherContentIndex.query({q:'restarts'})).results.map(r=>r.title)};});
  assert.deepEqual(restart,{docs:1,found:['k.pdf']});
  pass('the index stays on disk across a Chrome restart');
 }finally{await ctx.close();}
 console.log(passed+'/'+passed+' content index checks passed');
})().catch(error=>{console.error(error);process.exitCode=1;});
