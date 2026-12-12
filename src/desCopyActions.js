/**
 * What the "Copy from DES" screen does (src/desCopyScreens.js draws it;
 * src/desCopyPlan.js works out what a copy would do and
 * src/desCopyRun.js does it).
 *
 * Opening the screen only looks: it reads DES and what is here and shows
 * the plan. A choice changed on the screen makes the plan again. Nothing
 * is written until the button is pressed, and then only ever among Dooms
 * World Engine's own files.
 *
 * Gets a small `host` from src/app.js:
 *     draw()               redraws the screen
 *     route()              the route on screen
 *     setLibrary(lib)      the character library changed
 *     worldsChanged(ids)   these worlds were changed away from their screens
 */

import { DES_COPY_LEVEL } from './desCopyScreens.js';
import { lookAtDes, planFor, runDesCopy } from './desCopyRun.js';
import { choicesOf } from './desCopyPlan.js';

/** The screen is redrawn for progress at most this often, in milliseconds. */
const DRAW_EVERY = 120;

/**
 * @param {object} host
 * @param {object} deps  what src/desCopyRun.js is handed ({ source, store, characters, books, stBooks, items, memories, disk, st, prefs }),
 *                       and `readForm` (a form's fields; tests pass their own)
 */
export function makeDesCopyActions(host, { source = null, store, characters, books = null, stBooks = null, items = null, memories = null, disk = null, st = null, prefs = null, readForm = (form) => new FormData(form), now = () => Date.now(), log = console }) {
    const deps = { source, store, characters, books, stBooks, items, memories, disk, st, prefs };
    let state = null;     // what the screen shows
    let seen = null;      // what was read, to plan from again when a choice changes
    let turn = 0;         // counts looks, so a slow one that was overtaken never draws
    let lastDraw = 0;

    const here = () => host.route().level === DES_COPY_LEVEL;
    const ready = () => !!(source && disk && st);

    /** What the form says: where each campaign and story goes, and whether settings are ticked. */
    function choicesFrom(form) {
        const out = { campaigns: {}, stories: {}, settings: false };
        if (!form) return state && state.plan ? choicesOf(state.plan) : out;
        for (const [key, value] of readForm(form).entries()) {
            if (key.startsWith('campaign:')) out.campaigns[key.slice(9)] = String(value || '');
            else if (key.startsWith('story:')) out.stories[key.slice(6)] = String(value || '');
            else if (key === 'settings') out.settings = true;
        }
        return out;
    }

    /** Reads DES and what is here, and shows what a copy would do. Changes nothing. */
    async function look(choices = null, failed = '') {
        const mine = ++turn;
        if (!failed) { state = { status: 'looking' }; if (here()) host.draw(); }
        let next = null;
        try {
            const found = ready() ? await lookAtDes(deps, { log }) : null;
            if (found) { seen = found; next = { status: failed ? 'failed' : 'ready', plan: planFor(found, choices || {}), error: failed }; }
            else next = { status: 'none' };
        } catch (err) {
            log.error('[Dooms World Engine] looking at DES failed', err);
            next = { status: 'error', error: 'DES could not be looked at. Check the connection to SillyTavern and try again.' };
        }
        if (mine !== turn) return;
        state = next;
        if (here()) host.draw();
    }

    async function run(form) {
        if (!ready() || !state || !['ready', 'failed'].includes(state.status)) return;
        const choices = choicesFrom(form);
        const mine = ++turn;
        state = { status: 'running', plan: state.plan, progress: { done: 0, total: 0, what: '', name: '' } };
        host.draw();
        let awake = null;
        try { awake = source.keepAwake ? await source.keepAwake() : null; } catch { awake = null; }
        try {
            const result = await runDesCopy(deps, choices, {
                now, log,
                onProgress: (progress) => {
                    if (mine !== turn) return;
                    state = { ...state, progress };
                    const t = now();
                    if (t - lastDraw >= DRAW_EVERY && here()) { lastDraw = t; host.draw(); }
                },
            });
            if (result.library) host.setLibrary(result.library);
            host.worldsChanged(result.changed);
            const { library, ...shown } = result;
            state = { status: 'done', result: shown };
        } catch (err) {
            log.error('[Dooms World Engine] the copy from DES stopped', err);
            try { host.setLibrary(await characters.load()); } catch { /* the library on screen stays */ }
            host.worldsChanged(store.list().map(w => w.id));
            await look(choices, 'The copy stopped before it finished.');
            return;
        } finally {
            if (awake) { try { awake(); } catch { /* nothing to release */ } }
        }
        if (here()) host.draw();
    }

    return {
        owns: (level) => level === DES_COPY_LEVEL,
        view: () => state,

        /** The screen was opened: look again, unless a copy is running (its progress is what to show). */
        async entered() {
            if (state && state.status === 'running') { host.draw(); return; }
            await look();
        },

        click(action) {
            if (action !== 'des-copy-again') return false;
            if (!state || state.status !== 'running') look();
            return true;
        },

        /** A place was picked or the settings box ticked: the plan follows it. */
        change(target) {
            const input = target && target.closest ? target.closest('[data-action="des-copy-option"]') : null;
            if (!input) return false;
            if (state && seen && ['ready', 'failed'].includes(state.status) && input.form) {
                state = { ...state, plan: planFor(seen, choicesFrom(input.form)) };
                host.draw();
            }
            return true;
        },

        submit(action, form) {
            if (action !== 'des-copy-run') return false;
            run(form);
            return true;
        },

        /** For tests: answers once a look or a copy that was started has finished. */
        async settled() { for (let i = 0; i < 2000 && state && ['looking', 'running'].includes(state.status); i++) await new Promise(r => setTimeout(r, 5)); },
    };
}
