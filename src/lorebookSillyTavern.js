/**
 * Lorebooks between SillyTavern's shape and ours. Pure.
 *
 * The books are SillyTavern's own (its World Info files). This file
 * turns one into the book the screens show and edit (src/lorebooks.js),
 * puts what was changed there back into SillyTavern's own record
 * without touching anything else in it, and hands a chapter's books to
 * SillyTavern's lorebook engine for a reply exactly as its file holds
 * them.
 *
 * Only SillyTavern's field names and numbers are used here, as its file
 * format; none of its code.
 */

import { normalizeBook, entryFields, normalizeMore, keysFromText, storyId, MORE_SETTINGS, PLACES, ROLES, EDITED, MAX_ENTRIES, MAX_BOOK_ABOUT, MAX_UID } from './lorebooks.js';

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const clone = (v) => JSON.parse(JSON.stringify(v));

/** SillyTavern's number for each rule of the second keyword list. */
const RULE_NUMBER = Object.freeze({ any: 0, notAll: 1, none: 2, all: 3 });
const RULE_OF_NUMBER = Object.freeze(Object.fromEntries(Object.entries(RULE_NUMBER).map(([rule, n]) => [n, rule])));

/** Whether something read from SillyTavern looks like a lorebook file. */
export const isSillyTavernBook = (data) => isObj(data) && (isObj(data.entries) || Array.isArray(data.entries));

// ─── Our own marks on a book ───────────────────────────────────────────────

/**
 * What Dooms World Engine keeps about a book inside the book's own file,
 * under `extensions.dwe`: the story it is the Canon of, and the person's
 * note about it. SillyTavern keeps a file's `extensions` as it found
 * them, and lists them for every book in one request.
 */
export const MARK_KEY = 'dwe';

export function marksOf(data) {
    const m = isObj(data) && isObj(data.extensions) && isObj(data.extensions[MARK_KEY]) ? data.extensions[MARK_KEY] : {};
    return {
        canonOf: storyId(m.canonOf),
        about: typeof m.about === 'string' ? m.about.replace(/\r\n/g, '\n').trim().slice(0, MAX_BOOK_ABOUT) : '',
    };
}

/** Writes the marks into a SillyTavern record (changed in place). Nothing of ours is left in a book that has no mark. */
function setMarks(data, { canonOf = '', about = '' }) {
    const had = isObj(data.extensions);
    const ext = had ? { ...data.extensions } : {};
    const mine = isObj(ext[MARK_KEY]) ? { ...ext[MARK_KEY] } : {};
    if (canonOf) mine.canonOf = canonOf; else delete mine.canonOf;
    if (about) mine.about = about; else delete mine.about;
    if (Object.keys(mine).length) ext[MARK_KEY] = mine; else delete ext[MARK_KEY];
    if (had || Object.keys(ext).length) data.extensions = ext;
}

// ─── In ────────────────────────────────────────────────────────────────────

const keysOf = (v) => (Array.isArray(v) ? v.filter(k => typeof k === 'string') : typeof v === 'string' ? keysFromText(v) : []);

/** A SillyTavern entry as the fields of one of ours. */
export function fieldsFromSillyTavern(st) {
    return entryFields({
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
    });
}

/**
 * A SillyTavern record's entries as a list, in the order its editor shows
 * them: [{ uid, key, st }], where `key` is where the entry sits in the
 * record and `uid` its number (the record's own, or its key, made
 * different from every other).
 */
export function entriesOfFile(data) {
    const raw = isObj(data) ? data.entries : null;
    const pairs = Array.isArray(raw) ? raw.map((e, i) => [String(i), e]) : isObj(raw) ? Object.entries(raw) : [];
    const out = [];
    const seen = new Set();
    pairs.forEach(([key, e], i) => {
        if (!isObj(e)) return;
        let uid = Number.isInteger(e.uid) && e.uid >= 0 && e.uid <= MAX_UID ? e.uid : /^\d{1,6}$/.test(key) ? Number(key) : i;
        while (seen.has(uid)) uid++;
        seen.add(uid);
        out.push({ uid, key, st: e, shown: Number.isFinite(e.displayIndex) ? e.displayIndex : Infinity });
    });
    return out.sort((a, b) => (a.shown - b.shown) || (a.uid - b.uid));
}

/** How many entries a SillyTavern record holds. */
export const entryCount = (data) => entriesOfFile(data).length;

/**
 * A SillyTavern lorebook as the book the screens show: its name is its
 * id, every entry keeps its number there, and the marks of ours it
 * carries are read out. A book longer than the screens list is shown up
 * to that many entries; the rest stay in SillyTavern's record untouched.
 */
export function bookFromSillyTavern(name, data) {
    const entries = [];
    for (const { uid, st } of entriesOfFile(data)) {
        if (entries.length >= MAX_ENTRIES) break;
        entries.push({ uid, ...fieldsFromSillyTavern(st) });
    }
    return normalizeBook({ id: name, ...marksOf(data), entries });
}

