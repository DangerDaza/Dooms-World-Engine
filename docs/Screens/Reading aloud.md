---
tags:
  - dwe/screen
status: on main
since: PR 41
updated: 2026-12-13
---
# Reading aloud

Doom Scroll can read the story to you. Each character speaks in the voice picked for them in the Workshop, and a Narrator voice reads everything else. The voices come from ElevenLabs, from Google, or through OpenRouter, on your own account with them.

![[reading-aloud-cast-chat-desktop.webp]]

## What it does

Reading aloud is **off until you switch it on** in [[Settings]], under **Reading aloud**. Until then nothing on any screen changes.

**In a chapter, once it is on:**

- **A speaker on every message.** Press it and that message is read: each spoken line in its speaker's voice, the narration in the Narrator's. Press it again to stop. On older messages it sits with the message's other buttons, the same way they show.
- **A speaker at the top of the chapter.** It says whether new replies are read by themselves, and a press switches that off or on. While something is being read it turns into a **Stop** button.
- **The line being read is lit,** with a thin ring in the accent colour, so you can follow along.
- **New replies are read by themselves,** when that is on. A reply is read once it is finished. A reply you stopped by hand is not read. A reply that is carried on (Continue, or a roll in the middle) is read from where the reading had got to, not from the top. Sending your next message ends whatever was still being read.
- **Or while it is still being written.** A switch in Settings, off to start with. The reading then begins a few seconds into a reply and follows it line by line.
- **Your own messages** can be read too, in your character's voice. Off to start with.
- **A finished chapter can be read aloud as well,** with the speaker on each message. It is the one thing you can press in a finished chapter.

On a phone the sound carries on with the screen locked for as long as the browser allows, and the lock screen shows what is being read and a way to stop it.

![[reading-aloud-cast-chat-phone.webp]]

**Whose voice reads a line.** A character from the Workshop who has a voice that can be played is read in it, whenever a line is theirs, wherever they are. Everyone else, and all narration, is read by the Narrator's voice. If the Narrator has no voice either, those lines are left out, and a short notice says so once.

**What is never read:** a dice roll's box, an items or quests note, the hidden scene block, anything in a code box, and a note that was never sent to the AI.

### In Settings

![[reading-aloud-settings-desktop.webp]]

The **Reading aloud** section has one line at the top that says where things stand, a **Switch on / Switch off** button, and **Check again**. Switched on, it shows these parts:

- **ElevenLabs.** A box for your ElevenLabs API key and **Save key**. Once a key is saved it says how many voices your account has, and offers the ElevenLabs model to use.
- **Google's voices.** A box for a Google AI Studio key. With one, Google's thirty standard voices can be used, and you pick the Google model. Below that it says whether **the voices you designed or cloned with Google in DES** can be played, and, when DES kept a Google key of its own, a button: **Use the Google key DES kept**.
- **OpenRouter.** A box for an OpenRouter key. OpenRouter reads Google's standard voices too, paid for from your OpenRouter credit, with no Google key. With both connected, a button says which is asked first.
- **The Narrator.** Which voice reads the narration, a note on how the Narrator speaks, and **Hear it**.
- **Reading new replies by itself.** On or off; whether it starts while a reply is still being written; whether your own messages are read; and the most lines read by themselves before it stops and asks (100, 300, 600, 1000, or no limit; 300 to start with).
- **Speed.** Slower and Faster, from three quarters of normal speed to one and a half times.

A key box is always empty. A key you type is handed to SillyTavern and never shown again.

If SillyTavern's own TTS extension is also set to read new messages by itself, the section warns that every reply would be read twice, and says where to switch SillyTavern's off.

### In the Workshop

![[reading-aloud-voice-tab-desktop.webp]]

A character's **Voice** tab lists every voice that can be picked: the voices of your ElevenLabs account, the voices you made with Google in DES, and Google's thirty standard voices. **How they speak** is a short note (pace, accent, mood) that Google's voices are told with every line; an ElevenLabs voice already has its own way of speaking, so the note is not sent to it. **Hear it** tries the voice before you save: an ElevenLabs voice plays its own sample, which costs nothing, and a Google voice says one short line.

If the chosen voice cannot be played here yet, the tab says why and what to do: no key, the wrong key, or the server part not set up.

The voice is part of a character's [[Campaign versions|version for a campaign]], so the same character can sound different in another campaign.

### Which voice needs what

| Voice | Needs |
| --- | --- |
| An ElevenLabs voice | Your ElevenLabs key. |
| One of Google's thirty standard voices | A Google AI Studio key, **or** an OpenRouter key with the server part set up. |
| A voice you designed or cloned with Google in DES | The same Google key it was made with, **and** the server part set up. |

The server part is the same one that keeps replies going when the phone locks. If you set it up before this arrived, run its setup file once more and restart SillyTavern, so it learns the new job. See [[Server plugin setup]].

## Why it's there

> [!quote] Dazia, 13 Dec 2026
> "We need to add in the voice functionality from Des and I also want to be able to use 11 labs"

DES read the story aloud with Google's voices and with OpenRouter. DWE had kept each character's voice since the Workshop was built, with nothing to read it. This is that part, written fresh, with ElevenLabs added.

