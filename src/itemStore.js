/**
 * Where items are kept: one file for each campaign, in SillyTavern's user
 * files (dwe-items-<campaignId>.json). It is not part of the world's file:
 * a reply changes items while a screen may hold an older copy of the
 * world, and this way neither can undo the other; and neither the campaign
 * nor a character has to name the other.
 *
 * Takes the same "disk" object as src/store.js, so tests run it against
 * memory. Reads and writes go one after another, in the order asked.
 */

import { normalizeItems, emptyItems } from './items.js';

export const itemsFileOf = (campaignId) => `dwe-items-${campaignId}.json`;

/**
 * @param {{ read(name: string): Promise<string|null>, write(name: string, text: string): Promise<void>, remove(name: string): Promise<void> }} disk
 */
export function makeItemStore(disk) {
    const cache = new Map();
    const texts = new Map();    // campaign id → the file's text as last read or written here
    let last = Promise.resolve();
    const inTurn = (fn) => { const run = last.then(fn, fn); last = run.catch(() => {}); return run; };

    /** A missing file is a campaign with no items yet; an unreadable one is an error, so a bad read is never saved over the real file. */
    async function read(campaignId, fresh) {
        if (!fresh && cache.has(campaignId)) return cache.get(campaignId);
        const raw = await disk.read(itemsFileOf(campaignId));
        if (cache.has(campaignId) && texts.has(campaignId) && texts.get(campaignId) === raw) return cache.get(campaignId);    // unchanged since: the same record
        let state = null;
        if (raw == null) {
            state = emptyItems(campaignId);
        } else {
            let parsed;
            try { parsed = JSON.parse(raw); } catch { throw new Error('The items file could not be read'); }
            state = normalizeItems(parsed, campaignId);
            if (!state) throw new Error('The items file is not this campaign\'s');
        }
        cache.set(campaignId, state);
        texts.set(campaignId, raw);
        return state;
    }

    return {
        /**
         * A campaign's items. `fresh` reads the file again in place of the
         * copy kept here: for when a chat opens, since another device may
         * have played meanwhile.
         */
        load: (campaignId, { fresh = false } = {}) => inTurn(() => read(campaignId, fresh)),

        /** The copy kept here, or null when the file has not been read yet. Never waits. */
        held: (campaignId) => cache.get(campaignId) || null,

        /**
         * Changes a campaign's items as they stand when its turn comes:
         * `change(state)` answers the record to save, or the same one for
         * nothing to do. Answers the record as it stands after. The copy
         * kept here changes only once the file is written. The file is read
         * again first, so a change another device made is not written over.
         */
        update: (campaignId, change) => inTurn(async () => {
            const state = await read(campaignId, true);
            const next = await change(state);
            if (!next || next === state) return state;
            const clean = normalizeItems(next, campaignId);
            if (!clean) throw new Error('Not a campaign\'s items');
            const text = JSON.stringify(clean);
            await disk.write(itemsFileOf(campaignId), text);
            cache.set(campaignId, clean);
            texts.set(campaignId, text);
            return clean;
        }),

        /** Removes a campaign's items for good: for a campaign that was deleted. */
        remove: (campaignId) => inTurn(async () => {
            cache.delete(campaignId);
            texts.delete(campaignId);
            await disk.remove(itemsFileOf(campaignId));
        }),
    };
}
