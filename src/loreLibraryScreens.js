/**
 * The Lorebooks tab: SillyTavern's lorebooks on one screen, as three
 * panels side by side. The books on the left, sorted into folders by
 * where they are attached, each with small tags for every place it is
 * attached; the chosen book's entries in the middle, each with its on/off
 * switch; the chosen entry on the right, saved as it is typed. A phone
 * shows one panel at a time, deepest first, with a way back.
 *
 * The books are SillyTavern's own (there are no copies): the list is
 * what SillyTavern has, and what is changed here is changed there. The
 * layout follows the Lore Library of Doom's Enhancement Suite, folders
 * and all. What a folder is differs: DES's were its own campaigns, and
 * it switched books on and off in SillyTavern; here a folder is a world,
 * campaign or story (or "Characters"), a book is in it because that
 * place says it uses the book, and nothing is switched in SillyTavern.
 *
 * Pure: data in, markup out. The pieces a keystroke changes (the rows, the
 * saved mark, the size) are also exported on their own, so the controller
 * can put a fresh one in place without redrawing the box being typed in.
 * Each sits in an element marked data-lore-part.
 *
 * lore: see src/lorebookScreens.js, and for this screen
 *   view: { find, show: 'all'|'used'|'unused', entryFind, sort }
 *   folded: { [folder key]: boolean }      the folders the person shut (true) or opened (false)
 *   used: Map<book name, place[]> | null   where each book is attached (null while the worlds are read)
 *   places: place[] | null                every place a book can be attached (src/lorebookLinks.js placesOf)
 *   missed: number                        worlds whose file could not be read
 *   save: ''|'saving'|'saved'|'failed'    how the entry on screen stands
 *   picking: boolean                      books are being ticked, to attach or detach several at once
 *   picked: string[]                      the ticked books' names
 *   said: string                          what the last change to several things did, said once
 *   bookNote: { on, limited } | null      how SillyTavern itself uses the open book
 *   moved: object | null                  how the one-time move of the old library stands (src/lorebookMove.js view())
 *
 * ui (for this screen): adding, bookEditing, attaching, confirming, typed (a name that was refused, kept in its form), and
 *   bulk: ''|'attach'|'detach'            the list of places for the ticked books is open
 */

import { esc } from './html.js';
import { entryLabel, searchEntries, sortEntries, findEntry, keysToText, sortedBooks, roughTokens, PLACES, ROLES, ALSO_RULES, ENTRY_SORTS, MAX_CONTENT, MAX_TITLE, MAX_BOOK_ABOUT, MAX_BOOK_NAME } from './lorebooks.js';

export const MAX_ROWS = 200;
export const SHOWS = Object.freeze(['all', 'used', 'unused']);
export const LIST = Object.freeze({ level: 'lorebooks' });
export const TOO_OLD = 'This SillyTavern is too old to be handed a chapter\'s lorebooks, so attached books will not reach the AI. Update SillyTavern to 1.13.2 or newer.';
export const NOT_LOADED = 'SillyTavern\'s lorebooks could not be listed. Nothing was changed; check the connection to SillyTavern, then close Dooms World Engine and open it again.';
/** What a link says when SillyTavern has no book of its name. */
export const NOT_FOUND = 'Not found in SillyTavern';

export const routeAttr = (route) => esc(JSON.stringify(route));
export const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const bookName = (b) => (b && b.name) || 'Untitled lorebook';
const picked = (yes) => (yes ? ' selected' : '');
const pressed = (yes) => (yes ? 'true' : 'false');

const VIEW = Object.freeze({ find: '', show: 'all', entryFind: '', sort: 'book' });
const viewOf = (lore) => ({ ...VIEW, ...((lore && lore.view) || {}) });

// ─── Where a book is attached ──────────────────────────────────────────────

const KIND = Object.freeze({ world: 'World', campaign: 'Campaign', story: 'Story', character: 'Character', version: 'Version' });
const isPerson = (p) => p.kind === 'character' || p.kind === 'version';
const placeTitle = (p) => `${KIND[p.kind]}: ${p.name}${p.inside ? `, in ${p.inside}` : ''}`;
const tagText = (p) => `<span class="dwe-lore-tag-kind">${KIND[p.kind]}</span> ${esc(p.name)}`;

/** The small tags on a book's row: where it is attached, the first few. Nothing while that is still being read. */
function rowTags(lore, bookId) {
    if (!lore.used) return '';
    const places = lore.used.get(bookId) || [];
    if (!places.length) return '<span class="dwe-lore-tags"><span class="dwe-lore-tag dwe-lore-tag-none">Not attached</span></span>';
    const first = places.slice(0, 3).map(p => `<span class="dwe-lore-tag dwe-lore-tag-${p.kind}" title="${esc(placeTitle(p))}">${tagText(p)}</span>`);
    const rest = places.length - first.length;
    return `<span class="dwe-lore-tags">${first.join('')}${rest ? `<span class="dwe-lore-tag dwe-lore-tag-none" title="${esc(places.slice(3).map(placeTitle).join('; '))}">+${rest} more</span>` : ''}</span>`;
}

/** The same, on the open book: every place, each a button to that screen. */
function whereLine(lore, book) {
    if (!lore.used) return '<p class="dwe-lore-where dwe-item-meta">Checking where this book is attached…</p>';
    const places = lore.used.get(book.id) || [];
    const missed = lore.missed ? ` ${count(lore.missed, 'world')} could not be read, so ${lore.missed === 1 ? 'it is' : 'they are'} not counted.` : '';
    if (!places.length) return `<p class="dwe-lore-where dwe-item-meta">Not attached to anything yet, so no chapter uses it. Attach it to a world, a campaign or a character.${missed}</p>`;
    return `<div class="dwe-lore-where"><span class="dwe-item-meta">Attached to</span>
        ${places.map(p => `<button type="button" class="dwe-lore-tag dwe-lore-tag-${p.kind}" data-action="go" data-route="${routeAttr(p.route)}" title="${esc(`${placeTitle(p)}. Open it.`)}">${tagText(p)}</button>`).join('')}
        ${missed ? `<span class="dwe-item-meta">${missed.trim()}</span>` : ''}</div>`;
}

// ─── Left: the books ───────────────────────────────────────────────────────

/** The two folders that are not a place: books attached to characters, and books attached to nothing. */
export const PEOPLE = 'characters';
export const LOOSE = 'loose';

const findWords = (lore) => viewOf(lore).find.toLowerCase().split(/\s+/).filter(Boolean);
const byName = (a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }) || (a < b ? -1 : a > b ? 1 : 0);

