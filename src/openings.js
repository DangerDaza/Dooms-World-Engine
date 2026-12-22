/**
 * Scene Zero intros: the ways a story can begin.
 *
 * A campaign keeps a list of them (`campaign.openings`: a title and the
 * text the narrator opens with), in place of the greetings a character
 * card would carry. A story takes a copy of the one picked when it is made
 * (`story.opening`), or one written for it alone, or none; the copy is the
 * story's own, so changing it never changes the campaign's list, and
 * changing the list never changes a story.
 *
 * A story can also begin with every intro at once (`PICK.all`, Dazia,
 * 19 Dec 2026: "make all intros spawn in at first as just swipes of the
 * first one like DES does it"): its chat opens on the first, with the
 * others as swipes of that first message, as SillyTavern does with a
 * card's alternate greetings. The story's copy is the first to begin with
 * and is settled on whichever was showing once the story is played on
 * (`settleOpening`). One intro picked at a story's start opens first in the
 * same way, with the campaign's others as swipes after it (Dazia, on a
 * card, 19 Dec 2026: "Yes, picked one first").
 *
 * Nothing here names a character: an intro is written once and played by
 * whoever is picked when the story starts, so `{{user}}` in its text stands
 * for them until then (`fillNames`).
 *
 * Pure: worlds in, new worlds out. The records' shapes are in src/model.js
 * (`normalizeOpening`, `normalizeStoryOpening`).
 */

import { newId, normalizeOpening, normalizeStoryOpening, findCampaign, findStory, touch, rename, MAX_OPENINGS } from './model.js';

/** One of a campaign's intros by its id, or null. */
export const findOpening = (campaign, id) => (campaign && id ? campaign.openings.find(o => o.id === id) || null : null);

/** Whether a campaign's list is full. */
export const poolFull = (campaign) => !!campaign && campaign.openings.length >= MAX_OPENINGS;

const withCampaign = (world, campaignId, change, now) => touch({ ...world, campaigns: world.campaigns.map(c => (c.id === campaignId ? change(c) : c)) }, now);

/**
 * The world with an intro added to a campaign's list; { world, opening }. The same world and no opening when it
 * has no text, the campaign isn't there, or its list is full.
 */
export function addOpening(world, campaignId, { title = '', text = '' } = {}, now = Date.now(), random = Math.random) {
    const campaign = findCampaign(world, campaignId);
    const opening = campaign && !poolFull(campaign) ? normalizeOpening({ id: newId('op', random), title, text }) : null;
    if (!opening) return { world, opening: null };
    return { world: withCampaign(world, campaignId, c => ({ ...c, openings: [...c.openings, opening] }), now), opening };
}

/**
 * The world with one of a campaign's intros changed: whichever of { title, text } `patch` holds. The same world
 * back when it isn't there or would be left without text. A story that took a copy of it keeps its copy as it was.
 */
export function setOpening(world, campaignId, id, patch, now = Date.now()) {
    const old = findOpening(findCampaign(world, campaignId), id);
    const next = old ? normalizeOpening({ ...old, ...('title' in patch ? { title: patch.title } : {}), ...('text' in patch ? { text: patch.text } : {}) }) : null;
    if (!next) return world;
    return withCampaign(world, campaignId, c => ({ ...c, openings: c.openings.map(o => (o.id === id ? next : o)) }), now);
}

/** The world with an intro taken off a campaign's list. The same world back when it wasn't there. */
export function removeOpening(world, campaignId, id, now = Date.now()) {
    if (!findOpening(findCampaign(world, campaignId), id)) return world;
    return withCampaign(world, campaignId, c => ({ ...c, openings: c.openings.filter(o => o.id !== id) }), now);
}

/** A story's own copy of one of the campaign's intros: { title, text, from }. */
export const copyOf = (opening) => normalizeStoryOpening({ title: opening.title, text: opening.text, from: opening.id });

/**
 * The world with a story's own intro set: { title, text, from }, or null to leave the story without one. The same
 * world back when the story isn't there.
 */
export function setStoryOpening(world, campaignId, storyId, opening, now = Date.now()) {
    if (!findStory(findCampaign(world, campaignId), storyId)) return world;
    const clean = normalizeStoryOpening(opening);
    return withCampaign(world, campaignId, c => ({ ...c, stories: c.stories.map(s => (s.id === storyId ? { ...s, opening: clean } : s)) }), now);
}

/** Whether a campaign's list already holds an intro with this very text, so a story's own need not be added again. */
export const inPool = (campaign, opening) => !!campaign && !!opening && campaign.openings.some(o => o.text === opening.text);

/** What a form's choice of intro is called there: one written in the form, the story's own, none, every intro, carrying on from the last chapter's note (src/handoffNote.js), or (anything else) the id of one of the campaign's. */
export const PICK = Object.freeze({ own: 'new', story: 'story', none: 'none', all: 'all', carry: 'carry' });

/** Whether a campaign has enough intros for "All of them, as swipes" to mean anything: two or more. */
export const offersAll = (campaign) => !!campaign && campaign.openings.length >= 2;

/**
 * What a form that begins a story has picked before anyone touches it: every intro as swipes when there are
 * several, the one intro when there is one, and writing one when there are none.
 */
export function firstPick(campaign) {
    if (offersAll(campaign)) return PICK.all;
    return campaign && campaign.openings.length === 1 ? campaign.openings[0].id : PICK.own;
}

