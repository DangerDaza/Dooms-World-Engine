/**
 * The view over SillyTavern. It covers one of two things:
 *
 *   'all'   SillyTavern's whole screen, for Dooms World Engine's own screens
 *           (Worlds, the Workshop, Lorebooks, Settings and the rest).
 *   'chat'  only SillyTavern's chat area, for Doom Scroll, which stands where
 *           that chat was. SillyTavern's top bar stays up, with its drawers,
 *           menus and popups over the view, as they are over its own chat.
 *
 * What is covered is hidden (display: none, so the browser doesn't lay it
 * out or draw it) and made inert (so the Tab key and screen readers skip
 * it). Things SillyTavern adds to the page while the view is open, such as
 * popups and toasts, are left alone and show on top, and so is the D
 * button. Closing puts everything back exactly as it was.
 */

const HIDDEN = 'data-dwe-hidden';
const KEEP = new Set(['SCRIPT', 'STYLE', 'LINK', 'TEMPLATE', 'DIALOG']);
const KEEP_IDS = new Set(['toast-container', 'dwe-d']);    // SillyTavern's toasts, and the D button (src/dButton.js)
const CHAT_IDS = new Set(['sheld']);    // SillyTavern's chat area: its messages and its message box. Everything else of its is the top bar's.
const OPEN = 'dwe-open';      // on the body while the view is up
const UNDER = 'dwe-under';    // and this while it covers the chat area only, so the sheets can put it under SillyTavern's top bar
const CLEAR = 'dwe-clear';    // Doom Scroll with everything but the chat slid away (src/clearView.js): any change of cover brings it all back
const SLIDING = 'dwe-clearing';    // and that slide under way

export function makeShell(doc = document) {
    let root = null;
    let onClose = null;
    let onShow = null;
    let onEscape = null;
    let open = false;
    let covers = 'all';

    const onKey = (e) => {
        if (e.key !== 'Escape' || !open) return;
        if (doc.querySelector('dialog[open]')) return;    // a SillyTavern popup is up: Escape is for it
        if (covers === 'chat' && doc.querySelector('.drawer-content.openDrawer')) return;    // so is one of its drawers, open over Doom Scroll
        if (e.target && e.target.closest && e.target.closest('.dwe-add-form, .dwe-sheet')) return;    // Escape in a form is the form's (app.js), never a lost draft
        e.preventDefault();
        if (onEscape && onEscape()) return;    // the screen that is up dealt with it
        hide();
    };

    function showSillyTavern() {
        for (const el of Array.from(doc.querySelectorAll(`[${HIDDEN}]`))) {
            el.inert = el.getAttribute(HIDDEN) === 'inert';
            el.removeAttribute(HIDDEN);
        }
        doc.body.classList.remove(OPEN, UNDER, CLEAR, SLIDING);
    }

    function hideSillyTavern() {
        showSillyTavern();    // whatever the other cover had hidden comes back first
        for (const el of Array.from(doc.body.children)) {
            if (el === root || KEEP.has(el.tagName) || KEEP_IDS.has(el.id)) continue;
            if (covers === 'chat' && !CHAT_IDS.has(el.id)) continue;
            el.setAttribute(HIDDEN, el.inert ? 'inert' : '');
            el.inert = true;
        }
        doc.body.classList.add(OPEN);
        doc.body.classList.toggle(UNDER, covers === 'chat');
    }

    function show() {
        if (open) return root;
        if (!root) {
            root = doc.createElement('div');
            root.id = 'dwe-root';
            root.setAttribute('role', 'application');
            root.setAttribute('aria-label', 'Dooms World Engine');
        }
        doc.body.insertBefore(root, doc.getElementById('dwe-d'));    // last, but before the D button, so the Tab key reaches the screen first
        hideSillyTavern();
        open = true;
        doc.addEventListener('keydown', onKey, true);
        if (onShow) onShow();
        return root;
    }

    function hide() {
        if (!open) return;
        open = false;
        doc.removeEventListener('keydown', onKey, true);
        showSillyTavern();
        root.remove();
        if (onClose) onClose();
    }

    return {
        show,
        hide,
        isOpen: () => open,
        root: () => root,
        /**
         * What the view covers from now on: 'chat' for SillyTavern's chat
         * area only (Doom Scroll), 'all' for its whole screen. Asking for the
         * one it has changes nothing, so a screen may say it on every draw.
         */
        cover(what) {
            const next = what === 'chat' ? 'chat' : 'all';
            if (next === covers) return;
            covers = next;
            if (open) hideSillyTavern();
        },
        covers: () => covers,
        onClose(fn) { onClose = fn; },
        /** fn() is called each time the view is put up. */
        onShow(fn) { onShow = fn; },
        /** fn() is asked first when Escape is pressed; true means it dealt with it and the view stays as it is. */
        onEscape(fn) { onEscape = fn; },
    };
}