/**
 * The list as folders, in the order they are shown: a folder for each
 * world with its campaigns and their stories inside it, one for the books
 * attached to characters, and "Not attached" last. A book attached in two
 * places is in both. A folder with nothing in it or under it is left out,
 * and one inside a shut folder is not listed. Null while where books are
 * attached is still being read (the books are then one plain list).
 *
 * [{ key, kind: 'world'|'campaign'|'story'|'characters'|'loose', name, depth, shut, total, rows: [{ name, missing }] }]
 * `total` counts the books in the folder and in everything inside it;
 * `missing` marks a name SillyTavern has no book for.
 */
export function foldersOf(lore) {
    if (!lore.places || !lore.used) return null;
    const view = viewOf(lore);
    const all = sortedBooks(lore.index || []);
    const have = new Set(all.map(b => b.id));
    const words = findWords(lore);
    const fits = (name) => !words.length || words.every(w => name.toLowerCase().includes(w));
    const rowsOf = (names) => [...new Set(names)].filter(fits).sort(byName).map(name => ({ name, missing: !have.has(name) }));
    const folders = [];
    if (view.show !== 'unused') {
        const people = [];
        for (const p of lore.places) {
            if (isPerson(p)) { people.push(...p.books); continue; }
            const depth = p.kind === 'world' ? 0 : p.kind === 'campaign' ? 1 : 2;
            folders.push({ key: p.key, kind: p.kind, name: p.name, depth, parent: depth === 0 ? '' : p.key.slice(0, p.key.lastIndexOf('/')), rows: rowsOf(p.books) });
        }
        folders.push({ key: PEOPLE, kind: 'characters', name: 'Characters', depth: 0, parent: '', rows: rowsOf(people) });
    }
    if (view.show !== 'used') folders.push({ key: LOOSE, kind: 'loose', name: 'Not attached', depth: 0, parent: '', rows: rowsOf(all.filter(b => !lore.used.has(b.id)).map(b => b.id)) });
    const under = (f) => folders.filter(c => c.key.startsWith(`${f.key}/`));
    const total = (f) => new Set([f, ...under(f)].flatMap(x => x.rows.map(r => r.name))).size;
    const forced = words.length > 0 || view.show === 'unused';    // what was looked for is never hidden in a shut folder
    const chosen = lore.folded || {};
    const open = lore.book ? lore.book.id : '';
    // Not attached starts shut once anything is attached, except while it holds the book that is open (one just made lands there)
    const shut = (f) => !forced && (f.key in chosen ? chosen[f.key] === true : f.kind === 'loose' && lore.used.size > 0 && !f.rows.some(r => r.name === open));
    const byKey = new Map(folders.map(f => [f.key, f]));
    const out = [];
    for (const f of folders) {
        const n = total(f);
        if (!n) continue;
        let hidden = false;
        for (let up = byKey.get(f.parent); up; up = byKey.get(up.parent)) if (shut(up)) { hidden = true; break; }
        if (!hidden) out.push({ key: f.key, kind: f.kind, name: f.name, depth: f.depth, shut: shut(f), total: n, rows: f.rows });
    }
    return out;
}

/** The names of the books the list shows now, top to bottom, each once: what the find box, the All / Attached / Not attached choice and the shut folders leave. */
export function booksShown(lore) {
    const folders = foldersOf(lore);
    if (!folders) {
        const words = findWords(lore);
        return sortedBooks(lore.index || []).filter(b => !words.length || words.every(w => bookName(b).toLowerCase().includes(w))).map(b => b.id);
    }
    const out = [];
    for (const f of folders) if (!f.shut) for (const r of f.rows) if (!r.missing && !out.includes(r.name)) out.push(r.name);
    return out;
}

const FOLDER_KIND = Object.freeze({ world: 'World', campaign: 'Campaign', story: 'Story', characters: '', loose: '' });

/** One book's row. `depth` is how far in its folder sits. */
function bookRow(lore, route, b, depth, picked) {
    const here = b.id === route.bookId;
    const counted = Number.isInteger(b.entries) ? `<span class="dwe-lore-row-count" title="${esc(count(b.entries, 'entry', 'entries'))}">${b.entries}</span>` : '';
    const inside = `<span class="dwe-lore-row-line"><span class="dwe-lore-row-name">${esc(bookName(b))}</span>${counted}</span>
                ${rowTags(lore, b.id)}`;
    // While books are being ticked a row is a tick box; otherwise it opens its book, and Shift or Ctrl with the click ticks it instead (data-pick).
    if (lore.picking) {
        return `<li class="dwe-lore-row${here ? ' dwe-lore-row-here' : ''}${picked.has(b.id) ? ' dwe-lore-row-picked' : ''}" data-depth="${depth}">
            <button type="button" class="dwe-lore-row-open dwe-lore-book dwe-lore-pickrow" role="checkbox" aria-checked="${pressed(picked.has(b.id))}" data-action="lore-pick" data-id="${esc(b.id)}">
                <span class="dwe-lore-tick" aria-hidden="true"></span>
                <span class="dwe-lore-pickbody">${inside}</span>
            </button></li>`;
    }
    return `<li class="dwe-lore-row${here ? ' dwe-lore-row-here' : ''}" data-depth="${depth}">
            <button type="button" class="dwe-lore-row-open dwe-lore-book" data-action="go" data-route="${routeAttr({ level: 'lorebook', bookId: b.id })}" data-pick="${esc(b.id)}"${here ? ' aria-current="true"' : ''}>
                ${inside}
            </button></li>`;
}

/** The row of a link that leads nowhere: a name SillyTavern has no book for. It opens what can be done about it; it can't be ticked. */
function missingRow(lore, route, name, depth) {
    const here = name === route.bookId;
    return `<li class="dwe-lore-row dwe-lore-row-missing${here ? ' dwe-lore-row-here' : ''}" data-depth="${depth}">
            <button type="button" class="dwe-lore-row-open dwe-lore-gone" data-action="go" data-route="${routeAttr({ level: 'lorebook', bookId: name })}"${lore.picking ? ' disabled' : ''}${here ? ' aria-current="true"' : ''} title="SillyTavern has no lorebook of this name any more. Open it to point its links at another book, or to remove them.">
                <span class="dwe-lore-row-line"><span class="dwe-lore-row-name">${esc(name)}</span></span>
                <span class="dwe-lore-tags"><span class="dwe-lore-tag dwe-lore-tag-gone">${NOT_FOUND}</span></span>
            </button></li>`;
}

