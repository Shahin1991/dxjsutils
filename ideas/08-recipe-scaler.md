# Recipe Scaler & Cooking Mode

**Status:** Idea · **Effort:** S · **Score:** 15 (usefulness 3 × ease 5) · **Type:** New utility

## Problem and evidence

- In the US, food preparation and cleanup happens on 66% of weekdays ([BLS American Time Use Survey 2025](https://www.bls.gov/news.release/atus.nr0.htm)), averaging 0.71 hours a day across the population ([BLS charts](https://www.bls.gov/charts/american-time-use/activity-by-hldh.htm)).
- **Weak evidence:** that shows cooking is common, not that scaling recipes or converting units is a problem for people.

## Who it helps

Home cooks scaling a recipe up or down, or following one written in unfamiliar units.

## First version

- Paste a recipe. Find the quantities and scale by servings (4 → 6), converting units (cups ↔ ml, oz ↔ g) and keeping sensible fractions.
- **Cooking mode:** big text, one step at a time, several named timers, and the screen kept on.

## How it would be built

- Text parsing plus the existing `unitConverter` tables. Timers can reuse Stopwatch code.
- The [Screen Wake Lock API](https://developer.mozilla.org/en-US/docs/Web/API/Screen_Wake_Lock_API) keeps the screen on: Chrome/Edge 84+, Firefox 126+, Safari 16.4+, iOS Safari 18.4+, and the Electron 29 build.

## Caveats

Converting cups of a dry ingredient to grams depends on the ingredient, so label those conversions as approximate.
