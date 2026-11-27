# Debt Payoff Planner

**Status:** Idea · **Effort:** S–M · **Score:** 16 (usefulness 4 × ease 4) · **Type:** New tab in Finance Calculator

## Problem and evidence

- US credit card balances were **$1.29 trillion** in Q3 2026, up $22 billion in the quarter ([New York Fed, 2026-11-10](https://www.newyorkfed.org/newsevents/news/research/2026/20261110)).
- 16% of US adults used Buy Now, Pay Later in 2025, and 11% of users had a BNPL payment cause an overdraft or insufficient-funds fee ([Federal Reserve SHED 2025](https://www.federalreserve.gov/publications/2026-economic-well-being-of-us-households-in-2025-executive-summary.htm)).

## Who it helps

Anyone with more than one card, loan or instalment plan deciding where extra money should go.

## First version

- Enter debts (balance, interest rate, minimum payment) and a monthly budget.
- Compare **avalanche** (highest rate first) with **snowball** (smallest balance first): debt-free date, total interest and a month-by-month schedule, with a chart.
- A "what if I pay X more?" slider.

## How it would be built

The Finance Calculator already has an exact `amortizationSchedule` in `src/utilities/financeCalculator/utils/calculators.js`. This adds a loop that simulates several debts at once, as a new tab. Only `localStorage` is needed.

## Caveats

Label results as estimates. The first version doesn't model promotional rates, fees or variable rates.
