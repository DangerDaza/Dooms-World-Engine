---
tags:
  - dwe/reference
status: on main
updated: 2026-12-22
---
# File map

Every file DWE ships, what it holds, and the page of this vault that explains it.

> [!info] This page is checked
> `npm test` fails when a file in the repository is not named on this page, or when this page names a file that is gone. That is how the vault is kept from falling behind the code. See [[Keeping this vault current]].

A file marked **plain** has no SillyTavern and no page in it: it is logic that can be tested on its own. See [[SillyTavern bridge]].

## Where it starts

| File | What it holds | Page |
| --- | --- | --- |
| `manifest.json` | Tells SillyTavern this folder is an extension, and which script and sheet to load. | [[How it sits inside SillyTavern]] |
| `index.js` | The only file that touches SillyTavern directly. Builds every part and wires them together. | [[SillyTavern bridge]] |
| `src/sillytavern.js` | Everything asked of SillyTavern (the stage card, chats, the name, prompts, pictures), behind one object. | [[SillyTavern bridge]] |
| `src/shell.js` | The full-screen view: hides SillyTavern while DWE is open and puts it back. All of it for most screens; only its chat area for Doom Scroll, which stands under its top bar. | [[Full-screen shell]] |
| `src/app.js` | Which screen is up, and what the world screens' buttons do. Hands every click to the part it belongs to. | [[How screens are built]] |
| `src/screens.js` | The top bar, the tabs, the breadcrumb, and picking the right screen for a route. Plain. | [[Getting around]] |
| `src/html.js` | Makes text safe to put on the page. The only way text reaches it. Plain. | [[How screens are built]] |
| `src/words.js` | Small wording shared by screens: plurals, and "today" or "3 days ago". Plain. | [[How screens are built]] |

## Worlds, campaigns, stories

| File | What it holds | Page |
| --- | --- | --- |
| `src/model.js` | Worlds: World > Campaign > Story > Chapter, a campaign's intros and a story's own, ids. Plain. | [[Worlds model]] |
| `src/store.js` | Files: worlds and their short list (also shared between devices in a file of its own), the character library, and the disks they are written to. Each save reads the file first and merges in what another device saved. | [[Storage]], [[Saves across devices]] |
| `src/saveMerge.js` | Merging a copy being saved with the file as another device left it, record by record, and finding which version a copy was made from. Plain. | [[Saves across devices]] |
| `src/keptCopies.js` | Kept copies: the last few versions of each world and the character file, taken before they are saved over, and their list. | [[Saves across devices]] |
| `src/worldScreens.js` | The Worlds screen's markup: the row, the panel under it, the form. Plain. | [[Worlds screen]] |
| `src/worldsView.js` | The only file that touches the row of spheres: which is in the middle, arrows, keys, the wheel. | [[Worlds screen]] |
| `worlds.css` | The Worlds screen's sheet, and how a sphere's layers move. | [[World spheres]] |
| `src/worldLooks.js` | The kinds of world, their sets of colours, and the whole sphere from a world's look. Plain. | [[World spheres]] |
| `src/orbs/draw.js` | Shared drawing helpers for the spheres. Plain. | [[World spheres]] |
| `src/orbs/planet.js`, `src/orbs/city.js`, `src/orbs/realm.js`, `src/orbs/land.js`, `src/orbs/station.js` | One drawing for each kind of world. Plain. | [[World spheres]] |
| `src/campaignScreens.js`, `src/campaignActions.js` | A world's campaigns as cards, the form with its symbol picker, and what their buttons do. | [[Campaign cards]] |
| `campaigns.css` | The campaign cards' sheet. | [[Campaign cards]] |
| `src/icons.js` | The 52 symbols a campaign's card can carry, drawn for this project. Plain. | [[Campaign symbols]] |
| `src/openings.js` | Scene Zero intros: a campaign's list (add, change, delete), a story's own copy, which intro a form picked, and filling in the players' names. Plain. | [[Scene Zero intros]] |
| `src/openingScreens.js` | The intros' markup: the list on a campaign's screen, the new story form, a story's own intro, the choice of an intro that the chapter start form shares, the "Write one for me" row under each box, and the form that copies a SillyTavern character's intros. Plain. | [[Scene Zero intros]] |
| `src/openingActions.js` | What those buttons and forms do: keeping the list, making a story, handing a new story to the app to start, asking the model for an intro, and copying a character's intros in. | [[Scene Zero intros]] |
| `src/openingWriter.js` | "Write one for me": what the model is asked for an intro (the world, the campaign, the story, who plays, the notes in the box), and what is kept of its answer, with the player's name left open. Plain. | [[Scene Zero intros]] |
| `src/openingCards.js` | A SillyTavern character's first message and alternate greetings as intros, in plain words, and the list of characters to choose from. Plain. | [[Scene Zero intros]] |
| `src/openingPage.js` | The one intros file that touches the page: marks the button while the model writes, puts the answer in the box, and swaps back to what was there. | [[Scene Zero intros]] |
| `openings.css` | The intros' sheet: the choice of an intro, the list's rows, a story's own intro, the row under a box, the form that copies a character's intros. | [[Scene Zero intros]] |

