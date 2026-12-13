/**
 * A story's Canon: what the story has established, kept as an ordinary
 * SillyTavern lorebook so SillyTavern's lorebook engine carries it into
 * replies like any other book, and the person can read and change every
 * word of it on the Lorebooks tab or in SillyTavern's own World Info.
 *
 * Each story gets one, made the first time a memory pass has something
 * for it: a real book in SillyTavern called "Canon - <the story>", marked
 * inside its file as that story's (`canonOf: <story id>`, which is how it
 * is found, never by its name) and attached to the story. It holds two
 * kinds of entry:
 *
 *   History   what happened, in order, one entry for each chapter (a
 *             long chapter's carries on in a second and a third), always
 *             told. A pass adds lines to the open chapter's newest entry.
 *   Canon     one entry for each person, place, thing, group or fact the
 *             story has named, told when one of its keywords comes up. A
 *             pass writes an entry's text again whole when it changes.
 *
 * Facts about Workshop characters are not here: they go with the
 * character (src/memory.js).
 *
 * Pure: books in, books out. src/memoryRun.js does the reading and writing.
 */

import { normalizeBook, addEntry, updateEntry, removeEntry, findEntry, fileSafeName, MAX_KEYS } from './lorebooks.js';

/**
 * Where entries sit. SillyTavern tells a higher order later, closer to
 * the reply, and when room runs out (its own lorebook budget, or the
 * Canon share of the prompt, src/loreSpace.js) the lowest orders are left
 * out first. So the history entry being written is above everything, the
 * canon entries whose names came up are next, and older history is below
 * them, the newest of it highest: what is lost first is the oldest
 * history, and what is kept to the last is what has just happened.
 */
export const HISTORY_ORDER = 200;
export const CANON_ORDER = 100;
export const OLDER_HISTORY_ORDER = 90;
/**
 * A history entry this long is left as it is, and the chapter's history
 * carries on in a new one. An entry is sent whole or not at all, so it is
 * kept small enough to fit the Canon share of a small context.
 */
export const HISTORY_FULL = 2000;
/** How much of what is on record a pass is shown. */
export const SHOWN_HISTORY = 10;
export const SHOWN_NAMES = 60;
export const SHOWN_TOUCHED = 12;

const HISTORY_TITLE = /^History: /;
const oneLine = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();
const lower = (v) => oneLine(v).toLowerCase();

/** The name a story's Canon book is given: one SillyTavern can keep as a file's name (so no colon). */
export const canonBookName = (storyName) => fileSafeName(`Canon - ${fileSafeName(storyName) || 'Untitled story'}`);
export const historyTitle = (chapterName, part = 1) => `History: ${oneLine(chapterName) || 'Untitled chapter'}${part > 1 ? ` (${part})` : ''}`;
const historyHead = (chapterName) => `What has happened so far in "${oneLine(chapterName) || 'this chapter'}":`;

/** A new, empty Canon book for a story, under `name` (the caller makes sure SillyTavern has no book of that name). */
export function makeCanonBook(story, name = canonBookName(story.name)) {
    return normalizeBook({
        id: name,
        about: 'Kept by Dooms World Engine\'s memory: the history of this story and what it has established. It is added to as chapters are played. You can change or delete anything in it.',
        canonOf: story.id,
        entries: [],
    });
}

const isHistory = (entry) => entry.always && HISTORY_TITLE.test(entry.title);

/** The lines of a history entry, without their bullets. */
export function historyLines(entry) {
    return entry ? entry.content.split('\n').filter(l => /^\s*-\s+\S/.test(l)).map(l => l.replace(/^\s*-\s+/, '').trim()) : [];
}

/** An entry's text without its own name in front. */
function bare(entry) {
    const head = `${entry.title}: `;
    return entry.content.startsWith(head) ? entry.content.slice(head.length) : entry.content;
}

