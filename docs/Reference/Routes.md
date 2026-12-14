---
tags:
  - dwe/reference
status: on main
updated: 2026-12-14
---
# Routes

Every screen in DWE has an address, called a route. A route says which screen, and which world, campaign, story, chapter, character or lorebook it is about, by id (a lorebook by its name, since it is SillyTavern's book, and an entry by its number in the book). A button that goes somewhere carries the route it leads to.

This page lists every route. For how they are used, see [[How screens are built]] and [[Getting around]].

## The four tabs

| Route | Screen | Page |
| --- | --- | --- |
| `worlds` | The row of spheres. The top of the app. | [[Worlds screen]] |
| `characters` | The Workshop's list of characters. | [[Workshop]] |
| `lorebooks` | The Lorebooks tab, with no book picked. | [[Lorebooks tab]] |
| `settings` | Settings. | [[Settings]] |

## A page of Settings

| Route | Also names | Screen | Page |
| --- | --- | --- | --- |
| `settings` | `section`: `images` | The Image generation page. Reached from its block on the Settings screen, and from the line under a character's picture and on the Expressions tab in the Workshop. Its crumb leads back to Settings. | [[Image generation]] |

A section of Settings that other screens lead to gets a page this way: the same route with the section's name. Without a name it is the Settings screen itself.

## Inside a world

| Route | Also names | Screen | Page |
| --- | --- | --- | --- |
| `world` | the world | A world: its campaigns as cards, its description, its lorebooks. | [[Campaign cards]] |
| `campaign` | the world, the campaign | A campaign: its stories, the Continue strip, its lorebooks, the new story form and its Scene Zero intros. | [[Campaign screen]], [[Scene Zero intros]] |
| `story` | the world, the campaign, the story | A story: its chapter list. | [[Chapter list]] |
| `chapter` | the world, the campaign, the story, the chapter | The chapter view. An open chapter is played; a finished one is read. | [[Chapter view]], [[Finished chapters]] |

## Inside the Workshop

| Route | Also names | Screen | Page |
| --- | --- | --- | --- |
| `character` | the character, which tab (`sheet`, `personality`, `expressions`, `voice`, `stats`, `lorebooks` or `memory`), and which version: a campaign, or none for Base | One character, as that version has them. | [[Workshop]], [[Personality tab]], [[Campaign versions]], [[Memory tab]] |
| `stats` | | The stat list every character shares. | [[Stats]] |

## Inside Lorebooks

| Route | Also names | Screen | Page |
| --- | --- | --- | --- |
| `lorebook` | the book | The Lorebooks tab with a book picked. | [[Lorebooks tab]] |
| `lore-entry` | the book, the entry | The Lorebooks tab with an entry picked. | [[Lorebooks tab]] |

The three Lorebooks routes are one screen. The route says how deep you are, and the sheet shows the panels that fit: all three on a wide screen, the deepest alone on a phone.

## A SillyTavern chat

| Route | Screen | Page |
| --- | --- | --- |
| `chat` | The ordinary chat SillyTavern has open, in Cast Chat, as it is. It names nothing: it is always the chat that is open now. With no ordinary chat open, it leads to Worlds. | [[Ordinary chats in Cast Chat]] |

## Copying from DES

| Route | Screen | Page |
| --- | --- | --- |
| `des-copy` | Copy from DES: what a copy would bring, then the copy itself. Reached from "Copy from DES" on the Worlds screen and on the Workshop's list. Its way up is Worlds. | [[Copy from DES]] |

## A world's file

| Route | Also names | Screen | Page |
| --- | --- | --- | --- |
| `world-export` | the world | Export: what will be in the world's file, and the button that saves it. Reached from a world's Export button on the Worlds screen. | [[Export and import a world]] |
| `world-import` | | Import: pick a file, read what bringing it in would do, then bring it in. Reached from "Import a world" on the Worlds screen. | [[Export and import a world]] |

## The last prompt

| Route | Screen | Page |
| --- | --- | --- |
| `prompt` | The prompt viewer: what DWE added to the last prompt. It names nothing: it always shows the newest record. | [[Prompt viewer]] |

## A visit

| Route | Screen | Page |
| --- | --- | --- |
| `adopt-chat` | Make this chat a chapter. | [[Make this chat a chapter]] |

This one is a visit, not a place. DWE never reopens on it, and its Cancel goes back to where it was opened from.

## How a route is used

- **Going somewhere.** A button carries a route. The app reads what that screen needs (a world's file, the character library) and then shows it.
- **The last press wins.** If the reading is slow and another button is pressed meanwhile, the slow screen is dropped.
- **Coming back.** DWE remembers the route it was on when it was closed, and opens there. A chapter that is no longer SillyTavern's open chat falls back to its story, because opening DWE never opens a chat by itself.
- **The D button** leads to six routes by name: `worlds`, `characters` (as "Workshop"), `settings`, `adopt-chat`, the open chat in Cast Chat (the chapter in play or `chat`, as "Show this chat in Cast Chat" or "Back to the chat") and `prompt` (as "Prompt viewer", while a chapter is in play). See [[D button]].
- **A chat opening in SillyTavern** brings a route up by itself: the chapter in play, or `chat`. Only when DWE is down and SillyTavern's own screen was not asked for. See [[How chats open]].
- **Two routes stand under SillyTavern's top bar,** with only its chat area hidden: `chapter` and `chat`. Every other route covers the whole page. See [[Full-screen shell]].
- **✕ and Escape** on a route that covers the whole page lead to the open chat's route when SillyTavern has a chat that Cast Chat can show.

## Rules to keep

- A new screen is a new route, a line in `src/screens.js`, and a line of dispatch in `src/app.js`. Nothing more in the shared files.
- A new screen gets a line in the button test's list of screens. See [[Tests]].
- A route names things by id, never by name. See [[Ids, not names]].
- A new route gets a line on this page.

## Related

- [[Getting around]]
- [[How screens are built]]
- [[File map]]
