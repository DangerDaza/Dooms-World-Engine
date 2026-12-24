---
tags:
  - dwe/vault
updated: 2026-12-12
---
# Keeping this vault current

The vault is only worth having while it is true. So it is part of the work, not something done afterwards.

> [!warning] The rule
> Every pull request that adds or changes a part of DWE adds or updates that part's page here, in the same pull request. A feature is not done until its page is.

## What a pull request does here

1. **The part's page.** A new part gets a new page in the right folder (`Screens` for something you see, `How it works` for something underneath). A changed part gets its page updated. Use the layout below.
2. **[[File map]].** Every new file gets a line there, linked to its page. A removed file loses its line. The tests insist on this (see below).
3. **[[Decision log]].** Anything Dazia decided, with the date and their own words when there are any.
4. **[[Waiting on Dazia]].** Any choice the thread made that Dazia has not confirmed. Take a line off when they answer, and record the answer in the decision log.
5. **[[Known gaps]]** and **[[Not tried for real yet]].** What is missing, limited or untested. Take a line off when it is fixed or tried.
6. **[[Coming next]].** Take the feature off once it is on main.
7. **[[Pull requests]].** One line for the pull request. Its number is only known once it is opened, so open it first, add the line, and push before merging.
8. **Reference pages**, when they apply: [[Saved files]], [[Settings keys]], [[Routes]], [[Limits]], [[Glossary]].
9. **Pictures**, when a screen looks different: retake them with the [[Picture tool]].
10. **The top of every page touched:** `updated:` set to the day, and `changed:` set to the pull request, when the part itself changed.
11. Link the new page from [[Home]] and from the pages it relates to.
12. **[[What you bring and what DWE does]],** when the change asks something new of a player (a newer SillyTavern, a setting of SillyTavern's, a file to run) or takes a job off their hands.

Do not write a page for something that is not on main. Until it merges, a feature is one line on [[Coming next]].

## What the tests check

`npm test` runs `test/vault.test.mjs`, which fails when:

- a shipped file (`index.js`, `manifest.json`, the style sheets, everything in `src`, `server-plugin`, `test/support` and `test/helpers`) is not named in [[File map]], or the file map names a file that no longer exists;
- a link or a picture in the vault points at nothing, or at a heading its page does not have;
- a page cannot be reached from [[Home]];
- two pages share a name;
- a page in `Screens` or `How it works` has no "What it does", no "Why it's there" or no "Where it lives";
- a page has no tags at its top, or names a folder on someone's own computer;
- a picture is not used by any page, is outside `Pictures`, or is larger than 200 KB;
- a file name in the vault would not work on Windows, or a path is too long;
- the map ([[DWE map.canvas|the canvas]]) is malformed or one of its cards links to a page that is gone.

Each failure says in plain words what is wrong and what to do about it.

The folders `My notes`, `.obsidian` and `.trash` are never checked. They are the reader's own. See [[How to use this vault]].

It cannot check that a page is *true*. That is on whoever changes the part.

## The layout of a page

```markdown
---
tags:
  - dwe/screen
status: on main
since: PR 14
changed: PR 21
updated: 2026-12-14
---
# Name of the part

One or two sentences: what this is.

![[its-picture-desktop.webp]]

## What it does

What you see and what happens, in plain words.

## Why it's there

The reason. Quote Dazia when they gave it, with the date.

## How it works

The short version of what goes on underneath. Link to other pages.

## Rules to keep

What must stay true when someone changes this, each with its reason.

## Waiting on Dazia

Choices made that Dazia has not confirmed. Leave the section out when there are none.

## Known gaps

What is missing, limited or untested. Leave the section out when there are none.

## Where it lives

The files, in backticks.

## Related

Links to the pages next to this one.
```

Tags: `dwe/screen`, `dwe/how-it-works`, `dwe/big-picture`, `dwe/decisions`, `dwe/reference`. Status: `on main`, or `partly built` when only some of it is there. `since` is the pull request that first added the part; `changed` is the last one that changed it, and is left out until one does.

## How pages are written

- Plain words, short sentences, as if said aloud. Dazia often listens rather than reads.
- Say who decided. "Dazia decided" and "Claude's choice, not confirmed" are different things, and the page must say which.
- Use DWE's names: Doom Scroll, Cast View, Workshop (see [[Glossary]]).
- Page names must be unique in the vault, and must not use `: ? * " < > | # ^ [ ]`, so they work on Windows and as links.
- Nothing private goes in: no real names, addresses, device names or folder paths from anyone's computer.
- Pictures are WebP, at most 1280 pixels wide, in `Pictures`. See [[Picture tool]].
- Inside a table, a link that shows other words is written with a backslash before the bar, or the table breaks.

## Why it is done this way

> [!quote] Dazia, 12 Dec 2026
> "I'd like to build a obsidian vault that has every aspect of dwe in it and it is explained what it does and why it's there"

Asked where it should live, in the repository or in their own Obsidian vault, Dazia chose the repository, so that each feature adds its own page when it merges. Many threads build DWE at once; without a rule and a test, the vault would be out of date within a day.

The check in `npm test` is Claude's addition, told to Dazia in the plan and not yet confirmed. See [[Waiting on Dazia]].

## Related

- [[How to use this vault]]
- [[How the work is done]]
- [[Tests]]
