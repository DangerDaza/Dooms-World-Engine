---
tags:
  - dwe/screen
status: on main
since: PR 4
changed: PR 71
updated: 2026-12-22
---
# Settings

The last tab. A list of eight sections, each with a page of its own.

![[settings-desktop.webp]]

## What it does

**The list.** Eight rows: Look, Doom Scroll, Playing a chapter, What the narrator is told, Image generation, Reading aloud, Phone and controls, Your data. Under each name is one short line that says how that section stands right now, such as "Scene tracker on, items on, dice on" or "The phone-lock fix is not set up yet". So the whole of Settings can be read without opening anything.

**On a wide screen** the list stays down the left side and the section you picked is beside it. Opening Settings shows the first section, Look, beside the list. The list stays where it is while a long section scrolls.

![[settings-section-desktop.webp]]

**On a phone** (and any screen under 900 wide) the list is the whole screen. Pressing a row opens that section as a page of its own, and the line at the top, "Settings › Doom Scroll", leads back to the list.

![[settings-phone.webp]]

![[settings-section-phone.webp]]

Every setting that was on the old, long screen is still here and still does the same thing. It only moved. One was added: **Rows or cards** can now be chosen here as well as in a chapter.

### Look

**Accent colour.** Gold, crimson or violet-blue: the colour of the main buttons and highlights. Each choice shows the colour it would give. It changes as soon as you pick one and is remembered. See [[Theme and accent]].

### Doom Scroll

**Who is speaking.** How the narrator is asked to mark each line a character says, so Doom Scroll can give the line to its speaker and colour it. Three choices: **By name** (the narrator names the speaker and their mood, and Doom Scroll colours the line itself), **By colour** (the narrator colours the line with the speaker's Workshop colour, as in DES) and **Both**, which is where it starts. Used from the next reply on; messages already written still show, whichever is picked. A chapter's ⋯ options have the same toggle. See [[Speaker marks]].

**Rows or cards.** How Doom Scroll sets out each line, in every chat: as rows, or as cards. Only the look differs. A chapter's ⋯ options have the same choice, and the two are one setting. See [[Doom Scroll]].

**SillyTavern's own chat screen.** Says that every chat opens in Doom Scroll and that the last chat you used opens by itself when the page loads, and has one button, **Show SillyTavern's own screen**, for when something looks wrong in Doom Scroll. It is the same as the last line of the D button's menu, here for when the D button is switched off. See [[How chats open]].

### Playing a chapter

**Scene tracker.** On: the narrator ends each reply with a short hidden block, and the section says what that block is asked for. **Switch off** stops asking, and the Cast View reads the chat instead. What is tracked is chosen in a chapter, on the scene's sheet in the [[Cast View]], because that is where you see it. See [[Scene tracker]].

**Items.** On: each character you play has a pack and the party shares a stash, kept for the whole campaign. **Switch off** stops all of it; what is carried is kept. Two switches of its own: whether the narrator records changes, and whether a short notice says what changed. Then how many boxes a pack has (8 to 32) and how many the party stash has (4 to 24). See [[Items]].

**Dice.** On: a chapter has a die button by its message box, and the narrator may call for rolls. Here you switch the dice off, say whether the narrator may call for rolls and for whom, how often, whether its reply carries on by itself after a roll or waits for you, whether a natural 20 and 1 decide, and the numbers: what being practised adds, the number behind each difficulty word, and the usual difficulty. Each change counts from the next roll. See [[Dice]].

### What the narrator is told

**Personalities.** On: while a character is in the scene, the narrator is told their personality and some of their quotes with each reply. **Switch off** stops that; what you wrote stays on your characters. **Fewer quotes** and **More quotes** set how many go out each time, from 1 to 12, starting at 5. See [[Personality tab]].

**Author's Note presets.** Lines you put in SillyTavern's Author's Note often, kept for every chapter: make, edit, put in order and delete them, and mark one Always to start every new chapter's note with it. A chapter's Note button puts them into its note with a tap. See [[Author's Note presets]].

**Memory.** Says whether memory is on, when the next update comes, and how the last one went. Two boxes set how often it runs ("Update after every … messages") and how much it reads ("and read the last … messages"), with **Save**. **Switch off** stops new things being noted; what is already written stays and is still told to the AI. While a chapter is open, **Update now** reads the latest messages at once. See [[Canon memory]].

**Space in the prompt.** How much of the room in a prompt each kind of DWE's text may take, so the chat itself is never crowded out. A row for each kind (setting and player characters, personality, relationships, canon, lorebooks, items and quests, everything else) with its share as a percentage: type a number from 0 to 90, or press **−** and **+**. Each row says how many tokens that share comes to here and how many the last reply used. The top line says what they add up to and how much is always left for the chat. **Switch off** sends everything whole; **Back to the starting shares** shows once a share was changed; **Open the prompt viewer** shows what the last reply was sent. A change is in force from the next reply. See [[Space limits]] and [[Prompt viewer]].

### Image generation

