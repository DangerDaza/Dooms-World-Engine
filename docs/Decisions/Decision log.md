---
tags:
  - dwe/decisions
status: on main
updated: 2026-12-23
---
# Decision log

What Dazia decided, when, and where each decision shows in DWE. Newest last.

Only decisions Dazia made are here. Choices Claude made that Dazia has not confirmed are on [[Waiting on Dazia]].

> [!info] About the dates
> Dates are the day Dazia said it. The repository keeps its history in world time, so something decided late in an evening can show there a day later.

## 10 Dec 2026: the direction

| Decision | In Dazia's words, or what was chosen | Where it shows |
| --- | --- | --- |
| Rebuild from the ground up, as sole creator. | Drop the lineage DES inherited by rewriting everything fresh. Closed licence for now. | [[Why it was rebuilt]] |
| The name, and a new repository. | "Dooms World Engine." DES's old issues are not carried over. | [[What Dooms World Engine is]] |
| SillyTavern stays the engine. | A full-screen app inside SillyTavern's page was chosen first. A pop-out window maybe later. No standalone page. | [[How it sits inside SillyTavern]], [[Full-screen shell]] |
| The structure. | World > Campaign > Story > Chapter > Chat. Many worlds, each with many campaigns. A story groups chapters. Chapters are DES's scenes renamed. | [[World, Campaign, Story, Chapter]] |
| Characters and lorebooks are libraries beside worlds. | They sit outside and parallel to World > Campaign, so every part can use them. | [[Three libraries side by side]] |
| A new storage system. | Not DES's way of storing worlds. Each world its own file; the settings keep a short list. | [[Storage]] |
| What a story holds. | Answered in the design document: a world keeps its map, places and cast; a story keeps its own canon, quests and continuity. So quests belong to the story. | [[Quests]], [[World, Campaign, Story, Chapter]] |
| Fresh code only. | Nothing copied from DES or the project DES was forked from. | [[Ground rules]] |
| Two pet peeves to design out. | Replies stopping when the phone's screen locks, and chat that only shows a message after it has finished streaming. | [[Replies when the phone locks]], [[Chapter view]] |
| Openings. | You can enter your own, and the opening generator is to be kept. Both built: the generator is **Write one for me** (PR 38). | [[Starting a chapter]], [[Scene Zero intros]] |
| A proper character library first. | Not SillyTavern's personas. | [[Character library]], [[Workshop]] |
| DWE's own chapter view. | Chats show in DWE's own full-screen view, drawn live, not SillyTavern's chat screen. | [[Chapter view]] |
| The Workshop, and what comes over from DES. | Basics, expressions, voice, relationships, stats. Not knives, not LoRAs. A one-time import that can be run again and never writes back. Relationships to be fully overhauled later. (LoRAs came back on 14 Dec 2026, with image generation: see below.) | [[Workshop]], [[Copy from DES]] |
| Two names. | DES's bubble chat is **Doom Scroll**. DES's present characters panel is the **Cast View**. | [[Glossary]] |
| The one exception to fresh code. | "The presentation of the bubble chat was solely mine in DES you can copy that part over. like the styling" | [[Doom Scroll]] |
| Work in parallel. | Split the build into several threads at once. | [[How the work is done]] |

## 11 Dec 2026: the screens

