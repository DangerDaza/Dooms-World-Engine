---
tags:
  - dwe/screen
status: on main
since: PR 70
updated: 2026-12-22
---
# Notification log

Every pop-up SillyTavern shows, kept after it is gone, newest at the top.

## What it does

SillyTavern says a lot in small pop-ups at the top of the screen (it calls them "toasts"): an error from the AI service, a warning that the context is full, a word that something was saved. They are gone in a few seconds, and often before you have read them. The notification log keeps every one.

**How to open it.** Two ways:

- the D button's menu: **Notifications**, on every screen, and on SillyTavern's own screen too;
- Settings, under Your data: **Open notifications**.

**What is on it.** One card for each pop-up, the newest at the top. Each card has a tag for its kind (**Error**, **Warning**, **Info** or **Done**), the time it came, and the whole message. A pop-up from an earlier day says which day. Errors are red all over, so they stand out; the others carry their colour on the edge and the tag. When the same pop-up comes again within ten seconds, its card counts it (×3) instead of filling the list with copies.

**Buttons.** **Copy all** puts the whole list on the clipboard as text, newest first, with the day and time of each, ready to paste into a message. **Clear** asks first, then empties the list.

While the log is up, a new pop-up shows at the top at once, unless you are being asked about Clear.

The last 200 are kept in the browser, so a reload keeps them. That matters on a phone, which reloads the page whenever it likes.

## Why it's there

> [!quote] Dazia, 22 Dec 2026
> "We also need to bring over the notification log from Des and we needed to be the most recent at the top"

DES had a notification log, with Copy All and Clear. When something goes wrong, the pop-up that said why is usually gone before anyone thinks to read it. With the log, the words are still there to read again or send to whoever is fixing it. DWE's log was written fresh from what DES's did. DES put the newest at the bottom; here it is at the top, as Dazia asked.

## How it works

- As soon as DWE starts, it listens to SillyTavern's four kinds of pop-up. Each one is written down and then shown exactly as SillyTavern asked: nothing about a pop-up changes, and nothing here can stop one.
- A pop-up that carries HTML is kept as plain words. A very long one is kept to its first 4,000 letters.
- The list is kept in this browser only. It is never sent anywhere and never goes into a world's file.

## Rules to keep

- A pop-up is never changed or held back. The log only writes down what SillyTavern shows.
- Newest at the top, on the screen and in what Copy all copies.
- Clear asks first, like every delete.
- It is a screen of the app like any other: it has a breadcrumb, and the D button's Worlds line leads up from it. On a phone, Back leads to the chat.

## Waiting on Dazia

Claude's choices, told to Dazia in the plan and not confirmed:

- **It is a screen of its own**, opened from the D button's menu on every screen and from Settings > Your data. DES opened it from its settings only.
- **It is kept across a reload**, the last 200. DES kept it until the page went away.
- **The same pop-up within ten seconds is counted on one card.**
- **No red dot on the D button** when a new error comes in. Asked, and not answered yet.

## Known gaps

- Pop-ups shown before DWE has started are not caught.
- The list is kept in one browser: what the phone caught is not in the log on the desk.
- Not tried in Dazia's own SillyTavern or on a real phone. See [[Not tried for real yet]].

## Where it lives

`src/noticeLog.js` (listening and the list), `src/noticeLogScreens.js` (the markup), `src/noticeLogActions.js` (its buttons), `notices.css` (its sheet).

## Related

- [[D button]]
- [[Settings]]
- [[When a reply fails]]
- [[Prompt viewer]]
