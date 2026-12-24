---
tags:
  - dwe/how-it-works
status: on main
since: PR 3
changed: PR 45
updated: 2026-12-14
---
# Speaker marks

How a reply says who is speaking, and how DWE reads it.

## What it does

For [[Doom Scroll]] to give each line to its speaker, the reply has to say who speaks. There are three ways, and one toggle between them. The toggle is in [[Settings]], under Doom Scroll, in "Who is speaking", and the same one is in a chapter's ⋯ options.

**By name.** The narrator wraps each spoken line in a tag that names the speaker and their mood:

```
<say name="Mara" mood="amusement">"You're late."</say>
```

The narrator is told nothing about colours. Doom Scroll colours the line itself, from the speaker's Workshop colour. Speakers are exact, and the mood picks the mood picture.

**By colour.** The narrator wraps each spoken line in the speaker's Workshop dialogue colour, as DES does:

```
<font color=#5f9ea0>"You're late."</font>
```

The narrator is told which colours are taken, and to give anyone else a colour of their own. A speaker is found by that colour; someone new shows as "Unknown" until the Workshop knows them, and there are no mood pictures.

**Both.** The narrator does both at once, in one tag that carries the colour, the name and the mood:

```
<font color=#5f9ea0 name="Mara" mood="amusement">"You're late."</font>
```

Speakers are exact, mood pictures show, and the colours are in the text itself, so they also show on SillyTavern's own screen. This is the way DWE starts on.

**All three are always read.** So a chat written one way still draws right after another is switched on. The toggle only changes what the narrator is asked to write from the next reply on.

**The colours the narrator is told.** Wherever a colour is asked for (by colour, or both), the rule ends with a list of the colours that are taken:

- the Workshop colour of each character you play;
- the Workshop colour of every Workshop character the story has named so far;
- for a character with no colour saved, a steady stand-in colour worked out from their name, the same one Doom Scroll draws them in;
- with Both, the colour the narrator has already given to anyone the Workshop does not know, such as a guard or an innkeeper, so they keep it.

The list goes out with every reply. The narrator does not have to see its own earlier replies to keep the colours straight.

**The reminder.** The full rule goes out with the opening rules, before the chat. One line near the end of the chat says it again, in the words of the way chosen. DES puts its colouring rule at the end too. Here it sits just before the chat's last message, so what you wrote is still the last thing the narrator reads.

## Why it's there

DES worked out who was speaking by guessing from the words round a quote, which went wrong often. Asking the narrator to say it outright means the view never has to guess.

Dazia decided on 10 Dec 2026 to have **both** ways, with a switch: names, and DES-style colours for those who prefer them.

On 14 Dec 2026 Dazia asked "Does dwe tell the ai to do dialogue colors like des?" and said "It needs to have it if it doesn't". It had it only as the second choice of a switch that started on names. Shown that, Dazia asked for three: "I want it to be a toggle so one toggle is an instruction for the AI to name each speaker in the other toggle is for the AI to color each speaker dialogue based on their color in the workshop and then a third that is both". That is the toggle above.

## How it works

Reading a message is done in two steps, by two small modules:

1. **Blocks.** The message is cut into narration paragraphs, spoken lines and code blocks, top to bottom. One speaker's back-to-back lines are joined. A coloured piece of text with no name on it only counts as speech when what it colours starts with a quotation mark; any other coloured text stays where it is, as coloured text.
2. **Inline marks.** Inside each block: *emphasis*, **bold**, strike-through, code and quoted speech become styling.

**Everything else is escaped.** Nothing a model or a person writes can become markup on the page.

**While a reply streams**, the same reading runs on the text so far. A half-written tag at the end is held back, and a mark that has not closed yet runs to the end, so text streams in already styled.

**Finding the speaker.** A name is matched to a character's name or alias, the chapter's players first. A colour with no name is matched among the characters present. Two possible matches and nobody is picked. See [[Doom Scroll]].

**A name and a colour together.** The name says who is speaking. A character the Workshop knows is drawn in their own Workshop colour, whatever colour the line was written in, because the Workshop is where a colour is chosen. Someone the Workshop does not know is drawn in the colour they were written in.

**A model's own way of writing both.** A model asked for both may write it differently, and those are read too: a say tag that also carries a colour, a say tag with a colour tag just inside it, and a colour tag with a say tag just inside it. If it drops one half, the line is still read by the half that is left.

**A stranger's colour is never stored.** It is read from the chat as it stands, each time the prompt is written: the first colour a name was written in, the most recently heard first, at most 24 of them. A reply that is swiped, edited or deleted takes what it said with it. A reply asked for again is written without the reply it replaces.

**What you wrote** is never read for speaker marks.

## Rules to keep

- Message text reaches the page only through these two modules.
- The marks are written by `src/prompts.js` and read by `src/speech.js`, nowhere else.
- Never guess a speaker. A name says who is speaking, and a colour never says otherwise.
- A Workshop character's colour is the Workshop's. Do not let a colour the narrator wrote stand in for it.
- The taken colours go out with every reply. Do not lean on what the narrator sees of earlier replies: a Regex script may have taken every tag out of those. See [[Carrying a reply on]].
- The reminder sits one message from the end of the chat, never at the very end. Your message stays the last thing the narrator reads; only an instruction for one reply alone (a roll to play out, a cut to a quest, someone brought in) goes after it.

## Waiting on Dazia

- **DWE starts on Both.** Dazia asked for the three-way toggle and did not say which it starts on. Both was chosen because Dazia had said the narrator needs to be told the colours. An install where a way was already picked keeps that pick.
- **The toggle is in Settings as well as in a chapter's options.** One choice for the whole app.
- **Both is written as one tag,** a colour tag that also carries the name and the mood, so it is short and the colour shows on SillyTavern's own screen.
- **The one-line reminder near the end of the chat,** in all three ways, placed just before your last message and not after it.
- **A Workshop character keeps their Workshop colour** even when the narrator wrote the line in another.
- A line in a known character's colour shows as "Unknown" when the toggle is on By name and the line carries no name. Whether that is wanted is undecided.

## Known gaps

- It depends on the model following the instructions. A model that ignores them gives narration only.
- By colour has no mood pictures, and someone the Workshop does not know has no name.
- By colour, nothing remembers the colour given to someone the Workshop does not know, because there is no name to list it under. Both does remember it.
- Not tried with a real model: how reliably one writes the Both tag, and whether the reminder helps.
- A reply saved without its marks cannot get them back. That happened to replies carried on while a Regex script was removing tags from the prompt, until 13 Dec 2026. See [[Carrying a reply on]].

## Where it lives

`src/speech.js` (blocks and speakers, and the three ways), `src/inline.js` (inline marks), `src/cast.js` (who a line belongs to), `src/speakerColours.js` (the colours given to strangers), `src/prompts.js` (the instructions and the reminder), `src/chapterScreens.js` and `src/settingsScreens.js` (the toggle). Tests: `test/speech.test.mjs`, `test/cast.test.mjs`, `test/speakerColours.test.mjs`, `test/dialogueColours.realSillyTavern.test.mjs`.

## Related

- [[Doom Scroll]]
- [[Settings]]
- [[Carrying a reply on]]
- [[Prompt registry]]
- [[Parts inside a chapter]]
- [[Who is in the scene]]
