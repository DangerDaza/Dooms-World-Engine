---
tags:
  - dwe/how-it-works
status: on main
since: PR 4
changed: PR 31
updated: 2026-12-12
---
# Reply pickup

Picking a kept reply back up after the browser threw the page away.

## What it does

Usually, when a phone locks, the page only freezes. When it wakes, the reply carries on by itself. See [[Replies when the phone locks]].

Sometimes the browser throws the page away altogether to save memory. Then nothing is left in the page to carry on. Pickup handles that case:

- When the page comes back and the reply's chat is open, a notice says "A reply was still being written while you were away. Picking it up." and the reply appears as if nothing had happened.
- If a different chat is open, the notice names the chat to open.
- Since the last chat you used now opens by itself when the page loads (see [[How chats open]]), the first of those is what normally happens: you come back, the chat is there, and the reply is picked up without you finding it. Pickup waits up to half a minute for SillyTavern to be connected to the model again first, and if you connect the model by hand later than that, it looks once more at that moment.

## Why it's there

Without it, a reply that finished while the page was gone would sit on the server unseen, and you would ask again, paying for the same reply twice.

## How it works

- Each reply is started with a small note: which chat it is for, how long the chat was, a fingerprint of its last message, which browser and tab asked, and when. The fingerprint tells one message from another without keeping its words.
- When a chat is opened, and again whenever SillyTavern becomes connected to a model, DWE asks the server part for this user's kept replies and looks for one whose note matches the open chat **as it stands now**: same chat, same length, same last message, same browser.
- If one matches, the reply is asked for again the ordinary way, and that request is answered from the kept reply instead of from the model. So SillyTavern handles it like any reply, and it ends the same way.
- A regenerate is recognised too: the reply being replaced may still be in the saved chat, and is replaced, as was asked.
- A reply is only picked up in the browser that asked for it, and never while another page is reading it.

## Rules to keep

- A reply is picked up only when the chat still ends where it did. If the chat has changed, the kept reply is left alone.
- Never ask the model again to get a reply that is already kept.

## Known gaps

- Works for a new reply, a regenerate and a continue. Not for a new swipe, and not in group chats.

## Where it lives

`src/pickup.js`. Wired by `src/replies.js`. Tests: `test/pickup.test.mjs`.

## Related

- [[Replies when the phone locks]]
- [[Server plugin]]
