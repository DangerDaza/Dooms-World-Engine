/**
 * The world model: World > Campaign > Story > Chapter.
 *
 * Pure data and functions, no SillyTavern, so it runs under `npm test`.
 * Every record has its own id, never its name, so two things with the
 * same name never collide. Functions return new objects; nothing is
 * changed in place.
 */

import { normalizeQuests } from './quests.js';
import { normalizeHandoff } from './handoffNote.js';

export const MODEL_VERSION = 1;
export const MAX_NAME = 80;
export const MAX_ABOUT = 2000;
export const MAX_SUMMARY = 200;
/** 'open': the chapter being played. 'ended': finished, kept to read. A campaign has at most one open chapter. */
export const CHAPTER_STATUS = Object.freeze(['open', 'ended']);
/** What kind of place a world is. Its sphere on the Worlds screen is drawn from this (src/worldLooks.js). */
export const WORLD_TYPES = Object.freeze(['planet', 'city', 'realm', 'land', 'station']);
export const DEFAULT_WORLD_TYPE = 'planet';    // what a world saved before there were kinds is taken to be
export const MAX_SEED = 100000;

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const text = (v, max) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const longText = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const time = (v) => (Number.isFinite(v) && v > 0 ? v : 0);

/** A new id with a kind prefix, such as w_, c_, s_ or ch_. Random enough for one person's library. */
export function newId(prefix, random = Math.random) {
    let s = '';
    for (let i = 0; i < 10; i++) s += Math.floor(random() * 36).toString(36);
    return `${prefix}_${s}`;
}

const validId = (v, prefix) => typeof v === 'string' && new RegExp(`^${prefix}_[a-z0-9]{4,32}$`).test(v);

/**
 * A symbol: the id of one of the drawings in src/icons.js, or '' when none was picked. Only its shape is
 * checked here, so this file needs no list of drawings; the screens show the plain one for an id they don't have.
 */
const symbol = (v) => (typeof v === 'string' && /^[a-z0-9-]{1,40}$/.test(v) ? v : '');

export const MAX_BOOK_LINKS = 60;
export const MAX_BOOK_NAME = 120;

/**
 * Whether something can be the name of one of SillyTavern's lorebooks, which is how a book is linked
 * (src/lorebooks.js): some text with no spaces round it and nothing in it that is not a letter or a mark.
 */
export const isBookName = (v) => typeof v === 'string' && v.length > 0 && v.length <= 200 && v === v.trim() && !/[\u0000-\u001f]/.test(v);

/**
 * The lorebooks a record links to: SillyTavern's own books, by name, each once. A book has no id in
 * SillyTavern, so this is the one link that goes by name. (The function keeps its older name: before
 * 13 Dec 2026 Dooms World Engine kept its own copies of books and linked them by id.)
 */
export const bookIds = (raw) => [...new Set((Array.isArray(raw) ? raw : []).filter(isBookName))].slice(0, MAX_BOOK_LINKS);

function normalizeList(raw, normalizeOne) {
    const seen = new Set();
    const out = [];
    for (const item of Array.isArray(raw) ? raw : []) {
        const n = normalizeOne(item);
        if (!n || seen.has(n.id)) continue;
        seen.add(n.id);
        out.push(n);
    }
    return out;
}

/**
 * Where a record was copied from, when it was (src/desCopyPlan.js): { from: 'des', key, at }, and on a story
 * `state`, when what it carried (items, quests, canon) came over. Null for a record made here.
 */
export function normalizeCopied(raw) {
    if (!isObj(raw) || raw.from !== 'des' || typeof raw.key !== 'string') return null;
    const key = raw.key.trim().slice(0, 200);
    if (!key) return null;
    return { from: 'des', key, at: time(raw.at), ...(time(raw.state) ? { state: time(raw.state) } : {}) };
}

/** The mark as a record keeps it: nothing at all on a record made here, so files from before the mark read the same. */
const copied = (raw) => { const c = normalizeCopied(raw); return c ? { imported: c } : {}; };

export const MAX_CAST_KEPT = 24;

/**
 * What the person asked of Cast View in a chapter (src/castHere.js): who they brought in and when (`at`: how many
 * messages the chat had), and who they hid, by key (a character's id, or `~name` for someone the library doesn't know).
 */
