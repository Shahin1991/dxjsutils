# Learning utilities for students in dxjsutils

**Researched:** 2026-12-03
**Question:** Which in-browser, client-side learning tools (scientific graphing and others) would help students most, and which JS libraries could power them?

## How dxjsutils constrains the answer

- **No backend, offline-first.** This follows the earlier notes in this folder ([useful-everyday-utilities.md](useful-everyday-utilities.md)). Any library that must load from a vendor's server, or needs an API key, is out.
- **What already exists** (read from `src/config/utilities.js` and `src/utilities/`):
  - Calculator with a Scientific mode (`src/utilities/calculator/utils/scientific.js`, hand-written, no math library).
  - Unit Converter (`src/utilities/unitConverter/utils/units.js`), a plain conversion table with no dimensional analysis.
  - Number System Converter (bases), Percentage & VAT, Finance Calculator, Text Stats, Stopwatch with Pomodoro, Mind Map, Diagram Editor (Mermaid), Cheatsheet.
  - Chart Maker (CSV/JSON to line, bar, area, scatter). Its imports show hand-written SVG layout (`./utils/layout`), with no charting library in `package.json`. It plots data, not functions.
- **Dependencies today** (`package.json`): React 18, mermaid, pdf-lib, xlsx and others. There is no maths, graphing, LaTeX or spaced-repetition library yet.
- **Design identity.** The app uses Atkinson Hyperlegible fonts (`@fontsource-variable/atkinson-hyperlegible-next` in `package.json`), a good fit for learners.
- **Electron 29 / Chromium 122.** Version limits are explained in [useful-everyday-utilities.md](useful-everyday-utilities.md). A library that needs newer browser features must be checked against it.

## Summary: top 8 (details and ranking below)

1. **Function Grapher** (new, M): `function-plot` for 2D plots, `mathjs` for parsing and derivatives.
2. **Flashcards with spaced repetition** (new, M): SM-2 (about 20 lines, public spec) or `ts-fsrs` (MIT).
3. **Statistics & Probability Lab** (new, M): `simple-statistics` plus a hand-drawn SVG chart in the style of Chart Maker.
4. **Matrix & Vector Calculator** (new, S-M): `mathjs` matrices.
5. **Unit Circle & Trig Explorer** (new, S): plain SVG (no library) or JSXGraph.
6. **Equation Solver with steps** (new, L): `nerdamer`, with limits (see risks).
7. **Periodic Table & Molar Mass** (new, M): bundled element dataset, own formula parser.
8. **Times-tables, fractions and long-division practice** (new, S): `fraction.js` or `mathjs` fractions.

## Libraries evaluated

"Last release" and licence come from the npm registry entry for each package (`https://registry.npmjs.org/<package>`, fetched 2026-12-03). The registry's `dist-tags.latest` timestamp is the release date. Unpacked size is the registry's `dist.unpackedSize`, which includes docs, maps and type files, so it is **not** a bundle size. None of the READMEs I read states a bundle size, so I give none; measure before adopting.

