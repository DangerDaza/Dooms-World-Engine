---
tags:
  - dwe/screen
status: on main
since: PR 37
changed: PR 55
updated: 2026-12-19
---
# Scene Zero intros

A campaign keeps a list of ways a story can begin. You press **+ New story**, pick an intro, pick who plays, and you are in [[Doom Scroll]] with that intro as the narrator's first message. They stand in place of a character card's intros. When the campaign has two or more, the story can begin with all of them at once, as swipes of the first message, the way a character card's greetings come in SillyTavern.

![[scene-zero-new-story-desktop.webp]]

## What it does

**The list, on a campaign's screen.** Under the stories is **Scene Zero intros**. An intro is a title and a text: the narrator's first message, the scene the player character walks into.

![[scene-zero-intros-desktop.webp]]

- **+ New intro** adds one. You type it, or have it written for you (below).
- **Copy from a SillyTavern character** brings in a character card's first message and alternate greetings (below).
- **Start a story** on an intro's row opens the new story form with that intro already picked.
- **Edit** changes its title or its text.
- **Delete** asks first. Stories that began with it keep their own copy.

**Starting a story.** **+ New story** opens a form with three things to fill in:

1. **Name.** Leave it empty and the story is named after the intro you pick.
2. **How it begins.** **All of them, as swipes**, one of the campaign's intros, **Write one just for this story**, or **No intro**. When the campaign has two or more intros, **All of them, as swipes** is picked already, and a line under the list says that picking one opens the story on it with the other intros after it as swipes. When it has one, that one is picked. When it has none, the box to write one is open. If you write one, tick **Also keep it in this campaign's intros** to add it to the list for later stories.
3. **Who is playing.** One or more player characters from the [[Workshop]]. When there is only one, it is ticked already.

Then:

- **Start the story** makes the story and its first chapter, and opens it in Doom Scroll. The intro is there as the narrator's first message, and the message box is ready for you.
- **Only make the story** makes the story and stays on the campaign's screen. The intro you picked is kept with the story, and its first chapter opens with it when you start that. With **All of them, as swipes** the story keeps no intro yet, and the form that starts its first chapter offers all of them again.

If the campaign has a chapter open, a note says which one starting the story will finish. See [[Chapter list]].

On a phone the form is the same, one thing under another:

![[scene-zero-new-story-phone.webp]]

**All of them, as swipes.** The story opens on the campaign's first intro, and the others are versions of that same first message. Swipe right in [[Doom Scroll]] to see the next one, left for the one before; the count beside the arrows says which one is showing ("2/5"). Past the last one it goes back to the first. No reply is asked for while you look through them: they are all written already, as a character card's greetings are in SillyTavern. When you send your first message, the one showing is the one the story begins with:

- The story keeps a copy of that intro, the same as if you had picked it. Its screen says so under **Scene Zero**.
- A story you left without a name was named after the first intro, so its name changes to the one showing.
- The narrator is sent only the one showing. The others stay in the chat as versions of the first message, as SillyTavern keeps a card's greetings, and are never sent.

**One intro picked.** When the campaign has two or more and you pick one yourself, the story opens on that one, and the campaign's other intros come after it as swipes, in the list's order. Everything else is the same as **All of them, as swipes**: swipe to look, and the one showing when you send your first message is the one the story keeps. A story you picked an intro for with **Only make the story** keeps that intro, and its first chapter opens on it with the others after it too. An intro written just for the story, or **No intro**, brings no swipes.

**The player character's name.** Write `{{user}}` in an intro where the name goes. It is filled in when the story starts: "Jack", or "Jack and Eli" when two play. The intro in the list keeps `{{user}}`, so the same intro works for whoever plays next.

**Write one for me.** Under every box an intro is typed in is a button, **Write one for me**. The model you are connected to writes the intro, and it lands in the box for you to read and change. It is under the box on a new intro, on an intro being edited, on the new story form, on a story's own intro, and on the form that starts a chapter.

![[scene-zero-written-desktop.webp]]

- **What is already in the box is taken as notes.** Type "Mara is waiting at the counter, and she is not alone", press the button, and that is the scene you get. With the box empty, the model picks a way in.
- **It is told where the story is set.** The world, the campaign and the story as their descriptions have them, the title you gave, who is playing when the form has that, and anyone from the [[Workshop]] your notes name.
- **Nothing is saved until you save.** The intro is only put in the box. **Put back what I had** swaps back to what was there before, and pressing it again swaps forward.
- **Press it again for another.** What is in the box then is the notes for the next try.
- **While it writes,** the button says "Writing…" and the rest of the form can still be filled in. If the model cannot be reached, the line beside the button says so and the box is left as it was.

