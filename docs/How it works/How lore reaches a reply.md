---
tags:
  - dwe/how-it-works
status: on main
since: PR 2
changed: PR 40
updated: 2026-12-19
---
# How lore reaches a reply

How the open chapter's lorebooks get in front of the AI.

## What it does

Each time SillyTavern is about to make a reply, it gathers lorebook entries and scans the recent chat for their keywords. At that moment DWE hands it the books attached to the open chapter, for that one reply. SillyTavern then does what it always does: picks the entries that matter, respects budgets and the other settings, and puts the text in the prompt.

```mermaid
flowchart LR
    A[SillyTavern is about to reply] --> B[It gathers lorebook entries]
    B --> C[DWE adds the books attached to the open chapter]
    C --> D[SillyTavern matches keywords and budgets]
    D --> F[DWE takes back its own entries that are over their share]
    F --> E[The text goes in the prompt]
```

The books are SillyTavern's own, read by name, and their entries are handed over exactly as SillyTavern's files have them, under the book's real name. So in SillyTavern they look and behave as if the book had been switched on for that reply. Nothing is switched on. SillyTavern's own list of active books is never touched, and when the reply is done nothing is left behind.

A chat that is not a chapter gets nothing from DWE.

Lorebook text has a share of the room in the prompt, like everything else DWE adds. Once SillyTavern has picked its entries, DWE keeps its own in SillyTavern's order while they fit that share and takes the rest back out. See [[Space limits]]. The [[Prompt viewer]] lists the entries that were sent, each with its book's name, and the ones that were left out.

## Why it's there

DWE does not have its own keyword matcher. SillyTavern's lorebook engine already handles keywords, second keyword lists, budgets, recursion, chance, timing and more. Handing it the entries means all of that works exactly as it does in SillyTavern, with no second copy to keep in step.

DES did it differently: it switched books on and off in SillyTavern's own list as you moved between scenes. That changed your SillyTavern setup behind your back and went wrong when something was interrupted. DWE never touches that list. Linking SillyTavern's books by name (Dazia, 13 Dec 2026) changed where the books are kept, not this.

## How it works

- SillyTavern (1.13.2 and newer) announces the moment it has gathered entries and lets an extension add to them before it scans. DWE listens for that.
- DWE works out the open chapter's books in layer order: world, campaign, story, the players, then the Workshop characters in the scene, each character as the chapter's campaign has them (a version's own books stand in for Base's). See [[Lorebook layers]].
- Each book is read from SillyTavern at that moment, so a change made a second ago, here or in SillyTavern's own editor, is in the next reply.
- A book that is also switched on in SillyTavern itself is already among what SillyTavern gathered. DWE sees its name there and leaves it out, so nothing is told twice.
- A linked book that SillyTavern no longer has is simply not there. The [[Lorebooks tab]] shows that link as "Not found".
- A story's Canon lorebook, which memory writes, is attached to the story, so it is handed over like any other book: its history entries always, its canon entries when their keywords come up. See [[Canon memory]].
- If anything goes wrong while gathering, the reply goes ahead without DWE's lore. A reply must never fail over lorebooks.
- SillyTavern also announces when its scan is done, with the entries it picked. DWE listens for that too. It knows which books it handed over a moment before, and only ever takes back entries of those.

## Rules to keep

- This is the **only** way lorebook text reaches a prompt.
- Never switch books on or off in SillyTavern's own list.
- Hand the books over fresh for each reply, as SillyTavern's files have them.
- After the scan, only entries of the books DWE handed over may be taken out. An entry from a book switched on in SillyTavern itself is never touched.

## Waiting on Dazia

- That SillyTavern's engine picks which entries reach the AI. Dazia was asked and never answered. A matcher of DWE's own is not built.

## Known gaps

- Books switched on in SillyTavern itself still apply in chapters, on top of the ones attached here.
- An entry that is tied to certain SillyTavern characters stays silent in a chapter. SillyTavern applies that tie itself, and a chapter plays on DWE's stage card, which is none of them. The Lorebooks tab says how many entries of a book are tied that way.
- An entry SillyTavern's own budget left out is not listed anywhere. The [[Prompt viewer]] only says that the budget ran out.
- On a SillyTavern older than 1.13.2 nothing is handed over. The Lorebooks screens say so.

## Where it lives

`src/lorePlay.js` (gathers the open chapter's books), `src/lorebookSillyTavern.js` (hands their entries over), `src/lorebookLinks.js` (which books), `src/lorebookStore.js` (reads them from SillyTavern), `src/loreSpace.js` (holds them to their share afterwards), `src/sillytavern.js` (listens for both moments). Wired in `index.js`.

## Related

- [[Lorebook layers]]
- [[Lorebook library]]
- [[Space limits]]
- [[Prompt viewer]]
- [[How it sits inside SillyTavern]]