/** A canon entry's text as the book keeps it: with the name it is about, so it reads alone. */
const worded = (name, text) => (lower(text).includes(lower(name)) ? text : `${name}: ${text}`);

/**
 * The chapter's history entry so far. An entry's id is its number in
 * SillyTavern's book, so the id is believed only while it still names a
 * history entry; when it names none (the book was moved, or the entry
 * deleted), the newest history entry that carries the chapter's name is
 * taken up again. Null for a chapter with no history yet (`entryId` '').
 */
function historyEntry(book, entryId, chapterName) {
    if (!entryId) return null;
    const byId = findEntry(book, entryId);
    if (byId && isHistory(byId)) return byId;
    if (!chapterName) return null;
    const mine = book.entries.filter(e => isHistory(e) && e.title.startsWith(historyTitle(chapterName)));
    return mine.length ? mine[mine.length - 1] : null;
}

/** A canon entry by its id, believed only while its title is still `name`; otherwise the entry of that title. Null when there is none. */
function canonEntry(book, entryId, name) {
    const byId = findEntry(book, entryId);
    if (!name) return byId;
    if (byId && !isHistory(byId) && lower(byId.title) === lower(name)) return byId;
    return book.entries.find(e => !isHistory(e) && lower(e.title) === lower(name)) || null;
}

/**
 * What the book holds that a pass over `text` should see:
 * { history, touched, names }. `history` is the latest lines of the
 * chapter's history entry, `touched` the canon entries whose name or
 * keywords the text mentions ([{ name, text }]), and `names` the names of
 * the rest.
 */
export function knownOf(book, text, historyEntryId = '', chapterName = '') {
    const known = { history: [], touched: [], names: [] };
    if (!book) return known;
    known.history = historyLines(historyEntry(book, historyEntryId, chapterName)).slice(-SHOWN_HISTORY);
    const hay = lower(text);
    for (const e of book.entries) {
        if (isHistory(e) || !e.title) continue;
        const named = [e.title, ...e.keys].some(k => !/^\/.+\/[a-z]*$/i.test(k) && k.trim().length >= 2 && hay.includes(lower(k)));
        if (named && known.touched.length < SHOWN_TOUCHED) known.touched.push({ name: e.title, text: bare(e) });
        else if (known.names.length < SHOWN_NAMES) known.names.push(e.title);
    }
    return known;
}

/**
 * The book with a pass's history lines and canon entries filed.
 * @param {object} book
 * @param {{ history: string[], canon: { name: string, kind: string, keys: string[], text: string }[] }} found
 * @param {{ historyEntryId: string, chapterName: string }} where  the chapter's history entry so far ('' for none yet)
 * @returns {{ book: object, historyEntryId: string, items: object[] }}  `items` says what was filed, for the review list:
 *   { kind: 'history', entry, text } and { kind: 'canon', entry, name, text, before } (`before` is '' for a new entry)
 */