| Decision | In Dazia's words, or what was chosen | Where it shows |
| --- | --- | --- |
| Alpha rule. | DWE is in alpha. Until Dazia says beta, every finished piece of work is merged to main at once, through a pull request so there is a record. | [[How the work is done]] |
| Lorebooks laid out like DES's Lore Library. | "They can use uh, the lore library from DES as a template. because that's kind of what I'm looking for." | [[Lorebooks tab]] |
| Lorebook layers. | A world's books are shared by every campaign in it; a campaign adds its own; characters carry theirs. No link from a campaign to a character. | [[Lorebook layers]] |
| Select several lorebooks. | "in the Lorebooks we need a way to select multiple lore books by holding shift then attach them or detach them". For where they go, a menu was chosen over dragging. | [[Lorebooks tab]] |
| Campaigns are not locked to characters. | "campaigns are not locked to characters." and "I don't want to make a ruling on it either way. I just don't want you to create a dependency for a character that we don't need" | [[World, Campaign, Story, Chapter]] |
| Phone-lock setup. | "if it's possible to build it into the settings tab, that's fine". It was not possible from a page, so Settings names one file to run. | [[Server plugin setup]] |
| A theme made to be changed later. | "set up to be edited later with actual themes. So, like, use variables for colors." | [[Theme and accent]] |
| The D button. | "We need a way to access the settings for dwe whether that's the d button or something else." Offered a gear and a D, a gear only, or a D only: **D button only**. | [[D button]] |
| A way into the Workshop. | "I also need a way to get into the what is the new workshop." / "Yeah, I just need a way to open it." | [[D button]], [[Workshop]] |
| Worlds as a row of spheres. | An animated, scrolling row of spheres, one per world, with arrows at the sides. A world need not be a planet; its look follows its kind. Drawn in code, works on a phone, stays light. | [[Worlds screen]], [[World spheres]] |
| Five kinds of world. | Planet, city and realm were Dazia's. Land and station were offered: "Those are good additions, yes." | [[World spheres]] |
| The chapter list. | The approved design: rows like a table of contents, Continue on the open chapter, finished chapters read only, one open chapter per campaign. | [[Chapter list]], [[Finished chapters]] |
| Campaigns as cards. | A world's campaigns as tall cards, each with a symbol. | [[Campaign cards]] |
| Bringing DES worlds over. | Asked whether it is possible. It is; the build waits on Dazia's go. | [[Coming next]] |

## 12 Dec 2026: filling it in

