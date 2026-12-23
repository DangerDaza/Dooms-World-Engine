---
tags:
  - dwe/screen
status: on main
since: PR 51
updated: 2026-12-18
---
# Missing portraits

A character who comes into a chapter with no picture gets one drawn by themselves, once the switch for it is on. After a reply, everyone [[Cast View]] has in the scene who is in the [[Workshop]] and has no picture is drawn, one at a time, and the picture is theirs at once.

![[missing-portrait-done-desktop.webp]]

## What it does

### The switch

**Draw missing portraits by themselves** is in the Portraits part of the [[Image generation]] section of [[Settings]]. It is off to start with. Off, a portrait is only drawn when you ask for one in the Workshop.

![[missing-portrait-settings-desktop.webp]]

### In a chapter

- **A few seconds after a reply is finished,** everyone in the scene with no picture is looked for. That is the Workshop characters Cast View has as here, players included.
- **One at a time.** Each is drawn, kept, and put on the character before the next is started.
- **A line over the message box says who is being drawn,** with a count of the seconds and **Stop**. You can keep reading and writing meanwhile.

![[missing-portrait-drawing-desktop.webp]]

- **When their Appearance box is empty,** the model writes how they look first, from their description and from what the [[Scene tracker]] says they are wearing. The line says "The model is writing how they look" while it does. What it wrote is put in their empty Appearance box, so the next picture of them matches, and you can change it there.
- **The picture is theirs straight away.** There is no "Use this picture" step. It goes on their version for the campaign being played when they have one, and on their Base when they don't. See [[Campaign versions]].
- **The line says when it is done:** "Odo has a picture now", whether the model wrote their Appearance, and how many LoRAs went in. It goes by itself after a few seconds. Cast View's card and their lines in [[Doom Scroll]] show the picture as soon as the reply being written is finished.
- **When one can't be made,** the line says why in plain words, with a button to the settings when that is where the fix is. The others are tried after the next reply. After two failures in a row, none is drawn by itself until the chapter is opened again. A character whose picture failed is not tried again until then either.
- **Stop** gives up the one being drawn, and they are not drawn by themselves again until the chapter is opened again. The others wait for the next reply.

On a phone:

![[missing-portrait-done-phone.webp]]

## Why it's there

Dazia asked why no character was getting a picture by itself, when a test picture worked:

> [!quote] Dazia, 18 Dec 2026
> "Why is the image gen not working in the cast chat? I can get it to generate a test pic but none of the characters are getting their auto pics made"

> [!quote] Dazia, 18 Dec 2026
> "There should be an option to generate pics for characters that don't have them as they enter chat"

> [!quote] Dazia, 18 Dec 2026
> "Des does tgis"

Nothing in DWE drew a portrait by itself until then: only Generate picture in the Workshop did, and scene pictures start switched off. DES's Long Shot build has a choice for portraits drawn by themselves, and its "Only missing" way is the one this follows.

Asked whether made-up characters who are not in the Workshop should get pictures too, Dazia chose **"Workshop characters only"** (18 Dec 2026). A made-up character added to the Workshop from Cast View gets a picture after the next reply.

## How it works

- **After a real reply only.** A reply asked for while the chapter is on the screen arms it; three seconds after it ends, who is owed a picture is worked out. A reply you stopped starts nothing, and nothing is drawn when a chapter is opened, only after a reply.
- **Who is owed one** is everyone Cast View has as here whom the Workshop knows, as the campaign being played has them, with no picture there. Those heard from most recently go first, then the players. See [[Who is in the scene]].
- **The picture is drawn like any portrait:** the Portraits part's style words in front of the character's Appearance, their own LoRAs, then the LoRAs for every portrait, through the same one gate as every picture. See [[How a picture is made]].
- **It waits its turn.** While another picture is being made (a scene picture, a portrait by hand) or a [[Canon memory|memory pass]] is asking the model, it waits.
- **It looks again before it keeps the picture.** The library is read again just before the picture is put on. If the character was given a picture meanwhile, that one wins, and the new file is removed. An Appearance typed meanwhile also wins over what the model wrote.
- **The library is handed back** to the rest of the app once the reply being written is finished, so Cast View, Doom Scroll and the Workshop all have the new picture, and a later save in the Workshop can't take it away again.
- **The Appearance is written the way Write it for me writes it,** outside the chat, so nothing is added to it and the narrator never sees it.

## Rules to keep

- **Off until switched on.** Every picture costs time on the player's machine or money on their account. [[Copy from DES]] and the button that copies DES's image settings never switch it on, whatever DES had.
- **Workshop characters only,** by Dazia's choice. Someone Cast View has who is not in the Workshop gets no picture.
- **A picture someone set is never replaced.** Only a character with no picture is drawn, and the check is made again just before the picture is put on.
- **One picture at a time,** shared with portraits drawn by hand and with scene pictures.
- **It never nags.** A failure ends the round; two in a row stop it until the chapter is opened again.
- **Same section, same sources.** The switch is a part of Portraits in the Image generation section, not a setting of its own somewhere else.
- **Written fresh.** DES's portraits by themselves were read for what they did. None of its code is here.

## Waiting on Dazia

Choices Claude made that Dazia has not confirmed:

- **Players get a picture too.** DES drew one only for the characters the narrator brought in.
- **The picture is kept at once,** with no "Use this picture" step, as DES did. A portrait made by hand in the Workshop is still shown first.
- **The Appearance the model writes is saved into the empty box.**
- **Only after a reply,** never on opening a chapter.
- **Three seconds after a reply,** after scene pictures have started, so a scene picture due after the same reply goes first.
- **A failure ends the round,** a character whose picture failed is not tried again until the chapter is opened again, and two failures in a row stop it until then.
- **Stop ends the round** for that reply.
- **What the scene tracker says they are wearing** is given to the model as a note when it writes an empty Appearance.
- **Not in a finished chapter.**
- **DES's choice is never brought by a copy,** so a copy never starts pictures by itself.

## Known gaps

- **Not tried with a real ComfyUI, a real model or real LoRAs,** or in Dazia's own SillyTavern. See [[Not tried for real yet]].
- **Only a missing picture is drawn.** DES could also draw a picture again when a character's look changed, or after every reply. That is not built. See [[Coming next]].
- **A character's page open in the Workshop** while their picture is drawn shows it once the page is opened again.
- **Closing the tab while a picture is drawn loses it,** as with every picture.
- **A save in the Workshop at the very moment a picture is put on** could leave one of the two out.
- **Not in an ordinary chat.** It is a part of a chapter. See [[Ordinary chats in Doom Scroll]].

## Where it lives

`src/autoPortraits.js` (who is owed a picture, and what they are wearing as a note), `src/autoPortraitsRun.js` (the run: wait, write an empty Appearance, draw, keep, put on, hand back), `src/autoPortraitScreens.js` (the line over the message box), `src/autoPortraitsTool.js` (the chapter tool that puts the line on the page), `src/imageGen.js` and `src/imageScreens.js` (the switch and its place in Settings), `src/imageActions.js` (the one-at-a-time gate), `src/imageWriter.js` (what the model is asked for an Appearance), `image-gen.css`, `index.js` (where it is wired to Cast View, the library and the chapter view).

## Related

- [[Image generation]]
- [[How a picture is made]]
- [[Cast View]]
- [[Workshop]]
- [[Scene pictures]]
- [[Campaign versions]]
- [[Parts inside a chapter]]
- [[Coming next]]
