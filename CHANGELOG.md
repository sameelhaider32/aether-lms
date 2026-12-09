# Changelog

## Unreleased — Spotlight document index

- Index course documents automatically: while an LMS tab is open, list each course's Resources folders and read each supported file once, one at a time, then keep the text in an on-disk index owned by the extension worker (IndexedDB of the extension origin, not readable by LMS pages). Only new or changed files are read again; removed files leave the index. Copyright-notice files are indexed after the student accepts the notice in the reader.
- Rank documents with BM25 over their whole text, with full matches ahead of partial ones and bonuses for the exact phrase and title words. Match word forms (conservative English stemming), a word still being typed, and small typos.
- Add **Related documents**: files sharing the best matches' uncommon vocabulary, learned from the student's own index only.
- Replace the manual selection panel and the browser-session cache with a **Document index** panel (progress, skipped files, Pause/Resume, Clear) and a one-account index: sign-out or OFF pauses it, a different account wipes it.
- Replace the session-cache tests with `tests/content-index.cjs` and rewrite `tests/spotlight-content.cjs` around automatic indexing. See `docs/FULL_TEXT_SEARCH.md`.

## 2.1.0 — Minimal Workspace

- Add a third selectable appearance with neutral light tokens, horizontal primary/contextual navigation and a preserved native All Tools drawer.
- Recompose Home around real pinned courses, a calendar and read-only Next Up from the existing account-scoped academic store. No fabricated progress or new data backend.
- Share the Minimal material/geometry across supported academic views, statistics, Resources, Spotlight, previews and downloads; retain Geist and both existing appearances.
- Mount navigation synchronously with the existing adapter to avoid a measured extra-frame layout shift. Do not start decorative graphics in Minimal; preserve their return in other appearances.
- Add focused navigation, theme, date, coverage, frame, native-handler and mobile checks plus a reviewed five-width visual matrix.

## 2.0.0 — 2026-10-31

- Shared local Geist typography, readable metadata, refined component geometry and selective glass across Original and Monochrome.
- Remove repeated breadcrumb/frame geometry flushes; batch native record and preview enhancement; initialize shaders during idle time.
- Bound graphics detail and preserve complete geometry as budgets change; release replaced WebGL contexts and portable preview canvases.
- Render offscreen internals of large read-only resource collections on demand while retaining native DOM, find, focus, sorting and menus.
- Defer Spotlight metadata/session restore until use; stop hidden-tab discovery/extraction and empty-index identity polling.
- Queue PDF keyboard page navigation during redraw and provide a focusable document pane without intercepting native select keys.
- Retain the working v1.8.2 features, settings, security boundaries and home composition. No Red theme or spatial-home branch.
- Add reproducible fixture measurements, visual matrix and lifetime checks. See `docs/v2-performance.md` for actual results and remaining live-validation limits.
- Integration maintenance (17 November 2026): retain reduced-motion header/sidebar transitions and 360 px Spotlight coverage; refresh the README and feature/development docs for the consolidated 2.0 interface and session cache.


## 1.8.2 — Browser-session document cache — 29 October 2026

- Checkpoint completed searchable chunks/locations in trusted-only Chrome session memory so LMS reloads and closed/reopened tabs reuse authorized unchanged documents. Preserve the opened-document opt-in for the browser session; cancel unfinished work on departure.
- Restore only after authoritative account and shared resource metadata checks. Exclude changed/hidden/removed files, reuse unchanged text on Start indexing, and add explicit Refresh selected contents. Clear across tabs on OFF/logout/account change/manual clear, with generation-token guards against late writes. Browser restart/extension reload clears session storage.
- Bound cache memory/quotas with safe fallback; retain original extraction, theme, workflow and privacy controls. No persistent document storage or new permissions. Add focused fictional cache/worker/browser restart regressions.

## 1.8.1 — Search coverage and ZIP filenames — 28 October 2026

- Discover resource filename metadata on opening Spotlight, add course targeting, continue beyond cached folders, and check more roots/deeper folders within explicit request/deadline bounds. Inside-document text retains its separate explicit session indexing.
- Add published read-only student Gradebook item search through discovered native tools/frames, with a Gradebook category and existing privacy/account protections.
- Preserve or restore ZIP entry extensions from native resource paths, MIME metadata and response filenames/types/PDF signatures; retain collision handling and identical file bytes. Support double-slash portal URLs.
- Retain the missing KeyboardEvent.key guard and focused regression coverage. No live academic data/actions, new permissions or dependencies.

## 1.8.0 — Spotlight document contents — 28 October 2026

