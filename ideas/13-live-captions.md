# Live Captions & Dictation Pad

**Status:** Stretch · **Effort:** L · **Score:** 8 (usefulness 4 × ease 2) · **Type:** New utility

## Problem and evidence

More than **1.5 billion** people live with hearing loss, and 430 million have disabling hearing loss ([WHO fact sheet](https://www.who.int/news-room/fact-sheets/detail/deafness-and-hearing-loss)).

## Who it helps

People with hearing loss following a conversation at a counter or a lecture, and anyone who wants to dictate a note.

## First version

Big-text live captions of speech in the room, a saved transcript, and dictation into a note.

## Why it is a stretch

- [`SpeechRecognition`](https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API) support is uneven: Chrome/Edge 139+ and Firefox 160+ on desktop, prefixed in Safari 14.1+ and iOS 14.5+, none on Firefox Android.
- In some browsers the audio is sent to a server, so it doesn't work offline and raises privacy concerns ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API/Using_the_Web_Speech_API)).
- On-device recognition ([`processLocally`](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition/processLocally)) is only in Chrome/Edge 139+ desktop, Opera 123+ and Firefox 160+, needs a language download, and isn't on Android Chrome or Safari.
- None of it works in the Electron 29 desktop build (Chromium 122).
- A fully offline version would mean bundling a speech model of tens to hundreds of MB.

## Caveats

Always show whether audio leaves the device. Don't start unless on-device recognition is available or the user agrees to server recognition.

## When to revisit

After Electron is upgraded past Chromium 139.
