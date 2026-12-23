---
tags:
  - dwe/big-picture
status: on main
updated: 2026-12-12
---
# Why it was rebuilt

DWE exists because Dazia chose to start again instead of carrying Doom's Enhancement Suite (DES) forward. There were three reasons.

## 1. To be the sole creator

DES grew out of another project (RPG Companion, under the AGPL licence) and took in code from outside contributors. Those parts belong to their authors. Dazia wants a project that is theirs alone, under a closed licence. The only clean way to get there is to write every line fresh.

That is why the first of the [[Ground rules]] is **fresh code only**: DES may be read to learn what a feature should do, and then the feature is written anew. Nothing is copied.

One exception, by Dazia's word:

> [!quote] Dazia, 10 Dec 2026
> "The presentation of the bubble chat was solely mine in DES you can copy that part over. like the styling"

So the look of DES's chat came across, and only that. See [[Doom Scroll]].

## 2. To leave DES's problems behind

Dazia did not want DES's old issues carried into the new build. Two were named as the worst:

- **Replies stopped when the phone screen locked or closed.** Answered by [[Replies when the phone locks]].
- **The chat only showed a message after the reply had finished.** Answered by [[Doom Scroll]], which draws while the reply streams.

And the ones that made DES hard to work on:

| In DES | In DWE | Where |
| --- | --- | --- |
| Data was kept under names, so two things with one name collided, and a rename broke links. | Every record has its own id. | [[Ids, not names]] |
| Worlds lived inside the extension's settings, and stores were swapped in and out as you moved between them. | One file per world; the settings keep only a short list. Nothing is swapped. | [[Storage]] |
| The code guessed which character you were playing. | A chapter records who plays it, picked when it starts. | [[Starting a chapter]] |
| Files of 5,000 lines. | Each section has its own small screens file and its own controller. | [[How screens are built]] |
| Many places wrote into the prompt. | One prompt registry. | [[Prompt registry]] |
| Several test commands. | One: `npm test`. | [[Tests]] |

What was deliberately not brought over is on [[Left behind from DES]].

## 3. To be able to leave SillyTavern one day

Dazia feels the SillyTavern community is shrinking and wants to be able to reach other platforms later. The plan is a core that knows nothing about SillyTavern, with a thin layer for each platform.

That is why the working parts of DWE are plain modules with no SillyTavern in them, and SillyTavern is reached in one place only. See [[SillyTavern bridge]]. For now SillyTavern is the only platform, and DWE runs as a full-screen view over it, which Dazia chose over a pop-out window or a standalone page.

## Related

- [[What Dooms World Engine is]]
- [[Ground rules]]
- [[Decision log]]
