/**
 * The Atlas, as far as it is built: the page that stands where it will
 * be. Pure markup. The Atlas itself (a world's map, its places, who is
 * where, what is going on in the world) is not built yet; what is here is
 * the page a swipe from the right brings in over a chapter's chat
 * (src/sidePages.js slides it, src/atlasPage.js puts it on the page), so
 * that the way to it is already in the hand.
 *
 * When the Atlas is built it goes in `.dwe-atlas-body`, and the shell
 * around it (the element that slides, its head, its ✕) can stay as it is.
 *
 * The page stands inside `.dwe-side-clip`, a frame the size of the screen
 * that cuts off whatever is outside it. A page waiting off the right edge
 * would otherwise make a phone's browser think the whole screen is twice
 * as wide (side-pages.css says more), so a page from the right must keep
 * that frame around it.
 */

import { esc } from './html.js';
import { iconSvg } from './icons.js';

/**
 * @param {object} [o]
 * @param {string} [o.world]  the name of the world the chapter is in
 */
export function atlasPageHtml({ world = '' } = {}) {
    const name = String(world ?? '').trim();
    return `<div class="dwe-side-clip"><section class="dwe-side dwe-atlas" data-side="right" aria-label="Atlas">
        <header class="dwe-side-head">
            <h2 class="dwe-side-title">Atlas</h2>
            <span class="dwe-side-note">Not built yet</span>
            <button type="button" class="dwe-side-x" data-action="atlas-close" aria-label="Close the Atlas" title="Back to the chat">✕</button>
        </header>
        <div class="dwe-side-body dwe-atlas-body">
            <div class="dwe-atlas-mark" aria-hidden="true">${iconSvg('map')}</div>
            <h3 class="dwe-atlas-name">${name ? esc(name) : 'This world'}</h3>
            <p class="dwe-atlas-about">This is where the Atlas will be: the map of ${name ? esc(name) : 'this world'}, its places, who is where, and what is going on in the world.</p>
            <p class="dwe-item-meta">It is not built yet. The maps and places that Copy from DES found are kept safe for it until it is.</p>
            <p class="dwe-item-meta">To go back to the chat, swipe back to the right or press ✕.</p>
        </div>
    </section></div>`;
}
