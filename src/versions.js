/**
 * A character's versions: Base, and one for each campaign that has its
 * own take on them. Pure.
 *
 * The character's own fields are Base: who they are in any campaign that
 * has no version of its own, and outside campaigns. A campaign's version
 * is kept on the character (`versions`, one for a campaign at most) with
 * its own copy of the VERSIONED fields (src/library.js): the picture, the
 * mood pictures, the description, the personality and quotes, the
 * appearance, the LoRAs a picture of them is made with, and the voice.
 * Everything else (name, other names,
 * pronouns, colours, stats) is the same in every version.
 *
 * Lorebooks are between the two: a version uses Base's books until it is
 * given books of its own (`lorebooks` on the version, null until then),
 * and from then on uses those in their place in its campaign, so a book
 * about the character elsewhere stays out of it (Dazia, 19 Dec 2026).
 *
 * A version starts as a copy, of Base or of another version, and is its
 * own from then on: a later change to Base does not reach it.
 *
 * A version is what ties a character to a campaign, and through its
 * `world` to a world. The tie is the character's alone: nothing on a
 * campaign names a character, and a campaign needs no versions to be
 * played.
 *
 * Nothing here swaps anything. The stored character never changes when a
 * chapter is opened: whoever needs the character as a campaign sees them
 * asks `characterIn` or `libraryIn` for that view.
 */

import { VERSIONED, MAX_VERSIONS, findCharacter, updateCharacter } from './library.js';

/** The version every campaign uses when it has none of its own. */
export const BASE = '';

const ownFields = (from) => Object.fromEntries(VERSIONED.map(f => [f, from[f]]));

/** A campaign's own version of a character, or null when that campaign uses Base. */
export const versionOf = (character, campaignId) => (character && campaignId ? (character.versions || []).find(v => v.campaign === campaignId) || null : null);

/**
 * The character as a campaign sees them: that campaign's fields laid over
 * the shared ones. The character itself when the campaign has no version.
 * For reading: what it gives back is never saved.
 */
export function characterIn(character, campaignId) {
    const v = versionOf(character, campaignId);
    if (!v) return character;
    const seen = { ...character, ...ownFields(v) };
    if (Array.isArray(v.lorebooks)) seen.lorebooks = v.lorebooks;
    return seen;
}

/** Whether a campaign's version of a character has lorebooks of its own (false: it uses Base's, or there is no version). */
export const ownBooks = (character, campaignId) => Array.isArray((versionOf(character, campaignId) || {}).lorebooks);

/**
 * The library with a version's own lorebooks set: a list to use in place
 * of Base's in that campaign, or null to use Base's again. The same
 * library back when there is no such version.
 */
export function setVersionBooks(library, characterId, campaignId, books, now = Date.now()) {
    const c = findCharacter(library, characterId);
    const v = versionOf(c, campaignId);
    if (!v) return library;
    const lorebooks = Array.isArray(books) ? [...new Set(books)] : null;
    return updateCharacter(library, characterId, { versions: c.versions.map(x => (x === v ? { ...x, lorebooks, updatedAt: now } : x)) }, now);
}

const views = new WeakMap();    // library → Map(campaign id → that campaign's view of it)

/**
 * The whole library as a campaign sees it. Asked again for the same
 * library and campaign it answers the same object, so what is worked out
 * from it (who a chapter's text names) is worked out once. The library
 * itself when no character has a version for that campaign. A view says
 * so (`view`) and the library's store refuses to save one.
 */
export function libraryIn(library, campaignId) {
    if (!library || !campaignId) return library;
    let seen = views.get(library);
    if (!seen) { seen = new Map(); views.set(library, seen); }
    if (!seen.has(campaignId)) {
        let any = false;
        const characters = library.characters.map(c => { const as = characterIn(c, campaignId); if (as !== c) any = true; return as; });
        seen.set(campaignId, any ? { ...library, characters, view: campaignId } : library);
    }
    return seen.get(campaignId);
}

/** Where a character has versions: [{ world, campaign }], in the order they were made. */
export const campaignsOf = (character) => ((character && character.versions) || []).map(v => ({ world: v.world, campaign: v.campaign }));

/** The characters with a version for a campaign, or (given only a world) for any campaign of that world. */
export function charactersIn(library, { world = '', campaign = '' } = {}) {
    if (!library || (!world && !campaign)) return [];
    return library.characters.filter(c => c.versions.some(v => (campaign ? v.campaign === campaign : v.world === world)));
}

