/**
 * The Lorebooks screens that are not the library itself: the import from
 * SillyTavern, the "Lorebooks" section shown on a world, campaign or story,
 * and the Lorebooks tab of a character. The library (the three panels of
 * the Lorebooks tab) is src/loreLibraryScreens.js.
 * Pure: data in, markup out.
 *
 * lore: {
 *   index: [{ id, name, entries, always, off, from, updatedAt }] | null   (null while it loads)
 *   failed: boolean      the list could not be read
 *   book: object | null  the open book, for the book and entry screens
 *   bookGone: boolean
 *   feeds: boolean|null  false when this SillyTavern cannot take lorebook entries
 *   imp: the import screen's state (see renderLoreImport)
 *   …and what the library screen adds (see src/loreLibraryScreens.js)
 * }
 */

import { esc } from './html.js';
import { sortedBooks } from './lorebooks.js';
import { renderLibrary, routeAttr, count, bookName, LIST, NOT_LOADED } from './loreLibraryScreens.js';

export const LORE_LEVELS = Object.freeze(['lorebooks', 'lorebook', 'lore-entry', 'lore-import']);

const on = (yes) => (yes ? ' checked' : '');
const bookMeta = (b) => [
    count(b.entries, 'entry', 'entries'),
    b.always ? `${b.always} always on` : '',
    b.off ? `${b.off} switched off` : '',
].filter(Boolean).join(' · ');

// ─── Import from SillyTavern ───────────────────────────────────────────────

/**
 * imp: { status: 'looking'|'none'|'unreachable'|'ready'|'running'|'done'|'failed',
 *        books: [{ name, here: boolean }], pick: 'new'|'all'|'none', progress: { done, total, name }, result }
 */
export function renderLoreImport(lore, ui, { header, crumbs, errorLine }) {
    const imp = (lore && lore.imp) || { status: 'looking' };
    let body = '';
    if (imp.status === 'looking') body = '<p class="dwe-empty">Looking for SillyTavern lorebooks…</p>';
    else if (imp.status === 'none') body = '<p class="dwe-empty">No lorebooks were found in this SillyTavern.</p>';
    else if (imp.status === 'unreachable') body = '<p class="dwe-error" role="alert">SillyTavern\'s lorebooks could not be listed. Check the connection to SillyTavern, then open this screen again.</p>';
    else if (imp.status === 'running') {
        const p = imp.progress || { done: 0, total: 0, name: '' };
        body = `<p class="dwe-import-progress" role="status">Copying lorebooks: ${p.done} of ${p.total}${p.name ? ` (${esc(p.name)})` : ''}…</p>
            <progress class="dwe-progress" max="${Math.max(1, p.total)}" value="${p.done}"></progress>
            <p class="dwe-item-meta">Keep this screen open until it finishes. If it is cut short, run it again; books already copied are kept.</p>`;
    } else if (imp.status === 'done') {
        const r = imp.result;
        const made = r.added + r.updated;
        body = `<p class="dwe-import-progress" role="status">Done. ${made ? `Copied ${count(made, 'lorebook')} with ${count(r.entries, 'entry', 'entries')}` : 'No lorebooks were copied'}.${r.updated ? ` ${count(r.updated, 'was', 'were')} already here and ${r.updated === 1 ? 'is' : 'are'} now up to date.` : ''}</p>
            ${r.linked ? `<p>Linked ${count(r.linked, 'character')} from DES to ${r.linked === 1 ? 'its' : 'their'} lorebook.</p>` : ''}
            ${r.limited ? `<p class="dwe-item-meta">${count(r.limited, 'entry was', 'entries were')} tied to certain SillyTavern character cards. Here ${r.limited === 1 ? 'it applies' : 'they apply'} wherever the book is linked.</p>` : ''}
            ${r.missed.length ? `<p class="dwe-error">These could not be read and were left out: ${esc(r.missed.join(', '))}. Run the import again to retry them.</p>` : ''}
            <div class="dwe-actions"><button type="button" class="dwe-btn dwe-btn-main" data-action="go" data-route="${routeAttr(LIST)}">See the lorebooks</button></div>`;
    } else {
        const books = imp.books || [];
        const here = books.filter(b => b.here).length;
        const ticked = (b) => (imp.pick === 'all' ? true : imp.pick === 'none' ? false : !b.here);
        body = `<form class="dwe-sheet" data-action="lore-import-run">
            <p>Found ${count(books.length, 'lorebook')} in SillyTavern.${here ? ` ${count(here, 'is', 'are')} already here.` : ''}</p>
            ${imp.status === 'failed' ? '<p class="dwe-error" role="alert">The import stopped before it finished. Books already copied are kept; run it again to carry on.</p>' : ''}
            ${here ? '<p class="dwe-item-meta">A book that is already here is left alone unless you tick it. Copying it again brings it up to date: entries copied before are replaced with SillyTavern\'s, and entries you added here stay.</p>' : ''}
            <div class="dwe-actions">
                <button type="button" class="dwe-btn" data-action="lore-import-pick" data-pick="new">Tick the new ones</button>
                <button type="button" class="dwe-btn" data-action="lore-import-pick" data-pick="all">Tick all</button>
                <button type="button" class="dwe-btn" data-action="lore-import-pick" data-pick="none">Untick all</button>
            </div>
            <ul class="dwe-picks">${books.map(b => `<li><label class="dwe-check"><input type="checkbox" name="book" value="${esc(b.name)}"${on(ticked(b))}> <span>${esc(b.name)} <span class="dwe-item-meta">${b.here ? 'Already here' : 'New'}</span></span></label></li>`).join('')}</ul>
            <div class="dwe-actions dwe-import-go"><button type="submit" class="dwe-btn dwe-btn-main">Copy the ticked lorebooks</button></div>
        </form>`;
    }
    return `${header('Import from SillyTavern', 'Copies lorebooks from SillyTavern\'s World Info, which is also where DES kept its Lore Library. Nothing in SillyTavern or DES is changed.', crumbs([{ label: 'Lorebooks', to: LIST }, { label: 'Import from SillyTavern' }]))}
        <main class="dwe-body">${errorLine(ui)}${body}
        <h2 class="dwe-h2">What comes across</h2>
        <ul class="dwe-plain">
            <li>Every entry, with its title, keywords, text and settings.</li>
            <li>Characters brought over from DES are linked to the book DES had for them, once that book is here.</li>
        </ul>
        <p class="dwe-item-meta">Left behind: DES's lorebook campaigns (worlds and campaigns do that job here), which books are switched on in SillyTavern, and an entry's tie to certain SillyTavern character cards.</p>
        <p class="dwe-item-meta">If a copied book is also switched on in SillyTavern itself, SillyTavern's own copy is the one used in a chapter, so nothing is told twice.</p></main>`;
}

