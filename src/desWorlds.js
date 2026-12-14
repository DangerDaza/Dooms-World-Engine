/**
 * Reading what Doom's Enhancement Suite (DES) keeps about worlds,
 * campaigns, stories and scenes, for "Copy everything from DES".
 * Pure: it reads DES's saved settings as data (never its code) and
 * answers them in a plain shape. Nothing is ever written back to DES.
 *
 * What DES keeps, as this reads it (its Long Shot build):
 * - Worlds it calls packs, in `liveWorld.customPacks[id]`, each a piece
 *   of JSON text: a name, a description, places, clocks and a cast.
 * - Campaigns in `lorebook.campaigns[id]`: a name and the SillyTavern
 *   lorebooks that are on while it is played. `lorebook.globalBooks` are
 *   on in every campaign, and with `lorebook.autoLinkByName` a book named
 *   exactly like a character goes with that character.
 * - Stories in `hub.worlds`: the first story of a world under the world's
 *   own id, later ones under `<world id>~<number>`. The entry under the
 *   world's own id also names the campaign the world belongs to.
 * - A story's scenes, each with its title, its record, and the chat file
 *   and card its chat is on. Scene `s0` is the chat the story began from.
 * - A story's memory: a copy of what its last chat carried (the pack and
 *   the shared pouch, the quests, the canon ledger). A scene's own chat
 *   file carries the same under the same names, a little newer.
 * - The map, places, clocks and news have no home here yet. They are
 *   handed on untouched (`kept`) so they can be saved for later.
 */

import { prefsFromDes } from './imageGen.js';

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const str = (v) => (typeof v === 'string' ? v : '');
const line = (v, max = 200) => str(v).replace(/\s+/g, ' ').trim().slice(0, max);
const lower = (v) => line(v, 400).toLowerCase();
const time = (v) => (Number.isFinite(v) && v > 0 ? v : 0);
const list = (v) => (Array.isArray(v) ? v : []);

export const STORY_MARK = '~';
export const BLANK_WORLD = 'blank';      // DES's world that grows from play: nobody's own
export const FIRST_SCENE = 's0';         // the chat a story began from
export const FIRST_SCENE_TITLE = 'Before the scenes';
/** The id a made-up campaign carries, for a DES world that is in no campaign. */
export const worldCampaignId = (worldId) => `world:${worldId}`;

/** The world a story is of: its key up to the mark. */
export const worldOfStory = (key) => { const at = String(key).indexOf(STORY_MARK); return at < 0 ? String(key) : String(key).slice(0, at); };
const storyNumber = (key) => { const at = String(key).indexOf(STORY_MARK); const n = at < 0 ? 1 : Number(String(key).slice(at + 1)); return Number.isFinite(n) && n > 0 ? n : 1; };

/** A world's record, whether DES kept it as text or as it is. */
function packFrom(raw) {
    if (isObj(raw)) return raw;
    if (typeof raw !== 'string') return null;
    try { const parsed = JSON.parse(raw); return isObj(parsed) ? parsed : null; } catch { return null; }
}

/** The stores `stateOf` reads, by the names DES keeps them under. */
export const STATE_STORES = Object.freeze(['dooms_inventory', 'dooms_tracker', 'dooms_quests_done', 'dooms_canon']);

/** A quest's words, however DES wrapped them. "None" and nothing are no quest. */
function questText(raw) {
    let v = raw;
    for (let i = 0; i < 4 && isObj(v); i++) v = v.value !== undefined ? v.value : (v.title !== undefined ? v.title : v.text);
    const text = line(v, 200);
    return !text || lower(text) === 'none' ? '' : text;
}

/**
 * What a chat carried, read from the stores DES keeps under the same
 * names in a story's memory and in a chat file's own header:
 * { pack, pouch, quests: { main, side, done }, canon }, or null when
 * there are no such stores.
 */
