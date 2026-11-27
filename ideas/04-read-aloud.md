# Read Aloud

**Status:** Idea · **Effort:** S · **Score:** 20 (usefulness 4 × ease 5) · **Type:** New utility

## Problem and evidence

- At least **2.2 billion** people have a near or distance vision impairment ([WHO fact sheet](https://www.who.int/news-room/fact-sheets/detail/blindness-and-visual-impairment)), including about 826 million with uncorrected near-vision loss ([WHO World report on vision](https://www.who.int/docs/default-source/documents/publications/world-vision-report-accessible.pdf)).
- Apple gave Be My Eyes, an app for people who are blind or have low vision, a 2025 App Store award ([Apple Newsroom, 2025-12-04](https://www.apple.com/newsroom/2025/12/apple-unveils-the-winners-of-the-2025-app-store-awards/)). That shows demand for assistive tools, not for this exact feature.

## Who it helps

People with low vision, dyslexia or tired eyes, language learners, and anyone proofreading by ear.

## First version

- Paste text, or open a `.txt`, `.md` or PDF file (PDF text via the bundled `pdfjs-dist`).
- Play, pause, stop. Choose voice, language, speed and pitch. Highlight the word being read.
- A large-text reading view in Atkinson Hyperlegible, the app's font.

## How it would be built

- [`speechSynthesis`](https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesis) works in Chrome 33+, Edge 14+, Firefox 49+ and Safari 7+, so also in the Electron 29 desktop build.
- Word highlighting uses the utterance's `boundary` event.

## Caveats

Voices differ by operating system, and some are online voices that send text to a server. Check [`SpeechSynthesisVoice.localService`](https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesisVoice/localService), prefer on-device voices and label the online ones.
