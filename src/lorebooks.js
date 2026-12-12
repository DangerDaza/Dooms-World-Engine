/**
 * The lorebook library: books of entries, shared by every world. A world,
 * campaign, story or character points at the books it uses by id
 * (`lorebooks: [id]` on each; see src/lorebookLinks.js).
 *
 * Pure data and functions, no SillyTavern. Each book is its own file
 * (dwe-lorebook-<id>.json); a short list of them is kept beside
 * (dwe-lorebooks.json) so the Lorebooks screen never opens every book.
 *
 * An entry is a piece of text the AI is told when it matters: always, or
 * when one of its keywords comes up in the recent chat.
 */

import { newId, MAX_NAME } from './model.js';

export const BOOKS_FILE = 'dwe-lorebooks.json';
export const bookFileName = (bookId) => `dwe-lorebook-${bookId}.json`;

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
const time = (v) => (Number.isFinite(v) && v > 0 ? v : 0);
const numberOf = (v) => (typeof v === 'string' && v.trim() !== '' ? Number(v) : v);    // some lorebook files keep numbers as text
const whole = (v, min, max, fallback) => (Number.isFinite(numberOf(v)) ? Math.min(max, Math.max(min, Math.round(numberOf(v)))) : fallback);
const BOOK_ID = /^lb_[a-z0-9]{4,32}$/;
const ENTRY_ID = /^le_[a-z0-9]{4,32}$/;
const STORY_ID = /^s_[a-z0-9]{4,32}$/;
/** The story a book is the Canon of (src/canonBook.js), or '' for an ordinary book. */
const storyId = (v) => (typeof v === 'string' && STORY_ID.test(v) ? v : '');

export const isBookId = (v) => typeof v === 'string' && BOOK_ID.test(v);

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

export function normalizeEntry(raw) {
    if (!isObj(raw) || typeof raw.id !== 'string' || !ENTRY_ID.test(raw.id)) return null;
    return {
        id: raw.id,
        title: text(raw.title, MAX_TITLE),
        keys: keyList(raw.keys),              // any of these in the recent chat brings the entry in
        alsoKeys: keyList(raw.alsoKeys),      // a second list that narrows it, by alsoRule
        alsoRule: ALSO_RULES.includes(raw.alsoRule) ? raw.alsoRule : 'any',
        content: longText(raw.content, MAX_CONTENT),    // what the AI is told
        always: raw.always === true,          // told with every reply, keywords or not
        enabled: raw.enabled !== false,
        order: whole(raw.order, 0, 1000000, DEFAULT_ORDER),    // among entries in the same place, higher sits later
        place: PLACES.includes(raw.place) ? raw.place : 'before',
        depth: whole(raw.depth, 0, 9999, DEFAULT_DEPTH),       // for place 'depth': how many messages from the end
        role: ROLES.includes(raw.role) ? raw.role : 'system',
        more: normalizeMore(raw.more),
        uid: Number.isInteger(raw.uid) && raw.uid >= 0 ? raw.uid : null,    // its number in the SillyTavern book it was copied from
    };
}

/** Where a book was copied from, so copying it again updates this book and never makes a second one. */
function normalizeImported(raw) {
    if (!isObj(raw) || raw.from !== 'st') return null;
    const name = typeof raw.name === 'string' ? raw.name.trim().slice(0, 200) : '';
    return name ? { from: 'st', name, at: time(raw.at) } : null;
}

export function normalizeBook(raw) {
    if (!isObj(raw) || !isBookId(raw.id)) return null;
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
        v: 1,
        id: raw.id,
        name: text(raw.name, MAX_NAME),
        about: typeof raw.about === 'string' ? raw.about.replace(/\r\n/g, '\n').trim().slice(0, MAX_BOOK_ABOUT) : '',    // a note for the person; the AI is not told it
        entries,
        imported: normalizeImported(raw.imported),
        canonOf: storyId(raw.canonOf),    // the story whose memory passes write this book; '' for a book of your own
        createdAt: time(raw.createdAt),
        updatedAt: time(raw.updatedAt),
    };
}

export function makeBook(name, now = Date.now(), random = Math.random) {
    return normalizeBook({ id: newId('lb', random), name, entries: [], createdAt: now, updatedAt: now });
}

/** The book with its name or note changed (only the fields given). */
export function updateBook(book, fields, now = Date.now()) {
    return normalizeBook({ ...book, ...fields, id: book.id, entries: book.entries, createdAt: book.createdAt, updatedAt: now });
}

export const findEntry = (book, entryId) => (book ? book.entries.find(e => e.id === entryId) || null : null);

/** The book with a new entry at the end; { book, entry }, or null when the book is full. */
export function addEntry(book, fields = {}, now = Date.now(), random = Math.random) {
    if (book.entries.length >= MAX_ENTRIES) return null;
    const entry = normalizeEntry({ ...fields, id: newId('le', random) });
    return { book: { ...book, entries: [...book.entries, entry], updatedAt: now }, entry };
}

/** The book with one entry's fields changed (only the fields given). The same book back when the entry isn't there. */
export function updateEntry(book, entryId, fields, now = Date.now()) {
    let hit = false;
    const entries = book.entries.map(e => {
        if (e.id !== entryId) return e;
        hit = true;
        return normalizeEntry({ ...e, ...fields, id: e.id });
    });
    return hit ? { ...book, entries, updatedAt: now } : book;
}

export function removeEntry(book, entryId, now = Date.now()) {
    const entries = book.entries.filter(e => e.id !== entryId);
    return entries.length === book.entries.length ? book : { ...book, entries, updatedAt: now };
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

// ─── The short list ────────────────────────────────────────────────────────

/** What the short list keeps for a book. */
export function indexEntryOf(book) {
    const on = book.entries.filter(e => e.enabled);
    return {
        id: book.id,
        name: book.name,
        entries: book.entries.length,
        always: on.filter(e => e.always).length,
        off: book.entries.length - on.length,
        from: book.imported ? book.imported.name : '',    // the SillyTavern book it was copied from
        canonOf: book.canonOf || '',
        updatedAt: book.updatedAt,
    };
}

const count = (v) => (Number.isInteger(v) && v >= 0 ? v : 0);

export function normalizeBookIndex(raw) {
    const seen = new Set();
    const books = [];
    for (const b of isObj(raw) && Array.isArray(raw.books) ? raw.books : []) {
        if (!isObj(b) || !isBookId(b.id) || seen.has(b.id)) continue;
        seen.add(b.id);
        books.push({
            id: b.id,
            name: text(b.name, MAX_NAME),
            entries: count(b.entries),
            always: count(b.always),
            off: count(b.off),
            from: typeof b.from === 'string' ? b.from.trim().slice(0, 200) : '',
            canonOf: storyId(b.canonOf),
            updatedAt: time(b.updatedAt),
        });
    }
    return { v: 1, books };
}

/** By name, then by id so two books with one name keep their places. */
export const sortedBooks = (books) => books.slice().sort((a, b) => (a.name || '').localeCompare(b.name || '') || a.id.localeCompare(b.id));
