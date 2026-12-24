---
tags:
  - dwe/big-picture
status: on main
aliases:
  - What a player needs
  - Expectations
  - Requirements
updated: 2026-12-22
---
# What you bring and what DWE does

Written for a player setting Dooms World Engine up in their own SillyTavern.

It has three parts:

1. **What you bring.** The whole list of what DWE expects from you.
2. **What DWE does by itself.** Everything else, so you know what you never have to set up, keep in step or think about.
3. **In between.** The short, honest list of things that should not be your job and that DWE does not cover yet.

> [!info] DWE is in alpha
> This page says what is true on main today. None of it has yet been tried in a player's own SillyTavern. See [[Not tried for real yet]].

## Part one: what you bring

### The short list

| # | What | Do you need it? |
| --- | --- | --- |
| 1 | SillyTavern, version 1.13.2 or newer, on a computer of yours | Yes |
| 2 | A model connected in SillyTavern, with your own preset | Yes |
| 3 | The DWE extension, installed into that SillyTavern | Yes |
| 4 | A browser to play in | Yes |
| 5 | One player character in the Workshop | Yes, to start a chapter |
| 6 | Your world and your story | Yes. A name is enough to begin |
| 7 | Your lorebooks: the lore of your world | Yes. They are yours to write or bring. DWE does not write your world |
| 8 | Pictures, more characters, stats | No. Play works without them, and looks better with them |
| 9 | The server part, for a locking phone and for some voices | Only if you play on a phone, or want the voices that need it |
| 10 | A way to reach SillyTavern from outside your home | Only if you play away from that computer |
| 11 | DES | No. Only to copy characters over from it |
| 12 | An account with a voice service, and its key | No. Only to have the story read aloud |
| 13 | Something that draws pictures: SillyTavern's Image Generation set up, or your own ComfyUI | No. Only to have DWE make a character's picture or a picture of the scene |

That is all of it. If something that is not on this list turns out to be needed, that is a fault in DWE or in this page, not in you.

### 1. SillyTavern

- **Your own install, kept up to date by you.** DWE is an extension. It runs inside SillyTavern's page and cannot run without it. See [[How it sits inside SillyTavern]].
- **Version 1.13.2 or newer.** That is the oldest SillyTavern DWE is written for: an older one cannot take lorebooks from an extension, and the Lorebooks screens say so. DWE is tested against 1.19.1.
- **What SillyTavern itself needs is yours too:** Node.js to run it, and git on the same computer. SillyTavern uses git to download and update every extension, DWE included.
- **With several SillyTavern accounts,** each account has its own worlds, characters, lorebooks and settings in DWE.

### 2. A model, and your preset

- **Connect SillyTavern to a model the way you always do,** under its plug icon. DWE never talks to a model itself and never asks for a key. What the model costs is yours.
- **Your preset stays in force.** DWE adds its own pieces of text beside it. It tells the model that it is a narrator who describes the world and voices every character except the ones you play. A preset that says the opposite will pull against that.
- **A model that follows instructions well.** DWE asks the narrator to mark who is speaking, to end each reply with a short hidden note about the scene, and to write a small tag when an item changes hands, a quest opens or ends, or a roll is called for. A model that ignores these still tells the story, but you lose what they feed:

| If the model leaves out | You lose | And can still |
| --- | --- | --- |
| Who is speaking | Each speaker's picture, name and colours. Everything shows as narration. See [[Speaker marks]]. | Read the story as plain text. |
| The note about the scene | An exact list of who is here, and the time, weather and place. See [[Scene tracker]]. | Let DWE fall back on who was named lately, or bring someone in by hand in the [[Cast View]]. |
| The item tag | Packs that keep themselves up to date. See [[Items]]. | Change a pack by hand. |
| The quest tag | Quests being pointed out to you. See [[Quests]]. | Add and end quests by hand. |
| A call for a roll | Rolls the narrator asks for. See [[Dice]]. | Roll yourself with the die button. |

- **Rolls the way DES asked for them** need **Enable function calling** ticked in your SillyTavern preset, on a chat-completion connection whose model takes tools. Then the narrator calls a dice tool and SillyTavern carries the story on from the result. Without it, the narrator writes a small tag for a roll instead, and the dice carry the reply on. See [[How a roll is kept]].

