---
tags:
  - dwe/how-it-works
status: on main
since: step 2 (the Workshop)
changed: PR 0000
updated: 2026-12-13
---
# Voices

Which voice reads a character's lines, where a voice comes from, and how a line of the story becomes sound. What you see of it is on [[Reading aloud]].

## What it does

**A character keeps one voice,** picked on their Voice tab in the [[Workshop]], and a short note on how they speak (pace, accent, mood). The voice is part of a character's [[Campaign versions|version for a campaign]], so it can differ from one campaign to the next.

A voice is one of three kinds:

| Kind | What it is | Who can read it |
| --- | --- | --- |
| **ElevenLabs** | A voice of your own ElevenLabs account, kept by its id and its name. | ElevenLabs. |
| **Standard** | One of the thirty prebuilt voices of Google's Gemini text-to-speech, each shown with the trait Google gives it (Kore: Firm, Puck: Upbeat, and so on). | Google, or OpenRouter. Both carry the same thirty. |
| **Made with Google** | A voice designed or cloned with Google in DES, kept by its id and the label it was given. | Google only, and only with the key it was made with. |

**The Narrator's voice** is kept with the settings, not with a character. It reads all narration, and the lines of anyone who has no voice that can be played.

**A line becomes sound like this:**

1. The message is split into lines exactly as Cast Chat draws it: each spoken line with its speaker, the rest as narration.
2. Each line gets a voice: its speaker's own when they have one that can be played here, otherwise the Narrator's. With neither, the line is left out and counted.
3. Neighbouring lines in the same voice are joined, up to 600 letters, and a longer one is cut between sentences. So the first sound comes quickly and a service that counts requests is asked less often.
4. The player asks the service for each piece and plays them in order, fetching the next while one plays.

## Why it's there

Dazia asked for the voice to come across from DES's Workshop (11 Dec 2026), so characters brought over kept their voices from the start. On 13 Dec 2026 Dazia asked for the reading itself, and for ElevenLabs: "We need to add in the voice functionality from Des and I also want to be able to use 11 labs". See [[Reading aloud]] for the rest of what was asked and answered.

## How it works

**Keys never reach the page.** Each service's key is kept by SillyTavern, in its own store of API keys on the SillyTavern computer, in the same slot SillyTavern itself uses for that service. The page can only ask whether a slot is filled. A key typed in Settings is handed to SillyTavern to keep and is forgotten by the page at once. Nothing of a key is ever in DWE's settings, in a world's file or in an export.

**Two ways to a service,** both through SillyTavern's own server, so everything works the same through a tunnel:

| Service | Asked through | Why |
| --- | --- | --- |
| ElevenLabs | SillyTavern's own speech route. | SillyTavern already has one. |
| Google's standard voices | SillyTavern's own Google speech route. | The same. |
| OpenRouter | DWE's [[Server plugin|server part]]. | SillyTavern has no speech route for OpenRouter. |
| A voice made with Google | DWE's server part. | SillyTavern's Google route only knows the standard voices by name. |

The server part reads the key from SillyTavern's store on the server and adds it to the request there. It talks to two fixed addresses only, Google's and OpenRouter's, and never sends a key anywhere else.

**Which service reads a standard voice.** Google first, and OpenRouter when SillyTavern has no Google key; or the other way round, when "Ask OpenRouter first" is chosen in Settings.

**Which model.** ElevenLabs and Google each have a model picked in Settings. A voice made with Google needs one of the Gemini 3.8 speech models; when another is picked, the lighter 3.8 model is used for those voices by itself.

**The note on how someone speaks** is sent with every line to Google and OpenRouter. ElevenLabs takes none: its voices carry their own way of speaking.

**Reading a new reply by itself.** The reading is armed when a real reply is asked for while the chapter is on the screen, and starts a third of a second after SillyTavern says the reply has ended. That short wait is how a reply that is carried on at once (after a roll) is read as one. What is remembered of the newest reply is which of its lines were read, so a Continue reads only what it added. Opening a chat, an edit, or a look at an older version reads nothing.

