/**
 * Memory in the chapter view: a button at the top of a chapter (a quill)
 * that opens a panel listing what the latest memory passes noted there,
 * the newest first, where each thing can be fixed or deleted before it
 * is told to the AI again. A tool of the chapter view (the top of
 * src/chapterView.js says what a tool is); it is the only memory file
 * that touches the page.
 *
 * What is listed is kept with the chapter's chat (src/memoryReview.js),
 * and fixing or deleting an item changes the real thing it points at,
 * through src/memoryRun.js `fix` and `drop`.
 */

import { reviewHtml } from './memoryScreens.js';
import { iconSvg } from './icons.js';

export const NAME = 'memory';
const TITLE = 'Memory';
/** How long a request to open the panel waits for the chapter view to come up, in milliseconds. */
const OPEN_WITHIN = 8000;
const BLANK = Object.freeze({ fixing: '', asking: '', error: '' });
const CANT_SAVE = 'That change could not be saved. Nothing was lost; check the connection to SillyTavern and try again.';
const MINE = ['mem-panel', 'mem-run', 'mem-fix-open', 'mem-fix-cancel', 'mem-drop-ask', 'mem-drop-no', 'mem-drop-yes'];

/**
 * @param {object} deps
 * @param {object} deps.memory  src/memoryRun.js: view(), passes(), watch(fn), runNow(), fix(id, text), drop(id)
 * @param {(form: object) => { get(name: string): any }} [deps.readForm]  a form's fields; tests pass their own
 */
export function makeMemoryTool({ memory, readForm = (form) => new FormData(form), now = () => Date.now(), log = console }) {
    let frame = null;       // the chapter view's element, while it is on the page
    let ctx = null;         // what the chapter view handed over: { reading, chat, drawer }
    let ui = { ...BLANK };
    let seen = 0;           // when the panel was last open: what was noted since is counted on the button
    let wanted = 0;         // until when the panel is to be opened as soon as the view is up

    const isOpen = () => !!ctx && ctx.drawer.owner() === NAME;
    const passes = () => memory.passes() || [];

    /** How many things were noted since the panel was last looked at. */
    const unseen = () => passes().filter(p => p.at > seen).reduce((n, p) => n + p.items.length, 0);

    /** The small number on the button: what was noted since the panel was last open. */
    function badge() {
        const mark = frame ? frame.querySelector(`[data-drawer="${NAME}"] .dwe-ch-tool-count`) : null;
        if (!mark) return;
        const n = isOpen() ? 0 : unseen();
        mark.textContent = n > 99 ? '99+' : String(n);
        mark.hidden = n === 0;
    }

    function draw() {
        const body = isOpen() ? ctx.drawer.body() : null;
        if (!body) return;
        const top = body.scrollTop;
        body.innerHTML = `<div class="dwe-mem dwe-mem-review">${reviewHtml({ view: memory.view(), passes: memory.passes(), ui }, now())}</div>`;
        body.scrollTop = top;
        const focus = body.querySelector('[autofocus]');
        if (focus) { focus.focus(); if (focus.setSelectionRange) focus.setSelectionRange(focus.value.length, focus.value.length); }
    }

    function open() {
        if (!ctx || ctx.reading) return;
        wanted = 0;
        ui = { ...BLANK };
        ctx.drawer.open(NAME, TITLE);
        seen = now();
        draw();
        badge();
    }

    /** Whether something is being typed in the panel: drawing it again would take the box away. */
    function typing() {
        const body = isOpen() ? ctx.drawer.body() : null;
        const at = body && body.ownerDocument ? body.ownerDocument.activeElement : null;
        return !!at && body.contains(at) && at.tagName === 'TEXTAREA';
    }

    // A pass started or ended, or something on the list changed: the panel and the number on the button follow.
    memory.watch(() => {
        if (!frame) return;
        if (isOpen()) { seen = now(); if (!typing()) draw(); }
        badge();
    });

    /** Rewords or takes out one thing a pass filed. */
    async function change(run) {
        let ok = false;
        try { ok = await run(); } catch (err) { log.error('[Dooms World Engine] changing what memory noted failed', err); }
        ui = ok ? { ...BLANK } : { ...BLANK, error: CANT_SAVE };
        draw();
    }

    return {
        name: NAME,

        headHtml(play, { reading } = {}) {
            if (reading) return '';    // a finished chapter is no longer read by memory
            return `<button type="button" class="dwe-ch-tool" data-action="mem-panel" data-drawer="${NAME}" aria-expanded="false" aria-label="Memory: look over what was noted in this chapter" title="Memory: what was noted in this chapter">${iconSvg('quill')}<span class="dwe-ch-tool-count" hidden></span></button>`;
        },

        mount(el, play, given) {
            frame = el;
            ctx = given;
            ui = { ...BLANK };
            seen = now();    // what was noted before the chapter was opened is not news
            if (wanted && wanted >= now()) open(); else wanted = 0;
            badge();
        },

        renew() { if (isOpen() && !typing()) draw(); badge(); },

        unmount() { frame = null; ctx = null; },

        drawerClosed() { ui = { ...BLANK }; seen = now(); badge(); },

        /** Opens the panel now when the chapter view is up, or as soon as it comes up. For the notice a pass leaves ("tap to look it over"). */
        openSoon() {
            if (ctx && !ctx.reading) { open(); return; }
            wanted = now() + OPEN_WITHIN;
        },

        click(action, btn) {
            if (!MINE.includes(action)) return false;
            const id = (btn.dataset && btn.dataset.id) || '';
            switch (action) {
                case 'mem-panel': if (isOpen()) ctx.drawer.close(); else open(); break;
                case 'mem-run':
                    ui = { ...BLANK };
                    memory.runNow().then((r) => {
                        if (!r.ran && r.why === 'not-due') { ui = { ...BLANK, error: 'There are no messages to read yet.' }; draw(); }
                    }, (err) => log.error('[Dooms World Engine] memory could not be updated', err));
                    break;
                case 'mem-fix-open': ui = { ...BLANK, fixing: id }; draw(); break;
                case 'mem-drop-ask': ui = { ...BLANK, asking: id }; draw(); break;
                case 'mem-fix-cancel': case 'mem-drop-no': ui = { ...BLANK }; draw(); break;
                case 'mem-drop-yes': change(() => memory.drop(id)); break;
                default: break;
            }
            return true;
        },

        submit(action, form) {
            if (action !== 'mem-fix-save') return false;
            const id = (form.dataset && form.dataset.id) || '';
            const text = String(readForm(form).get('text') || '').trim();
            if (!text) return true;
            const at = passes().flatMap(p => p.items).find(i => i.id === id);
            if (at && at.text === text) { ui = { ...BLANK }; draw(); return true; }    // nothing was changed
            change(() => memory.fix(id, text));
            return true;
        },

        escape() {
            if (!isOpen() || (!ui.fixing && !ui.asking)) return false;
            ui = { ...BLANK };
            draw();
            return true;
        },
    };
}
