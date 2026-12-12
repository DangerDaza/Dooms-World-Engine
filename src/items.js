/**
 * Items: what the player characters of a campaign carry. Pure.
 *
 * Each player character has a pack, and the party shares one stash. A pack
 * is found by its character's id; the stash by the word 'stash'. Both are
 * "holders": a row of boxes (slots), one kind of item to a box, any number
 * of that kind in it. An item in a box is a stack:
 *
 *     { id: 'it_…', name, count, note, icon }
 *
 * `icon` is the id of a drawing in src/itemSymbols.js, or '' to have one
 * picked from the name.
 *
 * A campaign's items are one record, kept in a file of its own
 * (src/itemStore.js), so neither the campaign nor a character names the
 * other:
 *
 *     { v, id: campaignId, packs: { [characterId]: [stack] }, stash: [stack], applied, settled, log, updatedAt }
 *
 * The narrator changes items by saying what changed in a reply
 * (src/itemMarks.js). The chat is the one record of what was said, so
 * nothing is stored on a message. `applied` is the list of changes that
 * replies made and that are in the items now; `reconcile` holds it against
 * the chat as it stands. A change whose reply is still there with the same
 * words is left alone. One whose reply was swiped, edited or deleted is
 * taken back, and one in the chat that isn't on the list is made. So every
 * way a chat can change is the same one step here.
 *
 * Taking a change back gives up only that change's share: if a reply added
 * two torches and the player has since used one by hand, undoing the reply
 * takes the other one, not more.
 */

import { newId } from './model.js';

export const ITEMS_VERSION = 1;
/** The holder key of the party's stash. A pack's key is its character's id. */
export const STASH = 'stash';
export const MAX_ITEM_NAME = 60;
export const MAX_ITEM_NOTE = 160;
export const MAX_COUNT = 99999;
/** The most stacks a holder's file may keep, whatever the number of boxes is set to. */
export const MAX_STACKS = 64;
export const PACK_SIZES = Object.freeze([8, 12, 16, 20, 24, 32]);
export const STASH_SIZES = Object.freeze([4, 8, 12, 16, 24]);
export const MAX_LOG = 40;
/** Past this many changes on the list for one chapter, the oldest are settled: kept for good, never taken back. */
export const MAX_APPLIED = 500;
const SETTLE = 100;

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const text = (v, max) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const time = (v) => (Number.isFinite(v) && v > 0 ? v : 0);
const whole = (v, min, max) => (Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : min);
const ITEM_ID = /^it_[a-z0-9]{4,32}$/;
const CHAR_ID = /^char_[a-z0-9]{4,32}$/;
const CHAPTER_ID = /^ch_[a-z0-9]{4,32}$/;
const CAMPAIGN_ID = /^c_[a-z0-9]{4,32}$/;
const SYMBOL = /^[a-z0-9-]{1,40}$/;
const isHolder = (v) => v === STASH || CHAR_ID.test(v || '');

// ─── Settings ──────────────────────────────────────────────────────────────

/**
 * The settings, made safe:
 * `on` (the whole thing), `narrator` (the narrator may record changes),
 * `notices` (say when something changes), and the number of boxes.
 */
export function normalizeItemPrefs(raw) {
    const r = isObj(raw) ? raw : {};
    return {
        on: r.on !== false,
        narrator: r.narrator !== false,
        notices: r.notices !== false,
        packSlots: PACK_SIZES.includes(r.packSlots) ? r.packSlots : 16,
        stashSlots: STASH_SIZES.includes(r.stashSlots) ? r.stashSlots : 8,
    };
}

/** How many boxes a holder has. */
export const slotsOf = (prefs, holder) => (holder === STASH ? prefs.stashSlots : prefs.packSlots);

// ─── Names ─────────────────────────────────────────────────────────────────

/** An item's name as it is compared: "Iron  Key" and "iron key" are one kind. */
export const nameKey = (name) => String(name ?? '').replace(/\s+/g, ' ').trim().toLowerCase();

const SMALL_WORDS = new Set(['a', 'an', 'the', 'of', 'some']);

