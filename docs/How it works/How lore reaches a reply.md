---
tags:
  - dwe/how-it-works
status: on main
since: PR 2
changed: PR PRNUM
updated: 2026-12-12
---
# How lore reaches a reply

How the open chapter's lorebooks get in front of the AI.

## What it does

Each time SillyTavern is about to make a reply, it gathers lorebook entries and scans the recent chat for their keywords. At that moment DWE hands it the entries of the open chapter's books. SillyTavern then does what it always does: picks the entries that matter, respects budgets and the other settings, and puts the text in the prompt.

```mermaid
flowchart LR
    A[SillyTavern is about to reply] --> B[It gathers lorebook entries]
    B --> C[DWE adds the open chapter's entries]
    C --> D[SillyTavern matches keywords and budgets]
    D --> E[The text goes in the prompt]
```

A chat that is not a chapter gets nothing from DWE.

## Why it's there

DWE keeps its own lorebooks, but it does not have its own keyword matcher. SillyTavern's lorebook engine already handles keywords, second keyword lists, budgets, recursion, chance, timing and more. Handing it the entries means all of that works exactly as it does in SillyTavern, with no second copy to keep in step.

DES did it differently: it switched books on and off in SillyTavern's own list as you moved between scenes. That changed your SillyTavern setup behind your back and went wrong when something was interrupted. DWE never touches that list.

## How it works

- SillyTavern (1.13.2 and newer) announces the moment it has gathered entries and lets an extension add to them before it scans. DWE listens for that.
- DWE works out the open chapter's books in layer order: world, campaign, story, then the players. See [[Lorebook layers]].
- Only switched-on entries are handed over. In SillyTavern they show under the book's name followed by "(Dooms World Engine)".
- A book that was copied from a SillyTavern lorebook which is itself switched on in SillyTavern is left out, so nothing is told twice.
- A linked book that has since been deleted is simply not there.
- A story's Canon lorebook, which memory writes, is attached to the story, so it is handed over like any other book: its history entries always, its canon entries when their keywords come up. See [[Canon memory]].
- If anything goes wrong while gathering, the reply goes ahead without DWE's lore. A reply must never fail over lorebooks.

## Rules to keep

- This is the **only** way lorebook text reaches a prompt.
- Never switch books on or off in SillyTavern's own list.
- Never write SillyTavern's lorebook files.
- Hand the entries over fresh for each reply.

## Waiting on Dazia

- That SillyTavern's engine picks which entries reach the AI. Dazia was asked and never answered. A matcher of DWE's own is not built.

## Known gaps

- Books switched on in SillyTavern itself still apply in chapters, on top of DWE's.
- There is no view of which entries were used in the last reply.
- On a SillyTavern older than 1.13.2 nothing is handed over. The Lorebooks screens say so.

## Where it lives

`src/lorePlay.js` (gathers the open chapter's books), `src/lorebookSillyTavern.js` (turns them into what SillyTavern takes), `src/lorebookLinks.js` (which books), `src/sillytavern.js` (listens for the moment). Wired in `index.js`.

## Related

- [[Lorebook layers]]
- [[Lorebook library]]
- [[How it sits inside SillyTavern]]
