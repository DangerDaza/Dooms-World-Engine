---
tags:
  - dwe/screen
status: on main
since: PR 4
changed: PR 46
updated: 2026-12-14
---
# Settings

The last tab. Sixteen sections.

![[settings-desktop.webp]]

> [!info] This screen is about to change
> Dazia, 14 Dec 2026: "We need to redo the settings menu and make it actually useful and have sections". Shown a layout with eight sections, each a line that says how things stand (Look, Cast Chat, Playing a chapter, What the narrator is told, Image generation, Reading aloud, Phone and controls, Your data), Dazia said: "Just go ahead and build it I doubt it will be the last version". It is being built. Every setting stays and only moves. See [[Coming next]].

The picture stops partway down: the screen has grown longer than one picture holds. The rest of Space in the prompt, and Memory, are below what it shows.

## What it does

**Accent colour.** Gold, crimson or violet-blue: the colour of the main buttons and highlights. Each choice shows the colour it would give. It changes as soon as you pick one and is remembered. See [[Theme and accent]].

**SillyTavern's own chat screen.** Says that every chat opens in Cast Chat and that the last chat you used opens by itself when the page loads, and has one button, **Show SillyTavern's own screen**, for when something looks wrong in Cast Chat. It is the same as the last line of the D button's menu, here for when the D button is switched off. There is nothing to choose: the three-way choice that was here (PR 20) is gone. See [[How chats open]].

**Replies when the phone locks.** Says, in words, where things stand:

- **Working.** A reply carries on being written on the SillyTavern computer when the page goes away, and is waiting when you come back.
- **Not set up yet.** With the steps to set it up, naming the exact folder and the exact command, and a **Copy** button for the command.
- **The server part and this version don't match.** Run the setup again and restart SillyTavern.
- **Installed, but it could not reach SillyTavern from the inside.** Replies are sent the usual way; it tries again with every reply.
- **SillyTavern could not be asked.** Check the connection.
- **Switched off.**

With **Check again** and **Switch off / Switch on**. See [[Replies when the phone locks]] and [[Server plugin setup]].

**Screen awake.** On: the screen stays awake while a reply is being written, so the phone does not lock itself halfway. Locking it by hand still works. If the browser does not allow it here, the section says why. See [[Screen awake]].

