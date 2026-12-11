/**
 * Lorebooks to and from SillyTavern's own shape. Pure.
 *
 * In: a SillyTavern lorebook (World Info) file becomes a Dooms World
 * Engine book, for the import. Nothing is ever written back.
 *
 * Out: a chapter's books become entries SillyTavern's lorebook engine
 * can take, so it does the matching (keywords, budget, recursion and the
 * rest) and puts the text in the prompt. They are handed over fresh for
 * each reply; nothing is switched on or off in SillyTavern's own list.
 *
 * Only SillyTavern's field names and numbers are used here, as its file
 * format; none of its code.
 */

import { newId } from './model.js';
import { normalizeBook, normalizeEntry, normalizeMore, keysFromText, makeBook, MORE_SETTINGS, PLACES, ROLES, ALSO_RULES, MAX_ENTRIES } from './lorebooks.js';

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** SillyTavern's number for each rule of the second keyword list. */
const RULE_NUMBER = Object.freeze({ any: 0, notAll: 1, none: 2, all: 3 });
const RULE_OF_NUMBER = Object.freeze(Object.fromEntries(Object.entries(RULE_NUMBER).map(([rule, n]) => [n, rule])));

/** The label SillyTavern shows for entries that came from a Dooms World Engine book. */
export const sillyTavernBookLabel = (book) => `${book.name || 'Untitled lorebook'} (Dooms World Engine)`;

// ─── In ────────────────────────────────────────────────────────────────────

const keysOf = (v) => (Array.isArray(v) ? v.filter(k => typeof k === 'string') : typeof v === 'string' ? keysFromText(v) : []);

/** Whether a SillyTavern entry only applies to some of SillyTavern's character cards. */
function isLimitedToCards(st) {
    const f = st.characterFilter;
    return isObj(f) && ((Array.isArray(f.names) && f.names.length > 0) || (Array.isArray(f.tags) && f.tags.length > 0));
}

/** A SillyTavern entry as the fields of one of ours (no id). */
export function fieldsFromSillyTavern(st) {
    return {
        title: typeof st.comment === 'string' ? st.comment : '',
        keys: keysOf(st.key),
        alsoKeys: st.selective === false ? [] : keysOf(st.keysecondary),    // switched off there, so not in force here either
        alsoRule: RULE_OF_NUMBER[st.selectiveLogic] || 'any',
        content: typeof st.content === 'string' ? st.content : '',
        always: st.constant === true,
        enabled: st.disable !== true,
        order: st.order,
        place: PLACES[st.position] || 'before',
        depth: st.depth,
        role: ROLES[st.role] || 'system',
        more: normalizeMore(st),
    };
}

/** A SillyTavern file's entries as a list, in the order its editor shows them, each with its number there. */
function entriesOfFile(data) {
    const raw = isObj(data) ? data.entries : null;
    const pairs = Array.isArray(raw) ? raw.map((e, i) => [String(i), e]) : isObj(raw) ? Object.entries(raw) : [];
    const out = [];
    const seen = new Set();
    pairs.forEach(([key, e], i) => {
        if (!isObj(e)) return;
        let uid = Number.isInteger(e.uid) && e.uid >= 0 ? e.uid : /^\d{1,9}$/.test(key) ? Number(key) : i;
        while (seen.has(uid)) uid++;
        seen.add(uid);
        out.push({ uid, st: e, shown: Number.isFinite(e.displayIndex) ? e.displayIndex : Infinity });
    });
    return out.sort((a, b) => (a.shown - b.shown) || (a.uid - b.uid));
}

/** Whether something read from SillyTavern looks like a lorebook file. */
export const isSillyTavernBook = (data) => isObj(data) && (isObj(data.entries) || Array.isArray(data.entries));

