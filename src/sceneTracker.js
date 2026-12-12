/**
 * The scene tracker: a small hidden block the narrator ends each reply
 * with, saying what the scene is like right now and who is in it. Pure.
 *
 *     <scene>
 *     Time: 9:40 PM
 *     Weather: Heavy rain
 *     Place: Under the Kessler overpass
 *     Cast:
 *     - Mara | Mood: wary | Doing: checking the time | Thinks: He had better have it.
 *     - Rook | Mood: bored | Doing: blocking the door
 *     </scene>
 *
 * It is plain lines, one fact to a line, so that a block cut short, a
 * line left out or a stray word spoils only itself: every line that can
 * be read is read, and nothing here ever throws on what a model wrote.
 * What is asked for is a list the person chooses (`fields`): a few facts
 * of the scene, a few of each character, and any of their own.
 *
 * `scene` is a note tag (src/speech.js NOTE_TAGS), so the chapter view
 * never shows the block; this file reads it with src/noteTags.js.
 *
 * The block is only ever read from the chat as it stands. Nothing is
 * copied out of a message and kept somewhere else, so a reply that is
 * swiped, edited or deleted takes its block with it and nothing is left
 * to go stale.
 */

import { noteTagsIn, makeNoteReader } from './noteTags.js';

export const SCENE_TAG = 'scene';
export const CAST_LINE = 'Cast';

/** The most that is read from one block. */
export const MAX_FACTS = 16;
export const MAX_PEOPLE = 24;
export const MAX_DETAILS = 12;
const FACT_LENGTH = 200;
const DETAIL_LENGTH = 300;
const NAME_LENGTH = 80;
/** The most fields the person may ask for. */
export const MAX_SCENE_FIELDS = 12;
export const MAX_PERSON_FIELDS = 8;
const LABEL_LENGTH = 32;
const ASK_LENGTH = 120;

/**
 * The facts of the scene that can be asked for without typing anything.
 * `ask` is what the narrator is told to put there; `also` are other words
 * a model may use for the same thing.
 */
export const SCENE_FIELDS = Object.freeze([
    { id: 'time', label: 'Time', ask: 'the time of day right now', also: ['clock', 'hour', 'time of day'] },
    { id: 'date', label: 'Date', ask: 'the day or date in the story', also: ['day'] },
    { id: 'weather', label: 'Weather', ask: 'the weather right now', also: ['forecast'] },
    { id: 'place', label: 'Place', ask: 'where the scene is right now', also: ['location', 'where', 'setting'] },
]);

/** The same for each character in the scene. */
export const PERSON_FIELDS = Object.freeze([
    { id: 'mood', label: 'Mood', ask: 'one or two words', also: ['feeling', 'feels', 'emotion'] },
    { id: 'doing', label: 'Doing', ask: 'what they are doing right now', also: ['action', 'demeanor', 'demeanour', 'activity'] },
    { id: 'wearing', label: 'Wearing', ask: 'what they have on', also: ['outfit', 'clothes', 'clothing', 'appearance', 'wears'] },
    { id: 'thinks', label: 'Thinks', ask: 'one short private thought, in their own words', also: ['thoughts', 'thought', 'thinking'] },
]);

