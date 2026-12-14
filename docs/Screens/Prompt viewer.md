---
tags:
  - dwe/screen
status: on main
since: PR 28
changed: PR 31
updated: 2026-12-14
---
# Prompt viewer

A screen that shows exactly what DWE added to the last prompt, kind by kind, and what it left out to save room.

![[prompt-viewer-desktop.webp]]

## What it does

Each time a reply is asked for in a chapter, DWE keeps a record of what it added to that prompt. The prompt viewer shows the newest record.

**How to open it.** Three ways:

- the D button's menu: **Prompt viewer** (while a chapter is in play);
- the chapter's ⋯ options: **Prompt viewer**;
- Settings, under What the narrator is told, at the end of Space in the prompt: **Open the prompt viewer** (always there; with no reply made yet, the viewer says so).

**The top.** Which chapter, when, and how the reply was asked for (a new reply, asked for again, another version, carried on). Then three numbers: how many tokens DWE added, how much room a prompt has, and about how big the whole prompt was. Under them a bar shows who took the room: each kind of DWE's text in its own colour, then the chat and SillyTavern's own text, then what was left free.

**A note, when something was held back.** For example "1 piece was cut short and 1 piece was left out". It also says so when SillyTavern's own lorebook budget ran out, or when a piece DWE handed over is not in the finished prompt.

**One block for each kind of text.** In this order:

| Kind | What is in it |
| --- | --- |
| **Narrator rules** | The narrator's task, how to mark who is speaking, how to write the hidden scene block for the [[Scene tracker]], the word that someone was brought into the scene from the [[Cast View]], the line that explains the notes on the cast, how to record an item changing hands, how to point out a quest, and the cut to a quest when one is waiting. Always sent whole. |
| **Setting and player characters** | The world, campaign and story with their descriptions, the chapter, and who the player characters are. |
| **Personality** | Each character in the scene: their name, their personality, their quotes. |
| **Relationships** | What each character in the scene has lived through, and how they stand with the others, and the past of the characters you play. Filled by memory. See [[Canon memory]]. |
| **Canon** | Entries from the story's Canon lorebook, which memory writes: the history of each chapter, and the facts whose names came up. See [[Canon memory]]. |
| **Lorebooks** | The entries SillyTavern picked from the chapter's lorebooks, each with its book's name. |
| **Items and quests** | What the player characters carry now, and the story's quests. See [[Items]] and [[Quests]]. |
| **Everything else** | Anything another part of DWE adds without saying what kind it is. |

Each block says how many tokens it used and how many it may take, with a small meter. Under that is a row for every piece, with its size. Press a row to read its exact text. A piece that was **cut short** says so, and shows the part that was not sent. Pieces **left out to stay within the share** are listed under their own heading, greyed, and can be read too.

**As it was handed to SillyTavern.** The same text once more, joined up the way it went out, and where each part was put: with the narrator's card before the chat, or inside the chat so many messages from the end.

**Buttons.** **Back to the chapter**, **Show all the text** (opens every row at once), **Copy all of it** (the whole record as plain text, for pasting somewhere), and **Change the shares** (to Settings, straight to What the narrator is told, where the shares are).

While the viewer is up and a new reply is asked for, it shows the new record at once. The last record is also kept in the browser, so it is still there after the page is reloaded.

![[prompt-viewer-phone.webp]]

## Why it's there

> [!quote] Offered to Dazia on 12 Dec 2026, and approved the same day ("All of those except four are good to go")
> "a panel that shows exactly what DWE added to the last prompt (canon, relationships, personality, lorebooks). With this much being injected, it's the fastest way to see why a character acted off."

DWE now tells the narrator a great deal: the setting, the cast, lorebooks, canon and relationships. When a character acts oddly, the first question is "what was the AI actually told?" In DES nobody could answer that. Here it is one tap away, and it is the truth: the viewer does not rebuild the text for show, it keeps the very plan that was written to SillyTavern.

It is also how you see the space limits at work. See [[Space limits]].

## How it works

- Everything DWE adds goes through one place, which builds it, measures it and writes it. That place keeps the plan it wrote. See [[Space limits]] and [[Prompt registry]].
- When SillyTavern has finished building the request for a reply, DWE puts the record together: the plan, what the lorebook pass sent and left out, and the room there was.
- Every piece is then looked for in the finished request. If one is missing, the viewer marks it **Not in the prompt**, so a piece SillyTavern dropped is never shown as sent.
- A dry run (SillyTavern measuring a prompt without sending it) and a background request are not recorded. Only a real reply in a chapter is.
- Sizes are SillyTavern's own token counts for the model in use.
- "About" in front of a number means it is worked out, not counted: the size of the whole prompt is estimated from its length.

## Rules to keep

- The viewer shows what was written, never a fresh rebuild. If the two could differ, it would be worthless for finding out why a character acted off.
- A piece is only called sent when it was found in the finished request, or when that cannot be checked (the text holds a `{{macro}}` SillyTavern fills in).
- The colours of the kinds are fixed, one each, and are only ever shown beside the kind's name. Text is never coloured.
- It is a screen of the app like any other: it has a breadcrumb, and the D button's Worlds line leads up from it.

## Waiting on Dazia

Claude's choices, told to Dazia in the plan and not confirmed:

- **It is a full screen**, not a drawer over the chat. A prompt is long, and a phone has no room for both.
- **It shows the last prompt only.** No history of earlier prompts is kept.
- **The D button and the chapter's options offer it only while a chapter is in play,** because an ordinary chat gets nothing from DWE.

## Known gaps

- Background requests are not shown. A memory update is one: its question to the AI is a request of its own, outside the chat. See [[Canon memory]].
- It shows what DWE added, not the whole prompt. SillyTavern's own prompt viewer shows the rest.
- Lorebook entries from books switched on in SillyTavern itself are SillyTavern's, and are not listed.
- The record is kept in one browser. A reply made on the phone is not in the viewer on the desk.
- Not tried in Dazia's own SillyTavern or on a real phone. See [[Not tried for real yet]].

## Where it lives

`src/promptViewScreens.js` (the markup), `src/promptViewActions.js` (its buttons), `src/promptRecord.js` (the record), `src/promptPipe.js` (keeps it), `prompt-view.css` (its sheet, shared with the Settings section).

## Related

- [[Space limits]]
- [[Prompt registry]]
- [[How lore reaches a reply]]
- [[Who is in the scene]]
- [[Canon memory]]
- [[Items]]
- [[Quests]]
- [[D button]]
- [[Settings]]
