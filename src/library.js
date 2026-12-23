/**
 * The character library (the Workshop): every character, player or NPC,
 * shared by all worlds. Each has its own id, so names never collide.
 *
 * Pure data and functions, no SillyTavern. Kept in one file
 * (dwe-characters.json); portraits are separate image files named by the
 * character's id.
 */

import { normalizeVoice } from './voices.js';
import { normalizeAttributes, normalizeSheet, pruneSheet } from './stats.js';
import { bookIds } from './model.js';
import { normalizePersonality, quotesOfRecord } from './personality.js';
import { normalizeLoras } from './imageGen.js';

export const KINDS = Object.freeze(['player', 'npc']);
export const LIBRARY_FILE = 'dwe-characters.json';
export const MAX_DESCRIPTION = 8000;
export const MAX_APPEARANCE = 2000;
export const MAX_ALIASES = 12;

/**
 * What a campaign's version of a character has a copy of its own of
 * (src/versions.js). Every other field is the same in every version. A
 * field named here is per version; one left out is shared.
 */
export const VERSIONED = Object.freeze(['portrait', 'expressions', 'description', 'appearance', 'loras', 'personality', 'quotes', 'voice']);
export const MAX_VERSIONS = 40;

/**
 * The moods a character can have a picture for, to start with: the
 * emotion labels SillyTavern's expression classifier uses, so pictures
 * made for it fit. A character can have others too.
 */
export const EXPRESSION_LABELS = Object.freeze([
    'neutral', 'joy', 'amusement', 'excitement', 'love', 'desire', 'caring', 'admiration', 'approval', 'gratitude',
    'optimism', 'pride', 'relief', 'curiosity', 'realization', 'surprise', 'confusion', 'nervousness', 'embarrassment',
    'fear', 'sadness', 'grief', 'remorse', 'disappointment', 'disapproval', 'annoyance', 'anger', 'disgust',
]);
export const MAX_EXPRESSIONS = 60;

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const text = (v, max) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const longText = (v, max) => (typeof v === 'string' ? v.replace(/\r\n/g, '\n').trim().slice(0, max) : '');
const time = (v) => (Number.isFinite(v) && v > 0 ? v : 0);
const ID = /^char_[a-z0-9]{4,32}$/;
const CAMPAIGN = /^c_[a-z0-9]{4,32}$/;
const WORLD = /^w_[a-z0-9]{4,32}$/;
const COLOR = /^#[0-9a-f]{6}$/i;
const PORTRAIT = /^dwe-portrait-char_[a-z0-9]{4,32}-\d+\.(png|jpe?g|webp|gif)$/i;
const LABEL = /^[a-z0-9_-]{1,32}$/;
const EXT = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' };

/** A mood's label as stored: "Smug Grin" → "smug_grin"; '' when nothing usable is left. */
export function expressionLabel(v) {
    const label = String(v || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 32);
    return LABEL.test(label) ? label : '';
}

function normalizeAliases(list, name) {
    const out = [];
    const seen = new Set([String(name || '').toLowerCase()]);
    for (const a of Array.isArray(list) ? list : []) {
        const alias = text(a, 60);
        if (!alias || seen.has(alias.toLowerCase())) continue;
        seen.add(alias.toLowerCase());
        out.push(alias);
        if (out.length >= MAX_ALIASES) break;
    }
    return out;
}

/** Aliases typed as "Jackie, The Courier". */
export const aliasesFromText = (textValue) => String(textValue || '').split(',').map(a => a.trim()).filter(Boolean);

/** How a character's lines in Doom Scroll are filled (the field is still called `bubble` in saved files). Empty colours mean "work it out from the dialogue colour". */
function normalizeBubble(raw) {
    const r = isObj(raw) ? raw : {};
    const color = (v) => (COLOR.test(v || '') ? v.toLowerCase() : '');
    return { fill: r.fill === true, fillColor: color(r.fillColor), inkColor: color(r.inkColor) };
}

/** Mood pictures: { label: file name }, only files that belong to this character. */
function normalizeExpressions(raw, id) {
    const out = {};
    const mine = new RegExp(`^dwe-expr-${id}-[a-z0-9_-]{1,32}-\\d+\\.(png|jpe?g|webp|gif)$`, 'i');
    for (const [label, file] of Object.entries(isObj(raw) ? raw : {}).sort(([a], [b]) => a.localeCompare(b))) {
        if (!LABEL.test(label) || typeof file !== 'string' || !mine.test(file)) continue;
        out[label] = file;
        if (Object.keys(out).length >= MAX_EXPRESSIONS) break;
    }
    return out;
}

