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
 * Nothing here names a character: an intro is written once and played by
 * whoever is picked when the story starts, so `{{user}}` in its text stands
 * for them until then (`fillNames`).
 *
 * Pure: worlds in, new worlds out. The records' shapes are in src/model.js
 * (`normalizeOpening`, `normalizeStoryOpening`).
 */

import { newId, normalizeOpening, normalizeStoryOpening, findCampaign, findStory, touch, MAX_OPENINGS } from './model.js';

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

/** What a form's choice of intro is called there: one written in the form, the story's own, none, or (anything else) the id of one of the campaign's. */
export const PICK = Object.freeze({ own: 'new', story: 'story', none: 'none' });

/**
 * The intro a form chose, as a story would keep it: { opening } ({ title, text, from }, or null for none), or
 * { error } with what to say when the choice can't be used.
 * @param {object} campaign
 * @param {object|null} story     the story a chapter is started in, when there is one
 * @param {object} pick
 * @param {string} pick.openingId  PICK.own, PICK.story, PICK.none, an intro's id, or '' when nothing was picked
 * @param {string} [pick.opening]  what was typed, for PICK.own
 * @param {string} [pick.title]    its title, where the form asks for one
 * @param {object} [opt]
 * @param {boolean} [opt.must]     a choice has to be made while the campaign has intros to choose from, and one
 *                                 that was to be written has to be written; without it, nothing typed is no intro
 */
export function chosen(campaign, story, { openingId = '', opening = '', title = '' } = {}, { must = false } = {}) {
    const offered = !!campaign && campaign.openings.length > 0;
    if (openingId === PICK.none) return { opening: null };
    if (openingId === PICK.story) return story && story.opening ? { opening: story.opening } : { error: 'This story has no intro of its own any more. Pick another way to begin.' };
    if (openingId === PICK.own || !openingId) {
        const own = normalizeStoryOpening({ title, text: opening });
        if (own) return { opening: own };
        if (must && offered) return { error: openingId ? 'Write the intro first, or pick "No intro".' : 'Pick how the story begins: one of the intros, one you write here, or no intro.' };
        return { opening: null };
    }
    const found = findOpening(campaign, openingId);
    return found ? { opening: copyOf(found) } : { error: 'That intro is no longer in this campaign. Pick another.' };
}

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
