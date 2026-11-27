# Scam Link & Message Checker

**Status:** Idea · **Effort:** S · **Score:** 20 (usefulness 5 × ease 4) · **Type:** New utility

## Problem and evidence

- Consumers reported **$15.9 billion** in fraud losses to the FTC in 2025, across 3 million fraud reports. Imposter scams were the most reported type ([FTC, 2026-03-25](https://www.ftc.gov/news-events/news/press-releases/2026/03/ftc-testifies-joint-economic-committee-agencys-efforts-combat-fraud)).
- 73% of US adults have experienced an online scam or attack and 21% have lost money to one. 61% get scam texts at least weekly ([Pew Research Center, 2025-07-31](https://www.pewresearch.org/internet/2025/07/31/online-scams-and-attacks-in-america-today/)).
- Losses reported by people aged 60+ rose from about $600 million in 2020 to about $3 billion in 2025 ([FTC, 2026-10](https://www.ftc.gov/news-events/news/press-releases/2026/10/ftc-issues-annual-report-congress-agencys-actions-protect-older-adults)).

## Who it helps

Everyone with a phone, especially older relatives who get "your parcel is held" or "your account is suspended" texts.

## First version

- One box to paste a link or a whole message. Pull out every link **without ever opening or fetching it**.
- For each link, show the real website (the registrable domain, e.g. `paypa1-secure.top`) in large type, plus whether it is an IP address.
- Flag look-alike characters by showing the `xn--` (punycode) form, plus `@` tricks, URL shorteners, unusual endings and brand names outside the real domain.
- Warning phrases in the message text: toll, parcel, account suspended, gift card, urgent payment. Each with a plain explanation.
- A "what to do instead" panel based on [FTC advice](https://consumer.ftc.gov/articles/how-recognize-avoid-phishing-scams): open the official app or type the address you know, then report the message.

## How it would be built

- The browser's `URL` API parses links and converts international hostnames to punycode, which exposes look-alike tricks with no library ([WHATWG URL Standard](https://url.spec.whatwg.org/#concept-domain-to-ascii)).
- A bundled copy of the [Public Suffix List](https://publicsuffix.org/) works out the registrable domain.
- Could reuse URL parsing from `src/utilities/urlTools`. Nothing is sent anywhere.

## Caveats

- It must **never say a link is safe**, only list warning signs. Wording: "No common warning signs found. Still check with the sender another way."
- The bundled suffix list goes out of date. Show a "data as of" date.
- Online reputation checks (e.g. Google Safe Browsing) are out of scope: they need a server and send the user's links to a third party.