/** Entries that only apply to some of SillyTavern's character cards: a tie SillyTavern's engine applies by itself. */
export function limitedToCards(data) {
    return entriesOfFile(data).filter(({ st }) => {
        const f = st.characterFilter;
        return isObj(f) && ((Array.isArray(f.names) && f.names.length > 0) || (Array.isArray(f.tags) && f.tags.length > 0));
    }).length;
}

// ─── Out: what was changed, put back into SillyTavern's record ─────────────

/** Where SillyTavern keeps, for a book that came out of a character card, the card's own wording of a field. */
const ORIGINAL = Object.freeze({
    comment: ['comment'], constant: ['constant'], order: ['insertion_order'], depth: ['extensions', 'depth'], position: ['extensions', 'position'],
    role: ['extensions', 'role'], content: ['content'], key: ['keys'], keysecondary: ['secondary_keys'], selective: ['selective'], selectiveLogic: ['selectiveLogic'],
});

/** The fields named, as SillyTavern names and counts them. */
function sillyTavernFields(entry, fields) {
    const out = {};
    for (const f of fields) {
        if (f === 'title') { out.comment = entry.title; out.addMemo = Boolean(entry.title); }
        else if (f === 'keys') out.key = [...entry.keys];
        else if (f === 'alsoKeys') { out.keysecondary = [...entry.alsoKeys]; if (entry.alsoKeys.length) out.selective = true; }
        else if (f === 'alsoRule') out.selectiveLogic = RULE_NUMBER[entry.alsoRule];
        else if (f === 'content') out.content = entry.content;
        else if (f === 'always') out.constant = entry.always;
        else if (f === 'enabled') out.disable = !entry.enabled;
        else if (f === 'order') out.order = entry.order;
        else if (f === 'place') out.position = PLACES.indexOf(entry.place);
        else if (f === 'depth') out.depth = entry.depth;
        else if (f === 'role') out.role = ROLES.indexOf(entry.role);
    }
    return out;
}

const moreDefaults = () => Object.fromEntries(Object.entries(MORE_SETTINGS).map(([k, kind]) => [k, Array.isArray(kind.fallback) ? [] : kind.fallback]));

