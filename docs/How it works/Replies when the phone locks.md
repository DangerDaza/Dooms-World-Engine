---
tags:
  - dwe/how-it-works
status: on main
since: PR 4
updated: 2026-12-16
---
# Replies when the phone locks

With a small server part installed, a reply carries on being written when the page goes away, and is waiting when you come back.

## What it does

- **Lock the phone or switch apps mid-reply:** the reply keeps being written on the SillyTavern computer. Unlock, and it carries on from where the page left off, or is already complete.
- **If the browser threw the page away meanwhile:** the reply is picked up when its chat is next opened in the same browser. A notice says which chat. See [[Reply pickup]].
- **The Stop button still stops the reply for real.**
- **A finished reply waits up to 12 hours.** Waiting replies are kept in memory only. Nothing is written to disk, and restarting SillyTavern forgets them.
- **The screen is kept awake** while a reply is being written, where the browser allows it, so the phone does not lock itself halfway. See [[Screen awake]].
- **It covers every chat in that SillyTavern**, not only DWE's chapters, streamed or not.
- **When a kept reply is lost after all,** Doom Scroll says which way: the connection did not come back in five minutes, SillyTavern was restarted, the reply was cut off on SillyTavern's side, or it ran too long. SillyTavern itself only sees a lost connection. See [[When a reply fails]].
- Both parts have a switch in [[Settings]], under Phone and controls. Without the server part, or switched off, SillyTavern sends replies exactly as it always has.

## Why it's there

It was one of Dazia's two worst complaints about DES: generation stopping when the phone screen locks or closes.

The cause is in SillyTavern itself. It cancels the request to the model the moment the page's connection closes, and a locking phone closes it. A page alone cannot prevent that, however it is written. So the fix has to live on the SillyTavern computer: a small server plugin that asks for the reply on the page's behalf and keeps it going.

## How it works

```mermaid
sequenceDiagram
    participant Page as The page (phone)
    participant Plugin as Server plugin
    participant ST as SillyTavern
    participant Model
    Page->>Plugin: please ask for this reply
    Plugin->>ST: the same request, over its own connection
    ST->>Model: the request
    Model-->>ST: the reply, a piece at a time
    ST-->>Plugin: every piece, kept
    Plugin-->>Page: the pieces, as they come
    Note over Page: the phone locks, the connection drops
    Model-->>ST: the reply carries on
    ST-->>Plugin: every piece, kept
    Note over Page: the phone unlocks
    Page->>Plugin: carry on from piece N
    Plugin-->>Page: everything after N
```

Three parts on the page, and one on the server:

| Part | Its job |
| --- | --- |
| The page's half | Stands in for the page's own way of asking for a reply, on SillyTavern's four reply routes only. Hands SillyTavern an ordinary answer and fills it from the plugin. When the connection is lost it reconnects and carries on from the byte it had reached, so SillyTavern never sees the gap. |
| [[Reply pickup]] | Picks up a reply whose page was thrown away, when its chat is next opened. |
| [[Screen awake]] | Keeps the screen on while a reply is written. |
| [[Server plugin]] | Runs inside SillyTavern's server. Asks SillyTavern for the reply over a connection of its own that stays open, and keeps every byte. |

Nothing changes in how the phone reaches SillyTavern (a tunnel, a private network, the home network): the server part talks to SillyTavern on the same computer.

## Rules to keep

- **The model is never asked twice for one reply.** If the connection is so bad that the page can't tell whether a reply started, SillyTavern shows its usual connection error instead of sending again.
- **The page believes only answers that carry the plugin's own mark** (a header called `X-Dwe`). An error page put in by a tunnel or a proxy on the way must never be read as the plugin's word. It is waited out.
- **The page and the plugin speak a small protocol with a number.** When a change means an old plugin can't serve a new page, both numbers are raised together, and Settings then tells you to update the plugin.
- Anything that asks the model for text through SillyTavern's own routes is kept going without doing anything extra. Don't add another way of sending.

## Waiting on Dazia

- It covers every SillyTavern chat, not only DWE chapters, with an off switch. Chosen because Dazia did not answer the question.

## Known gaps

- Reloading or closing the page **by hand** while a reply streams still stops it. SillyTavern does that itself, as it always has. A reply that isn't streamed carries on through a reload.
- Picking up after a thrown-away page works for a new reply, a regenerate and a continue. Not for a new swipe, and not in group chats.
- Not tried on a real phone, through a real tunnel, or with every kind of connection. See [[Not tried for real yet]].

## Where it lives

`src/keptReplies.js` (the page's half), `src/pickup.js`, `src/awake.js`, `src/replies.js` (puts the three together; the page's `fetch` is replaced here, once), `server-plugin/dooms-world-engine.mjs`.

## Related

- [[Server plugin]]
- [[When a reply fails]]
- [[Server plugin setup]]
- [[Settings]]
