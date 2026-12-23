/**
 * The D button: a small D at the edge of the screen, over SillyTavern's own
 * screen and over Dooms World Engine. Tapping it opens a short menu: open
 * the app, Worlds (the top, from however deep), the open chat in Cast
 * Chat, the Workshop, Settings, the prompt viewer while a chapter is in
 * play, back to where you were, and SillyTavern's own screen, for when
 * something breaks. It can be dragged along either edge and stays where it
 * was left, on this device. Three quick taps anywhere on a touch screen
 * open the same menu (`knock`; src/gestures.js says what a triple tap is),
 * even while the button itself is switched off.
 *
 * The first half is pure (what the menu offers, where the button comes to
 * rest). makeDButton is the only part that touches the page, and it is
 * handed the document and the window it works on.
 */

import { esc } from './html.js';

/** Where the button starts: the right edge, a fifth of the way down, clear of the top bars and of the message box. */
export const DEFAULT_PLACE = Object.freeze({ side: 'right', y: 0.2 });

/** How far the pointer must travel before a press is a drag and not a tap, in pixels. */
const DRAG_FROM = 8;

/**
 * A menu opened by a triple tap, and the last tap's own click. A phone
 * sends the click for a tap after the finger is up, sometimes a good part
 * of a second after, and by then the menu is open: if a line of it came
 * up under the finger, that click would press it. So for `FRESH_MS` the
 * menu can't be pressed at all (the click falls on the page under it, as
 * it would have), and for `NEAR_MS` a click within `NEAR_PX` of where the
 * taps landed presses nothing.
 */
const FRESH_MS = 400;
const NEAR_MS = 1000;
const NEAR_PX = 48;
/** Three taps while the menu is open put it away: the first does, as any press outside it does, and for this long the third does not bring it back. */
const QUIET_MS = 1500;

const clamp = (n, low = 0, high = 1) => Math.min(high, Math.max(low, n));

/** Where the button sits: which edge, and how far down as a part (0 to 1) of the way it can travel. */
export function normalizePlace(value) {
    const v = value && typeof value === 'object' ? value : {};
    return {
        side: v.side === 'left' || v.side === 'right' ? v.side : DEFAULT_PLACE.side,
        y: typeof v.y === 'number' && Number.isFinite(v.y) ? clamp(v.y) : DEFAULT_PLACE.y,
    };
}

/** The setting: only whether the button was switched off. */
export function normalizePrefs(value) {
    return { hidden: !!value && value.hidden === true };
}

/**
 * Where a button that was let go comes to rest: the nearer edge, at the height it was dropped.
 * @param {{ left: number, top: number, size: number }} box  where it was let go, on the screen
 * @param {{ width: number, highest: number, lowest: number }} room  the screen's width, and the button's top at y = 0 and at y = 1
 */
export function placeAt(box, room) {
    const travel = room.lowest - room.highest;
    return {
        side: box.left + box.size / 2 < room.width / 2 ? 'left' : 'right',
        y: travel > 0 ? Math.round(clamp((box.top - room.highest) / travel) * 1000) / 1000 : DEFAULT_PLACE.y,
    };
}

/** Where the menu leads: Worlds is the top of the app; the Workshop is the Characters screens, and opens on their list. */
export const LEADS_TO = Object.freeze({
    worlds: Object.freeze({ level: 'worlds' }),
    workshop: Object.freeze({ level: 'characters' }),
    settings: Object.freeze({ level: 'settings' }),
    adopt: Object.freeze({ level: 'adopt-chat' }),
    cast: Object.freeze({ level: 'chat' }),    // the chat SillyTavern has open, in Doom Scroll: the chapter in play, or an ordinary chat as it is (src/plainChat.js)
    prompt: Object.freeze({ level: 'prompt' }),    // the prompt viewer (src/promptViewScreens.js)
    notices: Object.freeze({ level: 'notices' }),    // the notification log (src/noticeLogScreens.js)
});

/** The screens that are Doom Scroll: a chapter's, and an ordinary chat's. */
const CAST_LEVELS = ['chapter', LEADS_TO.cast.level];

const WORKSHOP_LEVELS = ['characters', 'character', 'stats'];

