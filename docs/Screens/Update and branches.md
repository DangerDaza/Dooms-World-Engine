---
tags:
  - dwe/screen
status: on main
since: PR 58
updated: 2026-12-19
---
# Update and branches

The first block in Settings › Your data. **Update** gets the newest Dooms World Engine, and a **Branch** list with **Switch & Reload** moves to another branch, the way DES's Update section does.

## What it does

The block says which branch Dooms World Engine is on, then has one row:

- **Update** gets the latest of the branch you are on. It then says "Already up to date", or "Updated" with the short name of the new version and a **Reload the page** button, because the page keeps running the old version until it is loaded again.
- **Branch** lists every branch Dooms World Engine has. The one in use comes first, marked "(current)", then main, then the rest by name.
- **Switch & Reload** moves to the branch picked in the list. It asks first, in the block itself: "Switch Dooms World Engine to the branch …? The page reloads after switching. Your settings, worlds, characters and chats are not touched." Say **Switch** and it gets the latest, switches, gets the latest of the new branch, says "Switched", and reloads the page by itself a moment later. **Don't switch** changes nothing.

When SillyTavern refuses, the block says why in words. Most often a file was changed inside Dooms World Engine's folder, and git won't write over it; SillyTavern's console names the file. When Dooms World Engine is installed for everyone on a SillyTavern with accounts, only an admin can update it, and the block says that too.

## Why it's there

Dazia, 19 Dec 2026: "We need to add an update button with Branch selector literally copy it from Des". Before this, Dooms World Engine could only be updated or switched from SillyTavern's own Manage extensions window.

## How it works

It is DES's flow, brought over on Dazia's word. Those lines in DES were written by Claude sessions working for Dazia, with one change by Dazia, and none by anyone else, so they could come over (see [[Decision log]]). Everything is asked of SillyTavern through the same requests its own Manage extensions window uses: which branch is in use, update, the list of branches, and switch. The page itself never touches git.

Two things differ from DES:

- **The list is asked of SillyTavern first.** DES asks GitHub. This repository is private, and GitHub won't list a private repository's branches to a page that is not signed in, but SillyTavern's own git can, with the sign-in its computer already has. GitHub is asked only when SillyTavern can't say.
- **Whether it is installed for everyone is asked of SillyTavern,** not guessed from the page's address.

A branch only GitHub has is switched to as `origin/<name>`, which makes SillyTavern create it on the computer; one that is already there is simply switched to.

## Rules to keep

- Nothing is switched before the person says yes in the block. Updating needs no question: it only brings the branch in use up to date.
- The server part of the [[Replies when the phone locks|phone-lock fix]] is a copy in SillyTavern's plugins folder, so updating doesn't change it. If the phone-lock block then says the two don't match, its setup is run again. The block says so.

## Waiting on Dazia

- **It sits first in Your data.** It could go in Phone and controls, or have a section of its own.
- **Asking before a switch happens in the block,** not in a browser popup as DES does.
- **The Reload the page button after an update.** DES only says to reload.
- **The wording,** which follows DWE's plain style rather than DES's.

## Known gaps

- Not tried in a real SillyTavern with DWE installed from GitHub: the tests answer SillyTavern's requests themselves.
- An install that was copied in rather than cloned with git can't be updated this way. SillyTavern answers that it is not a git folder, and the block shows that answer.

## Where it lives

`src/extensionUpdate.js` (asking SillyTavern, the order of the list, the words for a refusal), `src/extensionUpdateScreens.js` (the block), its buttons in `src/settings.js`, and its place in `src/settingsScreens.js`. The tests are `test/extensionUpdate.test.mjs`.

## Related

- [[Settings]]
- [[Server plugin setup]]
