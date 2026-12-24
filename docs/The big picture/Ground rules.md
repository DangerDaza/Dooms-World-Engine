---
tags:
  - dwe/big-picture
status: on main
updated: 2026-12-13
---
# Ground rules

The rules every part of the build follows, each with the reason it exists. The working copy of these rules, with more detail for whoever writes code, is `CLAUDE.md` at the top of the repository. This page explains them.

## Ownership and licence

| Rule | Why |
| --- | --- |
| **Fresh code only.** Never copy files or code from DES or RPG Companion. DES may be read to learn what a feature should do. | So the whole project is Dazia's own, under one closed licence. See [[Why it was rebuilt]]. |
| **One exception: how Doom Scroll looks.** DES's chat styling and its colour choices may be brought over. Before bringing anything more, check in DES's history that the lines are Dazia's. | Dazia made that look themselves. See [[Doom Scroll]]. |
| **Symbols and spheres are drawn for this project.** None comes from an icon set or a picture file. | Same reason: nothing here may come under someone else's licence. See [[Campaign symbols]], [[World spheres]]. |
| **SillyTavern's field names, never its code.** | SillyTavern is AGPL. A file format can be used; code cannot be copied into a closed project. |

## Data

| Rule | Why |
| --- | --- |
| **Every record has its own id, never its name.** | Two things with the same name must never collide, and a rename must never break a link. See [[Ids, not names]]. |
| **One file per world; the settings keep only a short list.** | Dazia asked for a new storage system, nothing like DES's. A settings file full of worlds is slow and fragile. See [[Storage]]. |
| **Characters and lorebooks are libraries beside the worlds.** Nothing owns them. | So every world can use them. See [[Three libraries side by side]]. |
| **Nothing ties a campaign to a character.** No link, no requirement, no assumption. | Dazia's word. See [[World, Campaign, Story, Chapter]]. |
| **No guessing who is played.** A chapter records its players, picked when it starts. | DES guessed, and guessed wrong. |
| **No swapping global stores.** | DES swapped whole stores in and out when you changed world; a mistake there lost data. |
| **Every loader cleans what it reads.** Anything malformed is dropped. | A damaged file must never crash the app or spread. |

## Code

| Rule | Why |
| --- | --- |
| **Pure logic lives in plain modules with no SillyTavern in them.** SillyTavern is reached only in `index.js`, or through small objects passed in. | So it can be tested without a browser, and moved to another platform later. See [[SillyTavern bridge]]. |
| **One prompt registry.** Every piece of text DWE adds to a prompt is one entry in one list. | So one place writes them, one place clears them, and nothing lingers. See [[Prompt registry]]. |
| **One test command:** `npm test`, run before every push. | DES had several, and they were skipped. See [[Tests]]. |
| **No 5,000-line files.** A new section gets its own screens file and its own controller. | DES's big files could not be changed safely. See [[How screens are built]]. |
| **Screens never touch the page or the store.** They are text in, text out. | So they can be tested, and so only a few named files ever touch the page. |
| **Message text reaches the page only through two modules** that escape everything that is not one of their own marks. | So nothing a model or a person writes can become markup. See [[Speaker marks]]. |

## Play

| Rule | Why |
| --- | --- |
| **The chapter view draws from SillyTavern's own list of messages and keeps no copy.** While a reply streams, only the block that changed is replaced. | A second copy drifts, and redrawing on every token is slow. See [[Chapter view]]. |
| **A finished chapter is never SillyTavern's open chat.** It is read from its file. | Hiding the message box over a real chat is not airtight: SillyTavern's own screen, its shortcuts and other extensions could still write to it. See [[Finished chapters]]. |
| **A campaign has one open chapter.** | Dazia's decision. See [[Chapter list]]. |
| **Lorebook text reaches a prompt one way only**, through SillyTavern's lorebook engine. Never switch books on or off in SillyTavern's own list. | One path is easy to reason about, and SillyTavern's own setup is never disturbed. See [[How lore reaches a reply]]. |
| **Lorebooks are SillyTavern's own, linked by name. No copies.** A book is changed only when the person edits it or memory writes a story's Canon book, always through SillyTavern's own save, and only what changed is put into it. | Dazia chose links over copies on 13 Dec 2026. One set of books, the same in SillyTavern's editor and here. See [[Lorebook library]]. |
| **The model is never asked twice for one reply.** | A second request costs money and can produce a different reply behind your back. See [[Replies when the phone locks]]. |
| **A page can't set the server plugin up, and must not try.** | SillyTavern forbids it on purpose. See [[Server plugin setup]]. |

## What you see

| Rule | Why |
| --- | --- |
| **Text shown to you is plain and says what happened and what to do next.** | No codes, no jargon. |
| **Deleting always asks first.** | Nothing is lost by a slip of the finger. |
| **No colour is written anywhere but `theme.css`.** | So a new theme is one block of variables. See [[Theme and accent]]. |
| **The page never scrolls sideways.** A row that needs to scrolls inside itself. | Phones. See [[Campaign cards]]. |
| **The D button is the one floating thing.** A new way into a screen is a line in its menu. | One button, not a crowd of them. See [[D button]]. |
| **DWE's names:** Doom Scroll, Cast View, Workshop. Nothing says "bubble". | Dazia's names. See [[Glossary]]. |

## About this vault

Every change to DWE updates its page here. See [[Keeping this vault current]].

## Related

- [[How the work is done]]
- [[Decision log]]