| Decision | In Dazia's words, or what was chosen | Where it shows |
| --- | --- | --- |
| Make the current chat a chapter. | "We need a way to make the current chat a chapter." | [[Make this chat a chapter]] |
| Copy, never move. | When play was brought over from DES by hand: "copy it into DWE, not move it". DES is left untouched. | [[Copy from DES]] |
| One step that copies everything from DES. | Offered one step that brings characters with their versions and pictures, campaigns and stories, chats, lorebooks, relationships, inventory, quests and settings, with a preview before anything is written: "Make it "copy" not move but yes". The older Import from DES became part of it. | [[Copy from DES]] |
| Check every button. | "we need to verify that all buttons go to the correct places. There was an instance where I was a few levels deep in the world section and I could not go back to the top by using the D button" | [[Getting around]], [[D button]] |
| This vault. | "I'd like to build a obsidian vault that has every aspect of dwe in it and it is explained what it does and why it's there". Kept in the repository's `docs` folder, not in a separate vault. | [[Keeping this vault current]] |
| What a player brings. | By voice: "We need to make a list of expectations that we expect the user to do. Like things that they need to bring to the system to make it work. And then we need to cover everything outside of that." The user is a player setting up their own SillyTavern. The list is written down and kept in this vault. | [[What you bring and what DWE does]] |
| Lorebooks are the player's to bring. | "Lore books are also on the player". Said when the list of what a player brings was read back with lorebooks among the optional extras. DWE keeps and attaches lorebooks and gets them to the narrator. The only book it writes itself is a story's Canon, the record of play; the lore of the world is the player's. | [[What you bring and what DWE does]] |
| Open chats in Doom Scroll. | Asked for through their assistant: a setting so chats open in the Doom Scroll view by default, with the normal chat view hidden, instead of only through the button. As an option: off, DWE chapters only, or every chat. For a chat outside DWE, the behaviour was left to be decided and said plainly. On main the same day. Replaced later that day by the next line. | [[How chats open]], [[Ordinary chats in Doom Scroll]] |
| Hide SillyTavern's chat entirely, and load into the last chat. | "If we are taking full control of messaging then we should just hide ST's chat entirely right? And when loading in it should load into the last chat they used in DWE". Their assistant put it back as: hide only the chat area and keep SillyTavern's top bar (the model connection, presets and extensions panels still live there), a line in the D menu to show SillyTavern's screen for when something breaks, no more need for SillyTavern's "Auto-load Last Chat", and "How chats open" replaced by always using Doom Scroll. Dazia: "Send it". | [[How chats open]], [[Full-screen shell]], [[D button]] |
| Workshop characters as picture tiles. | "I also want to change the character view to be tiles with the characters picture and their name under it", then "Sorry not character view but the workshop character workshop". The Workshop's front screen, not the Cast View. On main the same day. | [[Workshop]] |
| Ways to narrow the Workshop. | "I'd like ways to sort them like sort from campaigns sort by world sort by characters with pictures". All three are on the Workshop's tiles as choices that narrow them. By world and by campaign reads a character's version per campaign: asked how a character should count as belonging to a world or campaign, Dazia answered with the version per campaign system, below. | [[Workshop]], [[Campaign versions]] |
| Canon memory with relationships. | "We need to rebuild the rolling memory from des. It would fire every x messages and take the last y messages and pull important info out of them and add them to the "cannon"." And: "I want the facts of the relationships to be stored with the characters and loaded when they're in the scene". The design that followed got "Send it". On main the same day. | [[Canon memory]] |
| Relationships between all characters. | "I would like it to track relationships between all characters but is that realistic?" Agreed: yes, with a pair written about only once the two have dealt with each other. | [[Canon memory]] |
| Facts kept with the characters. | "I would like facts also stored with characters. That way if you take them into another story they still keep their history" | [[Canon memory]], [[Memory tab]] |
| A character's history, campaign by campaign. | Asked whether that history should follow a character into other campaigns as well: "Keep them apart". It carries between the stories of one campaign, and each campaign keeps its own. | [[Memory tab]] |
| A list to look over what memory wrote. | Offered as "Canon review: a list of what the memory call just pulled out, where you can fix or delete a wrong fact before it spreads into later turns", in a list of things to build: "All of those except four are good to go." | [[Memory panel]] |
| A Personality tab. | A tab on each character with a short personality and a place for quotes, sent to the model while the character is present. On main the same day. | [[Personality tab]] |
| Cast View, inventory, dice, quests. | "we need to bring in the present characters panel and the inventory system and the dice and the quest system which I'd like all of those rewritten". All written fresh, not copied. All four were on main the same day. | [[Quests]], [[Items]], [[Dice]], [[Cast View]] |
| A full scene tracker. | Asked how the Cast View should know who is in the scene (the chat alone, one short hidden line of names, or a full tracker like DES had): "We are going to need a full tracker anyway for time and weather and whatever else". | [[Scene tracker]], [[Cast View]] |
| A character's version per campaign. | "as far as characters go I think we're going to have to go back to using the version per campaign system that we had in DES". Said when asked how a character should come to belong to a world or a campaign: ticking places and working it out from chapters were both turned down. This replaces the earlier "looks, later". On main. | [[Campaign versions]] |
| Mood pictures, one set per version. | Asked whether each campaign's version of a character should have mood pictures of its own, or share one set as DES did: "One set per version". It had been built that way, so nothing changed. | [[Campaign versions]] |
| No "previously on" recap. | A recap at the start of a chapter was offered and **declined**. | [[Chapter list]] |
| The inventory, rewritten. | "we need to bring in the present characters panel and the inventory system and the dice and the quest system which I'd like all of those rewritten". The inventory is on main as Items: a pack for each player character and a stash for the party. How far a pack travels was asked and is still open. | [[Items]], [[Waiting on Dazia]] |
| A prompt viewer. | Offered as "a panel that shows exactly what DWE added to the last prompt (canon, relationships, personality, lorebooks). With this much being injected, it's the fastest way to see why a character acted off", in a list of things to build: "All of those except four are good to go." On main the same day. | [[Prompt viewer]] |
| Space limits for each kind of text. | Offered in the same list as "a set share of the context for each kind of injected info, so memory never crowds out the chat itself", and approved with it. On main the same day. | [[Space limits]], [[Settings]] |
| A world as one file. | Offered as "World export: save a whole world, with its characters and lorebooks, as one file for backup or sharing", in a list of things to build: "All of those except four are good to go." On main the same day. | [[Export and import a world]], [[World file]] |
| Scene Zero intros, kept by the campaign. | "We need to add a scene zero intro option to campaigns so you have some senarios to play through when you start a new story. Or should I be attached to stories? This is a replacement for character card intros". Offered: the campaign holds the pool, and each new story takes a copy of the one you pick, so editing a story's copy never changes the campaign's list. "Send it". | [[Scene Zero intros]], [[Campaign screen]] |
| How a new story starts. | "So you go to campaign and you select new story, and you select an intro, and you select a user character and it drops you into the cast chat" | [[Scene Zero intros]] |

