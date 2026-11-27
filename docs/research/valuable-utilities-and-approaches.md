# Valuable utilities for dxjsutils: what to build and how

Research date: 2026-11-27. Scope: new utilities and app-level improvements that fit an offline, local-first Electron 29 + React 18 (CRA 5) toolbox. Each technical claim cites a source by number (`[n]`), and the full list is in §6. Anything I could not check against a primary source is marked **unverified**.

Effort scale: **S** is about a day or less, **M** is 2 to 4 days, and **L** is a week or more. Each estimate covers one developer building the utility, its pure-function tests and its help entry.

---

## 1. Summary

The app already has 71 utilities, plus a command palette, favorites, recents and per-tool help (§2). There is no point adding more small converters. The biggest remaining gaps are elsewhere:

1. **Data safety.** User records exist only in `localStorage`, and the app has no backup. The in-progress Expense Manager says outright that its stored data is "the only copy of someone's records" (`src/utilities/expenseManager/utils/store.js`).
2. **File round-tripping.** Every save goes through an `<a download>` blob (`src/utils/clipboard.js` `downloadFile`). The app never uses the native Save dialog, OS "Open with", or a global drop target.
3. **Depth in the file tools people use most.** PDF Tools only merges, extracts, removes and rotates. Image Tools only converts, compresses and turns images into a PDF. Neither can resize, crop, split, add page numbers, extract text or read barcodes.
4. **Electron hardening.** There is no CSP, no `setWindowOpenHandler`, and no check on IPC senders (`public/electron.js`, `public/index.html`). The Electron security checklist recommends all three [2].

### Top 10, ranked by user value against effort

| # | Recommendation | Theme | Value | Effort | New dependency |
|---|---|---|---|---|---|
| 1 | **Backup and restore of all app data** (JSON export and import, optionally encrypted) | Cross-cutting / privacy | Very high: it protects the only copy of expenses, notes and links | S | none |
| 2 | **Shared file-save layer**: native Save dialog over IPC, with a browser fallback | Cross-cutting | High: every exporting tool (more than 15) benefits | S–M | none |
| 3 | **PDF Tools v2**: split, page numbers and watermark, metadata edit and strip, PDF to images, text extraction | PDF | High | M | none (pdf-lib and pdfjs-dist are already installed) |
| 4 | **Image Tools v2**: resize, crop, rotate and flip, paste from clipboard, screen color picker | Image | High | S–M | none |
| 5 | **Electron hardening**: CSP, open external links in the system browser, IPC sender checks | Cross-cutting / security | High: lower risk with no UI cost | S | none |
| 6 | **Barcode and QR reader** from an image or file, which also feeds the Boarding Pass Decoder | Image / Aviation | High: it closes a gap the Boarding Pass tool itself mentions | M | `zxing-wasm` (MIT; reader wasm ≈ 0.95 MB) |
| 7 | **Hijri ⇄ Gregorian converter plus prayer times** | Productivity (UAE) | High for the UAE audience the app already serves (UAE holidays, UAE VAT) | S | `adhan` (MIT, ≈ 15 KB min) for prayer times; Hijri needs nothing |
| 8 | **File encryption** (AES-256-GCM, reusing `textEncryption/utils/aes.js`) | Privacy | Medium–high | S–M | none |
| 9 | **Expense Manager import** (bank CSV or XLSX) plus monthly budgets | Finance | High once that tool ships | M | none (SheetJS is installed) |
| 10 | **UAE end-of-service gratuity calculator** | Finance (UAE) | Medium–high, and a very common question | S | none |

Next tier: SQL over CSV/XLSX (sql.js, M), ZIP explorer (fflate, S–M), Markdown/HTML to PDF via `printToPDF` (S, Electron-only), `.ics` event export from Meeting Planner (S), HTML to Markdown (turndown, S), key-pair and CSR generator (M), JSON Schema validator (S–M, with a CSP caveat), hex/magic-byte file inspector (S), crosswind and density-altitude calculator (S), OCR (tesseract.js, L because of size), and tray plus global-hotkey quick launcher (S–M).

---

## 2. Existing inventory and patterns

### 2.1 Utilities (71, from `src/config/utilities.js`; the Expense Manager is uncommitted)

- **Productivity (22):** Calculator, Calendar (UAE holidays and notes), Useful Links, Date Difference, Timezone Converter, Markdown Editor, Currency Converter*, World Clock, Word Counter & Lorem Ipsum, Expense Manager (WIP), Finance Calculator (loan, compound, FV, PV, NPV, IRR, XIRR, ROI, payback, CAGR, inflation, WACC, leverage), Unit Converter, Percentage & VAT, Stopwatch & Timer (Pomodoro), Working Days (UAE holidays), Spreadsheet Viewer (xlsx/ods/csv to CSV/JSON/XLSX), Meeting Planner, Mind Map, Diagram Editor (Mermaid), Chart Maker (including bar and line race).
- **Developer Tools (28):** Regex Tester, String Tools, UUID, JSON Viewer, Cron Parser, YAML Comparator, YAML Key Sorter, Code Formatter (JSON, XML, HTML, CSS, SQL), cURL Decoder, cURL Builder, CSV Viewer, Unix Timestamp, IP/CIDR, Color Converter (WCAG), Number Systems, DNS Lookup*, Certificate Inspector*, HTTP Request Tester*, HTTP Mock Server*, Fake Data, Text Diff, URL Encode/Decode, JSON Converter (JSON, CSV, YAML), Line Tools, JSON to TypeScript, Chmod, JSON Diff, JSONPath & XPath, Code Playground.
- **Encoding & Security (12):** Base64, Hash Generator, JWT Decoder, Card/IBAN Validator, Password Generator, Text Encoders, HMAC, Text Encryption (AES-256-GCM with PBKDF2), JWT Encoder & Verifier, File Checksum, 2FA/TOTP, Bcrypt.
- **Media (5):** Image Tools (convert, compress, to PDF), QR Code Generator, PDF Tools (merge, extract, reorder, remove, rotate), Sign & Fill PDF, Image Metadata (view and strip EXIF/GPS).
- **Aviation (2):** METAR/TAF Decoder, Boarding Pass Decoder (BCBP, pasted text only).
- **Reference (2):** Cheatsheet, HTTP Status Codes & MIME.