**Reading while a reply is written** is the same thing done early. Every 900 thousandths of a second, by the clock and never on each word, the lines that are finished are read: every line but the last, which may still grow. What is left is read when the reply ends.

**The player** keeps one request out at a time. While a piece plays, the next one's sound is fetched. The last 120 sounds are kept while the page is open, so hearing a line again asks nobody. A piece that fails is left out and the reading goes on; two failures in a row, or a problem that cannot mend itself (no key, a key turned down, the browser refusing to play), end the reading and a notice says why in plain words.

**The sound** is one audio element of DWE's own; SillyTavern's is never touched. A phone only lets a page play sound that a tap asked for, but an element that has played once after a tap may go on by itself. So a moment of silence is played on it whenever you tap something of the voices' or send a message, and a reply that arrives later can be read without another tap.

**The cap.** Lines read by themselves are counted from when the page was loaded. At the limit set in Settings (300 to start with) reading by itself stops and asks. Reading by hand is never counted and never refused.

**The voices made in DES** are listed by [[Copy from DES]] (`made` in the voice settings: each one's id and label, never a key), so every character's Voice tab and the Narrator's picker offer them. They belong to the Google project of the key DES used. DES kept that key in its own settings; the button "Use the Google key DES kept" hands it to SillyTavern's store, where it becomes the Google key in use.

## Rules to keep

- **A key is never kept, logged or shown by DWE.** The page passes a typed key on and forgets it. The server part takes a key out of any error text before it answers.
- **The server part asks only Google and OpenRouter,** at addresses written into it. Nothing the page sends can change where a key goes.
- **Every answer of the server part carries its mark,** and the page believes only those. An error page from a tunnel is never read as the server part's word.
- **A failure further out is answered as 424, not 502,** because a tunnel may replace a 502 with a page of its own.
- **A request that is given up on is dropped quietly.** Passing an error or a stop signal into it made Node raise an error nobody was listening for, which would have stopped SillyTavern. A test keeps it so.
- **A reply being written is looked at by the clock.** Only the chapter view and the dice hear each word arrive.
- **A voice is looked up in the chapter's own library,** which is the library as the chapter's campaign sees it, so a campaign's version speaks with that version's voice.
- **Written fresh.** DES's voice code was read for what it did and not copied.

## Known gaps

- Nothing here has met a real ElevenLabs, Google or OpenRouter account. See [[Not tried for real yet]].
- The lists of standard voices and of models are written into the code. If a service changes them, the lists have to be updated by hand.
- Google is asked the way DES asked it, which Google now calls its legacy way, and the newer way is tried when the first is refused as unknown. Which one Google keeps is theirs to say.
- A voice cannot be designed or cloned here. See [[Coming next]].
- The list of voices made in DES is kept with the settings, so it does not travel in a world's file.

## Where it lives

`src/voices.js` (the standard voices and a character's voice), `src/voiceLines.js` (lines, the voice for each, the pieces asked for), `src/voicePlayer.js` (the player), `src/voiceServices.js` (the services, the keys, what went wrong in words), `src/voicePlay.js` (the choices, reading by itself, the cap), `src/voiceSound.js` and `src/voiceWav.js` (the sound), `src/voiceScreens.js`, `src/voiceTool.js`, `voice.css`, and the voice route in `server-plugin/dooms-world-engine.mjs`. Shown by `src/characterScreens.js`, saved by `src/workshop.js`.

Tests: `test/voices.test.mjs`, `test/voicePlugin.test.mjs`, `test/voices.browser.test.mjs`, and in a real SillyTavern `test/voices.realSillyTavern.test.mjs` and `test/sillytavern.test.mjs`.

## Related

- [[Reading aloud]]
- [[Workshop]]
- [[Character library]]
- [[Server plugin]]
- [[Copy from DES]]
