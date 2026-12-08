/* Background worker: owner of the on-disk document index (content-index-store.js). Only Aether's own
   content script in an LMS portal tab may talk to it, and every request after connect must carry the
   verified account and the index token, so a signed-out or different account reads nothing. */
'use strict';
importScripts('content-search-core.js', 'content-index-store.js');
const ORIGIN = 'https://lms.lums.edu.pk', Index = self.AetherContentIndex;
let serial = Promise.resolve();
const trusted = sender => { try { const u = new URL(sender.url); return sender.id === chrome.runtime.id && sender.frameId === 0 && Number.isInteger(sender.tab?.id) && u.origin === ORIGIN && /^\/+portal(?:\/|$)/.test(u.pathname); } catch { return false; } };
const account = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
// The 1.8 session-only text cache is replaced by the index; drop anything it left behind.
chrome.storage.session.remove?.('aether:v182:content-session').catch?.(() => {});

async function handle(message, sender) {
 const op = message.op, tab = sender.tab.id;
 if (!account(message.account)) throw Error('Authenticated index scope required.');
 if (op === 'connect') { const s = await Index.connect(message.account); return { ok: true, token: s.token, auto: s.auto, ...await Index.status() }; }
 const s = await Index.state();
 if (!s || s.account !== message.account || s.token !== message.token) return { ok: false, stale: true };
 switch (op) {
  case 'status': return { ok: true, ...await Index.status() };
  case 'query': return { ok: true, ...await Index.query({ q: String(message.q || '').slice(0, 300), site: message.site }) };
  case 'lease': return { ok: true, granted: s.auto && Index.claim(tab) };
  case 'release': Index.release(tab); return { ok: true };
  case 'roots': await Index.roots(Array.isArray(message.roots) ? message.roots : []); return { ok: true };
  case 'listing': return Index.listing(message);
  case 'folder-failed': await Index.folderFailed(message.folder); return { ok: true };
  case 'due': return { ok: true, ...await Index.due() };
  case 'put': return Index.put(message);
  case 'mark': return Index.mark(message);
  case 'auto': { const next = await Index.setAuto(message.value === true); if (!next.auto) Index.release(tab); return { ok: true, auto: next.auto }; }
  case 'clear': { Index.release(tab); const next = await Index.wipe(message.account); return { ok: true, token: next.token, auto: next.auto, ...await Index.status() }; }
 }
 throw Error('Unsupported index operation.');
}
chrome.runtime.onMessage.addListener((message, sender, reply) => {
 if (message?.type !== 'aether-content-index' || !trusted(sender)) return false;
 // Queries run beside writes: IndexedDB keeps each one consistent. Writes are serialised.
 const task = message.op === 'query' || message.op === 'status' ? handle(message, sender) : serial.then(() => handle(message, sender));
 if (task !== undefined && message.op !== 'query' && message.op !== 'status') serial = task.catch(() => {});
 task.then(reply, error => reply({ ok: false, error: String(error?.message || 'Index unavailable.').slice(0, 160) }));
 return true;
});
