# Unit Price Comparer

**Status:** Built 2026-12-02 · **Effort:** S · **Score:** 20 (usefulness 4 × ease 5) · **Type:** New utility

## Problem and evidence

- NIST calls unit pricing "the best tool a consumer has when shopping", but only eleven US states require stores to show it ([NIST, updated 2025-09-15](https://www.nist.gov/programs-projects/uniform-unit-pricing-tools-consumers-fight-shrinkflation)).
- The same NIST page quotes a BLS estimate that about 30% of goods were downsized ("shrinkflation") over about four years. **Not checked against the BLS source.**
- US households spent an average of $6,224 on food at home in 2024 ([BLS](https://www.bls.gov/news.release/archives/cesan_12192025.htm)). 90% of adults in Great Britain name the cost of living as an important issue ([ONS, 2026-11-20](https://www.ons.gov.uk/peoplepopulationandcommunity/wellbeing/bulletins/publicopinionsandsocialtrendsgreatbritain/october2026)).

## Who it helps

Anyone comparing multipacks, "family size" packs or products sold in different units (g vs kg, ml vs L, per sheet).

## First version

- Rows of price, quantity, unit and pack count. Convert to a common unit (per 100 g, per kg, per L, per item), highlight the cheapest and show "X% cheaper".
- Handle "3 for 10", buy-one-get-one and percentage-off deals.
- Large buttons for one-handed phone use in a shop.

## How it would be built

Arithmetic plus the existing `unitConverter` tables. `Intl.NumberFormat` for currency. Only the last comparison is saved.

## Caveats

None of substance. Round to the precision shown.
