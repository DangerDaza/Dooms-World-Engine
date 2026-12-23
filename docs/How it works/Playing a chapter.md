---
tags:
  - dwe/how-it-works
status: on main
since: step 2b
changed: PR 17
updated: 2026-12-14
---
# Playing a chapter

What DWE does to keep SillyTavern set up for the chapter that is open.

## What it does

```mermaid
sequenceDiagram
    participant You
    participant DWE
    participant ST as SillyTavern
    You->>DWE: Continue (or Start chapter)
    DWE->>ST: open this chapter's chat
    ST-->>DWE: a chat was opened
    DWE->>DWE: is it a chapter? which one? is it open?
    DWE->>ST: set the prompts and the player's name
    You->>DWE: send a message
    DWE->>ST: generate, as its own Send does
    ST-->>DWE: about to reply
    DWE->>ST: prompts again, fresh; lorebook entries
    ST-->>You: the reply, drawn live as Doom Scroll
```

**Whenever SillyTavern opens a chat**, DWE reads the note in its header (see [[Stage card]]):

- If it is an open chapter: DWE loads the world and the players, writes its prompts, sets your name to the players' names, and shows the **Chapter** button on SillyTavern's own screen.
- If it is anything else (an ordinary chat, or a finished chapter): DWE clears its prompts, puts your own name back, and hides the button.

**Before every reply**, DWE reads the chapter again and rewrites its prompts. So an edit to a world's, campaign's or story's description applies from the very next reply. For a new message it does this twice: when SillyTavern starts on the reply, and again once your message is in the chat. While it reads the chapter it also works out [[Who is in the scene]].

**While you play**, DWE notes when the chapter was last played, at most once every two minutes.

**The four things it can do with a chapter:**

| | What happens |
| --- | --- |
| **Start** | Records the chapter, writes its chat with the opening (the players' names filled in where it says `{{user}}`), and keeps the opening in the campaign's intros if asked. See [[Starting a chapter]] and [[Scene Zero intros]]. |
| **Enter** | Opens an open chapter's chat in SillyTavern. Refused for a finished one. |
| **Read** | Fetches a finished chapter's messages from its file. The chat is not opened. See [[Finished chapters]]. |
| **Close** | After a chapter is finished: if its chat is the one SillyTavern has open, closes it there. |

## Why it's there

SillyTavern does not know what a chapter is. Something has to notice which chat is open and make sure the right world is being described to the narrator, under the right player's name, and stop doing so the moment you leave. This is that something.

It is also what guarantees an ordinary SillyTavern chat is left alone: when the open chat is not a chapter, every DWE prompt is cleared.

## How it works

- "The chapter in play" is one record: the world, campaign, story, chapter, the players, the character library and how speakers are marked. The [[Prompt registry]] builds text from it; the [[Chapter view]] draws from it.
- **Everyone is as the chapter's campaign has them.** The players and the character library in that record carry the campaign's own version of each character where it has one, and Base where it has not. So the prompts, Doom Scroll and every part that plays inside a chapter get the right version without asking. Nothing is swapped on disk. See [[Campaign versions]].
- Your own name is kept in the settings while a chapter has replaced it, and restored afterwards.
- When the narrator colours speakers' lines (by colour, or by name and colour both), DWE also works out which library characters the chapter's text has named, so their colours can be listed for the narrator. With both, it also reads from the chat the colours the narrator has given to anyone the Workshop does not know, so they can be listed too. See [[Speaker marks]].
- The "last played" save goes through the store's update, which changes the world as it stands at that moment. See [[Storage]].

## Rules to keep

- A finished chapter is never in play: no prompts, no player name, no way back from SillyTavern's screen.
- No guessing who is played. The players are the ones recorded on the chapter.

## Known gaps

- With several players in one chapter, all your messages go under the joined names. Choosing which one is speaking is not built.

## Where it lives

`src/play.js`. It talks to SillyTavern only through `src/sillytavern.js`. Wired in `index.js`.

## Related

- [[Stage card]]
- [[Prompt registry]]
- [[How lore reaches a reply]]
- [[Parts inside a chapter]]
- [[Who is in the scene]]
