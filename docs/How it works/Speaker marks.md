---
tags:
  - dwe/how-it-works
status: on main
since: PR 3
updated: 2026-12-13
---
# Speaker marks

How a reply says who is speaking, and how DWE reads it.

## What it does

For [[Cast Chat]] to give each line to its speaker, the reply has to say who speaks. There are two ways, and a switch between them in the chapter's ⋯ options.

**By name** (the default). The narrator wraps each spoken line in a tag that names the speaker and their mood:

```
<say name="Mara" mood="amusement">"You're late."</say>
```

Speakers are exact, and the mood picks the mood picture.

**By colour, as in DES.** The narrator wraps each spoken line in a colour:

```
<font color=#5f9ea0>"You're late."</font>
```

The narrator is told which colours are taken by the characters present, and to give anyone else a colour of their own. A speaker is matched to their Workshop dialogue colour; someone new shows as "Unknown" until the Workshop knows them.

**Both are always read.** So a chat written one way still draws right after the other is switched on. The switch only changes what the narrator is asked to write from the next reply on.

## Why it's there

DES worked out who was speaking by guessing from the words round a quote, which went wrong often. Asking the narrator to say it outright means the view never has to guess.

Dazia decided on 10 Dec 2026 to have **both** ways, with a switch: names, and DES-style colours for those who prefer them.

## How it works

Reading a message is done in two steps, by two small modules:

1. **Blocks.** The message is cut into narration paragraphs, spoken lines and code blocks, top to bottom. One speaker's back-to-back lines are joined. A coloured piece of text only counts as speech when what it colours starts with a quotation mark; any other coloured text stays where it is, as coloured text.
2. **Inline marks.** Inside each block: *emphasis*, **bold**, strike-through, code and quoted speech become styling.

**Everything else is escaped.** Nothing a model or a person writes can become markup on the page.

**While a reply streams**, the same reading runs on the text so far. A half-written tag at the end is held back, and a mark that has not closed yet runs to the end, so text streams in already styled.

**Finding the speaker.** A name is matched to a character's name or alias, the chapter's players first. A colour is matched among the characters present. Two possible matches and nobody is picked. See [[Cast Chat]].

**What you wrote** is never read for say tags.

## Rules to keep

- Message text reaches the page only through these two modules.
- The marks are written by `src/prompts.js` and read by `src/speech.js`, nowhere else.
- Never guess a speaker.

## Waiting on Dazia

- Names as the default, and one switch for the whole app.
- A line in a known character's colour shows as "Unknown" when marking is set to names and the line carries no name. Whether that is wanted is undecided.

## Known gaps

- It depends on the model following the instructions. A model that ignores them gives narration only.
- Marking by colour has no mood pictures.
- A reply saved without its marks cannot get them back. That happened to replies carried on while a Regex script was removing tags from the prompt, until 13 Dec 2026. See [[Carrying a reply on]].

## Where it lives

`src/speech.js` (blocks and speakers), `src/inline.js` (inline marks), `src/cast.js` (who a line belongs to), `src/prompts.js` (the instructions). Tests: `test/speech.test.mjs`, `test/cast.test.mjs`.

## Related

- [[Cast Chat]]
- [[Carrying a reply on]]
- [[Prompt registry]]
- [[Parts inside a chapter]]
- [[Who is in the scene]]
