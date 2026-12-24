/**
 * What a reply says about items. Pure.
 *
 * The narrator records a change by ending a reply with an items tag
 * (src/itemPrompt.js tells it how):
 *
 *     <items>Jack +1 iron key (opens the cellar); Jack -2 arrows; party +30 silver coins</items>
 *
 * One entry is: who (a player character, or "party" for the stash; nobody
 * named means the one player there is), a sign, how many (1 when left
 * out), the item, and a short note in brackets when it has one. Entries
 * are told apart by a semicolon, a line break, or a comma followed by a
 * new sign.
 *
 * This file reads the tag and draws the small row that stands in its place
 * in Doom Scroll. It never changes anything: src/items.js does that, from
 * what `changesOf` answers.
 */

import { noteTagsIn } from './noteTags.js';
import { esc } from './html.js';
import { itemSymbolSvg, PACK_SYMBOL } from './itemSymbols.js';
import { MAX_ITEM_NAME, MAX_ITEM_NOTE, MAX_COUNT } from './items.js';

export const ITEMS_TAG = 'items';
/** The most entries read from one reply. */
export const MAX_CHANGES = 12;
const MAX_WHO = 60;

const SIGNS = '+\\-\\u2212\\u2013';
const MINUS = /[-−–]/;
/** A sign that starts an entry's change: at the start or after a space or colon, with a number or a word after it. */
const SIGNED = new RegExp(`^(.*?)(?:^|(?<=[\\s:]))([${SIGNS}])\\s*(?=[\\p{L}\\p{N}"'\\u201c\\u2018(])(.+)$`, 'su');
const NEXT_ENTRY = new RegExp(`[;|\\n]+|,(?=\\s*(?:[\\p{L}\\p{N}'\\u2019 .-]{1,40}?[\\s:])?[${SIGNS}]\\s*\\d)`, 'u');
const BULLET = /^(?:[*•]|\d{1,2}[.)])\s+/;
const NOTHING = /^(?:none|nothing|no (?:change|changes|items?)|n\/?a|unchanged|same|no|[-–—.\s]*)$/i;

const NUMBER_WORDS = { a: 1, an: 1, the: 1, one: 1, some: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };
const COUNTED = new RegExp(`^(?:(\\d{1,6})\\s*[x\\u00d7]?\\s+|(\\d{1,6})[x\\u00d7]\\s*|[x\\u00d7]\\s*(\\d{1,6})\\s+|(${Object.keys(NUMBER_WORDS).join('|')})\\s+)`, 'i');
const TIMES_AFTER = /\s*[x×]\s*(\d{1,6})$/i;

const GAINS = 'gains?|gained|gets?|got|receives?|received|finds?|found|takes?|took|picks? up|picked up|adds?|added|buys?|bought|acquires?|acquired|loots?|looted|steals?|stole|earns?|earned|grabs?|grabbed|obtains?|obtained|pockets?|pocketed|keeps?|kept';
const LOSSES = 'loses?|lost|uses?|used|spends?|spent|drops?|dropped|gives? away|gave away|gives?|gave|removes?|removed|consumes?|consumed|eats?|ate|drinks?|drank|smokes?|smoked|breaks?|broke|sells?|sold|pays?|paid|discards?|discarded|throws?|threw|burns?|burned|fires?|fired|hands? over|handed over';
/** For a narrator that wrote "Jack gains 2 torches" in place of a sign. What follows must start with a number or "a", "the". */
const WORDED = new RegExp(`^(.*?)\\b(?:(${GAINS})|(${LOSSES}))\\b\\s*:?\\s*(?=(?:\\d|(?:${Object.keys(NUMBER_WORDS).join('|')})\\s))(.+)$`, 'isu');

const squeeze = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();