Asked four things before it was built, Dazia answered: "1 yes all 3 / 2 sure, but custom Google voices need to come over / 3 yes? / 4 optional". So:

1. **All three services from the first day:** ElevenLabs, Google and OpenRouter.
2. **Making a voice inside DWE can wait,** but the voices already designed or cloned with Google in DES must play here.
3. **A character is read in their own voice whenever they speak.** DES did so only while the character was on its present characters panel. This was a tentative yes ("yes?"), so it is also on [[Waiting on Dazia]].
4. **Reading while a reply is still being written is optional:** a switch, off to start with.

## How it works

The short version. The longer one is on [[Voices]].

- **A message is read the way Doom Scroll draws it:** the same lines in the same order, so the voice always matches the name over the line.
- **The page never holds a key.** A key lives in SillyTavern's own store of API keys, on the computer SillyTavern runs on. The page asks SillyTavern's server for the sound, and the server adds the key on the way out. So it works the same through a tunnel, and a key is never in DWE's settings, in a world's file or in an export.
- **ElevenLabs and Google's standard voices** are asked through routes SillyTavern already has. **OpenRouter and the voices made in DES** are asked through DWE's [[Server plugin|server part]], because SillyTavern has no route that can.
- **One request at a time.** While one line plays, the next one's sound is fetched, so there is no gap. A sound already fetched is kept while the page is open, so hearing a line again costs nothing.
- **A cap on what is read by itself.** Every line read is a request your voice service counts. After 300 lines read by themselves since the page was loaded, reading by itself stops and Settings asks whether to carry on. The speaker on a message always works.
- **[[Copy from DES]] brings the rest:** each character's voice, the list of voices you made with Google in DES, and how you had reading set there.

## Rules to keep

- **A key is never kept by DWE.** Not in the settings, not in a world's file, not in an export, not in the page's memory after it is handed over. A key box is always drawn empty.
- **Off until switched on.** Reading aloud spends the player's money, so nothing is read until they ask.
- **Nothing is asked for twice in a loop.** A line that fails is left out and the reading goes on; two failures in a row, or a problem that cannot mend itself, end the reading with a plain notice.
- **No listener of its own on the chat.** Like every chapter tool it hears whole changes, and a reply being written is looked at by the clock, never on each word.
- **Only what Doom Scroll shows as words is read.** Another part's note in a message is never said.
- **Written fresh.** DES's voice files are not Dazia's alone, so nothing was copied from them.

## Waiting on Dazia

Choices Claude made that Dazia has not confirmed:

- **A character's own voice whenever they speak,** not only while they are in the Cast View. Dazia's answer was "yes?".
- **Off until switched on in Settings,** and once on, new replies are read by themselves.
- **The speaker at the top of a chapter** is the switch for reading new replies, and the Stop button while something is read. On a phone it is a sixth round button there, and the chapter's name beside it is cut shorter.
- **A reply you stopped by hand is not read,** and sending a message ends the reading.
- **The limit of 300 lines** read by themselves before it stops and asks, counted from when the page was loaded. Reading by hand is never counted.
- **OpenRouter and the voices made in DES go through the server part,** so they need its setup. ElevenLabs and Google's standard voices need nothing but a key.
- **"Use the Google key DES kept" makes that key SillyTavern's Google key in use,** for Google's models in chat as well. Keys SillyTavern already had stay in its key manager.
- **Keys are taken away in SillyTavern's own key manager,** not from DWE.
- **Chapters only.** An ordinary SillyTavern chat shown in Doom Scroll is not read by DWE.

## Known gaps

- **Not tried with a real key.** ElevenLabs, Google and OpenRouter were each stood in for on the test computer; no real voice service has been asked. See [[Not tried for real yet]].
- **No voice can be designed or cloned inside DWE.** The ones made in DES play here. See [[Coming next]].
- **An ElevenLabs voice takes no note on how to speak.**
- **A voice made in DES plays only with the Google key it was made with.** With another key Google does not know it, and the notice says so.
- **When ElevenLabs refuses a line, SillyTavern does not say why.** The notice lists what to check; the reason is in SillyTavern's console.
- **The lists of ElevenLabs and Google models and of Google's standard voices are written into the code.** A model chosen earlier stays in the list even if it is no longer offered.
- **At most 80 lines of one message are read.**
- **On a phone narrower than about 380 points,** the newest message's buttons take two rows while reading aloud is on.
- **A world's file does not carry the list of voices made in DES.** A character's own voice does travel with the character.

## Where it lives

`src/voicePlay.js` (the choices, what is read and when), `src/voiceLines.js` (a message as lines and the voice for each), `src/voicePlayer.js` (asking for the sounds and playing them in order), `src/voiceServices.js` (the services and the keys), `src/voiceSound.js` (the sound on the page), `src/voiceWav.js` (plain sound made playable), `src/voiceScreens.js` (the Settings section, the Voice tab and the buttons), `src/voiceTool.js` (the chapter view's tool), `voice.css`, `src/voices.js` (a character's voice), `server-plugin/dooms-world-engine.mjs` (the voice route).

## Related

- [[Voices]]
- [[Settings]]
- [[Workshop]]
- [[Doom Scroll]]
- [[Server plugin]]
- [[Copy from DES]]
- [[What you bring and what DWE does]]