**Copy from a SillyTavern character.** Under the list. You pick one of SillyTavern's characters and press **Show its intros**. Its first message and each alternate greeting are listed, ticked. Untick any you do not want and press **Copy to this campaign's intros**.

![[scene-zero-card-intros-desktop.webp]]

- Each one arrives named after the character: "Vex: first message", "Vex: greeting 2". Rename them with **Edit**.
- The character's own name is written in where the card said `{{char}}`. `{{user}}` is kept, so it still becomes whoever plays.
- One that is already in the campaign's list is shown greyed and cannot be ticked, so nothing is copied twice.
- The character is only read. It is not changed, and nothing ties the campaign to it afterwards.

On a phone:

![[scene-zero-card-intros-phone.webp]]

**A story's own intro.** A story's screen shows **Scene Zero**: the intro that story took. It is the story's own copy.

![[scene-zero-story-desktop.webp]]

- **Edit** changes the story's copy. The campaign's list is not touched, and neither is a chapter already played.
- **Choose another** picks a different one. Only before the story has a chapter.
- **Add to the campaign's intros** puts a copy in the campaign's list, when it is not there already.
- **Take off** removes it from the story. It asks first.

**Later chapters.** The form behind **+ Start chapter** offers the campaign's intros too, so any chapter can open with one. On a story's first chapter it offers **All of them, as swipes** as well, and one picked there brings the others after it as swipes. A later chapter opens with only the one picked. See [[Starting a chapter]].

## Why it's there

> [!quote] Dazia, 12 Dec 2026
> "We need to add a scene zero intro option to campaigns so you have some senarios to play through when you start a new story. Or should I be attached to stories? This is a replacement for character card intros"

The answer offered was: on the campaign, and each new story takes a copy of the one you pick. So a campaign holds the pool, and editing a story's copy never changes the pool. Dazia: "Send it".

> [!quote] Dazia, 12 Dec 2026
> "So you go to campaign and you select new story, and you select an intro, and you select a user character and it drops you into the cast chat"

That is the form, in that order.

> [!quote] Dazia, 19 Dec 2026
> "Also tell the code session to make all intros spawn in at first as just swipes of the first one like DES does it"

That is **All of them, as swipes**, picked to begin with. Before it, you had to choose one intro before the story would start.

Asked on a card whether picking one intro should still bring the others as swipes after it, Dazia chose "Yes, picked one first" (19 Dec 2026). That is **One intro picked**, above.

In SillyTavern a character card carries its first message and alternate greetings. DWE has no card to hold them: every chapter is played on one hidden [[Stage card]]. The campaign's intros are where those scenarios live now.

**Write one for me** is the opening generator. Dazia, 10 Dec 2026: users must be able to enter their own openings, and the scene opening generator is to be kept beside them. **Copy from a SillyTavern character** is there because these intros replace a card's: the ones already written on cards should not have to be pasted across one at a time. Both were announced as the second step of this part and came in PR 38.

## How it works

