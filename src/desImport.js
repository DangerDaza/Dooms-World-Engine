/**
 * Bringing Workshop characters over from Doom's Enhancement Suite (DES).
 * Pure: it reads DES's saved settings (data, never its code) and makes
 * library characters from them. Nothing is ever written back to DES.
 *
 * What DES keeps, as this reads it:
 * - The player's characters, each whole under `userCharacters[name]`.
 * - Other characters spread over stores keyed by name: characterInjection
 *   (description, dialogue, lorebook), characterAppearance, npcAvatars,
 *   npcAvatarsFullRes, characterVoices, characterAliases,
 *   characterRelationships, characterWith.
 * - A campaign can hold its own version of a character. While a campaign
 *   is active its versions sit in those stores, and the version for every
 *   campaign waits in `campaignBaseShadow[name]`. Other campaigns'
 *   versions are in `campaignProfiles[campaignId][name]`.
 * - Dialogue and bubble colours per chat (`chat_metadata.dooms_tracker`),
 *   with older ones in the settings.
 * - Stats in `attributes.list` and `characterAttributes['npc:Name']`.
 *
 * What comes across: the version for every campaign where there is one
 * (a campaign's own version only when that is all there is), with the
 * relationship text and lorebook link kept as they were under `imported`.
 * Knives, LoRAs, "played on these cards" and linked personas do not.
 */

import { newId } from './model.js';
import { normalizeCharacter, newCharacterId } from './library.js';
import { normalizeAttributes, pruneSheet, normalizeSheet, clampScore, DEFAULT_SCORE } from './stats.js';

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const str = (v) => (typeof v === 'string' ? v : '');
const lower = (v) => String(v || '').trim().toLowerCase();
const own = (obj, key) => isObj(obj) && Object.prototype.hasOwnProperty.call(obj, key);
const COLOR = /^#[0-9a-f]{6}$/i;

/** The value kept under a name, whatever its case. */
function byName(store, name) {
    if (!isObj(store)) return undefined;
    if (own(store, name)) return store[name];
    const want = lower(name);
    const key = Object.keys(store).find(k => lower(k) === want);
    return key === undefined ? undefined : store[key];
}

const DES_MARKS = ['userCharacters', 'characterInjection', 'npcAvatars', 'knownCharacters', 'characterColors', 'characterVoices', 'campaignProfiles'];

/**
 * DES's settings among SillyTavern's extension settings: { key, settings },
 * or null when DES has never been used here. Found by what it holds, since
 * its key follows the folder it was installed into.
 */
export function findDes(extensionSettings, ownKey = '') {
    let best = null;
    for (const [key, value] of Object.entries(isObj(extensionSettings) ? extensionSettings : {})) {
        if (key === ownKey || !isObj(value)) continue;
        const marks = DES_MARKS.filter(m => isObj(value[m])).length;
        if (marks < 2) continue;
        if (!best || marks > best.marks) best = { key, settings: value, marks };
    }
    return best ? { key: best.key, settings: best.settings } : null;
}

/** The slug DES files a skill's proficiency under. */
function slug(textValue) {
    return String(textValue || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
        .replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 24) || 'attr';
}

const FIELD_STORES = { injection: 'characterInjection', appearance: 'characterAppearance', avatar: 'npcAvatars', avatarFullRes: 'npcAvatarsFullRes', relationship: 'characterRelationships', voice: 'characterVoices', with: 'characterWith' };
const hasData = (p) => isObj(p) && Object.keys(FIELD_STORES).some(f => p[f] !== undefined && p[f] !== null && p[f] !== '');

/** One character's fields from the stores keyed by name. */
function liveProfile(des, name) {
    const p = {};
    for (const [field, store] of Object.entries(FIELD_STORES)) {
        const v = byName(des[store], name);
        if (v !== undefined) p[field] = v;
    }
    return p;
}

/** The version of a character to bring: the one for every campaign, else whichever campaign has one. */
function profileOf(des, name) {
    const shadow = byName(des.campaignBaseShadow, name);
    if (hasData(shadow)) return shadow;
    const live = liveProfile(des, name);
    if (hasData(live)) return live;
    for (const bucket of Object.values(isObj(des.campaignProfiles) ? des.campaignProfiles : {})) {
        const p = byName(bucket, name);
        if (hasData(p)) return p;
    }
    return live;
}

function voiceOf(ref, des) {
    if (!isObj(ref) || typeof ref.id !== 'string' || !ref.id) return null;
    const known = isObj(des.voices) && isObj(des.voices.customVoices) ? des.voices.customVoices[ref.id] : null;
    return { source: str(ref.source) || 'stock', id: ref.id, provider: str(ref.provider), note: str(ref.note), label: isObj(known) ? str(known.label) : '' };
}

