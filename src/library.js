/**
 * The character library (the Workshop): every character, player or NPC,
 * shared by all worlds. Each has its own id, so names never collide.
 *
 * Pure data and functions, no SillyTavern. Kept in one file
 * (dwe-characters.json); portraits are separate image files named by the
 * character's id.
 */

export const KINDS = Object.freeze(['player', 'npc']);
export const LIBRARY_FILE = 'dwe-characters.json';
export const MAX_DESCRIPTION = 4000;

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const text = (v, max) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const longText = (v, max) => (typeof v === 'string' ? v.replace(/\r\n/g, '\n').trim().slice(0, max) : '');
const time = (v) => (Number.isFinite(v) && v > 0 ? v : 0);
const ID = /^char_[a-z0-9]{4,32}$/;
const COLOR = /^#[0-9a-f]{6}$/i;
const PORTRAIT = /^dwe-portrait-char_[a-z0-9]{4,32}-\d+\.(png|jpe?g|webp|gif)$/i;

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
        pronouns: text(raw.pronouns, 40),
        description: longText(raw.description, MAX_DESCRIPTION),
        color: COLOR.test(raw.color || '') ? raw.color.toLowerCase() : '',
        portrait: PORTRAIT.test(raw.portrait || '') ? raw.portrait : '',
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
    return { v: 1, characters };
}

export const emptyLibrary = () => ({ v: 1, characters: [] });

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
    const ext = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' }[type];
    if (!ext || !ID.test(characterId)) return '';
    return `dwe-portrait-${characterId}-${Math.floor(now)}.${ext}`;
}
