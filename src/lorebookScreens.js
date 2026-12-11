/**
 * The Lorebooks screens: the library list, one book with its entries, one
 * entry, and the import from SillyTavern. Also the "Lorebooks" block shown
 * on a world, campaign or story, and the Lorebooks tab of a character.
 * Pure: data in, markup out.
 *
 * lore: {
 *   index: [{ id, name, entries, always, off, from, updatedAt }] | null   (null while it loads)
 *   failed: boolean      the list could not be read
 *   book: object | null  the open book, for the book and entry screens
 *   bookGone: boolean
 *   feeds: boolean|null  false when this SillyTavern cannot take lorebook entries
 *   imp: the import screen's state (see renderLoreImport)
 * }
 */

import { esc } from './html.js';
import { entryLabel, searchEntries, findEntry, keysToText, sortedBooks, PLACES, ROLES, ALSO_RULES, DEFAULT_ORDER, DEFAULT_DEPTH, MAX_CONTENT, MAX_TITLE, MAX_BOOK_ABOUT } from './lorebooks.js';

export const LORE_LEVELS = Object.freeze(['lorebooks', 'lorebook', 'lore-entry', 'lore-import']);
export const MAX_ROWS = 200;

const routeAttr = (route) => esc(JSON.stringify(route));
const on = (yes) => (yes ? ' checked' : '');
const picked = (yes) => (yes ? ' selected' : '');
const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const LIST = { level: 'lorebooks' };
const TOO_OLD = 'This SillyTavern is too old to take lorebooks from Dooms World Engine, so linked books will not reach the AI. Update SillyTavern to 1.13.2 or newer.';
const NOT_LOADED = 'The lorebook list could not be loaded. Nothing was changed; close Dooms World Engine and open it again.';

const bookName = (b) => b.name || 'Untitled lorebook';
const bookMeta = (b) => [
    count(b.entries, 'entry', 'entries'),
    b.always ? `${b.always} always on` : '',
    b.off ? `${b.off} switched off` : '',
    b.from ? 'copied from SillyTavern' : '',
].filter(Boolean).join(' · ');

function waiting(lore, head) {
    return `${head}<main class="dwe-body">${lore && lore.failed ? `<p class="dwe-error" role="alert">${esc(NOT_LOADED)}</p>` : '<p class="dwe-empty">Loading…</p>'}</main>`;
}

// ─── The list ──────────────────────────────────────────────────────────────

export function renderBookList(lore, ui, { tabs, header, errorLine }) {
    const head = header('Lorebooks', 'One library beside the worlds. A world, campaign, story or character links to the books it uses.', tabs('lorebooks'));
    if (!lore || !lore.index) return waiting(lore, head);
    const rows = sortedBooks(lore.index).map(b => `<li class="dwe-item">
        <button type="button" class="dwe-item-open" data-action="go" data-route="${routeAttr({ level: 'lorebook', bookId: b.id })}">
            <span class="dwe-item-name">${esc(bookName(b))}</span><span class="dwe-item-meta">${esc(bookMeta(b))}</span>
        </button></li>`);
    const add = ui.adding
        ? `<form class="dwe-add-form" data-action="book-add">
            <input class="dwe-input" name="name" maxlength="80" placeholder="Name of the new lorebook" autofocus required>
            <button type="submit" class="dwe-btn dwe-btn-main">Create</button>
            <button type="button" class="dwe-btn" data-action="add-cancel">Cancel</button></form>`
        : '<button type="button" class="dwe-add" data-action="add-open">+ New lorebook</button>';
    return `${head}<main class="dwe-body">${errorLine(ui)}
        ${lore.feeds === false ? `<p class="dwe-error" role="alert">${esc(TOO_OLD)}</p>` : ''}
        ${rows.length ? `<ul class="dwe-list">${rows.join('')}</ul>` : '<p class="dwe-empty">No lorebooks yet. Make one, or bring yours over from SillyTavern.</p>'}${add}
        <h2 class="dwe-h2">More</h2>
        <div class="dwe-actions"><button type="button" class="dwe-btn" data-action="go" data-route="${routeAttr({ level: 'lore-import' })}">Import from SillyTavern</button></div></main>`;
}

// ─── One book ──────────────────────────────────────────────────────────────

