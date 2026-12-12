/**
 * Who is in the scene, and what the scene is like: the list Cast View
 * shows. Pure.
 *
 * Three things say who is here, in this order:
 *
 * 1. The narrator's own word. It is asked (src/prompts.js, `dwe-here`) to
 *    end each reply with a hidden scene block (src/sceneTracker.js), whose
 *    "Cast:" lines name everyone in the scene but the player characters.
 *    The newest finished reply's block is who is here, and whoever speaks
 *    in a reply still being written joins them at once.
 * 2. The chat itself, when that reply has no block, or one that doesn't
 *    say (an older chat, a copied one, a model that left it out or broke
 *    it): whoever spoke, or was named in the narration or by the player,
 *    in the last few messages.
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
 *     { key, id, name, character, player, mood, details, speaking, arriving, firstAt, lastAt }
 *
 * `key` is the character's id, or `~` and the name in small letters for
 * someone the library doesn't know (then `id` is '' and `character` null).
 * `details` is what the scene blocks have said of them, by field
 * (`{ doing: 'checking the time' }`): each field as the newest reply that
 * gave it had it. `firstAt` and `lastAt` are places in the chat (-1 for a
 * player who has not been seen in it). Someone on the hidden list carries
 * `inScene` when the story still has them here: hiding takes a card off
 * Cast View, never a character out of the story.
 *
 * The scene's own facts (`scene`: `{ time: '9:40 PM', … }`) are kept the
 * same way: a reply that leaves the weather out doesn't lose it.
 *
 * Everything is read from the chat as it stands, each time. Nothing a
 * reply said is copied anywhere, so swiping, editing or deleting a reply
 * can leave nothing behind.
 */

import { segmentsOf, speakerKey } from './speech.js';
import { makeNameScanner } from './cast.js';
import { normalizeCastKept } from './model.js';
import { readScene, withoutScene } from './sceneTracker.js';

/** How many of the latest messages are read when no reply says who is here. */
export const RECENT = 6;
export const MAX_LISTED = 24;
/** The two ways of knowing who is here: the narrator keeps the scene tracker, or the chat alone is read. */
export const HERE_FROM = Object.freeze(['tracker', 'chat']);
export const normalizeHereFrom = (v) => (HERE_FROM.includes(v) ? v : HERE_FROM[0]);

const NARRATOR = 'narrator';

