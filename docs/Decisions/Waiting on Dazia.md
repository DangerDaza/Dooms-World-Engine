---
tags:
  - dwe/decisions
status: on main
updated: 2026-12-22
---
# Waiting on Dazia

Choices Claude made while building, that Dazia was told about and has not confirmed. Each is how DWE works today. Any of them can be changed: say which, and say what you want instead.

When Dazia answers one, it moves to the [[Decision log]] and comes off this page and off the page it belongs to.

> [!tip] How to read this page
> Nothing here is broken. These are places where there was more than one sensible way, the question was asked or the choice was told, and no answer came back. The work did not stop to wait.

## Finding the way

- **"Open Dooms World Engine" reopens the last screen.** Making it always start at Worlds was offered. See [[D button]].
- **No Lorebooks line in the D button's menu.** Offered once.
- **Escape closes the whole app.** It does not go up one level. See [[Getting around]].
- **The chapter view shows "Worlds" in its breadcrumb only on a screen 700 pixels wide or more.** A phone uses the D button's Worlds line.
- **The top bar's design:** the mark and name as a button to Worlds, staying in place on a desk, hidden on a phone when a breadcrumb follows.
- **The list of what every button does**, given on 12 Dec 2026 to test against, has not been reviewed.

## D button

- **A slim tab on phones.** The plan had said "a small round D". A round disc covered the ends of chat lines.
- **Starts on the right edge, a fifth of the way down.**
- **Its gold-ringed look, and the wording of its menu.**

## Worlds and campaigns

- **Sets of colours for each kind of world, and the Shuffle button.** See [[World spheres]].
- **What each kind looks like:** the realm as a crystal ball with a floating island, the land on a wooden stand, the station over a projector.
- **The empty "New world" sphere first in the row,** and the panel under the row with Open, Edit and Delete. See [[Worlds screen]].
- **Campaign symbols were drawn for the project,** not taken from an icon set, and which 52 there are. See [[Campaign symbols]].
- **Campaign cards swipe sideways on phones and wrap on a desk; the cards come before the world's description; Edit is a button on each card.** See [[Campaign cards]].
- **The Continue strip on a campaign's screen** was added to the approved chapter list. See [[Campaign screen]].

## A world's file

Told in the plan, not answered. See [[Export and import a world]] and [[World file]].

- **Chats are in the file unless you untick them.** The question was asked: should a file hold what you played, by default?
- **Which characters go with a world.** Those who play in it, those tied to one of its campaigns, and those a chapter's text names. The last group is there because few characters are tied to a campaign yet.
- **A world you already have comes in beside it,** named "… (imported)", unless you choose "in place of mine".
- **"Keep mine" is the choice already made** when a character or a lorebook in the file differs from yours.
- **Only a chat's author's note comes along** from its settings in SillyTavern.
- **One text file whose name ends in `.dweworld`,** not a zip.
- **Where the buttons are:** Export in the panel under a world's sphere, "Import a world" under the row. Settings, under Your data, has a second "Import a world" button and a line that says where Export is.

## Chapters

- **"One open chapter per campaign" was read as one across the whole campaign,** all its stories counted, not one per story. See [[Chapter list]].
- **Starting a new chapter finishes the open one.**
- **A finished chapter can be reopened** while no other chapter is open, as an undo for a mistaken Finish. See [[Finished chapters]].
- **A finished chapter is read from its first message,** 40 at a time.
- **The chapter list stays on the story's screen.**
- **The one-line summary is typed by you.** Nothing writes it.

## Scene Zero intros

Told in the plan, not answered. See [[Scene Zero intros]].

