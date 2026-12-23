/**
 * How chats open: in Doom Scroll, always. Dooms World Engine draws every
 * message and SillyTavern's own chat screen would only be a second copy
 * of it, so that screen is hidden and Doom Scroll stands in its place, under
 * SillyTavern's top bar (src/shell.js, cover 'chat'). There is no setting
 * for it (Dazia, 12 Dec 2026).
 *
 * Three things are decided here:
 *
 * - A chat SillyTavern has open comes up in Doom Scroll whenever Dooms World
 *   Engine is not up: a chapter in play, or an ordinary chat as it is
 *   (src/plainChat.js). Nobody is taken off the Workshop or Settings by a
 *   chat opening underneath; those screens lead back to it themselves.
 * - SillyTavern's own screen is still there for when something breaks: the
 *   D button's "Show SillyTavern's own screen" asks for it (`hold`), and it
 *   then stays, whatever chat is opened, until Dooms World Engine is put up
 *   again by hand (`release`) or the page is loaded again.
 * - The last chat used is remembered with the settings (`lastChat`), so it
 *   follows the person to another device, and `start` opens it when the
 *   page loads, without SillyTavern's own "Auto-load Last Chat".
 *
 * The first half is pure. makeOpensIn is told each time SillyTavern has
 * opened a chat (index.js, from src/play.js `onChange`) and asks its host
 * to show it; it never opens a chat itself except the one at the start.
 */

const text = (v) => (typeof v === 'string' ? v : '');

/**
 * The last chat used, as the settings keep it, or null for none or for
 * something that isn't one: { key, ref, card, group }. `ref` is a
 * chapter's four ids; `card` is a character card's file and `group` a
 * group's id, for an ordinary chat.
 */
export function normalizeLastChat(value) {
    const v = value && typeof value === 'object' ? value : null;
    if (!v || !text(v.key)) return null;
    const r = v.ref && typeof v.ref === 'object' ? v.ref : null;
    const ref = r && text(r.worldId) && text(r.chapterId) ? { worldId: r.worldId, campaignId: text(r.campaignId), storyId: text(r.storyId), chapterId: r.chapterId } : null;
    return { key: v.key, ref, card: text(v.card), group: text(v.group) };
}

/**
 * What to open to be back in the last chat: a chapter by its ids, or the
 * chat a card or a group was last in. Null when there is nothing to open.
 * @returns {{ kind: 'chapter', ref: object } | { kind: 'card', card: string } | { kind: 'group', group: string } | null}
 */
export function reopenable(value) {
    const last = normalizeLastChat(value);
    if (!last) return null;
    if (last.ref) return { kind: 'chapter', ref: last.ref };
    if (last.group) return { kind: 'group', group: last.group };
    return last.card ? { kind: 'card', card: last.card } : null;
}

/**
 * Whether a chat SillyTavern has open should be brought up in Doom Scroll now.
 * @param {object} now
 * @param {boolean} now.showable  it is a chapter in play, or an ordinary chat Doom Scroll can show
 * @param {boolean} now.appOpen   Dooms World Engine is up (on that chat already, or on a screen it must not be taken off)
 * @param {boolean} now.held      SillyTavern's own screen was asked for
 */
export const comesUp = ({ showable, appOpen, held }) => !!showable && !appOpen && !held;

/**
 * @param {object} deps
 * @param {{ get(): object|undefined, set(value: object): void }} deps.prefs  the last chat used, kept with the rest of the settings
 * @param {object} deps.host
 * @param {() => boolean} deps.host.isOpen   whether Dooms World Engine is up
 * @param {() => any} deps.host.show
 *   brings it up on the chat SillyTavern has open: the chapter in play, or an ordinary chat as it is. It must
 *   only show that chat, never open one: SillyTavern may already be opening the next.
 * @param {() => string} [deps.host.chatKey]   what names the chat SillyTavern has open now ('' with none)
 * @param {() => boolean | Promise<boolean>} [deps.host.loadsItself]
 *   whether SillyTavern is opening its own last chat as it starts (its "Auto-load Last Chat")
 * @param {(what: object) => Promise<boolean>} [deps.host.reopen]
 *   opens what `reopenable` answered in SillyTavern; answers whether it is open
 */