## 13 Dec 2026: lorebooks are SillyTavern's own

| Decision | In Dazia's words, or what was chosen | Where it shows |
| --- | --- | --- |
| Link SillyTavern's lorebooks; keep no copies. | "So for lore books, is there a reason that we are making copies of lore books and not just sorting the existing silly tavern books like the OG DES Lore library?" Offered (a) keep copies as built, or (b) have DWE link to SillyTavern's books by name, no copies: "B". This reverses the first design, in which DWE kept its own lorebook files and never wrote SillyTavern's. | [[Lorebook library]], [[Lorebooks tab]], [[How lore reaches a reply]] |
| Go, with Claude's three picks. | Shown a plan with three open choices and Claude's pick for each, Dazia chose "Go, with your three picks". The three: a story's Canon is a real SillyTavern book ("Canon - " and the story's name), not kept inside DWE; the list is sorted as folders by where a book is attached (a world with its campaigns and stories inside, Characters, Not attached), not free folders of your own; and books already in DWE's library move by themselves on the first start, with a report, not from a button with a preview. | [[Canon memory]], [[Lorebooks tab]], [[Moving the old lorebook copies]] |

## 13 Dec 2026: reading aloud

| Decision | In Dazia's words, or what was chosen | Where it shows |
| --- | --- | --- |
| Bring DES's reading aloud, and add ElevenLabs. | "We need to add in the voice functionality from Des and I also want to be able to use 11 labs" | [[Reading aloud]], [[Voices]] |
| All three voice services from the first day. | Asked whether to start with ElevenLabs and Google's voices and whether OpenRouter was still wanted: "yes all 3". So ElevenLabs, Google and OpenRouter. | [[Reading aloud]], [[Server plugin]] |
| Making voices inside DWE can wait, but the ones made in DES must work here. | Asked whether designing or cloning a voice inside DWE could come later: "sure, but custom Google voices need to come over". | [[Reading aloud]], [[Copy from DES]], [[Coming next]] |
| A character's own voice whenever they speak. | Asked whether a character should be read in their own voice whenever they speak, not only while they are in the Cast View as DES had it: "yes?". Built so. The question mark is Dazia's, so it is also on [[Waiting on Dazia]]. | [[Reading aloud]] |
| Reading while a reply is still being written is optional. | Asked whether a reply should be read once it is finished and not while it streams: "optional". So it is a switch, off to start with. | [[Reading aloud]], [[Settings]] |

## 13 Dec 2026: where SillyTavern's top bar shows

| Decision | In Dazia's words, or what was chosen | Where it shows |
| --- | --- | --- |
| SillyTavern's top bar above Doom Scroll only. | Asked on a card, "Keep SillyTavern's top bar above which Dooms World Engine screens?", with two choices: only above Doom Scroll, or above every DWE screen. Dazia chose "Only above Doom Scroll". That is how it was built on 12 Dec: Worlds, the Workshop, Lorebooks and Settings still cover the whole page. | [[How chats open]], [[Full-screen shell]] |

## 13 Dec 2026: phone gestures

| Decision | In Dazia's words, or what was chosen | Where it shows |
| --- | --- | --- |
| A swipe from the left for the Cast View, the whole screen; a swipe from the right for the Atlas, though it is not built. | "I want a swipe from the left side of the phone screen to bring forward the [present] characters panel to a full screen view that you can scroll through and I want a swipe from the right to open up the Atlas from Des which we haven't built yet but I want it there nonetheless" (said by voice; "present" was heard as another word). | [[Phone gestures]], [[Cast View]] |
| Three taps open the D button's menu, as in Long Shot. | "And I want the three taps to open the d menu like project Longshot but yes that's good" | [[Phone gestures]], [[D button]] |
| A swipe counts anywhere on the chat, not only from the very edge. | Shown the plan on a card, "Build the left swipe, right swipe and triple tap as planned?", with three choices (build it with swipes from anywhere, build it with swipes from the edge only, or wait for changes), Dazia chose "Build it, swipe from anywhere". | [[Phone gestures]] |

