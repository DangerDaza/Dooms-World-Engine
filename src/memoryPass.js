/**
 * A memory pass: every so many messages, one request reads the latest
 * messages of the chapter in play and says what they established. This
 * file is the pure part: when a pass is due, what it is asked, and
 * reading its answer. src/memoryRun.js sends it and files the answer.
 *
 * The answer has two halves. What the story established (its history, and
 * facts about the world and the people in it who are not Workshop
 * characters) goes to the story's Canon lorebook (src/canonBook.js). What
 * it established about Workshop characters (lasting facts, and how they
 * stand with each other) goes with those characters (src/memory.js).
 *
 * The newest reply is left out of a pass until the player has answered
 * it: it can still be swiped or asked for again, and a fact drawn from a
 * reply that was thrown away would be wrong.
 */

import { segmentsOf, withoutNotes } from './speech.js';
import { clip, MAX_FACT, MAX_NOW } from './memory.js';
import { normalizePasses } from './memoryReview.js';

export const DEFAULTS = Object.freeze({ on: true, every: 10, read: 20 });
export const MIN_EVERY = 2;
export const MAX_EVERY = 200;
export const MAX_READ = 200;

/** How much one answer may add, and how long its pieces may be. The request states the same numbers. */
export const LIMITS = Object.freeze({ history: 5, historyChars: 200, canon: 8, canonChars: 500, keys: 4, facts: 4, between: 3 });
/** The room the answer is given, in tokens. */
export const ANSWER_TOKENS = 2000;
/** The most of one message, and of all of them, a request carries, in characters. */
export const MAX_MESSAGE = 6000;
export const MAX_TRANSCRIPT = 90000;
export const CANON_KINDS = Object.freeze(['person', 'place', 'thing', 'group', 'fact']);

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const oneLine = (v) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');
const whole = (v, min, max, fallback) => (Number.isFinite(Number(v)) && String(v).trim() !== '' ? Math.min(max, Math.max(min, Math.round(Number(v)))) : fallback);

/**
 * The person's settings: { on, every, read }. A pass runs every `every`
 * messages and reads the last `read`, which is never fewer than `every`,
 * so no message goes unread between two passes.
 */
export function normalizeSettings(raw) {
    const r = isObj(raw) ? raw : {};
    const every = whole(r.every, MIN_EVERY, MAX_EVERY, DEFAULTS.every);
    return { on: r.on === undefined ? DEFAULTS.on : r.on === true, every, read: Math.max(every, whole(r.read, MIN_EVERY, MAX_READ, Math.max(DEFAULTS.read, every))) };
}

/** Where a chat keeps its mark, in its own metadata. */
export const MARK_KEY = 'dwe_memory';

/**
 * What a chat keeps about its passes, in its own metadata: how far they
 * have read (`upTo`, a count of messages), the history entry they write
 * to, and what the latest few pulled out (`passes`, src/memoryReview.js).
 */
export function normalizeMark(raw) {
    const r = isObj(raw) ? raw : {};
    return {
        upTo: Number.isInteger(r.upTo) && r.upTo > 0 ? r.upTo : 0,
        history: typeof r.history === 'string' && /^le_[a-z0-9]{4,32}$/.test(r.history) ? r.history : '',
        passes: normalizePasses(r.passes),
    };
}

/** A message a pass reads: one the player or the narrator wrote, not a note of SillyTavern's own. */
const told = (m) => !!m && typeof m.mes === 'string' && !m.is_system && m.mes.trim() !== '';

/**
 * How many of the chat's messages are settled. All of them when the pass
 * was asked for by hand; otherwise the newest is left out while it is a
 * reply, since it can still be swiped or asked for again.
 */
export function settledCount(messages, byHand = false) {
    const n = messages.length;
    if (byHand || !n) return n;
    const last = messages[n - 1];
    return last && !last.is_user ? n - 1 : n;
}

/**
 * The messages a pass would read now, or null when none is due:
 * { from, to } counts into the chat, `from` included and `to` not.
 * By hand, a pass reads the last `read` messages whenever there are any.
 */
export function rangeDue(mark, messages, settings, byHand = false) {
    const to = settledCount(messages, byHand);
    const upTo = Math.min(mark.upTo, to);    // messages were deleted since: start from where the chat ends now
    if (to <= 0) return null;
    if (!byHand && to - upTo < settings.every) return null;
    return { from: Math.max(0, to - settings.read), to };
}

/**
 * Everything a pass has not read yet, to the very last message, the newest reply included: for a chapter that is
 * ending (src/handoffRun.js), whose last messages would otherwise never be read. { from, to } as `rangeDue` gives
 * it, reaching back at least `read` messages for what led up to them; null when every message has been read.
 */
