# Backlog: interactive "How it works" for each tool

Status: **in progress** (started 2026-12-23).

**Done (15 tools):** Base64, Card / IBAN, CIDR, Number System, JWT Decoder, Cron, Hash, HMAC, UAE Gratuity, Finance (loan only), METAR / TAF, Boarding Pass, Text Encryption, File Encryption, Expense Manager (statement import).

**Left:** Regex Tester, JWT Encoder, Hijri dates and prayer times, the other Finance calculators.

**To add one:** write a pure function in the tool's `utils/walkthrough.js` that returns steps, render `<Walkthrough build={...} />` (`src/components/Walkthrough.jsx`), and add the id to `src/config/walkthroughs.js`. `src/config/walkthroughs.test.js` fails until the tool is covered there; also check that the last step matches the tool's own answer.

 Added on 2026-11-28, after the 10-step roadmap in `docs/research/valuable-utilities-and-approaches.md` was finished.

## Goal

Someone with no background can follow, step by step, how **their own input** becomes the output.

## Approach

- Each tool where it fits gets an optional **How it works** panel, kept next to its help entry in `src/config/help.js`.
- The panel runs on what the user has typed, not on a fixed example. It walks through each step and shows the value at that point.
- Each tool's steps come from pure functions beside its `utils/` folder, so they can be tested like the rest of the tool's logic.
- Styling uses the airfield-signage identity:
  - Reuse the `--sign-*` tokens.
  - Use the location sign (black with a yellow border) for "the step you are looking at".
  - Red means errors, green means success and blue means secondary.
  - No yellow for decoration.
- A test checks that every tool marked as having a walkthrough has one. It works like the existing check in `src/config/help.test.js` that every tool has complete help.

## Good candidates

| Tool | What the walkthrough shows |
| --- | --- |
| Base64 | Bytes → 6-bit groups → characters, and where the `=` padding comes from |
| Hash Generator, HMAC Generator | Padding and rounds, at a high level; for HMAC, the inner and outer hash |
| Text Encryption, File Encryption | Passphrase → PBKDF2 key (salt, iteration count) → AES-GCM (nonce, tag) |
| JWT Decoder, JWT Encoder | Split the token → decode each part → check the signature |
| IP / CIDR Calculator | The bits of the address and the mask, and how they give the network and broadcast addresses |
| Number System Converter | Repeated division and the remainders, or the place values |
| Card / IBAN Validator | The Luhn steps; the IBAN rearrangement and MOD-97 |
| Cron Parser | Each field, and how the next run times follow |
| Regex Tester | How the pattern matches the text, one part at a time |
| METAR / TAF Decoder, Boarding Pass Decoder | One field at a time |
| Hijri Dates & Prayer Times | The Hijri calendar lookup, and the sun angles behind each prayer time |
| Finance Calculator | The formula with the user's numbers filled in |
| Expense Manager statement import | How the headings row and columns are guessed |
| UAE Gratuity Calculator | Each year's calculation (21 or 30 days, part years, unpaid days, the two-year limit) |

## Skip

Tools where a walkthrough adds nothing, such as Useful Links, Calendar notes, Stopwatch and Mind Map.

## Suggested order

1. Build the shared panel component, the "has a walkthrough" marker and the coverage test.
2. Do the tools whose steps are simple to show: Base64, Card / IBAN, CIDR and UAE Gratuity.
3. Then the decoders (JWT, METAR, Boarding Pass) and Number System, Cron and Finance.
4. Last, the harder ones: the cryptography tools, Regex, prayer times and the Expense import.
