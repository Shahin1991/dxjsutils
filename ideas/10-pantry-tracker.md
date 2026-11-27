# Pantry & Use-By Tracker with Shopping List

**Status:** Idea · **Effort:** M · **Score:** 12 (usefulness 4 × ease 3) · **Type:** New utility

## Problem and evidence

- Households wasted **631 million tonnes** of food in 2022, 60% of all food waste, or 79 kg per person per year ([UNEP Food Waste Index 2024](https://www.unep.org/en/news-and-stories/press-release/world-squanders-over-1-billion-meals-day-un-report)).
- USDA and FDA say confusion over date labels has been estimated to cause about 20% of food waste at home ([USDA/FDA, 2024-12-03](https://www.fda.gov/news-events/press-announcements/usda-fda-seek-information-about-food-date-labeling-aim-provide-further-clarity-transparency-and-cost)). **The release cites no study.**
- "Best if Used By" is about quality, not safety ([USDA FSIS](https://www.fsis.usda.gov/food-safety/safe-food-handling-and-preparation/food-safety-basics/food-product-dating)).
- USDA publishes its FoodKeeper storage times as a free, public-domain dataset ([Data.gov](https://catalog.data.gov/dataset/fsis-foodkeeper-data)).

## Who it helps

Households that throw food away because they forgot it or misread the date.

## First version

- Add items with a location (fridge, freezer, pantry) and date. Suggest a use-by date from bundled FoodKeeper data. A "use soon" list sorted by date.
- A short explainer of date labels, based on FSIS.
- A shopping list with check-off and share or copy. Marking an item "used up" adds it to the list.

## How it would be built

- IndexedDB or `localStorage`, plus a trimmed FoodKeeper JSON file.
- [Web Share](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/share) to send the list (Chrome 128+, Edge 93+, Safari 12.1+; not Firefox desktop without a flag, and not the Electron 29 build). Fall back to copy.

## Caveats

- Barcode scanning is out: the Barcode Detection API is patchy (Chrome desktop only on macOS and ChromeOS, Safari behind a flag, Firefox none), and looking up products needs an online database.
- FoodKeeper times are guidelines, not safety guarantees. Say so.
- The data is US-focused.