/** A word with its plural ending off: "cigarettes" and "cigarette", "torches" and "torch", "berries" and "berry". */
function singular(word) {
    if (word.length > 4 && word.endsWith('ies')) return `${word.slice(0, -3)}y`;
    if (word.length > 4 && /(?:[sxz]|ch|sh)es$/.test(word)) return word.slice(0, -2);
    if (word.length > 3 && word.endsWith('s') && !word.endsWith('ss')) return word.slice(0, -1);
    return word;
}

/** The words of a name that tell it apart, each in the singular. */
const wordsOf = (name) => nameKey(name).split(/[^\p{L}\p{N}]+/u).filter(w => w && !SMALL_WORDS.has(w)).map(singular);

const sameWords = (a, b) => a.length === b.length && a.every((w, i) => w === b[i]);
const within = (small, big) => small.length > 0 && small.every(w => big.includes(w));

/** The stack an added item joins: the same name, or the same words in the singular or plural. */
function stackToJoin(stacks, name) {
    const key = nameKey(name);
    const exact = stacks.find(s => nameKey(s.name) === key);
    if (exact) return exact;
    const words = wordsOf(name);
    return (words.length && stacks.find(s => sameWords(wordsOf(s.name), words))) || null;
}

/**
 * The stack a loosely written name means, for taking away: the same name;
 * else the same words, singular or plural; else a name whose words are all
 * in the other's ("silver" for "silver coins", "pack of cigarettes" for
 * "cigarettes"); else one short word that starts a word of the stack's
 * ("cig"). `{ stack }` when it can only be one, `{ many: [names] }` when it
 * could be several (a wrong removal is worse than none), null for none.
 */
export function matchStack(stacks, name) {
    const key = nameKey(name);
    const exact = stacks.find(s => nameKey(s.name) === key);
    if (exact) return { stack: exact };
    const words = wordsOf(name);
    if (!words.length) return null;
    const one = (found) => (found.length === 1 ? { stack: found[0] } : found.length ? { many: found.map(s => s.name) } : null);
    const same = stacks.filter(s => sameWords(wordsOf(s.name), words));
    if (same.length) return one(same);
    const part = stacks.filter(s => { const theirs = wordsOf(s.name); return within(words, theirs) || within(theirs, words); });
    if (part.length) return one(part);
    if (words.length === 1 && words[0].length >= 3) return one(stacks.filter(s => wordsOf(s.name).some(w => w.startsWith(words[0]))));
    return null;
}

// ─── The record ────────────────────────────────────────────────────────────

function normalizeStack(raw) {
    if (!isObj(raw)) return null;
    const name = text(raw.name, MAX_ITEM_NAME);
    const count = whole(raw.count, 0, MAX_COUNT);
    if (!name || count < 1) return null;
    return { id: ITEM_ID.test(raw.id || '') ? raw.id : '', name, count, note: text(raw.note, MAX_ITEM_NOTE), icon: SYMBOL.test(raw.icon || '') ? raw.icon : '' };
}

/** A holder's stacks, made safe: one stack to a kind (doubles are joined), every stack with an id of its own. */
function normalizeStacks(raw, random) {
    const out = [];
    const ids = new Set();
    for (const item of Array.isArray(raw) ? raw : []) {
        const s = normalizeStack(item);
        if (!s) continue;
        const twin = out.find(o => nameKey(o.name) === nameKey(s.name));
        if (twin) { twin.count = Math.min(MAX_COUNT, twin.count + s.count); if (!twin.note) twin.note = s.note; continue; }
        if (!s.id || ids.has(s.id)) s.id = newId('it', random);
        ids.add(s.id);
        out.push(s);
        if (out.length >= MAX_STACKS) break;
    }
    return out;
}

function normalizeDone(raw) {
    if (!isObj(raw) || !isHolder(raw.holder) || !Number.isInteger(raw.delta) || raw.delta === 0) return null;
    const name = text(raw.name, MAX_ITEM_NAME);
    if (!name) return null;
    return {
        holder: raw.holder, item: ITEM_ID.test(raw.item || '') ? raw.item : '', name, delta: whole(raw.delta, -MAX_COUNT, MAX_COUNT),
        note: text(raw.note, MAX_ITEM_NOTE), icon: SYMBOL.test(raw.icon || '') ? raw.icon : '', at: whole(raw.at, 0, MAX_STACKS),
    };
}

