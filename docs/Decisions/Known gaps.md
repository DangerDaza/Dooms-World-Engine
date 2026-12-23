---
tags:
  - dwe/decisions
status: on main
updated: 2026-12-22
---
# Known gaps

What DWE does not do yet, and the faults that were found and not fixed. Each page of the vault lists its own gaps; this page gathers them.

What is being built right now is on [[Coming next]]. What has never been tried on real equipment is on [[Not tried for real yet]].

## Setting up

See [[What you bring and what DWE does]].

- **A player cannot install DWE yet.** The repository is private, and how players will get the extension is not decided.
- **Nothing checks your SillyTavern when DWE first opens.** DWE says what is missing only when it matters: no model when you send, an old SillyTavern on the Lorebooks screens, the server part in Settings.

## Found and not fixed

These are faults, not missing features.

> [!warning] Slow scrolling right after a chapter opens
> Right after the [[Chapter view]] opens, scrolling is slower than it should be, until the message box is first tapped. Found while the theme was built. The cause is not known yet.

- **The D button covers the edge of a Lorebooks panel.** On a wide screen its starting spot sits over the right edge of the entry panel on the [[Lorebooks tab]]. It can be dragged away.
- **A swipe that starts exactly on an arrow button does not move the row** on the [[Worlds screen]].
- **Slash-command suggestions do not show** in DWE's message box. The commands themselves work.
- **A line of code that can never run.** `src/app.js` still has a branch for adding a campaign the old way, from before [[Campaign cards]] had their own form. It does nothing and can go.

## What the narrator is told

- **An NPC's Identity description is not told to the narrator.** A player character's name, pronouns and description are, and any character's personality and quotes are while they are in the scene. See [[Prompt registry]] and [[Personality tab]].
- **Who is in the scene depends on the narrator writing the scene block.** When a reply has none, "in the scene" falls back on "spoke or was named lately", and someone only talked about can count. See [[Scene tracker]].
- **The scene's time, weather and place are shown and nothing else uses them yet.** See [[Scene tracker]].
- **What the tracker says cannot be corrected from the [[Cast View]].** Edit the block in the reply, or say it in the story.
- **A name typed without its capital letter** in your own message does not bring that character into the scene.
- **"Appearance" is stored and not used.** See [[Character library]].
- **A character's scores are not told to the narrator.** The dice read them when a roll is made; the narrator is given only the names of the stats and skills. See [[Stats]] and [[Dice]].
- **What a character remembers is told only while they are in the scene,** and only for the campaign being played. See [[Canon memory]].
- **A character only named in passing brings no lorebook.** The books of the players and of the Workshop characters Cast View has as here are used; a stranger has none. See [[Lorebook layers]].
- **Books switched on in SillyTavern itself still apply** in a chapter, on top of DWE's. See [[How lore reaches a reply]].
- **SillyTavern's persona description, or a persona locked to a chat, may still feed into a chapter** or override the name. See [[Stage card]].
- **Doom Scroll depends on the model following the marking instructions.** A model that ignores them gives narration only. See [[Speaker marks]].
- **Canon and Relationships have a share of the prompt and nothing to fill it** until Canon memory is on main. See [[Space limits]].
- **The prompt viewer shows the last prompt only, and only what DWE added.** No history; background requests are not shown; lorebook entries from books switched on in SillyTavern itself are not listed. It is kept in one browser, so a reply made on the phone is not in the viewer on the desk. See [[Prompt viewer]].
- **A world's, campaign's or story's description is at most 2,000 characters,** so on a model with a large context the Setting share is rarely reached. See [[Space limits]].

## Chapters and stories