- **The campaign keeps the list.** Each intro has its own id, a title and its text. See [[Worlds model]].
- **A story keeps a copy.** When a story is made with an intro, the title and text are copied onto the story, with a note of which intro it came from. From then on the two are separate. Deleting or changing the campaign's intro leaves the story's alone.
- **Start makes the story and its first chapter in one save.** If the chat cannot be written, nothing is saved, and the form stays up with what you typed.
- **All of them, as swipes, is how SillyTavern writes a card's greetings.** The chat's first message holds every intro as one of its versions, the first one showing. While nothing has been sent in a chat, SillyTavern goes round the first message's versions instead of writing a new one, so swiping past the last one comes back to the first and nothing is asked of the model. Once you send a message, the first message is no longer the newest, so it has no swipe arrows any more, and the one showing is how the story began.
- **One intro picked is the same, in another order.** The one picked is the first version of the first message and the campaign's others follow it. The story's own copy, when it was taken from the campaign's list, is first in the same way. An intro with the same words as the first is never a swipe of itself.
- **The story learns which one was showing when a reply is asked for.** At that moment the first message of the story's first chapter is looked at, and when it is one of the campaign's intros (with the names filled in) and not the one the story already keeps, the story's copy is changed to it. If the story's name was the old intro's title, the name follows. This is saved in the background and never holds the reply up.
- **The names are filled in as the chat is written,** not before. So the story's copy and the campaign's list always keep `{{user}}`.
- **This replaced the saved openings a world used to keep.** Before, an opening could be saved "to reuse in this world", and there was no screen to rename or delete one. A world file from before is read with its saved openings handed to every campaign in that world, so none is lost and each is still offered wherever it was before.
- **A world's file carries them.** The intros are part of the campaign and the story's copy is part of the story, so [[Export and import a world]] takes both with no extra step.
- **Write one for me asks the model outside the chat.** It goes the same way a memory pass does (see [[Canon memory]]): nothing is added to any chat, and the [[Server plugin]] keeps it going if the page goes away. The model is asked for two to four paragraphs, the scene only, and never the player character's words or thoughts. It is asked to mark who speaks the way replies do, so the intro is drawn in [[Doom Scroll]] like any other narration. See [[Speaker marks]].
- **The player's name is left open on the way out and on the way back.** SillyTavern puts the name it has for you in place of `{{user}}` in everything it sends to a model. So the request never says `{{user}}`: it says `{user}`, with one pair of braces, which SillyTavern leaves alone. That covers your own notes and descriptions too. When the answer comes back, `{user}` becomes `{{user}}` again. When exactly one character is playing and the model wrote their whole name out anyway, that is turned into `{{user}}` too.
- **The answer is tidied.** A line of the model's own before the scene ("Here is the opening scene:") and a code fence round it are taken off. An answer longer than an intro can be is cut at the end of a sentence.
- **The screen is not redrawn for it.** Only the box and the line beside the button change. So whatever you typed in the rest of the form while it wrote is still there, and a phone keeps its keyboard up.
- **A character's intros are read from SillyTavern, never written.** SillyTavern is asked for the whole card, because the list it keeps on the page can hold only the start of each one. Only a card SillyTavern has is asked for. The hidden stage card is not offered.
- **[[Copy from DES]] brings none.** DES wrote a scene's opening when the scene was started and kept no list of them, so there is nothing saved in DES to copy. What a DES scene opened with is already the first message of its copied chat.

## Rules to keep

- **A story's intro is a copy, never a link.** Changing the campaign's list must not change a story, and the other way round.
- **Nothing here names a character.** An intro belongs to a campaign, and who plays is picked each time a story or chapter starts. See [[Ground rules]].
- **The campaign's list and the story's copy keep `{{user}}`.** Only the chat gets the real names.
- **Enter in the story's name box never starts the story.** It moves on to the next thing. A phone keyboard's "Go" would otherwise finish the open chapter by accident.
- **Start saves the story and the chapter together, after the chat is written.** A failed start leaves no empty story behind.
- **On screen the word is "intro".** The code and the saved files say `openings`, which is what they were called before; a rename there would need saved files converted.
- **Only the first message of a story's first chapter is ever settled.** A later chapter, or a first message with one version, changes nothing on the story. An intro text that matches none of the campaign's (because it was edited, or the intro changed since) leaves the story as it was.
- **The other versions are never sent.** SillyTavern sends only the version showing; nothing of ours adds the others.
- **One list, one form.** The new story form and the chapter start form share the same choice of intro (`introPick`). A new way to begin is added there once.
- **Nothing sent to the model says `{{user}}`.** SillyTavern would put a name there, the model would write that name, and the intro would no longer work for whoever plays next. Everything in the request goes through `forModel` first.
- **Write one for me never redraws the screen and never saves.** It fills the box and stops. The person saves.
- **One request at a time.** A second press while the model is writing does nothing. An answer for a form that has been closed is dropped.
- **A SillyTavern character is only ever read.** No card is changed, and the campaign keeps no note of which character an intro came from. A campaign still names no character. See [[Ground rules]].
- **An intro form's error is shown once, in the form.** Not at the top of the screen as well.

## Waiting on Dazia

Claude's choices, told in the plan and not confirmed.

- **The word "intro".** Dazia said "scene zero intro"; main said "opening". The screens now say "Scene Zero intros" and "intro". Asked, not answered.
- **A world's older saved openings go to every campaign in that world.** The other way was to give them to one campaign only.
- **What is picked to begin with.** With two or more intros, **All of them, as swipes**; with one, that intro; with none, the box to write one. (Before PR 54 nothing was picked and you had to choose.)
- **"No intro" is allowed.** The chat starts empty and you write the first message.
- **"Only make the story"** is there for making a story without playing it yet.
- **A story with no name takes its intro's title.**
- **`{{user}}` is the one placeholder.** With two players it becomes "Jack and Eli".
- **A campaign keeps up to 40 intros,** each up to 6,000 characters.
- **Later chapters can open with a campaign intro too.**
- **Where the list sits:** under the stories on the campaign's screen, not on the campaign's card and not in a tab of its own.

