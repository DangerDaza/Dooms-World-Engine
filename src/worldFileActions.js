/**
 * What the Export and Import screens' buttons do (src/worldFileScreens.js
 * draws them; src/worldFile.js says what a world's file is).
 *
 * Export only reads. Import shows what a file holds and what bringing it
 * in would do, and writes nothing until Import is pressed; anything it
 * would replace is named and asked about first.
 *
 * Gets a small `host` from src/app.js:
 *     draw()             redraws the screen
 *     route()            the route on screen
 *     setLibrary(lib)    the character library changed (characters came in)
 *     booksChanged()     lorebooks were written away from the Lorebooks tab
 *     settle()           answers once anything typed in the Lorebooks tab has been written
 * and from index.js a `page` that hands a made file to the browser:
 *     page.save(blob, name)  starts the download and answers an address the screen can offer it under again
 *     page.release(address)  lets that address go
 */

import { displayName } from './model.js';
import { inspectFile, planImport } from './worldFile.js';
import { lookAtWorld, contentsFor, buildFile, normalizeOptions, DEFAULT_OPTIONS } from './worldFileExport.js';
import { lookHere, runImport } from './worldFileImport.js';
import { WORLD_FILE_LEVELS, EXPORT_LEVEL, READ_ERRORS, replacesText } from './worldFileScreens.js';

/** The screen is redrawn for progress at most this often, in milliseconds. */
const DRAW_EVERY = 120;

/**
 * @param {object} host
 * @param {object} deps
 * @param {object} deps.store        worlds
 * @param {object} deps.characters   the character library
 * @param {object} deps.lorebooks    the lorebook library
 * @param {object} deps.disk         the files (src/store.js): pictures are read and written through it
 * @param {object} deps.st           src/sillytavern.js: chapters' chats are read and written through it
 * @param {object} [deps.page]       saving a file to the device
 * @param {object} [deps.openChat]   SillyTavern's open chat: { ref(), busy() }
 */
