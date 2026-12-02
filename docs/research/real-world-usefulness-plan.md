# Making dxjsutils useful to real people: gaps, new tools, product improvements and a plan

**Researched:** 2026-12-02
**Question:** What would make dxjsutils useful for real-world, non-developer users: which tools are missing, what should be improved across the whole product, in what order, and which embedded rules need keeping current?

Companion files: [`useful-everyday-utilities.md`](useful-everyday-utilities.md) (2026-11-27, the idea list), [`valuable-utilities-and-approaches.md`](valuable-utilities-and-approaches.md) (2026-11-27, platform facts), [`../../ideas/README.md`](../../ideas/README.md) (ranked idea list) and [`../backlog/how-it-works.md`](../backlog/how-it-works.md). I did not modify any source code.

## How I read the repo (what already exists)

Read before researching, so nothing below repeats built work:

- **77 tools** in `src/config/utilities.js`: 29 Developer Tools, 24 Productivity, 14 Encoding & Security, 6 Media, 2 Reference, 2 Aviation. 6 are desktop-only (`electronOnly`: DNS, certificate, HTTP tester, mock server, currency converter, and so on). Developer tools are the largest group, so the everyday-user side is the thin one.
- **Built from the earlier idea list:** Scam Link Checker (idea 1, with brand, shortener and Public Suffix List data), Due Dates (idea 2, with `.ics` export; handoff in [`../handoff/due-dates.md`](../handoff/due-dates.md)). Also built since the first research: Backup & Restore plus a 30-day home-screen reminder (`src/utilities/backupRestore`, `src/components/BackupReminder.jsx`), a command palette, tool-to-tool handoff (`src/utils/handoff.js`), a native Save dialog over IPC (`public/preload.js` `saveFile`), a Content-Security-Policy (`public/index.html`), Qibla and a prayer timetable CSV (`HijriPrayer.jsx`), UAE gratuity, Percentage & VAT, Working Days, PDF Sign, Barcode Reader.
- **Still only ideas:** Unit Price Comparer (3), Read Aloud (4), Debt Payoff Planner (5), Medication Log (6), Emergency Card (7), Recipe Scaler (8), Energy Cost (9), Pantry (10), Home Inventory (11), Visual Day Planner (12), Live Captions (13). Scores are in [`ideas/README.md`](../../ideas/README.md).
- **Backlog:** an interactive "How it works" panel per tool (`docs/backlog/how-it-works.md`; user has not decided to start it).
- **Findings from reading the code (all mine, no external source):**
  - Only Due Dates calls `navigator.storage.persist()` (`src/utilities/dueDates/utils/store.js:49`). Expense Manager, Calendar notes, Useful Links and Mind Map do not. The earlier research said every record-keeping tool should.
  - There is no `manifest`, no service worker and no install support in `public/` or `src/index.js`.
  - `public/index.html` hard-codes `<html lang="en">` with no `dir`. `src/` has 49 `toLocale*`/`Intl.` calls and 14 hard-coded `en-US`/`en-GB` strings. All help text (`src/config/help.js`, 53 KB) is English.
  - `src/utils/searchUtilities.js` matches only name, description and category. The `keywords` idea from `valuable-utilities-and-approaches.md` §4.5 was never added.
  - The CSP sets `connect-src 'self' data: blob:` but `img-src 'self' data: blob: https:`. The first blocks scripts from sending data out; the second still lets the Markdown preview request remote images ([MDN `connect-src`](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/connect-src) lists what `connect-src` covers: `fetch`, XHR, WebSocket, EventSource, `sendBeacon`; images are not on that list).
  - The desktop Currency Converter fetches rates from `cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest` (`public/electron.js:219`), a community package, not a central bank.
  - `package.json` pins `electron ^29.4.0`. There is no auto-update code, and the Windows target is a `zip`.
  - No hosting or deployment config for the browser build exists in the repo, so I cannot say how or where the web build is served (**unverified**; it affects the PWA advice below).

**Regional skew, again.** Almost all consumer-need statistics in the first research are US/UK. This file adds UAE sources where primary ones exist (u.ae, ICP, CBUAE, Ministry of Finance, FTA), but I found no UAE consumer survey, so "need" for new tools is still a proxy.

## Summary: top recommendations

1. **Fix the foundations before adding more tools.** Ask the browser for persistent storage app-wide, add search keywords, and make the privacy statement exact. All three are S.
2. **Add two small, math-only tools with strong UAE fit:** a flat-rate to effective-rate converter (with the Debt Payoff Planner) in Finance Calculator, and a Travel Days Counter for rolling windows such as Schengen 90/180, the UAE 6-month residency rule and the US 183-day test. Both are **new** (not in the idea list).
3. **Finish the next three ranked ideas** (Unit Price Comparer, Read Aloud, Debt Payoff Planner). They are the highest unbuilt scores (20, 20, 16).
4. **Treat the desktop build as a risk, not a feature:** Electron 29 has been end of life since 2024-08-19, builds are unsigned, and there is no update path.
5. **Make accessibility and Arabic support a deliberate track:** a WCAG 2.2 AA pass (drag alternatives, 24 px targets, 320 px reflow), `dir="auto"` on free-text inputs, and the user's locale passed to `Intl`. Full Arabic translation is L and comes last.

## Ranked table: new and revised candidates

Scoring is the same as `ideas/README.md`: usefulness and ease from 1 to 5, score = usefulness x ease. Effort S is a day or less, M a few days, L a week or more. "NEW" means not in the existing idea list.

