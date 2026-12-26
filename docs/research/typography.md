# Typography: which font pairing and type scale should replace Atkinson

Research date: 2026-12-26. Question: the app's font "looks outdated"; which UI and mono pairing, and which type scale, should dxjsutils adopt? Geist is the user's starting idea. The airfield-signage identity stays; only type changes. Scope is `main` at commit `53e9593`.

Repo claims cite `file:line`. External claims cite the source that owns them. **[Measured]** means I downloaded the npm tarball and read the font tables with fontTools, shaped text with HarfBuzz, or rendered it in headless Chrome. **[Judgment]** is my opinion. Anything I could not confirm is marked **unverified**.

---

## 1. Summary

**Adopt Geist and Geist Mono, from Vercel's own `geist` npm package (1.10.0), not from Fontsource.** Turn on `ss05` for the UI font. Move to eight size tokens with a 12px floor and 14px as the working size.

Three findings drive this:

1. **Fontsource removes the features this app needs.** Upstream Geist has eleven stylistic sets, including `ss05`, which gives capital I its serifs. Both Fontsource majors (5.3.1 and 6.0.0) keep `tnum` but drop every `ss` set. In their files, `Il` stays ambiguous whatever the CSS says. [Measured]
2. **The `geist` package no longer needs Next.js.** Since 1.10.0 (2026-12-10) it ships plain CSS and raw font files, and `next` is an optional peer dependency. https://github.com/vercel/geist-font/releases/tag/v1.10.0
3. **Geist costs some legibility.** Atkinson slashes its zero everywhere, tabular figures included. Geist Sans has no slashed zero that works with tabular figures, so `0` and `O` are closer in finance tables. Codes, IDs and passwords should therefore use Geist Mono, whose zero is slashed by default.

---

## 2. What the app shows today

- `--font-ui` and `--font-mono` are set at `src/styles/global.css:91-92`; the fonts are imported at `src/index.js:3-5`.
- Sizes are hardcoded: 13px (39 uses), 12px (29), 11px (10), 10px (6), then 14 to 44px, plus a few `em`/`rem` values.
- `table` already asks for tabular figures, and `textarea, code, pre` ask for a slashed zero (`global.css`).
- No `font-style`, `<em>` or `<i>` appears in the app's own CSS or JSX. Italics can still come from user Markdown.

**Non-ASCII characters.** I listed every such character in `src` (tests excluded). That includes code comments and test data, so it slightly overstates what is shown.

| Group | Characters | In Atkinson now | In Geist (upstream) |
|---|---|---|---|
| Common arrows | ← ↑ → ↓ ↔ | none | all |
| Maths | − × ÷ ± √ ≈ ≥ π | − × ÷ ± only | all |
| Currency | £ ¥ € ₹ | Sans all; Mono lacks ₹ | all, both fonts |
| Triangles, dot | ▲ ▶ ▼ ◀ ● | none | all |
| UI symbols | ✓ ✕ ✗ ★ ☆ ⚠ ↺ ↻ ⇄ ⇅ ⌘ ☰ ▸ ▾ ∛ | none | none |
| Arabic | Hijri dates (`src/utilities/hijriPrayer/HijriPrayer.jsx:64, 246`), statement keywords | none | none |

Excluding emoji, Arabic and full-width punctuation, 59 of 91 characters are missing from Atkinson Next and 44 from Geist. [Measured] The UI symbols already come from a system font, so that does not get worse.

---

## 3. Geist Sans and Geist Mono

