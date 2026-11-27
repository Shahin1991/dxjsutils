# Home Energy Cost Calculator

**Status:** Idea · **Effort:** S · **Score:** 15 (usefulness 3 × ease 5) · **Type:** New utility

## Problem and evidence

- The average US home electricity price was 18.17 cents/kWh in September 2026 ([EIA](https://www.eia.gov/electricity/monthly/update/end-use.php)).
- 62% of adults in Great Britain were worried about rising living costs ([ONS, August 2026](https://www.ons.gov.uk/peoplepopulationandcommunity/wellbeing/bulletins/publicopinionsandsocialtrendsgreatbritain/august2026)).

## Who it helps

Households working out what an air conditioner, heater or old fridge really costs, or whether replacing it pays off.

## First version

- A list of appliances (watts, or kWh per year from the energy label) × hours per day × tariff, giving cost per day, month and year.
- Compare two appliances, or "replace vs keep" payback time.
- **Tiered (slab) tariffs**, as many utilities use, including in the UAE. The user enters their own rates; the app ships no rate data.

## How it would be built

Arithmetic and `localStorage`.

## Caveats

The wattage on the label overstates real use for appliances that cycle on and off (fridges, AC). Prefer the energy label's kWh per year when there is one.