| Rank | Candidate | New or extension | Usefulness | Ease | Score | Effort | Status |
|---|---|---|---|---|---|---|---|
| 1 | Flat-rate to effective-rate (reducing-balance) converter | **NEW**, tab in Finance Calculator | 4 | 5 | 20 | S | Propose |
| 2 | Unit Price Comparer (idea 3) | Existing | 4 | 5 | 20 | S | Build next |
| 3 | Read Aloud (idea 4) | Existing, one new fact | 4 | 5 | 20 | S | Build next |
| 4 | Debt Payoff Planner (idea 5) | Existing, merge with rank 1 | 4 | 4 | 16 | S-M | Build next |
| 5 | Travel Days Counter (rolling-window day counts) | **NEW** | 4 | 4 | 16 | M | Propose |
| 6 | UAE document renewal presets in Due Dates | **NEW**, extension | 3 | 5 | 15 | S | Propose |
| 7 | Emergency Card, Recipe Scaler, Energy Cost (ideas 7, 8, 9) | Existing | 3 | 5 | 15 | S each | Keep order |
| 8 | Redact & Share Safely (image and PDF) | **NEW**, extends PDF Tools / Image Tools | 4 | 3 | 12 | M | Propose |
| 9 | Medication Log, Pantry (ideas 6, 10) | Existing | 5 / 4 | 3 | 15 / 12 | M | Keep order |

Ideas 11, 12, 13 are unchanged; I found no new evidence that moves them.

## Detailed new candidates

### N1. Flat-rate to effective-rate converter (Quick win, S, NEW)

