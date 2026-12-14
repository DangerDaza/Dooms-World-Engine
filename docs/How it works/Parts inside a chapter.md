---
tags:
  - dwe/how-it-works
status: on main
since: PR 16
changed: PR 48
updated: 2026-12-14
---
# Parts inside a chapter

The three places where a part of DWE that plays inside a chapter joins in. Built for the inventory, the quests, the dice and the Cast View, which are all being written at once.

> [!info] Who uses it
> This is groundwork: it adds no button, no panel and no tag of its own. Eight parts are built on it so far: [[Quests]], [[Items]], [[Dice]], the [[Cast View]], whose hidden scene block is a note tag, whose list rides on the chapter in play, and whose button sits in the chapter's header, memory: the [[Memory panel]] is a tool, and what characters remember is added to the chapter in play (see [[Canon memory]]), [[Reading aloud]], which is a tool with a button in the header and one on each message, the Atlas's page, a tool with no button at all: a swipe from the right brings it in (see [[Phone gestures]]), and [[Scene pictures]], whose picture is a note tag in the reply it was drawn after and whose buttons sit behind a reply's ⋯.

## What it does

A part that plays inside a chapter needs three things. Each now has one agreed place.

**1. A tag in a message (a "note tag").** The narrator can be asked to write a small tag in a reply, such as a line saying an item was gained, or a mark where a roll was called for. A note tag is not one of the story's words:

- it is cut out of the text where it stands, and never shown as text;
- while a reply is still being written, a tag that has not closed yet is held back, so half a tag never flashes on the screen;
- the part that owns the tag may draw a small row in its place, or nothing.

A tag is read in the narrator's replies. A part can ask for its tag to be read in your own messages too.

**2. What the part knows about the chapter in play.** A part can add what it knows (what you carry, which quests are open) to the chapter in play, so its piece of the prompt can be built from it. What it adds is fetched each time the prompts are written, after DWE knows [[Who is in the scene]], and is waited for. When its data changes between two replies, it asks for the prompts to be written again.

**3. A place in the chapter view (a "tool").** A part can put a button in the chapter's header and open a panel. There is **one drawer** for every tool, so two panels never fight for the screen: opening one closes the other. The drawer sits beside the chat on a wide screen, over its edge on a narrow one, and takes the whole screen on a phone.

## Why it's there

Four parts were being built side by side, and each needed a way into the same three files. Without an agreed way in, each would have cut its own, and the four would have collided when they met on main. With it, each adds one line in each place.

It also keeps the [[Chapter view]]'s promise: the chat is never redrawn because a panel opened, and one part failing never stops the chapter or the other parts.

This follows the [[Ground rules]]: small files, one pair per section, and the shared files only gain a line.

## How it works

- **Finding tags** is its own small file that knows nothing else. The list of which tags exist, and which part draws each, is kept with the [[Speaker marks]], because both are read from the same message in one pass.
- A part reads its own tags out of a message with the tag finder, never by reaching into the speaker marks' file. That would make the two depend on each other in a circle.
- What a part adds to the chapter in play is also told which kind of reply is being asked for, and which messages it will be answering. So a reply that is being asked for again is left out of what the part reads.
- A part may listen to the open chat, but only for whole events: a reply finished, a message changed, a chat opened. Only the chapter view hears a reply word by word.
- **A tool** is a small object handed to the chapter view. Every member is optional: its header button, what to do when the view arrives or leaves, what to do with a click or a form of its own, what Escape should undo, and a chance to add to what you send.
- A tool can also put **a button on each message**, among that message's own buttons. The chapter view draws it and asks the tool what it should say; the tool asks for another look when that changes. Added for [[Reading aloud]], whose speaker on a message turns into Stop while that message is read.
- A tool can also add **buttons behind a message's ⋯**, after Edit and Delete, for something done to that one message now and then. The chapter view asks the tool only for the message whose ⋯ is open. Added for [[Scene pictures]]: Picture this scene, or Draw picture again and Remove picture.
- A tool that needs to know the chat changed (a reply finished, a message was edited or swiped) is **told** by the chapter view. The view has one watcher on the chat and passes the news to every tool, never for each streamed word. Added with the quests.
- Clicks and forms whose name starts with `chapter-` belong to the chapter view. Anything else is offered to each tool in turn until one says it was theirs.
- The app's main file needs no line for a new tool.

## Rules to keep

- A part that plays inside a chapter joins in at these three places, and **nowhere else** in the chapter's files.
- A tag's drawing lives in its own part's plain file, not in the chapter view.
- While the drawer is open on a wide screen, the [[D button]] stands to the left of it, so it never covers a panel's buttons. Keep that if the drawer's width changes.
- A tool styles only what is inside its own panel, in its own sheet. The drawer's frame and the look of a header button are the chapter view's.
- Every piece of prompt text is still an entry in the one [[Prompt registry]]. A part adds what it knows; it does not write to the prompt itself.
- A part that fails is left out, and the chapter plays on.
- A tool never watches the chat itself. It is told by the chapter view, so the chat still has one watcher however many tools there are. The tests count them.

## Known gaps

- Seven parts use it so far. [[Quests]] and [[Items]] each have one note tag and one tool, and share the drawer. The [[Cast View]] has one note tag and one tool, draws a column of its own beside the chat and leaves the drawer alone. [[Dice]] have two note tags (a check and a saving throw) and one tool (the die button, which has no header button and never opens the drawer). Memory has a tool (the [[Memory panel]], in the drawer) and no tag. [[Reading aloud]] has a tool with no tag and no drawer: a header button, and a button on each message. The Atlas's page ([[Phone gestures]]) is a tool with no tag, no drawer and no button: it puts one page in the chapter's frame, and hears its own ✕ and Escape.
- Tried in a real SillyTavern started for the tests, with the quests, the dice, the Cast View and memory. Not in your own. See [[Not tried for real yet]].

## Where it lives

`src/noteTags.js` (finds the tags), `src/speech.js` (the list of tags, `NOTE_TAGS`), `src/chapterScreens.js` (draws a tag's row, and the drawer's frame), `src/play.js` (`addPart`, `refresh`), `src/chapterView.js` (tools and the drawer), `chapter.css` (the drawer and a header button's look).

## Related

- [[Quests]]
- [[Chapter view]]
- [[Speaker marks]]
- [[Prompt registry]]
- [[Playing a chapter]]
- [[Who is in the scene]]
- [[Items]]
- [[Dice]]
- [[Memory panel]]
