/**
 * Which lorebooks are used where. A world, a campaign, a story and a
 * character each keep a list of book ids (`lorebooks`); none of them owns
 * a book. A chapter uses its world's, its campaign's and its story's
 * books, and the books of the characters playing in it.
 *
 * Pure. `path` is as in src/model.js: [] the world, [campaignId] or
 * [campaignId, storyId].
 */

import { bookIds, findCampaign, findStory, normalizeWorld, displayName } from './model.js';
import { sortedCharacters, updateCharacter } from './library.js';

/** The book ids linked at `path`; [] when nothing is there. */
export function linkedAt(world, path) {
    const [cid, sid] = path;
    if (!world) return [];
    if (!cid) return world.lorebooks;
    const campaign = findCampaign(world, cid);
    if (!sid) return campaign ? campaign.lorebooks : [];
    const story = findStory(campaign, sid);
    return story ? story.lorebooks : [];
}

/** The world with the books linked at `path` set to `ids`. The same world back when nothing is at `path`. */
export function setLinked(world, path, ids, now = Date.now()) {
    const clean = bookIds(ids);
    const [cid, sid] = path;
    if (!cid) return normalizeWorld({ ...world, lorebooks: clean, updatedAt: now });
    let hit = false;
    const campaigns = world.campaigns.map(c => {
        if (c.id !== cid) return c;
        if (!sid) { hit = true; return { ...c, lorebooks: clean }; }
        return { ...c, stories: c.stories.map(s => (s.id === sid ? (hit = true, { ...s, lorebooks: clean }) : s)) };
    });
    return hit ? normalizeWorld({ ...world, campaigns, updatedAt: now }) : world;
}

/** What is linked above `path`, for showing what a campaign or story already gets: [{ from: 'world'|'campaign', ids }]. */
export function linkedAbove(world, path) {
    const [cid, sid] = path;
    const out = [];
    if (!world || !cid) return out;
    if (world.lorebooks.length) out.push({ from: 'world', ids: world.lorebooks });
    const campaign = findCampaign(world, cid);
    if (sid && campaign && campaign.lorebooks.length) out.push({ from: 'campaign', ids: campaign.lorebooks });
    return out;
}

/**
 * The books a chapter uses, each once, in the order world, campaign,
 * story, then the playing characters: [{ id, from }], where `from` says
 * what linked it first.
 */
export function booksInPlay({ world = null, campaign = null, story = null, players = [] } = {}) {
    const out = [];
    const seen = new Set();
    const take = (ids, from) => {
        for (const id of bookIds(ids)) {
            if (seen.has(id)) continue;
            seen.add(id);
            out.push({ id, from });
        }
    };
    if (world) take(world.lorebooks, 'world');
    if (campaign) take(campaign.lorebooks, 'campaign');
    if (story) take(story.lorebooks, 'story');
    for (const p of players) if (p) take(p.lorebooks, 'character');
    return out;
}

// ─── Every place a book can be attached, for the Lorebooks tab ─────────────

/**
 * Every place a lorebook can be attached, top down: each world, its
 * campaigns and their stories, then each character.
 * [{ key, kind: 'world'|'campaign'|'story'|'character', name, inside, books, route, worldId, path, characterId }]
 * `key` names the place in a form; `inside` says what holds it ("The Eld",
 * "The Eld › Bloodwine"); `route` is the screen where it is looked after.
 */
