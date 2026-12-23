---
tags:
  - dwe/screen
status: on main
since: PR 3
changed: PR 57
aliases:
  - bubble chat
  - Cast Chat
updated: 2026-12-23
---
# Doom Scroll

How a chapter's chat is drawn: narration under the narrator's name, and each spoken line with its speaker's picture, name and colours. DES called this bubble chat. Until 23 Dec 2026 it was called Cast Chat here; Dazia renamed it Doom Scroll.

## What it does

A reply is not shown as one block of text. It is split, top to bottom, into:

- **Narration:** paragraphs under "Narrator".
- **Spoken lines:** each with the speaker's picture (or the first letter of their name), their name, and their dialogue colour. When the same speaker carries on, the picture and name are not repeated. The picture is 120 by 153 pixels, three times the size DES had it.
- **What you wrote:** under your player character's picture and name.
- **A roll:** a small box where it was made, in a reply or in your own message. See [[Dice]].

The picture follows the **mood** the narrator gave the line: a line marked "amusement" shows that character's amusement picture, if they have one in the [[Workshop]]. Otherwise their portrait.

A speaker the Workshop does not know still gets a line of their own, with a steady colour worked out from the name. A line whose speaker cannot be told shows as "Unknown" rather than guessed.

**The model's own HTML** is drawn as HTML, the way SillyTavern draws it. When a reply holds a styled box (a name plate, a sign, a letter), a table or a picture, it shows as that, in a row of its own with no name over it, not as code. HTML comments (such as `<!-- GFX_START -->`) never show.

**A scene picture** stands under the reply it was drawn after, as part of that reply. See [[Scene pictures]].

**On a phone** the picture is just as big. Long words run beside it and then under it at full width, and a speaker carrying on uses the full width too, instead of being held in line beside the picture.

**Two looks**, switched in the chapter's ⋯ options or in [[Settings]], under Doom Scroll:

Rows (the default): each line in a row with the speaker's colour down its left edge.

![[cast-chat-rows-desktop.webp]]

Cards: each line in a card of its own.

![[cast-chat-cards-desktop.webp]]

On a phone:

![[cast-chat-rows-phone.webp]]

A character can also have their lines **filled** with a colour (set in the Workshop). The words on a filled line take the fill's opposite hue, light on dark and dark on light.

**Read aloud.** With [[Reading aloud]] switched on, the same lines are read to you: each spoken line in its speaker's voice, the narration in the Narrator's, and the line being read is lit.

## Why it's there

It is what DWE is for: a chat that reads like a scene with a cast, not a wall of text. And it answers one of Dazia's two worst complaints about DES: there, the bubbles only appeared after the reply had finished. Here they are drawn while it streams.

**The name.** Dazia named it on 10 Dec 2026: DES's "bubble chat" is **Doom Scroll** in DWE. Nothing on screen says "bubble".

**The look is DES's, and that is allowed.**

> [!quote] Dazia, 10 Dec 2026
> "The presentation of the bubble chat was solely mine in DES you can copy that part over. like the styling"

One thing differs from DES on purpose: the picture beside a line is three times DES's size.

> [!quote] Dazia, 19 Dec 2026
> "We need to triple the size of portraits in cast chat"

This is the one exception to "fresh code only" (see [[Ground rules]]). What came across is DES's Classic setup: the rows, the cards, the default sizes and colours, and the opposite-hue ink on filled lines. Before it was copied, DES's history was checked: every surviving line of that styling was Dazia's or a Claude session's working for them.

## How it works

- The narrator is told to mark every spoken line: with the speaker's name and mood, with their Workshop colour, or with both at once, which is where DWE starts. See [[Speaker marks]] and [[Prompt registry]].
- A name is matched to a character by name or alias, the chapter's players first. If no one has that name, a single character whose first name it is will do; two such characters and nobody is picked.
- A colour with no name is matched among the characters present in the chapter: its players and everyone its text has named.
- A line that carries a name and a colour is its named speaker's. A Workshop character is drawn in their Workshop colour whatever colour the line was written in; someone the Workshop does not know is drawn in the colour they were written in.
- While a reply streams, a half-written mark at the end is held back, so you never see broken tags.
- **The model's HTML.** A block starts at one of a fixed list of elements (`div`, `table`, `img`, `details`, a heading and the like) and runs to the tag that closes it. It goes through SillyTavern's own DOMPurify with the settings SillyTavern cleans a message with, so a script, an `onclick` or anything else unsafe is gone before it is drawn, a class the model names gets `custom-` in front, and outside pictures are held back when SillyTavern is set to. Everything else in a reply (speaker marks, bold, the note tags for dice, items, quests and the scene) is read as before. While a reply streams, a block is drawn as far as it has been written.

## Rules to keep

- Doom Scroll's colours hold DES's values, so its look stays as Dazia made it. They are the `--dwe-cc-…` variables in `theme.css`.
- A character's own colours come from the Workshop, not from the theme.
- No hover or transition styles on the rows. They made scrolling slower.
- Before bringing over anything more from DES under the exception, check in DES's history that the lines are Dazia's.
- The model's HTML reaches the page only through the cleaner `index.js` hands `src/richHtml.js`. Without one it is shown as text. A `<style>` block is always left out: in Doom Scroll it would restyle the whole app.

## Waiting on Dazia

- The faint hover highlight on rows was left out, because it made mouse scrolling slower than SillyTavern's own screen.
- Your own message shows your character's picture and name.
- DES's five other setups (Grimoire, Ops Console, Lumen, Arcade, Inked) and its size and spacing sliders were not brought over.
- On a phone, a speaker carrying on is not held in line beside the picture: the words start at the left edge. On a wider screen they stay in line with the words above, as in DES.
- DWE starts on Both (the narrator names each speaker and colours the line), and the toggle is one for the whole app.
- A style block the model writes is left out, where SillyTavern keeps it for that one message. A `<p>` tag does not start a block of HTML, because models wrap narration in it.

## Known gaps

- It depends on the model following the marking instructions.
- Names are searched in the whole library, so two characters who share a first name get no picture from a first name alone.
- By colour alone has no mood pictures.
- Small HTML inside a line (such as `<sup>` or `<small>`) still shows as text. Only blocks are drawn.
- A speaker's line written inside a block of HTML is drawn as part of the block, without the speaker's name and picture.
- A reply with no marks at all is drawn as narration, in grey. A reply that lost its marks while it was carried on (before 13 Dec 2026) looks like that, and a swipe or regenerate mends it. See [[Carrying a reply on]].

## Where it lives

`src/chapterScreens.js` (the markup of a row), `chapter.css` (both looks), `src/cast.js` (who a line belongs to and how it looks), `src/speech.js` and `src/inline.js` (reading the message), `src/richHtml.js` (the model's own HTML), `theme.css` (the `--dwe-cc-…` variables).

## Related

- [[Chapter view]]
- [[When a reply fails]]
- [[Speaker marks]]
- [[Carrying a reply on]]
- [[Workshop]]
- [[Who is in the scene]]
- [[Ordinary chats in Doom Scroll]]
- [[Reading aloud]]