/**
 * The library with a version of a character for a campaign, copied from
 * Base or (`from`: a campaign id) from another of their versions. The
 * same library back when that version is already there, the character
 * isn't, or they have as many versions as one character can.
 */
export function addVersion(library, characterId, { campaign, world = '', from = BASE }, now = Date.now()) {
    const c = findCharacter(library, characterId);
    if (!c || !campaign || versionOf(c, campaign) || c.versions.length >= MAX_VERSIONS) return library;
    const source = versionOf(c, from) || c;
    const books = source !== c && Array.isArray(source.lorebooks) ? [...source.lorebooks] : null;    // made from a version with books of its own, it has them too
    const version = { campaign, world, ...ownFields(source), lorebooks: books, createdAt: now, updatedAt: now };
    return updateCharacter(library, characterId, { versions: [...c.versions, version] }, now);
}

/** The library without a campaign's version of a character: that campaign uses Base again. Pictures only it used are the caller's to remove (`unusedFiles`). */
export function removeVersion(library, characterId, campaignId, now = Date.now()) {
    const c = findCharacter(library, characterId);
    if (!versionOf(c, campaignId)) return library;
    return updateCharacter(library, characterId, { versions: c.versions.filter(v => v.campaign !== campaignId) }, now);
}

/**
 * The library with a character's fields changed as one version has them:
 * the VERSIONED ones on the campaign's version, the rest on the character,
 * since every version shares them. With no campaign, or one the character
 * has no version for, everything goes on the character (Base).
 */
export function updateIn(library, characterId, campaignId, fields, now = Date.now()) {
    const c = findCharacter(library, characterId);
    const v = versionOf(c, campaignId);
    if (!v) return updateCharacter(library, characterId, fields, now);
    const own = {};
    const shared = {};
    for (const [key, value] of Object.entries(fields)) (VERSIONED.includes(key) ? own : shared)[key] = value;
    const versions = c.versions.map(x => (x === v ? { ...x, ...own, updatedAt: now } : x));
    return updateCharacter(library, characterId, { ...shared, versions }, now);
}

/** Changes what is kept about one version itself (its `world`, its `imported` notes), not the character's fields. */
export function setVersion(library, characterId, campaignId, patch, now = Date.now()) {
    const c = findCharacter(library, characterId);
    const v = versionOf(c, campaignId);
    if (!v) return library;
    const versions = c.versions.map(x => (x === v ? { ...x, ...patch, campaign: x.campaign } : x));
    return updateCharacter(library, characterId, { versions }, c.updatedAt || now);
}

/** Of these picture files, the ones nothing in the library points at any more, each once. Versions share files until one changes its own, so a file is only removed when the last of them lets go. */
export function unusedFiles(library, files) {
    const used = new Set();
    for (const c of (library && library.characters) || []) {
        for (const v of [c, ...(c.versions || [])]) {
            if (v.portrait) used.add(v.portrait);
            for (const file of Object.values(v.expressions || {})) used.add(file);
        }
    }
    return [...new Set(files.filter(f => f && !used.has(f)))];
}

/**
 * Every campaign a version can be for, from the worlds as loaded:
 * [{ world, worldName, campaign, campaignName, icon }], worlds by name and
 * each world's campaigns in its own order.
 */
export function placesIn(worlds) {
    const out = [];
    const byName = (worlds || []).filter(Boolean).slice().sort((a, b) => (a.name || '').localeCompare(b.name || '') || a.id.localeCompare(b.id));
    for (const w of byName) {
        for (const c of w.campaigns || []) out.push({ world: w.id, worldName: w.name || 'Untitled world', campaign: c.id, campaignName: c.name || 'Untitled campaign', icon: c.icon || '' });
    }
    return out;
}

/** The place a campaign id names, or null when no world that could be read has that campaign. */
export const placeOf = (places, campaignId) => (places || []).find(p => p.campaign === campaignId) || null;

/** The version a Characters route asks for: a campaign id the character has a version for, or Base. */
export function stagedOn(route, character) {
    const want = route && route.level === 'character' && character && route.characterId === character.id ? route.version || BASE : BASE;
    return want && versionOf(character, want) ? want : BASE;
}
