/**
 * The Worlds screen's moving parts: the row of spheres that scrolls, which
 * one is in the middle, and what the screen's own buttons do.
 *
 * This is the only file that touches that screen's DOM. src/worldScreens.js
 * makes the markup; this keeps the row standing between draws (so nothing
 * in it starts again when a form opens or the panel changes) and replaces
 * only the panel under it.
 *
 * Kept light on purpose. The browser does the scrolling and the snapping
 * (CSS scroll snap), and where it can, the growing and shrinking of the
 * spheres as they pass (a scroll-driven animation in worlds.css). All this
 * does while the row moves is work out, once a frame, which sphere is
 * nearest the middle, and flip a class when that changes.
 */

import { makeWorld, rename, setLook, MAX_SEED } from './model.js';
import { renderWorldsPanel, panelMode, rowSignature, coloursChoices, worldOrb, NEW_LOOK, DRAWN, NEAR } from './worldScreens.js';
import { orbHtml, emptyOrbHtml, kindOf, coloursOf } from './worldLooks.js';

const WHEEL_GAP = 320;    // ms between two steps of a mouse wheel, so one flick is one world

/**
 * @param {object} host           from app.js: { go(route), change(fn) }
 * @param {object} deps
 * @param {object} deps.store     worlds (src/store.js makeStore)
 */
