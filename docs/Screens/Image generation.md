---
tags:
  - dwe/screen
status: partly built
since: PR 46
changed: PR 51
updated: 2026-12-22
---
# Image generation

DWE can make pictures: a character's portrait, made on their page in the Workshop or [[Missing portraits|drawn by itself]] for a character in a chapter who has none, and [[Scene pictures|pictures of the scene]] in a chapter. Where every picture comes from, and how it is made, is set in one section of [[Settings]], and every place a picture is changed leads to that section.

![[image-generation-desktop.webp]]

## What it does

### The Image generation section

One of the eight sections of [[Settings]]. Its row in the list says in a few words where pictures come from now, or what is missing. It is reached from that row, and from the line under a character's picture in the [[Workshop]]. It has five parts.

**Where pictures come from.** One line says how things stand, and there are two choices:

- **SillyTavern's Image Generation.** Whatever service SillyTavern's own Image Generation extension is set to. It is the simplest to set up, and nothing more is needed here. It takes no LoRAs from DWE.
- **ComfyUI, with my own workflow.** Your own ComfyUI, asked through SillyTavern with a workflow you choose. This is the one that puts a character's LoRAs into every picture of them.

**Test** checks that the chosen one answers, without making a picture, and says what it found in plain words. With ComfyUI it also says where the workflow gets its model from: a model the workflow names for itself, or the Model box.

**Copy DES's image settings.** A button under Test, shown only when DES has been used in this SillyTavern. It is described just below.

**ComfyUI** (shown when ComfyUI is chosen):

- **ComfyUI's address,** as the SillyTavern computer sees it. It starts as ComfyUI's own usual address on that computer.
- **Workflow.** A list of the workflows SillyTavern already keeps for its own Image Generation extension. One made for SillyTavern works here unchanged.
- **Paste a workflow.** For a workflow that is not in SillyTavern yet: in ComfyUI, choose Workflow, then Export (API), and paste the file's text here with a name. It is kept with SillyTavern's own workflows. A name SillyTavern already has is refused, so nothing of yours is written over.
- **Steps, CFG, Sampler, Scheduler,** and three optional boxes, **Model, CLIP and VAE,** which are only for a workflow that asks for them.
- **A line under those three boxes says what the chosen workflow needs.** A workflow that names its own model, text encoder and VAE is said to, with the files' names: it takes nothing from the three boxes, so they can be empty. A workflow that asks for one of them is said to as well, and whether the box it is filled from holds anything. The line is read from the workflow itself, the moment one is chosen.
- **Give a picture up after this many seconds.** 180 to start with.

With SillyTavern's Image Generation chosen, that part says instead where those things are set: in SillyTavern, under Extensions, then Image Generation.

![[image-generation-sillytavern-desktop.webp]]

### Copy DES's image settings

For someone who already set pictures up in DES and does not want to type it all again. The button reads what DES keeps for pictures and shows it first, line by line, against what is set here:

- **Where pictures come from:** SillyTavern's Image Generation or ComfyUI.
- **How ComfyUI draws:** its address, the workflow, the steps, the CFG, the sampler, the scheduler, the seconds before a picture is given up, and the Model, CLIP and VAE.
- **Portraits:** the shape, the style words, the kept-out words and the LoRAs for every portrait.
- **Scene pictures:** how often, how many messages are read, the shape, the style words, the kept-out words, and what is asked of every description.

A line that differs from what is set here is marked, and says what is here now. A box DES leaves empty is not listed, and stays as it is here.

**The model names.** DES leaves its own Model, CLIP and VAE boxes empty when its workflow loads those files itself, so the names are written inside the workflow and nowhere in DES's settings. The button reads them out of the workflow. Each is listed with the words "named in DES's workflow", and goes into the box of the same kind here, so a workflow that asks for a model finds one. That is only done for a box that is empty here: a name you typed here is never replaced by one read out of a workflow. A name DES does keep in its own boxes is brought like any other choice.

Under the list it says what DES's workflow needs: whether SillyTavern keeps a workflow of that name, and which model, text encoder and VAE the workflow names for itself. It also says how many characters already here have no LoRAs where DES keeps some, and what is not brought.

![[image-generation-des-desktop.webp]]

**Use these here** puts DES's choices in the boxes, gives those characters DES's LoRAs, and runs Test at once, so the page says straight away whether a picture can be made. **Leave mine as they are** closes the list and changes nothing.

![[image-generation-des-brought-desktop.webp]]