/**
 * A SillyTavern lorebook as a book of ours.
 *
 * With `into` (the book made by an earlier copy), that book is brought up
 * to date instead: it keeps its id, its name and its note, entries copied
 * before keep their ids, entries gone from SillyTavern go, and entries
 * added by hand in Dooms World Engine stay at the end.
 *
 * @returns {{ book: object, copied: number, limited: number }}  `limited` counts entries that were tied to certain SillyTavern character cards; that tie is not brought over
 */
export function bookFromSillyTavern(name, data, { now = Date.now(), random = Math.random, into = null } = {}) {
    const idOfUid = new Map((into ? into.entries : []).filter(e => e.uid !== null).map(e => [e.uid, e.id]));
    const taken = new Set(into ? into.entries.map(e => e.id) : []);
    const freshId = () => { let id; do { id = newId('le', random); } while (taken.has(id)); taken.add(id); return id; };
    const own = into ? into.entries.filter(e => e.uid === null) : [];
    const entries = [];
    let limited = 0;
    for (const { uid, st } of entriesOfFile(data)) {
        if (entries.length + own.length >= MAX_ENTRIES) break;
        const entry = normalizeEntry({ ...fieldsFromSillyTavern(st), id: idOfUid.get(uid) || freshId(), uid });
        if (!entry) continue;
        if (isLimitedToCards(st)) limited++;
        entries.push(entry);
    }
    const base = into || makeBook(name, now, random);
    const book = normalizeBook({ ...base, entries: [...entries, ...own], imported: { from: 'st', name, at: now }, updatedAt: now });
    return { book, copied: entries.length, limited };
}

// ─── Out ───────────────────────────────────────────────────────────────────

/** A steady whole number for an entry id: SillyTavern tells entries apart by a book label and a number. */
function numberOf(id) {
    let n = 7;
    for (let i = 0; i < id.length; i++) n = (n * 131 + id.charCodeAt(i)) % 35184372088777;
    return n;
}

const moreDefaults = () => Object.fromEntries(Object.entries(MORE_SETTINGS).map(([k, kind]) => [k, Array.isArray(kind.fallback) ? [] : kind.fallback]));

/** The switched-on entries of these books, as SillyTavern's lorebook engine takes them. */
export function entriesForSillyTavern(books) {
    const out = [];
    for (const book of books) {
        const world = sillyTavernBookLabel(book);
        book.entries.forEach((e, i) => {
            if (!e.enabled) return;
            out.push({
                ...moreDefaults(),
                ...e.more,
                uid: numberOf(e.id),
                world,
                displayIndex: i,
                key: [...e.keys],
                keysecondary: [...e.alsoKeys],
                comment: e.title,
                addMemo: Boolean(e.title),
                content: e.content,
                constant: e.always,
                selective: true,
                selectiveLogic: RULE_NUMBER[e.alsoRule],
                order: e.order,
                position: PLACES.indexOf(e.place),
                depth: e.depth,
                role: ROLES.indexOf(e.role),
                disable: false,
            });
        });
    }
    return out;
}

/**
 * Adds the books' entries to what SillyTavern has gathered for a reply
 * (`lists`: its global, character, chat and persona lore, each a list it
 * lets extensions change before it scans).
 *
 * A book that was copied from a SillyTavern lorebook which is itself
 * switched on there is left out, so nothing is told twice.
 *
 * @returns {{ added: number, used: string[], skipped: string[] }}  book ids
 */
export function handOver(lists, books) {
    const result = { added: 0, used: [], skipped: [] };
    if (!isObj(lists) || !Array.isArray(lists.chatLore)) return result;
    const onThere = new Set();
    for (const list of Object.values(lists)) {
        for (const e of Array.isArray(list) ? list : []) if (e && typeof e.world === 'string') onThere.add(e.world);
    }
    const use = [];
    for (const book of books) {
        if (book.imported && onThere.has(book.imported.name)) result.skipped.push(book.id);
        else { use.push(book); result.used.push(book.id); }
    }
    const entries = entriesForSillyTavern(use);
    for (const e of entries) lists.chatLore.push(e);
    result.added = entries.length;
    return result;
}