Where pictures come from (SillyTavern's Image Generation or your own ComfyUI), a Test with a test picture, how portraits are made and whether a [[Missing portraits|missing portrait]] is drawn by itself, and [[Scene pictures]]: whether one is drawn by itself every so many replies, and how they look. This is the one place pictures are set up: every place a picture is changed, such as a character's page in the Workshop, has a button that leads to this section. See [[Image generation]].

### Reading aloud

Off to start with: one line says so, with **Switch on**. Switched on, it grows into the place where the voice services are connected (a box each for an ElevenLabs key, a Google AI Studio key and an OpenRouter key, each handed to SillyTavern to keep and never shown again), the Narrator's voice is picked, and reading new replies by itself is set: on or off, whether it starts while a reply is still being written, whether your own messages are read, the most lines read before it stops and asks, and the speed. It also says whether the voices you made with Google in DES can be played, and what to do when they can't. See [[Reading aloud]].

![[reading-aloud-settings-desktop.webp]]

### Phone and controls

**Replies when the phone locks.** Says, in words, where things stand:

- **Working.** A reply carries on being written on the SillyTavern computer when the page goes away, and is waiting when you come back.
- **Not set up yet.** With the steps to set it up, naming the exact folder and the exact command, and a **Copy** button for the command.
- **The server part and this version don't match.** Run the setup again and restart SillyTavern.
- **Installed, but it could not reach SillyTavern from the inside.** Replies are sent the usual way; it tries again with every reply.
- **SillyTavern could not be asked.** Check the connection.
- **Switched off.**

With **Check again** and **Switch off / Switch on**. See [[Replies when the phone locks]] and [[Server plugin setup]].

**Screen awake.** On: the screen stays awake while a reply is being written, so the phone does not lock itself halfway. Locking it by hand still works. If the browser does not allow it here, the section says why. See [[Screen awake]].

**The D button.** Switch it off or on, and **Move it to the left/right edge**. See [[D button]].

**Triple tap.** On: three quick taps on one spot of a touch screen open the D button's menu. **Switch off** and tapping does nothing; the D button opens its menu as before. See [[Phone gestures]].

**Swipes in a chapter.** On: in a chapter on a phone, a swipe from left to right brings the Cast View in as the whole screen, and a swipe from right to left brings in the Atlas's page. **Switch off** and a sideways swipe does nothing. See [[Phone gestures]].

**Back button.** On: on a phone, Back closes whatever is open, or takes you to the chat you are playing in Doom Scroll (with no chat open, it goes up one screen, and on Worlds asks you to press Back again to leave). **In the chat** chooses what Back does there once nothing is left to close: **Do nothing** (the start) or **Warn, then leave**. **Switch off** and Back leaves SillyTavern, as the browser does by itself. See [[Back button]].

### Your data

**Update.** Says which branch Dooms World Engine is on, with **Update**, a **Branch** list and **Switch & Reload**, as DES has them. Switching asks first and reloads the page. See [[Update and branches]].

**Kept copies.** The last 5 versions of each world and of the character file, newest first, each with when it was taken and why, and **Put this back**, which asks first and keeps what is there as a copy too. See [[Saves across devices]].

**Notifications.** Says what the notification log keeps, with **Open notifications**. See [[Notification log]].

**Copy from DES.** Says what the copy brings and that DES is only read, with **Open Copy from DES**. The screen itself is the same one the Worlds screen and the Workshop lead to. See [[Copy from DES]].

**A world as one file.** Says what a world's file is for, with **Import a world** and **Go to Worlds**, because saving a world starts at the world itself: Export under its sphere. See [[Export and import a world]].

**Old lorebook copies.** Shown only to someone who used DWE while it still kept its own copies of lorebooks. It says the copies were moved to SillyTavern and are kept as a backup, with **Remove the old copies**. That asks first, removes only DWE's old files, and never touches a SillyTavern lorebook. Once they are gone the section says so and is not shown again. See [[Moving the old lorebook copies]].

## Why it's there

- Dazia, 14 Dec 2026: "We need to redo the settings menu and make it actually useful and have sections". Before this, Settings was one long screen of sixteen blocks, one under the other, and it grew with every new part of the app. Shown a layout with eight sections, each a line that says how things stand, Dazia said: "Just go ahead and build it I doubt it will be the last version". So this is that layout, and it is expected to change again.
- The line under each section's name is there so a glance at the list answers "is it on?" without opening the section.
- Dazia asked for the phone-lock setup to be built into Settings if possible (11 Dec 2026). A button that does the setup is not possible, so Settings does the next best thing: it tells you exactly where to go and what to run. See [[Server plugin setup]].
- Shown three accents, Dazia said: "Add an option for all 3 I won't know till I look at it." So all three are here to try.
- Reading aloud is switched on here, and not by itself, because every line read is paid for on the player's own account with a voice service.
- Image generation is a section because Dazia asked for one place where pictures are set up, with every place a picture is changed leading to it (14 Dec 2026).
- The shares were approved by Dazia on 12 Dec 2026, as "a set share of the context for each kind of injected info, so memory never crowds out the chat itself."

## How it works

The list and a section's page are one screen. Which section is open is part of where you are in the app, so the D button's "Settings" always opens the list, a button elsewhere can lead straight to a section (as the Workshop's picture buttons lead to Image generation), and Back in a section leads to the list when no chat is open (with one open, Back leads to the chat).

Each block inside a section asks its own part of DWE for what to show and tells it what was pressed, exactly as before the sections. The line under a section's name is worked out from the same choices the section shows.

Some sections ask something before they can say how things stand: whether the phone-lock fix is set up, which keys SillyTavern holds for the voice services, whether SillyTavern's image extension is there. Opening the list asks all of them, so every line is true. Opening one section asks only its own. An answer that arrives after you have moved to another section changes nothing on the screen you are on.

All of these choices are kept with SillyTavern's settings, under DWE's own key, except where the D button sits, which is kept in the browser because a phone and a desk want different spots. See [[Settings keys]].

## Rules to keep

- A new setting joins the section it belongs to. A ninth section is not added lightly: the list is meant to fit on a phone's screen without scrolling.
- Every section's row says how it stands in a few words. A new setting that matters at a glance gets a word there.
- A screen that needs the person to change a setting leads to the section, not to the list.
- An answer that arrives late draws only the list or its own section. It must never redraw a section the person has moved on to, because that would take what they were typing.
- Tests open a section's row before they look for a setting. The words on a row repeat words inside a section ("not set up yet"), so a test finds a block by its own status line and never by words alone.

## Waiting on Dazia

All of the layout below is Claude's reading of the picture Dazia saw, built on "Just go ahead and build it I doubt it will be the last version". None of it was confirmed.

- **Which setting sits in which section.** Above all: Who is speaking and Rows or cards under Doom Scroll; the scene tracker, items and dice under Playing a chapter; personalities, Author's Note presets, memory and the space limits under What the narrator is told; the phone-lock fix, screen awake, the D button and the gestures under Phone and controls.
- **Opening Settings on a wide screen shows Look beside the list.** It could instead open on the section used last.
- **Under 900 wide the list and a section are separate pages.**
- **The words of each row's status line.**
- **Rows or cards was added to Settings.** It was only in a chapter's ⋯ options before.
- **Your data holds links,** to the notification log, to Copy from DES and to Import a world, and of its own the kept copies and the old lorebook copies. Kept copies sit under Update.
- **The prompt viewer has no row of its own.** Its button stays at the end of Space in the prompt.
- Gold is the default accent. That was Claude's recommendation, not Dazia's pick. Which stays the default, and whether all three stay, is Dazia's to say after trying them.
- Replies that keep going cover every SillyTavern chat, not only DWE chapters. Chosen because Dazia did not answer; the switch turns it off.
- The starting shares for the space in the prompt, and that the limits are on from the start. See [[Space limits]].
- Reading aloud is off until it is switched on here, and new replies are then read by themselves. See [[Reading aloud]].
- The triple tap and the swipes are both on from the start, each with its own switch. See [[Phone gestures]].

## Known gaps

- Which facts the scene tracker keeps is chosen in the Cast View, not here.
- Settings cannot be searched.
- Not tried in Dazia's own SillyTavern or on a real phone.

## Where it lives

`src/settingsSections.js` (the eight sections, which one a route means, and each row's status line), `src/settingsScreens.js` (the list, a section's page, and which block sits in which section), `src/settings.js` (what the buttons do, and what each section asks when it opens), `settings.css` (the list beside the section, and the two as separate pages on a narrow screen). Each block's own files: `src/accent.js`, `src/replies.js`, `src/setupHelp.js`, `src/chapterScreens.js` and `src/speech.js` (Who is speaking, and Rows or cards), `src/personality.js` and `src/personalityScreens.js` (Personalities), `src/authorNotes.js` and `src/authorNoteScreens.js` (Author's Note presets), `src/castViewScreens.js` and `src/castKeeper.js` (Scene tracker), `src/itemsPlay.js` and `src/itemScreens.js` (Items), `src/dicePlay.js` and `src/diceScreens.js` (Dice), `src/dButton.js`, `src/gestureScreens.js` (Triple tap and Swipes), `src/promptLimits.js` and `src/promptLimitScreens.js` (Space in the prompt), `src/memoryScreens.js` and `src/memoryActions.js` (Memory), `src/voiceScreens.js` and `src/voicePlay.js` (Reading aloud), `src/imageScreens.js` and `src/imageActions.js` (Image generation).

## Related

- [[Settings keys]]
- [[Theme and accent]]
- [[Doom Scroll]]
- [[Personality tab]]
- [[Scene tracker]]
- [[Speaker marks]]
- [[Items]]
- [[Dice]]
- [[Space limits]]
- [[Prompt viewer]]
- [[Notification log]]
- [[Canon memory]]
- [[Reading aloud]]
- [[Image generation]]
- [[Copy from DES]]
- [[Export and import a world]]
