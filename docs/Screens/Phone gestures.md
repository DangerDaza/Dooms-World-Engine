---
tags:
  - dwe/screen
status: on main
since: PR 44
updated: 2026-12-19
---
# Phone gestures

Three things a finger can do on a phone. A swipe from the left brings the Cast View in as the whole screen. A swipe from the right brings in the Atlas's page. Three quick taps in Doom Scroll slide away everything but the chat, and three more bring it back; on any other screen they open the D button's menu.

![[cast-view-full-phone.webp]]

## What it does

**Swipe from the left: Cast View, the whole screen.** In a chapter, on a phone, put a finger anywhere on the chat and swipe from left to right. The Cast View slides in from the left edge, following your finger, and fills the screen under SillyTavern's top bar.

- At the top is the scene: the time, the date, the weather and the place.
- Under it, every character in the scene has a large card: their picture, their name, and what the tracker last said of them. That is their mood, what they are doing, what they are wearing and what they are thinking.
- Scroll down through the cards. Tap one and its sheet opens, the same sheet a face in the row opens. **+ Bring in** is at the top.
- To go back to the chat, swipe back to the left, press **✕**, press the phone's Back, or press Escape.

The row of faces above the message box stays as it was. The page is the same Cast View, with room to read it. See [[Cast View]].

