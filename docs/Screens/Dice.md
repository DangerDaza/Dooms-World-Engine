---
tags:
  - dwe/screen
status: on main
since: PR 26
changed: PR 43
updated: 2026-12-19
---
# Dice

Checks and saving throws inside a chapter. A roll is a d20 plus what the character's Workshop sheet adds, against a difficulty. The dice decide. The narrator only plays the result out.

![[dice-rolls-desktop.webp]]

## What it does

**A roll in Doom Scroll.** A roll shows as a small box in the message it belongs to: who rolled and on what, the face the die showed, what was added, the total, the number it had to reach, and **Passed** or **Failed**. Under that, where the bonus came from and what was at stake. A natural 20 and a natural 1 are named as such.

**Your own roll.** A die button sits beside the message box in a chapter.

![[dice-picker-desktop.webp]]

1. Press it and pick: **who** rolls (asked only when the chapter has more than one player), **on what** (a stat, shown with the bonus that character has in it), **how** (a plain roll, one of that stat's skills, or a saving throw; a dot marks what the character is practised in), and **how hard**. Under **More**: advantage or disadvantage, and a few words on what could go wrong.
2. The line at the bottom says what will be rolled, in full. **Roll when I send** closes the picker.
3. The roll now waits above the message box. Nothing has been rolled yet. **Change** opens the picker again, and the ✕ drops the roll.
4. Write what your character does and send. The die is rolled at that moment, and the roll rides at the end of your message. The narrator is told how it came out and has to play it out.

![[dice-waiting-desktop.webp]]

With advantage two dice are thrown and the higher counts. With disadvantage, the lower.

**The narrator's call.** When someone attempts something that could fail, and failing would matter, the narrator may call for a roll in the middle of its reply.

- The reply is stopped right there. Nothing may be told past a roll that has not been made.
- The roll is made at once, on that character's Workshop sheet.
- The narrator then carries on by itself, in the same reply, with the result in front of it. So a reply reads: what led up to it, the roll, how it came out.
- **As in DES, with a connection that can call tools** (Enable function calling ticked in your SillyTavern preset), the narrator asks for the roll through a tool instead. What it wrote before is one message, the roll's box sits under it, and SillyTavern has the narrator go on from the result in the next. See [[How a roll is kept]].
- If the narrator's answer comes back with nothing in it, it is asked once more. See [[How a roll is kept]].
- It can call on your characters, and on anyone else in the scene, who rolls on their own sheet. Someone the Workshop does not know rolls with nothing added, and the box says so.
- **Resisting.** When something is done to a character who can resist it (a lie, a shove, a hand reaching for their mind), the one resisting rolls a saving throw. The number to reach comes from the other character: 8, plus the practised bonus, plus their bonus in the stat they are using.
- A reply carries on by itself at most three times in a row. A roll called after that is still made, and then it waits for you.
- If you press **Stop** while such a reply is being written, nothing carries on by itself. What happens next is yours to say.

**The numbers, to start with.** Being practised adds 2. Easy is 10, Medium 15, Hard 20, Very hard 25, Nearly impossible 30. A 20 on the die always passes and a 1 always fails.

**In [[Settings]], under Playing a chapter, in Dice:**

- **Switch off** the dice altogether. Rolls already in a chapter still show.
- **The narrator calls for rolls:** off leaves only your own rolls.
- **For other characters too:** off means only the player characters are called on.
- **How often:** *Sparingly* (the start) keeps rolls for when the stakes are real. *Whenever it could fail* asks for more.
- **After the narrator's roll:** *Carry on at once* (the start), or *Wait for me*. Waiting stops the reply at the roll, and the result is played out when you send your next message or press Continue.
- **Natural 20 and natural 1:** off lets only the total decide.
- **The numbers:** what being practised adds, and the number behind each difficulty word.
- **Usual difficulty:** what your own roll starts on, and what is used when the narrator names none.

On a phone the picker opens above the message box and keeps its buttons in view:

![[dice-picker-phone.webp]]

![[dice-rolls-phone.webp]]

## Why it's there

Dazia asked on 12 Dec 2026 for the dice to be brought in from DES, rewritten, not copied: "we need to bring in the present characters panel and the inventory system and the dice and the quest system which I'd like all of those rewritten".

Characters have carried stats since the Workshop was built, with nothing to use them. See [[Stats]]. The dice are the first thing that reads a sheet.

The shape of it is Claude's, told to Dazia in the plan and not yet confirmed:

- **The dice decide, never the model.** A model asked to roll for itself tends to roll what suits the story. Here it can only ask, and is then told.
- **A roll the narrator calls is made on the spot,** not after the reply. Otherwise the reply would already have told how it went.

## How it works

The short version: a roll is written into the message it belongs to, and nothing about it is kept anywhere else. See [[How a roll is kept]].

- The die button, the picker and the waiting roll are a tool of the [[Chapter view]], and the roll's box is a note tag. See [[Parts inside a chapter]].
- The narrator is told how to call for a roll, and which rolls its next words must play out, by two entries in the [[Prompt registry]].
- The rules are one setting. See [[Settings keys]].
- The reply the narrator carries on keeps every mark it had, whatever your own Regex scripts take out of what is sent. See [[Carrying a reply on]].

## Rules to keep

- The result of a roll is only ever the dice's own. A number the model writes into a roll is thrown away and the roll is made properly.
- Your own roll is made when the message is sent, never before. A roll you could see first and then decide not to send would not be a roll.
- No store for rolls. A roll lives in its message. See [[How a roll is kept]].
- The roll's box has no hover or moving styles, like everything else in [[Doom Scroll]]'s rows.

## Waiting on Dazia

- **Magic, talents and NPC tiers.** DES's dice also had casting, talents and tiers for NPCs. Asked: with the dice now, or after? Claude recommended "the core dice now, those next" and built that. They need fields in the Workshop first, and the copy from DES does not bring them. Not answered.
- **The rules as they start:** the numbers above, natural 20 and 1 deciding, the narrator calling sparingly, and carrying on at once after its roll.
- **The dice tool is used by itself whenever the connection can call tools,** and the tag otherwise; there is no switch for it. The tool takes any stat's name and answers in words when it isn't on the sheet, since one tool serves every chapter. A call repeated before you write again gets the roll already made.
- **One thing DES did is still left out:** one more call to have the AI rate the difficulty. Here the narrator names the difficulty in the call, and no extra request is made for it.
- **Three times in a row** is how often a reply may carry on by itself before it waits for you.

## Known gaps

- Not tried in your own SillyTavern, on a real phone, or with a real model. Whether a model calls for rolls when it should, and stops where it should, needs play to tell. See [[Not tried for real yet]].
- On SillyTavern's own chat screen a chapter's rolls are still made, but no box is drawn there.
- A result cannot be set by hand. The rule for it is written; there is no button.
- No casting, talents or tiers, and no rolls that mark a vital. See above.
- A reply that was being written when the phone locked, and is picked up later, has not been tried with a roll in it. See [[Reply pickup]].
- With **Carry on at once**, each roll the narrator calls asks the model one more time. So does each call of the dice tool, whatever that setting says.
- A carry-on can come back with no words. Seen once, on 13 Dec 2026, when the narrator had ended its reply with a roll and its closing notes. The roll was hidden from the narrator by a Regex script then, which is fixed; whether it still happens needs play to tell.

## Where it lives

`src/dice.js` (the rules, the die, the roll as it is written, the words the narrator is told), `src/diceScreens.js` (the roll's box, the picker, the waiting roll, the Settings section), `src/dicePlay.js` (stopping, rolling and carrying on a reply; what the Settings buttons change), `src/diceTray.js` (the die button and picker on the page), `dice.css`. The two prompt entries are in `src/prompts.js`, and the tag is named in `src/speech.js`.

## Related

- [[How a roll is kept]]
- [[Carrying a reply on]]
- [[Stats]]
- [[Chapter view]]
- [[Doom Scroll]]
- [[Parts inside a chapter]]
- [[Settings]]