export function applyCanon(book, found, { historyEntryId = '', chapterName = '' } = {}) {
    let next = book;
    const items = [];
    const sofar = historyEntry(next, historyEntryId, chapterName);
    let historyId = sofar ? sofar.id : '';

    for (const line of found.history || []) {
        const text = oneLine(line);
        if (!text) continue;
        let entry = findEntry(next, historyId);
        if (entry && historyLines(entry).some(l => lower(l) === lower(text))) continue;
        if (!entry || entry.content.length + text.length > HISTORY_FULL) {
            const part = next.entries.filter(e => isHistory(e) && e.title.startsWith(historyTitle(chapterName))).length + 1;
            const made = addEntry(next, { title: historyTitle(chapterName, part), content: historyHead(chapterName), always: true, order: HISTORY_ORDER });
            if (!made) break;    // the book is full
            next = made.book;
            entry = made.entry;
            historyId = entry.id;
        }
        next = updateEntry(next, historyId, { content: `${entry.content}\n- ${text}` });
        items.push({ kind: 'history', entry: historyId, text });
    }
    if (items.length) next = rankHistory(next, historyId);

    for (const c of found.canon || []) {
        const name = oneLine(c.name);
        const text = oneLine(c.text);
        if (!name || !text) continue;
        const old = next.entries.find(e => !isHistory(e) && lower(e.title) === lower(name));
        const content = worded(old ? old.title : name, text);
        if (old) {
            if (old.content === content) continue;
            const keys = [...old.keys];
            for (const k of c.keys || []) if (!keys.some(x => lower(x) === lower(k)) && keys.length < MAX_KEYS) keys.push(k);
            next = updateEntry(next, old.id, { content, keys });
            items.push({ kind: 'canon', entry: old.id, name: old.title, text: content, before: old.content });
            continue;
        }
        const keys = (c.keys || []).slice();
        if (c.kind !== 'fact' && !keys.some(k => lower(k) === lower(name))) keys.unshift(name);
        const made = addEntry(next, { title: name, keys: keys.length ? keys : [name], content, always: false, order: CANON_ORDER });
        if (!made) break;
        next = made.book;
        items.push({ kind: 'canon', entry: made.entry.id, name, text: content, before: '' });
    }
    return { book: next, historyEntryId: historyId, items };
}

/**
 * The book with the history entry being written above everything and
 * every other history entry below the canon entries, the newest highest
 * (the orders at the top of this file). Left alone while that already
 * holds, so an order the person set by hand stays until the history moves
 * on to a new entry.
 */
function rankHistory(book, topId) {
    const history = book.entries.filter(isHistory);
    const top = history.find(e => e.id === topId);
    if (!top) return book;
    if (top.order === HISTORY_ORDER && history.every(e => e.id === topId || e.order < CANON_ORDER)) return book;
    let next = book;
    let order = OLDER_HISTORY_ORDER;
    for (const e of history.slice().reverse()) {
        const want = e.id === topId ? HISTORY_ORDER : Math.max(1, order--);
        if (e.order !== want) next = updateEntry(next, e.id, { order: want });
    }
    return next;
}

// ─── Putting right what a pass filed (the review list) ─────────────────────

const lineAt = (entry, was) => (entry ? entry.content.split('\n').findIndex(l => /^\s*-\s+/.test(l) && lower(l.replace(/^\s*-\s+/, '')) === lower(was)) : -1);

/**
 * The book with one history line reworded (`text`), or taken out (`text`
 * empty). The line is looked for in the entry named, and, when it is not
 * there (the entry's number is another's now), in the other history
 * entries. The same book back when the line is nowhere.
 */
export function changeHistoryLine(book, entryId, was, text) {
    let entry = findEntry(book, entryId);
    if (!entry || lineAt(entry, was) < 0) entry = book.entries.find(e => isHistory(e) && lineAt(e, was) >= 0) || null;
    if (!entry) return book;
    const lines = entry.content.split('\n');
    const i = lineAt(entry, was);
    const clean = oneLine(text);
    if (clean) lines[i] = `- ${clean}`; else lines.splice(i, 1);
    return updateEntry(book, entry.id, { content: lines.join('\n') });
}

/** The book with a canon entry's text set to `text`. `name` is the entry's title when the pass filed it: the id is believed only while it still names that entry. The same book back when the entry is gone. */
export function changeCanon(book, entryId, text, name = '') {
    const entry = canonEntry(book, entryId, name);
    const clean = oneLine(text);
    if (!entry || !clean || entry.content === clean) return book;
    return updateEntry(book, entry.id, { content: clean });
}

/** The book with what a pass did to a canon entry undone: its text put back as it was `before`, or the entry taken out when the pass made it. */
export function undoCanon(book, entryId, before, name = '') {
    const entry = canonEntry(book, entryId, name);
    if (!entry) return book;
    return before ? updateEntry(book, entry.id, { content: before }) : removeEntry(book, entry.id);
}