**Swipe from the right: the Atlas.** Swipe from right to left and a page slides in from the right edge. It names the world and says the Atlas is not built yet. The real Atlas (the world's map, its places, who is where) will go in that same spot. To go back, swipe back to the right, press **✕**, or press Escape.

![[atlas-page-phone.webp]]

**Three quick taps in Doom Scroll: only the chat.** Tap three times, quickly, on one spot of the chat, and everything but the chat slides away: SillyTavern's top bar, the chapter's own bar (its name, the crumbs, the tool buttons and ⋯), the [[Cast View]] and the [[D button]]. The chat grows smoothly into the room they leave, over about a third of a second, so nothing pops in or out. The message box stays, so you can keep playing (Dazia's pick on a card). A tool's open drawer and the ⋯ options are shut as it goes.

Three more taps bring it all back, sliding the same way. So do the phone's Back and Escape. Leaving Doom Scroll for any other screen brings it back too, so you never come back to a chat with its bars missing. The same works in an ordinary chat in Doom Scroll, and on a wide touch screen, where the Cast View column slides off to the left.

![[cleared-phone.webp]]

**Three quick taps anywhere else: the D button's menu.** On every other screen of DWE's, and over SillyTavern's own screen, three quick taps open the D button's menu, as if you had pressed the D. That works while the D button is switched off too: the menu then comes up alone, where the button would be. Three more taps put it away. With the chat cleared, the D menu is two steps away: three taps bring the D button back, and a press of it opens the menu. While the menu is open, three taps only put it away; they never clear the chat.

**What does not count.**

- Taps on a button, a link or a text box are that thing's own, and so are taps inside one of SillyTavern's drawers, menus or popups. Three taps in the message box put the cursor there, as always.
- A swipe never starts on the message box (a finger there moves the cursor), on anything that scrolls sideways by itself, or on a panel that is open over the chat.
- A finger that rests first and then moves is selecting words, not swiping.
- Scrolling up and down is the chat's own.
- A mouse does none of this. Three clicks select a paragraph, and a drag selects words.

**The fine print.**

- A swipe may start anywhere on the chat, on the chapter's header or on the row of faces. It does not have to start at the very edge of the screen.
- The page follows the finger. Let go less than a third of the way across and it falls back. A short quick flick is enough to carry it through.
- One page at a time. From the Cast View to the Atlas is two swipes: back to the chat, then on.
- The swipes are for a chapter, on a screen under 1000 pixels wide. A wide screen already has the Cast View beside the chat. A finished chapter has both pages. An ordinary chat has neither. See [[Ordinary chats in Doom Scroll]].
- [[Settings]], under Phone and controls, has a switch for the triple tap and a switch for the swipes. Both are on to start with. Beside them is the switch for the [[Back button]].

## Why it's there

Dazia asked for all three on 13 Dec 2026, by voice.

> [!quote] Dazia, 13 Dec 2026
> "I want a swipe from the left side of the phone screen to bring forward the [present] characters panel to a full screen view that you can scroll through and I want a swipe from the right to open up the Atlas from Des which we haven't built yet but I want it there nonetheless"

> [!quote] Dazia, 13 Dec 2026
> "And I want the three taps to open the d menu like project Longshot but yes that's good"

Six days later Dazia asked for the triple tap to do something else in the chat, and for it to move smoothly:

> [!quote] Dazia, 19 Dec 2026
> "Also let's change the triple tap to hide all UI elements minus the chat and then to show all UI elements. That includes the D button and the two bars at the top including the silly tavern bar"

> [!quote] Dazia, 19 Dec 2026
> "I'd like there to be a nice animation between the transition instead of just like a glitchy appearing out of nowhere"

Shown the first plan, Dazia chose on a card: **"Build it, swipe from anywhere"**. The other choice was a swipe that only counts from the very edge of the screen.

Why from anywhere: a phone keeps the edge of the screen for itself. On an iPhone a swipe in from the edge is the browser's own back and forward. On Android it is the system's Back. A page cannot switch either off. So a swipe that had to start at the edge would fight the phone every time.

The row of faces on a phone shows who is there and nothing more. The whole-screen page is where what the tracker knows can be read without opening one sheet after another.

The Atlas page is there before the Atlas is, because Dazia wants the way to it already in the hand.

## How it works

- **One listener for the whole page** tells a tap, a triple tap and a sideways swipe apart. It knows nothing of what a gesture opens. It is handed two things to call: one for a triple tap, one for a swipe. So the screens can be laid out anew without touching it.
- **It only listens.** It never holds a scroll up and never takes a touch away from the page.
- **The triple tap's numbers are Long Shot's.** Each tap is a press shorter than 350 milliseconds that moved less than 12 pixels. Each comes no later than 450 milliseconds after the one before. All three land within 48 pixels of the first. DES's Long Shot was read for how its triple tap feels; the code here was written fresh. See [[Ground rules]].
- **The last tap's late click.** A phone sends the click for a tap after the finger is up, sometimes most of a second later. By then the menu is open, and a line of it may be under the finger. So for the first 400 milliseconds the menu cannot be pressed at all, and for a second a click that lands where the taps did presses nothing. Long Shot learned this the hard way.
- **The cleared view is one mark on the page** and nothing else: no setting, nothing saved. Whenever Doom Scroll is left, the part that hides SillyTavern takes the mark off, so everything is back. Each part slides by its own size, measured at the moment of the taps, and the slide only runs for that moment, so opening a chapter never slides anything. A phone set to reduce motion gets no slide, only the change.
- **The two pages** are moved by one small part that knows only "a page from the left, a page from the right". The Cast View hands it the left page. The Atlas hands it the right.
- **The Cast View is not drawn twice.** The whole-screen page is the same panel as the row of faces, marked as a page and laid out by its sheet. The same cards are changed in place, and they keep step with a reply while it is written, as the row does.
- **The Atlas's page** joins the chapter the way every part inside a chapter does, with no button in the header. See [[Parts inside a chapter]].
- **A page from the right stands in a frame that cuts off what is outside the screen.** Without it, a page waiting off the right edge made a phone's browser lay the whole of SillyTavern out twice as wide. A page off the left edge does no such thing.
- **SillyTavern's own swipe gesture is not set off.** SillyTavern can swipe the last reply to another version. It only listens inside its own chat area, which is hidden behind Doom Scroll. The test in a real SillyTavern checks that no new version is asked for.
- The pages stand under SillyTavern's top bar and under its drawers, like the rest of Doom Scroll. See [[How chats open]].

## Rules to keep

- **The gesture listener knows nothing of the layout.** A new layout changes what a swipe opens, in the one place the listener is wired up. It does not change the listener.
- **The listener stays passive.** It must never stop a scroll or cancel a touch.
- **A page from the right keeps its clipping frame.** Take the frame away and a phone's whole screen doubles in width.
- **Nothing marks the chapter's frame from the style sheet.** The frame is marked from script while the page is up, for the same reason as in [[Cast View]]: a sheet rule that looks inside the chat slows every reply.
- **A side page is placed from the bottom of SillyTavern's top bar,** never from the top of the screen, and is never lifted over SillyTavern's drawers.
- **Taps on anything that can be pressed never count** towards a triple tap. A new kind of pressable thing must be recognised as one.
- **The menu takes no press right after a triple tap opens it.** Keep the two guards.
- **The cleared view keeps nothing.** It is one mark on the page that leaving Doom Scroll takes away; never make it a setting that could leave someone stuck with no bars after a reload.
- **The slide runs only while it is asked for,** never on a reply being written and never when a chapter opens.
- **Reading the tracker's lines onto a card uses the same source as the sheet,** so a card and its sheet can never disagree.
- **The real Atlas goes inside the page that is there.** The page's frame, its head and its ✕ stay.
- **Tests use a real finger:** touches sent through the browser itself, not made up in the page. That is how the doubled screen was found. See [[Tests]].

## Waiting on Dazia

- **Only on a screen under 1000 pixels wide.** A tablet held sideways gets no swipes, because the Cast View is already beside the chat there.
- **The row of faces stays** above the message box. The whole-screen page is a second way to see the same thing, not a replacement.
- **What a large card shows:** picture, name, and the lines the tracker keeps (mood, doing, wearing, thinks, and any of your own). No stats and no description: those are on the sheet a tap opens.
- **The words on the Atlas's page.**
- **Both gestures are on from the start,** each with its own switch.
- **Three taps clear only Doom Scroll.** On every other screen, and over SillyTavern's own, they still open the D menu, since there is no chat there to clear.
- **Back and Escape bring the cleared parts back,** as well as three more taps.
- **Three taps open the menu even while the D button is switched off.** The plan said so; it is worth saying again, since "off" then means "no button", not "no menu".
- **Three more taps put the menu away.**
- **No way to these two pages without a swipe.** There is no button for them, so a mouse cannot open them. The plan said a desk gets nothing new.
- **One page at a time.** Going from the Cast View straight to the Atlas takes two swipes.

## Known gaps

- **Not tried on a real phone.** Not on an iPhone, not on Android, not through the tunnel. In particular: how it sits beside each phone's own edge swipe. See [[Not tried for real yet]].
- **A tap right after a fast flick can be swallowed.** For about half a second after a finger is lifted while still moving fast, the browser itself sends no click, the same way a tap stops a list that is still rolling. So ✕ pressed at once after a quick flick may need a second press. A slower swipe has no such pause.
- **The Atlas is only a page that says it is not built.**
- **With DES's Long Shot build installed beside DWE,** three taps open both menus: DES has a triple tap of its own. Switch one of them off.
- **The D button's tab sits over the right edge of the page,** as it does over the chat.
- **The cleared view's slide was not seen on a real phone.** It was checked in a real SillyTavern 1.19.1 at a phone's size, where its top bar slides away too.
- **With the D button switched off, three taps in Doom Scroll no longer open the D menu.** It is then reached from SillyTavern's own extensions menu, or by leaving Doom Scroll.

## Where it lives

`src/gestures.js` (what a tap, a triple tap and a swipe are, and the one listener), `src/sidePages.js` (the two pages and how they slide), `side-pages.css` (their sheet, and the Atlas page's look), `src/atlasScreens.js` and `src/atlasPage.js` (the Atlas's page: its markup, and the tool that puts it in a chapter), `src/gestureScreens.js` (the two Settings sections), `src/castView.js`, `src/castViewScreens.js` and `cast-view.css` (the Cast View as a whole-screen page), `src/clearView.js` and `clear-view.css` (three taps in Doom Scroll: what they mean, and the slide), `src/dButton.js` (the menu opened by three taps), `index.js` (wires the listener to the menu and the pages), `test/support/touch.mjs` (the finger the tests use).

## Related

- [[Back button]]
- [[Cast View]]
- [[D button]]
- [[Settings]]
- [[Chapter view]]
- [[Parts inside a chapter]]
- [[Coming next]]
