/**
 * Lorebook entries within their share of the context.
 *
 * SillyTavern's lorebook engine picks the entries (src/lorePlay.js hands
 * it the open chapter's books). This sits round that: it remembers which
 * of the entries SillyTavern is scanning are ours, and each time a pass
 * of the scan is done it takes ours that are over the share back out of
 * what SillyTavern has picked, lowest in SillyTavern's own order first.
 * Entries from a story's canon book (`book.canonOf`) are the 'canon'
 * section; every other book's are 'lorebooks' (src/promptSections.js).
 *
 * SillyTavern's own lorebook budget still applies to everything it scans,
 * ours included; this is a second, narrower limit on ours alone. Entries
 * from books switched on in SillyTavern itself are never touched.
 *
 * What was sent and what was left out is reported after every pass, for
 * the prompt viewer; the last report of a scan is the one that stands.
 */

import { sillyTavernBookLabel } from './lorebookSillyTavern.js';
import { roomOf } from './promptSections.js';

const keyOf = (entry) => `${entry.world}.${entry.uid}`;

/**
 * @param {object} deps
 * @param {{ fill(lists: object): Promise<object> }} deps.feed  src/lorePlay.js
 * @param {{ load(id: string): Promise<object|null> }} deps.lorebooks  the lorebook library
 * @param {{ get(): object|undefined }} deps.limits  the saved space limits
 * @param {() => number} deps.context  the room a prompt has, in tokens
 * @param {(text: string) => Promise<number>} deps.count  a text's size in tokens
 * @param {(result: { sent: object[], out: object[], budgetHit: boolean }) => void} deps.report
 */
export function makeLoreSpace({ feed, lorebooks, limits, context, count, report = () => {}, log = console }) {
    let ours = new Map();    // 'label.uid' -> { section, book, title }: the entries handed over for this scan
    let out = new Map();     // the ones taken back out during this scan

    return {
        /** Hands the open chapter's entries over, as the feed does, and notes which entries are ours. Never throws. */
        async fill(lists) {
            const list = lists && Array.isArray(lists.chatLore) ? lists.chatLore : null;
            const before = list ? list.length : 0;
            const result = await feed.fill(lists);
            ours = new Map();
            out = new Map();
            try {
                const books = new Map();
                for (const id of (result && result.used) || []) {
                    const book = await lorebooks.load(id);
                    if (book) books.set(sillyTavernBookLabel(book), { name: book.name || 'Untitled lorebook', section: book.canonOf ? 'canon' : 'lorebooks' });
                }
                for (const entry of list ? list.slice(before) : []) {
                    const book = entry && books.get(entry.world);
                    if (book) ours.set(keyOf(entry), { section: book.section, book: book.name, title: typeof entry.comment === 'string' ? entry.comment : '' });
                }
            } catch (err) {
                log.warn('[Dooms World Engine] the lorebook entries handed over could not be noted; their share is not applied to this reply', err);
            }
            return result;
        },

        /**
         * A pass of SillyTavern's scan is done (its WORLDINFO_SCAN_DONE).
         * `args.activated.entries` is the Map of what it has picked so
         * far, which it lets a listener change. Never throws.
         */
        async scanDone(args) {
            try {
                const picked = args && args.activated && args.activated.entries;
                if (!(picked instanceof Map)) return;
                const room = roomOf(limits.get(), Number(context()) || 0);
                const order = new Map((Array.isArray(args.sortedEntries) ? args.sortedEntries : []).map((e, i) => [keyOf(e), i]));
                const place = (key) => (order.has(key) ? order.get(key) : Infinity);
                const mine = [...picked.entries()].filter(([key]) => ours.has(key)).sort((a, b) => place(a[0]) - place(b[0]));
                const sizes = await Promise.all(mine.map(([, entry]) => count(String(entry.content || ''))));
                const used = {};
                const closed = new Set();
                const sent = [];
                mine.forEach(([key, entry], i) => {
                    const info = ours.get(key);
                    const item = { section: info.section, book: info.book, title: info.title, text: String(entry.content || ''), size: sizes[i] };
                    const has = used[info.section] || 0;
                    if (!closed.has(info.section) && has + item.size <= room[info.section]) {
                        used[info.section] = has + item.size;
                        out.delete(key);
                        sent.push(item);
                    } else {
                        closed.add(info.section);    // everything lower in SillyTavern's order goes too, so what is left out is always the least important
                        picked.delete(key);
                        out.set(key, item);
                    }
                });
                report({ sent, out: [...out.values()], budgetHit: Boolean(args.budget && args.budget.overflowed) });
            } catch (err) {
                log.error('[Dooms World Engine] the lorebook entries could not be kept to their share for this reply', err);
            }
        },
    };
}