- **Room in the prompt.** Apart from the narrator's own short rules, what DWE tells the narrator may take up to 55% of the room in a prompt to start with. The rest is always the chat. A model with a small context leaves less of both. Settings changes the shares. See [[Space limits]].
- **How often the model is asked.** Once for each reply. Two things ask once more: each roll the narrator calls (always, when it calls the dice tool; otherwise when dice are set to carry on at once), and **Cut to it** on a quest. [[Canon memory]] adds a request of its own after every 10 messages to start with; Settings changes the pace, or switches it off.

When no model is connected, DWE says so the moment you send, and keeps your message in the box.

### 3. The extension

- **Install it** from SillyTavern: Extensions, then Install extension, with the repository's address.
- **Open it** with the [[D button]] at the edge of the screen, or from SillyTavern's Extensions menu (the magic wand).
- **Update it** from SillyTavern's Manage extensions panel, like any other extension.
- After an update, if you use the server part, [[Settings]] tells you when it needs its setup run again.

### 4. A browser

- **Any current browser,** on a computer or a phone. Every test runs in Chromium, which Chrome, Edge and Brave are built on. Safari on an iPhone or a Mac is untried.
- Almost everything DWE keeps is kept with SillyTavern, so it follows you to every device. A few small things stay in the one browser: where the D button sits, whether the Cast View is folded, the last prompt in the [[Prompt viewer]], and the name a browser is known by when a reply is picked up. See [[Settings keys]].

### 5. A player character

- **Chapters are played by characters from DWE's own [[Workshop]],** not by SillyTavern's personas. Make one on the Characters tab. A name is enough to begin. Pronouns, a description, a picture and a colour make it better.
- **Who plays is picked each time a chapter starts.** See [[Starting a chapter]].
- **One character can serve every world.** If they should be a different person in one campaign, give them a version of their own for it. That is optional. See [[Campaign versions]].

### 6. Your world and your story

DWE holds the structure. What goes in it is yours:

- a world, with a name and a kind, and as much description as you like;
- a campaign in it, and a story in the campaign;
- how a story begins, in your own words. A campaign keeps a list of intros to pick from when you start a story, in place of a character card's first message. You write them, have the model write one from your notes, or copy the first message and alternate greetings of a SillyTavern character you already have. An empty start is fine too: write the first message yourself, or send an empty one and let the narrator begin. See [[Scene Zero intros]].

And the choices are yours: when a chapter is finished, whether a quest the narrator points out is taken, and a chapter's one-line summary if you want one. See [[World, Campaign, Story, Chapter]].

### 7. Your lorebooks

The lore of your world is yours to bring. Your lorebooks are SillyTavern's own (its World Info books): DWE lists them, sorts them by where they are attached, and gets them to the narrator. It keeps no copies and does not write your world for you. The one book DWE writes itself is each story's Canon, the record of what has happened in play.

- **Write them or bring them.** Every World Info book you already have in SillyTavern is on the [[Lorebooks tab]] as it is, with nothing to import; books made in DES's Lore Library are those too. Write a new one there, entry by entry, with the keywords that should call each entry up, or write it in SillyTavern's own World Info editor. It is the same book either way.
- **Attach them.** A book does nothing until it is ticked on a world, a campaign, a story or a character. A world's books are shared by every campaign in it, a campaign's and a story's come on top, and a character's go with them into any chapter they play. See [[Lorebook layers]].
- **Keep them true.** When the story changes your world, your book is yours to change. [[Canon memory]] writes down what happens in play, in a Canon lorebook that DWE makes for each story. That book is history. It does not stand in for the lore you bring.
- **Without one** a chapter still starts and plays. The narrator then knows only what the descriptions of the world, the campaign and the story say, plus what is in the chat.

What DWE does with a book once it is attached is in part two.

### 8. Pictures, more characters, stats

All optional. All yours to supply.

- **Pictures.** DWE draws worlds and campaign symbols itself. A character's portrait and mood pictures are yours to add. Any size will do: DWE makes a large portrait smaller. See [[Workshop]]. A portrait can also be drawn for you, once you have brought something that draws (13).
- **Other characters.** The narrator can voice anyone. The ones you add to the Workshop get a face and colours in [[Doom Scroll]], and a [[Personality tab|personality and quotes]] that keep them in voice.
- **Stats.** If you want the dice to tell characters apart, give them scores on their Stats tab. Without them everyone rolls from the same starting score. See [[Stats]].

