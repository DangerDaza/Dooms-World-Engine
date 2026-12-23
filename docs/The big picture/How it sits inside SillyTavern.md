---
tags:
  - dwe/big-picture
status: on main
updated: 2026-12-13
---
# How it sits inside SillyTavern

DWE is an extension. It runs in SillyTavern's page and uses SillyTavern as its engine. Dazia chose this on 10 Dec 2026: a full-screen mode over SillyTavern first, a pop-out window maybe later, and no standalone page.

```mermaid
flowchart TD
    You --> DWE[Dooms World Engine: the screens you see]
    DWE --> Bridge[One object that talks to SillyTavern]
    Bridge --> ST[SillyTavern: chats, prompts, lorebook matching, the model]
    ST --> Model[The AI model]
    DWE --> Files[DWE's own files in SillyTavern's user files]
```

## Who does what

| Job | Done by |
| --- | --- |
| Finding and entering a chat (worlds, campaigns, stories, chapters) | DWE |
| Keeping worlds and characters | DWE, in its own files. See [[Storage]]. |
| Keeping lorebooks | SillyTavern. They are its own World Info books; DWE lists them, edits them when you ask, and keeps only which places use which. See [[Lorebook library]]. |
| Drawing the chat while you play | DWE. See [[Chapter view]] and [[Doom Scroll]]. |
| Keeping the chat's messages and saving them | SillyTavern. A chapter is one of its chat files. See [[Stage card]]. |
| Building the prompt and talking to the model | SillyTavern. DWE adds its pieces of text through one list. See [[Prompt registry]]. |
| Choosing which lorebook entries matter for a reply | SillyTavern's lorebook engine, handed the books attached to the chapter. See [[How lore reaches a reply]]. |
| Send, stop, regenerate, swipe, continue, edit, delete | SillyTavern's own functions, called by DWE. |
| Keeping a reply alive when the page goes away | DWE's [[Server plugin]], which SillyTavern loads. |

## Why it is split this way

- **Nothing is done twice.** SillyTavern already builds prompts, matches keywords and saves chats well. Doing those again would mean two copies that drift apart.
- **Everything that works in SillyTavern keeps working.** Connections, presets, slash commands and other extensions still act on the chat, because it is a real SillyTavern chat.
- **DWE could move later.** Its working parts never mention SillyTavern. See [[SillyTavern bridge]] and [[Why it was rebuilt]].

## What you see of SillyTavern

- **In Doom Scroll, its top bar.** Every chat opens in Doom Scroll, which stands where SillyTavern's chat area was. The bar above it is SillyTavern's own and keeps working: the model connection, presets, extensions and the rest open over Doom Scroll. See [[How chats open]].
- **On DWE's other screens, nothing.** Worlds, the Workshop, Lorebooks and Settings cover the whole page. SillyTavern's popups and notices still show on top. See [[Full-screen shell]].
- ✕ or Escape on those screens leads back to the chat. With no chat open it shows SillyTavern, exactly as it was.
- SillyTavern's own chat screen is still there when asked for: the last line of the [[D button]]'s menu. While a chapter's chat is open on it, a small **Chapter** button there leads back to the chapter view.
- DWE does not follow SillyTavern's theme. Only its text size. See [[Theme and accent]].

## Ways in

- The [[D button]] at the edge of the screen.
- SillyTavern's Extensions menu (the magic wand): **Dooms World Engine**.

## What it needs from SillyTavern

The whole list of what a player brings, SillyTavern's settings included, is on [[What you bring and what DWE does]]. In short:

- SillyTavern 1.13.2 or newer for lorebooks to reach replies. Older ones cannot take entries from an extension, and the Lorebooks screens say so.
- The tests run against SillyTavern 1.19.1.
- For replies that survive a locked phone: server plugins switched on, once, on the SillyTavern computer. See [[Server plugin setup]].

## The licence line

SillyTavern is under the AGPL licence. DWE uses SillyTavern's field names as a file format (for chat files and lorebook entries) and calls the functions it offers to extensions. It never copies SillyTavern's code. See [[Ground rules]].

## Related

- [[What you bring and what DWE does]]
- [[SillyTavern bridge]]
- [[Playing a chapter]]