function normalizeApplied(raw) {
    const out = [];
    for (const a of Array.isArray(raw) ? raw : []) {
        if (!isObj(a) || !CHAPTER_ID.test(a.chapter || '') || !Number.isInteger(a.at) || a.at < 0 || typeof a.sig !== 'string' || !a.sig) continue;
        out.push({ chapter: a.chapter, at: a.at, sig: a.sig.slice(0, 4000), done: (Array.isArray(a.done) ? a.done : []).map(normalizeDone).filter(Boolean), when: time(a.when) });
    }
    return out;
}

const LOG_KINDS = ['done', 'back', 'refused'];
const REFUSALS = ['full', 'missing', 'unclear', 'who'];

function normalizeLog(raw) {
    const out = [];
    for (const l of Array.isArray(raw) ? raw : []) {
        if (!isObj(l) || !LOG_KINDS.includes(l.kind)) continue;
        const name = text(l.name, MAX_ITEM_NAME);
        if (!name) continue;
        out.push({
            kind: l.kind, when: time(l.when), holder: isHolder(l.holder) ? l.holder : '', name, delta: whole(l.delta, -MAX_COUNT, MAX_COUNT),
            why: REFUSALS.includes(l.why) ? l.why : '', who: text(l.who, 60), many: (Array.isArray(l.many) ? l.many : []).map(n => text(n, MAX_ITEM_NAME)).filter(Boolean).slice(0, 6),
        });
    }
    return out.slice(-MAX_LOG);
}

export function emptyItems(campaignId) {
    return { v: ITEMS_VERSION, id: campaignId, packs: {}, stash: [], applied: [], settled: {}, log: [], updatedAt: 0 };
}

/** A campaign's items as read from its file, made safe. Null when it isn't that campaign's record. */
export function normalizeItems(raw, campaignId, random = Math.random) {
    if (!isObj(raw) || !CAMPAIGN_ID.test(campaignId || '') || (raw.id && raw.id !== campaignId)) return null;
    const packs = {};
    for (const [id, stacks] of Object.entries(isObj(raw.packs) ? raw.packs : {})) {
        if (!CHAR_ID.test(id)) continue;
        const clean = normalizeStacks(stacks, random);
        if (clean.length) packs[id] = clean;
    }
    const settled = {};
    for (const [id, n] of Object.entries(isObj(raw.settled) ? raw.settled : {})) if (CHAPTER_ID.test(id) && Number.isInteger(n) && n > 0) settled[id] = n;
    return {
        v: ITEMS_VERSION, id: campaignId, packs, stash: normalizeStacks(raw.stash, random),
        applied: normalizeApplied(raw.applied), settled, log: normalizeLog(raw.log), updatedAt: time(raw.updatedAt),
    };
}

/** A holder's stacks, in the order of its boxes. */
export const stacksOf = (state, holder) => (holder === STASH ? state.stash : state.packs[holder]) || [];

function withStacks(state, holder, stacks) {
    if (holder === STASH) return { ...state, stash: stacks };
    const packs = { ...state.packs };
    if (stacks.length) packs[holder] = stacks; else delete packs[holder];
    return { ...state, packs };
}

/** How many things a holder has in all, every stack counted. */
export const totalOf = (state, holder) => stacksOf(state, holder).reduce((n, s) => n + s.count, 0);

// ─── One change, and taking it back ────────────────────────────────────────

/**
 * Makes one change the narrator asked for.
 * @param {object} state
 * @param {{ holder: string, sign: 1 | -1, count: number, name: string, note?: string }} change
 * @param {number} slots  how many boxes the holder has
 * @returns {{ state: object, done?: object, refused?: 'full' | 'missing' | 'unclear', many?: string[] }}
 *   `done` is what to keep so the change can be taken back: { holder, item, name, delta, note, icon, at }.
 */
