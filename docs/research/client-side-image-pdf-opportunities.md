# Image and PDF: what is built, what is still possible client-side

Research date: 2026-12-02. Question: have we put every useful image-editing and PDF-updating function that can run client-side into dxjsutils, and where would users' lives improve most from what is missing? Scope is the Electron 29 + React 18 app as it stands in `main` (commit `0f7f87d`). Repo claims cite `file:line`. External claims cite a primary source URL. Anything I could not confirm against a primary source is marked **unverified**.

Effort scale (same as `valuable-utilities-and-approaches.md`): **S** about a day or less, **M** 2 to 4 days, **L** a week or more, including pure-function tests and the help entry.

---

## 1. Summary

The basics are covered well. Image Tools resizes, crops, rotates, flips, converts, compresses and builds a PDF. PDF Tools merges, splits, reorders, removes, rotates, numbers, watermarks, edits properties, renders pages to images and extracts text. Sign & Fill places signatures and text and fills and flattens AcroForm fields. Image Metadata strips EXIF/GPS.

What is missing is mostly **the "last mile" jobs people actually have a deadline for**: hit an upload size limit, hide something before sharing, get a phone photo into the shape a form wants, clean up a scan, read a scanned page. Almost all of them can be done with code and dependencies already in the project.

### Top opportunities, ranked by impact against effort

| # | Opportunity | Who benefits | Effort | New dependency |
|---|---|---|---|---|
| 1 | **Shrink to a target size** for images (and a "reduce PDF size" mode) | Anyone hitting a 200 KB / 2 MB / 5 MB upload limit (visa, government, job portals, email) | S (images), S–M (PDF, by re-rendering pages) | none |
| 2 | **Redact / blur / pixelate**: boxes on an image, and "black out and flatten" on a PDF | Anyone sharing an ID, bank statement, contract or screenshot | M | none |
| 3 | **Photo-to-form presets** (passport/visa/ID sizes, exact KB cap, white background) and **HEIC input** | Applicants, parents, iPhone users | S (presets), M (HEIC) | `libheif-js` (LGPL-3.0, 9 MB unpacked) for HEIC only |
| 4 | **Scan clean-up and scan-to-PDF** (contrast, black and white, deskew, perspective crop, A4 pages) | Anyone photographing paper documents | M | none |
| 5 | **Non-Latin text in PDFs** (Arabic, Cyrillic, CJK) via fontkit and a bundled font | Arabic-speaking users, which this app targets (UAE features throughout) | M | `@pdf-lib/fontkit` (MIT, 4.3 MB unpacked) plus a font file |
| 6 | **OCR** (image or scanned PDF to text, optionally a searchable PDF) | Anyone with scans, receipts, screenshots | L | `tesseract.js` (Apache-2.0) plus bundled core and language data |
| 7 | **Visual page organiser** for PDFs (thumbnails, drag to reorder, delete, rotate) | Everyone who uses PDF Tools today | M | none |
| 8 | **Smaller PDF additions**: blank page insert, crop pages, header/footer text, image stamp, compare two PDFs, n-up | Office and admin work | S each | none |

Not recommended, with reasons, in §6: real password encrypt/decrypt of PDFs with the current library, in-place content-stream redaction, AGPL background removal.

---

## 2. Audit: what exists today

### 2.1 Image Tools (`image-tools`, `src/utilities/imageTools/`)

Registry entry: `src/config/utilities.js:39`.

| Capability | Where | Notes |
|---|---|---|
| Input: file drop (any `image/*`), multiple files | `ImageTools.jsx:242` | Decoding is whatever the browser's `<img>` can decode (`ImageTools.jsx:9-20`). No HEIC code exists in the repo (`grep -ri heic src` returns nothing). |
| Paste from clipboard (Ctrl/Cmd+V and a button) | `ImageTools.jsx:145-172` | |
| Crop: drag rectangle, numeric fields, aspect lock `1:1`, `4:3`, `3:2`, `16:9` | `ImageTools.jsx:60-102, 278-294`; `utils/transform.js:5-34` | Single image only (`ImageTools.jsx:123, 279`). |
| Rotate in 90° steps, mirror, flip | `ImageTools.jsx:269-276`; `utils/transform.js:36-79` | No free-angle rotation or deskew. |
| Resize: fit inside a box, or by percentage; optional enlarge; 16384 px cap | `ImageTools.jsx:251-268`; `utils/transform.js:41-58` | No "exact pixel size" mode and no unit/dpi presets. |
| Convert to PNG, JPEG, WebP | `ImageTools.jsx:7, 300` | Output uses `canvas.toBlob` (`ImageTools.jsx:42`). JPEG gets a white background (`ImageTools.jsx:32-35`). |
| Quality slider (10-100%) | `ImageTools.jsx:301` | A manual slider only. No size target. |
| Batch: apply the same options to many files, save all | `ImageTools.jsx:186-205, 322-326` | Saves each file separately (`saveFiles`). No ZIP. |
| Export one or more images to a single PDF | `ImageTools.jsx:207-230` | Each page is exactly the image's pixel size in points (`ImageTools.jsx:221`). No A4/Letter, margin or fit options. Order is the drop order, with no reordering. |
| Metadata dropped on re-encode | `ImageTools.jsx:22-23, 327` | Side effect of canvas, stated to the user. |

Tests: `src/config/imageTools.test.js` covers only the maths in `transform.js` (`:3, :9, :20, :32`). The canvas/encode path is untested (it needs a DOM).

### 2.2 Image Metadata (`image-metadata`, `src/utilities/imageMetadata/`)

Registry entry: `src/config/utilities.js:81`.