**Who is speaking.** How the narrator is asked to mark each line a character says, so Cast Chat can give the line to its speaker and colour it. Three choices: **By name** (the narrator names the speaker and their mood, and Cast Chat colours the line itself), **By colour** (the narrator colours the line with the speaker's Workshop colour, as in DES) and **Both**, which is where it starts. Used from the next reply on; messages already written still show, whichever is picked. A chapter's ⋯ options have the same toggle. See [[Speaker marks]].

**Personalities.** On: while a character is in the scene, the narrator is told their personality and some of their quotes with each reply. **Switch off** stops that; what you wrote stays on your characters. **Fewer quotes** and **More quotes** set how many go out each time, from 1 to 12, starting at 5. See [[Personality tab]].

**Scene tracker.** On: the narrator ends each reply with a short hidden block, and the section says what that block is asked for. **Switch off** stops asking, and the Cast View reads the chat instead. What is tracked is chosen in a chapter, on the scene's sheet in the [[Cast View]], because that is where you see it. See [[Scene tracker]].

**Items.** On: each character you play has a pack and the party shares a stash, kept for the whole campaign. **Switch off** stops all of it; what is carried is kept. Two switches of its own: whether the narrator records changes, and whether a short notice says what changed. Then how many boxes a pack has (8 to 32) and how many the party stash has (4 to 24). See [[Items]].

**Dice.** On: a chapter has a die button by its message box, and the narrator may call for rolls. Here you switch the dice off, say whether the narrator may call for rolls and for whom, how often, whether its reply carries on by itself after a roll or waits for you, whether a natural 20 and 1 decide, and the numbers: what being practised adds, the number behind each difficulty word, and the usual difficulty. Each change counts from the next roll. See [[Dice]].

**Reading aloud.** Off to start with: one line says so, with **Switch on**. Switched on, it grows into the place where the voice services are connected (a box each for an ElevenLabs key, a Google AI Studio key and an OpenRouter key, each handed to SillyTavern to keep and never shown again), the Narrator's voice is picked, and reading new replies by itself is set: on or off, whether it starts while a reply is still being written, whether your own messages are read, the most lines read before it stops and asks, and the speed. It also says whether the voices you made with Google in DES can be played, and what to do when they can't. See [[Reading aloud]].

![[reading-aloud-settings-desktop.webp]]

**Image generation.** One line says where pictures come from now, or what is missing, and one button, **Image generation settings**, opens a page of its own. That page is where it is all set: SillyTavern's Image Generation or your own ComfyUI, a Test, and how portraits are made. It is the one section with a page of its own, because the same page is reached from every place a picture is changed. See [[Image generation]].

**The D button.** Switch it off or on, and **Move it to the left/right edge**. See [[D button]].

**Triple tap.** On: three quick taps on one spot of a touch screen open the D button's menu. **Switch off** and tapping does nothing; the D button opens its menu as before. See [[Phone gestures]].

**Swipes in a chapter.** On: in a chapter on a phone, a swipe from left to right brings the Cast View in as the whole screen, and a swipe from right to left brings in the Atlas's page. **Switch off** and a sideways swipe does nothing. See [[Phone gestures]].

**Space in the prompt.** How much of the room in a prompt each kind of DWE's text may take, so the chat itself is never crowded out. A row for each kind (setting and player characters, personality, relationships, canon, lorebooks, items and quests, everything else) with its share as a percentage: type a number from 0 to 90, or press **−** and **+**. Each row says how many tokens that share comes to here and how many the last reply used. The top line says what they add up to and how much is always left for the chat. **Switch off** sends everything whole; **Back to the starting shares** shows once a share was changed; **Open the prompt viewer** shows what the last reply was sent. A change is in force from the next reply. See [[Space limits]] and [[Prompt viewer]].

**Memory.** Says whether memory is on, when the next update comes, and how the last one went. Two boxes set how often it runs ("Update after every … messages") and how much it reads ("and read the last … messages"), with **Save**. **Switch off** stops new things being noted; what is already written stays and is still told to the AI. While a chapter is open, **Update now** reads the latest messages at once. See [[Canon memory]].

**Old lorebook copies.** Shown only to someone who used DWE while it still kept its own copies of lorebooks. It says the copies were moved to SillyTavern and are kept as a backup, with **Remove the old copies**. That asks first, removes only DWE's old files, and never touches a SillyTavern lorebook. Once they are gone the section says so and is not shown again. See [[Moving the old lorebook copies]].

## Why it's there

- Dazia asked for the phone-lock setup to be built into Settings if possible (11 Dec 2026). A button that does the setup is not possible, so Settings does the next best thing: it tells you exactly where to go and what to run. See [[Server plugin setup]].
- Shown three accents, Dazia said: "Add an option for all 3 I won't know till I look at it." So all three are here to try.
- Settings gets its own section for anything new that needs a switch.
- Reading aloud is switched on here, and not by itself, because every line read is paid for on the player's own account with a voice service.
- Image generation has a page of its own because Dazia asked for one place where pictures are set up, with every place a picture is changed leading to it (14 Dec 2026).
- The shares were approved by Dazia on 12 Dec 2026, as "a set share of the context for each kind of injected info, so memory never crowds out the chat itself."

## How it works

Each section asks its own part of DWE for what to show and tells it what was pressed. All of these choices are kept with SillyTavern's settings, under DWE's own key, except where the D button sits, which is kept in the browser because a phone and a desk want different spots. See [[Settings keys]].

## Rules to keep

- A new setting gets a section here. One that is reached from other screens too can have a page of its own, as image generation has; its section then says how things stand and leads there.
- The real-SillyTavern tests read the first status line on this screen as the phone-lock status. A section placed above it must not use the same status style.

## Waiting on Dazia

- Gold is the default accent. That was Claude's recommendation, not Dazia's pick. Which stays the default, and whether all three stay, is Dazia's to say after trying them.
- Replies that keep going cover every SillyTavern chat, not only DWE chapters. Chosen because Dazia did not answer; the switch turns it off.
- The starting shares for the space in the prompt, and that the limits are on from the start. See [[Space limits]].
- Reading aloud is off until it is switched on here, and new replies are then read by themselves. See [[Reading aloud]].
- The triple tap and the swipes are both on from the start, each with its own switch. See [[Phone gestures]].
- Image generation is a block here that leads to its own page. See [[Image generation]].

## Known gaps

- The two chapter options (Rows or Cards, and how speakers are marked) are in the chapter's ⋯ menu, not here. Which facts the scene tracker keeps is chosen in the Cast View, not here.

## Where it lives

`src/settingsScreens.js` (the markup), `src/settings.js` (what the buttons do), `src/accent.js`, `src/replies.js`, `src/setupHelp.js`, `src/chapterScreens.js` and `src/speech.js` (the Who is speaking section's three choices), `src/personality.js` and `src/personalityScreens.js` (the Personalities section), `src/castViewScreens.js` and `src/castKeeper.js` (the Scene tracker section), `src/itemsPlay.js` and `src/itemScreens.js` (the Items section), `src/dicePlay.js` and `src/diceScreens.js` (the Dice section), `src/dButton.js`, `src/promptLimits.js` and `src/promptLimitScreens.js` (the Space in the prompt section), `src/memoryScreens.js` and `src/memoryActions.js` (the Memory section), `src/voiceScreens.js` and `src/voicePlay.js` (the Reading aloud section), `src/imageScreens.js` and `src/imageActions.js` (the Image generation section and its page).

## Related

- [[Settings keys]]
- [[Theme and accent]]
- [[Personality tab]]
- [[Scene tracker]]
- [[Speaker marks]]
- [[Items]]
- [[Dice]]
- [[Space limits]]
- [[Prompt viewer]]
- [[Canon memory]]
- [[Reading aloud]]
- [[Image generation]]
