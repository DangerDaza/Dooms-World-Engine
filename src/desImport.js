/**
 * Bringing Workshop characters over from Doom's Enhancement Suite (DES).
 * Pure: it reads DES's saved settings (data, never its code) and makes
 * library characters from them. Nothing is ever written back to DES.
 *
 * What DES keeps, as this reads it:
 * - The player's characters, each whole under `userCharacters[name]`.
 * - Other characters spread over stores keyed by name: characterInjection
 *   (description, dialogue, lorebook), characterAppearance, characterLoras
 *   (the LoRAs a picture of them is made with, as text: one to a line,
 *   "name:strength"), npcAvatars, npcAvatarsFullRes, characterVoices,
 *   characterAliases, characterRelationships, characterWith.
 * - A campaign can hold its own version of a character. While a campaign
 *   is active (`lorebook.activeCampaignId`) its versions sit in those
 *   stores, and the version for every campaign (Base) waits in
 *   `campaignBaseShadow[name]`. Every campaign's versions are in
 *   `campaignProfiles[campaignId][name]`; campaigns are named in
 *   `lorebook.campaigns[campaignId]`.
 * - Later builds keep versions of the player's characters the same way,
 *   under `campaignUserProfiles`, `campaignUserBaseShadow` and
 *   `campaignUserSwappedFor` (the campaign whose versions the cards hold).
 * - Dialogue and bubble colours per chat (`chat_metadata.dooms_tracker`),
 *   with older ones in the settings.
 * - Stats in `attributes.list` and `characterAttributes['npc:Name']`.
 *
 * What comes across: Base (the version for every campaign) as the
 * character, or a campaign's own version when that is all there is; and
 * each campaign's version as the character's version for the Dooms World
 * Engine campaign the person picks for that DES campaign (`links`). The
 * relationship text and lorebook link are kept as they were under
 * `imported`. A character's LoRAs come too (Dazia, 14 Dec 2026, bringing
 * them back with image generation), each version's its own. Knives,
 * "played on these cards" and linked personas stay behind.
 */

import { newId } from './model.js';
import { normalizeCharacter, newCharacterId } from './library.js';
import { placeOf } from './versions.js';
import { quotesFromLines } from './personality.js';
import { lorasFromText } from './imageGen.js';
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

const FIELD_STORES = { injection: 'characterInjection', appearance: 'characterAppearance', loras: 'characterLoras', avatar: 'npcAvatars', avatarFullRes: 'npcAvatarsFullRes', relationship: 'characterRelationships', voice: 'characterVoices', with: 'characterWith' };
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

/** The campaign whose versions DES's stores hold right now, or ''. */
const activeOf = (des) => (isObj(des.lorebook) && typeof des.lorebook.activeCampaignId === 'string' ? des.lorebook.activeCampaignId : '');

/** DES's name for one of its campaigns; null when DES no longer has that campaign (its leftover versions are not brought). */
function campaignNameOf(des, id) {
    const all = isObj(des.lorebook) && isObj(des.lorebook.campaigns) ? des.lorebook.campaigns : null;
    if (!all) return id;
    return isObj(all[id]) ? str(all[id].name).trim() || id : null;
}

/** One version as the import carries it. */
const versionFrom = (campaign, p, des, extra = {}) => {
    const inj = isObj(p.injection) ? p.injection : {};
    return {
        campaign,
        description: str(inj.description),
        dialogue: str(inj.dialogue),
        appearance: str(p.appearance),
        loras: lorasFromText(str(p.loras)),
        picture: str(p.avatarFullRes) || str(p.avatar),
        voice: voiceOf(p.voice, des),
        relationship: str(p.relationship),
        with: sidesOf(p.with),
        ...extra,
    };
};

/** Each campaign's own version of a character other than the player's: [{ campaign, description, … }]. */
function versionsOf(des, name) {
    const out = [];
    const active = activeOf(des);
    for (const [campaign, bucket] of Object.entries(isObj(des.campaignProfiles) ? des.campaignProfiles : {})) {
        if (campaignNameOf(des, campaign) === null) continue;
        const kept = byName(bucket, name);
        if (!isObj(kept)) continue;
        // The active campaign's versions are the ones in the stores, a moment newer than its kept copy.
        const live = campaign === active ? liveProfile(des, name) : null;
        const p = hasData(live) ? live : kept;
        if (hasData(p)) out.push(versionFrom(campaign, p, des));
    }
    return out;
}

