/* Pauses Aether's background document index in test browsers, unless AETHER_INDEXING=on. Wraps
   chromium.launchPersistentContext once per process; contexts without the extension are left alone. */
const playwright=require('playwright');
async function pause(context){
 const isAether=worker=>/^chrome-extension:\/\/[^/]+\/src\/spotlight-cache-worker\.js$/.test(worker.url());
 const worker=context.serviceWorkers().find(isAether)||await context.waitForEvent('serviceworker',{predicate:isAether,timeout:30000});
 for(let i=0;i<200;i++){if(await worker.evaluate(()=>!!self.AetherContentIndex).catch(()=>false))break;await new Promise(r=>setTimeout(r,25));}
 await worker.evaluate(()=>self.AetherContentIndex.preset(false));
}
if(process.env.AETHER_INDEXING!=='on'&&!playwright.chromium.__aetherIndexPaused){
 const launch=playwright.chromium.launchPersistentContext.bind(playwright.chromium);
 playwright.chromium.launchPersistentContext=async(profile,options={})=>{
  const context=await launch(profile,options);
  if((options.args||[]).some(a=>String(a).startsWith('--load-extension=')))await pause(context);
  return context;
 };
 playwright.chromium.__aetherIndexPaused=true;
}
module.exports={pause};
