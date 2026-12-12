/**
 * The Items panel on the page: a tool of the chapter view
 * (src/chapterView.js lists what a tool is). The only items file that
 * touches the DOM, and only inside the drawer it is lent and its own
 * button in the header.
 *
 * What it draws is src/itemScreens.js; what its buttons do goes through
 * src/itemsPlay.js. While a form is up the panel is not redrawn under the
 * player's hands: a change the story makes meanwhile shows on the button,
 * and in the list when they go back to it.
 */

import { itemsButtonHtml, itemsPanelHtml, readItemForm, refusalText, ITEMS_TOOL, ITEMS_TITLE } from './itemScreens.js';
import { itemSymbolSvg, symbolFor } from './itemSymbols.js';

const blankUi = () => ({ mode: 'list', holder: '', id: '', confirming: false, error: '', draft: null });

/**
 * @param {object} deps
 * @param {object} deps.items  src/itemsPlay.js
 */
export function makeItemsPanel({ items, log = console }) {
    let frame = null;      // the chapter view's element, while it is on the page
    let drawer = null;     // the chapter view's drawer
    let reading = false;
    let ui = blankUi();
    let stop = null;

    const isOpen = () => !!drawer && drawer.owner() === ITEMS_TOOL;
    const holderOf = (view, key) => (view ? view.holders.find(h => h.key === key) : null) || null;

    /** The button in the header, as things stand. */
    function drawButton() {
        const btn = frame && frame.querySelector('.dwe-items-button');
        if (!btn) return;
        const view = items.view();
        if (!view) { btn.hidden = true; return; }
        const holder = frame.ownerDocument.createElement('div');
        holder.innerHTML = itemsButtonHtml(view);
        const next = holder.firstElementChild;
        btn.hidden = false;
        btn.setAttribute('aria-label', next.getAttribute('aria-label'));
        btn.innerHTML = next.innerHTML;
    }

    /** The panel, as things stand. An item that is gone falls back to the list. */
    function draw() {
        drawButton();
        if (!isOpen()) return;
        const body = drawer.body();
        const view = items.view();
        if (ui.mode !== 'list') {
            const holder = holderOf(view, ui.holder);
            if (!holder || (ui.mode === 'item' && !holder.stacks.some(s => s.id === ui.id))) ui = blankUi();
        }
        const top = body.scrollTop;
        body.innerHTML = itemsPanelHtml(view, ui, items.nameOf);
        body.scrollTop = ui.mode === 'list' ? top : 0;
    }

    /** The story, or another screen, changed the items. */
    function changed() {
        if (isOpen() && ui.mode !== 'list') { drawButton(); return; }    // a form is up: leave it be
        if (isOpen()) items.seen();    // it is being looked at
        draw();
    }

    function open() {
        drawer.open(ITEMS_TOOL, ITEMS_TITLE);
        ui = blankUi();
        items.seen();
        draw();
    }

    function go(next) { ui = { ...blankUi(), ...next }; draw(); }

    /** Keeps what is typed in the form across a redraw of it. */
    function draftNow() {
        const form = isOpen() ? drawer.body().querySelector('.dwe-items-form') : null;
        return form ? readItemForm(new FormData(form)) : null;
    }

    /** Says why a change didn't happen, keeping what was typed. `key` is the holder the refusal is about. */
    function fail(refused, key = ui.holder) {
        ui = { ...ui, draft: draftNow() || ui.draft, error: refusalText(refused, holderOf(items.view(), key)), confirming: false };
        draw();
    }

    async function save(form) {
        const holder = form.dataset.holder;
        const id = form.dataset.id || '';
        const fields = readItemForm(new FormData(form));
        if (!fields.name.trim()) { fail('name'); return; }
        const result = id ? await items.change(holder, id, fields) : await items.add(holder, fields);
        if (result.refused) { fail(result.refused); return; }
        go({});
    }

    async function move(form) {
        const data = new FormData(form);
        const to = String(data.get('to') || '');
        const result = await items.move(form.dataset.holder, form.dataset.id, to, Number(data.get('count')) || 1);
        if (result.refused) { fail(result.refused, to); return; }
        draw();    // what is left of the stack is still up, or the list when all of it went
    }

    async function bump(by) {
        const view = items.view();
        const holder = holderOf(view, ui.holder);
        const stack = holder && holder.stacks.find(s => s.id === ui.id);
        if (!stack) { go({}); return; }
        const result = await items.change(ui.holder, ui.id, { count: stack.count + by });
        if (result.refused) { fail(result.refused); return; }
        draw();
    }

    const run = (work) => { Promise.resolve().then(work).catch(err => log.error('[Dooms World Engine] items panel', err)); };

    return {
        name: ITEMS_TOOL,

        headHtml(play, { reading: read }) {
            return read ? '' : itemsButtonHtml(items.view());
        },

        mount(el, play, ctx) {
            frame = el;
            drawer = ctx.drawer;
            reading = !!ctx.reading;
            ui = blankUi();
            if (!reading) stop = items.onChange(changed);
        },

        renew() { if (!reading) draw(); },

        unmount() {
            if (stop) stop();
            stop = null;
            frame = null;
            drawer = null;
            ui = blankUi();
        },

        click(action, btn) {
            if (!action.startsWith('items-') || !drawer || reading) return false;
            switch (action) {
                case 'items-drawer': if (isOpen()) drawer.close(); else open(); break;
                case 'items-open': go({ mode: 'item', holder: btn.dataset.holder, id: btn.dataset.id }); break;
                case 'items-new': go({ mode: 'new', holder: btn.dataset.holder }); break;
                case 'items-back': go({}); break;
                case 'items-less': run(() => bump(-1)); break;
                case 'items-more': run(() => bump(1)); break;
                case 'items-remove': ui = { ...ui, draft: draftNow(), confirming: true, error: '' }; draw(); break;
                case 'items-remove-no': ui = { ...ui, draft: draftNow(), confirming: false }; draw(); break;
                case 'items-remove-yes': run(async () => {
                    const result = await items.remove(ui.holder, ui.id);
                    if (result.refused) fail(result.refused); else go({});
                }); break;
                default: return false;
            }
            return true;
        },

        submit(action, form) {
            if (!drawer || reading) return false;
            if (action === 'items-save') { run(() => save(form)); return true; }
            if (action === 'items-move') { run(() => move(form)); return true; }
            return false;
        },

        /** The name in the form changed: the symbol it would pick is shown on the "picked from the name" choice. Nothing else is redrawn. */
        change(input) {
            if (!isOpen() || input.dataset.action !== 'items-name') return false;
            const face = drawer.body().querySelector('.dwe-items-auto .dwe-icon-face svg');
            if (face) face.outerHTML = itemSymbolSvg(symbolFor(input.value), 'dwe-icon');
            return true;
        },

        /** Escape steps back from an item to the list; from the list, the chapter view closes the drawer. */
        escape() {
            if (!isOpen() || ui.mode === 'list') return false;
            go({});
            return true;
        },

        drawerClosed() { ui = blankUi(); drawButton(); },
    };
}