/** Which of the menu's places a screen belongs to: 'workshop', 'settings', or '' for the rest of the app. */
export function placeOf(level) {
    if (level === 'settings') return 'settings';
    return WORKSHOP_LEVELS.includes(level) ? 'workshop' : '';
}

const BACK_TO = {
    chapter: 'Back to the chapter',
    story: 'Back to the story',
    campaign: 'Back to the campaign',
    world: 'Back to the world',
    character: 'Back to the character',
    lorebooks: 'Back to Lorebooks',
    lorebook: 'Back to the lorebook',
    'lore-entry': 'Back to the lorebook entry',
    chat: 'Back to the chat',
};

/** Screens the menu has a line of its own for, so "back" never needs to lead to them. */
const OWN_LINE = [LEADS_TO.worlds.level, LEADS_TO.adopt.level, LEADS_TO.prompt.level, LEADS_TO.notices.level];

/**
 * What the menu offers.
 * @param {object} now
 * @param {boolean} now.open          whether Dooms World Engine is up
 * @param {string} now.level          the screen it is on, or was left on (a route's level)
 * @param {object|null} now.cameFrom  the route the button led away from, when it took them to the Workshop or Settings from inside the app
 * @param {boolean} [now.chat]        whether SillyTavern has an ordinary chat open that could be made a chapter
 * @param {boolean} [now.cast]        whether SillyTavern has a chat open that Doom Scroll can show: a chapter in play, or an ordinary chat as it is
 * @param {boolean} [now.chapter]     whether the open chat is a chapter in play, so there is a prompt to look at
 * @returns {{ do: 'open'|'worlds'|'cast'|'adopt'|'prompt'|'notices'|'workshop'|'settings'|'back'|'own', label: string }[]}
 */
export function menuFor({ open, level = '', cameFrom = null, chat = false, cast = false, chapter = false }) {
    const here = open ? placeOf(level) : '';
    const items = [];
    if (!open) items.push({ do: 'open', label: 'Open Dooms World Engine' });    // where it was left
    if (level && level !== LEADS_TO.worlds.level) items.push({ do: 'worlds', label: 'Worlds' });    // the top, from any screen; left out where "open" or the screen itself is Worlds already
    if (cast && !(open && CAST_LEVELS.includes(level)) && !(cameFrom && CAST_LEVELS.includes(cameFrom.level))) items.push({ do: 'cast', label: open ? 'Back to the chat' : 'Show this chat in Doom Scroll' });    // left out in Doom Scroll itself, and where "back" leads to it already
    if (chat && !(open && level === LEADS_TO.adopt.level)) items.push({ do: 'adopt', label: 'Make this chat a chapter' });
    if (here && cameFrom) items.push({ do: 'back', label: BACK_TO[cameFrom.level] || 'Back to where you were' });
    if (here !== 'workshop') items.push({ do: 'workshop', label: 'Workshop' });
    if (here !== 'settings') items.push({ do: 'settings', label: 'Settings' });
    if (chapter && !(open && level === LEADS_TO.prompt.level)) items.push({ do: 'prompt', label: 'Prompt viewer' });    // only while a chapter is in play: that is whose prompt it shows
    if (!(open && level === LEADS_TO.notices.level)) items.push({ do: 'notices', label: 'Notifications' });    // SillyTavern's pop-ups, newest first: from anywhere, since an error is wanted most when something broke
    if (open) items.push({ do: 'own', label: 'Show SillyTavern\'s own screen' });    // the way back when something breaks: it stays up until the app is opened again
    return items;
}

/**
 * Where "back" should lead once the button has taken them from `from` to the Workshop or Settings.
 * @param {object|null} from      the screen they were on, or null when the app was not up
 * @param {object|null} cameFrom  what "back" led to before
 */
export function backAfter(from, cameFrom) {
    if (!from) return null;                           // from SillyTavern's own screen: nothing of ours to go back to
    if (OWN_LINE.includes(from.level)) return null;   // from Worlds, or from making a chat a chapter: the menu has a line for each
    if (!placeOf(from.level)) return from;            // from a world, a story, a chapter: that is where back goes
    if (cameFrom) return cameFrom;                    // from one of the menu's places to the other: back is still the first place
    return from.level === 'settings' || from.level === 'characters' ? null : from;    // from deep in the Workshop; its front page and Settings are in the menu already
}