- Add explicit course/folder/file selection and session opt-in for deliberately opened documents; never index on hover or crawl file bodies at startup. Reuse the existing Download Manager metadata and validated resource/preview consent path.
- Extract local PDF text, DOCX paragraphs/tables, visible PPTX text, visible XLSX stored cell values and inert text/source files with locations. Add a separate bounded inverted index, one contextual result per document, safe highlights and Contents category.
- Keep text/index/opt-in memory-only and account/session scoped, with cancel/OFF/logout/identity/pagehide cleanup, strict helper messaging, byte/time/ZIP/text limits and honest partial/failure states. No new permissions, dependencies, typography/theme/homepage changes or automatic copyright acknowledgments.
- Add focused fictional parser/browser checks and document actual bounds in `docs/FULL_TEXT_SEARCH.md`.

## 1.7.0 — Spotlight — 28 October 2026

- Add an additive, keyboard-driven search and command palette to the retained v1.6 interface. Search known courses/tools, authorized observed assignments/events/announcements and discovered resource metadata using local ranking, course-code/acronym support, limited typo tolerance, categories and highlighted matches.
- Reuse the existing academic adapters through a shared account-scoped memory cache/single-flight check. Share native tool destinations discovered during those same reads; do not enable generic assignment endpoints or a separate crawler.
- Reuse the Download Manager tree and lazy metadata reader. Explicitly search at most 12 folders, eight roots and two expansion levels; typing never fetches, and no file contents enter the search index. Reuse the normal preview/copyright pipeline for visible and validated metadata-only resources.
- Add header and guarded Ctrl/Cmd+K / Alt+Shift+K entry, one top-level overlay from supported frames, focus restoration, Escape/click-away and safe existing UI commands. Preserve forms, assessment/browser shortcuts, native workflows, both themes, graphics and page layouts. No new permissions or dependencies; no spatial-home redesign or Red theme.
- Bound the index and keep it ephemeral. OFF/logout/observed account changes cancel discovery and clear private search records; changed sessions require a refreshed LMS document. Add only focused fictional fixture smoke coverage.

## 1.6.0 — Selectable monochrome theme — 27 October 2026

- Add Aether Original / Monochrome selection beside the existing AETHER toggle. Persist the validated selection in `chrome.storage.local`, with a page-local prepaint cache and live updates across tabs and supported same-origin tool frames.
- Keep default colors as CSS fallbacks and use a shared neutral palette for the sidebar, workspace, Mission Control, cards, academic views, statistics, resources, previews and download manager. Retain original typography, geometry, 3D depth, grayscale lighting and reduced-motion/OFF behavior.
- Switch native Gradebook Chart.js statistics colors without replacing charts, callbacks, data or geometry; restore original native colors on OFF. Theme bundled PDF/Office reader controls while retaining authored content colors.
- Add focused fixture smoke coverage for switching, persistence, frame and reader updates, core views, native controls and form preservation, and both Gradebook statistics modal variants. No live academic operations were performed. Red remains deferred.
- Follow Motion OFF and system reduced motion in header/sidebar color transitions. Retain PDF keyboard requests during redraw and provide a focusable document pane while preserving native select keys.

## 1.5.0 — Mission Control — 25 October 2026

- Refine Home ordering to hero, pinned courses, then Mission Control, with a **View deadlines** shortcut. Unify portal typography with the course panel, give native filters one chevron, and let the Mission Control heading assemble and dissolve at both scroll edges with motion preferences respected.
- Lead Next Up with approaching work and keep past-due assignments in a separate counted group. Scope the explicitly labelled seven-day summary to the selected course; retain neutral unknown submission states.
- Add an active-filter summary and **Reset filters**, move **Clear session data** into **Sources & coverage**, and preserve existing results, reading position and keyboard focus during refreshes.
- Replace Home's decorative activity panel with observed academic summary counts, Next Up, a navigable 7/14/30-day timeline, recent announcements and course item counts. Retain the original hero, procedural scene, course cards and preferences.
- Add composable course/type/status/range filters, chronological/course sort, manual refresh, original Sakai navigation, keyboard focus, responsive cards, loading and partial/unavailable states, with reduced-motion support.
- Add modular memory-only academic contracts, conservative deduplication, bounded authenticated GET adapters and native student assignment/summary fallbacks. Reuse assignment-state semantics and the authoritative account helper. Never equate a successful API response with complete course coverage.
- Use candidate calendar/announcement APIs only for their reviewed read contracts. Disable generic assignment API lists because their contract does not establish safe student release/group visibility. Exclude hidden/future native records and assignment-generated calendar events. Unknown submission status remains neutral; draft is distinct from submitted.
- Cancel and discard session data on OFF/navigation/logout/account change. Compare announcements only across successful checks in this tab and label them newly observed, not newly published. Add a clear-data control without changing other preferences.
- Preserve Manifest V3, the storage-only permission and LUMS-only origin; no framework, backend, remote scripts or persistent academic storage.
- Validate fictional cross-course records, filters, ranges, duplicates, hidden/unreleased exclusion, failed API fallbacks, session cancellation, native forms, Gradebook and desktop/phone layouts. Actual authenticated LUMS APIs and native markup remain unverified; see README limitations and live checks.