export function stateOf(stores) {
    if (!isObj(stores)) return null;
    const has = STATE_STORES.some(k => stores[k] !== undefined && stores[k] !== null);
    if (!has) return null;
    const stacks = (raw) => list(raw).map(i => (isObj(i) ? { name: line(i.name, 60), count: Number.isFinite(Number(i.count)) ? Math.max(1, Math.round(Number(i.count))) : 1, note: line(i.note, 160) } : null)).filter(i => i && i.name);
    const inv = isObj(stores.dooms_inventory) ? stores.dooms_inventory : {};
    const tracker = isObj(stores.dooms_tracker) ? stores.dooms_tracker : {};
    const data = [tracker.lastGeneratedData, tracker.committedTrackerData].find(d => isObj(d) && d.quests) || {};
    let q = data.quests;
    if (typeof q === 'string') { try { q = JSON.parse(q); } catch { q = null; } }
    q = isObj(q) ? q : {};
    const done = [];
    for (const d of list(stores.dooms_quests_done)) {
        const text = questText(isObj(d) ? d.text : d);
        if (text && !done.some(x => lower(x.text) === lower(text))) done.push({ text, at: time(isObj(d) ? d.at : 0) });
    }
    const canon = [];
    for (const e of list(isObj(stores.dooms_canon) ? stores.dooms_canon.entries : null)) {
        if (!isObj(e)) continue;
        const name = line(e.name, 80);
        const text = line(e.text, 400);
        if (name && text) canon.push({ kind: line(e.kind, 20).toLowerCase() || 'fact', name, text });
    }
    return {
        pack: stacks(inv.pack),
        pouch: stacks(inv.pouch),
        quests: { main: questText(q.main), side: [...new Set(list(q.optional).map(questText).filter(Boolean))], done },
        canon,
    };
}

/** How much a state holds, for the preview: { items, quests, canon }. */
export function stateCounts(state) {
    if (!state) return { items: 0, quests: 0, canon: 0 };
    return {
        items: state.pack.length + state.pouch.length,
        quests: (state.quests.main ? 1 : 0) + state.quests.side.length + state.quests.done.length,
        canon: state.canon.length,
    };
}

function sceneFrom(raw, storyKey, number) {
    if (!isObj(raw)) return null;
    const id = line(raw.id, 24) || `s${number}`;
    const status = raw.status === 'ended' ? 'ended' : (raw.status === 'aside' ? 'aside' : 'open');
    return {
        id,
        key: `${storyKey}/${id}`,
        title: line(raw.title, 80) || (id === FIRST_SCENE ? FIRST_SCENE_TITLE : `Scene ${number}`),
        status,
        chat: line(raw.chat, 200).replace(/\.jsonl$/i, ''),
        card: line(raw.card, 200),
        recap: str(raw.recap).trim().slice(0, 2000),
        wrap: line(raw.wrap, 2000),
        place: line(isObj(raw.place) ? raw.place.label : raw.place, 80),
        startedAt: time(raw.startedAt),
        endedAt: time(raw.endedAt),
        gone: raw.gone === true,
    };
}

/** Whether DES keeps anything under a story's entry: a scene, or a memory an End or a chat taken wrote. */
const touched = (entry) => isObj(entry) && (list(entry.scenes).length > 0 || (isObj(entry.memory) && time(entry.memory.takenAt) > 0));

const playedAt = (story) => story.scenes.reduce((m, s) => Math.max(m, s.startedAt, s.endedAt), story.takenAt);

/**
 * Everything DES keeps about worlds, campaigns and stories:
 *
 *   worlds     [{ id, name, about, campaign }]      its own worlds; `campaign` is the DES campaign each is in, or ''
 *   campaigns  [{ id, name, books, world, made }]   the Lore Library's, then one made up for each world that has
 *                                                   stories and is in no campaign (`made`), so every story has one
 *   stories    [{ key, world, name, card, player, campaign, book, scenes, state, stores, takenAt, playedAt }]
 *   globalBooks, autoLink                           the books on in every campaign; whether a book goes by a character's name
 *   kept       DES's own records of worlds, stories, maps and news, untouched, for the holding file
 *
 * `cardName(avatar)` answers a SillyTavern card's name (stories are named
 * after the card their first chat is on when they have no name).
 */
