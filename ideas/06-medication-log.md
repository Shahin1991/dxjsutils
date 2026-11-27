# Medication & Dose Log

**Status:** Idea · **Effort:** M · **Score:** 15 (usefulness 5 × ease 3) · **Type:** New utility

## Problem and evidence

- WHO found that adherence to long-term treatment for chronic disease "averages only 50%" in developed countries ([WHO, 2003](https://www.who.int/news/item/01-07-2003-failure-to-take-prescribed-medicine-for-chronic-diseases-is-a-massive-world-wide-problem)).
- **Weak evidence:** the figure is from 2003 and covers every cause (cost, side effects, beliefs), not only forgetting. No source was found for how much forgetting contributes, so how much a reminder tool would help is unknown.

## Who it helps

People on regular medication, carers managing a parent's or child's doses, and short courses such as antibiotics.

## First version

- Medicines with a schedule (times per day, days of the week, course end date) and a daily checklist: one tap records "taken at 08:10", with undo.
- Answers "did I already take it?" from the log. A history view to show a doctor, and a printable weekly chart.
- Calendar (`.ics`) export of dose times with alarms, using the same code as the [Due-Date Tracker](02-due-date-tracker.md). In-app notifications only while the app is open.

## How it would be built

`localStorage`, date maths and print CSS. Shares the schedule and `.ics` code with the Due-Date Tracker, so build that first.

## Caveats (important)

- No dose calculation, interaction checks or medical advice. Say clearly that it is a log, not a medical device.
- Health data is sensitive: keep it on the device. Consider an optional passphrase lock reusing the AES-GCM code from Text Encryption.
- Reminders are only as reliable as the user's calendar app.
