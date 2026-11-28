# Handoff: Due Dates utility

**Last updated:** 2026-11-28
**Commits:** `a9324f3` (tool added), `7771f30` (calendar export fix), both on `main`
**Design and evidence:** [`ideas/02-due-date-tracker.md`](../../ideas/02-due-date-tracker.md). Research behind it: [`docs/research/useful-everyday-utilities.md`](../research/useful-everyday-utilities.md)

## What it is

A Productivity tool (id `due-dates`, "⏳ Due Dates") for bills, subscriptions, free trials and renewals. Tabs:

- **Upcoming:** items grouped into Overdue, Due soon, Next 30 days and Later. Paid, Skip, Renewed, Cancelled and Kept it move an item on, with Undo.
- **All items:** edit, archive, restore or delete.
- **Costs:** yearly and monthly totals per currency, never converted.
- **Reminders & backup:** `.ics` calendar export, optional notifications while the app is open, "pay by" shift over weekends and UAE holidays, weekend preset, default currency, and JSON backup and restore.

Data stays in `localStorage` under `dueDates`. Unreadable data is set aside under `dueDates:unreadable` and never overwritten, the same way Expense Manager does it.

## Files

| File | Role |
|---|---|
| `src/utilities/dueDates/DueDates.jsx` | Main component: state, `commit` (accepts a state or a function), Undo, notifications effect, `stale` reason, calendar export |
| `src/utilities/dueDates/ItemForm.jsx` | Add/edit form |
| `src/utilities/dueDates/ItemRow.jsx` | One item row and its buttons |
| `src/utilities/dueDates/Views.jsx` | Upcoming, All items and Costs, plus the calendar nudge banner |
| `src/utilities/dueDates/Settings.jsx` | Reminders & backup tab |
| `src/utilities/dueDates/utils/schedule.js` | Pure date logic: `occurrence`, `indexAfter`, `nextDue`, `status`, `missedCount`, `payBy`, `yearlyCost` |
| `src/utilities/dueDates/utils/items.js` | Kinds and defaults, form ↔ item, state changes, groups, costs, backup validation |
| `src/utilities/dueDates/utils/ics.js` | iCalendar export, `fingerprint`, `coveredUntil` |
| `src/utilities/dueDates/utils/store.js` | Load, save, recovery, `navigator.storage.persist()` |
| `src/config/dueDates.test.js` | 28 tests: schedule, items, `.ics`, storage and UI flows |

The tool is registered in `src/config/utilities.js`, the lazy map in `src/App.jsx` and `src/config/help.js`. Its styles are the `dd-*` block at the end of `src/styles/tools.css`, which also reuses the Expense Manager `em-*` classes.

## Code it depends on elsewhere

If you change any of these, check Due Dates too.

- **`src/utils/clipboard.js`: `downloadFile`.** Used in `DueDates.jsx` (calendar export and the recovery download) and `Settings.jsx` (backup).
- **`src/utilities/expenseManager/utils/money.js`.** `CURRENCIES`, `parseMoney`, `moneyToInput` and `formatMoney`. Amounts are whole minor units.
- **`src/utilities/workingDays/utils/workdays.js`.** `parseDate`, `toISO` and `WEEKEND_PRESETS`.
- **`src/utils/uaeHolidays.js`.** `holidayFor`.

## Decisions and why

- **Dates are local `YYYY-MM-DD` strings,** never timestamps. A due date can't move with the time zone, and strings compare with `<`.
- **Occurrences are counted from the start date,** not from the previous date. A bill on the 31st is due 31 Jan, 28 Feb, 31 Mar, using date-fns `addMonths` clamping.
- **Progress is one `paidThrough` date.** `nextDue` is the first occurrence after it, so editing the schedule never breaks progress.
- **Free trials:** the stored date is the first charge. The day to act is the day before (`actionDate`).
- **Calendar events start at the item's first date** and the fingerprint hashes item definitions only. Marking something paid therefore never makes the calendar "out of date".
- **No `BYSETPOS` in the `.ics`.** ical.js (Thunderbird's parser) ignored it and showed a bill on the 31st on the 28th–31st of every month.
  - The 31st and 29 February use `BYMONTHDAY=-1`.
  - Monthly items on the 29th or 30th are written as their next 24 dates (`expandedDates`). `lastExport.coveredUntil` makes the app ask for a re-export 30 days before those run out.
  - Checked by expanding a sample file with ical.js 2. The check script was in the session scratchpad and is not kept.
- **Alarms are at 9 am.** All-day events start at midnight, so the trigger is `PT9H` on the day and `-P(n-1)DT15H` for n days before.
- **No reminders while closed.** A web page can't notify once it's closed, so the calendar file is the reliable route. Notifications only fire while the app is open, at most once per item per day (`lastNotified`).

## Known issue to fix

Commit `1ab0c9d` ("Save files through the native Save dialog") made `downloadFile` return the `saveFile` result, which can say the user cancelled. `actions.exportCalendar` in `DueDates.jsx` doesn't check it yet. If the Save dialog is cancelled, it still records `lastExport` and says "Calendar file downloaded".

**Fix:** await the result, and only commit `lastExport` and show the notice when `result.ok`. The backup download in `Settings.jsx` may need the same check. Re-run `src/config/dueDates.test.js` afterwards; its export test stubs `URL.createObjectURL` and `HTMLAnchorElement.prototype.click`, which may need to follow the new save path.

## Still open

1. **Manual test in real calendar apps** (Google, Apple, Outlook). Check:
   - whether imported 9 am alarms survive or are replaced by default notifications;
   - whether re-importing the same UIDs duplicates events;
   - whether `BYMONTHDAY=-1` is honoured.
2. **Expense Manager hand-off.** "Also add to Expense Manager" when marking an item paid is not built. The user hasn't decided whether they want it.
3. **Welcome screen count** ("3 due soon"). Optional, not built.

## How to test

```
CI=true npx react-scripts test --watchAll=false src/config/dueDates.test.js
```