export function makeWorldsView(host, { store, now = () => Date.now(), random = Math.random } = {}) {
    let el = null;          // the app's root while this screen is up
    let row = null;         // the scrolling row
    let slides = [];        // its slides, in order: the empty sphere, then the worlds
    let centres = [];       // where each slide's middle is along the row
    let width = 0;          // how wide the row's window is
    let signature = null;   // what the row was drawn from
    let view = null;        // what was last asked for: { list, ui, now, html }
    let focus = null;       // the id of the world in the middle; '' for the empty sphere; null before the first draw
    let here = -1;          // the index of the slide in the middle
    let panelKey = '';      // what the panel is showing
    let draft = null;       // the open form: { id, name, type, colours, seed }
    let shown = '';         // the look the form's sphere in the row is wearing
    let before = null;      // where the row was before a new world's form took it to the empty sphere
    let frame = 0;
    let lastWheel = 0;
    let watcher = null;

    const still = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const indexOf = (id) => slides.findIndex(s => s.dataset.id === id);
    const worldOf = (id) => (view ? view.list.find(w => w.id === id) : null) || null;
    const lookOf = (world) => (world ? { type: world.type, colours: coloursOf(world).id, seed: world.seed } : {});

    function measure() {
        slides = Array.from(row.children);
        centres = slides.map(s => s.offsetLeft + s.offsetWidth / 2);
        width = row.clientWidth;
    }

    /** Marks the slide in the middle and its neighbours, and draws any sphere near it that was still a plain ball. */
    function mark(i) {
        here = i;
        slides.forEach((s, k) => {
            s.classList.toggle('dwe-slide-here', k === i);
            s.classList.toggle('dwe-slide-near', Math.abs(k - i) <= NEAR);
            if (Math.abs(k - i) > DRAWN) return;
            const resting = s.querySelector('[data-rest]');
            const world = resting && worldOf(s.dataset.id);
            if (world) resting.outerHTML = worldOrb(world);
        });
        const prev = el.querySelector('.dwe-worlds-prev');
        const next = el.querySelector('.dwe-worlds-next');
        if (prev) prev.disabled = i <= 0;
        if (next) next.disabled = i >= slides.length - 1;
    }

    function nearest() {
        const mid = row.scrollLeft + width / 2;
        let best = 0;
        for (let k = 1; k < centres.length; k++) if (Math.abs(centres[k] - mid) < Math.abs(centres[best] - mid)) best = k;
        return best;
    }

    /** Once a frame while the row moves: which sphere is in the middle now. */
    function track() {
        frame = 0;
        if (!row || !row.isConnected) return;
        const i = nearest();
        if (i === here) return;
        mark(i);
        focus = slides[i].dataset.id;
        paintPanel();
    }

    function onScroll() {
        if (!frame) frame = requestAnimationFrame(track);
    }

    function moveTo(i, smooth) {
        if (i < 0 || i >= slides.length) return;
        const left = centres[i] - width / 2;
        if (smooth && !still()) { row.scrollTo({ left, behavior: 'smooth' }); return; }
        row.scrollTo({ left, behavior: 'instant' });
        if (i !== here) { mark(i); focus = slides[i].dataset.id; }
    }

    function step(by) {
        const i = Math.max(0, Math.min(slides.length - 1, here + by));
        const active = row.ownerDocument.activeElement;
        if (active && row.contains(active)) slides[i].querySelector('button').focus({ preventScroll: true });    // Enter must open the sphere that is coming, not the one that left
        moveTo(i, true);
    }

    function onWheel(e) {
        if (Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return;    // sideways: the row scrolls by itself
        if (el.scrollHeight > el.clientHeight + 1) return;        // the page has somewhere to go: the wheel is the page's
        e.preventDefault();
        if (e.timeStamp - lastWheel < WHEEL_GAP || Math.abs(e.deltaY) < 4) return;
        lastWheel = e.timeStamp;
        step(e.deltaY > 0 ? 1 : -1);
    }

    function onKey(e) {
        if (!row || !row.isConnected || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
        const t = e.target;
        if (t && t.closest && t.closest('input, textarea, select, [contenteditable], [role="menu"]')) return;    // the D button's menu has the arrow keys while it is open
        if (row.ownerDocument.querySelector('dialog[open]')) return;
        const by = { ArrowLeft: -1, ArrowRight: 1, Home: -slides.length, End: slides.length }[e.key];
        if (!by) return;
        e.preventDefault();
        step(by);
    }

    function wire() {
        row.addEventListener('scroll', onScroll, { passive: true });
        row.addEventListener('wheel', onWheel, { passive: false });
        row.ownerDocument.addEventListener('keydown', onKey);
        if (typeof ResizeObserver === 'function') {
            watcher = new ResizeObserver(() => {
                if (!row || !row.isConnected || row.clientWidth === width) return;
                measure();
                moveTo(Math.max(0, indexOf(focus)), false);
            });
            watcher.observe(row);
        }
    }

    function unwire() {
        if (frame) cancelAnimationFrame(frame);
        frame = 0;
        if (watcher) watcher.disconnect();
        watcher = null;
        if (row) row.ownerDocument.removeEventListener('keydown', onKey);
    }

    /** The form's choices as they stand on the page, so a redraw never loses them. */
    function readDraft() {
        const form = el && el.querySelector('.dwe-world-form');
        if (!form || !draft || (form.dataset.id || '') !== draft.id) return;
        const data = new FormData(form);
        draft = { ...draft, name: String(data.get('name') || ''), type: String(data.get('type') || draft.type), colours: String(data.get('colours') || draft.colours), seed: Number(data.get('seed')) || 0 };
    }

    const lookKey = (d) => `${d.id}:${d.type}:${d.colours}:${d.seed}`;

    /** Shows the form's look on its sphere in the row: the world being edited, or the empty sphere for a new one. */
    function preview() {
        if (!draft || shown === lookKey(draft)) return;
        const slide = slides[indexOf(draft.id)];
        const orb = slide && slide.querySelector('.dwe-orb');
        if (!orb) return;
        orb.outerHTML = orbHtml(draft, { uid: 'preview' });
        shown = lookKey(draft);
    }

    /** Puts a sphere back as it was before a form dressed it up. */
    function unpreview(id) {
        const slide = slides[indexOf(id)];
        const orb = slide && slide.querySelector('.dwe-orb');
        const world = worldOf(id);
        if (orb) orb.outerHTML = world ? worldOrb(world) : emptyOrbHtml();
        shown = '';
    }

    function paintPanel(force = false) {
        const panel = el.querySelector('.dwe-worlds-panel');
        if (!panel) return;
        const { mode, id } = panelMode(view.list, view.ui, focus);
        const key = `${mode}:${id}:${view.ui.error || ''}`;
        if (!force && key === panelKey) return;
        panelKey = key;
        panel.innerHTML = renderWorldsPanel(view.list, view.ui, { focus, draft, now: view.now });
        const first = panel.querySelector('[autofocus]');
        if (first) first.focus();
    }

    /**
     * Draws the Worlds screen into `target`, or leaves it when `next` is
     * null (another screen is up). Answers whether it drew.
     * next: { list, ui, now, html(focus) } where html gives the whole screen's markup.
     */
    function draw(target, next) {
        if (!next) { leave(); return false; }
        if (draft) readDraft();
        view = next;
        const list = next.list;
        if (focus === null || (focus && !list.some(w => w.id === focus))) {
            const was = Math.max(0, here - 1);    // a world that has gone: the one that took its place, or the last
            focus = list.length ? list[Math.min(was, list.length - 1)].id : '';
        }

        // A form opening or closing: it has a sphere of its own in the row, and brings the row to it.
        const { mode, id } = panelMode(list, next.ui, focus);
        const formId = mode === 'form' ? id : null;
        const closed = draft && (formId === null || draft.id !== formId) ? draft.id : null;
        if (formId === null) {
            if (draft && draft.id === '' && focus === '' && before !== null && list.some(w => w.id === before)) focus = before;    // a new world given up: back to where the row was
            draft = null;
            before = null;
        } else if (!draft || draft.id !== formId) {
            const world = worldOf(formId);
            draft = world
                ? { id: world.id, name: world.name, ...lookOf(world) }
                : { id: '', name: '', ...NEW_LOOK, seed: Math.floor(random() * MAX_SEED) };
            if (!world && before === null) before = focus;
            focus = formId;
            if (world && closed === null) shown = lookKey(draft);    // its sphere already looks like this
        }

        const sig = rowSignature(list);
        if (target !== el || !row || !row.isConnected || sig !== signature) {
            unwire();
            el = target;
            const top = el.scrollTop;
            el.innerHTML = next.html(focus);
            el.scrollTop = top;
            row = el.querySelector('.dwe-slides');
            signature = sig;
            here = -1;
            measure();
            wire();
            moveTo(Math.max(0, indexOf(focus)), false);
            if (here < 0) mark(Math.max(0, indexOf(focus)));
            shown = draft && draft.id ? lookKey({ ...draft, ...lookOf(worldOf(draft.id)) }) : '';
            paintPanel(true);
        } else {
            if (closed !== null) unpreview(closed);
            if (draft && closed !== null) shown = draft.id ? lookKey(draft) : '';
            paintPanel();
            const i = Math.max(0, indexOf(focus));
            if (nearest() !== here) moveTo(i, false);    // the screen was put away and brought back: the row starts from its left end again
            else if (i !== here) moveTo(i, true);
        }
        if (draft) preview();
        return true;
    }

    function leave() {
        unwire();
        el = null;
        row = null;
        slides = [];
        signature = null;
        panelKey = '';
        draft = null;
        before = null;
        shown = '';
    }

    /** A button on this screen was pressed. Answers whether it was one of this screen's own. */
    function click(action, btn, event) {
        if (!row || !row.isConnected) return false;
        if (action === 'world-pick') {
            const i = indexOf(btn.dataset.id);
            const byKey = event && event.detail === 0;    // Enter or a screen reader, not a pointer: there is no "middle" to bring it to first
            if (byKey || i === here) host.go({ level: 'world', worldId: btn.dataset.id });
            else moveTo(i, true);
            return true;
        }
        if (action === 'worlds-prev' || action === 'worlds-next') { step(action === 'worlds-prev' ? -1 : 1); return true; }
        if (action === 'world-shuffle' && draft) {
            readDraft();
            draft = { ...draft, seed: Math.floor(random() * MAX_SEED) };
            const seed = el.querySelector('.dwe-world-form [name=seed]');
            if (seed) seed.value = String(draft.seed);
            preview();
            return true;
        }
        return false;
    }

    /** Something in the form was chosen: show it on the sphere, and offer the new kind's colours. */
    function change(input) {
        const form = input && input.closest && input.closest('.dwe-world-form');
        if (!form || !draft) return false;
        if (input.name === 'type') {
            readDraft();
            draft = { ...draft, type: input.value, colours: kindOf(input.value).colours[0].id };
            const colours = form.querySelector('.dwe-colours');
            if (colours) colours.innerHTML = coloursChoices(draft);
            const hint = form.querySelector('.dwe-kind-hint');
            if (hint) hint.textContent = kindOf(draft.type).hint;
        } else if (input.name === 'colours') {
            readDraft();
        } else {
            return false;
        }
        preview();
        return true;
    }

    /** The form was sent: a new world, or the one being edited under its new name and look. */
    function submit(action, form) {
        if (action !== 'world-save') return false;
        const data = new FormData(form);
        const name = String(data.get('name') || '').trim();
        if (!name) return true;
        const look = { type: String(data.get('type') || ''), colours: String(data.get('colours') || ''), seed: Number(data.get('seed')) || 0 };
        const id = form.dataset.id || '';
        host.change(async () => {
            const t = now();
            if (id) {
                const world = await store.load(id);
                if (!world) throw new Error('That world could not be read');
                await store.save(setLook(rename(world, [], name, t), look, t));
            } else {
                const made = makeWorld(name, t, random, look);
                await store.save(made);
                focus = made.id;
                before = null;
            }
        });
        return true;
    }

    return { draw, click, change, submit, state: () => ({ focus, here, draft }) };
}