**Problem and evidence**
- UAE lenders may advertise a "flat" rate, but the Central Bank's older loan regulation requires reducing-balance calculation and says any bank advertising a flat rate must state the equivalent effective rate side by side ([CBUAE Rulebook, Regulation 29/2011](https://rulebook.centralbank.ae/en/entiresection/1702); summarised from a search result, page not read in full).
- The Consumer Protection Standards require a Key Facts Statement showing whether the rate is fixed or variable, how interest is calculated with a worked example, and how payments split between balance and interest under the reducing-balance method ([CBUAE Consumer Protection Standards](https://rulebook.centralbank.ae/en/rulebook/consumer-protection-standards), [Article 2: Disclosure and Transparency](https://rulebook.centralbank.ae/en/rulebook/article-2-disclosure-and-transparency)). Both were read as search-result summaries, and the search result said the standards page is dated. I did not confirm whether either has been amended, so treat the legal wording as **unverified** and link the Rulebook instead of quoting it.
- Finance Calculator has loan payments and compound interest but no flat-rate comparison (I searched `src/utilities/financeCalculator` for "flat", "effective", "APR" and found none).

**First version:** enter amount, term and flat rate, and see the monthly payment, total interest and the equivalent reducing-balance annual rate (solved numerically). Reverse: enter a reducing rate and see the flat equivalent. Show the schedule of the first twelve payments so the user can compare it with the bank's key facts statement.

**Build:** pure math in `utils/`, reusing the existing loan calculator. No data feed, nothing that changes yearly. Browser support: none needed.

**Caveats:** Fees (processing, insurance) change the true cost and vary by lender, so label the output "interest only". Not financial advice.

### N2. Travel Days Counter (Medium, M, NEW)

**Problem and evidence**
- The Schengen short-stay limit is 90 days in any 180-day period, counted across all Schengen states together. The EU Entry/Exit System now calculates this automatically for registered travellers ([EU Travel to Europe: What is the EES?](https://travel-europe.europa.eu/ees/what-is-the-ees), [Council: How the entry/exit system works](https://www.consilium.europa.eu/en/policies/entryexit-system/); both from search results, not read in full). The Council states the system was fully operational from 10 April 2026. The Commission also publishes an online calculator that calls itself "a helping tool only" ([European Commission calculator](https://www.ec.europa.eu/assets/home/visa-calculator/calculator.htm); the page does not say whether entries are sent to a server, **unverified**).
- UAE residents: a residence visa is nullified automatically after more than six continuous months outside the UAE, with exceptions (for example Golden visa holders) and a Dubai carve-out for the re-entry permit service ([ICP: permit to stay outside the country for more than 6 months](https://icp.gov.ae/en/services-details/?serviceid=68e352d65ae59b00117383fc), [UAE Government: visa rules for resident visa holders travelling abroad](https://government.ae/en/information-and-services/passports-and-traveling/visa-rules-for-uae-resident-visa-holders-travelling-abroad); search-result summary, and the two pages differ in detail, so **verify the current rule before showing numbers**).
- US tax residency: the substantial presence test counts all days present this year, plus 1/3 of last year's and 1/6 of the year before's, and needs at least 31 days this year and 183 weighted days ([IRS: Substantial presence test](https://www.irs.gov/individuals/international-taxpayers/substantial-presence-test)). Exempt-individual days and the closer-connection exception change the outcome, so the tool can only show the day count, not residency.

**Who it helps:** expats and frequent travellers who need to know "how many days do I have left" and do not want to type a travel history into a website.

**First version:** a trip list (from, to, place group) kept in `localStorage`, plus three presets (Schengen 90/180, UAE 6-month absence, US 183-day weighted count). Each preset shows its source link and a "rule checked on" date. A custom window (N days in M days) covers other countries. Export trips as JSON, included in Backup & Restore.

**Build:** pure date math with date-fns (already installed). Rolling windows are easy to test. Dates stored as local `YYYY-MM-DD` strings, like Due Dates.

**Risks:** rules change (EES and the pending ETIAS system are the EU's current changes, so keep the preset data in one dated file). A wrong "you can stay" answer has real consequences, so output must say "days counted", never "you may stay".

### N3. UAE document renewal presets in Due Dates (Quick win, S, NEW)

- Due Dates already lists passport and ID renewals as example kinds (`ideas/02-due-date-tracker.md`). Add presets for Emirates ID, residence visa, passport, driving licence, vehicle registration and insurance, **with the user supplying the expiry date**, so the tool holds no validity-period rules.
- ICP publishes a renewal service for residency permits ([ICP: Renewal of residency permits](https://icp.gov.ae/en/services-details/?serviceid=64afe3c1035448005bd52e66); appeared in search results, not read). I found no primary statistic on how many residents miss renewals, so the need is **unverified**. Cost is low because it is presets only.

### N4. Redact & Share Safely (Medium, M, NEW)

**Problem and evidence**
- Drawing a black box over text in a PDF often leaves the text underneath selectable. NSA guidance (2005, updated 2008) says images placed over text in Word hide but do not prevent access to the text in the resulting PDF, and warns about hidden metadata ([NSA, 2008 hidden-data guidance, archived](https://webarchive.library.unt.edu/eot2008/20080916073959/http://www.nsa.gov/snac/support/I733-028R-2008.pdf); I read this through search-result summaries only). It covers Office 2003 and Acrobat 7, so the tool names are dated but the principle is not.
- The Australian Cyber Security Centre examined Adobe Acrobat Pro DC's redaction and found cases where it can fail ([ACSC examination of Acrobat Pro DC 2017 redaction, October 2021](https://www.cyber.gov.au/sites/default/files/2023-03/PROTECT%20-%20An%20Examination%20of%20the%20Redaction%20Functionality%20of%20Adobe%20Acrobat%20Pro%20DC%202017%20%28October%202021%29.pdf); search-result summary, **unverified in detail**).
- Existing tools already cover part of this: Image Metadata strips GPS and other photo data, and PDF Tools exports pages as images.

**First version:** open a PDF or image, draw boxes, then **flatten** each redacted page to pixels (render with pdf.js, paint the boxes, rebuild with pdf-lib) and strip document properties. A plain "cover only" mode would be unsafe, so do not offer it. Show a warning that flattening removes selectable text.

**Build:** pdf.js, pdf-lib and canvas are already dependencies. No new dependency. Canvas rendering works in Chrome 122.

**Risks:** it is a safety tool, so test that extracted text from the output is empty. Rasterising makes files larger and loses text search (state this in the UI).

## Revisions to existing ideas (new evidence only)

- **Read Aloud (idea 4):** `speechSynthesis` support starts at Chrome 33, Firefox 49, Safari 7 ([MDN browser-compat-data v8.1.11](https://github.com/mdn/browser-compat-data), `api.SpeechSynthesis`), so it works in Electron 29. The ideas file says nothing about Arabic voices: availability depends on voices installed on the device, which I did not verify. Show an "no voice for this language" message.
- **Recipe Scaler (idea 8):** the Screen Wake Lock API is Chrome 84, Firefox 126, Safari 16.4, Safari iOS 18.4 (BCD `api.Navigator.wakeLock`), so a "keep the screen on while cooking" switch works in Electron 29 and on current iPhones.
- **Not available in Electron 29:** `SpeechRecognition` unprefixed (Chrome 139), desktop `navigator.share` (Chrome 128), Ed25519 in WebCrypto (Chrome 137). Live Captions (idea 13) stays blocked on the desktop build for this reason (BCD `api.SpeechRecognition`, `api.Navigator.share`).
- **Deferred items (OCR, document scanner, receipt OCR):** I found no new evidence of need, so they stay deferred. `getUserMedia` itself is old (Chrome 53) and not the blocker.

---

## Part 2: Improvements to the product as a whole

Browser support figures are from MDN browser-compat-data v8.1.11 (published as `@mdn/browser-compat-data`, checked locally 2026-12-02). "Electron 29" means Chromium 122 ([Electron release schedule](https://releases.electronjs.org/schedule)).

| # | Improvement | Why | Effort | Browser / Electron 29 check | Risk |
|---|---|---|---|---|---|
| P1 | Ask for persistent storage once, app-wide (not just Due Dates) | Best-effort data can be evicted. Safari removes script-written data after 7 days of browser use without interaction; Chrome and Safari grant or refuse `persist()` silently from site history, Firefox prompts ([MDN: Storage quotas and eviction](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria)) | S | `StorageManager.persist`: Chrome 55, Firefox 57, Safari 15.2. Electron 29: yes | Low. Show the result in Backup & Restore ("this browser has / has not granted persistent storage") |
| P2 | Plan for the 5 MiB `localStorage` limit | All records live in `localStorage`, which MDN lists at 5 MiB per origin, against much larger IndexedDB quotas ([MDN, same page](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria)). Expense Manager with years of entries is the likeliest to hit it | M | IndexedDB: universal | Migration bugs. Keep the JSON backup format stable |
| P3 | `keywords` field in `utilities.js` and a task-based Home ("I want to..." lists) | Search matches only name, description and category. Everyday users search by task ("gratuity", "unit price", "check a link") | S | None needed | Low |
| P4 | Exact privacy statement page | See below | S | n/a | Over-claiming |
| P5 | WCAG 2.2 AA pass | See below | M | n/a | Finds many small fixes |
| P6 | Backup extras: CSV export for Expense Manager and Due Dates; optional encrypted backup | Backup & Restore exists. Spreadsheet export lets people use their data elsewhere | S-M | Existing `aes.js` | Key loss. Warn clearly |
| P7 | Installable web build (manifest + service worker) | See below | M | See below | Stale caches |
| P8 | Locale and RTL groundwork | See below | S then L | Logical CSS: Chrome 69+ | Translation upkeep |
| P9 | Upgrade Electron, sign builds, add an update path | See below | L | n/a | Largest regression risk |
| P10 | Measure bundle and interaction speed | See below | S | n/a | Low |

### P4. Privacy messaging

- The strongest honest claim is mechanical: with `connect-src 'self' data: blob:` the page's own scripts cannot call `fetch`, XHR, WebSocket, `EventSource` or `sendBeacon` to other sites ([MDN connect-src](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/connect-src)). That is why "nothing you type leaves this device" is mostly true in the web build.
- Two exceptions to state plainly: (1) the desktop Currency Converter contacts a public CDN for rates (`public/electron.js:219`); (2) `img-src ... https:` lets the Markdown preview load remote images, which makes a request to that image's server. Either say so, or tighten `img-src` (**check Markdown Editor behaviour first; I did not test it**).
- Put the statement in one Help page and link it from Welcome. Say "stored on this device only; clear browser data or uninstall and it is gone; use Backup" (this matches `Backup & Restore`).

### P5. Accessibility: WCAG 2.2 AA items that apply

The app has a strong base: a named dialog for the palette, `aria-live` on copy and save notices, visible `:focus-visible` styles, reduced-motion rules, and a high-legibility font. I did not run an audit, so every "check" below is a to-do, not a finding. New and relevant success criteria ([W3C: What's new in WCAG 2.2](https://www.w3.org/WAI/standards-guidelines/wcag/new-in-22/)):

| Criterion | Level | What it means here | Check |
|---|---|---|---|
| 2.5.8 Target Size (Minimum) | AA | Pointer targets at least 24 by 24 CSS px, unless spacing or inline exceptions apply ([Understanding 2.5.8](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html)) | The recent icon-only copy buttons, calendar day cells, nav stars, mind-map nodes |
| 2.5.7 Dragging Movements | AA | Anything done by dragging must work with a single click or tap too | PDF page reorder, Sign & Fill placement, Mind Map and `FileDrop` (drop zones need a "Choose file" button; check it exists everywhere) |
| 2.4.11 Focus Not Obscured (Minimum) | AA | A focused control may not be fully hidden by sticky content | The sticky header and the save notice region |
| 3.2.6 Consistent Help | A | Help mechanisms repeated across pages must appear in the same relative place | Help panel button position across all tools |
| 3.3.7 Redundant Entry | A | Do not make users re-enter information in the same process | Expense import profiles, Due Dates edit forms |
| 3.3.8 Accessible Authentication | AA | Not applicable: there is no login |  |

Also (older criteria, still required): **1.4.3 Contrast (Minimum)**: 4.5:1 normal text, 3:1 large text ([Understanding 1.4.3](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html)); the yellow-on-black signage theme is probably fine, but muted text and the light theme's yellow-on-black buttons deserve a test. **1.4.10 Reflow (AA)**: no two-dimensional scrolling at 320 CSS px wide, except data tables, maps and diagrams ([Understanding 1.4.10](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html)); wide tables in CSV Viewer, Spreadsheet Viewer and Finance schedules are covered by the data-table exception, but forms and cards are not. **3.1.1 Language of Page (A)** is met (`lang="en"`); **3.1.2 Language of Parts (AA)** will matter once Arabic strings appear inside English pages ([Understanding 3.1.1](https://www.w3.org/WAI/WCAG22/Understanding/language-of-page.html)). The WCAG 2.2 spec removed 4.1.1 Parsing as obsolete (same "what's new" page).

Suggested method: keyboard-only pass of every tool, 320 px and 400% zoom pass, a screen-reader pass of the five most-used tools. Automated checkers find only part of the issues; I did not find a primary W3C figure for how much, so I make no numeric claim.

### P7. Offline and installable web build

- **What installation needs:** a manifest (served over HTTPS or localhost), and for Chromium browsers `name` or `short_name`, `icons` with 192 px and 512 px, `start_url`, `display` or `display_override`, and no `prefer_related_applications: true`. A service worker is **not** required for installability ([MDN: Making PWAs installable](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable)).
- **Where it works:** Chrome and Edge install on desktop and Android; Safari 17+ "Add to Dock" on macOS; iOS 16.4+ from the Share menu in Safari, Chrome, Edge and Firefox; **Firefox desktop does not install PWAs** (same MDN page). `beforeinstallprompt` exists only in Chrome and Edge (BCD `api.BeforeInstallPromptEvent`: Firefox and Safari false), so an in-app "Install" button must be feature-detected and hidden elsewhere.
- **Why bother:** installation gives an offline-capable window with its own icon, and Home Screen web apps are exempt from Safari's 7-day eviction rule ([WebKit blog](https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/), cited in the earlier research and not re-read here); the MDN storage page adds that a site saved to the Home Screen or Dock gets the same origin quota as the browser app. That makes it a data-safety feature, not just convenience.
- **How, with CRA:** `src/service-worker.js` with Workbox `InjectManifest` precaches webpack output cache-first; `public/` files and cross-origin requests are not cached automatically; updates wait until all tabs are closed, so the app must show its own "new version ready" message ([Create React App: Making a PWA](https://create-react-app.dev/docs/making-a-progressive-web-app/); that page covers CRA 4 onwards). The service worker file name must stay the same across releases ([web.dev: Service workers](https://web.dev/learn/pwa/service-workers)).
- **Do not enable it in Electron.** The desktop app already bundles everything and loads `build/index.html` from disk (`public/electron.js:37`). Service workers need HTTPS or localhost (CRA page above), so registration would fail on `file:` anyway, which is harmless but pointless. Gate registration on `!window.electron`.
- **Optional extras (all Chromium-only):** manifest `shortcuts` (Chrome 96, Safari 17.4), `share_target` (Chrome 89), `file_handlers` and `launchQueue` (Chrome 102). Do not depend on them.
- **Risk:** a stale service worker can keep users on an old build, and old chunk URLs vanish after a deploy. Plan: version string in the UI, an update banner, and a "reset offline cache" button. Also: CRA is deprecated (see P9), so this work should be written so it survives a bundler change.

### P8. Localisation and right-to-left

- **Why:** the app already serves UAE users (holidays, VAT, AED, Hijri, prayer times), and users there write Arabic. Pasted Arabic text goes into Scam Link Checker, Text Stats, Markdown and Expense notes.
- **Cheapest wins (S):**
  1. `dir="auto"` on free-text inputs and result areas that show user text. The W3C advises `dir="auto"` where direction is unknown, with the caveat that detection uses the first strong character and is not foolproof; in `textarea`, `auto` works per paragraph ([W3C i18n: setting dir](https://www.w3.org/International/questions/qa-html-dir)).
  2. Pass the user's locale (`navigator.language`) to `Intl.NumberFormat` and `Intl.DateTimeFormat` instead of hard-coded `en-US`/`en-GB` where a tool shows dates and numbers (14 hard-coded spots found). `Intl` is supported everywhere relevant (BCD `javascript.builtins.Intl.NumberFormat`: Chrome 24, Firefox 29, Safari 10).
  3. Wrap Arabic or Hindi sample strings with `lang` where they appear (WCAG 3.1.2).
- **Mirrored layout (M):** the W3C says to use logical properties (`start`, `end`) rather than `left` and `right` so layouts mirror ([same W3C page](https://www.w3.org/International/questions/qa-html-dir); [MDN: CSS logical properties](https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_logical_properties_and_values)). BCD shows `margin-inline-start` from Chrome 69 and `inset-inline-start` from Chrome 87, so both work in Electron 29. Converting the per-tool CSS files is a mechanical but large change.
- **Full Arabic UI translation (L):** every string in 77 tools plus `help.js`. Not recommended until the plan below reaches Phase 4, and only with a native reviewer. I found no primary source on what share of UAE users prefer an Arabic interface (**unverified**), so measure demand first.
- **Do not** set direction from language alone: the W3C warns against assuming a language declaration implies direction.

### P9. Desktop versus web

- **Electron 29 is out of support.** Electron supports the latest three stable majors on an 8-week cadence ([Electron timelines](https://www.electronjs.org/docs/latest/tutorial/electron-timelines)). As of December 2026 those are 43, 44 and 45, and 29 reached end of life on 2024-08-19 ([Electron release schedule](https://releases.electronjs.org/schedule)). It ships Chromium 122, so every browser feature newer than that is missing in the desktop build. This is the single biggest hidden risk for a tool that opens untrusted files, PDFs and links. A jump of 14 majors will touch the preload script, `webUtils`, `dialog` and the CSP; plan it as its own L item with the smoke test (`scripts/electron-smoke.js`).
- **CRA is deprecated.** React's team deprecated Create React App on 2025-02-14: it works in maintenance mode, has no active maintainers, and they recommend a framework or a build tool such as Vite, Parcel or Rsbuild ([React blog](https://react.dev/blog/2025/02/14/sunsetting-create-react-app)). `react-scripts 5.0.1` is what this repo uses. A move to Vite is a separate decision; do it before or alongside the Electron upgrade, not after.
- **Signing and updates.** macOS builds should be signed and notarised, and Squirrel.Mac auto-update does not work without signing; on Windows, Microsoft has required extended-validation certificates since June 2023 and unsigned apps show warnings ([Electron code signing](https://www.electronjs.org/docs/latest/tutorial/code-signing)). The free `update.electronjs.org` service needs a public GitHub repo, GitHub Releases and a macOS or Windows app; its page does not mention Linux ([Electron updates](https://www.electronjs.org/docs/latest/tutorial/updates); Linux support **unverified**). The current Windows target is a zip with optional signing fields (`package.json`), so Windows users get no installer, no update and probably SmartScreen warnings (SmartScreen detail for traditionally signed apps is **unverified**).
- **Decision to make first:** is the desktop app for real users, or for the owner? If real users, Electron upgrade, signing and updates are the plan; if not, say "browser-first" in the README and stop investing in desktop-only tools.
- **Feature parity table:** keep a single list of what differs. Desktop-only: DNS, certificate inspector, HTTP tester, mock server, currency rates (all need Node/IPC). Web-only advantages: newer Chromium features (`SpeechRecognition` 139, `navigator.share` desktop 128, WebCrypto Ed25519 137). `showSaveFilePicker` and `showOpenFilePicker` exist only in Chromium browsers (Chrome 86; Firefox and Safari false), so keep the download fallback.

### P10. Performance

- The app lazy-loads every tool. A local production build (2026-12-02) has individual JavaScript chunks up to about 1.5 MB uncompressed (Mermaid, pdf.js, SheetJS and zxing are the likely causes; I did not attribute them with a bundle analyser). Measure with a bundle analyser before changing anything.
- Responsiveness target: Interaction to Next Paint of 200 ms or less at the 75th percentile is "good"; above 500 ms is "poor" ([web.dev: INP](https://web.dev/articles/inp)). INP is a field metric; for a local app, the practical check is whether big files (PDF merge, checksum, spreadsheet) block typing. Move those to Web Workers, as `valuable-utilities-and-approaches.md` §4.7 already proposes.
- Service-worker precaching (P7) helps repeat visits to the web build only.

---

## Part 3: Phased plan

Effort: S ≈ a day or less, M ≈ a few days, L ≈ a week or more.

| Phase | Items | Effort | Main risk |
|---|---|---|---|
| **0. Decide (no code)** | Is the desktop app for real users? Is the web build hosted, and where? Who are the target users (UAE expats, general)? Is "How it works" going ahead? | S | None; but every later phase depends on it |
| **1. Foundations** | P1 app-wide `persist()` and its status in Backup; P3 `keywords` and task-based Home; P4 privacy page and a decision on `img-src`; N1 flat/effective converter (inside Finance Calculator); fix the holiday-data items in Part 4 | S each (about one week in total) | Low |
| **2. Quick wins from the idea list** | Unit Price Comparer, Read Aloud, Debt Payoff Planner (merge with N1), N3 UAE document presets | S each | Arabic voice availability (Read Aloud) |
| **3. Reach and trust** | P5 WCAG 2.2 pass; P8 items 1-3 (`dir="auto"`, locale in `Intl`); P7 installable web build; P6 CSV export | M each | Stale service worker; many small a11y fixes |
| **4. Bigger bets** | N2 Travel Days Counter; N4 Redact & Share Safely; P2 IndexedDB migration for Expense Manager; Emergency Card, Recipe Scaler (with wake lock), Energy Cost | M each | Rules data in N2; safety expectations in N4 |
| **5. Platform** | P9: Vite migration, Electron upgrade, signing and updates; then Arabic UI if demand shows | L each | Largest regression risk. Run the existing Jest suites in `src/config/*.test.js` and the Electron smoke test after each step |
| **Anytime** | "How it works" panels (backlog), one tool at a time | S per tool | Scope creep; keep to the candidates already listed |

**Order of work inside Phase 1:** the data-validity fixes and `persist()` first, because they correct things already live, then the new converter.

## What not to build (and why)

| Idea | Reason |
|---|---|
| **Invoice or quote maker for UAE businesses** | The FTA says "unstructured invoice formats such as PDF, Word documents, images, scanned copies and emails are **not** considered e-Invoices"; e-invoices are structured XML exchanged through an accredited service provider on the Peppol network ([FTA e-invoicing](https://tax.gov.ae/en/taxes/Vat/uae.einvoicing.aspx)). Mandatory phases begin 1 January 2027 for businesses with AED 50 million or more in revenue, with smaller businesses due later (dates differ between sources; see Part 4). A PDF generator would mislead the very users it targets. A plain "quote" template without invoice claims is acceptable but low value. The earlier research listed Invoice and quote to PDF as a next-tier idea; this new evidence moves it to "do not build as an invoice tool". |
| **Passport and ID photo maker** | Specifications differ by country and change. The US State Department says not to alter photos with software, apps, filters or AI ([travel.state.gov](https://travel.state.gov/en/passports/apply/help/photos.html), from a search result). A cropped photo could be rejected, and the user pays the cost. |
| **Mortgage, rent-cap or property-fee calculators for the UAE** | They depend on regulator rules and fee tables that change, and I found no primary source I could confirm (**unverified**). Official calculators exist. Finance Calculator's loan payment already covers the neutral math. |
| **Zakat or inheritance calculators** | Religious rulings differ by school, and the gold price is a daily input. Offer prayer times and dates (already built), not rulings. |
| **Visa-requirement or "can I enter" checkers** | Rules change often and are country-specific; a wrong answer is costly. The Travel Days Counter counts days only. |
| **Account sync, cloud backup, accounts** | Needs a server and breaks the "no backend" rule (`requirements.md` §2). JSON backup, `.ics` and the installed web app are the substitutes. |
| **Push or timed reminders with the app closed** | Not possible in a web page without a push server; `.ics` export already covers it (see `useful-everyday-utilities.md`, cross-cutting constraint 1). |
| **More developer tools** | Developer Tools is already the largest category (29 of 77). Extra converters add little. |
| **A full Arabic UI before Phases 1-3** | L cost, no demand data, ongoing translation upkeep. Do the groundwork first. |
| **BMI, symptom or dosage tools** | Medical judgement and safety risk (consistent with the earlier rejection of dose calculators). |

---

## Part 4: Real-world validity checks for existing tools

For each tool that embeds rules or lists that change: what it holds, what the primary source says, what I found, and how to keep it current. General recipe for all of them: put the data in one dated file, show "rules checked on <date>" in the tool, add a test that fails when the date is more than N days old, and review on a calendar schedule.

| Tool and data | Primary source and finding | Keeping it current |
|---|---|---|
| **UAE Gratuity** (`uaeGratuity/utils/gratuity.js`): 21 days per year for years 1-5, 30 days after, part years pro-rata after year 1, cap of two years, last basic salary | The official page agrees on 21/30 days, the part-year rule, basic salary only and the two-year cap, and says it was updated 15 Oct 2026 ([u.ae: End of service benefits](https://u.ae/en/information-and-services/jobs/Sector-of-employment/employment-in-the-private-sector/end-of-service-benefits-for-employees-in-the-private-sector)). **Gaps the tool should flag in its notes:** an optional MoHRE savings scheme replaces gratuity when the employer joins (5.83% of basic for under 5 years, 8.33% after); UAE nationals follow pension rules instead; part-time work is pro-rated by contracted hours; payment is due within 14 days of termination. The two-year cap is worded "the wage of 2 years" on u.ae; the tool's code comment says "Remuneration (basic plus allowances)" (from Article 51). I could not confirm which reading the law intends, so the cap basis is **unverified**. Also unverified: any separate rules for DIFC and ADGM (the u.ae page says the scheme covers "the private sector and free zones" only) | Add a "rules checked 2026-12-02" stamp with the u.ae link. Quarterly check. Add the savings-scheme and nationals notes |
| **UAE holidays** (`src/utils/uaeHolidays.js`, used by Calendar, Working Days, Due Dates): fixed days plus Islamic days derived from the Umm al-Qura calendar | The official list is New Year (1 Jan), Eid Al Fitr (1-3 Shawwal, plus the 30th of Ramadan if Ramadan has 30 days), Arafah Day, Eid Al Adha (10-12 Dhu Al Hijjah), Hijri New Year, Prophet's birthday and National Day (2-3 Dec). "Islamic holidays are determined according to moon sighting." Holidays that fall on weekends or overlap are not moved; page updated 29 Oct 2026 ([u.ae: Public holidays](https://u.ae/en/information-and-services/public-holidays-and-religious-affairs/public-holidays)); legal basis Cabinet Resolution No. 27 of 2024. **Findings:** (1) the code does not model the extra "30th of Ramadan" day; (2) Umm al-Qura dates can differ from the sighted date by a day, and the Hijri tool already warns about that, but Calendar, Working Days and Due Dates show the date as fact. By my own Intl calculation (not an official source), Ramadan 1448 begins about 8 February 2027 and Shawwal on about 9 March 2027, so the first real test is within weeks | Add a small `announced.json` of official dates per year, filled from u.ae or WAM when the Cabinet announces them, and mark each Islamic holiday "expected" until then. Review each year before Ramadan, before Eid Al Adha and in October |
| **Percentage & VAT** (`percent.js`): VAT rate defaults to 5 | The FTA site's own calculator uses 5% ([FTA VAT page](https://tax.gov.ae/en/taxes/vat.aspx)), but that page does not state the standard rate in text, so I treat it as consistent but not independently confirmed. The rate is editable in the tool | Show "UAE standard rate 5%, checked <date>" beside the field. Not a tax advice tool |
| **Scam Link Checker, Public Suffix List** (`scamCheck/utils/suffixData.js`, regenerated by `scripts/update-suffix-list.js`, dated 2026-11-28) | The upstream list is refreshed daily and changes a few times a week; fetching more than once a day is "pointless" ([publicsuffix.org/list](https://publicsuffix.org/list/)). The page does not mention the MPL 2.0 licence, but the file header in the repo does (keep it) | Run the update script before each release and in a scheduled CI job, commit only if the list changed. Show the data date in the result (`SUFFIX_DATA_DATE` already exists) and warn when it is older than about 90 days (my choice of threshold) |
| **Scam Link Checker, brand and shortener lists** (`warnings.js`: 26 brands, shortener set) | These are hand-picked and there is no authoritative public list I could cite, so the lists are heuristics, not facts. The UAE entries (Salik, Emirates Post, Etisalat, Dubai Police, Emirates NBD) cannot be checked against one primary registry | Move to a data file with columns `domain`, `reviewed on` and `source`. Review each quarter against current scam alerts from the regulator you choose (for example the FTC for the US; a UAE equivalent still has to be picked). Add a test that every listed domain parses. State on screen that "no warnings" does not mean "safe" (the tool already avoids verdicts) |
| **Currency Converter** (desktop only) | Pulls from a community CDN package at `@latest`, not a central bank. For a primary alternative, the ECB publishes reference rates around 16:00 CET every working day for 29 currencies, "for information purposes only" and strongly discouraged for transactions ([ECB reference rates](https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html)). AED is not among the ECB's list as far as I know (**unverified**); the dirham's USD peg would need a Central Bank of the UAE source I did not find | Always show the "as of" date and source name (the tool already stores `date`). Consider ECB data plus a CBUAE-sourced AED rate. Pin a package version instead of `@latest` so an upstream change cannot silently alter results |
| **Time-based tools** (Timezone Converter, World Clock, Meeting Planner, Cron) | They use the browser's `Intl` time zone data. IANA updates its database periodically as governments change rules; the latest release is 2026f from 2026-10-27 ([IANA Time Zone Database](https://www.iana.org/time-zones)). Each browser or Electron build bundles its own copy, so an end-of-life Electron 29 will hold stale rules. How stale is **unverified** | Another reason to upgrade Electron (P9). Add a small note when the user's runtime is old |
| **Hijri and Prayer Times** | The tool uses `adhan` with the "Dubai" method (`prayer.js`), which applies fixed adjustments to angles of 18.2 degrees ([adhan-js](https://github.com/batoulapps/adhan-js), MIT; the README does not state the Dubai parameters, they are in the installed package). The UAE's official prayer-time source was not found, so how closely it matches the official timetable is **unverified**. The library warns that near the polar circles times can be invalid | Compare ten sample days against the official UAE timetable before presenting times as exact, and say "estimate; confirm with your local mosque or authority". Pin the adhan version (already 4.4.6) |
| **Card / IBAN Validator** (`IBAN_LENGTHS` table) | The official source is the SWIFT IBAN Registry; I could not fetch it (HTTP 403), so the table is **unverified** against it | Compare the table with the registry release notes at each release; add the registry version and date to the file header |
| **METAR/TAF and Boarding Pass decoders** | Formats follow aviation and IATA standards that are amended on a schedule. I did not check them in this research | Add the standard and edition to each decoder's help text and note changes at release time |
| **Working Days** (Saturday-Sunday weekend preset "UAE since 2022") | The label comes from the code (`workdays.js`); I did not verify it against a primary source (**unverified**) | Link the source in help or remove the date claim |

**E-invoicing dates differ between sources.** The Ministry of Finance moved the accredited-provider appointment deadline for businesses with AED 50 million or more from 31 July 2026 to 30 October 2026, and kept 1 January 2027 for implementation ([MoF news, 2026-05-10](https://mof.gov.ae/en/news/ministry-of-finance-announces-targeted-amendments-to-einvoicing-system-decisions/)). For smaller businesses the tax authority's published text of Ministerial Decision 244 gives 31 March 2027 to appoint and 1 July 2027 to implement, and government entities 1 October 2027 ([Ministerial Decision 244 of 2025 on the Implementation of the Electronic Invoicing System, as amended](https://tax.gov.ae/Datafolder/Files/Pdf/2026/legislation/Ministerial%20Decision%20No.%20244%20of%202025%20on%20The%20Implementation%20of%20the%20Electronic%20Invoicing%20System%20-%20publishing%20-%2007%202026.pdf), from a search-result summary). I did not read the consolidated text. If the app ever mentions e-invoicing, link the Ministry page rather than repeating dates.

---

## Where the evidence is weak

- **Need for new tools is a proxy.** For the new candidates (N1 to N4) I have official rules showing the problem exists, but no figure for how many people have it, and none showing that a small web tool changes outcomes. That is the case throughout, as in the earlier research.
- **Several sources were read only as search-result summaries.** These are flagged where used: CBUAE Rulebook pages, ICP and government.ae visa pages, EU EES pages, NSA and ACSC redaction documents, travel.state.gov, and the MoF/FTA e-invoicing decisions. Re-read them before turning any rule into code.
- **Not checked at all:** WCAG conformance of the real UI (no audit run); real bundle composition; whether the web build is hosted anywhere; Arabic voice availability; user demand for Arabic; Windows SmartScreen behaviour; the SWIFT IBAN registry; UAE prayer-time authority; the UAE weekend rule.
- **Browser support** comes from `@mdn/browser-compat-data` 8.1.11. Support values show the first version that shipped the feature, not partial-support caveats (notes were flagged but not read for each).
- **My own calculation** of Ramadan and Shawwal 1448 dates (via `Intl` `islamic-umalqura` in Node) is a prediction, not an announcement.

## Sources

**Repo (read, not external):** `requirements.md`, `ideas/README.md` and ideas 01-13, `docs/research/useful-everyday-utilities.md`, `docs/research/valuable-utilities-and-approaches.md`, `docs/handoff/due-dates.md`, `docs/backlog/how-it-works.md`, `src/config/utilities.js`, `src/config/help.js`, `public/index.html`, `public/electron.js`, `public/preload.js`, `package.json`, `src/utils/uaeHolidays.js`, `src/utils/searchUtilities.js`, `src/utilities/uaeGratuity/utils/gratuity.js`, `src/utilities/scamCheck/utils/`, `src/utilities/hijriPrayer/`, `src/utilities/backupRestore/utils/backup.js`.

**Web platform and standards**
- MDN, Making PWAs installable: https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable
- MDN, Storage quotas and eviction criteria: https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria
- MDN, CSP `connect-src`: https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/connect-src
- MDN, CSS logical properties: https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_logical_properties_and_values
- MDN browser-compat-data (v8.1.11): https://github.com/mdn/browser-compat-data
- W3C, What's new in WCAG 2.2: https://www.w3.org/WAI/standards-guidelines/wcag/new-in-22/
- W3C, Understanding 2.5.8 Target Size (Minimum): https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html
- W3C, Understanding 1.4.10 Reflow: https://www.w3.org/WAI/WCAG22/Understanding/reflow.html
- W3C, Understanding 1.4.3 Contrast (Minimum): https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html
- W3C, Understanding 3.1.1 Language of Page: https://www.w3.org/WAI/WCAG22/Understanding/language-of-page.html
- W3C Internationalization, Setting `dir` and `lang`: https://www.w3.org/International/questions/qa-html-dir
- web.dev, Interaction to Next Paint: https://web.dev/articles/inp
- web.dev, Service workers (Learn PWA): https://web.dev/learn/pwa/service-workers
- Create React App, Making a Progressive Web App: https://create-react-app.dev/docs/making-a-progressive-web-app/
- React blog, Sunsetting Create React App (2025-02-14): https://react.dev/blog/2025/02/14/sunsetting-create-react-app
- IANA Time Zone Database: https://www.iana.org/time-zones
- Public Suffix List: https://publicsuffix.org/list/

**Electron**
- Release schedule: https://releases.electronjs.org/schedule
- Timelines and support policy: https://www.electronjs.org/docs/latest/tutorial/electron-timelines
- Code signing: https://www.electronjs.org/docs/latest/tutorial/code-signing
- Updating applications: https://www.electronjs.org/docs/latest/tutorial/updates

**UAE government and regulators**
- u.ae, End of service benefits (private sector): https://u.ae/en/information-and-services/jobs/Sector-of-employment/employment-in-the-private-sector/end-of-service-benefits-for-employees-in-the-private-sector
- u.ae, Public holidays: https://u.ae/en/information-and-services/public-holidays-and-religious-affairs/public-holidays
- FTA, VAT: https://tax.gov.ae/en/taxes/vat.aspx
- FTA, UAE e-invoicing: https://tax.gov.ae/en/taxes/Vat/uae.einvoicing.aspx
- Ministry of Finance, targeted amendments to e-invoicing decisions (2026-05-10): https://mof.gov.ae/en/news/ministry-of-finance-announces-targeted-amendments-to-einvoicing-system-decisions/
- Ministerial Decision 243 of 2025: https://mof.gov.ae/wp-content/uploads/2025/09/Ministerial-Decision-no.-243-of-2025-on-the-Electronic-Invoicing-System.pdf
- Ministerial Decision 244 of 2025: https://mof.gov.ae/wp-content/uploads/2025/09/Ministerial-Decision-No.-244-of-2025-on-the-Implementation-of-the-Electronic-Invoicing-System.pdf
- ICP, permit to stay outside the country for more than 6 months: https://icp.gov.ae/en/services-details/?serviceid=68e352d65ae59b00117383fc
- ICP, renewal of residency permits: https://icp.gov.ae/en/services-details/?serviceid=64afe3c1035448005bd52e66
- UAE Government, visa rules for resident visa holders travelling abroad: https://government.ae/en/information-and-services/passports-and-traveling/visa-rules-for-uae-resident-visa-holders-travelling-abroad
- CBUAE Rulebook, Consumer Protection Standards: https://rulebook.centralbank.ae/en/rulebook/consumer-protection-standards
- CBUAE Rulebook, Article 2 Disclosure and Transparency: https://rulebook.centralbank.ae/en/rulebook/article-2-disclosure-and-transparency
- CBUAE Rulebook, Regulation 29/2011 (bank loans): https://rulebook.centralbank.ae/en/entiresection/1702

**Other governments and agencies**
- IRS, Substantial presence test: https://www.irs.gov/individuals/international-taxpayers/substantial-presence-test
- EU, What is the EES: https://travel-europe.europa.eu/ees/what-is-the-ees
- Council of the EU, How the entry/exit system works: https://www.consilium.europa.eu/en/policies/entryexit-system/
- European Commission, Schengen short-stay calculator: https://www.ec.europa.eu/assets/home/visa-calculator/calculator.htm
- European Central Bank, euro reference rates: https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html
- NSA, hidden data in PDFs (2008, archived copy): https://webarchive.library.unt.edu/eot2008/20080916073959/http://www.nsa.gov/snac/support/I733-028R-2008.pdf
- Australian Cyber Security Centre, Examination of Acrobat Pro DC redaction (2021): https://www.cyber.gov.au/sites/default/files/2023-03/PROTECT%20-%20An%20Examination%20of%20the%20Redaction%20Functionality%20of%20Adobe%20Acrobat%20Pro%20DC%202017%20%28October%202021%29.pdf
- US State Department, passport photos: https://travel.state.gov/en/passports/apply/help/photos.html

**Libraries**
- adhan-js (MIT): https://github.com/batoulapps/adhan-js
