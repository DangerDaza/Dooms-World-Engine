---
tags:
  - dwe/how-it-works
status: on main
since: PR 26
updated: 2026-12-19
---
# How a roll is kept

A roll is written into the message it belongs to, as a small tag, and nothing about it is kept anywhere else. This page says what the tag holds, how a roll the narrator calls is made, and how the narrator learns the result. What you see and press is on [[Dice]].

## What it does

**A roll is a tag in the message.** A call for a roll says who rolls, on which stat (and skill), how hard it is, and what could go wrong. A saving throw against another character names them and their stat. Once the roll is made, the same tag also holds the die, what was added, the total, the number to reach and how it came out.

Because the roll is part of the message's own text:

- it follows the message into another version of a reply, a copy of the chat, and a finished chapter's file;
- a finished chapter read months later shows its rolls exactly as they fell;
- there is no second file that could fall out of step with the chat.

The tag is a note tag, so it is never shown as text. Its box is drawn where it stands. See [[Parts inside a chapter]].

**The seal.** A rolled tag ends with a short seal, worked out from the tag's own words. A tag whose seal does not fit was not rolled by the dice. So when a model writes itself a result, it counts as not rolled and a real roll is made. Any roll that turns up in a reply while it is being written is rolled whatever it claims.

**A roll the narrator calls.** Three steps, each as early as it can be:

1. **Stopped.** While the reply is being written, the moment words follow a call, the reply is stopped. Nothing may be told past a roll that has not been made.
2. **Rolled.** When SillyTavern hands the reply over, and before it saves it, the call is rolled on the roller's Workshop sheet and the tag is rewritten with the result. Anything written past the call is dropped.
3. **Carried on.** SillyTavern is asked to continue that same reply, and the narrator is told the result first and to go on from right after the roll. At most three times in a row, and not at all when the setting says to wait for you, or when you pressed Stop yourself.