`*` marks the 5 `electronOnly` tools.

**App shell features already present** (`src/App.jsx`, `src/components/`): Ctrl/Cmd+K command palette with ranked search (`utils/searchUtilities.js`), favorites, recents (last 8), last-tool restore, hash routing, a help drawer (F1 or `?`) backed by `config/help.js`, a per-tool Reset button, an error boundary, in-memory per-tool drafts (`utils/toolState.js`, which deliberately never writes to disk), `FileDrop`, `CopyButton`, SVG export, and OS light/dark following.

**Electron IPC surface** (`public/preload.js`): `readClipboard`, `dnsLookup`, `certInspect`, `httpRequest`, `currencyRates`, `startMockServer`/`stopMockServer`/`onMockRequest`. There is no file dialog, file system, `safeStorage`, `printToPDF`, tray or global-shortcut IPC.

### 2.2 How a utility is built (follow this for every recommendation below)

1. Create `src/utilities/<camelId>/<Pascal>.jsx` as a function component, with logic in `utils/*.js` as pure functions (`requirements.md` §4).
2. Register it in three places: an entry in `src/config/utilities.js` (`id`, `name`, `icon`, `category`, `description`, `version`, and `electronOnly` where needed), the lazy `UTILITY_COMPONENTS` map in `src/App.jsx`, and help in `src/config/help.js` (`summary`, `howTo[]`, `inputs`, `outputs`, `tips?`). `help.test.js` fails if a help entry is missing.
3. Put Jest tests of the pure `utils/` functions in `src/config/*.test.js`, polyfilling `crypto` and `TextEncoder` from Node as `moreTools.test.js` does. pdf.js imports must stay out of Jest because `import.meta` is unsupported there (`pdfSign/utils/render.js` comment).
4. Give the utility's CSS a short unique class prefix and use only CSS custom properties, following the airfield-signage design identity (`requirements.md` §5).
5. Persist only through `localStorage` (`requirements.md`: "don't add a persistence layer beyond localStorage"). Use `useToolState` for session drafts.
6. Electron-only features go through a preload `contextBridge` wrapper and `ipcMain.handle`, and the tool is hidden in browser builds.

### 2.3 Platform facts that constrain choices

The installed Electron is **29.4.6** (`node_modules/electron/package.json`). Electron 29 ships **Chromium 122.0.6261.39, Node 20.9.0 and V8 12.2** [1]. The table checks Chrome support data from MDN's browser-compat-data [14] against that version.

| Web API | First Chrome | Usable in Electron 29 (Chrome 122)? | Notes |
|---|---|---|---|
| `BarcodeDetector` | 83/88 | **macOS only** | "Supported on ChromeOS and macOS only" [14], so not on Windows or Linux. Use zxing-wasm instead |
| `EyeDropper` | 95 | Yes (not on Linux Wayland) | Samples anywhere on screen and needs a user gesture [14][16] |
| `showSaveFilePicker` / `showOpenFilePicker` | 86 | Probably | Needs a secure context and a user gesture [17]. `file:` origins count as "Potentially Trustworthy" [21]. Behaviour inside Electron is **unverified**, so prefer `dialog` over IPC (§4.2) |
| `createImageBitmap` with `resizeWidth`/`resizeHeight`/`resizeQuality` | 54 | Yes | `resizeQuality` accepts `pixelated`, `low`, `medium` or `high` [18][14] |
| `CompressionStream` gzip/deflate · deflate-raw | 80 · 103 | Yes | No brotli or zstd [14] |
| `OffscreenCanvas` | 69 | Yes | [14] |
| `Intl.Segmenter` | 87 | Yes | Grapheme-correct counts [14] |
| `Intl.supportedValuesOf` (calendars incl. `islamic-umalqura`) | Baseline | Yes | [20] |
| WebCrypto **Ed25519** · X25519 | **137** · 133 | **No** | Offer RSA, ECDSA P-256/P-384 and ECDH only [14] |
| `navigator.clipboard.read()` (images) | 76 | Yes, with the `clipboard-read` permission | [14] |
| Web Workers via `new Worker(new URL('./w.js', import.meta.url))` | n/a | Yes (webpack 5) | The URL must be written inline, not held in a variable [38]. The repo already uses `new URL(..., import.meta.url)` for the pdf.js worker |

---

## 3. Recommendations by theme

### A. PDF

#### A1. PDF Tools v2: split, page numbers, watermark, metadata, PDF to images, text extraction (Top-10 #3, M)