/** A whole new SillyTavern entry for one of ours, with every setting SillyTavern expects an entry to have. */
function newSillyTavernEntry(entry, uid, shown) {
    return {
        uid,
        key: [],
        keysecondary: [],
        comment: '',
        content: '',
        constant: false,
        selective: true,
        selectiveLogic: 0,
        addMemo: false,
        order: 100,
        position: 0,
        disable: false,
        depth: 4,
        role: 0,
        ...moreDefaults(),
        ...entry.more,
        ...sillyTavernFields(entry, EDITED),
        ...(shown === null ? {} : { displayIndex: shown }),
    };
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/**
 * SillyTavern's record with the changes made to a book put into it.
 *
 * `base` is the book as it was read and `book` is the same book with the
 * changes; `data` is SillyTavern's record as it stands now, which may
 * have changed since (its own editor is open beside us). Only what
 * differs between `base` and `book` is written: a field that was changed,
 * an entry that was added or taken out, the note. Everything else in
 * `data` stays exactly as it is, including every setting and every entry
 * the screens never showed.
 *
 * @returns {{ data: object, changed: boolean, renumbered: Map<number, number> }}  a new record (`data` itself is left alone);
 *   `renumbered` leads from the number a new entry was given here to the one it got, when SillyTavern had taken that number meanwhile
 */
export function putIntoSillyTavern(data, base, book) {
    const next = isSillyTavernBook(data) ? clone(data) : { entries: {} };
    if (Array.isArray(next.entries)) next.entries = Object.fromEntries(entriesOfFile(next).map(({ uid, st }) => [uid, { ...st, uid }]));    // SillyTavern itself keeps them by number
    const before = JSON.stringify(next);
    const there = new Map(entriesOfFile(next).map(e => [e.uid, e]));
    const was = new Map((base ? base.entries : []).map(e => [e.uid, e]));
    const now = new Map(book.entries.map(e => [e.uid, e]));
    const original = isObj(next.originalData) && Array.isArray(next.originalData.entries) ? next.originalData.entries : null;
    const setOriginal = (uid, fields) => {
        const o = original ? original.find(x => isObj(x) && x.uid === uid) : null;
        if (!o) return;
        for (const [name, value] of Object.entries(fields)) {
            if (name === 'disable') { o.enabled = !value; continue; }
            const path = ORIGINAL[name];
            if (!path) continue;
            let at = o;
            for (const step of path.slice(0, -1)) { if (!isObj(at[step])) at[step] = {}; at = at[step]; }
            at[path[path.length - 1]] = value;
        }
    };

    // Entries taken out here.
    for (const uid of was.keys()) {
        if (now.has(uid) || !there.has(uid)) continue;
        delete next.entries[there.get(uid).key];
        there.delete(uid);
        if (original) { const i = original.findIndex(x => isObj(x) && x.uid == uid); if (i >= 0) original.splice(i, 1); }    // eslint-disable-line eqeqeq
    }

    // Entries changed here, and entries added.
    const renumbered = new Map();
    let top = Math.max(-1, ...there.keys());
    let last = Math.max(-1, ...[...there.values()].map(e => (Number.isFinite(e.shown) ? e.shown : -1)));
    const loose = [...there.values()].some(e => !Number.isFinite(e.shown));    // a file whose entries carry no place in the editor's list stand by their numbers: a new entry does too, and so comes last
    for (const entry of book.entries) {
        const old = was.get(entry.uid);
        const at = there.get(entry.uid);
        if (old && at) {
            const fields = EDITED.filter(f => !same(entry[f], old[f]));
            if (!fields.length) continue;
            const put = sillyTavernFields(entry, fields);
            Object.assign(next.entries[at.key], put);
            setOriginal(entry.uid, put);
            continue;
        }
        if (old && !at && EDITED.every(f => same(entry[f], old[f]))) continue;    // taken out in SillyTavern meanwhile, and not changed here: it stays gone
        // New here (or changed here after SillyTavern dropped it): written whole, under its own number unless that has been taken since.
        let uid = entry.uid;
        if (at) { uid = top + 1; renumbered.set(entry.uid, uid); }
        top = Math.max(top, uid);
        last += 1;
        next.entries[uid] = newSillyTavernEntry(entry, uid, loose ? null : last);
        there.set(uid, { uid, key: String(uid), st: next.entries[uid], shown: loose ? Infinity : last });
    }

    if (!base || base.about !== book.about || base.canonOf !== book.canonOf) setMarks(next, { canonOf: book.canonOf, about: book.about });
    return { data: next, changed: JSON.stringify(next) !== before, renumbered };
}

/** A new SillyTavern record for a book of ours that SillyTavern does not have yet. */
export function sillyTavernFromBook(book) {
    return putIntoSillyTavern({ entries: {} }, null, book).data;
}

/**
 * Whether two SillyTavern records say the same: the same entries by
 * number, each with the same words and settings, and the same marks of
 * ours. How a file happens to be laid out does not count.
 */
export function sameBookData(a, b) {
    if (!isSillyTavernBook(a) || !isSillyTavernBook(b)) return false;
    const sorted = (v) => (Array.isArray(v) ? v.map(sorted) : isObj(v) ? Object.fromEntries(Object.keys(v).sort().map(k => [k, sorted(v[k])])) : v);
    const told = (data) => JSON.stringify({
        marks: marksOf(data),
        entries: entriesOfFile(data).map(({ uid, st }) => sorted({ ...st, uid })).sort((x, y) => x.uid - y.uid),
    });
    return told(a) === told(b);
}

/**
 * Whether two SillyTavern records say the same as far as the Lorebooks
 * tab shows a book: the same entries with the same words and the
 * settings shown there, whatever their numbers and whatever else
 * SillyTavern keeps in the file. For a book that comes from before
 * Dooms World Engine carried SillyTavern's whole record.
 */
export function sameShown(a, b) {
    const told = (data) => {
        const book = isSillyTavernBook(data) ? bookFromSillyTavern('book', data) : null;
        return book ? JSON.stringify(book.entries.map(e => JSON.stringify(entryFields(e))).sort()) : null;
    };
    const x = told(a);
    return x !== null && x === told(b);
}

// ─── Out: a chapter's books, for one reply ─────────────────────────────────

/** A book's entries as SillyTavern gathers a book of its own: each as its file holds it, under the book's name. */
export function entriesForSillyTavern(name, data) {
    return entriesOfFile(data).sort((a, b) => a.uid - b.uid).map(({ uid, st }) => {
        const { uid: own, ...rest } = st;
        return { uid, world: name, ...clone(rest) };
    });
}

/**
 * Adds the books' entries to what SillyTavern has gathered for a reply
 * (`lists`: its global, character, chat and persona lore, each a list it
 * lets extensions change before it scans). Nothing is switched on or off
 * in SillyTavern's own list.
 *
 * A book that is also switched on in SillyTavern itself is already in
 * what it gathered, and is left to it, so nothing is told twice.
 *
 * @param {object} lists
 * @param {{ name: string, data: object }[]} books
 * @returns {{ added: number, used: string[], skipped: string[] }}  book names
 */
export function handOver(lists, books) {
    const result = { added: 0, used: [], skipped: [] };
    if (!isObj(lists) || !Array.isArray(lists.chatLore)) return result;
    const onThere = new Set();
    for (const list of Object.values(lists)) {
        for (const e of Array.isArray(list) ? list : []) if (e && typeof e.world === 'string') onThere.add(e.world);
    }
    for (const book of books) {
        if (onThere.has(book.name)) { result.skipped.push(book.name); continue; }
        onThere.add(book.name);
        const entries = entriesForSillyTavern(book.name, book.data);
        for (const e of entries) lists.chatLore.push(e);
        result.used.push(book.name);
        result.added += entries.length;
    }
    return result;
}