- Reads and lists EXIF/GPS (JPEG) and text/EXIF chunks (PNG) (`utils/exif.js:109, 175, 214-218`). Flags sensitive rows (`ImageMetadata.jsx:75`) and offers an OpenStreetMap link (`:101-105`).
- Lossless strip for JPEG (keeps the orientation tag only, `utils/exif.js:141-146`) and PNG (`:202`). Other formats are re-drawn on a canvas to PNG or WebP (`ImageMetadata.jsx:8-26, 61-64`).
- Listing works for JPEG and PNG only (`ImageMetadata.jsx:93`). **No editing** of metadata (for example fixing a date) and no HEIC/WebP listing.

### 2.3 PDF Tools (`pdf-tools`, `src/utilities/pdfTools/`)

Registry entry: `src/config/utilities.js:62`. Modes are declared in `PdfTools.jsx:9-24`.

| Mode | Implementation | Notes |
|---|---|---|
| Merge | `utils/pdf.js:18-28` | `copyPages`. Files can be reordered (`PdfTools.jsx:64-68`). |
| Split (every N pages, or custom parts) | `Modes.jsx:26-61`; `utils/pdf.js:56-63` | Saves several files. |
| Extract / reorder pages | `utils/pdf.js:31-37` | By typed range such as `1-3, 5, 8-`. Order in the range is the output order. |
| Remove pages | `utils/pdf.js:39-45` | |
| Rotate pages | `utils/pdf.js:47-54` | |
| Page numbers (formats, position, start, size) | `Modes.jsx:63-98`; `utils/pdf.js:73-93` | Helvetica only. |
| Text watermark (opacity, angle, size) | `Modes.jsx:100-134`; `utils/pdf.js:95-113` | Western European letters only, stated in the UI (`Modes.jsx:128`) and enforced (`utils/pdf.js:65-71`). Test: `pdfTools.test.js:85`. |
| Properties: read, edit, strip all incl. XMP | `Modes.jsx:136-179`; `utils/pdf.js:115-160` | |
| PDF to PNG/JPEG at 72/150/300 dpi (pdf.js) | `Modes.jsx:181-222`; `utils/render.js:19-50` | Caps at 40 million pixels (`render.js:7`). |
| Extract text (pdf.js) | `Modes.jsx:224-251`; `utils/render.js:53-70`; `utils/text.js` | Scanned pages return empty and the UI says so (`Modes.jsx:239`). |
| Password-protected files | rejected with a message | `utils/pdf.js:8`; `utils/render.js:13`. |

Tests: `src/config/pdfTools.test.js` covers split groups, page labels, watermark geometry, text rebuild, split/numbers/watermark round-trips and metadata (`:15, :27, :37, :53, :71, :87`).

### 2.4 Sign & Fill PDF (`pdf-sign`, `src/utilities/pdfSign/`)

Registry entry: `src/config/utilities.js:79`.

