/**
 * Who is in the scene: the list Cast View shows. Pure.
 *
 * Three things say who is here, in this order:
 *
 * 1. The narrator's own word. It is asked (src/prompts.js, `dwe-here`) to
 *    end each reply with one hidden line,
 *
 *        <cast>Mara; Rook; Guard</cast>
 *
 *    naming everyone in the scene but the player characters. The newest
 *    finished reply's line is who is here, and whoever speaks in a reply
 *    still being written joins them at once.
 * 2. The chat itself, when that reply has no such line (an older chat, a
 *    copied one, a model that left it out): whoever spoke, or was named in
 *    the narration or by the player, in the last few messages.
 * 3. The person. Someone they brought in is here until the narrator has
 *    answered, and someone they hid is not shown at all. Both are kept on
 *    the chapter (`chapter.cast`; src/model.js normalizeCastKept).
 *
 * The chapter's player characters are always here, first. Everyone else
 * who has spoken or been listed in the chapter is kept as "earlier". A
 * name the character library doesn't know still gets an entry of its own,
 * with no character: nobody is ever made up, or matched, by a guess.
 *
 * An entry:
 *
 *     { key, id, name, character, player, mood, speaking, arriving, firstAt, lastAt }
 *
 * `key` is the character's id, or `~` and the name in small letters for
 * someone the library doesn't know (then `id` is '' and `character` null).
 * `firstAt` and `lastAt` are places in the chat (-1 for a player who has
 * not been seen in it).
 */

import { segmentsOf, speakerKey } from './speech.js';
import { makeNameScanner } from './cast.js';
import { normalizeCastKept } from './model.js';

export const CAST_TAG = 'cast';
/** How many of the latest messages are read when no reply says who is here. */
export const RECENT = 6;
export const MAX_LISTED = 24;
/** The two ways of knowing who is here: the narrator says, or the chat alone is read. */
export const HERE_FROM = Object.freeze(['narrator', 'chat']);
export const normalizeHereFrom = (v) => (HERE_FROM.includes(v) ? v : HERE_FROM[0]);

const LINE = new RegExp(`<${CAST_TAG}\\b[^<>]*>([\\s\\S]*?)<\\/${CAST_TAG}\\s*>`, 'gi');
/** A line still being written, at the very end of a reply. */
const HALF_LINE = new RegExp(`<${CAST_TAG}\\b[^<>]*(?:>(?:(?!<\\/${CAST_TAG})[\\s\\S])*)?$`, 'i');
const NOBODY = /^(?:none|nobody|no ?one|n\/a|empty|-+)\.?$/i;
const NARRATOR = 'narrator';