/** The rows of the left panel (the part "books"): the folders, each with its books under it. */
export function bookRows(lore, route) {
    const all = sortedBooks(lore.index || []);
    const folders = foldersOf(lore);
    const picked = new Set(lore.picking ? lore.picked || [] : []);
    if (!folders) {    // where books are attached is still being read: the books, plainly
        if (!all.length) return '<li class="dwe-lore-none">SillyTavern has no lorebooks yet. Make one below.</li>';
        const names = new Set(booksShown(lore));
        const shown = all.filter(b => names.has(b.id));
        if (!shown.length) return '<li class="dwe-lore-none">No lorebook matches. Clear the find box, or choose All.</li>';
        return shown.map(b => bookRow(lore, route, b, 0, picked)).join('');
    }
    if (!folders.length) return all.length || lore.used.size ? '<li class="dwe-lore-none">No lorebook matches. Clear the find box, or choose All.</li>' : '<li class="dwe-lore-none">SillyTavern has no lorebooks yet. Make one below.</li>';
    const byId = new Map(all.map(b => [b.id, b]));
    const out = [];
    for (const f of folders) {
        const kind = FOLDER_KIND[f.kind];
        out.push(`<li class="dwe-lore-folder dwe-lore-folder-${f.kind}" data-depth="${f.depth}">
            <button type="button" class="dwe-lore-folder-btn" data-action="lore-fold" data-id="${esc(f.key)}" data-folded="${f.shut ? '1' : '0'}" aria-expanded="${pressed(!f.shut)}" title="${f.shut ? 'Open this folder' : 'Shut this folder'}">
                <span class="dwe-lore-chev" aria-hidden="true"></span>${kind ? `<span class="dwe-lore-tag-kind">${kind}</span>` : ''}<span class="dwe-lore-folder-name">${esc(f.name)}</span><span class="dwe-lore-row-count" title="${esc(count(f.total, 'lorebook'))}">${f.total}</span>
            </button></li>`);
        if (f.shut) continue;
        for (const r of f.rows) out.push(r.missing ? missingRow(lore, route, r.name, f.depth + 1) : bookRow(lore, route, byId.get(r.name), f.depth + 1, picked));
    }
    return out.join('');
}

const SHOW_LABEL = Object.freeze({ all: 'All', used: 'Attached', unused: 'Not attached' });

/**
 * Under the list of books (the part "left-foot"): the buttons that make or
 * import a book, or, while books are being ticked, how many are ticked and
 * what can be done with them.
 */
export function leftFoot(lore, ui = {}) {
    if (lore.picking) {
        const n = (lore.picked || []).length;
        const off = n ? '' : ' disabled';
        return `<div class="dwe-lore-pickbar">
            <span class="dwe-lore-pickcount" role="status">${n ? `${count(n, 'lorebook')} selected` : 'Tick the lorebooks you want'}</span>
            <button type="button" class="dwe-lore-pill" data-action="lore-pick-all" title="Tick every lorebook the list shows now">All</button>
            <button type="button" class="dwe-lore-pill" data-action="lore-pick-cancel" title="Stop selecting; nothing is changed">Cancel</button>
        </div>
        <button type="button" class="dwe-btn dwe-btn-main" data-action="bulk-open" data-mode="attach"${off}>Attach</button>
        <button type="button" class="dwe-btn" data-action="bulk-open" data-mode="detach"${off}>Detach</button>`;
    }
    if (ui.adding) {
        return `<form class="dwe-add-form" data-action="book-add">
            <input class="dwe-input" name="name" maxlength="${MAX_BOOK_NAME}" value="${esc(ui.typed || '')}" placeholder="Name of the new lorebook" autofocus required>
            <button type="submit" class="dwe-btn dwe-btn-main">Create</button>
            <button type="button" class="dwe-btn" data-action="add-cancel">Cancel</button></form>`;
    }
    return `<button type="button" class="dwe-btn dwe-btn-main" data-action="add-open" title="Makes a new lorebook in SillyTavern">+ Lorebook</button>
           ${(lore.index || []).length ? '<button type="button" class="dwe-btn" data-action="lore-select" title="Select several lorebooks, to attach or detach them together. With a keyboard: hold Shift and click a lorebook.">Select</button>' : ''}`;
}

function leftPanel(lore, route, ui) {
    const view = viewOf(lore);
    return `<section class="dwe-lore-panel dwe-lore-left" aria-label="Lorebooks">
        <div class="dwe-lore-top">
            <input class="dwe-input dwe-lore-find" type="text" inputmode="search" enterkeyhint="search" autocomplete="off" data-lore-input="find" value="${esc(view.find)}" placeholder="Find a lorebook" aria-label="Find a lorebook">
            <div class="dwe-lore-pills" role="group" aria-label="Which lorebooks to show">${SHOWS.map(s => `<button type="button" class="dwe-lore-pill" data-action="lore-show" data-show="${s}" aria-pressed="${pressed(view.show === s)}">${SHOW_LABEL[s]}</button>`).join('')}</div>
        </div>
        <ul class="dwe-lore-rows" data-lore-part="books" data-keep-scroll="lore-books">${bookRows(lore, route)}</ul>
        <div class="dwe-lore-foot" data-lore-part="left-foot">${leftFoot(lore, ui)}</div>
    </section>`;
}

// ─── Middle: the chosen book and its entries ───────────────────────────────

const PLACE_SHORT = Object.freeze({ before: 'Before', after: 'After', noteTop: 'Note, above', noteBottom: 'Note, below', depth: 'In chat', examplesTop: 'Examples, above', examplesBottom: 'Examples, below', outlet: 'Outlet' });

/** How an entry comes up, as the dot on its row: always, on its keywords, or never (it has no keywords yet). */
function entryState(e) {
    if (e.always) return ['always', 'Always on: told with every reply'];
    if (e.keys.length) return ['keys', `Comes up on its keywords: ${e.keys.slice(0, 6).join(', ')}${e.keys.length > 6 ? '…' : ''}`];
    return ['never', 'No keywords yet, so it never comes up'];
}

/** A switch: on or off at a tap. */
function entrySwitch(e) {
    const label = entryLabel(e);
    return `<button type="button" class="dwe-switch" role="switch" aria-checked="${pressed(e.enabled)}" data-action="entry-toggle" data-id="${esc(e.id)}" aria-label="${esc(e.enabled ? `${label}: switched on. Switch it off.` : `${label}: switched off. Switch it on.`)}" title="${e.enabled ? 'Switched on' : 'Switched off: the AI is not told this'}"></button>`;
}

