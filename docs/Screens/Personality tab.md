---
tags:
  - dwe/screen
status: on main
since: PR 15
changed: PR 17
updated: 2026-12-14
---
# Personality tab

A tab on every character for how they are and how they talk. The narrator is reminded of it whenever that character comes up, so they stay themselves.

![[workshop-personality-desktop.webp]]

## What it does

Open a character in the [[Workshop]] and pick **Personality**, between Identity and Expressions.

- **Personality:** a short description of how they are. "Dry and guarded. Loyal once won over."
- **Quotes:** things they would say, in their own words, one to a box. **+ Another quote** adds a box; the ✕ beside a box removes it. A character keeps up to 40.
- **Save.** Nothing is written until you press it. Adding or removing a box keeps what you have typed and says "Not saved yet".
- **What the narrator is told:** under the form, the exact text that goes out for this character, as saved.

**While you play.** With each reply, the narrator is given a short note on every Workshop character who is in the scene: their personality, and some of their quotes. See [[Who is in the scene]] for who counts.

- The characters you are playing in that chapter are left out. You play them; the narrator does not.
- A character with nothing written gets no note. With nobody to describe, nothing is sent.
- **Quotes take turns.** Five go out at a time, to start with. A character with more gets the next handful each time you send a message, so over a few replies the narrator hears the whole range.
- The narrator is told the quotes are examples of a voice, not lines to reuse.

**In [[Settings]], under What the narrator is told, in Personalities:** switch the whole thing off, or send fewer or more quotes each time (from 1 to 12).

## Why it's there

Dazia asked on 12 Dec 2026 for a way to make a character's personality stick: a Personality tab with a description and a place for quotes, sent to the model while the character is present.

A long chat drifts. Thirty messages in, a guarded character has turned warm and everyone talks the same way. A short reminder, placed near the end of the chat where the model reads it last, pulls each character back. Quotes do more than a description can, because they show the voice.

It is also the first time an NPC's own words reach the narrator at all. Before this, only the player characters were described. See [[Known gaps]].

## How it works

- Personality and quotes are kept on the character, in the [[Character library]]. They are the only home for how a character is and how they talk.
- **Example lines have moved here.** The Identity tab's "How they speak" box is gone. Lines a character already had there, and the ones [[Copy from DES]] brings, are read as that character's first quotes, one to a line.
- The note goes out as one entry in the [[Prompt registry]], placed inside the chat four messages from the end. Everything said about one character is said under one heading, so the cast is never listed twice.
- "What the narrator is told" on the tab is made by the same code that makes the real prompt, so the two cannot drift apart.
- **A campaign's version has its own personality and quotes.** The tab shows and saves the version whose tile is lit above the tabs, and in a chapter the narrator hears the version that chapter's campaign has, or Base when it has none. See [[Campaign versions]].

## Rules to keep

- A character's personality and quotes are the one home for how they are and how they talk. No second box somewhere else.
- Anything more the narrator should know about a character in the scene (what they remember, who they are to each other) joins the same note, under the same heading. It is not a separate entry. See [[Who is in the scene]].
- The tab does not save as you type. Nothing changes until Save.

## Waiting on Dazia

- Five quotes at a time, and the note placed four messages from the end. Whether those are the best numbers needs play to tell.
- At most eight characters get a note in one reply, the most recently named first.
- A character keeps at most 40 quotes.

## Known gaps

- Not tried in your own SillyTavern, on a real phone, or with a real model. See [[Not tried for real yet]].
- When a reply has no scene block, "in the scene" falls back on "spoke or was named lately", so someone only talked about can get their note sent too. The note tells the narrator that being listed does not mean being present. See [[Scene tracker]].
- A name typed without its capital letter in your own message is not picked up.
- An NPC's long Identity description is still not sent, only their personality and quotes.

## Where it lives

`src/personality.js` (how personality and quotes are kept, which quotes go out, the two choices in Settings), `src/personalityScreens.js` (the tab, and the Settings section), `src/castPrompt.js` (the note the narrator gets), `src/workshop.js` (saving), `src/library.js` (the fields on a character).

## Related

- [[Workshop]]
- [[Campaign versions]]
- [[Who is in the scene]]
- [[Prompt registry]]
- [[Settings]]