export function normalizeCastKept(raw) {
    const r = isObj(raw) ? raw : {};
    const ins = new Map();
    for (const e of Array.isArray(r.in) ? r.in : []) {
        if (!isObj(e) || !validId(e.id, 'char')) continue;
        ins.delete(e.id);    // brought in again: the later time counts
        ins.set(e.id, { id: e.id, at: Number.isInteger(e.at) && e.at >= 0 ? e.at : 0 });
    }
    const out = new Set((Array.isArray(r.out) ? r.out : []).filter(k => validId(k, 'char') || (typeof k === 'string' && /^~\S[^\n]{0,79}$/.test(k))));
    return { in: [...ins.values()].slice(-MAX_CAST_KEPT), out: [...out].slice(-MAX_CAST_KEPT * 4) };
}

export const MAX_OPENING = 6000;
/** How many intros a campaign keeps. */
export const MAX_OPENINGS = 40;

/** One of a campaign's Scene Zero intros: a title and the text the narrator opens with. One without text is nothing. */
export function normalizeOpening(raw) {
    if (!isObj(raw) || !validId(raw.id, 'op')) return null;
    const body = longText(raw.text, MAX_OPENING);
    if (!body) return null;
    return { id: raw.id, title: text(raw.title, MAX_NAME), text: body };
}

/**
 * A story's own intro: { title, text, from }, or null for a story with none. It is a copy, so changing it never
 * changes the campaign's list; `from` is the id of the campaign's intro it was copied from, '' for one written for
 * this story alone.
 */
export function normalizeStoryOpening(raw) {
    if (!isObj(raw)) return null;
    const body = longText(raw.text, MAX_OPENING);
    if (!body) return null;
    return { title: text(raw.title, MAX_NAME), text: body, from: validId(raw.from, 'op') ? raw.from : '' };
}

export function normalizeChapter(raw) {
    if (!isObj(raw) || !validId(raw.id, 'ch')) return null;
    return {
        id: raw.id,
        title: text(raw.title, MAX_NAME),
        status: CHAPTER_STATUS.includes(raw.status) ? raw.status : 'open',
        players: [...new Set((Array.isArray(raw.players) ? raw.players : []).filter(p => typeof p === 'string' && /^char_[a-z0-9]{4,32}$/.test(p)))].slice(0, 8),    // character ids from the library
        chat: text(raw.chat, 200),
        summary: text(raw.summary, MAX_SUMMARY),    // one line for the chapter list, written by the person
        recap: longText(raw.recap, MAX_ABOUT),
        handoff: normalizeHandoff(raw.handoff),    // the note written when it ended, for the chapter after it (src/handoffNote.js)
        carried: normalizeHandoff(raw.carried),    // the note it began with: its own copy of the chapter before's, told to the narrator and crossed off as it goes
        startedAt: time(raw.startedAt),
        endedAt: time(raw.endedAt),
        playedAt: time(raw.playedAt) || time(raw.startedAt),    // when it was last played; a chapter from before this was kept counts from its start
        cast: normalizeCastKept(raw.cast),    // who the person brought into Cast View or hid from it
        ...copied(raw.imported),    // the DES scene it is a copy of, when it is one
    };
}

/**
 * A campaign's stories with at most one chapter open, all its stories
 * counted together: the open chapter played last stays open and any other
 * is finished. Files from before this rule may hold several.
 */
function oneOpen(stories) {
    let keep = null;
    for (const s of stories) for (const ch of s.chapters) if (ch.status === 'open' && (!keep || ch.playedAt >= keep.playedAt)) keep = ch;
    const extra = (ch) => ch.status === 'open' && ch !== keep;
    return stories.map(s => (s.chapters.some(extra)
        ? { ...s, chapters: s.chapters.map(ch => (extra(ch) ? { ...ch, status: 'ended', endedAt: ch.endedAt || ch.playedAt } : ch)) }
        : s));
}

export function normalizeStory(raw) {
    if (!isObj(raw) || !validId(raw.id, 's')) return null;
    return {
        id: raw.id,
        name: text(raw.name, MAX_NAME),
        about: longText(raw.about, MAX_ABOUT),
        lorebooks: bookIds(raw.lorebooks),
        createdAt: time(raw.createdAt),
        opening: normalizeStoryOpening(raw.opening),    // its Scene Zero intro: the story's own copy of how it begins, or null (src/openings.js)
        chapters: normalizeList(raw.chapters, normalizeChapter),
        quests: normalizeQuests(raw.quests),    // what its player characters are working toward, kept from chapter to chapter (src/quests.js)
        ...copied(raw.imported),    // the DES story it is a copy of, when it is one
    };
}

