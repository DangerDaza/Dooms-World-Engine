/**
 * Replies when the phone locks: the three parts put together and wired to
 * SillyTavern and the page.
 *
 *   src/keptReplies.js  replies are asked for through the server plugin and
 *                       carried on after a lost connection
 *   src/pickup.js       a reply that outlived its page is picked up when
 *                       its chat is next opened
 *   src/awake.js        the screen is kept awake while a reply is written
 *
 * Nothing here knows SillyTavern or the browser directly: `st` is
 * src/sillytavern.js and `page` is pageOf(window).
 */

import { makeKeeper } from './keptReplies.js';
import { makePickup } from './pickup.js';
import { makeAwake } from './awake.js';
import { watchAnswers } from './replyAnswers.js';
import { plainPictureErrors } from './pictureAnswers.js';

/** The person's two switches; both on unless switched off. */
export const normalizePrefs = (raw) => ({ keep: !(raw && raw.keep === false), awake: !(raw && raw.awake === false) });

/** What this module asks of the browser page, from its window. */
export function pageOf(win) {
    const doc = win.document;
    const real = win.fetch.bind(win);
    return {
        fetch: real,
        /** Every `fetch` the page makes from now on goes through `fn`. */
        setFetch(fn) { win.fetch = fn; },
        origin: win.location.origin,
        wakeLock: win.navigator.wakeLock,
        visible: () => doc.visibilityState === 'visible',
        /** Calls `fn` whenever the page is back: shown again, restored, or online again. */
        onBack(fn) {
            doc.addEventListener('visibilitychange', () => { if (doc.visibilityState === 'visible') fn(); });
            win.addEventListener('pageshow', (e) => { if (e.persisted) fn(); });
            win.addEventListener('online', fn);
        },
        /** An id for this browser that outlives a reload, so a reply is only picked up where it was asked for. */
        browserId() {
            const make = () => Array.from(win.crypto.getRandomValues(new Uint8Array(9)), b => b.toString(36).padStart(2, '0')).join('');
            try {
                let id = win.localStorage.getItem('dwe-browser');
                if (!id) { id = make(); win.localStorage.setItem('dwe-browser', id); }
                return id;
            } catch { return make(); }
        },
        /** An id for this tab that outlives a reload of it, so a page can tell a reply was asked for by the page it replaced. */
        tabId() {
            try {
                let id = win.sessionStorage.getItem('dwe-tab');
                if (!id) { id = Array.from(win.crypto.getRandomValues(new Uint8Array(9)), b => b.toString(36).padStart(2, '0')).join(''); win.sessionStorage.setItem('dwe-tab', id); }
                return id;
            } catch { return ''; }
        },
        typing: () => { const box = doc.getElementById('send_textarea'); return Boolean(box && box.value); },
        /** Puts text on the clipboard; null where the browser doesn't allow a page to (plain http from another device). */
        copy: win.navigator.clipboard && typeof win.navigator.clipboard.writeText === 'function'
            ? (text) => win.navigator.clipboard.writeText(text)
            : null,
    };
}

/**
 * @param {object} deps
 * @param {object} deps.st      src/sillytavern.js
 * @param {object} deps.page    pageOf(window)
 * @param {{ get(): object|undefined, set(value: object): void }} deps.prefs  where the two switches are kept
 * @param {(text: string) => void} [deps.say]  a short passing notice to the person
 * @param {object} [deps.fails]  the watch that works out why a reply failed (src/replyFails.js): it is told what each reply's request was answered
 */
export function makeReplies({ st, page, prefs, say = () => {}, log = console, fails = null }) {
    const read = () => normalizePrefs(prefs.get());
    let pickup = null;

    const keeper = makeKeeper({
        fetchFn: page.fetch,
        headers: () => st.headers(),
        on: () => read().keep,
        tag: () => (pickup ? pickup.take() : null),
        origin: page.origin,
        notify: {
            back: () => say('Picked the reply back up where it left off.'),
            broken: () => say('Replies can\'t be kept going right now, so they are being sent the usual way. Settings in Dooms World Engine says more.'),
        },
        log,
    });
    pickup = makePickup({
        st, keeper, browser: page.browserId(), tab: typeof page.tabId === 'function' ? page.tabId() : '', typing: page.typing, log,
        notify: {
            pickedUp: () => say('A reply was still being written while you were away. Picking it up.'),
            elsewhere: (chatName) => say(`A reply was still being written while you were away. Open the chat "${chatName}" to pick it up.`),
        },
    });
    const awake = makeAwake({ wakeLock: page.wakeLock, visible: page.visible, on: () => read().awake, log });

    // What answers a reply's request is noted on its way back to SillyTavern, for when the reply fails (src/replyAnswers.js).
    // A tunnel's page in answer to a picture's request is put into words before SillyTavern shows it (src/pictureAnswers.js).
    page.setFetch(plainPictureErrors(fails ? watchAnswers(keeper.fetch, { fails, origin: page.origin }) : keeper.fetch, { origin: page.origin }));
    // From when the request leaves, not from when the reply is first asked for: SillyTavern says a reply
    // has ended only once its request has left, and the screen must not be held awake for one that never did.
    st.onGeneration('afterData', (data, dryRun) => { if (!dryRun) awake.hold(); });
    st.onGeneration('ended', () => awake.letGo());
    st.onGeneration('stopped', () => awake.letGo());
    page.onBack(() => { keeper.wake(); awake.shown(); });
    keeper.check();
    pickup.look();      // a reply may have outlived the page that asked for it

    return {
        /** What the Settings screen shows. */
        view() {
            const p = read();
            return { keep: { on: p.keep, state: keeper.state(), pictures: keeper.pictures() }, awake: { on: p.awake, supported: awake.supported() } };
        },
        setKeep(on) { prefs.set({ ...read(), keep: Boolean(on) }); },
        setAwake(on) { prefs.set({ ...read(), awake: Boolean(on) }); if (!on) awake.letGo(); },
        /** Asks SillyTavern again whether the server plugin is there. */
        recheck: () => keeper.check(true),
    };
}
