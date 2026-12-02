# Ideas

Candidate utilities for everyday (non-developer) users. Each one runs entirely in the browser with no backend, like the rest of dxjsutils (`requirements.md` §2).

The ideas come from the research in [`docs/research/useful-everyday-utilities.md`](../docs/research/useful-everyday-utilities.md) (2026-11-27). That file has the full evidence, browser-support detail and source list. Each idea file below keeps the key evidence and links back to it.

## Ranked list

Usefulness and ease are scored 1–5. Score = usefulness × ease. Effort: S ≈ a day or less, M ≈ a few days, L ≈ a week or more.

| # | Idea | New or extension | Usefulness | Ease | Score | Effort | Status |
|---|---|---|---|---|---|---|---|
| 1 | [Scam Link & Message Checker](01-scam-link-checker.md) | New | 5 | 4 | 20 | S | **Built** |
| 2 | [Due-Date Tracker](02-due-date-tracker.md) | New | 5 | 4 | 20 | M | **Built** |
| 3 | [Unit Price Comparer](03-unit-price-comparer.md) | New | 4 | 5 | 20 | S | **Built** |
| 4 | [Read Aloud](04-read-aloud.md) | New | 4 | 5 | 20 | S | Idea |
| 5 | [Debt Payoff Planner](05-debt-payoff-planner.md) | Extends Finance Calculator | 4 | 4 | 16 | S–M | Idea |
| 6 | [Medication & Dose Log](06-medication-log.md) | New | 5 | 3 | 15 | M | Idea |
| 7 | [Emergency Info & Family Plan Card](07-emergency-card.md) | New | 3 | 5 | 15 | S | Idea |
| 8 | [Recipe Scaler & Cooking Mode](08-recipe-scaler.md) | New | 3 | 5 | 15 | S | Idea |
| 9 | [Home Energy Cost Calculator](09-energy-cost-calculator.md) | New | 3 | 5 | 15 | S | Idea |
| 10 | [Pantry & Use-By Tracker](10-pantry-tracker.md) | New | 4 | 3 | 12 | M | Idea |
| 11 | [Home Inventory for Insurance](11-home-inventory.md) | New | 3 | 3 | 9 | M | Idea |
| 12 | [Visual Day Planner](12-visual-day-planner.md) | Extends Stopwatch & Timer | 3 | 3 | 9 | M | Idea |
| 13 | [Live Captions & Dictation Pad](13-live-captions.md) | New | 4 | 2 | 8 | L | Stretch |

## Limits that apply to most ideas

1. **No reminders while the app is closed.** A web page can only show a notification while it is open, and scheduled local notifications were dropped by Chrome. Push needs a server, which this app doesn't have. Ideas that need reminders export an iCalendar (`.ics`) file instead, so the user's own calendar does the reminding.
2. **Saved data can be wiped.** Safari deletes a site's storage after seven days of Safari use without a visit. Every idea that keeps records should call `navigator.storage.persist()` and offer a JSON backup, as Expense Manager does.
3. **Photos go in IndexedDB**, not `localStorage`.
4. **The desktop build is Electron 29 (Chromium 122).** Browser features newer than Chrome 122 won't work there. Check for every feature before using it.

## Rejected

See the "Considered and rejected" table in the research file. In short: anything that needs a server, account sync, OS access, medical judgement or yearly-changing tax rules.

## Adding an idea

Copy the layout of an existing file: problem and evidence (with sources), who it helps, first version, how it would be built, effort, caveats. Add a row to the table above.