export function placesOf(worlds = [], library = null) {
    const out = [];
    const byName = (a, b) => (a.name || '').localeCompare(b.name || '') || a.id.localeCompare(b.id);
    for (const w of worlds.filter(Boolean).slice().sort(byName)) {
        const worldName = displayName(w, 'Untitled world');
        out.push({ key: w.id, kind: 'world', name: worldName, inside: '', books: w.lorebooks, route: { level: 'world', worldId: w.id }, worldId: w.id, path: [] });
        for (const c of w.campaigns) {
            const campaignName = displayName(c, 'Untitled campaign');
            out.push({ key: `${w.id}/${c.id}`, kind: 'campaign', name: campaignName, inside: worldName, books: c.lorebooks, route: { level: 'campaign', worldId: w.id, campaignId: c.id }, worldId: w.id, path: [c.id] });
            for (const s of c.stories) {
                out.push({ key: `${w.id}/${c.id}/${s.id}`, kind: 'story', name: displayName(s, 'Untitled story'), inside: `${worldName} › ${campaignName}`, books: s.lorebooks, route: { level: 'story', worldId: w.id, campaignId: c.id, storyId: s.id }, worldId: w.id, path: [c.id, s.id] });
            }
        }
    }
    for (const c of library ? sortedCharacters(library) : []) {
        out.push({ key: c.id, kind: 'character', name: c.name || 'Unnamed', inside: '', books: c.lorebooks || [], route: { level: 'character', characterId: c.id, tab: 'lorebooks' }, characterId: c.id });
    }
    return out;
}

/** Where each book is attached: a Map from a book's id to its places, in the order of placesOf. */
export function attachedTo(places) {
    const out = new Map();
    for (const p of places) {
        for (const id of p.books) {
            if (!out.has(id)) out.set(id, []);
            out.get(id).push(p);
        }
    }
    return out;
}

/**
 * Attaches a book to exactly the places named in `keys` and takes it off
 * every other place. Only what changed comes back, to be saved:
 * { worlds: [world], library: library|null }.
 */
export function attachBook(worlds, library, bookId, keys, now = Date.now()) {
    const want = new Set(keys);
    const withOrWithout = (ids, should) => (should ? [...ids.filter(id => id !== bookId), bookId] : ids.filter(id => id !== bookId));
    const changed = [];
    for (const world of worlds.filter(Boolean)) {
        let next = world;
        for (const p of placesOf([world])) {
            const should = want.has(p.key);
            if (p.books.includes(bookId) !== should) next = setLinked(next, p.path, withOrWithout(linkedAt(next, p.path), should), now);
        }
        if (next !== world) changed.push(next);
    }
    let lib = library;
    for (const c of library ? library.characters : []) {
        const should = want.has(c.id);
        if ((c.lorebooks || []).includes(bookId) !== should) lib = updateCharacter(lib, c.id, { lorebooks: withOrWithout(c.lorebooks || [], should) }, now);
    }
    return { worlds: changed, library: lib !== library ? lib : null };
}

/**
 * Several books at once: puts each of them on every place named in `keys`
 * (`add` true), or takes each of them off those places. A place that is
 * not named and a book that is not named stay as they are. Only what
 * changed comes back, to be saved: { worlds: [world], library: library|null }.
 */
function moveBooks(worlds, library, bookIds, keys, add, now) {
    const want = new Set(keys);
    const ids = [...new Set(bookIds)];
    const after = (had) => (add ? [...had, ...ids.filter(id => !had.includes(id))] : had.filter(id => !ids.includes(id)));
    const changed = [];
    for (const world of worlds.filter(Boolean)) {
        let next = world;
        for (const p of placesOf([world])) {
            if (!want.has(p.key)) continue;
            const had = linkedAt(next, p.path);
            const then = after(had);
            if (then.length !== had.length) next = setLinked(next, p.path, then, now);
        }
        if (next !== world) changed.push(next);
    }
    let lib = library;
    for (const c of library ? library.characters : []) {
        if (!want.has(c.id)) continue;
        const had = c.lorebooks || [];
        const then = after(had);
        if (then.length !== had.length) lib = updateCharacter(lib, c.id, { lorebooks: then }, now);
    }
    return { worlds: changed, library: lib !== library ? lib : null };
}

/** Attaches every book in `bookIds` to every place named in `keys`, on top of what is there. */
export const attachBooks = (worlds, library, bookIds, keys, now = Date.now()) => moveBooks(worlds, library, bookIds, keys, true, now);

/** Takes every book in `bookIds` off every place named in `keys`. The books themselves are untouched. */
export const detachBooks = (worlds, library, bookIds, keys, now = Date.now()) => moveBooks(worlds, library, bookIds, keys, false, now);