function gone(what, { header, crumbs }) {
    return `${header('Lorebook', '', crumbs([{ label: 'Lorebooks', to: LIST }]))}<main class="dwe-body"><p class="dwe-error">${esc(what)}</p></main>`;
}

function entryMeta(e) {
    const how = e.always ? 'Always on' : e.keys.length ? `Keywords: ${e.keys.slice(0, 6).join(', ')}${e.keys.length > 6 ? '…' : ''}` : 'No keywords yet, so it never comes up';
    return [how, e.enabled ? '' : 'Switched off'].filter(Boolean).join(' · ');
}

export function renderBook(lore, route, ui, parts) {
    const { header, crumbs, errorLine } = parts;
    const book = lore && lore.book && lore.book.id === route.bookId ? lore.book : null;
    if (!book) return lore && lore.bookGone ? gone('That lorebook is no longer in the library.', parts) : waiting(lore, header('Lorebook', '', crumbs([{ label: 'Lorebooks', to: LIST }])));
    const here = { level: 'lorebook', bookId: book.id };
    const query = String(route.q || '').trim();
    const found = searchEntries(book, query);
    const rows = found.slice(0, MAX_ROWS).map(e => `<li class="dwe-item${e.enabled ? '' : ' dwe-item-off'}">
        <button type="button" class="dwe-item-open" data-action="go" data-route="${routeAttr({ level: 'lore-entry', bookId: book.id, entryId: e.id })}">
            <span class="dwe-item-name">${esc(entryLabel(e))}</span><span class="dwe-item-meta">${esc(entryMeta(e))}</span>
        </button></li>`);
    const find = book.entries.length > 6 || query
        ? `<form class="dwe-add-form dwe-find" data-action="entries-find">
            <input class="dwe-input" name="q" maxlength="80" value="${esc(query)}" placeholder="Find an entry by its title, a keyword or its text">
            <button type="submit" class="dwe-btn">Find</button>
            ${query ? `<button type="button" class="dwe-btn" data-action="go" data-route="${routeAttr(here)}">Show all</button>` : ''}</form>`
        : '';
    const tools = ui.confirming === book.id
        ? `<span class="dwe-confirm">Delete "${esc(bookName(book))}" and its ${count(book.entries.length, 'entry', 'entries')}? Whatever links to it will simply stop using it.</span>
           <button type="button" class="dwe-btn dwe-btn-danger" data-action="book-delete-yes" data-id="${esc(book.id)}">Delete</button>
           <button type="button" class="dwe-btn" data-action="delete-no">Keep</button>`
        : `<button type="button" class="dwe-btn" data-action="delete-ask" data-id="${esc(book.id)}">Delete lorebook</button>`;
    const none = query ? `Nothing in this book matches "${query}".` : 'No entries yet. An entry is something the AI is told: always, or when one of its keywords comes up.';
    return `${header(bookName(book), count(book.entries.length, 'entry', 'entries'), crumbs([{ label: 'Lorebooks', to: LIST }, { label: bookName(book) }]))}
        <main class="dwe-body">${errorLine(ui)}
        <form class="dwe-sheet" data-action="book-save" data-id="${esc(book.id)}">
            <label class="dwe-field"><span>Name</span><input class="dwe-input" name="name" maxlength="80" value="${esc(book.name)}" required></label>
            <label class="dwe-field"><span>What this book is for. A note for you; the AI is not told this.</span><textarea class="dwe-input dwe-textarea dwe-textarea-short" name="about" maxlength="${MAX_BOOK_ABOUT}" rows="3">${esc(book.about)}</textarea></label>
            <div class="dwe-actions"><button type="submit" class="dwe-btn dwe-btn-main">Save</button>${ui.saved ? '<span class="dwe-saved" role="status">Saved</span>' : ''}<span class="dwe-spacer"></span>${tools}</div>
        </form>
        ${book.imported ? `<p class="dwe-item-meta">Copied from the SillyTavern lorebook "${esc(book.imported.name)}". Changes made here stay here; SillyTavern's own book is never touched.</p>` : ''}
        <h2 class="dwe-h2">Entries</h2>${find}
        ${rows.length ? `<ul class="dwe-list">${rows.join('')}</ul>` : `<p class="dwe-empty">${esc(none)}</p>`}
        ${found.length > MAX_ROWS ? `<p class="dwe-item-meta">Showing the first ${MAX_ROWS} of ${found.length}. Use Find to narrow them down.</p>` : ''}
        <button type="button" class="dwe-add" data-action="go" data-route="${routeAttr({ level: 'lore-entry', bookId: book.id, entryId: 'new' })}">+ New entry</button></main>`;
}

// ─── One entry ─────────────────────────────────────────────────────────────

const PLACE_LABEL = Object.freeze({
    before: 'Before the chat, ahead of the character notes',
    after: 'Before the chat, after the character notes',
    noteTop: 'Just above the author\'s note',
    noteBottom: 'Just below the author\'s note',
    depth: 'Inside the chat, counted from the newest message',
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

const BLANK_ENTRY = Object.freeze({ id: 'new', title: '', keys: [], alsoKeys: [], alsoRule: 'any', content: '', always: false, enabled: true, order: DEFAULT_ORDER, place: 'before', depth: DEFAULT_DEPTH, role: 'system', more: {} });

export function renderEntry(lore, route, ui, parts) {
    const { header, crumbs, errorLine } = parts;
    const book = lore && lore.book && lore.book.id === route.bookId ? lore.book : null;
    if (!book) return lore && lore.bookGone ? gone('That lorebook is no longer in the library.', parts) : waiting(lore, header('Entry', '', crumbs([{ label: 'Lorebooks', to: LIST }])));
    const fresh = route.entryId === 'new';
    const e = fresh ? BLANK_ENTRY : findEntry(book, route.entryId);
    const back = { level: 'lorebook', bookId: book.id };
    const trail = [{ label: 'Lorebooks', to: LIST }, { label: bookName(book), to: back }];
    if (!e) return `${header('Entry', '', crumbs(trail))}<main class="dwe-body"><p class="dwe-error">That entry is no longer in this lorebook.</p></main>`;
    const places = PLACES.filter(p => p !== 'outlet' || e.place === 'outlet');
    const kept = Object.entries(e.more);
    const open = e.alsoKeys.length || e.order !== DEFAULT_ORDER || e.place !== 'before' || e.role !== 'system' || kept.length;
    const tools = fresh ? '' : ui.confirming === e.id
        ? `<span class="dwe-confirm">Delete this entry from "${esc(bookName(book))}"?</span>
           <button type="button" class="dwe-btn dwe-btn-danger" data-action="entry-delete-yes" data-id="${esc(e.id)}" data-book="${esc(book.id)}">Delete</button>
           <button type="button" class="dwe-btn" data-action="delete-no">Keep</button>`
        : `<button type="button" class="dwe-btn" data-action="delete-ask" data-id="${esc(e.id)}">Delete entry</button>`;
    return `${header(fresh ? 'New entry' : entryLabel(e), `In ${bookName(book)}`, crumbs([...trail, { label: fresh ? 'New entry' : entryLabel(e) }]))}
        <main class="dwe-body">${errorLine(ui)}
        <form class="dwe-sheet" data-action="entry-save" data-id="${esc(e.id)}" data-book="${esc(book.id)}">
            <label class="dwe-field"><span>Title. For finding it again; the AI is not told this.</span><input class="dwe-input" name="title" maxlength="${MAX_TITLE}" value="${esc(e.title)}"${fresh ? ' autofocus' : ''}></label>
            <label class="dwe-check"><input type="checkbox" name="always"${on(e.always)}> Always on: told with every reply, whatever is being talked about</label>
            <label class="dwe-field"><span>Keywords, with commas between them. Any one of them in the recent chat brings this entry in.</span><input class="dwe-input" name="keys" maxlength="4000" value="${esc(keysToText(e.keys))}" placeholder="the Eld, Eldish, old kingdom"></label>
            <label class="dwe-field"><span>What the AI is told</span><textarea class="dwe-input dwe-textarea" name="content" maxlength="${MAX_CONTENT}" rows="10">${esc(e.content)}</textarea></label>
            <label class="dwe-check"><input type="checkbox" name="enabled"${on(e.enabled)}> Switched on</label>
            <details class="dwe-more"${open ? ' open' : ''}><summary>More settings</summary><div class="dwe-sheet">
                <div class="dwe-field-row">
                    <label class="dwe-field dwe-field-short"><span>It also needs</span><select class="dwe-input" name="alsoRule">${ALSO_RULES.map(r => `<option value="${r}"${picked(e.alsoRule === r)}>${RULE_LABEL[r]}</option>`).join('')}</select></label>
                    <label class="dwe-field dwe-field-wide"><span>Second keyword list. Leave empty to go by the keywords above alone.</span><input class="dwe-input" name="alsoKeys" maxlength="4000" value="${esc(keysToText(e.alsoKeys))}"></label>
                </div>
                <label class="dwe-field"><span>Where it goes</span><select class="dwe-input" name="place">${places.map(p => `<option value="${p}"${picked(e.place === p)}>${esc(PLACE_LABEL[p])}</option>`).join('')}</select></label>
                <div class="dwe-field-row">
                    <label class="dwe-field"><span>Order. Among entries in the same place, a higher number sits later, closer to the reply.</span><input class="dwe-input" type="number" inputmode="numeric" name="order" min="0" max="1000000" value="${e.order}"></label>
                    <label class="dwe-field"><span>Messages from the newest. Only for inside the chat.</span><input class="dwe-input" type="number" inputmode="numeric" name="depth" min="0" max="9999" value="${e.depth}"></label>
                    <label class="dwe-field"><span>Said by. Only for inside the chat.</span><select class="dwe-input" name="role">${ROLES.map(r => `<option value="${r}"${picked(e.role === r)}>${ROLE_LABEL[r]}</option>`).join('')}</select></label>
                </div>
                ${kept.length ? `<div><p class="dwe-item-meta">Kept from SillyTavern as they were, and still in force:</p><ul class="dwe-plain">${kept.map(([k, v]) => `<li>${esc(MORE_LABEL[k] || k)}: ${esc(moreValue(v))}</li>`).join('')}</ul></div>` : ''}
            </div></details>
            <div class="dwe-actions"><button type="submit" class="dwe-btn dwe-btn-main">${fresh ? 'Add entry' : 'Save'}</button>
                <button type="button" class="dwe-btn" data-action="go" data-route="${routeAttr(back)}">${fresh ? 'Cancel' : 'Back to the book'}</button>
                ${ui.saved ? '<span class="dwe-saved" role="status">Saved</span>' : ''}<span class="dwe-spacer"></span>${tools}</div>
        </form></main>`;
}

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

// ─── Linking books to a world, campaign, story or character ────────────────

function checks(lore, ids) {
    return `<div class="dwe-checks dwe-openings">${sortedBooks(lore.index).map(b => `<label class="dwe-check"><input type="checkbox" name="books" value="${esc(b.id)}"${on(ids.includes(b.id))}> <span>${esc(bookName(b))} <span class="dwe-item-meta">${esc(bookMeta(b))}</span></span></label>`).join('')}</div>`;
}

/** What is shown in place of a list of books to tick when there are none. `more` is any further buttons. */
const emptyLibrary = (more = '') => `<p class="dwe-empty">The lorebook library is empty. Make a book, or bring yours over from SillyTavern, in the Lorebooks tab.</p>
    <div class="dwe-actions"><button type="button" class="dwe-btn dwe-btn-main" data-action="go" data-route="${routeAttr(LIST)}">Go to Lorebooks</button>${more}</div>`;

/** Who uses the books linked at each level: [while choosing, while none are linked]. */
const WHO_USES = Object.freeze({
    world: ['Every chapter in this world uses the books ticked here.', 'None linked yet. Every chapter in this world uses the books linked here.'],
    campaign: ['Every chapter in this campaign uses the books ticked here, as well as the world\'s.', 'None linked here yet. Every chapter in this campaign uses the books linked here, as well as the world\'s.'],
    story: ['Every chapter in this story uses the books ticked here, as well as the world\'s and the campaign\'s.', 'None linked here yet. Every chapter in this story uses the books linked here, as well as the world\'s and the campaign\'s.'],
});

/**
 * The "Lorebooks" block of a world, campaign or story.
 * @param {object} p
 * @param {string[]} p.ids      the books linked here
 * @param {Array<{from: string, ids: string[]}>} [p.above]  what the levels above already link
 * @param {'world'|'campaign'|'story'} p.what
 */
export function renderLinks({ ids, above = [], lore, ui, what }) {
    const head = '<h2 class="dwe-h2">Lorebooks</h2>';
    if (!lore || !lore.index) return `<section class="dwe-links">${head}<p class="dwe-item-meta">${lore && lore.failed ? esc(NOT_LOADED) : 'Loading lorebooks…'}</p></section>`;
    const byId = new Map(lore.index.map(b => [b.id, b]));
    if (ui.linking) {
        const cancel = '<button type="button" class="dwe-btn" data-action="links-cancel">Cancel</button>';
        return `<section class="dwe-links">${head}${lore.index.length ? `<form class="dwe-sheet" data-action="links-save">
            <p class="dwe-item-meta">${WHO_USES[what][0]}</p>${checks(lore, ids)}
            <div class="dwe-actions"><button type="submit" class="dwe-btn dwe-btn-main">Save</button>${cancel}</div>
        </form>` : emptyLibrary(cancel)}</section>`;
    }
    const chip = (id) => `<li><button type="button" class="dwe-chip" data-action="go" data-route="${routeAttr({ level: 'lorebook', bookId: id })}">${esc(bookName(byId.get(id)))}</button></li>`;
    const linked = ids.filter(id => byId.has(id));
    const lost = ids.length - linked.length;
    const inherited = above.map(a => ({ from: a.from, names: a.ids.filter(id => byId.has(id)).map(id => bookName(byId.get(id))) })).filter(a => a.names.length);
    return `<section class="dwe-links">${head}
        ${linked.length ? `<ul class="dwe-chips">${linked.map(chip).join('')}</ul>` : `<p class="dwe-item-meta">${WHO_USES[what][1]}</p>`}
        ${inherited.map(a => `<p class="dwe-item-meta">From the ${a.from}: ${esc(a.names.join(', '))}.</p>`).join('')}
        ${lost ? `<p class="dwe-item-meta">${count(lost, 'linked book is', 'linked books are')} no longer in the library.</p>` : ''}
        <div class="dwe-actions"><button type="button" class="dwe-btn" data-action="links-open">Choose lorebooks</button></div></section>`;
}

/** The Lorebooks tab of a character's page. */
export function renderCharacterBooks(c, lore, ui) {
    if (!lore || !lore.index) return `<section class="dwe-sheet"><p class="dwe-empty">${lore && lore.failed ? esc(NOT_LOADED) : 'Loading lorebooks…'}</p></section>`;
    const name = c.name || 'this character';
    const des = c.imported && c.imported.lorebook ? `<p class="dwe-item-meta">In DES their lorebook was "${esc(c.imported.lorebook)}".${lore.index.some(b => b.from === c.imported.lorebook) ? '' : ' It is not in the library yet; Import from SillyTavern in the Lorebooks tab brings it over and links it.'}</p>` : '';
    if (!lore.index.length) return `<section class="dwe-sheet">${des}${emptyLibrary()}</section>`;
    return `<form class="dwe-sheet" data-action="char-books-save" data-id="${esc(c.id)}">
        <p class="dwe-sub">Books about ${esc(name)}. They are used in every chapter ${esc(name)} plays in, whatever the world.</p>
        ${c.kind === 'npc' ? '<p class="dwe-item-meta">For now only player characters are in a chapter. Until chapters have a cast, link an NPC\'s book to the world, campaign or story as well so it is used.</p>' : ''}
        ${des}${checks(lore, c.lorebooks || [])}
        <div class="dwe-actions"><button type="submit" class="dwe-btn dwe-btn-main">Save</button>${ui.saved ? '<span class="dwe-saved" role="status">Saved</span>' : ''}</div>
    </form>`;
}

/** The screen for a Lorebooks route. */
export function renderLoreScreen(route, lore, ui, parts) {
    if (route.level === 'lorebook') return renderBook(lore, route, ui, parts);
    if (route.level === 'lore-entry') return renderEntry(lore, route, ui, parts);
    if (route.level === 'lore-import') return renderLoreImport(lore, ui, parts);
    return renderBookList(lore, ui, parts);
}