/** The relationship text DES kept for each of the player's characters: [{ player, relationship, description }]. */
function normalizeSides(raw) {
    const sides = [];
    for (const w of Array.isArray(raw) ? raw : []) {
        if (!isObj(w)) continue;
        const side = { player: text(w.player, 80), relationship: text(w.relationship, 200), description: longText(w.description, MAX_DESCRIPTION) };
        if (side.player && (side.relationship || side.description)) sides.push(side);
        if (sides.length >= 12) break;
    }
    return sides;
}

/**
 * What came with a character brought over from another app, kept as it
 * was until Dooms World Engine has its own home for it (relationships,
 * the lorebook link). `key` is how a second import knows the character
 * is already here; `pending` means its pictures are still to be copied.
 */
function normalizeImported(raw) {
    if (!isObj(raw) || raw.from !== 'des') return null;
    const key = typeof raw.key === 'string' ? raw.key.trim().slice(0, 140) : '';
    if (!key) return null;
    return {
        from: 'des',
        key,
        name: text(raw.name, 80),
        lorebook: text(raw.lorebook, 120),
        relationship: text(raw.relationship, 200),
        with: normalizeSides(raw.with),
        pending: raw.pending === true,
        at: time(raw.at),
    };
}

/**
 * The same for one campaign's version brought over from DES: which DES
 * campaign it was the version for (`campaign`, DES's own id for it, and
 * its `name` there), and the relationship text that version carried.
 */
function normalizeVersionImported(raw) {
    if (!isObj(raw) || raw.from !== 'des') return null;
    const campaign = typeof raw.campaign === 'string' ? raw.campaign.trim().slice(0, 140) : '';
    if (!campaign) return null;
    return {
        from: 'des',
        campaign,
        name: text(raw.name, 80),
        relationship: text(raw.relationship, 200),
        with: normalizeSides(raw.with),
        pending: raw.pending === true,
        at: time(raw.at),
    };
}

/**
 * A character's versions for campaigns: at most one for a campaign, each
 * with its own copy of the VERSIONED fields, read the way the character's
 * own are. `world` is the world that campaign is in. `lorebooks` is not
 * a copy like the VERSIONED fields: null (the start) means the version
 * uses Base's books, and a list means it uses those in their place.
 */
function normalizeVersions(raw, id) {
    const out = [];
    const seen = new Set();
    for (const v of Array.isArray(raw) ? raw : []) {
        if (!isObj(v) || !CAMPAIGN.test(v.campaign) || seen.has(v.campaign)) continue;
        const read = normalizeCharacter({ ...v, id, versions: null });
        if (!read) continue;
        seen.add(v.campaign);
        const version = { campaign: v.campaign, world: WORLD.test(v.world) ? v.world : '' };
        for (const field of VERSIONED) version[field] = read[field];
        version.lorebooks = Array.isArray(v.lorebooks) ? bookIds(v.lorebooks) : null;    // the version's own books, used in that campaign in place of Base's; null: Base's
        out.push({ ...version, imported: normalizeVersionImported(v.imported), createdAt: time(v.createdAt), updatedAt: time(v.updatedAt) });
        if (out.length >= MAX_VERSIONS) break;
    }
    return out;
}

export function newCharacterId(random = Math.random) {
    let s = '';
    for (let i = 0; i < 10; i++) s += Math.floor(random() * 36).toString(36);
    return `char_${s}`;
}

