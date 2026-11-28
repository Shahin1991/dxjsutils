# Due-Date Tracker: bills, subscriptions and renewals

**Status:** Built (phases 1–3, 2026-11-28); real calendar apps not yet tested · **Effort:** M (about 4–5 days) · **Score:** 20 (usefulness 5 × ease 4) · **Type:** New utility

One list of everything that repeats or expires: bills, subscriptions, free trials, insurance, car registration, passport and ID renewals. It warns you ahead of each date, shows what your subscriptions cost per year, and exports everything to your own calendar so you still get reminders when dxjsutils is closed.

## Problem and evidence

- **16%** of US adults did not pay all their bills in the previous month (2025) ([Federal Reserve SHED 2025](https://www.federalreserve.gov/publications/2026-economic-well-being-of-us-households-in-2025-executive-summary.htm)).
- The CFPB said credit card late fees cost families more than $14 billion a year (2022 data) ([CFPB, 2024-03-05](https://www.consumerfinance.gov/archive/newsroom/cfpb-bans-excessive-credit-card-late-fees-lowers-typical-fee-from-32-to-8/)). The page is archived; the rule's current status was not checked.
- The FTC got nearly **70** complaints a day about recurring subscriptions in 2024, up from 42 in 2021 ([FTC, 2024-10](https://www.ftc.gov/news-events/news/press-releases/2024/10/federal-trade-commission-announces-final-click-cancel-rule-making-it-easier-consumers-end-recurring)). The FTC's "click-to-cancel" rule was struck down in July 2025 (per a [law-firm summary](https://www.fenwick.com/insights/publications/eighth-circuit-vacates-ftcs-click-to-cancel-rule), not the court opinion), so remembering to cancel stays the consumer's job.
- Some countries require a passport to be valid for six months beyond the trip, and airlines may refuse boarding otherwise ([US State Department](https://travel.state.gov/en/international-travel/planning/checklist.html)).

## Who it helps

Households juggling bills, free trials, streaming and app subscriptions, insurance, car registration, and passport, visa or Emirates ID renewals.

---

## How it works for the user

### Adding an item

A short form:

| Field | Example | Notes |
|---|---|---|
| Name | DEWA electricity | |
| Kind | Bill / Subscription / Free trial / Renewal | Sets sensible defaults below |
| Amount and currency | 450.00 AED | Optional; renewals often have none |
| First due date | 2026-12-15 | |
| Repeats | Once / every N weeks / every N months / every N years / every N days | "Every 1 month" covers most bills |
| Ends | Never, or on a date | For loans, fixed contracts |
| Warn me | 3 days before | Defaults by kind (see below) |
| Category and notes | Utilities · "Pay in the app, not by card" | |

Defaults by kind:

- **Bill:** monthly, warn 3 days before.
- **Subscription:** monthly, warn 3 days before. Counted in the yearly cost.
- **Free trial:** the date is when the first charge happens. "Cancel by" is the day before, warn 3 days before that.
- **Renewal:** yearly, no amount, warn **6 months** before for passports (the travel rule above) and 30 days for everything else.

### The Upcoming screen (the main view)

Items are grouped by urgency, most urgent first:

```
OVERDUE
  ⚠ Car insurance         AED 2,100    was due 20 Nov (7 days ago)   [Paid] [Skip]

DUE SOON
  DEWA electricity        AED 450      due Mon 30 Nov (in 3 days)    [Paid]
  Netflix free trial      cancel by Sun 29 Nov (in 2 days)           [Cancelled] [Kept it]

NEXT 30 DAYS
  Phone plan              AED 199      due 1 Dec
  Rent cheque             AED 7,500    due 1 Dec

LATER
  Passport (Sara)         expires 14 Aug 2027 — renew from 14 Feb 2027
```

- **Paid** (or **Renewed**) moves the item to its next date and records it in the item's history. There is an **Undo** right after.
- **Skip** moves on without recording a payment (e.g. a bill that was waived).
- If an item is several periods overdue, **Paid** clears one period at a time and says "2 more overdue".
- **Free trials** ask one question once the date passes: **Cancelled** (the item is archived) or **Kept it** (it becomes a monthly subscription from that date).

### The Costs screen

"Your subscriptions cost **AED 3,420 a year**", with each recurring item converted to a yearly figure and sorted largest first. Totals are shown per currency and never converted, because the Currency Converter needs the internet and only works in the desktop build.

### Weekend and holiday shift (optional setting)

"If a due date falls on a weekend or UAE public holiday, show the working day before." A bill due Saturday then shows "pay by Friday". This only changes the date shown, not the schedule. It reuses `holidayFor` from `src/utils/uaeHolidays.js` and the weekend presets from Working Days. Islamic holidays can move by a day with moon sighting, so say so next to the setting.

---

## How reminders work

A web page can't remind you once it's closed (see [ideas/README.md](README.md), limit 1). So there are two layers, and the app is honest about which is which.

### 1. Your calendar does the reliable reminding

**Export to calendar** downloads one `dxjsutils-due-dates.ics` file. You import it once into Google Calendar, Apple Calendar or Outlook, and the calendar app warns you, even on your phone.

What goes in the file ([RFC 5545](https://datatracker.ietf.org/doc/html/rfc5545)):

```
BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//dxjsutils//Due Dates//EN
BEGIN:VEVENT
UID:dd-7f3a…@dxjsutils
DTSTAMP:20261127T090000Z
DTSTART;VALUE=DATE:20261215
DTEND;VALUE=DATE:20261216
SUMMARY:Pay DEWA electricity (AED 450.00)
RRULE:FREQ=MONTHLY;INTERVAL=1
BEGIN:VALARM
ACTION:DISPLAY
DESCRIPTION:DEWA electricity is due in 3 days
TRIGGER:-P2DT15H
END:VALARM
END:VEVENT
END:VCALENDAR
```

- **All-day events** (`VALUE=DATE`), so time zones never shift a due date.
- **Repeats** become an `RRULE`, so one import covers every future month.
- **Alarm at 9 am**, N days before: an all-day event starts at midnight, so "3 days before at 09:00" is a trigger of `-P2DT15H` (2 days 15 hours before).
- **A stable `UID`** per item, so a re-import can update events instead of adding copies.
- **Month-end dates.** RFC 5545 says impossible dates such as 31 February are skipped, so `BYMONTHDAY=31` would silently miss short months. The app puts a 31st on the last day of shorter months, and 29 February on 28 February, so those use `BYMONTHDAY=-1` ("last day of the month").
- **The 29th and 30th** have no simple rule. The textbook one, `BYSETPOS`, was tried first: [ical.js](https://github.com/kewisch/ical.js) (the parser behind Thunderbird) ignored it and put a bill on the 28th, 29th, 30th and 31st of every month. So these items are written as **separate events for the next 24 dates**, and the app asks for a fresh export 30 days before they run out.
- Text escaping, 75-octet line folding and CRLF line endings, as the RFC requires.

The calendar file is a snapshot. When you add or change items after exporting, the app shows "Your calendar is out of date. Export again."

**Checked:** a sample file parsed with ical.js 2 expands every rule to the same dates the app shows (31st, every 2 months on the 31st, 30th with an end date, 29 February yearly, every 2 weeks), with no line over 75 octets and no bare line feeds.

**Still to test in the real apps** (not yet verified):
- whether Google Calendar, Apple Calendar and Outlook keep the imported alarms or replace them with the user's default notifications;
- whether re-importing the same `UID`s updates events or duplicates them in each app;
- whether each app handles `BYMONTHDAY=-1`.

### 2. In-app reminders while dxjsutils is open

- A count on the Upcoming tab ("3 due soon").
- Optional browser notifications, turned on with a button ("Notify me while dxjsutils is open"), never asked for on load. They fire at most once per item per day, when the app opens and then hourly, like the existing Stopwatch notification in `src/utilities/stopwatch/Stopwatch.jsx`.

---

## How it's built

### Files

```
src/utilities/dueDates/
  DueDates.jsx        tabs: Upcoming · All items · Costs · Reminders & backup
  ItemForm.jsx
  ItemRow.jsx         one item with its Paid / Skip / Renewed / Edit buttons
  Views.jsx           Upcoming, All items and Costs
  Settings.jsx        calendar export, notifications, dates, backup
  utils/schedule.js   pure date logic (no React, no storage)
  utils/items.js      form checks, state changes, groups, costs, backup validation
  utils/ics.js        builds the .ics text
  utils/store.js      load / save / recovery
src/config/dueDates.test.js
```

Register it in `src/config/utilities.js` (id `due-dates`, category Productivity), the lazy routing map in `src/App.jsx` and `src/config/help.js`, the same way as Expense Manager.

### Saved data

One JSON object in `localStorage` under `dueDates`:

```js
{
  version: 1,
  settings: { currency: 'AED', shift: false, weekend: [6, 0], notify: false },
  items: [{
    id: 'dd-7f3a…',
    name: 'DEWA electricity',
    kind: 'bill',                 // bill | subscription | trial | renewal
    amount: 45000,                // minor units (fils), or null
    currency: 'AED',
    schedule: { every: 1, unit: 'month', start: '2026-12-15', end: null }, // unit: day | week | month | year | once
    leadDays: 3,
    paidThrough: null,            // last occurrence marked paid/skipped
    history: [{ due: '2026-11-15', on: '2026-11-14', how: 'paid', amount: 45000 }], // how: paid | skipped | renewed | cancelled | kept
    category: 'Utilities',
    notes: '',
    archived: false,
    lastNotified: null,
  }],
  lastExport: { at: '2026-11-27T09:00:00Z', fingerprint: '…', coveredUntil: '2028-10-30' }, // coveredUntil: last expanded date, or null
}
```

- **Dates are `YYYY-MM-DD` strings in local time**, never timestamps, so a due date can't move by a day across time zones. Reuse `parseDate` and `toISO` from `src/utilities/workingDays/utils/workdays.js`.
- **Money** uses whole minor units, reusing `parseMoney`, `minorDigits` and `CURRENCIES` from `src/utilities/expenseManager/utils/money.js` (worth moving to `src/utils/` once two tools use it).
- **Storage safety** copies Expense Manager's `store.js`: unreadable data is set aside under `dueDates:unreadable`, never overwritten, and the user is shown how to download it. Call `navigator.storage.persist()` when the first item is added. The Backup tab downloads and restores a JSON file using the existing `downloadFile`.

### The date logic (`schedule.js`)

All pure functions, so they're easy to test:

- **`occurrence(schedule, k)`**: the k-th due date, always calculated **from the start date** (`addMonths(start, k × every)` with date-fns, which is already installed). Calculating from the start rather than the previous date avoids drift: a bill on the 31st is due 31 Jan, 28 Feb, **31 Mar**, not 28 Mar onwards. 29 February yearly items fall on 28 February in other years.
- **`nextDue(item)`**: the first occurrence after `paidThrough` (or the start date if nothing is paid). `null` once past the end date or for a paid one-off.
- **`status(item, today)`**: `overdue` if next due is before today; `dueSoon` if today is within `leadDays`; `upcoming` otherwise; `finished` when there is no next date.
- **`payBy(date, settings)`**: steps back over weekends and holidays when the shift setting is on.
- **`yearlyCost(item)`**: per month × 12, per year × 1, per week × 365.25 / 7, per N days × 365.25 / N, each divided by `every`.

`markDone` sets `paidThrough` to the current next-due date and adds a history entry. Undo restores the whole previous state.

The calendar fingerprint hashes each item's definition (name, kind, amount, schedule, warning, notes), not its progress, so marking something paid never makes the calendar out of date.

### Tests (`src/config/dueDates.test.js`)

- 31st-of-month and 29 February schedules, including leap years.
- Next due after several missed periods; end dates; one-off items.
- Status at exactly `leadDays` before, on the due date and the day after.
- Holiday shift over a weekend followed by a holiday.
- `.ics` output: escaping of `,` `;` `\` and new lines, folding of long lines, CRLF endings, `BYMONTHDAY=-1` for the 31st and 29 February, separate events for the 29th and 30th.
- Yearly cost totals per currency.
- Store: unreadable data is set aside, not lost.

---

## Build order

| Phase | What | Effort | Status |
|---|---|---|---|
| 1 | `schedule.js` with tests, store, item form, Upcoming and All items views, Paid / Skip / Undo | ~2 days | Done |
| 2 | Calendar export, then manual tests in Google, Apple and Outlook calendars | ~1 day | Export done; manual tests left |
| 3 | Costs screen, free-trial flow, holiday shift, notifications while open | ~1 day | Done |
| 4 (optional) | "Also add to Expense Manager" when marking paid; "3 due soon" on the Welcome screen | ~1 day | Not started |

Phase 1 alone is already useful. Phase 2 is what makes it reliable.

## Caveats

- Say plainly in the app that it can't remind you when closed, and point to the calendar export.
- Safari can wipe saved data after seven days without a visit; nudge users to keep a backup.
- The list reveals someone's financial habits and documents. It stays on the device, with no tracking.

## Decisions to make

1. **Standalone tool or a tab in Expense Manager?** Recommended: standalone. Passport and ID renewals aren't expenses, and Expense Manager is already large. Phase 4 links the two.
2. **Expense Manager hand-off:** worth doing, or keep the tools separate?