function nameOf(raw) {
    let name = squeeze(raw).replace(/^["'“‘[]+|["'”’\].,:!]+$/g, '').trim();
    if (/^\p{Ll}/u.test(name)) name = name[0].toUpperCase() + name.slice(1);
    return name.slice(0, MAX_ITEM_NAME).trim();
}

/** One entry's change from what follows its sign: "2 arrows (barbed)" → { count: 2, name: 'Arrows', note: 'barbed' }. Null when it names nothing. */
function thingOf(rest) {
    let body = squeeze(rest);
    let note = '';
    const noted = /\s*\(([^()]*)\)\s*[.,]?$/.exec(body);
    if (noted && noted.index > 0) { note = squeeze(noted[1]).slice(0, MAX_ITEM_NOTE); body = body.slice(0, noted.index); }
    let count = 1;
    const counted = COUNTED.exec(body);
    if (counted) {
        const digits = counted[1] || counted[2] || counted[3];
        count = digits ? Number(digits) : NUMBER_WORDS[counted[4].toLowerCase()];
        body = body.slice(counted[0].length);
    } else {
        const after = TIMES_AFTER.exec(body);
        if (after && after.index > 0) { count = Number(after[1]); body = body.slice(0, after.index); }
    }
    body = body.replace(/^(?:of|more)\s+/i, '');
    const name = nameOf(body);
    if (!name || !/[\p{L}\p{N}]/u.test(name)) return null;
    return { count: Math.min(MAX_COUNT, Math.max(1, count)), name, note };
}

const whoOf = (raw) => squeeze(raw).replace(/[:,]+$/, '').replace(/^["'“‘]+|["'”’]+$/g, '').trim();

/**
 * What an items tag holds: { changes, unread }.
 * `changes`: [{ who, sign, count, name, note }], `who` as written ('' for
 * nobody named). `unread`: the entries that could not be understood, as
 * written.
 */
export function readItems(inner) {
    const changes = [];
    const unread = [];
    for (const piece of String(inner ?? '').replace(/<[^<>]*>/g, ' ').split(NEXT_ENTRY)) {
        let entry = squeeze(piece).replace(BULLET, '');
        if (!entry || NOTHING.test(entry.replace(/[.!]+$/, ''))) continue;
        let m = SIGNED.exec(entry);
        // "- Jack +1 key": a dash used as a list mark, with the real sign after it.
        if (m && !m[1] && MINUS.test(m[2])) { const inside = SIGNED.exec(m[3]); if (inside && inside[1]) { entry = m[3]; m = inside; } }
        let who = '';
        let sign = 1;
        let thing = null;
        if (m) {
            who = whoOf(m[1]);
            sign = MINUS.test(m[2]) ? -1 : 1;
            thing = thingOf(m[3]);
        } else {
            const w = WORDED.exec(entry);
            if (w) { who = whoOf(w[1]); sign = w[2] ? 1 : -1; thing = thingOf(w[4]); }
        }
        if (!thing || who.length > MAX_WHO) { unread.push(entry.slice(0, 120)); continue; }
        if (changes.length < MAX_CHANGES) changes.push({ who, sign, ...thing });
    }
    return { changes, unread };
}

/** A short number for a long text, so a long reply's mark stays short. */
function hash(text) {
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0).toString(36);
}

/** What a reply's changes are known by: the same changes read the same, however the tag was spaced or the rest of the reply edited. */
export function signatureOf(changes) {
    const plain = changes.map(c => `${c.who.toLowerCase()} ${c.sign > 0 ? '+' : '-'}${c.count} ${c.name.toLowerCase()}${c.note ? ` (${c.note.toLowerCase()})` : ''}`).join('; ');
    return plain.length > 240 ? `${plain.slice(0, 200)} #${hash(plain)}` : plain;
}

/**
 * What a message says changed: { sig, changes, unread }, or null when it
 * carries no items tag, or only one that says nothing.
 */
export function changesOf(text) {
    const src = String(text ?? '');
    if (!/<items\b/i.test(src)) return null;
    const changes = [];
    const unread = [];
    for (const tag of noteTagsIn(src, ITEMS_TAG)) {
        const read = readItems(tag.inner);
        changes.push(...read.changes);
        unread.push(...read.unread);
    }
    if (!changes.length && !unread.length) return null;
    const kept = changes.slice(0, MAX_CHANGES);
    return { sig: kept.length ? signatureOf(kept) : '', changes: kept, unread };
}

/**
 * Every reply of a chat that says items changed, for `reconcile`
 * (src/items.js): [{ at, sig, changes }]. What the player wrote is not
 * read, nor a version of a reply that is still to be written.
 * @param {object[]} messages  SillyTavern's messages
 * @param {{ read?: (text: string) => object | null }} [opt]  a reader that remembers (see `makeChangeReader`)
 */
export function saidIn(messages, { read = changesOf } = {}) {
    const out = [];
    const list = Array.isArray(messages) ? messages : [];
    for (let at = 0; at < list.length; at++) {
        const m = list[at];
        if (!m || m.is_user || typeof m.mes !== 'string') continue;
        if (Array.isArray(m.swipes) && Number.isInteger(m.swipe_id) && m.swipe_id >= m.swipes.length) continue;    // a new version was asked for and isn't written yet
        const said = read(m.mes);
        if (said && said.changes.length) out.push({ at, sig: said.sig, changes: said.changes });
    }
    return out;
}

/** `changesOf` that remembers what it read, so a long chat is not read again at every look. */
export function makeChangeReader(limit = 400) {
    const seen = new Map();
    return (text) => {
        const src = String(text ?? '');
        if (!/<items\b/i.test(src)) return null;
        if (seen.has(src)) return seen.get(src);
        const said = changesOf(src);
        if (seen.size >= limit) seen.delete(seen.keys().next().value);
        seen.set(src, said);
        return said;
    };
}

const MINUS_SIGN = '−';

/**
 * The row that stands where an items tag was, in Doom Scroll: what the reply
 * says changed, grouped by who. '' when it says nothing. It shows what was
 * said; whether a pack could take it is in the Items panel.
 */
export function itemsNoteHtml(note) {
    const { changes, unread } = readItems(note && note.inner);
    if (!changes.length && !unread.length) return '';
    const groups = [];
    for (const c of changes) {
        let g = groups.find(x => x.who.toLowerCase() === c.who.toLowerCase());
        if (!g) { g = { who: c.who, list: [] }; groups.push(g); }
        g.list.push(c);
    }
    const one = (c) => `<span class="dwe-items-said-one" data-sign="${c.sign > 0 ? 'plus' : 'minus'}"><b>${c.sign > 0 ? '+' : MINUS_SIGN}${c.count}</b> ${esc(c.name)}</span>`;
    const parts = groups.map(g => `<span class="dwe-items-said-group">${g.who ? `<span class="dwe-items-said-who">${esc(g.who)}</span> ` : ''}${g.list.map(one).join(', ')}</span>`);
    if (unread.length) parts.push(`<span class="dwe-items-said-unread" title="${esc(unread.join('; '))}">${unread.length === 1 ? '1 entry' : `${unread.length} entries`} not understood</span>`);
    return `<span class="dwe-items-said">${itemSymbolSvg(PACK_SYMBOL, 'dwe-items-said-symbol')}<span class="dwe-items-said-list">${parts.join('<span class="dwe-items-said-gap" aria-hidden="true"> · </span>')}</span></span>`;
}
