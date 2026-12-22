/**
 * What the chapter list's buttons do (src/chapterListScreens.js draws
 * them): changing a chapter's name and summary, finishing the open
 * chapter, and opening a finished one again. Starting and entering a
 * chapter stay with src/app.js, which owns the chapter view.
 *
 * Gets a small `host` from src/app.js, like src/workshop.js does.
 */

import { setChapter, finishChapter, reopenChapter, locateChapter, openChapterOf, chapterName, displayName } from './model.js';

/**
 * @param {object} host            from src/app.js
 * @param {() => object|null} host.world       the world on screen
 * @param {(world: object) => void} host.setWorld
 * @param {(patch: object) => void} host.showUi  clears what the screen was asking, sets `patch`, and draws
 * @param {(fn: () => Promise<void>, failMessage?: string) => Promise<boolean>} host.change  runs a change, saves, redraws
 * @param {(id: string) => void} [host.endInside]  opens the chapter with End chapter up (src/handoffTool.js)
 * @param {object} deps
 * @param {object} deps.store      worlds (src/store.js)
 * @param {object|null} [deps.play]  src/play.js: closes a finished chapter's chat in SillyTavern
 */
export function makeChapterListActions(host, { store, play = null, now = () => Date.now(), log = console }) {
    const clean = (form, name) => String(new FormData(form).get(name) ?? '').replace(/\s+/g, ' ').trim();

    /**
     * Saves a change to the world on screen. `change(world)` answers the new
     * world, or the same one for nothing to do. It is made to the world as
     * the store holds it, which may be newer than the screen's copy (a
     * chapter being played notes when, by itself).
     */
    async function save(change) {
        const shown = host.world();
        if (!shown) return;
        const next = await store.update(shown.id, change);
        if (next) host.setWorld(next);
    }

    function edit(id, form) {
        return host.change(() => save(world => setChapter(world, id, { title: clean(form, 'title'), summary: clean(form, 'summary') }, now())));
    }

    function finish(id, form) {
        if (play && play.replying(id)) {    // SillyTavern won't close a chat it is writing in, and the reply would land in a finished chapter
            host.showUi({ chapterFinishing: id, error: 'A reply is still being written in this chapter. Wait for it, or stop it, then finish the chapter.' });
            return Promise.resolve(false);
        }
        return host.change(async () => {
            await save(world => finishChapter(world, id, { summary: clean(form, 'summary') }, now()));
            // The chapter is finished on file whatever happens next; its chat is then closed in SillyTavern so nothing more goes into it.
            if (play) { try { await play.close(id); } catch (err) { log.warn('[Dooms World Engine] the finished chapter\'s chat was not closed in SillyTavern', err); } }
        }, 'The chapter could not be finished. Nothing was changed; try again.');
    }

    async function reopen(id) {
        const world = host.world();
        const where = world && locateChapter(world, id);
        if (!where) return;
        const opened = openChapterOf(where.campaign);
        if (opened) {
            const which = `"${chapterName(opened.chapter, opened.number)}"${opened.story.id === where.story.id ? '' : ` in the story "${displayName(opened.story, 'Untitled story')}"`}`;
            host.showUi({ error: `Only one chapter can be open in a campaign, and ${which} is open now. Finish it first, then reopen this one.` });
            return;
        }
        await host.change(() => save(w => reopenChapter(w, id, now())), 'The chapter could not be reopened. Nothing was changed; try again.');
    }

    return {
        /** A button was pressed. Answers whether it was one of this list's. */
        click(action, btn) {
            const id = btn.dataset.id || '';
            switch (action) {
                case 'toc-edit-open': host.showUi({ chapterEditing: id }); return true;
                case 'toc-finish-ask': host.showUi({ chapterFinishing: id }); return true;
                case 'toc-cancel': host.showUi({}); return true;
                case 'toc-reopen': reopen(id); return true;
                case 'toc-end-inside': if (host.endInside) host.endInside(id); return true;
                default: return false;
            }
        },

        /** A form was sent. Answers whether it was one of this list's. */
        submit(action, form) {
            const id = form.dataset.id || '';
            if (action === 'toc-edit-save') { edit(id, form); return true; }
            if (action === 'toc-finish-save') { finish(id, form); return true; }
            return false;
        },
    };
}
