/**
 * The Note button at the top of a chapter, and its panel: the chat's own
 * Author's Note to edit, and the presets to put in or take out with a tap
 * (src/authorNotes.js says what a preset is). A tool of the chapter view
 * (the top of src/chapterView.js says what a tool is); it is the only
 * Author's Note file that touches the page.
 *
 * The note is SillyTavern's: read and written through `st.authorNote`,
 * which keeps it in the chat's metadata as SillyTavern's own panel does.
 * What is typed is written a moment after the last key and again when the
 * panel closes, and the box is never drawn again while it has the focus.
 */

import { notePanelHtml, presetsHtml } from './authorNoteScreens.js';
import { hasPreset, withPreset, withoutPreset } from './authorNotes.js';
import { iconSvg } from './icons.js';

export const NAME = 'note';
const TITLE = 'Author’s Note';
/** How long after the last key the note is written, in milliseconds. */
export const TYPE_WAIT = 500;
const MINE = ['an-panel', 'an-use', 'an-keep', 'an-new', 'an-edit', 'an-cancel', 'an-remove-ask', 'an-remove-no', 'an-remove-yes'];

/**
 * @param {object} deps
 * @param {object} deps.notes  src/authorNotes.js makeAuthorNotes
 * @param {{ get(): string, set(text: string): void, where(): string }} deps.note  the open chat's Author's Note (st.authorNote)
 */
export function makeAuthorNoteTool({ notes, note, readForm = (form) => new FormData(form), timers = globalThis, log = console }) {
    let frame = null;
    let ctx = null;
    let waiting = null;    // the timer of a write that waits for typing to stop
    let lastBox = null;    // the note's box as last drawn, so what was typed can still be written as the panel closes

    const isOpen = () => !!ctx && !ctx.reading && ctx.drawer.owner() === NAME;
    const body = () => (isOpen() ? ctx.drawer.body() : null);
    const box = () => { const b = body(); return b ? b.querySelector('[data-an-note]') : null; };
    const current = () => { const b = box(); return b ? b.value : String(note.get() || ''); };

    /** How many presets stand in the note now: the small number on the button. */
    function badge() {
        const mark = frame ? frame.querySelector(`[data-drawer="${NAME}"] .dwe-ch-tool-count`) : null;
        if (!mark) return;
        const text = current();
        const n = notes.list().filter(p => hasPreset(text, p.text)).length;
        mark.textContent = String(n);
        mark.hidden = n === 0;
    }

    function write(text) {
        if (waiting) { timers.clearTimeout(waiting); waiting = null; }
        try { note.set(text); } catch (err) { log.error('[Dooms World Engine] the Author’s Note could not be saved', err); }
        badge();
    }

    /** Writes what is typed now, when a write is waiting. */
    function flush() {
        if (!waiting) return;
        const b = box() || lastBox;
        if (b) write(b.value); else { timers.clearTimeout(waiting); waiting = null; }
    }

    function draw() {
        const b = body();
        if (!b) return;
        const top = b.scrollTop;
        b.innerHTML = notePanelHtml({ note: String(note.get() || ''), presets: notes.list(), ui: notes.ui(), where: note.where() });
        b.scrollTop = top;
        lastBox = b.querySelector('[data-an-note]');
        const focus = b.querySelector('[autofocus]');
        if (focus) { focus.focus(); if (focus.setSelectionRange) focus.setSelectionRange(focus.value.length, focus.value.length); }
        badge();
    }

    /** Only the presets: after typing, so their Use buttons say what the note holds, with the box left as it is. */
    function drawPresets() {
        const b = body();
        if (!b) return;
        const keep = b.querySelector('[data-an-note]');
        const text = keep ? keep.value : '';
        const list = b.querySelector('.dwe-an-presets');
        const at = b.ownerDocument ? b.ownerDocument.activeElement : null;
        if (list && !(at && list.contains(at)) && !notes.ui().editing) {
            const holder = list.parentNode;
            const tmp = b.ownerDocument.createElement('div');
            tmp.innerHTML = presetsHtml(notes.list(), notes.ui(), text);
            const fresh = tmp.querySelector('.dwe-an-presets');
            if (fresh && holder) holder.replaceChild(fresh, list);
        }
        const keepBtn = b.querySelector('[data-action="an-keep"]');
        if (keepBtn) keepBtn.disabled = !text.trim();
    }

    function onInput(e) {
        if (!e.target || !e.target.matches || !e.target.matches('[data-an-note]')) return;
        if (waiting) timers.clearTimeout(waiting);
        const saved = body() && body().querySelector('[data-an-saved]');
        if (saved) saved.textContent = 'Saving…';
        waiting = timers.setTimeout(() => {
            waiting = null;
            const b = box();
            if (!b) return;
            write(b.value);
            const s = body() && body().querySelector('[data-an-saved]');
            if (s) s.textContent = 'Saved.';
            drawPresets();
        }, TYPE_WAIT);
    }

    function open() {
        if (!ctx || ctx.reading) return;
        notes.reset();
        const b = ctx.drawer.open(NAME, TITLE);
        if (b && b.addEventListener && !b.dataset.anHeard) { b.addEventListener('input', onInput); b.dataset.anHeard = '1'; }
        draw();
    }

    function close() {
        flush();
        const b = ctx && ctx.drawer.body();
        if (b && b.removeEventListener) { b.removeEventListener('input', onInput); delete b.dataset.anHeard; }
        lastBox = null;
    }

    return {
        name: NAME,

        headHtml(play, { reading } = {}) {
            if (reading) return '';    // a finished chapter's note no longer matters
            return `<button type="button" class="dwe-ch-tool" data-action="an-panel" data-drawer="${NAME}" aria-expanded="false" aria-label="Author’s Note and its presets" title="Author’s Note and presets">${iconSvg('scroll')}<span class="dwe-ch-tool-count" hidden></span></button>`;
        },

        mount(el, play, given) { frame = el; ctx = given; badge(); },
        renew() { badge(); },
        unmount() { close(); frame = null; ctx = null; },
        drawerClosed() { close(); notes.reset(); badge(); },

        click(action, btn) {
            if (!MINE.includes(action)) return false;
            if (!ctx || ctx.reading) return true;
            const id = (btn && btn.dataset && btn.dataset.id) || '';
            switch (action) {
                case 'an-panel': if (isOpen()) ctx.drawer.close(); else open(); return true;
                case 'an-use': {
                    const p = notes.find(id);
                    if (!p) break;
                    const was = current();
                    write(hasPreset(was, p.text) ? withoutPreset(was, p.text) : withPreset(was, p.text));
                    break;
                }
                case 'an-keep': flush(); notes.startNew(current()); break;
                default: flush(); notes.act(action, id); break;
            }
            draw();
            return true;
        },

        submit(action, form) {
            if (action !== 'an-save') return false;
            if (!ctx || ctx.reading) return true;
            flush();
            const f = readForm(form);
            notes.submit((form.dataset && form.dataset.id) || 'new', (k) => f.get(k));
            draw();
            return true;
        },

        escape() {
            const ui = notes.ui();
            if (!isOpen() || (!ui.editing && !ui.asking)) return false;
            notes.reset();
            draw();
            return true;
        },
    };
}