export function rangeToEnd(mark, messages, settings) {
    const to = messages.length;
    const upTo = Math.min(mark.upTo, to);
    if (to <= 0 || upTo >= to) return null;
    return { from: Math.max(0, Math.min(upTo, to - settings.read)), to };
}

/** How much one pass that reads to the end of a chapter carries, in characters, and the most such passes in a row. */
export const PAGE_CHARS = 24000;
export const MOST_PAGES = 8;

/**
 * The messages from `from` to `to` cut into stretches of at most `budget` characters, oldest first, for passes
 * that read a chapter to its end a page at a time: [{ from, to }]. Only the last `most` are kept, and the first of
 * those starts where the ones let go ended, so nothing in between is skipped by a later pass.
 */
export function pageRanges(messages, from, to, budget = PAGE_CHARS, most = MOST_PAGES) {
    const list = Array.isArray(messages) ? messages : [];
    const out = [];
    let start = from;
    let size = 0;
    for (let i = from; i < to; i++) {
        const n = String((list[i] && list[i].mes) || '').length;
        if (i > start && size + n > budget) { out.push({ from: start, to: i }); start = i; size = 0; }
        size += n;
    }
    if (to > start) out.push({ from: start, to });
    return out.slice(-most);
}

/**
 * A message's words with each spoken line under its speaker's name, and no marks. Note tags (an item gained, a
 * quest pointed out: src/noteTags.js) are left out: they are for another part of the app, not the story's words.
 * `own`: the player wrote it, so only the tags read in a player's message are taken out.
 */
function plain(text, own = false) {
    const parts = [];
    for (const seg of segmentsOf(withoutNotes(String(text ?? '').replace(/\r\n?/g, '\n'), { own }))) {
        const words = seg.text.replace(/<\/?[a-z][^<>]*>/gi, '').trim();
        if (!words) continue;
        parts.push(seg.kind === 'speech' && seg.name ? `${seg.name}: ${words}` : words);
    }
    return parts.join('\n').replace(/\n{3,}/g, '\n\n');
}

/** A text too long for a request, with its middle left out. */
function shortened(text, max) {
    if (text.length <= max) return text;
    const half = Math.floor((max - 40) / 2);
    return `${text.slice(0, half).trimEnd()}\n[…part of this message is left out…]\n${text.slice(-half).trimStart()}`;
}

/**
 * The messages from `from` to `to` as a pass reads them: [{ name, text }].
 * When they are too many to send, the oldest are left out.
 */
export function linesOf(messages, from, to) {
    const out = [];
    let size = 0;
    for (let i = to - 1; i >= from; i--) {
        const m = messages[i];
        if (!told(m)) continue;
        const text = shortened(plain(m.mes, !!m.is_user), MAX_MESSAGE);
        if (!text) continue;
        if (size + text.length > MAX_TRANSCRIPT && out.length) break;
        size += text.length;
        out.unshift({ name: oneLine(m.name) || (m.is_user ? 'Player' : 'Narrator'), text });
    }
    return out;
}

// ─── Who the messages name ─────────────────────────────────────────────────

const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const isUpper = (ch) => ch !== ch.toLowerCase() && ch === ch.toUpperCase();

/**
 * Finds which library characters a text names, by name or alias, as whole
 * words. A name that starts with a capital only counts where the text
 * gives it one, so "I hope so" doesn't name a character called Hope.
 * Returns a function from text to a Set of character ids.
 */
export function makeNameFinder(library) {
    const owner = new Map();    // name in small letters → { id, capital }
    for (const c of (library && library.characters) || []) {
        for (const n of [c.name, ...(c.aliases || [])]) {
            const name = oneLine(n);
            const k = name.toLowerCase();
            if (k.length >= 2 && !owner.has(k)) owner.set(k, { id: c.id, capital: isUpper(name.charAt(0)) });
        }
    }
    if (!owner.size) return () => new Set();
    const names = [...owner.keys()].sort((a, b) => b.length - a.length).map(k => escapeRegExp(k).replace(/ /g, '\\s+'));
    const pattern = new RegExp(`(?<![\\p{L}\\p{N}])(?:${names.join('|')})(?![\\p{L}\\p{N}])`, 'giu');
    return (text) => {
        const found = new Set();
        for (const m of String(text ?? '').matchAll(pattern)) {
            const hit = owner.get(oneLine(m[0]).toLowerCase());
            if (hit && (!hit.capital || isUpper(m[0].charAt(0)))) found.add(hit.id);
        }
        return found;
    };
}

// ─── The request ───────────────────────────────────────────────────────────

