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
- Next: starting and playing a chapter.

## Install

SillyTavern > Extensions > Install extension, with this repository's URL.
Open it from the Extensions menu (the magic wand): **Dooms World Engine**.

## Development

No build step. Tests use Node 20 or newer:

    npm test

## Licence

Proprietary. See LICENSE.

Design: https://claude.ai/artifact/MgDLC6og7V6T7mkMgpDtcF
