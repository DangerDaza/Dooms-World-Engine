---
tags:
  - dwe/screen
status: on main
since: PR 48
updated: 2026-12-14
---
# Scene pictures

A picture of the story as it stands, drawn in the middle of play and shown in [[Doom Scroll]] under the reply it was drawn after. One can be asked for on any reply, and when the switch is on one is also drawn by itself after every so many replies.

![[scene-picture-desktop.webp]]

## What it does

### In a chapter

- **Picture this scene.** Press ⋯ under any reply. After Edit and Delete there is **Picture this scene**. It draws the story as it stood at that reply, so an older reply gets a picture of its own moment, not of the newest one.
- **A line over the message box says what is happening.** First "The model is describing the scene…", then "Drawing the scene" with a count of the seconds. **Stop** gives it up at either point. You can keep reading and writing meanwhile.

![[scene-picture-drawing-desktop.webp]]

- **The picture lands under its reply,** as wide as the chat allows and never taller than three quarters of the screen. Tap it to open it by itself in a new tab.
- **Draw picture again** and **Remove picture** take the place of Picture this scene on a reply that has one. Draw again keeps the old picture until the new one is ready, then swaps them. Remove asks first, and takes the picture's file away too.

![[scene-picture-remove-desktop.webp]]

- **By itself, when the switch is on.** A few seconds after a reply is finished, if enough replies have gone by since the last picture, one is drawn without being asked. Only while the chapter is on the screen, and never for a reply you stopped.
- **When a picture can't be made,** the line says why in plain words, with a button to the settings when that is where the fix is. By itself, another is tried after the next reply. After two failures in a row it stops trying by itself until a picture asked for by hand works, or the chapter is opened again.
- **A finished chapter keeps its pictures** and shows them as you read it. Nothing can be drawn or removed there.
- **A picture whose file is gone** shows one line saying so, in place of a broken picture.

On a phone:

![[scene-picture-phone.webp]]

### In Settings

**Scene pictures** is a part of the [[Image generation]] section, under Portraits.

![[scene-picture-settings-desktop.webp]]

- **Draw scene pictures by themselves.** Off to start with. Off, a picture is only drawn when you ask.
- **A picture every this many replies.** 5 to start with, from 1 to 50.
- **Messages the description is written from.** 12 to start with, from 2 to 40.
- **Shape.** Wide to start with.
- **Style words, put in front of every scene picture,** and **Kept out of every scene picture.**
- **Asked of every description.** Optional. Your own instruction to the model that describes the scene, such as "write it as short tags with commas between".
- **Use the LoRAs of the characters in the scene.** On to start with. Each character's own LoRAs go into a picture they are in, the players' first. Several faces in one picture can blend into each other, so this can be switched off.
- **LoRAs for every scene picture.** A style you want on every one.

