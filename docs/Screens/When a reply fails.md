---
tags:
  - dwe/screen
status: on main
since: PR 50
updated: 2026-12-16
---
# When a reply fails

When a reply does not come, Doom Scroll says so under your message, says why in plain words, and offers to send again without adding your message a second time.

![[reply-failed-desktop.webp]]

## What it does

**The note.** When a reply fails, a note appears right under the newest message in [[Doom Scroll]]. It has four parts:

- **What became of the reply**, in bold: "No reply came", "The reply broke off part way", "The reply came back empty", "This reply may be cut short", "The reply was not carried on" or "No new version was written".
- **Why**, in one or two plain sentences. For example: the model's service says too many requests were sent; it did not accept the API key; the request was too big for the model; something between your device and SillyTavern, such as a tunnel, answered with an error page; the connection to SillyTavern dropped.
- **What was said**, word for word, when anyone said anything: "The answer said" when the words come from the answer to the request itself, "SillyTavern said" when they come from SillyTavern's own notice.
- **Details**, folded shut. Open it for everything as it came: what was asked for, the status and the whole body of the answer, SillyTavern's notice, and what SillyTavern stopped with. This is the part to copy when asking someone for help.

The note stays until you ask again, send something else or press **Dismiss**. SillyTavern's own notice is gone after a few seconds; this is not.

**Asking again.** The note's first button asks for the reply again. Which button it is depends on what the failed reply left behind:

| What is there | The buttons |
| --- | --- |
| Your message, with no reply under it | **Send again** |
| Part of a reply | **Carry on from here**, and **Ask again**, which throws the part away |
| A reply with nothing in it | **Try again**, which throws the empty reply away |
| A reply that Continue failed to add to | **Carry on from here** |
| A reply that another version failed for | **Try another version** |

**Send again never adds your message twice.** Your message is already in the chat. Send again asks the narrator to answer the chat as it stands, which is what sending an empty message does.

**Send again on the message itself.** Whenever the newest message is your own and nothing is being written, that message carries a **Send again** button with its other buttons. So after you dismiss the note, reload the page, stop a reply before its first word or delete a reply, the way to ask again is still there.

**A message that was never sent.** Sometimes SillyTavern does not take the message at all, most often because its own server did not answer. Then nothing is in the chat to put a note under. Your words go back in the message box, and the line over the box says "Your message was not sent", why, and that Send sends it again.

![[reply-failed-phone.webp]]

**What gets no note.** A reply you stopped yourself. A reply the [[Dice]] stopped to make a roll. A slash command. Looking at an earlier version of a reply. None of those failed.

It works the same in an [[Ordinary chats in Doom Scroll|ordinary chat]] shown in Doom Scroll.

## Why it's there

> [!quote] Dazia, 16 Dec 2026
> "There's no way to send a failed message again and it also doesn't tell you why it failed"

Before this, a failed reply in Doom Scroll looked like nothing happening. SillyTavern says why in a small notice at the top of the screen that is gone in about four seconds, and Doom Scroll said nothing of its own. To ask again you had to know that sending an empty message does it.

Trying each kind of failure in a real SillyTavern showed it was worse than a short notice. For several kinds SillyTavern shows nothing at all:

- an error page from a tunnel or a proxy, such as a 502 or a 524;
- a connection that drops while the reply is being written, which is what a locking phone or a blinking signal does;
- a reply that comes back empty;
- a reply the [[Server plugin|server part]] was keeping going and lost, which SillyTavern only sees as a lost connection.

Those are exactly the ones that happen on a phone through a tunnel.

## How it works

SillyTavern does not tell an extension that a reply failed. It announces that a reply has "ended" whether it worked or not. So DWE gathers what there is, while the reply is being asked for and at no other time:

1. **What the request was answered.** DWE already stands in front of the page's requests for a reply, for [[Replies when the phone locks]]. It now also looks at an answer that is an error: its status and its words. It reads them from a copy, so SillyTavern gets the very same answer it would have. A reply that is on its way is never read.
2. **SillyTavern's own notice.** DWE reads the words of each error notice SillyTavern puts on the screen while the reply is asked for. A notice that was already up belongs to something earlier and is left out. A notice about something else, such as the chat not being saved, goes in the Details and is never taken for the cause.
3. **How SillyTavern finished.** What it threw, or what it answered. SillyTavern answers with the reply when it finished one and with nothing when it did not. For another version it answers nothing either way, so there the sign is that a reply was handed over.
4. **What the server part says,** when it was keeping the reply going: lost on the way, cut off inside SillyTavern, gone after a restart, ran too long.
5. **Whether it was stopped on purpose.** Then nothing failed.

