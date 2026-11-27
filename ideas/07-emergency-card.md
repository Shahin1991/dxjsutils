# Emergency Info & Family Plan Card

**Status:** Idea · **Effort:** S · **Score:** 15 (usefulness 3 × ease 5) · **Type:** New utility

## Problem and evidence

- Ready.gov (FEMA) recommends a family emergency plan with contacts, an out-of-town contact, meeting places and medical notes, printed as a wallet card for each household member and reviewed at least once a year ([Ready.gov Make a Plan](https://www.ready.gov/plan), [planning document](https://www.ready.gov/sites/default/files/2020-03/family-emergency-communication-planning-document.pdf)).
- **Weak evidence:** this is official guidance. No figure was found for how many households lack a plan.

## Who it helps

Families, carers, people with allergies or conditions emergency staff should know about, and anyone travelling.

## First version

- A form for people, phone numbers, allergies, conditions, blood type, medicines, doctor, insurance, meeting places and an out-of-area contact.
- Outputs: a printable folding wallet card, a fridge sheet, and a QR code of the chosen fields using the existing `qrcode` library.

## How it would be built

A form, `localStorage`, print CSS and the existing QR code library.

## Caveats

Anyone can read a QR code. Let the user pick which fields go in it, and warn against including ID numbers.