function sidesOf(withStore) {
    return Object.entries(isObj(withStore) ? withStore : {})
        .filter(([, v]) => isObj(v))
        .map(([player, v]) => ({ player, relationship: str(v.relationship), description: str(v.description) }));
}

function sheetOf(des, key) {
    const stored = byName(des.characterAttributes, key);
    const scores = {};
    let profs = [];
    for (const [id, v] of Object.entries(isObj(stored) ? stored : {})) {
        if (id === '_prof') { profs = (Array.isArray(v) ? v : []).filter(x => typeof x === 'string' && x.includes(':')); continue; }
        const s = clampScore(v);
        if (s !== null && s !== DEFAULT_SCORE) scores[id] = s;
    }
    return { scores, profs };
}

function colourOf(des, chatMeta, name) {
    const chat = isObj(chatMeta) && isObj(chatMeta.dooms_tracker) ? chatMeta.dooms_tracker : {};
    const color = str(byName(chat.characterColors, name)) || str(byName(des.characterColors, name));
    const entry = byName(chat.bubbleFills, name) ?? byName(des.bubbleFills, name);
    const bubble = { fill: !!entry, fillColor: isObj(entry) ? str(entry.fill) : '', inkColor: isObj(entry) ? str(entry.ink) : '' };
    return { color, bubble };
}

/**
 * Everything worth bringing, in a neutral shape:
 * { attributes: [{ id, name, abbr, skills: [name] }], characters: [{ key, kind, name, … picture, sheet }] }
 * `picture` is where DES keeps the portrait (an address or a data: URL).
 */
export function readDes(des, chatMeta = null) {
    const characters = [];

    for (const [name, raw] of Object.entries(isObj(des.userCharacters) ? des.userCharacters : {})) {
        if (!name.trim() || !isObj(raw)) continue;
        const inj = isObj(raw.injection) ? raw.injection : {};
        characters.push({
            key: `user:${lower(name)}`,
            kind: 'player',
            name: name.trim(),
            aliases: [],
            pronouns: str(raw.pronouns),
            description: str(inj.description),
            dialogue: str(inj.dialogue),
            appearance: str(raw.appearance),
            color: str(raw.color),
            bubble: { fill: false, fillColor: '', inkColor: '' },
            picture: str(raw.avatarFullRes) || str(raw.avatar),
            voice: voiceOf(raw.voice, des),
            lorebook: str(inj.lorebook),
            relationship: '',
            with: [],
            sheet: sheetOf(des, `user:${name.trim()}`),
        });
    }

    const names = new Map();    // lower-case name → the name as DES spells it
    const note = (n) => { const k = lower(n); if (k && !names.has(k)) names.set(k, String(n).trim()); };
    for (const store of [...Object.values(FIELD_STORES), 'characterAliases', 'campaignBaseShadow']) Object.keys(isObj(des[store]) ? des[store] : {}).forEach(note);
    for (const bucket of Object.values(isObj(des.campaignProfiles) ? des.campaignProfiles : {})) Object.keys(isObj(bucket) ? bucket : {}).forEach(note);
    for (const k of Object.keys(isObj(des.characterAttributes) ? des.characterAttributes : {})) if (lower(k).startsWith('npc:')) note(k.slice(4));

    for (const name of names.values()) {
        const p = profileOf(des, name);
        const inj = isObj(p.injection) ? p.injection : {};
        const aliases = byName(des.characterAliases, name);
        const c = {
            key: `npc:${lower(name)}`,
            kind: 'npc',
            name,
            aliases: (Array.isArray(aliases) ? aliases : []).filter(a => typeof a === 'string'),
            pronouns: '',
            description: str(inj.description),
            dialogue: str(inj.dialogue),
            appearance: str(p.appearance),
            ...colourOf(des, chatMeta, name),
            picture: str(p.avatarFullRes) || str(p.avatar),
            voice: voiceOf(p.voice, des),
            lorebook: str(inj.lorebook),
            relationship: str(p.relationship),
            with: sidesOf(p.with),
            sheet: sheetOf(des, `npc:${name}`),
        };
        // A name DES only ever saw in a chat, with nothing written for it, is not a Workshop character.
        const written = c.description || c.dialogue || c.appearance || c.picture || c.voice || c.lorebook || c.relationship
            || c.aliases.length || c.with.length || Object.keys(c.sheet.scores).length || c.sheet.profs.length;
        if (written) characters.push(c);
    }

    const anySheet = characters.some(c => Object.keys(c.sheet.scores).length || c.sheet.profs.length);
    const list = isObj(des.attributes) && Array.isArray(des.attributes.list) ? des.attributes.list : [];
    const attributes = (anySheet || (isObj(des.attributes) && des.attributes.enabled === true) ? list : [])
        .filter(a => isObj(a) && typeof a.id === 'string' && a.id)
        .map(a => ({ id: a.id, name: str(a.name).trim() || a.id, abbr: str(a.abbr), skills: (Array.isArray(a.skills) ? a.skills : []).filter(s => typeof s === 'string' && s.trim()) }));

    return { attributes, characters };
}