## A world as one file

| File | What it holds | Page |
| --- | --- | --- |
| `src/worldFile.js` | What a world's file is: its lines, which characters and lorebooks go with a world, reading a file a line at a time, and the plan that says what bringing one in would do. Plain. | [[World file]] |
| `src/worldFileExport.js` | Writes a world's file: reads the world, the characters, the lorebooks (from SillyTavern), each chapter's chat and the pictures. Writes nothing of DWE's. | [[World file]] |
| `src/worldFileImport.js` | Brings a file in: looks at what is here, then does what the plan says, in an order that leaves no half a world. | [[World file]] |
| `src/worldFileScreens.js` | The Export screen's and the Import screen's markup. Plain. | [[Export and import a world]] |
| `src/worldFileActions.js` | What those two screens' buttons do. | [[Export and import a world]] |
| `world-file.css` | Those two screens' sheet. | [[Export and import a world]] |

## Copying from DES

| File | What it holds | Page |
| --- | --- | --- |
| `src/desWorlds.js` | Reads what DES saved besides characters: its worlds, campaigns, stories and scenes, what each story carried (items, quests, the canon ledger), the voices made with Google there, and the settings that have a match here, image generation's among them. Plain, and only ever reads. | [[Copy from DES]] |
| `src/desChat.js` | Cleans a copy of a DES chat: takes out the tracker blocks and tags DES had the narrator write, and everything DES kept on the messages. Plain. | [[Copy from DES]] |
| `src/desCopyPlan.js` | The preview: where each DES campaign and story would go, which chapters are new and which are already here, and the counts. Does nothing itself. Plain. | [[Copy from DES]] |
| `src/desCopyRun.js` | Looks at DES and at what is here, and does the copy in an order that can be stopped and run again. | [[Copy from DES]] |
| `src/desCopyScreens.js` | The Copy from DES screen's markup: looking, the preview, the copy running, and what came. Plain. | [[Copy from DES]] |
| `src/desCopyActions.js` | What that screen's boxes and buttons do. | [[Copy from DES]] |

The characters' part is `src/desImport.js` and `src/desImportRun.js`, under Characters below.

## Chapters and play

| File | What it holds | Page |
| --- | --- | --- |
| `src/chapterListScreens.js`, `src/chapterListActions.js` | The chapter list on a story's screen, the form that starts a chapter, the Continue strip, and what their buttons do. | [[Chapter list]] |
| `chapter-list.css` | The chapter list's sheet. | [[Chapter list]] |
| `src/chapters.js` | A chapter as a SillyTavern chat: its file's name and the line in its header that says which chapter it is. Plain. | [[Stage card]] |
| `src/play.js` | Starting, entering, reading, finishing and making a chapter from a chat, and keeping SillyTavern set up while one is open. | [[Playing a chapter]] |
| `src/prompts.js` | The one prompt registry. Every piece of text sent to the narrator is an entry here, given as pieces that each name their kind. Plain. | [[Prompt registry]] |
| `src/scene.js` | Reads the latest messages for Workshop characters named in them. The Cast View uses it for whoever your newest message names. Plain. | [[Who is in the scene]] |
| `src/castPrompt.js` | The note the narrator gets on each character in the scene, put together from parts. Plain. | [[Who is in the scene]] |
| `src/adoptChat.js`, `src/adoptScreens.js`, `src/adoptActions.js` | Make this chat a chapter: what can be made one, the copy, the screen, and what it does. | [[Make this chat a chapter]] |
| `src/quests.js` | A story's quests: the list, the one main quest, ending and reopening, the cut to a quest, what the narrator is told, and reading what it pointed out. Plain. | [[Quests]] |
| `src/questScreens.js`, `src/questActions.js` | Quests on the page: the list on a story's screen and in the chapter view's drawer, the header button, what the narrator pointed out, and what the buttons do. | [[Quests]] |
| `quests.css` | The quests' sheet. | [[Quests]] |
| `src/opensIn.js` | How chats open: the one rule for when a chat comes up in Doom Scroll by itself, the last chat used and opening it again at the start, and asking for SillyTavern's own screen. The first half is plain. | [[How chats open]] |
| `src/plainChat.js` | An ordinary SillyTavern chat in Doom Scroll: what counts as one, what the chapter view is handed for it, and whose name goes over its unmarked text. Plain. | [[Ordinary chats in Doom Scroll]] |

## What is sent, and how much

