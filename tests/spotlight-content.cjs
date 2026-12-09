process.env.AETHER_INDEXING='on';
/* Automatic document index. Fictional documents, intercepted LMS GETs, real unpacked extension. */
const {chromium}=require('playwright'),JSZip=require('jszip');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const root=path.resolve(process.env.AETHER_EXTENSION||path.join(__dirname,'..')),{fixture,origin,route}=require(path.join(root,'tests/fixtures.cjs'));
const out=process.env.AETHER_REPORT_DIR||path.join(root,'reports/fulltext');fs.mkdirSync(out,{recursive:true});
const folders=new Map([['/group/cs200/',new Map()],['/group/cs200/week2/',new Map()]]),requests=[],errors=[];let user='fictional-content-A',accepted=false;
const at=(folder,name)=>folders.get(folder).get(name);
async function modified(name,change){const z=await JSZip.loadAsync(fs.readFileSync(path.join(root,'tests/data',name)));await change(z);return z.generateAsync({type:'nodebuffer',compression:'DEFLATE'});}
// Tiny valid two-page PDF, using the same self-contained approach as fixtures.cjs.
function pdf(texts){
 let s='%PDF-1.4\n',offsets=[0];const stream=t=>`<< /Length ${t.length} >>\nstream\n${t}\nendstream`;
 const objs=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>',...['6','7'].map(n=>'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 500] /Resources << /Font << /F1 5 0 R >> >> /Contents '+n+' 0 R >>'),'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',...texts.map(t=>stream('BT /F1 14 Tf 40 420 Td ('+t+') Tj ET'))];
 objs.forEach((o,i)=>{offsets.push(Buffer.byteLength(s));s+=`${i+1} 0 obj\n${o}\nendobj\n`;});const x=Buffer.byteLength(s);s+=`xref\n0 8\n0000000000 65535 f \n${offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')}trailer\n<< /Size 8 /Root 1 0 R >>\nstartxref\n${x}\n%%EOF`;return Buffer.from(s);
}
async function fixtures(){
 const add=(folder,name,d)=>folders.get(folder).set(name,{version:'2026-12-01T10:00:00Z',...d});const top='/group/cs200/',week='/group/cs200/week2/';
 add(top,'kubernetes-intro.pdf',{type:'application/pdf',bytes:pdf(['Kubernetes orchestrates containers across a cluster','Kubernetes pods group docker containers and kubernetes services expose pods'])});
 add(top,'docker-basics.pdf',{type:'application/pdf',bytes:pdf(['Docker images build containers for pods','Pods share docker networking inside a node'])});
 add(top,'seminar.docx',{bytes:await modified('preview.docx',async z=>z.file('word/document.xml',(await z.file('word/document.xml').async('string')).replace('Fictional Word preview text.','Kubernetes clusters schedule fictional workloads.').replace('Discussion','vector clocks in a table')))});
 add(top,'slides.pptx',{bytes:await modified('preview.pptx',async z=>{z.file('ppt/slides/slide1.xml',(await z.file('ppt/slides/slide1.xml').async('string')).replace('Static lecture preview','Azure Blob Storage lecture'));z.file('ppt/slides/slide2.xml',(await z.file('ppt/slides/slide2.xml').async('string')).replace('First example','vector clocks'));z.file('ppt/slides/slide3.xml',(await z.file('ppt/slides/slide3.xml').async('string')).replace('<p:sld ','<p:sld show="0" ').replace('Final slide','HIDDENSLIDESECRET'));})});
 add(week,'orchestration.pptx',{bytes:await modified('preview.pptx',async z=>{z.file('ppt/slides/slide1.xml',(await z.file('ppt/slides/slide1.xml').async('string')).replace('Static lecture preview','Kubernetes deployment rollout'));})});
 add(top,'workbook.xlsx',{bytes:await modified('preview.xlsx',async z=>{let s=await z.file('xl/worksheets/sheet1.xml').async('string');s=s.replace('<sheetData>','<cols><col min="3" max="3" hidden="1"/></cols><sheetData>').replace('Topic','vector clocks').replace('</row>','<c r="C1" t="inlineStr"><is><t>HIDDENCOLUMNSECRET</t></is></c></row>').replace('</sheetData>','<row r="4" hidden="1"><c r="A4" t="inlineStr"><is><t>HIDDENROWSECRET</t></is></c></row></sheetData>');z.file('xl/worksheets/sheet1.xml',s);})});
 add(top,'notes.txt',{type:'text/plain',bytes:Buffer.from('Fictional introduction\nVector clocks explain the causal order.\n<script>window.contentInjected=true</script><form action="/fictional"><input type=password></form>')});
 add(top,'table.csv',{type:'text/csv',bytes:Buffer.from('topic,value\nAzure Blob Storage,17\n')});
 add(top,'scanned.pdf',{type:'application/pdf',bytes:pdf(['',''])});
 add(top,'encrypted.pdf',{type:'application/pdf',bytes:fs.readFileSync(path.join(root,'tests/data/fulltext-encrypted.pdf'))});
 add(top,'copyright.txt',{copyright:true,type:'text/plain',bytes:Buffer.from('Consented fictional copyright concept')});
 add(top,'denied.txt',{denied:true});add(top,'too-big.docx',{huge:true});add(top,'malformed.docx',{bytes:Buffer.from('PK damaged fictional archive')});
 const malicious=new JSZip();malicious.file('word/document.xml','<!DOCTYPE root [<!ENTITY x SYSTEM "https://example.invalid/entity">]><root>&x;</root>');add(top,'unsafe.docx',{bytes:await malicious.generateAsync({type:'nodebuffer',compression:'DEFLATE'})});
 const bomb=new JSZip();bomb.file('word/document.xml','X'.repeat(9*1024**2));add(top,'expanded.docx',{bytes:await bomb.generateAsync({type:'nodebuffer',compression:'DEFLATE'})});
 add(top,'picture.png',{bytes:Buffer.from('unsupported')});
}
const listing=id=>{const items=[...(folders.get(id)||new Map())].map(([name,d])=>({resourceId:id+name,title:name,mimeType:d.type||'application/octet-stream',modified:d.version}));for(const f of folders.keys())if(f!==id&&f.startsWith(id)&&!f.slice(id.length,-1).includes('/'))items.push({resourceId:f,title:f.split('/').at(-2),mimeType:''});return items;};
(async()=>{
 await fixtures();const ctx=await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(),'aether-content-')),{channel:'chromium',executablePath:process.env.AETHER_CHROMIUM,headless:true,ignoreDefaultArgs:['--disable-extensions'],args:[`--disable-extensions-except=${root}`,`--load-extension=${root}`],viewport:{width:1440,height:1000},reducedMotion:'reduce'});
 try{
  await ctx.route('https://**/*',async r=>{
   const req=r.request(),u=new URL(req.url());requests.push({url:u.href,method:req.method(),at:Date.now()});assert.equal(req.method(),'GET');if(u.origin!==origin)return r.abort();
   if(u.pathname==='/direct/session/current.json')return r.fulfill({json:{userId:user}});
   if(u.pathname==='/direct/site.json')return r.fulfill({json:{site_collection:[{id:'cs200',title:'Fictional Cloud Computing',type:'course'}]}});
   if(u.pathname.startsWith('/direct/calendar/'))return r.fulfill({json:{calendar_collection:[]}});
   if(u.pathname.startsWith('/direct/announcement/'))return r.fulfill({json:{announcement_collection:[]}});
   if(u.pathname.startsWith('/direct/content/resources/')){const id=decodeURIComponent(u.pathname.slice('/direct/content/resources'.length).replace(/\.json$/,''))+'/';return r.fulfill({json:{content_collection:[{resourceId:id,resourceChildren:listing(id)}]}});}
   if(u.pathname==='/access/accept'){accepted=true;return r.fulfill({status:200,body:'Accepted fictional notice'});}
   if(u.pathname.startsWith('/access/content/')){
    const id=decodeURIComponent(u.pathname.slice('/access/content'.length)),folder=id.slice(0,id.lastIndexOf('/')+1),name=id.slice(folder.length),d=folders.get(folder)?.get(name);if(!d)return r.fulfill({status:404});
    if(d.denied)return r.fulfill({status:403});if(d.huge)return r.fulfill({headers:{'content-length':String(9*1024**2)},body:'oversize'});
    if(d.copyright&&!accepted){const ref=id.replace(/^\/group/,'/content/group'),accept='/access/accept?'+new URLSearchParams({ref,url:ref});return r.fulfill({contentType:'text/html',body:`<!doctype html><html><body>Fictional copyright terms <a href="${accept.replaceAll('&','&amp;')}">Yes</a></body></html>`});}
    return r.fulfill({contentType:d.type||'application/octet-stream',body:d.bytes}).catch(()=>{});
   }
   if(u.pathname.startsWith('/portal')||u.pathname.startsWith('/tool/'))return r.fulfill({contentType:'text/html',body:fixture(u.href)});
   return r.fulfill({status:404});
  });
  const page=await ctx.newPage();page.setDefaultTimeout(12000);page.on('pageerror',e=>errors.push(e.message));
  const isolated=async expression=>{const cdp=await ctx.newCDPSession(page),worlds=[];cdp.on('Runtime.executionContextCreated',e=>worlds.push(e.context));await cdp.send('Runtime.enable');const main=(await cdp.send('Page.getFrameTree')).frameTree.frame.id;try{for(const w of worlds){if(w.auxData?.frameId!==main)continue;const p=await cdp.send('Runtime.evaluate',{contextId:w.id,expression:'typeof AetherSpotlightContent!=="undefined"',returnByValue:true});if(p.result.value){const r=await cdp.send('Runtime.evaluate',{contextId:w.id,expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;}}throw Error('Content isolated world unavailable');}finally{await cdp.detach();}};
  const snap=()=>isolated('AetherSpotlightContent.snapshot()');
  const settled=async(label,limit=90000)=>{const deadline=Date.now()+limit;let s;while(Date.now()<deadline){s=await snap().catch(()=>null);if(s?.connected&&s.files&&!s.counts.pending&&!s.unlisted&&!s.running)return s;await page.waitForTimeout(250);}assert.fail(label+' did not settle: '+JSON.stringify(s));};
  const search=async q=>(await isolated(`AetherContentIndexClient.query(${JSON.stringify(q)})`));
  const titles=r=>r.results.map(x=>x.title);
  const reads=()=>requests.filter(r=>r.url.includes('/access/content/'));
  const loaded=Date.now();await page.goto(origin+'/portal/site/home');await page.locator('#aether-spotlight-trigger').waitFor();await page.waitForTimeout(2500);
  assert.equal(reads().length,0,'Documents were read during page startup');

  const first=await settled('Initial automatic index');
  console.log('Index counts',first.counts);
  assert(reads()[0].at-loaded>=6000,'Indexing must wait until the page has settled');
  assert.equal(first.counts.indexed,8,'indexed documents');assert.equal(first.counts.empty,1,'scanned.pdf has no text');assert.equal(first.counts.notice,1);assert.equal(first.counts.denied,1);assert.equal(first.counts.unsupported,1);assert.equal(first.counts.large,2,'too-big.docx and the expanded archive');
  assert.equal(first.counts.failed,3,'encrypted, malformed and unsafe files fail safely');assert(first.folders>=2,'course root and its week2 subfolder');assert.equal(reads().filter(r=>r.url.endsWith('picture.png')).length,0,'Unsupported files are never downloaded');
  console.log('PASS every course folder is listed and every supported file is read once, in the background, after startup');

  const kube=await search('kubernetes');
  assert.deepEqual(new Set(titles(kube)),new Set(['kubernetes-intro.pdf','seminar.docx','orchestration.pptx']));assert.equal(kube.results[0].title,'kubernetes-intro.pdf','Most mentions rank first');
  assert.equal(kube.results.find(r=>r.title==='orchestration.pptx').location,'Slide 1');assert.match(kube.results[0].snippet,/Kubernetes/);
  assert(kube.terms.includes('docker')||kube.terms.includes('pods'),'Related terms come from the matching documents: '+kube.terms);assert(kube.related.some(r=>r.title==='docker-basics.pdf'),'Related documents mention the shared terms');
  assert.deepEqual(titles(await search('kubernetes clusters')).slice(0,2).sort(),['kubernetes-intro.pdf','seminar.docx'],'Stems match cluster and clusters');
  assert(titles(await search('kuber')).includes('orchestration.pptx'),'A word still being typed matches by prefix');
  assert(titles(await search('kubernets')).includes('kubernetes-intro.pdf'),'A misspelt word matches the closest indexed word');
  assert.deepEqual(titles(await search('causal relationships')),['notes.txt'],'Documents with some of the words still appear');assert.equal(titles(await search('kubernetes docker'))[0],'kubernetes-intro.pdf','Documents with every word rank first');assert.equal((await search('causal order')).results[0].title,'notes.txt');assert.equal((await search('causal order')).results[0].location,'Line 2');
  assert.equal((await search('Azure Blob Storage')).results.find(r=>r.title==='slides.pptx').location,'Slide 1');assert.equal((await search('42')).results[0].location,'Overview · B2');
  for(const q of ['HIDDENSLIDESECRET','HIDDENCOLUMNSECRET','HIDDENROWSECRET','Hidden fixture cell','SUM 20','Consented fictional']){const r=await search(q);assert(!r.results.some(x=>x.title==='copyright.txt'||x.snippet.toLowerCase().includes(q.toLowerCase())),q);}
  console.log('PASS whole-document ranking, stems, prefixes, typos, related documents and hidden-content exclusion');

  const palette=page.locator('#aether-spotlight'),query=page.locator('#ae-spot-input');
  await page.locator('#aether-spotlight-trigger').click();await page.getByRole('button',{name:'Cancel discovery',exact:true}).waitFor({state:'hidden'});
  // Spotlight's own metadata discovery continues after opening; wait for the network to go quiet first.
  for(let n=-1;n!==requests.length;){n=requests.length;await page.waitForTimeout(2000);}const before=requests.length;await query.fill('kubernetes');
  await page.locator('.ae-spot-option',{hasText:'orchestration.pptx'}).waitFor();await page.locator('.ae-spot-related-head').waitFor();
  assert(await page.locator('.ae-spot-snippet mark').count());{const extra=requests.slice(before);assert.equal(extra.length,0,'Queries must not fetch: '+extra.length+' '+[...new Set(extra.map(r=>r.url))].join(' ')+' '+JSON.stringify(await snap()));}
  await page.screenshot({path:path.join(out,'content-original.png')});
  await page.getByRole('button',{name:'Document index',exact:true}).click();await page.getByText(/Up to date · 8 documents searchable/).waitFor();
  assert(await page.getByRole('button',{name:'Open in reader',exact:true}).count());await page.screenshot({path:path.join(out,'index-panel.png')});
  await page.setViewportSize({width:390,height:844});assert(await palette.evaluate(e=>e.getBoundingClientRect().right<=innerWidth));await page.setViewportSize({width:1440,height:1000});
  await page.getByRole('button',{name:'Open in reader',exact:true}).first().click();await page.getByRole('button',{name:'Yes, accept and preview',exact:true}).click();await page.getByText('Consented fictional copyright concept',{exact:false}).waitFor();
  for(let i=0;i<60&&!titles(await search('Consented')).includes('copyright.txt');i++)await page.waitForTimeout(100);assert.equal((await search('Consented fictional')).results[0].title,'copyright.txt');assert(accepted);
  await page.keyboard.press('Escape');
  console.log('PASS palette results with snippets and related heading, index panel, narrow layout, notice files indexed after the student accepts in the reader');

  // Persistence: a new page load reuses the index and reads nothing again.
  const count=reads().length;await page.goto(route('Resources'));await page.locator('.ae-record-card').first().waitFor();await page.waitForTimeout(11000);
  assert.equal(reads().length,count,'Unchanged files are not read again');assert.equal(titles(await search('kubernetes')).length,3);
  // A changed file is read again, a removed one disappears, a new one is added: force the folders to be listed again.
  at('/group/cs200/','notes.txt').version='2026-12-05T09:00:00Z';at('/group/cs200/','notes.txt').bytes=Buffer.from('Lamport timestamps replace the old notes.');folders.get('/group/cs200/').delete('docker-basics.pdf');
  folders.get('/group/cs200/week2/').set('helm.txt',{type:'text/plain',version:'2026-12-05T09:00:00Z',bytes:Buffer.from('Helm charts package kubernetes applications.')});
  await ctx.serviceWorkers()[0].evaluate(()=>new Promise((resolve,reject)=>{const r=indexedDB.open('aether-content-index');r.onsuccess=()=>{const t=r.result.transaction('folders','readwrite'),s=t.objectStore('folders');s.getAll().onsuccess=e=>{for(const f of e.target.result)s.put({...f,listedAt:1});};t.oncomplete=()=>{r.result.close();resolve();};t.onerror=()=>reject(t.error);};}));
  await isolated('AetherSpotlightContent.crawl()');await settled('Refresh after changes');
  const again=reads().slice(count).map(r=>decodeURIComponent(r.url.split('/').pop()));assert.deepEqual(again.sort(),['helm.txt','notes.txt'],'Only changed and new files are read');
  assert.equal((await search('lamport')).results[0].title,'notes.txt');assert.equal((await search('causal order')).results.length,0);assert(!titles(await search('docker')).includes('docker-basics.pdf'));assert(titles(await search('kubernetes')).includes('helm.txt'));
  console.log('PASS the index survives page loads; only new or changed files are read again and removed files leave the index');

  // The LMS page cannot see the index; text is not in chrome.storage either.
  assert.equal(await page.evaluate(()=>indexedDB.databases().then(d=>d.length)),0);
  assert(await isolated("new Promise(resolve=>chrome.storage.local.get(null,v=>resolve(!/kubernetes|Lamport|Vector clocks/i.test(JSON.stringify(v)))))"));
  const stranger=await ctx.serviceWorkers()[0].evaluate(async()=>{const r=await AetherContentIndex.state();return r.account.length===64&&!/fictional/.test(r.account);});assert(stranger,'Index is keyed by a hash of the account, not the user id');
  // Pause and clear.
  await isolated('AetherSpotlightContent.pause()');assert.equal((await snap()).auto,false);
  await page.locator('#aether-spotlight-trigger').click();await page.getByRole('button',{name:'Document index',exact:true}).click();await page.getByText(/Indexing paused/).waitFor();
  await page.getByRole('button',{name:'Clear index',exact:true}).click();await page.getByRole('button',{name:'Delete index',exact:true}).click();
  for(let i=0;i<40&&(await snap()).documents;i++)await page.waitForTimeout(100);assert.equal((await snap()).documents,0);assert.equal((await search('kubernetes')).results.length,0);assert.equal((await snap()).auto,false,'Clearing leaves indexing paused');
  const idle=reads().length;await page.keyboard.press('Escape');await page.reload();await page.locator('#aether-spotlight-trigger').waitFor();await page.waitForTimeout(10000);assert.equal(reads().length,idle,'Paused indexing reads nothing');
  await isolated('AetherSpotlightContent.resume()');await settled('Index after resume');assert.equal(titles(await search('kubernetes')).length,4);
  // A different account wipes the index before anything is shown to it.
  user='fictional-content-B';await page.reload();await page.locator('#aether-spotlight-trigger').waitFor();
  await isolated('AetherSpotlightContent.restore()');const other=await search('kubernetes');assert.equal(other.ok,true,JSON.stringify(other));assert.equal(other.results.length,0,'Another account sees nothing');assert.equal((await snap()).documents,0);
  assert(!requests.some(r=>new URL(r.url).origin!==origin));assert(!requests.some(r=>r.method!=='GET'));assert.equal(await page.evaluate(()=>window.contentInjected),undefined);assert.deepEqual(errors,[]);
  console.log('PASS page cannot read the index, account-hashed scope, pause, clear, resume, account switch wipes, GET-only and no external requests');
 }finally{await ctx.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
