---
tags:
  - dwe/big-picture
status: on main
updated: 2026-12-12
---
# How the work is done

How DWE gets built, so the history of the repository makes sense.

## Alpha

DWE is in alpha. The top bar shows an **Alpha** tag beside the name.

> [!info] Standing rule (Dazia, 11 Dec 2026)
> Until Dazia says beta, every DWE pull request is merged into main as soon as its work is done, without waiting to be told. Pull requests are still opened, not straight pushes, so there is a record.

When the stage changes, the word in the tag is changed in one place (`STAGE` in `src/screens.js`), or emptied for no tag.

## Many threads at once

Dazia asked on 10 Dec 2026 for the work to be split into parallel threads. Each piece of work runs in its own thread, on its own branch, and ends in its own pull request. See [[Pull requests]] for what each one added.

So that threads do not trip over each other:

- Fetch and merge `main` before every push.
- Keep changes to the shared files small and additive: `index.js`, `src/app.js`, `src/screens.js`, `style.css`, and the stand-in page at the top of `test/browser.test.mjs`.
- Put the real work in new modules and new test files.
- A browser test for a new section can bring its own small stand-in page.

## Before every push

`npm test`. See [[Tests]]. There is no automatic check on GitHub: the thread that pushes runs the tests.

## Plans, choices and your answers

- A thread says what it plans before it builds, and asks where something is truly open.
- You are often away or listening by voice. So a thread does not stop to wait: it goes with the most likely reading, says which one it chose, and writes the choice down as not confirmed.
- Those choices are collected on [[Waiting on Dazia]]. What you have decided is on [[Decision log]].
- A step that cannot be undone still waits for you.

## What "done" means for a feature

1. It works, and `npm test` passes.
2. Its page in this vault is written or updated. See [[Keeping this vault current]].
3. Its pull request is merged into main.
4. What has only been tried in the workshop, and not on your own SillyTavern or phone, is listed on [[Not tried for real yet]].

## Related

- [[Ground rules]]
- [[Coming next]]
