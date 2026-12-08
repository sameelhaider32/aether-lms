/* Document index panel inside Spotlight: progress of the automatic index, pause/resume, clear, and the
   files that need the student (copyright notices). */
(() => {
 'use strict';const service=globalThis.AetherSpotlightContent;if(!service)return;
 const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const button=(text,fn)=>{const n=el('button',text);n.type='button';n.onclick=fn;return n;};
 const plural=(n,word)=>n+' '+word+(n===1?'':'s');
 function mount(dialog,preview){
  const panel=el('section');panel.className='ae-content-panel';panel.hidden=true;panel.setAttribute('aria-label','Document index');
  const heading=el('div');heading.className='ae-content-heading';heading.append(el('strong','Document index'),button('Back to search',()=>show(false)));
  const note=el('p','Aether reads the documents in your course Resources in the background, one at a time, so Spotlight can search inside them. The text stays on this computer in Aether’s own storage; the LMS page cannot read it. Only new or changed files are read again. Signing in as a different account clears it.');
  const progress=el('p');progress.className='ae-content-progress';progress.setAttribute('role','status');progress.setAttribute('aria-live','polite');
  const meter=el('progress');meter.className='ae-content-meter';meter.max=1;meter.value=0;meter.setAttribute('aria-label','Documents indexed');
  const detail=el('p');detail.className='ae-content-detail';
  const actions=el('div');actions.className='ae-content-actions';
  const toggle=button('Pause indexing',()=>{const s=service.snapshot();if(s.auto)service.pause();else service.resume();});toggle.dataset.contentToggle='';
  const clear=button('Clear index',()=>{if(confirmClear.hidden){confirmClear.hidden=false;return;}});clear.dataset.contentClear='';
  const confirmClear=el('div');confirmClear.className='ae-content-confirm';confirmClear.hidden=true;
  confirmClear.append(el('span','Delete all indexed text from this computer? Indexing is paused afterwards.'),button('Delete index',()=>{confirmClear.hidden=true;service.clear();}),button('Keep',()=>{confirmClear.hidden=true;}));
  actions.append(toggle,clear);
  const notices=el('div');notices.className='ae-content-notices';
  panel.append(heading,note,progress,meter,detail,actions,confirmClear,notices);dialog.insertBefore(panel,dialog.querySelector('.ae-spot-footer'));
  function update(){
   const s=service.snapshot(),c=s.counts,readable=(c.indexed||0)+(c.partial||0),waiting=c.pending||0,done=s.files-waiting;
   toggle.textContent=s.auto?'Pause indexing':'Resume indexing';toggle.disabled=!s.connected;clear.disabled=!s.connected;
   meter.max=Math.max(1,s.files);meter.value=done;meter.hidden=!s.files;
   progress.textContent=!s.connected?'Verifying your session before the index is available…'
    :s.current?`${s.current.phase} ${s.current.title} · ${plural(readable,'document')} searchable`
    :!s.auto?`Indexing paused · ${plural(readable,'document')} searchable`
    :waiting||s.unlisted?`Waiting to continue · ${plural(readable,'document')} searchable · ${waiting} to read`
    :s.files?`Up to date · ${plural(readable,'document')} searchable`:'Looking for course documents…';
   const skipped=[[c.notice,'behind a copyright notice'],[c.large,'too large'],[c.unsupported,'unsupported type'],[c.empty,'no readable text (scanned or image-only)'],[c.denied,'not accessible'],[c.failed,'unreadable'],[c.limit,'over the index limit']].filter(([n])=>n);
   detail.textContent=`${s.files} files found in ${plural(s.folders,'folder')}${s.unlisted?` · ${s.unlisted} folders not checked yet`:''}`+(skipped.length?' · '+skipped.map(([n,t])=>n+' '+t).join(' · '):'');
   notices.replaceChildren();
   if(s.notices.length){
    notices.append(el('p','These files are behind a copyright notice. Open one, accept the notice in the reader, and it is indexed from the copy you opened:'));
    const list=el('ul');for(const f of s.notices.slice(0,20)){const li=el('li',f.title+' · '+f.course+' ');const meta=service.descriptor({metadata:f,course:f.course,siteId:f.siteId});if(meta)li.append(button('Open in reader',()=>preview(meta)));list.append(li);}notices.append(list);
   }
  }
  function show(value=!panel.hidden){panel.hidden=!value;if(value){dialog.dataset.contentPanel='true';service.refresh?.();update();panel.scrollTop=0;toggle.focus({preventScroll:true});}else{delete dialog.dataset.contentPanel;dialog.querySelector('.ae-spot-input')?.focus();}}
  const unsubscribe=service.subscribe(update);update();
  return {panel,show(){show(panel.hidden);},dispose(){unsubscribe();}};
 }
 globalThis.AetherSpotlightContentUI={mount};
})();
