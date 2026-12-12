---
tags:
  - dwe/screen
status: on main
since: PR 1
changed: PR 38
updated: 2026-12-12
---
# Campaign screen

Inside a campaign: where you left off, and its stories.

![[campaign-desktop.webp]]

## What it does

Top to bottom:

1. **Where you left off.** When the campaign has an open chapter, a wide strip names it, says which story it is in and when it was last played, with **Continue**. One press and you are back in the chat.
2. **The campaign's description**, which the narrator is told in every chapter of this campaign. **Edit description** changes it.
3. **Lorebooks** attached to this campaign. The books it already gets from its world are shown above them, so you can see the layers. See [[Lorebook layers]].
4. **Stories.** A row for each, with how many chapters it holds. Each row opens its story, and has **Rename** and **Delete**. Delete asks first: "Delete … and everything in it?"
5. **+ New story.** Opens a form: the story's name, how it begins, and who plays. **Start the story** takes you straight into its first chapter. See [[Scene Zero intros]].
6. **Scene Zero intros.** The campaign's list of ways a story can begin. You type them, have one written for you, or copy them from a SillyTavern character.

## Why it's there

A story keeps related chapters together, such as one character's run or one arc. The campaign screen is where those stories are listed.

The intros and the new story form came on 12 Dec 2026, when Dazia asked for scenarios to play through when starting a new story, in place of a character card's intros.

The **Continue** strip came with the chapter list (PR 8). A campaign has only one open chapter, so the campaign can always offer one button that takes you straight back to it.

## How it works

The strip asks the world's data for the campaign's open chapter. There can only be one. See [[Chapter list]] and [[Worlds model]].

## Waiting on Dazia

- The **Continue** strip on this screen was Claude's addition to the approved chapter list.

## Known gaps

- Stories are plain rows. They have not been given a look of their own the way worlds and campaigns have.
- Deleting a story removes its chapter records. The chapters' chat files stay in SillyTavern.

## Where it lives

`src/screens.js` (`renderCampaign`), `src/chapterListScreens.js` (the Continue strip), `src/openingScreens.js` and `src/openingActions.js` (the new story form and the intros), `src/app.js` (rename and delete a story).

## Related

- [[Campaign cards]]
- [[Scene Zero intros]]
- [[Chapter list]]