export function menuHtml(items) {
    return items.map(item => `<button type="button" class="dwe-d-item" role="menuitem" data-do="${esc(item.do)}">${esc(item.label)}</button>`).join('');
}

const BUTTON = '<button type="button" class="dwe-d-button" aria-haspopup="menu" aria-expanded="false" aria-controls="dwe-d-menu" aria-label="Dooms World Engine" title="Dooms World Engine. Drag it to move it."><span class="dwe-d-face" aria-hidden="true">D</span></button>'
    + '<div class="dwe-d-menu" id="dwe-d-menu" role="menu" aria-label="Dooms World Engine" hidden></div>';

/**
 * @param {object} deps
 * @param {Document} deps.doc
 * @param {Window} deps.win
 * @param {{ get(): object|undefined, set(value: object): void }} deps.prefs   the setting, kept with the rest of the settings: { hidden }
 * @param {{ get(): object|null, set(value: object): void }} deps.place        where it sits, kept on this device only: { side, y }
 * @param {object} deps.host
 * @param {() => boolean} deps.host.isOpen   whether Dooms World Engine is up
 * @param {() => object} deps.host.route     the screen it is on
 * @param {() => void} deps.host.open        shows it, where it was left
 * @param {(route: object) => any} deps.host.go     takes it to a screen
 * @param {() => void} deps.host.own         puts it away for SillyTavern's own screen, and keeps that screen up
 * @param {() => boolean} [deps.host.chat]   whether SillyTavern has an ordinary chat open that could be made a chapter
 * @param {() => boolean} [deps.host.cast]   whether SillyTavern has a chat open that Doom Scroll can show
 * @param {() => boolean} [deps.host.chapter]   whether the open chat is a chapter in play
 * @param {() => number} [deps.now]   the clock, in milliseconds
 */
