/**
 * Which lorebooks are used where. A world, a campaign, a story and a
 * character each keep a list of book ids (`lorebooks`); none of them owns
 * a book. A chapter uses its world's, its campaign's and its story's
 * books, and the books of the characters playing in it.
 *
 * Pure. `path` is as in src/model.js: [] the world, [campaignId] or
 * [campaignId, storyId].
 */

import { bookIds, findCampaign, findStory, normalizeWorld } from './model.js';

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