export function readDesWorlds(des, { cardName = () => '' } = {}) {
    const d = isObj(des) ? des : {};
    const hub = isObj(d.hub) ? d.hub : {};
    const entries = isObj(hub.worlds) ? hub.worlds : {};
    const lb = isObj(d.lorebook) ? d.lorebook : {};
    const packs = isObj(d.liveWorld) && isObj(d.liveWorld.customPacks) ? d.liveWorld.customPacks : {};

    const worlds = [];
    for (const [id, raw] of Object.entries(packs)) {
        if (!id || id === BLANK_WORLD) continue;
        const pack = packFrom(raw) || {};
        worlds.push({ id, name: line(pack.name, 80) || id, about: [str(pack.description).trim(), str(pack.blurb).trim()].filter(Boolean).join('\n\n').slice(0, 2000), campaign: '' });
    }
    const worldIds = new Set(worlds.map(w => w.id));

    const stories = [];
    for (const [key, entry] of Object.entries(entries)) {
        if (!touched(entry) || !worldIds.has(worldOfStory(key))) continue;
        const seen = new Set();
        const scenes = [];
        let n = 0;
        for (const raw of list(entry.scenes)) {
            const scene = sceneFrom(raw, key, ++n);
            if (!scene || seen.has(scene.id)) continue;
            seen.add(scene.id);
            scenes.push(scene);
        }
        const first = scenes.find(s => s.id === FIRST_SCENE);
        const memory = isObj(entry.memory) ? entry.memory : {};
        const book = isObj(entry.continuity) && isObj(entry.continuity.book) ? line(entry.continuity.book.name, 200) : '';
        const story = {
            key,
            world: worldOfStory(key),
            name: line(entry.name, 80) || line(cardName((first && first.card) || line(entry.card, 200)), 80) || `Story ${storyNumber(key)}`,
            card: (first && first.card) || line(entry.card, 200),
            player: line(memory.player, 60),
            campaign: '',
            book,
            scenes,
            state: stateOf(memory.stores),
            stores: isObj(memory.stores) ? memory.stores : null,    // as DES sealed them, for a newer chat's own to be laid over (src/desCopyRun.js)
            takenAt: time(memory.takenAt),
        };
        story.playedAt = playedAt(story);
        stories.push(story);
    }
    stories.sort((a, b) => a.world.localeCompare(b.world) || storyNumber(a.key) - storyNumber(b.key));
    // Two stories of one world with one name are told apart by a number, as DES lists them.
    const named = new Map();
    for (const s of stories) {
        const k = `${s.world}|${lower(s.name)}`;
        named.set(k, (named.get(k) || 0) + 1);
        if (named.get(k) > 1) s.name = `${s.name} (${named.get(k)})`.slice(0, 80);
    }

    const all = isObj(lb.campaigns) ? lb.campaigns : {};
    const order = list(lb.campaignOrder).filter(id => isObj(all[id]));
    const campaigns = [...order, ...Object.keys(all).filter(id => isObj(all[id]) && !order.includes(id))].map(id => ({
        id,
        name: line(all[id].name, 80) || id,
        books: [...new Set(list(all[id].books).filter(b => typeof b === 'string' && b.trim()))],
        world: '',
        made: false,
    }));

    // One campaign, one world: where two worlds name the same campaign, the one most played is its world.
    const scenesIn = (worldId) => stories.filter(s => s.world === worldId).reduce((sum, s) => sum + s.scenes.length, 0);
    for (const c of campaigns) {
        const claims = worlds.filter(w => isObj(entries[w.id]) && entries[w.id].campaign === c.id).sort((a, b) => scenesIn(b.id) - scenesIn(a.id) || a.id.localeCompare(b.id));
        if (claims.length) { c.world = claims[0].id; claims[0].campaign = c.id; }
    }
    // A world with stories and no campaign gets one made up, named after it, so its stories have somewhere to go.
    for (const w of worlds) {
        if (w.campaign || !stories.some(s => s.world === w.id)) continue;
        campaigns.push({ id: worldCampaignId(w.id), name: w.name, books: [], world: w.id, made: true });
        w.campaign = worldCampaignId(w.id);
    }
    for (const s of stories) s.campaign = campaignFor(s, campaigns, worlds);

    return {
        worlds,
        campaigns,
        stories,
        globalBooks: [...new Set(list(lb.globalBooks).filter(b => typeof b === 'string' && b.trim()))],
        autoLink: lb.autoLinkByName !== false,
        kept: { hub: isObj(d.hub) ? d.hub : null, worlds: packs, campaigns: all },
    };
}

/**
 * The DES campaign a story most likely belongs to. DES ties a campaign
 * to a whole world, yet a second story of a world is often another
 * campaign's (it was played with that campaign switched on): so a
 * campaign whose name is in the story's own name wins, the longest such
 * name first, and only then the world's campaign.
 */
function campaignFor(story, campaigns, worlds) {
    const name = lower(story.name);
    const hit = campaigns.filter(c => !c.made && lower(c.name).length >= 3 && name.includes(lower(c.name))).sort((a, b) => b.name.length - a.name.length)[0];
    if (hit) return hit.id;
    const world = worlds.find(w => w.id === story.world);
    return world ? world.campaign : '';
}

// ─── Settings ──────────────────────────────────────────────────────────────

const nearest = (sizes, n, fallback) => (Number.isFinite(Number(n)) ? sizes.reduce((best, s) => (Math.abs(s - n) < Math.abs(best - n) ? s : best), sizes[0]) : fallback);
const kebab = (id) => String(id).replace(/[A-Z]/g, c => `-${c.toLowerCase()}`);

