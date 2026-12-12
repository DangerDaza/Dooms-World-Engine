/**
 * Cast View on the page: who is in the scene, as portrait cards beside
 * the chat (a row of faces above the message box on a narrow screen),
 * kept in step with the chat while it is written. The only Cast View
 * file that touches the page; src/castViewScreens.js is its markup and
 * src/castKeeper.js answers who is here and does what its buttons ask.
 *
 * It is one of the chapter view's tools (src/chapterView.js `tools`): a
 * button in the chapter's header, and a panel of its own inside the
 * chapter's frame.
 *
 * How it stays light:
 * - While a reply is written it looks at the chat a few times a second,
 *   not on every word.
 * - A card that is still the same card is never drawn again: its picture,
 *   the word on it and its ring are changed in place, so a face doesn't
 *   blink when its mood changes.
 * - While someone types in the "Bring someone in" box only the list under
 *   the box is replaced, so a phone keeps its keyboard.
 */

import { panelHtml, toggleHtml, cardOf, countText, wasText, detailHtml, manageHtml, manageBodyHtml } from './castViewScreens.js';

/** How often the chat is looked at while a reply is being written, in milliseconds. */
export const LIVE_EVERY = 250;
/** From this width a sheet's box is typed in at once; under it a phone's keyboard would cover the sheet it had just opened. */
const WIDE = '(min-width: 1000px)';
const NOT_SAVED = 'That could not be saved. Nothing was changed; try again.';

/**
 * @param {object} deps
 * @param {object} deps.keeper  src/castKeeper.js
 * @param {object} deps.play    src/play.js
 * @param {{ get(): boolean | null, set(open: boolean): void }} [deps.place]  whether the panel is unfolded, kept for this device
 * @param {Window} [deps.win]
 */
