---
tags:
  - dwe/screen
status: on main
since: PR 3
changed: PR 39
aliases:
  - bubble chat
updated: 2026-12-13
---
# Cast Chat

How a chapter's chat is drawn: narration under the narrator's name, and each spoken line with its speaker's picture, name and colours. DES called this bubble chat.

## What it does

A reply is not shown as one block of text. It is split, top to bottom, into:

- **Narration:** paragraphs under "Narrator".
- **Spoken lines:** each with the speaker's picture (or the first letter of their name), their name, and their dialogue colour. When the same speaker carries on, the picture and name are not repeated.
- **What you wrote:** under your player character's picture and name.
- **A roll:** a small box where it was made, in a reply or in your own message. See [[Dice]].

**The picture fills the corner of its line.** It is 4 wide by 5 high on every line, in both looks (96 by 120 pixels on a wide screen, 80 by 100 on a phone), cut from the top of the file so the face stays in. It sits flush against the coloured edge and the top of the line, with no room left round it. Under it, a strip in the speaker's own colour, darkened, runs down to the bottom of the line and on down the lines where the same speaker carries on, so nothing beside the words is empty. The picture is at the top of its line and scrolls with it. A short line is as tall as its picture.

The picture follows the **mood** the narrator gave the line: a line marked "amusement" shows that character's amusement picture, if they have one in the [[Workshop]]. Otherwise their portrait.

A speaker the Workshop does not know still gets a line of their own, with a steady colour worked out from the name. A line whose speaker cannot be told shows as "Unknown" rather than guessed.

**Two looks**, switched in the chapter's ⋯ options:

Rows (the default): each line in a row with the speaker's colour down its left edge.

![[cast-chat-rows-desktop.webp]]

Cards: each line in a card of its own.

![[cast-chat-cards-desktop.webp]]

On a phone:

![[cast-chat-rows-phone.webp]]

A character can also have their lines **filled** with a colour (set in the Workshop). The words on a filled line take the fill's opposite hue, light on dark and dark on light.

## Why it's there

It is what DWE is for: a chat that reads like a scene with a cast, not a wall of text. And it answers one of Dazia's two worst complaints about DES: there, the bubbles only appeared after the reply had finished. Here they are drawn while it streams.

**The name.** Dazia named it on 10 Dec 2026: DES's "bubble chat" is **Cast Chat** in DWE. Nothing on screen says "bubble".

**The look is DES's, and that is allowed.**

> [!quote] Dazia, 10 Dec 2026
> "The presentation of the bubble chat was solely mine in DES you can copy that part over. like the styling"

**The picture was changed at Dazia's word.** In DES's look it was a small portrait the words ran round.

> [!quote] Dazia, 13 Dec 2026
> "In cast chat make sure that the speakers picture takes up all the room around it as to not leave empty space and maximize the picture. it does still need to be standardized"

Asked for the shape, Dazia said "4:5". Asked which look should get it and which should be the default, they chose both looks, with Rows staying the default.

This is the one exception to "fresh code only" (see [[Ground rules]]). What came across is DES's Classic setup: the rows, the cards, the default sizes and colours, and the opposite-hue ink on filled lines. Before it was copied, DES's history was checked: every surviving line of that styling was Dazia's or a Claude session's working for them.

## How it works

- The narrator is told to mark every spoken line, either with the speaker's name and mood or with a colour. See [[Speaker marks]] and [[Prompt registry]].
- A name is matched to a character by name or alias, the chapter's players first. If no one has that name, a single character whose first name it is will do; two such characters and nobody is picked.
- A colour is matched among the characters present in the chapter: its players and everyone its text has named.
- While a reply streams, a half-written mark at the end is held back, so you never see broken tags.

## Rules to keep

- Cast Chat's colours hold DES's values, so its look stays as Dazia made it. They are the `--dwe-cc-…` variables in `theme.css`.
- The speaker's picture is one size on every line and fills its corner. A line's padding is kept in three variables, and the picture reaches back across it to the line's edges, so change the padding there and nowhere else.
- A line is cut to its corners with `overflow: clip`, never `hidden`, which would make every line a scroller of its own.
- The picture scrolls with its line. Holding it at the top of the chat while a long line is read was tried and timed: on a slowed phone scrolling took three times the work and a reply being written dropped frames, so it was taken out. Don't put it back without timing it.
- After any change to how the chat looks, time it with the measuring tool. See [[Tests]].
- A character's own colours come from the Workshop, not from the theme.
- No hover or transition styles on the rows. They made scrolling slower.
- Before bringing over anything more from DES under the exception, check in DES's history that the lines are Dazia's.

## Waiting on Dazia

- The faint hover highlight on rows was left out, because it made mouse scrolling slower than SillyTavern's own screen.
- Your own message shows your character's picture and name.
- How dark the strip under a picture is, and that in Rows the gap between one speaker and the next became a hairline, so the pictures stack.
- Cast Chat's own colours were left as DES's, so the player's edge and name are still DES's red whatever accent is worn.
- DES's five other setups (Grimoire, Ops Console, Lumen, Arcade, Inked) and its size and spacing sliders were not brought over.
- Marking by name is the default, and the switch is one for the whole app.

## Known gaps

- It depends on the model following the marking instructions.
- Names are searched in the whole library, so two characters who share a first name get no picture from a first name alone.
- Marking by colour has no mood pictures.

## Where it lives

`src/chapterScreens.js` (the markup of a row), `chapter.css` (both looks, and the picture's size and place), `src/cast.js` (who a line belongs to and how it looks), `src/speech.js` and `src/inline.js` (reading the message), `theme.css` (the `--dwe-cc-…` variables).

## Related

- [[Chapter view]]
- [[Speaker marks]]
- [[Workshop]]
- [[Who is in the scene]]
- [[Ordinary chats in Cast Chat]]
