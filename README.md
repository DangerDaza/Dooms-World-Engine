# Dooms World Engine

World-first roleplay for SillyTavern, built from the ground up.

    World
    └ Campaign
      └ Story
        └ Chapter
          └ Chat

Dooms World Engine opens as a full-screen app inside SillyTavern. SillyTavern
stays the engine underneath (prompt building, model connections, lorebooks);
Dooms World Engine decides how you find and enter a chat.

## Status

- Step 1: the full-screen view and the World > Campaign > Story > Chapter
  screens, with worlds kept in Dooms World Engine's own storage.
- The Worlds screen is a row of spheres, one per world. A world has a kind
  (planet, city, realm, land or station) and colours, chosen when it is
  made or edited, and its sphere is drawn from them: a globe for a planet,
  a snow globe with a skyline for a city, and so on. Arrows at the sides,
  a swipe, the arrow keys or the mouse wheel move along the row; the
  sphere in the middle opens its world.
- Step 2a: the character library (Characters tab): player characters and
  NPCs with a picture, pronouns, dialogue colour and description.
- Step 2b: starting a chapter. Pick the player characters and write an
  opening (or reuse a saved one); the chapter's chat opens on a hidden
  "Narrator" stage card, plays under the player characters' names, and the
  narrator is told the world, campaign and story descriptions.
- The Workshop (Characters tab): each character has an Identity sheet
  (aliases, description, appearance, dialogue and fill colours), a
  Personality, Expressions (a picture per mood), a Voice and Stats (one
  stat list for the whole library).
- **Copy from DES** (on the Worlds screen and the Workshop's list) copies
  what Doom's Enhancement Suite holds into Dooms World Engine, and shows
  what would come before anything is written: Workshop characters with
  their pictures, LoRAs and campaign versions, campaigns, stories and scenes as
  stories and chapters with each chat copied into a new file, items,
  quests, the canon ledger, the voices made with Google, and the settings
  that match. The lorebooks DES
  used are SillyTavern's own, so they are not copied: each is attached,
  by its name, where DES had it. DES is only read, nothing here is written over, and running
  it again brings nothing twice.
- Personalities: a character's **Personality** tab holds a short
  description of how they are and a list of quotes, things they would say,
  one to a box. While a character is in the scene (on the Cast View's list, or
  named in the message being sent) the narrator is reminded of
  both with each reply, inside the chat a few messages from the end, so
  the character stays themselves. The characters being played in the
  chapter are left out. A character with more quotes than go out at once
  (five to start with) takes turns through them. The tab shows exactly
  what the narrator is told. **Settings > What the narrator is told**
  switches it off or changes how many quotes go out. Example lines from before (and from
  DES) are the character's first quotes.
- Campaign versions: a character can have a version for each campaign,
  as in DES. A strip above the character's tabs shows **Base** and each
  version; **Version for a campaign** copies Base (or another version) for a
  campaign, and from then on that version has its own picture, mood
  pictures, description, appearance, LoRAs, personality, quotes and voice. Name,
  aliases, pronouns, colours and stats stay the same everywhere. A
  chapter uses the version for its campaign, or Base when there is none.
  Having a version is what puts a character in a campaign and its world;
  a campaign itself still needs no character. Copy from DES brings
  DES's campaign versions over too, asking where each DES campaign goes.
- Memory: while a chapter is played, one extra request goes out after
  every 10 messages (to start with), reads the last 20, and notes what
  they established. The story's history (a sentence for each thing that
  happened, in always-on entries for each chapter) and its canon (an entry
  for each person, place or thing the story has named) go into a **Canon
  lorebook** made for the story and attached to it: a real SillyTavern
  lorebook named "Canon - " and the story's name, which you can open in
  SillyTavern too. Lasting facts about
  Workshop characters, and how each stands with the others they have
  dealt with, are kept with the character, apart for each campaign, and
  the narrator is told them whenever the character is in the scene (of
  the characters being played, only their past). The **quill** at the top
  of a chapter lists what the last updates noted, where each line can be
  fixed or deleted; a character's **Memory** tab shows everything they
  carry and takes facts and relationships of your own. **Settings >
  What the narrator is told** switches it off or changes the pace. The newest reply is not
  read until you have answered it, so a reply you swipe away leaves
  nothing behind. Each update is one extra request to your AI.