export function applyChange(state, { holder, sign, count, name, note = '' }, slots, random = Math.random) {
    const stacks = stacksOf(state, holder);
    const n = whole(count, 1, MAX_COUNT);
    if (sign > 0) {
        const join = stackToJoin(stacks, name);
        if (join) {
            const next = Math.min(MAX_COUNT, join.count + n);
            const cleanNote = join.note || text(note, MAX_ITEM_NOTE);
            const at = stacks.indexOf(join);
            return {
                state: withStacks(state, holder, stacks.map(s => (s === join ? { ...s, count: next, note: cleanNote } : s))),
                done: { holder, item: join.id, name: join.name, delta: next - join.count, note: cleanNote, icon: join.icon, at },
            };
        }
        const clean = text(name, MAX_ITEM_NAME);
        if (!clean) return { state, refused: 'missing' };
        if (stacks.length >= Math.min(slots, MAX_STACKS)) return { state, refused: 'full' };
        const made = { id: newId('it', random), name: clean, count: n, note: text(note, MAX_ITEM_NOTE), icon: '' };
        return { state: withStacks(state, holder, [...stacks, made]), done: { holder, item: made.id, name: made.name, delta: n, note: made.note, icon: '', at: stacks.length } };
    }
    const found = matchStack(stacks, name);
    if (!found) return { state, refused: 'missing' };
    if (found.many) return { state, refused: 'unclear', many: found.many };
    const { stack } = found;
    const taken = Math.min(stack.count, n);
    const at = stacks.indexOf(stack);
    const left = stack.count - taken;
    return {
        state: withStacks(state, holder, left ? stacks.map(s => (s === stack ? { ...s, count: left } : s)) : stacks.filter(s => s !== stack)),
        done: { holder, item: stack.id, name: stack.name, delta: -taken, note: stack.note, icon: stack.icon, at },
    };
}

/**
 * Takes a change back, as far as it still stands: an added item gives up
 * what was added (and goes when nothing is left), a taken one gets its
 * count back, in its old box when the stack was gone.
 */
export function revertChange(state, done) {
    const stacks = stacksOf(state, done.holder);
    const stack = stacks.find(s => s.id === done.item) || stacks.find(s => nameKey(s.name) === nameKey(done.name));
    if (done.delta > 0) {
        if (!stack) return state;
        const left = stack.count - done.delta;
        return withStacks(state, done.holder, left > 0 ? stacks.map(s => (s === stack ? { ...s, count: left } : s)) : stacks.filter(s => s !== stack));
    }
    const back = -done.delta;
    if (stack) return withStacks(state, done.holder, stacks.map(s => (s === stack ? { ...s, count: Math.min(MAX_COUNT, s.count + back) } : s)));
    const again = { id: stacks.some(s => s.id === done.item) || !done.item ? newId('it') : done.item, name: done.name, count: back, note: done.note, icon: done.icon };
    const at = Math.min(done.at, stacks.length);
    return withStacks(state, done.holder, [...stacks.slice(0, at), again, ...stacks.slice(at)]);
}

// ─── The chat and the list of changes ──────────────────────────────────────

const addLog = (state, lines) => (lines.length ? { ...state, log: [...state.log, ...lines].slice(-MAX_LOG) } : state);

/**
 * Brings the items in line with a chapter's chat as it stands.
 *
 * @param {object} state
 * @param {string} chapterId
 * @param {{ at: number, sig: string, changes: { who: string, sign: 1 | -1, count: number, name: string, note: string }[] }[]} said
 *        every reply of the chat that says items changed, in order: where it is in the chat, a signature of
 *        what it says, and the changes (src/itemMarks.js changesOf)
 * @param {object} opt
 * @param {(who: string) => string | null} opt.holderOf  the holder a change names, or null when it names nobody playing
 * @param {(holder: string) => number} opt.slotsOf       how many boxes a holder has
 * @param {number} [opt.now]
 * @param {number} [opt.hold]  the place of a reply that is still being written: what the list says of it is
 *        left as it is, and nothing it says so far is made, until it is whole
 * @returns {{ state: object, changed: boolean, events: object[] }}
 *   events, in the order they happened: { kind: 'back' | 'done' | 'refused', holder, name, delta, why, who, many }.
 */
