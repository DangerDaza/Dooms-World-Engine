---
tags:
  - dwe/decisions
status: on main
updated: 2026-12-19
---
# Not tried for real yet

Everything in DWE has been run in a test browser, and most of it inside a real SillyTavern started for the tests (version 1.19.1, with a pretend model). None of that is the same as your own SillyTavern, your phone and your tunnel.

This page is the list of what has only been tried in the workshop. When something here is tried for real, take it off, and put what was found on the page it belongs to.

> [!warning] The honest state
> As far as this vault knows, nothing in DWE has yet been confirmed working in Dazia's own SillyTavern, on a real phone, or through a real tunnel. The tests pass. That is not the same thing.

## Places it has not run

| Where | What that leaves open |
| --- | --- |
| **Your own SillyTavern** | Your settings, your other extensions, your real characters and lorebooks, your real model and its speed. |
| **A real phone** | Touch, the on-screen keyboard, the browser's bars coming and going, the back swipe at the screen's edge, a locked screen. |
| **A real tunnel** | Connections cut and resumed by something in the middle, and its error pages. |
| **Safari** | Every test browser is Chromium. Safari on an iPhone and on a Mac is untried. |
| **DES installed beside DWE** | Whether the two get in each other's way: two D buttons, two sets of prompts. The copy from DES needs both installed. |

## By part

**Getting around and the [[D button]]**

- Dragging the D with a finger, and the slim tab on a real phone's edge.
- The button check ([[Getting around]]) on a real phone.

**[[Worlds screen]], [[Campaign cards]]**

- Swiping the row of spheres and the row of cards with a real finger.
- How smooth the moving sphere is on a real phone. It was measured on a test page slowed down fourfold.

**[[Workshop]]**

- The picture tiles with a real library of hundreds of characters and their real portraits, on a real phone. They were measured with 428 made-up characters on a test page slowed down fourfold.
- The find box with a phone's on-screen keyboard.
- The Where choice with your real worlds and campaigns. Your characters were copied over by hand and may have no campaign versions yet, so every campaign may say nobody is in it until versions are made or brought over with [[Copy from DES]].

**[[Chapter view]] and [[Doom Scroll]]**

- The iPhone keyboard: whether the message box stays above it and the chat stays in place.
- A real model's stream, at its real pace, with its real habits about the [[Speaker marks]].
- The model's own HTML in Doom Scroll with the HTML a real model writes, and with SillyTavern's "forbid outside media" setting on. It was tried in a real SillyTavern 1.19.1 with a stand-in model. See [[Doom Scroll]].
- The three ways of marking who is speaking with a real model: how reliably it writes the one tag that Both asks for, whether it keeps to the colours it is told, and whether the one-line reminder near the end of the chat helps.

**[[When a reply fails]]**

- A real failure from your own model's service: a real rate limit, a real bad key, a real overload. The reasons were tried inside a real SillyTavern with a pretend model that fails on request.
- Your tunnel's own error page, and the phone's connection really dropping while a reply is written.
- A reply lost by the server part on a real setup.
- Text completion, KoboldAI and NovelAI, whose errors are worded differently, and group chats.
- The note and its buttons on a real phone.

**[[How chats open]] and [[Ordinary chats in Doom Scroll]]**

- Your own chats coming up in Doom Scroll: long ones, ones written with DES, ones with pictures.
- Doom Scroll under SillyTavern's top bar with your own SillyTavern theme, your own chat width, and SillyTavern's panels pinned or moved about.
- SillyTavern's drawers opened over Doom Scroll with a finger, on a real phone.
- The last chat opening by itself on your own setup, on a phone and through the tunnel, with SillyTavern's Auto-load Last Chat off and with it on.
- A group chat with more than one member.
- DES installed beside DWE: its own floating button is no longer hidden while Doom Scroll is up.

**[[Phone gestures]]**

- Any of it under a real finger. The tests send touches through a desk browser set to a phone's size.
- An iPhone, where a swipe in from the screen's edge is the browser's own back and forward, and Android, where it is the system's Back. A swipe that starts a little way in should be ours; where exactly the phone lets go is not known.
- The triple tap's feel: whether three taps are easy to do on purpose and hard to do by accident while reading.
- The last tap's late click on a real phone, which is what the menu's two guards are for.
- The whole-screen Cast View with your real characters' pictures and a real model's tracker lines, some of them long.
- DES installed beside DWE, with its own triple tap.

**[[Cast View]] and the [[Scene tracker]]**

- A real model writing the scene block: whether it keeps to the lines, how often it leaves the block out, and what it costs in words on every reply.
- The row of faces on a real phone, with a real finger, and the row stepping aside for the real keyboard.
- DES installed beside DWE in a chapter: two trackers asking the narrator for two blocks.
- A chapter made from a DES chat, whose replies carry DES's own tracker blocks and none of DWE's.

