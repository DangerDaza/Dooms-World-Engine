/**
 * The Atlas in the chapter view, as far as it is built: a page that a
 * swipe from the right brings in over the chat, and that says the Atlas
 * is not built yet (src/atlasScreens.js is its markup). It is one of the
 * chapter view's tools (src/chapterView.js `tools`) with no button in
 * the header, and the right of the two side pages (src/sidePages.js,
 * which does the sliding). The only Atlas file that touches the page.
 *
 * When the Atlas is built, this is where it joins the chapter view: what
 * it shows goes on the page this tool mounts, and what it knows of the
 * chapter in play it adds with `play.addPart`, as every part does.
 */

import { atlasPageHtml } from './atlasScreens.js';
import { displayName } from './model.js';

/**
 * @param {object} deps
 * @param {object} deps.pages  src/sidePages.js
 */
export function makeAtlasPage({ pages }) {
    let el = null;       // the page that slides
    let holder = null;   // the frame around it, which is what is put on and taken off the chapter's frame

    /** What src/sidePages.js is handed for the right side. */
    const page = { get el() { return el; }, ready: () => !!el, show() {}, hide() {} };

    function unmount() {
        if (!el) return;
        pages.drop('right', page);
        (holder || el).remove();
        el = null;
        holder = null;
    }

    return {
        name: 'atlas',
        /**
         * @param {Element} frame    the chapter's frame (.dwe-chapter)
         * @param {object} current   the chapter shown: the one in play, or a finished one's record
         */
        mount(frame, current) {
            unmount();
            frame.insertAdjacentHTML('beforeend', atlasPageHtml({ world: current && current.world ? displayName(current.world, '') : '' }));
            holder = frame.querySelector('.dwe-side-clip');
            el = frame.querySelector('.dwe-atlas');
            if (el) pages.put('right', page);
        },
        unmount,
        click(action) {
            if (!el || action !== 'atlas-close') return false;
            pages.close();
            return true;
        },
        /** Escape puts the page away. False: it was not up. */
        escape() {
            if (!el || pages.which() !== 'right') return false;
            pages.close();
            return true;
        },
        mounted: () => !!el,
    };
}