export function reconcile(state, chapterId, said, { holderOf, slotsOf: slots, now = Date.now(), random = Math.random, hold = -1 }) {
    const floor = state.settled[chapterId] || 0;
    const here = said.filter(o => o.at >= floor && o.at !== hold);
    const held = state.applied.filter(a => a.chapter === chapterId && a.at === hold);
    const mine = state.applied.filter(a => a.chapter === chapterId && a.at !== hold);
    const others = state.applied.filter(a => a.chapter !== chapterId);

    // Which reply each change on the list belongs to now: the same place and words first, then the same words nearest by.
    const free = new Set(here.map((_, k) => k));
    const reply = new Map();
    for (const a of mine) {
        const k = here.findIndex((o, i) => free.has(i) && o.at === a.at && o.sig === a.sig);
        if (k >= 0) { free.delete(k); reply.set(a, k); }
    }
    for (const a of mine) {
        if (reply.has(a)) continue;
        let best = -1;
        for (const k of free) if (here[k].sig === a.sig && (best < 0 || Math.abs(here[k].at - a.at) < Math.abs(here[best].at - a.at))) best = k;
        if (best >= 0) { free.delete(best); reply.set(a, best); }
    }

    let next = state;
    const events = [];
    const lines = [];
    let moved = false;

    // Changes whose reply is gone (swiped, edited or deleted): taken back, newest first.
    for (const a of mine.filter(e => !reply.has(e)).reverse()) {
        for (const done of a.done.slice().reverse()) {
            next = revertChange(next, done);
            const e = { kind: 'back', holder: done.holder, name: done.name, delta: done.delta, why: '', who: '', many: [] };
            events.push(e);
            lines.push({ ...e, when: now });
        }
    }

    const kept = [...held];
    for (const a of mine) {
        if (!reply.has(a)) continue;
        const at = here[reply.get(a)].at;
        if (at !== a.at) moved = true;
        kept.push(at === a.at ? a : { ...a, at });
    }

    // Replies that say something not on the list yet: made, in the order of the chat.
    for (const k of [...free].sort((a, b) => a - b)) {
        const o = here[k];
        const doneAll = [];
        for (const c of o.changes) {
            const holder = holderOf(c.who);
            const base = { holder: holder || '', name: c.name, delta: c.sign > 0 ? c.count : -c.count, who: c.who || '', many: [] };
            if (!holder) { const e = { kind: 'refused', ...base, why: 'who' }; events.push(e); lines.push({ ...e, when: now }); continue; }
            const r = applyChange(next, { holder, sign: c.sign, count: c.count, name: c.name, note: c.note }, slots(holder), random);
            if (r.refused) { const e = { kind: 'refused', ...base, why: r.refused, many: r.many || [] }; events.push(e); lines.push({ ...e, when: now }); continue; }
            next = r.state;
            if (r.done.delta) doneAll.push(r.done);
            const e = { kind: 'done', ...base, name: r.done.name, delta: r.done.delta, why: '' };
            events.push(e);
            lines.push({ ...e, when: now });
        }
        kept.push({ chapter: chapterId, at: o.at, sig: o.sig, done: doneAll, when: now });    // kept even when all of it was refused, so it is asked once and not at every look
    }

    const changed = events.length > 0 || moved;
    if (!changed) return { state, changed: false, events };
    kept.sort((a, b) => a.at - b.at);
    let settled = next.settled;
    let list = kept;
    if (list.length > MAX_APPLIED) {    // a very long chapter: its oldest changes are settled for good
        const cut = list[SETTLE].at;
        list = list.filter(a => a.at >= cut);
        settled = { ...settled, [chapterId]: cut };
    }
    next = addLog({ ...next, applied: [...others, ...list], settled, updatedAt: now }, lines);
    return { state: next, changed: true, events };
}

/** The items with a chapter's part of the list dropped: for a chapter that was deleted. What it changed stays. */
export function forgetChapter(state, chapterId) {
    if (!state.applied.some(a => a.chapter === chapterId) && !(chapterId in state.settled)) return state;
    const settled = { ...state.settled };
    delete settled[chapterId];
    return { ...state, applied: state.applied.filter(a => a.chapter !== chapterId), settled };
}

// ─── Changes made by hand ──────────────────────────────────────────────────

