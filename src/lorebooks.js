/**
 * A lorebook as Dooms World Engine shows and edits it. The books are
 * SillyTavern's own (its World Info files): there is one copy of each,
 * SillyTavern's, and a world, campaign, story or character points at the
 * books it uses by name (`lorebooks: [name]` on each; see
 * src/lorebookLinks.js). SillyTavern gives a book no id, only its name,
 * so here a book's id is its name. This is the one thing in Dooms World
 * Engine that is kept by name, by Dazia's choice (13 Dec 2026).
 *
 * Pure data and functions, no SillyTavern. src/lorebookSillyTavern.js
 * turns a SillyTavern book into this shape and puts changes back;
 * src/lorebookStore.js reads and writes them.
 *
 * An entry is a piece of text the AI is told when it matters: always, or
 * when one of its keywords comes up in the recent chat. An entry's id is
 * made from its number in SillyTavern's book (its uid), so it is the same
 * every time the book is read.
 */

import { isBookName, MAX_BOOK_NAME } from './model.js';

export { isBookName, MAX_BOOK_NAME };

export const MAX_ENTRIES = 3000;
export const MAX_CONTENT = 40000;
export const MAX_TITLE = 160;
export const MAX_KEYS = 60;
export const MAX_KEY = 200;
export const MAX_BOOK_ABOUT = 2000;
export const DEFAULT_ORDER = 100;
export const DEFAULT_DEPTH = 4;

/** Where an entry's text goes in the prompt. */
export const PLACES = Object.freeze(['before', 'after', 'noteTop', 'noteBottom', 'depth', 'examplesTop', 'examplesBottom', 'outlet']);
/** Who an entry placed inside the chat speaks as. */
export const ROLES = Object.freeze(['system', 'user', 'assistant']);
/** How an entry's second keyword list narrows it: it also needs any of them, all of them, none of them, or not all of them. */
export const ALSO_RULES = Object.freeze(['any', 'all', 'none', 'notAll']);

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const text = (v, max) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const longText = (v, max) => (typeof v === 'string' ? v.replace(/\r\n/g, '\n').slice(0, max) : '');
const numberOf = (v) => (typeof v === 'string' && v.trim() !== '' ? Number(v) : v);    // some lorebook files keep numbers as text
const whole = (v, min, max, fallback) => (Number.isFinite(numberOf(v)) ? Math.min(max, Math.max(min, Math.round(numberOf(v)))) : fallback);
const STORY_ID = /^s_[a-z0-9]{4,32}$/;
/** The story a book is the Canon of (src/canonBook.js), or '' for an ordinary book. */
export const storyId = (v) => (typeof v === 'string' && STORY_ID.test(v) ? v : '');
/** The most an entry's number in a SillyTavern book can be (SillyTavern's own limit). */
export const MAX_UID = 999999;

// ─── Names ─────────────────────────────────────────────────────────────────

/**
 * A SillyTavern book's name is its file's name, so a name Dooms World
 * Engine gives a book must be one every computer takes as a file name
 * and SillyTavern's server leaves exactly as it is.
 */
