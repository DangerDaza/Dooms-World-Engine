/**
 * The full-screen view over SillyTavern.
 *
 * While it is open, SillyTavern's own screen is hidden (display: none, so
 * the browser doesn't lay it out or draw it) and made inert (so the Tab key
 * and screen readers skip it). Things SillyTavern adds to the page while
 * the view is open, such as popups and toasts, are left alone and show on
 * top, and so is the D button. Closing puts everything back exactly as it was.
 */

const HIDDEN = 'data-dwe-hidden';
const KEEP = new Set(['SCRIPT', 'STYLE', 'LINK', 'TEMPLATE', 'DIALOG']);
const KEEP_IDS = new Set(['toast-container', 'dwe-d']);    // SillyTavern's toasts, and the D button (src/dButton.js)

export function makeShell(doc = document) {
    let root = null;
    let onClose = null;
    let onEscape = null;
    let open = false;

    const onKey = (e) => {
        if (e.key !== 'Escape' || !open) return;
        if (doc.querySelector('dialog[open]')) return;    // a SillyTavern popup is up: Escape is for it
        if (e.target && e.target.closest && e.target.closest('.dwe-add-form, .dwe-sheet')) return;    // Escape in a form is the form's (app.js), never a lost draft
        e.preventDefault();
        if (onEscape && onEscape()) return;    // the screen that is up had something nearer to undo
        hide();
    };

    function hideSillyTavern() {
        for (const el of Array.from(doc.body.children)) {
            if (el === root || KEEP.has(el.tagName) || KEEP_IDS.has(el.id) || el.hasAttribute(HIDDEN)) continue;
            el.setAttribute(HIDDEN, el.inert ? 'inert' : '');
            el.inert = true;
        }
        doc.body.classList.add('dwe-open');
    }

    function showSillyTavern() {
        for (const el of Array.from(doc.querySelectorAll(`[${HIDDEN}]`))) {
            el.inert = el.getAttribute(HIDDEN) === 'inert';
            el.removeAttribute(HIDDEN);
        }
        doc.body.classList.remove('dwe-open');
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
        onClose(fn) { onClose = fn; },
        /** fn() is asked first when Escape is pressed; true means it dealt with it and the view stays open. */
        onEscape(fn) { onEscape = fn; },
    };
}