### 9. The server part

Only if you play on a phone and want a reply or a ComfyUI picture to carry on while the screen is locked or through a tunnel that gives up after 100 seconds, or want a voice read aloud that needs it (see 12).

- **Once, on the computer SillyTavern runs on:** run one setup file, then close SillyTavern and start it again. [[Settings]], under Phone and controls, names the exact folder and the exact command. See [[Server plugin setup]].
- **Why this one is yours:** SillyTavern, on purpose, only lets someone sitting at that computer add a server part. No page can do it for you, and DWE does not try.
- **Without it** everything else works. A reply is simply lost if the phone locks while it is being written, as it always was in SillyTavern. See [[Replies when the phone locks]]. ElevenLabs voices and Google's standard voices on a Google key are still read aloud; voices through OpenRouter and the voices you made with Google in DES are not.
- **If you set it up before 22 Dec 2026,** run the setup file once more and start SillyTavern again, so it keeps pictures going too. [[Settings]] says when that is needed.
- **If you set it up before reading aloud arrived,** run the setup file once more and start SillyTavern again, so the server part learns its second job. [[Settings]] says when that is needed.

### 10. Reaching SillyTavern from somewhere else

Only if you play away from the computer SillyTavern runs on.

- **A tunnel, a VPN or your home network is yours to set up and to keep safe.** DWE adds no remote access and no sign-in of its own. SillyTavern's own protections (its whitelist, its password, its accounts) are yours to switch on.
- **An https address has one more use.** Browsers let a page keep the screen awake only on an https address, or on the device SillyTavern itself runs on. See [[Screen awake]].

### 11. DES

Not needed. It matters only for [[Copy from DES]], which copies your characters, campaigns, stories with their chats, lorebooks, items and quests over and needs DES and DWE installed in the same SillyTavern. Nothing in DES is changed by it. The two side by side are untried.

### 12. A voice service, for reading aloud

Only if you want the story read to you. DWE has no voices of its own: every line that is read is made by a voice service, on your account with it, and what that costs is yours.

- **One account is enough.** Any of these three:

| Service | What it reads | What it needs from you |
| --- | --- | --- |
| **ElevenLabs** | The voices of your ElevenLabs account | An ElevenLabs API key |
| **Google** (AI Studio) | Google's thirty standard voices, and the voices you designed or cloned with Google in DES | A Google AI Studio key. For the voices made in DES: the same key they were made with, and the server part (9) |
| **OpenRouter** | Google's thirty standard voices, paid for from your OpenRouter credit | An OpenRouter key, and the server part (9) |

- **Type the key once,** in [[Settings]], under **Reading aloud**. DWE hands it to SillyTavern, which keeps it with your other keys. It is never kept in DWE's settings, in a world's file or in anything you export, and it is never shown again. A key you already saved in SillyTavern for the same service is used as it is, with nothing to type.
- **Pick the voices.** One for the Narrator in Settings, and one for each character you want to sound like themselves, on their Voice tab in the [[Workshop]]. A character with no voice is read by the Narrator's.
- **Sound in the browser.** A phone's browser lets a page play sound only once you have pressed something on it. Sending a message counts, so this rarely shows; a reply that arrives on a page you have not touched yet waits for you to press its speaker.
- **Without it** nothing is read aloud, and nothing else changes. Reading aloud is off until you switch it on.

See [[Reading aloud]].

### 13. Something that draws pictures, for image generation

Only if you want DWE to make a character's picture, or pictures of the scene as you play. DWE draws nothing itself: every picture is made by a service you set up, and what it costs in money or in your own computer's time is yours.

- **One of these two:**

| Pictures from | What you set up |
| --- | --- |
| **SillyTavern's Image Generation** | SillyTavern's own Image Generation extension, switched on and working with whatever service you use there. Its settings, and any key, stay in SillyTavern. |
| **ComfyUI** | A ComfyUI that the SillyTavern computer can reach, and a workflow saved from ComfyUI with Export (API). For a character's LoRAs: the LoRA files in ComfyUI's loras folder. |