const tidyName = (v) => String(v ?? '')
    .replace(/<[^<>]*>/g, ' ')
    .replace(/\s*\([^()]*\)\s*$/, '')            // "Mara (asleep)" is Mara
    .replace(/^[\s"'“‘[]+|[\s"'”’\].]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);

/**
 * Who a reply's hidden line names, as written: [] when it says nobody
 * else is there, null when the reply has no finished line.
 */
export function listedIn(text) {
    let inside = null;
    for (const m of String(text ?? '').matchAll(LINE)) inside = m[1];
    if (inside === null) return null;
    const out = [];
    const had = new Set();
    for (const part of inside.split(/[;,\n|]/)) {
        const name = tidyName(part);
        const k = speakerKey(name);
        if (!k || NOBODY.test(name) || had.has(k)) continue;
        had.add(k);
        out.push(name);
        if (out.length >= MAX_LISTED) break;
    }
    return out;
}

/** A message's text with the hidden line taken out, finished or not. */
export const withoutLine = (text) => String(text ?? '').replace(LINE, '').replace(HALF_LINE, '');

/** The key of someone the library doesn't know. */
export const strangerKey = (name) => `~${speakerKey(name)}`;
export const isStrangerKey = (key) => typeof key === 'string' && key.startsWith('~');

// ─── What the person asked for (kept on the chapter) ───────────────────────

export const emptyKept = () => ({ in: [], out: [] });

/** With a character brought in while the chat had `at` messages. */
export const broughtIn = (kept, id, at) => normalizeCastKept({ in: [...kept.in.filter(e => e.id !== id), { id, at }], out: kept.out.filter(k => k !== id) });

/** With someone hidden from Cast View, by their key. */
export const hidden = (kept, key) => normalizeCastKept({ in: kept.in.filter(e => e.id !== key), out: [...kept.out.filter(k => k !== key), key] });

/** With someone shown again. */
export const shownAgain = (kept, key) => normalizeCastKept({ in: kept.in, out: kept.out.filter(k => k !== key) });

// ─── Reading the chat ──────────────────────────────────────────────────────

const isReply = (m) => !!m && !m.is_user && !m.is_system && typeof m.mes === 'string';
const isOwn = (m) => !!m && !!m.is_user && !m.is_system && typeof m.mes === 'string';

/** What one message says about the scene. Depends on the library only for `named`. */
function factsOf(m, scan) {
    const text = m.mes;
    if (!isReply(m)) return { text, listed: null, voices: [], last: '', named: scan(text) };
    const voices = new Map();    // speaker key → { name, color, mood }, in the order they first spoke
    const named = new Set();
    let last = '';
    for (const seg of segmentsOf(withoutLine(text))) {
        if (seg.kind !== 'speech') {
            if (!seg.text.trim()) continue;
            for (const id of scan(seg.text)) named.add(id);
            last = '';
            continue;
        }
        const k = speakerKey(seg.name, seg.color);
        if (!k) continue;
        const had = voices.get(k);
        if (had) { if (seg.mood) had.mood = seg.mood; } else voices.set(k, { name: seg.name, color: seg.color, mood: seg.mood });
        last = k;
    }
    return { text, listed: listedIn(text), voices: [...voices.entries()].map(([k, v]) => ({ k, ...v })), last, named };
}

/**
 * Makes the reader. It remembers what each message said, so a long chat
 * is read once and afterwards only its new or changed messages are.
 */
export function makeHereReader() {
    let scan = () => new Set();
    let scannedFor = null;
    let seen = new WeakMap();    // message → its facts

    /**
     * @param {object} o
     * @param {{ characters: object[] } | null} o.library
     * @param {{ find(name: string): object | null, findByColor(hex: string): object | null }} o.cast  src/cast.js makeCast
     * @param {object[]} [o.players]   the chapter's player characters
     * @param {object[]} [o.messages]  the chat, as SillyTavern holds it
     * @param {{ in: { id: string, at: number }[], out: string[] }} [o.kept]  what the person asked for
     * @param {boolean} [o.busy]  a reply is being written
     * @param {boolean} [o.redo]  the newest reply is about to be written again (regenerate, a new swipe): it doesn't count
     * @returns {{ here: object[], earlier: object[], hidden: object[] }}
     */
    return function read({ library = null, cast, players = [], messages = [], kept = emptyKept(), busy = false, redo = false }) {
        if (library !== scannedFor) { scan = makeNameScanner(library); scannedFor = library; seen = new WeakMap(); }
        let n = messages.length;
        if (redo && n && isReply(messages[n - 1])) n--;
        const facts = (i) => {
            const m = messages[i];
            let f = seen.get(m);
            if (!f || f.text !== m.mes) { f = factsOf(m, scan); seen.set(m, f); }
            return f;
        };
        const playerIds = new Set(players.map(p => p.id));
        const byId = new Map(((library && library.characters) || []).map(c => [c.id, c]));

        /** Everyone the chapter has seen, by key. */
        const known = new Map();
        const note = (who, at, mood = '') => {
            if (!who || playerIds.has(who.id)) return null;
            let e = known.get(who.key);
            if (!e) { e = { key: who.key, id: who.id, name: who.name, character: who.character, player: false, mood: '', speaking: false, arriving: false, firstAt: at, lastAt: at }; known.set(who.key, e); }
            if (at >= e.lastAt) { e.lastAt = at; if (mood) e.mood = mood; }
            if (at < e.firstAt) e.firstAt = at;
            return e;
        };
        const whoCache = new Map();
        /** The character a name or a colour belongs to, or a stranger by that name; null for nobody. */
        const who = (name, color = '') => {
            const said = tidyName(name);
            const ck = said ? `n:${speakerKey(said)}` : `c:${String(color).toLowerCase()}`;
            if (whoCache.has(ck)) return whoCache.get(ck);
            const c = said ? cast.find(said) : cast.findByColor(color);
            let found = null;
            if (c) found = { key: c.id, id: c.id, name: c.name || said, character: c };
            else if (said && speakerKey(said) !== NARRATOR) found = { key: strangerKey(said), id: '', name: said, character: null };
            whoCache.set(ck, found);
            return found;
        };
        const ofCharacter = (c) => ({ key: c.id, id: c.id, name: c.name || 'Unnamed', character: c });

        const replies = [];
        for (let i = 0; i < n; i++) {
            const m = messages[i];
            if (!isReply(m)) continue;
            replies.push(i);
            const f = facts(i);
            for (const v of f.voices) note(who(v.name, v.color), i, v.mood);
            for (const name of f.listed || []) note(who(name), i);
        }
        const last = replies.length ? replies[replies.length - 1] : -1;
        const writing = busy && last === n - 1 && last >= 0;
        const base = writing && facts(last).listed === null ? (replies.length > 1 ? replies[replies.length - 2] : -1) : last;
        const said = base >= 0 ? facts(base).listed : null;

        const here = new Map();    // key → entry
        const put = (e) => { if (e && !here.has(e.key)) here.set(e.key, e); };
        if (said) {
            for (const name of said) put(note(who(name), base));
            for (const i of replies) if (i > base) for (const v of facts(i).voices) put(note(who(v.name, v.color), i, v.mood));
        } else {
            for (let i = Math.max(0, n - RECENT); i < n; i++) {
                const m = messages[i];
                if (isReply(m)) for (const v of facts(i).voices) put(note(who(v.name, v.color), i, v.mood));
                if (isReply(m) || isOwn(m)) for (const id of facts(i).named) { const c = byId.get(id); if (c) put(note(ofCharacter(c), i)); }
            }
        }

        for (const { id, at } of kept.in) {
            const c = byId.get(id);
            if (!c || playerIds.has(id)) continue;
            const e = note(ofCharacter(c), Math.min(at, Math.max(0, n - 1)));
            const answered = replies.some(i => i >= at && !(writing && i === last));
            if (!answered) { e.arriving = true; put(e); } else if (!said && at >= n - RECENT) put(e);
        }

        const out = new Set(kept.out);
        for (const k of out) here.delete(k);

        if (writing) {
            const f = facts(last);
            const v = f.last && f.voices.find(x => x.k === f.last);
            const w = v && who(v.name, v.color);
            const e = w && here.get(w.key);
            if (e) e.speaking = true;
        }

        const playing = players.map(p => ({ key: p.id, id: p.id, name: p.name || 'Unnamed', character: p, player: true, mood: '', speaking: false, arriving: false, firstAt: -1, lastAt: -1 }));
        const byFirst = (a, b) => a.firstAt - b.firstAt || a.name.localeCompare(b.name);
        const byLast = (a, b) => b.lastAt - a.lastAt || a.name.localeCompare(b.name);
        const gone = [];
        for (const k of out) {
            const e = known.get(k);
            const c = byId.get(k);
            if (e) gone.push(e);
            else if (c && !playerIds.has(k)) gone.push({ ...ofCharacter(c), player: false, mood: '', speaking: false, arriving: false, firstAt: -1, lastAt: -1 });
        }
        return {
            here: [...playing, ...[...here.values()].sort(byFirst)],
            earlier: [...known.values()].filter(e => !here.has(e.key) && !out.has(e.key)).sort(byLast),
            hidden: gone.sort((a, b) => a.name.localeCompare(b.name)),
        };
    };
}

/** The library characters in the scene whom the narrator voices: everyone here that the library knows, the players left out. */
export const voicedHere = (list) => (list ? list.here.filter(e => e.character && !e.player).map(e => e.character) : []);

/** The names of those just brought in, for telling the narrator. */
export const arrivingNames = (list) => (list ? list.here.filter(e => e.arriving).map(e => e.name) : []);