| File | What it holds | Page |
| --- | --- | --- |
| `src/promptSections.js` | The kinds of text DWE adds to a prompt, the share each starts with, and the saved choice. Plain. | [[Space limits]] |
| `src/promptPlan.js` | Gathers every entry's pieces and fits each kind to its share: what is sent, what is cut short and where, what is left out. Plain. | [[Space limits]] |
| `src/promptPipe.js` | The one place prompt text is measured, written to SillyTavern and remembered: counts tokens, keeps the plan, and makes the record of each reply. Plain. | [[Space limits]] |
| `src/loreSpace.js` | Holds the chapter's lorebook and canon entries to their shares, after SillyTavern has picked them. Plain. | [[How lore reaches a reply]] |
| `src/promptRecord.js` | The record of one reply's prompt: every piece, what became of it, and who took the room. Plain. | [[Prompt viewer]] |
| `src/promptViewScreens.js` | The prompt viewer's markup, and the record as plain text for copying. Plain. | [[Prompt viewer]] |
| `src/promptViewActions.js` | What the prompt viewer's buttons do. | [[Prompt viewer]] |
| `src/noticeLog.js` | The notification log: listens to SillyTavern's pop-ups, keeps the list newest first, and the list as text. Plain. | [[Notification log]] |
| `src/noticeLogScreens.js` | The notification log's markup. Plain. | [[Notification log]] |
| `src/noticeLogActions.js` | What the notification log's buttons do. | [[Notification log]] |
| `notices.css` | The notification log's sheet. | [[Notification log]] |
| `src/promptLimitScreens.js` | The Space in the prompt section of Settings. Plain. | [[Settings]] |
| `src/promptLimits.js` | What that section's boxes and buttons do. | [[Settings]] |
| `prompt-view.css` | The sheet of the prompt viewer and of that Settings section. | [[Prompt viewer]] |

## The chapter view and Doom Scroll

| File | What it holds | Page |
| --- | --- | --- |
| `src/chapterView.js` | The only file that touches the chapter view's page: keeps it in step with the chat while a reply streams. | [[Chapter view]] |
| `src/chapterScreens.js` | The chapter view's markup: the header, the options, a message as rows or cards, the message box. Plain. | [[Doom Scroll]] |
| `chapter.css` | The chapter view's sheet, holding the look brought over from DES. | [[Doom Scroll]] |
| `src/stChat.js` | SillyTavern's open chat for the chapter view: its messages, its events, and send, stop, regenerate, swipe, continue, edit, delete, and putting a reply's text right before it is saved. It also tells the failure watch when a reply is asked for and how it ended. | [[Chapter view]] |
| `src/replyFails.js` | When a reply fails: what was learned about it while it was asked for, how it failed, and the plain words for why. Plain. | [[When a reply fails]] |
| `src/replyAnswers.js` | Notes what a reply's request was answered, read from a copy so SillyTavern gets the answer untouched. Plain. | [[When a reply fails]] |
| `src/stNotices.js` | Reads SillyTavern's error notices off the page while a reply is asked for. The one file of this part that touches the page. | [[When a reply fails]] |
| `src/replyFailScreens.js` | The note under a failed reply, the ways to ask again, the line over the message box and the Send again button. Plain. | [[When a reply fails]] |
| `src/readChat.js` | A finished chapter's messages, a page at a time, for reading only. Plain. | [[Finished chapters]] |
| `src/speech.js` | Reads a message: who speaks each line, in what mood and in which colour, and the three ways a speaker can be marked. Plain. | [[Speaker marks]] |
| `src/richHtml.js` | The model's own HTML in a reply (a styled box, a table, a picture): found among the words, comments taken out, and put through SillyTavern's own safety cleaner before it is drawn. Plain. | [[Doom Scroll]] |
| `src/inline.js` | Bold, italics, quotes and the like inside a line, to safe markup. Plain. | [[Speaker marks]] |
| `src/cast.js` | Who a spoken line belongs to, how it looks, and which characters a chapter's text has named. Plain. | [[Doom Scroll]] |
| `src/speakerColours.js` | The colours the narrator has given to speakers the Workshop does not know, read from the chat so the narrator can be told them again. Plain. | [[Speaker marks]] |
| `src/noteTags.js` | Finds the small tags a message may carry for another part of the app (items changing hands, a roll called for). Plain. | [[Parts inside a chapter]] |
| `src/carriedOn.js` | Keeps a reply whole when it is carried on: for SillyTavern's Continue, the copy SillyTavern starts from is put back to the reply as the chat holds it, marks and all. Plain. | [[Carrying a reply on]] |

## Items

| File | What it holds | Page |
| --- | --- | --- |
| `src/items.js` | What the player characters of a campaign carry: packs, the stash, making a change and taking it back, and holding the list of changes against the chat. Plain. | [[Items]] |
| `src/itemMarks.js` | Reads the tag in which the narrator says items changed, and draws its small row in Doom Scroll. Plain. | [[Items]] |
| `src/itemSymbols.js` | The 69 symbols an item can carry, drawn for this project, and picking one from an item's name. Plain. | [[Items]] |
| `src/itemStore.js` | Item files: one for each campaign. | [[Items]] |
| `src/itemPrompt.js` | What the narrator is told: how to record a change, and what is carried now. Plain. | [[Items]] |
| `src/itemsPlay.js` | Keeps a campaign's items in step with the open chapter's chat, and makes the changes asked for by hand. | [[Items]] |
| `src/itemScreens.js` | The Items panel's markup, its header button, and the Items section of Settings. Plain. | [[Items]] |
| `src/itemsPanel.js` | The Items panel as a tool in the chapter's drawer: what its buttons and forms do. | [[Items]] |
| `items.css` | The Items panel's sheet, and its row in Doom Scroll. | [[Items]] |