## 1.4.0 — Resource collections & bulk export — 24 October 2026

- Add an independent download basket for mixed files, nested folders and available courses. Folder intentions inherit to newly discovered children; explicit exclusions, tri-state checkboxes and stable identities prevent accidental duplicates.
- Discover metadata lazily, with retry, bounded pagination, request deduplication and explicit incomplete states. Current visible files remain usable when collection APIs are unavailable. Available courses are never presented as proof of every enrollment.
- Add a responsive Aether Download Manager with filename/type filters, basket rules, final review, keyboard controls, reduced motion and native-control preservation. Delegated entry handlers also work after Sakai clones a resource row.
- Stream sequential STORE/ZIP64 entries through locally bundled BSD-licensed zip.js 2.24.0 into File System Access destinations, with a 2 GiB release ceiling. Offer an explicit 64 MiB Blob fallback with actual-byte enforcement; do not reuse preview size limits.
- Preserve course/folder paths with Unicode-safe sanitation, Windows reserved-name protection and deterministic collision suffixes. Include empty folders; never create successful placeholders for failed downloads.
- Reuse same-origin read-only access and exact-resource copyright validation. Each acceptance requires explicit consent. Cancel on account changes/OFF/navigation, discard stale baskets, and require confirmation before keeping partial results.
- Keep baskets in page memory only, with 30-minute inactivity expiry. Export and discovery do not alter Opened history; no extra Chrome permissions, analytics, remote ZIP services or background download service.
- Add focused model, discovery, controller, streaming, filesystem, security and browser regressions; stress 100 manager lifecycles and a 1,000-file tree. Keep all v1.3.1 preview and academic workflow checks.
- Document deployment/API/save-dialog manual checks and tested limits. No authenticated LUMS verification or >4 GiB export support is claimed.

## 1.3.1 — 24 October 2026

- Serialize file-history mutations across LMS tabs and tool frames so an earlier pending write cannot undo Clear. Show storage failures accurately.
- Scope history to a hash of Sakai's authenticated current-session identity; disable history when identity cannot be established. Discard unscoped legacy history without changing interface preferences.
- Reserve PDF initialization before importing, reject duplicate data, stop late continuations after close, bound page rendering, and release workers/canvas resources on terminal paths. Preserve PDF zoom, fit, resizing and navigation.
- Make Office reader cleanup idempotent, dispose late viewers, and guard Word, Excel and archive continuations without weakening archive or active-content restrictions.
- Cancel stalled response streams and offer an explicit read-only Retry preview. Retry never repeats copyright acknowledgement; Open original remains available.
- Ignore unrelated widget and preview mutations instead of rescanning Resources. Preserve initial parsing, native dynamic table updates and attachment dialogs mounted outside the main content area.
- Add deterministic lifecycle/concurrency regressions, account-switch integration checks and a 100-PDF/30-Office stress profile to Windows/Linux checks.
- Normalize packaged module/license text and ZIP platform metadata so Windows and Linux builds contain consistent runtime assets; verify portable regular-file metadata.
- Add a restrictive PDF viewer content policy as defense in depth for the documented PDF.js scripting advisory. Keep bundled runtime versions unchanged; see the release audit for advisory scope and deferred upgrades.

### Contributor improvements preserved from PR #3

- Add a reversible scroll fade and particle dissolve to the existing pinned course cards, inspired by the supplied Forma recording. Keep native navigation, keyboard focus, reordering, and reduced-motion behavior; render particles locally without a new library or network service.
- Restore v1.3 full-card assignment color fills, including its green submitted and red overdue materials, with matching fills for the additional urgency states. Remove the side accent stripe and retain real text badges for submission, draft, grading, feedback, and confirmed lateness.
- Keep submitted work mint after deadlines and update urgency/countdowns automatically without inferring lateness from the current clock.
- Add local Unopened/Opened/Updated file states and temporary failure labels, recording deliberate opens and successful explicit previews only. Version changes invalidate the preview cache.
- Bound opened history to 1,000 hashed resource/version entries with timestamps, and add Clear file history without storing filenames, raw URLs, documents, or grades.
- Open larger file readers with an expand/restore control and pointer/keyboard resizing; PDF pages redraw on resize and offer zoom and fit-width controls.
- Preview existing assignment and draft attachments, including supported slides and Office files, without replacing their native links, forms, or submission controls.
- Build the Home course deck and count from native pinned sites, excluding Recent entries, updating after pin changes, and showing an empty state when no courses are pinned.
- Start Aether automatically on the bare LMS domain (`/`) and Sakai entry URLs with repeated leading slashes, including `//portal`, while retaining the LMS host and route restrictions.
- Apply the theme, Aether toggle, and ambient field to the public gateway without adding a course workspace or replacing the native sign-in form.
- Add real-extension regressions for entry routes, late Home markup, gateway form submission and toggles, double-slash file previews, and unrelated-path exclusion.

