---
tags:
  - dwe/reference
status: on main
updated: 2026-12-12
---
# Routes

Every screen in DWE has an address, called a route. A route says which screen, and which world, campaign, story, chapter, character or lorebook it is about, by id. A button that goes somewhere carries the route it leads to.

This page lists every route. For how they are used, see [[How screens are built]] and [[Getting around]].

## The four tabs

| Route | Screen | Page |
| --- | --- | --- |
| `worlds` | The row of spheres. The top of the app. | [[Worlds screen]] |
| `characters` | The Workshop's list of characters. | [[Workshop]] |
| `lorebooks` | The Lorebooks tab, with no book picked. | [[Lorebooks tab]] |
| `settings` | Settings. | [[Settings]] |

## Inside a world

| Route | Also names | Screen | Page |
| --- | --- | --- | --- |
| `world` | the world | A world: its campaigns as cards, its description, its lorebooks. | [[Campaign cards]] |
| `campaign` | the world, the campaign | A campaign: its stories, the Continue strip, its lorebooks. | [[Campaign screen]] |
| `story` | the world, the campaign, the story | A story: its chapter list. | [[Chapter list]] |
| `chapter` | the world, the campaign, the story, the chapter | The chapter view. An open chapter is played; a finished one is read. | [[Chapter view]], [[Finished chapters]] |

## An ordinary chat

| Route | Screen | Page |
| --- | --- | --- |
| `chat` | The chat SillyTavern has open, when it is not a chapter, shown in Cast Chat as it is. | [[How chats open]] |

It names nothing, because it is always whichever ordinary chat SillyTavern has open. It belongs to no world, so it has no breadcrumb; its ‹ leads to Worlds. When SillyTavern no longer has an ordinary chat open, the route leads to the Worlds screen.

## Inside the Workshop

| Route | Also names | Screen | Page |
| --- | --- | --- | --- |
| `character` | the character, and which tab: `sheet`, `personality`, `expressions`, `voice`, `stats` or `lorebooks` | One character. | [[Workshop]], [[Personality tab]] |
| `stats` | | The stat list every character shares. | [[Stats]] |
| `import` | | Import from DES. | [[Import from DES]] |

## Inside Lorebooks

| Route | Also names | Screen | Page |
| --- | --- | --- | --- |
| `lorebook` | the book | The Lorebooks tab with a book picked. | [[Lorebooks tab]] |
| `lore-entry` | the book, the entry | The Lorebooks tab with an entry picked. | [[Lorebooks tab]] |
| `lore-import` | | Import from SillyTavern. | [[Import from SillyTavern]] |

The three Lorebooks routes are one screen. The route says how deep you are, and the sheet shows the panels that fit: all three on a wide screen, the deepest alone on a phone.

## A visit

| Route | Screen | Page |
| --- | --- | --- |
| `adopt-chat` | Make this chat a chapter. | [[Make this chat a chapter]] |

This one is a visit, not a place. DWE never reopens on it, and its Cancel goes back to where it was opened from.

## How a route is used

- **Going somewhere.** A button carries a route. The app reads what that screen needs (a world's file, the character library) and then shows it.
- **The last press wins.** If the reading is slow and another button is pressed meanwhile, the slow screen is dropped.
- **Coming back.** DWE remembers the route it was on when it was closed, and opens there. A chapter that is no longer SillyTavern's open chat falls back to its story, because opening DWE never opens a chat by itself.
- **The D button** leads to five routes by name: `worlds`, `chat` (as "Show this chat in Cast Chat"), `adopt-chat`, `characters` (as "Workshop") and `settings`. See [[D button]].
- **A chat coming up by itself.** When SillyTavern opens a chat and DWE is not up, DWE may come up on the `chapter` or the `chat` route by itself. See [[How chats open]].

## Rules to keep

- A new screen is a new route, a line in `src/screens.js`, and a line of dispatch in `src/app.js`. Nothing more in the shared files.
- A new screen gets a line in the button test's list of screens. See [[Tests]].
- A route names things by id, never by name. See [[Ids, not names]].
- A new route gets a line on this page.

## Related

- [[Getting around]]
- [[How screens are built]]
- [[File map]]