## Cast View and the scene tracker

| File | What it holds | Page |
| --- | --- | --- |
| `src/sceneTracker.js` | The scene tracker's hidden block: what is asked for, the words that ask, reading it however a model wrote it, and cutting old blocks from what is sent. Plain. | [[Scene tracker]] |
| `src/oldTrackers.js` | Every hidden tag (the scene block, items, quests, rolls, pictures, and what DES left in a chat) taken out of what is sent for messages older than the last 10. Plain. | [[Scene tracker]] |
| `src/castHere.js` | Who is in the scene and what the scene is like, read from the blocks and, when there are none, from the chat. Plain. | [[Scene tracker]] |
| `src/castKeeper.js` | The Cast View's list for the chapter in play, the tracker's choices, and bring in, hide, show again and add to the Workshop. Where other parts ask who is here. | [[Who is in the scene]] |
| `src/castViewScreens.js` | The Cast View's markup: the scene, the cards, and the sheets. Plain. | [[Cast View]] |
| `src/castView.js` | The only file that touches the Cast View's part of the page: keeps the cards in step while a reply is written. | [[Cast View]] |
| `cast-view.css` | The Cast View's sheet, the whole-screen page on a phone included. | [[Cast View]] |

## Phone gestures

| File | What it holds | Page |
| --- | --- | --- |
| `src/gestures.js` | What a tap, a triple tap and a sideways swipe are, and the one listener that tells them apart on the page. It knows nothing of what a gesture opens. The first half is plain. | [[Phone gestures]] |
| `src/sidePages.js` | The two pages that slide in over a chapter's chat on a phone, one from each side: which page a swipe means, and moving it under the finger. | [[Phone gestures]] |
| `side-pages.css` | The side pages' sheet: where a page stands, how it slides, the frame that keeps a page from the right from widening the screen, and the Atlas page's look. | [[Phone gestures]] |
| `src/atlasScreens.js` | The Atlas's page as far as it is built: it names the world and says the Atlas is not built yet. Plain. | [[Phone gestures]] |
| `src/atlasPage.js` | Puts the Atlas's page in a chapter, as a tool of the chapter view, and hands it to the side pages as the one from the right. | [[Phone gestures]] |
| `src/clearView.js` | Three quick taps in Doom Scroll: everything but the chat slides away, and three more, Back or Escape bring it back; anywhere else they open the D button's menu. Measures what slides, and marks the page. | [[Phone gestures]] |
| `clear-view.css` | The cleared view's sheet: where each part goes and the slide that takes it there. | [[Phone gestures]] |
| `src/gestureScreens.js` | The three Settings sections: the triple tap, the swipes and the Back button. Plain. | [[Phone gestures]] |
| `src/phoneBack.js` | The phone's Back button: where Back goes up to from each screen, the steps of DWE's own on the browser's history (added only right after a tap), and closing SillyTavern's popup or drawer. The first half is plain. | [[Back button]] |
## Dice

| File | What it holds | Page |
| --- | --- | --- |
| `src/dice.js` | The dice: the rules and their numbers, a d20 with what a Workshop sheet adds, saving throws, the tag a roll is written as and its seal, which rolls a reply must play out, and the words the narrator is told. Plain. | [[How a roll is kept]] |
| `src/diceScreens.js` | A roll's box in Doom Scroll, the picker and the waiting roll by the message box, and the Dice section of Settings, as markup. Plain. | [[Dice]] |
| `src/dicePlay.js` | Dice in play: stops a reply at the roll it calls for, rolls it, and carries the reply on. Also what the Dice settings' buttons change. | [[How a roll is kept]] |
| `src/diceTray.js` | The only dice file that touches the page: the die button, the picker, and the roll that waits for your next message. | [[Dice]] |
| `dice.css` | The sheet for the roll's box, the picker and the Dice settings. | [[Dice]] |

## Characters