const SYSTEM = [
    'You keep the records of an ongoing roleplay story. You are given the newest messages of the story and what is already on record. Write down only what the newest messages establish, so that later chapters stay true to them.',
    '',
    'Answer with one JSON object and nothing else, in this shape:',
    '{',
    '  "history": ["..."],',
    '  "canon": [{"name": "...", "kind": "place", "keys": ["..."], "text": "..."}],',
    '  "characters": [{"name": "...", "facts": ["..."]}],',
    '  "relationships": [{"from": "...", "to": "...", "now": "...", "facts": ["..."]}]',
    '}',
    '',
    `history: what happened in the newest messages that will matter later, in the order it happened. At most ${LIMITS.history} entries, each one sentence of at most ${LIMITS.historyChars} characters, in the past tense, naming who did what. Leave out small talk, and anything the history on record already says.`,
    '',
    `canon: lasting facts about the world, and about people, places, things and groups that are NOT in the list of Workshop characters. One entry for each name, at most ${LIMITS.canon} entries. "kind" is one of: ${CANON_KINDS.join(', ')}. "keys" are one to ${LIMITS.keys} names or words that would come up in the story when the entry matters; for a person, a place or a thing, its name. "text" is everything established about it, at most ${LIMITS.canonChars} characters. When the name is already on record, write its whole text again with what changed, and keep what is still true.`,
    '',
    `characters: new lasting facts about the Workshop characters, and only about them. Each fact is one sentence of at most ${MAX_FACT} characters that names the character and will stay true: something that happened to them, something they did, learned, gained or lost, or a lasting change in them. Not a passing mood, not what they are doing right now, and nothing already on record for them. At most ${LIMITS.facts} facts for each character.`,
    '',
    `relationships: only for two Workshop characters who dealt with each other in the newest messages, one entry for each side whose view of the other changed. "now" is how "from" stands with "to" at the end of these messages, in one or two sentences of at most ${MAX_NOW} characters; leave "now" out when what is on record still holds. "facts" are new things that happened between the two, each one sentence of at most ${MAX_FACT} characters, at most ${LIMITS.between}. Spell both names exactly as the list does.`,
    '',
    'Record only what the messages show or say. Do not guess, do not invent, and do not carry the story on. A list with nothing to add is an empty list.',
].join('\n');

const bullets = (list, indent = '') => list.map(t => `${indent}- ${t}`).join('\n');

/** One Workshop character as the request shows them, with what is on record. */
function personBlock(p) {
    const head = `${p.name}${p.aliases && p.aliases.length ? ` (also called ${p.aliases.join(', ')})` : ''}${p.player ? ' (played by the user)' : ''}`;
    const lines = [head];
    lines.push(p.facts.length ? `  On record:\n${bullets(p.facts, '  ')}` : '  On record: nothing yet.');
    for (const w of p.with) {
        lines.push(`  With ${w.name}: ${w.now || 'nothing on record about how they stand now.'}`);
        if (w.facts.length) lines.push(bullets(w.facts, '    '));
    }
    return lines.join('\n');
}

/**
 * What a pass is asked: { system, prompt }.
 * @param {object} what
 * @param {string} what.story    the story's name
 * @param {string} what.chapter  the chapter's name
 * @param {{ name: string, aliases: string[], player: boolean, facts: string[], with: { name: string, now: string, facts: string[] }[] }[]} what.people
 *        the Workshop characters in these messages, with what is on record for each
 * @param {{ history: string[], touched: { name: string, text: string }[], names: string[] }} what.known  what the story's Canon book holds
 * @param {{ name: string, text: string }[]} what.lines  the messages (linesOf)
 */
export function buildRequest({ story = '', chapter = '', people = [], known = { history: [], touched: [], names: [] }, lines = [] }) {
    const parts = [];
    parts.push(`STORY: ${story || 'Untitled story'}\nCHAPTER: ${chapter || 'Untitled chapter'}`);
    parts.push(people.length
        ? `WORKSHOP CHARACTERS IN THESE MESSAGES\n${people.map(personBlock).join('\n')}`
        : 'WORKSHOP CHARACTERS IN THESE MESSAGES\nNone. Leave "characters" and "relationships" empty.');
    const record = [];
    if (known.history.length) record.push(`History so far, the latest last:\n${bullets(known.history)}`);
    if (known.touched.length) record.push(`Canon entries these messages touch:\n${bullets(known.touched.map(e => `${e.name}: ${e.text}`))}`);
    if (known.names.length) record.push(`Other names on record (spell a name the same way when you mean the same thing): ${known.names.join('; ')}`);
    parts.push(`ALREADY ON RECORD\n${record.length ? record.join('\n') : 'Nothing yet.'}`);
    parts.push(`THE NEWEST MESSAGES\n${lines.map(l => `${l.name}: ${l.text}`).join('\n\n')}`);
    parts.push('Answer with the JSON object only.');
    return { system: SYSTEM, prompt: parts.join('\n\n') };
}

