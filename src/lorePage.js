/**
 * The few things the Lorebooks screens change on the page without a
 * redraw. A redraw replaces every box on the screen, and on a phone that
 * drops the keyboard; so while something is being typed, only the parts
 * round it are refreshed: the rows, the saved mark, a count.
 *
 * This is the only Lorebooks file that touches the page. The screens mark
 * each such part with data-lore-part, and src/lorebookActions.js says what
 * goes in it.
 *
 * @param {() => Element|null} root  the app's element, or null when it is closed
 */
export function makeLorePage(root) {
    const within = (selector) => {
        const el = root();
        return el ? el.querySelector(selector) : null;
    };
    return {
        /** Puts fresh markup into the part of the screen marked data-lore-part="part". Nothing when it isn't on screen. */
        put(part, html) {
            const el = within(`[data-lore-part="${part}"]`);
            if (el) el.innerHTML = html;
        },

        /** Narrows the tick list beside a find box to the books whose name holds every word typed. Ticks are left as they are. */
        narrow(input) {
            const list = input.parentElement ? input.parentElement.querySelector('.dwe-links-picks') : null;
            if (!list) return;
            const words = String(input.value || '').toLowerCase().split(/\s+/).filter(Boolean);
            for (const row of list.children) row.hidden = !words.every(w => (row.dataset.find || '').includes(w));
        },
    };
}

/**
 * Remembers how far each panel marked data-keep-scroll is scrolled, so a
 * redraw can put them back: call it before the screen is replaced, and
 * call what it returns after. A panel keeps its place only while its key
 * is the same, so a list of another book's entries starts at its top.
 */
export function keepScroll(el) {
    const at = new Map();
    for (const panel of el.querySelectorAll('[data-keep-scroll]')) if (panel.scrollTop) at.set(panel.dataset.keepScroll, panel.scrollTop);
    return () => {
        if (!at.size) return;
        for (const panel of el.querySelectorAll('[data-keep-scroll]')) {
            const top = at.get(panel.dataset.keepScroll);
            if (top) panel.scrollTop = top;
        }
    };
}