| File | What it holds | Page |
| --- | --- | --- |
| `src/library.js` | The character library: sheet, other names, colours, mood pictures, voice, stats, the LoRAs pictures of them are made with, and each character's versions for campaigns. Plain. | [[Character library]] |
| `src/personality.js` | A character's personality and quotes: how they are kept, which quotes go out this time, and the two choices in Settings. Plain. | [[Personality tab]] |
| `src/personalityScreens.js` | The Personality tab's markup, and the Personalities section of Settings. Plain. | [[Personality tab]] |
| `src/stats.js` | The stat list and a character's sheet of scores. Plain. | [[Stats]] |
| `src/voices.js` | Google's thirty standard voices, a character's voice of any kind (ElevenLabs, standard, made with Google), and its name in a picker. Plain. | [[Voices]] |
| `src/characterListScreens.js` | The Workshop's front screen: every character as a picture tile, the find box, the choice of a world or campaign, and the choice of who is shown. Plain. | [[Workshop]] |
| `src/characterListPage.js` | The only Characters file that touches the page: hides the tiles the find box leaves out, and puts in the choice of a world or campaign once they are read, both without a redraw. | [[Workshop]] |
| `character-list.css` | The picture tiles' sheet. | [[Workshop]] |
| `src/characterScreens.js` | The other Characters screens' markup: a character's tabs (with the picture block that Generate picture is part of) and the stat list. Plain. | [[Workshop]] |
| `src/workshop.js` | What the Characters screens' buttons do, and what is typed and chosen on the front screen while a character is looked at. | [[Workshop]] |
| `src/images.js` | Turns a picked picture into a portrait of a sensible size. | [[Workshop]] |
| `src/desImport.js`, `src/desImportRun.js` | The characters' part of the copy from DES: reading DES's Workshop characters, their LoRAs and their campaign versions, adding them, and copying their pictures. Never writes DES. | [[Copy from DES]] |
| `src/versions.js` | A character's versions, one for a campaign: the character or the whole library as a campaign has them, making, changing and removing a version, and who belongs to which campaign and world. Plain. | [[Campaign versions]] |
| `src/versionScreens.js` | The strip of tiles above a character's tabs: Base, each campaign's version, and the form that makes one. Plain. | [[Campaign versions]] |
| `src/versionActions.js` | What the strip's buttons do, and the list of campaigns a version can be for, read from every world's file. | [[Campaign versions]] |
| `versions.css` | The strip's sheet, and the boxes that pick a place on the Copy from DES screen. | [[Campaign versions]] |

## Reading aloud

| File | What it holds | Page |
| --- | --- | --- |
| `src/voiceLines.js` | A message as the lines to be said, the voice for each line, which service reads a voice, and the pieces asked for at once. Plain. | [[Voices]] |
| `src/voicePlayer.js` | The player: asks for each piece's sound, plays them in order, fetches the next while one plays, keeps sounds to be heard again, and counts what is read by itself. Plain. | [[Voices]] |
| `src/voiceServices.js` | The voice services: which keys SillyTavern holds, handing it a key, the ElevenLabs account's voices, one piece of text as sound from each service, and what went wrong in plain words. Plain. | [[Voices]] |
| `src/voicePlay.js` | Reading aloud in play: the choices kept in the settings, reading a message, reading new replies by themselves or while they are written, the cap, and what the Settings section's and the Voice tab's buttons do. Plain. | [[Reading aloud]] |
| `src/voiceSound.js` | The sound itself: one audio element of DWE's own, readied by a tap so a phone lets a later reply be heard, and the lock screen's stop. | [[Voices]] |
| `src/voiceWav.js` | Plain sound made into a file a browser can play, and a moment of silence. Plain. | [[Voices]] |
| `src/voiceScreens.js` | Reading aloud's markup: the Settings section, a character's Voice tab, the speaker in a chapter's header and the one on a message. Plain. | [[Reading aloud]] |
| `src/voiceTool.js` | Reading aloud as a tool of the chapter view: its two buttons and the light on the line being read. The only voice file that touches the chapter's page. | [[Reading aloud]] |
| `voice.css` | Reading aloud's sheet: the buttons, the line being read, the Settings section and the Voice tab. | [[Reading aloud]] |

A character's own voice is `src/voices.js`, under Characters above. The voice route on the server is in `server-plugin/dooms-world-engine.mjs`, under Replies when the phone locks below.

## Image generation

