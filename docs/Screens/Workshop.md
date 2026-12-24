---
tags:
  - dwe/screen
status: on main
since: step 2a
aliases:
  - Characters tab
  - Character Workshop
changed: PR 46
updated: 2026-12-22
---
# Workshop

The **Characters** tab: every character, player or NPC, in one library that every world draws on.

![[workshop-list-desktop.webp]]

## What it does

**The front screen.** Every character is a tile: their picture, with their name under it. Player characters come first, then NPCs, each group with its count. Pressing a tile opens that character.

- A character with no picture yet shows the first letter of their name, in their own colour.
- **Find a character:** type part of a name, or of another name they go by, and the tiles narrow as you type. Capitals and accents don't matter.
- **Where:** everywhere, one world, one of its campaigns, or "no campaign yet". Each line says how many characters are there. A character is in a campaign when they have a version for it, and in a world when they are in any of its campaigns. See [[Campaign versions]].
- With a campaign chosen, each tile shows the character as that campaign has them, and pressing it opens them on that version. With a world chosen, or everywhere, a tile shows Base.
- A campaign nobody is in yet says so, and says how someone gets there: open them and press **Version for a campaign**.
- **Who is shown:** everyone, only those with a picture, or only those with no picture yet.
- **New player character**, **New NPC**, **Stat list** and **Copy from DES** sit at the top. The last one opens the one screen that copies everything from DES, worlds included; see [[Copy from DES]].
- Open a character and come back, and the screen is where you left it, with what you typed and chose still there. Coming from another tab starts it fresh.

On a phone the tiles are three across:

![[workshop-list-phone.webp]]

Finding someone:

![[workshop-find-desktop.webp]]

One campaign chosen:

![[workshop-where-desktop.webp]]

**A character's page** has a strip of tiles at the top and seven tabs under it.

**The strip:** Base, and one tile for each campaign that has its own version of the character. Every tab shows and edits the version whose tile is lit, but for Memory: what a character remembers belongs to the character, and that tab has a block for each campaign whichever tile is lit. It has its own page: [[Campaign versions]].

**Identity:**

![[workshop-identity-desktop.webp]]

- Name, kind (player character or NPC), pronouns, and "also known as" (other names they go by, which Doom Scroll also recognises).
- **Description:** who they are. For a player character, the AI is told this.
- **Appearance:** how they look, for pictures of them. **Write it for me** under the box has the model write it from the description, and saves what it wrote at once.
- **LoRAs for pictures of them:** the small files that keep their face the same from one picture to the next, one to a line. Used when pictures come from ComfyUI.
- **Colours:** their dialogue colour, and whether their lines in [[Doom Scroll]] are filled, with which fill and ink colour.
- **Portrait:** pick a picture file, or press **Generate picture** to have one drawn from the Appearance box. A picture file is shrunk to at most 1,024 pixels on its long side. A drawn picture is shown first, with **Use this picture**, **Try again** and **Discard**, and a line under it says where pictures come from and leads to the page that sets it. See [[Image generation]].
- **Delete character**, which asks first and removes their pictures too.
- For a character brought over from DES, a section **Brought over from DES** shows the relationship text and lorebook link that came with them.

**Personality:** a short description of how they are, and quotes, things they would say. The narrator is reminded of both while the character is in the scene. It has its own page: [[Personality tab]].

**Expressions:** a picture for each mood. Doom Scroll shows the picture that fits the mood of each line.

![[workshop-expressions-desktop.webp]]