From those, one small pure module works out what happened and picks the plain words. The order matters: the answer itself is believed before SillyTavern's shorter notice, and an error page is told apart from an error the model's service sent, because SillyTavern passes a service's error on as JSON and never as a page.

**Nothing is kept.** The failure is held in the page's memory and is tied to the chat as the reply left it: the same number of messages, the same newest message, the same version of it. When the chat moves on in any way, it is gone. Nothing is written into the chat, onto a message or into the settings.

## Rules to keep

- **Send again never adds the player's message a second time.** Every way of asking again goes through SillyTavern's own Send with an empty box, Regenerate, Continue or swipe. Never put the message's words back in the box to send.
- **Never ask the model by itself.** A failed reply is asked for again only when the person presses a button. No automatic retry: a reply that fails for lack of credit or a bad key would fail again and again, and one that half worked would be paid for twice.
- **Only look.** The answer to a request is read from a copy and handed on untouched. SillyTavern's notices are read off the page and left as they are. A reply that is on its way is never read here.
- **Listen only while a reply is asked for.** The notices are watched from the moment a reply is asked for until SillyTavern is done with it, and only where notices appear, never the chat. Nothing here hears a reply's words as they arrive.
- **A reply stopped on purpose is not a failure,** whether the player stopped it or the dice did.
- **Never offer to throw away something whole.** After a failed Continue the only offer is to carry on. After a failed new version the earlier versions are never offered up for Regenerate, which would delete them all.
- **Keep nothing.** No failure is stored on a message, in the chat's metadata or in the settings. What the note says is worked out from what was seen, and is gone with the page.
- **What a service said reaches the page as text only.** It is escaped like every other word on the screen.
- **No key in the Details.** The Details show what the request was *answered*, never what was sent, so no key and no prompt can be in them.
- **The plain words are a guess from a status and a few words.** When they cannot tell, say so ("gave no reason") instead of guessing further. The words as they came are always under Details.
- After a change to how replies are sent, to SillyTavern's notices or to the reasons, run this part's test inside a real SillyTavern. It is the only place that shows what SillyTavern really throws and shows. See [[Tests]].

## Waiting on Dazia

All of these are Claude's choices, made while building and not confirmed.

- **"Failed" was read both ways:** a message SillyTavern never took, and a reply that errored or broke off. Both were built.
- **No note for a reply you stop yourself.**
- **The reason is not kept across a reload.** After a reload the message still offers Send again, but the note is gone.
- **Send again shows on any unanswered newest message of yours,** not only after a failure.
- **A reply that finished but had an error reported while it was written gets a softer note,** "This reply may be cut short", with the choice to carry on or ask again.
- **The plain-word reasons** and their wording: there are nearly thirty.
- **Nothing is asked again by itself.** An automatic retry was not built.
- **Dismiss** as the word for putting the note away.

## Known gaps

- **A new version that fails part way leaves its broken version among the versions.** Try another version adds one after it; the broken one can be swiped back to.
- **A model service that stops answering in the middle of a reply without closing the connection** makes SillyTavern wait for ever. That is SillyTavern's own; press Stop. A stopped reply gets no note.
- **A failure found by reading, not telling.** The reasons were worked out from SillyTavern 1.19.1 with a chat completion model. Text completion, KoboldAI and NovelAI word their errors differently; they still get a note, but more of them may fall to "answered with an error" with the words shown as they came.
- **A reply asked for from SillyTavern's own screen gets no note,** only one asked for in Doom Scroll.
- **Group chats** were not tried.
- **Not tried in your own SillyTavern, on a real phone or through the tunnel.** See [[Not tried for real yet]].

## Where it lives

- `src/replyFails.js`: what was learned about one reply, and how it failed, in words. Pure.
- `src/replyAnswers.js`: notes what a reply's request was answered. Pure.
- `src/stNotices.js`: reads SillyTavern's error notices off the page.
- `src/replyFailScreens.js`: the note, the ways to ask again, the line over the message box. Pure markup.
- `src/stChat.js`: tells the first of these when a reply is asked for and how it ended.
- `src/keptReplies.js`: says why a reply it was keeping going was lost.
- `src/chapterView.js`, `src/chapterScreens.js`, `chapter.css`: where the note and the button are drawn and what they do.

## Related

- [[Doom Scroll]]
- [[Chapter view]]
- [[Replies when the phone locks]]
- [[Server plugin]]
- [[SillyTavern bridge]]
- [[Ordinary chats in Doom Scroll]]
