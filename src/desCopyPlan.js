/**
 * What "Copy from DES" would do, worked out without doing any of it: the
 * preview the screen shows, and the list src/desCopyRun.js then works
 * through. Pure.
 *
 * DES and Dooms World Engine do not line up one to one. DES ties a
 * campaign to a whole world and files a later story under the world it
 * was started in, whatever campaign it was played with; here a world
 * holds campaigns and a campaign holds stories. So nothing is guessed in
 * silence: each DES campaign and each DES story has a place it would go,
 * suggested to start with and the person's to change.
 *
 * A copy never writes over anything and never brings a thing twice:
 * - every record made by a copy carries where it came from
 *   (`imported: { from: 'des', key }` on a world, campaign, story or
 *   chapter), and a later run finds it by that;
 * - a chapter that is here under the same title, in the campaign a scene
 *   is going to, counts as that scene already copied (chapters made
 *   before there was a mark are found that way);
 * - what a story carried (items, quests, canon) is copied once, and the
 *   story remembers when (`imported.state`).
 */

import { placesIn } from './versions.js';
import { planImport } from './desImport.js';
import { stateCounts, FIRST_SCENE } from './desWorlds.js';

const lower = (v) => String(v ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
const list = (v) => (Array.isArray(v) ? v : []);

/** The keys a copied record is marked with. */
export const MARK = Object.freeze({
    world: (desWorldId) => `world:${desWorldId}`,
    campaign: (desCampaignId) => `campaign:${desCampaignId}`,
    story: (storyKey) => `story:${storyKey}`,
    scene: (sceneKey) => `scene:${sceneKey}`,
});
/** What a record was copied from ('' for one made here). */
export const markOf = (record) => (record && record.imported && record.imported.from === 'des' ? record.imported.key : '');

const everyCampaign = (worlds) => worlds.flatMap(w => w.campaigns.map(c => ({ world: w, campaign: c })));
const hereValue = (at) => `c:${at.world.id}:${at.campaign.id}`;
const nameOfWorld = (w) => w.name || 'Untitled world';
const nameOfCampaign = (c) => c.name || 'Untitled campaign';

/** A place written as `c:<world id>:<campaign id>`, found among the worlds: { world, campaign } or null. */
function hereOf(value, worlds) {
    const m = /^c:([^:]+):([^:]+)$/.exec(String(value || ''));
    if (!m) return null;
    const world = worlds.find(w => w.id === m[1]);
    const campaign = world ? world.campaigns.find(c => c.id === m[2]) : null;
    return campaign ? { world, campaign } : null;
}

/** The world here that a DES world is: the one copied from it, or the only one of its name. */
function worldFor(desWorld, worlds) {
    if (!desWorld) return null;
    const marked = worlds.find(w => markOf(w) === MARK.world(desWorld.id));
    if (marked) return marked;
    const named = worlds.filter(w => lower(w.name) === lower(desWorld.name));
    return named.length === 1 ? named[0] : null;
}

/**
 * Where a DES campaign would go, to start with:
 *   ''                          left in DES for now
 *   c:<world id>:<campaign id>  it is that campaign here
 *   new:w:<world id>            a new campaign in that world
 *   new:p:<DES world id>        a new campaign in a new world made from DES's world
 *   new:n                       a new campaign in a new world named after it
 */
function suggestCampaign(dc, { worlds, library, desWorlds }) {
    const all = everyCampaign(worlds);
    const marked = all.find(at => markOf(at.campaign) === MARK.campaign(dc.id));
    if (marked) return hereValue(marked);
    for (const c of list(library && library.characters)) {    // where its versions of characters went on an earlier run
        const v = list(c.versions).find(x => x.imported && x.imported.from === 'des' && x.imported.campaign === dc.id);
        const at = v ? all.find(a => a.campaign.id === v.campaign) : null;
        if (at) return hereValue(at);
    }
    const same = all.filter(at => lower(at.campaign.name) === lower(dc.name));
    if (same.length === 1) return hereValue(same[0]);
    if (!dc.stories && !dc.versions && !dc.books.length) return '';
    const desWorld = desWorlds.find(w => w.id === dc.world);
    if (desWorld) {
        const world = worldFor(desWorld, worlds);
        return world ? `new:w:${world.id}` : `new:p:${desWorld.id}`;
    }
    const named = worlds.filter(w => lower(w.name) === lower(dc.name));
    return named.length === 1 ? `new:w:${named[0].id}` : 'new:n';
}

/** What a campaign's choice means: { kind: 'none' | 'here' | 'new', … }. A choice that no longer leads anywhere is 'none'. */
function campaignPlace(dc, target, { worlds, desWorlds }) {
    const all = everyCampaign(worlds);
    const none = { kind: 'none', worldId: '', campaignId: '', worldName: '', campaignName: '', newWorld: null };
    const here = (at) => ({ kind: 'here', worldId: at.world.id, campaignId: at.campaign.id, worldName: nameOfWorld(at.world), campaignName: nameOfCampaign(at.campaign), newWorld: null, linked: markOf(at.campaign) === MARK.campaign(dc.id) });
    const at = hereOf(target, worlds);
    if (at) return here(at);
    if (!String(target || '').startsWith('new:')) return none;
    // Made on an earlier run that was asked the same: that one, never a second.
    const made = all.find(a => markOf(a.campaign) === MARK.campaign(dc.id));
    if (made) return here(made);
    const inWorld = (world) => ({ kind: 'new', worldId: world.id, campaignId: '', worldName: nameOfWorld(world), campaignName: dc.name, newWorld: null });
    const w = /^new:w:(.+)$/.exec(target);
    if (w) { const world = worlds.find(x => x.id === w[1]); return world ? inWorld(world) : none; }
    const p = /^new:p:(.+)$/.exec(target);
    if (p) {
        const desWorld = desWorlds.find(x => x.id === p[1]);
        if (!desWorld) return none;
        const world = worlds.find(x => markOf(x) === MARK.world(desWorld.id));
        if (world) return inWorld(world);
        return { kind: 'new', worldId: '', campaignId: '', worldName: desWorld.name, campaignName: dc.name, newWorld: { key: `p:${desWorld.id}`, name: desWorld.name, about: desWorld.about, from: desWorld.id } };
    }
    return { kind: 'new', worldId: '', campaignId: '', worldName: dc.name, campaignName: dc.name, newWorld: { key: `n:${dc.id}`, name: dc.name, about: '', from: '' } };
}

function campaignOptions(dc, { worlds, desWorlds }) {
    const out = [{ value: '', label: 'Leave it in DES for now' }];
    const sorted = worlds.slice().sort((a, b) => nameOfWorld(a).localeCompare(nameOfWorld(b)) || a.id.localeCompare(b.id));
    for (const w of sorted) for (const c of w.campaigns) out.push({ value: `c:${w.id}:${c.id}`, label: `${nameOfWorld(w)} › ${nameOfCampaign(c)}`, group: 'It is this campaign' });
    for (const w of sorted) out.push({ value: `new:w:${w.id}`, label: `A new campaign in ${nameOfWorld(w)}`, group: 'Make it new' });
    for (const d of desWorlds) if (!worlds.some(w => markOf(w) === MARK.world(d.id))) out.push({ value: `new:p:${d.id}`, label: `A new campaign in a new world, ${d.name}`, group: 'Make it new' });
    out.push({ value: 'new:n', label: 'A new campaign in a new world of its own', group: 'Make it new' });
    return out;
}

/**
 * Where a DES story would go, to start with:
 *   ''                          left in DES for now
 *   d:<DES campaign id>         with that DES campaign, wherever it goes
 *   c:<world id>:<campaign id>  into that campaign here
 */
function suggestStory(story, { worlds }) {
    const sceneKeys = new Set(story.scenes.map(s => MARK.scene(s.key)));
    for (const at of everyCampaign(worlds)) {
        for (const s of at.campaign.stories) {
            if (markOf(s) === MARK.story(story.key) || s.chapters.some(ch => sceneKeys.has(markOf(ch)))) return hereValue(at);
        }
    }
    return story.campaign ? `d:${story.campaign}` : '';
}

/**
 * The whole plan.
 *
 * @param {object} args
 * @param {object} args.des        what readDesWorlds answered (src/desWorlds.js)
 * @param {object|null} args.found what readDes answered: DES's characters (src/desImport.js), or null for none
 * @param {object[]} args.worlds   every world here, as loaded
 * @param {object} args.library    the character library
 * @param {object[]} args.books    the lorebooks' short list
 * @param {string[]|null} args.stBooks  the names of SillyTavern's own lorebooks, or null when they could not be listed
 * @param {object} [args.choices]  what the person chose: { campaigns: { DES campaign id: place }, stories: { story key: place }, settings: boolean }
 * @param {object} [args.settings] { values (settingsFromDes), copiedAt }
 * @param {number} [args.keptAt]   when what has no home here was last saved (0 for never)
 * @param {object} [args.voices]   { made (madeInDes: the voices made with Google in DES), here (the ones listed here already) }
 */
export function planCopy({ des, found = null, worlds = [], library = null, books = [], stBooks = null, choices = {}, settings = null, keptAt = 0, voices = null }) {
    const lib = library || { characters: [], attributes: [] };
    const chosen = { campaigns: (choices && choices.campaigns) || {}, stories: (choices && choices.stories) || {} };
    const desWorlds = des.worlds;
    const ctx = { worlds, library: lib, desWorlds };

    // Every DES campaign: the Lore Library's, one made up for each world that is in none, and any that only characters' versions name.
    const versionsOf = new Map(list(found && found.campaigns).map(c => [c.id, c]));
    const desCampaigns = des.campaigns.map(c => ({ ...c }));
    for (const c of versionsOf.values()) if (!desCampaigns.some(x => x.id === c.id)) desCampaigns.push({ id: c.id, name: c.name || c.id, books: [], world: '', made: false });

    const campaigns = desCampaigns.map(dc => {
        const info = { ...dc, stories: des.stories.filter(s => s.campaign === dc.id).length, versions: versionsOf.has(dc.id) ? versionsOf.get(dc.id).versions : 0 };
        const target = Object.prototype.hasOwnProperty.call(chosen.campaigns, dc.id) ? String(chosen.campaigns[dc.id] || '') : suggestCampaign(info, ctx);
        const to = campaignPlace(dc, target, ctx);
        return { id: dc.id, name: dc.name, made: dc.made, books: dc.books, versions: info.versions, stories: 0, target: to.kind === 'none' ? '' : target, options: campaignOptions(dc, ctx), to };
    });
    const campaignOf = new Map(campaigns.map(c => [c.id, c]));

    // The characters, with each DES campaign's versions going where the campaign goes.
    const places = placesIn(worlds);
    const links = {};
    for (const c of campaigns) {
        if (c.to.kind === 'here') links[c.id] = c.to.campaignId;
        else if (c.to.kind === 'new') { links[c.id] = `new:${c.id}`; places.push({ world: 'new', worldName: c.to.worldName, campaign: `new:${c.id}`, campaignName: c.to.campaignName, icon: '' }); }
        else links[c.id] = '';
    }
    let characters = null;
    if (found && found.characters.length) {
        const p = planImport(lib, found, { links, places });
        characters = { total: p.total, fresh: p.fresh.length, pending: p.pending.length, colours: p.colours.length, versions: p.versions.length, already: p.already, players: p.players, npcs: p.npcs, waiting: p.campaigns.reduce((n, c) => n + c.waiting, 0) };
        for (const c of p.campaigns) if (campaignOf.has(c.id)) campaignOf.get(c.id).waiting = c.waiting;
    }

    // The stories, and each scene as the chapter it would be.
    const hereOptions = campaignOptions({ id: '', name: '' }, ctx).filter(o => o.value.startsWith('c:')).map(o => ({ ...o, group: 'Into a campaign here' }));
    const storyOptions = [
        { value: '', label: 'Leave it in DES for now' },
        ...campaigns.map(c => ({ value: `d:${c.id}`, label: `With ${c.name}`, group: 'With a DES campaign, wherever that goes' })),
        ...hereOptions,
    ];
    const stories = des.stories.map(story => {
        const target = Object.prototype.hasOwnProperty.call(chosen.stories, story.key) ? String(chosen.stories[story.key] || '') : suggestStory(story, ctx);
        const via = /^d:(.+)$/.exec(target);
        const dc = via ? campaignOf.get(via[1]) : null;
        const at = via ? (dc && dc.to.kind === 'here' ? hereOf(`c:${dc.to.worldId}:${dc.to.campaignId}`, worlds) : null) : hereOf(target, worlds);
        let to = { kind: 'none', via: '', worldId: '', campaignId: '', storyId: '', storyName: '', where: '', group: '' };
        if (at) to = { ...to, kind: 'here', via: via ? via[1] : '', worldId: at.world.id, campaignId: at.campaign.id, where: `${nameOfWorld(at.world)} › ${nameOfCampaign(at.campaign)}`, group: `c:${at.campaign.id}` };
        else if (dc && dc.to.kind === 'new') to = { ...to, kind: 'new', via: dc.id, where: `${dc.to.worldName} › ${dc.to.campaignName}`, group: `d:${dc.id}` };
        if (dc && to.kind !== 'none') dc.stories++;

        // Which chapters here are its scenes already.
        const inCampaign = at ? at.campaign.stories.flatMap(s => s.chapters.map(ch => ({ story: s, chapter: ch }))) : [];
        const taken = new Set();
        const chapters = [];
        for (const scene of story.scenes) {
            const row = { key: scene.key, id: scene.id, title: scene.title, what: 'new', chapterId: '', storyId: '', chat: !!scene.chat && !scene.gone, open: false, playing: scene.status !== 'ended', startedAt: scene.startedAt };
            if (to.kind === 'none') row.what = 'left';
            else if (scene.id === FIRST_SCENE && !scene.chat && !scene.recap) row.what = 'empty';
            else {
                const marked = inCampaign.find(x => markOf(x.chapter) === MARK.scene(scene.key));
                const named = marked ? null : inCampaign.find(x => !markOf(x.chapter) && !taken.has(x.chapter.id) && x.chapter.title && lower(x.chapter.title) === lower(scene.title));
                const hit = marked || named;
                if (hit) { taken.add(hit.chapter.id); row.what = marked ? 'here' : 'named'; row.chapterId = hit.chapter.id; row.storyId = hit.story.id; }
            }
            chapters.push(row);
        }

        // The story here it goes into: the one copied from it, else the one that holds its latest scene, else a new one.
        if (at) {
            const marked = at.campaign.stories.find(s => markOf(s) === MARK.story(story.key));
            const holding = marked ? null : chapters.slice().reverse().map(c => (c.storyId ? at.campaign.stories.find(s => s.id === c.storyId) : null)).find(s => s && !markOf(s));    // never a story copied from another DES story
            const into = marked || holding || null;
            if (into) { to.storyId = into.id; to.storyName = into.name || 'Untitled story'; to.stateAt = (marked && marked.imported.state) || 0; }
        }
        if (to.kind !== 'none' && !to.storyId) to.storyName = story.name;

        const counts = stateCounts(story.state);
        const recaps = story.scenes.filter(s => s.recap).length;
        const state = { ...counts, recaps, due: to.kind !== 'none' && !to.stateAt && (counts.items + counts.quests + counts.canon + recaps) > 0 };
        return { key: story.key, name: story.name, world: story.world, player: story.player, book: story.book, playedAt: story.playedAt, target: to.kind === 'none' && !via ? '' : target, options: storyOptions, to, chapters, state };
    });

    // One chapter open in a campaign: a copied scene still being played is open only where nothing else is, the one played last.
    const groups = new Map();
    for (const s of stories) {
        if (s.to.kind === 'none') continue;
        const last = s.chapters[s.chapters.length - 1];
        if (!last || last.what !== 'new' || !last.playing || !last.chat) continue;
        const best = groups.get(s.to.group);
        if (!best || last.startedAt > best.startedAt) groups.set(s.to.group, last);
    }
    for (const [group, row] of groups) {
        const at = group.startsWith('c:') ? everyCampaign(worlds).find(a => a.campaign.id === group.slice(2)) : null;
        const openHere = at ? at.campaign.stories.some(s => s.chapters.some(ch => ch.status === 'open')) : false;
        if (!openHere) row.open = true;
    }

    // The lorebooks DES uses for anything being copied, and which of them are not here yet.
    const going = campaigns.filter(c => c.to.kind !== 'none');
    const wanted = new Set();
    for (const c of going) c.books.forEach(b => wanted.add(b));
    if (going.length) des.globalBooks.forEach(b => wanted.add(b));
    for (const s of stories) if (s.to.kind !== 'none' && s.book) wanted.add(s.book);
    const people = list(found && found.characters);
    for (const c of people) if (c.lorebook) wanted.add(c.lorebook);
    if (des.autoLink && stBooks) {
        const names = new Set(people.map(c => lower(c.name)));
        for (const b of stBooks) if (names.has(lower(b))) wanted.add(b);
    }
    const hereBooks = new Set(books.filter(b => b.from).map(b => b.from));
    const inSt = stBooks ? new Set(stBooks) : null;
    const lore = { wanted: [...wanted], fresh: [], here: 0, missing: [] };
    for (const name of lore.wanted) {
        if (hereBooks.has(name)) lore.here++;
        else if (inSt && !inSt.has(name)) lore.missing.push(name);
        else lore.fresh.push(name);
    }
    // Books that are here, or will be, and are not yet attached to the campaign their DES campaign is here.
    let attach = 0;
    const idOf = new Map(books.filter(b => b.from).map(b => [b.from, b.id]));
    for (const c of going) {
        if (c.to.kind !== 'here' || c.to.linked) continue;
        const at = hereOf(`c:${c.to.worldId}:${c.to.campaignId}`, worlds);
        attach += c.books.filter(b => !lore.missing.includes(b) && !(idOf.has(b) && at && at.campaign.lorebooks.includes(idOf.get(b)))).length;
    }
    lore.attach = attach;

    // Settings: only the ones with a counterpart here, and only when ticked (ticked to start with until they have been copied once).
    const values = (settings && settings.values) || {};
    const parts = [];
    if (values.items) parts.push('Items');
    if (values.dice) parts.push('Dice');
    if (values.look) parts.push('how Cast Chat looks');
    if (values.voice) parts.push('Reading aloud');
    const copiedAt = (settings && settings.copiedAt) || 0;
    const tick = choices && typeof choices.settings === 'boolean' ? choices.settings : !copiedAt;
    const prefs = { parts, values, copiedAt, on: parts.length > 0 && tick };

    // What has no home here yet.
    const hub = des.kept && des.kept.hub ? des.kept.hub : {};
    const count = (o) => (o && typeof o === 'object' ? Object.keys(o).length : 0);
    const kept = { worlds: desWorlds.length, maps: count(hub.maps), news: count(hub.news), savedAt: keptAt };
    kept.due = !keptAt && (kept.worlds + kept.maps + kept.news) > 0;

    // The voices made with Google in DES: known as already here by Google's id for each.
    const listed = new Set(list(voices && voices.here).map(v => v.id));
    const madeThere = list(voices && voices.made).filter(v => v && typeof v.id === 'string' && v.id);
    const made = { fresh: madeThere.filter(v => !listed.has(v.id)), here: madeThere.filter(v => listed.has(v.id)).length };

    const fresh = stories.reduce((n, s) => n + s.chapters.filter(c => c.what === 'new').length, 0);
    const here = stories.reduce((n, s) => n + s.chapters.filter(c => c.what === 'here' || c.what === 'named').length, 0);
    const counts = {
        campaigns: campaigns.filter(c => c.to.kind === 'new').length,
        worlds: new Set(campaigns.filter(c => c.to.kind === 'new' && c.to.newWorld).map(c => c.to.newWorld.key)).size,
        stories: stories.filter(s => s.to.kind !== 'none' && !s.to.storyId && s.chapters.some(c => c.what === 'new')).length,
        chapters: fresh,
        chaptersHere: here,
        states: stories.filter(s => s.state.due).length,
        books: lore.fresh.length,
        attach,
        characters: characters ? characters.fresh + characters.pending : 0,
        versions: characters ? characters.versions : 0,
        colours: characters ? characters.colours : 0,
        voices: made.fresh.length,
    };
    const anything = counts.campaigns + counts.chapters + counts.states + counts.books + counts.attach + counts.characters + counts.versions + counts.colours + counts.voices > 0 || prefs.on || kept.due;
    return { campaigns, stories, characters, links, lore, settings: prefs, kept, voices: made, counts, anything };
}

/** The choices a plan was made with, as the form names them: { 'campaign:<id>': place, 'story:<key>': place }. */
export const choicesOf = (plan) => ({
    campaigns: Object.fromEntries(plan.campaigns.map(c => [c.id, c.target])),
    stories: Object.fromEntries(plan.stories.map(s => [s.key, s.target])),
    settings: plan.settings.on,
});
