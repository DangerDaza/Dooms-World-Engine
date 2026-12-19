/**
 * The Lorebooks screens that are not the Lorebooks tab itself: the
 * "Lorebooks" section shown on a world, campaign or story, and the
 * Lorebooks tab of a character. The tab (its three panels) is
 * src/loreLibraryScreens.js.
 * Pure: data in, markup out.
 *
 * lore: {
 *   index: [{ id, name, entries, always, off, canonOf }] | null   SillyTavern's books (null while they are listed);
 *                        a book's id is its name, and its counts are null until it has been read
 *   failed: boolean      they could not be listed
 *   book: object | null  the open book, for the book and entry screens
 *   bookGone: boolean
 *   feeds: boolean|null  false when this SillyTavern cannot take lorebook entries
 *   …and what the tab adds (see src/loreLibraryScreens.js)
 * }
 */

import { esc } from './html.js';
import { sortedBooks } from './lorebooks.js';
import { renderLibrary, routeAttr, count, bookName, LIST, NOT_LOADED, NOT_FOUND } from './loreLibraryScreens.js';

export const LORE_LEVELS = Object.freeze(['lorebooks', 'lorebook', 'lore-entry']);

const on = (yes) => (yes ? ' checked' : '');
const bookMeta = (b) => [
    Number.isInteger(b.entries) ? count(b.entries, 'entry', 'entries') : '',
    b.always ? `${b.always} always on` : '',
    b.off ? `${b.off} switched off` : '',
].filter(Boolean).join(' · ');

// ─── The Lorebooks section of a world, campaign, story or character ────────

/** When a library is long enough that a find box over the tick list helps. */
const FIND_FROM = 9;

/**
 * The books to tick. `shared` is a Map from a book's name to what already
 * shares it from above ("the world"), said beside that book. A name in
 * `ids` that SillyTavern has no book for is listed too, ticked, so that
 * saving the list never drops a link nobody chose to drop.
 */
function checks(lore, ids, shared = new Map()) {
    const books = sortedBooks(lore.index);
    const have = new Set(books.map(b => b.id));
    const gone = ids.filter(id => !have.has(id));
    const find = books.length >= FIND_FROM
        ? '<input class="dwe-input dwe-lore-find" type="text" inputmode="search" enterkeyhint="search" autocomplete="off" data-lore-input="pick-find" placeholder="Find a lorebook" aria-label="Find a lorebook in this list">'
        : '';
    return `${find}<div class="dwe-checks dwe-openings dwe-links-picks">${gone.map(id => `<label class="dwe-check" data-find="${esc(id.toLowerCase())}"><input type="checkbox" name="books" value="${esc(id)}" checked> <span>${esc(id)} <span class="dwe-item-meta">${NOT_FOUND}. Untick it to drop the link.</span></span></label>`).join('')}${books.map(b => `<label class="dwe-check" data-find="${esc(bookName(b).toLowerCase())}"><input type="checkbox" name="books" value="${esc(b.id)}"${on(ids.includes(b.id))}> <span>${esc(bookName(b))} <span class="dwe-item-meta">${esc([bookMeta(b), shared.has(b.id) ? `already shared by ${shared.get(b.id)}` : ''].filter(Boolean).join(' · '))}</span></span></label>`).join('')}</div>`;
}

/** What is shown in place of a list of books to tick when there are none. `more` is any further buttons. */
const emptyLibrary = (more = '') => `<p class="dwe-empty">SillyTavern has no lorebooks yet. Make one in the Lorebooks tab, or in SillyTavern's own World Info.</p>
    <div class="dwe-actions"><button type="button" class="dwe-btn dwe-btn-main" data-action="go" data-route="${routeAttr(LIST)}">Go to Lorebooks</button>${more}</div>`;

