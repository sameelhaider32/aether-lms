# Spotlight document index

Spotlight searches inside your course documents. Type a word such as `kubernetes` and every indexed lecture, handout or spreadsheet that contains it appears, best match first, with the passage and its page, slide, cell or line. Below them, **Related documents** lists files that share the vocabulary of the best matches (for `kubernetes`: files about pods, containers or Docker) even if they never use the word you typed.

## How documents get indexed

While an LMS tab is open and Aether is on, Aether indexes in the background:

1. About eight seconds after a page settles, it registers your courses and lists each course's Resources folders through the same read-only `/direct/content/resources/…json?depth=1` requests the Download Manager uses, one folder at a time.
2. It then reads each supported file once, one at a time with a short pause between files, extracts the text with the packaged helper and stores it in the index.
3. Folders are listed again after six hours. A file whose modification time changed is read again; a file that disappeared leaves the index; unchanged files are never read twice.

Work continues across page loads: anything interrupted by navigation is picked up on the next page. Only one LMS tab indexes at a time. A file you open in the reader is indexed from the bytes already downloaded, so nothing is fetched twice.

Files behind a Sakai copyright notice are never acknowledged automatically. They are listed under **Document index**; open one in the reader, accept the notice yourself, and it is indexed from that copy.

**Document index** in Spotlight shows progress (files found, documents searchable, what is still waiting and why files were skipped), **Pause indexing / Resume indexing**, and **Clear index**, which deletes all indexed text and leaves indexing paused.

## Search

- **Whole-document ranking.** Documents are ranked with BM25 over all of their text: more mentions and shorter documents rank higher, and rare words count more than common ones. Documents that contain every word you typed come before documents that contain some of them. The exact phrase and words in the file name add a bonus.
- **Word forms.** A conservative English stemmer joins `cluster`, `clusters`, `clustering` and `clustered`; `cache`, `caches` and `caching`. Stop words (`the`, `of`, `and`…) are ignored.
- **Typing and typos.** The last word matches by prefix while you type (`kuber` finds Kubernetes). A word that is not in the index matches the closest indexed words (one edit for words of four to seven letters, two for longer words).
- **Related documents.** The words that the best matches share, or that the top match repeats, and that are not common across your whole index, are searched as well. Those documents are shown under a separate heading with the words they share. They come only from your own indexed documents; there is no external model or service.
- Queries never fetch anything; they are answered from the index.

## Extraction

- **PDF:** bundled PDF.js text, page references, no OCR. Scanned/image-only PDFs report no readable text. Encrypted, corrupt and unsupported files fail safely.
- **DOCX:** main-document paragraphs and tables; hidden and deleted runs, headers, footnotes, comments and embeds are excluded.
- **PPTX:** visible slides in presentation order, shapes and tables; hidden slides, notes, masters and embeds are excluded.
- **XLSX:** visible sheets, rows and columns (the reader's first 500 rows / 50 columns), stored values with cell references; formulas are never evaluated.
- **Text and source:** TXT, MD, CSV, JSON, LOG, PY, JS/TS/JSX/TSX, JAVA, C/CPP/H/HPP, CSS, HTML, XML, YAML, SQL, SH, R, RB, GO, RS, IPYNB, as inert text with line references.

Legacy DOC/PPT/XLS, encrypted Office files, audio, video, images and OCR are not supported.

## Limits

| Item | Limit |
|---|---|
| Reads | One file at a time, about 1.2 s apart (3 s while the tab is hidden); 30 seconds per file |
| File size | PDF 12 MiB; DOCX/PPTX/XLSX 8 MiB; text 128 KiB. Larger files are listed as too large and not downloaded when Sakai reports the size |
| Office archives | Existing archive guard plus 1,500 entries, 8 MiB expanded per entry, 64 MiB expanded total, 2 MiB per XML part |
| Text per document | 200,000 characters, 400 passages of 800 characters (200-character overlap); more is marked **Partially indexed** |
| Documents | 5,000 |
| Retries | A file that failed to read is retried after 12 hours, at most three times |
| Results | 60 ranked documents plus up to 10 related documents |

## Privacy and storage

The index lives in IndexedDB of the extension's own origin, owned by Aether's background worker. LMS pages, including the Sakai page Aether runs on, cannot open it. Content scripts reach it only through `chrome.runtime` messages, and the worker accepts them only from Aether's own top-level frame on an LMS `/portal` page.

The index belongs to one account, identified by a SHA-256 hash of the authoritative Sakai user ID. Every request must carry that hash and a random token issued on connect. Signing out or switching Aether off stops indexing and searching until the same account is verified again; the stored text stays. Signing in as a different account wipes the index before anything is shown. **Clear index** deletes everything.

Stored: file names, course titles, LMS resource paths and modification stamps, indexing state per file, extracted text in passages, and word statistics. Not stored: original file bytes, queries or result history. Nothing is sent anywhere; there is no analytics, LLM, remote model or new permission. File reads use your signed-in session, GET requests, manual redirects and the reader's copyright validation.

## Architecture

- `src/content-search-core.js`: folding, stop words, stemming, edit distance, BM25 and related-term selection. Pure functions shared by the worker and the tests.
- `src/content-index-store.js`: the IndexedDB stores (course folders, files and their state, documents, passages, postings), listing and change detection, the work queue, ranked search and related documents.
- `src/spotlight-cache-worker.js`: the background worker that owns the index and checks every message's sender, account and token.
- `src/spotlight-content-cache.js`: the content-side message client.
- `src/spotlight-content.js`: the background indexer in the LMS tab (folder walk, paced reads, extraction through `preview/content.html`, reader hand-off) and the query interface Spotlight renders from.
- `src/spotlight-content-ui.js`: the Document index panel.

## Tests

`npm run test:contents` runs:

- `tests/content-index.cjs`: the search core in Node (stemming, parsing, typo distance, related terms, BM25), then the worker in Chromium with the unpacked extension: sender trust, account and token checks, rejection of foreign URLs and path traversal, size limits, account switching, the one-tab lease and persistence across a browser restart.
- `tests/spotlight-content.cjs`: a fictional course with two folders and every supported format. It checks that nothing is read during startup, that every folder is listed and every supported file read once in the background, ranking, word forms, prefixes, typos, related documents, hidden-content exclusion, the palette and Document index panel, copyright notices accepted in the reader, persistence across page loads, re-reading only changed or new files, removal, pause, clear, resume, an account switch, and that the page cannot see the index. All LMS requests are intercepted and must be GETs to the LMS origin.
