/**
 * The cast of a chapter, for drawing it: who a spoken line belongs to and
 * how their bubble looks (name, picture, colours). Pure.
 *
 * A speaker marked by name is found by that name: a character's name or
 * one of their aliases, the chapter's player characters first. When no one
 * has that name, a single character whose first name it is will do; two
 * such characters and nobody is picked.
 *
 * A speaker marked only by colour is found among the characters present
 * in the chapter (its players and everyone its text has named): the one
 * whose colour it is. Two present characters with one colour, or a colour
 * nobody has, and the bubble stays nameless rather than guessed.
 *
 * A speaker the library doesn't know still gets a bubble, with a steady
 * colour worked out from the name. Until worlds have their own cast, the
 * whole library is searched.
 */

import { expressionLabel } from './library.js';
import { fileUrl } from './characterScreens.js';

/** Colours for speakers with none of their own; chosen to read on dark and light themes alike. */
export const SPARE_COLORS = Object.freeze([
    '#e0707c', '#e39a52', '#cfae3c', '#86bd5c', '#43b79c', '#4ba6d6',
    '#7590f5', '#a583ee', '#d374c2', '#ee8b62', '#5cbcc0', '#aab65a',
]);

const HEX = /^#[0-9a-f]{6}$/i;
const keyOf = (name) => String(name ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The same name always lands on the same spare colour. */
export function spareColor(name) {
    let h = 0;
    for (const ch of keyOf(name)) h = (h * 31 + ch.codePointAt(0)) >>> 0;
    return SPARE_COLORS[h % SPARE_COLORS.length];
}

/** A character's dialogue colour: their own from the Workshop, or a steady spare one. */
export const colorOf = (character) => (character.color || spareColor(character.name)).toLowerCase();

/** Black or white, whichever reads better on the colour (by its relative luminance). */
export function inkOn(hex) {
    if (!HEX.test(hex || '')) return '#ffffff';
    const channel = (i) => {
        const v = parseInt(hex.slice(i, i + 2), 16) / 255;
        return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    };
    const luminance = 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
    return luminance > 0.36 ? '#000000' : '#ffffff';
}

/**
 * Finds which library characters a text names: by name or alias, whole
 * words only, any letter case. Returns a function from text to a Set of
 * character ids, so a long chat is read once per message, not once per
 * character.
 */
export function makeNameScanner(library) {
    const owner = new Map();
    for (const c of (library && library.characters) || []) {
        for (const n of [c.name, ...(c.aliases || [])]) {
            const k = keyOf(n);
            if (k.length >= 2 && !owner.has(k)) owner.set(k, c.id);
        }
    }
    if (!owner.size) return () => new Set();
    const names = [...owner.keys()].sort((a, b) => b.length - a.length).map(k => escapeRegExp(k).replace(/ /g, '\\s+'));
    const pattern = new RegExp(`(?<![\\p{L}\\p{N}])(?:${names.join('|')})(?![\\p{L}\\p{N}])`, 'giu');
    return (text) => {
        const found = new Set();
        for (const m of String(text ?? '').matchAll(pattern)) found.add(owner.get(keyOf(m[0])));
        found.delete(undefined);
        return found;
    };
}

/**
 * Which library characters a chapter's text has named so far. Remembers
 * what each message named, so a long chat is read once and afterwards only
 * its new or changed messages are.
 * @returns {(library: object, texts: string[], messages: object[]) => object[]}
 */
export function makePresence() {
    let scan = null;
    let scannedFor = null;
    let seen = new WeakMap();    // message → { text, ids }
    return (library, texts = [], messages = []) => {
        if (!library) return [];
        if (library !== scannedFor) { scan = makeNameScanner(library); scannedFor = library; seen = new WeakMap(); }
        const ids = new Set();
        for (const t of texts) for (const id of scan(t)) ids.add(id);
        for (const m of messages) {
            if (!m || typeof m.mes !== 'string') continue;
            let hit = seen.get(m);
            if (!hit || hit.text !== m.mes) { hit = { text: m.mes, ids: scan(m.mes) }; seen.set(m, hit); }
            for (const id of hit.ids) ids.add(id);
        }
        return library.characters.filter(c => ids.has(c.id));
    };
}

/**
 * @param {{ characters: object[] } | null} library
 * @param {object[]} [players]  the chapter's player characters
 * @param {object[]} [present]  the other characters the chapter's text has named
 */
export function makeCast(library, players = [], present = []) {
    const everyone = [...players, ...((library && library.characters) || []).filter(c => !players.some(p => p.id === c.id))];
    const byName = new Map();
    const byFirst = new Map();
    for (const c of everyone) {
        for (const n of [c.name, ...(c.aliases || [])]) {
            const k = keyOf(n);
            if (k && !byName.has(k)) byName.set(k, c);
        }
        const first = keyOf(c.name).split(' ')[0];
        if (first) byFirst.set(first, byFirst.has(first) ? null : c);    // null: more than one, so nobody
    }
    const here = [...players, ...present.filter(c => !players.some(p => p.id === c.id))];
    const byColor = new Map();
    for (const c of here) byColor.set(colorOf(c), byColor.has(colorOf(c)) ? null : c);

    /** The character a name belongs to, or null. */
    function find(name) {
        const k = keyOf(name);
        return (k && (byName.get(k) || byFirst.get(k))) || null;
    }

    /** The present character a colour belongs to, or null. */
    const findByColor = (hex) => byColor.get(String(hex || '').toLowerCase()) || null;

    /**
     * How a speaker's bubble is drawn.
     * @param {{ name?: string, color?: string, mood?: string }} speaker  as the message marked them
     * @returns {{ id: string, name: string, color: string, fill: string, ink: string, picture: string, initial: string }}
     *   `name` is '' when only a colour is known. `fill` and `ink` are '' for an outlined bubble.
     */
    function lookOf({ name = '', color = '', mood = '' } = {}) {
        const said = String(name ?? '').replace(/\s+/g, ' ').trim();
        const marked = HEX.test(color) ? color.toLowerCase() : '';
        const c = said ? find(said) : findByColor(marked);
        const shown = (c && c.name) || said;
        const tint = marked || (c ? colorOf(c) : spareColor(shown || 'someone'));
        const bubble = (c && c.bubble) || {};
        const fill = bubble.fill ? (bubble.fillColor || tint) : '';
        const label = expressionLabel(mood);
        const file = c ? ((label && c.expressions && c.expressions[label]) || c.portrait || '') : '';
        return {
            id: c ? c.id : '',
            name: shown,
            color: tint,
            fill,
            ink: fill ? (bubble.inkColor || inkOn(fill)) : '',
            picture: fileUrl(file),
            initial: (shown || '?').charAt(0).toUpperCase(),
        };
    }

    return { find, findByColor, lookOf, players, present: here };
}