export function normalizeCampaign(raw) {
    if (!isObj(raw) || !validId(raw.id, 'c')) return null;
    return {
        id: raw.id,
        name: text(raw.name, MAX_NAME),
        icon: symbol(raw.icon),    // the symbol on its card; '' in a file from before campaigns had one
        about: longText(raw.about, MAX_ABOUT),
        lorebooks: bookIds(raw.lorebooks),
        createdAt: time(raw.createdAt),
        openings: normalizeList(raw.openings, normalizeOpening).slice(0, MAX_OPENINGS),    // its Scene Zero intros: the ways a story in it can begin (src/openings.js)
        stories: oneOpen(normalizeList(raw.stories, normalizeStory)),
        ...copied(raw.imported),    // the DES campaign it is a copy of, when it is one
    };
}


/** A number from an id, the same every time: what a world's shapes are drawn from until it is given a seed of its own. */
export function seedOf(id) {
    let h = 2166136261;
    for (const ch of String(id || '')) h = Math.imul(h ^ ch.codePointAt(0), 16777619);
    return (h >>> 0) % MAX_SEED;
}

/**
 * How a world's sphere is drawn: its kind, its colours (one of that kind's
 * sets by name, or '' to leave the choice to the seed) and the seed its
 * shapes come from. The same three fields sit on a world and on its entry
 * in the index.
 */
export function normalizeLook(raw, id) {
    const r = isObj(raw) ? raw : {};
    return {
        type: WORLD_TYPES.includes(r.type) ? r.type : DEFAULT_WORLD_TYPE,
        colours: typeof r.colours === 'string' && /^[a-z]{1,20}$/.test(r.colours) ? r.colours : '',
        seed: Number.isInteger(r.seed) && r.seed >= 0 ? r.seed % MAX_SEED : seedOf(id),
    };
}

/**
 * Openings were the world's before they were a campaign's ("reusable in any chapter of this world"). A file from
 * then hands each one to every campaign it has, which is where they were offered, and the world keeps none. A
 * world with no campaign yet holds them until it has one. So `openings` on a world is only ever that leftover.
 */
function handedDown(campaigns, old) {
    if (!old.length || !campaigns.length) return { campaigns, openings: old };
    const withOld = (c) => ({ ...c, openings: [...c.openings, ...old.filter(o => !c.openings.some(x => x.id === o.id))].slice(0, MAX_OPENINGS) });
    return { campaigns: campaigns.map(withOld), openings: [] };
}

export function normalizeWorld(raw) {
    if (!isObj(raw) || !validId(raw.id, 'w')) return null;
    return {
        v: MODEL_VERSION,
        id: raw.id,
        name: text(raw.name, MAX_NAME),
        ...normalizeLook(raw, raw.id),
        about: longText(raw.about, MAX_ABOUT),
        lorebooks: bookIds(raw.lorebooks),    // the books every chapter in this world uses
        createdAt: time(raw.createdAt),
        updatedAt: time(raw.updatedAt),
        ...handedDown(normalizeList(raw.campaigns, normalizeCampaign), normalizeList(raw.openings, normalizeOpening)),    // campaigns, and openings (below)
        ...copied(raw.imported),    // the DES world it is a copy of, when it is one
    };
}

/** What a name-less record is shown as. */
export const displayName = (rec, fallback) => (rec && rec.name) || (rec && rec.title) || fallback;

// ─── Making things ─────────────────────────────────────────────────────────

/** A new world. `look` may name its kind, colours and seed (normalizeLook); left out, it is a planet. */
export function makeWorld(name, now = Date.now(), random = Math.random, look = {}) {
    return normalizeWorld({ ...look, id: newId('w', random), name, createdAt: now, updatedAt: now, campaigns: [], openings: [] });
}

/** The world drawn another way: any of { type, colours, seed }; what is left out stays. */
export function setLook(world, look, now = Date.now()) {
    return touch({ ...world, ...normalizeLook({ type: world.type, colours: world.colours, seed: world.seed, ...look }, world.id) }, now);
}

/** The world as changed just now. */
export const touch = (world, now) => ({ ...world, updatedAt: now });

