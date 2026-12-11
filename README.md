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
- Step 2a: the character library (Characters tab): player characters and
  NPCs with a picture, pronouns, dialogue colour and description.
- Step 2b: starting a chapter. Pick the player characters and write an
  opening (or reuse a saved one); the chapter's chat opens on a hidden
  "Narrator" stage card, plays under the player characters' names, and the
  narrator is told the world, campaign and story descriptions. A "Story"
  button over the chat goes back to the chapter's story.
- The Workshop (Characters tab): each character has an Identity sheet
  (aliases, description, example lines, appearance, dialogue and bubble
  colours), Expressions (a picture per mood), a Voice and Stats (one stat
  list for the whole library). **Import from DES** copies Workshop
  characters over from Doom's Enhancement Suite once, pictures included,
  and never changes DES.
- Lorebooks (Lorebooks tab): a third library beside worlds and
  characters. A world, campaign, story or character links to the books it
  uses, and a chapter gets all of them: SillyTavern's own lorebook engine
  is handed the entries for each reply, so keywords, budgets and the rest
  work as they do in SillyTavern. Needs SillyTavern 1.13.2 or newer.
  **Import from SillyTavern** copies World Info books over (DES's Lore
  Library books are these too), can be run again to bring a copy up to
  date, and never changes SillyTavern.
- Replies that keep going when the phone locks: with the small server part
  below installed, a reply carries on being written on the SillyTavern
  computer when the page goes away, and is waiting when you come back.
  Settings (the last tab) shows whether it is working.
- Next: Dooms World Engine's own full-screen chapter view, with replies
  drawn live as they stream.

## Install

SillyTavern > Extensions > Install extension, with this repository's URL.
Open it from the Extensions menu (the magic wand): **Dooms World Engine**.

## Replies that keep going when the phone locks

SillyTavern stops writing a reply the moment the page's connection drops,
and a locking phone drops it. The page can't prevent that by itself, so
Dooms World Engine comes with a small server part (a SillyTavern "server
plugin") that keeps the reply going on the computer SillyTavern runs on.
It covers every chat in that SillyTavern, not only Dooms World Engine's
chapters, streamed or not.

### Setting it up

Once, on the computer SillyTavern runs on:

1. Close SillyTavern.
2. In the SillyTavern folder, open `config.yaml` in a text editor. Find
   `enableServerPlugins: false`, change it to `enableServerPlugins: true`,
   and save.
3. Add the server part, either way:
   - **Copy one file.** Copy `server-plugin/dooms-world-engine.mjs` from
     Dooms World Engine's folder into SillyTavern's `plugins` folder.
     Dooms World Engine's folder is inside SillyTavern:
     `data/default-user/extensions/Dooms-World-Engine` (your user name in
     place of `default-user` if you use accounts), or
     `public/scripts/extensions/third-party/Dooms-World-Engine` if it was
     installed for all users.
   - **Or have SillyTavern fetch it**, which also keeps it up to date. In
     a terminal in the SillyTavern folder:
     `node plugins.js install https://github.com/DangerDaza/Dooms-World-Engine`
     (git on that computer has to be able to read this repository).
4. Start SillyTavern. Its console window should say
   `[Dooms World Engine] server plugin ready`.
5. Reload the SillyTavern page on the phone. **Dooms World Engine >
   Settings** now says "Working".

Nothing changes in how the phone reaches SillyTavern (a Cloudflare Tunnel,
Tailscale, the home network): the server part talks to SillyTavern on the
same computer.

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
- If you copied the file: after an update, Settings says so when the two
  parts no longer match. Copy the file again and restart SillyTavern.

## Development

No build step. Tests use Node 20 or newer:

    npm test

To also try replies that keep going in a real SillyTavern (it is started
on a spare port with a throwaway data folder, and a stand-in for the
model), point the same command at a SillyTavern folder that has its
dependencies installed:

    DWE_SILLYTAVERN=/path/to/SillyTavern npm test

## Licence

Proprietary. See LICENSE.

Design: https://claude.ai/artifact/MgDLC6og7V6T7mkMgpDtcF
