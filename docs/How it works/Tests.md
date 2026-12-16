---
tags:
  - dwe/how-it-works
status: on main
since: PR 1
changed: PR 48
updated: 2026-12-16
---
# Tests

How DWE checks itself. One command: `npm test`.

## What it does

`npm test` runs every test file in the `test` folder, over 600 tests in a little over a minute. There are four kinds:

| Kind | What it checks | Needs |
| --- | --- | --- |
| **Plain** | The pure modules: the model, the libraries, screens as text, speech, prompts, storage against a pretend disk. | Only Node. |
| **In a browser** | The real files in a real browser, over a small stand-in for SillyTavern's page with a working chat. | Playwright. Skipped when it is not installed. |
| **In a real SillyTavern** | Replies that keep going, the chapter view, the D button, chat-to-chapter, the dice (a reply stopped at its roll, rolled and carried on), a world's file out and back in, the space limits and the prompt viewer, a memory update, a whole copy from DES, the lorebooks (SillyTavern's own files read, changed, made, renamed and removed, the one-time move, and what a reply is told), the phone gestures (the two side pages under SillyTavern's bar and drawers, the triple tap, and SillyTavern's own swipe left alone), reading aloud (a key kept by SillyTavern alone, a message and a new reply read, the server part's voice route), image generation (both sources asked for a picture, against a pretend ComfyUI), inside a real SillyTavern started on a spare port with a throwaway data folder and a stand-in for the model. | A SillyTavern folder with its dependencies installed, named in `DWE_SILLYTAVERN` or `DWE_ST_DIR`. Skipped otherwise. |
| **The vault** | That this vault's links work and every file is named in it. See [[Keeping this vault current]]. | Only Node. |

Besides the tests there are two tools that are not tests:

- **The timing script** (`test/support/measure.mjs`) times the chapter view against SillyTavern's own chat screen on a long chat: typing, streaming and scrolling.
- **The [[Picture tool]]** saves a picture of every screen.

## Why it's there

DES had several test commands, and they were skipped. One command that runs everything, fast, gets run. It is run before every push; see [[How the work is done]].

The plain tests are possible only because the working parts of DWE never mention SillyTavern. See [[SillyTavern bridge]]. The real-SillyTavern tests exist because a stand-in can lie: several bugs were caught only there.

## How it works

- The stand-in page is a tiny pretend SillyTavern: its settings, its user files in memory, a chat that works, and a pretend model that answers at a set pace. It also has SillyTavern's lorebooks, kept in memory, with SillyTavern's own ways of listing, reading, saving and removing one, and a small lorebook pass of its own (entries that are always on, or whose keyword is in the last two messages), a token count of a quarter of the letters, and a context size a test can set, so the space limits can be tried without a real SillyTavern.
- The real-SillyTavern tests start an actual SillyTavern, install DWE into it, point it at the stand-in model, and drive it with a browser. They must be used for anything that touches how replies are sent.
- The theme test reads the style sheets and fails on a colour written outside `theme.css`.
- The world-looks test checks that every kind has a drawing.
- The world file's tests run a whole export and import against a home kept in memory (`test/support/worldFileHome.mjs`), and compare everything before and after an import to prove nothing was written over. One more makes a file in one stand-in SillyTavern and brings it into a second. See [[World file]].
- The space limits' real-SillyTavern test (`test/promptView.realSillyTavern.test.mjs`) plays a chapter on a small context and reads the request the stand-in model was sent: what was cut is really not in it, what the viewer calls sent really is, and with the limits off everything goes out whole. See [[Space limits]].
- The items' real-SillyTavern test (`test/items.realSillyTavern.test.mjs`) plays a chapter with a pretend narrator that hands things over, and reads each request it was sent: the list of what is carried is right before every reply, a reply asked for again has given its change back first, a change made by hand is in the next request, a deleted reply takes its items with it, and with items switched off nothing about them is sent. See [[Items]].
- The stand-in page is laid out the way SillyTavern lays its page out: a top bar with a button and a drawer, and the chat area under it. So a test can check that Cast Chat stands under the bar, that a drawer opens over it, and that nothing else of SillyTavern's is hidden.
- How chats open has a real-SillyTavern test of its own (`test/opensIn.realSillyTavern.test.mjs`): Cast Chat under SillyTavern's real top bar, its real drawers opened over it, a side panel pinned beside it, the page loaded again for a chapter, an ordinary chat and a group chat, at desk and phone size, with SillyTavern's Auto-load Last Chat off and on. See [[How chats open]].
- The copy from DES has a made-up DES to copy (`test/support/desHome.mjs`): its settings, narrator cards, chats and lorebooks. One set of tests runs the copy against a home kept in memory and compares everything before and after, to prove DES is untouched and a second run brings nothing twice. One runs it in a browser, at desk and phone size. One puts the made-up DES on a real SillyTavern's own disk (`test/desCopy.realSillyTavern.test.mjs`), runs the copy from the screen, and checks that every DES chat and lorebook is byte for byte as it was. See [[Copy from DES]].
- The Scene Zero intros have a real-SillyTavern test of their own (`test/openings.realSillyTavern.test.mjs`): an intro is added on a campaign, a story is started from the campaign's form, and the test checks that Cast Chat comes up with the intro as the narrator's first message under the player's name, that SillyTavern's own chat and the files on disk say the same, and that the model is sent the intro with the first reply. It then presses **Write one for me** and checks what SillyTavern really sent: SillyTavern puts the person's name in place of `{{user}}` in every request, so the test fails if the name of the character being played turns up there. Last, it makes a character the way SillyTavern does, copies its first message and alternate greetings into the campaign, and checks the character's file is byte for byte as it was. See [[Scene Zero intros]].
- The lorebooks have a real-SillyTavern test of their own (`test/lorebooks.realSillyTavern.test.mjs`), and it reads SillyTavern's own disk, where each book is a file. The books DWE kept before are put there the old way, and the test checks the move: an unchanged copy became a link, a changed one was written beside SillyTavern's book, and no book SillyTavern had changed by a single byte. Then it types in the Lorebooks tab and checks that SillyTavern's file changed in that one place and nowhere else, and that SillyTavern's own editor shows the change. It makes, renames and deletes a book and watches the file appear, change its name and go. Last it plays a chapter and reads what the pretend model was sent: every linked book once, including one that is also switched on in SillyTavern itself, and nothing switched on or off in SillyTavern's own list. The world file's real-SillyTavern test also carries a lorebook out and back: a book SillyTavern still has is left byte for byte as it was, and one it no longer has is made there again. See [[Lorebook library]] and [[Moving the old lorebook copies]].
- Memory's tests give the pretend model a list of answers for memory updates, kept apart from the narrator's replies, so a test that counts replies is never crossed by an update. The one in a real SillyTavern checks the whole round: the update is one request outside the chat, what it found lands on disk, and the next reply is told it. See [[Canon memory]].
- The phone gestures are tested with a real finger as far as a test can have one (`test/support/touch.mjs`): touches sent through the browser itself, not made up inside the page, so the browser's own scrolling, its late clicks and its rules about which way a finger may scroll all take part. That is how one real fault was found: a page waiting off the right edge made a phone's screen twice as wide. A finger in a test rests a moment before it lifts, because for half a second after a fast flick the browser itself sends no click. The test in a real SillyTavern (`test/gestures.realSillyTavern.test.mjs`) switches SillyTavern's own swipe gesture on and checks that a swipe on Cast Chat does not ask for a new version of the last reply. See [[Phone gestures]].
- Reading aloud is tested without a voice service ever being asked. In a browser the page's requests for voices and sound are answered by the test itself. The server part's own tests (`test/voicePlugin.test.mjs`) and the real-SillyTavern ones start it with `test/helpers/voiceHosts.cjs`, which sends anything meant for Google or OpenRouter to a pretend service on the same machine, so the tests can read exactly what a real service would have been sent. The real-SillyTavern test (`test/voices.realSillyTavern.test.mjs`) types a key in Settings and looks for it on SillyTavern's disk: it is in SillyTavern's secrets and in no file of DWE's. It then gives a character a voice, presses the speaker on a message, lets SillyTavern write a new reply and checks it is read once it is finished and no sooner, and switches on reading while a reply is written. `test/sillytavern.test.mjs` asks the server part inside a real SillyTavern for a voice made with Google and for one through OpenRouter. See [[Reading aloud]] and [[Voices]].
- Image generation is tested without a picture ever being asked of a real service. In a browser the test answers SillyTavern's ComfyUI routes itself. The real-SillyTavern test (`test/imageGen.realSillyTavern.test.mjs`) starts a pretend ComfyUI on the same machine, which takes a workflow and hands back a small picture, and checks both sources against it: SillyTavern's own Image Generation extension pointed at it, and DWE's ComfyUI source with a pasted workflow and a character's LoRAs. It reads what the pretend ComfyUI was sent (the prompt, the size, a loader for each LoRA), checks the portrait is saved as the character's only after Use this picture, and that no chat gained a message. The same file keeps a made-up DES in SillyTavern's settings, under the other folder name DES has been installed as, with its workflow among SillyTavern's own: it presses "Copy DES's image settings", checks nothing changed until "Use these here", then that DES's choices are saved, that nothing called a key is among them, that the empty CLIP and VAE boxes got the names DES's workflow names while a Model box typed here was left alone, that Test says the workflow names its own model, and that the pretend ComfyUI was sent the prompt inside the workflow's own style words. See [[Image generation]] and [[How a picture is made]].
- Scene pictures are tested the same way, with no picture asked of a real service and no real model. The plain tests run the whole run against stand-ins with a clock the test moves by hand: a picture due, a reply deleted or swiped while it was drawn, a reply being written on, Stop, two failures in a row. The browser test checks the page at desk and phone size. The real-SillyTavern test (`test/scenePics.realSillyTavern.test.mjs`) starts the pretend ComfyUI, lets a picture be drawn by itself, and reads what only a real SillyTavern can show: the picture's file is in SillyTavern's user files and is served back to the chat, the saved chat carries its tag, and the request SillyTavern really sends the narrator next carries nothing of it. The stand-in page builds its own request, so it cannot show that last one. The stand-in model answers a scene's description apart from replies and memory updates. See [[Scene pictures]].
- Carrying a reply on has a real-SillyTavern test of its own (`test/continueMarks.realSillyTavern.test.mjs`), with a Regex script that removes tags from the prompt switched on, as a player might have. It presses Continue on a reply with thinking saved, lets the dice carry a reply on, with streaming and without, and checks the reply still has its marks on the page and in the saved chat. The stand-in page cannot show this fault: it carries a reply on from the chat itself, where a real SillyTavern starts from its prompt copy. See [[Carrying a reply on]].
- A reply that fails is tested three ways. The plain tests feed the part that works out the reason exactly what a real SillyTavern was seen to throw, answer and show for each kind of failure. In a browser, the stand-in page can be told to make the next reply go wrong (`window.failures`: refused, an error page, cut off, empty, an error part way, its own server not answering), and it then does what SillyTavern does, down to which events it sends and what it leaves in the chat. And `test/replyFails.realSillyTavern.test.mjs` makes a pretend model fail on request inside a real SillyTavern, drops the page's connection in the middle of a reply, and asks again from the note each time, counting that the player's message reaches the model once. That last one is where a newer SillyTavern that words its failures differently would show. See [[When a reply fails]].
- The button test (`test/wayfinding.browser.test.mjs`) presses every breadcrumb part, every tab, the name in the top bar and the D button's Worlds line on 37 screens, at desk and phone size, and checks each lands where it says. Settings counts as nine of them: its list, and each of its eight sections.

## Rules to keep

- Run `npm test` before every push.
- A new section brings its own test file, and may bring its own small stand-in page.
- Keep a browser test file short, and split a long one. The files run three at a time, and one long file running beside the Worlds row's test made that test time out. Memory's browser tests are three files for that reason.
- A new screen gets a line in the button test's list of screens (`SCREENS`).
- A test that changes a setting opens that setting's section first, by pressing its row in Settings' list. It finds a block by the block's own status line, never by words alone: a row in the list repeats words that are inside a section, and a test that looks for "Not set up yet" anywhere on the page finds the row first.
- A new line in the [[D button]]'s menu means updating every test that lists the menu's lines: `test/dButton.test.mjs`, `test/adoptChat.test.mjs`, `test/opensIn.test.mjs`, `test/dButton.browser.test.mjs`, `test/opensIn.browser.test.mjs`, `test/wayfinding.browser.test.mjs` and the two real-SillyTavern tests for the D button and for chat-to-chapter.
- A test leaves Cast Chat for SillyTavern's own screen through the D button's last line (`[data-do="own"]`). Cast Chat has no ✕, and a chat that opens comes up in Cast Chat by itself, so a test that writes on SillyTavern's own screen asks for that screen first.
- A phone-sized check of the chapter view or one of its panels measures from the bottom of SillyTavern's top bar, not from the top of the screen.
- Never check a browser element directly for "nothing there". When that check fails, Node tries to print the whole browser and runs out of memory. Count matching elements instead.
- After changing how the chat looks, run the timing script. It is noisy: compare old and new several times before believing a slowdown.

## What the tests cannot tell you

They prove DWE works in the workshop. They do not prove it works on your own SillyTavern, your phone, or through your tunnel. Those are listed on [[Not tried for real yet]].

There is no automatic run on GitHub. The thread that pushes runs the tests.

## Where it lives

The `test` folder. Shared pieces: `test/support/standIn.mjs`, `test/support/realSt.mjs`, `test/support/mockModel.mjs`, `test/support/measure.mjs`, `test/support/shots.mjs`, `test/support/vaultPictures.mjs`, `test/support/worldFileHome.mjs`, `test/support/memoryPage.mjs`, `test/support/touch.mjs`, and the helpers `test/helpers/standInServer.mjs`, `test/helpers/modelStandIn.mjs`, `test/helpers/cuttableLine.mjs` and `test/helpers/voiceHosts.cjs`. The last stands in for the voice services on this machine, so that no test ever sends a line or a key to a real one.

## Related

- [[Picture tool]]
- [[Ground rules]]