/**
 * The settings of DES that have a counterpart here, as the values they
 * would be here: any of { items, dice, look, voice }. A part DES has
 * nothing saved for is left out, and so is one DES had switched off: a
 * copy never switches anything off here (DES's inventory starts off, and
 * its numbers are then nobody's choice). `sizes` are the numbers of boxes
 * a pack and the stash can have (src/items.js), and the speeds and caps
 * reading aloud can be set to (src/voicePlay.js).
 *
 * `voice` is reading aloud, only when DES had its voices switched on:
 * the choices about reading (`on`, `auto`, `own`, `speed`, `cap`, `via`,
 * the Google model and the Narrator's voice). Never a key: DES's keys
 * are not settings of ours. The voices made in DES are not a setting
 * either: `madeInDes`.
 *
 * `images` is image generation, when DES had an Image Generation page
 * or scene pictures (`prefsFromDes`): the source, the ComfyUI connection,
 * how portraits are made, and the scene pictures' choices (how often, how
 * many messages are read, shape, style words). Whether DES drew scene
 * pictures by itself is not brought: that switch is the person's here.
 * When and whether DES drew portraits by itself has no match here yet and
 * is not brought.
 */
export function settingsFromDes(des, { packSizes = [16], stashSizes = [8], speeds = [1], caps = [300] } = {}) {
    const d = isObj(des) ? des : {};
    const out = {};
    if (isObj(d.inventory) && d.inventory.enabled === true) {
        const inv = d.inventory;
        const ai = isObj(inv.aiChanges) ? inv.aiChanges : {};
        out.items = {
            on: true,
            narrator: ai.enabled !== false,
            notices: inv.notify !== false,
            packSlots: nearest(packSizes, Number(inv.packSlots), 16),
            stashSlots: nearest(stashSizes, Number(inv.pouchSlots), 8),
        };
    }
    if (isObj(d.attributes) && d.attributes.enabled === true) {
        const a = d.attributes;
        const calls = isObj(a.aiCalls) ? a.aiCalls : {};
        const dc = {};
        for (const [id, n] of Object.entries(isObj(a.difficulty) ? a.difficulty : {})) if (Number.isFinite(Number(n))) dc[kebab(id)] = Math.round(Number(n));
        out.dice = {
            on: true,
            narrator: calls.enabled !== false,
            others: calls.npcs !== false,
            often: calls.frequency === 'whenUncertain' ? 'freely' : 'sparingly',
            crits: a.criticals !== false,
            ...(Number.isFinite(Number(a.proficiencyBonus)) ? { proficiency: Math.round(Number(a.proficiencyBonus)) } : {}),
            ...(Object.keys(dc).length ? { dc } : {}),
            ...(typeof a.defaultDifficulty === 'string' ? { usual: kebab(a.defaultDifficulty) } : {}),
        };
    }
    if (d.chatBubbleMode === 'discord') out.look = 'rows';
    else if (d.chatBubbleMode === 'cards') out.look = 'cards';
    if (isObj(d.voices) && d.voices.enabled === true) {
        const v = d.voices;
        const registry = isObj(v.customVoices) ? v.customVoices : {};
        const n = isObj(v.narratorVoice) && typeof v.narratorVoice.id === 'string' && v.narratorVoice.id ? v.narratorVoice : null;
        out.voice = {
            on: true,
            auto: v.autoRead === true,
            own: v.readUserMessages === true,
            speed: nearest(speeds, Number(v.playbackRate), 1),
            cap: Number(v.sessionRequestBudget) > 0 ? nearest(caps.filter(c => c > 0), Number(v.sessionRequestBudget), 300) : 300,
            via: v.geminiVia === 'openrouter' ? 'openrouter' : 'google',
            ...(typeof v.model === 'string' && /^gemini-[a-z0-9.-]+$/.test(v.model) ? { model: v.model } : {}),
            ...(n ? { narrator: { source: typeof n.source === 'string' && n.source ? n.source : 'stock', id: n.id, label: isObj(registry[n.id]) ? str(registry[n.id].label) : '' } } : {}),
        };
    }
    const images = prefsFromDes(d.imageGen, d.scenePictures);    // where pictures come from and how portraits and scene pictures are made (src/imageGen.js); DES kept no key for pictures
    if (images) out.images = images;
    return out;
}

/**
 * The voices designed or cloned with Google in DES, as DES listed them:
 * [{ source, id, label }], without the ones DES knew to be gone. Only a
 * voice's id with Google and the name it was given: the voice itself
 * stays with Google, in the project of the key it was made with.
 */
export function madeInDes(des) {
    const v = isObj(des) && isObj(des.voices) ? des.voices : null;
    const registry = v && isObj(v.customVoices) ? v.customVoices : {};
    return Object.entries(registry)
        .filter(([id, entry]) => id && isObj(entry) && entry.status !== 'gone')
        .map(([id, entry]) => ({ source: entry.source === 'cloned' ? 'cloned' : 'designed', id, label: str(entry.label) }));
}