- Step 2c: the chapter view and **Doom Scroll**. A chapter is played in Dooms
  World Engine's own view, which stands where SillyTavern's chat was, under
  SillyTavern's top bar, as Doom Scroll: narration under the
  narrator's name, each spoken line with its speaker's picture, name and
  colours, drawn live while the reply streams. It looks as DES's chat did
  (rows with the speaker's colour down the edge, or cards; the chapter's ⋯
  menu swaps them). Send, stop, regenerate, versions, continue, edit and
  delete all go through SillyTavern. The narrator marks who is speaking by
  name (and mood, which picks the mood picture), DES-style by the
  speaker's Workshop colour, or by both at once, which is where it starts;
  Settings and the ⋯ menu swap between the three. SillyTavern's own chat
  screen is the last line of the D button's menu, and a "Chapter" button
  there comes back.
- When a reply fails: a note under the message says so and why, in plain
  words (out of credit, too many requests, the key refused, the model not
  found, the service down, a tunnel's error page, the connection lost, a
  reply that broke off, an empty reply), with what the service or
  SillyTavern said, and **Details** holds the error as it came. Its button
  asks for the reply again without sending your message a second time:
  **Send again**, or after part of a reply **Carry on from here** and
  **Ask again**. A message that never left goes back in the box with the
  reason over it. A reply you stopped yourself gets no note. Your own
  newest message carries **Send again** whenever it has no reply, so one
  can be asked for after a reload. Ordinary chats have it too.
- **Cast View** and the scene tracker: beside the chat (a column on a wide
  screen, a row above the message box on a phone) is the scene as it
  stands: time, date, weather and place, and a card for everyone in it,
  with who is speaking and who has just arrived. Press a card for what
  the tracker last said of that character (mood, what they are doing,
  what they are wearing, a private thought) and what the Workshop knows;
  press + to bring a Workshop character into the scene, which the
  narrator is told with the next reply. It is fed by a short hidden block
  the narrator ends each reply with. The block is plain lines read
  forgivingly, only the newest one is sent back to the narrator, and when
  a reply has none the chat itself says who is here. Which facts are
  tracked, and any of your own, are chosen on the scene's sheet; the
  tracker can be switched off there. This list is also the one answer to
  who is in the scene for everything told to the narrator about the cast.
- Phone gestures: in a chapter on a phone, a swipe from left to right
  anywhere on the chat brings Cast View in from the left as a whole
  screen to scroll through, each character a large card with what the
  tracker last said of them. A swipe from right to left brings in the
  Atlas's page from the right; the Atlas itself is not built yet, and
  the page says so. Swipe back the other way, or press ✕, to return to
  the chat. Three quick taps on one spot, anywhere on a touch screen,
  open the D button's menu. Both have a switch in Settings, and a mouse
  gets none of it.
- The chapter list: a story's chapters are rows in order, like a table of
  contents, each with its number, name, a one-line summary and when it was
  last played. A campaign has one open chapter at a time, across all its
  stories: its row glows and says **Continue**, and the campaign's screen
  has the same button. Starting a new chapter finishes the open one (the
  form says so), and **Finish** does it by hand, asking first. A finished
  chapter carries a lock and opens to read, from its first message, with
  no message box: nothing can be added to it or changed. While no chapter
  is open, **Reopen** puts a finished one back in play. A campaign is not
  tied to a character: each chapter is played by whoever is picked when it
  starts.
- Lorebooks (Lorebooks tab): SillyTavern's own lorebooks, every one of
  them, with nothing to import and no copy kept: Dooms World Engine links
  a book by its name, and what you change here is changed in SillyTavern
  (a new book, a new name and a delete too; deleting asks first). The tab
  is three panels: the books, in folders by where they are attached (a
  world with its campaigns and their stories inside, Characters, and Not
  attached), each with small tags; the picked book's entries, each with an
  on/off switch; and the picked entry, saved as you type. A phone shows
  one panel at a time. Books attach in layers: a world's are shared by every
  campaign in it, a campaign adds its own on top (a story can too), and a
  character's go with them into any chapter they play in. They are ticked
  on the world, campaign, story and character screens, or with Attach on
  the book itself. Several books can be attached or detached together:
  hold Shift and click books in the list (or press Select and tap them),
  then Attach or Detach opens one list of places to tick. Attaching
  changes only Dooms World Engine's links, never which books are switched
  on in SillyTavern. A chapter gets all of its books: SillyTavern's own
  lorebook engine is handed their entries for each reply, so keywords,
  budgets and the rest work as they do in SillyTavern, and a book that is
  also switched on in SillyTavern is told once. Needs SillyTavern 1.13.2
  or newer. Lorebooks kept by an earlier version of Dooms World Engine are
  moved to SillyTavern once, by themselves, the first time it starts after
  the update: the tab says what happened to each, no book of SillyTavern's
  is written over, and the old copies stay as a backup until **Settings >
  Your data** removes them.