**[[Items]]**

- Whether a real model writes the items tag at the end of a reply, in the form asked for, and only when something changed hands.
- Swiping, regenerating and editing replies in your own SillyTavern, with the packs following.
- The Items panel on a real phone, with its on-screen keyboard.

**[[Quests]]**

- Whether a real model writes the quest note when a reply opens or settles a quest, and leaves it out otherwise.
- A real model's reply to **Cut to it**: whether it sums up the time between and stops at the quest's first scene.
- The drawer on a real phone, with the on-screen keyboard up in its forms.
**[[Prompt viewer]] and [[Space limits]]**

- The viewer after a real reply from your own model: whether its numbers match what SillyTavern's own prompt viewer says.
- The shares with your real context size, your real lorebooks and a long chapter.
- A text-completion, Kobold or NovelAI connection. The tests use a chat-completion stand-in, and token counts are asked for differently there.
- The viewer and the Settings rows on a real phone.

**[[Personality tab]]**

- Whether a real model keeps a character in voice with five quotes placed four messages from the end. Those numbers are first guesses.

**[[Campaign versions]]**

- Making, switching and removing a version with a finger on a real phone.
- A real chapter played with a campaign's version, with a real model.
- Bringing DES's campaign versions over from a real DES library. It is not known whether the characters already copied had versions in DES.

**[[Dice]]**

- Whether a real model calls for rolls when it should, writes the tag as asked, and plays a result out without softening it.
- A real model's stream being stopped at a roll and carried on, at its real pace.
- A reply carried on in your own SillyTavern, with your own Regex scripts, since the fix that keeps its marks. See [[Carrying a reply on]].
- The picker on a real phone, with the keyboard up.
- A reply with a roll in it that is picked up after the phone locked. See [[Reply pickup]].

**[[Canon memory]], the [[Memory panel]] and the [[Memory tab]]**

- A real model answering a memory update. The tests use a stand-in that always answers in the form asked for. Whether yours does, every time, is the first thing to find out, and what it costs in time and tokens the second.
- Whether what it writes down is right, and whether every 10 messages reading the last 20 suits how you play.
- A long real chapter: whether the history stays in order, and whether the Canon lorebook grows too big to send.
- An update that is running when the phone locks. It goes through the same kept replies as any reply, and that was only tried in the tests.
- The panel and the tab with a phone's on-screen keyboard.

**[[Reading aloud]] and [[Voices]]**

- **A real voice service.** No real ElevenLabs, Google or OpenRouter account has been asked. Each was stood in for on the test computer, answering the way its documentation says it does: in tests, in a test browser, and inside a real SillyTavern 1.19.1. A real key, a real voice and a real bill are untried.
- **Your own ElevenLabs voices in the picker,** and how a long list of them reads on a phone.
- **A voice you made with Google in DES, played here:** handing DES's Google key to SillyTavern with the button, and Google knowing the voice with it. Which of Google's two ways of asking it accepts today is only known from its documentation.
- **OpenRouter reading one of Google's voices,** and what it charges for a line.
- **Sound on a real phone:** a reply read by itself after you sent a message and put the phone down, sound carrying on with the screen locked, the lock screen's stop button, a headset's button, and Safari, which has its own rules about sound.
- **Through the tunnel:** a long line's sound arriving whole, and what the tunnel does while a voice service takes its time.
- **Reading while a reply is still being written, with a real model's pace,** and how it sounds when the model writes slower than the voice reads.
- **The server part's voice route on your SillyTavern,** after running the setup again: with accounts, a password or a request proxy switched on.
- **SillyTavern's own TTS extension switched on beside it,** which the warning in Settings is for.

**[[Replies when the phone locks]]**

- A real phone locking its screen in the middle of a reply, on iOS Safari and on Android Chrome.
- A real tunnel between the phone and SillyTavern.
- SillyTavern set up with SSL, with basic sign-in, with user accounts, or with a whitelist.
- Text-completion, Kobold and NovelAI connections. The tests use a chat-completion stand-in.
- Keeping the [[Screen awake]] in a real phone browser.

**[[Server plugin setup]]**

- The `.bat` file on a real Windows computer.
- SillyTavern in Docker, or with its data folder moved.
- Installing the plugin with SillyTavern's own plugin installer.

**[[Lorebooks tab]], [[Lorebook library]] and [[Moving the old lorebook copies]]**

- Your own SillyTavern's lorebooks in the folders: how the list reads with every book you have, on a desk and on a phone.
- Editing one of your real books here while SillyTavern's own World Info editor has it open. A test does this inside a real SillyTavern with a made-up book, and both sides kept step; your real books have more in them.
- The one-time move on a real library: the books already attached in DWE on your computer. It has only met made-up libraries, in tests, in a test browser and inside a real SillyTavern 1.19.1.
- A book with entries tied to SillyTavern characters, groups, timing or chance, handed to a real reply.
- Renaming and deleting one of your real books from the tab. A test does both inside a real SillyTavern with made-up books, and a book that was switched on in SillyTavern's own list stayed on under its new name.