export function normalizeCharacter(raw) {
    if (!isObj(raw) || !ID.test(raw.id)) return null;
    return {
        id: raw.id,
        kind: KINDS.includes(raw.kind) ? raw.kind : 'npc',
        name: text(raw.name, 80),
        aliases: normalizeAliases(raw.aliases, raw.name),    // other names they go by
        pronouns: text(raw.pronouns, 40),
        description: longText(raw.description, MAX_DESCRIPTION),    // who they are: what the AI is told
        appearance: longText(raw.appearance, MAX_APPEARANCE),      // how they look, for pictures of them
        loras: normalizeLoras(raw.loras),                           // the LoRAs a picture of them is made with: [{ name, strength }] (src/imageGen.js)
        personality: normalizePersonality(raw.personality),         // how they are, in short: told to the narrator while they are in the scene
        quotes: quotesOfRecord(raw),                                // things they would say (an older record's example lines, `dialogue`, are read as these)
        color: COLOR.test(raw.color || '') ? raw.color.toLowerCase() : '',
        bubble: normalizeBubble(raw.bubble),
        portrait: PORTRAIT.test(raw.portrait || '') ? raw.portrait : '',
        expressions: normalizeExpressions(raw.expressions, raw.id),
        voice: normalizeVoice(raw.voice),
        stats: normalizeSheet(raw.stats),
        lorebooks: bookIds(raw.lorebooks),    // their own books, used in any chapter they play in
        imported: normalizeImported(raw.imported),
        versions: normalizeVersions(raw.versions, raw.id),    // one campaign's own take on them, each (src/versions.js)
        createdAt: time(raw.createdAt),
        updatedAt: time(raw.updatedAt),
    };
}

export function normalizeLibrary(raw) {
    const seen = new Set();
    const characters = [];
    for (const c of isObj(raw) && Array.isArray(raw.characters) ? raw.characters : []) {
        const n = normalizeCharacter(c);
        if (!n || seen.has(n.id)) continue;
        seen.add(n.id);
        characters.push(n);
    }
    return { v: 1, characters, attributes: normalizeAttributes(isObj(raw) ? raw.attributes : []) };    // attributes: the stat list (src/stats.js)
}

export const emptyLibrary = () => ({ v: 1, characters: [], attributes: [] });

/** The library with a new stat list; every sheet drops what the new list no longer has. */
export function setAttributes(library, attributes) {
    const list = normalizeAttributes(attributes);
    return { ...library, attributes: list, characters: library.characters.map(c => ({ ...c, stats: pruneSheet(c.stats, list) })) };
}

/** The library with a new character; { library, character }. */
export function addCharacter(library, { name, kind = 'npc' }, now = Date.now(), random = Math.random) {
    const character = normalizeCharacter({ id: newCharacterId(random), kind, name, createdAt: now, updatedAt: now });
    return { library: { ...library, characters: [...library.characters, character] }, character };
}

/** The library with one character's fields changed (only the fields given). The same library back when the id isn't there. */
export function updateCharacter(library, id, fields, now = Date.now()) {
    let hit = false;
    const characters = library.characters.map(c => {
        if (c.id !== id) return c;
        const next = normalizeCharacter({ ...c, ...fields, id: c.id, createdAt: c.createdAt, updatedAt: now });
        if (!next) return c;
        hit = true;
        return next;
    });
    return hit ? { ...library, characters } : library;
}

export function removeCharacter(library, id) {
    const characters = library.characters.filter(c => c.id !== id);
    return characters.length === library.characters.length ? library : { ...library, characters };
}

export const findCharacter = (library, id) => (library ? library.characters.find(c => c.id === id) || null : null);

/** Players first, then NPCs, each by name. */
export function sortedCharacters(library) {
    return library.characters.slice().sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'player' ? -1 : 1)
        || (a.name || '').localeCompare(b.name || '') || a.id.localeCompare(b.id));
}

/** A portrait's file name: the character's id and a version, so a new picture never shows an old cached one. */
export function portraitFileName(characterId, type, now = Date.now()) {
    const ext = EXT[type];
    if (!ext || !ID.test(characterId)) return '';
    return `dwe-portrait-${characterId}-${Math.floor(now)}.${ext}`;
}

/** A mood picture's file name, by the character's id, the mood and a version. */
export function expressionFileName(characterId, label, type, now = Date.now()) {
    const ext = EXT[type];
    if (!ext || !ID.test(characterId) || !LABEL.test(label)) return '';
    return `dwe-expr-${characterId}-${label}-${Math.floor(now)}.${ext}`;
}

/** The moods to show for a character: the usual ones, then any others they have a picture for. */
export function expressionLabelsOf(character) {
    const extra = Object.keys(character.expressions).filter(l => !EXPRESSION_LABELS.includes(l)).sort();
    return [...EXPRESSION_LABELS, ...extra];
}

/** Every file a character owns (the portrait and mood pictures of every version), each once, for cleaning up after a delete. */
export function filesOf(character) {
    const files = [character, ...(character.versions || [])].flatMap(v => [v.portrait, ...Object.values(v.expressions || {})]);
    return [...new Set(files.filter(Boolean))];
}
