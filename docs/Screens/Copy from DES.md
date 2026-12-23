---
tags:
  - dwe/screen
status: on main
since: step 2 (the Workshop)
changed: PR 49
updated: 2026-12-15
---
# Copy from DES

One screen that copies what you have in Doom's Enhancement Suite into Dooms World Engine: characters, campaigns, stories with their chats, items, quests, canon, the voices you made and the settings that match, and attaches the lorebooks DES used. It shows what would come first. Nothing in DES is changed.

![[copy-from-des-desktop.webp]]

## What it does

**Copy from DES** is a button on the [[Worlds screen]], beside "Import a world", on the [[Workshop]]'s list, and in [[Settings]] under Your data. It opens one screen. The screen looks at what DES holds and what is already here, and says what a copy would do. Nothing is written until you press the button at the bottom.

**It is a copy.** DES's settings, chats, lorebooks and pictures are only read. Nothing you already have in DWE is written over either. It can be run as often as you like: whatever is already here is skipped, so nothing comes twice.

**The preview, part by part:**

- **Characters.** How many DES has, how many are new, how many are already here, how many campaign versions will be added, and how many characters already here have no LoRAs yet and will get the ones DES kept for them.
- **Campaigns.** In DES a campaign stands beside its world. In DWE a world holds its campaigns. So every DES campaign gets a box that says where it goes: a campaign you already have, a new campaign in a world you already have, a new campaign in a new world, or "Leave it in DES for now". The screen picks a start for each: a campaign of the same name if there is exactly one, otherwise a new campaign in the world that matches the DES world it was played on. A DES campaign with nothing in it starts on "Leave it in DES for now".
- **Stories and chapters.** A DES story becomes a story and each of its scenes becomes a chapter. Every scene is listed with what will happen to it: copied as a finished chapter, copied and left open to play, already here, or left in DES. Each story has a box too: it follows its DES campaign unless you send it to another campaign here.
- **Lorebooks.** How many of SillyTavern's books DES uses, which will be attached where DES had them. None is copied: they are SillyTavern's own books, and DWE uses those as they are. Any book DES names that SillyTavern no longer has is named here and left out.
- **Voices.** How many voices you designed or cloned with Google in DES will be listed here, by name, so any character can be given one on their Voice tab. Shown only when DES has any. Only each voice's name and its id with Google are copied; the voice itself stays with Google.
- **Settings.** One tick box: set Items, Dice, how Doom Scroll looks, image generation when DES had an Image Generation page, and, when DES had its voices switched on, reading aloud the way DES had them. It starts ticked the first time and unticked after that.
- **Kept for later.** Maps, places, clocks, a world's cast and world news have no home in DWE yet. They are saved untouched in one file, so those features can fill from it when they are built.

The second picture is the same screen on a phone.

![[copy-from-des-phone.webp]]

**What comes across:**

- **Characters,** as before: name, aliases, pronouns, description, appearance, LoRAs, colours, voice, stats, the portrait and every mood picture. Example lines become quotes on the [[Personality tab]]. DES's version of a character for a campaign becomes their version for the campaign that DES campaign goes to. See [[Campaign versions]].
- **Campaigns and worlds.** A new campaign takes the DES campaign's name. A world made for a DES world takes that world's name and description; a world made for a campaign by itself takes the campaign's name.
- **Stories and scenes.** A story takes its name from the narrator card it was played on, and that card's description as what the story is about. A scene becomes a chapter with its title, its recap as the one-line summary, when it started and ended, and who played it.
- **Chats.** Each scene's chat is copied into a new chat file of DWE's own. The tracker blocks and tags DES had the narrator write for itself are left out of the copy, so the chapter reads cleanly in [[Doom Scroll]]. The story's own words are kept exactly.
- **Lorebooks, attached.** The books DES's Lore Library used are SillyTavern's own, so nothing is copied. Each is attached by its name where DES had it: a campaign's books to the campaign, a character's book to the character, the books DES had on everywhere to the world. A story's continuity book is attached to the story.
- **Items.** The pack and the shared pouch a story carried go into [[Items]]: the pack to the character who played the story, the pouch to the party stash.
- **Quests.** The main quest, the side quests and the finished ones become the story's [[Quests]].
- **Canon.** DES's canon ledger goes into the story's Canon lorebook. What the ledger says about a Workshop character is filed with that character instead, for that campaign. Scene recaps become the story's history. See [[Canon memory]].
- **Voices you made.** The voices designed or cloned with Google in DES, as a list of names and ids, offered in every voice picker from then on. One DES knew to be gone from Google is left out. Each character's own voice comes with the character, as before. See [[Reading aloud]].
- **Settings that match:** whether Items and Dice are on and how they are set, whether Doom Scroll shows rows or cards, and reading aloud: whether it is on, whether new replies are read by themselves, whether your own messages are read, the speed, the limit on lines, which service is asked first, the Google model, and the Narrator's voice. And image generation: where pictures come from, ComfyUI's address, workflow and numbers, and a portrait's shape, style words, kept-out words and LoRAs. See [[Image generation]].