## 14 Dec 2026: who is speaking, three ways

| Decision | In Dazia's words, or what was chosen | Where it shows |
| --- | --- | --- |
| The narrator must be told to colour dialogue, as DES does. | "Does dwe tell the ai to do dialogue colors like des?" and then "It needs to have it if it doesn't". It had it only as the second choice of a switch that started on names. | [[Speaker marks]] |
| One toggle with three choices: the narrator names each speaker, the narrator colours each speaker's lines with their Workshop colour, or both. | Shown the plan, Dazia said: "I want it to be a toggle so one toggle is an instruction for the AI to name each speaker in the other toggle is for the AI to color each speaker dialogue based on their color in the workshop and then a third that is both" | [[Speaker marks]], [[Settings]], [[Chapter view]] |

## 14 Dec 2026: image generation, and the Settings menu

| Decision | In Dazia's words, or what was chosen | Where it shows |
| --- | --- | --- |
| Bring DES's image generation into DWE. | "Start image gen". As it reached the build: its own page in Settings, and every place a picture is changed leads to that one page. | [[Image generation]], [[Settings]] |
| The Workshop first, scene pictures next. | Asked which part comes first, Dazia answered "1 and 2", and approved it put back as: "Yes to Workshop first with scene pictures next". Said "Send it". | [[Image generation]], [[Coming next]] |
| LoRAs come back, for each character. | "yes to bringing back LoRAs for this character in the Workshop". This reverses 10 Dec 2026, when LoRAs were left out of the Workshop. | [[Image generation]], [[Workshop]], [[Copy from DES]] |
| No mood pictures generated for now; a generator for the whole set later. | "No mood picture generation for now", and in Dazia's own words: "In the future I want to add feature that will go through and generate a character's expressions but that's going to take a bit". Room is left for it on the Image generation page. | [[Image generation]], [[Coming next]] |
| Two sources and no others. | "no image sources beyond SillyTavern's Image Generation and ComfyUI". | [[Image generation]], [[How a picture is made]] |
| Redo the Settings menu, in sections. | "We need to redo the settings menu and make it actually useful and have sections". Asked whether that meant World Engine's: "Yes that's world engine". The layout was to be shown before building. | [[Settings]] |
| Scene pictures, built as Dazia described them in DES. | Built on "Yes to Workshop first with scene pictures next" (above), and on Dazia's description of them in DES: "every 5 turns or so an AI comes in and reads the last 10-15 messages and makes a picture of it, with my current pipeline and my LoRAs". So: every 5 replies, 12 messages read, the same two sources, the characters' LoRAs in. Off until switched on. Where a picture shows was asked the same day and is not answered yet; it is built in the chat, under its reply (PR 48). | [[Scene pictures]], [[Image generation]] |
| Build the Settings layout that was shown. | Shown eight sections, each a line that says how things stand (Look, Doom Scroll, Playing a chapter, What the narrator is told, Image generation, Reading aloud, Phone and controls, Your data): "Just go ahead and build it I doubt it will be the last version". Built as shown (PR 47), and expected to change again. | [[Settings]] |

## 15 Dec 2026: DES's image settings, with one button

| Decision | In Dazia's words, or what was chosen | Where it shows |
| --- | --- | --- |
| A button in Image generation's section that brings DES's image settings. | "make a button for the image gen in settings to pull over DES's image gen settings". Built as "Copy DES's image settings", under Test (PR 49). That it shows what DES keeps before bringing it is Claude's choice. | [[Image generation]], [[Copy from DES]] |
| The model and the whole setup come with it. | "including all the model info and set ups". So: the address, the workflow, the steps, CFG, sampler and scheduler, the Model, CLIP and VAE, and every style word and LoRA. DES keeps its own Model, CLIP and VAE boxes empty because its workflow loads those files itself, so their names are read out of the workflow and put in the empty boxes here. A workflow that names its own model is said to on the page, with the names, and DES's workflows are filled the way DES fills them. | [[Image generation]], [[How a picture is made]] |

## 16 Dec 2026: a failed message can be sent again, and says why

