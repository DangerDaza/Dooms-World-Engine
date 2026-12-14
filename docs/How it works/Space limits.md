---
tags:
  - dwe/how-it-works
status: on main
since: PR 28
changed: PR 31
updated: 2026-12-14
---
# Space limits

Each kind of text DWE adds to a prompt has a set share of the room, so memory can never crowd out the chat itself.

## What it does

A model can only read so much at once. SillyTavern fills that room with the chat, newest messages first, after everything else has taken its place. So every token DWE adds is a token of chat the AI no longer sees.

DWE sorts what it adds into kinds, and each kind may take a share of the room:

| Kind | Share to start with |
| --- | --- |
| Setting and player characters | 10% |
| Personality | 8% |
| Relationships | 7% |
| Canon | 10% |
| Lorebooks | 10% |
| Items and quests | 7% |
| Everything else | 3% |
| Narrator rules | no limit: always sent whole |

Together that is 55%. At least 45% of the room is always left for the chat.

The shares are set in Settings, under What the narrator is told, in **Space in the prompt**: a box and a − and + for each kind, from 0 to 90, with **Back to the starting shares** and a switch for the whole thing. Each row says how many tokens that share comes to here, and how many the last reply used. A change is in force from the next reply. See [[Settings]].

**When a kind is over its share,** what matters least is left out of that one prompt:

- **Setting:** the names of the world, campaign, story and chapter always stay. The world's description goes first, then the campaign's, then the story's, then the player characters from the last one listed.
- **Personality:** the character named longest ago goes first.
- **Relationships:** the past of the characters in the scene goes first, then the past of the characters you play. How the characters in the scene stand with each other and with you is kept to the last. Within each, the character named longest ago goes first. See [[Canon memory]].
- **Lorebooks and canon:** the entries lowest in SillyTavern's own order go first. In a story's Canon lorebook, memory sets that order: the oldest history goes first, then the canon entries whose names came up, and the history being written now is kept to the last. See [[Canon memory]].
- **Items and quests:** what is carried is kept first, then the quests. The quests lose their last lines first: the closing reminder, then the ones that ended, then the side quests.

The piece that does not quite fit is **cut short**: at the end of a sentence or a line, never in the middle of one. An item of a list, such as a quote, is sent whole or not at all. If too little would be left to be worth sending, the piece is left out.

Nothing is removed from what you have saved. Only that one prompt is trimmed. The [[Prompt viewer]] shows exactly what was cut and what was left out.

## Why it's there

> [!quote] Offered to Dazia on 12 Dec 2026, and approved the same day
> "a set share of the context for each kind of injected info, so memory never crowds out the chat itself."

DWE is about to tell the narrator far more than it used to: canon facts, relationships between everyone in the scene, personalities, lorebooks. Each of those grows as a story goes on. Without a limit, a long campaign would slowly push the chat out of the prompt, and the AI would know everything about the world and nothing about the last ten minutes.

## How it works

**Pieces.** A part of DWE that adds text gives it as pieces: one fact, one character's personality, one description. Each piece says which kind it is. Pieces that belong together (one character's notes) share a group, and a group can have a heading, which is only sent while something under it is. See [[Prompt registry]].

**One place builds it all.** Before every reply, every piece is gathered, measured, and fitted:

```mermaid
flowchart LR
    A[Every part gives its pieces] --> B[Each piece is measured in tokens]
    B --> C[Each kind keeps what fits its share]
    C --> D[What is kept is joined and written to SillyTavern]
    D --> E[The plan is remembered for the prompt viewer]
```

**The room** is SillyTavern's own figure: the context size less the length set aside for the reply. A share is a percentage of that.

**Sizes** are SillyTavern's own token counts for the model in use, asked for once per text and remembered. SillyTavern counts a text as if it were a message by itself, which adds a few tokens of wrapping for a chat model. DWE measures that wrapping once and takes it off, so many small pieces are not each charged for it.

**SillyTavern waits.** It announces that it is starting on a reply and waits for whoever is listening. DWE finishes measuring and writing before it answers, so the prompt SillyTavern builds always has the fitted text.

**Lorebooks and canon** are picked by SillyTavern's lorebook engine, not by DWE. So their share is applied afterwards: when SillyTavern has picked its entries, DWE looks at the ones from the books it handed over for that reply, keeps them in SillyTavern's order while they fit the share, and takes the rest back out before the prompt is built. A book marked as a story's canon book counts as Canon; every other book counts as Lorebooks. SillyTavern's own lorebook budget still applies to everything; whichever limit is smaller wins. See [[How lore reaches a reply]].

**When the room is not known** (SillyTavern gives no figure), or the limits are switched off, everything is sent whole.

## Rules to keep

- All text reaches SillyTavern through the one place that measures it. A part that wrote its own text straight in would be outside every limit and missing from the viewer.
- A new kind of text names its kind. Without one it lands in "Everything else", which is small on purpose.
- How to do something (how to record an item, how to point out a quest, the cut to a quest) is a rule, and is sent whole. What is true right now (what is carried, the quests) is of a kind with a share.
- At most eight kinds have a colour. A ninth joins one of the eight, or "Everything else": more colours than that can't be told apart in the bar.
- The narrator's rules are never trimmed. A reply written without them breaks the chat's marks.
- Never cut inside a sentence, and never send half a list item. Half a fact is worse than none.
- List what matters most first. What is left out is always taken from the end.
- Entries from books switched on in SillyTavern itself are never touched. They are not DWE's.
- The shares are a share of the room, not token counts, so they still make sense when the model or its context size changes.

## Waiting on Dazia

Asked in the plan on 12 Dec 2026 and not answered. The work went ahead on these:

- **The starting shares:** 10, 8, 7, 10 and 10 for setting, personality, relationships, canon and lorebooks, as in the plan. Items and quests landed while this was built, so they were given 7 of their own, and everything else went from 5 to 3. That makes 55% in all, where the plan said half.
- **What goes first when a kind is over:** the least important, as listed above. The other way offered was trimming everything of that kind evenly.

Claude's choices, not asked:

- **The narrator's rules have no limit.**
- **A share can be set from 0 to 90,** and together they can add up to more than 100. Settings shows the total and says how much is left for the chat.
- **Limits are on from the start.**
- **A character's name over their notes is paid for from the share the notes are in.** The one line that explains the notes counts as a rule.

## Known gaps

- Items and quests share one share, and items come first. On a small context a long list of items can leave the quests short. Each is still one whole piece, cut at the end of a line.
- An entry SillyTavern places at a depth inside the chat counts toward its kind's share like any other, wherever it lands.
- The share is checked against DWE's own entries only. If SillyTavern's own budget is smaller than the share, SillyTavern's budget is the real limit, and the viewer says when it ran out.
- A world's, campaign's or story's description can only be 2,000 characters, so on a large context the Setting share is rarely reached.
- Not tried in Dazia's own SillyTavern, or with a text-completion model. See [[Not tried for real yet]].

## Where it lives

`src/promptSections.js` (the kinds, their shares, the saved setting), `src/promptPlan.js` (gathers the pieces and fits them), `src/promptPipe.js` (measures, writes, remembers), `src/loreSpace.js` (holds lorebook and canon entries to their shares), `src/promptLimits.js` and `src/promptLimitScreens.js` (the Settings section), `src/sillytavern.js` (the room, the counter, the moment entries are picked).

## Related

- [[Prompt viewer]]
- [[Prompt registry]]
- [[How lore reaches a reply]]
- [[Who is in the scene]]
- [[Canon memory]]
- [[Settings]]
- [[Limits]]