- **Value:** These are the most common PDF jobs after merging. Users currently hand files to websites for them, which is the privacy problem a local toolbox exists to solve.
- **Approach:** Add tabs to the existing `pdf-tools`, or a new `pdf-tools-plus` if the component grows too large. Reuse `utils/pdf.js` `load()` and `parsePageRanges`.
  - *Split:* for each range group, `PDFDocument.create()`, then `copyPages(src, idx)`, then `addPage`. Download the files one by one, or as a ZIP (see C2).
  - *Page numbers and watermark:* `pdfDoc.embedFont(StandardFonts.Helvetica)`, then `page.drawText(text, { x, y, size, font, opacity, rotate: degrees(45) })` [22].
  - *Metadata edit and strip:* `setTitle`, `setAuthor`, `setSubject`, `setKeywords`, `setProducer`, `setCreator` [22]. This pairs naturally with Image Metadata's "remove hidden data" message.
  - *PDF to PNG/JPEG:* pdf.js `page.getViewport({ scale })`, then `page.render({ canvasContext, viewport })`, then `canvas.toBlob` [23][24]. Reuse `pdfSign/utils/render.js` `openPdf`.
  - *Text extraction:* `page.getTextContent()`, joining `items[].str`. pdf.js normalises all whitespace to spaces [23], so rebuild line breaks from the `transform[5]` y-coordinate changes (**unverified** heuristic).
- **Dependencies:** none.
- **Risks:**
  - The standard fonts are WinAnsi-only, so Arabic or other non-Latin watermark text throws. Unicode needs `@pdf-lib/fontkit` (MIT, ≈ 0.76 MB min [41]) plus a bundled font [22].
  - pdf-lib "does not currently support encrypted documents" [22]. pdf.js can open them with `getDocument({ password })` [24], so the only way to "unlock" a PDF is to rasterise it, which loses its text.
  - Do not promise "compress PDF". Re-rendering pages to JPEG is lossy. If it is offered, label it "Flatten to images".
- **Tests:** range grouping for split, and the coordinate maths for number placement (pure functions). pdf-lib round-trips already run in Jest (`moreTools.test.js`).

#### A2. Markdown/HTML to PDF (S, Electron-only)

- **Value:** The Markdown Editor exports, but not to a well-paginated PDF.
- **Approach:** Add a new IPC call `printHtmlToPdf(html, opts)`. In main, load the HTML into a hidden `BrowserWindow` (`show: false`, sandboxed, no preload) as a data URL. Call `webContents.printToPDF({ pageSize: 'A4', printBackground: true, margins, displayHeaderFooter, footerTemplate })`, which returns `Promise<Buffer>` [7], and send the bytes back to the renderer.
- **Risks:** Sanitise the HTML that `marked` outputs before loading it. Block navigation in the hidden window (`will-navigate`, `setWindowOpenHandler` → deny) [7][12].

### B. Image and barcode

#### B1. Image Tools v2: resize, crop, rotate and flip, paste, color picker (Top-10 #4, S–M)

- **Value:** Resize and crop are the most requested image jobs, and the tool currently does neither.
- **Approach:**
  - *Resize:* `createImageBitmap(file, { resizeWidth, resizeHeight, resizeQuality: 'high' })` [18].
  - *Crop:* `createImageBitmap(file, sx, sy, sw, sh)` [18], with a drag rectangle in the UI.
  - *Rotate and flip:* canvas `ctx.rotate` and `ctx.scale(-1, 1)`.
  - Keep the existing `canvas.toBlob(mime, quality)` export.
  - *Paste:* `navigator.clipboard.read()`, then a `ClipboardItem` `image/*` blob [14]. In Electron the reliable route is a new IPC call around `clipboard.readImage().toPNG()` [6].
  - *Screen color picker:* `new EyeDropper().open()` → `{ sRGBHex }`, from a button click [16]. Put this in Color Converter and feed the result into its WCAG contrast check.
  - *Favicon set:* render 16/32/48/180/192/512 PNGs. A real `.ico` container needs a small hand-written ICONDIR writer (**unverified** effort, about 40 lines).
- **Dependencies:** none.
- **Risks:** `imageOrientation: 'from-image'` is the default, so EXIF rotation is applied [18]. Re-encoding also drops EXIF, which is worth saying in the UI because it helps privacy.

#### B2. Barcode and QR reader (Top-10 #6, M)

- **Value:** The Boarding Pass Decoder currently tells users to "Scan … with any barcode-scanner app and paste the text here" (`BoardingPass.jsx:41`). Reading PDF417 or Aztec straight from a screenshot or a PDF page closes that loop. The same reader also decodes Wi-Fi and URL QR codes from screenshots.
- **Approach:** Use `zxing-wasm/reader` with `readBarcodes(blobOrImageData, { formats: ['PDF417','Aztec','QRCode','DataMatrix', …], tryHarder: true })` [29].
  - Serve the wasm locally with `prepareZXingModule({ overrides: { locateFile: (p) => <bundled url> } })` [29] so it never calls a CDN.
  - Input sources: `FileDrop`, clipboard paste (B1), or a PDF page rendered through pdf.js (A1).
  - Add a "Send to Boarding Pass Decoder" button using the handoff described in §4.6.
- **Why not `BarcodeDetector`:** Chrome supports it only on ChromeOS and macOS [14].
- **Dependency:** `zxing-wasm` 3.1.8. The wasm code is MIT, zxing-cpp is Apache-2.0 and zint is BSD-3 [29]. The reader wasm is 946 KB [41] (the README says about 1.04 MiB for the reader subpath [29]). Load it lazily.
- **Risks:** Camera scanning is out of scope. `getUserMedia` would need Electron permission handling (**unverified**) and adds little on a desktop.

#### B3. OCR, image to text (L)

