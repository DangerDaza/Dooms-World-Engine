/**
 * What a character carries with them: lasting facts about them, and how
 * they stand with other characters. A memory pass adds to it as chapters
 * are played (src/memoryRun.js), the person can change any of it in the
 * Workshop, and it is told to the AI whenever the character is in the
 * scene.
 *
 * It is kept with the character but not on the character's record: each
 * character has a file of their own (dwe-memory-<character id>.json,
 * src/memoryStore.js), so the library file stays small and a pass never
 * writes it.
 *
 * A character's memory is in parts, one for each campaign they have a
 * history in: what happens in one campaign carries between that
 * campaign's stories and stays out of the others, the way a character
 * has a version for each campaign. Which part a chapter reads and writes
 * is `memoryScopeOf(play)`, and only that: answering '' there for every
 * chapter gives a character one history everywhere, with nothing moved.
 *
 * A relationship is one-sided: how this character stands with another,
 * named by the other's id. The other side is in the other's file.
 *
 * Pure data and functions, no SillyTavern.
 */

import { newId } from './model.js';

export const MAX_FACT = 240;             // one fact, in characters
export const MAX_NOW = 320;              // how one character stands with another
export const MAX_FACTS = 150;            // facts kept in one part
export const MAX_BETWEEN = 30;           // facts kept for one relationship
export const MAX_RELATIONS = 200;
export const MAX_PARTS = 60;
export const MAX_LABEL = 160;
/** How much of one character's memory a prompt carries, in characters. */
export const TELL_BUDGET = 1400;
/** How many of a relationship's facts a prompt carries, the newest. */
export const TELL_BETWEEN = 3;

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const time = (v) => (Number.isFinite(v) && v > 0 ? v : 0);
const oneLine = (v) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');
const CHARACTER = /^char_[a-z0-9]{4,32}$/;
const FACT = /^mf_[a-z0-9]{4,32}$/;
const SCOPE = /^c_[a-z0-9]{4,32}$/;
const SOURCE = { w: /^w_[a-z0-9]{4,32}$/, c: /^c_[a-z0-9]{4,32}$/, s: /^s_[a-z0-9]{4,32}$/, ch: /^ch_[a-z0-9]{4,32}$/ };

export const isCharacterId = (id) => typeof id === 'string' && CHARACTER.test(id);
export const memoryFileName = (characterId) => `dwe-memory-${characterId}.json`;

/**
 * Which part of a character's memory the chapter in play reads and
 * writes: its campaign's. ('' is the part that belongs to no campaign.)
 */
export const memoryScopeOf = (play) => (play && play.campaign && SCOPE.test(play.campaign.id || '') ? play.campaign.id : '');
export const isScope = (scope) => scope === '' || (typeof scope === 'string' && SCOPE.test(scope));

/**
 * Text cut to `max` characters at the end of a sentence or of a word,
 * never inside a word. A cut that leaves a sentence unfinished ends in "…".
 */
export function clip(value, max) {
    const s = oneLine(value);
    if (s.length <= max) return s;
    const head = s.slice(0, max);
    const stop = Math.max(head.lastIndexOf('. '), head.lastIndexOf('! '), head.lastIndexOf('? '));
    if (stop >= max / 2) return head.slice(0, stop + 1);
    const room = head.slice(0, max - 1);
    const space = room.lastIndexOf(' ');
    return `${(space >= max / 2 ? room.slice(0, space) : room).replace(/[\s,;:.-]+$/, '')}…`;
}

const textKey = (v) => oneLine(v).toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** Two texts say the same thing when their letters and digits match. */
export const sameText = (a, b) => textKey(a) === textKey(b);

