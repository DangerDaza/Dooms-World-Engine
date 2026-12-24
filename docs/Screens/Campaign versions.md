---
tags:
  - dwe/screen
status: on main
since: PR 17
changed: PR 56
updated: 2026-12-22
---
# Campaign versions

A character can be a different person in each campaign. The Workshop keeps a **Base** for everyone, and a version of their own for any campaign that wants one. Having a version is also what puts a character in a campaign, and in its world.

![[campaign-versions-desktop.webp]]

## What it does

**The strip.** Above the tabs on every character's page in the [[Workshop]] is a row of tiles: **Base**, then one tile for each campaign that has its own version, then **+ Version for a campaign**. The tile you are on is lit. Each tile shows that version's own picture.

**Base** is who the character is wherever a campaign has no version of its own.

**Making a version.** Press **+ Version for a campaign**. Pick the campaign (they are listed under their worlds) and what the version starts as a copy of: Base, or another version. Then **Make the version**.

![[campaign-versions-new-desktop.webp]]

**What a version has of its own:** picture, mood pictures, description, appearance, LoRAs, personality, quotes and voice. It starts as a copy and is its own from then on. A later change to Base does not reach it. Mood pictures being a version's own is Dazia's choice. DES shared one set between all of a character's versions, and asked which it should be here, Dazia said "One set per version" (12 Dec 2026).

**What is the same in every version:** name, kind, also known as, pronouns, colours and stats. Change one of these on any tile and it changes for all of them.

**Lorebooks.** A new version uses Base's lorebooks. On the version's **Lorebooks** tab you can choose **Its own, in place of Base's** and tick the books for that campaign: from then on only those are used in that campaign, and Base's stay out of it. **The same as Base** goes back. This is for a character who is someone else in another campaign, like two different Ottlas: Ottla's Miros version gets "MR - Ottla", and the other Ottla's book never reaches Miros. Dazia said a character should be able to do this ("that should already be a thing", 19 Dec 2026).

**Editing.** Every tab edits the version whose tile is lit. Moving to another tile keeps you on the same tab.

**Use picture from Base.** On a campaign's version whose picture is not Base's, the Identity tab has a **Use picture from Base** button by the picture. It gives that version Base's picture at once, with no Save to press. The picture the version had before is deleted if nothing else shows it. Dazia asked for it (22 Dec 2026: "a button that just says use picture from base").

**Removing a version.** **Remove this version**, under the tiles, asks first. That campaign goes back to Base. Base itself is never removed this way. Pictures only that version used are deleted. A picture that Base or another version still shows is kept.

**While you play.** A chapter uses every character as its campaign has them: the campaign's own version where there is one, Base where there is not. That covers what the narrator is told about your player characters, the lorebooks they bring, the note on [[Who is in the scene]], the pictures and mood pictures in [[Doom Scroll]], and the cards and sheets of the [[Cast View]]. There is nothing to switch on. It follows the chapter.

**Belonging.** A character with a version for a campaign belongs to that campaign and to its world. A character with only Base belongs to none, and can still be played anywhere.

**On a phone** the tiles scroll sideways inside their own row.

![[campaign-versions-phone.webp]]

**From DES.** [[Copy from DES]] brings over the campaign versions DES kept, and asks where each of DES's campaigns goes here.

## Why it's there

> [!quote] Dazia, 12 Dec 2026
> "as far as characters go I think we're going to have to go back to using the version per campaign system that we had in DES"

The question was how a character comes to belong to a world or a campaign, so the Workshop's tiles can be narrowed by it. Three ways were offered: tick the places on the character, work it out from the chapters they have played in, or both. Dazia turned all three down and asked for DES's way.

It also settles something DWE had put off as "looks, later": the same character can look, sound and act differently from one campaign to the next.

## How it works

- Versions are kept on the character, in the [[Character library]]: one for a campaign at most, each naming its campaign and that campaign's world by id. A version has no id of its own. It is the pair: this character, this campaign. See [[Ids, not names]].
- **Nothing is swapped.** DES swapped its whole character store whenever a campaign was picked, and that is where it lost track of which was which. In DWE the saved library always holds Base and every version. Whoever needs a character "as this campaign has them" asks for that view and gets a copy that is only for reading. See [[Playing a chapter]].
- **The link runs one way.** The character names the campaign. The campaign names nobody. See [[Three libraries side by side]].
- **Pictures are shared until changed.** A new version shows the same picture files as what it was copied from. It gets a file of its own only when its picture is changed. A file is deleted only once no version of anyone uses it.
- The campaigns to choose from are read from every world's file when a Characters screen opens. A world that cannot be read is counted and named as such, and its campaigns are left out, never guessed at.

## Rules to keep

- A campaign never names a character, and needs no versions to be played. Dazia, 11 Dec 2026: "campaigns are not locked to characters".
- Never swap stored data to show a version. Read through the view.
- A view is for reading. The library's store refuses to save one, so a version can never be written over Base by mistake.
- A change made in the Workshop lands on the version it was made on, even when you have moved to another tile by the time a picture has finished loading.
- A field that should differ between campaigns is added to one list (`VERSIONED`). Nothing else needs telling.
- Anything else kept for a character in a campaign, such as memory or relationships, is filed by the character's id and the campaign's id. Never by a name.
- Removing a version asks first.

## Waiting on Dazia

All of these are Claude's choices, told to Dazia and not confirmed.

- **Player characters can have versions too,** like NPCs.
- **Personality and quotes are a version's own.** The [[Personality tab]] arrived while this was being built.
- **Name, also known as, pronouns, colours and stats are shared** by every version, as in DES.
- **A version is a whole copy.** A later change to Base does not reach it. The other way would be a version that holds only what differs.
- **The import asks which campaign each DES campaign is.** It suggests one when the names match, and matches nothing without being told.
- **A character keeps at most 40 versions.**

## Known gaps

- Not tried in your own SillyTavern, on a real phone, or against your real DES data. See [[Not tried for real yet]].
- When a campaign or a world is deleted, a character's version for it stays on the character. Its tile says "A campaign that was deleted", and it can be removed from there.
- A version cannot be moved to another campaign. It can be made again there as a copy.
- The form that starts a chapter does not say which version each player will be played as.
- An ordinary SillyTavern chat shown in Doom Scroll has no campaign, so it shows everyone's Base.

## Where it lives

`src/versions.js` (the views, making, changing and removing a version, who belongs where), `src/versionScreens.js` (the strip), `src/versionActions.js` (what the strip's buttons do, and the list of campaigns), `versions.css` (the strip's sheet, and the campaign picker on the import screen), `src/library.js` (the versions on a character, and the list of what a version keeps), `src/play.js` (a chapter is handed everyone as its campaign has them), `src/workshop.js` (saving to the version on the screen), `src/desImport.js` and `src/desImportRun.js` (bringing DES's versions over). Tests: `test/versions.test.mjs`, `test/versions.browser.test.mjs`.

## Related

- [[Workshop]]
- [[Character library]]
- [[Personality tab]]
- [[Copy from DES]]
- [[Playing a chapter]]
- [[Three libraries side by side]]
