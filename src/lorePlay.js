/**
 * Lorebooks in play: each time SillyTavern gathers lorebook entries for a
 * reply, the open chapter's books are handed to it, so SillyTavern's own
 * lorebook engine picks the entries that matter and puts them in the
 * prompt. The books are SillyTavern's own, read by the names the chapter's
 * world, campaign, story, players and the Workshop characters in the
 * scene link (each character as the campaign has them, so a version's own
 * books stand in for Base's), and handed over exactly as
 * their files hold them, for this one reply. Nothing is switched on or
 * off in SillyTavern's own lorebook list, and a chat that is not a
 * chapter gets nothing.
 *
 * This is the only way lorebook text reaches a prompt.
 */

import { locateChapter } from './model.js';
import { findCharacter } from './library.js';
import { characterIn } from './versions.js';
import { booksInPlay } from './lorebookLinks.js';
import { handOver, marksOf } from './lorebookSillyTavern.js';

/**
 * @param {object} deps
 * @param {object} deps.store       worlds
 * @param {object} deps.characters  the character library
 * @param {{ raw(name: string): Promise<object|null> }} deps.lorebooks   SillyTavern's lorebooks (src/lorebookStore.js)
 * @param {{ currentRef(): object|null }} deps.st  src/sillytavern.js
 * @param {() => Promise<any>} [deps.ready]  answers once the links are names (the one-time move of the old library, src/lorebookMove.js)
 * @param {() => ({ chapterId: string, ids: string[] }|null)} [deps.inScene]  who else is in the scene of the chapter in play (Cast View's list, `play.scene()`)
 */
export function makeLoreFeed({ store, characters, lorebooks, st, ready = null, inScene = null, log = console }) {
    /**
     * The books of the chapter whose chat is open, in the order world,
     * campaign, story, players: [{ name, data, from }], `data` being
     * SillyTavern's own record. [] when it is not a chapter. A linked
     * book SillyTavern no longer has is simply not there.
     */
    async function booksOfOpenChapter() {
        const ref = st.currentRef();
        if (!ref) return [];
        if (ready) { try { await ready(); } catch { /* the move says so itself; a reply still goes out */ } }
        const world = await store.load(ref.worldId);
        const where = world && locateChapter(world, ref.chapterId);
        if (!where) return [];
        const library = await characters.load();
        const campaignId = where.campaign ? where.campaign.id : '';
        const as = (id) => { const c = findCharacter(library, id); return c ? characterIn(c, campaignId) : null; };
        const players = where.chapter.players.map(as).filter(Boolean);
        let others = [];
        try {
            const scene = inScene ? inScene() : null;
            if (scene && scene.chapterId === ref.chapterId) others = scene.ids.filter(id => !where.chapter.players.includes(id)).map(as).filter(Boolean);
        } catch { /* a reply still gets the chapter's own books */ }
        const books = [];
        for (const { id, from } of booksInPlay({ world, ...where, players, cast: others })) {
            const data = await lorebooks.raw(id);
            if (data) books.push({ name: id, data, from });
        }
        return books;
    }

    return {
        booksOfOpenChapter,

        /**
         * Adds the open chapter's entries to the lists SillyTavern has
         * gathered. Never throws: a reply must not fail over lorebooks.
         * Answers { added, used, skipped, canon }: book names, `canon`
         * being those of `used` that are a story's Canon book.
         */
        async fill(lists) {
            try {
                const books = await booksOfOpenChapter();
                const result = handOver(lists, books);
                return { ...result, canon: books.filter(b => result.used.includes(b.name) && marksOf(b.data).canonOf).map(b => b.name) };
            } catch (err) {
                log.error('[Dooms World Engine] lorebooks were not handed to SillyTavern for this reply', err);
                return { added: 0, used: [], skipped: [], canon: [] };
            }
        },
    };
}
