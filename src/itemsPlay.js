/**
 * Items in play: keeps a campaign's items in line with the open chapter's
 * chat, puts what is carried on the chapter in play (for the prompts), and
 * makes the changes the Items panel asks for.
 *
 * It touches nothing of SillyTavern's itself: it is handed the chapter in
 * play (src/play.js), the open chat (`st.chat`), the item files
 * (src/itemStore.js) and the settings.
 *
 * When the items are brought in line (`settle`):
 * - each time the chapter in play is read: its chat opening, before every
 *   reply (so the list the narrator is given is right, and a reply being
 *   asked for again has already given its changes back), and on refresh;
 * - when a reply is finished, and after a message was edited, deleted or
 *   swiped.
 * Every one of them is the same step (`reconcile` in src/items.js), so the
 * order they come in doesn't matter.
 */

import { STASH, normalizeItemPrefs, slotsOf, reconcile, makeHolderFinder, stacksOf, emptyItems, putItem, setItem, removeItem, moveItem, changeText, PACK_SIZES, STASH_SIZES } from './items.js';
import { saidIn, makeChangeReader } from './itemMarks.js';

/** After these the newest reply is whole. */
const FINISHED = ['MESSAGE_RECEIVED', 'GENERATION_ENDED', 'GENERATION_STOPPED'];
/** After these a message may say something else, or be gone. */
const CHANGED = ['MESSAGE_EDITED', 'MESSAGE_UPDATED', 'MESSAGE_DELETED', 'MESSAGE_SWIPED', 'MESSAGE_SWIPE_DELETED'];
/** More changes than this at once are counted in a notice, not listed. */
const LISTED = 3;

export const STASH_NAME = 'Party stash';

/**
 * @param {object} deps
 * @param {object} deps.store  src/itemStore.js
 * @param {object} deps.play   src/play.js
 * @param {object} deps.st     src/sillytavern.js (its `chat` is the open chat)
 * @param {{ get(): object, set(v: object): void }} deps.prefs  where the settings are kept
 * @param {(text: string) => void} [deps.say]  a short passing notice
 */
