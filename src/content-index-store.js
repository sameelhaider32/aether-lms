/* Document index kept on this computer, in IndexedDB of the extension's own origin (the LMS page cannot
   read it). One account at a time: a different account wipes it, sign-out only locks it because every
   request must present the verified account. Stores the course file list, each file's indexing state,
   extracted text in passages, and an inverted index with term frequencies for BM25 ranking.
   Loaded by the background worker after content-search-core.js. */
(() => {
 'use strict';
 const C = self.AetherContentSearchCore, DB = 'aether-content-index', ORIGIN = 'https://lms.lums.edu.pk';
 const HOUR = 3600000;
 const LIMITS = Object.freeze({ docs: 5000, docChars: 200000, docChunks: 400, chunk: 800, step: 600, chunkHits: 8, top: 60, folderAge: 6 * HOUR, retryAge: 12 * HOUR, attempts: 3, results: 60, related: 10, prefixes: 12, typos: 4 });
 const SUPPORTED = new Set('pdf docx pptx xlsx txt md markdown csv json log py js ts jsx tsx java c cpp h hpp css html xml yml yaml sql sh r rb go rs ipynb'.split(' '));
 const ceiling = ext => ext === 'pdf' ? 12 * 1024 ** 2 : ['docx', 'pptx', 'xlsx'].includes(ext) ? 8 * 1024 ** 2 : 128 * 1024;
 const STATES = ['pending', 'indexed', 'partial', 'empty', 'notice', 'denied', 'failed', 'large', 'unsupported', 'limit'];
 let opening = null, lease = null;

 function open() {
  return opening ||= new Promise((resolve, reject) => {
   const request = indexedDB.open(DB, 1);
   request.onupgradeneeded = () => {
    const db = request.result; db.createObjectStore('meta');
    db.createObjectStore('files', { keyPath: 'id' }).createIndex('state', 'state');
    db.createObjectStore('folders', { keyPath: 'id' });
    db.createObjectStore('docs', { keyPath: 'num' });
    db.createObjectStore('chunks', { keyPath: ['num', 'i'] });
    db.createObjectStore('postings', { keyPath: 'term' });
   };
   request.onsuccess = () => { const db = request.result; db.onversionchange = () => { db.close(); opening = null; }; resolve(db); };
   request.onerror = () => { opening = null; reject(request.error); };
  });
 }
 const ask = request => new Promise((resolve, reject) => { request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
 async function run(stores, mode, work) {
  const db = await open(), t = db.transaction(stores, mode);
  const finished = new Promise((resolve, reject) => { t.oncomplete = resolve; t.onerror = t.onabort = () => reject(t.error || Error('Index transaction failed.')); });
  let value;
  try { value = await work(t); } catch (error) { try { t.abort(); } catch {} await finished.catch(() => {}); throw error; }
  await finished; return value;
 }
 const ALL = ['meta', 'files', 'folders', 'docs', 'chunks', 'postings'];
 const fresh = (account, auto = true) => ({ schema: 1, account, token: crypto.randomUUID(), auto, nextNum: 1, docs: 0, totalLen: 0, revision: 0 });
 async function state(t) { return (await ask(t.objectStore('meta').get('state'))) || null; }
 const prefix = id => IDBKeyRange.bound(id, id + '￿');

 function clean(meta) {
  if (!meta || typeof meta.id !== 'string' || meta.id.length > 4096 || !/^\/group\/[^/]+\/.+[^/]$/.test(meta.id) || /[\\\u0000-\u001f]/.test(meta.id) || meta.id.split('/').some(v => v === '.' || v === '..')) throw Error('Invalid file descriptor.');
  const u = new URL(meta.url); if (u.origin !== ORIGIN || u.search || u.hash || u.username || u.password || decodeURIComponent(u.pathname) !== '/access/content' + meta.id) throw Error('Invalid file URL.');
  const out = { id: meta.id, url: u.href, siteId: meta.id.split('/')[2], parent: meta.id.slice(0, meta.id.lastIndexOf('/') + 1) };
  for (const [key, max] of Object.entries({ title: 300, extension: 12, version: 160, course: 300, mime: 180 })) out[key] = String(meta[key] || '').slice(0, max);
  out.extension = out.extension.toLowerCase(); out.size = Number.isSafeInteger(meta.size) && meta.size >= 0 ? meta.size : null;
  return out;
 }
 function folderId(id) { if (typeof id !== 'string' || id.length > 4096 || !/^\/group\/[^/]+\/(?:.+\/)?$/.test(id) || /[\\\u0000-\u001f]/.test(id) || id.split('/').some(v => v === '.' || v === '..')) throw Error('Invalid folder.'); return id; }

 async function removeDoc(t, num, s) {
  const docs = t.objectStore('docs'), postings = t.objectStore('postings'), doc = await ask(docs.get(num)); if (!doc) return;
  for (const term of doc.terms) {
   const row = await ask(postings.get(term)); if (!row) continue;
   row.list = row.list.filter(entry => entry[0] !== num); row.df = row.list.length;
   if (row.df) postings.put(row); else postings.delete(term);
  }
  t.objectStore('chunks').delete(IDBKeyRange.bound([num, 0], [num, Infinity])); docs.delete(num);
  s.docs = Math.max(0, s.docs - 1); s.totalLen = Math.max(0, s.totalLen - doc.len);
 }
 async function removeFiles(t, range, s, only = null) {
  const files = t.objectStore('files'), list = await ask(files.getAll(range));
  for (const file of list) { if (only && !only(file)) continue; if (file.num) await removeDoc(t, file.num, s); files.delete(file.id); }
 }

 async function connect(account, auto) {
  return run(ALL, 'readwrite', async t => {
   let s = await state(t);
   if (!s || s.account !== account) { const preset = await ask(t.objectStore('meta').get('preset')); for (const name of ALL) t.objectStore(name).clear(); s = fresh(account, s ? s.auto : preset ? preset.auto : auto !== false); if (preset) t.objectStore('meta').put(preset, 'preset'); }
   t.objectStore('meta').put(s, 'state'); return s;
  });
 }
 async function wipe(account) {
  return run(ALL, 'readwrite', async t => { const old = await state(t), preset = await ask(t.objectStore('meta').get('preset')), s = fresh(account || old?.account || '', old ? old.auto : true); for (const name of ALL) t.objectStore(name).clear(); if (preset) t.objectStore('meta').put(preset, 'preset'); t.objectStore('meta').put(s, 'state'); return s; });
 }
 /* Starting state of indexing for an index that does not exist yet. Used by test fixtures, which pause
    background indexing for suites that test other features; not reachable from content scripts. */
 async function preset(auto) { return run(['meta'], 'readwrite', async t => { t.objectStore('meta').put({ auto: auto !== false }, 'preset'); const s = await state(t); if (s) { s.auto = auto !== false; t.objectStore('meta').put(s, 'state'); } }); }
 async function setAuto(value) { return run(['meta'], 'readwrite', async t => { const s = await state(t); s.auto = value === true; t.objectStore('meta').put(s, 'state'); return s; }); }

 async function roots(list) {
  return run(['folders'], 'readwrite', async t => {
   const folders = t.objectStore('folders');
   for (const root of list.slice(0, 250)) {
    let id; try { id = folderId('/group/' + String(root?.siteId || '') + '/'); if (id.split('/').length !== 4) throw Error(); } catch { continue; }
    const old = await ask(folders.get(id));
    folders.put({ id, siteId: id.split('/')[2], course: String(root.course || old?.course || '').slice(0, 300), parent: '', listedAt: old?.listedAt || 0, failedAt: old?.failedAt || 0 });
   }
  });
 }
 /* One folder listing from Sakai. New or changed files become pending; when the listing is complete,
    files and folders that disappeared are removed with their text. */
 async function listing(message) {
  const id = folderId(message.folder), complete = message.complete === true, now = Date.now();
  const safe = fn => value => { try { return fn(value); } catch { return null; } };
  const files = (Array.isArray(message.files) ? message.files : []).slice(0, 2000).map(safe(clean)).filter(f => f && f.parent === id);
  const children = (Array.isArray(message.folders) ? message.folders : []).slice(0, 2000).map(safe(folderId)).filter(f => f && f !== id &&f.startsWith(id) && !f.slice(id.length, -1).includes('/'));
  return run(ALL, 'readwrite', async t => {
   const s = await state(t), folderStore = t.objectStore('folders'), fileStore = t.objectStore('files'), folder = await ask(folderStore.get(id));
   if (!folder) return { ok: false };
   folderStore.put({ ...folder, listedAt: now, failedAt: 0 });
   for (const child of children) { const old = await ask(folderStore.get(child)); if (!old) folderStore.put({ id: child, siteId: folder.siteId, course: folder.course, parent: id, listedAt: 0, failedAt: 0 }); }
   const seen = new Set(files.map(f => f.id)), kept = new Set(children);
   for (const file of files) {
    const old = await ask(fileStore.get(file.id)), changed = old && old.version && file.version && old.version !== file.version;
    if (!old || changed) {
     const next = !SUPPORTED.has(file.extension) ? 'unsupported' : file.size !== null && file.size > ceiling(file.extension) ? 'large' : 'pending';
     fileStore.put({ ...file, course: file.course || folder.course, state: next, reason: '', attempts: 0, checkedAt: 0, indexedAt: old?.indexedAt || 0, num: old?.num || 0 });
    } else fileStore.put({ ...old, title: file.title || old.title, url: file.url, size: file.size, course: file.course || old.course, version: file.version || old.version });
   }
   if (complete) {
    await removeFiles(t, prefix(id), s, f => f.parent === id && !seen.has(f.id));
    for (const sub of await ask(folderStore.getAll(prefix(id)))) {
     if (sub.parent !== id || kept.has(sub.id)) continue;
     await removeFiles(t, prefix(sub.id), s);
     for (const key of await ask(folderStore.getAllKeys(prefix(sub.id)))) folderStore.delete(key);
    }
   }
   s.revision++; t.objectStore('meta').put(s, 'state'); return { ok: true };
  });
 }
 async function folderFailed(id) { return run(['folders'], 'readwrite', async t => { const store = t.objectStore('folders'), f = await ask(store.get(folderId(id))); if (f) store.put({ ...f, failedAt: Date.now() }); }); }

 /* What to do next: folders that were never listed or are older than six hours first, then pending files,
    then failed files that may be retried. */
 async function due() {
  const now = Date.now();
  return run(['folders', 'files'], 'readonly', async t => {
   const folders = (await ask(t.objectStore('folders').getAll())).filter(f => now - f.listedAt > LIMITS.folderAge && now - (f.failedAt || 0) > LIMITS.folderAge).sort((a, b) => a.listedAt - b.listedAt || a.id.length - b.id.length).slice(0, 3);
   const byState = t.objectStore('files').index('state');
   let files = await ask(byState.getAll(IDBKeyRange.only('pending'), 3));
   if (!files.length) files = (await ask(byState.getAll(IDBKeyRange.only('failed')))).filter(f => f.attempts < LIMITS.attempts && now - f.checkedAt > LIMITS.retryAge).slice(0, 3);
   return { folders: folders.map(f => ({ id: f.id, siteId: f.siteId, course: f.course })), files };
  });
 }
 async function mark(message) {
  const result = STATES.includes(message.state) && !['indexed', 'partial', 'pending'].includes(message.state) ? message.state : 'failed';
  return run(['files'], 'readwrite', async t => {
   const store = t.objectStore('files'), file = await ask(store.get(String(message.id))); if (!file) return { ok: false };
   store.put({ ...file, state: result, reason: String(message.reason || '').slice(0, 160), attempts: (file.attempts || 0) + 1, checkedAt: Date.now() }); return { ok: true };
  });
 }

 /* Splits extracted units into overlapping passages and indexes every passage's words. */
 function analyse(units) {
  const chunks = [], tf = new Map(), hits = new Map(), label = new Map(); let chars = 0, len = 0, partial = false;
  outer: for (const unit of units) {
   const value = String(unit?.text || ''), location = String(unit?.location || 'Document match').slice(0, 160); if (!value.trim()) continue;
   for (let at = 0; at < value.length; at += LIMITS.step) {
    if (chunks.length >= LIMITS.docChunks || chars >= LIMITS.docChars) { partial = true; break outer; }
    const text = value.slice(at, at + Math.min(LIMITS.chunk, LIMITS.docChars - chars)), i = chunks.length; if (!text) break;
    chunks.push({ i, text, location }); chars += text.length;
    // Overlapping passages share 200 characters; only the new part counts toward term frequency.
    const fresh = at === 0 ? text : text.slice(LIMITS.chunk - LIMITS.step);
    for (const { term, word } of C.words(fresh)) { tf.set(term, (tf.get(term) || 0) + 1); len++; if (!label.has(term)) label.set(term, word); }
    for (const { term } of C.words(text)) { const list = hits.get(term) || []; if (list.at(-1) !== i && list.length < LIMITS.chunkHits) { list.push(i); hits.set(term, list); } }
    if (at + LIMITS.chunk >= value.length) break;
   }
  }
  return { chunks, tf, hits, label, len, partial };
 }
 async function put(message) {
  const file = clean(message.file), units = Array.isArray(message.units) ? message.units.slice(0, 2000) : [];
  if (units.reduce((n, u) => n + String(u?.text || '').length, 0) > LIMITS.docChars * 1.5) throw Error('Extraction too large.');
  const a = analyse(units), partial = !!message.partial || a.partial;
  return run(ALL, 'readwrite', async t => {
   const s = await state(t), files = t.objectStore('files'), old = await ask(files.get(file.id)), base = { ...old, ...file, course: file.course || old?.course || '', attempts: 0, checkedAt: Date.now(), reason: '' };
   if (old?.num) await removeDoc(t, old.num, s);
   if (!a.len) { files.put({ ...base, state: 'empty', num: 0 }); t.objectStore('meta').put(s, 'state'); return { ok: true, state: 'empty' }; }
   if (s.docs >= LIMITS.docs) { files.put({ ...base, state: 'limit', num: 0 }); t.objectStore('meta').put(s, 'state'); return { ok: true, state: 'limit' }; }
   const num = s.nextNum++, postings = t.objectStore('postings'), chunks = t.objectStore('chunks');
   const top = [...a.tf].filter(([term]) => term.length >= 3 && !/^\d+$/.test(term)).sort((x, y) => y[1] - x[1]).slice(0, LIMITS.top).map(([term, n]) => [term, n, a.label.get(term)]);
   t.objectStore('docs').put({ num, id: file.id, len: a.len, terms: [...a.tf.keys()], top });
   for (const c of a.chunks) chunks.put({ num, i: c.i, text: c.text, location: c.location });
   for (const [term, n] of a.tf) {
    const row = (await ask(postings.get(term))) || { term, word: a.label.get(term), list: [] };
    row.list.push([num, n, a.len, ...(a.hits.get(term) || [])]); row.df = row.list.length; postings.put(row);
   }
   s.docs++; s.totalLen += a.len; s.revision++;
   const result = partial ? 'partial' : 'indexed';
   files.put({ ...base, state: result, num, indexedAt: Date.now() }); t.objectStore('meta').put(s, 'state');
   return { ok: true, state: result };
  });
 }

 async function status() {
  return run(['meta', 'files', 'folders'], 'readonly', async t => {
   const s = await state(t), counts = {}, byState = t.objectStore('files').index('state');
   for (const name of STATES) counts[name] = await ask(byState.count(IDBKeyRange.only(name)));
   const folders = await ask(t.objectStore('folders').getAll()), now = Date.now();
   const notices = (await ask(byState.getAll(IDBKeyRange.only('notice'), 50))).map(f => ({ id: f.id, url: f.url, title: f.title, course: f.course, siteId: f.siteId, extension: f.extension, version: f.version, mime: f.mime }));
   return { docs: s?.docs || 0, auto: s?.auto !== false, revision: s?.revision || 0, files: Object.values(counts).reduce((a, b) => a + b, 0), counts, folders: folders.length, unlisted: folders.filter(f => !f.listedAt).length, stale: folders.filter(f => now - f.listedAt > LIMITS.folderAge).length, notices };
  });
 }

 /* Ranked search. Each query word may match its exact stem, a prefix while it is still being typed, or a
    close spelling when the exact word is not in the index; documents are ranked by BM25, with documents that
    contain every word ahead of partial matches, then a bonus for the exact phrase and for title words. */
 async function query(message) {
  const parsed = C.parse(message.q), site = typeof message.site === 'string' ? message.site : '';
  if (!parsed.words.length) return { results: [], related: [], terms: [] };
  return run(['meta', 'postings', 'docs', 'chunks', 'files'], 'readonly', async t => {
   const s = await state(t), n = s?.docs || 0; if (!n) return { results: [], related: [], terms: [] };
   const avg = s.totalLen / n, postings = t.objectStore('postings'), groups = [];
   for (const [k, w] of parsed.words.entries()) {
    const alts = [], exact = await ask(postings.get(w.term)); if (exact) alts.push({ row: exact, weight: 1 });
    if (k === parsed.words.length - 1 && parsed.open && w.word.length >= 2 && !/^\d+$/.test(w.word)) {
     const keys = new Set([...await ask(postings.getAllKeys(prefix(w.word), 200)), ...await ask(postings.getAllKeys(prefix(w.term), 200))]); keys.delete(w.term);
     const rows = []; for (const key of keys) rows.push(await ask(postings.get(key)));
     for (const row of rows.filter(Boolean).sort((a, b) => b.df - a.df).slice(0, LIMITS.prefixes)) alts.push({ row, weight: .75 });
    }
    const budget = C.typoBudget(w.word);
    if (!exact && budget && alts.length < 2) {
     const near = [];
     for (const key of await ask(postings.getAllKeys(prefix(w.term[0]), 40000))) { const d = C.distance(w.term, key, budget); if (d <= budget) near.push({ key, d }); }
     near.sort((a, b) => a.d - b.d);
     for (const { key, d } of near.slice(0, LIMITS.typos)) { const row = await ask(postings.get(key)); if (row) alts.push({ row, weight: d === 1 ? .6 : .45 }); }
    }
    groups.push({ word: w, alts });
   }
   const usable = groups.filter(g => g.alts.length).length; if (!usable) return { results: [], related: [], terms: [] };
   const docsFound = new Map();
   for (const [g, group] of groups.entries()) {
    for (const alt of group.alts) {
     const weight = alt.weight * C.idf(n, alt.row.df);
     for (const [num, tf, len, ...chunks] of alt.row.list) {
      let d = docsFound.get(num); if (!d) docsFound.set(num, d = { num, parts: new Map(), chunks: new Map() });
      const score = weight * C.bm25(tf, len, avg), old = d.parts.get(g) || 0; if (score > old) d.parts.set(g, score);
      for (const c of chunks) { const set = d.chunks.get(c) || new Set(); set.add(g); d.chunks.set(c, set); }
     }
    }
   }
   const total = groups.length, files = t.objectStore('files'), docs = t.objectStore('docs'), chunkStore = t.objectStore('chunks');
   const ranked = [...docsFound.values()].map(d => { let score = 0; for (const v of d.parts.values()) score += v; const covered = d.parts.size / total; return { ...d, score: score * (covered === 1 ? 1 : .35 * covered), covered }; }).sort((a, b) => b.score - a.score);
   const shown = [], terms = new Set(groups.flatMap(g => g.alts.map(a => a.row.term))), words = [...new Set(groups.flatMap(g => [g.word.word, ...g.alts.map(a => a.row.word)]))];
   for (const d of ranked) {
    if (shown.length >= LIMITS.results * 2) break;
    const doc = await ask(docs.get(d.num)), file = doc && await ask(files.get(doc.id)); if (!file || site && file.siteId !== site) continue;
    let best = 0, most = -1; for (const [c, set] of d.chunks) if (set.size > most || set.size === most && c < best) { best = c; most = set.size; }
    const chunk = await ask(chunkStore.get([d.num, best])), text = chunk?.text || '';
    let score = d.score; if (total > 1 && C.fold(text).includes(parsed.phrase)) score *= 1.6;
    const title = new Set(C.words(file.title).map(x => x.term)), inTitle = groups.filter(g => g.alts.some(a => title.has(a.row.term))).length; score *= 1 + .3 * inTitle / total;
    shown.push({ num: d.num, file, top: doc.top, score, covered: d.covered, count: d.chunks.size, chunk });
   }
   shown.sort((a, b) => b.score - a.score);
   const results = shown.slice(0, LIMITS.results).map(r => row(r, words, false));
   // Related documents use words the best matches share, learned from this index only.
   let related = [], picked = [];
   if (shown.length && parsed.words.length <= 4) {
    const tops = shown.slice(0, 8).map(r => r.top), dfs = new Map(), candidates = new Set();
    for (const top of tops) for (const [term] of top) if (!terms.has(term)) candidates.add(term);
    for (const term of [...candidates].slice(0, 400)) { const r = await ask(postings.get(term)); if (r) dfs.set(term, r.df); }
    picked = C.related(tops, dfs, n, terms, 6);
    const extra = new Map(), matched = new Set(docsFound.keys());
    for (const p of picked) {
     const r = await ask(postings.get(p.term)), weight = C.idf(n, r.df);
     for (const [num, tf, len, ...chunks] of r.list) {
      if (matched.has(num)) continue; let d = extra.get(num); if (!d) extra.set(num, d = { num, score: 0, words: new Set(), chunks: new Map() });
      d.score += weight * C.bm25(tf, len, avg); d.words.add(r.word || p.word); for (const c of chunks) d.chunks.set(c, (d.chunks.get(c) || 0) + 1);
     }
    }
    const need = picked.length >= 3 ? 2 : 1;
    for (const d of [...extra.values()].filter(d => d.words.size >= need).sort((a, b) => b.score - a.score)) {
     if (related.length >= LIMITS.related) break;
     const doc = await ask(docs.get(d.num)), file = doc && await ask(files.get(doc.id)); if (!file || site && file.siteId !== site) continue;
     let best = 0, most = -1; for (const [c, k] of d.chunks) if (k > most || k === most && c < best) { best = c; most = k; }
     const chunk = await ask(chunkStore.get([d.num, best]));
     related.push(row({ file, chunk, score: d.score, count: d.chunks.size }, [...d.words], true));
    }
   }
   return { results, related, terms: picked.map(p => p.word) };
  });
 }
 function row(r, words, related) {
  const f = r.file, text = r.chunk?.text || '', lower = text.toLocaleLowerCase();
  let first = Infinity; for (const w of words) { const at = w ? lower.indexOf(String(w).toLocaleLowerCase()) : -1; if (at >= 0 && at < first) first = at; }
  const start = Math.max(0, (Number.isFinite(first) ? first : 0) - 90);
  return { id: f.id, url: f.url, title: f.title, extension: f.extension, course: f.course, siteId: f.siteId, version: f.version, mime: f.mime, location: r.chunk?.location || 'Document match', snippet: (start ? '…' : '') + text.slice(start, start + 310) + (start + 310 < text.length ? '…' : ''), score: r.score, count: r.count, partial: f.state === 'partial', related, words: words.slice(0, 12) };
 }

 function claim(tab) { const now = Date.now(); if (lease && lease.tab !== tab && now - lease.at < 45000) return false; lease = { tab, at: now }; return true; }
 function release(tab) { if (lease?.tab === tab) lease = null; }

 self.AetherContentIndex = { LIMITS, SUPPORTED, open, connect, wipe, preset, setAuto, roots, listing, folderFailed, due, mark, put, status, query, claim, release, state: () => run(['meta'], 'readonly', state) };
})();
