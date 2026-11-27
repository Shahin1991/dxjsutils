# Home Inventory for Insurance

**Status:** Idea · **Effort:** M · **Score:** 9 (usefulness 3 × ease 3) · **Type:** New utility

## Problem and evidence

- US insurance regulators (NAIC) advise recording each possession's brand, price, purchase date, model and serial number, with photos and receipts, updating it every year and keeping a copy away from home ([NAIC claims guide](https://content.naic.org/article/what-you-need-know-when-filing-homeowners-claim), [NAIC disaster preparedness](https://content.naic.org/article/consumer-insight-disaster-preparedness)).
- **Weak evidence:** this is guidance, and no figure was found for how many people lack an inventory. NAIC already offers a free app, so this version's value is being offline, private and exportable.

## Who it helps

Renters and homeowners who would need to prove what they owned after a fire, flood or theft.

## First version

- Rooms → items → photos (camera or file), receipt image, serial number, value and warranty end date. Warranty dates can feed the [Due-Date Tracker](02-due-date-tracker.md).
- Export a PDF report (`pdf-lib` is already installed) and a backup file.

## How it would be built

- IndexedDB for photos.
- A file input with the [`capture`](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Attributes/capture) attribute opens the camera on Android Chrome and iOS Safari. Desktop browsers show a file picker instead, which is fine.
- Remove GPS location from photos using the existing Image Metadata code.

## Caveats

Photos use a lot of storage, so the risk of the browser clearing data matters more here. Push the user to export a copy and keep it somewhere else, as NAIC advises.
