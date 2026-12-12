/**
 * A story's Canon: what the story has established, kept as an ordinary
 * lorebook so SillyTavern's lorebook engine carries it into replies like
 * any other book, and the person can read and change every word of it on
 * the Lorebooks tab.
 *
 * Each story gets one, made the first time a memory pass has something
 * for it, marked `canonOf: <story id>` and attached to the story. It holds
 * two kinds of entry:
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

import { newId } from './model.js';
import { normalizeBook, addEntry, updateEntry, removeEntry, findEntry, MAX_KEYS } from './lorebooks.js';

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

export const canonBookName = (storyName) => `Canon: ${oneLine(storyName) || 'Untitled story'}`;
export const historyTitle = (chapterName, part = 1) => `History: ${oneLine(chapterName) || 'Untitled chapter'}${part > 1 ? ` (${part})` : ''}`;
const historyHead = (chapterName) => `What has happened so far in "${oneLine(chapterName) || 'this chapter'}":`;

/** A new, empty Canon book for a story. */
export function makeCanonBook(story, now = Date.now(), random = Math.random) {
    return normalizeBook({
        id: newId('lb', random),
        name: canonBookName(story.name),
        about: 'Kept by Dooms World Engine\'s memory: the history of this story and what it has established. It is added to as chapters are played. You can change or delete anything in it.',
        canonOf: story.id,
        entries: [],
        createdAt: now,
        updatedAt: now,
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
 * What the book holds that a pass over `text` should see:
 * { history, touched, names }. `history` is the latest lines of the
 * chapter's history entry, `touched` the canon entries whose name or
 * keywords the text mentions ([{ name, text }]), and `names` the names of
 * the rest.
 */
export function knownOf(book, text, historyEntryId = '') {
    const known = { history: [], touched: [], names: [] };
    if (!book) return known;
    known.history = historyLines(findEntry(book, historyEntryId)).slice(-SHOWN_HISTORY);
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
export function applyCanon(book, found, { historyEntryId = '', chapterName = '' } = {}, now = Date.now(), random = Math.random) {
    let next = book;
    const items = [];
    let historyId = findEntry(next, historyEntryId) ? historyEntryId : '';

    for (const line of found.history || []) {
        const text = oneLine(line);
        if (!text) continue;
        let entry = findEntry(next, historyId);
        if (entry && historyLines(entry).some(l => lower(l) === lower(text))) continue;
        if (!entry || entry.content.length + text.length > HISTORY_FULL) {
            const part = next.entries.filter(e => isHistory(e) && e.title.startsWith(historyTitle(chapterName))).length + 1;
            const made = addEntry(next, { title: historyTitle(chapterName, part), content: historyHead(chapterName), always: true, order: HISTORY_ORDER }, now, random);
            if (!made) break;    // the book is full
            next = made.book;
            entry = made.entry;
            historyId = entry.id;
        }
        next = updateEntry(next, historyId, { content: `${entry.content}\n- ${text}` }, now);
        items.push({ kind: 'history', entry: historyId, text });
    }
    if (items.length) next = rankHistory(next, historyId, now);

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
            next = updateEntry(next, old.id, { content, keys }, now);
            items.push({ kind: 'canon', entry: old.id, name: old.title, text: content, before: old.content });
            continue;
        }
        const keys = (c.keys || []).slice();
        if (c.kind !== 'fact' && !keys.some(k => lower(k) === lower(name))) keys.unshift(name);
        const made = addEntry(next, { title: name, keys: keys.length ? keys : [name], content, always: false, order: CANON_ORDER }, now, random);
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
function rankHistory(book, topId, now) {
    const history = book.entries.filter(isHistory);
    const top = history.find(e => e.id === topId);
    if (!top) return book;
    if (top.order === HISTORY_ORDER && history.every(e => e.id === topId || e.order < CANON_ORDER)) return book;
    let next = book;
    let order = OLDER_HISTORY_ORDER;
    for (const e of history.slice().reverse()) {
        const want = e.id === topId ? HISTORY_ORDER : Math.max(1, order--);
        if (e.order !== want) next = updateEntry(next, e.id, { order: want }, now);
    }
    return next;
}

// ─── Putting right what a pass filed (the review list) ─────────────────────

/** The book with one history line reworded (`text`), or taken out (`text` empty). The same book back when the line is no longer there. */
export function changeHistoryLine(book, entryId, was, text, now = Date.now()) {
    const entry = findEntry(book, entryId);
    if (!entry) return book;
    const lines = entry.content.split('\n');
    const i = lines.findIndex(l => /^\s*-\s+/.test(l) && lower(l.replace(/^\s*-\s+/, '')) === lower(was));
    if (i < 0) return book;
    const clean = oneLine(text);
    if (clean) lines[i] = `- ${clean}`; else lines.splice(i, 1);
    return updateEntry(book, entryId, { content: lines.join('\n') }, now);
}

/** The book with a canon entry's text set to `text`. The same book back when the entry is gone. */
export function changeCanon(book, entryId, text, now = Date.now()) {
    const entry = findEntry(book, entryId);
    const clean = oneLine(text);
    if (!entry || !clean || entry.content === clean) return book;
    return updateEntry(book, entryId, { content: clean }, now);
}

/** The book with what a pass did to a canon entry undone: its text put back as it was `before`, or the entry taken out when the pass made it. */
export function undoCanon(book, entryId, before, now = Date.now()) {
    if (!findEntry(book, entryId)) return book;
    return before ? updateEntry(book, entryId, { content: before }, now) : removeEntry(book, entryId, now);
}
