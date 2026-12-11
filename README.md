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
- Next, side by side: Dooms World Engine's own full-screen chapter view,
  with replies drawn live as they stream; and replies that keep going when
  the phone locks.

## Install

SillyTavern > Extensions > Install extension, with this repository's URL.
Open it from the Extensions menu (the magic wand): **Dooms World Engine**.

## Development

No build step. Tests use Node 20 or newer:

    npm test

## Licence

Proprietary. See LICENSE.

Design: https://claude.ai/artifact/MgDLC6og7V6T7mkMgpDtcF
