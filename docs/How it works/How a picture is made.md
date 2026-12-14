---
tags:
  - dwe/how-it-works
status: on main
since: PR 46
updated: 2026-12-14
---
# How a picture is made

What goes on underneath when DWE makes a picture: who is asked, what they are sent, and where the picture ends up. What you see and press is on [[Image generation]].

## What it does

A request for a picture is always the same small thing: the words to draw from, the words to keep out, a width and a height, and a list of LoRAs. Whatever asks for a picture (a character's page today, scene pictures later) makes one of these and hands it to one place, which asks whichever source is chosen and answers with the picture.

**For a portrait** the words are the style words from the Image generation page and then the character's Appearance, joined into one line. Line breaks become commas, and the double braces SillyTavern reads as a macro are taken out, so nothing a person or a model wrote is read as anything but words on the way. The LoRAs are the character's own first, then the ones every portrait gets; a LoRA named in both is used once, as the character has it.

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
2. The words in it between percent signs are filled in for this picture: the prompt, the words to keep out, a new seed, the width and height, the steps, the CFG, the sampler and the scheduler; and the model, CLIP and VAE when the page names them. A number stays a number.
3. A workflow that asks for something that could not be filled is not sent. You are told which word it was, and what to do.
4. A loader is added for each LoRA, one after the other, straight after the node that loads the model, and everything that took the model from that node takes it from the last loader. A LoRA the workflow already had stays where it was. A LoRA's file name gets ".safetensors" on the end unless it has an ending of its own.
5. SillyTavern's server sends the workflow to ComfyUI, waits for it to finish and answers with the picture.

**Test** does the first three steps and asks ComfyUI whether it is there, without making anything.

**The picture** comes back to the page and is held there, in memory, with an address only this page can use. A test picture is only ever shown. A portrait becomes the character's when **Use this picture** is pressed: it is then shrunk and saved exactly as a picture file you picked would be, under a new file name, and the picture it replaces is removed once no version of the character uses it. See [[Character library]].

**Write it for me** asks the model outside the chat, the way a memory update is asked, so nothing is added to any chat and the server part keeps the request going. It is sent the character's name, pronouns and description, and whatever is in the Appearance box already, and is asked for one line that a picture can be drawn from.

## Why it's there

DES reached ComfyUI the same way, through SillyTavern's server, and that is the reason it works from a phone and through a tunnel: the phone only ever talks to SillyTavern, and SillyTavern, on the home computer, talks to ComfyUI beside it. A page cannot reach a ComfyUI on another computer by itself; a browser does not allow it.

Using the workflows SillyTavern already keeps means a workflow made for SillyTavern's own extension works here unchanged, and one pasted here works there.

The LoRAs are put in by DWE, and not written into the workflow by hand, because they change with the character. One workflow serves everyone, and each character brings their own face. Dazia, building this in DES: "We need to do something about character consistancy".

One request shape for every kind of picture is what "leave room for" the later kinds means in practice: scene pictures and a generator for mood pictures will each make the same small request, and get their own part on the one page.

## How it works

- `src/imageGen.js` holds the choices and builds the request. It knows nothing of SillyTavern or the page.
- `src/comfyGraph.js` reads a workflow, fills it and puts the LoRAs in. It is plain too, so every step is tested without a ComfyUI.
- `src/imageSources.js` does the asking. It is handed SillyTavern's own way of fetching and a small object for SillyTavern's extension, so it runs in tests against a stand-in.
- `src/imageActions.js` holds the one picture being made and the one waiting to be used, and decides what each button does.
- `src/imagePage.js` is the only one of them that touches the page, and it only ever swaps a named part.
- SillyTavern's routes and its workflow files are used as they are, as a format. None of SillyTavern's code is here. See [[SillyTavern bridge]].

## Rules to keep

- **One way to ask.** Anything that wants a picture makes a request and hands it to `src/imageSources.js`. Nothing else talks to ComfyUI or to SillyTavern's extension.
- **One picture at a time.** A second ask while one is being made is refused with a line that says so.
- **No key.** Nothing here reads, holds or sends a key. A service's key is SillyTavern's, added on SillyTavern's server.
- **Nothing is sent with a blank in it.** A workflow word that could not be filled stops the picture with a reason. A blank model name would only fail inside ComfyUI with an error nobody can read.
- **A person's words stay words.** A prompt is made one line and its macro braces taken out before it goes anywhere.
- **A workflow is never written over.** SillyTavern's own route would do it without asking, so a name it already has is refused first.
- **A new kind of picture** is a word in the list of kinds and a part on the page, with its own shape, style words and LoRAs. Not a second set of settings.
- **In tests no picture is ever asked of a real service.** ComfyUI is a stand-in on the same computer, and SillyTavern's extension is pointed at it.

## Known gaps

- **A LoRA is put on the model only,** not on the text reader as well. Most LoRAs work that way; a few are meant for both.
- **Where the model comes from is found by following the sampler back.** A workflow with no sampler, or one whose model comes from somewhere a loader cannot follow, gets no LoRAs. The note under the picture says so.
- **Stop reaches ComfyUI only when SillyTavern notices the request was dropped.** SillyTavern then tells ComfyUI to stop drawing. Through a tunnel that may come late, and ComfyUI may finish a picture nobody is waiting for.
- **With SillyTavern's Image Generation, that extension's own prompt prefix and its own style still apply,** on top of DWE's style words.
- **A picture is not kept going by the server part.** See [[Server plugin]].

## Where it lives

`src/imageGen.js`, `src/comfyGraph.js`, `src/imageSources.js`, `src/imageWriter.js`, `src/imageActions.js`, `src/imagePage.js`, `src/imageScreens.js`, `image-gen.css`, and `images` in `src/sillytavern.js`.

## Related

- [[Image generation]]
- [[SillyTavern bridge]]
- [[Character library]]
- [[Campaign versions]]
- [[Tests]]