- **A chapter cannot be deleted,** nor moved to another story. See [[Chapter list]].
- **No Finish button inside the chapter view.** Finish a chapter from its story's list.
- **Nothing writes a chapter's summary.** You type it.
- **Deleting a world or a story leaves its chapters' chat files** in SillyTavern. See [[Storage]].
- **A finished chapter's chat can still be opened by hand** from SillyTavern's own chat list and typed in there. DWE treats it as not in play. See [[Finished chapters]].
- **With several players in one chapter, all your messages go under the joined names.** Choosing which one is speaking is not built. See [[Playing a chapter]].
- **No Stop while an intro is being written for you,** and no setting for how long or in what style it is written. See [[Scene Zero intros]].
- **A campaign's intros cannot be put in a different order,** and one cannot be copied to another campaign. Only `{{user}}` is filled in; other placeholders are left as typed.
- **Stories are plain rows.** They have no look of their own the way worlds and campaigns have. See [[Campaign screen]].

## Dice

See [[Dice]] and [[How a roll is kept]].

- **No casting, talents or NPC tiers,** and no rolls that mark a vital. DES's dice had them.
- **A result cannot be set by hand.** The rule for it is written; there is no button.
- **On SillyTavern's own chat screen a chapter's rolls are made, but no box is drawn.**
- **A model that never calls for a roll never rolls,** and one that ignores a result is not caught.
- **With "Carry on at once", each roll the narrator calls asks the model one more time.**
- **A carry-on can come back with no words.** Seen once in Dazia's play, 13 Dec 2026: the narrator ended a reply with a roll and its closing notes, the dice asked it to carry on, and nothing more was written. The roll had been hidden from the narrator by a Regex script at the time, which is fixed; whether it still happens is not known. See [[Carrying a reply on]].

## Quests

See [[Quests]].

- **The narrator can only point out a new quest or a completed one.** Not an abandoned one, and not a change of words.
- **A quest has no steps, reward or giver of its own.** They go in "what is known about it".
- **No quest ideas on request.** See [[Coming next]].
- **Quests kept in DES are not brought over.**

## Doom Scroll

