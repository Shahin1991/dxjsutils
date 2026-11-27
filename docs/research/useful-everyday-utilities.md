# Useful everyday utilities for dxjsutils

**Researched:** 2026-11-27
**Question:** What small, client-only browser utilities would ordinary (non-developer) people find most useful in everyday life, and which are easy to add to dxjsutils?

## How dxjsutils constrains the answer

- **No backend.** `requirements.md` §2 says "No backend/server — everything runs client-side". Privileged work (raw HTTP, DNS, TLS, mock server, currency rates) goes through Electron IPC and is unavailable in the plain browser build. The code agrees. Utilities store data in `localStorage` (for example `src/utilities/expenseManager/utils/store.js`), and the only notification code is a `new Notification(...)` call in `src/utilities/stopwatch/Stopwatch.jsx` that fires while the page is open.
- **Two runtimes.** The browser build runs in whatever browser the user has. The desktop build is Electron 29 (`package.json`), which ships Chromium 122 and reached end of life on 2024-08-19 ([Electron 29 release](https://www.electronjs.org/blog/electron-29-0), [Electron schedule](https://releases.electronjs.org/schedule)). Any web feature that shipped after Chrome 122, such as unprefixed `SpeechRecognition` and `processLocally` (Chrome 139) or desktop Web Share (Chrome 128), will **not** work in the desktop build until Electron is upgraded. Browser-support figures below come from MDN's [browser-compat-data](https://github.com/mdn/browser-compat-data) v8.1.11 (2026-11-26) unless stated otherwise.
- **What already exists.** I checked `src/config/utilities.js` and the utility folders. Calculator, calendar with notes, currency/unit/timezone converters, date diff, working days, world clock, stopwatch with Pomodoro, finance calculator (loan amortization, compound interest, NPV/IRR and more, but **no multi-debt payoff**), percentage/VAT, expense manager (spending, splits, lending; **no recurring bills, budgets or reminders**), meeting planner, PDF tools and signing, image tools and metadata stripping, QR codes, password generator, text encryption, markdown, mind map, diagrams, chart maker, spreadsheet/CSV viewer and about 40 developer tools. None of the ideas below duplicates these. Where an idea extends an existing tool, it says so.
- **Regional skew.** The app has a UAE lean (UAE holidays, UAE VAT, AED). Nearly all the primary data I could find is from the US, the UK or global bodies (WHO, UNEP). I found no comparable UAE consumer surveys, so treat the "need" evidence as a proxy, not a measurement of this app's users.

## Summary: top 5 picks

1. **Scam Link & Message Checker.** Paste a suspicious text or URL and see the real destination domain plus offline red flags. Never opens the link. Reported US fraud losses hit a record [$15.9 billion in 2025](https://www.ftc.gov/news-events/news/press-releases/2026/03/ftc-testifies-joint-economic-committee-agencys-efforts-combat-fraud), and [61% of US adults get scam texts at least weekly](https://www.pewresearch.org/internet/2025/07/31/online-scams-and-attacks-in-america-today/). Effort S.
2. **Due-Date Tracker (bills, subscriptions, renewals).** One list of everything that recurs or expires, with lead-time warnings and calendar (`.ics`) export, so reminders work even with the app closed. [16% of US adults did not pay all their bills in the prior month](https://www.federalreserve.gov/publications/2026-economic-well-being-of-us-households-in-2025-executive-summary.htm). Effort M.
3. **Unit Price Comparer.** "Which pack is cheaper?" across different sizes and units. NIST calls unit pricing ["the best tool a consumer has when shopping"](https://www.nist.gov/programs-projects/uniform-unit-pricing-tools-consumers-fight-shrinkflation), but only 11 US states make it mandatory. Effort S.
4. **Read Aloud.** Paste or open text and hear it read, with adjustable speed and word highlighting. At least [2.2 billion people have a near or distance vision impairment](https://www.who.int/news-room/fact-sheets/detail/blindness-and-visual-impairment), and `speechSynthesis` works in every major browser. Effort S.
5. **Debt Payoff Planner (snowball vs avalanche).** Extends the Finance Calculator from one loan to several debts, showing payoff date and total interest. US credit card balances reached [$1.29 trillion in Q3 2026](https://www.newyorkfed.org/newsevents/news/research/2026/20261110). Effort S–M.

## Ranked table

Scores are my judgement on a 1–5 scale, informed by the evidence in each section. **Usefulness** combines how many people have the problem and how much it costs them. **Ease** reflects how well a client-only build fits, including browser-support limits. Ties are broken by strength of evidence.

| Rank | Idea | New or extension | Usefulness | Ease | Score | Effort | Tier |
|---|---|---|---|---|---|---|---|
| 1 | Scam Link & Message Checker | New (reuses URL parsing ideas from `urlTools`) | 5 | 4 | 20 | S | Quick win |
| 2 | Due-Date Tracker (bills, subscriptions, renewals) | New, or a "Recurring" tab in Expense Manager | 5 | 4 | 20 | M | Medium |
| 3 | Unit Price Comparer | New (reuses `unitConverter` tables) | 4 | 5 | 20 | S | Quick win |
| 4 | Read Aloud | New | 4 | 5 | 20 | S | Quick win |
| 5 | Debt Payoff Planner | Extension of Finance Calculator | 4 | 4 | 16 | S–M | Quick win |
| 6 | Medication & Dose Log | New | 5 | 3 | 15 | M | Medium |
| 7 | Emergency Info & Family Plan Card | New (reuses QR generator) | 3 | 5 | 15 | S | Quick win |
| 8 | Recipe Scaler & Cooking Mode | New (reuses unit conversion) | 3 | 5 | 15 | S | Quick win |
| 9 | Home Energy Cost Calculator | New | 3 | 5 | 15 | S | Quick win |
| 10 | Pantry & Use-By Tracker with Shopping List | New | 4 | 3 | 12 | M | Medium |
| 11 | Home Inventory for Insurance | New | 3 | 3 | 9 | M | Medium |
| 12 | Visual Day Planner | Extension of Stopwatch & Timer | 3 | 3 | 9 | M | Medium |
| 13 | Live Captions & Dictation Pad | New | 4 | 2 | 8 | L | Stretch |

## Cross-cutting constraints (they apply to several ideas)

These four limits shaped the ranking more than anything else.

1. **Reminders cannot fire when the app is closed.** A `new Notification()` notification's ["lifetime is tied to the lifetime of the page"](https://developer.mozilla.org/en-US/docs/Web/API/Notifications_API). On mobile, the constructor "will throw a TypeError on most mobile browsers", so a service worker is required. On iOS, `Notification` is undefined unless the site is saved to the Home Screen as a web app (BCD, `api.Notification`, Safari iOS 16.4 note). Chrome's Notification Triggers API for scheduled local notifications ["has ended"](https://developer.chrome.com/docs/web-platform/notification-triggers). Push requires a push server, which this app does not have. **Workaround used throughout:** export reminders as an iCalendar `.ics` file ([RFC 5545](https://datatracker.ietf.org/doc/html/rfc5545)), with `VALARM` alarms. The user's own calendar app then does the reminding. While the app is open, in-page notifications can be added on top.
2. **Local data can be evicted.** In Safari, Intelligent Tracking Prevention deletes a site's script-writable storage (localStorage, IndexedDB and more) after seven days of Safari use without the user interacting with the site. Home Screen web apps are exempt ([WebKit](https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/)). Every tool that keeps records should call [`navigator.storage.persist()`](https://developer.mozilla.org/en-US/docs/Web/API/StorageManager/persist) (Chrome 55+, Firefox 57+, Safari 15.2+) and offer JSON export/import, as Expense Manager already does with its recovery copy.
3. **Storage choice.** [`localStorage`](https://developer.mozilla.org/en-US/docs/Web/API/Window/localStorage) is fine for small text records. Anything with photos (home inventory, pantry) should use [IndexedDB](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API).
4. **Electron 29 lags.** See "Two runtimes" above. Feature-detect everything and degrade gracefully.

---

## Detailed ideas

### 1. Scam Link & Message Checker (Quick win, S)

**Problem and evidence**
- Consumers reported **$15.9 billion** in fraud losses to the FTC in 2025, across 3 million fraud reports. Imposter scams were the most reported type, with over 1 million reports ([FTC, 2026-03-25](https://www.ftc.gov/news-events/news/press-releases/2026/03/ftc-testifies-joint-economic-committee-agencys-efforts-combat-fraud)).
- **73%** of US adults have experienced an online scam or attack and **21%** have lost money to one. **68%** get scam calls, **63%** scam emails and **61%** scam texts at least weekly ([Pew Research Center, 2025-07-31](https://www.pewresearch.org/internet/2025/07/31/online-scams-and-attacks-in-america-today/)).
- The FTC advises asking whether you have an account with the company, and warns that opening a link in an unexpected message can expose you even if you enter nothing. It also tells people to reach the company through a link or number they already trust ([FTC Consumer Advice](https://consumer.ftc.gov/articles/how-recognize-avoid-phishing-scams)).

**Who benefits:** Everyone with a phone, especially older relatives. The FTC reports losses for people 60+ rose from about $600 million in 2020 to about $3 billion in 2025 ([FTC, 2026-10](https://www.ftc.gov/news-events/news/press-releases/2026/10/ftc-issues-annual-report-congress-agencys-actions-protect-older-adults)).

**MVP**
- One box to paste a URL or the whole message. Extract every link without ever navigating to or fetching it.
- For each link, show in large type the **registrable domain** (for example `paypa1-secure.top`, not the subdomain decoration), the scheme, and whether it is an IP address.
- Flag look-alike characters: show the punycode (`xn--`) form when the hostname contains non-ASCII characters.
- Flag `@` in the authority, URL shorteners, unusual TLDs, very long subdomain chains, and a brand name appearing outside the registrable domain.
- Offer a "what to do instead" panel built from the FTC guidance: open the official app or type the known address yourself, and report the message.
- For pasted message text, offline heuristics for urgency or payment phrases (toll, parcel, account suspended, gift card) with a plain-language explanation.

**Why it is easy (client-only)**
- The [`URL`](https://developer.mozilla.org/en-US/docs/Web/API/URL) API parses links, and per the WHATWG URL Standard it converts internationalized hostnames to their ASCII (punycode) form ([domain to ASCII](https://url.spec.whatwg.org/#concept-domain-to-ascii)). That exposes homograph tricks with no library.
- Bundle a snapshot of the [Public Suffix List](https://publicsuffix.org/) to compute the registrable domain.
- Nothing is sent anywhere, which fits the app's offline promise.

**Caveats**
- The tool must **never say a link is "safe"**. With no reputation lookup it can only show red flags, so wording matters ("No common warning signs found — still check with the sender another way").
- The bundled PSL goes stale. Ship it with a "data as of" date.
- Online reputation lookups are out of scope (see "Considered and rejected").

### 2. Due-Date Tracker: bills, subscriptions and renewals (Medium, M)

**Problem and evidence**
- **16%** of US adults did not pay all their bills in the prior month (2025). **63%** could cover a $400 emergency expense with cash or its equivalent, unchanged for three years ([Federal Reserve SHED 2025, published 2026-05](https://www.federalreserve.gov/publications/2026-economic-well-being-of-us-households-in-2025-executive-summary.htm)).
- The CFPB said credit card late fees cost families more than $14 billion a year (2022 data) ([CFPB, 2024-03-05](https://www.consumerfinance.gov/archive/newsroom/cfpb-bans-excessive-credit-card-late-fees-lowers-typical-fee-from-32-to-8/)). That page is archived and I did not verify the rule's current legal status.
- The FTC received nearly **70** consumer complaints a day about recurring subscriptions in 2024, up from 42 in 2021 ([FTC, 2024-10](https://www.ftc.gov/news-events/news/press-releases/2024/10/federal-trade-commission-announces-final-click-cancel-rule-making-it-easier-consumers-end-recurring)). The Eighth Circuit vacated that "click-to-cancel" rule on 2025-07-08 on procedural grounds (secondary source: [Fenwick](https://www.fenwick.com/insights/publications/eighth-circuit-vacates-ftcs-click-to-cancel-rule); I did not read the court opinion). Remembering to cancel stays the consumer's job.
- Documents expire too. The US State Department warns that some countries require a passport to be valid for at least six months beyond the travel dates, and that airlines may refuse boarding otherwise ([travel.state.gov checklist](https://travel.state.gov/en/international-travel/planning/checklist.html), [after you get your passport](https://travel.state.gov/en/passports/after-you-apply/after-getting-passport.html)).

**Who benefits:** Households juggling bills, free trials, insurance, car registration, and passport or ID renewals.

**MVP**
- List items with name, amount and currency, due date, and a rule: one-off, monthly, yearly, every N days, or "expires on".
- Per item: lead time ("warn me 14 days before"), category, and "cancel by" for free trials.
- Views: upcoming 30/60/90 days, a monthly total of recurring costs ("subscriptions cost you X a year"), and an overdue list.
- Mark paid or renewed, which rolls the next date forward.
- **Export to calendar:** one `.ics` with recurring `VEVENT`s and `VALARM`s, for Google, Apple or Outlook calendars.
- Optional: "Add to Expense Manager" when marked paid.

**Why it is easy**
- Pure date math. `date-fns` is already a dependency.
- Store in `localStorage`. Generate the `.ics` text ([RFC 5545](https://datatracker.ietf.org/doc/html/rfc5545)) and download it with a Blob and [`URL.createObjectURL`](https://developer.mozilla.org/en-US/docs/Web/API/URL/createObjectURL_static).
- In-page [Notifications](https://developer.mozilla.org/en-US/docs/Web/API/Notifications_API) for items due today, only while open.

**Placement:** This could be a "Recurring" tab inside Expense Manager, which lacks recurring entries. A standalone tool is cleaner because renewals (passport, ID) are not expenses.

**Caveats**
- Explain plainly that the browser cannot remind you when the app is closed, so the calendar export is the reliable route.
- Storage eviction (see cross-cutting constraints).
- Records reveal financial habits. Keep them local, no telemetry.

### 3. Unit Price Comparer (Quick win, S)

**Problem and evidence**
- NIST: "Unit pricing is the best tool a consumer has when shopping". The regulation applies only when stores choose to show unit prices, and only eleven US states have mandatory provisions ([NIST, updated 2025-09-15](https://www.nist.gov/programs-projects/uniform-unit-pricing-tools-consumers-fight-shrinkflation)).
- The same NIST page reports a BLS estimate that about 30% of consumer goods were downsized over about four years (shrinkflation). I did not trace this to the BLS source; **unverified at the primary source**.
- Food is a large, regular cost: US households spent an average of $6,224 on food at home in 2024 ([BLS Consumer Expenditures 2024](https://www.bls.gov/news.release/archives/cesan_12192025.htm)). Over 9 in 10 US adults call price increases a concern ([Fed SHED 2025](https://www.federalreserve.gov/publications/2026-economic-well-being-of-us-households-in-2025-executive-summary.htm)). In Great Britain, 90% of adults name the cost of living as an important issue ([ONS, 2026-11-20](https://www.ons.gov.uk/peoplepopulationandcommunity/wellbeing/bulletins/publicopinionsandsocialtrendsgreatbritain/october2026)).

**Who benefits:** Anyone grocery shopping, especially comparing multipacks, "family size" packs and different units (g vs kg vs oz, ml vs L, "per sheet").

**MVP**
- Rows of {price, quantity, unit, pack count}. Normalize to a common unit (per 100 g, per kg, per L, per item) and highlight the cheapest. Show "X% cheaper".
- Handles "3 for 10", "buy one get one", and percentage-off promos.
- Large tap targets for phone use in a store.

**Why it is easy:** Arithmetic plus the existing `unitConverter` tables. [`Intl.NumberFormat`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/NumberFormat) for currency. No storage needed beyond the last comparison.

**Caveats:** None of substance. Rounding should follow the shown precision.

### 4. Read Aloud (Quick win, S)

**Problem and evidence**
- WHO estimates at least **2.2 billion** people have a near or distance vision impairment ([WHO fact sheet](https://www.who.int/news-room/fact-sheets/detail/blindness-and-visual-impairment)), including about 826 million with unaddressed presbyopia (near vision) ([WHO World report on vision](https://www.who.int/docs/default-source/documents/publications/world-vision-report-accessible.pdf)).
- Signal from app stores: Apple gave Be My Eyes, an app helping people who are blind or have low vision, a 2025 Cultural Impact award ([Apple Newsroom, 2025-12-04](https://www.apple.com/newsroom/2025/12/apple-unveils-the-winners-of-the-2025-app-store-awards/)). This shows demand for assistive tools, not need for this exact feature.

**Who benefits:** People with low vision, dyslexia or fatigue, language learners, and anyone proofreading by ear.

**MVP**
- Paste text, or open `.txt`, `.md` or a PDF (text via the already bundled `pdfjs-dist`).
- Play, pause and stop. Choose voice and language, speed and pitch. Highlight the current word.
- Large-text reading view in Atkinson Hyperlegible (already the app font, designed for legibility).

**Why it is easy**
- [`speechSynthesis`](https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesis) is supported in Chrome 33+, Edge 14+, Firefox 49+ and Safari 7+ (desktop and iOS), and therefore in Electron 29.
- Word highlighting uses the utterance `boundary` event.

**Caveats**
- Available voices vary by operating system. Some voices may be network voices. Check [`SpeechSynthesisVoice.localService`](https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesisVoice/localService) and prefer local voices, labelling remote ones, so private text is not sent off the device unnoticed.

### 5. Debt Payoff Planner (Quick win, S–M; extension of Finance Calculator)

**Problem and evidence**
- US credit card balances were **$1.29 trillion** in Q3 2026, up $22 billion in the quarter ([New York Fed, 2026-11-10](https://www.newyorkfed.org/newsevents/news/research/2026/20261110)).
- **16%** of US adults used Buy Now, Pay Later in 2025. 11% of users had a BNPL payment trigger an overdraft or non-sufficient-funds fee ([Fed SHED 2025](https://www.federalreserve.gov/publications/2026-economic-well-being-of-us-households-in-2025-executive-summary.htm)).

**Who benefits:** Anyone with more than one card, loan or BNPL plan deciding where an extra payment should go.

**MVP**
- Enter debts (balance, APR, minimum payment) and a monthly budget.
- Compare **avalanche** (highest APR first) with **snowball** (smallest balance first): debt-free date, total interest, and month-by-month schedule. Chart it with the existing Chart Maker approach.
- "What if I pay X more?" slider.

**Why it is easy:** The Finance Calculator already has an exact `amortizationSchedule` in `src/utilities/financeCalculator/utils/calculators.js`. This adds a multi-debt simulation loop as a new tab. No browser APIs beyond `localStorage`.

**Caveats:** Label it as an estimate. Promotional APRs, fees and variable rates are not modelled in the MVP.

### 6. Medication & Dose Log (Medium, M)

**Problem and evidence**
- WHO found adherence to long-term therapies for chronic diseases "averages only 50%" in developed countries ([WHO, 2003](https://www.who.int/news/item/01-07-2003-failure-to-take-prescribed-medicine-for-chronic-diseases-is-a-massive-world-wide-problem); [full report](https://iris.who.int/server/api/core/bitstreams/121c6b73-8651-442f-9560-e3b1d9c8a75c/content)). **The evidence is old (2003).** It also covers all causes of non-adherence (cost, side effects, beliefs), not just forgetting. I found no primary source quantifying how much forgetting contributes, so a reminder tool's impact is **unverified**.

**Who benefits:** People on regular medication, carers managing a parent's or child's doses, and short courses such as antibiotics.

**MVP**
- Medicines with schedule (times per day, days of week, course end date) and a daily checklist: "taken at 08:10" with one tap, plus an undo.
- "Did I already take it?" answered by the log. A history view to show a doctor. Printable weekly chart.
- `.ics` export of dose times with alarms (see cross-cutting constraint 1). In-page notification only while open.

**Why it is easy:** `localStorage`, date math and print CSS ([printing guide](https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_media_queries/Printing)).

**Caveats (important)**
- No dose calculation, interaction checking or medical advice. State clearly that it is a log, not a medical device.
- Health data is sensitive. Keep it local only. Consider an optional passphrase lock using the AES-GCM code from Text Encryption.
- Reminders are only as reliable as the user's calendar app.

### 7. Emergency Info & Family Plan Card (Quick win, S)

**Problem and evidence**
- Ready.gov (FEMA) recommends a family emergency communication plan: contacts, an out-of-town contact, meeting places and medical notes. It should be printed as a wallet card, given to each household member, and reviewed at least once a year ([Ready.gov Make a Plan](https://www.ready.gov/plan), [communication plan PDF](https://www.ready.gov/sites/default/files/2020-03/family-emergency-communication-planning-document.pdf)).
- This is official guidance, not evidence of how many people lack a plan. I did not find a primary statistic for that, so the size of the need is **unverified**.

**MVP**
- A form for people, phone numbers, allergies, conditions, blood type, medications, doctor, insurance, meeting points and out-of-area contact.
- Outputs: a printable wallet card (folded, two-sided), a fridge sheet, and a QR code of the text (vCard or plain text) using the existing `qrcode` dependency.

**Why it is easy:** Form, `localStorage`, print CSS and an existing library.

**Caveats:** A QR code is readable by anyone who scans it. Let the user choose which fields go into it. Warn against putting ID numbers on it.

### 8. Recipe Scaler & Cooking Mode (Quick win, S)

**Problem and evidence**
- On an average day 81% of people in the US do household activities. Food preparation and cleanup is done on 66% of weekdays ([BLS ATUS 2025, released 2026-06-25](https://www.bls.gov/news.release/atus.nr0.htm)), averaging 0.71 hours a day across the population ([BLS ATUS charts](https://www.bls.gov/charts/american-time-use/activity-by-hldh.htm)).
- This shows cooking is common. It does **not** show that scaling or unit conversion is a pain point; that part is unverified.

**MVP**
- Paste a recipe. Detect quantities and scale by servings ("4 → 6"), converting units (cups ↔ ml, oz ↔ g) and keeping sensible fractions.
- **Cooking mode:** big text, step-by-step, multiple named timers, and the screen kept awake.

**Why it is easy**
- Parsing plus the existing `unitConverter` tables.
- [Screen Wake Lock API](https://developer.mozilla.org/en-US/docs/Web/API/Screen_Wake_Lock_API): Chrome/Edge 84+, Firefox 126+, Safari 16.4+, Safari iOS 18.4+. Electron 29 supports it (Chromium 122).
- Timers can reuse Stopwatch logic.

**Caveats:** Ingredient density conversions (cups of flour to grams) are approximate; label them.

### 9. Home Energy Cost Calculator (Quick win, S)

**Problem and evidence**
- The US average residential electricity price was **18.17 cents/kWh** in September 2026 ([EIA Electricity Monthly Update](https://www.eia.gov/electricity/monthly/update/end-use.php)).
- 62% of adults in Great Britain were very or somewhat worried about rising living costs ([ONS, August 2026](https://www.ons.gov.uk/peoplepopulationandcommunity/wellbeing/bulletins/publicopinionsandsocialtrendsgreatbritain/august2026)).

**MVP**
- Appliance list (watts or kWh/year from the energy label) × hours per day × tariff gives cost per day, month and year. Compare two appliances or a "replace vs keep" payback.
- **Tiered tariffs** (slab rates, as used by many utilities including in the UAE). Users enter their own rates; the app ships no rate data.

**Why it is easy:** Arithmetic and `localStorage`.

**Caveats:** Nameplate watts overstate real use for cycling appliances (fridges, AC). Prefer energy-label kWh/year when available.

### 10. Pantry & Use-By Tracker with Shopping List (Medium, M)

**Problem and evidence**
- Households wasted **631 million tonnes** of food in 2022, 60% of all food waste, or **79 kg per person per year** ([UNEP Food Waste Index Report 2024, key messages](https://wedocs.unep.org/rest/api/core/bitstreams/5a45a93c-93b9-4606-a9db-ed69d7158931/content); [UNEP press release](https://www.unep.org/en/news-and-stories/press-release/world-squanders-over-1-billion-meals-day-un-report)).
- USDA and FDA say confusion over date-label terms has been estimated to account for about **20%** of food waste in the home ([USDA/FDA, 2024-12-03](https://www.fda.gov/news-events/press-announcements/usda-fda-seek-information-about-food-date-labeling-aim-provide-further-clarity-transparency-and-cost)). The release gives no study for this; treat it as an estimate.
- FSIS explains that "Best if Used By" indicates quality, not safety ([USDA FSIS Food Product Dating](https://www.fsis.usda.gov/food-safety/safe-food-handling-and-preparation/food-safety-basics/food-product-dating)).
- USDA publishes its FoodKeeper storage-time data (fridge, freezer, pantry) as a public-domain (CC0) dataset ([Data.gov: FSIS FoodKeeper Data](https://catalog.data.gov/dataset/fsis-foodkeeper-data)).

**MVP**
- Add items with location (fridge, freezer, pantry) and date. Suggest a use-by date from bundled FoodKeeper data. "Use soon" list sorted by date.
- Date-label explainer drawn from FSIS.
- Shopping list with check-off and share or copy. "Out of it" moves a pantry item to the list.

**Why it is easy**
- IndexedDB or `localStorage`. Bundle a trimmed FoodKeeper JSON.
- [Web Share](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/share) to send the list: Chrome 128+, Edge 93+, Safari 12.1+; Firefox desktop only behind a flag. Fall back to copy.

**Caveats**
- Barcode scanning is tempting but the [Barcode Detection API](https://developer.mozilla.org/en-US/docs/Web/API/Barcode_Detection_API) is experimental. In Chrome desktop it is supported only on macOS and ChromeOS, Safari has it only behind a flag, and Firefox has none (BCD). Product lookup by barcode would also need an online database. Leave it out of the MVP.
- FoodKeeper times are guidelines, not hard-and-fast rules, as USDA says in its [FoodKeeper App Store listing](https://apps.apple.com/us/app/id978186100) (seen through search results only; I did not open the page). Never present them as safety guarantees.
- Data is US-centric.

### 11. Home Inventory for Insurance (Medium, M)

**Problem and evidence**
- US insurance regulators (NAIC) advise recording each possession's brand, price, purchase date, model and serial number, with photos and receipts. They advise updating it annually and storing a copy away from home ([NAIC, filing a homeowners claim](https://content.naic.org/article/what-you-need-know-when-filing-homeowners-claim), [NAIC disaster preparedness](https://content.naic.org/article/consumer-insight-disaster-preparedness)).
- Note that the NAIC already offers its own free app. A dxjsutils version adds value mainly as offline, private and exportable. The need is guidance-based and **not quantified** by a primary statistic I could find.

**MVP**
- Rooms → items → photos (camera or file), receipt image, serial number, value, warranty end date (which can feed the Due-Date Tracker).
- Export a PDF report (`pdf-lib` is already a dependency) and a ZIP or JSON backup.

**Why it is easy**
- IndexedDB for photos.
- File input with [`capture`](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Attributes/capture) opens the camera on Chrome Android and Safari iOS. Desktop browsers ignore `capture` and show a file picker, which is fine.
- Strip GPS metadata from photos using the existing Image Metadata logic.

**Caveats:** Storage quota and eviction matter more here because of photos. Push the user to export and keep the file off-site, as NAIC advises.

### 12. Visual Day Planner (Medium, M; extension of Stopwatch & Timer)

**Problem and evidence**
- About 15.5 million US adults (6.0%) had a current ADHD diagnosis in 2023 ([CDC MMWR, 2024-10-10](https://www.cdc.gov/mmwr/volumes/73/wr/mm7340a1.htm)).
- App-store signal: Apple's 2025 iPhone App of the Year was Tiimo, a "visual planner" ([Apple Newsroom](https://www.apple.com/newsroom/2025/12/apple-unveils-the-winners-of-the-2025-app-store-awards/)). Google Play's 2025 Best App was Focus Friend, a focus-session timer ([Google, 2025-11-18](https://blog.google/products/google-play/best-apps-games-2025/)).
- Awards show what editors and users like. They do not prove that a browser version would help. **Weak evidence.**

**MVP**
- Today as a vertical timeline of blocks with emoji and colour. A "now" marker and time-remaining ring for the current block. Drag to reorder.
- One-tap start of a focus timer for a block (reuse Pomodoro). Template days.

**Why it is easy:** DOM, `localStorage` and existing timer code. In-page notifications only while open.

**Caveats:** Same reminder limits as above. Overlaps with Calendar; keep it "today only" to stay distinct.

### 13. Live Captions & Dictation Pad (Stretch, L)

**Problem and evidence**
- More than **1.5 billion** people live with hearing loss, and 430 million have disabling hearing loss ([WHO fact sheet](https://www.who.int/news-room/fact-sheets/detail/deafness-and-hearing-loss)).

**MVP:** Big-text live captions of speech in the room (a conversation at a counter, a lecture). Save the transcript. Dictate into a note.

**Why it is only a stretch**
- [`SpeechRecognition`](https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API) support is uneven: unprefixed in Chrome/Edge 139+ and Firefox 160+ (desktop), `webkit`-prefixed in Safari 14.1+ and iOS 14.5+, none on Firefox Android (BCD).
- MDN warns that in some browsers "an audio recording is sent to a server for processing", so recognition will not work offline, which raises privacy concerns ([Using the Web Speech API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API/Using_the_Web_Speech_API)).
- On-device recognition via [`processLocally`](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition/processLocally) exists only in Chrome/Edge 139+ (desktop), Opera 123+ and Firefox 160+. It needs a one-time language-pack download, and it is not on Chrome Android or Safari (BCD).
- It is unavailable in the Electron 29 desktop build, since Chromium 122 predates 139.
- A fully offline fallback would mean bundling a WebAssembly speech model (tens to hundreds of MB), which is large effort and outside "easy".

**Caveats:** Must show clearly whether audio leaves the device. Refuse to start unless `processLocally` is available, or the user opts in to server recognition.

---

## Considered and rejected

| Idea | Why it does not fit |
|---|---|
| Grocery price tracking across stores | Needs scraping or retailer APIs, which means a backend. The Unit Price Comparer covers the in-store decision offline. |
| Bank sync and automatic budget categorisation | Needs an account-aggregation provider, credentials and a server. Expense Manager already covers manual tracking. |
| Online link reputation check (e.g. Safe Browsing lookups) | Needs network access and API keys, and sends the user's URLs to a third party. The offline red-flag checker (idea 1) is the client-only version. |
| Reliable alarms and reminders with the app closed | Not possible in a plain web page without a push server; Notification Triggers ended ([Chrome](https://developer.chrome.com/docs/web-platform/notification-triggers)). Handled with `.ics` export instead. |
| Barcode-based product lookup (nutrition, price, recalls) | Needs an online product database. `BarcodeDetector` support is too patchy (see idea 10). |
| Screen-time or phone-usage tracker | Needs OS-level access that browsers do not expose. |
| Paycheck, income-tax or benefits calculators | Rules are country-specific, change every year and carry accuracy risk. That is a high maintenance burden for a toolbox with no data feed. |
| Symptom checker, dose or interaction calculator | Safety risk without clinical validation. The Medication Log stays a log. |
| Password manager or vault | High security liability for local storage. A password generator and text encryption already exist. |
| Tip calculator or bill splitter | Already covered by Expense Manager (splits) and Percentage Calculator. |
| Generic habit tracker | Weak evidence of need and many existing apps; the Visual Day Planner and Medication Log cover the strongest habit cases. |
| Document scanner (camera → cleaned-up PDF) | Feasible as an extension of Image Tools and PDF Tools, but I found no primary evidence of need. Deferred, not rejected outright. |
| Receipt OCR into Expense Manager | Possible client-side with a WebAssembly OCR engine, but it is a multi-MB download with uneven accuracy. Revisit after Due-Date Tracker. |
| Package tracking | Needs carrier APIs, so a backend. |

## Where the evidence is weak

- **Regional fit.** Almost all need evidence is US or UK. Nothing here measures UAE users.
- **Problem ≠ tool.** The statistics show that a problem is big (fraud, late bills, food waste, non-adherence). None shows that a small web utility measurably reduces it. That is the case for every idea, and is **unverified** throughout.
- **Specific weak points:**
  - The WHO adherence figure is from 2003, and the share caused by forgetting is unknown.
  - The USDA/FDA "20% of home food waste" figure has no cited study.
  - The BLS shrinkflation "30%" figure was taken via NIST, not from BLS directly.
  - The click-to-cancel vacatur comes from a law-firm summary, not the court opinion.
  - The CFPB late-fee page is archived, and the rule's current status was not checked.
  - App-store awards are an editorial signal, not a measure of need.
- **Not found:** a primary statistic on how many households lack an emergency plan or a home inventory, and on how often people struggle with recipe scaling or unit pricing in the store.

## Sources

**Official statistics and surveys**
- Federal Reserve Board, *Economic Well-Being of U.S. Households in 2025*, executive summary (May 2026): https://www.federalreserve.gov/publications/2026-economic-well-being-of-us-households-in-2025-executive-summary.htm
- Federal Reserve Bank of New York, Household Debt and Credit, Q3 2026 (2026-11-10): https://www.newyorkfed.org/newsevents/news/research/2026/20261110
- FTC, testimony on fraud (2026-03-25): https://www.ftc.gov/news-events/news/press-releases/2026/03/ftc-testifies-joint-economic-committee-agencys-efforts-combat-fraud
- FTC, annual report on protecting older adults (2026-10): https://www.ftc.gov/news-events/news/press-releases/2026/10/ftc-issues-annual-report-congress-agencys-actions-protect-older-adults
- FTC, final click-to-cancel rule announcement (2024-10): https://www.ftc.gov/news-events/news/press-releases/2024/10/federal-trade-commission-announces-final-click-cancel-rule-making-it-easier-consumers-end-recurring
- FTC Consumer Advice, How to recognize and avoid phishing scams: https://consumer.ftc.gov/articles/how-recognize-avoid-phishing-scams
- CFPB, credit card late fee rule announcement (2024-03-05, archived): https://www.consumerfinance.gov/archive/newsroom/cfpb-bans-excessive-credit-card-late-fees-lowers-typical-fee-from-32-to-8/
- Pew Research Center, *Online Scams and Attacks in America Today* (2025-07-31): https://www.pewresearch.org/internet/2025/07/31/online-scams-and-attacks-in-america-today/
- BLS, American Time Use Survey 2025 results (2026-06-25): https://www.bls.gov/news.release/atus.nr0.htm and charts: https://www.bls.gov/charts/american-time-use/activity-by-hldh.htm
- BLS, Consumer Expenditures 2024 (2025-12-19): https://www.bls.gov/news.release/archives/cesan_12192025.htm
- UK ONS, Public opinions and social trends, Great Britain (August 2026; October 2026 bulletin released 2026-11-20): https://www.ons.gov.uk/peoplepopulationandcommunity/wellbeing/bulletins/publicopinionsandsocialtrendsgreatbritain/august2026 and https://www.ons.gov.uk/peoplepopulationandcommunity/wellbeing/bulletins/publicopinionsandsocialtrendsgreatbritain/october2026
- US EIA, Electricity Monthly Update, end-use prices: https://www.eia.gov/electricity/monthly/update/end-use.php
- CDC MMWR, ADHD diagnosis in adults (2024-10-10): https://www.cdc.gov/mmwr/volumes/73/wr/mm7340a1.htm
- UNEP, Food Waste Index Report 2024 key messages: https://wedocs.unep.org/rest/api/core/bitstreams/5a45a93c-93b9-4606-a9db-ed69d7158931/content and press release: https://www.unep.org/en/news-and-stories/press-release/world-squanders-over-1-billion-meals-day-un-report

**Official health, safety and consumer guidance**
- WHO, Vision impairment and blindness fact sheet: https://www.who.int/news-room/fact-sheets/detail/blindness-and-visual-impairment
- WHO, World report on vision: https://www.who.int/docs/default-source/documents/publications/world-vision-report-accessible.pdf
- WHO, Deafness and hearing loss fact sheet: https://www.who.int/news-room/fact-sheets/detail/deafness-and-hearing-loss
- WHO, adherence to long-term therapies (2003 news release): https://www.who.int/news/item/01-07-2003-failure-to-take-prescribed-medicine-for-chronic-diseases-is-a-massive-world-wide-problem and report: https://iris.who.int/server/api/core/bitstreams/121c6b73-8651-442f-9560-e3b1d9c8a75c/content
- NIST, Uniform Unit Pricing: Tools for Consumers to Fight Shrinkflation: https://www.nist.gov/programs-projects/uniform-unit-pricing-tools-consumers-fight-shrinkflation
- USDA FSIS, Food Product Dating: https://www.fsis.usda.gov/food-safety/safe-food-handling-and-preparation/food-safety-basics/food-product-dating
- USDA/FDA, request for information on food date labeling (2024-12-03): https://www.fda.gov/news-events/press-announcements/usda-fda-seek-information-about-food-date-labeling-aim-provide-further-clarity-transparency-and-cost
- Data.gov, FSIS FoodKeeper Data: https://catalog.data.gov/dataset/fsis-foodkeeper-data
- Ready.gov, Make a Plan: https://www.ready.gov/plan and family communication plan: https://www.ready.gov/sites/default/files/2020-03/family-emergency-communication-planning-document.pdf
- NAIC, What you need to know when filing a homeowners claim: https://content.naic.org/article/what-you-need-know-when-filing-homeowners-claim and Disaster preparedness: https://content.naic.org/article/consumer-insight-disaster-preparedness
- US State Department, International travel checklist: https://travel.state.gov/en/international-travel/planning/checklist.html and After you get your passport: https://travel.state.gov/en/passports/after-you-apply/after-getting-passport.html

**App platforms (first-party)**
- Apple Newsroom, 2025 App Store Award winners (2025-12-04): https://www.apple.com/newsroom/2025/12/apple-unveils-the-winners-of-the-2025-app-store-awards/
- Google, Google Play's best of 2025 (2025-11-18): https://blog.google/products/google-play/best-apps-games-2025/

**Browser APIs, specs and platform docs**
- MDN browser-compat-data v8.1.11 (2026-11-26): https://github.com/mdn/browser-compat-data
- MDN: Notifications API https://developer.mozilla.org/en-US/docs/Web/API/Notifications_API · localStorage https://developer.mozilla.org/en-US/docs/Web/API/Window/localStorage · IndexedDB https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API · StorageManager.persist https://developer.mozilla.org/en-US/docs/Web/API/StorageManager/persist · URL https://developer.mozilla.org/en-US/docs/Web/API/URL · URL.createObjectURL https://developer.mozilla.org/en-US/docs/Web/API/URL/createObjectURL_static · SpeechSynthesis https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesis · SpeechSynthesisVoice.localService https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesisVoice/localService · Web Speech API https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API · Using the Web Speech API https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API/Using_the_Web_Speech_API · SpeechRecognition.processLocally https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition/processLocally · Screen Wake Lock API https://developer.mozilla.org/en-US/docs/Web/API/Screen_Wake_Lock_API · Barcode Detection API https://developer.mozilla.org/en-US/docs/Web/API/Barcode_Detection_API · Navigator.share https://developer.mozilla.org/en-US/docs/Web/API/Navigator/share · HTML capture attribute https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Attributes/capture · Printing https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_media_queries/Printing · Intl.NumberFormat https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/NumberFormat
- WHATWG URL Standard, domain to ASCII: https://url.spec.whatwg.org/#concept-domain-to-ascii
- Public Suffix List: https://publicsuffix.org/
- IETF RFC 5545 (iCalendar): https://datatracker.ietf.org/doc/html/rfc5545
- Chrome for Developers, Notification Triggers API (ended): https://developer.chrome.com/docs/web-platform/notification-triggers
- WebKit, Full Third-Party Cookie Blocking and More (7-day storage cap): https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/
- Electron 29.0.0 release (Chromium 122): https://www.electronjs.org/blog/electron-29-0 and schedule: https://releases.electronjs.org/schedule

**Secondary (used only where no primary was read)**
- Fenwick, Eighth Circuit vacates FTC's click-to-cancel rule: https://www.fenwick.com/insights/publications/eighth-circuit-vacates-ftcs-click-to-cancel-rule
