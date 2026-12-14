---
tags:
  - dwe/how-it-works
status: on main
since: step 2b
changed: PR 46
updated: 2026-12-14
---
# SillyTavern bridge

The few places where DWE touches SillyTavern, and why there are so few.

## What it does

Everything DWE asks of SillyTavern goes through one object. The rest of the code is handed that object and never touches SillyTavern itself.

| Asked of SillyTavern | For |
| --- | --- |
| Make the stage card; write, open, read and close a chat | [[Stage card]], [[Playing a chapter]], [[Finished chapters]] |
| Set the user's name | Playing under the player characters' names |
| Add prompt text | [[Prompt registry]] |
| The open chat's messages, and send, stop, regenerate, swipe, continue, edit, delete | [[Chapter view]] |
| Tell me when a chat opens, when a reply starts and ends | [[Playing a chapter]], [[Replies when the phone locks]] |
| Tell me when you have finished starting; say whether your own Auto-load Last Chat will open a chat; open a character's or a group's latest chat | [[How chats open]] |
| Tell me when you become connected to a model | [[Reply pickup]] |
| Let me add lorebook entries before you scan | [[How lore reaches a reply]] |
| Ask the model a question outside the chat; keep a small note with the open chat | [[Canon memory]], [[Scene Zero intros]] (an intro written for you) |
| List, read, save, make and remove your own lorebooks (your World Info books), through your own functions for them; say which are switched on in your own list, and which your characters and personas link | [[Lorebook library]], [[Lorebooks tab]] |
| Tell me when a lorebook was saved, by you or by me | [[Lorebook library]] |
| List a character's mood pictures | [[Copy from DES]] |
| A card's name and description, and a chat on any card, only read | [[Copy from DES]] |
| The list of your characters, and one character's first message and alternate greetings, only read | [[Scene Zero intros]] |
| Say whether your Image Generation extension is loaded and which service it is set to, and have it make one picture quietly | [[Image generation]], [[How a picture is made]] |
| Read and write a file in the user files | [[Storage]] |

`index.js` is the entry point. It is the only file that reaches for SillyTavern directly: it builds every part, hands each one what it needs, and wires them together.

## Why it's there

Two reasons, both from [[Why it was rebuilt]]:

- **Testing.** A module that never mentions SillyTavern can run under Node in a test, with a small pretend object standing in. That is how most of DWE is tested without a browser.
- **Moving later.** Dazia wants to be able to reach other platforms. If SillyTavern is behind one object, another platform is another object with the same jobs, not a rewrite.

DES reached into SillyTavern from everywhere, which made it impossible to test and impossible to move.

## How it works

- The chapter view's access to the open chat is its own small part of the bridge. It hands out SillyTavern's own list of messages, never a copy, and every action calls SillyTavern's own function for it. So prompt building, slash commands, saving and events all happen as they do on SillyTavern's own screen.
- Editing a message does what SillyTavern's own edit does: changes the text, tells SillyTavern's other parts it changed, and saves the chat.
- Deleting uses SillyTavern's own delete when its screen holds the message. For an older one that its screen has not drawn, the message is taken out of the list, the chat is saved, and SillyTavern reads the chat again so its screen matches.
- Where a SillyTavern feature is missing (an older version), the bridge says so and the feature that needed it explains itself on screen.
- A few parts ask SillyTavern's server directly, with SillyTavern's own request headers handed to them: the voice services, and ComfyUI for pictures (SillyTavern's own ComfyUI routes and its store of workflows). Each is handed the way to fetch, so it still runs in a test.

## Rules to keep

- Pure logic lives in plain modules with no SillyTavern imports.
- SillyTavern is reached through its `getContext()` in `index.js` only, or through small objects passed in.
- Anything that asks the model for text goes through SillyTavern's own routes. Don't add another way of sending.

## Where it lives

`index.js` (the wiring), `src/sillytavern.js` (the one object), `src/stChat.js` (the open chat), `src/store.js` (the real disk).

## Related

- [[How it sits inside SillyTavern]]
- [[How screens are built]]
- [[Tests]]
