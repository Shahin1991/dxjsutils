# Improving UX and "wow factor" in dxjsutils

Date: 2026-12-15. Question: can we improve the UX and wow factor of this app?

Short answer: yes. The app already has a strong identity and a good shell (command palette, favorites and recents, hash routing, handoffs between tools, focus trap, reduced-motion handling in one component). The gaps are mostly in **polish at the seams**: moving between tools, window start-up, accessibility details that are cheap to fix, and a few discoverability features. Nothing here needs a redesign. All proposals reuse the airfield-signage tokens (`--sign-*`, `--on-primary`, `--focus-ring`) and do not add new accents.

Convention in this file: **[Fact]** is read from this repo's code or stated by the cited source. **[Judgment]** is my opinion.

## 1. What the code does today (facts from reading it)

- Shell: `src/App.jsx` (363 lines). Hash routing (`#/<id>`, `#/help`), `lastUtility` restored on launch, `recents` (8) and `favorites` in localStorage, `utilityKey` forces a full remount on every navigation so no state leaks.
- Tools are `React.lazy` chunks (about 85 in `UTILITY_COMPONENTS`). The `Suspense` fallback is a spinner plus "Loading…" (`App.jsx`, `.loading`/`.spinner` in `src/styles/global.css`). Navigation is a plain `setRoute`, not wrapped in a transition, and nothing preloads chunks.
- Search: `src/utils/searchUtilities.js` is substring match on name, description, category and keywords, name matches first. The same function feeds Welcome, LeftNav and the palette. No fuzzy or typo tolerance, no usage-based ranking.
- Command palette (`src/components/CommandPalette.jsx`): navigates to tools only. It has combobox/listbox roles and `aria-activedescendant`, a focus trap, and favorites/recents-first when empty. It has no `aria-autocomplete`, no result-count announcement, and no actions (theme, reset, help, backup, send-to).
- Welcome (`src/components/Welcome.jsx`): hero count, search, sign-array category filter (the identity's best idea), favorites strip, category grids. No "continue where you left off", no recents on Home, and no first-run guidance beyond the hero text.
- Feedback: `CopyButton` (inline "Copied!", `aria-live`), `SaveNotice` (`role="status"`, "Show in folder"), `ErrorBoundary`, `InstructionBanner` (typed instructions, honours `prefers-reduced-motion`).
- Cross-tool flows: `src/utils/handoff.js` plus Document Reader/Barcode Reader/Boarding Pass/Expense/Due Dates. It sets the hash and hands a payload over in memory. The user gets no visible cue on arrival about where the data came from, and no way back.
- Motion: only 0.2s transitions on nav and theme, the spinner, and the banner animations. `prefers-reduced-motion` is honoured in `help.css` and `InstructionBanner.jsx`, `chartMaker/RaceView.jsx`, but there is no global rule.
- Accessibility: global `button:focus-visible` outline in `layout.css` (good). Text inputs use `outline: none` and show focus through a background and `border-color` change (`global.css` lines 134-139). There is no skip link, `<main>` is not focused on route change, and `document.title` is a static "dxjsutils" (`public/index.html`). Navigation icons are emoji, so they render differently per OS and clash with the signage look.
- Electron (`public/electron.js`): `BrowserWindow` has no `show:false` + `ready-to-show` and no `backgroundColor`. The menu is removed on non-macOS (`Menu.setApplicationMenu(null)`), so there are no native accelerators there. The icon path is `Ek_logo.png`, which is not in `public/`'s listing (`logo.svg`, `logo512.png`). Check this.
- Light/dark: follows the OS until the user chooses, which is good. No `forced-colors` or `prefers-contrast` handling in any stylesheet (grep found none).

## 2. Prioritized recommendations

Effort: S under half a day, M 1-2 days, L several days. Risk is regression risk in this codebase.

### Quick wins

**Q1. Show the window without a white flash (S, risk low).**
- Change: in `createWindow()` set `show: false` and `backgroundColor` equal to the dark/light `--bg` token (pick via `nativeTheme.shouldUseDarkColors`), then `mainWindow.once('ready-to-show', () => mainWindow.show())`.
- Where: `public/electron.js`.
- Why: [Fact] Electron docs: `ready-to-show` is "emitted when the renderer process has rendered the page for the first time", and setting `backgroundColor` close to the app background is recommended "so the app feels more native". Source: https://www.electronjs.org/docs/latest/api/browser-window
- Wow: first impression of a launch that opens already themed. [Judgment]

**Q2. Global reduced-motion rule and a motion budget (S, low).**
- Change: add one `@media (prefers-reduced-motion: reduce)` block in `src/styles/global.css` that shortens `transition`/`animation` durations and stops the spinner rotation (replace with an opacity pulse). Do this before adding any new animation in Q4/B1.
- Why: [Fact] MDN: the feature indicates the user asked to minimize non-essential motion, and recommends keeping default animations and overriding them in a `reduce` query, preferring fades to movement. https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion. WCAG 2.3.3 (AAA) says motion animation triggered by interaction can be disabled. https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions.html
- Note: it is a prerequisite for the other animation work. [Judgment]

**Q3. Update the document title per view, and move focus on navigation (S, low).**
- Change: in the route effect in `App.jsx`, set `document.title = "<Tool name> - dxjsutils"` (Home and Help similarly) and move focus to the tool `<h1>` or `<main tabIndex={-1}>` after `navigate()`. Add a "Skip to content" link as the first element in `.app-shell`, styled as a location sign shown on focus.
- Why: [Fact] WCAG 2.4.2 (Level A): pages have titles describing topic or purpose; the Understanding page says that in single-page apps where views change without a new URI, the title should update to match the view. https://www.w3.org/WAI/WCAG22/Understanding/page-titled.html. WCAG 2.4.1 (Level A) Bypass Blocks; the main technique G1 is a link at the top that goes to main content. https://www.w3.org/WAI/WCAG22/Understanding/bypass-blocks.html
- The 85-item sidebar sits before every tool, so the skip link matters for keyboard users. [Judgment]

**Q4. Keep the current tool on screen while the next one loads, and preload on intent (S-M, low).**
- Change: wrap the `setRoute` in `navigate()` in `React.startTransition` so the old tool stays until the next chunk is ready, and start `import()` on nav-item hover/focus and palette active-item change (the `UTILITY_COMPONENTS` loaders can be hoisted into a map of `() => import(...)` so the same promise is reused).
- Why: [Fact] React docs for `lazy`: the load function runs only when first rendered and the result is cached, so later renders do not show the loading state. https://react.dev/reference/react/lazy. The docs page does not document `startTransition` or preloading; those are my application of the standard React APIs. [Judgment]
- Effect: removes the spinner flash for first visits and makes the app feel instant. Heavy tools (pdfjs, tesseract, mermaid, mathjs) benefit most.
- Risk: `utilityKey` remount logic must keep working inside a transition; test back/forward.

**Q5. Fix the palette's remaining combobox gaps (S, low).**
- Change: add `aria-autocomplete="list"` and a visually hidden `role="status"` line "N tools" that updates with the query; let Escape clear the query first and close on a second press only if you want APG behaviour; wrap index with ArrowDown/Up.
- Where: `src/components/CommandPalette.jsx`.
- Why: [Fact] APG listbox-combobox example lists `aria-autocomplete="list"` as required on the input and describes Up/Down wrapping. https://www.w3.org/WAI/ARIA/apg/patterns/combobox/examples/combobox-autocomplete-list/. [Fact] WCAG 4.1.3 (AA): status messages such as "5 results returned" should be exposed with `role="status"` without moving focus. https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html
- Note: the APG page does not mention result-count announcements itself; that is from 4.1.3.

**Q6. Give text inputs a real focus indicator (S, low-medium).**
- Change: replace `outline: none` + border colour in `global.css` with `outline: 2px solid var(--focus-ring); outline-offset: 1px` on `:focus-visible` (keep the background tint). Audit that the border change alone has at least 3:1 against the surface if you keep it.
- Why: [Fact] WCAG 2.4.7 Focus Visible (AA): any keyboard operable UI has a mode where the focus indicator is visible. https://www.w3.org/WAI/WCAG22/Understanding/focus-visible.html. WCAG 1.4.11 (AA): UI components and their states need at least 3:1 contrast against adjacent colours. https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html
- Whether the current border-colour change passes depends on the tokens; I did not compute it. [Judgment] Verify with the real values before and after.
- Risk: some tool CSS files override input borders, so visually check a few tools.

**Q7. Forced-colors (Windows High Contrast) pass (S-M, low).**
- Change: add a small `@media (forced-colors: active)` block: real borders on cards, sign-array buttons, `.palette`, `.save-notice` (currently depend on shadows or background fills); use system colours (`ButtonText`, `Canvas`) for the active nav item.
- Why: [Fact] MDN: in forced-colors mode `box-shadow` becomes `none`, authored colours are ignored, and authors should use real borders for meaningful boundaries and native elements; avoid a parallel theme. https://developer.mozilla.org/en-US/docs/Web/CSS/@media/forced-colors
- The identity's sign contrast is a good match for high-contrast users, so this is cheap credibility. [Judgment]

**Q8. Replace emoji icons with an inline SVG set in sign style (M, low).**
- Change: map `icon` in `src/config/utilities.js` to small monochrome SVG pictograms (like the existing `SignArrow` in `Welcome.jsx`), coloured from tokens.
- Why: [Judgment] emoji render differently per OS and fonts, can't take theme colour, and clash with the ICAO look. The brand memo says to reuse tokens and not add accents. This is the biggest cheap visual upgrade but is subjective; I found no primary source that mandates it. Drop to a lower priority if the user likes the emoji.
- Effort grows with 85 tools; do categories and the top 20 first.

### Medium bets

**M1. Make the palette a real command surface (M, low-medium).**
- Change: add an "Actions" group: toggle theme, reset tool, open help for this tool, go to Backup, "Send result to..." (reusing `handoff.js`), plus a prefix such as `>` for actions. Rank by frequency of use, stored next to `recents`. Add light typo tolerance (subsequence or small edit distance) in `searchUtilities.js`, which `search.test.js` already covers.
- Where: `CommandPalette.jsx`, `searchUtilities.js`, `App.jsx` (callbacks).
- Why: [Judgment] (no primary source retrieved; the Apple HIG search-fields page returned only its title) A palette that does things, not only navigates, is the most visible "power" feature of a toolbox; it already has the focus trap and ARIA in place.

**M2. A real "Home" that continues your work (M, low).**
- Change: on `Welcome`, add a "Continue" sign (direction sign, black on yellow) for `lastUtility`, a Recent row (data exists in `App.jsx` but is not passed to Welcome), and a first-run state (no favorites/recents) with 3 suggested starters. Count-up or stagger reveal of cards only if Q2 is done.
- Where: `src/components/Welcome.jsx`, `App.jsx` (pass `recents`).
- Why: [Judgment] Home currently serves a returning user the same page as a new user, and `initialRoute` skips Home entirely on launch when `lastUtility` exists, so the Home page is rarely seen.

**M3. Animated, interruptible view transitions between tools (M, medium).**
- Change: in `navigate()` call `document.startViewTransition(() => flushSync(() => setRoute(next)))` when supported and `prefers-reduced-motion` is not set. Style `::view-transition-old/new(root)` as a short slide in the direction of the signage arrow (category sign points left or right), 150-200 ms. Give `.tool-head h1` a `view-transition-name` so the title morphs from the nav item or card.
- Why: [Fact] MDN: `document.startViewTransition()` starts a same-document (SPA) view transition; the callback runs after the browser snapshots the current page; feature-detect and fall back to a direct update. https://developer.mozilla.org/en-US/docs/Web/API/View_Transition_API and https://developer.mozilla.org/en-US/docs/Web/API/Document/startViewTransition. [Judgment] Electron 29 ships Chromium 122, which should support same-document view transitions (Chrome added them in 111); verify in the app, I did not run it.
- Risk: medium. It interacts with `Suspense` and lazy loading (Q4 first), with `utilityKey` remounts, and with long pages. Gate behind a setting and reduced motion. Do not animate on back/forward if it feels wrong.

**M4. Handoff continuity (M, low).**
- Change: when a tool opens with a handoff payload, show a signage-style banner "From Document Reader" with a "Back" action and "Undo/Clear" (use `peekHandoff` source field). Add a source name to `handoff(toolId, payload, {from})`.
- Where: `src/utils/handoff.js`, `App.jsx` (a small `HandoffNotice`), receiving tools use `useClearHandoff`.
- Why: [Judgment] today the user gets teleported with data and no explanation; this is the app's most distinctive capability (tools feed tools) and deserves a visible moment.

**M5. Native-feeling desktop shell (M, medium).**
- Change: (a) build a real application menu on Windows/Linux, not `null`, with accelerators for Search (Ctrl+K), Help (F1), Reset, Backup, Zoom, Theme; use built-in `role` values. (b) On macOS use `titleBarStyle: 'hiddenInset'` and drag region on the header; on Windows 11 optionally `backgroundMaterial: 'mica'` with a translucent header.
- Why: [Fact] Electron menus doc: build with `Menu.buildFromTemplate`, set with `Menu.setApplicationMenu`, use `role` for standard behaviour (most native), and `accelerator` maps menu items to shortcuts. https://www.electronjs.org/docs/latest/tutorial/menus. [Fact] BrowserWindow docs: `setBackgroundMaterial` supports `mica`, `acrylic` etc. on Windows 11 22H2 and up; `setVibrancy` on macOS. https://www.electronjs.org/docs/latest/api/browser-window. [Fact] Microsoft: Mica is an opaque material for base layers under controls, tinted by the desktop colour, and shows window focus state. https://learn.microsoft.com/en-us/windows/apps/design/signature-experiences/materials
- I could not read the `titleBarStyle`/`titleBarOverlay` docs section (page was truncated), so check those before building (a). [Judgment] Mica conflicts with the opaque black/yellow identity; I would do menu and title bar first and skip materials.
- Risk: medium; `electronSecurity.test.js` and `electron-smoke.js` should be rerun.

**M6. Perceived performance budget (M, low).**
- Change: measure interaction latency in the heavy tools (CSV/JSON viewers, regex tester, text diff) with the Performance panel; move heavy parsing off the typing path (`useDeferredValue` or a worker).
- Why: [Fact] web.dev INP: 200 ms or less is good, over 500 ms is poor. https://web.dev/articles/inp. INP is a web metric, but the same thresholds are a sensible budget for an Electron renderer. [Judgment]

### Bigger bets

**B1. "How it works" walkthrough per tool (L, medium).** Already agreed backlog (`docs/backlog/how-it-works.md`). It is the strongest differentiator: step-by-step on the user's own input. It should reuse the `InstructionBanner` typing idea and honour reduced motion (Q2). Not re-researched here.

**B2. Keyboard-first power layer (L, medium).** Per-tool shortcuts (Ctrl+Enter run, Ctrl+Shift+C copy result), a visible shortcut sheet opened by `?` (already routes to help), and a "last result" quick-copy action in the palette. [Judgment] Builds on the existing `?`/F1 handler in `App.jsx`. Note the existing `?` handler ignores typing targets, which is correct.

**B3. Workspace/pinned tabs (L, high).** Keep two or three tools alive at once (currently each navigation remounts everything by design to avoid state leaks). High risk because it reverses the `utilityKey` isolation decision. Only consider after user demand. [Judgment]

## 3. Suggested order

1. Q1, Q2, Q3, Q5 (a day total; all independent, all low risk).
2. Q4, Q6, Q7.
3. M2, M4, M1 (the visible "wow" in daily use).
4. Q8 icons, then M3 view transitions, then M5 menu/title bar.
5. B1 as planned.

## 4. Limits of this research

- I read the code but did not run the app or measure anything, so contrast ratios, Electron 29's view-transition support and the real cost of chunk loading are unverified.
- The Apple HIG search-field page returned only its title when fetched, so no HIG claim is relied on. The Fluent/Material guidance on command surfaces was not fetched; M1 rests on judgment.
- WCAG Understanding pages are the owning source for the cited success criteria; SC 2.3.3 is AAA and so is advisory, not a baseline requirement.