export function makeDButton({ doc, win, prefs, place, host, now = () => Date.now(), log = console }) {
    let wrap = null;
    let button = null;
    let menu = null;
    let spot = normalizePlace(place.get());
    let cameFrom = null;     // the route the button led away from, so the menu can offer the way back
    let drag = null;         // a press on the button: { id, x0, y0, dx, dy, moved, at }
    let skipClick = false;   // the click that ends a drag is not a tap
    let knocked = null;      // where and when a triple tap opened the menu: { x, y, at }
    let freshTimer = 0;
    let pressedAway = -Infinity;    // when a press outside last put the menu away

    const isShown = () => !normalizePrefs(prefs.get()).hidden;
    const menuOpen = () => !!menu && !menu.hidden;
    const run = (step) => Promise.resolve(step).catch(err => log.error('[Dooms World Engine] the D button could not do that', err));

    /** Puts the button where `spot` says, leaving the sums to the style sheet so it stays right when the screen changes size. */
    function settle() {
        wrap.style.left = '';
        wrap.style.top = '';
        wrap.dataset.side = spot.side;
        wrap.style.setProperty('--dwe-d-y', String(spot.y));
        delete wrap.dataset.dragging;
    }

    /** The button's top at the two ends of its travel, as the style sheet works them out on this screen. */
    function room() {
        wrap.style.left = '';
        wrap.style.top = '';
        wrap.style.setProperty('--dwe-d-y', '0');
        const highest = wrap.getBoundingClientRect().top;
        wrap.style.setProperty('--dwe-d-y', '1');
        const lowest = wrap.getBoundingClientRect().top;
        return { width: win.innerWidth, highest, lowest };
    }

    function closeMenu() {
        if (!menuOpen()) return;
        menu.hidden = true;
        menu.innerHTML = '';
        delete wrap.dataset.open;
        button.setAttribute('aria-expanded', 'false');
        knocked = null;
        if (freshTimer) { win.clearTimeout(freshTimer); freshTimer = 0; }
        delete menu.dataset.fresh;
        if (wrap.dataset.bare) {    // it was open with no button (a triple tap while the button is switched off): all of it goes again
            delete wrap.dataset.bare;
            wrap.hidden = !isShown();
        }
    }

    function openMenu(byKeyboard) {
        const open = host.isOpen();
        const level = (host.route() || {}).level || '';
        if (!open || !placeOf(level)) cameFrom = null;    // they have moved on since: there is nothing to go back to
        let chat = false;
        let cast = false;
        try { chat = !!(host.chat && host.chat()); cast = !!(host.cast && host.cast()); } catch (err) { log.warn('[Dooms World Engine] the open chat could not be read', err); }
        let chapter = false;
        try { chapter = !!(host.chapter && host.chapter()); } catch (err) { log.warn('[Dooms World Engine] the chapter in play could not be read', err); }
        menu.innerHTML = menuHtml(menuFor({ open, level, cameFrom, chat, cast, chapter }));
        if (!isShown()) { wrap.dataset.bare = 'true'; wrap.hidden = false; }    // the button is switched off: the menu alone, where the button would be
        const box = (wrap.dataset.bare ? wrap : button).getBoundingClientRect();
        wrap.dataset.drop = box.top + box.height / 2 > win.innerHeight / 2 ? 'up' : 'down';    // towards the middle of the screen, where there is room
        wrap.dataset.open = 'true';
        menu.hidden = false;
        button.setAttribute('aria-expanded', 'true');
        if (byKeyboard) menu.querySelector('button').focus();
    }

    function act(what) {
        closeMenu();
        if (what === 'open') {
            host.open();
        } else if (what === 'worlds') {
            cameFrom = null;
            if (!host.isOpen()) host.open();    // shown first, so the row of spheres is laid out on the page; both happen before the screen is painted
            run(host.go({ ...LEADS_TO.worlds }));
        } else if (what === 'workshop' || what === 'settings') {
            cameFrom = backAfter(host.isOpen() ? host.route() : null, cameFrom);
            run(host.go({ ...LEADS_TO[what] }));    // before it is shown, so the screen it was left on doesn't flash by
            if (!host.isOpen()) host.open();
        } else if (what === 'adopt' || what === 'cast' || what === 'prompt' || what === 'notices') {
            cameFrom = null;
            run(host.go({ ...LEADS_TO[what] }));
            if (!host.isOpen()) host.open();
        } else if (what === 'back') {
            const to = cameFrom;
            cameFrom = null;
            if (to) run(host.go(to));
        } else if (what === 'own') {
            cameFrom = null;
            host.own();
        }
    }

    function onDown(e) {
        if (e.button) return;    // the main button or a finger only
        const box = wrap.getBoundingClientRect();
        drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, dx: e.clientX - box.left, dy: e.clientY - box.top, size: box.width, moved: false, at: null };
        skipClick = false;
        try { button.setPointerCapture(e.pointerId); } catch { /* the press still works without it, as long as the pointer stays on the button */ }
    }

    function onMove(e) {
        if (!drag || e.pointerId !== drag.id) return;
        if (!drag.moved) {
            if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < DRAG_FROM) return;
            drag.moved = true;
            closeMenu();
            wrap.dataset.dragging = 'true';
        }
        drag.at = {
            left: clamp(e.clientX - drag.dx, 0, Math.max(0, win.innerWidth - drag.size)),
            top: clamp(e.clientY - drag.dy, 0, Math.max(0, win.innerHeight - drag.size)),
            size: drag.size,
        };
        wrap.style.left = `${drag.at.left}px`;
        wrap.style.top = `${drag.at.top}px`;
    }

    function onUp(e) {
        if (!drag || e.pointerId !== drag.id) return;
        const was = drag;
        drag = null;
        try { button.releasePointerCapture(e.pointerId); } catch { /* already let go */ }
        if (!was.moved) return;    // a tap: the click that follows opens the menu
        skipClick = e.type === 'pointerup';
        if (was.at) {
            spot = placeAt(was.at, room());
            try { place.set(spot); } catch (err) { log.warn('[Dooms World Engine] the D button\'s place was not kept', err); }
        }
        settle();
    }

    function onClick(e) {
        if (skipClick) { skipClick = false; return; }
        if (menuOpen()) closeMenu(); else openMenu(e.detail === 0);
    }

    function onMenuClick(e) {
        if (knocked && e.detail !== 0 && now() - knocked.at < NEAR_MS && Math.hypot(e.clientX - knocked.x, e.clientY - knocked.y) <= NEAR_PX) return;    // the triple tap's own late click
        const item = e.target.closest('[data-do]');
        if (item) act(item.dataset.do);
    }

    /**
     * Three quick taps landed on the screen at `point` (src/gestures.js): the menu opens as a press of the
     * button opens it, and three more put it away. Answers whether anything was done.
     */
    function knock(point) {
        if (!wrap) return false;
        if (menuOpen()) { closeMenu(); return true; }
        if (now() - pressedAway < QUIET_MS) return false;    // the first of these taps put the menu away: the third doesn't bring it back
        openMenu(false);
        knocked = { x: Number(point && point.x) || 0, y: Number(point && point.y) || 0, at: now() };
        menu.dataset.fresh = '';
        freshTimer = win.setTimeout(() => { freshTimer = 0; delete menu.dataset.fresh; }, FRESH_MS);
        return true;
    }

    /** Up and Down walk the menu, as in any menu. */
    function onMenuKey(e) {
        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
        const items = Array.from(menu.querySelectorAll('button'));
        const at = items.indexOf(doc.activeElement);
        e.preventDefault();
        items[(at + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length].focus();
    }

    /** A press anywhere else puts the menu away. */
    function onPagePress(e) {
        if (!menuOpen() || wrap.contains(e.target)) return;
        closeMenu();
        pressedAway = now();
    }

    /** Escape puts the menu away, and only that: the app underneath stays up. */
    function onPageKey(e) {
        if (e.key !== 'Escape' || !menuOpen()) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        closeMenu();
        button.focus();
    }

    /** Shows or hides the button as the setting stands. */
    function refresh() {
        if (!wrap) return;
        const shown = isShown();
        closeMenu();    // with or without the button, the menu starts shut: one opened without it would otherwise keep standing alone
        wrap.hidden = !shown;
    }

    return {
        /** Adds the button to the page. Safe to call again. */
        mount() {
            if (wrap) return;
            wrap = doc.createElement('div');
            wrap.id = 'dwe-d';
            wrap.dataset.noSwipe = '';    // a finger dragging the button is not a sideways swipe (src/gestures.js)
            wrap.innerHTML = BUTTON;
            button = wrap.querySelector('.dwe-d-button');
            menu = wrap.querySelector('.dwe-d-menu');
            button.addEventListener('pointerdown', onDown);
            button.addEventListener('pointermove', onMove);
            button.addEventListener('pointerup', onUp);
            button.addEventListener('pointercancel', onUp);
            button.addEventListener('lostpointercapture', onUp);    // the browser took the press away: it ends where it was
            button.addEventListener('click', onClick);
            menu.addEventListener('click', onMenuClick);
            menu.addEventListener('keydown', onMenuKey);
            doc.addEventListener('pointerdown', onPagePress, true);
            win.addEventListener('keydown', onPageKey, true);    // on the window, so it hears Escape before the app's own listener does
            settle();
            refresh();
            doc.body.appendChild(wrap);
        },
        refresh,
        knock,
        /** Whether three taps now belong to the menu: it is open, or the first of them just put it away (src/clearView.js asks). */
        busy: () => !!wrap && (menuOpen() || now() - pressedAway < QUIET_MS),
        /** The phone's Back (src/phoneBack.js): puts the menu away when it is open. False: it was not. */
        back() {
            if (!menuOpen()) return false;
            closeMenu();
            return true;
        },
        /** For the Settings screen. */
        view: () => ({ on: isShown(), side: spot.side }),
        setShown(shown) {
            prefs.set({ ...normalizePrefs(prefs.get()), hidden: !shown });
            refresh();
        },
        /**
         * Moves it to the left or the right edge without a drag. On some phones a swipe
         * in from the edge of the screen is the system's "back", so a drag across can't be the only way.
         */
        setSide(side) {
            spot = normalizePlace({ ...spot, side });
            try { place.set(spot); } catch (err) { log.warn('[Dooms World Engine] the D button\'s place was not kept', err); }
            if (wrap) { closeMenu(); settle(); }
        },
    };
}