| Decision | In Dazia's words, or what was chosen | Where it shows |
| --- | --- | --- |
| A way to send a failed message again, and the reason it failed. | "There's no way to send a failed message again and it also doesn't tell you why it failed". Asked whether this was about DWE: "for my fucking app for fucking dwe". | [[When a reply fails]] |
| The reason comes from the API or SillyTavern, and is shown where the message failed. | Read back to Dazia as: "Add a way to resend a failed message in DWE's chat, and show why it failed, using the error from the API or SillyTavern, right where the message failed." Dazia: "Send it". Built as a note under the newest message in Doom Scroll with **Send again** (PR 50). Everything else about it is Claude's choice: see [[Waiting on Dazia]]. | [[When a reply fails]], [[Doom Scroll]] |

## 18 Dec 2026: characters with no picture get one by themselves

| Decision | In Dazia's words, or what was chosen | Where it shows |
| --- | --- | --- |
| A choice to draw a picture for characters who have none as they come into a chapter, as DES does. | "Why is the image gen not working in the cast chat? I can get it to generate a test pic but none of the characters are getting their auto pics made", then "There should be an option to generate pics for characters that don't have them as they enter chat" and "Des does tgis". Built as **Draw missing portraits by themselves**, a switch in the Portraits part of the Image generation section, off to start with (PR 51). | [[Missing portraits]], [[Image generation]] |
| Workshop characters only. | Asked whether made-up characters the narrator invents, who are not in the Workshop, should get pictures too, Dazia chose "Workshop characters only". One added to the Workshop from Cast View gets a picture after the next reply. | [[Missing portraits]], [[Cast View]] |

## 18 Dec 2026: Back stays inside SillyTavern

| Decision | In Dazia's words, or what was chosen | Where it shows |
| --- | --- | --- |
| The phone's Back no longer leaves SillyTavern. | Asked "It's there a way to stop silly tavern from closing when you hit the back button on Android?", and offered that DWE catch Back itself: close whatever panel or menu is open, otherwise go up one level (chapter to story, and so on up to Worlds), and at the top ask before leaving. Dazia: "Yes". Built with a switch in Settings, on to start (PR 52). The rest is Claude's choice: see [[Waiting on Dazia]]. | [[Back button]] |

## 18 Dec 2026: the model's HTML drawn in Doom Scroll

| Decision | In Dazia's words, or what was chosen | Where it shows |
| --- | --- | --- |
| Doom Scroll draws a reply's HTML the way SillyTavern does, through SillyTavern's own safety cleaner. | Shown a name plate printed as code: "I take it this is cast chats attempt at showing html?" Offered to draw it as SillyTavern does, with the same cleanup that strips scripts, Dazia said "Yes" (PR 53). HTML comments are hidden. | [[Doom Scroll]] |

## 19 Dec 2026: every intro as swipes of the first message

| Decision | In Dazia's words, or what was chosen | Where it shows |
| --- | --- | --- |
| A new story begins with all of the campaign's intros at once, as swipes of its first message. | "Also tell the code session to make all intros spawn in at first as just swipes of the first one like DES does it". Built as **All of them, as swipes**, picked to begin with when a campaign has two or more intros; SillyTavern goes round them without asking the model, and the story keeps the one showing when the first reply is asked for (PR 54). The rest is Claude's choice: see [[Waiting on Dazia]]. | [[Scene Zero intros]] |
| One intro picked still brings the others, as swipes after it. | Asked on a card, "When you pick one intro, should the others still come as swipes?", with "No, only the one picked" (as PR 54 built it) and "Yes, picked one first", Dazia chose "Yes, picked one first". The chat opens on the one picked and the campaign's other intros follow it, on a story's first chapter (PR 55). | [[Scene Zero intros]] |

## 19 Dec 2026: a campaign version's own lorebooks

| Decision | In Dazia's words, or what was chosen | Where it shows |
| --- | --- | --- |
| A campaign's version of a character can have lorebooks of its own, used there in place of Base's. | Ottla's Miros version kept getting the other Ottla's book; asked whether a character can use its own lorebook in each campaign, Dazia said "that should already be a thing". Built on the version's Lorebooks tab (PR 56). | [[Campaign versions]], [[Lorebook layers]] |