/** A sentence with its full stop. */
const sentence = (s) => (/[.!?…"'”’)\]]$/.test(s) ? s : `${s}.`);

function normalizeSource(raw) {
    const r = isObj(raw) ? raw : {};
    const out = {};
    for (const [k, shape] of Object.entries(SOURCE)) out[k] = typeof r[k] === 'string' && shape.test(r[k]) ? r[k] : '';
    return out;
}

/**
 * One fact: { id, text, at, by, src, label }. `by` is who wrote it: a
 * memory 'pass', or 'you'. `src` is the chapter it came from, by ids, and
 * `label` what that story and chapter were called then, for showing.
 */
export function normalizeFact(raw) {
    if (!isObj(raw) || typeof raw.id !== 'string' || !FACT.test(raw.id)) return null;
    const text = clip(raw.text, MAX_FACT);
    if (!text) return null;
    return { id: raw.id, text, at: time(raw.at), by: raw.by === 'you' ? 'you' : 'pass', src: normalizeSource(raw.src), label: oneLine(raw.label).slice(0, MAX_LABEL) };
}

function factList(raw, max) {
    const seen = new Set();
    const out = [];
    for (const f of Array.isArray(raw) ? raw : []) {
        const n = normalizeFact(f);
        if (!n || seen.has(n.id)) continue;
        seen.add(n.id);
        out.push(n);
    }
    return out.slice(-max);
}

/** How this character stands with one other: { to, now, nowAt, nowBy, facts }. */
function normalizeRelation(raw) {
    if (!isObj(raw) || !isCharacterId(raw.to)) return null;
    const now = clip(raw.now, MAX_NOW);
    const facts = factList(raw.facts, MAX_BETWEEN);
    if (!now && !facts.length) return null;
    return { to: raw.to, now, nowAt: time(raw.nowAt), nowBy: raw.nowBy === 'you' ? 'you' : 'pass', facts };
}

// ─── A part: one campaign's share of a character's memory ──────────────────

/**
 * A part: { scope, world, label, facts, relations }. `scope` is the
 * campaign's id ('' for the part that belongs to none), `world` the
 * campaign's world, and `label` what the campaign was called when the
 * part was last written, for showing it when its world can't be read.
 */
export const emptyPart = (scope = '') => ({ scope, world: '', label: '', facts: [], relations: [] });

function normalizePart(raw, owner) {
    if (!isObj(raw) || !isScope(raw.scope)) return null;
    const seen = new Set();
    const relations = [];
    for (const rel of Array.isArray(raw.relations) ? raw.relations : []) {
        const n = normalizeRelation(rel);
        if (!n || seen.has(n.to) || n.to === owner) continue;    // nobody has a relationship with themselves
        seen.add(n.to);
        relations.push(n);
        if (relations.length >= MAX_RELATIONS) break;
    }
    return {
        scope: raw.scope,
        world: typeof raw.world === 'string' && SOURCE.w.test(raw.world) ? raw.world : '',
        label: oneLine(raw.label).slice(0, MAX_LABEL),
        facts: factList(raw.facts, MAX_FACTS),
        relations,
    };
}

export const isEmptyPart = (part) => !part || (!part.facts.length && !part.relations.length);
export const relationWith = (part, to) => (part ? part.relations.find(r => r.to === to) || null : null);

/**
 * New facts from `texts`, leaving out any the list already has (the same
 * letters, whatever the punctuation). `meta` is { by, src, label }. When
 * the list is full, the oldest facts a pass wrote make room; yours stay.
 */
function withFacts(list, texts, meta, max, now, random) {
    const facts = list.slice();
    const added = [];
    for (const t of Array.isArray(texts) ? texts : []) {
        const text = clip(t, MAX_FACT);
        if (!text || facts.some(f => sameText(f.text, text))) continue;
        const fact = normalizeFact({ id: newId('mf', random), text, at: now, by: meta.by, src: meta.src, label: meta.label });
        facts.push(fact);
        added.push(fact);
    }
    while (facts.length > max) {
        const i = facts.findIndex(f => f.by !== 'you' && !added.includes(f));
        facts.splice(i >= 0 ? i : 0, 1);
    }
    return { facts, added: added.filter(f => facts.includes(f)) };
}

/** The part with new facts about the character; { part, added }. The same part back when nothing was new. */
export function addFacts(part, texts, meta = {}, now = Date.now(), random = Math.random) {
    const r = withFacts(part.facts, texts, meta, MAX_FACTS, now, random);
    return r.added.length ? { part: { ...part, facts: r.facts }, added: r.added } : { part, added: [] };
}

function withRelation(part, to, change) {
    if (!isCharacterId(to)) return part;
    const had = relationWith(part, to);
    const next = normalizeRelation(change(had || { to, now: '', nowAt: 0, nowBy: 'pass', facts: [] }));
    if (!next) return had ? { ...part, relations: part.relations.filter(r => r.to !== to) } : part;
    if (had && JSON.stringify(next) === JSON.stringify(had)) return part;
    return { ...part, relations: had ? part.relations.map(r => (r.to === to ? next : r)) : [...part.relations, next].slice(-MAX_RELATIONS) };
}

/** The part with how the character stands with `to` set to `text`. An empty text, with no facts between them, takes the relationship away. */
export function setStanding(part, to, text, by = 'pass', now = Date.now()) {
    const clean = clip(text, MAX_NOW);
    return withRelation(part, to, (r) => (clean === r.now ? r : { ...r, now: clean, nowAt: now, nowBy: by === 'you' ? 'you' : 'pass' }));
}

/** The part with new facts about what happened between the character and `to`; { part, added }. */
export function addBetween(part, to, texts, meta = {}, now = Date.now(), random = Math.random) {
    let added = [];
    const next = withRelation(part, to, (r) => {
        const w = withFacts(r.facts, texts, meta, MAX_BETWEEN, now, random);
        added = w.added;
        return added.length ? { ...r, facts: w.facts } : r;
    });
    return { part: next, added: next === part ? [] : added };
}

/** Where a fact is in a part: { fact, to } (`to` is '' for a fact about the character alone), or null. */
export function findFact(part, factId) {
    const own = part.facts.find(f => f.id === factId);
    if (own) return { fact: own, to: '' };
    for (const r of part.relations) {
        const f = r.facts.find(x => x.id === factId);
        if (f) return { fact: f, to: r.to };
    }
    return null;
}

/** The part with one fact reworded, wherever it is. It is yours from then on. The same part back when it isn't there or the text is empty. */
export function editFact(part, factId, text) {
    const clean = clip(text, MAX_FACT);
    const at = findFact(part, factId);
    if (!clean || !at || at.fact.text === clean) return part;
    const reword = (f) => (f.id === factId ? { ...f, text: clean, by: 'you' } : f);
    if (!at.to) return { ...part, facts: part.facts.map(reword) };
    return withRelation(part, at.to, (r) => ({ ...r, facts: r.facts.map(reword) }));
}

/** The part without one fact, wherever it is. */
export function removeFact(part, factId) {
    const at = findFact(part, factId);
    if (!at) return part;
    if (!at.to) return { ...part, facts: part.facts.filter(f => f.id !== factId) };
    return withRelation(part, at.to, (r) => ({ ...r, facts: r.facts.filter(f => f.id !== factId) }));
}

/** The part without anything about `to`. */
export function removeRelation(part, to) {
    const relations = part.relations.filter(r => r.to !== to);
    return relations.length === part.relations.length ? part : { ...part, relations };
}

// ─── A character's whole memory: its parts ─────────────────────────────────

export const emptyMemory = (id) => ({ v: 1, id, parts: [], updatedAt: 0 });

/** A character's memory as its file holds it, made safe; null for an id that isn't a character's. Parts with nothing in them are dropped. */
export function normalizeMemory(raw, id) {
    if (!isCharacterId(id)) return null;
    const r = isObj(raw) ? raw : {};
    const seen = new Set();
    const parts = [];
    for (const p of Array.isArray(r.parts) ? r.parts : []) {
        const n = normalizePart(p, id);
        if (!n || seen.has(n.scope) || isEmptyPart(n)) continue;
        seen.add(n.scope);
        parts.push(n);
        if (parts.length >= MAX_PARTS) break;
    }
    return { v: 1, id, parts, updatedAt: time(r.updatedAt) };
}

export const isEmptyMemory = (memory) => !memory || !memory.parts.length;

/** One part of a memory; an empty one when the character has no history there yet. */
export const partOf = (memory, scope) => (memory && memory.parts.find(p => p.scope === scope)) || emptyPart(scope);

/**
 * The memory with one part changed: `change(part)` answers the part as it
 * should be, or the same one for nothing to do. `place` ({ world, label })
 * says where the part belongs, when that is known. The same memory back
 * when nothing changed.
 */
export function withPart(memory, scope, change, place = null, now = Date.now()) {
    if (!isScope(scope)) return memory;
    const old = partOf(memory, scope);
    let next = change(old);
    if (!next || next === old) return memory;
    if (place) next = { ...next, world: place.world || next.world, label: place.label || next.label };
    const clean = normalizePart({ ...next, scope }, memory.id);
    const others = memory.parts.filter(p => p.scope !== scope);
    const had = others.length !== memory.parts.length;
    const parts = isEmptyPart(clean) ? others : had ? memory.parts.map(p => (p.scope === scope ? clean : p)) : [...memory.parts, clean];
    return { ...memory, parts, updatedAt: now };
}

/** Where a fact is in a whole memory: { scope, fact, to }, or null. */
export function locateFact(memory, factId) {
    for (const p of memory ? memory.parts : []) {
        const at = findFact(p, factId);
        if (at) return { scope: p.scope, ...at };
    }
    return null;
}

/** The memory without anything, in any part, about the character `to` (who was deleted). */
export function forget(memory, to, now = Date.now()) {
    let next = memory;
    for (const p of memory.parts) next = withPart(next, p.scope, (part) => removeRelation(part, to), null, now);
    return next;
}

// ─── What came over from DES ───────────────────────────────────────────────

/** What one set of DES's notes (a character's, or one of their versions') says of `other`, as one line, or ''. */
function standingIn(im, other) {
    if (!im) return '';
    const names = [other.name, ...(other.aliases || [])].map(n => oneLine(n).toLowerCase()).filter(Boolean);
    const side = (im.with || []).find(w => names.includes(oneLine(w.player).toLowerCase()));
    if (side) return clip([side.relationship, side.description].filter(Boolean).map(sentence).join(' '), MAX_NOW);
    return other.kind === 'player' && im.relationship ? clip(im.relationship, MAX_NOW) : '';
}

/**
 * How a character brought over from DES stood with `other` there, as one
 * line, or ''. DES kept a relationship with each player by the player's
 * name, and one more with "the player" in general. It stands in until a
 * pass or the person writes how they stand now.
 *
 * DES kept that text for each campaign's version of a character as well
 * (`versions[].imported`, src/library.js). So for the part of one
 * campaign (`scope`, its id) the version for that campaign is asked
 * first, and the character's own notes only when it says nothing of
 * `other`: memory is kept apart for each campaign, and what stands in
 * for it is too.
 */
export function importedStanding(character, other, scope = '') {
    if (!character || !other) return '';
    const version = scope ? (character.versions || []).find(v => v && v.campaign === scope) : null;
    return (version && standingIn(version.imported, other)) || standingIn(character.imported, other);
}

/** How `character` stands with `other` now: what the part says, or what came over from DES. { now, from: 'memory'|'des'|'' } */
export function standingWith(character, part, other) {
    const rel = relationWith(part, other.id);
    if (rel && rel.now) return { now: rel.now, from: 'memory' };
    const old = importedStanding(character, other, part ? part.scope : '');
    return old ? { now: old, from: 'des' } : { now: '', from: '' };
}

// ─── What the AI is told ───────────────────────────────────────────────────

/**
 * One character's memory as a prompt carries it, for a scene with
 * `others` in it: a line for each of the others they have something
 * with, then a line of what has happened to them (the newest facts are
 * the ones chosen, and they are read oldest first). The lines that matter
 * most come first, one thing to a line. '' when there is nothing to tell.
 *
 *     With Jack: Trusts him with her life. Jack took a blade meant for her.
 *     Their past: Lost her left eye in the cellar fight. Owns the Gilded Eel now.
 */
export function tellOf(character, part, others = [], opt = {}) {
    const { standing, past } = tellParts(character, part, others, opt);
    return [...standing, past].filter(Boolean).join('\n');
}

/**
 * The same, in its two halves, so each can be sent or left out by itself
 * when a prompt is short of room: { standing: the "With …" lines, past:
 * the "Their past: …" line or '' }. One budget covers both, and how they
 * stand with the others is paid first.
 */
export function tellParts(character, part, others = [], { budget = TELL_BUDGET } = {}) {
    const lines = [];
    let room = budget;
    for (const other of others) {
        if (!other || other.id === character.id) continue;
        const rel = relationWith(part, other.id);
        const { now } = standingWith(character, part, other);
        const between = rel ? rel.facts.slice(-TELL_BETWEEN).map(f => sentence(f.text)) : [];
        if (!now && !between.length) continue;
        const line = `With ${other.name || 'someone'}: ${[now ? sentence(now) : '', ...between].filter(Boolean).join(' ')}`;
        if (line.length > room && lines.length) break;
        lines.push(line);
        room -= line.length;
    }
    const past = [];
    for (const f of (part ? part.facts : []).slice().reverse()) {
        const s = sentence(f.text);
        if (s.length + 1 > room) break;
        past.unshift(s);
        room -= s.length + 1;
    }
    return { standing: lines, past: past.length ? `Their past: ${past.join(' ')}` : '' };
}
