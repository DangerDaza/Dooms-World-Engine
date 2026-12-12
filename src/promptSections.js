/**
 * The kinds of text Dooms World Engine adds to a prompt, called sections,
 * and how much of the context each may take. Pure.
 *
 * Every piece of added text belongs to one section: a piece of a registry
 * entry says which (src/prompts.js), and a lorebook entry belongs to
 * 'canon' when its book is a story's canon book and to 'lorebooks'
 * otherwise. The space limits (src/promptPlan.js for registry text,
 * src/loreSpace.js for lorebook entries) and the prompt viewer
 * (src/promptViewScreens.js) both go by this list.
 *
 * A new kind of added text is a line here, with the share it starts
 * with. An id nobody listed counts as 'other'.
 */

export const SECTIONS = Object.freeze([
    Object.freeze({ id: 'rules', name: 'Narrator rules', about: 'What the narrator is told to do, and how to mark who is speaking. Always sent whole.', always: true }),
    Object.freeze({ id: 'setting', name: 'Setting and player characters', about: 'The world, campaign and story descriptions, and who the player characters are.', share: 10 }),
    Object.freeze({ id: 'personality', name: 'Personality', about: 'The personality and quotes of each character in the scene.', share: 8 }),
    Object.freeze({ id: 'relationships', name: 'Relationships', about: 'What each character in the scene has lived through, and how they stand with the others.', share: 7 }),
    Object.freeze({ id: 'canon', name: 'Canon', about: 'The story so far, from the story\'s canon lorebook.', share: 10, lore: true }),
    Object.freeze({ id: 'lorebooks', name: 'Lorebooks', about: 'The entries SillyTavern picked from the chapter\'s lorebooks.', share: 10, lore: true }),
    Object.freeze({ id: 'trackers', name: 'Items and quests', about: 'What the player characters carry, and the story\'s quests.', share: 7 }),
    Object.freeze({ id: 'other', name: 'Everything else', about: 'Anything else Dooms World Engine adds.', share: 3 }),
]);

export const OTHER = 'other';
export const MAX_SHARE = 90;

const BY_ID = new Map(SECTIONS.map(s => [s.id, s]));

/** The section an id names; anything unknown is 'other'. */
export const sectionOf = (id) => BY_ID.get(id) || BY_ID.get(OTHER);
export const sectionId = (id) => sectionOf(id).id;

/** The sections that have a share to set (all but the ones always sent whole). */
export const LIMITED = Object.freeze(SECTIONS.filter(s => !s.always));

export const defaultShares = () => Object.fromEntries(LIMITED.map(s => [s.id, s.share]));

const wholeShare = (v, fallback) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(MAX_SHARE, Math.max(0, Math.round(v))) : fallback);

/**
 * The saved setting: { on, shares: { sectionId: percent of the context } }.
 * Anything missing or malformed gets its starting value, so a section
 * added later has a share at once.
 */
export function normalizeLimits(raw) {
    const r = raw && typeof raw === 'object' ? raw : {};
    const given = r.shares && typeof r.shares === 'object' ? r.shares : {};
    return {
        on: r.on !== false,
        shares: Object.fromEntries(LIMITED.map(s => [s.id, wholeShare(given[s.id], s.share)])),
    };
}

/** The setting with one section's share changed. */
export function withShare(limits, id, percent) {
    const clean = normalizeLimits(limits);
    const section = BY_ID.get(id);
    if (!section || section.always) return clean;
    return { ...clean, shares: { ...clean.shares, [id]: wholeShare(Number(percent), clean.shares[id]) } };
}

/** How much of the context every section may take together, in percent. */
export const totalShare = (limits) => Object.values(normalizeLimits(limits).shares).reduce((sum, n) => sum + n, 0);

/**
 * How many tokens each section may take: { sectionId: tokens }, with
 * Infinity for no limit (limits switched off, a section always sent
 * whole, or a context whose size isn't known).
 * @param {object} limits   the saved setting
 * @param {number} context  the room a prompt has, in tokens
 */
export function roomOf(limits, context) {
    const clean = normalizeLimits(limits);
    const known = typeof context === 'number' && Number.isFinite(context) && context > 0;
    return Object.fromEntries(SECTIONS.map(s => [s.id, s.always || !clean.on || !known ? Infinity : Math.floor(context * clean.shares[s.id] / 100)]));
}

/** A rough size for text nobody has counted yet: about three and a third characters to a token. */
export const estimateTokens = (text) => Math.ceil(String(text || '').length / 3.35);