/**
 * Adds an item by hand: to the stack of its kind when the holder has one,
 * else in a box of its own.
 * @returns {{ state: object, item?: object, refused?: 'name' | 'full' }}
 */
export function putItem(state, holder, { name, count = 1, note = '', icon = '' }, slots, now = Date.now(), random = Math.random) {
    const clean = text(name, MAX_ITEM_NAME);
    if (!clean || !isHolder(holder)) return { state, refused: 'name' };
    const stacks = stacksOf(state, holder);
    const n = whole(Number(count), 1, MAX_COUNT);
    const join = stackToJoin(stacks, clean);
    if (join) {
        const item = { ...join, count: Math.min(MAX_COUNT, join.count + n), note: join.note || text(note, MAX_ITEM_NOTE), icon: SYMBOL.test(icon || '') ? icon : join.icon };
        return { state: { ...withStacks(state, holder, stacks.map(s => (s === join ? item : s))), updatedAt: now }, item };
    }
    if (stacks.length >= Math.min(slots, MAX_STACKS)) return { state, refused: 'full' };
    const item = { id: newId('it', random), name: clean, count: n, note: text(note, MAX_ITEM_NOTE), icon: SYMBOL.test(icon || '') ? icon : '' };
    return { state: { ...withStacks(state, holder, [...stacks, item]), updatedAt: now }, item };
}

/**
 * Changes a stack by hand: whichever of { name, count, note, icon } the
 * patch holds. A count of 0 removes it. Renamed to a kind the holder
 * already has, it joins that stack. The same record back when the stack
 * isn't there or the new name is empty.
 */
export function setItem(state, holder, itemId, patch, now = Date.now()) {
    const stacks = stacksOf(state, holder);
    const old = stacks.find(s => s.id === itemId);
    if (!old || !isObj(patch)) return state;
    const next = { ...old };
    if ('name' in patch) { const n = text(patch.name, MAX_ITEM_NAME); if (!n) return state; next.name = n; }
    if ('count' in patch) next.count = whole(Number(patch.count), 0, MAX_COUNT);
    if ('note' in patch) next.note = text(patch.note, MAX_ITEM_NOTE);
    if ('icon' in patch) next.icon = SYMBOL.test(patch.icon || '') ? patch.icon : '';
    if (next.count < 1) return { ...withStacks(state, holder, stacks.filter(s => s !== old)), updatedAt: now };
    const twin = stacks.find(s => s !== old && nameKey(s.name) === nameKey(next.name));
    if (twin) {
        const joined = { ...twin, count: Math.min(MAX_COUNT, twin.count + next.count), note: twin.note || next.note };
        return { ...withStacks(state, holder, stacks.filter(s => s !== old).map(s => (s === twin ? joined : s))), updatedAt: now };
    }
    return { ...withStacks(state, holder, stacks.map(s => (s === old ? next : s))), updatedAt: now };
}

/** Removes a stack by hand. */
export const removeItem = (state, holder, itemId, now = Date.now()) => setItem(state, holder, itemId, { count: 0 }, now);

/**
 * Moves some or all of a stack to another holder, joining the stack of its
 * kind there when there is one.
 * @returns {{ state: object, moved?: number, refused?: 'full' | 'missing' }}
 */
export function moveItem(state, from, itemId, to, count, slots, now = Date.now(), random = Math.random) {
    const stack = stacksOf(state, from).find(s => s.id === itemId);
    if (!stack || !isHolder(to) || to === from) return { state, refused: 'missing' };
    const n = whole(Number(count), 1, stack.count);
    const there = stacksOf(state, to);
    const join = stackToJoin(there, stack.name);
    if (!join && there.length >= Math.min(slots, MAX_STACKS)) return { state, refused: 'full' };
    const arrived = join
        ? there.map(s => (s === join ? { ...s, count: Math.min(MAX_COUNT, s.count + n), note: s.note || stack.note } : s))
        : [...there, { id: newId('it', random), name: stack.name, count: n, note: stack.note, icon: stack.icon }];
    const left = setItem(state, from, itemId, { count: stack.count - n }, now);
    return { state: { ...withStacks(left, to, arrived), updatedAt: now }, moved: n };
}