/** What the books attached at each level are for, and what its own are called on a row. */
const LAYER = Object.freeze({
    world: { says: 'Shared by every campaign in this world.', own: 'This world' },
    campaign: { says: 'On top of what the world shares: books for what only this campaign knows.', own: 'This campaign' },
    story: { says: 'On top of the world\'s and the campaign\'s: books for this story alone.', own: 'This story' },
});

/** One attached book as a row: its name opens it in the Lorebooks tab, and a tag says which layer it comes from. */
function layerRow(book, tag, own) {
    const counted = Number.isInteger(book.entries) ? `<span class="dwe-lore-row-count" title="${esc(count(book.entries, 'entry', 'entries'))}">${book.entries}</span>` : '';
    return `<li class="dwe-lore-row${own ? '' : ' dwe-links-shared'}">
        <button type="button" class="dwe-lore-row-open dwe-lore-book" data-action="go" data-route="${routeAttr({ level: 'lorebook', bookId: book.id })}" title="Open this lorebook">
            <span class="dwe-lore-row-line"><span class="dwe-lore-row-name">${esc(bookName(book))}</span>${counted}</span>
            <span class="dwe-lore-tags"><span class="dwe-lore-tag${own ? ' dwe-lore-tag-own' : ' dwe-lore-tag-none'}">${esc(tag)}</span></span>
        </button></li>`;
}

/** A link that leads nowhere, as a row: it opens what can be done about it in the Lorebooks tab. */
function goneRow(name) {
    return `<li class="dwe-lore-row dwe-lore-row-missing">
        <button type="button" class="dwe-lore-row-open dwe-lore-gone" data-action="go" data-route="${routeAttr({ level: 'lorebook', bookId: name })}" title="SillyTavern has no lorebook of this name any more. Open it to point the link at another book, or to remove it.">
            <span class="dwe-lore-row-line"><span class="dwe-lore-row-name">${esc(name)}</span></span>
            <span class="dwe-lore-tags"><span class="dwe-lore-tag dwe-lore-tag-gone">${NOT_FOUND}</span></span>
        </button></li>`;
}

/**
 * The "Lorebooks" section of a world, campaign or story: what it gets from
 * the layers above it, then its own.
 * @param {object} p
 * @param {string[]} p.ids      the books attached here
 * @param {Array<{from: string, ids: string[]}>} [p.above]  what the levels above already share
 * @param {'world'|'campaign'|'story'} p.what
 */
export function renderLinks({ ids, above = [], lore, ui, what }) {
    const head = '<h2 class="dwe-h2">Lorebooks</h2>';
    if (!lore || !lore.index) return `<section class="dwe-links">${head}<p class="dwe-item-meta">${lore && lore.failed ? esc(NOT_LOADED) : 'Loading lorebooks…'}</p></section>`;
    const byId = new Map(lore.index.map(b => [b.id, b]));
    const layer = LAYER[what];
    if (ui.linking) {
        const cancel = '<button type="button" class="dwe-btn" data-action="links-cancel">Cancel</button>';
        const shared = new Map();
        for (const a of above) for (const id of a.ids) if (!shared.has(id)) shared.set(id, `the ${a.from}`);
        return `<section class="dwe-links">${head}${lore.index.length || ids.length ? `<form class="dwe-sheet" data-action="links-save">
            <p class="dwe-item-meta">${layer.says} Tick the books that belong here.</p>${checks(lore, ids, shared)}
            <div class="dwe-actions"><button type="submit" class="dwe-btn dwe-btn-main">Save</button>${cancel}</div>
        </form>` : emptyLibrary(cancel)}</section>`;
    }
    const linked = ids.filter(id => byId.has(id));
    const lost = ids.filter(id => !byId.has(id));
    const rows = [];
    for (const a of above) for (const id of a.ids) if (byId.has(id)) rows.push(layerRow(byId.get(id), `From the ${a.from}`, false));
    for (const id of linked) rows.push(layerRow(byId.get(id), layer.own, true));
    for (const id of lost) rows.push(goneRow(id));
    return `<section class="dwe-links">${head}
        <p class="dwe-item-meta">${layer.says}${ids.length ? '' : ` None ${what === 'world' ? 'attached' : 'of its own'} yet.`}</p>
        ${rows.length ? `<ul class="dwe-lore-rows dwe-links-rows">${rows.join('')}</ul>` : ''}
        ${lost.length ? `<p class="dwe-item-meta">${count(lost.length, 'attached book is', 'attached books are')} not in SillyTavern any more (renamed or deleted there), and ${lost.length === 1 ? 'is' : 'are'} not used until ${lost.length === 1 ? 'its link points' : 'their links point'} at a book again. Open ${lost.length === 1 ? 'it' : 'one'} to do that.</p>` : ''}
        <div class="dwe-actions"><button type="button" class="dwe-btn" data-action="links-open">Choose lorebooks</button></div></section>`;
}