- Quests: a story keeps its quests, so they carry from one chapter to the
  next. They are on the story's screen and, while a chapter is played,
  behind the pennant button in its header. One open quest can be the main
  quest; **Complete** and **Abandon** move a quest to the ended ones,
  where it is kept and can be opened again; deleting asks first. The
  narrator is told the open quests with every reply. When a reply opens a
  quest or settles one, the narrator may point it out: it is offered over
  the message box (**Add** / **Mark done**) and nothing changes until you
  take it; a switch on the story turns that off. **Cut to it** makes the
  next reply skip ahead to a quest: a short passage for the time between,
  then the quest's first scene, with the first move left to you.
- Replies that keep going when the phone locks: with the small server part
  below installed, a reply carries on being written on the SillyTavern
  computer when the page goes away, and is waiting when you come back.
  Settings (the last tab) shows whether it is working.
- Settings: a list of eight sections, each with one line that says how it
  stands now, so the whole of it can be read at a glance: Look, Doom Scroll,
  Playing a chapter, What the narrator is told, Image generation, Reading
  aloud, Phone and controls, Your data. On a wide screen the list stays
  beside the section that is open; on a phone the list is the screen and
  each section is a page of its own.
- The look: a dark theme of its own on every screen, phone and desktop,
  that no longer changes with SillyTavern's theme (only the text size
  follows SillyTavern's setting). Every colour is a variable in
  `theme.css`, so further themes can be added later as one block each.
  **Settings > Look** swaps the colour of the main buttons and
  highlights between gold, crimson and violet-blue.
- The D button: a small D at the edge of the screen, over SillyTavern's own
  screen and over Dooms World Engine. Tap it to open Dooms World Engine
  where you left it, or to go straight to Worlds (the top, from however
  deep you are), to the Workshop (the Characters screens) or to Settings;
  from those two it leads back to the chapter you were in. On a phone it is a
  slim tab on the edge, so it covers the margin and not the words. Drag it
  up, down or to the other side and it stays there on that device. Settings
  can switch it off, or move it to the other edge without a drag.
- How chats open: every chat SillyTavern opens comes up in Doom Scroll, a
  chapter or an ordinary chat, group chats included. Only SillyTavern's
  chat area is hidden: its top bar stays above Doom Scroll, and its
  connection, presets, extensions and character list open over it as they
  always did. The last chat you used opens by itself when the page loads;
  SillyTavern's own **Auto-load Last Chat** is not needed for that. If
  something looks wrong in Doom Scroll, the last line of the D button's menu,
  **Show SillyTavern's own screen** (also a button in Settings), shows
  SillyTavern's chat screen, and it stays up until Dooms World Engine is
  opened again. An ordinary chat is shown as it is and can be written in,
  but it stays an ordinary chat: it is not made a chapter, and nothing is
  added to what is sent to the model. Lines coloured the way Doom's
  Enhancement Suite writes them show as their speakers when the Workshop
  knows the character; everything else shows under the name of whoever
  wrote the message. Not drawn in Doom Scroll yet: pictures SillyTavern or
  another extension attached to messages, and anything another extension draws on SillyTavern's own chat
  screen.
- Campaign cards: inside a world, its campaigns are a row of tall cards,
  each with a symbol at the top, the name, the start of its description
  and how many stories and chapters it holds. A card opens the campaign;
  its **Edit** button changes the name, symbol and description, and is
  where a campaign is deleted (it asks first). On a phone the row swipes
  sideways. The symbols were drawn for this project (`src/icons.js`), so
  they come under this repository's licence and no other; a campaign made
  before symbols shows a plain banner until one is picked. Your own
  picture on a card comes later.