**What is left behind:** knives, linked personas and "played on these cards", as before. LoRAs were left behind until image generation arrived, and come over now: a character's own, and each campaign version's own. When and whether DES drew portraits by itself has no match here yet and is not brought. DES's other chat looks and its tracker setting have no match here. **No key is copied.** DES kept a Google key of its own in its settings; the copy leaves it there. Settings, under Reading aloud, has a button that hands it to SillyTavern when you want the voices made in DES to play.

**One open chapter.** A campaign here has one open chapter. A DES scene stays open only when it is the last scene of its story, it still has its chat, and its campaign has no open chapter yet. Every other scene comes in finished, to read.

**Chapters you already made by hand.** If a campaign here already has a chapter with the same title as a DES scene, the copy takes it to be that scene. It is not copied again, and it is marked so that later runs know it too.

**If it is cut short** (a closed tab, a locked phone), run it again. It carries on where it stopped.

**Colours.** DES keeps dialogue colours with each chat. Open a chat that has those characters before copying. Running it again from another chat fills in colours still missing and changes nothing else.

## Why it's there

Dazia asked on 11 Dec 2026 whether their worlds from DES's Long Shot build could be brought over. On 12 Dec 2026 their assistant proposed one step that brings everything, with a preview first, and Dazia answered:

> [!quote] Dazia, 12 Dec 2026
> "Make it "copy" not move but yes"

Before this there was only **Import from DES**, which brought characters, and worlds had to be copied by hand. That screen is now part of this one, so there is one way in and not two.

## How it works

- DES and DWE must be installed in the same SillyTavern. The copy reads DES's saved settings there, the chats on DES's narrator cards, and SillyTavern's lorebooks. It reads DES's **data**, never its code, and never writes to any of it.
- **Looking writes nothing.** The preview is worked out from what was read. Changing a box works the plan out again.
- **Everything copied remembers where it came from.** A world, campaign, story and chapter each carry a small mark naming the DES thing they are a copy of. That mark is how a second run knows what is here. A character has carried one since the first import.
- **The order of a copy:** the holding file first, then settings, then campaigns and the worlds new ones need, then the lorebooks' links, then characters, then stories and chapters with their chats, and last what each story carried. A chapter's chat is written before the chapter is added to its world, so a copy that stops never leaves a chapter pointing at a chat that is not there.
- **What a story carried is copied once.** Items, quests and canon go into the story that holds the story's latest scene, and the story is marked with when. A later run leaves them alone, so things you have used up or changed here do not come back.
- **The newest state wins.** DES seals a copy of a story's state when a scene ends. If the last scene is still open, what that scene's chat holds is newer, and is used.
- **Lorebooks** are attached by name and never copied or changed, since SillyTavern's books are the only lorebooks there are (see [[Lorebook library]]). A name SillyTavern has no book for gets no link. If SillyTavern's list can't be had at all, nothing is called missing and nothing is attached on a guess. Books are attached to a campaign only when that campaign is new or is being tied to its DES campaign for the first time, so a book you took off later stays off. The one book the copy writes is each story's Canon book, a real SillyTavern book named "Canon - " and the story's name, which holds DES's canon ledger and recaps.
- **Settings** are laid over yours: a setting DES has no word for stays as it is. A part DES had switched off is left alone, so a copy never switches anything off here. Reading aloud comes only when DES had its voices switched on, and a Narrator's voice already picked here is never replaced.
- **LoRAs** come with a character. A character brought on an earlier run, before LoRAs came over, gets the ones DES kept only where they have none here, so LoRAs you typed here are never replaced. DES kept a player's LoRAs in the same list as everyone else's, under the player's name; those go to the player character and make no second character.
- **Image generation's settings** are laid over yours like the rest: a box DES left empty never empties one here. DES's image settings hold no key, and none is read.
- **Scene pictures' choices** come the same way, when DES had any: how often, how many messages are read, the shape, the style words, the words kept out and what is asked of every description. **DES's switch is not copied.** Scene pictures stay off here until you switch them on, so a copy never starts anything drawing by itself.
- **The voices you made** are a step of their own, not under the settings tick: a voice already listed here is not listed twice, and a second run brings only ones made since.
- **Relationships** are not copied into memory. The text DES kept rides along with each character and stands in until memory or you write something newer. See [[Memory tab]].
- **Characters** are brought by the same code as before. See [[Character library]] for what `imported` holds.