/**
 * The Lorebooks tab of a character's page. `c` is the character as the
 * version shown has them; on a campaign's version (`version`: { campaign,
 * name, own, base }) the tab also says whether that version uses Base's
 * books or its own in their place.
 */
export function renderCharacterBooks(c, lore, ui, version = null) {
    if (!lore || !lore.index) return `<section class="dwe-sheet"><p class="dwe-empty">${lore && lore.failed ? esc(NOT_LOADED) : 'Loading lorebooks…'}</p></section>`;
    const name = c.name || 'this character';
    const theirs = c.imported && c.imported.lorebook ? c.imported.lorebook : '';
    const des = theirs ? `<p class="dwe-item-meta">In DES their lorebook was "${esc(theirs)}".${(c.lorebooks || []).includes(theirs) ? '' : lore.index.some(b => b.id === theirs) ? ' It is in the list below; tick it to attach it.' : ' SillyTavern has no book of that name now.'}</p>` : '';
    if (!lore.index.length && !(c.lorebooks || []).length) return `<section class="dwe-sheet">${des}${emptyLibrary()}</section>`;
    const saved = ui.saved ? '<span class="dwe-saved" role="status">Saved</span>' : '';
    if (version) {
        const where = esc(version.name || 'this campaign');
        const baseList = version.base.length ? version.base.map(esc).join(', ') : 'none';
        const pick = (value, label, about, chosen) => `<label class="dwe-check dwe-opening"><input type="radio" name="books-from" value="${value}"${chosen ? ' checked' : ''}> <span>${label} <span class="dwe-item-meta">${about}</span></span></label>`;
        return `<form class="dwe-sheet" data-action="char-books-save" data-id="${esc(c.id)}" data-version="${esc(version.campaign)}">
        <p class="dwe-sub">Books about ${esc(name)} in ${where}. They go with ${esc(name)} into every chapter of ${where} they are in.</p>
        <fieldset class="dwe-fieldset"><legend>Which books this version uses</legend><div class="dwe-checks dwe-openings">
            ${pick('base', 'The same as Base', `Base's books: ${baseList}.`, !version.own)}
            ${pick('own', 'Its own, in place of Base\'s', `Only the books ticked below are used in ${where}; Base's stay out of it.`, version.own)}
        </div></fieldset>
        ${des}${checks(lore, c.lorebooks || [])}
        <div class="dwe-actions"><button type="submit" class="dwe-btn dwe-btn-main">Save</button>${saved}</div>
    </form>`;
    }
    return `<form class="dwe-sheet" data-action="char-books-save" data-id="${esc(c.id)}">
        <p class="dwe-sub">Books about ${esc(name)}. They go with ${esc(name)} into every chapter they are in, whatever the world or campaign, unless a campaign's version of them has books of its own.</p>
        ${des}${checks(lore, c.lorebooks || [])}
        <div class="dwe-actions"><button type="submit" class="dwe-btn dwe-btn-main">Save</button>${saved}</div>
    </form>`;
}

/** The screen for a Lorebooks route. */
export function renderLoreScreen(route, lore, ui, parts) {
    return renderLibrary(lore, route, ui, parts);
}
