---
tags:
  - dwe/screen
status: on main
since: PR 9
updated: 2026-12-12
---
# Campaign cards

A world's own screen. Its campaigns are a row of tall cards.

![[campaign-cards-desktop.webp]]

## What it does

The screen has three parts, top to bottom:

1. **The cards.** One per campaign: a symbol at the top, the name, the start of its description, and how many stories and chapters it holds. Pressing a card opens the campaign. Each card has an **Edit** button. The last card is **+ New campaign**.
2. **About this world.** The world's description, which the narrator is told in every chapter of this world.
3. **Lorebooks.** The books attached to this world, shared by every campaign in it. See [[Lorebook layers]].

**New and Edit** open the same form: name, a symbol to pick, description.

![[campaign-form-desktop.webp]]

**Deleting a campaign** is in that form. It asks first, and says how many stories and chapters go with it.

On a wide screen the cards wrap onto more rows. On a phone (700 pixels wide or less) the row swipes sideways inside itself:

![[campaign-cards-phone.webp]]

## Why it's there

Dazia asked for it by voice on 11 Dec 2026: a world's campaigns as "a row of tall, vertical cards side by side", each with a symbol at the top picked from a set of icons for now, the name and a short description, and clicking a card goes down into it. Their own picture on a card was to come later.

## How it works

- A campaign keeps only the **id** of its symbol. A campaign with none picked shows a plain banner, so campaigns made before symbols needed no converting. See [[Campaign symbols]].
- Making, renaming, describing and deleting a campaign all happen in the cards' own form.

## Rules to keep

- The page never scrolls sideways. The row of cards scrolls inside itself.
- A card's open button keeps the class `dwe-item-open`, like every list's "open this" button, so tests open an item the same way on any screen.
- Never rename or reuse a symbol's id. Saved campaigns point at it.

## Waiting on Dazia

- The symbols were drawn for the project instead of taken from an icon set. Which 52 there are.
- Sideways swipe on phones, wrapping on desktop.
- The cards come before the world's description.
- Edit as a button on each card.

## Known gaps

- You cannot yet use your own picture as a campaign's symbol.
- A card does not show the campaign's open chapter.
- Not tried on a real phone. See [[Not tried for real yet]].

## Where it lives

`src/campaignScreens.js` (the markup), `src/campaignActions.js` (what the buttons do), `campaigns.css`, `src/icons.js` (the symbols). The screen itself is drawn by `src/screens.js`.

## Related

- [[Worlds screen]]
- [[Campaign screen]]
- [[Campaign symbols]]