// ─── The Lorebooks section of a world, campaign, story or character ────────

/** When a library is long enough that a find box over the tick list helps. */
const FIND_FROM = 9;

/**
 * The books to tick. `shared` is a Map from a book's id to what already
 * shares it from above ("the world"), said beside that book.
 */
function checks(lore, ids, shared = new Map()) {
    const books = sortedBooks(lore.index);
    const find = books.length >= FIND_FROM
        ? '<input class="dwe-input dwe-lore-find" type="text" inputmode="search" enterkeyhint="search" autocomplete="off" data-lore-input="pick-find" placeholder="Find a lorebook" aria-label="Find a lorebook in this list">'
        : '';
    return `${find}<div class="dwe-checks dwe-openings dwe-links-picks">${books.map(b => `<label class="dwe-check" data-find="${esc(bookName(b).toLowerCase())}"><input type="checkbox" name="books" value="${esc(b.id)}"${on(ids.includes(b.id))}> <span>${esc(bookName(b))} <span class="dwe-item-meta">${esc([bookMeta(b), shared.has(b.id) ? `already shared by ${shared.get(b.id)}` : ''].filter(Boolean).join(' · '))}</span></span></label>`).join('')}</div>`;
}

/** What is shown in place of a list of books to tick when there are none. `more` is any further buttons. */
const emptyLibrary = (more = '') => `<p class="dwe-empty">The lorebook library is empty. Make a book, or bring yours over from SillyTavern, in the Lorebooks tab.</p>
    <div class="dwe-actions"><button type="button" class="dwe-btn dwe-btn-main" data-action="go" data-route="${routeAttr(LIST)}">Go to Lorebooks</button>${more}</div>`;