const USER_FIELDS = ['avatar', 'avatarFullRes', 'injection', 'voice'];
const hasUserData = (p) => isObj(p) && USER_FIELDS.some(f => p[f] !== undefined && p[f] !== null && p[f] !== '');

/** The LoRAs DES uses for a player's character, as text: the card's own list, else the one kept under their name with everyone else's. */
const playerLoras = (des, name, card) => str(card.loras).trim() || str(byName(des.characterLoras, name));

/**
 * A player's character from DES: the card as Base has it, and each
 * campaign's version of it. While a campaign's versions are on the cards,
 * Base waits in `campaignUserBaseShadow`.
 */
function playerOf(des, name, card) {
    const buckets = isObj(des.campaignUserProfiles) ? des.campaignUserProfiles : {};
    const swapped = typeof des.campaignUserSwappedFor === 'string' ? des.campaignUserSwappedFor : '';
    const onCard = !!swapped && isObj(byName(buckets[swapped], name));
    const parked = onCard ? byName(des.campaignUserBaseShadow, name) : null;
    const base = hasUserData(parked) ? { ...card, ...Object.fromEntries(USER_FIELDS.map(f => [f, parked[f]])) } : card;
    const versions = [];
    for (const [campaign, bucket] of Object.entries(buckets)) {
        if (campaignNameOf(des, campaign) === null) continue;
        const kept = byName(bucket, name);
        if (!isObj(kept)) continue;
        const p = campaign === swapped && hasUserData(card) ? card : kept;
        if (hasUserData(p)) versions.push(versionFrom(campaign, { ...p, appearance: card.appearance, loras: playerLoras(des, name, card), relationship: '', with: null }, des));    // a player's appearance and LoRAs are one for every version in DES
    }
    return { base, versions };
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
 * { attributes: [{ id, name, abbr, skills: [name] }], characters: [{ key, kind, name, … picture, sheet, versions }], campaigns: [{ id, name, versions }] }
 * `picture` is where DES keeps the portrait (an address or a data: URL).
 * A character's `versions` are its campaigns' own takes on it, each named
 * by DES's id for the campaign; `campaigns` lists those DES campaigns.
 */
export function readDes(des, chatMeta = null) {
    const characters = [];

    for (const [name, card] of Object.entries(isObj(des.userCharacters) ? des.userCharacters : {})) {
        if (!name.trim() || !isObj(card)) continue;
        const { base: raw, versions } = playerOf(des, name, card);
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
            loras: lorasFromText(playerLoras(des, name, raw)),
            color: str(raw.color),
            bubble: { fill: false, fillColor: '', inkColor: '' },
            picture: str(raw.avatarFullRes) || str(raw.avatar),
            voice: voiceOf(raw.voice, des),
            lorebook: str(inj.lorebook),
            relationship: '',
            with: [],
            sheet: sheetOf(des, `user:${name.trim()}`),
            versions,
        });
    }

    const players = new Set(Object.keys(isObj(des.userCharacters) ? des.userCharacters : {}).map(lower));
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
            loras: lorasFromText(str(p.loras)),
            ...colourOf(des, chatMeta, name),
            picture: str(p.avatarFullRes) || str(p.avatar),
            voice: voiceOf(p.voice, des),
            lorebook: str(inj.lorebook),
            relationship: str(p.relationship),
            with: sidesOf(p.with),
            sheet: sheetOf(des, `npc:${name}`),
            versions: versionsOf(des, name),
        };
        // A name DES only ever saw in a chat, with nothing written for it, is not a Workshop character. Nor is a player's name that
        // is only in the LoRAs' store: DES keeps a player's LoRAs there beside everyone else's (`playerLoras`), and those are the player's.
        const ownLoras = c.loras.length && !players.has(lower(name));
        const written = c.description || c.dialogue || c.appearance || ownLoras || c.picture || c.voice || c.lorebook || c.relationship
            || c.aliases.length || c.with.length || Object.keys(c.sheet.scores).length || c.sheet.profs.length || c.versions.length;
        if (written) characters.push(c);
    }

    const anySheet = characters.some(c => Object.keys(c.sheet.scores).length || c.sheet.profs.length);
    const list = isObj(des.attributes) && Array.isArray(des.attributes.list) ? des.attributes.list : [];
    const attributes = (anySheet || (isObj(des.attributes) && des.attributes.enabled === true) ? list : [])
        .filter(a => isObj(a) && typeof a.id === 'string' && a.id)
        .map(a => ({ id: a.id, name: str(a.name).trim() || a.id, abbr: str(a.abbr), skills: (Array.isArray(a.skills) ? a.skills : []).filter(s => typeof s === 'string' && s.trim()) }));

    // The DES campaigns that have a version of anyone being brought, with how many.
    const counts = new Map();
    for (const c of characters) for (const v of c.versions) counts.set(v.campaign, (counts.get(v.campaign) || 0) + 1);
    const campaigns = [...counts].map(([id, versions]) => ({ id, name: campaignNameOf(des, id) || id, versions }))
        .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));

    return { attributes, characters, campaigns };
}