/** The entries the middle panel lists: found, then sorted. */
export function entriesShown(lore) {
    const view = viewOf(lore);
    return lore.book ? sortEntries(searchEntries(lore.book, view.entryFind), view.sort) : [];
}

/** The rows of the middle panel (the part "entries"). */
export function entryRows(lore, route) {
    const book = lore.book;
    if (!book) return '';
    const view = viewOf(lore);
    const found = entriesShown(lore);
    if (!book.entries.length) return '<li class="dwe-lore-none">No entries yet. An entry is something the AI is told: always, or when one of its keywords comes up.</li>';
    if (!found.length) return `<li class="dwe-lore-none">Nothing in this book matches "${esc(view.entryFind.trim())}".</li>`;
    const rows = found.slice(0, MAX_ROWS).map(e => {
        const here = e.id === route.entryId;
        const [state, says] = entryState(e);
        const place = `${PLACE_SHORT[e.place]}${e.place === 'depth' ? ` ${e.depth}` : ''}`;
        return `<li class="dwe-lore-row dwe-lore-entry${here ? ' dwe-lore-row-here' : ''}${e.enabled ? '' : ' dwe-lore-row-off'}">
            ${entrySwitch(e)}
            <button type="button" class="dwe-lore-row-open" data-action="go" data-route="${routeAttr({ level: 'lore-entry', bookId: book.id, entryId: e.id })}"${here ? ' aria-current="true"' : ''}>
                <span class="dwe-lore-dot dwe-lore-dot-${state}" title="${esc(says)}"></span>
                <span class="dwe-lore-row-name">${esc(entryLabel(e))}</span>
                <span class="dwe-lore-row-size" title="About ${roughTokens(e.content)} tokens">${roughTokens(e.content)}</span>
                <span class="dwe-lore-row-place" title="Where it goes in what the AI reads">${esc(place)}</span>
            </button></li>`;
    });
    if (found.length > MAX_ROWS) rows.push(`<li class="dwe-lore-none">Showing the first ${MAX_ROWS} of ${found.length}. Use the find box to narrow them down.</li>`);
    return rows.join('');
}

const SORT_LABEL = Object.freeze({ book: 'Book order', title: 'By title', order: 'By order number', size: 'Biggest first' });

