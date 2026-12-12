---
tags:
  - dwe/screen
status: on main
since: PR 37
updated: 2026-12-12
---
# Scene Zero intros

A campaign keeps a list of ways a story can begin. You press **+ New story**, pick an intro, pick who plays, and you are in [[Cast Chat]] with that intro as the narrator's first message. They stand in place of a character card's intros.

![[scene-zero-new-story-desktop.webp]]

## What it does

**The list, on a campaign's screen.** Under the stories is **Scene Zero intros**. An intro is a title and a text: the narrator's first message, the scene the player character walks into.

![[scene-zero-intros-desktop.webp]]

- **+ New intro** adds one.
- **Start a story** on an intro's row opens the new story form with that intro already picked.
- **Edit** changes its title or its text.
- **Delete** asks first. Stories that began with it keep their own copy.

**Starting a story.** **+ New story** opens a form with three things to fill in:

1. **Name.** Leave it empty and the story is named after the intro you pick.
2. **How it begins.** One of the campaign's intros, **Write one just for this story**, or **No intro**. Nothing is picked for you: you choose. If you write one, tick **Also keep it in this campaign's intros** to add it to the list for later stories.
3. **Who is playing.** One or more player characters from the [[Workshop]]. When there is only one, it is ticked already.

Then:

- **Start the story** makes the story and its first chapter, and opens it in Cast Chat. The intro is there as the narrator's first message, and the message box is ready for you.
- **Only make the story** makes the story and stays on the campaign's screen. The intro you picked is kept with the story, and its first chapter opens with it when you start that.

If the campaign has a chapter open, a note says which one starting the story will finish. See [[Chapter list]].

On a phone the form is the same, one thing under another:

![[scene-zero-new-story-phone.webp]]

**The player character's name.** Write `{{user}}` in an intro where the name goes. It is filled in when the story starts: "Jack", or "Jack and Eli" when two play. The intro in the list keeps `{{user}}`, so the same intro works for whoever plays next.

**A story's own intro.** A story's screen shows **Scene Zero**: the intro that story took. It is the story's own copy.

![[scene-zero-story-desktop.webp]]

- **Edit** changes the story's copy. The campaign's list is not touched, and neither is a chapter already played.
- **Choose another** picks a different one. Only before the story has a chapter.
- **Add to the campaign's intros** puts a copy in the campaign's list, when it is not there already.
- **Take off** removes it from the story. It asks first.

**Later chapters.** The form behind **+ Start chapter** offers the campaign's intros too, so any chapter can open with one. See [[Starting a chapter]].

## Why it's there

> [!quote] Dazia, 12 Dec 2026
> "We need to add a scene zero intro option to campaigns so you have some senarios to play through when you start a new story. Or should I be attached to stories? This is a replacement for character card intros"

The answer offered was: on the campaign, and each new story takes a copy of the one you pick. So a campaign holds the pool, and editing a story's copy never changes the pool. Dazia: "Send it".

> [!quote] Dazia, 12 Dec 2026
> "So you go to campaign and you select new story, and you select an intro, and you select a user character and it drops you into the cast chat"

That is the form, in that order.

In SillyTavern a character card carries its first message and alternate greetings. DWE has no card to hold them: every chapter is played on one hidden [[Stage card]]. The campaign's intros are where those scenarios live now.

## How it works

- **The campaign keeps the list.** Each intro has its own id, a title and its text. See [[Worlds model]].
- **A story keeps a copy.** When a story is made with an intro, the title and text are copied onto the story, with a note of which intro it came from. From then on the two are separate. Deleting or changing the campaign's intro leaves the story's alone.
- **Start makes the story and its first chapter in one save.** If the chat cannot be written, nothing is saved, and the form stays up with what you typed.
- **The names are filled in as the chat is written,** not before. So the story's copy and the campaign's list always keep `{{user}}`.
- **This replaced the saved openings a world used to keep.** Before, an opening could be saved "to reuse in this world", and there was no screen to rename or delete one. A world file from before is read with its saved openings handed to every campaign in that world, so none is lost and each is still offered wherever it was before.
- **A world's file carries them.** The intros are part of the campaign and the story's copy is part of the story, so [[Export and import a world]] takes both with no extra step.
- **[[Copy from DES]] brings none.** DES wrote a scene's opening when the scene was started and kept no list of them, so there is nothing saved in DES to copy. What a DES scene opened with is already the first message of its copied chat.

## Rules to keep

- **A story's intro is a copy, never a link.** Changing the campaign's list must not change a story, and the other way round.
- **Nothing here names a character.** An intro belongs to a campaign, and who plays is picked each time a story or chapter starts. See [[Ground rules]].
- **The campaign's list and the story's copy keep `{{user}}`.** Only the chat gets the real names.
- **Enter in the story's name box never starts the story.** It moves on to the next thing. A phone keyboard's "Go" would otherwise finish the open chapter by accident.
- **Start saves the story and the chapter together, after the chat is written.** A failed start leaves no empty story behind.
- **On screen the word is "intro".** The code and the saved files say `openings`, which is what they were called before; a rename there would need saved files converted.
- **One list, one form.** The new story form and the chapter start form share the same choice of intro (`introPick`). A new way to begin is added there once.

## Waiting on Dazia

Claude's choices, told in the plan and not confirmed.

- **The word "intro".** Dazia said "scene zero intro"; main said "opening". The screens now say "Scene Zero intros" and "intro". Asked, not answered.
- **A world's older saved openings go to every campaign in that world.** The other way was to give them to one campaign only.
- **Nothing is picked for you.** When the campaign has intros, the form will not start until you choose one, write one, or choose "No intro".
- **"No intro" is allowed.** The chat starts empty and you write the first message.
- **"Only make the story"** is there for making a story without playing it yet.
- **A story with no name takes its intro's title.**
- **`{{user}}` is the one placeholder.** With two players it becomes "Jack and Eli".
- **A campaign keeps up to 40 intros,** each up to 6,000 characters.
- **Later chapters can open with a campaign intro too.**
- **Where the list sits:** under the stories on the campaign's screen, not on the campaign's card and not in a tab of its own.

## Known gaps

- **Nothing writes an intro for you yet.** The opening generator is planned. See [[Coming next]].
- **A SillyTavern character card's intros cannot be copied in yet.** You paste them. Planned with the generator.
- **Intros cannot be put in a different order,** and one cannot be copied to another campaign.
- **Only `{{user}}` is filled in.** Other SillyTavern placeholders, such as `{{char}}`, are left as typed.
- **Not tried on Dazia's own SillyTavern or on a real phone.** See [[Not tried for real yet]].

## Where it lives

`src/openings.js` (the list, a story's copy, which intro a form picked, filling in the names), `src/openingScreens.js` (the list, the new story form, the story's own intro, the shared choice of intro), `src/openingActions.js` (what the buttons do), `openings.css`. Also `src/model.js` (a campaign reads `openings`, a story reads `opening`, and older worlds' openings are handed down), `src/app.js` (`launch`: the story and its first chapter in one go), `src/play.js` (`start`: the names filled in), `src/chapterListScreens.js` (the chapter start form's choice). Tests: `test/openings.test.mjs`, `test/openings.browser.test.mjs`, `test/openings.realSillyTavern.test.mjs`.

## Related

- [[Campaign screen]]
- [[Starting a chapter]]
- [[Chapter list]]
- [[Worlds model]]
- [[Stage card]]