## 19 Dec 2026: bigger pictures in Doom Scroll

| Decision | In Dazia's words, or what was chosen | Where it shows |
| --- | --- | --- |
| The speaker's picture beside a line in Doom Scroll is three times its size, in rows and cards. | "We need to triple the size of portraits in cast chat". 40 by 51 pixels became 120 by 153, on a phone too (PR 57). That a speaker carrying on uses the full width on a phone is Claude's choice: see [[Waiting on Dazia]]. | [[Doom Scroll]] |

## 19 Dec 2026: three taps leave only the chat

| Decision | In Dazia's words, or what was chosen | Where it shows |
| --- | --- | --- |
| In Doom Scroll the triple tap hides everything but the chat, and the next one shows it all again. | "Also let's change the triple tap to hide all UI elements minus the chat and then to show all UI elements. That includes the D button and the two bars at the top including the silly tavern bar". The rest is Claude's choice: see [[Waiting on Dazia]]. | [[Phone gestures]] |
| The message box stays when the rest is hidden. | Asked on a card, "Keep the message box showing while everything else is hidden?", Dazia chose "Keep the message box". | [[Phone gestures]] |
| It moves smoothly. | "I'd like there to be a nice animation between the transition instead of just like a glitchy appearing out of nowhere". Each part slides back into its edge as the chat grows. | [[Phone gestures]] |

## 19 Dec 2026: the story goes on after a roll

| Decision | In Dazia's words, or what was chosen | Where it shows |
| --- | --- | --- |
| A roll must never leave the chat stopped. | "We also need to make sure that chats are continuing after a roll is made. Currently the chat stops mid-action and rolls and then nothing happens". The reply carried on after a roll now ends on the roll itself, its closing notes moved in front of it, and an empty answer is asked for once more (PR 59). | [[How a roll is kept]] |

## 19 Dec 2026: rolls asked for as DES does

| Decision | In Dazia's words, or what was chosen | Where it shows |
| --- | --- | --- |
| The narrator asks for a roll through a tool call, and the story goes on from the result. | "We need the rolling feature to be functionally the same as DES, tool call in the story when it demands it then continuing the story based on the roll". Built fresh: a dice tool handed to SillyTavern's tool calling, used whenever the connection can call tools, with the tag kept for connections that can't (PR 63). | [[How a roll is kept]], [[Dice]] |

## 19 Dec 2026: DES's update button in DWE

| Decision | In Dazia's words, or what was chosen | Where it shows |
| --- | --- | --- |
| Dooms World Engine gets DES's Update button and branch picker, brought over from DES. | "We need to add an update button with Branch selector literally copy it from Des". DES's history shows those lines were written by Claude sessions working for Dazia (April and May 2026), with one change by Dazia and none by anyone else, so they could come over under the rule that only Dazia's own work is brought from DES. The list is asked of SillyTavern first, since this repository is private (PR 60). Where it sits and the rest are Claude's choices: see [[Waiting on Dazia]]. | [[Update and branches]] |

## 19 Dec 2026: Author's Note presets

| Decision | In Dazia's words, or what was chosen | Where it shows |
| --- | --- | --- |
| A quick way to edit a chat's Author's Note, and presets of lines kept for every chat. | "We need a way to quickly be able to edit author's notes and have a bunch of presets that you can build so like I always put do not parrot the user. I want to be able to save that and use it in other chats quickly" | [[Author's Note presets]] |
| Presets marked Always go into every new chapter's note by themselves. | Asked on a card "Should some presets go into every new chapter by themselves?", Dazia chose "Yes, ones I mark 'always'". | [[Author's Note presets]] |

## 22 Dec 2026: tracker data only on the last 10 messages

| Decision | In Dazia's words, or what was chosen | Where it shows |
| --- | --- | --- |
| What is sent to the narrator carries tracker data on the last 10 messages only. | "we need to make sure all tracker data is getting cleared from the message history, it should only be on the last 10 messages at any one time". Read as what is sent, not the saved chat; the scene block stays on the newest reply only, as before. Both are Claude's readings: see [[Waiting on Dazia]]. | [[Scene tracker]] |

