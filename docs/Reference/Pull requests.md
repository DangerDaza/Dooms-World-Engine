---
tags:
  - dwe/reference
status: on main
updated: 2026-12-16
---
# Pull requests

What each pull request added to main, in order, and the pages that explain it. A pull request is one finished piece of work, written up and merged. The list is on GitHub too, in the repository's Pull requests tab.

Every one was merged under the alpha rule: finished work goes to main at once. See [[How the work is done]].

## The list

| No. | Merged | What it added | Pages |
| --- | --- | --- | --- |
| 1 | 10 Dec 2026 | Step 1. The full-screen app, and worlds in their own files: World > Campaign > Story > Chapter screens, with make, rename and delete. | [[Full-screen shell]], [[Storage]], [[Worlds model]] |
| 2 | 11 Dec 2026 | Lorebooks as a third library, linked by worlds, campaigns, stories and characters. The import from SillyTavern (retired by PR 40, when lorebooks became SillyTavern's own). | [[Lorebook library]], [[Lorebook layers]], [[How lore reaches a reply]] |
| 3 | 11 Dec 2026 | Step 2c. The chapter view and Cast Chat, drawn live while a reply streams. | [[Chapter view]], [[Cast Chat]], [[Speaker marks]] |
| 4 | 11 Dec 2026 | Replies that keep going when the phone locks: the server plugin and the page's half. | [[Replies when the phone locks]], [[Server plugin]], [[Reply pickup]], [[Screen awake]] |
| 5 | 11 Dec 2026 | The phone-lock setup as one file to run, and Settings saying where it is. | [[Server plugin setup]], [[Settings]] |
| 6 | 11 Dec 2026 | A dark theme of its own, every colour a variable. The accent colour. The Alpha tag. | [[Theme and accent]] |
| 7 | 11 Dec 2026 | The D button: a way into the app, the Workshop and Settings from anywhere. | [[D button]] |
| 8 | 11 Dec 2026 | The chapter list: rows with Continue, one open chapter per campaign, finished chapters read only. | [[Chapter list]], [[Finished chapters]], [[Campaign screen]] |
| 9 | 11 Dec 2026 | Campaign cards: a world's campaigns as tall cards with symbols. | [[Campaign cards]], [[Campaign symbols]] |
| 10 | 11 Dec 2026 | The Worlds screen as a row of spheres, drawn from each world's kind. | [[Worlds screen]], [[World spheres]] |
| 11 | 11 Dec 2026 | The Lorebooks tab laid out like DES's Lore Library: three panels, tags, saved as you type. | [[Lorebooks tab]] |
| 12 | 11 Dec 2026 | Lorebooks: select several books, then attach or detach them together. | [[Lorebooks tab]] |
| 13 | 12 Dec 2026 | Make the open SillyTavern chat a chapter. | [[Make this chat a chapter]] |
| 14 | 12 Dec 2026 | The D button leads to Worlds from any screen, and every button was checked to land where it says. | [[Getting around]], [[D button]] |
| 15 | 12 Dec 2026 | A Personality tab on every character, told to the narrator while they are in the scene. One list of who is in the scene. | [[Personality tab]], [[Who is in the scene]] |
| 16 | 12 Dec 2026 | Groundwork for the parts that play inside a chapter (items, quests, dice, Cast View). No change for a player yet. | [[Parts inside a chapter]] |
| 17 | 12 Dec 2026 | A character can have a version for each campaign, as in DES: its own picture, mood pictures, description, appearance, personality, quotes and voice. Having one is what puts a character in a campaign and its world. The import from DES brings DES's versions over. | [[Campaign versions]], [[Character library]], [[Copy from DES]] |
| 18 | 12 Dec 2026 | This vault: a page for every part of DWE, and the check in the tests that keeps it current. | [[Keeping this vault current]], [[How to use this vault]] |
| 19 | 12 Dec 2026 | The Workshop's characters as picture tiles, with a find box and a choice of with or without a picture. | [[Workshop]] |
| 20 | 12 Dec 2026 | How chats open: a Settings choice for chats to come up straight in Cast Chat (chapters, or every chat). An ordinary SillyTavern chat shown in Cast Chat as it is, and a D button line for it. The choice itself was replaced by PR 35. | [[How chats open]], [[Ordinary chats in Cast Chat]], [[D button]], [[Settings]] |
| 21 | 12 Dec 2026 | The vault's own line on this list (number 18), a card for how chats open on the map, and the rule that a pull request is opened before its line is written. | [[Keeping this vault current]], [[DWE map.canvas\|The map]] |
| 22 | 12 Dec 2026 | The vault's pages for how chats open. The vault had landed a minute before number 20, so they came after it. | [[How chats open]], [[Ordinary chats in Cast Chat]] |
| 23 | 12 Dec 2026 | A world as one file: Export saves a whole world with its characters, their pictures, its lorebooks and its chapters' chats; Import a world brings such a file in, and writes over nothing unless you choose it. | [[Export and import a world]], [[World file]], [[Worlds screen]] |
| 24 | 12 Dec 2026 | Quests, written fresh: kept on the story, shown on its screen and beside the chat, pointed out by the narrator and decided by you, with Cut to it to skip ahead to one. | [[Quests]], [[Parts inside a chapter]], [[Prompt registry]] |
| 25 | 12 Dec 2026 | Items, the inventory written fresh: a pack for each player character and a stash for the party, kept for the whole campaign, told to the narrator and kept up to date by it, with a panel beside the chat. | [[Items]], [[Parts inside a chapter]], [[Prompt registry]], [[Settings]] |
| 26 | 12 Dec 2026 | Dice: checks and saving throws on the Workshop's stats. A die button by the message box, rolls the narrator calls for made on the spot, each roll kept in its own message, and a Dice section in Settings. | [[Dice]], [[How a roll is kept]], [[Settings]], [[Stats]] |
| 27 | 12 Dec 2026 | The Workshop's picture tiles narrowed by world and by campaign: a Where choice that reads each character's campaign versions. | [[Workshop]], [[Campaign versions]] |
| 28 | 12 Dec 2026 | The prompt viewer: a screen that shows what DWE added to the last prompt, piece by piece, and what was cut short or left out. Space limits: each kind of text keeps to a share of the room in a prompt, set in Settings, so the chat is never crowded out. | [[Prompt viewer]], [[Space limits]], [[Settings]], [[Prompt registry]], [[How lore reaches a reply]] |
| 29 | 12 Dec 2026 | The Cast View, written fresh: the scene and a card for everyone in it, beside the chat, with a scene tracker behind it that the narrator keeps in a short hidden block at the end of each reply (time, date, weather, place, and each character's mood, action, outfit and thoughts). It now keeps the one list of who is in the scene. | [[Cast View]], [[Scene tracker]], [[Who is in the scene]], [[Settings]] |
| 30 | 12 Dec 2026 | A test that plays a chapter with items inside a real SillyTavern and reads what the narrator was sent: the list of what is carried, a reply's tag filling the pack, a reply asked for again or deleted giving its items back, and nothing sent when items are switched off. | [[Items]], [[Tests]] |
| 31 | 12 Dec 2026 | Canon memory, written fresh: every so many messages one request notes what the chapter established. The story's history and canon go to a Canon lorebook made for the story; facts about your characters and how they stand with each other are kept with each character, apart for each campaign, and told to the narrator while they are in the scene. A quill in the chapter lists what was noted, to fix or delete, and every character has a Memory tab. | [[Canon memory]], [[Memory panel]], [[Memory tab]], [[Settings]], [[Space limits]] |
| 33 | 12 Dec 2026 | What a player brings: the list of what DWE expects from someone setting it up in their own SillyTavern, everything DWE does by itself, and what sits in between today. | [[What you bring and what DWE does]] |
| 34 | 12 Dec 2026 | Two of Dazia's answers written into the vault: lorebooks are the player's to bring, and mood pictures are one set per version. | [[What you bring and what DWE does]], [[Campaign versions]], [[Decision log]] |
| 35 | 12 Dec 2026 | Every chat opens in Cast Chat, and SillyTavern's own chat area stays hidden behind it. Cast Chat stands under SillyTavern's top bar, so the model connection, presets and extensions stay in reach. The last line of the D button's menu, and a button in Settings, show SillyTavern's own screen for when something breaks. The last chat you used opens by itself when the page loads. The "How chats open" setting from PR 20 is gone. | [[How chats open]], [[Full-screen shell]], [[D button]], [[Ordinary chats in Cast Chat]] |
| 36 | 12 Dec 2026 | Copy from DES: one screen that copies what DES holds into DWE and shows what would come first. Characters with their versions and pictures, campaigns, stories and scenes as stories and chapters with their chats, the lorebooks DES used, items, quests, the canon ledger and the settings that match. DES is only read, nothing here is written over, and a second run brings nothing twice. The older Import from DES is part of it. | [[Copy from DES]], [[Worlds screen]], [[Workshop]], [[Left behind from DES]] |
| 37 | 12 Dec 2026 | Scene Zero intros: a campaign keeps a list of ways a story can begin, in place of a character card's intros. **+ New story** asks for a name, an intro and who plays, and opens the story's first chapter in Cast Chat with the intro as the narrator's first message. Each story keeps its own copy. This replaced the saved openings a world kept; those were handed to each of its campaigns. | [[Scene Zero intros]], [[Campaign screen]], [[Starting a chapter]], [[Worlds model]] |
| 38 | 12 Dec 2026 | Scene Zero intros, second step. **Write one for me** under every box an intro is typed in: the model writes the intro from the world, the campaign, the story, who plays and whatever notes are in the box, and it lands in the box to read and change. **Copy from a SillyTavern character** brings a character's first message and alternate greetings into a campaign's intros; the character is only read. | [[Scene Zero intros]], [[Starting a chapter]], [[SillyTavern bridge]] |
| 40 | 13 Dec 2026 | Lorebooks are SillyTavern's own, linked by name, with no copies kept by DWE (Dazia: "B", to links over copies). The Lorebooks tab lists every book SillyTavern has, in folders by where it is attached; editing, renaming and deleting act on SillyTavern's real book; a chapter's books are still handed over one reply at a time and SillyTavern's own list is never switched. A story's Canon book is a real SillyTavern book. Copy from DES attaches books by name; the Import from SillyTavern screen is gone. A world's file carries its books' contents, and older files still open. Books DWE already kept are moved once, by themselves, with a report, and no SillyTavern book is written over. | [[Lorebooks tab]], [[Lorebook library]], [[How lore reaches a reply]], [[Moving the old lorebook copies]], [[Canon memory]], [[Copy from DES]], [[World file]] |
| 41 | 13 Dec 2026 | Reading aloud: Cast Chat reads the story to you, each character in the voice picked on their Voice tab and everything else in a Narrator's voice, with a speaker on every message and one at the top of a chapter. The voices are ElevenLabs's, Google's standard voices (on a Google key or through OpenRouter), and the voices designed or cloned with Google in DES. New replies are read by themselves once finished, or while they are still being written. A key is kept by SillyTavern alone. The server part gained a second job for the two services SillyTavern cannot ask, and Copy from DES brings the voices made there and the reading choices. | [[Reading aloud]], [[Voices]], [[Server plugin]], [[Settings]], [[Workshop]], [[Copy from DES]], [[What you bring and what DWE does]] |
| 42 | 13 Dec 2026 | One of Dazia's answers written into the vault: SillyTavern's top bar shows above Cast Chat only, as it was built. | [[Decision log]], [[How chats open]] |
| 43 | 13 Dec 2026 | A reply that is carried on keeps its marks. Dazia: "It seems that character chat colors are missing". A reply the dice had carried on after a roll came back with every speaker mark, roll and note gone, so Cast Chat drew it all grey: SillyTavern's Continue writes its prompt copy of the reply back as the reply, and a Regex script marked "only the prompt" had taken the tags out of that copy. The reply being carried on now goes out as the chat holds it. | [[Carrying a reply on]], [[Dice]], [[Cast Chat]], [[What you bring and what DWE does]] |
| 44 | 13 Dec 2026 | Phone gestures. In a chapter on a phone, a swipe from the left brings the Cast View in as the whole screen, with a large card for each character and what the tracker last said of them; a swipe from the right brings in the Atlas's page, which says the Atlas is not built yet. Three quick taps on any touch screen open the D button's menu, even while the D is switched off. A swipe may start anywhere on the chat (Dazia: "Build it, swipe from anywhere"). Settings has a switch for each. | [[Phone gestures]], [[Cast View]], [[D button]], [[Settings]] |
| 45 | 14 Dec 2026 | Who is speaking, three ways. Dazia: "I want it to be a toggle so one toggle is an instruction for the AI to name each speaker in the other toggle is for the AI to color each speaker dialogue based on their color in the workshop and then a third that is both". The narrator can be asked to name each speaker, to colour each speaker's lines with their Workshop colour as DES does, or both in one tag, and DWE starts on both. A Workshop character is always drawn in their Workshop colour; someone the Workshop doesn't know keeps the colour the narrator gave them. The narrator is told the taken colours with every reply, and the rule again in one line near the end of the chat. The toggle is in Settings as well as in a chapter's options. | [[Speaker marks]], [[Cast Chat]], [[Chapter view]], [[Settings]], [[Prompt registry]] |
| 46 | 14 Dec 2026 | Image generation, written fresh from what DES did. Dazia: "Start image gen". A page of its own in Settings says where pictures come from (SillyTavern's Image Generation, or your own ComfyUI with a workflow), with a Test and a test picture, and how portraits are made. On a character's page in the Workshop, **Generate picture** draws them from their Appearance box and shows the picture first, to use, try again or discard; **Write it for me** fills the Appearance box; and each character has LoRAs of their own again, which keep a face the same from picture to picture. Every place a picture is changed leads to the one page. Copy from DES brings DES's image settings and LoRAs. No key is kept by DWE. | [[Image generation]], [[How a picture is made]], [[Settings]], [[Workshop]], [[Copy from DES]], [[What you bring and what DWE does]] |
| 47 | 14 Dec 2026 | The Settings menu, redone in sections. Dazia: "We need to redo the settings menu and make it actually useful and have sections", and on the layout shown: "Just go ahead and build it I doubt it will be the last version". Settings is now a list of eight sections (Look, Cast Chat, Playing a chapter, What the narrator is told, Image generation, Reading aloud, Phone and controls, Your data), each with a line that says how it stands and a page of its own: beside the list on a wide screen, a page by itself on a phone. Every setting kept working and only moved. Image generation is one of the sections. Rows or cards can be chosen in Settings too, and Your data leads to Copy from DES and Import a world. | [[Settings]], [[Image generation]], [[Routes]], [[Settings keys]] |
| 48 | 14 Dec 2026 | Scene pictures in Cast Chat, the second part of image generation (Dazia: "Workshop first with scene pictures next"). A picture of the story as it stands, under the reply it was drawn after. **Picture this scene** behind any reply's ⋯ draws one on request; with the switch on, one is drawn by itself every so many replies (5 to start with). The model first describes the moment from the latest messages and how the characters in the scene look, and that description is drawn with the scene's style words and everyone's LoRAs. A line over the message box says what is happening, with Stop. Draw picture again and Remove picture. The picture is a hidden tag on its reply and a file in SillyTavern's user files; nothing of it is sent to the narrator. Its choices are a part of the Image generation section. Copy from DES brings DES's scene picture choices, not its switch. | [[Scene pictures]], [[Image generation]], [[How a picture is made]], [[Parts inside a chapter]], [[Chapter view]], [[Copy from DES]] |
| 49 | 15 Dec 2026 | A button that brings DES's image settings. Dazia: "make a button for the image gen in settings to pull over DES's image gen settings", "including all the model info and set ups". **Copy DES's image settings**, under Test in the Image generation section, shows what DES keeps line by line against what is set here, then **Use these here** brings it, gives DES's LoRAs to characters already here who have none, and runs Test. The model, text encoder and VAE that DES's workflow names go into the Model, CLIP and VAE boxes where they are empty, since DES keeps those boxes empty. The page now says what a workflow needs for its model: one that names its own model, text encoder and VAE is said to, with the names, so no bare "%model%" is left. A workflow's words are filled inside a longer line too, the way DES fills them, so a workflow made for DES draws the same here. Never a key, never a switch. | [[Image generation]], [[How a picture is made]], [[Copy from DES]] |
| 50 | 16 Dec 2026 | A failed message can be sent again, and says why. Dazia: "There's no way to send a failed message again and it also doesn't tell you why it failed". When a reply fails, a note under the newest message in Cast Chat says what became of it, why in plain words, and what the service or SillyTavern said, with everything as it came behind **Details**. **Send again** asks for the reply without adding the message a second time; part of a reply offers **Carry on from here** or **Ask again**. A message SillyTavern never took goes back in the box with the reason over it. Your own newest message offers Send again whenever nothing answers it. The reasons were worked out by failing replies fifteen ways inside a real SillyTavern, which shows no notice at all for a tunnel's error page, a dropped connection or an empty reply. | [[When a reply fails]] |

The numbers are in the order the pull requests were opened, which is not always the order they merged: 15 merged a few minutes after 16, 21 after 22, 26 after 30, 17 after 26, and 27 after 17, which it is built on.

## Before the pull requests

Three pieces went straight to main on the first evening, on Dazia's word ("push it to main"), before the rule that everything goes through a pull request.

| What it added | Pages |
| --- | --- |
| Step 2a. The character library. | [[Character library]] |
| Step 2b. Starting and entering chapters: the stage card, who plays, the prompt registry. | [[Starting a chapter]], [[Stage card]], [[Playing a chapter]], [[Prompt registry]] |
| The Workshop (identity, mood pictures, voice, stats) and the import from DES. | [[Workshop]], [[Stats]], [[Voices]], [[Copy from DES]] |

## The steps

The build was planned as numbered steps. The numbers show up in some pull request titles.

| Step | What | State |
| --- | --- | --- |
| 1 | The full-screen app and the World > Campaign > Story > Chapter screens. | On main |
| 2a | The character library. | On main |
| 2b | Starting a chapter. | On main |
| 2c | The chapter view with Cast Chat. | On main |

Since then the work has been named by what it does, not by a step number.

## Rules to keep

- Every merged pull request gets a line here, in the same pull request that adds its page. A pull request's number is only known once it is opened: open it, add the line with its number, push, then merge. See [[Keeping this vault current]].
- The line says what a player or a builder gained, in plain words.

## Related

- [[Decision log]]
- [[How the work is done]]
- [[Coming next]]