export function makeWorldFileActions(host, { store, characters, lorebooks, disk = null, st = null, page = null, openChat = null, readForm = (form) => new FormData(form), now = () => Date.now(), log = console }) {
    let exp = null;       // the Export screen's state
    let look = null;      // what looking through the world found (it holds every chat, so it is let go on leaving)
    let imp = null;       // the Import screen's state
    let file = null;      // the picked file
    let here = null;      // what is here, to compare the file with
    let turn = 0;         // counts screens entered and files picked, so slow work that was left behind never draws
    let lastDraw = 0;

    const ready = () => !!(disk && st && lorebooks);
    const NOT_HERE = 'Worlds can only be exported and imported inside SillyTavern.';
    const deps = { store, characters, lorebooks, disk, st };

    /** Redraws for progress, but not for every single step. */
    function progressed() {
        const t = now();
        if (t - lastDraw < DRAW_EVERY) return;
        lastDraw = t;
        host.draw();
    }

    function letGo() {
        if (exp && exp.file && page) { try { page.release(exp.file.url); } catch (err) { log.warn('[Dooms World Engine] the made file was not let go', err); } }
        if (exp && exp.file) exp = { ...exp, file: null };
    }

    // ─── Export ────────────────────────────────────────────────────────────

    function shownContents(options) {
        const c = contentsFor(look, options);
        return { counts: c.counts, who: c.who, options: c.options };
    }

    async function startExport(worldId) {
        const mine = ++turn;
        letGo();
        look = null;
        const entry = store.list().find(w => w.id === worldId);
        exp = { status: 'looking', worldId, name: displayName(entry, 'World'), progress: null, error: '' };
        host.draw();
        if (!ready()) { exp = { ...exp, status: 'gone', error: NOT_HERE }; host.draw(); return; }
        try {
            const found = await lookAtWorld(worldId, deps, { log, onProgress(p) { if (mine === turn) { exp = { ...exp, progress: p }; progressed(); } } });
            if (mine !== turn) return;
            look = found;
            let replying = false;
            try { const ref = openChat && openChat.ref(); replying = !!ref && ref.worldId === worldId && !!openChat.busy(); } catch { replying = false; }
            let chapters = 0;
            for (const c of look.world.campaigns) for (const s of c.stories) chapters += s.chapters.length;
            exp = { status: 'ready', worldId, name: displayName(look.world, 'World'), contents: shownContents(DEFAULT_OPTIONS), chapters, messages: look.messages, unread: look.unread, replying, file: null, error: '' };
        } catch (err) {
            if (mine !== turn) return;
            log.error('[Dooms World Engine] looking through a world for its export failed', err);
            exp = { ...exp, status: 'gone', error: 'This world could not be read, so no file was made. Check the connection to SillyTavern and try again.' };
        }
        host.draw();
    }

    const optionsOf = (form) => {
        const data = readForm(form);
        return normalizeOptions({ chapters: data.get('chapters') != null, pictures: data.get('pictures') != null, who: String(data.get('who') || 'world') });
    };

    async function makeFile(form) {
        if (!exp || exp.status !== 'ready' || !look) return;
        const mine = ++turn;
        const options = optionsOf(form);
        const before = { ...exp, contents: shownContents(options) };
        exp = { ...before, status: 'building', progress: null, error: '' };
        host.draw();
        try {
            const made = await buildFile(look, options, deps, { now: now(), log, onProgress(p) { if (mine === turn) { exp = { ...exp, progress: p }; progressed(); } } });
            if (mine !== turn) return;
            let url = '';
            try { url = page ? page.save(made.blob, made.name) : ''; } catch (err) { log.error('[Dooms World Engine] handing the file to the browser failed', err); }
            if (!url) { exp = { ...before, error: 'The file was made, but this browser would not save it. Try again, or try another browser.' }; host.draw(); return; }
            exp = { ...before, status: 'done', file: { url, name: made.name, size: made.blob.size, counts: made.counts, missing: made.missing } };
        } catch (err) {
            if (mine !== turn) return;
            log.error('[Dooms World Engine] making a world\'s file failed', err);
            exp = { ...before, error: 'The file could not be made. Nothing was changed; try again.' };
        }
        host.draw();
    }

    // ─── Import ────────────────────────────────────────────────────────────

    const choicesOf = (form) => {
        const data = readForm(form);
        return { world: String(data.get('world') || 'copy'), characters: String(data.get('characters') || 'mine'), lorebooks: String(data.get('lorebooks') || 'mine') };
    };

    const planFor = (choices) => planImport(imp.found, here, choices, { now: now() });

    async function pickFile(picked) {
        if (!picked) return;
        const mine = ++turn;
        file = picked;
        here = null;
        const fileName = String(picked.name || '');
        const size = Number(picked.size) || 0;
        imp = { status: 'reading', fileName, progress: { done: 0, total: size }, error: '' };
        host.draw();
        if (!ready()) { imp = { status: 'pick', error: NOT_HERE }; host.draw(); return; }
        try {
            const found = await inspectFile(picked, { onBytes(read) { if (mine === turn) { imp = { ...imp, progress: { done: read, total: size } }; progressed(); } } });
            if (mine !== turn) return;
            if (!found.ok) { file = null; imp = { status: 'pick', error: READ_ERRORS[found.error] || READ_ERRORS['not-ours'] }; host.draw(); return; }
            here = await lookHere(found, deps);
            if (mine !== turn) return;
            imp = { status: 'review', fileName, found, mine: here.worldHere, choices: {}, confirming: false, now: now(), error: '' };
            imp.plan = planFor(imp.choices);
        } catch (err) {
            if (mine !== turn) return;
            log.error('[Dooms World Engine] reading a world\'s file failed', err);
            file = null;
            imp = { status: 'pick', error: 'That file could not be read. Nothing was brought in; try again.' };
        }
        host.draw();
    }

    async function runIt(form, confirmed) {
        if (!imp || imp.status !== 'review' || !file || !here) return;
        const choices = choicesOf(form);
        const plan = planFor(choices);
        const review = { ...imp, choices, plan, confirming: false, error: '' };
        if (replacesText(review) && !confirmed) { imp = { ...review, confirming: true }; host.draw(); return; }
        if (plan.mode === 'replace') {
            let ref = null;
            try { ref = openChat ? openChat.ref() : null; } catch { ref = null; }
            if (ref && ref.worldId === plan.world.id) {
                imp = { ...review, error: 'A chapter of this world is open in SillyTavern. Open another chat there (or finish the chapter), then press Import again.' };
                host.draw();
                return;
            }
        }
        const mine = ++turn;
        imp = { ...review, status: 'running', progress: null };
        host.draw();
        try {
            if (host.settle) await host.settle();    // nothing typed in the Lorebooks tab may land on a book after this writes it
            const done = await runImport(file, plan, deps, { now, log, onProgress(p) { if (mine === turn) { imp = { ...imp, progress: p }; progressed(); } } });
            if (plan.library) { try { host.setLibrary(await characters.load()); } catch (err) { log.warn('[Dooms World Engine] the library was not re-read after an import', err); } }
            if (plan.books.write.length && host.booksChanged) host.booksChanged();
            const replaced = plan.characters.changed.length - plan.characters.gained;
            imp = { status: 'done', fileName: review.fileName, result: { ...done, mode: plan.mode, replaced, gained: plan.characters.gained }, error: '' };
            file = null;
            here = null;
        } catch (err) {
            log.error('[Dooms World Engine] bringing a world\'s file in failed', err);
            if (plan.library) { try { host.setLibrary(await characters.load()); } catch { /* the next screen reads it again */ } }
            if (host.booksChanged) host.booksChanged();
            let error = 'The import stopped before it finished, and the world was not brought in. Nothing of yours was lost. Press Import to try again; it carries on.';
            try { here = await lookHere(review.found, deps); } catch { here = null; error = 'The import stopped before it finished, and the world was not brought in. Nothing of yours was lost. Choose the file again to try once more.'; }
            if (!here) { file = null; imp = { status: 'pick', error }; } else { imp = { ...review, mine: here.worldHere, error }; imp.plan = planFor(choices); }
        }
        host.draw();
    }

    return {
        owns: (level) => WORLD_FILE_LEVELS.includes(level),

        /** One of the two screens was opened. */
        async entered(route) {
            if (route.level === EXPORT_LEVEL) { await startExport(route.worldId); return; }
            turn++;
            file = null;
            here = null;
            imp = { status: 'pick', error: ready() ? '' : NOT_HERE };
            host.draw();
        },

        /** Another screen was opened: the made file, the chats that were read and the picked file are let go. */
        left() {
            if (!exp && !imp) return;
            turn++;
            letGo();
            exp = null;
            look = null;
            imp = null;
            file = null;
            here = null;
        },

        view: () => ({ exp, imp }),

        click(action, btn) {
            if (action === 'world-export-again') {
                if (exp && look) { letGo(); exp = { ...exp, status: 'ready', error: '' }; host.draw(); }
                return true;
            }
            if (action === 'world-import-yes') { const form = btn && btn.closest ? btn.closest('form') : null; if (form) runIt(form, true); return true; }
            if (action === 'world-import-no') { if (imp && imp.status === 'review') { imp = { ...imp, confirming: false }; host.draw(); } return true; }
            return false;
        },

        /** A file was picked, or one of the screens' choices was changed: what the screen says follows it. */
        change(target) {
            const input = target && target.closest ? target.closest('[data-action]') : null;
            const action = input ? input.dataset.action : '';
            if (action === 'world-file') {
                const picked = input.files && input.files[0];
                pickFile(picked);
                return true;
            }
            if (action === 'world-export-option') {
                if (exp && exp.status === 'ready' && look && input.form) { exp = { ...exp, contents: shownContents(optionsOf(input.form)), error: '' }; host.draw(); }
                return true;
            }
            if (action === 'world-import-option') {
                if (imp && imp.status === 'review' && here && input.form) {
                    const choices = choicesOf(input.form);
                    imp = { ...imp, choices, plan: planFor(choices), confirming: false, error: '' };
                    host.draw();
                }
                return true;
            }
            return false;
        },

        submit(action, form) {
            if (action === 'world-export-run') { makeFile(form); return true; }
            if (action === 'world-import-run') { runIt(form, false); return true; }
            return false;
        },

        /** For tests: hands a file over as if it had been picked. */
        pick: (picked) => pickFile(picked),
    };
}