/**
 * Which of the characters read from DES are new to the library, which are
 * here but still owed their pictures, and which are here without a
 * dialogue colour that DES now has one for (DES keeps colours per chat,
 * so a later run in another chat can fill those in).
 */
export function planImport(library, found) {
    const here = new Map(library.characters.filter(c => c.imported && c.imported.from === 'des').map(c => [c.imported.key, c]));
    const fresh = found.characters.filter(c => !here.has(c.key));
    const pending = found.characters.filter(c => here.has(c.key) && here.get(c.key).imported.pending);
    const colours = found.characters.filter(c => here.has(c.key) && !here.get(c.key).color && COLOR.test(c.color));
    return {
        total: found.characters.length,
        fresh,
        pending,
        colours,
        already: found.characters.length - fresh.length,
        players: fresh.filter(c => c.kind === 'player').length,
        npcs: fresh.filter(c => c.kind === 'npc').length,
    };
}

/**
 * The library with DES's stat list merged in (an attribute brought before
 * is found again by where it came from; a skill by its name), and maps
 * from DES's ids to the library's.
 */
function mergeAttributes(library, found, random) {
    const attributes = library.attributes.map(a => ({ ...a, skills: a.skills.slice() }));
    const attrIds = new Map();
    const skillIds = new Map();
    for (const d of found.attributes) {
        let a = attributes.find(x => x.from === `des:${d.id}`);
        if (!a) {
            a = { id: newId('attr', random), name: d.name, abbr: d.abbr, skills: [], from: `des:${d.id}` };
            attributes.push(a);
        }
        attrIds.set(d.id, a.id);
        for (const name of d.skills) {
            let s = a.skills.find(x => x.name.toLowerCase() === name.trim().toLowerCase());
            if (!s) { s = { id: newId('sk', random), name: name.trim() }; a.skills.push(s); }
            skillIds.set(`${d.id}:${slug(name)}`, s.id);
        }
    }
    return { attributes: normalizeAttributes(attributes), attrIds, skillIds };
}

/**
 * The library with every character from DES that isn't in it yet. Each
 * new one is marked `pending` until its pictures have been copied
 * (src/desImportRun.js). Characters brought before are left as they are
 * now, so nothing edited here is overwritten; only a dialogue colour
 * still missing is filled in.
 */
export function importInto(library, found, { now = Date.now(), random = Math.random } = {}) {
    const plan = planImport(library, found);
    const { attributes, attrIds, skillIds } = mergeAttributes(library, found, random);
    const added = [];
    for (const d of plan.fresh) {
        const scores = {};
        for (const [id, v] of Object.entries(d.sheet.scores)) if (attrIds.has(id)) scores[attrIds.get(id)] = v;
        const skills = [];
        const saves = [];
        for (const prof of d.sheet.profs) {
            const i = prof.indexOf(':');
            if (prof.slice(i + 1) === 'save') { if (attrIds.has(prof.slice(0, i))) saves.push(attrIds.get(prof.slice(0, i))); } else if (skillIds.has(prof)) skills.push(skillIds.get(prof));
        }
        const stats = pruneSheet(normalizeSheet({ scores, skills, saves }), attributes);
        const character = normalizeCharacter({
            id: newCharacterId(random),
            kind: d.kind,
            name: d.name,
            aliases: d.aliases,
            pronouns: d.pronouns,
            description: d.description,
            dialogue: d.dialogue,
            appearance: d.appearance,
            color: d.color,
            bubble: d.bubble,
            voice: d.voice,
            stats,
            imported: { from: 'des', key: d.key, name: d.name, lorebook: d.lorebook, relationship: d.relationship, with: d.with, pending: true, at: now },
            createdAt: now,
            updatedAt: now,
        });
        if (character) added.push(character);
    }
    // Fill in a colour that was missing; never change one that is set.
    const colourOf = new Map(plan.colours.map(d => [d.key, d]));
    const characters = library.characters.map(c => {
        const d = c.imported && c.imported.from === 'des' ? colourOf.get(c.imported.key) : null;
        if (!d) return c;
        const bubble = !c.bubble.fill && !c.bubble.fillColor && !c.bubble.inkColor ? d.bubble : c.bubble;
        return normalizeCharacter({ ...c, color: d.color, bubble }) || c;
    });
    return { library: { ...library, attributes, characters: [...characters, ...added] }, added, plan };
}
