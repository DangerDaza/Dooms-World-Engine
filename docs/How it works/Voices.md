---
tags:
  - dwe/how-it-works
status: partly built
since: step 2 (the Workshop)
updated: 2026-12-12
---
# Voices

Which voice reads a character's lines. Stored and choosable; nothing reads aloud yet.

## What it does

On a character's **Voice** tab you pick a voice and write a short note on how they speak (pace, accent, mood). The note is meant to be passed to the voice with every line.

A voice is one of:

- a **stock** voice: one of the 30 prebuilt voices of Google's Gemini text-to-speech, each shown with the trait Google gives it (Kore: Firm, Puck: Upbeat, and so on);
- a **designed** or **cloned** voice made elsewhere, known only by its id and the label it was given.

A designed or cloned voice that any character uses is offered in every character's picker.

## Why it's there

Dazia asked for the voice to come across from DES's Workshop (11 Dec 2026). It is stored now so that characters brought over keep their voices, and so that reading aloud has what it needs when it is built. The Voice tab says so: "Reading lines aloud arrives with the chapter view. The voice chosen here is the one it will use."

## Known gaps

- Nothing reads aloud yet. See [[Coming next]].
- The list of stock voices is written into the code. If Google changes its voices, the list has to be updated by hand.

## Where it lives

`src/voices.js`. Shown by `src/characterScreens.js`, changed by `src/workshop.js`.

## Related

- [[Workshop]]
- [[Character library]]