/** What the books attached at each level are for, and what its own are called on a row. */
const LAYER = Object.freeze({
    world: { says: 'Shared by every campaign in this world.', own: 'This world' },
    campaign: { says: 'On top of what the world shares: books for what only this campaign knows.', own: 'This campaign' },
    story: { says: 'On top of the world\'s and the campaign\'s: books for this story alone.', own: 'This story' },
});

/** One attached book as a row: its name opens it in the Lorebooks tab, and a tag says which layer it comes from. */
function layerRow(book, tag, own) {
    return `<li class="dwe-lore-row${own ? '' : ' dwe-links-shared'}">
        <button type="button" class="dwe-lore-row-open dwe-lore-book" data-action="go" data-route="${routeAttr({ level: 'lorebook', bookId: book.id })}" title="Open this lorebook">
            <span class="dwe-lore-row-line"><span class="dwe-lore-row-name">${esc(bookName(book))}</span><span class="dwe-lore-row-count" title="${esc(count(book.entries, 'entry', 'entries'))}">${book.entries}</span></span>
            <span class="dwe-lore-tags"><span class="dwe-lore-tag${own ? ' dwe-lore-tag-own' : ' dwe-lore-tag-none'}">${esc(tag)}</span></span>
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
        return `<section class="dwe-links">${head}${lore.index.length ? `<form class="dwe-sheet" data-action="links-save">
            <p class="dwe-item-meta">${layer.says} Tick the books that belong here.</p>${checks(lore, ids, shared)}
            <div class="dwe-actions"><button type="submit" class="dwe-btn dwe-btn-main">Save</button>${cancel}</div>
        </form>` : emptyLibrary(cancel)}</section>`;
    }
    const linked = ids.filter(id => byId.has(id));
    const lost = ids.length - linked.length;
    const rows = [];
    for (const a of above) for (const id of a.ids) if (byId.has(id)) rows.push(layerRow(byId.get(id), `From the ${a.from}`, false));
    for (const id of linked) rows.push(layerRow(byId.get(id), layer.own, true));
    return `<section class="dwe-links">${head}
        <p class="dwe-item-meta">${layer.says}${linked.length ? '' : ` None ${what === 'world' ? 'attached' : 'of its own'} yet.`}</p>
        ${rows.length ? `<ul class="dwe-lore-rows dwe-links-rows">${rows.join('')}</ul>` : ''}
        ${lost ? `<p class="dwe-item-meta">${count(lost, 'attached book is', 'attached books are')} no longer in the library.</p>` : ''}
        <div class="dwe-actions"><button type="button" class="dwe-btn" data-action="links-open">Choose lorebooks</button></div></section>`;
}

/** The Lorebooks tab of a character's page. */
export function renderCharacterBooks(c, lore, ui) {
    if (!lore || !lore.index) return `<section class="dwe-sheet"><p class="dwe-empty">${lore && lore.failed ? esc(NOT_LOADED) : 'Loading lorebooks…'}</p></section>`;
    const name = c.name || 'this character';
    const des = c.imported && c.imported.lorebook ? `<p class="dwe-item-meta">In DES their lorebook was "${esc(c.imported.lorebook)}".${lore.index.some(b => b.from === c.imported.lorebook) ? '' : ' It is not in the library yet; Import in the Lorebooks tab brings it over and attaches it.'}</p>` : '';
    if (!lore.index.length) return `<section class="dwe-sheet">${des}${emptyLibrary()}</section>`;
    return `<form class="dwe-sheet" data-action="char-books-save" data-id="${esc(c.id)}">
        <p class="dwe-sub">Books about ${esc(name)}. They go with ${esc(name)} into every chapter they play in, whatever the world or campaign.</p>
        ${c.kind === 'npc' ? '<p class="dwe-item-meta">For now only player characters are in a chapter. Until chapters have a cast, attach an NPC\'s book to the world or campaign as well so it is used.</p>' : ''}
        ${des}${checks(lore, c.lorebooks || [])}
        <div class="dwe-actions"><button type="submit" class="dwe-btn dwe-btn-main">Save</button>${ui.saved ? '<span class="dwe-saved" role="status">Saved</span>' : ''}</div>
    </form>`;
}

/** The screen for a Lorebooks route. */
export function renderLoreScreen(route, lore, ui, parts) {
    if (route.level === 'lore-import') return renderLoreImport(lore, ui, parts);
    return renderLibrary(lore, route, ui, parts);
}