## 22 Dec 2026: ending a chapter hands the story on

| Decision | In Dazia's words, or what was chosen | Where it shows |
| --- | --- | --- |
| Ending a chapter keeps the characters and story consistent in a fresh chat, and saves tokens. | "The whole point of this is to keep the characters consistent and the story consistent and also save on tokens by starting a new chat" (21 Dec), after asking for real research first. | [[Ending a chapter]] |
| Build it from the research. | "I want you to take what DWE has and build it and change it into a functioning system using the info above. we need think this through at every step and really make a functional and easy to use system here". This is a note for the narrator, not the "previously on" recap declined on 12 Dec. | [[Ending a chapter]] |

## 22 Dec 2026: End chapter rebuilt like DES's End scene

| Decision | In Dazia's words, or what was chosen | Where it shows |
| --- | --- | --- |
| End chapter works the way DES's End scene does, with a summary screen and a Canon screen, both to correct, and progress bars. | "I want you to copy over the one from Des and give a screen where the user can look through the summary to correct anything and another screen where the user can look through cannon and correct it as well. I want the loading bars and everything". Written fresh, by the fresh-code rule. | [[Ending a chapter]] |
| It is a quick step: everything comes up filled in. Plans in motion stays. | "it's supposed to be a quick step to keep the chat going not an essay. I do want to keep the bit about "what plans are in motion?"" | [[Ending a chapter]] |

## 22 Dec 2026: a written Appearance is kept

| Decision | In Dazia's words, or what was chosen | Where it shows |
| --- | --- | --- |
| What Write it for me writes in the Appearance box is saved at once. | "When you hit [Write it for me] on appearance it doesn't save it so if you go out of that screen and come back it's gone". | [[Image generation]] |

## 22 Dec 2026: the notification log

| Decision | In Dazia's words, or what was chosen | Where it shows |
| --- | --- | --- |
| DES's notification log comes to DWE, with the newest at the top. | "We also need to bring over the notification log from Des and we needed to be the most recent at the top". Written fresh from what DES's did. | [[Notification log]] |

## 22 Dec 2026: Back leads to the chat

| Decision | In Dazia's words, or what was chosen | Where it shows |
| --- | --- | --- |
| Back leads to the chat being played, in Doom Scroll, not up to Worlds. | "the back button fix that we made that goes back to the worlds we actually need that to go back to the main chat", "Like our chat not st chat" (PR 69). | [[Back button]] |
| In the chat, what Back does is a choice: do nothing, or warn and then leave. It starts on doing nothing. | "I would make both and make it an option", "But default to do nothing". | [[Back button]], [[Settings]] |

## 22 Dec 2026: a version can take Base's picture

| Decision | In Dazia's words, or what was chosen | Where it shows |
| --- | --- | --- |
| A campaign's version has a button that gives it Base's picture. | "in character appearance we should add a button that just says use picture from base that uses the picture of the character from the base". Saved at once, like a picked picture: Claude's choice. | [[Campaign versions]] |

## 22 Dec 2026: saves across devices, and kept copies

| Decision | In Dazia's words, or what was chosen | Where it shows |
| --- | --- | --- |
| A save takes in what another device saved, instead of writing over it. | Dazia first thought it was SillyTavern's ("It's a silly tavern issue and I think it's out of scope"); told it was DWE's own, they said "Sure do it". | [[Saves across devices]] |
| Keep the last few copies of each world and the character file, nothing bigger. | "again, not sure this is what n scope but if you really think we need it then maybe", then "Sure do it" to the small version. SillyTavern's chats and settings stay out of scope. | [[Saves across devices]] |

## 23 Dec 2026: Cast Chat is now Doom Scroll

| Decision | In Dazia's words, or what was chosen | Where it shows |
| --- | --- | --- |
| The chat drawn with each speaker's picture, name and colours is called Doom Scroll, here and in DES. | "change it to Doom scroll", and "yes both" when asked whether Dooms World Engine takes the name too. Only the words people see changed; names inside the code and saved settings keep the old one, so nothing saved stops working: Claude's choice. | [[Doom Scroll]] |

## Related

- [[Waiting on Dazia]]
- [[Left behind from DES]]
- [[Pull requests]]