There are 28 moods to start with (the same labels SillyTavern's expression pictures use, so pictures made for it fit), and you can add others. Pick several files named after their moods (`joy.png`, `anger.webp`) and each goes to its place. Mood pictures are added by hand for now: a generator for a character's whole set is planned, and a line on the tab says so.

**Voice:** which voice reads their lines in Doom Scroll, and a note on how they speak (pace, accent, mood). The list offers the voices of your ElevenLabs account, the voices you made with Google in DES, and Google's thirty standard voices. **Hear it** tries a voice before you save. See [[Reading aloud]].

![[workshop-voice-desktop.webp]]

**Stats:** a score for each stat, the skills they are practised in, and what they resist well with.

![[workshop-stats-desktop.webp]]

**Lorebooks:** the character's own books, which go with them into any chapter they play in. See [[Lorebook layers]].

**Memory:** what has happened to them and how they stand with other characters, a block for each campaign. Memory adds to it while you play, and you can change any of it. It has its own page: [[Memory tab]].

**The stat list** (from the list screen, or **Edit the stat list** on a character) is one list for the whole library: each stat with a short name and its skills. **Start with the classic six** fills in a familiar set.

## Why it's there

- **Its own library, not SillyTavern's personas.** Dazia chose on 11 Dec 2026 to build the proper character library first.
- **Outside the worlds.** Dazia asked for characters to be stored outside and parallel to World and Campaign, so every part can use them. See [[Three libraries side by side]].
- **What a character has** follows what Dazia asked to bring from DES's Workshop: the basics, expressions, voice, relationships and stats. Not knives. LoRAs were left out at first (10 Dec 2026) and came back with image generation, on Dazia's word (14 Dec 2026): "yes to bringing back LoRAs for this character in the Workshop". See [[Left behind from DES]].
- **Generate picture.** Dazia, 14 Dec 2026: "Start image gen", with the Workshop as the first place pictures are made. See [[Image generation]].
- **Picture tiles.** Dazia asked on 12 Dec 2026: "I also want to change the character view to be tiles with the characters picture and their name under it", and then made clear which screen: "Sorry not character view but the workshop character workshop".
- **Ways to narrow them.** Dazia, the same day: "I'd like ways to sort them like sort from campaigns sort by world sort by characters with pictures". All three are here, as choices that narrow the tiles. Asked how a character should count as belonging to a world or a campaign, Dazia answered "go back to using the version per campaign system that we had in DES", so the **Where** choice reads each character's [[Campaign versions]].
- **The name.** The tab says Characters; the screen's first line calls it the Workshop, and the [[D button]]'s menu says **Workshop**, because that is the word Dazia uses for it.

## How it works

- The worlds and campaigns in the **Where** choice are read from each world's file after the screen is up. When they arrive, only that choice is put in: the tiles are not drawn a second time.
- The front screen is built for a library of hundreds. A picture is only fetched when its tile comes near the screen, so opening the screen does not fetch every picture at once.
- Typing in the find box does not draw the screen again. The tiles that don't match are hidden where they stand, so a phone keeps its keyboard up and nothing jumps.
- All characters are kept in one file, each with their versions for campaigns. Pictures are separate files named by the character's id. See [[Character library]] and [[Saved files]].
- A new picture gets a new file name and the old file is removed, so a browser never shows a stale one.
- The stat list is kept with the library, so a character's sheet means the same thing in every world. Stats and skills have ids, so renaming one keeps everyone's scores. See [[Stats]].
- A voice is one of your ElevenLabs account's, one of the 30 standard voices of Google's Gemini text-to-speech, or one made with Google in DES, kept by its id and label. See [[Voices]].

## Rules to keep

- **No redraw on a keystroke** in the find box. A redraw replaces the box, and a phone drops its keyboard.
- **No picture fetched for a tile far off the screen.** With hundreds of characters that is what keeps the screen quick.
- **Nothing on a tile but the picture and the name,** unless Dazia asks. That is what was asked for.
- **A tile is one button,** found the same way as every other list's "open this" button, so tests open a character the same way on any screen.

## Waiting on Dazia

- **The tiles' shape and look:** upright, three wide by four tall, with a thin line in the character's own colour under the picture. Claude's choice.
- **The find box, and the choice of who is shown.** The find box was Claude's addition; the picture choice answers "characters with pictures" as a way to narrow, not as an order.
- **"Sort by world" and "sort by campaign" were built as one Where choice that narrows the tiles,** not as a new order or as headings for each world. Claude's reading.
- **How many characters are in each place** is shown beside its name in the Where choice. Claude's addition.
- **With a campaign chosen, a tile shows that campaign's picture and opens that version.** With a world chosen it shows Base, since a world can hold several versions of one character. Claude's choice.
- **"No campaign yet" means no version at all.** Claude's choice.
- **Player characters first, then NPCs,** each by name. Kept from the old list.
- **The buttons at the top,** with Stat list and Copy from DES as quiet words beside them.
- **The screen is wider here** than on other screens, to fit more tiles across on a desk.

- Whether the tab itself should be renamed from "Characters" to "Workshop". Asked, not answered.
- That "the new workshop" Dazia asked for a way into means this Characters tab. That was Claude's and the coordinator's reading.

## Known gaps

- **An NPC's Identity description is not told to the narrator.** A player character's name, pronouns and description are. An NPC's personality and quotes are, while they are in the scene. A player character's lorebooks go with them into a chapter; an NPC's do not yet.
- "Appearance" is what a generated picture is drawn from. It is not told to the narrator.
- A voice can be picked while its service is not connected. The Voice tab then says what is missing. See [[Reading aloud]].
- A character's scores are used by the [[Dice]], and are not told to the narrator.
- Relationships: the [[Memory tab]] is their first editor, and memory keeps them as you play. The text brought over from DES is still kept and shown, and stands in until something newer is written. The rest of the overhaul is on [[Coming next]].
- **A character whose only version is for a deleted campaign** is found under Everywhere only: not under any world, and not under "no campaign yet".
- **A world that could not be read** is left out of the Where choice, with its campaigns.
- **A picture whose file has gone missing shows as an empty box,** not the character's letter.
- **No small copies of pictures.** A tile shows the full portrait, shrunk by the browser. It was quick in tests with 428 characters; it has not been tried on a real phone.

## Where it lives

`src/characterListScreens.js` (the front screen's markup), `src/characterListPage.js` (hiding the tiles the find box leaves out), `character-list.css` (its sheet), `src/characterScreens.js` (a character's page, the stat list, the import), `src/personalityScreens.js` (the Personality tab), `src/voiceScreens.js` (the Voice tab), `src/versionScreens.js` (the strip of versions), `src/memoryScreens.js` and `src/memoryActions.js` (the Memory tab), `src/workshop.js` (what the buttons do), `src/library.js`, `src/stats.js`, `src/voices.js`, `src/personality.js` (the data), `src/images.js` (shrinking a picture), `src/imageScreens.js` and `src/imageActions.js` (Generate picture, Write it for me and the LoRAs box), `src/store.js` (the file).

## Related

- [[Personality tab]]
- [[Campaign versions]]
- [[Memory tab]]
- [[Reading aloud]]
- [[Image generation]]
- [[Copy from DES]]
- [[Character library]]
- [[Doom Scroll]]