| File | What it holds | Page |
| --- | --- | --- |
| `src/imageGen.js` | The choices kept in the settings (where pictures come from, the ComfyUI connection, how each kind of picture is made, scene pictures' switch and numbers), a LoRA and a list of them as typed, what is asked for one picture (a portrait or a scene), what DES's image settings become here, how the source stands in words, and what a workflow needs for its model in words. Plain. | [[How a picture is made]] |
| `src/comfyGraph.js` | A ComfyUI workflow made ready for one picture: the words it asks to have filled in (alone or inside a longer line), filling them, the model, text encoder and VAE it names for itself, putting a loader in for each LoRA, and the picture out of the answer. Plain. | [[How a picture is made]] |
| `src/imageSources.js` | Asking for a picture: SillyTavern's Image Generation extension, or ComfyUI through SillyTavern's server. Also the Test, a look at one workflow without asking ComfyUI anything, SillyTavern's list of workflows, and keeping a pasted one. Handed the way to fetch, so it runs against a stand-in. | [[How a picture is made]] |
| `src/imagesFromDes.js` | "Copy DES's image settings": what DES keeps for pictures as lines, each against what is set here, the model names read out of DES's workflow for the boxes that are empty here, what is not brought, what DES's workflow needs, and the words said once it is brought. Plain. | [[Image generation]] |
| `src/imageWriter.js` | Write it for me: what the model is asked for how a character looks, and what is kept of its answer. Plain. | [[Image generation]] |
| `src/imageScreens.js` | Image generation's markup: what its section of Settings holds, and what a character's page gains (Generate picture and the new picture, Write it for me, the LoRAs box, the line on the Expressions tab). Plain. | [[Image generation]] |
| `src/imageActions.js` | What those buttons and boxes do: a box saved as it is left, the Test, the test picture, pasting a workflow, looking at DES's image settings and bringing them, and a portrait drawn, shown, used or discarded. Holds the one picture being made. | [[Image generation]] |
| `src/imagePage.js` | The only image file that touches the page: puts one named part in again without a redraw, keeps the seconds counting, and holds what is typed across the one redraw there is. | [[Image generation]] |
| `image-gen.css` | Image generation's sheet: its section of Settings, the new picture on a character's page, the rows under the Appearance box, and a scene picture in Doom Scroll with the line over the message box. | [[Image generation]] |
| `src/scenePicMarks.js` | A scene picture's tag in a reply and its file's name: reading and writing the tag, putting it on a reply, swapping it and taking it out, taking every picture out of what a prompt is built from, and its row in Doom Scroll. Plain. | [[Scene pictures]] |
| `src/scenePics.js` | Scene pictures, the plain half: when one is due (counted from the chat), who is in the picture and their LoRAs, the story as lines, and what the model is asked for a description. Plain. | [[Scene pictures]] |
| `src/scenePicsRun.js` | The run of a scene picture: waits a moment after a reply, asks the model to describe the scene, asks for the picture, keeps the file and puts its tag on the reply. Also by hand, Draw again, Remove and Stop. Handed everything it uses. | [[How a picture is made]] |
| `src/scenePicScreens.js` | Scene pictures' markup: the buttons behind a reply's ⋯, and the line over the message box. Plain. | [[Scene pictures]] |
| `src/scenePicsTool.js` | The chapter tool for scene pictures, and the only scene picture file that touches the page. | [[Scene pictures]] |
| `src/autoPortraits.js` | Missing portraits, the plain half: who in the scene is owed a picture (Workshop characters with none, the cast most recently heard from first, then the players), and what the scene tracker says they are wearing, as a note for the model. Plain. | [[Missing portraits]] |
| `src/autoPortraitsRun.js` | The run of a missing portrait: armed by a real reply, it waits its turn, has an empty Appearance written, asks for the picture, keeps the file, puts it on the character as the campaign has them, and hands the library back. Stop, and two failures in a row. Handed everything it uses. | [[How a picture is made]] |
| `src/autoPortraitScreens.js` | The line over the message box while a missing portrait is written or drawn, and what it says after. Plain. | [[Missing portraits]] |
| `src/autoPortraitsTool.js` | The chapter tool for missing portraits, and the only file of them that touches the page. | [[Missing portraits]] |

The way to SillyTavern's own Image Generation extension is `images` in `src/sillytavern.js`. A character's LoRAs are kept by `src/library.js`, under Characters above.

## Memory

| File | What it holds | Page |
| --- | --- | --- |
| `src/memory.js` | What a character carries with them: lasting facts, and where they stand with others, in a part for each campaign. Plain. | [[Canon memory]] |
| `src/memoryStore.js` | Memory files: one for each character that has any memory. | [[Canon memory]] |
| `src/memoryPass.js` | A memory pass: when one is due, what the model is asked, and reading its answer. Plain. | [[Canon memory]] |
| `src/canonBook.js` | A story's Canon lorebook: a history entry for each chapter, and a canon entry for each thing the story has named. Plain. | [[Canon memory]] |
| `src/memoryReview.js` | What the latest passes noted in a chapter, kept with its chat so it can be fixed or deleted. Plain. | [[Memory panel]] |
| `src/memoryRun.js` | Memory in play: runs a pass every so many messages, files what it found, and fixes or deletes a finding. | [[Canon memory]] |
| `src/memoryPrompt.js` | What the narrator is told from memory: a character in the scene's past and where they stand with the others there, and the player characters' own past. Plain. | [[Canon memory]] |
| `src/memoryScreens.js` | Memory's markup: the panel in a chapter, a character's Memory tab, and the Memory section of Settings. Plain. | [[Memory panel]] |
| `src/memoryActions.js` | What the Memory tab's and the Settings section's buttons do. | [[Memory tab]] |
| `src/memoryTool.js` | The quill at the top of a chapter and the panel it opens. The only memory file that touches the page. | [[Memory panel]] |
| `src/handoffNote.js` | The note a finished chapter hands to the next: plans in motion, open threads, where each character stands now, where it stopped, lines in their own voices. How it is kept, and how it is told to the narrator. Plain. | [[Ending a chapter]] |
| `src/handoff.js` | What the model is asked for that note and for the next chapter's opening, and reading both answers; a voice line is kept only if it is in the chapter word for word. Plain. | [[Ending a chapter]] |
| `src/handoffRun.js` | Ending a chapter in play: a last memory pass, the note asked for, the chapter finished with it, and the next chapter started from it. | [[Ending a chapter]] |
| `src/handoffScreens.js` | The End chapter sheet, the next chapter's form, and the notes the chapter in play carries. Plain. | [[Ending a chapter]] |
| `src/handoffTool.js` | The End chapter sheet in the chapter's drawer. The only file of these that touches the page. | [[Ending a chapter]] |
| `handoff.css` | The End chapter sheet's look. | [[Ending a chapter]] |
| `memory.css` | Memory's sheet: the panel, the tab and the Settings section. | [[Memory panel]] |

## Author's Note presets

| File | What it holds | Page |
| --- | --- | --- |
| `src/authorNotes.js` | What a preset is, putting one into a chat's Author's Note and taking it out, the note a new chapter starts with, and where SillyTavern sends a note, in words. Plain. | [[Author's Note presets]] |
| `src/authorNoteScreens.js` | The Note panel in a chapter and the presets block in Settings, as markup. Plain. | [[Author's Note presets]] |
| `src/authorNoteTool.js` | The Note button at the top of a chapter and its panel. The only file of them that touches the page. | [[Author's Note presets]] |
| `author-notes.css` | Their sheet: the panel and the Settings block. | [[Author's Note presets]] |

## Lorebooks

| File | What it holds | Page |
| --- | --- | --- |
| `src/lorebooks.js` | A lorebook as the screens show it: books, entries, keywords, a book's line in the list, and which names SillyTavern can keep as a file. Plain. | [[Lorebook library]] |
| `src/lorebookStore.js` | SillyTavern's lorebooks, read and written through SillyTavern: listing, reading, saving only what changed, making, renaming and removing a book. Keeps no copy. | [[Lorebook library]] |
| `src/lorebookOld.js` | Reads the lorebook files DWE kept before lorebooks were SillyTavern's own, and removes them when asked in Settings. Never writes one. | [[Moving the old lorebook copies]] |
| `src/lorebookMove.js` | The one-time move of those old books to SillyTavern: which become links, which are written out, the links turned from ids into names, and the report. | [[Moving the old lorebook copies]] |
| `src/lorebookLinks.js` | Which books a world, campaign, story or character links to (by the book's name), which a chapter uses, attaching and detaching, and pointing every link at another name. Plain. | [[Lorebook layers]] |
| `src/lorebookSillyTavern.js` | Lorebooks to and from SillyTavern's shape: reading its record, putting a change into it, DWE's marks inside a book, telling whether two books say the same, and handing a book's entries over for a reply. Plain. | [[Lorebook library]] |
| `src/lorePlay.js` | Hands the books attached to the open chapter to SillyTavern's lorebook engine before each reply, read from SillyTavern by name. | [[How lore reaches a reply]] |
| `src/loreLibraryScreens.js` | The Lorebooks tab's markup: three panels, the folders, a link that leads nowhere, the note about the one-time move, and each part that is refreshed on its own. Plain. | [[Lorebooks tab]] |
| `src/lorebookScreens.js` | The Lorebooks block on a world, campaign, story and character, which shows the layers. Plain. | [[Lorebook layers]] |
| `src/lorebookActions.js` | What the Lorebooks screens do: saving as you type, switches, finding, sorting, folders, attaching, renaming, deleting, and pointing a link that leads nowhere at another book. | [[Lorebooks tab]] |
| `src/lorePage.js` | The only lorebook file that touches the page: swaps one named part without a redraw. | [[Lorebooks tab]] |
| `lore.css` | The Lorebooks tab's sheet. | [[Lorebooks tab]] |

## Settings, the D button and the look

| File | What it holds | Page |
| --- | --- | --- |
| `src/settingsSections.js` | The eight sections of Settings: their names and order, which section a route means, and the short line each row says about how it stands. Plain. | [[Settings]] |
| `src/settingsScreens.js`, `src/settings.js` | The Settings tab: the list of sections, a section's page and which setting sits in which section; and what its buttons do and what each section asks when it opens. | [[Settings]] |
| `src/extensionUpdate.js`, `src/extensionUpdateScreens.js` | Update and the branch list in Settings › Your data: asking SillyTavern for the branch in use and the list, updating and switching through SillyTavern's own requests, and the block. Plain. | [[Update and branches]] |
| `src/keptScreens.js`, `src/keptActions.js` | The Kept copies block in Settings › Your data: the list, and Put this back, which asks first. The screens file is plain. | [[Saves across devices]], [[Settings]] |
| `settings.css` | Settings' sheet: the list beside the open section on a wide screen, and the two as separate pages under 900 wide. | [[Settings]] |
| `src/accent.js` | The accent colours and the saved choice. Plain. | [[Theme and accent]] |
| `theme.css` | The theme: every colour, the fonts and the corner sizes, as named variables. | [[Theme and accent]] |
| `style.css` | Draws the screens that have no sheet of their own, and brings in the other sheets. | [[Theme and accent]] |
| `src/dButton.js` | The D button: what its menu offers, where it rests, the part that puts it on the page, and the menu opened by three taps. | [[D button]] |

## Replies when the phone locks

| File | What it holds | Page |
| --- | --- | --- |
| `server-plugin/dooms-world-engine.mjs` | The part that runs inside SillyTavern's server: keeps a reply going when the page goes away, and reads a line aloud through OpenRouter, or through Google for a voice made in DES, with the key SillyTavern keeps. | [[Server plugin]] |
| `server-plugin/setup.mjs`, `server-plugin/setup-windows.bat` | The one-time setup, run on the SillyTavern computer. | [[Server plugin setup]] |
| `src/setupHelp.js` | Works out where the setup file is, so Settings can name the folder and the command. Plain. | [[Server plugin setup]] |
| `src/keptReplies.js` | The page's half: sends replies, and ComfyUI pictures, through the plugin and reconnects after a lost connection, and says why a reply it was keeping going was lost. Plain. | [[Replies when the phone locks]] |
| `src/pictureAnswers.js` | A tunnel's or proxy's page in answer to a picture's request, put into words before SillyTavern's Image Generation shows it. Plain. | [[How a picture is made]] |
| `src/pickup.js` | Picks up a reply that outlived its page, when its chat is opened again. Plain. | [[Reply pickup]] |
| `src/awake.js` | Keeps the screen awake while a reply is written. Plain. | [[Screen awake]] |
| `src/replies.js` | Puts those three together and wires them to SillyTavern and the page. | [[Replies when the phone locks]] |

## Tests and tools

The tests themselves are the files in the `test` folder whose names end in `.test.mjs`. They are not listed one by one. See [[Tests]].

| File | What it holds | Page |
| --- | --- | --- |
| `test/support/standIn.mjs` | A small stand-in for SillyTavern's page, with a working chat, for tests in a browser. A test can make a reply go wrong there the ways a real SillyTavern lets one. | [[Tests]] |
| `test/support/realSt.mjs` | Starts a real SillyTavern for a test, with DWE installed and a throwaway data folder. | [[Tests]] |
| `test/support/mockModel.mjs` | A stand-in for a model, for tests in a real SillyTavern. It can refuse a reply, break one off or send an empty one when a test asks. | [[Tests]] |
| `test/support/measure.mjs` | Not a test: times the chapter view against SillyTavern's own chat screen. | [[Tests]] |
| `test/support/shots.mjs` | Not a test: saves a picture of every screen. | [[Picture tool]] |
| `test/support/vaultPictures.mjs` | Not a test: retakes this vault's pictures. | [[Picture tool]] |
| `test/support/memoryPage.mjs` | What memory's three browser test files share: the stand-in page with a small cast, an answer for a memory update, and the steps they all take. They are three files so they run side by side and none is long. | [[Canon memory]] |
| `test/support/desHome.mjs` | A made-up DES for the Copy from DES tests (its settings, narrator cards, chats and lorebooks), and a whole home in memory to copy it into. The picture tool uses it too. | [[Copy from DES]] |
| `test/support/touch.mjs` | A finger for tests: touches sent through the browser itself, so its scrolling and its late clicks take part. | [[Tests]] |
| `test/support/worldFileHome.mjs` | A whole home kept in memory (worlds, characters, lorebooks, chats, pictures) for the world file's tests. | [[World file]] |
| `test/helpers/standInServer.mjs` | A stand-in for SillyTavern's server, with the plugin mounted, for the phone-lock tests. | [[Tests]] |
| `test/helpers/voiceHosts.cjs` | For the real-SillyTavern voice test only: loaded into that test's SillyTavern so the server part's requests to Google and OpenRouter go to a stand-in on the same computer. No real service is ever asked, and no key leaves the computer. | [[Tests]] |
| `test/helpers/modelStandIn.mjs` | A stand-in model that streams slowly and records what became of each request. | [[Tests]] |
| `test/helpers/cuttableLine.mjs` | A connection that can be cut, the way a sleeping phone's is. | [[Tests]] |
| `test/vault.test.mjs` | Checks this vault: links, this page, pictures, file names. | [[Keeping this vault current]] |

## Housekeeping

| File | What it holds |
| --- | --- |
| `README.md` | What DWE is and how to install it, for someone arriving at the repository. |
| `CLAUDE.md` | The rules and the map for whoever writes the code. This vault says the same things in plain words, with the reasons. |
| `LICENSE` | The closed licence. |
| `package.json` | The one test command, and the server plugin named as the package's entry so SillyTavern can load it. |
| `docs` | This vault. |

## Related

- [[How screens are built]]
- [[Saved files]]
- [[Routes]]