- **Small HTML inside a line** (`<sup>`, `<small>`, a link) still shows as text in Doom Scroll. Blocks of HTML are drawn. See [[Doom Scroll]].
- **Two characters who share a first name** get no picture from the first name alone. See [[Doom Scroll]].
- **Marking by colour alone has no mood pictures,** and someone the Workshop does not know has no name there. Both has both. See [[Speaker marks]].
- **A reply that lost its marks before 13 Dec 2026 stays grey.** A reply carried on while a Regex script was removing tags from the prompt was saved without them, and they cannot be put back from the chat file. Swipe or regenerate it. New replies keep theirs. See [[Carrying a reply on]].
- **A Regex script that removes tags from the prompt hides DWE's marks from the narrator** in every earlier reply: speakers, rolls, where a scene block began. Play works, since the narrator is told the rules and the results each time, but old scene blocks are then sent as loose lines and take up room.
- **Pictures attached to messages are not drawn** in Doom Scroll, nor anything another extension draws into SillyTavern's chat. This shows most in an ordinary chat. See [[Ordinary chats in Doom Scroll]].
- **In an ordinary chat, DES tracker blocks show as they were written,** and a coloured line is matched only to characters the chat's text names.
- **Other extensions' floating buttons and panels show over Doom Scroll.** Only SillyTavern's chat area is hidden under it, so anything another extension floats over the page (DES's own D, for one) is no longer hidden. See [[How chats open]].
- **At the start, a finished chapter or a deleted character opens nothing,** and nothing says why. SillyTavern starts on its welcome screen. See [[How chats open]].

## Reading aloud

See [[Reading aloud]] and [[Voices]].

- **No voice can be designed or cloned inside DWE.** The ones made in DES play here. See [[Coming next]].
- **A voice made in DES plays only with the Google key it was made with,** and only with the server part set up. With another key Google does not know the voice.
- **A server part set up before reading aloud arrived cannot read aloud** until its setup is run again and SillyTavern restarted. Settings says so. See [[Server plugin setup]].
- **An ElevenLabs voice takes no note on how to speak.**
- **When ElevenLabs refuses a line, SillyTavern does not pass on why.** The notice lists what to check, and the reason is in SillyTavern's console.
- **At most 80 lines of one message are read.**
- **An ordinary SillyTavern chat in Doom Scroll is not read.** Only chapters are.
- **On a phone, the chapter's name in the header is cut short** by the sixth round button while reading aloud is on, and on a screen narrower than about 380 points the newest message's buttons take two rows.
- **The list of voices made in DES is kept with the settings,** so it is not in a world's file. A character's own voice travels with the character.
- **Sound with the screen locked depends on the phone's browser.** DWE asks for it the way a music page does; how long a browser allows it is the browser's to say.

## Image generation

See [[Image generation]] and [[How a picture is made]].

- **Portraits and scene pictures only.** Portraits drawn again when a character's look changes, mood pictures, and pictures of places and maps are not built. See [[Coming next]].
- **LoRAs only go in through ComfyUI.** With SillyTavern's Image Generation they are kept and not used; the note under the picture says how many were left out.
- **A LoRA is put on the model only,** and only where the workflow's model can be followed back to a loader.
- **Closing the tab while a picture is drawn loses it.** The server part keeps replies going, not pictures.
- **No progress bar,** only a count of the seconds.
- **Model, CLIP and VAE are typed,** not picked from a list of what ComfyUI has.
- **With SillyTavern's Image Generation, that extension's own prompt prefix still applies** on top of DWE's style words.
- **The image settings and the workflow are not in a world's file.** A character's LoRAs are, with the character.
- **One workflow draws every kind of picture.** DES worked the same way. After "Copy DES's image settings", portraits are drawn with DES's workflow too; a workflow for each kind of picture is not built.
- **"Copy DES's image settings" brings a workflow by its name.** It is SillyTavern's file and is already there when DES and DWE share a SillyTavern. When it is not, the list says so and the workflow has to be pasted in.
- **A model name the DES button reads out of DES's workflow is only a file's name.** A workflow that asks for a model through another kind of loader will be refused by ComfyUI.
- **A workflow's model is read from its loading nodes.** A workflow that loads its model through an unusual node is said to "ask for no model by name", which is still true as far as a picture goes: nothing is left for DWE to fill.

## Scene pictures

See [[Scene pictures]].

- **A world's file does not carry scene pictures.** The chat comes over with each picture's tag, and each shows as a line saying its file is gone.
- **A reply that is deleted or asked for again leaves its picture's file behind** in SillyTavern's user files.
- **The description the model wrote is not kept or shown,** and can't be edited before it is drawn.
- **A reply carried on with Continue after it got its picture** keeps the picture in the middle, and for that one request the narrator is sent the picture's hidden tag.
- **No picture by itself for a reply written while the chapter was off the screen,** such as with the phone locked.
- **Closing the tab while a scene is drawn loses it,** and there is only a count of the seconds.
- **Not in an ordinary chat,** only in a chapter.

## Missing portraits

See [[Missing portraits]].

- **Only a missing picture is drawn by itself.** Drawing one again when a character's look changes, or after every reply, as DES could, is not built.
- **A character's page open in the Workshop** while their picture is drawn shows it once the page is opened again.
- **A save in the Workshop at the very moment a picture is put on** could leave one of the two out.
- **Closing the tab while a picture is drawn loses it,** and there is only a count of the seconds.
- **Not in an ordinary chat,** only in a chapter.

## Characters and their versions

See [[Campaign versions]].

- **Deleting a campaign or a world leaves a character's version for it** on the character. Its tile says "A campaign that was deleted", and it can be removed from there.
- **A version cannot be moved to another campaign.** It can be made again there as a copy.
- **The form that starts a chapter does not say which version each player will be played as.**

## Items

See [[Items]].

- **Deleting a campaign leaves its items file behind.**
- **A world saved as one file does not carry what is carried in its campaigns.** The packs stay on the computer they were played on. See [[Export and import a world]].
- **A campaign's packs can only be looked at from inside a chapter.**
- **Items cannot be dragged between boxes,** and the boxes cannot be put in an order of your own.
- **What NPCs carry is not tracked.**
- **Items depend on the model writing its tag.** A model that leaves the tag out changes nothing; you can always change a pack by hand.

## Worlds and campaigns

- **A world's kind and colours can only be changed from the Worlds screen's Edit,** not from inside the world.
- **A world cannot have its own picture inside its sphere,** and a campaign cannot have its own picture as its symbol. See [[World spheres]] and [[Campaign symbols]].
- **A campaign's card does not show its open chapter.**

## A world's file

See [[Export and import a world]] and [[World file]].

- **Pictures inside chat messages are not in the file.** Only characters' portraits and mood pictures are.
- **Anything kept in a file of its own is not in a world's file until it is given a line there.** That is true of a character's memory today: a story's Canon lorebook travels with the world, and what each character remembers does not. See [[Canon memory]].
- **Chats left behind.** Replacing a world with a file's, or an import that stopped halfway, leaves the earlier chat files in SillyTavern under the stage card.
- **Chat messages from someone else's file are taken as they are,** like any chat file given to SillyTavern.
- **A very long chat is held whole while it is written,** because one chat is one line of the file.

## Memory

See [[Canon memory]], [[Memory panel]] and [[Memory tab]].

- **Deleting or editing messages does not take back what was noted from them.** Fix or delete it in the Memory panel.
- **Finishing a chapter does not run a last update.** Its final few messages go unread unless you press Update now first.
- **A long chat made into a chapter is only read at its end:** the last 20 messages, not the whole chat.
- **At most 12 Workshop characters are asked about in one update:** the ones you play, then those the messages name.
- **A name the model spells differently from the Workshop is not matched,** and that fact is dropped.
- **Each update costs one extra request to your AI.**
- **The panel keeps the last eight updates.** Anything older is changed on the character's Memory tab or in the Canon lorebook.
- **Several lines cannot be deleted at once.**
- **A memory block for a campaign that was deleted stays** on the character, under the name the campaign had.
- **The quill is only in a chapter being played.** A finished chapter and an ordinary chat have none, and memory reads neither.

## Lorebooks

- **An entry SillyTavern's own lorebook budget left out is not listed anywhere.** The [[Prompt viewer]] lists the entries that were sent and the ones DWE's share left out, and says when SillyTavern's budget ran out.
- **No drag to reorder entries,** no copying or moving entries between books, no switching several on or off, no deleting several books at once. See [[Lorebooks tab]].
- **An entry tied to certain SillyTavern characters stays silent in a chapter.** SillyTavern applies that tie itself, and a chapter plays on DWE's stage card. The [[Lorebooks tab]] says how many entries of a book are tied that way. See [[How lore reaches a reply]].
- **A book renamed in SillyTavern's own editor is not followed by itself.** Its links show "Not found" until you point them at the new name on the [[Lorebooks tab]].
- **A book SillyTavern links to a character or a persona can't be renamed from the Lorebooks tab,** and a rename that only changes capitals is refused.
- **SillyTavern's save does not say when the server refused it,** so a failed save of a book can go unnoticed until the book is read again. See [[Lorebook library]].
- **No folders of your own making.** The folders are the places books are attached to, and which are open is forgotten when the page is loaded again.
- **A note written on an unchanged copy in the old library was not carried over** when the copy became a link. See [[Moving the old lorebook copies]].
- **A world that comes in beside yours shares the original story's Canon book as an ordinary book,** and memory starts a new Canon book for the copy. See [[World file]].
- **On a SillyTavern older than 1.13.2 no lore is handed over.** The Lorebooks screens say so.

## Bringing things from DES

- **A DES campaign's versions come over only once you say which campaign here it is.** One left unpicked is skipped, and can be brought on a later run. See [[Copy from DES]].
- **Maps, places, clocks, a world's cast and world news come over only into a holding file.** Nothing shows them yet. A scene's place, cast, in-story dates and notes are in that file too, and not on the chapter.
- **Scene and place pictures are not copied.** DES's choices for scene pictures are; the pictures it drew are not.
- **When and whether DES drew portraits by itself is not copied.** DWE's own switch for [[Missing portraits]] stays as you set it. See [[Image generation]].
- **A chapter deleted here comes back on the next copy,** since nothing says it was removed on purpose. A whole story deleted and copied again brings its items a second time.
- **A scene whose chat DES no longer has** comes in as a finished chapter with its title and record only.

## When a reply fails

See [[When a reply fails]].

- **A new version that fails part way leaves its broken version among the versions.** Try another version adds one after it.
- **A model service that goes quiet in the middle of a reply without closing the connection** leaves SillyTavern waiting for ever. That is SillyTavern's own. Press Stop; a stopped reply gets no note.
- **The plain-word reasons were worked out with a chat completion model.** Text completion, KoboldAI and NovelAI word their errors differently. They still get a note; more of them may read "answered with an error", with the words shown as they came.
- **A reply asked for from SillyTavern's own screen gets no note.** Only one asked for in Doom Scroll.
- **The reason does not survive a reload.** The message still offers Send again.
- **Group chats were not tried.**

## Replies when the phone locks

See [[Replies when the phone locks]], [[Server plugin]] and [[Reply pickup]].

- **Reloading or closing the page by hand while a reply streams still stops it.** SillyTavern does that itself.
- **Picking up after a thrown-away page** works for a new reply, a regenerate and a continue. Not for a new swipe, and not in group chats.
- **Kept replies do not survive a restart of SillyTavern.**
- **Restarting SillyTavern after the setup is a step you do by hand.** See [[Server plugin setup]].

## Phone gestures

See [[Phone gestures]].

- **A tap right after a fast flick can be swallowed by the browser.** For about half a second after a finger is lifted while moving fast, the browser sends no click. So ✕ pressed at once after a quick flick may need a second press.
- **The phone's own Back does not close a page.** DWE does not handle Back at all yet.
- **The Atlas is only a page that says it is not built.**
- **With DES's Long Shot build installed beside DWE, three taps open both menus.** Switch one of the two off.
- **No way to the two pages without a touch screen.**

## Workshop

- **A character whose only version is for a deleted campaign** is found under Everywhere only on the picture tiles: not under any world, and not under "no campaign yet". See [[Workshop]].
- **A picture whose file has gone missing shows as an empty box** on its tile, not the character's letter.

## Settings and look

- **No theme picker, and only the one theme.** See [[Theme and accent]].
- **Settings cannot be searched,** and opening it does not remember the section used last. See [[Settings]].
- **No backup of everything at once.** A world is saved as one file with its characters and lorebooks ([[Export and import a world]]). Settings, and characters and lorebooks no world uses, are not in any world's file; those files can be copied by hand. See [[Saved files]]. The last 5 versions of each world and of the character file are kept by themselves, to undo a bad save; see [[Saves across devices]].
- **Two devices saving in the very same moment can still cross.** Moving between devices is covered: each save reads the file first and merges. Items and memory have no kept copies. See [[Saves across devices]].
- **One stat list for everything.** A different list for each world is not possible.
- **The lists of Google's standard voices and of the ElevenLabs and Google speech models are written into the code.** If a service changes them, the lists have to be updated by hand.

## Author's Note presets

See [[Author's Note presets]].

- **Where the note goes and how often** can only be changed in SillyTavern's own Author's Note panel, which sits behind Doom Scroll.
- **The note isn't in the prompt viewer,** because SillyTavern sends it, not DWE.
- **"Make this chat a chapter" and Copy from DES** don't add the Always presets to the chapters they make.

## Related

- [[Waiting on Dazia]]
- [[Coming next]]
- [[Not tried for real yet]]