const NOT_IN_A_NAME = /[\\/:*?"<>|\u0000-\u001f\u0080-\u009f]/;
const KEPT_BY_WINDOWS = /^(con|prn|aux|nul|com[0-9]|lpt[0-9])(\..*)?$/i;

/** Why a name can't be given to a book, in words for the person, or '' when it can. */
export function nameProblem(name) {
    const n = typeof name === 'string' ? name : '';
    if (!n.trim()) return 'A lorebook needs a name.';
    if (n.trim().length > MAX_BOOK_NAME) return `A lorebook's name can be ${MAX_BOOK_NAME} letters at most.`;
    if (NOT_IN_A_NAME.test(n)) return 'A lorebook\'s name cannot contain \\ / : * ? " < > |, because SillyTavern keeps each book as a file of that name.';
    if (/^\.+$/.test(n.trim()) || /[. ]$/.test(n.trim()) || KEPT_BY_WINDOWS.test(n.trim())) return 'SillyTavern cannot keep a file of that name. Choose another name.';
    return '';
}

/**
 * Whether a book that arrives whole under a name (from a world's file,
 * or the move of the old library) can be kept under it: a name a link
 * can hold, with nothing in it that a file's name can't have. Looser
 * than `nameProblem` on length only, since SillyTavern itself may hold a
 * longer name than Dooms World Engine would give one.
 */
export const fitsAFile = (name) => isBookName(name) && !NOT_IN_A_NAME.test(name) && !/^\.+$/.test(name) && !/[. ]$/.test(name) && !KEPT_BY_WINDOWS.test(name);

/** A name made fit to be a book's: what a file name can't hold is taken out. '' when nothing is left. */
export function fileSafeName(name) {
    let n = String(name ?? '').replace(/\s*:\s+/g, ' - ').replace(new RegExp(NOT_IN_A_NAME.source, 'g'), ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_BOOK_NAME).replace(/[. ]+$/, '');
    if (KEPT_BY_WINDOWS.test(n)) n = `${n} book`;
    return /^\.*$/.test(n) ? '' : n;
}

/** Two names that are one file on a computer that doesn't tell capitals apart. */
export const sameBookName = (a, b) => String(a ?? '').toLowerCase() === String(b ?? '').toLowerCase();

/** `wanted`, or that with (2), (3)… on the end: the first that none of `taken` is, capitals aside. */
export function freeBookName(wanted, taken, mark = '') {
    const has = new Set([...taken].map(n => String(n).toLowerCase()));
    const fits = (n) => !has.has(n.toLowerCase());
    const base = wanted.slice(0, MAX_BOOK_NAME - mark.length - 6).trim();
    if (!mark && fits(wanted)) return wanted;
    for (let n = 1; n < 10000; n++) {
        const tail = mark ? (n === 1 ? ` (${mark})` : ` (${mark} ${n})`) : ` (${n + 1})`;
        const name = `${base}${tail}`;
        if (fits(name)) return name;
    }
    return `${base} ${Date.now()}`;
}

// ─── Keywords ──────────────────────────────────────────────────────────────

/** A keyword written as a pattern, such as /dra(gon|ke)s?/i. Its commas are its own. */
const isPattern = (s) => /^\/.+\/[a-z]*$/i.test(s);

function keyList(raw) {
    const out = [];
    const seen = new Set();
    for (const k of Array.isArray(raw) ? raw : []) {
        const key = typeof k === 'string' ? k.trim().slice(0, MAX_KEY) : '';
        if (!key || seen.has(key)) continue;
        seen.add(key);
        out.push(key);
        if (out.length >= MAX_KEYS) break;
    }
    return out;
}

/** Keywords typed as "dragon, the old king, /wyr(m|ms)/i". A pattern keeps the commas inside it. */
export function keysFromText(textValue) {
    const out = [];
    let open = '';
    for (const part of String(textValue || '').split(',')) {
        if (open) {
            open += `,${part}`;
            if (isPattern(open.trim())) { out.push(open.trim()); open = ''; }
            continue;
        }
        const piece = part.trim();
        if (piece.startsWith('/') && !isPattern(piece)) { open = part; continue; }
        if (piece) out.push(piece);
    }
    if (open) out.push(...open.split(',').map(p => p.trim()).filter(Boolean));    // never closed: plain words after all
    return keyList(out);
}

export const keysToText = (keys) => (Array.isArray(keys) ? keys.join(', ') : '');

// ─── SillyTavern's other entry settings ────────────────────────────────────

/**
 * Settings a SillyTavern lorebook entry can carry that Dooms World Engine
 * has no control for yet. They are kept under `more`, by SillyTavern's own
 * names, so a book copied from SillyTavern behaves the same when its
 * entries are handed back to SillyTavern's lorebook engine
 * (src/lorebookSillyTavern.js). Only values that differ from SillyTavern's
 * own defaults are kept.
 */
const flag = (fallback) => ({ fallback, clean: (v) => (typeof v === 'boolean' ? v : undefined) });
const maybeFlag = { fallback: null, clean: (v) => (typeof v === 'boolean' ? v : undefined) };
const amount = (fallback, max = 1000000) => ({ fallback, clean: (v) => (Number.isFinite(v) && v >= 0 ? Math.min(max, v) : undefined) });
const maybeAmount = { fallback: null, clean: (v) => (Number.isFinite(v) && v >= 0 ? Math.min(1000000, v) : undefined) };
const word = { fallback: '', clean: (v) => (typeof v === 'string' ? v.trim().slice(0, 200) : undefined) };

export const MORE_SETTINGS = Object.freeze({
    vectorized: flag(false),
    ignoreBudget: flag(false),
    excludeRecursion: flag(false),
    preventRecursion: flag(false),
    delayUntilRecursion: { fallback: 0, clean: (v) => (v === true ? 1 : v === false ? 0 : Number.isFinite(v) && v >= 0 ? Math.min(1000, Math.round(v)) : undefined) },
    probability: amount(100, 100),
    useProbability: flag(true),
    group: word,
    groupOverride: flag(false),
    groupWeight: amount(100),
    useGroupScoring: maybeFlag,
    scanDepth: maybeAmount,
    caseSensitive: maybeFlag,
    matchWholeWords: maybeFlag,
    automationId: word,
    sticky: maybeAmount,
    cooldown: maybeAmount,
    delay: maybeAmount,
    outletName: word,
    matchPersonaDescription: flag(false),
    matchCharacterDescription: flag(false),
    matchCharacterPersonality: flag(false),
    matchCharacterDepthPrompt: flag(false),
    matchScenario: flag(false),
    matchCreatorNotes: flag(false),
    triggers: { fallback: [], clean: (v) => (Array.isArray(v) ? [...new Set(v.filter(t => typeof t === 'string' && /^[a-z_]{1,24}$/.test(t)))].slice(0, 12) : undefined) },
});

const sameValue = (a, b) => (Array.isArray(a) ? Array.isArray(b) && a.length === b.length && a.every((x, i) => x === b[i]) : a === b);

export function normalizeMore(raw) {
    const out = {};
    if (!isObj(raw)) return out;
    for (const [name, kind] of Object.entries(MORE_SETTINGS)) {
        if (!(name in raw)) continue;
        const value = kind.clean(raw[name]);
        if (value !== undefined && !sameValue(value, kind.fallback)) out[name] = value;
    }
    return out;
}

// ─── Entries and books ─────────────────────────────────────────────────────

const ENTRY_ID = /^le_(\d{4,7})$/;

/** An entry's id, from its number in SillyTavern's book. */
export const entryIdOf = (uid) => `le_${String(uid).padStart(4, '0')}`;
/** An entry's number in SillyTavern's book, from its id; null for anything that is not an entry's id. */
export function uidOfEntryId(id) {
    const m = typeof id === 'string' ? ENTRY_ID.exec(id) : null;
    const uid = m ? Number(m[1]) : NaN;
    return Number.isInteger(uid) && uid <= MAX_UID && entryIdOf(uid) === id ? uid : null;
}
const validUid = (v) => Number.isInteger(v) && v >= 0 && v <= MAX_UID;

/** What an entry says and how it comes up, made safe: everything but which entry it is. */
export function entryFields(raw) {
    const r = isObj(raw) ? raw : {};
    return {
        title: text(r.title, MAX_TITLE),
        keys: keyList(r.keys),              // any of these in the recent chat brings the entry in
        alsoKeys: keyList(r.alsoKeys),      // a second list that narrows it, by alsoRule
        alsoRule: ALSO_RULES.includes(r.alsoRule) ? r.alsoRule : 'any',
        content: longText(r.content, MAX_CONTENT),    // what the AI is told
        always: r.always === true,          // told with every reply, keywords or not
        enabled: r.enabled !== false,
        order: whole(r.order, 0, 1000000, DEFAULT_ORDER),    // among entries in the same place, higher sits later
        place: PLACES.includes(r.place) ? r.place : 'before',
        depth: whole(r.depth, 0, 9999, DEFAULT_DEPTH),       // for place 'depth': how many messages from the end
        role: ROLES.includes(r.role) ? r.role : 'system',
        more: normalizeMore(r.more),
    };
}

/** The fields of an entry the screens can change, by name. `more` is only ever shown. */
export const EDITED = Object.freeze(['title', 'keys', 'alsoKeys', 'alsoRule', 'content', 'always', 'enabled', 'order', 'place', 'depth', 'role']);

/** An entry: its number in SillyTavern's book (`uid`), the id made from it, and what it says. Null without a number. */
export function normalizeEntry(raw) {
    if (!isObj(raw)) return null;
    const uid = validUid(raw.uid) ? raw.uid : uidOfEntryId(raw.id);
    if (uid === null) return null;
    return { id: entryIdOf(uid), uid, ...entryFields(raw) };
}

export function normalizeBook(raw) {
    if (!isObj(raw) || !isBookName(raw.id)) return null;
    const seen = new Set();
    const entries = [];
    for (const e of Array.isArray(raw.entries) ? raw.entries : []) {
        const n = normalizeEntry(e);
        if (!n || seen.has(n.id)) continue;
        seen.add(n.id);
        entries.push(n);
        if (entries.length >= MAX_ENTRIES) break;
    }
    return {
        v: 2,
        id: raw.id,       // SillyTavern's name for the book, which is also how it is linked
        name: raw.id,
        about: typeof raw.about === 'string' ? raw.about.replace(/\r\n/g, '\n').trim().slice(0, MAX_BOOK_ABOUT) : '',    // a note for the person; the AI is not told it
        entries,
        canonOf: storyId(raw.canonOf),    // the story whose memory passes write this book; '' for a book of your own
    };
}

/** A new, empty book of that name. */
export function makeBook(name, fields = {}) {
    return normalizeBook({ ...fields, id: name, entries: [] });
}

/** The book with its note changed. Its name is changed by renaming SillyTavern's book (src/lorebookStore.js), never here. */
export function updateBook(book, fields) {
    return normalizeBook({ ...book, about: 'about' in fields ? fields.about : book.about, canonOf: 'canonOf' in fields ? fields.canonOf : book.canonOf });
}

export const findEntry = (book, entryId) => (book ? book.entries.find(e => e.id === entryId) || null : null);

/**
 * The book with a new entry at the end; { book, entry }, or null when the
 * book is full. The entry takes the number after the highest in the book,
 * so a number an entry once had is not given to another while a later
 * entry stands.
 */
export function addEntry(book, fields = {}) {
    if (book.entries.length >= MAX_ENTRIES) return null;
    const uid = book.entries.reduce((top, e) => Math.max(top, e.uid), -1) + 1;
    if (uid > MAX_UID) return null;
    const entry = normalizeEntry({ ...fields, uid, id: undefined });
    return { book: { ...book, entries: [...book.entries, entry] }, entry };
}

/** The book with one entry's fields changed (only the fields given). The same book back when the entry isn't there. */
export function updateEntry(book, entryId, fields) {
    let hit = false;
    const entries = book.entries.map(e => {
        if (e.id !== entryId) return e;
        hit = true;
        return normalizeEntry({ ...e, ...fields, id: e.id, uid: e.uid });
    });
    return hit ? { ...book, entries } : book;
}

export function removeEntry(book, entryId) {
    const entries = book.entries.filter(e => e.id !== entryId);
    return entries.length === book.entries.length ? book : { ...book, entries };
}

const sameField = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/**
 * `fresh` (the book as SillyTavern has it after a save) with whatever was
 * changed between `sent` (the book as it was handed to that save) and
 * `now` (the book as it stands on the screen) made to it again: more was
 * typed while the save was on its way. `renumbered` leads from the number
 * an entry had in `sent` to the one the save gave it.
 */
export function carryOn(fresh, sent, now, renumbered = new Map()) {
    if (sent === now) return fresh;
    const idNow = (uid) => entryIdOf(renumbered.has(uid) ? renumbered.get(uid) : uid);
    const was = new Map(sent.entries.map(e => [e.uid, e]));
    const stays = new Set(now.entries.map(e => e.uid));
    let book = fresh;
    for (const e of sent.entries) if (!stays.has(e.uid)) book = removeEntry(book, idNow(e.uid));
    for (const e of now.entries) {
        const old = was.get(e.uid);
        if (old) {
            const fields = Object.fromEntries(EDITED.filter(f => !sameField(e[f], old[f])).map(f => [f, e[f]]));
            if (Object.keys(fields).length) book = updateEntry(book, idNow(e.uid), fields);
        } else if (book.entries.some(x => x.uid === e.uid)) {
            const added = addEntry(book, e);
            if (added) book = added.book;
        } else {
            book = { ...book, entries: [...book.entries, e] };
        }
    }
    if (now.about !== sent.about || now.canonOf !== sent.canonOf) book = updateBook(book, { about: now.about, canonOf: now.canonOf });
    return book;
}

/** What an entry is shown as in a list: its title, or its first keywords, or how its text starts. */
export function entryLabel(entry) {
    return entry.title || entry.keys.slice(0, 3).join(', ') || entry.content.trim().split('\n')[0].slice(0, 60) || 'Untitled entry';
}

/** The entries whose title, keywords or text hold every word of `query`. All of them for an empty query. */
export function searchEntries(book, query) {
    const words = String(query || '').toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return book.entries;
    return book.entries.filter(e => {
        const hay = [e.title, e.keys.join(' '), e.alsoKeys.join(' '), e.content].join('\n').toLowerCase();
        return words.every(w => hay.includes(w));
    });
}

/** Roughly how many tokens a piece of text costs the AI: about four letters to a token. Only ever shown as "about". */
export const roughTokens = (textValue) => Math.ceil(String(textValue || '').length / 4);

/** The ways a book's entries can be listed. */
export const ENTRY_SORTS = Object.freeze(['book', 'title', 'order', 'size']);

/** A book's entries in one of ENTRY_SORTS: as the book keeps them, by title, by their order number, or biggest first. */
export function sortEntries(entries, sort = 'book') {
    const at = new Map(entries.map((e, i) => [e.id, i]));
    const kept = (a, b) => at.get(a.id) - at.get(b.id);
    if (sort === 'title') return entries.slice().sort((a, b) => entryLabel(a).localeCompare(entryLabel(b)) || kept(a, b));
    if (sort === 'order') return entries.slice().sort((a, b) => (a.order - b.order) || kept(a, b));
    if (sort === 'size') return entries.slice().sort((a, b) => (b.content.length - a.content.length) || kept(a, b));
    return entries;
}

// ─── The list ──────────────────────────────────────────────────────────────

/** What the list of books keeps for one that has been read: how many entries it has, and how they stand. */
export function indexEntryOf(book) {
    const on = book.entries.filter(e => e.enabled);
    return {
        id: book.id,
        name: book.name,
        entries: book.entries.length,
        always: on.filter(e => e.always).length,
        off: book.entries.length - on.length,
        canonOf: book.canonOf || '',
    };
}

/** A book on the list that has not been read yet: only its name is known. */
export const unreadLine = (name, canonOf = '') => ({ id: name, name, entries: null, always: null, off: null, canonOf: storyId(canonOf) });

/** By name, capitals aside. */
export const sortedBooks = (books) => books.slice().sort((a, b) => (a.name || '').localeCompare(b.name || '', undefined, { sensitivity: 'base' }) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