/** The places to tick for the open book: worlds with their campaigns under them, then characters. */
function attachForm(lore, book) {
    if (!lore.places) return '<p class="dwe-lore-none">Reading the worlds and characters…</p>';
    const on = (p) => (p.books.includes(book.id) ? ' checked' : '');
    const tick = (p, note) => `<label class="dwe-check dwe-lore-place dwe-lore-place-${p.kind}"><input type="checkbox" name="place" value="${esc(p.key)}"${on(p)}> <span>${esc(p.name)} <span class="dwe-item-meta">${note}</span></span></label>`;
    const NOTE = { world: 'World: shared by every campaign in it', campaign: 'Campaign: on top of its world\'s, for what only it knows', story: 'Story: for this story alone' };
    // A story is only listed when the book is already attached to it: new story links are made on the story's own screen.
    const worlds = lore.places.filter(p => p.kind === 'world' || p.kind === 'campaign' || (p.kind === 'story' && p.books.includes(book.id)));
    const people = lore.places.filter(p => p.kind === 'character');
    const none = !worlds.length && !people.length;
    return `<form class="dwe-lore-attach dwe-sheet" data-action="book-attach-save" data-id="${esc(book.id)}">
        <p class="dwe-item-meta">Tick everything that uses "${esc(bookName(book))}". A chapter gets its world's books, its campaign's, and those of the characters playing in it.</p>
        ${none ? '<p class="dwe-lore-none">There are no worlds or characters yet. Make one first, then attach this book to it.</p>' : ''}
        ${worlds.length ? `<fieldset class="dwe-fieldset"><legend>Worlds and campaigns</legend><div class="dwe-lore-places">${worlds.map(p => tick(p, NOTE[p.kind])).join('')}</div></fieldset>` : ''}
        ${people.length ? `<fieldset class="dwe-fieldset"><legend>Characters</legend><p class="dwe-item-meta">A character's books go with them into every chapter they play in, whatever the world or campaign.</p><div class="dwe-lore-places">${people.map(p => tick(p, '')).join('')}</div></fieldset>` : ''}
        ${lore.missed ? `<p class="dwe-item-meta">${count(lore.missed, 'world')} could not be read and ${lore.missed === 1 ? 'is' : 'are'} left as ${lore.missed === 1 ? 'it is' : 'they are'}.</p>` : ''}
        <div class="dwe-actions">${none ? '' : '<button type="submit" class="dwe-btn dwe-btn-main">Save</button>'}<button type="button" class="dwe-btn" data-action="book-attach-cancel">Cancel</button></div>
    </form>`;
}

/** Whether the list of places for the ticked books is what the middle panel shows. */
const bulkOpen = (lore, ui) => !!(lore.picking && (ui.bulk === 'attach' || ui.bulk === 'detach'));

/**
 * The places to tick for several books at once. Attaching adds the books
 * to each place ticked; detaching takes them off each place ticked, and
 * lists only the places that have one of them. Nothing else is changed.
 */
function bulkPanel(lore, ui) {
    const detach = ui.bulk === 'detach';
    const picked = new Set(lore.picked || []);
    const books = sortedBooks(lore.index || []).filter(b => picked.has(b.id));    // in the list's order, whatever order they were ticked in
    const n = books.length;
    const verb = detach ? 'Detach' : 'Attach';
    const head = `<div class="dwe-lore-top"><button type="button" class="dwe-lore-back" data-action="bulk-cancel">Lorebooks</button>
            <div class="dwe-lore-top-line"><h2 class="dwe-lore-name">${verb} ${count(n, 'lorebook')}</h2></div>
            <div class="dwe-lore-tags dwe-lore-bulknames">${books.map(b => `<span class="dwe-lore-tag">${esc(bookName(b))}</span>`).join('')}</div>
        </div>`;
    const wrap = (inside) => `<section class="dwe-lore-panel dwe-lore-mid" aria-label="${verb} the selected lorebooks">${head}<div class="dwe-lore-scroll" data-keep-scroll="lore-bulk">${inside}</div></section>`;
    if (!lore.places) return wrap('<p class="dwe-lore-none">Reading the worlds and characters…</p>');
    const has = (p) => books.filter(b => p.books.includes(b.id)).length;
    const some = (k) => (n === 1 ? 'it' : k === n ? `all ${n}` : `${k} of the ${n}`);
    const cancel = '<button type="button" class="dwe-btn" data-action="bulk-cancel">Cancel</button>';
    const missed = lore.missed ? `<p class="dwe-item-meta">${count(lore.missed, 'world')} could not be read and ${lore.missed === 1 ? 'is' : 'are'} left as ${lore.missed === 1 ? 'it is' : 'they are'}.</p>` : '';
    const group = (legend, rows, note = '') => (rows.length ? `<fieldset class="dwe-fieldset"><legend>${legend}</legend>${note}<div class="dwe-lore-places">${rows.join('')}</div></fieldset>` : '');
    const tick = (p, note, off = false) => `<label class="dwe-check dwe-lore-place dwe-lore-place-${p.kind}"><input type="checkbox" name="place" value="${esc(p.key)}"${off ? ' checked disabled' : ''}> <span>${esc(p.name)} <span class="dwe-item-meta">${esc(note)}</span></span></label>`;
    const form = (inside, button) => wrap(`<form class="dwe-lore-attach dwe-sheet" data-action="bulk-save" data-mode="${detach ? 'detach' : 'attach'}">${inside}${missed}
        <div class="dwe-actions">${button}${cancel}</div></form>`);

    if (detach) {
        const held = lore.places.filter(p => has(p) > 0);
        if (!held.length) return wrap(`<p class="dwe-lore-none">${n === 1 ? 'This lorebook is not' : 'None of these lorebooks is'} attached to anything, so there is nothing to detach.</p>${missed}<div class="dwe-actions">${cancel}</div>`);
        const row = (p) => tick(p, `${KIND[p.kind]}${p.inside ? `, in ${p.inside}` : ''}: has ${some(has(p))}`);
        return form(`<p class="dwe-item-meta">Tick what ${n === 1 ? 'this lorebook' : 'these lorebooks'} should come off. Only what has ${n === 1 ? 'it' : 'at least one of them'} is listed. ${n === 1 ? 'The lorebook itself stays' : 'The lorebooks themselves stay'} in SillyTavern.</p>
            ${group('Worlds, campaigns and stories', held.filter(p => !isPerson(p)).map(row))}
            ${group('Characters', held.filter(isPerson).map(row))}`,
        `<button type="submit" class="dwe-btn dwe-btn-main">Detach</button>`);
    }

    const NOTE = { world: 'World: shared by every campaign in it', campaign: 'Campaign: on top of its world\'s, for what only it knows' };
    const row = (p) => {
        const k = has(p);
        return tick(p, [NOTE[p.kind] || '', k ? `has ${some(k)} already` : ''].filter(Boolean).join(' · '), k === n);
    };
    const worlds = lore.places.filter(p => p.kind === 'world' || p.kind === 'campaign');
    const people = lore.places.filter(p => p.kind === 'character');
    if (!worlds.length && !people.length) return wrap(`<p class="dwe-lore-none">There are no worlds or characters yet. Make one first, then attach ${n === 1 ? 'this lorebook' : 'these lorebooks'} to it.</p><div class="dwe-actions">${cancel}</div>`);
    return form(`<p class="dwe-item-meta">Tick where ${n === 1 ? 'this lorebook' : 'these lorebooks'} should go. ${n === 1 ? 'It is' : 'They are'} added there; nothing that is already attached anywhere is taken off.</p>
            ${group('Worlds and campaigns', worlds.map(row))}
            ${group('Characters', people.map(row), '<p class="dwe-item-meta">A character\'s books go with them into every chapter they play in, whatever the world or campaign.</p>')}`,
    `<button type="submit" class="dwe-btn dwe-btn-main">Attach</button>`);
}

/** What is shown for a name that is linked but that SillyTavern has no book for: where it is linked, and the two things that can be done. */
function notFoundPanel(lore, route, ui, back) {
    const name = route.bookId;
    const gone = `gone:${name}`;
    const others = sortedBooks(lore.index || []);
    const drop = ui.confirming === gone
        ? `<span class="dwe-confirm">Take "${esc(name)}" off everything that names it?</span>
           <button type="button" class="dwe-btn dwe-btn-danger" data-action="links-drop-yes" data-id="${esc(name)}">Remove the links</button>
           <button type="button" class="dwe-btn" data-action="delete-no">Keep</button>`
        : `<button type="button" class="dwe-btn" data-action="delete-ask" data-id="${esc(gone)}">Remove the links</button>`;
    return `<div class="dwe-lore-top">${back}
            <div class="dwe-lore-top-line"><h2 class="dwe-lore-name">${esc(name)}</h2></div>
            <p class="dwe-error" role="alert">SillyTavern has no lorebook of this name any more: it was renamed or deleted there. Chapters play without it until its links point at a book again.</p>
            ${whereLine(lore, { id: name })}
        </div>
        <div class="dwe-lore-scroll" data-keep-scroll="lore-gone">
            <form class="dwe-sheet dwe-lore-repoint" data-action="links-repoint" data-id="${esc(name)}">
                <label class="dwe-field"><span>If it was renamed in SillyTavern, choose the book it is now. Everything that used "${esc(name)}" then uses that book.</span>
                    <select class="dwe-input" name="to"><option value="">Choose a lorebook</option>${others.map(b => `<option value="${esc(b.id)}">${esc(bookName(b))}</option>`).join('')}</select></label>
                <div class="dwe-actions"><button type="submit" class="dwe-btn dwe-btn-main"${others.length ? '' : ' disabled'}>Point the links there</button>${drop}</div>
            </form>
        </div>`;
}

function middlePanel(lore, route, ui) {
    if (bulkOpen(lore, ui)) return bulkPanel(lore, ui);
    const open = (inside) => `<section class="dwe-lore-panel dwe-lore-mid" aria-label="Entries">${inside}</section>`;
    const back = `<button type="button" class="dwe-lore-back" data-action="go" data-route="${routeAttr(LIST)}">Lorebooks</button>`;
    if (!route.bookId) return open(`<p class="dwe-lore-pick">${lore.picking ? 'Tick the lorebooks you want, then press Attach or Detach under the list. Hold Shift and click to tick a whole run.' : 'Pick a lorebook to see its entries.'}</p>`);
    const book = lore.book && lore.book.id === route.bookId ? lore.book : null;
    if (!book) {
        if (!lore.bookGone) return open(`<div class="dwe-lore-top">${back}</div><p class="dwe-lore-pick">Loading…</p>`);
        if (lore.used && (lore.used.get(route.bookId) || []).length) return open(notFoundPanel(lore, route, ui, back));
        return open(`<div class="dwe-lore-top">${back}</div><p class="dwe-error" role="alert">SillyTavern has no lorebook called "${esc(route.bookId)}".</p>`);
    }
    const view = viewOf(lore);
    const note = lore.bookNote || { on: false, limited: 0 };
    const tools = ui.confirming === book.id
        ? `<span class="dwe-confirm">Delete "${esc(bookName(book))}" and its ${count(book.entries.length, 'entry', 'entries')}? This is SillyTavern's own book, so it is gone from SillyTavern too. Whatever it is attached to will simply stop using it.</span>
           <button type="button" class="dwe-btn dwe-btn-danger" data-action="book-delete-yes" data-id="${esc(book.id)}">Delete</button>
           <button type="button" class="dwe-btn" data-action="delete-no">Keep</button>`
        : `<button type="button" class="dwe-btn" data-action="book-edit-open">Rename</button>
           <button type="button" class="dwe-btn" data-action="book-attach-open">Attach</button>
           <button type="button" class="dwe-btn" data-action="delete-ask" data-id="${esc(book.id)}">Delete</button>`;
    const edit = ui.bookEditing ? `<form class="dwe-lore-bookform dwe-sheet" data-action="book-save" data-id="${esc(book.id)}">
            <label class="dwe-field"><span>Name. The book is renamed in SillyTavern too, and everything it is attached to here follows.</span><input class="dwe-input" name="name" maxlength="${MAX_BOOK_NAME}" value="${esc(ui.typed || book.name)}" autofocus required></label>
            <label class="dwe-field"><span>What this book is for. A note for you; the AI is not told this.</span><textarea class="dwe-input dwe-textarea dwe-textarea-short" name="about" maxlength="${MAX_BOOK_ABOUT}" rows="3">${esc(book.about)}</textarea></label>
            <div class="dwe-actions"><button type="submit" class="dwe-btn dwe-btn-main">Save</button><button type="button" class="dwe-btn" data-action="book-edit-cancel">Cancel</button></div>
        </form>` : '';
    const says = [
        book.canonOf ? 'A story\'s Canon book: memory writes it as the story is played.' : 'SillyTavern\'s own lorebook: what you change here is changed there.',
        note.on ? 'It is also switched on in SillyTavern\'s own list, so SillyTavern uses it in every chat, attached here or not.' : '',
        note.limited ? `${count(note.limited, 'entry is', 'entries are')} tied to certain SillyTavern characters. SillyTavern applies that tie itself, so in a chapter ${note.limited === 1 ? 'it stays' : 'they stay'} silent.` : '',
    ].filter(Boolean);
    const top = `<div class="dwe-lore-top">${back}
            <div class="dwe-lore-top-line"><h2 class="dwe-lore-name">${esc(bookName(book))}</h2><span class="dwe-lore-tools">${tools}</span></div>
            ${edit}
            ${book.about && !ui.bookEditing ? `<p class="dwe-lore-about">${esc(book.about)}</p>` : ''}
            ${whereLine(lore, book)}
            <p class="dwe-item-meta dwe-lore-says">${says.map(esc).join(' ')}</p>`;
    if (ui.attaching) return open(`${top}</div><div class="dwe-lore-scroll" data-keep-scroll="lore-attach">${attachForm(lore, book)}</div>`);
    return open(`${top}
            <div class="dwe-lore-bar">
                <input class="dwe-input dwe-lore-find" type="text" inputmode="search" enterkeyhint="search" autocomplete="off" data-lore-input="entry-find" value="${esc(view.entryFind)}" placeholder="Find an entry by its title, a keyword or its text" aria-label="Find an entry">
                <select class="dwe-input dwe-lore-sort" data-lore-input="sort" aria-label="How the entries are listed">${ENTRY_SORTS.map(s => `<option value="${s}"${picked(view.sort === s)}>${SORT_LABEL[s]}</option>`).join('')}</select>
            </div>
        </div>
        <ul class="dwe-lore-rows" data-lore-part="entries" data-keep-scroll="lore-entries-${esc(book.id)}">${entryRows(lore, route)}</ul>
        <div class="dwe-lore-foot"><button type="button" class="dwe-btn dwe-btn-main" data-action="entry-add" data-id="${esc(book.id)}">+ New entry</button></div>`);
}

// ─── Right: the chosen entry ───────────────────────────────────────────────

const PLACE_LABEL = Object.freeze({
    before: 'Before the chat, above the character notes',
    after: 'Before the chat, below the character notes',
    noteTop: 'Just above the author\'s note',
    noteBottom: 'Just below the author\'s note',
    depth: 'Inside the chat',
    examplesTop: 'Above the example messages',
    examplesBottom: 'Below the example messages',
    outlet: 'A named outlet, set up in SillyTavern',
});
const ROLE_LABEL = Object.freeze({ system: 'The system', user: 'You', assistant: 'The AI' });
const RULE_LABEL = Object.freeze({ any: 'any of these', all: 'all of these', none: 'none of these', notAll: 'not all of these' });
const MORE_LABEL = Object.freeze({
    vectorized: 'Matched by meaning as well as by keyword',
    ignoreBudget: 'Kept even when the lorebook budget is full',
    excludeRecursion: 'Cannot be brought in by another entry',
    preventRecursion: 'Does not bring in other entries',
    delayUntilRecursion: 'Waits until another entry brings it in',
    probability: 'Chance of coming up (%)',
    useProbability: 'Chance is in use',
    group: 'Group',
    groupOverride: 'Wins its group',
    groupWeight: 'Weight in its group',
    useGroupScoring: 'Group picks by score',
    scanDepth: 'Messages looked through',
    caseSensitive: 'Capital letters matter',
    matchWholeWords: 'Whole words only',
    automationId: 'Automation id',
    sticky: 'Stays for this many messages',
    cooldown: 'Rests for this many messages',
    delay: 'Not before this many messages',
    outletName: 'Outlet name',
    matchPersonaDescription: 'Also looks in the persona description',
    matchCharacterDescription: 'Also looks in the character description',
    matchCharacterPersonality: 'Also looks in the character personality',
    matchCharacterDepthPrompt: 'Also looks in the character note',
    matchScenario: 'Also looks in the scenario',
    matchCreatorNotes: 'Also looks in the creator notes',
    triggers: 'Only for these kinds of reply',
});
const moreValue = (v) => (v === true ? 'yes' : v === false ? 'no' : Array.isArray(v) ? v.join(', ') : String(v));

/** How the entry on screen stands (the part "save"). */
export function saveMark(lore) {
    if (lore.save === 'saving') return '<span class="dwe-item-meta" role="status">Saving…</span>';
    if (lore.save === 'failed') return '<span class="dwe-confirm" role="alert">Not saved yet. Check the connection to SillyTavern; what you typed is still here.</span> <button type="submit" class="dwe-btn">Try again</button>';
    if (lore.save === 'saved') return '<span class="dwe-saved" role="status">Saved</span>';
    return '<span class="dwe-item-meta">Changes are saved as you make them.</span>';
}

/** About how big an entry's text is (the part "size"). */
export const sizeMark = (entry) => `About ${count(roughTokens(entry ? entry.content : ''), 'token')}`;

/** The entry's name over the right panel (the part "entry-name"). */
export const entryName = (entry) => esc(entry ? entryLabel(entry) : '');

function rightPanel(lore, route, ui) {
    const open = (inside) => `<section class="dwe-lore-panel dwe-lore-right" aria-label="Entry">${inside}</section>`;
    const book = lore.book && lore.book.id === route.bookId ? lore.book : null;
    if (bulkOpen(lore, ui)) return open('');
    if (!route.entryId || !book) return open(`<p class="dwe-lore-pick">${book && book.entries.length ? 'Pick an entry to read or change it.' : ''}</p>`);
    const bookRoute = { level: 'lorebook', bookId: book.id };
    const back = `<button type="button" class="dwe-lore-back" data-action="go" data-route="${routeAttr(bookRoute)}">${esc(bookName(book))}</button>`;
    const e = findEntry(book, route.entryId);
    if (!e) return open(`<div class="dwe-lore-top">${back}</div><p class="dwe-error" role="alert">That entry is no longer in this lorebook.</p>`);
    const blank = !e.title && !e.keys.length && !e.content;
    const places = PLACES.filter(p => p !== 'outlet' || e.place === 'outlet');
    const kept = Object.entries(e.more);
    const tools = ui.confirming === e.id
        ? `<span class="dwe-confirm">Delete this entry from "${esc(bookName(book))}"?</span>
           <button type="button" class="dwe-btn dwe-btn-danger" data-action="entry-delete-yes" data-id="${esc(e.id)}" data-book="${esc(book.id)}">Delete</button>
           <button type="button" class="dwe-btn" data-action="delete-no">Keep</button>`
        : `<button type="button" class="dwe-btn" data-action="delete-ask" data-id="${esc(e.id)}">Delete entry</button>`;
    return open(`<div class="dwe-lore-top">${back}
            <div class="dwe-lore-top-line"><h2 class="dwe-lore-name" data-lore-part="entry-name">${entryName(e)}</h2>
                <span class="dwe-lore-tools">${entrySwitch(e)}<button type="button" class="dwe-lore-x" data-action="go" data-route="${routeAttr(bookRoute)}" title="Close this entry" aria-label="Close this entry">✕</button></span></div>
            ${e.enabled ? '' : '<p class="dwe-lore-offnote">Switched off: the AI is not told this entry until it is switched on again.</p>'}
        </div>
        <form class="dwe-lore-form dwe-sheet" data-action="entry-save" data-id="${esc(e.id)}" data-book="${esc(book.id)}" data-keep-scroll="lore-entry-${esc(e.id)}">
            <div class="dwe-field-row">
                <label class="dwe-field dwe-lore-when"><span>When the AI is told</span><select class="dwe-input" name="when"><option value="keys"${picked(!e.always)}>When a keyword comes up</option><option value="always"${picked(e.always)}>Always, with every reply</option></select></label>
                <label class="dwe-field dwe-lore-title"><span>Title. For finding it again; the AI is not told this.</span><input class="dwe-input" name="title" maxlength="${MAX_TITLE}" value="${esc(e.title)}"${blank ? ' autofocus' : ''}></label>
            </div>
            <div class="dwe-lore-keys">
                <label class="dwe-field"><span>Keywords, with commas between them. Any one of them in the recent chat brings this entry in.</span><textarea class="dwe-input dwe-lore-keybox" name="keys" maxlength="4000" rows="2" placeholder="the Eld, Eldish, old kingdom">${esc(keysToText(e.keys))}</textarea></label>
                <div class="dwe-field-row">
                    <label class="dwe-field dwe-lore-rule"><span>It also needs</span><select class="dwe-input" name="alsoRule">${ALSO_RULES.map(r => `<option value="${r}"${picked(e.alsoRule === r)}>${RULE_LABEL[r]}</option>`).join('')}</select></label>
                    <label class="dwe-field dwe-lore-also"><span>Second keyword list. Leave empty to go by the keywords above alone.</span><input class="dwe-input" name="alsoKeys" maxlength="4000" value="${esc(keysToText(e.alsoKeys))}"></label>
                </div>
            </div>
            <label class="dwe-field"><span>What the AI is told</span><textarea class="dwe-input dwe-textarea" name="content" maxlength="${MAX_CONTENT}" rows="10">${esc(e.content)}</textarea></label>
            <p class="dwe-lore-size dwe-item-meta" data-lore-part="size">${sizeMark(e)}</p>
            <label class="dwe-field"><span>Where it goes</span><select class="dwe-input" name="place">${places.map(p => `<option value="${p}"${picked(e.place === p)}>${esc(PLACE_LABEL[p])}</option>`).join('')}</select></label>
            <div class="dwe-field-row">
                <label class="dwe-field"><span>Order. A higher number sits later, closer to the reply.</span><input class="dwe-input" type="number" inputmode="numeric" name="order" min="0" max="1000000" value="${e.order}"></label>
                <label class="dwe-field"><span>Messages from the newest. Only for inside the chat.</span><input class="dwe-input" type="number" inputmode="numeric" name="depth" min="0" max="9999" value="${e.depth}"></label>
                <label class="dwe-field"><span>Said by. Only for inside the chat.</span><select class="dwe-input" name="role">${ROLES.map(r => `<option value="${r}"${picked(e.role === r)}>${ROLE_LABEL[r]}</option>`).join('')}</select></label>
            </div>
            ${kept.length ? `<details class="dwe-more"><summary>Other settings, set in SillyTavern (${kept.length})</summary><div><p class="dwe-item-meta">These are changed in SillyTavern's own World Info editor, and are in force:</p><ul class="dwe-plain">${kept.map(([k, v]) => `<li>${esc(MORE_LABEL[k] || k)}: ${esc(moreValue(v))}</li>`).join('')}</ul></div></details>` : ''}
            <div class="dwe-actions dwe-lore-formfoot"><span class="dwe-lore-save" data-lore-part="save">${saveMark(lore)}</span><span class="dwe-spacer"></span>${tools}</div>
        </form>`);
}

// ─── The whole screen ──────────────────────────────────────────────────────

/** The strip along the bottom: how many books, and how many are attached (the part "foot"). */
export function footLine(lore) {
    const all = lore.index || [];
    const parts = [count(all.length, 'lorebook')];
    if (lore.used && all.length) {
        const used = all.filter(b => lore.used.has(b.id)).length;
        parts.push(`${used} attached`, `${all.length - used} not attached`);
    }
    if (lore.used) {
        const have = new Set(all.map(b => b.id));
        const gone = [...lore.used.keys()].filter(name => !have.has(name)).length;
        if (gone) parts.push(`${count(gone, 'linked book')} not found`);
    }
    const late = lore.save === 'failed' ? '<span class="dwe-confirm" role="alert">A change is not saved yet. It is tried again with the next change you make.</span>' : '';
    return `${parts.map(p => `<span>${esc(p)}</span>`).join('')}${late}`;
}

/** What became of one book of the old library, as a line of the move's report. */
function movedLine(row) {
    const old = `"${row.old || 'An unnamed book'}"`;
    if (row.did === 'unreadable') return 'One book\'s file could not be read, and was left out. Its file is still among the old ones.';
    if (row.did === 'linked') return `${old} was an unchanged copy, so everything now uses SillyTavern's own "${row.name}".${row.note ? ' The note you kept on the copy was not carried over.' : ''}`;
    if (row.why === 'changed') return `${old} had been changed here, so it is in SillyTavern as "${row.name}". SillyTavern's own book was left as it is.`;
    if (row.why === 'gone') return `${old} was a copy of a book SillyTavern no longer has, so it is in SillyTavern again as "${row.name}".`;
    return `${old} was made here, and is in SillyTavern as "${row.name}".`;
}

