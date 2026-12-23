---
tags:
  - dwe/how-it-works
status: on main
since: PR 43
updated: 2026-12-14
---
# Carrying a reply on

When a reply is carried on, it keeps everything it was written with: who speaks each line, its rolls, its scene block and its notes.

## What it does

A reply is carried on in two ways. You press **Continue** on it. Or the [[Dice]] do: when the narrator calls for a roll, the roll is made and the narrator is asked to carry on in the same reply.

Either way the reply now comes out the other side as it went in, with the new words added at its end. In [[Doom Scroll]] every line stays with its speaker, in their colour and with their picture. The roll's box stays. The scene, quest and item notes stay.

Before this, a reply could come back from a Continue as bare text. Doom Scroll then drew all of it as narration, in grey, with no speakers at all.

## Why it's there

> [!quote] Dazia, 13 Dec 2026
> "It seems that character chat colors are missing"

Dazia saw it in a chapter they had just started: one reply, every line grey. The narrator had called for a roll in it, the dice had carried the reply on, and the reply had been saved with every mark gone.

The cause was two things meeting:

- **SillyTavern's Continue.** SillyTavern builds each request from copies of the messages. For a Continue it takes the start of the reply from its copy of the last message, and when the new words arrive it writes that copy and the new words back as the reply.
- **A Regex script marked "only the prompt".** SillyTavern's Regex extension lets you run scripts that change what the model is sent without changing your chat. One that removes tags is common, so that the model is not shown markup. Dazia's is named "Clean HTML (From Outgoing Prompt)". Such a script changes the copies.

So the copy of the last reply had no tags, and Continue wrote that copy back over the real reply. Speaker marks, rolls and notes are all tags.

The same thing could happen with no Regex script at all: with the [[Scene tracker]] switched off, DWE itself takes scene blocks out of the copies, and a Continue would have written the reply back without its block.

## How it works

SillyTavern gives an extension one moment to look at the copies before the request is built. DWE already used it to send only the newest scene block. See [[Scene tracker]].

There is now a last step at that moment, after everything else of DWE's: for a Continue, in a chapter in play, the copy of the reply being carried on is put back to the reply as the chat holds it. SillyTavern then starts from the real text, and what it writes back is the real text and the new words.

**The thinking in front.** When the reply has thinking saved with it, SillyTavern puts the thinking in front of that copy, and after the request is built it cuts the same number of letters off the front again. So the step keeps that front exactly as SillyTavern wrote it and swaps only what comes after. If it cannot tell where the thinking ends, it leaves the copy alone: a reply whose marks are lost is bad, a reply whose first words are cut off is worse.

**It checks before it swaps.** The copy has to be the chat's last message: the same name, the same date, the same record of extras. Anything else and it does nothing.

**It never changes a message.** It swaps a copy for another copy. The chat is only ever changed by SillyTavern.

## Rules to keep

- This step runs last. Anything that takes something out of the copies goes before it, never after.
- Only a Continue, and only a chapter in play. An ordinary chat gets nothing of DWE's. See [[Ordinary chats in Doom Scroll]].
- The front of the copy that SillyTavern added is kept to the letter. When it cannot be told, the copy is left alone.
- Never write to a message itself.
- After a change to this step, to how the dice carry a reply on, or to the Continue button, run its test inside a real SillyTavern. The stand-in page used by the other browser tests carries a reply on from the chat itself and cannot show this fault. See [[Tests]].

## Waiting on Dazia

- **The reply being carried on is sent to the model as it was written,** tags and all, for that one request. Your "only the prompt" Regex scripts still apply to every other message. Claude's choice: it is the only way SillyTavern will write the reply back whole.
- **Ordinary chats are left alone.** In a chat that is not a chapter, a Continue with such a script still strips the reply, exactly as it does on SillyTavern's own screen. DWE could protect those too.
- **Whether a chapter should send every earlier reply as written.** A script that removes tags also hides DWE's own marks from the narrator in every earlier reply: who spoke, how a roll came out, where a scene block began and ended. The narrator still gets its instructions and the dice results each time, so play works, but it writes without seeing its own earlier marks. DWE could put every reply of a chapter back as written. That would set your script aside for chapters, so it is yours to say. Until then, the way to let the narrator see them is in the script itself: let DWE's tags through it. They are `say`, `font`, `scene`, `items`, `check`, `save` and `quests`.

## Known gaps

- **A reply that already lost its marks stays as it is.** The marks are not in the chat file any more. Swipe or regenerate that reply.
- **Not tried in your own SillyTavern or with a real model.** It was reproduced and fixed inside a real SillyTavern started for the tests, with a pretend model and the same Regex script. See [[Not tried for real yet]].
- **A reply that has a scene picture is sent with the picture's hidden tag in it,** that once, because it is sent exactly as written. The picture stays where it was drawn and the new words follow it. See [[Scene pictures]].
- **Only SillyTavern 1.19.1 was read.** A later SillyTavern that carries a reply on some other way may not need this, or may need it changed.

## Where it lives

`src/carriedOn.js` (the step), `index.js` (the list it is the last line of), `src/sillytavern.js` (how SillyTavern wraps thinking). Tests: `test/carriedOn.test.mjs`, and `test/continueMarks.realSillyTavern.test.mjs` inside a real SillyTavern.

## Related

- [[Speaker marks]]
- [[Doom Scroll]]
- [[Dice]]
- [[How a roll is kept]]
- [[Scene tracker]]
- [[SillyTavern bridge]]
- [[What you bring and what DWE does]]