/** A field's name as it is compared: small letters and digits, single spaces. "Moon  Phase:" and "moon phase" are one. */
export const fieldKey = (label) => String(label ?? '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

const CAST_WORDS = new Set(['cast', 'present', 'here', 'characters', 'in the scene', 'who is here', 'present characters']);
const NOTHING = /^(?:none|nobody|no ?one|n\/?a|empty|unknown|same|unchanged|as before|[-–—?.]+)\.?$/i;

// ─── What is asked for ─────────────────────────────────────────────────────

const tidyLabel = (v) => String(v ?? '').replace(/[|<>:\[\]{}\r\n\t*_`#]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, LABEL_LENGTH).trim();
const tidyAsk = (v) => String(v ?? '').replace(/[|<>\[\]{}\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, ASK_LENGTH).trim();

/**
 * One asked-for field from what was saved or typed: the id of one above
 * ("weather"), or a field of the person's own, "Moon phase" or
 * "Moon phase: new, waxing, full or waning" (what follows the colon is
 * told to the narrator). Null when nothing usable was given.
 */
function fieldOf(raw, known) {
    if (typeof raw !== 'string') return null;
    const colon = raw.indexOf(':');
    const label = tidyLabel(colon < 0 ? raw : raw.slice(0, colon));
    const key = fieldKey(label);
    if (!key || CAST_WORDS.has(key)) return null;
    const own = known.find(f => f.id === key || fieldKey(f.label) === key);
    if (own) return { ...own, key: fieldKey(own.label), own: false, saved: own.id };
    const ask = colon < 0 ? '' : tidyAsk(raw.slice(colon + 1));
    return { id: key, label, ask, also: [], key, own: true, saved: ask ? `${label}: ${ask}` : label };
}

function fieldsOf(raw, known, most) {
    if (!Array.isArray(raw)) return known.map(f => fieldOf(f.id, known));    // never chosen: all of the usual ones
    const out = [];
    const had = new Set();
    for (const item of raw) {
        const f = fieldOf(item, known);
        if (!f || had.has(f.key)) continue;
        had.add(f.key);
        out.push(f);
        if (out.length >= most) break;
    }
    return out;
}

/**
 * What the tracker asks for, from what the settings hold:
 * { scene: [field], person: [field] }, each field
 * { id, label, ask, also, key, own, saved }. A list that was never saved
 * gives all the usual fields; an empty one asks for none.
 * @param {{ scene?: string[], person?: string[] }} [raw]
 */
export function normalizeFields(raw) {
    const r = raw && typeof raw === 'object' ? raw : {};
    return { scene: fieldsOf(r.scene, SCENE_FIELDS, MAX_SCENE_FIELDS), person: fieldsOf(r.person, PERSON_FIELDS, MAX_PERSON_FIELDS) };
}

/** A list of fields as it is saved: ids and the person's own, as typed. */
export const savedFields = (fields) => fields.map(f => f.saved);

/** With a field added from what the person typed. Null when it can't be one, or is already asked for. */
export function withField(fields, typed, kind) {
    const known = kind === 'person' ? PERSON_FIELDS : SCENE_FIELDS;
    const f = fieldOf(String(typed ?? ''), known);
    if (!f || fields.some(x => x.key === f.key)) return null;
    if (fields.length >= (kind === 'person' ? MAX_PERSON_FIELDS : MAX_SCENE_FIELDS)) return null;
    const place = (x) => (x.own ? known.length : known.findIndex(k => k.id === x.id));
    return [...fields, f].map((x, i) => [x, i]).sort((a, b) => place(a[0]) - place(b[0]) || a[1] - b[1]).map(([x]) => x);    // the usual ones in their usual order, then the person's own as they were added
}

/** What a field holds in what was read (an object by key), under its own name or one of its other names; '' when nothing. */
export function valueOf(values, field) {
    if (!values) return '';
    for (const k of [field.key, field.id, ...(field.also || [])]) {
        const v = values[k];
        if (v) return v;
    }
    return '';
}

/** The asked-for fields that have something to show: [{ field, value }], in the order they are asked. */
export const shownOf = (values, fields) => fields.map(field => ({ field, value: valueOf(values, field) })).filter(x => x.value);

// ─── Reading a block ───────────────────────────────────────────────────────

const BULLET = /^\s*(?:[-*•·–—>]+|\d{1,2}[.)])\s*/;
const tidyLine = (line) => line.replace(BULLET, '').replace(/[*_`]{1,3}/g, '').trim();
const tidyValue = (v, most) => {
    const out = String(v ?? '').replace(/<[^<>]*>/g, ' ').replace(/\s+/g, ' ').trim().replace(/^["“]+|["”]+$/g, '').trim().slice(0, most).trim();
    return NOTHING.test(out) ? '' : out;
};
const tidyName = (v) => String(v ?? '')
    .replace(/<[^<>]*>/g, ' ')
    .replace(/\s*\([^()]*\)\s*$/, '')    // "Mara (asleep)" is Mara
    .replace(/^[\s"'“‘[@]+|[\s"'”’\]:.,;]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, NAME_LENGTH)
    .trim();

/** "Mood: wary" → ['mood', 'wary'], or null when the piece has no name of its own. */
function pairOf(piece, most) {
    const at = piece.search(/[:：=]/);
    if (at < 1 || at > 48) return null;
    const key = fieldKey(piece.slice(0, at));
    if (!key) return null;
    return [key, tidyValue(piece.slice(at + 1), most)];
}

/** One character's line: "Mara | Mood: wary | Doing: waiting". */
function personOf(line) {
    const parts = line.split('|');
    let first = parts[0];
    const rest = parts.slice(1);
    // "Mara: wary, waiting" with no bars: the name, and what follows as it stands
    const colon = first.search(/[:：]/);
    const dash = colon < 0 && !rest.length ? first.match(/^(.+?)\s+[-–—]\s+/) : null;
    if (dash) { rest.push(...first.slice(dash[0].length).split(';')); first = dash[1]; }    // "Mara - wary": the name is what comes before the dash
    else if (colon > 0 && !rest.length) { rest.push(...first.slice(colon + 1).split(';')); first = first.slice(0, colon); } else if (colon > 0) {
        // "Name: Mara | Mood: wary": the first piece names itself
        const k = fieldKey(first.slice(0, colon));
        if (k === 'name' || k === 'character') first = first.slice(colon + 1);
    }
    const name = tidyName(first);
    if (!name || NOTHING.test(name)) return null;
    const details = {};
    let n = 0;
    for (const piece of rest) {
        const pair = pairOf(piece, DETAIL_LENGTH);
        if (!pair || !pair[1] || n >= MAX_DETAILS) continue;
        if (!(pair[0] in details)) n++;
        details[pair[0]] = pair[1];
    }
    return { name, details };
}

const reader = makeNoteReader({ [SCENE_TAG]: {} });

/** Whether a message carries a scene block at all (a quick look, before anything is read). */
export const hasScene = (text) => typeof text === 'string' && text.toLowerCase().includes(`<${SCENE_TAG}`);

/**
 * What a message's scene block says, or null when it has none. The last
 * block counts when a reply that was continued carries two.
 *
 *     { facts: { time: '9:40 PM', … },             the scene's own lines, by key
 *       people: [{ name, details: { mood: … } }],  who is in the scene; [] for "Cast: none";
 *                                                  null when the block doesn't say
 *       closed }                                   false while it is still being written, or was cut short
 */
export function readScene(text) {
    if (!hasScene(text)) return null;
    const found = noteTagsIn(text, SCENE_TAG);
    if (!found.length) return null;
    const note = found[found.length - 1];
    const facts = {};
    let people = null;
    let inCast = false;
    let nFacts = 0;
    const had = new Set();
    const add = (p) => {
        if (!p) return;
        const k = p.name.toLowerCase();
        if (had.has(k) || people.length >= MAX_PEOPLE) return;
        had.add(k);
        people.push(p);
    };
    for (const rawLine of note.inner.split('\n')) {
        const line = tidyLine(rawLine);
        if (!line) continue;
        const cut = cutOf(line);
        const key = cut ? fieldKey(line.slice(0, cut[0])) : '';
        if (!cut && CAST_WORDS.has(fieldKey(line))) { inCast = true; people = people || []; continue; }    // "Cast" on a line by itself, with no colon
        if (key && CAST_WORDS.has(key) && !line.slice(0, cut[0]).includes('|')) {
            inCast = true;
            people = people || [];
            const rest = line.slice(cut[1]).trim();
            if (!rest || NOTHING.test(rest)) continue;
            if (rest.includes('|')) add(personOf(rest));
            else for (const name of rest.split(/[;,]/)) add(personOf(name));
            continue;
        }
        if (line.includes('|') || (inCast && !SCENE_KEYS.has(key))) {
            people = people || [];
            add(personOf(line));
            continue;
        }
        if (!key || nFacts >= MAX_FACTS) continue;
        const value = tidyValue(line.slice(cut[1]), FACT_LENGTH);
        if (!value) continue;
        if (!(key in facts)) nFacts++;
        facts[key] = value;
    }
    return { facts, people, closed: note.closed };
}

/** The usual scene fields by every name they go by: such a line is the scene's even when it comes after "Cast:". */
const SCENE_KEYS = new Set(SCENE_FIELDS.flatMap(f => [f.id, fieldKey(f.label), ...f.also]));

/**
 * Where a line's name ends and its value starts, as [end, start], or
 * null when the line has no name. "Time: 9 PM" as asked for, and what a
 * model writes in its place: "Time = 9 PM", "Time - 9 PM", and for the
 * usual scene fields alone, "Time 9 PM".
 */
function cutOf(line) {
    const mark = line.search(/[:：=]/);
    const dash = line.match(/^(.{1,48}?)\s+[-–—]\s+/);
    if (dash && (mark < 0 || dash[1].length < mark)) return [dash[1].length, dash[0].length];
    if (mark > 0) return [mark, mark + 1];
    const word = mark < 0 ? line.match(/^(\S+)\s+\S/) : null;
    return word && SCENE_KEYS.has(fieldKey(word[1])) ? [word[1].length, word[1].length] : null;
}

/** A message's text without its scene blocks. */
export const withoutScene = (text) => (hasScene(text) ? reader.strip(String(text)) : String(text ?? ''));

// ─── What is sent ──────────────────────────────────────────────────────────

/**
 * Takes the scene blocks out of every message but the newest that has
 * one, in the list of messages a prompt is about to be built from. Each
 * reply carries a block, and only the latest says anything still true:
 * left in, a long chapter would spend a great deal of its room on what
 * the weather was. A changed message is replaced by a copy, so the chat
 * itself is never touched.
 * @param {object[]} messages  changed in place: some of its places get a copy with a shorter `mes`
 * @param {{ keepNewest?: boolean }} [o]  false takes every block out: with the tracker switched off, a block left in the newest reply would only teach the narrator to go on writing them
 * @returns {number} how many messages were shortened
 */
export function trimScenes(messages, { keepNewest = true } = {}) {
    if (!Array.isArray(messages)) return 0;
    let kept = !keepNewest;
    let n = 0;
    for (let i = messages.length - 1; i >= 0; i--) {
        const m = messages[i];
        if (!m || !hasScene(m.mes)) continue;
        if (!kept && !m.is_user) { kept = true; continue; }
        const mes = withoutScene(m.mes).replace(/\s+$/, '');
        if (mes === m.mes) continue;
        messages[i] = { ...m, mes };
        n++;
    }
    return n;
}

// ─── What the narrator is told ─────────────────────────────────────────────

const askOf = (f) => f.ask || 'a few words';

/**
 * The words that ask the narrator for the block.
 * @param {object} o
 * @param {{ scene: object[], person: object[] }} o.fields  normalizeFields
 * @param {string[]} [o.players]  the player characters' names: they get no line
 */
export function sceneRule({ fields, players = [] }) {
    const mine = players.filter(Boolean);
    const names = (and) => (mine.length === 1 ? mine[0] : `${mine.slice(0, -1).join(', ')} ${and} ${mine[mine.length - 1]}`);
    const lines = fields.scene.map(f => `${f.label}: ${askOf(f)}`);
    let cast;
    if (fields.person.length) {
        lines.push(`${CAST_LINE}:`, `- Name | ${fields.person.map(f => `${f.label}: ${askOf(f)}`).join(' | ')}`);
        cast = `Under "${CAST_LINE}:" give one line to each character who is in the scene right now and could be spoken to, by the name the story uses${mine.length ? `, and none to ${names('or')}` : ''}. Take a character's line away once they have left. When nobody else is there, write "${CAST_LINE}: none".`;
    } else {
        lines.push(`${CAST_LINE}: Name; Name`);
        cast = `After "${CAST_LINE}:" name each character who is in the scene right now and could be spoken to, by the name the story uses, with semicolons between. Leave out ${mine.length ? `${names('and')}, and ` : ''}whoever has left. When nobody else is there, write "${CAST_LINE}: none".`;
    }
    return `[Scene tracker. End every reply with the block below, after the story, each line on its own. The reader never sees it. Keep every value to a few words, with no "|" inside one. Give every line each time, and repeat a value as it was while nothing has changed it.
<${SCENE_TAG}>
${lines.join('\n')}
</${SCENE_TAG}>
${cast}]`;
}
