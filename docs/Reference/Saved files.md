---
tags:
  - dwe/reference
status: on main
updated: 2026-12-22
---
# Saved files

Every file DWE writes, where it is, and what is in it. For why they are laid out this way, see [[Storage]].

## In SillyTavern's user files

All in one flat folder, all starting `dwe-`. This is everything DWE owns. Copy these and you have a backup. For one world with everything it uses in a single file, see [[Export and import a world]].

| File | One per | What is in it |
| --- | --- | --- |
| `dwe-world-<id>.json` | World | The whole world: its name, description, look, and every campaign, story and chapter record in it, with each campaign's Scene Zero intros and each story's own intro and quests. See [[Worlds model]]. |
| `dwe-characters.json` | Library | Every character with their versions for campaigns, and the stat list. See [[Character library]], [[Campaign versions]] and [[Stats]]. |
| `dwe-lorebooks.json`, `dwe-lorebook-<id>.json` | The old lorebook library | **No longer written or read.** These are the copies of lorebooks DWE kept before 13 Dec 2026. They were moved to SillyTavern once, and the files stay as a backup until you remove them in [[Settings]]. Someone who starts with DWE now never has them. See [[Moving the old lorebook copies]]. |
| `dwe-items-<campaignId>.json` | Campaign | What the player characters carry in that campaign: a pack for each, the party's stash, and the list of changes replies have made. Written the first time something is carried. See [[Items]]. |
| `dwe-memory-<charId>.json` | Character with any memory | What that character remembers: their past and how they stand with others, in a part for each campaign. A character with no memory has no file. See [[Canon memory]] and [[Memory tab]]. |
| `dwe-worlds.json` | The whole of DWE | The short list of worlds, as in the settings, kept here too so a world made or deleted on one device shows on another (SillyTavern saves its settings whole, and a device's old copy could drop it). See [[Saves across devices]]. |
| `dwe-kept.json`, `dwe-kept-<file>-<a number>.json` | The whole of DWE | Kept copies: the last 5 versions of each world's file and of the character file, each as it was just before it was saved over, and their list. Put one back in Settings › Your data › Kept copies. See [[Saves across devices]]. |
| `dwe-des-kept.json` | The whole of DWE | What [[Copy from DES]] found in DES that has no home here yet, untouched: maps, places, clocks, a world's cast, world news, and DES's own records of its worlds, stories and scenes. Written again on every copy. Nothing reads it yet. |
| `dwe-portrait-<charId>-<n>.<ext>` | Character, or one of their versions | A character's picture. Two versions share a file until one of them changes its own. |
| `dwe-expr-<charId>-<label>-<n>.<ext>` | Mood | A character's picture for one mood. Shared between versions the same way. |
| `dwe-scene-<chapterId>-<a number>.webp` | Scene picture | A picture of the story, drawn in that chapter. The reply it stands under names the file in a hidden tag at its end. Removed by Remove picture and when it is drawn again; a reply that is deleted leaves its file behind. Not in a world's file yet. See [[Scene pictures]]. |

Names use only letters, digits, `_`, `-` and `.`, because SillyTavern refuses anything else. A new picture gets a new name and the old file is removed, so a browser never shows a stale one.

## In SillyTavern's own places

DWE asks SillyTavern to keep these, the way it keeps its own.

| What | Where | What is in it |
| --- | --- | --- |
| **The short list of worlds, and the settings** | SillyTavern's extension settings, under DWE's name | See [[Settings keys]]. |
| **The stage card** | SillyTavern's characters, as `dooms-world-engine-stage.png` | A plain narrator card that every chapter's chat hangs from. See [[Stage card]]. |
| **A chapter's chat** | The stage card's chats, named with the chapter's title and id | The messages, in SillyTavern's own chat format. Its header carries one line of DWE's saying which chapter it is, and one more for memory: how far it has read, and the last eight updates to look over. See [[Playing a chapter]] and [[Memory panel]]. |

| **A ComfyUI workflow you pasted** | SillyTavern's own store of ComfyUI workflows, where its Image Generation extension keeps its own | The workflow as ComfyUI exported it, under the name you gave it. DWE keeps only that name. One that SillyTavern already has under the name is never written over. See [[Image generation]]. |
| **A voice service's key** | SillyTavern's own store of API keys, on the SillyTavern computer, in the slot SillyTavern itself uses for ElevenLabs, for Google and for OpenRouter | The key you typed in Settings under Reading aloud, or the Google key DES kept when you pressed the button for it. DWE hands it over and keeps no copy. It is taken away in SillyTavern's own key manager. See [[Voices]]. |

A chapter's messages are in SillyTavern's chat file and nowhere else. The world's file holds the chapter's record (title, who plays, whether it is finished, and who you brought into or hid from the [[Cast View]]) and the chat's name, never the messages. What the [[Scene tracker]] says is inside the messages themselves, and is not kept anywhere else.

## On the SillyTavern computer

Written by the one-time setup, outside the user files. See [[Server plugin setup]].

| What | Where |
| --- | --- |
| A copy of SillyTavern's settings file from before the setup changed it | Beside `config.yaml`, named `config.yaml.before-dooms-world-engine` |
| The server plugin | SillyTavern's `plugins` folder |

Replies the server plugin is keeping are held in memory only. They are gone when SillyTavern restarts. See [[Server plugin]].

## In the browser

Kept by each browser for itself, not shared between a phone and a desk.

| Key | What it is |
| --- | --- |
| `dwe-d-place` | Where the D button sits on this device. See [[D button]]. |
| `dwe-browser` | A made-up name for this browser, so a reply it started can be found again. See [[Reply pickup]]. |
| `dwe-tab` | The same for this one tab, forgotten when the tab closes. |

## Where you choose

Made only when you ask, and saved by your browser, not by DWE.

| File | What is in it |
| --- | --- |
| `<the world's name>-<the day>.dweworld` | A whole world with its characters, their pictures, its lorebooks and its chapters' chats, as one text file. DWE keeps no copy of it. See [[World file]] and [[Export and import a world]]. |

Bringing such a file in writes the ordinary files above: a world's file, characters, pictures, and a new chat for each chapter. Its lorebooks go to SillyTavern, as books of SillyTavern's own. Characters' memory files are not in a world's file yet.

## SillyTavern's lorebooks

Lorebooks are not DWE's files. They are SillyTavern's own World Info books, kept where SillyTavern keeps them, and DWE keeps only their names in the places that use them. DWE changes one only when you edit, rename or delete it on the [[Lorebooks tab]], when memory writes a story's Canon book, when a world's file brings a book in, and once when the old copies were moved. Always through SillyTavern's own save. See [[Lorebook library]].

## What DWE never writes

- Which of SillyTavern's lorebooks are switched on in its own list.
- A SillyTavern lorebook you did not ask it to change. Nothing writes over one unasked: the one-time move never does, and a world's file does only when you chose "use the file's" and said yes.
- DES's data: its settings, its chats, its cards and its pictures. [[Copy from DES]] only reads them.
- A chat that is not a chapter. [[Make this chat a chapter]] reads the open chat and writes a copy.
- Anything of yours that a world's file would replace, unless you chose that and said yes when asked. A chat and a picture file are never written over at all. See [[Export and import a world]].
- SillyTavern's `config.yaml` or `plugins` folder from the page. Only the setup file, run by hand, does that.
- A voice service's key, anywhere of its own. Not in the settings, not in a world's file, not in an export, not in a file of DWE's. See [[Reading aloud]].
- SillyTavern's own TTS settings. When both would read a reply, DWE says so and leaves SillyTavern's alone.

## What is left behind when you delete

- Deleting a world or a story removes its records. The chapters' **chat files stay** in SillyTavern, under the stage card.
- Deleting a campaign leaves its **items file**. See [[Items]].
- Deleting a character removes its pictures and its memory file. What other characters remember of them stays on their own [[Memory tab]], under "Someone no longer in the Workshop", until it is deleted there.
- Deleting a story leaves its **Canon lorebook** in SillyTavern (it shows on the Lorebooks tab under "Not attached"), and what its characters remember. See [[Canon memory]].
- Deleting a lorebook removes it from SillyTavern, and whatever it was attached to stops using it.
- Putting a file's world in place of yours gives its chapters new chat files. The **earlier chat files stay** in SillyTavern, under the stage card.

## Related

- [[Storage]]
- [[Settings keys]]
- [[Ids, not names]]