**The reply ends on the roll.** Notes the narrator writes at the end of a reply (the [[Scene tracker]]'s block, an [[Items]] or [[Quests]] note) come after its call, as it is told. When the call is rolled, those notes are kept but moved in front of the call, so the reply that is carried on ends on the roll itself. A reply that ended on its closing notes looked finished to the model, and carried on from there it wrote nothing more: the story stopped at the roll and nothing happened (Dazia, 19 Dec 2026: "the chat stops mid-action and rolls and then nothing happens"). The parts those notes belong to don't mind where in the reply a note stands, and when the reply is carried on, its new scene block counts over the moved one.

**An empty answer is asked once more.** If the reply carried on after a roll still comes back without a word of the story (nothing, or only closing notes), the dice ask once more, and only once. A second empty answer is left for you.

This happens whether the chapter is showing in the [[Chapter view]] or on SillyTavern's own chat screen.

**The dice tool, as DES asks for a roll.** When your connection in SillyTavern can call tools (a chat-completion connection with **Enable function calling** ticked in your preset, and a model that takes tools), the narrator is not asked to write a tag at all. It is given a tool, the dice roll, and told to call it the moment an attempt could fail (Dazia, 19 Dec 2026: "We need the rolling feature to be functionally the same as DES, tool call in the story when it demands it then continuing the story based on the roll"). Then:

1. **The narrator calls the tool** in the middle of the story, naming who rolls, on what, and how hard. What it wrote before the call stays as a message of its own.
2. **The dice roll it** on that character's Workshop sheet, and hand the result back to the model as the tool's answer, saying it is final.
3. **The roll is kept** in the message SillyTavern keeps the call in, as the same sealed tag, so Doom Scroll draws the roll's box there, between the words that led up to it and what follows.
4. **SillyTavern asks the model again by itself,** with the result in front of it, and the story goes on in a new reply. The dice carry nothing on themselves, so **Carry on at once** and **Wait for me** don't apply here: SillyTavern always goes on after a tool call, as it did in DES.

If the narrator calls the same roll twice before you write again (a repeated call, or another version of the reply), it is given the result the dice already gave, never a second throw. A stat that isn't on the sheet is answered in words and nothing is rolled. When your connection can't call tools, everything above this paragraph is how a roll goes, as before.

**Your own roll** is picked first and rolled at the moment your message is sent. The tag is added at the end of that message. If SillyTavern does not take the message, the roll goes back to waiting, unrolled. A message that is only a slash command, or empty, takes no roll with it.

**What the narrator is told.** Two entries in the [[Prompt registry]]:

- **How to call for a roll:** the tool to call, or when the connection can't call tools the tag to write, the chapter's own stats and skills by name, the difficulty words, to judge the task and never the person attempting it, and how often to call. Placed with the character card.
- **The rolls this reply must play out:** each roll in plain words, with how far it passed or failed by and what was at stake, and that the result is final. Placed at the very end of the chat, where it is read last.

Both count as rules for the [[Space limits]], so neither is ever trimmed: a result cut short would leave the narrator to decide a roll the dice already made. Both show in the [[Prompt viewer]].

**Which rolls are due is read, never remembered.** Each time the prompts are written, the chat itself is read: the rolls at the very end of the newest reply (the narrator called them and stopped there), and any in what you have sent since. A roll with narration after it has been played out already. So asking for a reply again, another version of it, or loading the page again all give the same answer.

## Why it's there

Rolls kept in a list beside the chat go wrong in all the ways a second copy can: a reply is swiped away and its roll stays, a chat is copied and its rolls are not, a page is reloaded halfway and the list and the chat disagree. Leaving that kind of fault behind is one of the reasons DWE was started again. See [[Why it was rebuilt]]. Keeping the roll in the message removes the second copy.

Stopping the reply at the call is what makes the roll matter. A reply that runs on past its own call has already decided how things went, and the roll could only agree or be ignored.

The seal is there because a model will, sooner or later, write a result into a tag by itself. Without the seal that would be taken as a real roll.

All of this is Claude's design, told to Dazia in the plan and not yet confirmed. See [[Waiting on Dazia]].

## How it works

- **The die** uses the browser's own source of chance, and throws away the uneven end of its range so that no face is favoured.
- **What a sheet adds:** the bonus of the stat's score, and the practised bonus when the character is practised in the skill, or resists well with that stat on a saving throw. See [[Stats]].
- **A name the Workshop does not know** rolls with nothing added, and the roll says so. A guessed sheet would be worse than none.
- **The narrator may write loosely.** "very_hard", "DC 18", a stat's short form, or a stat and skill in one piece ("Dexterity (Stealth)") are all understood. The rolled tag is rewritten in one tidy form.
- **A reply being asked for again or swiped** is written without the reply it replaces, so that reply's own rolls are not handed back to it as due.
- **A note from another part is not the story going on.** An [[Items]] or [[Quests]] note, or a scene block, written straight after a call does not stop the reply, and it stays (moved in front of the call) when the rest is dropped, so a key picked up just before the roll is still counted. A note that came after dropped words goes with them. The dice roll a reply before the items read it, so the items never count something that was cut away.
- **The dice listen to a reply as it is written,** even when the chapter view is not showing. All they do with each piece is look for a roll's tag, which takes a few millionths of a second.
- **The rules** are read from the settings each time they are needed, so a change in Settings counts from the next roll, and the narrator is told at once.

## Rules to keep

- **No store for rolls.** Nothing about a roll is kept outside its message.
- **A result is only ever the dice's own.** A tag without a fitting seal is not a roll, and a tag in a reply being written is always rolled.
- **Due rolls are read from the chat when the prompts are written,** never remembered between replies.
- **A reply stops at its call.** Do not let narration run past a roll that has not been made.
- **The dice never write to the prompt themselves.** Everything told to the narrator is written in one place, and the dice are read at that moment. The dice only have to hear that a reply was started, and which kind, before that happens, so they are started before the part that writes.
- **A note from another part may follow a call and is kept, in front of the call.** A reply that is carried on must end on its roll, never on closing notes. The dice start before the items, so the items read a reply with its roll already made.
- **An empty carry-on is asked again once, never more.**
- **The dice tool's roll is kept in the message SillyTavern keeps the call in,** as the same sealed tag, so it is in the chat like every other roll. The narrator is told it as the tool's answer, never as a verdict as well. A call repeated before you write again gets the roll already made.
- **Nothing more is done per piece of a reply** than looking for a roll's tag, and how far a reply was looked through is not remembered.
- The plain rules file knows nothing of SillyTavern or the page, so every rule can be tested on its own. See [[Tests]].

## Known gaps

- Whether a real model calls the dice tool when it should has not been tried.
- A model has to follow the instructions for calling. One that never writes the tag never rolls; one that ignores a result is not caught.
- A reply picked up after the page went away has not been tried with a call in it. See [[Reply pickup]].
- Setting a result by hand is written as a rule and has no button.
- Not tried with a real model. See [[Not tried for real yet]].

## Where it lives

`src/dice.js` (the tag, the seal, rolling a call, which rolls are due, the narrator's words), `src/dicePlay.js` (stopping, rolling and carrying on; the dice tool's roll), `src/diceTray.js` (your own roll, added as the message is sent), `src/stChat.js` (rewriting a reply's text before SillyTavern saves it), `src/prompts.js` (the two entries), `src/sillytavern.js` (handing the tool to SillyTavern), `src/speech.js` and `src/noteTags.js` (the tag found in a message).

## Related

- [[Dice]]
- [[Parts inside a chapter]]
- [[Prompt registry]]
- [[Playing a chapter]]
- [[Stats]]
- [[Items]]