export function makeOpensIn({ prefs, host, log = console }) {
    let held = false;     // SillyTavern's own screen was asked for, and is kept until Dooms World Engine is put up again
    let quiet = false;    // the last chat is being opened at the start: SillyTavern gets there in steps, and only the chat it ends on is shown
    let open = { key: '', showable: false };    // the chat SillyTavern has open, as last told

    const failed = (err) => log.error('[Dooms World Engine] the chat could not be opened in Doom Scroll', err);
    /** Runs a step of the host's; whatever goes wrong in it is logged, never thrown at SillyTavern, which is in the middle of opening a chat. */
    const run = (step) => { try { Promise.resolve(step()).catch(failed); } catch (err) { failed(err); } };

    function remember(chat) {
        try {
            const before = normalizeLastChat(prefs.get());
            if (before && before.key === chat.key) return;    // written once for a chat, not each time SillyTavern reads it again
            prefs.set({ key: chat.key, ref: chat.chapter || null, card: chat.chapter ? '' : text(chat.card), group: chat.chapter ? '' : text(chat.group) });
        } catch (err) {
            log.warn('[Dooms World Engine] the last chat was not remembered', err);
        }
    }

    /** Brings the open chat up when it should be. Answers whether it asked for that. */
    function raise() {
        let up = false;
        try { up = !quiet && comesUp({ showable: open.showable, appOpen: host.isOpen(), held }); } catch (err) { failed(err); }
        if (up) run(() => host.show());
        return up;
    }

    return {
        /**
         * SillyTavern has opened a chat, or closed the one it had.
         * @param {object} chat
         * @param {string} chat.key           what names the open chat ('' with none open)
         * @param {object|null} chat.chapter  the ids of the chapter in play there, or null
         * @param {boolean} chat.ordinary     whether it is an ordinary chat Doom Scroll can show
         * @param {string} [chat.card]        the file of the card it is with
         * @param {string} [chat.group]       or the id of its group
         * @returns {boolean} whether it asked for the chat to be shown in Doom Scroll
         */
        opened(chat) {
            const c = chat || {};
            open = { key: text(c.key), showable: !!c.key && (!!c.chapter || !!c.ordinary) };
            if (open.showable) remember(c);
            return raise();
        },

        /** SillyTavern's own screen was asked for: chats stay on it from now on. */
        hold() { held = true; },
        /** Dooms World Engine was put up again: chats come up in Doom Scroll as before. */
        release() { held = false; },
        held: () => held,

        /**
         * The page has loaded: opens the last chat used, so it comes up
         * in Doom Scroll. Does nothing when SillyTavern is opening its own
         * last chat (that one comes up by the rule above), when a chat is
         * open already, or when the last chat is gone: a finished chapter
         * or a deleted card is not opened, and nothing is said about it.
         * @returns {Promise<string>} what it opened ('chapter', 'card', 'group'), or why it did not
         */
        async start() {
            let last = null;
            try { last = reopenable(prefs.get()); } catch (err) { log.warn('[Dooms World Engine] the last chat could not be read', err); }
            if (!last || !host.reopen) return 'none';
            try {
                if (host.chatKey && host.chatKey()) return 'open';
                if (host.loadsItself && await host.loadsItself()) return 'sillytavern';
            } catch (err) {
                log.warn('[Dooms World Engine] SillyTavern could not be asked what it is opening', err);
            }
            let ok = false;
            quiet = true;
            try { ok = !!(await host.reopen(last)); } catch (err) { log.warn('[Dooms World Engine] the last chat could not be opened', err); } finally { quiet = false; }
            raise();
            return ok ? last.kind : 'gone';
        },
    };
}
