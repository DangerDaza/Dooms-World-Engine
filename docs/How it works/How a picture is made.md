---
tags:
  - dwe/how-it-works
status: on main
since: PR 46
changed: PR 51
updated: 2026-12-22
---
# How a picture is made

What goes on underneath when DWE makes a picture: who is asked, what they are sent, and where the picture ends up. What you see and press is on [[Image generation]].

## What it does

A request for a picture is always the same small thing: the words to draw from, the words to keep out, a width and a height, and a list of LoRAs. Whatever asks for a picture (a character's page, a missing portrait in a chapter, or a scene picture) makes one of these and hands it to one place, which asks whichever source is chosen and answers with the picture.

**For a portrait** the words are the style words from the Image generation page and then the character's Appearance, joined into one line. Line breaks become commas, and the double braces SillyTavern reads as a macro are taken out, so nothing a person or a model wrote is read as anything but words on the way. The LoRAs are the character's own first, then the ones every portrait gets; a LoRA named in both is used once, as the character has it.

**For a scene picture** there is a step before that, because a story is not something an image generator can draw from. The model is asked, outside the chat, to describe the one moment the story is at as a single still picture. It is sent:

- how each character in the scene looks, from their Appearance in the Workshop, the players first, and what the scene tracker says each has on and is doing right now (never their thoughts, which can't be seen);
- the scene's own facts: the time, the weather, the place;
- the latest messages as plain lines, with every hidden tag taken out;
- and whatever you wrote under "Asked of every description".

It is told to say only what can be seen, to leave out anyone who is only spoken of, to write one paragraph of 60 to 140 words, and never to write a name. Its answer, made one line, goes behind the scene's style words exactly as an Appearance goes behind a portrait's. The LoRAs are those of everyone in the scene, the players' first, then the ones every scene picture gets. From there a scene picture is asked for like any other.

**The two sources:**

| | SillyTavern's Image Generation | ComfyUI |
| --- | --- | --- |
| Who is asked | SillyTavern's own Image Generation extension, in the page. | ComfyUI, through SillyTavern's server. |
| What decides the model, the sampler and the steps | That extension's own settings. | The Image generation page and the workflow. |
| The size | DWE's Shape. | DWE's Shape, where the workflow asks for a width and a height. |
| LoRAs | Not used. | A loader for each is put into the workflow. |
| Stop | That extension's own stop. | The request is dropped, and SillyTavern then tells ComfyUI to stop drawing. |
| Given up after | Whatever that extension does. | The seconds set on the page. |

**With SillyTavern's Image Generation,** DWE asks the way that extension's own picture command asks, with its quiet setting, so nothing is posted to any chat. The extension saves the picture in SillyTavern's own folders and answers where. DWE fetches it from there, and then has SillyTavern remove that copy: the picture was made for DWE, and one you do not keep should leave nothing behind.

**With ComfyUI,** five things happen:

1. The chosen workflow is read from SillyTavern's own store of ComfyUI workflows.
2. The words in it between percent signs are filled in for this picture: the prompt, the words to keep out, a new seed, the width and height, the steps, the CFG, the sampler and the scheduler; and the model, CLIP and VAE when the page names them. A number stays a number. A word is filled wherever it stands: alone, or inside a longer line, as in a workflow that writes its own style words round the prompt ("Anime illustration, %prompt%"). That is how DES fills its workflows, so a workflow made for DES draws the same here. A word between percent signs that DWE does not fill, such as ComfyUI's own date words in a file name, is left exactly as it is.
3. A workflow that asks for something that could not be filled is not sent. You are told which word it was, and what to do. A workflow with no place for the prompt at all is not sent either: it would draw the same picture whatever was asked.
4. A loader is added for each LoRA, one after the other, straight after the node that loads the model, and everything that took the model from that node takes it from the last loader. A LoRA the workflow already had stays where it was. A LoRA's file name gets ".safetensors" on the end unless it has an ending of its own.
5. SillyTavern's server sends the workflow to ComfyUI, waits for it to finish and answers with the picture.

**Test** does the first three steps and asks ComfyUI whether it is there, without making anything.

**What a workflow needs** is read from the workflow itself. Its loading nodes are looked through for the model, the text encoder and the VAE they name, and the words it asks for are listed. From those the page says one of three things about the model: the workflow names its own, so it takes nothing from the Model, CLIP and VAE boxes and they can be empty; it asks for one and the box holds it; or it asks for one and the box is empty, so no picture can be made yet. The same line is under the three boxes, in Test's answer, and in the list the "Copy DES's image settings" button shows. Before this, a workflow that asked for a model was only found out when a picture was asked for, and the page stopped with the bare word.

**"Copy DES's image settings"** reads what DES keeps for pictures and lays it over the choices here, the same way [[Copy from DES]] does with its settings box: a value DES has replaces the one here, and a box DES leaves empty changes nothing. What DES calls a portrait's "preamble" is the style words here; its sizes become shapes. DES is found by what its settings hold and not by the name of its folder, because it has been installed under more than one name. One thing is read from somewhere else. DES leaves its Model, CLIP and VAE boxes empty when its workflow loads those files itself, so the button reads the names out of the workflow's loading nodes and puts each in the box of the same kind here, where that box is empty. DES's own workflow never reads those boxes; they are there for a workflow that asks for a model. The button then gives DES's LoRAs to the characters already brought from DES who have none here, and hands the saved library back to the app, so the Workshop never holds an older copy. Last it runs Test.

**The picture** comes back to the page and is held there, in memory, with an address only this page can use. A test picture is only ever shown. A portrait becomes the character's when **Use this picture** is pressed: it is then shrunk and saved exactly as a picture file you picked would be, under a new file name, and the picture it replaces is removed once no version of the character uses it. See [[Character library]].

**A scene picture is kept on its reply.** It is made smaller when it is larger than 1,536 pixels on its longer side, saved in SillyTavern's user files as `dwe-scene-<the chapter's id>-<a number>.webp`, and a small tag naming that file, with the picture's width and height, is written at the end of the reply it was drawn after. [[Doom Scroll]] draws the picture where the tag stands, and keeps room for it before the file has arrived, so the chat does not jump. The tag is one of the hidden notes a reply can carry, like a roll or an items note. See [[Parts inside a chapter]].

Three things follow from keeping it there and nowhere else:

- **It goes where the reply goes:** into a finished chapter, a copy of the chat, another device.
- **When the next one is due is read from the chat:** the replies since the last one that carries a picture, in the version shown or any other version of it. There is no counter to go stale.
- **It must be kept away from the narrator.** Just before SillyTavern builds a prompt, every picture's tag is taken out of the copies of the messages it builds from. The chat itself is not touched.

Before a picture lands, the run looks again: the reply must still be there, still be the version that was shown, and the chapter must still be the one open. If not, the picture's file is removed and nothing is written. If the reply is being written on at that moment (carried on after a roll, say), the picture waits until it is finished.

**A missing portrait** is a portrait like any other, asked for without a button. Once the switch is on, a few seconds after a reply in a chapter the run looks at who [[Cast View]] has in the scene, keeps those the Workshop knows who have no picture as the campaign being played has them, and draws them one at a time through the same gate. A character whose Appearance box is empty has it written first, by the same request as Write it for me (with what the scene tracker says they are wearing as a note), and what is written is drawn from and then put in their empty box. The picture is shrunk and saved exactly as Use this picture saves one, and put straight on the character: their version for the campaign being played when they have one, their Base when not. Just before it is put on, the library is read again, and a picture or an Appearance set meanwhile wins. Last, the saved library is handed back to the app once no reply is being written, so Cast View, Doom Scroll and the Workshop show it and a later save can't take it away. See [[Missing portraits]].

**Write it for me** asks the model outside the chat, the way a memory update is asked, so nothing is added to any chat and the server part keeps the request going. It is sent the character's name, pronouns and description, and whatever is in the Appearance box already, and is asked for one line that a picture can be drawn from.

## Why it's there

DES reached ComfyUI the same way, through SillyTavern's server, and that is the reason it works from a phone and through a tunnel: the phone only ever talks to SillyTavern, and SillyTavern, on the home computer, talks to ComfyUI beside it. A page cannot reach a ComfyUI on another computer by itself; a browser does not allow it.

Using the workflows SillyTavern already keeps means a workflow made for SillyTavern's own extension works here unchanged, and one pasted here works there.

The LoRAs are put in by DWE, and not written into the workflow by hand, because they change with the character. One workflow serves everyone, and each character brings their own face. Dazia, building this in DES: "We need to do something about character consistancy".

One request shape for every kind of picture is what "leave room for" the later kinds means in practice. Scene pictures were the first to use it: they make the same small request and have their own part on the one page. A generator for mood pictures will do the same.

A scene picture is described by the model first because of what DES found: a story's last messages are full of names, speech and things that happened earlier, and an image generator handed those draws none of it well. A description of one moment, in looks and not names, is what it can draw.

## How it works

- `src/imageGen.js` holds the choices and builds the request. It knows nothing of SillyTavern or the page.
- `src/comfyGraph.js` reads a workflow, fills it, says what it names for itself and puts the LoRAs in. It is plain too, so every step is tested without a ComfyUI.
- `src/imagesFromDes.js` turns what DES keeps into the lines the button shows, each against what is set here. Plain as well. The reading of DES's settings is `prefsFromDes` in `src/imageGen.js`, shared with [[Copy from DES]], so the button and a whole copy can never bring different things.
- `src/imageSources.js` does the asking. It is handed SillyTavern's own way of fetching and a small object for SillyTavern's extension, so it runs in tests against a stand-in.
- `src/imageActions.js` holds the one picture being made and the one waiting to be used, and decides what each button does. Scene pictures ask through the same gate, so a portrait and a scene are never drawn at once.
- `src/scenePics.js` works out when a scene picture is due, who is in it and what the model is asked. `src/scenePicMarks.js` is the tag and the file's name. Both are plain.
- `src/scenePicsRun.js` is the run: it waits a moment after a reply, asks for the description, asks for the picture, keeps the file and writes the tag. It is handed everything it uses, so every step is tested without a browser.
- `src/autoPortraits.js` says who in the scene is owed a picture. Plain. `src/autoPortraitsRun.js` is the run of a missing portrait: it waits its turn, writes an empty Appearance, asks for the picture, keeps it and puts it on the character. It is handed everything it uses too.
- `src/imagePage.js` is the only one of them that touches the page, and it only ever swaps a named part.
- SillyTavern's routes and its workflow files are used as they are, as a format. None of SillyTavern's code is here. See [[SillyTavern bridge]].

## Rules to keep

- **One way to ask.** Anything that wants a picture makes a request and hands it to `src/imageSources.js`. Nothing else talks to ComfyUI or to SillyTavern's extension.
- **One picture at a time.** A second ask while one is being made is refused with a line that says so.
- **No key.** Nothing here reads, holds or sends a key. A service's key is SillyTavern's, added on SillyTavern's server.
- **Nothing is sent with a blank in it.** A workflow word that could not be filled stops the picture with a reason. A blank model name would only fail inside ComfyUI with an error nobody can read.
- **Only DWE's own words are filled.** A word between percent signs inside a longer line is filled only when it is one of the words DWE fills. Anything else there is the workflow's own and is not touched.
- **What comes from DES comes one way.** The button and Copy from DES share one reader. Neither brings a key or switches anything on.
- **A name read out of a workflow never replaces one typed here.** It fills an empty box, or it is left out.
- **A person's words stay words.** A prompt is made one line and its macro braces taken out before it goes anywhere.
- **A workflow is never written over.** SillyTavern's own route would do it without asking, so a name it already has is refused first.
- **A scene picture's tag never reaches a prompt,** and nothing about a picture is kept anywhere but the tag and the file.
- **A reply's own words are never changed** by a picture: the tag is added at the end, swapped in place or taken out.
- **A new kind of picture** is a word in the list of kinds and a part on the page, with its own shape, style words and LoRAs. Not a second set of settings.
- **In tests no picture is ever asked of a real service.** ComfyUI is a stand-in on the same computer, and SillyTavern's extension is pointed at it.

## Known gaps

- **A LoRA is put on the model only,** not on the text reader as well. Most LoRAs work that way; a few are meant for both.
- **Where the model comes from is found by following the sampler back.** A workflow with no sampler, or one whose model comes from somewhere a loader cannot follow, gets no LoRAs. The note under the picture says so.
- **Stop reaches ComfyUI only when SillyTavern notices the request was dropped.** SillyTavern then tells ComfyUI to stop drawing. Through a tunnel that may come late, and ComfyUI may finish a picture nobody is waiting for.
- **With SillyTavern's Image Generation, that extension's own prompt prefix and its own style still apply,** on top of DWE's style words.
- **A picture from a service other than ComfyUI is not kept going.** A ComfyUI picture is, by the [[Server plugin]], once it is set up (22 Dec 2026, after Dazia's phone showed Cloudflare's 524 page in place of a picture). Anything else asked through SillyTavern's Image Generation can still be cut off by a tunnel after 100 seconds, or by a locked screen; DWE then says so in a sentence, never with the tunnel's own page.
- **A scene picture's description is not kept.** Once the picture is drawn, what the model wrote for it is gone.
- **A reply carried on after it got its picture** is sent to the narrator with the picture's tag in it, that once. See [[Carrying a reply on]] and [[Scene pictures]].

## Where it lives

`src/imageGen.js`, `src/comfyGraph.js`, `src/imageSources.js`, `src/imagesFromDes.js`, `src/imageWriter.js`, `src/imageActions.js`, `src/imagePage.js`, `src/imageScreens.js`, `image-gen.css`, and `images` in `src/sillytavern.js`. A tunnel's page put into words: `src/pictureAnswers.js`; a ComfyUI picture kept going: `src/keptReplies.js` and the [[Server plugin]]. For scene pictures: `src/scenePics.js`, `src/scenePicMarks.js`, `src/scenePicsRun.js`, `src/scenePicScreens.js`, `src/scenePicsTool.js`. For missing portraits: `src/autoPortraits.js`, `src/autoPortraitsRun.js`, `src/autoPortraitScreens.js`, `src/autoPortraitsTool.js`.

## Related

- [[Image generation]]
- [[Scene pictures]]
- [[Missing portraits]]
- [[SillyTavern bridge]]
- [[Character library]]
- [[Campaign versions]]
- [[Tests]]