| Point | Finding |
|---|---|
| Licence | SIL OFL 1.1 (https://github.com/vercel/geist-font). It allows bundling with software if each copy carries the copyright notice and licence (https://openfontlicense.org/open-font-license-official-text/). |
| Version | Package 1.10.0. The font files inside report 1.900. Both Fontsource majors carry older builds: Sans 1.800, Mono 1.701. [Measured] |
| Weights | Variable `wght` 100 to 900, both fonts. [Measured] |
| Intended use | Vercel says Sans is "designed for interfaces and body copy" (https://vercel.com/font). The repo readme instead says "headlines, logos, posters, and other large display sizes". The two disagree. |
| Latin, Vietnamese, Cyrillic | Covered in my samples. [Measured] |
| Greek | Not covered: only 4 of 30 sampled letters, π among them. A pull request is open: https://github.com/vercel/geist-font/pull/277 |
| Arabic | Not covered. [Measured] |
| Italics | Real italics for both, as separate files. The package's `sans.css` and `mono.css` declare the upright only. |

### OpenType features

There is no official feature table yet; it is proposed in https://github.com/vercel/geist-font/pull/279. I checked these against the files. [Measured]

| Need | Geist Sans upstream | Geist Mono upstream | Fontsource 5.3.1 and 6.0.0 |
|---|---|---|---|
| Tabular figures | `tnum`: all digits 600/1000 em at weight 400 | Always fixed width | `tnum` kept |
| Serifed capital I | `ss05` | Default | **Removed** |
| Slashed zero | `ss09`, but **`tnum` overrides it**. No `zero` feature. | Default. `ss09` *removes* the slash. | Sans: **removed**. Mono: default kept |
| Lowercase l | Has a tail by default; `ss03` removes it, so avoid it | Has a tail by default | Default kept |
| Coding ligatures | n/a | `ss11`, off by default | Removed |

Two traps:

- `font-variant-numeric: slashed-zero` maps to the OpenType `zero` feature (https://www.w3.org/TR/css-fonts-4/), which Geist lacks. The existing rule becomes a harmless no-op.
- Italic tabular figures are uneven: `7` is 610 units, the rest 600. A fix is open: https://github.com/vercel/geist-font/pull/289. Avoid italic numbers in tables.

### Packages, family names and sizes

Upright woff2 bytes. [Measured]

| Package | CSS family | Files |
|---|---|---|
| `geist` 1.10.0 | `Geist`, `Geist Mono` | One file each: Sans 69,764, Mono 71,196. Italics 73,172 and 78,936. |
| `@fontsource-variable/geist` 6.0.0 | `Geist Variable` | latin 28,384; latin-ext 15,676; vietnamese 7,412; cyrillic 14,352; cyrillic-ext 6,668; extra 14,348 |
| `@fontsource-variable/geist-mono` 6.0.0 | `Geist Mono Variable` | latin 22,152; latin-ext 13,612; vietnamese 7,044; cyrillic 12,256; cyrillic-ext 5,684; symbols2 4,752; extra 13,088 |

Fontsource 6.0.0 was published on 2026-12-25, one day before this research. Its new `extra` subset holds ←, →, ≈, √ and π; 5.3.1 has none of those five.

**Cost of the upstream package:** about 141 KB for both fonts, against about 54 KB for the Latin files used now. That does not matter in Electron. On the website it is one download, then cached, because `public/sw.js` serves `/static/` cache-first.

---

## 4. Alternatives, and what leaving Atkinson costs

| | Atkinson (now) | **Geist** | Inter 4.1 | IBM Plex |
|---|---|---|---|---|
| Licence | OFL | OFL | OFL | OFL |
| Last upstream release | Next 2.001, Nov 2024 | Dec 2026 | Nov 2024 | Nov 2026 (Sans) |
| x-height (em) | 0.496 | 0.530 | 0.546 | 0.516 |
| Average text width (em) | 0.447 | 0.473 | 0.480 | 0.454 |
| Weights | 200 to 800 | 100 to 900 | 100 to 900 | 100 to 700 |
| I / l / 1 distinct | Default | With `ss05` | With `ss02` | Default |
| Slashed zero with tabular figures | Yes, by default | **No** | Yes, with `zero` and `tnum` | Sans no; Mono has a dotted zero |
| Greek / Cyrillic | No / no | No / yes | Yes / yes | Yes / yes |
| Arabic companion | No | No | No | Yes, IBM Plex Sans Arabic |
| Matching mono | Yes | Yes | No | Yes (static weights on Fontsource) |
| Package with features intact | Fontsource | `geist` | `inter-ui` 4.1.1 (Fontsource drops `zero` and all `ss`/`cv` sets) | Not compared with upstream |
| Upright UI file | 34 KB latin | 70 KB full | 352 KB full, 100 KB latin | 46 KB latin |

Metrics are [Measured]; width is weighted by English letter frequency.

- **Inter** is the strongest technical rival: it covers more of the app's symbols (29 missing against Geist's 44), and `ss02` gives a serifed I and a slashed zero that also works in tables. It is the runner-up, and the better choice if unambiguous figures matter more than the Geist look. Against it: no matching mono, a much larger file, and a very familiar look. [Judgment]
- **IBM Plex** has more character, digits that are equal width by default, and a real Arabic companion. Its engineered look suits signage, but it reads as less "modern" than what the user described. [Judgment]
- I also looked at JetBrains Mono (its Fontsource build lacks ₹), Instrument Sans (no Cyrillic, no ₹) and Hanken Grotesk (no Cyrillic, no ₹). None beats the three above.

**What is lost.** Atkinson was "developed specifically to increase legibility for readers with low vision" (https://github.com/googlefonts/atkinson-hyperlegible-next). Geist makes no such claim. The rendered comparison shows:

- Without `ss05`, Geist's capital I is a plain bar. With it, `I`, `l` and `1` are clearly different.
- In Sans, `0` and `O` differ only in width and shape, where Atkinson slashes the zero, even in tables. This is the clearest loss for a finance-heavy app.
- Partly in return, Geist's x-height is about 7% larger at the same pixel size.

I found no controlled study comparing the two, so "Geist is as readable" is **unverified**. If low-vision users matter, an "Atkinson" option in settings would be a cheap way to keep it. [Judgment]

---

## 5. What the major type systems specify

Size/line height in px (Apple in pt).

| System | Body | Small / label | Smallest | Mono | Weights |
|---|---|---|---|---|---|
| **Geist** | Copy 14/20, 16/24, 13/18 | Label 14/20, 13/16, 12/16 | 12 | 14/20, 13/18 (copy), 13/20 (label), 12/16 | 400 text, 500 buttons, 600 headings |
| **Primer** | 14 at 1.5; large 16 at 1.5 | 12 at 1.625; caption 12 at 1.25 | 12 | Block 13 at 1.5; inline 0.9285em | 400 text, 600 titles, 500 display |
| **Material 3** | 14/20, 16/24, 12/16 | Label 14/20, 12/16, 11/16 | 11 | None found in the type scale | 400 body, 500 labels |
| **Apple, macOS** | 13/16 | Callout 12/15, Subheadline 11/14 | 10 | Not in the table | 400 body, bold headline |

- **Geist** calls Copy 14 and Label 14 its most used styles (https://vercel.com/geist/typography). That page does not print the numbers; I read them from the stylesheets it loads. Tracking is 0 on text and tightens on headings: -0.28px at 14, -0.4px at 20, -0.96px at 24, -1.28px at 32.
- **Primer:** https://primer.style/product/primitives/typography/
- **Material 3** tracks small text slightly wider: 0.25px at 14, 0.4px at 12 body, 0.5px at 11 to 12 label. Read from Google's generated tokens: https://github.com/material-components/material-web/blob/main/tokens/versions/latest/sass/_md-sys-typescale.scss
- **Apple** gives macOS a 13pt default and 10pt minimum, iOS a 17pt default and 11pt minimum, and advises against light weights at small sizes: https://developer.apple.com/design/human-interface-guidelines/typography

Three of the four use 14px for standard desktop text, and two of the four stop at 12px. The app's usual 13px and its 8 to 11px labels sit below that.

### What WCAG 2.2 requires

- **No minimum font size** in the criteria I read. Any floor is a design choice.
- **1.4.4 Resize Text (AA):** text must scale to 200% without losing content or function. Browser zoom counts, and `px` is not banned. https://www.w3.org/WAI/WCAG22/Understanding/resize-text.html
- **1.4.12 Text Spacing (AA):** nothing may break when a *user* sets line height 1.5, letter spacing 0.12em, word spacing 0.16em and paragraph spacing 2em. The app need not use those values itself. https://www.w3.org/WAI/WCAG22/Understanding/text-spacing.html
- **1.4.3 Contrast (AA):** only text of 18pt (24px), or 14pt (about 18.7px) bold, gets the lower 3:1 ratio. Every token up to `--text-lg` needs the full 4.5:1. https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html
- **1.4.10 Reflow (AA):** no two-way scrolling at 320 CSS px wide, except content such as data tables. https://www.w3.org/WAI/WCAG22/Understanding/reflow.html

---

## 6. Recommendation

### Install and import

```
npm install geist
npm uninstall @fontsource-variable/atkinson-hyperlegible-next @fontsource/atkinson-hyperlegible-mono
```

```js
// src/index.js, replacing lines 3-5
import 'geist/css/sans.css';
import 'geist/css/mono.css';
```

I bundled both imports with the repo's own webpack 5.111.1 and css-loader 6.11.0, outside the repo, and all files were emitted. A full `react-scripts build` was not run.

Optional, for true italics in Markdown preview (otherwise the browser slants the upright):

```css
@font-face {
  font-family: 'Geist';
  src: url('geist/fonts/geist-sans/Geist-Italic[wght].woff2') format('woff2');
  font-weight: 100 900;
  font-style: italic;
  font-display: swap;
}
```

### Tokens

The minimum size is **12px**. Values are in `rem`, so they also follow the browser's default font size.

| Token | Size | Line height | Weight | Tracking | Use |
|---|---|---|---|---|---|
| `--text-xs` | 12px / 0.75rem | 1.35 | 400 | 0.01em | Captions, ticks, badges, calendar notes |
| `--text-sm` | 13px / 0.8125rem | 1.4 | 400 | 0 | Labels, hints, secondary text |
| `--text-base` | 14px / 0.875rem | 1.5 | 400 | 0 | Body, controls, tables, code |
| `--text-md` | 16px / 1rem | 1.5 | 400 | 0 | Prominent inputs, intro text |
| `--text-lg` | 18px / 1.125rem | 1.35 | 600 | -0.01em | Section headings, `h2` |
| `--text-xl` | 22px / 1.375rem | 1.25 | 600 | -0.015em | Tool titles, stat values, `h1` |
| `--text-2xl` | 30px / 1.875rem | 1.2 | 700 | -0.02em | Large results, welcome title |
| `--text-3xl` | 40px / 2.5rem | 1.1 | 600 | -0.02em | Stopwatch, one-time codes |

Headings are tracked less tightly than Vercel's, to protect legibility. [Judgment] Sign lettering keeps `--font-sign-weight: 700`.

```css
:root {
  --font-ui: 'Geist', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
  --font-mono: 'Geist Mono', ui-monospace, 'SF Mono', Menlo, Consolas, monospace;

  --text-xs: 0.75rem;    --text-xs-lh: 1.35;   --text-xs-weight: 400;   --text-xs-tracking: 0.01em;
  --text-sm: 0.8125rem;  --text-sm-lh: 1.4;    --text-sm-weight: 400;   --text-sm-tracking: 0;
  --text-base: 0.875rem; --text-base-lh: 1.5;  --text-base-weight: 400; --text-base-tracking: 0;
  --text-md: 1rem;       --text-md-lh: 1.5;    --text-md-weight: 400;   --text-md-tracking: 0;
  --text-lg: 1.125rem;   --text-lg-lh: 1.35;   --text-lg-weight: 600;   --text-lg-tracking: -0.01em;
  --text-xl: 1.375rem;   --text-xl-lh: 1.25;   --text-xl-weight: 600;   --text-xl-tracking: -0.015em;
  --text-2xl: 1.875rem;  --text-2xl-lh: 1.2;   --text-2xl-weight: 700;  --text-2xl-tracking: -0.02em;
  --text-3xl: 2.5rem;    --text-3xl-lh: 1.1;   --text-3xl-weight: 600;  --text-3xl-tracking: -0.02em;
}

body {
  font-family: var(--font-ui);
  font-size: var(--text-base);
  line-height: var(--text-base-lh);
  font-feature-settings: 'ss05' 1; /* capital I with serifs, so I, l and 1 differ */
}

/* Keep the existing table rule; add standalone figures. */
table, .ci-stat, .jwt-table, .tl-stat span {
  font-variant-numeric: tabular-nums;
}
```

- Never set `ss09` globally: inherited by Geist Mono, it removes the slash from the zero.
- Show passwords, codes, hashes, IBANs and IDs in `--font-mono`.
- `ss05` on mono text is harmless; there it only changes the italic `g`.

### Mapping from existing sizes

| Existing | Token | Note |
|---|---|---|
| 8, 10, 11px | `--text-xs` (12) | Tight spots in §7 |
| 12px | `--text-sm` (13) | Use `--text-xs` where space is tight |
| 13, 14, 14.5px | `--text-base` (14) | The main visible change |
| 15, 16px | `--text-md` (16) | |
| 17, 18px | `--text-lg` (18) | Keep weight 400 on inputs and mono fields |
| 20, 21, 22px | `--text-xl` (22) | |
| 26, 28, 30, 32px | `--text-2xl` (30) | |
| 40, 44px | `--text-3xl` (40) | |
| `h1` 1.5em / `h2` 1.214em | `--text-xl` / `--text-lg` | |
| 2em / 1.43em / 1.2em | `--text-2xl` / `--text-xl` / `--text-lg` | `layout.css:238, 534, 569` |
| 1.05rem / 0.85rem | `--text-md` / `--text-sm` | |
| 0.85em | Keep relative | Inline code; Primer uses 0.9285em |

### Arabic

No Arabic web font is needed. Neither Atkinson nor Geist has Arabic, so Hijri dates already use the system's Arabic font and will look the same. For a consistent look on every platform, add `@fontsource/ibm-plex-sans-arabic` 6.0.0, import only `arabic-400.css` (38,724 bytes), and put `'IBM Plex Sans Arabic'` after `'Geist'` in `--font-ui`. It covers every Arabic character I found in `src`. [Measured]

---

## 7. Risks

**Text gets wider.** Compared with Atkinson [Measured, computed from average widths]:

| Change | Width per character |
|---|---|
| Sans, same size | about 6% wider |
| Sans, 13px to 14px | about 14% wider |
| Mono, 13px to 14px | about 2% wider (Geist Mono is narrower: 0.600em against 0.632em) |

Mono panes barely move. Sans labels, nav items and table headers may wrap. Check these first:

- Calendar cells: `.cal-hol`, `.cal-hj-month` (10px) and `.cal-dot` (8px), `src/styles/calendar.css:14-20`.
- `.mp-day` (10px), `.em-col-label` (10 to 11px) and `.mm-toggle` (10px in an 18px box), `src/styles/tools.css`.
- `.sc-domain` on phones, `src/styles/scamCheck.css:18`: it drops to 21px below 768px, so keep a smaller size there.

**Hardcoded font names.** Changing the CSS variable does not reach these:

- `src/utilities/chartMaker/utils/layout.js:30`, used by `ChartView.jsx` and `RaceView.jsx`. Text width there is estimated at 0.56em per character (`:32`). Five sample labels in Geist at 12px measured 0.44 to 0.53em, so the estimate still holds; update the comment at `:31`.
- `src/utilities/mindMap/MindMap.jsx:13`. Node widths are measured on a canvas in this font (`:37`), so a stale name would size boxes for the wrong font. The same file sets 17/14.5/13px in `SIZES`, repeated in `utils/mindmap.js:277` and `tools.css:236-237`. Change all three together or leave all three alone.

**Exports already ignore the app font.** PNG export loads the SVG as an image (`src/utils/svgExport.js`), and SVG images may not load external resources (https://svgwg.org/specs/integration/#secure-static-mode). In Chrome, an SVG image asking for a loaded Geist rendered identically to plain `sans-serif`. [Measured] So exported PNGs use a fallback font now and will afterwards. Fixing it means embedding the font in the SVG as a data URI, which is separate work.

**Not affected:** `scripts/build-seo-pages.js:48` uses `system-ui`; PDF tools use pdf-lib's Helvetica; signature fonts in PDF Sign stay on Fontsource. The Content-Security-Policy already allows `font-src 'self' data:`.

**Tests and docs.** No test mentions Atkinson or the 0.56 estimate, and none imports `src/index.js`. Update `requirements.md:62`. `ideas/04-read-aloud.md:18` and `docs/research/useful-everyday-utilities.md:140` propose a large-text reading view because Atkinson is the app font; if that is built, keep Atkinson for it. `docs/research/student-learning-utilities.md:15` is a dated record and can stay.

**Licence.** Ship Geist's `LICENSE.txt` with the desktop app and website, or list it in an acknowledgements page. I did not check whether the build does this for the current fonts.

---

## 8. Suggested order

1. Swap the fonts and the two hardcoded names; add `ss05`. Sizes unchanged, so the metric change can be judged alone.
2. Add the tokens and replace sizes file by file, starting with `global.css`, `layout.css`, `navigation.css` and `toolBase.css`.
3. Check the tight spots in §7 at 320px and 768px wide and at 200% zoom, in both themes.

## 9. Limits of this research

- Nothing was changed or run in the app. Layout effects are computed from font metrics, not seen on screen.
- Rendering was checked in Chrome on macOS only. Small-size rendering on Windows, where hinting matters more, is **unverified**.
- Script coverage was tested with sample letters, not full language definitions.
- Plex figures come from the Fontsource build; I did not compare it with IBM's upstream files.
- Geist's pixel values come from live stylesheets on vercel.com and can change without notice.