- **The word on screen is "intro".** Dazia said "scene zero intro"; main said "opening". Asked which, not answered.
- **A world's older saved openings were handed to every campaign in that world.** That replaced the saved openings a world kept.
- **What the new story form picks to begin with.** With two or more intros, **All of them, as swipes** (Dazia's ask, 19 Dec 2026); with one, that intro; with none, the box to write one.
- **"Only make the story"** makes a story without playing it yet. Dazia described only the way straight into Doom Scroll.
- **A story with no name takes its intro's title.**
- **`{{user}}` is the one placeholder,** and with two players it becomes both names.
- **A campaign keeps up to 40 intros.**
- **Any later chapter can open with a campaign intro too,** from the form that starts a chapter.
- **The list sits under the stories on the campaign's screen.**
- **Enter in the story's name box does not start the story.**

From its second step, **Write one for me** and **Copy from a SillyTavern character** (PR 38):

- **What is already in the box is taken as notes** for the intro to be written. There is no second box for directions.
- **Workshop characters the notes name are described to the model,** up to six of them.
- **A written intro is two to four paragraphs.** No setting for length or style.
- **One player's name, written out by the model, is turned back into `{{user}}`.**
- **A copied intro is named after its character** ("Vex: first message"), and the card's `{{char}}` becomes the character's name.
- **A character's intros go into a campaign's list,** not straight into one story.

From **All of them, as swipes** (PR 54):

- **The story keeps the intro showing when the first reply is asked for,** and a story named after its first intro takes the new one's name.
- **Offered on a story's first chapter only,** and "Only make the story" with all of them keeps no intro on the story.
- **It opens on the first intro in the list.**

From **One intro picked, the others after it** (PR 55; Dazia chose this on a card):

- **Only on a story's first chapter.** A later chapter opens with the one picked alone.
- **A story's own intro brings the others only when it came from the campaign's list.** One written just for the story, or **No intro**, opens alone.
- **The others follow in the list's order,** and one with the same words as the picked one is left out.

## Quests

See [[Quests]].

- **The narrator points quests out and you decide.** Asked on a card on 12 Dec 2026, with three choices: the narrator suggests and you decide (this is what was built), the narrator changes quests itself, or only you change them. Not answered yet.
- **One main quest at most,** and the first quest of a story starts as the main one.
- **Complete and Abandon do not ask first,** because Reopen undoes either. Delete asks.
- **Cut to it makes the quest the main quest,** and your next message ends the cut.
- **Quest ideas on request are not built.** DES could suggest quest hooks when asked. Announced as a second step; it waits on your word.
- **The offers read the latest 20 messages,** and a story keeps at most 200 quests.

## Make this chat a chapter

Asked in the plan, not answered. See [[Make this chat a chapter]].

- **Only the chat open now** can be made a chapter. No list of older chats.
- **Messages are copied exactly as they are,** so DES tracker blocks inside the text are kept.
- **The old chat's header is not carried over** (author's note, variables, another extension's trackers).
- **The story must already exist.** No "new story" choice on the screen.

## Copy from DES

Told to Dazia in the plan on 12 Dec 2026, not answered. See [[Copy from DES]].

- **Where each DES campaign starts out in the preview:** the campaign of the same name when there is exactly one, otherwise a new campaign in the world that matches its DES world.
- **A chapter with the same title as a DES scene counts as already copied,** so the chapters copied by hand are not brought twice.
- **Items, quests and canon are copied once for each story,** into the story that holds its latest scene.
- **Items from two DES stories that land in one campaign are put together.**
- **What DES's canon ledger says about a Workshop character goes to that character's memory;** the rest goes to the story's Canon lorebook, and scene recaps become its history.
- **Settings are ticked the first time only,** a part DES had switched off is never switched off here, and the tracker setting is not copied.
- **A DES campaign with no world of its own becomes a new world,** unless another place is picked.
- **Maps, places, clocks and world news are saved in one holding file** until they have a home here.
- **The button is on both the Worlds screen and the Workshop's list,** and the screen's way up is Worlds.

## Doom Scroll

See [[Doom Scroll]] and [[Speaker marks]].

- **The bigger picture is the same size on a phone,** and there a speaker carrying on is not held in line beside it, so their words use the whole width (PR 57). On a wider screen they stay in line, as in DES.
- **DWE starts on Both:** the narrator names each speaker and colours the line. You asked for the three-way toggle (14 Dec 2026) and did not say which it starts on. An install where a way was already picked keeps that pick. The toggle is one for the whole app.
- **The toggle is in Settings as well as in a chapter's ⋯ options.**
- **Both is written as one tag:** a colour tag that also carries the speaker's name and mood.
- **One line near the end of the chat reminds the narrator to mark who is speaking,** in all three ways. DES puts its colouring rule at the very end; here it sits just before your last message, so what you wrote is still the last thing the narrator reads.
- **A Workshop character is always drawn in their Workshop colour,** even when the narrator wrote the line in another colour. Someone the Workshop does not know is drawn in the colour the narrator gave them, and the narrator is told that colour again with each reply.
- **A line in a known character's colour with no name shows as "Unknown"** when the toggle is on By name. Whether that is wanted is undecided.
- **Your own message shows your character's picture and name.**
- **The faint hover highlight on rows was left out,** because it made scrolling with a mouse slower than SillyTavern's own screen.
- **DES's five other chat setups and its size and spacing sliders were not brought over.**
- **A reply being carried on is sent to the model as it was written,** tags and all, for that one request, even when a Regex script of yours takes tags out of what is sent. It is the only way SillyTavern writes the reply back whole. See [[Carrying a reply on]].
- **Ordinary chats are not protected the same way.** In a chat that is not a chapter, a Continue with such a script still strips the reply, as on SillyTavern's own screen.
- **A style block the model writes is left out of Doom Scroll,** where SillyTavern keeps it inside that one message. Here it could restyle the whole app. Told to Dazia with the plan on 18 Dec 2026.
- **The model's HTML stands in a row of its own with no name over it,** and only blocks are drawn (a box, a table, a picture), not small tags inside a line.
- **Should a chapter send every earlier reply as written?** A script that removes tags also hides DWE's own marks from the narrator in every earlier reply. DWE could set such scripts aside for chapters. Not done: it is your script.

## Reading aloud

Told to Dazia in the plan on 13 Dec 2026. Four questions were answered (see the [[Decision log]]); these were not asked or not settled. See [[Reading aloud]] and [[Voices]].

- **A character's own voice whenever they speak,** not only while they are in the Cast View as DES had it. Dazia's answer was "yes?", so it is built, and easy to change back.
- **Off until switched on in Settings.** Once on, new replies are read by themselves, and the speaker at the top of a chapter switches that off and on.
- **That speaker is one more round button in a chapter's header.** On a phone it is the sixth, and the chapter's name beside it is cut shorter. It could live somewhere else on a phone.
- **A reply you stopped by hand is not read,** and sending your next message ends whatever was being read.
- **A limit of 300 lines read by themselves** since the page was loaded, after which it stops and asks. DES had a limit of 300 requests. Reading with the speaker on a message is never counted.
- **OpenRouter and the voices made in DES go through the server part,** so they need its setup, and a server part set up earlier needs its setup run once more. ElevenLabs and Google's standard voices need only a key.
- **OpenRouter uses the OpenRouter key SillyTavern already keeps for chat, and Google the Google key SillyTavern keeps.** A key saved under Reading aloud is therefore also the one SillyTavern uses for that service's models in chat.
- **"Use the Google key DES kept" makes that key SillyTavern's Google key in use.** Keys SillyTavern already had stay in its key manager.
- **A key is taken away in SillyTavern's own key manager,** not from DWE.
- **A voice made in DES is read with the Google model picked in Settings when that is a Gemini 3.8 one, and with the lighter 3.8 model otherwise.**
- **Read as it is written means line by line:** every 900 thousandths of a second the lines that are finished are read, and the last line waits until the next one begins.
- **Hearing an ElevenLabs voice in the Workshop plays its own sample,** which costs nothing; a Google voice says one short line, which is a request.
- **DES's one "delivery note" for every voice was not brought.** Each character's own note on how they speak, and the Narrator's, are.
- **Chapters only.** An ordinary SillyTavern chat in Doom Scroll is not read by DWE; SillyTavern's own TTS still can.
- **A warning, not a switch,** when SillyTavern's own TTS is also set to read new messages: DWE says so in Settings and changes nothing of SillyTavern's.
- **Copy from DES lists the voices made in DES whether or not the settings box is ticked,** and never replaces a Narrator's voice already picked here.

## Image generation

Told to Dazia in the plan on 14 Dec 2026. Four questions were answered (see the [[Decision log]]); these were not asked or not settled. See [[Image generation]] and [[How a picture is made]].

- **A new picture is shown first,** with Use this picture, Try again and Discard. DES replaced the portrait at once and had Restore Previous.
- **Write it for me under the Appearance box.** DES had the model write a separate Portrait prompt line; here the Appearance box is that line.
- **A character's LoRAs belong to a version,** like their picture, so a campaign's version can have its own.
- **The Shape set in DWE applies to both sources.** With SillyTavern's Image Generation, DWE asks for its own size, not the one set in that extension.
- **A picture SillyTavern's Image Generation made for DWE is fetched, and SillyTavern's own copy removed.**
- **ComfyUI starts at 25 steps, CFG 7, euler, normal, and 180 seconds before a picture is given up.** What DES had comes with Copy from DES.
- **A pasted workflow is refused when SillyTavern already has one of that name.**
- **One picture at a time,** and a picture being drawn is lost if the tab is closed: the server part does not keep it going.
- **The test picture is a made-up traveller,** and is never kept.
- **Copy from DES brings image generation's settings with the settings box,** and gives a character already here DES's LoRAs only when they have none.
- **A portrait is drawn by itself only when a character has none** (see Missing portraits, below). DES could also redraw a portrait when a character's state changed, or with every reply. That is planned as its own step.

The button "Copy DES's image settings" (15 Dec 2026) was asked for in two lines. How it behaves is Claude's choice:

- **It shows what DES keeps first, and brings it on "Use these here".** Looking changes nothing.
- **It sits under Test, in "Where pictures come from",** and is only there when DES has been used in this SillyTavern.
- **The same press gives DES's LoRAs to characters already here who have none.** LoRAs set here are never changed, and characters not brought yet still come with Copy from DES.
- **The model, text encoder and VAE that DES's workflow names go into the Model, CLIP and VAE boxes here,** because DES keeps those boxes empty and "all the model info" is inside the workflow. Only into a box that is empty here: a name typed here is never replaced.
- **Test runs by itself once the settings are brought.**
- **Portraits use DES's workflow too afterwards,** because DES had one workflow for every picture and so does DWE.
- **DES's switches are not brought:** scene pictures and missing portraits drawn by themselves stay as set here. DES's choices for pictures of places are not brought either.
- **A workflow with no place for the prompt is refused** with a line that says so.
- **A workflow's words are filled inside a longer line too,** as DES does, but only the words DWE fills. Anything else between percent signs is left as the workflow has it.

## Scene pictures

See [[Scene pictures]]. Built on Dazia's "scene pictures next" and their description of them in DES.

**Asked on 14 Dec 2026 and not answered yet:** where a scene picture shows once it is drawn. In the chat under its reply (built), in Cast View's scene panel, or both.

Not asked, or not settled:

- **Off until switched on,** in the Image generation section of Settings.
- **Every 5 replies, 12 messages read, the wide shape.**
- **Counted in the narrator's replies,** not in your messages.
- **The LoRAs of the characters in the scene go into the picture,** the players' first, with a switch to leave them out.
- **Picture this scene on any reply,** behind its ⋯, drawn as the story stood at that reply.
- **Draw picture again and Remove picture.** Removing asks first and deletes the picture's file.
- **A tap on a picture opens it by itself** in a new tab.
- **Another version of a reply that has a picture** is not drawn again by itself.
- **By itself only while the chapter is on the screen.**
- **After two failures in a row it stops trying by itself** until one asked for by hand works or the chapter is opened again.
- **A picture is kept as a WebP file, at most 1,536 pixels on its longer side.**
- **The model is told to describe one moment in 60 to 140 words and never to write a name.** "Asked of every description" in Settings adds to that.
- **Copy from DES brings DES's scene picture choices, never its switch.**

## Missing portraits

See [[Missing portraits]]. Built on Dazia's "There should be an option to generate pics for characters that don't have them as they enter chat" (18 Dec 2026). Dazia chose "Workshop characters only" on a card the same day.

Not asked, or not settled:

- **Off until switched on,** in the Portraits part of the Image generation section.
- **Players get a picture too.** DES drew one only for the characters the narrator brought in.
- **The picture is kept at once,** with no "Use this picture" step, as DES did.
- **The Appearance the model writes for an empty box is saved into that box.**
- **Only after a reply,** never on opening a chapter, and three seconds after it so a scene picture due after the same reply goes first.
- **A failure ends the round,** a character whose picture failed or was stopped is not tried again until the chapter is opened again, and two failures in a row stop it until then.
- **What the scene tracker says a character is wearing** is given to the model as a note when it writes an empty Appearance.
- **Not in a finished chapter.**
- **Copy from DES never brings DES's choice,** so a copy never starts pictures by itself.

## Workshop

- **Whether the tab should be renamed from "Characters" to "Workshop".** Asked, not answered. See [[Workshop]].
- **That "the new workshop" means the Characters tab.** That was a reading of what Dazia said by voice.
- **How the picture tiles look:** upright tiles with a thin line in the character's colour under the picture, player characters first, and a wider screen on a desk.
- **The find box,** which was not asked for, and **"with a picture" as a choice of who is shown,** not as an order.
- **The buttons at the top of the tiles,** with Stat list and Copy from DES as quiet words.
- **"Sort by world" and "sort by campaign" as one Where choice that narrows the tiles,** with how many characters are in each place, not as a new order or as headings.
- **With a campaign chosen, a tile shows that campaign's picture and opens that version;** with a world chosen it shows Base. "No campaign yet" means no version at all.

## Cast View and the scene tracker

See [[Cast View]] and [[Scene tracker]].

- **Which details the tracker keeps for each character.** Asked on 12 Dec 2026 with three choices (mood, action, outfit and thoughts; mood and action only; or everything DES had, with relationships). Not answered. It keeps the first: mood, doing, wearing, thinks.
- **The scene's starting facts are time, date, weather and place,** and you can untick any or add your own.
- **The tracker's choices are one set for the whole app,** not one per world or campaign.
- **The Cast View's column is on the left** of the chat on a wide screen. On a phone it is a row above the message box, which hides while you type.
- **Hide takes a card off the Cast View for that chapter only,** and the narrator is still told the character is there.
- **Someone brought in is announced to the narrator once,** in the next reply.
- **Everyone who has left is kept under "Earlier in this chapter".**
- **Left out from DES's panel:** thought bubbles drawn over the chat, relationship badges, stats bars on the cards, the panel's own themes.
- **Folding the Cast View, the items and the quests into one panel** was floated and not decided. Today the Cast View is its own column and the others share a drawer.

## Phone gestures

See [[Phone gestures]]. The plan Dazia approved said most of these; they are here because a plan read aloud is not the same as the thing in the hand.

- **Swipes only on a screen under 1000 pixels wide.** A tablet held sideways gets none.
- **The row of faces stays,** and the whole-screen Cast View is a second way to see it.
- **What a large card shows:** picture, name and the tracker's lines. No stats and no description; those are on the sheet a tap opens.
- **The words on the Atlas's page.**
- **Both gestures on from the start,** each with its own switch in Settings.
- **Three taps open the menu even while the D button is switched off,** and three more put it away.
- **No button for the two pages.** Without a touch screen there is no way to them.
- **One page at a time:** from the Cast View to the Atlas is two swipes.

## Personalities

See [[Personality tab]] and [[Who is in the scene]].

- **Five quotes go out at a time,** and a character with more takes turns through them.
- **The note sits four messages from the end of the chat.**
- **At most eight characters get a note.** Who is in the scene now comes from the [[Scene tracker]]; six messages are read back only when a reply has no block.
- **A character keeps at most 40 quotes.**
- **The Identity tab's "How they speak" box is gone.** Its lines became the character's first quotes.

## Campaign versions

See [[Campaign versions]].

- **Player characters can have versions too,** like NPCs.
- **Personality and quotes are a version's own.**
- **Name, also known as, pronouns, colours and stats are shared** by every version of a character.
- **A version is a whole copy.** A later change to Base does not reach it.
- **The copy from DES asks where each DES campaign goes here,** and suggests a campaign you have only when exactly one has its name.
- **A character keeps at most 40 versions.**
- **A version with lorebooks of its own uses only those,** none of Base's (PR 56).
- **The Workshop characters in the scene bring their lorebooks,** not only the players (PR 56).

## Dice

See [[Dice]] and [[How a roll is kept]].

- **Casting, talents and NPC tiers: with the dice, or after?** Asked on 12 Dec 2026, not answered. "The core dice now, those next" was recommended and is what was built.
- **A roll is kept in its message,** as a small tag, with no list of rolls beside the chat.
- **A roll the narrator calls stops its reply,** is made on the spot, and the reply carries on by itself. At most three times in a row.
- **The notes after a call move in front of it** when it is rolled (the scene block, an items or quests note), so the reply carried on ends on the roll; and a carry-on that comes back empty is asked once more, never a third time. Chosen on 19 Dec 2026 to keep the story going after a roll.
- **The rules as they start:** practised adds 2; Easy 10, Medium 15, Hard 20, Very hard 25, Nearly impossible 30; a natural 20 and 1 decide; the narrator calls sparingly, and for other characters too.
- **Resisting another character:** the number to reach is 8, plus the practised bonus, plus their bonus.
- **The dice tool, chosen by itself:** used whenever the connection can call tools, the tag otherwise, with no switch. A call repeated before the player writes again gets the roll already made. Its roll is kept in the message SillyTavern keeps the call in. Carry on at once and Wait for me don't apply to it, since SillyTavern always goes on after a tool call. Chosen on 19 Dec 2026.
- **One thing DES did is left out:** one more call to have the AI rate the difficulty.
- **Your own roll is made when the message is sent,** not when it is picked.
## Items

See [[Items]].

- **A pack belongs to one character in one campaign.** Asked on 12 Dec 2026, with two other choices offered: the pack follows the character into every campaign, or each story has its own. Not answered.
- **Items are switched on from the start.**
- **Only the characters you play have packs.** What NPCs carry is not tracked.
- **A pack and a shared stash, as boxes.** No separate lists for clothing, for things stored in named places, or for property.
- **16 boxes in a pack and 8 in the stash to start with,** and a full pack turns a new kind of item down.
- **The 69 item symbols were drawn for the project,** and one is picked from the item's name.
- **The narrator records a change with a tag at the end of its reply.** DES's other way, a tool the model calls, was not brought over.
## The prompt viewer and space in the prompt

See [[Prompt viewer]] and [[Space limits]].

- **The starting shares:** setting 10%, personality 8%, relationships 7%, canon 10%, lorebooks 10%. Asked in the plan, not answered.
- **Items and quests share one share of 7%, and everything else has 3%.** They landed while this was built, so this was not in the plan. It makes 55% in all, where the plan said half: at least 45% is always the chat's.
- **What is left out first when a kind is over its share:** what matters least (the character named longest ago, the lorebook entry lowest in its order, the broadest description). The other way offered was trimming everything of that kind evenly. Asked in the plan, not answered.
- **The narrator's rules have no limit** and are always sent whole.
- **The limits are on from the start,** with a switch in Settings.
- **A share can be set from 0 to 90,** and together they may add up to more than 100. Settings shows the total.
- **The viewer is a full screen,** not a panel over the chat, and **keeps the last prompt only.**
- **It is offered from the D button and the chapter's options only while a chapter is in play.**

## Memory

See [[Canon memory]], [[Memory panel]] and [[Memory tab]].

- **On from the start, every 10 messages, reading the last 20.** Those numbers were in the plan. Whether they suit real play, only play will tell.
- **The newest reply is not read until you have answered it,** so a reply you swipe away leaves nothing behind.
- **One Canon lorebook for each story,** with always-on history entries for each chapter, 2,000 characters to an entry.
- **When the Canon share of the prompt runs short, the oldest history goes first,** then the canon entries whose names came up. The history being written is kept to the last.
- **People who are not in the Workshop are kept only in the Canon lorebook.** Asked on 12 Dec 2026, not answered. The other ways offered: make a Workshop character for them, or ask each time.
- **One call does everything, on the same connection and model as your replies.** A second pass, or a cheaper model for memory, can be added.
- **The list to look over is a panel inside the chapter,** opened with a quill at its top. It keeps the last eight updates.
- **The narrator is told the past of the characters you play, never how they feel about anyone.**
- **Text brought over from DES stands in for how two characters stand,** until memory or you write it. In a campaign that has its own version of the character, that version's text from DES is used first.
- **The Memory tab shows every campaign's block** whichever campaign version is lit above it. It could narrow to the lit campaign instead.
- **How much is told:** about 1,400 characters for a character in the scene and 700 for a player character's past, the newest first.
- **When memory is over its share of the prompt, relationships are kept longest.** The past of the characters in the scene goes first, then the past of the characters you play. See [[Space limits]].
- **Deleting a character deletes their memory. Deleting a story leaves its Canon lorebook** in SillyTavern, where the Lorebooks tab shows it as not attached.

## Lorebooks

See [[Lorebooks tab]], [[Lorebook layers]] and [[How lore reaches a reply]].

- **SillyTavern's engine picks which entries reach the AI.** The question was asked and never answered. A matcher of DWE's own is not built.
- **A Select button for phones,** not a long press. Leaving the tab ends a selection.
- **Story links as a third layer,** on top of the agreed world, campaign and character layers.
- **"+ New entry" makes the entry at once.**
- **Inside the folders Dazia approved:** "Not attached" starts shut once anything is attached, and opens for a book just made or the one that is open; a book attached in two places shows in both folders; which folders are open is forgotten when the page is loaded again.
- **A rename done in SillyTavern's own editor is not followed by itself.** The links show "Not found" and you point them at the new name in one step. SillyTavern gives an extension no word that a book was renamed.
- **A book SillyTavern itself links to a character or persona can't be renamed from the Lorebooks tab,** because SillyTavern's own links would be lost. The tab says to rename it in SillyTavern.
- **A copy that was changed in DWE is written out beside SillyTavern's book** as "… (from DWE)", and you choose which to keep. Nothing is merged for you. See [[Moving the old lorebook copies]].
- **A world's file still carries its lorebooks' contents,** and a same-named book that differs stays yours unless you choose the file's. See [[World file]].
- **A second Canon book of the same name gets a number** ("Canon - Jack (2)") when two stories share a name.

## When a reply fails

See [[When a reply fails]]. Dazia asked for a way to send a failed message again and for the reason it failed (16 Dec 2026). How it was built is Claude's choice throughout.

- **"Failed" was read both ways:** a message SillyTavern never took, and a reply that errored or broke off part way. Both were built.
- **A reply you stop yourself gets no note,** and neither does one the dice stop for a roll.
- **The reason is not kept across a reload.** The message still offers Send again; the note is gone.
- **Send again shows on any unanswered newest message of yours,** not only after a failure: also after a reload, after a reply was stopped before its first word, and after a reply was deleted.
- **A reply that finished while an error was reported gets a softer note,** "This reply may be cut short", with the choice to carry on or ask again.
- **The plain-word reasons and their wording.** They are worked out from the status and a few words of the error. The error as it came is always under Details.
- **Nothing is asked again by itself.** An automatic retry was not built: a reply that fails for lack of credit would fail again and again.
- **After a failed Continue or a failed new version, Regenerate is not offered in the note,** because it would throw away a whole reply or every earlier version.

## Three taps in Doom Scroll

- **Only in Doom Scroll.** On every other screen, and over SillyTavern's own, three taps still open the D menu.
- **Back and Escape** bring everything back too, as three more taps do.
- **With the D button switched off,** three taps in Doom Scroll no longer open the D menu; it is reached from SillyTavern's extensions menu or another screen.

## Back button

See [[Back button]]. Dazia said "Yes" to Back closing what is open and asking before leaving (18 Dec 2026), then asked for Back to lead to the chat, with "Do nothing" or "Warn, then leave" there as an option, starting on doing nothing (22 Dec 2026). The rest is Claude's choice.

- **Every screen goes straight to the open chat,** a Settings section included, not a step at a time.
- **On SillyTavern's own screen** Back closes its drawer or popup, then brings Doom Scroll back up.
- **With no chat open,** Back still climbs to Worlds and asks there.
- **A notice and a second Back** ("Press Back again to leave SillyTavern.") in place of a Yes / No question, when set to leave.
- **On a touch screen only, on from the start,** with a switch in Settings.
- **Eight Backs in a row** stay in the app without a tap between them.

## Settings, theme and replies

- **The Settings menu in eight sections is built on "Just go ahead and build it I doubt it will be the last version"** (14 Dec 2026). The picture Dazia saw showed the eight names and a line under each. Everything else about it is Claude's choice. See [[Settings]].
- **Which setting sits in which section:** who is speaking, rows or cards and SillyTavern's own screen under Doom Scroll; the scene tracker, items and dice under Playing a chapter; personalities, memory and the space limits under What the narrator is told; the phone-lock fix, screen awake, the D button and the gestures under Phone and controls.
- **Opening Settings on a wide screen shows the first section, Look, beside the list.** It does not remember the section used last.
- **Under 900 wide the list and a section are separate pages,** with a line at the top that leads back to the list.
- **The words of the line under each section's name.**
- **Rows or cards can be chosen in Settings too.** It was only in a chapter's ⋯ options.
- **Your data holds links to Copy from DES and Import a world,** and the old lorebook copies. The buttons on the Worlds screen and in the Workshop stay where they were.
- **The prompt viewer has no row of its own in Settings.** Its button stays at the end of Space in the prompt.
- **Gold is the default accent.** That was a recommendation. Which stays the default, and whether all three accents stay, is Dazia's to say after trying them. See [[Theme and accent]].
- **Lists drawn as cards, and DWE's own tick boxes and radio buttons.**
- **Replies that keep going cover every SillyTavern chat,** not only DWE chapters, with a switch to turn it off. Chosen because the question was not answered. See [[Replies when the phone locks]].
- **Doom Scroll runs the full width of the screen under SillyTavern's bar,** wider than SillyTavern's own chat column. See [[How chats open]].
- **SillyTavern's own screen, once asked for, stays up until DWE is opened again or the page is loaded again,** whatever chat is opened meanwhile. See [[How chats open]].
- **✕ and Escape on DWE's other screens lead back to the chat in Doom Scroll,** not to SillyTavern's screen. See [[Getting around]].
- **At the start, an ordinary chat comes back as its character's latest chat; a finished chapter or a deleted character opens nothing, and nothing is said about it.** See [[How chats open]].
- **An ordinary chat is shown as it is:** usable from Doom Scroll, not made a chapter, with nothing of DWE's sent to the model. Dazia left this to be decided; the result is not confirmed. See [[Ordinary chats in Doom Scroll]].

## Update and branches

- **It sits first in Settings › Your data.** It could go in Phone and controls, or have a section of its own. See [[Update and branches]].
- **Switch & Reload asks in the block itself,** not in a browser popup as DES does.
- **A Reload the page button after an update.** DES only says to reload.
- **The wording follows DWE's plain style,** not DES's word for word.

## What a player brings

See [[What you bring and what DWE does]].

- **Where the line is drawn.** Eleven things are the player's: SillyTavern, a model and preset, the extension, a browser, a player character, their world and story, their lorebooks, their pictures and other extras, the phone's server part, their own way in from outside, and DES if they want to copy from it. Claude drew that list from the code. Dazia has confirmed one line of it, the lorebooks, and has not gone through the rest.
- **Lorebooks are marked as needed, with what happens without one.** Dazia said they are the player's. Whether DWE should refuse to start a chapter that has no lorebook was not said, and it does not.
- **"Cover everything outside of that" is read as a promise.** Whatever is not on the player's list is DWE's to do, and what DWE does not do yet is listed as work still owed, not handed to the player.
- **How players get the extension is not decided.** The repository is private, so nobody else can install it yet.
- **The page lives only in this vault.** A copy to hand to players outside the vault was not made.

## This vault

- **Pictures of each screen** are kept in the vault, small, about a megabyte in all. See [[Picture tool]].
- **`npm test` fails when a file is not named in the vault** or a link is broken. See [[Keeping this vault current]].
- **Features being built share one page,** [[Coming next]], until they are on main.
- **The vault is the `docs` folder itself,** and a `My notes` folder inside it is left alone by git. See [[How to use this vault]].

## Author's Note presets

See [[Author's Note presets]]. Built on Dazia's ask of 19 Dec 2026. Chosen by Claude and not yet confirmed:

- **Chapters only.** Ordinary chats in Doom Scroll get no Note button, like every chapter tool.
- **A preset goes in as a line at the end of the note,** and the note itself is the only record of which presets a chat uses.
- **One preset to start with,** "Do not parrot the user.", in Dazia's own words.
- **The Settings block sits in What the narrator is told.**

## Tracker data on the last 10 messages

- Read as what is sent to the narrator. The saved chat keeps every hidden tag, since Doom Scroll, the items and the dice read them there.
- The scene block still goes out on the newest reply only, not on all 10, because that was already tighter.
- Ten is fixed, not a setting.

## Notification log

See [[Notification log]]. Built on Dazia's ask of 22 Dec 2026. Chosen by Claude and not yet confirmed:

- **A screen of its own**, from a "Notifications" line in the D button's menu on every screen and from Settings > Your data.
- **Kept across a reload**, the last 200, in the browser.
- **The same pop-up within ten seconds is counted on one card.**
- **No red dot on the D button** for a new error; asked, not answered.

## Ending a chapter

See [[Ending a chapter]]. Built on Dazia's ask of 22 Dec 2026. Chosen by Claude and not yet confirmed:

- **Both ways are offered**: End chapter alone, and End and start the next chapter in one go (the main button).
- **Ten messages** from the end go into the next opening word for word.
- **The note rides the whole next chapter** and can be changed there under Notes from last chapter.
- **Threads do not become quests by themselves** yet.
- **The rebuilt page (PR 73)**: What happened is carried to the next chapter; End and continue here keeps the same players and starts without showing the first message; Canon lines are changed at once on Save or Delete, not when the chapter ends; DES's Undo is not built (reopen the chapter instead); pages of about 24,000 letters.

## Saves across devices

See [[Saves across devices]]. Built on Dazia's "Sure do it", 22 Dec 2026. Chosen by Claude and not yet confirmed:

- **Where both devices changed the very same thing, the save being made wins,** without asking.
- **A record one side deleted and the other changed is kept.**
- **5 copies of each file, at most one every 15 minutes** for ordinary saves (always before a merge, a put back or a delete).
- **Items and memory get no kept copies,** only worlds and the character file, as asked.
- **Kept copies sit in Settings › Your data, under Update.**

## Pictures past the tunnel

See [[Server plugin]]. Built 22 Dec 2026 after Dazia's screenshot of Cloudflare's 524 page in place of a picture. Chosen by Claude and not yet confirmed:

- **Only ComfyUI pictures are kept going,** since that is what Dazia's setup uses; other services behind SillyTavern's Image Generation are not.
- **A finished picture waits 15 minutes on the server** to be collected, against a reply's 12 hours.
- **It rides on the phone-lock fix's switch:** with that switched off, pictures go the usual way too.

## Related

- [[Decision log]]
- [[Known gaps]]