From the second step (PR 38), also not confirmed:

- **What is in the box is the notes.** There is no separate box for "what should happen". The other way was a second box for directions.
- **Who the notes name is brought in.** Up to six Workshop characters named in the title or the notes are described to the model. A name counts only with its capital, so "I hope so" is not Hope.
- **Two to four paragraphs,** and the model may use up to 900 tokens.
- **One player's name written out is turned into `{{user}}`.** With two or more playing, a single name is left as written, since it means that one person.
- **A copied intro is named after the character:** "Vex: first message", "Vex: greeting 2".
- **`{{char}}` becomes the character's name** when a card's intros are copied, since no card is there afterwards to supply it.
- **A character's intros can be copied into a campaign's list only,** not straight into one story.

From **All of them, as swipes** (PR 54), also not confirmed:

- **The intro the story keeps is the one showing when the first reply is asked for.** Swiping the first message after that changes nothing on the story.
- **A story named after its first intro takes the name of the one showing.** A name you gave it is kept.
- **They are offered on a story's first chapter only,** on the form that starts a chapter. That goes for the others coming after one picked as well: a later chapter opens with the one picked alone.
- **A story's own intro brings the others only when it was taken from the campaign's list.** One written just for the story opens alone.
- **"Only make the story" with all of them keeps no intro on the story,** so its first chapter can offer them all again.
- **The first intro in the campaign's list is the one it opens on.** The list can't be put in another order yet.

## Known gaps

- **No Stop while an intro is being written.** It ends when the model does. Closing the form drops the answer.
- **A written intro is not in the [[Prompt viewer]].** It is asked for outside a chapter, so no record is kept of what was sent, and it is not held to any share of the context.
- **What the model is told is fixed.** There is no setting for the length or the style of a written intro.
- **Only a character's own greetings are read.** Greetings a card keeps for group chats only are not.
- **A card's other placeholders are left as typed.** Only `{{char}}` and `{{user}}` are understood when one is copied.
- **Intros cannot be put in a different order,** and one cannot be copied to another campaign. So the story always opens on the first in the list.
- **Swiping the first message on SillyTavern's own screen** works the same, since it is SillyTavern's own chat, but the story only learns which one was showing when a reply is asked for.
- **Only `{{user}}` is filled in.** Other SillyTavern placeholders, such as `{{char}}`, are left as typed.
- **Not tried on Dazia's own SillyTavern, on a real phone or with a real model.** Write one for me has only been run against a stand-in model that answers what the test tells it to. See [[Not tried for real yet]].

## Where it lives

`src/openings.js` (the list, a story's copy, which intro a form picked, filling in the names), `src/openingScreens.js` (the list, the new story form, the story's own intro, the shared choice of intro, the row under each box, the form that copies a character's intros), `src/openingActions.js` (what the buttons do), `openings.css`. Write one for me: `src/openingWriter.js` (what the model is asked, and what is kept of its answer) and `src/openingPage.js` (the one intros file that touches the page: the button, the box, the way back). A character's intros: `src/openingCards.js` (a card's greetings as intros), with `cards` and `readCard` in `src/sillytavern.js`. Also `src/model.js` (a campaign reads `openings`, a story reads `opening`, and older worlds' openings are handed down), `src/app.js` (`launch`: the story and its first chapter in one go), `src/play.js` (`start`: the names filled in, and every intro as swipes; `beforeGeneration`: the one showing kept on the story, with `settleOpening` from `src/openings.js`), `src/chapters.js` (`chatLines`: the swipes of the first message), `src/chapterListScreens.js` (the chapter start form's choice). Tests: `test/openings.test.mjs`, `test/openings.browser.test.mjs`, `test/openingWriter.test.mjs`, `test/openingWriter.browser.test.mjs`, `test/openings.realSillyTavern.test.mjs`.

## Related

- [[Campaign screen]]
- [[Starting a chapter]]
- [[Chapter list]]
- [[Worlds model]]
- [[Stage card]]
- [[Canon memory]]
- [[Speaker marks]]