- **Value:** High for occasional users, such as copying text from screenshots or scanned receipts (this also feeds the Expense Manager).
- **Approach:** tesseract.js `createWorker('eng')`, then `worker.recognize(image)`, then `terminate()` [27]. For offline use, set `workerPath`, `corePath` (a directory holding all 4 core variants) and `langPath` (`<langPath><code>.traineddata.gz`) to bundled files [28]. Otherwise it downloads from jsDelivr [28].
- **Dependency:** `tesseract.js` 7.0.0 (Apache-2.0) [40]. The core wasm is about 2.9–3.5 MB per variant, and all four are expected [28][41]. `eng.traineddata.gz` is 2.95 MB (`best_int`) or 10.9 MB (`4.0.0`) [41]. Expect roughly 15 MB or more added to the installer. Arabic would need its own traineddata (size **unverified**).
- **Risks:** "Tesseract.js does not support PDF files" [27], so render pages with pdf.js first. Install size is the main cost, which is why this ranks below the Top 10.

### C. Data and file conversion

#### C1. SQL over CSV/XLSX (M)

- **Value:** Lets power users run `GROUP BY`, `JOIN` and filters on exports without Excel. This complements CSV Viewer, Spreadsheet Viewer and Chart Maker.
- **Approach:**
  - Parse with the existing SheetJS (`XLSX.read`, then `XLSX.utils.sheet_to_json`) [25].
  - Load the data with `initSqlJs({ locateFile })`, `new SQL.Database()`, a `CREATE TABLE`, then a prepared `INSERT` with `stmt.bind`/`step`, and `stmt.free()` afterwards [26].
  - Query with `db.exec(sql)`, which returns `[{columns, values}]` [26].
  - Export results with `json_to_sheet` / `sheet_to_csv` [25], and offer "Chart this" as a handoff to Chart Maker.
  - Also open `.sqlite` files directly with `new SQL.Database(uint8array)`, and save with `db.export()` [26].
  - Run it in a worker (`worker.sql-wasm.js`) for large files [26].
- **Dependency:** `sql.js` 1.17.0 (MIT) [40]. `sql-wasm.wasm` is 688 KB and the JS is 64 KB [41]. Lazy-load both.
- **Risks:** The whole database lives in memory [26]. Cap it at roughly 100–200 MB of input (**unverified** threshold). Infer column types the way Chart Maker already detects number, date and text columns.
- **Alternative rejected:** `@duckdb/duckdb-wasm` is about 149 MB unpacked on npm [40], which is too big.

#### C2. ZIP explorer and creator (S–M)

- **Value:** Lets users peek into, extract from or build ZIPs without leaving the app. It also gives multi-file outputs (split PDF, converted images) a single download.
- **Approach:** fflate `unzip(u8, { filter })` / `unzipSync` and `zip({ 'a.txt': u8 })`. The async variants run in workers automatically, with about 50 ms of overhead [30]. Use `strFromU8` for previews [30]. Show a tree of entries with sizes and compression ratio, and reuse the File Checksum and Hex Inspector (D3) on single entries.
- **Dependency:** `fflate` 0.8.3 (MIT), about 8 KB min for the core and at most about 33 KB [30][40]. Native `CompressionStream('deflate-raw')` (Chrome 103 [14]) could replace it but needs a hand-written ZIP container, which is not worth it.
- **Risks:** fflate's README says nothing about encrypted ZIPs [30], so treat them as unsupported. Guard against zip bombs by checking each entry's `originalSize` before inflating (**unverified** field availability in filter info).

#### C3. HTML to Markdown (S)

- **Approach:** Use `new TurndownService({ headingStyle: 'atx', codeBlockStyle: 'fenced' }).use(turndownPluginGfm.gfm).turndown(html)` [35]. Put it in the Markdown Editor as "Paste HTML" or "Import .html", and accept rich clipboard HTML through the Electron `clipboard.readHTML()` IPC [6].
- **Dependency:** `turndown` 7.2.5 (MIT, ≈ 27 KB UMD) [40][41], plus `turndown-plugin-gfm` (license **unverified**).

#### C4. Calendar `.ics` export from Meeting Planner, Working Days and Calendar notes (S)