const fromDes = (version, desCampaign) => !!version.imported && version.imported.from === 'des' && version.imported.campaign === desCampaign;

/**
 * Which Dooms World Engine campaign each DES campaign's versions go to,
 * to start with: { DES campaign id: campaign id, or '' to leave them
 * behind }. Where its versions went on an earlier run; else the campaign
 * of the same name, when exactly one has it. The person can pick another.
 * `places` is every campaign there is (src/versions.js placesIn).
 */
export function suggestLinks(library, found, places = []) {
    const links = {};
    for (const dc of found.campaigns || []) {
        let to = '';
        for (const c of library.characters) {
            const before = c.versions.find(v => fromDes(v, dc.id) && placeOf(places, v.campaign));
            if (before) { to = before.campaign; break; }
        }
        if (!to) {
            const same = places.filter(pl => lower(pl.campaignName) === lower(dc.name));
            if (same.length === 1) to = same[0].campaign;
        }
        links[dc.id] = to;
    }
    return links;
}

/**
 * Whether a character brought before has no LoRAs where DES has some: on the character itself, or on a version
 * brought from a DES campaign whose own version has them.
 */
function lorasOwed(c, d) {
    if (!c.loras.length && (d.loras || []).length) return true;
    return (d.versions || []).some(v => (v.loras || []).length && c.versions.some(x => fromDes(x, v.campaign) && !x.loras.length));
}

/** The characters read from DES who are here already with no LoRAs where DES has some (`lorasOwed`). */
export function owedLoras(library, found) {
    const here = new Map(library.characters.filter(c => c.imported && c.imported.from === 'des').map(c => [c.imported.key, c]));
    return found.characters.filter(d => here.has(d.key) && lorasOwed(here.get(d.key), d));
}

/** A character brought before with DES's LoRAs where they have none: their own, and each version's that came from a DES campaign. Ones set here stay. */
function withOwedLoras(c, d) {
    const versions = c.versions.map((x) => {
        const theirs = x.loras.length ? null : (d.versions || []).find(v => fromDes(x, v.campaign) && (v.loras || []).length);
        return theirs ? { ...x, loras: theirs.loras } : x;
    });
    return { ...c, loras: !c.loras.length && (d.loras || []).length ? d.loras : c.loras, versions };
}

/**
 * The library with DES's LoRAs filled in on the characters brought before
 * who have none, and nothing else done: no character is added, and LoRAs
 * set here are never changed. For the button in Image generation's
 * section that brings DES's image settings (src/imageActions.js); a whole
 * copy fills them the same way (`importInto`). `filled` is how many
 * characters gained some.
 */
export function fillLoras(library, found) {
    const owed = new Map(owedLoras(library, found).map(d => [d.key, d]));
    if (!owed.size) return { library, filled: 0 };
    const characters = library.characters.map((c) => {
        const d = c.imported && c.imported.from === 'des' ? owed.get(c.imported.key) : null;
        return d ? (normalizeCharacter(withOwedLoras(c, d)) || c) : c;
    });
    return { library: { ...library, characters }, filled: owed.size };
}

/**
 * Which of the characters read from DES are new to the library, which are
 * here but still owed their pictures, which are here without a dialogue
 * colour that DES now has one for (DES keeps colours per chat, so a later
 * run in another chat can fill those in), and which are here with no
 * LoRAs where DES has some (`loras`: characters brought before LoRAs
 * came along get them on a later run; ones set here are never changed).
 *
 * And the campaign versions: `versions` lists the ones this run would
 * add, [{ key, from (DES's campaign), campaign, world }], given where
 * each DES campaign goes (`links`) among the campaigns there are
 * (`places`). A version brought before is never brought twice, and a
 * character who already has a version for that campaign keeps it.
 * `campaigns` says for each DES campaign how many of its versions are not
 * here yet (`waiting`) and where it is set to go (`to`).
 */