// ─── Who a change is for ───────────────────────────────────────────────────

const STASH_WORDS = new Set(['party', 'stash', 'party stash', 'shared', 'shared stash', 'group', 'everyone', 'all', 'common', 'party pouch', 'pouch']);
const SELF_WORDS = new Set(['', 'you', 'player', 'user', 'pack', 'bag', 'backpack', 'inventory', 'me', 'self']);

/**
 * Whose holder a change names, among a chapter's player characters.
 * Answers a function from the words before a change ("Jack", "Jack's
 * pack", "party", or nothing) to a holder key, or null when they name
 * nobody who is being played: what another character carries is the
 * story's business, not a pack's.
 * @param {{ id: string, name: string, aliases?: string[] }[]} players
 */
export function makeHolderFinder(players) {
    const list = (players || []).filter(p => p && p.id);
    const names = new Map();     // every name, alias and first name → the player, or null when two share it
    const add = (k, p) => { if (k) names.set(k, names.has(k) && names.get(k) !== p ? null : p); };
    for (const p of list) {
        for (const n of [p.name, ...(p.aliases || [])]) add(nameKey(n), p);
        add(nameKey(p.name).split(' ')[0], p);
    }
    return (who) => {
        const raw = nameKey(who).replace(/[:,.]+$/, '').replace(/^(?:the|to|for|from)\s+/, '');
        const bare = raw.replace(/['’]s?\b/g, '').replace(/\b(?:pack|bag|backpack|inventory|items)\b/g, '').replace(/\s+/g, ' ').trim();
        if (STASH_WORDS.has(raw) || STASH_WORDS.has(bare)) return STASH;
        if (SELF_WORDS.has(raw) || SELF_WORDS.has(bare)) return list.length === 1 ? list[0].id : null;
        const exact = names.get(bare) || names.get(raw);
        if (exact) return exact.id;
        const named = list.filter(p => new RegExp(`(?<![\\p{L}\\p{N}])${nameKey(p.name).split(' ')[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'u').test(bare));
        if (named.length === 1) return named[0].id;
        if (named.length > 1) return STASH;    // "Jack and Eli": what they hold together
        return null;
    };
}

// ─── In words ──────────────────────────────────────────────────────────────

const MINUS_SIGN = '−';
const joinOr = (names) => (names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} or ${names[names.length - 1]}`);

/**
 * One line of the list of recent changes, or of a notice, in plain words.
 * @param {{ kind: string, holder: string, name: string, delta: number, why: string, who: string, many: string[] }} e
 * @param {(holder: string) => string} nameOf  a holder's name: "Jack", or '' for one nobody here knows
 */
export function changeText(e, nameOf = () => '') {
    const stash = e.holder === STASH;
    const name = (e.holder && nameOf(e.holder)) || e.who || '';
    const n = Math.abs(e.delta) || 1;
    if (e.kind === 'done') return `${stash ? 'Party stash' : name || 'Pack'}: ${e.delta > 0 ? '+' : MINUS_SIGN}${n} ${e.name}`;
    if (e.kind === 'back') {
        const whose = stash ? 'the party stash' : name || 'a pack';
        return e.delta > 0
            ? `Taken back from ${whose}: ${n} ${e.name}. The reply that added it changed.`
            : `Put back in ${whose}: ${n} ${e.name}. The reply that took it changed.`;
    }
    const holderIs = stash ? 'The party stash is' : name ? `${name}'s pack is` : 'The pack is';
    const holderHas = stash ? 'The party stash has' : name ? `${name} has` : 'The pack has';
    switch (e.why) {
        case 'full': return `${holderIs} full, so ${e.name} was not added.`;
        case 'missing': return `${holderHas} no ${e.name} to take away.`;
        case 'unclear': return `"${e.name}" could be ${joinOr(e.many)}, so nothing was taken${stash ? ' from the party stash' : name ? ` from ${name}` : ''}.`;
        default: return e.who
            ? `${e.who} is not a player character in this chapter, so ${e.name} was not ${e.delta > 0 ? 'added' : 'taken away'}.`
            : `The reply did not say whose ${e.name} it was, so nothing changed.`;
    }
}