Three things are never brought by the button: whether DES drew scene pictures by itself, whether and when DES drew portraits by itself (both switches stay as you set them here), and DES's choices for pictures of places (not built here yet). No key is brought either: DES keeps none for pictures.

Because DES used one workflow for every picture, and the workflow's name is one of the things brought, portraits and scene pictures are both drawn with DES's workflow afterwards, as they were in DES.

**Portraits.** How a character's picture is made:

- **Shape:** square, tall or wide.
- **Style words, put in front of every portrait.** Such as "portrait, head and shoulders, oil painting, soft light".
- **Kept out of every portrait.** Such as "text, watermark, extra fingers".
- **LoRAs for every portrait.** One to a line: the LoRA's name, a colon, and how strongly. A style you want on every picture goes here. A character's own LoRAs are set on their page.
- **Draw missing portraits by themselves.** Off to start with. On, after each reply in a chapter, a Workshop character in the scene with no picture gets one, players too. All of it is on [[Missing portraits]].
- **Draw a test picture** draws a made-up traveller with these choices, so you can see how portraits come out before you make one of a real character. The test picture is only shown. It is not kept anywhere.

![[image-generation-test-picture-desktop.webp]]

**Scene pictures.** Whether a picture of the story is drawn by itself every so many replies, how many messages the model reads to describe the scene, and the shape, style words and LoRAs of every scene picture. All of it is on [[Scene pictures]].

**Still to come** says what is not built yet: portraits drawn again when a character's look changes, and a generator for a character's whole set of mood pictures. Each gets its choices in this section when it is.

Every box is saved as soon as you leave it. There is no Save button.

### In the Workshop

On a character's Identity tab:

- **Generate picture,** beside the button that picks a picture file. It draws the character from what their **Appearance** box says, as the box stands at that moment, saved or not.
- While it is drawn, a line counts the seconds and **Stop** gives it up. The rest of the page can be used meanwhile.
- **The new picture is shown first.** Under it: **Use this picture**, **Try again** and **Discard**. The picture the character already has stays until you press Use this picture.
- **Write it for me,** under the Appearance box. The model writes how the character looks, from their description, as a line a picture can be drawn from. What is in the box already is kept to. What it writes is saved straight away, to the version on the screen (Base or a campaign's), so it is still there after leaving the page; nothing else typed on the sheet is saved with it. **Put back what I had** undoes it, and saves that too. Dazia asked for this on 22 Dec 2026, when a written Appearance was gone after leaving the page.
- **LoRAs for pictures of them.** A box on the character's sheet, saved with it. A LoRA is a small file on the ComfyUI computer that holds a face or a style, and it is what keeps a character looking the same from one picture to the next.
- **A line that says where pictures come from,** with a button to the Image generation section. When nothing is set up yet, the line says what is missing and the button says **Set up image generation**.

![[image-generation-workshop-desktop.webp]]

On a phone:

![[image-generation-workshop-phone.webp]]

A character's LoRAs and their picture are part of their [[Campaign versions|version for a campaign]], so the same character can look different in another campaign and be drawn differently there.

The **Expressions** tab has one new line: mood pictures are added by hand for now, a generator for the whole set is planned, and a button leads to the Image generation section.

One picture is made at a time, whoever asked for it: a portrait and a scene picture are never drawn at once.

### What you need

| Pictures from | Needs |
| --- | --- |
| SillyTavern's Image Generation | That extension switched on in SillyTavern and set up with a service that works there. Any key is typed there. |
| ComfyUI | A ComfyUI the SillyTavern computer can reach, and a workflow saved from ComfyUI with Export (API). For LoRAs, the LoRA files in ComfyUI's loras folder. |

## Why it's there

> [!quote] Dazia, 14 Dec 2026
> "Start image gen"

The ask, as it reached the build: bring DES's image generation into DWE, give it a page of its own in Settings, and lead there from every place a picture is changed. It was first built as a page of its own. The same day Dazia asked for Settings to be redone in sections with Image generation as one, so it is a section now, and every button still leads to it.

Asked four things before it was built (which part first, whether LoRAs come back, whether mood pictures are generated, and whether other services are wanted), Dazia answered "1 and 2" and then approved this summary with "Send it":

> [!quote] Approved by Dazia, 14 Dec 2026
> "Go ahead with the World Engine image generation plan. Yes to Workshop first with scene pictures next, and yes to bringing back LoRAs for this character in the Workshop. No mood picture generation for now, and no image sources beyond SillyTavern's Image Generation and ComfyUI. An expression generator (a character's full set of expressions) is planned for later, so leave room for it."

So: the Workshop first, the same two sources DES had and no others, and LoRAs back for each character. That last one reverses the choice of 10 Dec 2026, when LoRAs were left out of the Workshop.

The button that copies DES's image settings is a later ask:

> [!quote] Dazia, 15 Dec 2026
> "make a button for the image gen in settings to pull over DES's image gen settings"

> [!quote] Dazia, 15 Dec 2026
> "including all the model info and set ups"

[[Copy from DES]] already brought these settings, but only as one tick box among everything else it copies, on another screen, and ticked only the first time. The button brings just the picture settings, from the place they are set. It came with a report that a portrait here stopped with "%model%: fill in the matching box", while the workflow DES uses names its own model: so the page now says what a workflow needs before a picture is asked for.

LoRAs are there because of what Dazia said while building the same thing in DES: "We need to do something about character consistancy". A LoRA of a character's face is what keeps them the same person in every picture.

## How it works

The short version. The longer one is on [[How a picture is made]].

- **One set of choices** decides where every picture comes from. It is kept with DWE's settings. See [[Settings keys]].
- **DWE keeps no key.** A service that needs one gets it from SillyTavern, on the SillyTavern computer.
- **SillyTavern does the asking.** With its own extension, DWE asks the way SillyTavern's own picture command does, quietly, so nothing is posted to a chat. With ComfyUI, SillyTavern's server passes the request on, so it works the same through a tunnel and from a phone.
- **A portrait's prompt** is the section's style words followed by the character's Appearance. The LoRAs are the character's own first, then the ones for every portrait.
- **A picture that is made is held in the page** until you use it, discard it or make another. Only Use this picture writes a file: the character's portrait, saved the same way as a picture you picked yourself.
- **[[Copy from DES]]** brings DES's image settings and each character's LoRAs. The button in this section brings the same settings the same way, without the rest of a copy.
- **The button only reads DES.** It reads DES's settings where SillyTavern keeps them, whatever folder DES was installed under, and lays them over the choices here: a box DES leaves empty never empties one here.
- **A workflow's words are filled the way DES fills them.** A word between percent signs is filled whether it stands alone or inside a longer line, such as style words written round the prompt. See [[How a picture is made]].

## Rules to keep

- **One place.** Where pictures come from is set here and nowhere else. A place that makes or changes a picture gets a line that leads here, not a second set of choices.
- **Two sources, and no others,** until Dazia says so.
- **A key is never kept by DWE.** Not in the settings, a world's file or an export.
- **Nothing is drawn unasked.** Every picture costs time on the player's own machine or money on their own account, so a picture is only made when a button is pressed. The exceptions are two switches the player turns on themselves, both off to start with: scene pictures drawn every so many replies, and [[Missing portraits|missing portraits]] drawn after a reply.
- **A new picture is shown first.** It replaces nothing until Use this picture is pressed. A missing portrait drawn by itself replaces nothing either, since the character had none, so it is kept at once.
- **Nothing here redraws the screen while you type.** When something arrives by itself (a test's answer, a finished picture) only its own part of the page is put in. And a box being left never replaces a button: the press that left the box would be lost. That happened to the Test button while this was being built.
- **A new kind of picture** (a scene, a mood) gets its choices in this section, as a part like Portraits.
- **The button shows before it brings.** Looking at DES changes nothing. Only "Use these here" does.
- **The button never switches anything on, and never brings a key.** Scene pictures and missing portraits drawn by themselves stay off unless you switched them on here.
- **LoRAs set here are never replaced.** A character gets DES's only where they have none.
- **A name typed in the Model, CLIP or VAE box is never replaced by one read out of a workflow.**
- **Written fresh.** DES's image generation was read for what it does. None of its code is here.

## Waiting on Dazia

Choices Claude made that Dazia has not confirmed:

- **A new picture is shown first, with Use this picture, Try again and Discard.** DES replaced the portrait at once and had Restore Previous.
- **Write it for me** under the Appearance box. DES had the model write a separate Portrait prompt line; here the Appearance box is that line.
- **A character's LoRAs belong to a version,** like their picture, so a campaign's version can have its own.
- **The Shape applies to both sources.** With SillyTavern's Image Generation, DWE asks for its own size and not the one set in that extension.
- **A picture made by SillyTavern's Image Generation is fetched and SillyTavern's own copy removed,** so a portrait you did not keep leaves nothing behind in SillyTavern's folders.
- **ComfyUI's starting numbers:** 25 steps, CFG 7, the euler sampler, the normal scheduler, and 180 seconds before a picture is given up. What DES had comes over with Copy from DES.
- **A pasted workflow is refused when SillyTavern already has one of that name.** SillyTavern itself would write over it without a word.
- **One picture at a time.**
- **The test picture is a made-up traveller,** and is never kept.
- **Image generation is a section of Settings,** the fifth of the eight. Dazia asked for the sections and for Image generation to be one of them; where it stands in the list is Claude's choice. See [[Settings]].

And for the button that copies DES's image settings, which Dazia asked for in a line:

- **It shows what DES keeps first, and brings it on a second press.** Dazia asked for a button. One press that changed fourteen boxes without showing them seemed too much.
- **It sits under Test, in "Where pictures come from",** and is only there when DES has been used in this SillyTavern.
- **It also gives DES's LoRAs to characters already here who have none.** Characters not brought yet still come with [[Copy from DES]].
- **The model, text encoder and VAE that DES's workflow names go into the Model, CLIP and VAE boxes here, where a box is empty.** DES keeps those boxes empty, so this is the only place "all the model info" can be read from. DES's own workflow does not use the boxes; they are for a workflow that asks for a model, such as one made for portraits. A box that holds a name here is left alone.
- **Test runs by itself after the settings are brought.**
- **A workflow with no place for the prompt is refused,** with a line that says so. DES refuses it too.
- **DES's switches are not brought:** scene pictures by themselves, and portraits by themselves.

## Known gaps

- **Not tried with a real ComfyUI or a real image service.** Both were stood in for on the test computer. See [[Not tried for real yet]].
- **Portraits and scene pictures only.** Portraits drawn again when a character's look changes, mood pictures, and pictures of places and maps are not built. See [[Coming next]].
- **LoRAs only go in through ComfyUI.** With SillyTavern's Image Generation they are kept but not used, and the note under the picture says how many were left out.
- **A LoRA goes on the model only.** A workflow whose model cannot be followed back to a loader gets none, and the note says so.
- **Closing the tab while a picture is drawn loses it.** The server part does not keep a picture going the way it keeps a reply going.
- **No progress bar.** Only a count of the seconds.
- **Model, CLIP and VAE are typed,** not picked from what ComfyUI has.
- **The button brings DES's workflow by name.** The workflow itself is SillyTavern's file and is already there when DES and DWE share a SillyTavern. When SillyTavern has no workflow of that name, the list says so before anything is brought.
- **One workflow draws everything.** After the button, portraits use DES's workflow too, as they did in DES. A workflow made for wide scenes may draw a plainer portrait; a workflow for each kind of picture is not built.
- **A model name read out of DES's workflow is only a file's name.** It suits a workflow that loads the same kind of file the same way. A workflow that asks for a model through a different kind of loader will be refused by ComfyUI, with ComfyUI's own words.
- **A workflow that names two text encoders gives the first** to the CLIP box.
- **The button has not been tried on Dazia's own DES and ComfyUI.** See [[Not tried for real yet]].
- **A workflow that asks for something DWE does not fill** is named back to you, and no picture is made.
- **A world's file carries a character's LoRAs,** as part of the character. It does not carry the image settings or a workflow.

## Where it lives

`src/imageGen.js` (the choices, a LoRA, what is asked for one picture, what a workflow needs in words), `src/comfyGraph.js` (a ComfyUI workflow made ready for one picture, and what it names for itself), `src/imagesFromDes.js` (what DES keeps for pictures, line by line against what is here), `src/imageSources.js` (asking either source for a picture), `src/imageWriter.js` (Write it for me), `src/imageScreens.js` (what the section holds, and what the Workshop shows), `src/imageActions.js` (what the buttons and boxes do), `src/imagePage.js` (putting one part of the section in again), `image-gen.css`, `src/sillytavern.js` (the way to SillyTavern's extension), `src/library.js` (a character's LoRAs), `src/workshop.js` (saving the picture and the LoRAs), `src/desImport.js` (DES's LoRAs for characters already here). Scene pictures' own files are listed on [[Scene pictures]], and those of portraits drawn by themselves on [[Missing portraits]].

## Related

- [[How a picture is made]]
- [[Scene pictures]]
- [[Missing portraits]]
- [[Settings]]
- [[Workshop]]
- [[Campaign versions]]
- [[Copy from DES]]
- [[What you bring and what DWE does]]
- [[Coming next]]