/** How the one-time move of the old library stands, said over the panels until it is put away. */
export function moveNote(moved) {
    if (!moved) return '';
    if (moved.running) return '<p class="dwe-lore-said" role="status">Moving the lorebooks Dooms World Engine kept to SillyTavern…</p>';
    const again = '<button type="button" class="dwe-btn" data-action="lore-move-again">Try again</button>';
    if (moved.failed) return `<div class="dwe-lore-move"><p class="dwe-error" role="alert">${esc(moved.failed)} Nothing was lost: the old files are untouched, and what was already moved is not moved twice.</p><div class="dwe-actions">${again}</div></div>`;
    if (moved.seen || !moved.books) return '';
    const linked = moved.report.filter(r => r.did === 'linked').length;
    const written = moved.report.filter(r => r.did === 'written').length;
    const parts = [
        linked ? `${linked === moved.books ? (linked === 1 ? 'It was an unchanged copy and now links' : 'All were unchanged copies and now link') : `${count(linked, 'was an unchanged copy and now links', 'were unchanged copies and now link')}`} to SillyTavern's own book.` : '',
        written ? `${count(written, 'was', 'were')} written to SillyTavern as ${written === 1 ? 'a book' : 'books'} of ${written === 1 ? 'its' : 'their'} own.` : '',
        moved.dropped ? `${count(moved.dropped, 'link')} to books that were already gone ${moved.dropped === 1 ? 'was' : 'were'} taken away.` : '',
    ].filter(Boolean).join(' ');
    return `<div class="dwe-lore-move" role="status">
        <p><strong>Your lorebooks are SillyTavern's own now.</strong> Dooms World Engine no longer keeps copies: of the ${count(moved.books, 'book')} it kept, ${parts} Everything that was attached is still attached.</p>
        ${moved.unread ? `<p class="dwe-error" role="alert">${count(moved.unread, 'world')} could not be read, so ${moved.unread === 1 ? 'its' : 'their'} lorebook links are not moved yet. They are tried again the next time Dooms World Engine starts.</p>` : ''}
        ${moved.report.length ? `<details class="dwe-more"><summary>What happened to each book</summary><div><ul class="dwe-plain">${moved.report.map(r => `<li>${esc(movedLine(r))}</li>`).join('')}</ul></div></details>` : ''}
        <p class="dwe-item-meta">The old files are kept as a backup until you remove them in Settings, under Your data.</p>
        <div class="dwe-actions"><button type="button" class="dwe-btn dwe-btn-main" data-action="lore-move-seen">Got it</button>${moved.unread ? again : ''}</div>
    </div>`;
}