/** The world with a new campaign at the end; { world, campaign }. `fields` is its name, or { name, icon, about }. */
export function addCampaign(world, fields, now = Date.now(), random = Math.random) {
    const { name = '', icon = '', about = '' } = isObj(fields) ? fields : { name: fields };
    const campaign = normalizeCampaign({ id: newId('c', random), name, icon, about, createdAt: now, stories: [] });
    return { world: touch({ ...world, campaigns: [...world.campaigns, campaign] }, now), campaign };
}

/**
 * The world with a campaign's name, symbol and description changed: whichever of { name, icon, about }
 * `patch` holds. Everything else of the campaign is kept. The same world back when it isn't there.
 */
export function setCampaign(world, campaignId, patch, now = Date.now()) {
    const old = findCampaign(world, campaignId);
    if (!old || !isObj(patch)) return world;
    const next = { ...old };
    for (const key of ['name', 'icon', 'about']) if (key in patch) next[key] = patch[key];
    const clean = normalizeCampaign(next);
    return touch({ ...world, campaigns: world.campaigns.map(c => (c.id === campaignId ? clean : c)) }, now);
}

/**
 * The world with a new story at the end of a campaign; { world, story }, or null when the campaign isn't there.
 * `fields` is its name, or { name, opening }: the opening is the story's own intro (normalizeStoryOpening).
 */
export function addStory(world, campaignId, fields, now = Date.now(), random = Math.random) {
    if (!findCampaign(world, campaignId)) return null;
    const { name = '', opening = null } = isObj(fields) ? fields : { name: fields };
    const story = normalizeStory({ id: newId('s', random), name, opening, createdAt: now, chapters: [] });
    const campaigns = world.campaigns.map(c => (c.id === campaignId ? { ...c, stories: [...c.stories, story] } : c));
    return { world: touch({ ...world, campaigns }, now), story };
}

/**
 * The world with a new chapter at the end of a story; { world, chapter },
 * or null when the story isn't there. The new chapter is the campaign's
 * open one: a chapter that was open anywhere in the campaign is finished.
 */
export function addChapter(world, campaignId, storyId, { title = '', players = [], chat = '' } = {}, now = Date.now(), random = Math.random) {
    const story = findStory(findCampaign(world, campaignId), storyId);
    if (!story) return null;
    const chapter = normalizeChapter({ id: newId('ch', random), title, players, chat, status: 'open', startedAt: now, playedAt: now });
    const finished = (ch) => (ch.status === 'open' ? { ...ch, status: 'ended', endedAt: now } : ch);
    const campaigns = world.campaigns.map(c => (c.id !== campaignId ? c : {
        ...c, stories: c.stories.map(s => {
            const chapters = s.chapters.some(ch => ch.status === 'open') ? s.chapters.map(finished) : s.chapters;
            return s.id === storyId ? { ...s, chapters: [...chapters, chapter] } : chapters === s.chapters ? s : { ...s, chapters };
        }),
    }));
    return { world: touch({ ...world, campaigns }, now), chapter };
}

/** Sets the description ("about") of [] the world, [campaignId] or [campaignId, storyId]. */
export function setAbout(world, path, about, now = Date.now()) {
    const clean = longText(about, MAX_ABOUT);
    const [cid, sid] = path;
    if (!cid) return touch({ ...world, about: clean }, now);
    const campaigns = world.campaigns.map(c => {
        if (c.id !== cid) return c;
        if (!sid) return { ...c, about: clean };
        return { ...c, stories: c.stories.map(s => (s.id === sid ? { ...s, about: clean } : s)) };
    });
    return touch({ ...world, campaigns }, now);
}

/** The world with one chapter's fields changed (id and startedAt kept). The same world back when it isn't there. */
export function setChapter(world, chapterId, patch, now = Date.now()) {
    let hit = false;
    const campaigns = world.campaigns.map(c => ({
        ...c,
        stories: c.stories.map(s => ({
            ...s,
            chapters: s.chapters.map(ch => {
                if (ch.id !== chapterId) return ch;
                const next = normalizeChapter({ ...ch, ...patch, id: ch.id, startedAt: ch.startedAt });
                if (!next) return ch;
                hit = true;
                return next;
            }),
        })),
    }));
    return hit ? touch({ ...world, campaigns }, now) : world;
}

/** Where a chapter is: { campaign, story, chapter }, or null. */
export function locateChapter(world, chapterId) {
    for (const campaign of world ? world.campaigns : []) {
        for (const story of campaign.stories) {
            const chapter = story.chapters.find(c => c.id === chapterId);
            if (chapter) return { campaign, story, chapter };
        }
    }
    return null;
}