- Dice: a roll is a d20 plus what the character's Workshop sheet adds (the
  stat's modifier, and a bonus when the skill or saving throw is one they
  practise), against a difficulty: Easy 10, Medium 15, Hard 20, Very hard
  25, Nearly impossible 30. The **die button** by a chapter's message box
  picks your own roll (who, which stat, a skill or a saving throw, how
  hard, advantage or disadvantage, what could go wrong); it waits, is
  rolled when you send your message, and the narrator has the result
  before it writes a word. The narrator can call for a roll too, for a
  player character or anyone else in the scene with a sheet: its reply
  stops at the call, the die is rolled at once, and the reply carries on
  with the result (or waits for you, if you'd rather). Every roll shows in
  Doom Scroll as a small box where it happened: who, what, the die, the
  total, what it was against, passed or failed. The dice decide and the
  narrator only plays the result out; a result the narrator writes by
  itself is thrown away and rolled for real. Rolls are kept in the
  message they belong to, so they are still there in other versions of a
  reply, in a copy of the chat and in a finished chapter. **Settings >
  Playing a chapter** has the switches and the numbers. Not here yet: casting, talents
  and tiers, and setting a result by hand.
- A world as one file: **Export** on the Worlds screen saves the world in
  the middle as one file on your device (its name ends in `.dweworld`):
  the world with its campaigns, stories and saved openings, its chapters
  with their chats, the characters in it with their pictures, and a copy of
  every SillyTavern lorebook any of those link to. The screen says what goes in before the
  file is made, and lets you leave the chapters out (to hand the world to
  someone without what you played in it), leave the pictures out, or take
  every character in the Workshop. **Import a world**, under the row of
  spheres, brings such a file in, here or in another SillyTavern. It
  shows what the file holds first, and never replaces anything unless you
  choose it: a world you already have comes in beside it as "… (imported)",
  a character or lorebook you already have stays yours, a lorebook
  SillyTavern does not have is added to SillyTavern's own, and chats
  always arrive as new chat files. Choosing the file's over yours asks first.
  Not in the file yet: pictures inside chat messages, and anything of a
  chat's settings but its author's note.
- Space in the prompt: everything Dooms World Engine tells the narrator
  is of a kind (the setting and player characters, personality,
  relationships, canon, lorebooks, items and quests, anything else), and
  each kind may take
  a set share of the room in a prompt, so what it adds never crowds out
  the chat itself. The shares start at 10, 8, 7, 10, 10, 7 and 3 percent,
  55 in all; **Settings > What the narrator is told** changes them
  or switches the limits off. When a kind is over its share, what matters
  least is left out of that one prompt: the character named longest ago,
  the lorebook entry lowest in its order, the broadest description. A
  piece that does not quite fit is cut at the end of a sentence. The
  narrator's own rules are always sent whole, and nothing is ever removed
  from what is saved.
- The prompt viewer: a screen that shows exactly what Dooms World Engine
  added to the last prompt, kind by kind and piece by piece, with its
  size, and what was cut short or left out to stay within a share. Press
  a piece to read its text; **Copy all of it** puts the whole record on
  the clipboard. It is in the D button's menu and in the chapter's ⋯
  options while a chapter is in play. It shows what Dooms World Engine
  added, not SillyTavern's own parts of the prompt.
- Reading aloud: Doom Scroll can read the story to you, each character in
  the voice picked on their **Voice** tab and everything else in a
  Narrator's voice. The voices are ElevenLabs's (the voices of your own
  account), Google's thirty standard voices, the same through OpenRouter,
  and the voices you designed or cloned with Google in DES. It is off
  until **Settings > Reading aloud** switches it on. A speaker on each
  message reads it; a speaker at the top of a chapter says whether new
  replies are read by themselves (once finished, or while they are still
  being written), and stops whatever is being read. A key is typed once
  and kept by SillyTavern with its other keys, never in Dooms World
  Engine's settings, a world's file or an export. OpenRouter and the
  voices made in DES are asked through the server part below, so it needs
  its setup run (again, if it was set up before this arrived).
- Image generation: Dooms World Engine can make a character's portrait.
  **Settings > Image generation** is the one place that says where
  pictures come from: SillyTavern's own Image Generation extension
  (whatever service that is set to), or your own ComfyUI with a workflow
  kept in SillyTavern (pick one or paste one, exported from ComfyUI as
  API), with a **Test** and a test picture, and a portrait's shape, style
  words and kept-out words. On a character's Identity sheet, **Generate
  picture** draws them from their Appearance box and shows the picture
  first (**Use this picture**, **Try again**, **Discard**), **Write it
  for me** fills the Appearance box, and **LoRAs for pictures of them**
  keeps a face the same from one picture to the next (ComfyUI only; a
  campaign's version has its own). Every place a picture is changed leads
  to that one section. No key is kept by Dooms World Engine. Copy from DES
  brings DES's image settings and LoRAs, and **Copy DES's image settings**
  in that section brings just those: it shows what DES keeps for pictures
  first (the ComfyUI address, the workflow, the numbers, style words and
  LoRAs, and the model, text encoder and VAE its workflow names), then
  **Use these here** sets them and runs the Test. The section says which
  model a workflow names for itself, and which it asks the Model, CLIP and
  VAE boxes for. A generator for a character's mood pictures comes later.
- Scene pictures: a picture of the story as it stands, in Doom Scroll under
  the reply it was drawn after. Under any reply, **⋯** then **Picture this
  scene** draws one of the story as it stood at that reply; with **Draw
  scene pictures by themselves** switched on in **Settings > Image
  generation** (it starts off), one is also drawn after every so many
  replies (5 to start with) while the chapter is on the screen. The model
  is first asked, outside the chat, to describe the moment from the latest
  messages and how the characters in the scene look; that description is
  drawn with your style words and, with ComfyUI, the LoRAs of everyone in
  the scene. A line over the message box says what is happening, with
  **Stop**. **Draw picture again** and **Remove picture** (which asks
  first) are behind the same ⋯. Nothing of a picture is sent to the
  narrator. Not in a world's file yet.
- Missing portraits: with **Draw missing portraits by themselves**
  switched on in **Settings > Image generation**, Portraits (it starts
  off), a few seconds after each reply in a chapter every Workshop
  character in the scene with no picture (players too) gets one, one at a
  time, from their Appearance and LoRAs, kept as their picture at once (on
  their version for that campaign when they have one). An empty Appearance
  box is written by the model first and saved. A line over the message box
  says who is being drawn, with **Stop**. A picture you set is never
  replaced, and two failures in a row stop it until the chapter is opened
  again.

## Install

SillyTavern > Extensions > Install extension, with this repository's URL.
Open it with the D at the edge of the screen, or from the Extensions menu
(the magic wand): **Dooms World Engine**.

What you need to bring for it to work (SillyTavern 1.13.2 or newer, a
model connected in it, a player character, your own lorebooks), and
everything Dooms World Engine then does by itself, is one page of the
vault:
`docs/The big picture/What you bring and what DWE does.md`.

## Replies that keep going when the phone locks

SillyTavern stops writing a reply the moment the page's connection drops,
and a locking phone drops it. The page can't prevent that by itself, so
Dooms World Engine comes with a small server part (a SillyTavern "server
plugin") that keeps the reply going on the computer SillyTavern runs on.
It covers every chat in that SillyTavern, not only Dooms World Engine's
chapters, streamed or not.

The same server part has a second job: when reading aloud is on, it asks
OpenRouter, or Google for a voice you made in DES, for a line's sound,
with the key SillyTavern keeps. SillyTavern itself has no way to ask
either. If the server part was set up before reading aloud arrived, run
the setup below once more and restart SillyTavern.

### Setting it up

Once, on the computer SillyTavern runs on. The Settings tab can't do this
for you from the page: SillyTavern only lets its config be changed and a
server part be added from the computer itself, on purpose, because a
server plugin runs on that computer with full rights. So it is one file
to run there:

1. Open SillyTavern's folder and go to Dooms World Engine's `server-plugin`
   folder inside it:
   `data/default-user/extensions/Dooms-World-Engine/server-plugin` (your
   user name in place of `default-user` if you use accounts), or
   `public/scripts/extensions/third-party/Dooms-World-Engine/server-plugin`
   if it was installed for all users. **Dooms World Engine > Settings**
   names the exact folder.
2. Run the setup:
   - **Windows:** double-click `setup-windows.bat`.
   - **Mac or Linux:** open a terminal in SillyTavern's folder and run
     `node data/default-user/extensions/Dooms-World-Engine/server-plugin/setup.mjs`
     (Settings shows this line with the right folder, and a Copy button).

   It switches server plugins on in `config.yaml` (the file as it was is
   kept beside it, as `config.yaml.before-dooms-world-engine`), copies the
   server part into SillyTavern's `plugins` folder, and says what it did.
   It changes nothing else, and running it again is harmless.
3. Close SillyTavern and start it again. Its console window should say
   `[Dooms World Engine] server plugin ready`.
4. Reload the SillyTavern page on the phone. **Dooms World Engine >
   Settings** now says "Working".

If the setup says it can't find SillyTavern (its data folder was moved
somewhere else, for instance), name the folder, and the config file if
that is kept elsewhere too:
`node setup.mjs "C:\path\to\SillyTavern" --config "C:\path\to\config.yaml"`.

Switching server plugins on makes SillyTavern load everything in its
`plugins` folder, not only this. The setup lists what else is there.

Nothing changes in how the phone reaches SillyTavern (a Cloudflare Tunnel,
Tailscale, the home network): the server part talks to SillyTavern on the
same computer.

<details>
<summary>Doing it by hand instead</summary>

1. Close SillyTavern.
2. In the SillyTavern folder, open `config.yaml` in a text editor. Find
   `enableServerPlugins: false`, change it to `enableServerPlugins: true`,
   and save.
3. Add the server part, either way:
   - **Copy one file.** Copy `server-plugin/dooms-world-engine.mjs` from
     Dooms World Engine's folder into SillyTavern's `plugins` folder.
   - **Or have SillyTavern fetch it**, which also keeps it up to date. In
     a terminal in the SillyTavern folder:
     `node plugins.js install https://github.com/DangerDaza/Dooms-World-Engine`
     (git on that computer has to be able to read this repository).
4. Start SillyTavern, and reload its page on the phone.

</details>

### What to expect

- Lock the phone or switch apps mid-reply: the reply keeps being written.
  Unlock, and it carries on from where the page left off, or is already
  complete.
- If the browser threw the page away meanwhile, the reply is picked up
  when its chat is next opened in the same browser. A notice says which
  chat. This works for a new reply, a regenerate and a continue; not yet
  for a new swipe or in group chats.
- The Stop button still stops the reply for real. Reloading or closing
  the page yourself while a reply is streaming stops it too: SillyTavern
  does that itself, as it always has. A reply that isn't streamed carries
  on through a reload and is picked up when its chat is opened.
- A finished reply waits up to 12 hours. Waiting replies are kept in
  memory only: nothing is written to disk, and restarting SillyTavern
  forgets them.
- A reply is never asked of the model twice behind your back. If the
  connection is so bad that the page can't tell whether a reply started,
  SillyTavern shows its usual connection error instead of sending again.
- While a reply is being written the screen is kept awake, where the
  browser allows it (https pages, or SillyTavern on the same device), so
  the phone doesn't lock by itself halfway.
- Both parts have a switch in Settings. Without the server part, or
  switched off, SillyTavern sends replies exactly as it always has.
- After an update, Settings says so when the two parts no longer match.
  Run the setup again (it brings the server part up to date) and restart
  SillyTavern.

## Development

No build step. Tests use Node 20 or newer:

    npm test

To also try replies that keep going in a real SillyTavern (it is started
on a spare port with a throwaway data folder, and a stand-in for the
model), point the same command at a SillyTavern folder that has its
dependencies installed:

    DWE_SILLYTAVERN=/path/to/SillyTavern npm test

The browser tests run when Playwright is installed. One test plays a chapter
inside a real SillyTavern with a stand-in model; it runs when `DWE_ST_DIR`
names an installed SillyTavern (`test/support/realSt.mjs` says how to get
one). `node test/support/measure.mjs` times the chapter view against
SillyTavern's own chat screen on a long chat.

## The vault

The `docs` folder is an Obsidian vault: a page for every part of Dooms
World Engine, saying what it does and why it is there, with the decisions
behind it, what is still waiting on an answer, and what has not been tried
for real. In Obsidian choose **Open folder as vault** and pick `docs`
(the installed copy is inside the extension's own folder), then start at
Home. Your own notes go in `docs/My notes`, which git leaves alone.

It is kept in step with the code: every change to a part of the app
updates its page in the same pull request, and `npm test` fails when a
file is not named in the vault or a link in it is broken
(`docs/Keeping this vault current.md`). Its pictures are retaken with
`node test/support/vaultPictures.mjs`.

## Licence

Proprietary. See LICENSE.

Design: https://claude.ai/artifact/MgDLC6og7V6T7mkMgpDtcF