| Library | What it does | Licence | Last release (npm) | Offline / bundleable | Verdict |
|---|---|---|---|---|---|
| [mathjs](https://mathjs.org/docs/index.html) | Expression parser; numbers, bignumbers, complex, fractions, units, matrices ([GitHub README](https://github.com/josdejong/mathjs)) | Apache-2.0, but "contains a JavaScript port of the CSparse library, published under the LGPL-2.1+ license" ([README](https://github.com/josdejong/mathjs)) | 15.3.0, 2026-11-23 ([npm](https://registry.npmjs.org/mathjs)) | Yes. Custom builds via `math.create(addDependencies)` to load only what you need ([README](https://github.com/josdejong/mathjs)) | Recommended. Check the LGPL part before shipping the full build. |
| [function-plot](https://github.com/mauriciopoppe/function-plot) | 2D function plotter "built on top of D3.js"; re-evaluates the function when the scale changes; has a `derivative` option | MIT | 1.26.0, 2026-10-11 ([npm](https://registry.npmjs.org/function-plot)) | Yes (only D3 named as a dependency) | Recommended for the grapher. The README I read does not mention implicit curves, intersections or secants, so those need extra code. |
| [JSXGraph](https://github.com/jsxgraph/jsxgraph) | "interactive geometry, function plotting, charting"; SVG/canvas; multi-touch; no dependencies | "dual licensed under the GNU LGPL or MIT License" (README); npm says `(MIT OR LGPL-3.0-or-later)` ([npm](https://registry.npmjs.org/jsxgraph)) | 1.14.3, 2026-11-06 | Yes; README says to include files "from a CDN or a local version" | Good for geometry and sliders. Take the MIT option. |
| [Desmos API](https://www.desmos.com/api/v1.11/docs/index.html) | Embedded graphing calculator | **Not stated on the docs page**; it links to "API Terms of Service" which I could not read (the page renders client-side) | n/a | "you must supply an API key as a URL parameter"; offline only by self-hosting, which the docs treat as a partner option | **Rejected**: key and vendor terms conflict with offline, key-free use. |
| [GeoGebra](https://www.geogebra.org/license) | Full geometry/CAS/graphing suite | Source is EUPL v1.2, but "must be used for non-commercial purposes only"; "Any use of GeoGebra for a commercial purpose is subject to and requires a special license" | n/a | Installable, but the licence restricts it | **Rejected** unless dxjsutils is strictly non-commercial. |
| [KaTeX](https://katex.org/docs/browser) | Fast LaTeX math rendering | MIT | 0.19.1, 2026-10-23 ([npm](https://registry.npmjs.org/katex)) | Yes; "`fonts/` directory must stay alongside the CSS file"; "no dependencies" ([GitHub](https://github.com/KaTeX/KaTeX)) | Recommended for showing formulas and solution steps. The README I read does not mention MathML output. |
| [MathLive](https://github.com/arnog/mathlive) | `<math-field>` input with virtual keyboard; "Screen-reader friendly with math-to-speech and ARIA labels" | MIT | 0.111.4, 2026-10-31 ([npm](https://registry.npmjs.org/mathlive)) | Yes (web component) | Optional input method. Useful for students who cannot type expressions. |
| [Compute Engine](https://github.com/cortex-js/compute-engine) | Parses LaTeX to MathJSON; `simplify`, `solve` | MIT | 0.210.2, 2026-12-03 ([npm](https://registry.npmjs.org/@cortex-js/compute-engine)) | Yes | Pre-1.0 version number; unpacked size about 30 MB per the registry. Watch, do not adopt first. |
| [nerdamer](https://github.com/jiggzson/nerdamer) | CAS: solve equations and systems, differentiation, integration, limits, LaTeX output via `toTeX()`; modular imports | Apache-2.0 | 2.1.0, 2026-11-20 ([npm](https://registry.npmjs.org/nerdamer)) | Yes; "in Node.js or in the browser"; needs `BigInt` | Recommended for solving. It returns answers, not teaching steps (see below). |
| [Algebrite](https://github.com/davidedc/Algebrite) | Symbolic maths: "arbitrary-precision arithmetic, complex quantities, simplification, expansion", matrices, derivatives, integrals | MIT | 1.4.0, **2021-04-14** ([npm](https://registry.npmjs.org/algebrite)) | Yes | Not recommended: no release in over five years. |
| [simple-statistics](https://github.com/simple-statistics/simple-statistics) | "descriptive, regression, and inference statistics"; no dependencies | ISC | 8.0.0, 2026-10-28 ([npm](https://registry.npmjs.org/simple-statistics)) | Yes | Recommended for the stats tool. |
| [jStat](https://registry.npmjs.org/jstat) | Statistical distributions library | npm shows no licence field (`None`) | 1.9.6, 2022-11-21 | Yes | Not recommended: unclear licence, stale. I did not read its repo README. |
| [ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs) | FSRS scheduler; ES modules, CommonJS, UMD; defaults to FSRS-7 | MIT | 6.0.1, 2026-11-22 ([npm](https://registry.npmjs.org/ts-fsrs)) | Yes for the scheduler. README says the separate training package "and version 6 require Node.js 24.0.0 or later" | Good option for flashcards. Keep the scheduler only, skip training. |
| [Matter.js](https://github.com/liabru/matter-js) | 2D rigid-body physics engine | MIT | 0.20.0, **2024-06-23** ([npm](https://registry.npmjs.org/matter-js)) | Yes | Only for a physics sandbox. Not needed for kinematics sliders. |
| [p5.js](https://github.com/processing/p5.js) | Creative-coding library | LGPL-2.1 (repo licence file) | 2.4.0, 2026-11-11 ([npm](https://registry.npmjs.org/p5)) | Yes | Not recommended: LGPL in a bundled Electron app, and large (unpacked about 16 MB per npm). Plain SVG/canvas is enough. |
| [Chart.js](https://registry.npmjs.org/chart.js) / [Plotly](https://registry.npmjs.org/plotly.js-dist-min) | General charting | MIT / MIT | 4.6.2, 2026-11-23 / 4.3.1, 2026-11-27 | Yes | Not needed: Chart Maker already draws charts with its own SVG code. |
| [fraction.js](https://registry.npmjs.org/fraction.js) | Exact rational arithmetic | MIT | 5.3.4, 2025-08-22 | Yes | Fine, but mathjs fractions cover the same ground if mathjs is already added. |

### Data sources

- **Periodic table data.** [Bowserinator/Periodic-Table-JSON](https://github.com/Bowserinator/Periodic-Table-JSON) has fields such as `atomic_mass`, `electron_configuration`, `electronegativity_pauling`, `melt`, `boil`, and per-element `source` links. Its LICENSE.md is **CC BY-SA 3.0** ([raw file](https://raw.githubusercontent.com/Bowserinator/Periodic-Table-JSON/master/LICENSE.md)). The README says summaries come from Wikipedia ("three sentence summary from Wikipedia"). ShareAlike and attribution apply to the data, so either comply or build a smaller dataset from IUPAC atomic weights (not researched here).
- **PubChem.** NCBI's policy page says the site "contains resources which incorporate material contributed or licensed by individuals, companies, or organizations that may be protected by U.S. and foreign copyright laws" and PubChem is named there; redistributors "should adhere to the terms and conditions asserted by the copyright holder" ([NCBI policies](https://www.ncbi.nlm.nih.gov/home/about/policies/)). I found no PubChem-specific bulk-redistribution terms on that page, so do not bundle PubChem data without reading its own terms.

### Algorithm specs

- **SM-2** (Wozniak, 1990): each item starts with an easiness factor of 2.5; intervals are 1 day, then 6 days, then previous interval times EF; response quality is graded 0 to 5; `EF' = EF + (0.1 - (5-q) * (0.08 + (5-q) * 0.02))`, never below 1.3; a grade below 3 restarts intervals ([SuperMemo's own description](https://super-memory.com/english/ol/sm2.htm)). It is simple enough to write by hand.
- **FSRS**: described by its repository as "derived from MaiMemo's DHP model, a variant of the DSR model" and MIT-licensed ([FSRS repo](https://github.com/open-spaced-repetition/free-spaced-repetition-scheduler)). I did not find a claim there comparing it with SM-2, so do not repeat popular "FSRS is X% better" claims without a primary source.

### Accessibility reference

W3C WAI says a complex image such as a graph needs a "two-part text alternative": a short description plus a long description available to everyone ([W3C WAI complex images](https://www.w3.org/WAI/tutorials/images/complex/)). For a grapher this means a table of sampled points and a text summary beside the canvas, not just a picture.

## Candidate tools

Effort is my estimate (S = about a day, M = a few days, L = a week or more). Value and age fit are my judgement, not sourced.

### 1. Function Grapher (new)
- **Overlap:** none. Chart Maker plots data; Calculator Scientific mode evaluates one expression. Neither plots `y = f(x)`.
- **Approach:** `function-plot` draws; `mathjs` parses user input safely (no `eval`) and its `derivative` ([docs](https://mathjs.org/docs/reference/functions/derivative.html)) gives the slope curve. The docs example shows `sin(2x)` giving `2 * cos(2 x)`; I found no complete list of supported functions in the page I read, so test the functions students will use.
- **Extras to build:** table of values (also serves accessibility), trace point, zeros and intersections by root-finding on a sampled grid.
- **Risks:** implicit curves and intersections are not documented in function-plot's README; keep these out of v1. Parsing errors need friendly messages.
- **Age:** about 12 and up. Effort **M**.

### 2. Flashcards with spaced repetition (new)
- **Overlap:** none. Local-only storage matches the app's privacy stance; add JSON export/import like Expense Manager.
- **Approach:** start with SM-2 from the public spec (no dependency). Offer FSRS later through `ts-fsrs`.
- **Risks:** the app is not open daily, so schedules show "due today" only when opened; pair with the `.ics` export idea from [useful-everyday-utilities.md](useful-everyday-utilities.md). Local data eviction in some browsers applies (see that note).
- **Age:** any. Effort **M**.

### 3. Statistics & Probability Lab (new)
- **Approach:** `simple-statistics` for mean, spread, regression; plot with SVG in the Chart Maker style (reuse `layout.js` if practical). Coin, dice and normal-curve simulators can use plain `Math.random`.
- **Overlap:** partly with Chart Maker (charts) and Spreadsheet Viewer (data in). New is the learning view: show the formula and each step.
- **Risks:** I did not verify the exact distribution functions in simple-statistics from the README, which only says it covers "descriptive, regression, and inference statistics". Check before promising distributions.
- **Age:** about 13 and up. Effort **M**.

### 4. Matrix & Vector Calculator (new)
- **Approach:** `mathjs` matrices ([README](https://github.com/josdejong/mathjs) lists "arrays, and matrices"). Show determinant, inverse, transpose, multiplication, with a grid input.
- **Overlap:** none. Effort **S-M**. Age: about 16 and up.

### 5. Unit Circle & Trig Explorer (new)
- **Approach:** an SVG with a draggable angle; show sin, cos, tan, radians and degrees. No library needed; JSXGraph (MIT option) is available if more geometry is wanted.
- **Overlap:** complements the Calculator's Scientific mode, which only gives numbers. Effort **S**. Age: about 14 and up.

### 6. Equation Solver with steps (new)
- **Approach:** `nerdamer` solves `nerdamer.solve('x^3-1', 'x')`-style input ([README](https://github.com/jiggzson/nerdamer)) and returns LaTeX with `toTeX()`; render with KaTeX.
- **Key risk:** the README documents solving and calculus, not step-by-step working. A real "show steps" mode for linear and quadratic equations would need own code (for example, isolating x and the quadratic formula written out). Teaching value depends on that part.
- **Overlap:** none. Effort **L**. Age: about 12 and up.

### 7. Periodic Table & Molar Mass (new)
- **Approach:** a bundled element table (see data sources, note the CC BY-SA terms), a click-to-view card, and a formula parser (`H2SO4`, `Ca(OH)2`) summing atomic masses. An equation balancer is a linear-algebra problem; `mathjs` matrices can help, but I did not research a dedicated library.
- **Risks:** licence of data; colour-only category coding is an accessibility problem, so use labels as well. Effort **M** (balancer pushes it to L). Age: about 12 and up.

### 8. Times tables, fractions and long division practice (new)
- **Approach:** generate questions locally, check answers with `fraction.js` or mathjs fractions, show worked long-division steps from own code. Large touch targets, no timers by default.
- **Overlap:** none. Effort **S**. Age: about 6 to 12.

### Others considered
- **Unit conversion with dimensional analysis:** extension of the existing Unit Converter. `mathjs` units could replace the table, but the current tool works; add a "show the conversion factors" explanation panel instead. Effort S.
- **Number-base learning:** extension of Number System Converter: show the place-value steps (for example 1011 = 8 + 2 + 1). Effort S.
- **Physics kinematics sliders:** simple equations of motion with sliders and a live graph, built on the grapher. Matter.js is not needed. Effort S-M after the grapher exists.
- **Formula sheets:** an extension of Cheatsheet, rendered with KaTeX. Content writing is the main work. Effort M.
- **Typing practice:** new, no library; S-M. I did not find a primary source for its learning value, so it ranks low.
- **Geometry construction (GeoGebra-style):** only JSXGraph is a licence-safe route. Effort L.

## Ranked shortlist

Ranking is my judgement: learning value, fit with offline/privacy, licence safety, and cost.

| Rank | Tool | New or extension | Library | Effort | Main risk |
|---|---|---|---|---|---|
| 1 | Function Grapher | New | function-plot + mathjs | M | Intersections and implicit plots not documented; accessibility needs a table of values |
| 2 | Flashcards (SM-2, FSRS optional) | New | none (SM-2) / ts-fsrs | M | Reminders cannot fire when the app is closed |
| 3 | Statistics & Probability Lab | New | simple-statistics + own SVG | M | Verify the distribution functions exist |
| 4 | Matrix & Vector Calculator | New | mathjs | S-M | mathjs full build includes an LGPL-2.1+ part; use a custom build |
| 5 | Unit Circle & Trig Explorer | New | none (or JSXGraph, MIT option) | S | None significant |
| 6 | Times tables, fractions, long division | New | fraction.js / mathjs | S | Age-appropriate design |
| 7 | Periodic Table & Molar Mass | New | bundled data + own parser | M | CC BY-SA data licence |
| 8 | Equation Solver with steps | New | nerdamer + KaTeX | L | Library does not produce teaching steps |

## Suggested build order

1. **Add `mathjs` with a custom build** and share one safe expression-parsing module between the grapher, matrix calculator and (optionally) the Scientific Calculator. This de-risks the LGPL note early.
2. **Function Grapher.** It is the headline request and unlocks kinematics sliders and trig views later.
3. **Flashcards.** Independent of the maths stack, can ship in parallel.
4. **Unit Circle & Trig Explorer** and **Matrix & Vector Calculator** (both small).
5. **Statistics Lab**, then **practice drills**.
6. **Periodic Table**, then **Equation Solver** last, as they carry the licence and teaching-quality risks.

## Rejected for this app

- **Desmos API**: key required, terms not readable on the docs page, offline only via a partner arrangement ([Desmos docs](https://www.desmos.com/api/v1.11/docs/index.html)).
- **GeoGebra**: non-commercial licence restriction ([GeoGebra licence](https://www.geogebra.org/license)).
- **Algebrite**: last npm release 2021-04-14 ([npm](https://registry.npmjs.org/algebrite)).
- **p5.js**: LGPL-2.1 and large for what the app needs ([repo](https://github.com/processing/p5.js)).

## Gaps in this research

- Bundle sizes were not stated by any primary source I read; measure with a production build.
- The Desmos API Terms of Service could not be read (the page is rendered client-side), so Desmos is rejected on the key and hosting requirements alone.
- I did not research learning-outcome evidence for any tool; the ranking is a product judgement, not an education-research result.
- Age ranges are my estimates.