Where the picture comes from (SillyTavern's Image Generation or your own ComfyUI) is the one choice at the top of that section, the same for every kind of picture.

## Why it's there

> [!quote] Approved by Dazia, 14 Dec 2026
> "Yes to Workshop first with scene pictures next"

Scene pictures were the second part of the image generation plan, after portraits in the Workshop. What they are comes from how Dazia described them while building them in DES:

> [!quote] Dazia, in DES
> "every 5 turns or so an AI comes in and reads the last 10-15 messages and makes a picture of it, with my current pipeline and my LoRAs"

So: every five replies, a dozen messages read, the same picture pipeline as portraits, and the characters' LoRAs in the picture.

## How it works

The short version. The longer one is on [[How a picture is made]].

- **Two steps.** The model is first asked, outside the chat, to describe the one moment the story is at, from the latest messages, how each character in the scene looks (their Appearance in the [[Workshop]]) and what the [[Scene tracker]] says of the time, the place and what each is wearing. It is told never to write a name, because an image generator knows nobody by name. That description is then drawn like any picture, with the style words in front.
- **Who is in the picture** is whoever [[Cast View]] has as in the scene at that reply, and the players.
- **The picture is kept on its reply.** A small hidden tag at the end of the reply names the picture's file, and Doom Scroll draws the picture where the tag stands. The file is in SillyTavern's user files, beside the portraits. See [[Saved files]].
- **The narrator never sees a picture.** The tag is taken out of every message before a prompt is built, like the older scene blocks are.
- **When the next one is due is counted from the chat itself:** the replies since the last one that carries a picture. Nothing is counted anywhere else, so a deleted reply, a chapter copied or opened on another device all come out right.
- **One picture at a time,** shared with portraits. A picture due by itself while another is being made is simply skipped.
- **It waits its turn.** A description is not asked for while a [[Canon memory|memory pass]] is running, and a picture that is ready while its reply is being written on waits until the reply is finished.
- **It checks before it lands.** If the reply was deleted, swiped to another version, or the chapter was left while the picture was drawn, the picture is dropped and its file removed.

## Rules to keep

- **Off until switched on.** Every picture costs time on the player's machine or money on their account. By itself, nothing is drawn unless the switch in Settings is on.
- **Nothing of a picture reaches the narrator.**
- **The chat is the only record.** A picture is its tag in the reply and its file. There is no list of pictures and no counter kept anywhere else.
- **A reply's own words are never changed.** The tag is added at the end, swapped in place, or taken out, and nothing else moves.
- **Removing always asks first,** and only ever removes a file that belongs to this chapter.
- **Same sources, same section.** Scene pictures use the source chosen for every picture, and their choices are a part of the Image generation section, not a section of their own.
- **Nothing sent to the model carries the player's own name placeholder.** The request for a description goes through the same cleaning as an intro written by the model.
- **Written fresh.** DES's scene pictures were read for what they did. None of its code is here.

## Waiting on Dazia

A question was put to Dazia on 14 Dec 2026 and is not answered yet: **where a scene picture shows** once it is drawn. In the chat under its reply (built), in Cast View's scene panel, or both.

Choices Claude made that Dazia has not confirmed:

- **Off until switched on.** In DES it was also a switch.
- **Every 5 replies, 12 messages read, wide shape.** From Dazia's own description of it in DES.
- **Counted in replies,** not in the player's messages.
- **The characters' LoRAs go in, players first,** with a switch to leave them out.
- **Picture this scene on any reply,** drawn as the story stood then, behind the reply's ⋯.
- **Draw picture again and Remove picture,** and that removing deletes the file.
- **A tap opens the picture by itself** in a new tab.
- **Another version of a pictured reply** (a swipe) is not drawn again by itself.
- **By itself only while the chapter is on the screen.** A reply finished on SillyTavern's own screen, or while the phone was locked, gets none.
- **After two failures in a row it stops trying by itself** until one asked for by hand works.
- **A picture is kept as a WebP file, 1,536 pixels at most on its longer side.**
- **[[Copy from DES]] brings DES's scene picture choices but not its switch,** so nothing starts drawing by itself after a copy.

## Known gaps

- **Not tried with a real ComfyUI, a real model or real LoRAs.** See [[Not tried for real yet]].
- **A world's file does not carry scene pictures.** A chapter brought in from a file shows "This picture's file is no longer in SillyTavern's files" where each stood. See [[Export and import a world]].
- **A reply that is deleted or asked for again leaves its picture's file behind** in SillyTavern's user files. Only Remove picture and Draw picture again take a file away.
- **The description the model wrote is not kept or shown.** There is no way to see or edit it before it is drawn.
- **A reply carried on with Continue after it got its picture** keeps the picture in the middle, where the reply ended when it was drawn. For that one request the narrator is sent the picture's hidden tag, because a reply being carried on is sent exactly as it was written. See [[Carrying a reply on]].
- **No picture by itself when the reply was written with the chapter off the screen.**
- **Closing the tab while a picture is drawn loses it,** as with portraits.
- **Only a count of the seconds,** no progress bar.
- **Not in an ordinary chat.** Scene pictures are a part of a chapter. See [[Ordinary chats in Doom Scroll]].

## Where it lives

`src/scenePicMarks.js` (the picture's tag and its file's name), `src/scenePics.js` (when one is due, who is in it, what the model is asked), `src/scenePicsRun.js` (the run: describe, draw, keep, land), `src/scenePicScreens.js` (the buttons and the line over the message box), `src/scenePicsTool.js` (the chapter tool that puts them on the page), `src/imageGen.js` and `src/imageScreens.js` (the choices and their part of Settings), `src/imageActions.js` (the one-at-a-time gate shared with portraits), `image-gen.css`, `index.js` (the line that keeps pictures out of prompts).

## Related

- [[Image generation]]
- [[How a picture is made]]
- [[Doom Scroll]]
- [[Chapter view]]
- [[Parts inside a chapter]]
- [[Scene tracker]]
- [[Cast View]]
- [[Coming next]]