- **Say which, once,** in the Image generation section of [[Settings]], and press **Test**. A workflow can be picked from the ones SillyTavern already keeps, or pasted in.
- **If you already set pictures up in DES,** one button in that section brings it all over: where pictures come from, ComfyUI's address and workflow, the numbers, and your style words and LoRAs. It shows what DES keeps before it changes anything. Nothing is typed twice.
- **No key is ever typed into DWE** for pictures. A service that needs one gets it from SillyTavern.
- **LoRAs are yours to make or find.** DWE keeps a list of names for each character and puts them into the workflow; the files are yours.
- **Scene pictures also use your model.** Before a scene is drawn, the model you play with is asked once, outside the chat, to describe the moment. That is one more request to it for each picture. Drawn by themselves they are off until you switch them on.
- **So can a missing portrait.** With its switch on, a character in the scene with no picture gets one after a reply. When their Appearance box is empty, the model is asked once, outside the chat, to write it first. Off until you switch it on.
- **Without it** there is no Generate picture or Picture this scene that works, and nothing else changes. Pictures you add by hand work as they always did.

See [[Image generation]], [[Missing portraits]] and [[Scene pictures]].

### SillyTavern settings DWE leans on

DWE changes none of these. They are yours, and this is what each one does to DWE.

| SillyTavern setting | What it does to DWE | What to do |
| --- | --- | --- |
| **Streaming** | With it on, Doom Scroll draws a reply while it is being written, and a reply stops at the moment the narrator calls for a roll. With it off, each reply arrives whole. | Switch it on. |
| **Context size and response length** | DWE's shares of the prompt are percentages of the room these two leave. | Set them for your model, as you would anyway. |
| **Auto-load Last Chat** (User Settings) | Nothing you need to set. DWE opens the last chat you used by itself when the page loads; where this setting is on, DWE leaves the opening to SillyTavern, and you land in the same chat. See [[How chats open]]. | As you like. |
| **World Info settings** (budget, scan depth) | DWE hands the attached books to SillyTavern's own lorebook engine, so these apply to them. See [[How lore reaches a reply]]. | Leave them as you like them. |
| **Lorebooks switched on in SillyTavern itself** | They still apply in a chapter, on top of the ones attached in DWE. A book that is both is told once. | Switch off any you do not want in your chapters. |
| **Your persona** | Its description may still reach a chapter, and a persona locked to a chat may override the player character's name. | Keep it neutral while you play chapters. |
| **Your Regex scripts** (SillyTavern's Regex extension) | A script marked "only the prompt" changes what the narrator is sent, never your chat. One that removes tags hides DWE's own marks from the narrator in earlier replies; play still works, because the narrator is told the rules and the results each time. The one message such scripts no longer touch is a reply being carried on, which is sent as it was written so that it is saved whole. See [[Carrying a reply on]]. | Nothing you must do. For the narrator to see its own marks, let DWE's tags through such a script: `say`, `font`, `scene`, `items`, `check`, `save`, `quests`. |
| **Text size** | DWE follows it. Nothing else of SillyTavern's theme changes DWE. | As you like. |
| **Server plugins** (in `config.yaml`) | Needed for replies to survive a locked phone, and for the voices that go through the server part. | The setup file switches it on for you. |
| **API keys** (SillyTavern keeps them) | The keys for reading aloud are kept there, in the same places SillyTavern's own screens use. Removing one is done in SillyTavern. | Nothing. DWE saves a key there when you type one in its Settings. |
| **SillyTavern's Image Generation extension** | When pictures are set to come from it, DWE asks it for each picture, and its service, model, sampler, steps and prompt prefix apply. The size is DWE's. Nothing is posted to a chat. | Set it up there as you would for SillyTavern itself. |
| **SillyTavern's ComfyUI workflows** (kept by its Image Generation extension) | DWE's ComfyUI source picks its workflow from these, and a workflow pasted in DWE is kept there too. | Nothing. A workflow made for SillyTavern works in DWE unchanged. |
| **SillyTavern's own TTS extension**, "Auto Generation" | With it on and DWE's reading aloud on, every reply is read twice, once by each. DWE's Settings warns when it sees this. | Switch SillyTavern's off while DWE reads. |

### Looking after your own things

- **Backups are yours.** Everything DWE keeps is inside SillyTavern's data folder, so a backup of that folder is a backup of DWE. A single world can also be saved as one file. DWE keeps the last few versions of each world and of the characters by itself, to undo a bad save, and a save on one device no longer undoes another's. See [[Saved files]], [[Export and import a world]] and [[Saves across devices]].
- **Leave the hidden "Narrator" card alone.** Every chapter's chat sits on it. It can be seen in SillyTavern's character list; do not edit or delete it. See [[Stage card]].
- **Do not type in a finished chapter's chat** from SillyTavern's own chat list. DWE keeps a finished chapter locked on its own screens, and cannot lock SillyTavern's. See [[Finished chapters]].

## Part two: what DWE does by itself

None of this needs anything from you.

**It sets SillyTavern up for play.**

- Makes its one hidden character card, and puts every chapter's chat on it. No card per character, no card per scene. See [[Stage card]].
- Makes and names each chapter's chat, and marks it so the chat always knows which chapter it is.
- Puts your player characters' names in place of yours while a chapter is in play, and puts yours back when you leave. See [[Playing a chapter]].
- Opens the right chat when you press Continue, and shows it in Doom Scroll. See [[How chats open]].

**It tells the narrator what it needs to know,** with every reply:

- its task: describe the world, voice everyone but the characters you play, and never write for them;
- the world, the campaign, the story, and who is playing;
- the personality and quotes of each character who is in the scene;
- the open quests, what your characters carry, the scene as it stands, and the dice rules and results;
- the entries that matter from the lorebooks you attached, by handing them to SillyTavern's own lorebook engine. See [[How lore reaches a reply]].

It keeps all of that within its share of the prompt, so the chat is never crowded out, and the [[Prompt viewer]] shows exactly what was added and what was left out. See [[Prompt registry]] and [[Space limits]].

**It draws the chat.** Each spoken line with its speaker's picture, name and colours, the picture changing with the mood, while the reply is still being written. Beside it, the scene and everyone in it. See [[Doom Scroll]] and [[Cast View]].

**It keeps track.**

- Who is in the scene, and the time, weather and place. See [[Who is in the scene]] and [[Scene tracker]].
- The dice. DWE rolls them, never the narrator, and every roll stays in the message it belongs to. See [[Dice]].
- What your characters carry, for each campaign. See [[Items]].
- A story's quests, from one chapter to the next. See [[Quests]].
- What has happened. Every so many messages DWE has the story's history, and each character's past and standing with the others, written down, and reminds the narrator of them. See [[Canon memory]].
- Which chapter is open. A campaign has one at a time, and a finished chapter can only be read. See [[Chapter list]].

**It saves everything, as you go.** In its own files, one for each world. Every file is checked and tidied when it is read. Nothing of DWE's own is kept by name, so renaming a world or a character breaks nothing. Lorebooks are the one exception: they are SillyTavern's books and SillyTavern knows a book by its name, so rename a book on the [[Lorebooks tab]] and everything follows, but rename it in SillyTavern's own editor and you point its links at the new name yourself, in one step. See [[Storage]] and [[Ids, not names]].

**It brings things in and out.** Everything you had in DES in one step (characters with their voices and LoRAs, campaigns, stories with their chats, items, quests, the voices you made with Google, and the lorebooks DES used attached where DES had them), the chat you have open as a new chapter, and a whole world as one file. Each of these only reads where it copies from. See [[Copy from DES]], [[Make this chat a chapter]] and [[Export and import a world]].

**It reads the story to you,** once you have brought a voice service and switched it on. Each character's lines in their own voice and the narration in the Narrator's, a new reply by itself when it is finished (or while it is still being written, if you choose), the line being read lit in the chat, and a stop button always in reach. It never reads a dice box, a hidden note or anything that was not sent to the model, and it stops by itself after a number of lines you choose, so a forgotten tab does not run up a bill. See [[Reading aloud]].

**It draws a character's portrait,** once you have brought something that draws and pressed Generate picture. It builds the request from the character's Appearance and your style words, puts the character's LoRAs into your ComfyUI workflow, shows you the picture before anything is replaced, and saves the one you choose as their portrait. It can also write the Appearance for you. It never draws unasked. See [[Image generation]].

**It looks after a phone.** Every screen is laid out for a phone as well as a desk. The screen is kept awake while a reply is written, where the browser allows it. With the server part set up, a reply carries on when the phone locks and is picked up when you come back. See [[Replies when the phone locks]].

**It gets you around.** The [[D button]] is at the edge of the screen on SillyTavern's screen and on DWE's, and leads to the top from anywhere. See [[Getting around]].

**It leaves SillyTavern as it found it.** DWE never switches a book on or off in SillyTavern's own list, and never changes your preset or your connection. It changes a SillyTavern lorebook only when you edit, rename or delete that book on the [[Lorebooks tab]] (deleting asks first), and when memory writes a story's Canon book. A chat it copies from is only read. Close DWE and SillyTavern is exactly as it was. Slash commands and your other extensions still act on a chapter's chat, because it is a real SillyTavern chat.

## Part three: in between

These are not meant to be your job, and DWE does not cover them yet.

| What | Where it stands today |
| --- | --- |
| **Getting the extension** | The repository is private, so a player cannot yet install DWE from its address. How players will get it is not decided. |
| **A check when DWE first opens** | DWE does not look your SillyTavern over and tell you what on this page is missing. It tells you about each thing only when it matters: no model when you send, an old SillyTavern on the Lorebooks screens, the server part and a missing voice key in Settings. |
| **Setting up the server part, and restarting SillyTavern** | By hand, on that computer. SillyTavern is built so that this cannot be done from a page. It has to be run once more when the server part gains a job, as it did with reading aloud. |
| **Making a voice** | A voice is picked from the ones your account already has. Designing or cloning one inside DWE is not built; it is done at the voice service, or was done in DES. |
| **Making a LoRA, or a workflow** | DWE uses the ones you have. Training a LoRA and building a ComfyUI workflow are done in the tools made for it. |
| **Mood pictures, scene pictures, and pictures of places** | Only a portrait can be drawn so far. Mood pictures are added by hand. See [[Coming next]]. |
| **Taking a voice key away** | DWE saves a key and never removes one. Removing it is done in SillyTavern's own key manager. |
| **Your persona reaching a chapter** | Its description may still be sent, and a locked persona may override the name. |
| **Lorebooks switched on in SillyTavern** | Still apply in a chapter. DWE never touches that list, so it cannot switch them off for you. |
| **The hidden Narrator card** | Nothing stops it being edited or deleted in SillyTavern. |
| **Chats left behind** | Deleting a world or a story leaves its chapters' chat files in SillyTavern. |
| **A chapter's summary** | You type it. Nothing writes a summary yet. (An intro can be written for you now, and a character card's intros copied in: see [[Scene Zero intros]].) |
| **What the narrator knows about other characters** | A character's personality and quotes are told while they are in the scene. Their Identity description and their scores are not told yet. |
| **Proof on real equipment** | Nothing has yet been confirmed in a player's own SillyTavern, on a real phone, through a real tunnel, or in Safari. |

