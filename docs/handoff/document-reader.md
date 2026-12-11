# Handoff: Document Reader

**Last updated:** 2026-12-11
**Where:** `main`, one commit ("Add Document Reader")
**Background:** OCR was sized L and deferred in [`docs/research/client-side-image-pdf-opportunities.md`](../research/client-side-image-pdf-opportunities.md) (§3.5, opportunity 6).

## What it is

A Media tool (id `document-reader`, "📄 Document Reader"). Input: a camera photo, a picture, a PDF (first 10 pages) or a pasted screenshot. It reads the text on the device with tesseract.js, then picks out amounts (with the likely total), dates, labelled reference numbers, Emirates ID and TRN, IBANs, phones, emails and links, and guesses the document type. The text box is editable and the details re-derive from it, so a user can fix a misread digit. Save as `.txt` or `.json`. Nothing is saved to disk.

## Files

| File | Role |
|---|---|
| `src/utilities/documentReader/DocumentReader.jsx` | Screen: sources, options, progress, results |
| `src/utilities/documentReader/Camera.jsx` | `getUserMedia` preview, capture, camera picker; switches the camera off on close and unmount |
| `src/utilities/documentReader/utils/extract.js` | Pure field finders. Tested in `src/config/documentReader.test.js` |
| `src/utilities/documentReader/utils/prepare.js` | Size, EXIF rotation and contrast stretch before OCR (DOM, untested) |
| `src/utilities/documentReader/utils/ocr.js` | tesseract.js wrapper (`import.meta`, so Jest cannot load it) |
| `scripts/copy-ocr-data.js` | Copies `eng` and `ara` language data into `public/ocr/` (git-ignored). Runs as `prestart` and `prebuild` |

## Decisions worth knowing

- **Language data is served from `public/ocr/`, not bundled by webpack.** tesseract.js 7.0.0 fails to start when given language data as `{ code, data }` (its `initialize` step uses `data` as the language name), and it never settles, so the screen would spin. It needs files at stable names. `ocr.js` also gives up after 60 s.
- **Worker and core are bundled** (`new URL(..., import.meta.url)`), SIMD LSTM core only. Electron 29 supports SIMD.
- **Camera permission:** `urlPolicy.js` now grants `media` only when the request is video only and from an app page. Microphone is refused. The mac build has `NSCameraUsageDescription`.
- **IBANs** are shown only when the mod-97 check passes, so a misread IBAN is dropped, not shown wrong. **Emirates ID** is matched by pattern only (no check digit claim).
- No persistence by design: scanned documents are personal.

## Checked in the real app

Built app under the real security setup: a drawn receipt read in about 1.5 s at 93% confidence with no CSP or console errors; Arabic and English mode loads and reads Arabic. `npm run smoke` passes. The camera preview itself was not checked on a device with a camera view.

## Hand-off to other tools

Two buttons under the details. Each calls `handoff(toolId, { draft })`; the receiving tool opens its add-form pre-filled and **never saves by itself**.

- **Add as an expense** needs a total. `utils/handoff.js` `expenseDraft` -> `expenseManager/utils/draft.js` `formFromDraft` (category guessed with `guessCategory`).
- **Track the due date / expiry** needs a date. `dueDatesDraft` picks the date labelled due, then expiry, then the latest date. An expiry date, or an ID card, makes a Renewal with no amount; anything else is a Bill. -> `dueDates/utils/draft.js`.
- Dates carry a label (`due`, `expiry`, `issue`) from the words before them on their line, or on the line above.
- Unknown currency, bad date or missing fields fall back to the form's own defaults.
- The reader's text and confidence are held in memory (`useToolState`) so the same reading can go to both tools. Not on disk; pictures are not kept.

## Open items


- No perspective or skew correction. A photo taken at an angle reads worse.
- A dropped IBAN is silent. Could say "looks like an IBAN but failed its check".
- Scanned PDFs are always OCR'd, even when they already have a text layer.
- Install size grows by about 17 MB (core 3.9 MB, language data 4.6 MB, plus the library); the packaged app was not rebuilt to measure it.
