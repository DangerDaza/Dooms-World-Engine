/**
 * What the "Kept copies" block's buttons do (src/keptScreens.js): reading the
 * list when Settings › Your data opens, and putting a copy back, which asks
 * first. Putting back goes through the store that owns the file, so what was
 * there is kept as a copy first and the page takes up what was put back.
 */

import { LIBRARY_FILE } from './library.js';

const WORLD_FILE = /^dwe-world-(w_[a-z0-9]{4,32})\.json$/;

/**
 * @param {object} deps
 * @param {object} deps.kept  src/keptCopies.js
 * @param {object} deps.store  src/store.js makeStore
 * @param {object} deps.characters  src/store.js makeLibraryStore
 * @param {(world: object) => void} [deps.worldBack]  a world was put back: the screens take it up
 * @param {(library: object) => void} [deps.libraryBack]  the character file was put back
 * @param {object} [deps.log]
 */
export function makeKeptActions({ kept, store, characters, worldBack = () => {}, libraryBack = () => {}, log = console }) {
    let state = { list: null, failed: false, asking: '', busy: false, done: '', error: '' };

    async function look() {
        try { state = { ...state, list: await kept.list(), failed: false }; } catch (err) {
            log.warn('[Dooms World Engine] the kept copies could not be read', err);
            state = { ...state, failed: true };
        }
    }

    async function putBack(id, draw) {
        const copy = state.list && state.list.copies.find(c => c.id === id);
        if (!copy || state.busy) return;
        state = { ...state, busy: true, done: '', error: '' };
        draw();
        try {
            const text = await kept.read(copy.id);
            if (text == null) throw Object.assign(new Error('That copy\'s file is gone.'), { said: true });
            if (copy.of === LIBRARY_FILE) {
                libraryBack(await characters.restore(text));
                state = { ...state, done: 'The characters were put back as they were in that copy. What was there before is kept as a copy too.' };
            } else {
                const m = WORLD_FILE.exec(copy.of);
                if (!m) throw Object.assign(new Error('That copy is not of a world or the characters.'), { said: true });
                const world = await store.restore(m[1], text);
                worldBack(world);
                state = { ...state, done: `${world.name || 'The world'} was put back as it was in that copy. What was there before is kept as a copy too.` };
            }
        } catch (err) {
            log.error('[Dooms World Engine] a kept copy could not be put back', err);
            state = { ...state, error: err && err.said ? err.message : 'That copy could not be put back. Nothing was changed; try again.' };
        }
        state = { ...state, busy: false, asking: '' };
        await look();
        draw();
    }

    return {
        view: () => state,
        /** Settings › Your data opened: the list is read again. */
        async entered() { state = { ...state, asking: '', done: '', error: '' }; await look(); },
        /** A button of the block. Answers whether it was one. */
        click(action, id, draw) {
            if (action === 'kept-back') { state = { ...state, asking: id, done: '', error: '' }; draw(); return true; }
            if (action === 'kept-back-no') { state = { ...state, asking: '' }; draw(); return true; }
            if (action === 'kept-back-yes') { putBack(id, draw); return true; }
            return false;
        },
    };
}