// ─── Reading the answer ────────────────────────────────────────────────────

/**
 * The JSON object in a model's answer, or null. Looks past words and code
 * fences round it, forgives a comma before a closing bracket, and when
 * the answer was cut short keeps what was whole.
 */
export function readJson(answer) {
    const text = String(answer ?? '');
    const start = text.indexOf('{');
    if (start < 0) return null;
    const stack = [];
    let inString = false;
    let escaped = false;
    let safe = -1;          // the place after the last whole value inside the outermost object
    let safeStack = '';
    let end = -1;
    for (let i = start; i < text.length; i++) {
        const ch = text[i];
        if (inString) {
            if (escaped) escaped = false;
            else if (ch === '\\') escaped = true;
            else if (ch === '"') { inString = false; if (stack[stack.length - 1] === ']') { safe = i + 1; safeStack = stack.join(''); } }
            continue;
        }
        if (ch === '"') inString = true;
        else if (ch === '{') stack.push('}');
        else if (ch === '[') stack.push(']');
        else if (ch === '}' || ch === ']') {
            if (stack.pop() !== ch) return null;
            if (!stack.length) { end = i + 1; break; }
            safe = i + 1;
            safeStack = stack.join('');
        }
    }
    const tidy = (s) => s.replace(/,\s*([}\]])/g, '$1');
    const parse = (s) => { try { const v = JSON.parse(tidy(s)); return isObj(v) ? v : null; } catch { return null; } };
    if (end > 0) return parse(text.slice(start, end));
    if (safe < 0) return null;
    // Cut short: close what was open after the last whole value.
    return parse(text.slice(start, safe) + safeStack.split('').reverse().join(''));
}

const list = (v) => (Array.isArray(v) ? v : []);
const texts = (v, max, chars) => {
    const out = [];
    for (const t of list(v)) {
        const s = clip(typeof t === 'string' ? t : '', chars);
        if (s && !out.includes(s)) out.push(s);
        if (out.length >= max) break;
    }
    return out;
};

/** A keyword a canon entry is found by: a plain name or word, never a pattern. */
function keyOf(v) {
    const k = oneLine(v).replace(/^\/+|\/+[a-z]*$/gi, '').slice(0, 60).trim();
    return k.length >= 2 ? k : '';
}

/**
 * A pass's answer, made safe: { history, canon, characters, relationships }
 * with names as the model wrote them, or null when there is no JSON object
 * in it. Anything over a limit is left out or cut at a word, never mid-word.
 *
 *   history:        [text]
 *   canon:          [{ name, kind, keys, text }]
 *   characters:     [{ name, facts: [text] }]
 *   relationships:  [{ from, to, now, facts: [text] }]
 */
export function readAnswer(answer) {
    const raw = readJson(answer);
    if (!raw) return null;
    const canon = [];
    for (const c of list(raw.canon)) {
        if (!isObj(c)) continue;
        const name = oneLine(c.name).slice(0, 80);
        const text = clip(typeof c.text === 'string' ? c.text : '', LIMITS.canonChars);
        if (!name || !text || canon.some(x => x.name.toLowerCase() === name.toLowerCase())) continue;
        const keys = [];
        for (const k of [...list(c.keys), ...(typeof c.keys === 'string' ? c.keys.split(',') : [])]) {
            const key = keyOf(k);
            if (key && !keys.some(x => x.toLowerCase() === key.toLowerCase())) keys.push(key);
            if (keys.length >= LIMITS.keys) break;
        }
        canon.push({ name, kind: CANON_KINDS.includes(c.kind) ? c.kind : 'fact', keys, text });
        if (canon.length >= LIMITS.canon) break;
    }
    const characters = [];
    for (const c of list(raw.characters)) {
        if (!isObj(c)) continue;
        const name = oneLine(c.name).slice(0, 80);
        const facts = texts(c.facts, LIMITS.facts, MAX_FACT);
        if (name && facts.length) characters.push({ name, facts });
    }
    const relationships = [];
    for (const r of list(raw.relationships)) {
        if (!isObj(r)) continue;
        const from = oneLine(r.from).slice(0, 80);
        const to = oneLine(r.to).slice(0, 80);
        const now = clip(typeof r.now === 'string' ? r.now : '', MAX_NOW);
        const facts = texts(r.facts, LIMITS.between, MAX_FACT);
        if (from && to && (now || facts.length)) relationships.push({ from, to, now, facts });
    }
    return { history: texts(raw.history, LIMITS.history, LIMITS.historyChars), canon, characters, relationships };
}