## 1.3.0 — 23 October 2026

- Generalized Resources cards for TA/instructor management forms, native action selectors, extra columns, pagination/context rows and same-origin tool frames.
- Retained original add/remove/upload/bulk controls, selection values, CSRF fields, native handlers and permissions; actual record editing remains native.
- Added a shared resource descriptor for visible names, native file/folder links and copyright click-handler URLs.
- Added explicit copyright acknowledgement inside the preview using Sakai's native notice and acceptance endpoint, followed by the file in the same panel.
- Added local PPTX slide rendering/navigation, DOCX reading, XLSX worksheet/value views, ZIP entry lists and native audio/video controls.
- Added lazy packaged readers, bounded archive checks, inert notice extraction, blocked external document media/navigation and preserved licensing/provenance.
- Retained immediate hover dismissal and all existing PDF, resource, assignment, Gradebook/Roster and graphics behavior.
- Added 26 role/copyright/format/responsive browser regressions, fictional Office fixtures and three unit/security checks.

## 1.2.1 — 22 October 2026

- Removed the 260 ms hover-preview close timer; dismissal now occurs in the pointer-leave event.
- Fixed resource-to-resource movement cancelling the old preview close.
- Covered portal and embedded-tool pointer exits, viewport exits and scrolling, with immediate cancellation of pending reads.
- Retained the hover opening delay, explicit Preview and keyboard interaction, PDF navigation and Escape focus restoration.
- Added eight real-pointer browser regressions, also run against the installable package.

## 1.2.0 — 22 October 2026

- Matched Gradebook and Roster to Resources and Assignments, including same-origin tool frames, typography, panels, controls and keyboard focus.
- Added read-only student grade item cards while preserving exact scores, release states, category headings and native statistics controls.
- Styled editable and comparison grade tables without converting them into cards or replacing grading widgets.
- Recognized native Sakai Roster card, photo and table views, retaining original photos, profile links, permitted email fields, group selectors, search, sorting and pagination.
- Restored table attributes when a native tool switches between read-only and edit modes; OFF preserves original elements and entered values.
- Added 18 browser regressions across desktop, mobile and framed tools, plus a read-only versus editable grade classifier check.
- Retained fast visual startup, page-wide sparkles, previews, assignment semantics, storage keys and existing permissions.

## 1.1.1 — 22 October 2026

- Removed parser-readiness and idle-slot waits from visual startup.
- Stars render during page parsing; the folded field gets an immediate lightweight procedural first frame.
- GPU rendering begins after that frame has painted and replaces it when ready.
- Pending startup is cancelled on OFF, navigation and teardown; early ON restarts cleanly.
- Added delayed-parser startup timings, reduced-motion startup and early-toggle regressions.

## 1.1.0 — 22 October 2026

- Restored the full-page luminous starfield and mint/cyan sparkles beyond the hero.
- Fixed the opaque legacy main-wrapper gradient that concealed the background in v1.0, without moving or transforming native content.
- Added cached glow sprites, gentle twinkling, smooth pointer proximity illumination and a viewport-adaptive star budget.
- Retained static reduced-motion/Motion OFF rendering, instant Aether OFF restoration, native opaque panels, and the shared scheduler.
- Added browser checks for stars in all four viewport quadrants, pointer glow, static mode and main-wrapper transparency.
- Version-aware packaging keeps previous release files and reports intact.

## 1.0.0 — 22 October 2026

- Editorial Home, original folded mathematical particle sculpture, local Doto/Oswald/Space Grotesk typography, mint/cyan/graphite tokens and an ice-white on-page academic activity panel.
- Adaptive marching-square contours and sparse pointer glints behind content.
- Shared visibility-aware scheduler, bounded springs, accessible authored-heading entrances and delegated card elevation/tilt.
- Compact course headers, stable original dropdowns with readable contrast and preserved keyboard operation.
- Conservative classification keeps gradebooks, assessments, editing forms, comparative tables and unsupported DOM native.
- Cloned tool icons exclude active SVG/HTML content and external references.
- Dynamic Home activity refresh, reduced-motion overrides without preference loss and WebGL context-loss fallback.
- Preserved assignment parsing, native handlers, URLs, reordering keys, read-only preview limits and all packaged PDF.js assets. Permission remains `storage` only.
- Added automated unpacked-MV3 Chromium fixtures, responsive screenshots, performance samples, security/unit checks, deterministic packaging and tagged rollback history.

## 0.8.1 — supplied baseline

Preserved under Git tag `v0.8.1` and as an unchanged rollback ZIP. Original Git history and tests were not supplied.
