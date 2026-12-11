/**
 * Lorebooks in play: each time SillyTavern gathers lorebook entries for a
 * reply, the open chapter's books are handed to it, so SillyTavern's own
 * lorebook engine picks the entries that matter and puts them in the
 * prompt. Nothing is switched on or off in SillyTavern's own lorebook
 * list, and a chat that is not a chapter gets nothing.
 *
 * This is the only way lorebook text reaches a prompt.
 */

import { locateChapter } from './model.js';
import { findCharacter } from './library.js';
import { booksInPlay } from './lorebookLinks.js';
import { handOver } from './lorebookSillyTavern.js';

/**
 * @param {object} deps
 * @param {object} deps.store       worlds
 * @param {object} deps.characters  the character library
 * @param {object} deps.lorebooks   the lorebook library (src/lorebookStore.js)
 * @param {{ currentRef(): object|null }} deps.st  src/sillytavern.js
 */
export function makeLoreFeed({ store, characters, lorebooks, st, log = console }) {
    /** The books of the chapter whose chat is open, in the order world, campaign, story, players. [] when it is not a chapter. */
    async function booksOfOpenChapter() {
        const ref = st.currentRef();
        if (!ref) return [];
        const world = await store.load(ref.worldId);
        const where = world && locateChapter(world, ref.chapterId);
        if (!where) return [];
        const library = await characters.load();
        const players = where.chapter.players.map(id => findCharacter(library, id)).filter(Boolean);
        const books = [];
        for (const { id } of booksInPlay({ world, ...where, players })) {
            const book = await lorebooks.load(id);    // a linked book that has since been deleted is simply not there
            if (book) books.push(book);
        }
        return books;
    }

    return {
        booksOfOpenChapter,

        /**
         * Adds the open chapter's entries to the lists SillyTavern has
         * gathered. Never throws: a reply must not fail over lorebooks.
         */
        async fill(lists) {
            try {
                return handOver(lists, await booksOfOpenChapter());
            } catch (err) {
                log.error('[Dooms World Engine] lorebooks were not handed to SillyTavern for this reply', err);
                return { added: 0, used: [], skipped: [] };
            }
        },
    };
}