export function makeCastView({ keeper, play, place = null, win = globalThis.window, log = console }) {
    let unfolded = true;
    const folds = place || { get: () => unfolded, set: (v) => { unfolded = v; } };
    const isOpen = () => folds.get() !== false;

    let frame = null;        // the chapter's frame while this is on it
    let aside = null;
    let el = null;
    let chat = null;         // the chat being shown
    let reading = null;      // the finished chapter's record while one is read
    let sheet = null;        // null | { kind: 'detail', key } | { kind: 'manage', find }
    let sheetHtml = '';
    let bodyHtml = '';
    let wasOpen = false;     // those here earlier are unfolded
    let error = '';
    let busy = false;        // something asked for is being saved
    let drawn = false;       // the cards have been drawn once: a card added later is an arrival
    let seen = 0;            // how many messages the chat had when the cards were last drawn
    let frameAsk = 0;
    let timer = 0;
    let stopWatching = null;
    let readList = null;

    const fromHtml = (html) => { const t = aside.ownerDocument.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
    const record = () => reading || play.current();

    /** Who is here, for what is on the page: the chapter in play, or the finished one being read. */
    function listNow() {
        if (!reading) return keeper.list();
        if (!readList) readList = keeper.listRead(reading, typeof chat.all === 'function' ? chat.all() : chat.messages());
        return readList;
    }

    // ─── Drawing ────────────────────────────────────────────────────────────

    function patch(node, c) {
        const img = node.querySelector('img');
        if (img && img.getAttribute('src') !== c.picture) img.setAttribute('src', c.picture);
        const tag = node.querySelector('.dwe-cv-tag');
        if (tag.textContent !== c.tag) { tag.textContent = c.tag; tag.hidden = !c.tag; }
        node.classList.toggle('dwe-cv-speaking', c.speaking);
        node.classList.toggle('dwe-cv-arriving', c.arriving);
        const label = `${c.name}${c.tag ? `, ${c.tag.toLowerCase()}` : ''}`;
        if (node.getAttribute('aria-label') !== label) node.setAttribute('aria-label', label);
    }

    /** Brings a row of cards up to the list: adds, moves, changes and drops only what differs. */
    function reconcile(holder, cards, { arrivals = false } = {}) {
        const have = new Map();
        for (const node of holder.children) have.set(node.dataset.key, node);
        let at = holder.firstElementChild;
        for (const c of cards) {
            let node = have.get(c.key);
            have.delete(c.key);
            if (node && node.dataset.sig !== c.sig) {
                const fresh = fromHtml(c.html);
                node.replaceWith(fresh);
                if (at === node) at = fresh;
                node = fresh;
            } else if (!node) {
                node = fromHtml(c.html);
                if (arrivals) node.classList.add('dwe-cv-new');
            } else patch(node, c);
            node.dataset.sig = c.sig;
            if (node === at) at = at.nextElementSibling; else holder.insertBefore(node, at);
        }
        for (const node of have.values()) node.remove();
    }

    function whereOf(list, key) {
        for (const [where, entries] of [['here', list.here], ['was', list.earlier], ['hidden', list.hidden]]) {
            const e = entries.find(x => x.key === key);
            if (e) return { e, where };
        }
        return null;
    }

    function drawSheet(list) {
        const current = record();
        const library = current ? current.library : null;
        let found = null;
        if (sheet && sheet.kind === 'detail') {
            found = whereOf(list, sheet.key);
            if (!found) sheet = null;    // they are no longer anywhere on the list (the Workshop lost them, the message was deleted)
        }
        if (!sheet) {
            if (!el.sheet.hidden) { el.sheet.hidden = true; el.sheet.innerHTML = ''; }
            sheetHtml = '';
            bodyHtml = '';
        } else if (sheet.kind === 'detail') {
            const html = detailHtml(found.e, { where: found.where, library, reading: !!reading, error, busy });
            if (html !== sheetHtml) { el.sheet.innerHTML = html; sheetHtml = html; bodyHtml = ''; }
            el.sheet.hidden = false;
        } else {
            const o = { library, query: sheet.find, from: keeper.from(), error, busy };
            const body = manageBodyHtml(list, o);
            if (!el.sheet.querySelector('.dwe-cv-manage')) { el.sheet.innerHTML = manageHtml(list, o); bodyHtml = body; } else {
                if (body !== bodyHtml) { el.sheet.querySelector('.dwe-cv-manage-body').innerHTML = body; bodyHtml = body; }
                const line = el.sheet.querySelector('.dwe-cv-error');
                const want = error ? `<p class="dwe-error" role="alert"></p>` : '';
                if ((line.firstElementChild ? line.firstElementChild.textContent : '') !== error) { line.innerHTML = want; if (error) line.firstElementChild.textContent = error; }
            }
            sheetHtml = '';
            el.sheet.hidden = false;
        }
        const chosen = sheet && sheet.kind === 'detail' ? sheet.key : '';
        for (const node of aside.querySelectorAll('.dwe-cv-card[aria-current]')) if (node.dataset.key !== chosen) node.removeAttribute('aria-current');
        if (chosen) for (const node of aside.querySelectorAll('.dwe-cv-card')) if (node.dataset.key === chosen) node.setAttribute('aria-current', 'true');
        for (const btn of aside.querySelectorAll('[data-action="cast-manage"]')) btn.setAttribute('aria-expanded', sheet && sheet.kind === 'manage' ? 'true' : 'false');
        aside.classList.toggle('dwe-cv-sheet-open', !!sheet);
    }

    function draw() {
        if (!aside) return;
        const list = listNow();
        if (!list) return;
        const count = countText(list, !!reading);
        if (el.count.textContent !== count) el.count.textContent = count;
        if (el.badge) {
            const n = String(list.here.length);
            if (el.badge.textContent !== n) el.badge.textContent = n;
            el.badge.hidden = !list.here.length;
        }
        // someone arrives with a new message, a reply being written, or "Bring in"; a whole chat loading at once is not an arrival
        const n = reading ? 0 : chat.messages().length;
        reconcile(el.here, list.here.map(e => cardOf(e)), { arrivals: drawn && Math.abs(n - seen) <= 1 });
        seen = n;
        const was = list.earlier;
        el.wasToggle.hidden = !was.length;
        if (was.length) {
            const text = wasText(was.length);
            if (el.wasToggle.textContent !== text) el.wasToggle.textContent = text;
            el.wasToggle.setAttribute('aria-expanded', wasOpen ? 'true' : 'false');
        }
        el.was.hidden = !was.length || !wasOpen;
        reconcile(el.was, el.was.hidden ? [] : was.map(e => cardOf(e)));
        drawSheet(list);
        drawn = true;
    }

    /** Looks at the chat again on the next frame; while a reply is written, again a moment later. */
    function wake() {
        if (!aside || frameAsk) return;
        frameAsk = win.requestAnimationFrame(() => {
            frameAsk = 0;
            try { draw(); } catch (err) { log.error('[Dooms World Engine] Cast View', err); }
            if (chat && chat.busy()) later();
        });
    }
    function later() {
        if (!aside || timer) return;
        timer = win.setTimeout(() => { timer = 0; wake(); }, LIVE_EVERY);
    }

    // ─── What the person does ──────────────────────────────────────────────

    function setFolded(open) {
        folds.set(open);
        if (!frame) return;
        frame.dataset.cv = open ? 'open' : 'closed';
        const btn = frame.querySelector('.dwe-cv-toggle');
        if (btn) { btn.setAttribute('aria-pressed', open ? 'true' : 'false'); btn.title = open ? 'Hide Cast View' : 'Show Cast View'; }
        if (!open) { sheet = null; error = ''; }
        draw();
    }

    function openSheet(next) {
        sheet = next;
        error = '';
        draw();
        if (next && next.kind === 'manage' && win.matchMedia && win.matchMedia(WIDE).matches) {
            const box = el.sheet.querySelector('.dwe-cv-find');
            if (box) box.focus();
        }
    }

    /** Runs something the keeper saves, showing that it is being done and whether it worked. */
    async function run(fn, after) {
        if (busy || reading) return;
        busy = true;
        error = '';
        draw();
        let ok = false;
        try { ok = await fn(); } catch (err) { log.error('[Dooms World Engine] Cast View', err); }
        busy = false;
        if (!aside) return;
        if (ok) after(ok); else error = NOT_SAVED;
        draw();
    }

    function click(action, btn) {
        if (!aside || !action.startsWith('cast-')) return false;
        const key = btn.dataset.key || '';
        switch (action) {
            case 'cast-toggle': setFolded(!isOpen()); break;
            case 'cast-card': openSheet(sheet && sheet.kind === 'detail' && sheet.key === key ? null : { kind: 'detail', key }); break;
            case 'cast-sheet-close': openSheet(null); break;
            case 'cast-manage': openSheet(sheet && sheet.kind === 'manage' ? null : { kind: 'manage', find: '' }); break;
            case 'cast-earlier': wasOpen = !wasOpen; draw(); break;
            case 'cast-bring': {
                const id = btn.dataset.id || '';
                const fromDetail = !!sheet && sheet.kind === 'detail';
                run(() => keeper.bring(id), () => { sheet = fromDetail ? { kind: 'detail', key: id } : null; });
                break;
            }
            case 'cast-hide': run(() => keeper.hide(key), () => { sheet = null; }); break;
            case 'cast-show': run(() => keeper.show(key), () => {}); break;
            case 'cast-adopt': run(() => keeper.adopt(key), (made) => { sheet = { kind: 'detail', key: made.id }; }); break;
            default: return false;
        }
        return true;
    }

    /** A choice in the sheet changed. */
    function change(input) {
        if (!aside || !input || input.dataset.action !== 'cast-from' || !input.checked || reading) return false;
        keeper.setFrom(input.value).catch(err => log.error('[Dooms World Engine] Cast View', err));
        return true;
    }

    /** Typing in the "Bring someone in" box narrows the list under it. */
    function onInput(e) {
        const box = e.target.closest && e.target.closest('.dwe-cv-find');
        if (!box || !sheet || sheet.kind !== 'manage') return;
        sheet.find = box.value;
        draw();
    }

    /** Escape closes the sheet. False: there was nothing of Cast View's to close. */
    function escape() {
        if (!aside || !sheet) return false;
        openSheet(null);
        return true;
    }

    // ─── On and off the page ───────────────────────────────────────────────

    function unmount() {
        if (!aside) return;
        if (frameAsk) win.cancelAnimationFrame(frameAsk);
        if (timer) win.clearTimeout(timer);
        frameAsk = 0;
        timer = 0;
        if (stopWatching) stopWatching();
        aside.removeEventListener('input', onInput);
        aside.remove();
        if (frame) delete frame.dataset.cv;
        frame = null;
        aside = null;
        el = null;
        chat = null;
        reading = null;
        readList = null;
        sheet = null;
        sheetHtml = '';
        bodyHtml = '';
        error = '';
        busy = false;
        drawn = false;
        seen = 0;
        stopWatching = null;
    }

    /**
     * Puts the panel into a chapter's frame.
     * @param {Element} target   the chapter's frame (.dwe-chapter)
     * @param {object} current   the chapter shown: the one in play, or a finished one's record
     * @param {object} o
     * @param {boolean} [o.reading]  a finished chapter, only read
     * @param {object} o.chat        the chat being shown: SillyTavern's open one, or the finished chapter's (src/readChat.js)
     */
    function mount(target, current, { reading: finished = false, chat: shown } = {}) {
        unmount();
        const main = target.querySelector('.dwe-ch-main');
        if (!main || !shown) return;
        frame = target;
        chat = shown;
        reading = finished ? current : null;
        main.insertAdjacentHTML('beforeend', panelHtml({ reading: !!reading }));
        aside = main.querySelector('.dwe-cv');
        el = {
            count: aside.querySelector('.dwe-cv-count'), here: aside.querySelector('.dwe-cv-here'), was: aside.querySelector('.dwe-cv-was'),
            wasToggle: aside.querySelector('.dwe-cv-was-toggle'), sheet: aside.querySelector('.dwe-cv-sheet'), badge: frame.querySelector('.dwe-cv-toggle .dwe-cv-badge'),
        };
        frame.dataset.cv = isOpen() ? 'open' : 'closed';
        aside.addEventListener('input', onInput);
        draw();
        if (!reading) {
            stopWatching = chat.watch((what) => { if (what === 'STREAM_TOKEN_RECEIVED') later(); else wake(); });
            if (chat.busy()) later();
        }
    }

    keeper.onChange(() => { readList = null; wake(); });

    return {
        /** The button for the chapter's header. */
        headHtml: () => toggleHtml(isOpen()),
        mount,
        unmount,
        click,
        submit: () => false,
        change,
        escape,
        mounted: () => !!aside,
    };
}