export function makeItems({ store, play, st, prefs, say = () => {}, now = () => Date.now(), log = console }) {
    const read = makeChangeReader();
    const listeners = [];
    let here = null;       // the chapter whose chat is open, while items are on: { campaignId, chapterId, players: [{ id, name, aliases }] }
    let stale = true;      // the file should be read again before it is next used (a chat was opened)
    let unseen = 0;        // changes the story made since the panel was last looked at

    let writing = Promise.resolve();    // the prompts being written again, one after another

    const settings = () => normalizeItemPrefs(prefs.get());

    /**
     * Has the chapter in play read again, so the prompts carry the items
     * as they are now. One at a time and in the order asked, so the last
     * change is the one the prompts end up with.
     */
    function rewrite() {
        writing = writing.then(() => play.refresh()).catch(err => log.warn('[Dooms World Engine] prompts not written again', err));
        return writing;
    }
    const tell = () => { for (const fn of listeners) { try { fn(); } catch (err) { log.error('[Dooms World Engine] items', err); } } };
    const stateNow = () => (here && store.held(here.campaignId)) || (here ? emptyItems(here.campaignId) : null);
    const nameOf = (holder) => (holder === STASH ? STASH_NAME : ((here && here.players.find(p => p.id === holder)) || {}).name || '');

    /** The place of a reply that is still being written, or -1. */
    function writingAt(messages) {
        const last = messages[messages.length - 1];
        return st.chat && st.chat.writing && st.chat.writing() && last && !last.is_user ? messages.length - 1 : -1;
    }

    /** Whether SillyTavern's open chat is still this chapter's. */
    const stillOpen = (where) => { const ref = st.currentRef(); return !!ref && ref.chapterId === where.chapterId; };

    /**
     * Brings the items in line with these messages. Answers what happened:
     * [{ kind, holder, name, delta, why, who, many }]. The messages are
     * read at once, before anything is waited for: they are SillyTavern's
     * own list, which holds another chat's messages as soon as one is
     * opened. Call it only while the chat is known to be this chapter's.
     */
    async function settle(where, messages, hold, p) {
        const said = saidIn(messages, { read });
        const empty = !messages.length;
        const holderOf = makeHolderFinder(where.players);
        let events = [];
        await store.update(where.campaignId, (state) => {
            // An empty chat is far more likely one that isn't read yet than one that was emptied: nothing is taken back on its word.
            if (empty && state.applied.some(a => a.chapter === where.chapterId)) return state;
            const r = reconcile(state, where.chapterId, said, { holderOf, slotsOf: (h) => slotsOf(p, h), now: now(), hold });
            events = r.events;
            return r.state;
        });
        return events;
    }

    /** Tells the player what the story changed. */
    function announce(events, p) {
        if (!events.length) return;
        unseen += events.length;
        if (!p.notices) return;
        const text = events.length > LISTED
            ? `Items: ${events.length} changes from the story. Open Items in the chapter to see them.`
            : events.map(e => changeText(e, nameOf)).join(' ');
        try { say(text); } catch (err) { log.warn('[Dooms World Engine] items notice', err); }
    }

    /** The part of the chapter in play (src/play.js addPart): `items` for the prompts, or null when items are off. */
    async function part(playRec, ref, { messages = null } = {}) {
        const p = settings();
        if (!p.on || !playRec || !playRec.campaign || !playRec.chapter) { here = null; return { items: null }; }
        const where = {
            campaignId: playRec.campaign.id,
            chapterId: playRec.chapter.id,
            players: (playRec.players || []).map(c => ({ id: c.id, name: c.name, aliases: c.aliases || [] })),
        };
        const opened = !here || here.chapterId !== where.chapterId || here.campaignId !== where.campaignId;
        try {
            await store.load(where.campaignId, { fresh: opened || stale });
            if (!stillOpen(where)) return { items: null };    // SillyTavern opened another chat while the file was read; that chat has its own turn
            stale = false;
            if (opened) unseen = 0;
            here = where;
            if (p.narrator) {
                const list = messages || (st.chat ? st.chat.messages() : []);
                announce(await settle(where, list, writingAt(list), p), p);
            }
        } catch (err) {
            log.warn('[Dooms World Engine] the items could not be read or saved', err);
            if (opened) { here = null; return { items: null }; }    // the chapter plays on without them; the next look tries again
        }
        tell();
        return { items: { prefs: p, state: stateNow() } };
    }

    /** After a change to the chat: bring the items in line, and the prompts with them. */
    async function look(finished) {
        const at = here;
        const p = settings();
        if (!at || !p.on || !p.narrator) return;
        if (!stillOpen(at)) return;
        const list = st.chat.messages();
        let events = [];
        try {
            events = await settle(at, list, finished ? -1 : writingAt(list), p);
        } catch (err) {
            log.warn('[Dooms World Engine] the items could not be saved', err);
            return;
        }
        if (!events.length || !here || here.chapterId !== at.chapterId) return;
        announce(events, p);
        tell();
        await rewrite();    // the list the narrator is given
    }

    /** A change made by hand. `change(state, prefs)` answers { state, …what happened }. */
    async function byHand(change) {
        const at = here;
        if (!at) return { refused: 'closed' };
        const p = settings();
        let result = null;
        try {
            await store.update(at.campaignId, (state) => { result = change(state, p); return result.state; });
        } catch (err) {
            log.warn('[Dooms World Engine] the items could not be saved', err);
            return { refused: 'unsaved' };
        }
        tell();
        rewrite();    // not waited for: the panel doesn't wait for the prompts
        const { state: _state, ...rest } = result || {};
        return rest;
    }

    function setPrefs(next) {
        prefs.set(normalizeItemPrefs(next));
        tell();
        rewrite();    // on or off, and the list, from the next reply
    }

    return {
        /** Joins in: adds the part to the chapter in play and starts watching the chat. Call once. */
        start() {
            play.addPart(part);
            play.onChange((current) => { if (!current && here) { here = null; unseen = 0; tell(); } });
            if (st.chat && st.chat.watch) {
                st.chat.watch((what) => {
                    if (what === 'CHAT_CHANGED') { stale = true; return undefined; }
                    return look(FINISHED.includes(what));
                }, { only: ['CHAT_CHANGED', ...FINISHED, ...CHANGED] });    // never a reply's tokens: this hears the chat whether or not the chapter view is up
            }
        },

        /** Calls fn() whenever what the panel shows may have changed. Answers a function that stops it. */
        onChange(fn) { listeners.push(fn); return () => { const i = listeners.indexOf(fn); if (i >= 0) listeners.splice(i, 1); }; },

        /**
         * What the Items panel shows, or null when no chapter is open or items are off:
         * { prefs, holders: [{ key, name, stash, slots, stacks }], log, unseen }.
         * The chapter's player characters come first, the party stash last.
         */
        view() {
            const p = settings();
            if (!here || !p.on) return null;
            const state = stateNow();
            return {
                prefs: p,
                holders: [
                    ...here.players.map(c => ({ key: c.id, name: c.name, stash: false, slots: p.packSlots, stacks: stacksOf(state, c.id) })),
                    { key: STASH, name: STASH_NAME, stash: true, slots: p.stashSlots, stacks: stacksOf(state, STASH) },
                ],
                log: state.log,
                unseen,
            };
        },

        /** A holder's name for a line of words: "Jack", "Party stash", or '' for one not in this chapter. */
        nameOf,

        /** Resolves once the prompts have been written again after the last change made here. */
        idle: () => writing,

        /** The panel was looked at: nothing is new any more. */
        seen() { if (unseen) { unseen = 0; tell(); } },

        /** By hand. Each answers what happened: {} or { item } or { moved }, or { refused: 'name' | 'full' | 'missing' | 'closed' | 'unsaved' }. */
        add: (holder, fields) => byHand((state, p) => putItem(state, holder, fields, slotsOf(p, holder), now())),
        change: (holder, itemId, patch) => byHand((state) => ({ state: setItem(state, holder, itemId, patch, now()) })),
        remove: (holder, itemId) => byHand((state) => ({ state: removeItem(state, holder, itemId, now()) })),
        move: (from, itemId, to, count) => byHand((state, p) => moveItem(state, from, itemId, to, count, slotsOf(p, to), now())),

        /** For the Settings screen: { on, narrator, notices, packSlots, stashSlots, packSizes, stashSizes }. */
        settingsView: () => ({ ...settings(), packSizes: PACK_SIZES, stashSizes: STASH_SIZES }),

        /** A button of the Settings screen's Items section. Answers whether it was one. */
        setting(action) {
            const p = settings();
            if (action === 'items-toggle') { setPrefs({ ...p, on: !p.on }); return true; }
            if (action === 'items-narrator') { setPrefs({ ...p, narrator: !p.narrator }); return true; }
            if (action === 'items-notices') { setPrefs({ ...p, notices: !p.notices }); return true; }
            const size = /^items-(pack|stash)-(\d{1,2})$/.exec(action);
            if (size) { setPrefs({ ...p, [size[1] === 'pack' ? 'packSlots' : 'stashSlots']: Number(size[2]) }); return true; }
            return false;
        },
    };
}