// ─── Open and finished chapters ────────────────────────────────────────────

/** What a chapter is called: its title, or "Chapter 3" by its place in its story (from 1). */
export const chapterName = (chapter, number) => (chapter && chapter.title) || `Chapter ${number || 1}`;

/**
 * The campaign's open chapter, the one being played:
 * { story, chapter, number } (its place in its story, from 1), or null
 * when every chapter is finished or there are none.
 */
export function openChapterOf(campaign) {
    for (const story of campaign ? campaign.stories : []) {
        const i = story.chapters.findIndex(ch => ch.status === 'open');
        if (i >= 0) return { story, chapter: story.chapters[i], number: i + 1 };
    }
    return null;
}

/**
 * The world with a chapter finished: kept to read, no longer played. A
 * `summary` given here becomes its line in the chapter list. The same world
 * back when the chapter isn't there or is finished already.
 */
export function finishChapter(world, chapterId, { summary } = {}, now = Date.now()) {
    const where = locateChapter(world, chapterId);
    if (!where || where.chapter.status !== 'open') return world;
    return setChapter(world, chapterId, { status: 'ended', endedAt: now, ...(summary === undefined ? {} : { summary }) }, now);
}

/**
 * The world with a finished chapter open again. Only while its campaign
 * has no open chapter: the same world back otherwise.
 */
export function reopenChapter(world, chapterId, now = Date.now()) {
    const where = locateChapter(world, chapterId);
    if (!where || where.chapter.status !== 'ended' || openChapterOf(where.campaign)) return world;
    return setChapter(world, chapterId, { status: 'open', endedAt: 0 }, now);
}

/** The world with an open chapter marked as played just now. The same world back for a finished or missing one. */
export function playedChapter(world, chapterId, now = Date.now()) {
    const where = locateChapter(world, chapterId);
    if (!where || where.chapter.status !== 'open') return world;
    return setChapter(world, chapterId, { playedAt: now }, now);
}

// ─── Finding things ────────────────────────────────────────────────────────

export const findCampaign = (world, id) => (world ? world.campaigns.find(c => c.id === id) || null : null);
export const findStory = (campaign, id) => (campaign ? campaign.stories.find(s => s.id === id) || null : null);
export const findChapter = (story, id) => (story ? story.chapters.find(c => c.id === id) || null : null);

// ─── Renaming and removing ─────────────────────────────────────────────────

/**
 * Renames whatever `path` points at: [] the world, [campaignId], or
 * [campaignId, storyId]. The same world back when nothing matched.
 */
export function rename(world, path, name, now = Date.now()) {
    const clean = text(name, MAX_NAME);
    const [cid, sid] = path;
    if (!cid) return touch({ ...world, name: clean }, now);
    let hit = false;
    const campaigns = world.campaigns.map(c => {
        if (c.id !== cid) return c;
        if (!sid) { hit = true; return { ...c, name: clean }; }
        return { ...c, stories: c.stories.map(s => (s.id === sid ? (hit = true, { ...s, name: clean }) : s)) };
    });
    return hit ? touch({ ...world, campaigns }, now) : world;
}

/** Removes the campaign [campaignId] or the story [campaignId, storyId]. The same world back when nothing matched. */
export function remove(world, path, now = Date.now()) {
    const [cid, sid] = path;
    if (!cid) return world;
    if (!sid) {
        const campaigns = world.campaigns.filter(c => c.id !== cid);
        return campaigns.length === world.campaigns.length ? world : touch({ ...world, campaigns }, now);
    }
    let hit = false;
    const campaigns = world.campaigns.map(c => {
        if (c.id !== cid) return c;
        const stories = c.stories.filter(s => s.id !== sid);
        if (stories.length !== c.stories.length) hit = true;
        return { ...c, stories };
    });
    return hit ? touch({ ...world, campaigns }, now) : world;
}

// ─── Counting, for lists ───────────────────────────────────────────────────

export function countsOf(world) {
    let stories = 0;
    let chapters = 0;
    for (const c of world.campaigns) {
        stories += c.stories.length;
        for (const s of c.stories) chapters += s.chapters.length;
    }
    return { campaigns: world.campaigns.length, stories, chapters };
}

/** The short entry the index keeps for a world, so the Worlds screen never opens every file. */
export function indexEntryOf(world) {
    return { id: world.id, name: world.name, updatedAt: world.updatedAt, ...countsOf(world), type: world.type, colours: world.colours, seed: world.seed };
}