export function planImport(library, found, { links = {}, places = [] } = {}) {
    const here = new Map(library.characters.filter(c => c.imported && c.imported.from === 'des').map(c => [c.imported.key, c]));
    const fresh = found.characters.filter(c => !here.has(c.key));
    const owed = (c) => c.imported.pending || c.versions.some(v => v.imported && v.imported.pending);
    const pending = found.characters.filter(c => here.has(c.key) && owed(here.get(c.key)));
    const colours = found.characters.filter(c => here.has(c.key) && !here.get(c.key).color && COLOR.test(c.color));
    const loras = owedLoras(library, found);

    const versions = [];
    const waiting = new Map();
    for (const d of found.characters) {
        const c = here.get(d.key);
        const taken = new Set(c ? c.versions.map(v => v.campaign) : []);
        for (const v of d.versions || []) {
            if (c && c.versions.some(x => fromDes(x, v.campaign))) continue;
            waiting.set(v.campaign, (waiting.get(v.campaign) || 0) + 1);
            const place = placeOf(places, links[v.campaign]);
            if (!place || taken.has(place.campaign)) continue;
            taken.add(place.campaign);
            versions.push({ key: d.key, from: v.campaign, campaign: place.campaign, world: place.world });
        }
    }

    return {
        total: found.characters.length,
        fresh,
        pending,
        colours,
        loras,
        versions,
        campaigns: (found.campaigns || []).map(dc => ({ id: dc.id, name: dc.name, versions: dc.versions, waiting: waiting.get(dc.id) || 0, to: placeOf(places, links[dc.id]) ? links[dc.id] : '' })),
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
 * still missing is filled in, and a campaign's version they don't have
 * yet is added (`links` and `places`: see planImport). A version waits
 * for its pictures the same way.
 */
export function importInto(library, found, { now = Date.now(), random = Math.random, links = {}, places = [] } = {}) {
    const plan = planImport(library, found, { links, places });
    const nameOf = new Map((found.campaigns || []).map(dc => [dc.id, dc.name]));
    const source = new Map(found.characters.map(d => [d.key, d]));
    /** The versions this run adds to one character, as the library keeps them. */
    const versionsFor = (key, base = null) => plan.versions.filter(pv => pv.key === key).map(pv => {
        const v = source.get(key).versions.find(x => x.campaign === pv.from);
        return {
            campaign: pv.campaign,
            world: pv.world,
            description: v.description,
            personality: base ? base.personality : '',    // DES has none: the version starts with the character's own
            quotes: quotesFromLines(v.dialogue),          // DES's example lines, one quote a line
            appearance: v.appearance,
            loras: v.loras,
            voice: v.voice,
            imported: { from: 'des', campaign: pv.from, name: nameOf.get(pv.from) || '', relationship: v.relationship, with: v.with, pending: true, at: now },
            createdAt: now,
            updatedAt: now,
        };
    });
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
            loras: d.loras,
            color: d.color,
            bubble: d.bubble,
            voice: d.voice,
            stats,
            imported: { from: 'des', key: d.key, name: d.name, lorebook: d.lorebook, relationship: d.relationship, with: d.with, pending: true, at: now },
            versions: versionsFor(d.key),
            createdAt: now,
            updatedAt: now,
        });
        if (character) added.push(character);
    }
    // Fill in a colour or the LoRAs that were missing; never change what is set.
    const colourOf = new Map(plan.colours.map(d => [d.key, d]));
    const lorasOf = new Map(plan.loras.map(d => [d.key, d]));
    const characters = library.characters.map(c => {
        const key = c.imported && c.imported.from === 'des' ? c.imported.key : '';
        const d = key ? colourOf.get(key) : null;
        const l = key ? lorasOf.get(key) : null;
        const more = key && source.has(key) ? versionsFor(key, c) : [];
        if (!d && !l && !more.length) return c;
        const bubble = d && !c.bubble.fill && !c.bubble.fillColor && !c.bubble.inkColor ? d.bubble : c.bubble;
        const filled = l ? withOwedLoras(c, l) : c;
        return normalizeCharacter({ ...c, color: d ? d.color : c.color, bubble, loras: filled.loras, versions: [...filled.versions, ...more] }) || c;
    });
    return { library: { ...library, attributes, characters: [...characters, ...added] }, added, plan };
}
