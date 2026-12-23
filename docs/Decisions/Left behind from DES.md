---
tags:
  - dwe/decisions
status: on main
updated: 2026-12-18
---
# Left behind from DES

What Doom's Enhancement Suite had that DWE deliberately does not, and what DWE has not rebuilt yet. The two are different, and this page keeps them apart.

For why DWE was started again at all, see [[Why it was rebuilt]].

## Left behind on purpose

**The code itself.** Every line of DWE is written fresh. DES may be read to learn what a feature should do; nothing is copied. The one exception is the look of DES's chat, which is Dazia's own work. See [[Ground rules]] and [[Doom Scroll]].

**DES's old issues.** Dazia did not want them carried over. DWE's faults are its own, on [[Known gaps]].

**The ways DES was built** that made it hard to work on:

| DES | DWE |
| --- | --- |
| Data kept under names. | [[Ids, not names]]. |
| Worlds inside the extension's settings, and stores swapped as you moved. | One file per world. See [[Storage]]. |
| Guessing who you are playing. | A chapter records who plays it. See [[Starting a chapter]]. |
| Very long files. | Small files, one pair per section. See [[How screens are built]]. |
| Many places writing into the prompt. | One [[Prompt registry]]. |
| Several test commands. | One. See [[Tests]]. |
| Panels laid over SillyTavern's chat. | A full-screen app with its own chapter view. See [[Full-screen shell]]. |
| Chat drawn after the reply finished. | Drawn while it streams. See [[Chapter view]]. |
| Replies lost when the phone locked. | Kept going on the server. See [[Replies when the phone locks]]. |

**From the Workshop** (Dazia, 10 Dec 2026): knives are not brought over. LoRAs were left behind the same day and came back on 14 Dec 2026, with [[Image generation]]. Still left behind are the "played on these cards" list and the linked persona, which DWE has no use for: a chapter says who plays it.

**From the chat's look:** DES's five other chat setups and its size and spacing sliders. Only the main look came over, as rows or cards. This one was Claude's choice and is on [[Waiting on Dazia]].

**DES's lorebook folders, as folders you make yourself.** DWE sorts SillyTavern's books into folders too, but the folders are the places a book is attached to (a world, its campaigns and stories, the characters), not libraries you file books into by hand. And where DES switched a folder's books on and off in SillyTavern's own list, DWE hands a chapter's books over one reply at a time and never touches that list. Dazia approved the folders on 13 Dec 2026. See [[Lorebooks tab]].

**From the dice:** DES had the model ask for a roll through a separate tool call, and made one more call to have the AI rate how hard a task was. In DWE the narrator writes the call into its reply and names the difficulty there, so neither is needed. Claude's choice, on [[Waiting on Dazia]]. See [[Dice]].

**Scenes, by name.** DES's scenes are DWE's chapters. A story groups them. See [[World, Campaign, Story, Chapter]].

## Not rebuilt yet

DES had these. DWE will, or may; none is on main. Details on [[Coming next]].

| DES had | In DWE |
| --- | --- |
| The present characters panel | The [[Cast View]]. On main, written fresh, with a [[Scene tracker]] behind it. |
| Inventory | [[Items]], written fresh: a pack for each player character and a stash for the party, kept with the campaign. On main. |
| Dice | On main, written fresh: checks and saving throws. See [[Dice]]. Casting, talents and NPC tiers are not rebuilt. |
| Quests | Rebuilt fresh, and on main: see [[Quests]]. Quest ideas on request are not rebuilt yet. |
| Canon memory (the rolling memory) | [[Canon memory]], rebuilt with relationships: history and canon in a lorebook for the story, facts and relationships with each character. On main. |
| A character's version per campaign | Back, as [[Campaign versions]], with nothing swapped behind your back. On main. |
| Relationships | Being overhauled. The first part is on main: memory tracks how characters stand with each other, on the [[Memory tab]]. The old text is kept on imported characters and stands in until memory or you write something newer. |
| The scene opening generator | Built, written fresh: **Write one for me** under every box an intro is typed in. See [[Scene Zero intros]]. |
| Reading aloud | Back, written fresh, with ElevenLabs added: see [[Reading aloud]]. Each character in their own voice whenever they speak, a Narrator for the rest. The voices made with Google in DES play here. Designing or cloning a voice inside DWE is not rebuilt yet, and DES's one delivery note for every voice was not brought. On main. |
| Image generation | Back, written fresh, for portraits: see [[Image generation]]. The same two sources (SillyTavern's Image Generation, or ComfyUI with your own workflow), LoRAs for each character, and one page in Settings. Scene pictures are back too ([[Scene pictures]]), and a missing portrait is drawn by itself once switched on ([[Missing portraits]]). Portraits drawn again when a look changes, and pictures of places and maps, are not rebuilt yet. On main. |
| Example lines on a character | Now quotes on the [[Personality tab]], and sent to the narrator. On main. |
| The map, places and clocks of a world | No home in DWE yet. [[Copy from DES]] saves them untouched in a holding file, to fill from later. |
| World news and hooks | No home in DWE yet. Saved in the same holding file. |
| The canon ledger and continuity | The ledger is copied into the story's Canon lorebook, and a story's continuity book is attached to the story. See [[Copy from DES]] and [[Canon memory]]. |

## What can be brought across today

- **Everything DES holds, in one step:** [[Copy from DES]] brings the Workshop's characters with their pictures, moods, voice, stats, LoRAs and campaign versions; how image generation was set; the voices you made with Google in DES, and how you had reading aloud set; campaigns, stories and scenes as campaigns, stories and chapters, with every chat copied; the lorebooks DES used; and what each story carried (items, quests, the canon ledger). It shows what would come before it writes anything.
- **Lorebooks:** nothing to bring. Every lorebook SillyTavern has, DES's Lore Library books among them, is on the [[Lorebooks tab]] as it is.
- **One chat:** [[Make this chat a chapter]] copies the chat that is open into a chapter.

In every case DES and SillyTavern are only read. Nothing is moved and nothing is written back.

## Related

- [[Why it was rebuilt]]
- [[Decision log]]
- [[Coming next]]
