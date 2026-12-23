---
tags:
  - dwe/how-it-works
status: on main
since: PR 6
changed: PR 35
updated: 2026-12-16
---
# Picture tool

Two small tools that take pictures of DWE's screens: one for looking at the look, one for this vault.

## What it does

**Pictures of every screen** (`test/support/shots.mjs`). Fills a stand-in SillyTavern with a made-up library (three worlds, six characters with drawn stand-in portraits, lorebooks, a chapter with a chat) and saves a picture of each screen, once at desktop size and once at phone size.

```
node test/support/shots.mjs
```

It can also show another accent, try one changed colour without editing the theme, put a "before" set beside an "after" set, add hundreds of made-up characters to see the [[Workshop]] as full as a real library, or take the pictures inside a real SillyTavern so SillyTavern's own styles are on the page too.

**The vault's pictures** (`test/support/vaultPictures.mjs`). Runs the tool above, takes four more pictures it does not reach (the D button's menu, the Make this chat a chapter screen, and a reply that failed in Doom Scroll at a desk and on a phone), and saves each as a small picture in this vault's `Pictures` folder.

```
node test/support/vaultPictures.mjs
node test/support/vaultPictures.mjs worlds-desktop settings-desktop
```

With names, only those pictures are retaken.

Some pictures only a phone has: the Cast View as the whole screen, the Atlas's page, and the menu opened by three taps. For those the tool swipes and taps with a finger sent through the browser itself. See [[Phone gestures]].

Three pictures are taken inside a real SillyTavern, because SillyTavern's own top bar or chat screen is what they show: the two on [[How chats open]] of Doom Scroll under the bar, and the one of SillyTavern's own screen. They need a SillyTavern folder named in `DWE_ST_DIR`. Without one they are left as they are when every picture is retaken, and asking for one of them by name says what is missing.

## Why it's there

- The first tool was made with the dark theme, so a change to the look can be seen on every screen at once instead of clicking through them. It is also the way to catch SillyTavern's styles leaking in. See [[Theme and accent]].
- The second was made with this vault. A page about a screen is far easier to follow with the screen beside it, and pictures only stay true if retaking them is one command. See [[Keeping this vault current]].

## How it works

- The pictures are of a made-up library, so nothing of anyone's own worlds or characters appears in them.
- The vault's pictures are shrunk to half size (1,280 pixels wide for desktop, 585 for a phone) and saved as WebP, which keeps each to a few tens of kilobytes. All of them together are about 1 MB.
- The vault tool's list says which of the first tool's pictures each vault picture is made from. A new picture for the vault is a line in that list.
- The Workshop's front screen is taken with 60 more made-up characters, so its tiles show as they do in a full library. The vault tool keeps a short list of the pictures taken that way.
- The reply written for the chapter's pictures is made on a small context (1,000 tokens), so the [[Prompt viewer]]'s picture has something cut short and something left out to show.
- The stand-in page has a plain strip labelled "SillyTavern's top bar" where SillyTavern has its row of buttons. Pictures of a chapter taken on the stand-in show that strip above Doom Scroll. The vault tool keeps a second short list for the pictures that must show the real bar.

## Rules to keep

- Retake only the pictures a change touched, by naming them. A picture taken again is never the same file byte for byte, even when nothing on it moved, and retaking all of them would swell the repository for nothing.
- A picture in the vault stays under 200 KB, and every picture is used by a page. The tests check both.
- The pictures show a made-up library, never real data.

## Where it lives

`test/support/shots.mjs`, `test/support/vaultPictures.mjs`, and the stand-in page they use, `test/support/standIn.mjs`.

## Related

- [[Tests]]
- [[Keeping this vault current]]