- **Value:** Turns a chosen meeting slot into something users can open in Outlook or Apple Calendar.
- **Approach:** Write a small generator with no dependency. `VCALENDAR` requires `PRODID` and `VERSION` (RFC 5545 §3.6), and each `VEVENT` requires `DTSTAMP` and `UID` (§3.6.1). Lines end in CRLF, should be folded at 75 octets, and are UTF-8 (§3.1) [36]. Use UTC `DTSTART:YYYYMMDDTHHMMSSZ` to avoid writing a `VTIMEZONE`. Save the file as `text/calendar` (§8.1) [36].
- **Tests:** line folding, escaping of `,;\` and newlines, and UTC formatting.

### D. Text and developer tools

#### D1. JSON Schema validator (S–M)

- **Approach:** Ajv `new Ajv({ allErrors: true }).compile(schema)(data)`, with errors mapped to JSON Pointer paths shown in the JSON Viewer tree.
- **Risk, which interacts with §4.3:** Ajv generates code with `new Function`, so under a CSP `script-src` must include `'unsafe-eval'`, which Ajv itself says is "NOT recommended" [33]. Its standalone precompilation does not fit, because the schemas here are supplied by the user at runtime. Options: run Ajv inside a sandboxed iframe or worker with its own policy (**unverified** CSP inheritance for workers), or choose a validator that does not use eval (none verified here).
- **Dependency:** `ajv` 8.20.0 (MIT) [40].

#### D2. Key pair, CSR and self-signed certificate generator (M)

- **Value:** Complements the Certificate Inspector and JWT Encoder. Developers need test certificates and keys often.
- **Approach:**
  - Generate keys with `crypto.subtle.generateKey` for RSA-PSS, RSASSA-PKCS1-v1_5, ECDSA P-256/P-384 or ECDH.
  - Export with `exportKey('spki' | 'pkcs8' | 'jwk')` and wrap the base64 in PEM headers, as MDN shows [19].
  - Make certificates with `@peculiar/x509` `X509CertificateGenerator.createSelfSigned({ name, keys, signingAlgorithm, extensions })`. Parse any PEM, Base64, hex or DER with `new X509Certificate(pem)` [34]. CSRs use `Pkcs10CertificateRequestGenerator` (README only links an example [34], so details are **unverified**).
- **Platform limit:** No Ed25519 or X25519 in Chrome 122 [14]. OpenSSH-format keys need a custom encoder (**unverified** effort).
- **Dependency:** `@peculiar/x509` 3.1.0 (MIT, ≈ 183 KB unpacked) [40].

#### D3. Hex and magic-byte file inspector (S)

- **Approach:** No dependency. Read the file with `File.arrayBuffer()` and show a virtualised hex and ASCII view. Detect the real type from leading bytes (`%PDF`, `PK\x03\x04`, `\x89PNG`, `\xFF\xD8\xFF`) and flag extension mismatches. Offer "Open in…" handoffs (§4.6). Reuse File Checksum's hashing.

#### D4. Small upgrades to existing tools (S each)

- Word Counter: count grapheme clusters with `Intl.Segmenter` (Chrome 87 [14]) so emoji and combining marks count correctly.
- Base64: add file to data URI and data URI to file.
- JSON Converter: add XML ⇄ JSON (`DOMParser` is already used by the XPath tester).

### E. Finance and the UAE audience

The Calendar, Working Days and VAT tools are already UAE-specific, so UAE-focused tools match the existing audience.

#### E1. Hijri ⇄ Gregorian converter plus prayer times (Top-10 #7, S)

- **Hijri approach:** No dependency for Gregorian to Hijri: `new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { day:'numeric', month:'long', year:'numeric' })`. `islamic-umalqura` is a supported calendar type [20]. Intl only formats dates, so Hijri to Gregorian needs a binary search over days, checked with `formatToParts`. Also add a Hijri row to the Calendar month view.
- **Prayer times approach:** adhan `new PrayerTimes(new Coordinates(lat, lng), date, CalculationMethod.Dubai())` [32]. `Dubai()` is documented as "Used in the UAE", with 18.2° Fajr and Isha angles and 3-minute offsets [31]. Bundle coordinates for the 7 emirates' capitals and avoid geolocation (Electron geolocation behaviour is **unverified**). Pair it with Stopwatch notifications.
- **Dependency:** `adhan` 4.4.6 (MIT, ≈ 15 KB min) [40][41].
- **Risks:** Official UAE Hijri dates depend on moon sighting, so label Umm al-Qura results "approximate (±1 day)". Treat this as **unverified** for the UAE specifically. Prayer times can differ by a minute or two from local mosque timetables.

#### E2. UAE end-of-service gratuity calculator (Top-10 #10, S)

- **Rules (dubai.ae [39]):** Gratuity is based on the last **basic** salary. There is nothing for under one year of continuous service. It is 21 days' salary per year for years 1 to 5, and 30 days per year after the first five.
- **Unverified against the law text** (secondary sources only): the cap of two years' wage and proration of part years under Federal Decree-Law No. 33 of 2021, Articles 51–53; a daily wage of basic ÷ 30; and the exclusion of unpaid-leave days. Check these against the official MOHRE or u.ae text before shipping, and show a "not legal advice" note.
- **Approach:** Pure functions in `utils/gratuity.js`, with inputs for start and end date, basic salary and unpaid days. Reuse `date-fns` for service length. Show a year-by-year breakdown.

#### E3. Expense Manager: statement import and budgets (Top-10 #9, M; additive to the WIP tool)

- **Approach:**
  - Read the bank CSV or XLSX with `XLSX.read`, then `sheet_to_json(ws, { header: 1 })` [25].
  - Show a column-mapping step (date, description, amount or debit/credit, currency) and save the mapping per bank name in `localStorage`.
  - De-duplicate on a hash of date, amount and description.
  - Validate everything through the existing `validateState` (`utils/ledger.js`) before merging.
  - Budgets: a monthly cap per category, shown as progress in `Spending.jsx`.
  - Export to XLSX with `json_to_sheet` [25].
  - "Chart spending" hands off to Chart Maker.
- **Risks:** Bank date formats vary, so reuse Chart Maker's date detection. Run a backup (§4.1) before every bulk import.

#### E4. Invoice and quote to PDF (M, next tier)

Draw the invoice with pdf-lib `drawText` / `drawRectangle` and embed a logo with `embedPng` [22]. Add UAE VAT lines from the Percentage & VAT logic. Arabic or other non-Latin text needs fontkit (A1 risk).

### F. Privacy and security

#### F1. File encryption (Top-10 #8, S–M)

- **Value:** Lets users encrypt a file before emailing it or putting it on a USB stick, with no installs.
- **Approach:** Generalise `textEncryption/utils/aes.js` from strings to `Uint8Array`, keeping the same versioned header (`version | salt | iv | ciphertext+tag`). Output `<name>.dxenc`. For files over about 100 MB, chunk the data with a per-chunk IV and counter (**unverified** size limits for WebCrypto `encrypt` in Chromium).
- **Improvement to bring along:** the current PBKDF2 count is 310,000. OWASP now recommends **600,000** for PBKDF2-HMAC-SHA256 [37]. Bump the format version so old ciphertexts still decrypt.
- **Dependency:** none.

#### F2. Secrets at rest with `safeStorage` (M, Electron-only, optional)

- **Use:** encrypt sensitive persisted data, such as an optional saved TOTP secret list or the backup key, through a new IPC call.
- **Electron 29 API:** sync methods only: `isEncryptionAvailable`, `encryptString` and `decryptString`, all main-process [5]. Newer Electron adds async variants and deprecates the sync ones for removal in Electron 46 [4]. Put a thin wrapper around them now.
- **Platform caveat:** on Linux with no secret store the backend is `basic_text`, meaning a hard-coded password and effectively no protection. Detect this with `getSelectedStorageBackend()` and warn the user [4][5]. On Windows, DPAPI protects against other users but not against other apps running as the same user [4].
- **Fit:** this conflicts with the current design choice that secrets never touch disk (`utils/toolState.js`). Make it opt-in per tool.

#### F3. Clipboard history (M; deliberately not ranked)

Electron 29 `clipboard` has `readText`, `readImage`, `readHTML` and `availableFormats`, but **no change event** [6], so history needs polling in main. That is a privacy risk, because passwords copied from password managers would be captured. If built at all, make it opt-in, memory-only, and exclude anything that looks like a secret.

### G. Aviation (extends the existing category)

#### G1. Wind components, pressure altitude and density altitude (S)

- **Crosswind and headwind:** `crosswind = V·sin(θ)` and `headwind = V·cos(θ)`, where θ is the angle between wind and runway. This is standard trigonometry; no primary source was fetched.
- **Density altitude:** the NWS calculator takes temperature, *station* pressure (not the altimeter setting) and dew point [43]. Its formula is in a linked PDF that was not read, so treat it as **unverified**.
- **Approach:** Prefill the inputs from a decoded METAR using the existing METAR decoder `utils`.

#### G2. Great-circle distance and flight time between airports (M)

- **Approach:** Haversine distance between two IATA/ICAO codes. OurAirports publishes `airports.csv` daily [42]. It is 12.8 MB raw, so pre-trim it at build time to airports with IATA codes and keep only ident, IATA, name, lat, lon and timezone if available. Display the result in km, nm and mi using the Unit Converter's conversions.
- **Risk:** The OurAirports licence (stated as public domain on their site) could not be verified because the site's certificate had expired at fetch time. It is **unverified**.

### H. Desktop integration

#### H1. Tray icon and global hotkey quick launcher (S–M)

- **Approach:**
  - Register `globalShortcut.register('CommandOrControl+Shift+Space', show)` after `ready`. It works without focus but silently fails if another app holds the accelerator, so show an error [9].
  - Wayland needs a portal identity (`desktopName`) [9].
  - Create `new Tray(templateImage)` with a `setContextMenu` listing favorites. macOS icons must be Template images, and Linux `click` semantics vary [10].
  - The renderer opens the command palette when the window is shown.
- **Value:** Turns the app into an always-available toolbox rather than one people forget to open.

---

## 4. Cross-cutting improvements to the app

What already exists: search (command palette), favorites, recents and per-tool drag-and-drop (`FileDrop`). The gaps are below.

### 4.1 Backup and restore (Top-10 #1, S)

- **Keys in use:** `theme`, `favorites`, `recents`, `lastUtility`, `hideInstructions`, `calendarNotes`, `usefulLinks`, `meetingPlannerZones`, `expenseManager`, `expenseManager:unreadable`, plus whatever Mind Map and Currency Converter store (they use `localStorage` too).
- **Approach:**
  - Add a "Backup & restore" view in Help or Settings. Export `{ app: 'dxjsutils', format: 1, exportedAt, data: { key: parsedValue } }`, optionally encrypted with `aes.js` (F1).
  - On restore, offer per-key overwrite or merge, check `expenseManager` with `validateState`, and keep the pre-restore values under a `:before-restore` key, the same way the Expense Manager already sets unreadable data aside.
  - Save through §4.2.
  - Optional reminder: if the last backup is more than 30 days old and the Expense Manager has more than N entries, show a banner.
- **Why it matters:** In Electron, `localStorage` lives under `app.getPath('userData')` [8] (exact subfolder **unverified**). Uninstalling the app, clearing it, or moving to a new machine loses the data, and the app has no sync.
- This stays within the rule of persisting nothing beyond `localStorage`.

### 4.2 Shared file layer (Top-10 #2, S–M)

- **API:** `src/utils/files.js` exporting `saveFile({ suggestedName, data, mime, filters })` and `openFiles({ accept, multiple })`.
- **Electron:** add preload `saveFile(name, bytes, filters)`, which calls `dialog.showSaveDialog(win, { defaultPath, filters })` and checks `canceled`/`filePath` [3]. Main then runs `fs.promises.writeFile` and returns the path. Follow up with an optional "Show in folder" button (`shell.showItemInFolder`, not fetched).
- **Optional:** `webUtils.getPathForFile(file)` from preload [11] (new in Electron 29, replacing `File.path` [1]) lets "Save next to original" default to the source folder.
- **Browser:** use `showSaveFilePicker({ suggestedName, types })`, then `createWritable()` [17]. Fall back to the current `downloadFile`.
- **Security:** validate `event.senderFrame` URL in each new `ipcMain.handle` [2]. Never take a raw path from the renderer for reading. Only write to the path the dialog returned in the same call.
- Then migrate `downloadFile` callers one by one. There are about 7 files using `createObjectURL` or `download`, plus every tool that calls `downloadFile`.

### 4.3 Electron hardening (Top-10 #5, S)

- **CSP:** add a `<meta http-equiv="Content-Security-Policy">` to `public/index.html` [2], for example `default-src 'self'; img-src 'self' data: blob:; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; script-src 'self'`.
  - Test Mermaid, pdf.js (`isEvalSupported: false` is already set), Code Playground's `srcdoc` sandbox iframe, and Chart Maker. Each one's CSP needs are **unverified**.
  - Ajv (D1) would need `'unsafe-eval'` [33].
- **External links:** Useful Links, Diagram Editor and Image Metadata use `target="_blank"`. Without a handler these open in-app Electron windows [12]. Add `mainWindow.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; })` [12][7] and a `will-navigate` guard [7].
  - Checklist items 13–15: limit navigation, limit new windows, and do not pass untrusted content to `openExternal` [2].
  - Whether `preload` (and so `window.electron.httpRequest`) is inherited by those child windows is **unverified**. The docs list only node integration, context isolation and JavaScript as inherited [12]. Fix it regardless.
- **IPC sender validation:** add it to the existing handlers [2]. The `sandbox` default has applied since Electron 20 [2] and is already in effect because no override is set.

### 4.4 App-level drop target and "Open with" (M)

- **Global drop:** a drop anywhere outside a `FileDrop` opens a chooser of tools for that type, for example `.pdf` → PDF Tools, Sign & Fill, Barcode Reader; images → Image Tools, Metadata, Barcode Reader; `.csv`/`.xlsx` → CSV Viewer, Spreadsheet Viewer, Chart Maker, SQL; anything → Checksum, Hex Inspector. Detect the type from magic bytes (D3).
- **OS integration:**
  - Add electron-builder `fileAssociations` (`ext`, `name`, `role`, `mimeType` for Linux) [13].
  - Handle macOS `open-file`, registered before `ready` [8].
  - On Windows and Linux, read `process.argv` and use `requestSingleInstanceLock` plus `second-instance` `argv` [8].
  - The Windows build target is `zip`, and Windows file associations apply only to NSIS (and only with `perMachine`) [13], so Windows gets "Open with" only from an NSIS installer.

### 4.5 Search keywords (S)

`searchUtilities` matches only name, description and category. Add an optional `keywords: []` field to `utilities.js` entries, for example `sha256`, `md5` → Hash Generator; `epoch` → Unix Timestamp; `subnet` → CIDR; `ocr`, `scan`, `barcode`; `gratuity`, `eos`. Score keyword hits between name and description matches, and extend `help.test.js` with a few keyword assertions.

### 4.6 Tool-to-tool handoff (S–M)

Add a tiny `handoff(toolId, payload)` that writes the payload into the target's `useToolState` draft (`utils/toolState.js` keys are `${toolId}:${name}`) and navigates there. Use it for: barcode → Boarding Pass; SQL or CSV → Chart Maker; PDF page → Barcode or OCR; JSON output → JSON Viewer or Diff; Meeting Planner → `.ics`.

### 4.7 Heavy work off the main thread (S per tool)

Move PDF merge/split, File Checksum of large files, sql.js and OCR into workers using `new Worker(new URL('./x.worker.js', import.meta.url))`, with the URL written inline [38]. Keep pure logic in `utils/` so Jest still covers it.

---

## 5. Considered and not recommended (for now)

| Idea | Reason |
|---|---|
| `BarcodeDetector` as the reader | Chrome supports it only on macOS and ChromeOS [14] |
| Ed25519 or X25519 key tools via WebCrypto | Need Chrome 133/137 [14]; Electron 29 ships Chrome 122 [1] |
| DuckDB-wasm for SQL | About 149 MB unpacked on npm [40]; sql.js is 0.75 MB [41] |
| OpenPGP tool (`openpgp`) | LGPL-3.0+ and about 17 MB unpacked [40]; licence and size cost outweigh demand |
| "Compress PDF" | No lossless path with pdf-lib, and rasterising is lossy (A1) |
| Clipboard history enabled by default | No change event, so it needs polling, and it would capture copied passwords [6] |
| Live web data tools (weather, stocks) | Break the offline promise; only the Currency Converter crosses that line today |

---

## 6. Sources

Fetched 2026-11-27.

1. Electron 29.0.0 release notes (Chromium 122.0.6261.39, Node 20.9.0, V8 12.2, `webUtils`): https://www.electronjs.org/blog/electron-29-0
2. Electron Security checklist (CSP, sandbox default since 20, IPC sender validation, navigation and new-window limits): https://www.electronjs.org/docs/latest/tutorial/security
3. Electron `dialog` (`showSaveDialog`, `showOpenDialog`): https://www.electronjs.org/docs/latest/api/dialog
4. Electron `safeStorage`, latest (async API, sync deprecated for Electron 46, platform backends): https://www.electronjs.org/docs/latest/api/safe-storage
5. Electron v29.4.6 `safeStorage` doc (sync-only methods, `getSelectedStorageBackend`): https://github.com/electron/electron/blob/v29.4.6/docs/api/safe-storage.md
6. Electron v29.4.6 `clipboard` doc (`readImage`, `readHTML`, `availableFormats`; no change event; main or non-sandboxed renderer): https://github.com/electron/electron/blob/v29.4.6/docs/api/clipboard.md
7. Electron `webContents` (`printToPDF`, `setWindowOpenHandler`, `will-navigate`): https://www.electronjs.org/docs/latest/api/web-contents
8. Electron `app` (`open-file`, `requestSingleInstanceLock`, `second-instance`, `getPath('userData')`): https://www.electronjs.org/docs/latest/api/app
9. Electron `globalShortcut`: https://www.electronjs.org/docs/latest/api/global-shortcut
10. Electron `Tray`: https://www.electronjs.org/docs/latest/api/tray
11. Electron `webUtils.getPathForFile`: https://www.electronjs.org/docs/latest/api/web-utils
12. Electron "Opening windows from the renderer" (`window.open`, `target=_blank`, inheritance, `setWindowOpenHandler`): https://www.electronjs.org/docs/latest/api/window-open
13. electron-builder 24.13.3 `FileAssociation` type (`node_modules/app-builder-lib/out/options/FileAssociation.d.ts`; Windows NSIS-only with `perMachine`): https://www.electron.build/
14. MDN browser-compat-data, raw JSON for `api/BarcodeDetector`, `EyeDropper`, `Window` (`showSaveFilePicker`/`showOpenFilePicker`), `_globals/createImageBitmap`, `CompressionStream`, `SubtleCrypto` (ed25519/x25519), `OffscreenCanvas`, `Clipboard`, `javascript/builtins/Intl/Segmenter`: https://github.com/mdn/browser-compat-data
15. MDN Barcode Detection API (formats, secure context): https://developer.mozilla.org/en-US/docs/Web/API/Barcode_Detection_API
16. MDN EyeDropper API: https://developer.mozilla.org/en-US/docs/Web/API/EyeDropper_API
17. MDN `showSaveFilePicker()`: https://developer.mozilla.org/en-US/docs/Web/API/Window/showSaveFilePicker
18. MDN `createImageBitmap()`: https://developer.mozilla.org/en-US/docs/Web/API/Window/createImageBitmap
19. MDN `SubtleCrypto.exportKey()` (spki, pkcs8, jwk, raw; PEM example): https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto/exportKey
20. MDN `Intl.supportedValuesOf()` and calendar types (`islamic-umalqura`): https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/supportedValuesOf
21. W3C Secure Contexts §3.1 step 6 ("file" scheme is Potentially Trustworthy): https://w3c.github.io/webappsec-secure-contexts/
22. pdf-lib README (copyPages, embedFont, drawText, metadata setters, forms, no encryption support, WinAnsi limits, fontkit, MIT): https://github.com/Hopding/pdf-lib
23. pdf.js `PDFPageProxy` API (`getTextContent`, `render`, `getViewport`): https://mozilla.github.io/pdf.js/api/draft/module-pdfjsLib-PDFPageProxy.html
24. pdfjs-dist 4.10.38 type definitions (`getDocument` `password`, render `canvasContext`): `node_modules/pdfjs-dist/types/src/display/api.d.ts` (https://github.com/mozilla/pdf.js)
25. SheetJS utility functions: https://docs.sheetjs.com/docs/api/utilities/
26. sql.js README: https://github.com/sql-js/sql.js
27. tesseract.js README (API, 100+ languages, no PDF input, Apache-2.0): https://github.com/naptha/tesseract.js
28. tesseract.js local installation (`workerPath`, `corePath`, `langPath`): https://github.com/naptha/tesseract.js/blob/master/docs/local-installation.md
29. zxing-wasm README (`readBarcodes`, formats, `prepareZXingModule`, subpaths, licences): https://github.com/Sec-ant/zxing-wasm
30. fflate README (zip/unzip API, workers, size, MIT): https://github.com/101arrowz/fflate
31. adhan-js calculation methods (`Dubai()`, `UmmAlQura()`, …): https://github.com/batoulapps/adhan-js/blob/master/METHODS.md
32. adhan-js README (usage, MIT): https://github.com/batoulapps/adhan-js
33. Ajv security (CSP `unsafe-eval`, standalone code, untrusted schemas): https://ajv.js.org/security.html
34. @peculiar/x509 README: https://github.com/PeculiarVentures/x509
35. Turndown README: https://github.com/mixmark-io/turndown
36. RFC 5545 iCalendar (§3.1, §3.6, §3.6.1, §8.1): https://www.rfc-editor.org/rfc/rfc5545
37. OWASP Password Storage Cheat Sheet (PBKDF2-HMAC-SHA256 600,000): https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html
38. webpack 5 Web Workers guide: https://webpack.js.org/guides/web-workers/
39. Dubai.ae end-of-service gratuity: https://www.dubai.ae/living/jobs-employment/end-of-service-gratuity
40. npm registry metadata (version, licence, unpacked size), `https://registry.npmjs.org/<pkg>/latest`, for sql.js, fflate, tesseract.js, tesseract.js-core, zxing-wasm, jsqr, adhan, ajv, turndown, @peculiar/x509, @pdf-lib/fontkit, openpgp, @duckdb/duckdb-wasm
41. jsDelivr package file listings (shipped file sizes), `https://data.jsdelivr.com/v1/packages/npm/<pkg>@<version>?structure=flat`
42. OurAirports open-data downloads: https://github.com/davidmegginson/ourairports-data
43. NWS density altitude calculator (inputs): https://www.weather.gov/epz/wxcalc_densityaltitude

Repository files read: `requirements.md`, `package.json`, `src/App.jsx`, `src/config/utilities.js`, `src/config/help.js`, `src/config/help.test.js`, `src/config/moreTools.test.js`, `src/config/tools.test.js`, `src/utils/{clipboard,storage,toolState,searchUtilities}.js`, `src/components/FileDrop.jsx`, `public/electron.js`, `public/preload.js`, `public/index.html`, `src/utilities/{pdfTools,pdfSign,imageTools,textEncryption,expenseManager,boardingPass}/…`.
