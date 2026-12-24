---
tags:
  - dwe/reference
status: on main
updated: 2026-12-19
---
# Settings keys

What DWE keeps in SillyTavern's extension settings, and in the browser. The Settings screen itself is on [[Settings]].

## In SillyTavern's settings

All under one name, `doomsWorldEngine`, in SillyTavern's extension settings. SillyTavern saves these with its own settings, so they follow you to every device that reaches the same SillyTavern.

| Key | What it holds | Values | Set from | Page |
| --- | --- | --- | --- | --- |
| `v` | The version of this layout. | `1` | DWE itself | [[Storage]] |
| `worlds` | The short list of worlds. One line each: id, name, when it was last changed, how many campaigns, stories and chapters it holds, and its look (`type`, `colours`, `seed`). Enough to draw the Worlds screen without opening a world's file. | A list | Making, changing or deleting a world | [[Storage]], [[World spheres]] |
| `marking` | How the narrator is asked to mark who is speaking. | `names`, `colours` or `both` (the start, and what nothing saved means) | Settings, Doom Scroll ("Who is speaking"), and the chapter's ⋯ options | [[Speaker marks]] |
| `look` | How Doom Scroll lays out a message. | `rows` (the start) or `cards` | Settings, Doom Scroll ("Rows or cards"), and the chapter's ⋯ options | [[Doom Scroll]] |
| `accent` | The accent colour. | `gold` (the start), `crimson` or `violet` | Settings, Look | [[Theme and accent]] |
| `lastChat` | The last chat used, so it can be opened again when the page loads: `key` (which chat it was), and how to open it again: `ref` (the world, campaign, story and chapter, for a chapter), `card` (the character's file, for an ordinary chat) or `group` (the group's id, for a group chat). | Empty at the start | DWE itself, each time SillyTavern opens a chat that Doom Scroll can show | [[How chats open]] |
| `replies` | Two switches: `keep` (replies keep going when the page goes away) and `awake` (the screen stays on while a reply is written). | Both on at the start | Settings, Phone and controls | [[Replies when the phone locks]], [[Screen awake]] |
| `authorNotes` | The Author's Note presets (`presets`: each with its `id`, `name`, `text`, and `always`, whether a new chapter starts with it in its note). | One preset, "Do not parrot the user." | Settings, What the narrator is told, and a chapter's Note button | [[Author's Note presets]] |
| `personality` | Whether personalities and quotes are sent (`on`), and how many quotes go out each time (`quotes`). | On, and 5, at the start. From 1 to 12. | Settings, What the narrator is told | [[Personality tab]] |
| `castView` | The scene tracker's choices: `from` (whether the narrator keeps the tracker), `scene` (the facts of the scene it is asked for) and `person` (the details of each character). | `tracker` at the start, or `chat` for off. The lists start as time, date, weather, place and mood, doing, wearing, thinks; your own are kept as you typed them. | The scene's sheet in the Cast View; the switch is in Settings too, under Playing a chapter | [[Scene tracker]] |
| `items` | Whether items are tracked (`on`), whether the narrator may record changes (`narrator`), whether a short notice says what changed (`notices`), and how many boxes a pack and the stash have (`packSlots`, `stashSlots`). | All three on, 16 and 8, at the start. | Settings, Playing a chapter | [[Items]] |
| `dice` | The rules of the dice: on or off (`on`), whether the narrator may call for rolls (`narrator`) and for characters other than the players (`others`), how often (`often`), whether its reply carries on after a roll (`carryOn`), whether a natural 20 and 1 decide (`crits`), what being practised adds (`proficiency`), the number behind each difficulty word (`dc`) and the usual difficulty (`usual`). | All on at the start; `sparingly`; 2; 10, 15, 20, 25, 30; `medium` | Settings, Playing a chapter | [[Dice]] |
| `memory` | Whether memory updates run (`on`), after how many messages (`every`), and how many of the latest messages each one reads (`read`). | On, 10 and 20 at the start. From 2 to 200 each. | Settings, What the narrator is told | [[Canon memory]] |
| `dButton` | One switch: `hidden`. | Shown at the start | Settings, Phone and controls | [[D button]] |
| `gestures` | Two switches: `knock` (three quick taps open the D button's menu) and `swipes` (the two side pages in a chapter on a phone). | Both on at the start | Settings, Phone and controls | [[Phone gestures]] |
| `voice` | Reading aloud's choices: whether anything is read (`on`), whether new replies are read by themselves (`auto`) and from while they are still being written (`stream`), whether your own messages are read (`own`), the speed (`speed`), the most lines read by themselves in one visit (`cap`), the Narrator's voice and its note (`narrator`), which service reads Google's standard voices first (`via`), the model picked for ElevenLabs and for Google (`models`), the voices made with Google in DES as names and ids (`made`), and whether DES's Google key was handed to SillyTavern from here (`desKeyGiven`: only that it was). **Never a key.** | Off at the start. Once on: read by themselves, not while written, not your own, normal speed, 300 lines, Google first. | Settings, Reading aloud; `made` by [[Copy from DES]] | [[Reading aloud]], [[Voices]] |
| `images` | Image generation's choices: where pictures come from (`source`), the ComfyUI connection (`comfy`: its address, the workflow's name, steps, CFG, sampler, scheduler, the model, CLIP and VAE when a workflow asks for them, and how long a picture is waited for), how a portrait is made (`portrait`: its shape, the style words, the words kept out, the LoRAs every portrait gets, and whether a missing portrait is drawn by itself (`auto`)), and scene pictures (`scene`: the same four, and whether one is drawn by itself (`on`), after how many replies (`every`), how many messages the description is written from (`read`), what is asked of every description (`guide`), and whether the LoRAs of the characters in the scene go in (`cast`)). **Never a key.** | SillyTavern's Image Generation at the start; a square portrait; 25 steps, CFG 7, euler, normal, 180 seconds. Missing portraits: not by themselves. Scene pictures: not by themselves, every 5 replies, 12 messages read, wide, the characters' LoRAs in. | Settings, Image generation; [[Copy from DES]] | [[Image generation]], [[Missing portraits]], [[Scene pictures]], [[How a picture is made]] |
| `limits` | Whether each kind of DWE's text is held to a share of the room in a prompt (`on`), and the shares (`shares`: a percentage for `setting`, `personality`, `relationships`, `canon`, `lorebooks`, `trackers` (items and quests) and `other`). | On at the start, with 10, 8, 7, 10, 10, 7 and 3. Each from 0 to 90. | Settings, What the narrator is told | [[Space limits]] |
| `desCopy` | Two times kept by [[Copy from DES]]: when settings were last copied (`settingsAt`), so the tick box starts unticked after the first time, and when the holding file was last saved (`keptAt`). | Empty until the first copy | DWE itself, when a copy runs | [[Copy from DES]] |
| `lorebookMove` | How the one-time move of the old lorebook copies stands: whether it is done (`done`), when (`at`), whether its note on the Lorebooks tab was put away (`seen`), what became of each book (`report`, emptied once seen), and its counts (`books`, `links`, `dropped`, `unread`). | Empty until DWE first starts after the update | DWE itself | [[Moving the old lorebook copies]] |
| `nameBefore` | The name SillyTavern had for you before a chapter put the player's name in its place, so it can be put back. | A name, or empty | DWE itself, on entering and leaving a chapter | [[Playing a chapter]] |

That is the whole of it. Worlds, characters and what is carried are **not** in the settings; they are files. Lorebooks are SillyTavern's own. The keys for the voice services are **not** in the settings either: SillyTavern keeps them with its other API keys. Nor is a ComfyUI workflow: only its name is kept, and the workflow itself is with SillyTavern's own. See [[Saved files]].

Settings saved between PR 20 and PR 35 may still hold `opensIn`, the three-way choice of how chats open. It is no longer read or written, and does no harm.

## In the browser

Each browser keeps these for itself. They are not shared between a phone and a desk, on purpose.

| Key | Kept until | What it holds | Page |
| --- | --- | --- | --- |
| `dwe-d-place` | You clear the browser's data | Which edge the D button is on and how far down. | [[D button]] |
| `dwe-cast-open` | You clear the browser's data | Whether the Cast View is folded away on this device, and whether "Earlier in this chapter" is open. | [[Cast View]] |
| `dwe-last-prompt` | The next reply in a chapter replaces it | What DWE added to the last prompt, for the prompt viewer to show after the page is reloaded. | [[Prompt viewer]] |
| `dwe-browser` | You clear the browser's data | A made-up name for this browser. | [[Reply pickup]] |
| `dwe-tab` | The tab is closed | A made-up name for this tab. | [[Reply pickup]] |

## Why so little is kept here

DES kept its worlds inside the extension's settings, which grew without end and had to be swapped about. DWE keeps only a short list and a handful of switches there, so the settings stay small and load at once. See [[Why it was rebuilt]].

## Rules to keep

- A new setting joins the section of the Settings screen it belongs to, and gets a line on this page that names the section.
- Anything that grows (a list of things you make) is a file, not a setting.
- Something a phone and a desk would want different goes in the browser, not the settings.

## Related

- [[Settings]]
- [[Saved files]]
