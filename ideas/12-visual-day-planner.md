# Visual Day Planner

**Status:** Idea · **Effort:** M · **Score:** 9 (usefulness 3 × ease 3) · **Type:** Extends Stopwatch & Timer

## Problem and evidence

- About 15.5 million US adults (6.0%) had a current ADHD diagnosis in 2023 ([CDC MMWR, 2024-10-10](https://www.cdc.gov/mmwr/volumes/73/wr/mm7340a1.htm)).
- Apple's 2025 iPhone App of the Year was Tiimo, a visual planner ([Apple Newsroom](https://www.apple.com/newsroom/2025/12/apple-unveils-the-winners-of-the-2025-app-store-awards/)). Google Play's 2025 Best App was Focus Friend, a focus timer ([Google, 2025-11-18](https://blog.google/products/google-play/best-apps-games-2025/)).
- **Weak evidence:** awards show what people like, not that a browser version would help.

## Who it helps

People who find time hard to see or plan, including many with ADHD, and anyone who wants a simple picture of today.

## First version

- Today as a vertical timeline of blocks with an emoji and colour. A "now" line and a time-left ring for the current block. Drag to reorder.
- Start a focus timer for a block in one tap (reusing the Pomodoro timer). Saved template days.

## How it would be built

Plain DOM, `localStorage` and the existing Stopwatch timer code. Notifications only while the app is open.

## Caveats

Same reminder limits as other ideas. Overlaps with Calendar, so keep it to "today only".