The full lists are on [[Known gaps]] and [[Not tried for real yet]].

## Why this page is there

> [!quote] Dazia, 12 Dec 2026, by voice
> "We need to make a list of expectations that we expect the user to do. Like things that they need to bring to the system to make it work. And then we need to cover everything outside of that."

Asked who the user is, Dazia said a player setting up their own SillyTavern, and asked for the list to be written down and kept in this vault.

The first version of the list had lorebooks among the optional extras. When it was read back, Dazia put that right the same day:

> [!quote] Dazia, 12 Dec 2026
> "Lore books are also on the player"

So lorebooks have a line of their own in part one.

So this page draws the line. Part one is everything asked of a player, and it is meant to stay short. Everything on the other side of the line is DWE's to do. Where DWE does not do it yet, part three says so, and that list is work to be done, not something to hand to the player.

## Rules to keep

- **Part one is the whole list.** A change to DWE that asks something new of a player (a newer SillyTavern, a setting, a file to run) adds it here in the same pull request. One that takes a job off the player's hands moves it to part two.
- **Say what happens without it.** Every optional thing says what a player loses by leaving it out.
- **Part three only shrinks by building.** A line leaves it when DWE covers it, not when it is reworded.
- Written to the player, as "you".

## Related

- [[How it sits inside SillyTavern]]
- [[What Dooms World Engine is]]
- [[Server plugin setup]]
- [[Known gaps]]
- [[Not tried for real yet]]
