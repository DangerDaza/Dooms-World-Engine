---
tags:
  - dwe/vault
updated: 2026-12-12
---
# How to use this vault

## Opening it

1. In Obsidian, choose **Open folder as vault**.
2. Pick the `docs` folder of Dooms World Engine.
   - If DWE is installed in SillyTavern, that is `data/default-user/extensions/Dooms-World-Engine/docs` inside SillyTavern's folder (`default-user` is your user's folder there; if DWE was installed for all users it is `public/scripts/extensions/third-party/Dooms-World-Engine/docs`). This copy updates whenever the extension updates.
   - If you have your own clone of the repository, pick its `docs` folder.
3. Start at [[Home]].

Nothing needs installing. The vault uses only what Obsidian has built in: links between notes, pictures, callouts, properties, diagrams and one canvas ([[DWE map.canvas|the map]]).

## Finding things

- **By what you see:** the table of screens on [[Home]].
- **By a file's name:** [[File map]] lists every file and links to the page that explains it.
- **By a word:** [[Glossary]].
- **By what you decided:** [[Decision log]].
- **By what still needs your answer:** [[Waiting on Dazia]].
- **Graph view** shows how the pages link. Every page carries a tag for its group (`dwe/screen`, `dwe/how-it-works`, `dwe/decisions`, `dwe/reference`, `dwe/big-picture`), which you can give colours in the graph's settings.

## How a page is laid out

Every page about a part of DWE has the same sections, so you always know where to look:

- **What it does**: what you see and what happens.
- **Why it's there**: the reason, in your own words where you gave one.
- **How it works**: the short version of what goes on underneath.
- **Rules to keep**: what must stay true when someone changes it.
- **Waiting on Dazia**: choices made for you that you have not confirmed.
- **Known gaps**: what is missing or untested.
- **Where it lives**: the files.

At the top of each page, `status` says whether the part is on main, and `updated` says when the page was last brought up to date.

## Your own notes

> [!warning] Don't edit these pages in the copy inside SillyTavern
> SillyTavern updates an extension with git. If a page that came with DWE has been changed on your computer, the update can stop with an error. Reading is always safe.

Put your own notes in a folder called `My notes` inside the vault. Git is told to ignore that folder, so:

- an update never touches or overwrites what you write there, and
- what you write there never blocks an update.

Your notes can link to any page here in the usual way.

Obsidian's own settings folder (`.obsidian`) is ignored the same way, so your layout, theme and plugins stay yours.

## When something here is wrong

A page that disagrees with what DWE really does is a bug in the vault. Tell any thread working on DWE, and it will be fixed like any other bug. See [[Keeping this vault current]].