- Signature from three sources: draw, type (script font), or upload an image (`PdfSign.jsx:10-12`, `utils/ink.js:45-62`).
- Place and resize signature images and free text (name, title, today's date) on any page, with page navigation (`PdfSign.jsx:374-376`). Placement maths respects page rotation and crop box (`utils/sign.js:29-34, 57-77`).
- Text outside Helvetica's character set falls back to an image of the text (`utils/sign.js:64-72`), which is why Arabic works here but not in Watermark.
- Fills AcroForm text fields, checkboxes, drop-downs, option lists and radio groups, with optional **flatten** (`utils/sign.js:16-27, 40-49`).
- Not covered: XFA forms (pdf.js is opened with `enableXfa: false`, `pdfSign/utils/render.js:8`), signature fields with cryptographic digital signatures, and any "tick/cross" stamp for flat forms.
- No tests for this tool (`grep -n sign src/config/*.test.js` finds only unrelated hits).

### 2.5 Other tools that touch images or PDFs

- **Barcode & QR Reader** (`src/utilities/barcodeReader/BarcodeReader.jsx`): reads images, pasted images and the first 20 PDF pages (`:7-9, :58-79`) using `zxing-wasm` 3.1.8.
- **QR Code Generator** and **Chart Maker / Mind Map / Diagram Editor** export to PNG/SVG through canvas (`src/utils/svgExport.js`, `ChartMaker.jsx`, `MindMap.jsx`, `DiagramEditor.jsx`). Not general image editors.
- **Color Converter** already has the screen eyedropper (`src/utilities/colorConverter/ColorConverter.jsx:6-12`), so a colour picker should not be re-proposed.
- **File Encryption** and **File Checksum** work on any file. File Encryption uses the app's own AES format, so the result is **not** a standard password-protected PDF.
- **Save path**: `src/utils/files.js` (native Save dialog in Electron, File System Access API in a browser, plain download otherwise).

### 2.6 Installed versions

From `node_modules/*/package.json`: `pdf-lib` 1.17.1, `pdfjs-dist` 4.10.38, `zxing-wasm` 3.1.8, `electron` 29.4.6 (`package.json:12-34, 45`). Electron 29.4.6 bundles Chromium 122.0.6261.156 ([Electron release v29.4.6](https://releases.electronjs.org/release/v29.4.6)). Not installed: `@pdf-lib/fontkit`, `tesseract.js`, any zip library, any HEIC decoder.

### 2.7 Already planned or rejected (do not re-propose)

- Planned/built per `docs/research/valuable-utilities-and-approaches.md`: PDF Tools v2, Image Tools v2, barcode reader, screen colour picker (`:24-27`). All done (memory note: all 10 roadmap steps done 2026-11-28).
- **Deferred, not rejected**: "Document scanner (camera → cleaned-up PDF)" because no evidence of need was found (`docs/research/useful-everyday-utilities.md:317`). **Receipt OCR** into Expense Manager, to be revisited (`:318`). OCR is sized as L and kept out of the Top 10 (`valuable-utilities-and-approaches.md:136-141`).
- **Rejected**: "Compress PDF" as a lossless operation, because pdf-lib has no lossless path and rasterising is lossy (`valuable-utilities-and-approaches.md:100, 349`). §4.2 below revisits it as a clearly labelled lossy mode, which does not contradict that finding.
- Backlog: interactive "How it works" for each tool (`docs/backlog/how-it-works.md`). Any new tool above should plan a walkthrough.
- `requirements.md:152` defines Image Tools as "client-side via `<canvas>`". That still holds for everything below.

---

## 3. What the platform and libraries can actually do

### 3.1 pdf-lib 1.17.1 (installed)

Sources: [Hopding/pdf-lib README](https://github.com/Hopding/pdf-lib); [npm registry record for pdf-lib](https://registry.npmjs.org/pdf-lib); installed `node_modules/pdf-lib/cjs/core/PDFContext.d.ts:68`.

- **Can do:** create and modify PDFs; add, insert, remove and copy pages between documents; create, fill and flatten forms; draw text, PNG/JPEG, other PDF pages, vector paths and SVG paths; embed fonts with UTF-8/UTF-16 sets (via fontkit); set and read metadata; add attachments (README feature list).
- **Cannot do:**
  - *Encrypted documents:* "pdf-lib does not currently support encrypted documents." Loading throws `EncryptedPDFError` unless `ignoreEncryption` is set, which does not decrypt (README). So no unlock and no password-protect.
  - *Text extraction* outside form fields (README). pdf.js already does this here.
  - *Non-Latin text* with the 14 standard fonts: they use WinAnsi, so anything else throws; custom fonts need `@pdf-lib/fontkit`, and subsetting "does not work for all fonts" (README). Form fields default to Helvetica and need an embedded font for non-Latin values (README).
  - *Rendering* a page (README mentions none).
- **Maintenance:** version 1.17.1 was published 2021-11-06 and the package record was last modified 2022-05-12 ([npm registry](https://registry.npmjs.org/pdf-lib)). The repository's Releases section shows nothing. It is stable and widely used, but a bug fix upstream should not be expected.
- **Low-level access:** `PDFContext.enumerateIndirectObjects()` exists (`PDFContext.d.ts:68`), so image XObjects can be found and rewritten by our own code. That is the route to PDF image recompression and lossless image extraction, but it is our own code. **Unverified** as to effort: I did not prototype it.
- **Fork:** `@cantoo/pdf-lib` 2.11.1 (MIT, 26 MB unpacked, modified 2026-09-15 per [npm](https://registry.npmjs.org/@cantoo%2Fpdf-lib)) says it keeps the original API and adds `PDFDocument.encrypt()` (AES-256 by default), SVG drawing, incremental updates, PDF/A conversion, and `fflate` compression ([cantoo-scribe/pdf-lib README](https://github.com/cantoo-scribe/pdf-lib)). The README text I could read did not explain **opening** a user-password-protected file, so decrypting with a password is **unverified**.

### 3.2 pdf.js (pdfjs-dist 4.10.38, installed)

Sources: [PDFDocumentProxy API](https://mozilla.github.io/pdf.js/api/draft/module-pdfjsLib-PDFDocumentProxy.html); [pdfjsLib module API](https://mozilla.github.io/pdf.js/api/draft/module-pdfjsLib.html).

- `getDocument({ password })` opens password-protected files for **viewing** (`password` is a documented `DocumentInitParameters` entry).
- `getOutline()` returns the bookmark tree; `getPageLabels()` returns page labels or `null`; `getAttachments()`, `getMetadata()`, `getPermissions()` also exist.
- `saveDocument()` returns the saved document bytes and `annotationStorage` stores form and annotation edits. I did **not** verify what `saveDocument` preserves for a password-protected input, so "unlock by re-saving through pdf.js" is **unverified** and should not be promised.
- Render option `annotationMode` accepts `DISABLE`, `ENABLE`, `ENABLE_FORMS`, `ENABLE_STORAGE` (default `ENABLE`).
- Today the app opens pdf.js with `isEvalSupported: false, enableXfa: false` (`src/utilities/pdfSign/utils/render.js:8`).

### 3.3 PDF specification (ISO 32000-1:2008, Adobe's published copy)

Source: [PDF32000_2008.pdf](https://opensource.adobe.com/dc-acrobat-sdk-docs/pdfstandards/PDF32000_2008.pdf), read locally via text extraction.

- **Redaction (§12.5.6.23):** a redact annotation only *marks* content. Removal is "application-specific and requires the conforming reader to remove all content identified by the redaction annotation". For images, "that portion of the image data shall be destroyed; clipping or image masks shall not be used to hide that data". It also tells readers to consider XFA and XMP content.
  - **Consequence for us:** drawing a black rectangle with pdf-lib (`drawRectangle`) is *not* redaction, because the text underneath stays selectable and extractable. Real in-place redaction needs content-stream rewriting that pdf-lib does not provide. The honest client-side route is to **rasterise the page and draw the box into the picture** (§4.2), which destroys the underlying text on purpose.
- **Encryption (§7.6, standard security handler §7.6.3):** applies to all strings and streams. Writing or reading it needs RC4/AES and key derivation that pdf-lib 1.17.1 does not implement (§3.1).
- **Page labels (§12.4.2)** and **document outline (§12.3.3)**: both are optional catalogue structures. Reading is easy with pdf.js (§3.2). Writing needs low-level pdf-lib object construction (**unverified** effort).

### 3.4 Browser/Chromium APIs

Support versions are from [mdn/browser-compat-data](https://github.com/mdn/browser-compat-data) JSON, checked against Chromium 122 (Electron 29). Everything below is available in Chrome 122 unless noted.

| API | Chrome | Use here | Source |
|---|---|---|---|
| `canvas.toBlob(type, quality)` | 50 | Already used. PNG always supported; JPEG/WebP "many". Unsupported types silently return PNG, so check `blob.type`. Quality applies only to lossy types. Output has no source EXIF. | [MDN toBlob](https://developer.mozilla.org/en-US/docs/Web/API/HTMLCanvasElement/toBlob); BCD `api/HTMLCanvasElement.json` |
| `OffscreenCanvas` / `convertToBlob` | 69 | Run encode loops in a worker so the UI does not freeze | BCD `api/OffscreenCanvas.json` |
| `ctx.filter` (`blur`, `grayscale`, `contrast`, `brightness`, `invert`, …) | 52 | Blur regions, B&W and contrast for scans without custom pixel code | [MDN filter](https://developer.mozilla.org/en-US/docs/Web/API/CanvasRenderingContext2D/filter); BCD |
| `ctx.transform` | n/a | **Affine only** (bottom row fixed `0 0 1`), so no perspective. A perspective crop needs our own pixel mapping (§4.4). | [MDN transform](https://developer.mozilla.org/en-US/docs/Web/API/CanvasRenderingContext2D/transform) |
| `ImageDecoder` (WebCodecs) | 94 | Decode GIF/AVIF etc. frame by frame. MDN marks it "limited availability", secure context only. Whether Chromium 122 decodes **HEIC** is **unverified**: the WebCodecs registry says implementers are "not required to support any particular codec" and lists no image types ([W3C registry](https://www.w3.org/TR/webcodecs-codec-registry/)). Test `ImageDecoder.isTypeSupported('image/heic')` in the app before relying on it. | [MDN ImageDecoder](https://developer.mozilla.org/en-US/docs/Web/API/ImageDecoder) |
| `EyeDropper` | 95 | Already used in Color Converter. | [MDN EyeDropper API](https://developer.mozilla.org/en-US/docs/Web/API/EyeDropper_API) |
| `BarcodeDetector` | 88 (desktop mac/ChromeOS only per earlier notes) | Not needed: `zxing-wasm` is already used. | BCD |
| `CompressionStream` | 80 | Only for deflate of our own streams. Not a PDF optimiser. | BCD |
| File System Access `showSaveFilePicker` | 86 | Already wrapped in `src/utils/files.js`. | BCD |

**EXIF and canvas:** drawing to a canvas and exporting yields a file with no source EXIF (MDN toBlob page: output is a fresh image at 96 dpi for formats that carry resolution metadata). `<img>` already applies EXIF orientation (earlier note, `valuable-utilities-and-approaches.md:123`), so this does not rotate photos wrongly.

### 3.5 WebAssembly codecs and OCR (all offline once bundled)

| Library | Licence | Size (npm unpacked) | Notes |
|---|---|---|---|
| `@jsquash/jpeg` 1.6.0 (MozJPEG) | Apache-2.0 repo; MozJPEG's own licence not checked | 0.53 MB | Better JPEG compression than canvas at the same quality. Source: [jamsinclair/jSquash](https://github.com/jamsinclair/jSquash). Package sizes: [npm registry](https://registry.npmjs.org/@jsquash%2Fjpeg). |
| `@jsquash/oxipng` 2.3.0 | Apache-2.0 | 0.45 MB | Lossless PNG optimiser. |
| `@jsquash/webp` 1.5.0 / `@jsquash/avif` 2.1.1 | Apache-2.0 | 0.91 MB / 8.36 MB | AVIF output is large to ship. |
| `@jsquash/resize` 2.1.1 | Apache-2.0 | 0.25 MB | Higher-quality downscale than canvas. |
| `libheif-js` 1.23.5 | **LGPL-3.0** | 9.05 MB | HEIC decode. LGPL needs care with Electron bundling (relinking/replace obligation). Legal fit is **unverified**. The `strukturag/libheif-js` URL I tried returned 404, so I could not read its README. |
| `heic2any` 0.0.4 | MIT (package) | 2.72 MB | Old release. The licence of the libheif build it embeds was **not checked**. |
| `tesseract.js` 7.0.0 | Apache-2.0 | 1.41 MB, but `tesseract.js-core` 6.1.2 is 30.6 MB (all variants) | "Does not support PDF files", so render pages with pdf.js first; works in the browser; 100+ languages ([tesseract.js README](https://github.com/naptha/tesseract.js)). Offline needs bundled `workerPath`, `corePath`, `langPath` (documented in the project's local-installation doc, which I could not fetch; earlier note `valuable-utilities-and-approaches.md:139` cites it). Language data is Apache-2.0 ([tessdata_best](https://github.com/tesseract-ocr/tessdata_best)). `eng.traineddata.gz` size is recorded in earlier notes as 2.95 MB (`best_int`). |
| `@imgly/background-removal` 1.7.0 | **AGPL-3.0** (README: "free for use under the AGPL License", otherwise contact IMG.LY) | 1.11 MB code; model size not stated | AGPL is incompatible with a distributed closed app unless the whole app is AGPL. Not recommended. Source: [imgly/background-removal-js](https://github.com/imgly/background-removal-js). |
| `@pdf-lib/fontkit` 1.1.1 | MIT | 4.30 MB | Needed for Unicode fonts in pdf-lib ([README](https://github.com/Hopding/pdf-lib)). |
| `fflate` 0.8.3 | MIT | 0.80 MB | ZIP for batch downloads (also in the earlier roadmap). |
| `jszip` 3.10.2 | MIT or GPL-3.0 | 0.69 MB | Alternative to `fflate`. |
| `qpdf-wasm` 0.1.0 / `@neslinesli93/qpdf-wasm` 0.3.1 | Apache-2.0 / ISC (wrappers) | 2.32 MB / 1.38 MB | qpdf can encrypt, decrypt and linearise. These are unofficial WASM ports, and I did not read their READMEs or confirm maturity. **Unverified** as a path to unlock/protect. |
| `mupdf` 1.28.6 | **AGPL-3.0-or-later** | 14.3 MB | Real redaction and compression exist in MuPDF, but the licence is the same problem as above. |

---

## 4. Gap analysis

Legend: **Done**, **Partial**, **Missing**. Feasibility: easy, medium, hard, not possible.

### 4.1 Images

| Feature | Status | Evidence | Feasibility, dependency |
|---|---|---|---|
| Crop, resize, rotate 90°, flip, convert PNG/JPEG/WebP, batch, paste | Done | §2.1 | n/a |
| Compress with a manual quality slider | Done | `ImageTools.jsx:301` | n/a |
| **Compress to a target file size** (for example under 200 KB) | Missing | quality is manual only | **Easy.** Binary search on quality with repeated `toBlob`, and step the dimensions down if quality alone cannot reach it. No new dependency. |
| **Passport/visa/ID photo sizing** (mm at dpi, exact pixel size, fill/crop, white background, KB cap) | Missing | Crop aspects are fixed to five ratios (`transform.js:5`); no "exact pixel" resize | **Easy–medium.** Presets table plus the existing crop/resize pipeline. Face placement guidance is manual (automatic face detection is not in Chrome's stable APIs: `FaceDetector` is part of the experimental Shape Detection API, **unverified** here). Country rules differ and change, so ship it as user-editable presets, not a promise of acceptance. |
| **HEIC/HEIF input** (iPhone photos) | Missing | no code; Chromium 122 support unverified | **Medium.** `libheif-js` (LGPL, 9 MB) decode to canvas. First check what `<img>`/`ImageDecoder` does in the real app. |
| Mozjpeg/oxipng for smaller files at the same visible quality | Missing | canvas encoder only | **Medium.** `@jsquash/jpeg`, `@jsquash/oxipng` (Apache-2.0, ~1 MB combined). Gain size is **unverified** against Chromium's encoder; measure before committing. |
| Strip metadata | Done | §2.2 | n/a |
| **Edit** metadata (fix or set date, remove only GPS and keep camera) | Missing | strip is all-or-nothing | **Medium.** EXIF writer for JPEG; the repo already parses TIFF/EXIF (`exif.js:14-58`). |
| **Blur / pixelate / black-box regions** | Missing | none | **Easy–medium.** Canvas `filter = blur(...)` or downscale-upscale pixelation, plus a rectangle tool (CropBox in `ImageTools.jsx:60-102` is the starting point). Exported pixels are changed for good, so this is real redaction for images. |
| Annotate: arrows, text, rectangle, highlight, numbering (screenshot markup) | Missing | none | **Medium.** Pure canvas. |
| Free-angle rotate / straighten horizon | Missing | `rotate` is multiples of 90 (`ImageTools.jsx:271-272`) | **Easy.** Affine, so `ctx.rotate` works; needs output-size maths. |
| Brightness, contrast, grayscale, black-and-white threshold | Missing | none | **Easy.** `ctx.filter` (Chrome 52). |
| Add text or logo watermark to images | Missing | PDF has it, images do not | **Easy.** |
| Collage / stitch several images vertically or horizontally (long screenshot) | Missing | none | **Easy.** |
| Image to PDF with **page-size options** (A4/Letter, margins, fit, orientation) | Partial | page = image size (`ImageTools.jsx:221`) | **Easy.** pdf-lib `addPage([595.28, 841.89])` plus fit maths. |
| Image to PDF: **reorder** the images | Missing | drop order only | **Easy.** The merge list already has up/down buttons (`PdfTools.jsx:143-144`) to copy. |
| ZIP download for batches | Missing | `saveFiles` saves loose files (`ImageTools.jsx:324`) | **Easy.** `fflate`. |
| Colour picker | Done (elsewhere) | `ColorConverter.jsx:6-12` | n/a |
| Dominant colour palette from an image | Missing | none | **Easy.** Sample pixels, bucket by colour. Small audience. |
| **Background removal** | Missing | none | **Hard / not recommended.** The only well-known browser library is AGPL-3.0 and model size is unstated (§3.5). A permissive alternative was not evaluated. |
| OCR image to text | Missing | deferred (`useful-everyday-utilities.md:318`) | **Hard (L).** See §4.2 notes and §3.5. |
| GIF/animated image editing | Missing | none | **Hard.** `ImageDecoder` (Chrome 94) decodes frames, but there is no encoder in the platform. Low value. |
| Upscale with AI | Missing | none | **Not recommended.** Model size and quality claims unverified. |

### 4.2 PDF

| Feature | Status | Evidence | Feasibility, dependency |
|---|---|---|---|
| Merge, split, extract, reorder (by range), remove, rotate | Done | §2.3 | n/a |
| **Visual page organiser** (thumbnails, drag, delete, rotate) | Missing | all by typed ranges (`PdfTools.jsx:153-168`) | **Medium.** Thumbnails via `renderPages` at low dpi (`render.js:19`). Major usability gain for non-technical users. |
| Page numbers | Done (Latin only) | `pdf.js:73-93` | n/a |
| Watermark (text) | Done (Latin only) | `pdf.js:95-113` | n/a |
| **Image / logo stamp** | Missing | text only | **Easy.** `embedPng`/`embedJpg` + `drawImage`, same placement maths as Sign (`sign.js:57-77`). |
| **Header/footer text, date, Bates numbering** | Missing | only page numbers | **Easy.** Extend `addPageNumbers`. |
| **Unicode text** (Arabic, Cyrillic, CJK) in watermark/numbers/stamps | Missing | throws today (`pdf.js:65-71`, test `pdfTools.test.js:85`) | **Medium.** `@pdf-lib/fontkit` and a bundled font. **Arabic needs shaping and right-to-left layout, and pdf-lib does not do either on its own** (it embeds glyphs; shaping is not part of its README feature list). The Sign tool's image fallback (`sign.js:64-72`) is the safe approach for Arabic. Treat true Arabic text as **unverified/hard**. Cyrillic and CJK via fontkit is medium. |
| Edit properties / strip | Done | §2.3 | n/a |
| **Reduce PDF size** | Missing | rejected as lossless (`valuable-utilities-and-approaches.md:349`) | **Two honest options.** (a) *Flatten to images*: render pages (`render.js`) to JPEG at a chosen dpi and rebuild a PDF. Easy, always works, but text is lost (becomes picture), so label it clearly and offer a size preview. (b) *Recompress embedded images* by walking `enumerateIndirectObjects()` (`PDFContext.d.ts:68`), decoding DCT images, re-encoding smaller and swapping the stream: keeps text, **medium–hard**, and I did not prototype it (**unverified**). Savings depend on the file; scanned documents benefit most. |
| **Redaction** | Missing | none | **Not possible in place with pdf-lib** (§3.3). **Possible** as "black out and flatten to images" (medium): draw boxes on rendered pages, rebuild the PDF from images. Underlying text is destroyed because it is no longer in the file. Say plainly that selectable text is lost, and offer the OCR option (below) to restore it. Also strip metadata in the same step (Properties already exists). |
| **Crop pages / change margins** | Missing | none | **Easy.** `page.setCropBox/ setMediaBox` (pdf-lib page API, **unverified** names; confirm in `node_modules/pdf-lib` before building). |
| **Insert blank pages / insert pages from another PDF** | Missing | merge only appends | **Easy.** `doc.insertPage`, `copyPages`. |
| **N-up (2 per sheet), booklet** | Missing | none | **Medium.** `embedPages` and placement maths. |
| **Resize pages to A4/Letter** | Missing | none | **Medium.** Scale content with embedded page and `drawPage`. |
| Fill AcroForm fields, flatten | Done | `sign.js:16-49` | n/a |
| **Fill flat (non-fillable) forms**: ticks, crosses, multi-line, small text | Partial | text and signatures can be placed (`PdfSign.jsx`), but no tick/cross presets or per-item font size beyond the slider | **Easy.** Add "✓ / ✗ / ●" stamps as image-or-text items. High value for visa and government forms. |
| XFA forms | Missing | `enableXfa: false` (`pdfSign/utils/render.js:8`) | **Hard.** Skip. |
| Digital (cryptographic) signature | Missing | visual signature only | **Hard.** Needs PKCS#7 and certificates. **Unverified**; not recommended. |
| Extract text | Done | §2.3 | n/a |
| **OCR scanned PDFs** | Missing | UI tells the user none is found (`Modes.jsx:239`) | **Hard (L).** pdf.js renders pages to canvas, `tesseract.js` reads them. Text output only is simpler. A **searchable PDF** (invisible text layer) needs placing text under the image with pdf-lib; whether pdf-lib can draw invisible (render mode 3) text is **unverified**, and a zero-opacity draw is a workaround I did not test. Install size grows by roughly 15 MB or more (earlier estimate in `valuable-utilities-and-approaches.md:140`). |
| **Extract embedded images** | Missing | page renders only | **Medium.** JPEG (DCT) streams can be copied out as-is; other encodings need decoding (**unverified**). Rendering pages (already done) is the zero-effort fallback. |
| **Compare two PDFs** (text difference) | Missing | Text Diff tool exists but no PDF handoff | **Easy.** `extractText` (`render.js:53`) for both, pipe into the existing `textDiff` utility. Layout/visual compare is harder. |
| Bookmarks (outline), page labels: **read/show** | Missing | none | **Easy.** pdf.js `getOutline()`/`getPageLabels()` (§3.2). |
| Bookmarks: **create/edit** | Missing | none | **Hard.** No pdf-lib API; build `/Outlines` by hand (§3.3). Low demand. |
| **Password protect / unlock** | Missing (and rejected inside the tool: `pdf.js:8`) | | **Not with pdf-lib 1.17.1** (§3.1). Options: `@cantoo/pdf-lib` `encrypt()` (MIT, encryption confirmed, password-open **unverified**), or a qpdf WASM build (**unverified**). Unlock by rasterising would lose text. Treat as a research spike, not a promise. |
| Attach files / remove attachments | Missing | none | **Easy** for adding (pdf-lib README lists attachments). Niche. |
| Linearise / PDF/A conversion | Missing | none | **Hard** with pdf-lib 1.17.1; the cantoo fork lists `convertToPDFA()` (README), quality **unverified**. |
| Scan to PDF with deskew, perspective, B&W | Missing | deferred (`useful-everyday-utilities.md:317`) | See §4.4. |

### 4.3 Cross-cutting

| Feature | Status | Notes |
|---|---|---|
| Open any file in the right tool (a global drop that offers matching tools) | Planned only (`valuable-utilities-and-approaches.md:320`) | Image and PDF tools would all gain. |
| Hand-off between tools (PDF page → image → redact → back to PDF) | Planned only (`:333`) | Required to make redact/OCR flows smooth. |
| Heavy work off the UI thread | Planned only (`:337`) | Needed once OCR, target-size search and big batches arrive. `OffscreenCanvas` is available (Chrome 69). |
| ZIP of batch outputs | Planned (`:161`) | Needed by image batch, PDF split and PDF to images (`ImagesMode` saves N loose files, `Modes.jsx:194`). |

### 4.4 Scan clean-up (the deferred "document scanner")

The earlier note found "no primary evidence of need" (`useful-everyday-utilities.md:317`). I did not find a primary statistic either, and I am not claiming one. The argument for building a small version is that the pieces already exist in the app and the work is bounded:

1. Load photo (file drop or paste, exists).
2. Pick four corners and map them to a rectangle. Canvas 2D `transform` is **affine only** (MDN), so a perspective correction needs our own homography maths and a per-pixel inverse mapping into an `ImageData` buffer. It is a few dozen lines of linear algebra plus a loop. **Medium.** Effort estimate is mine, not sourced.
3. Clean up: `ctx.filter` grayscale/contrast (Chrome 52) or a custom threshold loop.
4. Output to A4 page(s) via the improved image-to-PDF (§4.1).

Automatic edge detection (finding the page corners without clicking) is **hard** without OpenCV (`@techstark/opencv-js` is 14.7 MB unpacked, Apache-2.0 per npm). A manual four-corner handle is enough for a first version.

---

## 5. Prioritised recommendations

Impact is the number of people who hit the problem times how bad it is when they do. Effort is from the scale at the top. "Reuses" lists code already in the repo.

### Quick wins (S, mostly reuse, ship first)

1. **Target-size compression.** Add "make it under ___ KB" to Image Tools. Binary search on `quality`, then on dimensions. Reuses `render()` (`ImageTools.jsx:24-48`). Who: anyone filling an upload form with a limit. **Impact high, effort S.**
2. **Image-to-PDF page options and reorder.** A4/Letter, margins, fit/fill, portrait/landscape, and up/down buttons. Reuses `toPdf` (`ImageTools.jsx:207-230`) and the list controls in `PdfTools.jsx:143-144`. Who: people turning phone photos of paperwork into one PDF. **Impact high, effort S.**
3. **Flat-form stamps in Sign & Fill**: ✓, ✗, ●, initials, multi-line text. Reuses the placed-item pipeline (`sign.js:57-77`). Who: anyone filling a non-fillable visa, bank or HR form. **Impact medium–high, effort S.**
4. **PDF extras that are one function each**: image/logo stamp, header/footer/Bates text, insert blank page, crop pages, compare two PDFs. Reuses `utils/pdf.js` and `render.js:53`. **Impact medium, effort S each.** Confirm the pdf-lib page method names in `node_modules/pdf-lib` before building.
5. **ZIP output** with `fflate` (MIT, 0.8 MB). Fixes "37 loose files" from batch convert, split and PDF to images. **Impact medium, effort S.**
6. **Brightness/contrast/greyscale and free-angle rotate** in Image Tools via `ctx.filter` and `ctx.rotate`. **Impact medium, effort S.**
7. **Photo size presets** (passport/visa/ID/social avatars) as an editable table over the existing crop + resize. Ship with wording that the user must check their authority's current rules. **Impact high, effort S.**

### Medium (M, high value)

8. **Redact and blur.** Two forms: a blur/pixelate/box tool for images; a "black out and flatten" mode for PDFs built on `renderPages` plus `embedJpg`/`embedPng`. State clearly that PDF text becomes a picture, and that drawing a rectangle with `drawRectangle` is *not* redaction (§3.3). **Impact very high** (privacy is this app's brand), **effort M**.
9. **Reduce PDF size, honest labels.** Start with "Flatten to images at N dpi" with a before/after size preview (S–M). Treat image-stream recompression as a later spike (§4.2). **Impact high, effort S–M.**
10. **Visual page organiser** (thumbnails, drag-reorder, delete, rotate). **Impact high** for ordinary users, **effort M**.
11. **Scan clean-up**: four-corner perspective crop, contrast/B&W, output to A4 PDF (§4.4). **Impact medium–high, effort M.**
12. **Unicode fonts for PDF text** with fontkit. Cyrillic/CJK first. Arabic only after a spike proves shaping/RTL (pdf-lib does not shape text; **unverified** for any workaround). Meanwhile keep the Sign tool's image fallback. **Impact high for Arabic users, effort M to L.**
13. **HEIC input.** Test Chromium 122 behaviour first, then add `libheif-js` only if needed and after a licence decision (LGPL-3.0). **Impact high for iPhone users, effort M.**

### Large or uncertain (decide deliberately)

14. **OCR** (`tesseract.js`, Apache-2.0). Start with "scanned PDF/image → text" and offer "searchable PDF" later. Bundle core and language data for offline use. About 15+ MB of install growth is the main cost. Pairs with redaction (#8) so users can restore text after flattening. **Impact high, effort L.**
15. **Password protect / unlock**: run a time-boxed spike on `@cantoo/pdf-lib` and a qpdf WASM port. Do not announce it until both a protected file and an unlocked file open correctly in Preview/Acrobat. **Effort unknown; verification needed.**
16. **MozJPEG/OxiPNG** via jSquash: only after measuring file-size gain against `canvas.toBlob` on real photos (**unverified**).

### Not recommended

- **In-place PDF text redaction with pdf-lib** (cannot; §3.3).
- **Background removal with `@imgly/background-removal`**: AGPL-3.0 (§3.5). No permissive offline replacement was evaluated.
- **mupdf WASM** for redaction/compression: AGPL-3.0-or-later and 14 MB.
- **Cryptographic digital signatures, XFA, PDF/A conversion**: low demand and high effort.
- **AI upscaling, animated GIF editing**: no platform encoder, large models, little everyday value.

---

## 6. Claims I could not verify

- Whether Electron 29's Chromium 122 decodes HEIC through `<img>` or `ImageDecoder` (no primary source found; test in the app).
- Whether `@cantoo/pdf-lib` can open a user-password-protected file (README text I could read covers `encrypt()` only), and whether pdf.js `saveDocument()` can produce an unencrypted copy of a password-protected input.
- Whether pdf-lib can write invisible (text render mode 3) text for a searchable PDF.
- pdf-lib method names for crop/media box and `insertPage` (standard in its API, but not re-checked against `.d.ts` in this pass).
- Real size savings from MozJPEG/OxiPNG versus Chromium's encoder, and from image recompression inside PDFs.
- Licence compliance of bundling LGPL-3.0 `libheif-js` in an Electron installer.
- `tesseract.js-core` offline file layout and per-variant sizes (taken from earlier notes, not re-measured), and OCR accuracy on Arabic.
- No evidence was found on how many users need scan clean-up, passport photos or redaction. The case here is the commonness of the task, not a measured need.
- `FaceDetector` (Shape Detection API) availability in stable Chromium.

---

## 7. Sources

External:

- pdf-lib README (features, encryption, fonts, forms, attachments, licence): https://github.com/Hopding/pdf-lib
- npm registry, pdf-lib release and modified dates: https://registry.npmjs.org/pdf-lib
- `@cantoo/pdf-lib` README: https://github.com/cantoo-scribe/pdf-lib ; npm: https://registry.npmjs.org/@cantoo%2Fpdf-lib
- pdf.js `PDFDocumentProxy` API: https://mozilla.github.io/pdf.js/api/draft/module-pdfjsLib-PDFDocumentProxy.html
- pdf.js `getDocument` and `annotationMode` API: https://mozilla.github.io/pdf.js/api/draft/module-pdfjsLib.html
- ISO 32000-1:2008 (Adobe copy), §7.6 Encryption, §12.3.3 Document Outline, §12.4.2 Page Labels, §12.5.6.23 Redaction Annotations: https://opensource.adobe.com/dc-acrobat-sdk-docs/pdfstandards/PDF32000_2008.pdf
- MDN: https://developer.mozilla.org/en-US/docs/Web/API/HTMLCanvasElement/toBlob ; https://developer.mozilla.org/en-US/docs/Web/API/CanvasRenderingContext2D/filter ; https://developer.mozilla.org/en-US/docs/Web/API/CanvasRenderingContext2D/transform ; https://developer.mozilla.org/en-US/docs/Web/API/ImageDecoder ; https://developer.mozilla.org/en-US/docs/Web/API/EyeDropper_API
- mdn/browser-compat-data (Chrome versions for `ImageDecoder` 94, `EyeDropper` 95, `ctx.filter` 52, `OffscreenCanvas` 69, `CompressionStream` 80, `BarcodeDetector` 88, `toBlob` 50, `showSaveFilePicker` 86): https://github.com/mdn/browser-compat-data (files under `api/`)
- W3C WebCodecs codec registry (no image registry; no required codecs): https://www.w3.org/TR/webcodecs-codec-registry/
- Electron v29.4.6 (Chromium 122.0.6261.156): https://releases.electronjs.org/release/v29.4.6
- jSquash: https://github.com/jamsinclair/jSquash
- tesseract.js: https://github.com/naptha/tesseract.js ; tessdata_best (Apache-2.0): https://github.com/tesseract-ocr/tessdata_best
- imgly background removal (AGPL-3.0): https://github.com/imgly/background-removal-js
- npm registry metadata (version, licence, unpacked size, fetched 2026-12-02 from `https://registry.npmjs.org/<pkg>/latest`): `libheif-js`, `heic-to`, `heic2any`, `@jsquash/{jpeg,oxipng,webp,avif,resize}`, `@imgly/background-removal`, `tesseract.js`, `tesseract.js-core`, `@cantoo/pdf-lib`, `@pdf-lib/fontkit`, `jszip`, `fflate`, `qpdf-wasm`, `@neslinesli93/qpdf-wasm`, `mupdf`, `@techstark/opencv-js`. Unpacked size is the registry's `dist.unpackedSize`, not the shipped bundle size.

Repository files read: `package.json`, `src/config/utilities.js`, `src/config/imageTools.test.js`, `src/config/pdfTools.test.js`, `src/utilities/imageTools/ImageTools.jsx`, `src/utilities/imageTools/utils/transform.js`, `src/utilities/imageMetadata/ImageMetadata.jsx`, `src/utilities/imageMetadata/utils/exif.js`, `src/utilities/pdfTools/PdfTools.jsx`, `src/utilities/pdfTools/Modes.jsx`, `src/utilities/pdfTools/utils/*.js`, `src/utilities/pdfSign/PdfSign.jsx`, `src/utilities/pdfSign/utils/*.js`, `src/utilities/barcodeReader/BarcodeReader.jsx`, `src/utilities/colorConverter/ColorConverter.jsx`, `src/utils/files.js`, `requirements.md`, `docs/research/*.md`, `docs/backlog/how-it-works.md`, `ideas/README.md`.
