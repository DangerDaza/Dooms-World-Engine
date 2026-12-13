/**
 * What the latest memory passes pulled out of a chapter, kept so the
 * person can look it over and put right or take out anything that is
 * wrong before it is told to the AI again. Pure.
 *
 * The list is kept with the chapter's chat, in the same mark that says
 * how far its passes have read (src/memoryPass.js normalizeMark). Each
 * item says what was filed and where, so changing it changes the real
 * thing: a line of the story's history or one of its canon entries
 * (src/canonBook.js), or a fact or a relationship in a character's memory
 * (src/memory.js).
 *
 *   history   { book, entry, text }                         a line of the chapter's history
 *   canon     { book, entry, name, text, before }           a canon entry, written or written again
 *   fact      { char, scope, fact, who, text }              a lasting fact about a character
 *   standing  { char, scope, to, who, whom, text, before, beforeBy }   how `who` stands with `whom` now
 *   between   { char, scope, to, fact, who, whom, text }    something that happened between the two
 *
 * `state` is '' as filed, 'changed' once reworded and 'removed' once taken out.
 */

import { newId, isBookName } from './model.js';

/** How many passes a chapter keeps to look over. */
export const KEPT_PASSES = 8;
export const ITEM_KINDS = Object.freeze(['history', 'canon', 'fact', 'standing', 'between']);
const STATES = ['', 'changed', 'removed'];

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const time = (v) => (Number.isFinite(v) && v > 0 ? v : 0);
const count = (v) => (Number.isInteger(v) && v >= 0 ? v : 0);
const line = (v, max) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const id = (v, prefix) => (typeof v === 'string' && new RegExp(`^${prefix}_[a-z0-9]{4,32}$`).test(v) ? v : '');
const scope = (v) => (v === '' ? '' : id(v, 'c'));

export function normalizeItem(raw) {
    if (!isObj(raw) || !id(raw.id, 'mi') || !ITEM_KINDS.includes(raw.kind)) return null;
    const text = line(raw.text, 1200);
    if (!text) return null;
    const base = { id: raw.id, kind: raw.kind, text, state: STATES.includes(raw.state) ? raw.state : '' };
    if (raw.kind === 'history' || raw.kind === 'canon') {
        const item = { ...base, book: isBookName(raw.book) ? raw.book : '', entry: id(raw.entry, 'le') };    // the book by its name in SillyTavern (an id, in a list from before the books were SillyTavern's own)
        if (!item.book || !item.entry) return null;
        return raw.kind === 'canon' ? { ...item, name: line(raw.name, 160), before: typeof raw.before === 'string' ? raw.before.slice(0, 4000) : '' } : item;
    }
    const item = { ...base, char: id(raw.char, 'char'), scope: scope(raw.scope), who: line(raw.who, 80) };
    if (!item.char) return null;
    if (raw.kind === 'fact') return id(raw.fact, 'mf') ? { ...item, fact: raw.fact } : null;
    const pair = { ...item, to: id(raw.to, 'char'), whom: line(raw.whom, 80) };
    if (!pair.to) return null;
    if (raw.kind === 'between') return id(raw.fact, 'mf') ? { ...pair, fact: raw.fact } : null;
    return { ...pair, before: line(raw.before, 400), beforeBy: raw.beforeBy === 'you' ? 'you' : 'pass' };
}

/** One pass: { id, at, from, to, byHand, items }. `from` and `to` are the messages it read, counted from 1. */
export function normalizePass(raw) {
    if (!isObj(raw) || !id(raw.id, 'mp')) return null;
    const seen = new Set();
    const items = [];
    for (const i of Array.isArray(raw.items) ? raw.items : []) {
        const n = normalizeItem(i);
        if (!n || seen.has(n.id)) continue;
        seen.add(n.id);
        items.push(n);
    }
    return { id: raw.id, at: time(raw.at), from: count(raw.from), to: count(raw.to), byHand: raw.byHand === true, items };
}

/** The passes a chat keeps, oldest first, made safe. */
export function normalizePasses(raw) {
    const seen = new Set();
    const out = [];
    for (const p of Array.isArray(raw) ? raw : []) {
        const n = normalizePass(p);
        if (!n || seen.has(n.id)) continue;
        seen.add(n.id);
        out.push(n);
    }
    return out.slice(-KEPT_PASSES);
}

/** A pass's record from what it filed. `items` come without ids. */
export function makePass({ from, to, byHand = false, items = [] }, now = Date.now(), random = Math.random) {
    return normalizePass({ id: newId('mp', random), at: now, from, to, byHand, items: items.map(i => ({ ...i, id: newId('mi', random) })) });
}

/** The passes with one more at the end; the oldest are let go. */
export const withPass = (passes, pass) => normalizePasses([...normalizePasses(passes), pass]);

/** Where an item is: { pass, item }, or null. */
export function findItem(passes, itemId) {
    for (const pass of passes) {
        const item = pass.items.find(i => i.id === itemId);
        if (item) return { pass, item };
    }
    return null;
}

/** The passes with one item's fields changed (only `text` and `state`). */
export function withItem(passes, itemId, patch) {
    return passes.map(p => (p.items.some(i => i.id === itemId)
        ? { ...p, items: p.items.map(i => (i.id === itemId ? normalizeItem({ ...i, ...('text' in patch ? { text: patch.text } : {}), ...('state' in patch ? { state: patch.state } : {}) }) || i : i)) }
        : p));
}

/** How many of each kind a pass filed: { history, canon, facts, relationships, all }. */
export function countsOf(items) {
    const n = (kind) => items.filter(i => i.kind === kind).length;
    const counts = { history: n('history'), canon: n('canon'), facts: n('fact'), relationships: n('standing') + n('between') };
    return { ...counts, all: items.length };
}