## Rules to keep

- **Only read DES.** Never write to DES's settings, its chats, its cards or its files. This is the point of the screen.
- **Never write over what is here.** A copy adds. Anything already here, with a mark or matched by its title, is left as it is.
- **Nothing twice.** Every new kind of thing the copy brings needs a way to know it is already here: a mark on the record, or a time on the story.
- **Never copy DES's code** to read its data. Its saved shapes are a file format; the reading is written fresh.
- **A chat is written before its chapter,** and a world is changed with `store.update`, never from a copy held by a screen.
- **The copy never switches a setting off.**
- **The copy never brings a key.** A key belongs in SillyTavern's own store, and is handed there only when the player asks, in Settings.

## Waiting on Dazia

Choices Claude made that Dazia has not confirmed:

- **Where each DES campaign starts out** in the preview: the same-named campaign when there is exactly one, otherwise a new campaign in the world that matches its DES world.
- **A chapter with the same title counts as already copied.** This is what keeps the chapters copied by hand on 12 Dec 2026 from coming twice.
- **Items, quests and canon are copied once per story,** into the story that holds its latest scene.
- **Items from two DES stories that land in one campaign are put together,** because items here are kept per campaign.
- **What the canon ledger says about a Workshop character goes to that character's memory,** and scene recaps become the story's history.
- **Settings are ticked the first time only,** and the tracker setting is not copied.
- **A DES campaign that has only character versions or lorebooks,** and no world, becomes a new world of its own unless you pick somewhere else.
- **The button is on the Worlds screen, on the Workshop's list, and in Settings under Your data.**
- **The voices made in DES are listed whether or not the settings box is ticked,** and reading aloud's settings come only when DES had voices switched on.
- **Image generation's settings come with the settings box,** and a character already here gets DES's LoRAs only when they have none.
- **DES's image settings can also be brought alone,** with the "Copy DES's image settings" button in the Image generation section of Settings (Dazia asked for it on 15 Dec 2026). It reads them the same way this screen does, shows them first, and brings nothing else. See [[Image generation]].
- **DES's scene picture choices are copied but not its switch.**

## Known gaps

- **Not tried with real DES data.** It is tested against a made-up DES: in a browser at desk and phone size, and inside a real SillyTavern (version 1.19.1) started for the tests, where the DES chats and lorebooks on its disk were checked to be byte for byte as they were afterwards. Your own DES, your own SillyTavern and your phone are untried.
- **Maps, places, clocks, a world's cast, world news and hooks** are only saved in the holding file. Nothing shows them yet.
- **A scene's place, cast, in-story dates and notes** have no fields on a chapter and are not copied. They stay in DES and in the holding file's copy of the world.
- **Scene and place pictures** are not copied.
- **A chapter's chat that DES no longer has** comes in as a finished chapter with its title and record only.
- **Items that do not fit** a pack or the stash are named when the copy finishes, for you to add by hand after giving the packs more boxes.
- **Deleting a copied chapter here and running the copy again brings it back,** since nothing here says it was removed on purpose. Deleting a whole copied story and copying again also brings its items a second time.

## Where it lives

`src/desWorlds.js` (reading DES's worlds, campaigns, stories, settings and the voices made there), `src/desChat.js` (cleaning a DES chat for the copy), `src/desCopyPlan.js` (the preview: what would happen), `src/desCopyRun.js` (looking at DES and doing the copy), `src/desCopyScreens.js` and `src/desCopyActions.js` (the screen and its buttons), `src/desImport.js` and `src/desImportRun.js` (the characters), `index.js` (reading DES's settings, cards and chats out of SillyTavern).

## Related

- [[Workshop]]
- [[Worlds screen]]
- [[Campaign versions]]
- [[Export and import a world]]
- [[Reading aloud]]
- [[Image generation]]
- [[Left behind from DES]]