const tidyName = (v) => String(v ?? '')
    .replace(/<[^<>]*>/g, ' ')
    .replace(/\s*\([^()]*\)\s*$/, '')            // "Mara (asleep)" is Mara
    .replace(/^[\s"'“‘[]+|[\s"'”’\].]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);

/**
 * Who a reply's scene block names, as written, each with what it says of
 * them: [{ name, details }]. [] when it says nobody else is there, null
 * when the reply has no block or its block doesn't say.
 */
function peopleIn(scene) {
    if (!scene || !scene.people) return null;
    const out = [];
    const had = new Set();
    for (const p of scene.people) {
        const name = tidyName(p.name);
        const k = speakerKey(name);
        if (!k || had.has(k)) continue;
        had.add(k);
        out.push({ name, details: p.details });
        if (out.length >= MAX_LISTED) break;
    }
    return out;
}

/** The names a reply's scene block lists: [] for nobody else, null when it doesn't say. */
export function listedIn(text) {
    const people = peopleIn(readScene(text));
    return people ? people.map(p => p.name) : null;
}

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
    if (!isReply(m)) return { text, listed: null, closed: true, scene: null, voices: [], last: '', named: scan(text) };
    const voices = new Map();    // speaker key → { name, color, mood }, in the order they first spoke
    const named = new Set();
    let last = '';
    for (const seg of segmentsOf(withoutScene(text))) {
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
    const block = readScene(text);
    return {
        text,
        listed: peopleIn(block),                 // [{ name, details }] | null
        closed: block ? block.closed : true,     // false: the block is still being written, or was cut short
        scene: block ? block.facts : null,
        voices: [...voices.entries()].map(([k, v]) => ({ k, ...v })),
        last,
        named,
    };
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
     * @returns {{ here: object[], earlier: object[], hidden: object[], scene: Record<string, string> }}
     */
    return function read({ library = null, cast, players = [], messages = [], kept = emptyKept(), busy = false, redo = false }) {
        if (library !== scannedFor) { scan = makeNameScanner(library, { sameCase: true }); scannedFor = library; seen = new WeakMap(); }    // sameCase: "I hope so" doesn't bring in Hope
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
            if (!e) { e = { key: who.key, id: who.id, name: who.name, character: who.character, player: false, mood: '', details: {}, speaking: false, arriving: false, firstAt: at, lastAt: at, nth: known.size }; known.set(who.key, e); }
            if (at >= e.lastAt) { e.lastAt = at; if (mood) e.mood = mood; }
            if (at < e.firstAt) e.firstAt = at;
            return e;
        };
        /** What a scene block says of someone: each field as the newest reply that gave it had it. A mood they spoke with in that reply stands. */
        const tell = (e, details, spoke) => {
            if (!e || !details) return;
            for (const k in details) e.details[k] = details[k];
            if (details.mood && !spoke.has(e.key)) e.mood = details.mood;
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
        for (let i = 0; i < n; i++) if (isReply(messages[i])) replies.push(i);
        const last = replies.length ? replies[replies.length - 1] : -1;
        const writing = busy && last === n - 1 && last >= 0;
        // A block still being written says nothing yet: a name or a value may be half there. Until it closes, the reply before it stands.
        const unsaid = writing && (facts(last).listed === null || !facts(last).closed);
        const scene = {};          // the scene's own facts, each as the newest reply that gave it had it
        for (const i of replies) {
            const f = facts(i);
            const spoke = new Set();
            for (const v of f.voices) { const e = note(who(v.name, v.color), i, v.mood); if (e && v.mood) spoke.add(e.key); }
            if (i === last && writing && !f.closed) continue;
            for (const p of f.listed || []) tell(note(who(p.name), i), p.details, spoke);
            if (f.scene) for (const k in f.scene) scene[k] = f.scene[k];
        }
        const base = unsaid ? (replies.length > 1 ? replies[replies.length - 2] : -1) : last;
        const said = base >= 0 ? facts(base).listed : null;

        const here = new Map();    // key → entry
        const put = (e) => { if (e && !here.has(e.key)) here.set(e.key, e); };
        if (said) {
            for (const p of said) put(note(who(p.name), base));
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
            const e = note(ofCharacter(c), at);    // where they came in, so the newest arrival stands last and stays there once answered
            const answered = replies.some(i => i >= at && !(writing && i === last));
            if (!answered) { e.arriving = true; put(e); } else if (!said && at >= n - RECENT) put(e);
        }

        const out = new Set(kept.out);
        const stillHere = new Set();    // hidden from Cast View, but in the scene all the same
        for (const k of out) if (here.delete(k)) stillHere.add(k);

        if (writing) {
            const f = facts(last);
            const v = f.last && f.voices.find(x => x.k === f.last);
            const w = v && who(v.name, v.color);
            const e = w && here.get(w.key);
            if (e) e.speaking = true;
        }

        const playing = players.map(p => ({ key: p.id, id: p.id, name: p.name || 'Unnamed', character: p, player: true, mood: '', details: {}, speaking: false, arriving: false, firstAt: -1, lastAt: -1 }));
        const byFirst = (a, b) => a.firstAt - b.firstAt || a.nth - b.nth;    // in one reply: in the order they spoke, then as its block lists them
        const byLast = (a, b) => b.lastAt - a.lastAt || a.name.localeCompare(b.name);
        const gone = [];
        for (const k of out) {
            const e = known.get(k);
            const c = byId.get(k);
            if (e) { e.inScene = stillHere.has(k); gone.push(e); }
            else if (c && !playerIds.has(k)) gone.push({ ...ofCharacter(c), player: false, mood: '', details: {}, speaking: false, arriving: false, firstAt: -1, lastAt: -1 });
        }
        return {
            here: [...playing, ...[...here.values()].sort(byFirst)],
            earlier: [...known.values()].filter(e => !here.has(e.key) && !out.has(e.key)).sort(byLast),
            hidden: gone.sort((a, b) => a.name.localeCompare(b.name)),
            scene,
        };
    };
}

/**
 * The library characters in the scene whom the narrator voices: everyone
 * here that the library knows, those hidden from Cast View included, the
 * players left out, whoever was last heard of first.
 */
export const voicedHere = (list) => (list ? [...list.here, ...list.hidden.filter(e => e.inScene)].filter(e => e.character && !e.player).sort((a, b) => b.lastAt - a.lastAt).map(e => e.character) : []);

/** The names of those just brought in, for telling the narrator. */
export const arrivingNames = (list) => (list ? list.here.filter(e => e.arriving).map(e => e.name) : []);
