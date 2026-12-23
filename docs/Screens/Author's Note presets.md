---
tags:
  - dwe/screen
status: on main
since: PR 61
updated: 2026-12-19
---
# Author's Note presets

The **Note** button at the top of a chapter opens the chat's own Author's Note, ready to type in, with your saved presets under it. A preset is a line you put in Author's Notes often, such as "Do not parrot the user.", saved once and put into any chapter's note with one tap.

![[note-panel-desktop.webp]]

## What it does

### The Note panel in a chapter

- **The note box** is SillyTavern's own Author's Note for this chat. What you type is saved a moment after you stop, and again when the panel closes. Under the box it says where SillyTavern sends the note (for example "4 messages from the end of the chat"), and warns when its frequency is 0, which means it isn't sent at all.
- **Where it goes and how often** stay as they are set in SillyTavern's own Author's Note panel. DWE only changes the words.
- **Presets are listed under the box.** **Use** puts a preset's text at the end of the note as its own line. Its button then reads **✓ In the note**, and tapping it again takes that line back out, leaving the rest of the note as you typed it.
- **The number on the Note button** is how many of your presets are in this chat's note.
- **Save this note as a preset** opens the preset form filled with the whole note.
- A finished chapter has no Note button: its note no longer matters.

On a phone the panel fills the screen, like every tool's drawer:

![[note-panel-phone.webp]]

### Presets

- A preset has a **name** and **what it says**. One with no name takes the start of its words.
- **Put it in every new chapter** (Dazia's choice on a card, 19 Dec 2026: "Yes, ones I mark 'always'") marks it **Always**: a chapter started from then on begins with it in its note. If SillyTavern has a default Author's Note for new chats, that comes first and the Always presets after it.
- **Edit** and **✕** are on every preset. Deleting asks first. A note it is already in keeps its copy of the words.
- New libraries start with one preset, "Do not parrot", which says "Do not parrot the user."

### In Settings

**Settings › What the narrator is told › Author's Note presets** holds the same list, with ↑ and ↓ to put them in order. It is the place to tidy them away from a chapter.

![[note-settings-desktop.webp]]

## Why it's there

> [!quote] Dazia, 19 Dec 2026
> "We need a way to quickly be able to edit author's notes and have a bunch of presets that you can build so like I always put do not parrot the user. I want to be able to save that and use it in other chats quickly"

SillyTavern's own Author's Note sits in a panel behind its chat screen, which Doom Scroll hides, and it keeps no list of lines to reuse. Typing the same line into every chapter is what this saves.

## How it works

- **The note is SillyTavern's, not a copy.** It is `note_prompt` in the chat's own metadata, exactly where SillyTavern's Author's Note panel keeps it, so SillyTavern sends it with each reply the way it always has. When the panel writes it, SillyTavern's own Author's Note box is put in step too.
- **The note is the only record of which presets a chat uses.** A preset counts as in use when its words stand in the note as a line of their own. So editing the note by hand, here or in SillyTavern's own panel, is never wrong, and nothing else has to be kept in step.
- **Nothing is sent by DWE.** The note goes through SillyTavern's own Author's Note, not DWE's prompt registry, so it is not in the [[Prompt viewer]] and is not held to a share in [[Space limits]].
- **A new chapter's note** is written into the new chat's header when the chapter is made (`note_prompt` beside `dwe`), only when at least one preset is marked Always.
- **Presets are kept with the settings** (`authorNotes`), so every chapter in every world has them. See [[Settings keys]].

## Rules to keep

- Never send the note from DWE's own prompts: it stays SillyTavern's Author's Note.
- Never keep a second record of which presets a chat uses. The note is the record.
- Don't redraw the note box while it has the focus (a phone would drop its keyboard).
- Ordinary chats get no Note button, like every chapter tool. See [[Ordinary chats in Doom Scroll]].

## Waiting on Dazia

- Chapters only, not ordinary chats.

## Known gaps

- Where the note goes and how often can only be changed in SillyTavern's own Author's Note panel.
- The note isn't shown in the prompt viewer.
- "Make this chat a chapter" and Copy from DES don't add Always presets to the chapters they make.

## Where it lives

- `src/authorNotes.js`: what a preset is, putting one into a note and taking it out, a new chapter's note, and where SillyTavern sends it, in words.
- `src/authorNoteScreens.js`: the panel and the Settings block, as markup.
- `src/authorNoteTool.js`: the Note button and its panel, a chapter tool.
- `author-notes.css`: their sheet.
- `st.authorNote` in `src/sillytavern.js`: reading and writing the chat's note.

## Related

- [[Chapter view]]
- [[Parts inside a chapter]]
- [[Settings]]