**[[Image generation]]**

- A real ComfyUI. A pretend one stood in on the test computer: it answered, took the workflow and handed back a picture. What a real one does with the filled-in workflow, with real LoRA files, and how long a first picture takes, is untried.
- Your own workflow and your own LoRAs.
- Any real service behind SillyTavern's Image Generation extension. In the tests that extension was pointed at the pretend ComfyUI.
- ComfyUI reached from a phone through the tunnel, where the phone asks SillyTavern and SillyTavern asks ComfyUI.
- Stop, and a picture given up for taking too long, against a real ComfyUI.
- **Write it for me** with a real model: whether it keeps to one line of things that can be seen.
- DES's real image settings and LoRAs coming over with Copy from DES.
- **Copy DES's image settings** on your own DES. A made-up DES stood in, kept under the folder name yours is reported to use, with a workflow that names its own model, text encoder and VAE and writes style words round the prompt, as yours is reported to. Whether your real workflow draws the same picture here as in DES, at your ComfyUI's address, is untried.

**[[Scene pictures]]**

- A real model describing a scene: whether it keeps to one moment, to what can be seen, and away from names.
- A real ComfyUI drawing that description, with your workflow, your style words and several characters' LoRAs in one picture.
- How long the two steps take together on your machine, and whether a picture every 5 replies keeps up with how fast you play.
- A scene picture on a real phone, and through the tunnel.
- A picture drawn while the dice carry a reply on, or while a memory update is due, with a real model.
- DES's real scene picture choices coming over with Copy from DES.

**[[Missing portraits]]**

- A real model writing an empty Appearance box, and a real ComfyUI drawing it with your workflow and a character's own LoRAs. A pretend ComfyUI and a pretend model stood in, inside a real SillyTavern 1.19.1.
- How long a scene full of characters with no picture takes to fill on your machine, one at a time, beside scene pictures and memory updates.
- Missing portraits on a real phone, and through the tunnel.
- Your own library, where many characters may have no picture yet.

**[[Copy from DES]], [[Make this chat a chapter]]**

- A copy run from the screen against a real DES: real worlds, stories and long chats, and a large library. It has only met a made-up DES, in a test browser and in a real SillyTavern started for the tests. A copy was made by hand once, outside the screen, with DWE's own import code.
- The copy on top of the chapters that were copied by hand, which it should recognise by their titles.
- Making a real, long chat a chapter.

**[[Scene Zero intros]]**

- Starting a story from the campaign's form in your own SillyTavern, on a phone and through the tunnel: the intro arriving as the first message, and the on-screen keyboard's Go key in the name box.
- A real, long intro pasted from a character card, with its own marks and placeholders.
- **Write one for me** with a real model: whether it leaves the player's name open as asked, marks who speaks, keeps to a few paragraphs and stays out of the player character's head. Only a stand-in model has answered it so far.
- **Copy from a SillyTavern character** on your own cards: long greetings, cards with many alternate greetings, and cards made by other tools.
- A world of yours from before this change: its saved openings turning up in each campaign's intros.
- **All of them, as swipes** on a phone: swiping through the intros with the arrows, and your own campaign's intros (such as The Eld's) as the versions of the first message.

**[[Export and import a world]]**

- Saving the file on a real phone, and in Safari, where a download behaves differently from a desk browser.
- A large world: many chapters, long chats, hundreds of pictures. How long the file takes to make, and how big it is.
- Bringing a file in through the tunnel, and into a second SillyTavern on another computer.
- A real world of yours going out and coming back whole.

**[[Theme and accent]]**

- The look inside your own SillyTavern with your theme and your other extensions' styles reaching in.

**[[Back button]]**

- Back on a real Android phone, and through your tunnel: closing what is open, going up a screen at a time, and the second Back at the top leaving.
- An iPhone's swipe back from the edge, which goes through the same steps.

**[[Settings]]**

- The list of sections and each section's page on a real phone: whether the eight rows fit your screen, and whether the line at the top that leads back to the list is easy to reach with a thumb.
- The list beside a long section on your own desk screen, inside your own SillyTavern.

**[[Author's Note presets]]**

- The note written from the panel, then a reply in Dazia's own SillyTavern, to see SillyTavern send it.
- The panel on a real phone.

## What to do when something fails

Say what you did, what you saw and on which device. A picture helps. The fault goes on [[Known gaps]] until it is fixed, and this page loses the line either way.

## Related

- [[Tests]]
- [[Known gaps]]
