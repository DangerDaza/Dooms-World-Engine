---
tags:
  - dwe/how-it-works
status: on main
since: PR 4
updated: 2026-12-14
---
# Screen awake

Keeps the screen on while a reply is being written.

## What it does

While SillyTavern is writing a reply, DWE asks the browser to keep the screen awake, so the phone does not lock itself halfway through. When the reply ends, the screen is free to sleep again.

Locking the phone by hand still works. There is a switch in [[Settings]], under Phone and controls.

## Why it's there

It is the first line of defence for [[Replies when the phone locks]]: the simplest way to survive a locking phone is for the phone not to lock. The server part is the real fix; this just makes it needed less often.

## How it works

- Browsers offer this only on https pages, or when SillyTavern is on the same device. Where it is not offered, the Settings section says so and why.
- If the page is hidden and shown again during a reply, the request is made again, because browsers drop it when a page is hidden.
- The screen is never held for longer than ten minutes for one reply, in case the reply's end is missed.

## Known gaps

- Not tried in a real phone browser. See [[Not tried for real yet]].

## Where it lives

`src/awake.js`. Wired by `src/replies.js`. Tests: `test/awake.test.mjs`.

## Related

- [[Replies when the phone locks]]
- [[Settings]]
