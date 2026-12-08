/* Search core for the document index: folding, stop words, a Porter-style stemmer (steps 1a-1c and 5a),
   bounded edit distance, BM25 term weights and related-term selection. Pure functions, no I/O, shared by
   the extension worker (importScripts) and the unit tests. */
(function (scope) {
 'use strict';
 const STOP = new Set(('a an and are as at be been being but by can could did do does doing for from had has have having he her his i if in into is it its '
  + 'me my no nor not of off on once only or other our out over own same she should so some such than that the their them then there these they this '
  + 'those through to too under until up very was we were what when where which while who whom why will with would you your yours about above after again '
  + 'against all am any because before below between both down during each few further here how just more most also may might must shall upon via per '
  + 'etc eg ie use used using one two three').split(' '));
 const fold = s => String(s || '').normalize('NFKC').toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
 const vowel = (w, i) => /[aeiou]/.test(w[i]) || (w[i] === 'y' && i > 0 && !/[aeiou]/.test(w[i - 1]));
 function measure(w) { let m = 0, prev = false; for (let i = 0; i < w.length; i++) { const v = vowel(w, i); if (!v && prev) m++; prev = v; } return m; }
 const hasVowel = w => { for (let i = 0; i < w.length; i++) if (vowel(w, i)) return true; return false; };
 const cvc = w => w.length >= 3 && !vowel(w, w.length - 3) && vowel(w, w.length - 2) && !vowel(w, w.length - 1) && !/[wxy]$/.test(w);
 const doubled = w => w.length >= 2 && w[w.length - 1] === w[w.length - 2] && !vowel(w, w.length - 1);
 /* Conservative English stemming so cluster / clusters / clustering / clustered meet, and cache / caches /
    caching meet. Words with digits, non-ASCII letters or three letters or fewer are left as they are. */
 function stem(word) {
  let w = word; if (w.length <= 3 || !/^[a-z]+$/.test(w)) return w;
  if (w.endsWith('sses')) w = w.slice(0, -2); else if (w.endsWith('ies')) w = w.slice(0, -2); else if (!w.endsWith('ss') && w.endsWith('s')) w = w.slice(0, -1);
  let again = false;
  if (w.endsWith('eed')) { if (measure(w.slice(0, -3)) > 0) w = w.slice(0, -1); }
  else if (w.endsWith('ed') && hasVowel(w.slice(0, -2))) { w = w.slice(0, -2); again = true; }
  else if (w.endsWith('ing') && hasVowel(w.slice(0, -3))) { w = w.slice(0, -3); again = true; }
  if (again) {
   if (/(at|bl|iz)$/.test(w)) w += 'e';
   else if (doubled(w) && !/[lsz]$/.test(w)) w = w.slice(0, -1);
   else if (measure(w) === 1 && cvc(w)) w += 'e';
  }
  if (w.endsWith('y') && hasVowel(w.slice(0, -1))) w = w.slice(0, -1) + 'i';
  if (w.endsWith('e')) { const base = w.slice(0, -1), m = measure(base); if (m > 1 || (m === 1 && !cvc(base))) w = base; }
  return w.length >= 2 ? w : word;
 }
 /* Every indexable word in order, as {term, word}. Stop words and single characters are dropped; numbers stay. */
 function words(text, limit = Infinity) {
  const out = []; if (!text) return out;
  for (const word of fold(text).split(' ')) {
   if (out.length >= limit) break;
   if (!word || word.length > 40 || (word.length < 2 && !/\d/.test(word)) || STOP.has(word)) continue;
   out.push({ term: stem(word), word });
  }
  return out;
 }
 /* Query parsing keeps stop words out but remembers whether the last word may still be typed. */
 function parse(query) {
  const raw = String(query || ''), open = /[\p{L}\p{N}]$/u.test(raw.trim()) && !/\s$/.test(raw);
  const list = words(raw).slice(0, 10), seen = new Set(), unique = [];
  for (const w of list) if (!seen.has(w.term)) { seen.add(w.term); unique.push(w); }
  return { phrase: fold(raw), words: unique, open: open && unique.length > 0 };
 }
 /* Optimal string alignment distance, stopping early once it exceeds max. */
 function distance(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev2 = null, prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
   const row = [i]; let low = i;
   for (let j = 1; j <= b.length; j++) {
    let v = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (prev2 && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
    row.push(v); if (v < low) low = v;
   }
   if (low > max) return max + 1; prev2 = prev; prev = row;
  }
  return prev[b.length];
 }
 const typoBudget = word => word.length >= 8 ? 2 : word.length >= 4 ? 1 : 0;
 const idf = (n, df) => Math.log(1 + (n - df + .5) / (df + .5));
 function bm25(tf, len, avg, k1 = 1.2, b = .75) { return tf * (k1 + 1) / (tf + k1 * (1 - b + b * len / (avg || 1))); }
 /* Related terms: words that several of the best documents share but that are not common across the
    whole index. They come only from the student's own indexed documents. */
 function related(tops, dfs, n, exclude, limit = 6) {
  // tops are the best documents' most frequent terms, best document first. A term counts when several
  // of them share it or one of them repeats it; better-ranked documents and repeated terms weigh more.
  const support = new Map(), weight = new Map(), most = new Map(), label = new Map();
  for (const [rank, top] of tops.entries()) {
   const seen = new Set();
   for (const [term, tf, word] of top) {
    if (exclude.has(term) || seen.has(term) || term.length < 3 || /^\d+$/.test(term)) continue; seen.add(term);
    support.set(term, (support.get(term) || 0) + 1); most.set(term, Math.max(most.get(term) || 0, tf));
    weight.set(term, (weight.get(term) || 0) + (1 + Math.log(tf)) / (1 + rank * .5));
    if (!label.has(term) && word) label.set(term, word);
   }
  }
  const ceiling = Math.max(3, Math.floor(n * .2)), out = [];
  for (const [term, s] of support) {
   const df = dfs.get(term); if (!df || df < 2 || df > ceiling || (s < 2 && most.get(term) < 2)) continue;
   out.push({ term, word: label.get(term) || term, score: weight.get(term) * idf(n, df) });
  }
  return out.sort((a, b) => b.score - a.score || a.term.localeCompare(b.term)).slice(0, limit);
 }
 scope.AetherContentSearchCore = Object.freeze({ STOP, fold, stem, words, parse, distance, typoBudget, idf, bm25, related });
})(typeof globalThis !== 'undefined' ? globalThis : this);