/**
 * The Lorebooks tab for the routes 'lorebooks', 'lorebook' and 'lore-entry':
 * the same three panels, with more of them filled the deeper the route.
 */
export function renderLibrary(lore, route, ui, { tabs, header, errorLine }) {
    const whole = header('Lorebooks', '', tabs('lorebooks'));
    if (!lore || !lore.index) {
        const head = whole;
        return `${head}<main class="dwe-body">${lore && lore.failed ? `<p class="dwe-error" role="alert">${esc(NOT_LOADED)}</p>` : `<p class="dwe-empty">${lore && lore.moved && lore.moved.running ? 'Moving the lorebooks Dooms World Engine kept to SillyTavern…' : 'Loading…'}</p>`}</main>`;
    }
    const head = whole.replace('class="dwe-head"', 'class="dwe-head dwe-head-slim"');    // the title gives its room to the panels (lore.css)
    const depth = bulkOpen(lore, ui) ? 2 : route.level === 'lore-entry' ? 3 : route.level === 'lorebook' ? 2 : 1;    // the places for the ticked books take the middle panel
    const notes = `${errorLine(ui)}${moveNote(lore.moved)}${lore.said ? `<p class="dwe-lore-said" role="status"><span class="dwe-saved">${esc(lore.said)}</span></p>` : ''}${lore.feeds === false ? `<p class="dwe-error" role="alert">${esc(TOO_OLD)}</p>` : ''}`;
    return `${head}<main class="dwe-lore" data-depth="${depth}">
        ${notes.trim() ? `<div class="dwe-lore-notes">${notes}</div>` : ''}
        <div class="dwe-lore-panels">${leftPanel(lore, route, ui)}${middlePanel(lore, route, ui)}${rightPanel(lore, route, ui)}</div>
        <footer class="dwe-lore-status" data-lore-part="foot">${footLine(lore)}</footer>
    </main>`;
}