/**
 * The intro a form chose, as a story would keep it: { opening } ({ title, text, from }, or null for none), or
 * { error } with what to say when the choice can't be used. With every intro picked (`PICK.all`) the answer is
 * also `rest`: the other intros, as copies in the list's order, to be swipes of the first message after `opening`.
 * At a story's start (`swipes`) one intro picked has `rest` too: the campaign's others, in the list's order, after
 * the one picked; and so does the story's own copy when it was taken from the campaign's list.
 * @param {object} campaign
 * @param {object|null} story     the story a chapter is started in, when there is one
 * @param {object} pick
 * @param {string} pick.openingId  PICK.own, PICK.story, PICK.none, PICK.all, PICK.carry, an intro's id, or '' when nothing was picked
 * @param {string} [pick.opening]  what was typed, for PICK.own
 * @param {string} [pick.title]    its title, where the form asks for one
 * @param {object} [opt]
 * @param {boolean} [opt.must]     a choice has to be made while the campaign has intros to choose from, and one
 *                                 that was to be written has to be written; without it, nothing typed is no intro
 * @param {boolean} [opt.swipes]   the story begins here (its first chapter), so the campaign's other intros come
 *                                 after one picked from its list as swipes
 */
export function chosen(campaign, story, { openingId = '', opening = '', title = '' } = {}, { must = false, swipes = false } = {}) {
    const offered = !!campaign && campaign.openings.length > 0;
    if (openingId === PICK.none) return { opening: null };
    if (openingId === PICK.carry) {
        // Carrying on from the last chapter's note: what is in the box is the first message, written for it (src/handoff.js `bridgeRequest`) or typed.
        const own = normalizeStoryOpening({ title, text: opening });
        return own ? { opening: own, carry: true } : { error: 'Press "Write one for me" to write the first message from where the last chapter stopped, or type one.' };
    }
    if (openingId === PICK.all) {
        if (!offered) return { error: 'This campaign has no intros any more. Pick another way to begin.' };
        const [first, ...rest] = campaign.openings.map(copyOf);
        return { opening: first, rest };
    }
    if (openingId === PICK.story) {
        if (!story || !story.opening) return { error: 'This story has no intro of its own any more. Pick another way to begin.' };
        const from = swipes ? findOpening(campaign, story.opening.from) : null;
        return withRest({ opening: story.opening }, from ? othersThan(campaign, from, story.opening) : []);
    }
    if (openingId === PICK.own || !openingId) {
        const own = normalizeStoryOpening({ title, text: opening });
        if (own) return { opening: own };
        if (must && offered) return { error: openingId ? 'Write the intro first, or pick "No intro".' : 'Pick how the story begins: one of the intros, one you write here, or no intro.' };
        return { opening: null };
    }
    const found = findOpening(campaign, openingId);
    if (!found) return { error: 'That intro is no longer in this campaign. Pick another.' };
    const picked = copyOf(found);
    return withRest({ opening: picked }, swipes ? othersThan(campaign, found, picked) : []);
}

/** A campaign's intros but one, as copies in the list's order, leaving out any with the same text as `shown`. */
const othersThan = (campaign, one, shown) => campaign.openings.filter(o => o.id !== one.id && o.text !== shown.text).map(copyOf);

/** An answer of `chosen` with `rest` added when there is any. */
const withRest = (answer, rest) => (rest.length ? { ...answer, rest } : answer);

/**
 * An intro's text with `{{user}}` filled in: the name of whoever plays ("Jack", or "Jack and Eli" for several).
 * With no name to give, the text is left as it is.
 */
export function fillNames(text, name) {
    const who = String(name || '').trim();
    const body = String(text || '');
    return who ? body.replace(/\{\{\s*user\s*\}\}/gi, () => who) : body;
}

/** What an intro is called where it has no title. */
export const openingTitle = (opening, fallback = 'Untitled intro') => (opening && opening.title) || fallback;

/**
 * The world with a story's copy of its intro set to the one its first chapter is showing, for a story that began
 * with intros as swipes: the first message of the story's first chapter has swipes, and the text showing is
 * one of the campaign's intros with the names filled in. A story that was named after its intro (its name is the
 * old intro's title) takes the new one's title too. The same world back when there is nothing to settle: another
 * chapter, a first message with one version, the story already holding what shows, or a text that is none of the
 * intros (edited, or an intro changed since).
 * @param {object} world
 * @param {object} ids              { campaignId, storyId, chapterId }
 * @param {object|null} first       the first message of the chapter's chat, as SillyTavern keeps it
 * @param {string} userName         who plays, as their names went into the chat
 */
export function settleOpening(world, { campaignId, storyId, chapterId }, first, userName, now = Date.now()) {
    const campaign = findCampaign(world, campaignId);
    const story = findStory(campaign, storyId);
    if (!story || !story.chapters.length || story.chapters[0].id !== chapterId) return world;
    if (!first || first.is_user || !Array.isArray(first.swipes) || first.swipes.length < 2) return world;
    const shown = String(first.mes || '').trim();
    const as = (o) => fillNames(o.text, userName).trim();
    if (!shown || (story.opening && as(story.opening) === shown)) return world;
    const found = campaign.openings.find(o => as(o) === shown);
    if (!found) return world;
    const was = story.opening;
    let next = setStoryOpening(world, campaignId, storyId, copyOf(found), now);
    if (was && was.title && story.name === was.title && found.title) next = rename(next, [campaignId, storyId], found.title, now);
    return next;
}
