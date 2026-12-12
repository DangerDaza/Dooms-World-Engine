/**
 * The record of what Dooms World Engine added to one prompt, as the
 * prompt viewer shows it. Pure.
 *
 * It is put together when SillyTavern has built the request for a reply:
 * the plan that was written (src/promptPlan.js), what the lorebook scan
 * sent and left out (src/loreSpace.js), and the finished prompt itself,
 * which every piece is looked for in, so the viewer can say when
 * SillyTavern did not carry one over.
 *
 * { v, at, type, ref, names: { world, campaign, story, chapter },
 *   room,            how many tokens a prompt has room for (0: not known)
 *   limited,         whether the space limits were on
 *   total,           about how many tokens the whole prompt was (0: not known)
 *   loreBudgetHit,   SillyTavern's own lorebook budget ran out during the scan
 *   sections: [{ id, name, room (null: no limit), used,
 *                pieces: [{ title, from, text, full, size, state, found }] }],
 *   entries: [{ key, label, where, depth, text, found }] }    the registry texts exactly as written
 *
 * state: 'sent', 'cut' (sent, but cut short; `full` holds all of it) or
 * 'out' (left out to keep the section within its share).
 * found: true, false (not in the prompt SillyTavern built) or null (can't
 * be told: the prompt wasn't seen, or the text holds a {{macro}}
 * SillyTavern fills in).
 */

import { SECTIONS, sectionId } from './promptSections.js';
import { displayName, chapterName } from './model.js';

export const RECORD_VERSION = 1;

/** How a reply was asked for, in words. */
export const TYPE_WORDS = Object.freeze({
    normal: 'a new reply',
    regenerate: 'the reply asked for again',
    swipe: 'another version of the reply',
    continue: 'the reply carried on',
    impersonate: 'a message written for you',
});

const squeeze = (text) => String(text || '').replace(/\s+/g, ' ').trim();

/**
 * The finished prompt as one text, from what SillyTavern is about to
 * send: a list of chat messages, or one string. null when it is neither.
 */
export function promptTextOf(data) {
    const d = data && typeof data === 'object' ? data : {};
    const prompt = d.prompt !== undefined ? d.prompt : d.messages !== undefined ? d.messages : d.input;
    if (typeof prompt === 'string') return prompt;
    if (!Array.isArray(prompt)) return null;
    return prompt.map((m) => {
        const c = m && m.content;
        if (typeof c === 'string') return c;
        return Array.isArray(c) ? c.map(part => (part && typeof part.text === 'string' ? part.text : '')).join('\n') : '';
    }).join('\n');
}

/** Whether a text is in the prompt, ignoring how its spaces and line breaks fell: true, false, or null when it can't be told. */
function finder(promptText) {
    if (typeof promptText !== 'string') return () => null;
    const hay = squeeze(promptText);
    return (text) => {
        const needle = squeeze(text);
        if (!needle || hay.includes(needle)) return true;
        return needle.includes('{{') ? null : false;
    };
}

/**
 * @param {object} parts
 * @param {number} parts.at
 * @param {string} parts.type        how the reply was asked for
 * @param {object} parts.play        the chapter in play (src/play.js)
 * @param {object} parts.plan        from makePlan
 * @param {object|null} parts.lore   { sent, out, budgetHit } from src/loreSpace.js
 * @param {object} parts.room        { sectionId: tokens } as roomOf gives it
 * @param {number} parts.context     the room a prompt has, in tokens
 * @param {boolean} parts.limited    whether the limits were on
 * @param {string|null} parts.promptText  the finished prompt
 */
export function buildRecord({ at, type, play, plan, lore = null, room = {}, context = 0, limited = true, promptText = null }) {
    const found = finder(promptText);
    const labelOf = new Map(plan.prompts.map(p => [p.key, p.label]));
    const loreOf = (id) => [
        ...((lore && lore.sent) || []).filter(e => sectionId(e.section) === id).map(e => ({ ...e, state: 'sent' })),
        ...((lore && lore.out) || []).filter(e => sectionId(e.section) === id).map(e => ({ ...e, state: 'out' })),
    ];
    const sections = SECTIONS.map((s) => {
        const planned = plan.sections.find(x => x.id === s.id) || { used: 0 };
        const fromPlan = plan.pieces.filter(p => p.section === s.id && (!p.head || p.state !== 'out')).map(p => ({    // a heading is listed when it was sent; one with nothing left under it was never going to be
            title: p.label || (p.head ? squeeze(p.text).slice(0, 60) : '') || labelOf.get(p.key) || '',
            from: labelOf.get(p.key) || '',
            text: p.text,
            full: p.full || '',
            size: p.size,
            state: p.state,
            found: p.state === 'out' ? null : found(p.text),
        }));
        const fromLore = loreOf(s.id).map(e => ({
            title: e.title || squeeze(e.text).slice(0, 60) || 'Untitled entry',
            from: e.book || '',
            text: String(e.text || ''),
            full: '',
            size: Number(e.size) || 0,
            state: e.state,
            found: e.state === 'out' ? null : found(e.text),
        }));
        const limit = typeof room[s.id] === 'number' && Number.isFinite(room[s.id]) ? room[s.id] : null;
        return {
            id: s.id,
            name: s.name,
            room: limit,
            used: planned.used + fromLore.filter(e => e.state === 'sent').reduce((sum, e) => sum + e.size, 0),
            pieces: [...fromPlan, ...fromLore],
        };
    });
    const where = play || {};
    const story = where.story || null;
    const number = story && where.chapter ? story.chapters.findIndex(c => c.id === where.chapter.id) + 1 : 0;
    return {
        v: RECORD_VERSION,
        at,
        type: String(type || 'normal'),
        ref: where.world && where.campaign && story && where.chapter
            ? { worldId: where.world.id, campaignId: where.campaign.id, storyId: story.id, chapterId: where.chapter.id } : null,
        names: {
            world: displayName(where.world, 'Untitled world'),
            campaign: displayName(where.campaign, 'Untitled campaign'),
            story: displayName(story, 'Untitled story'),
            chapter: where.chapter ? chapterName(where.chapter, number) : '',
        },
        room: Number.isFinite(context) && context > 0 ? context : 0,
        limited: Boolean(limited),
        total: wholeSize(promptText, plan, lore, sections),
        loreBudgetHit: Boolean(lore && lore.budgetHit),
        sections,
        entries: plan.prompts.filter(p => p.text).map(p => ({ key: p.key, label: p.label, where: p.where, depth: p.depth, text: p.text, found: found(p.text) })),
    };
}

/**
 * About how many tokens the whole prompt was. Only our own text has been
 * counted, so the rest is worked out from its length, at the tokens to a
 * character our own text came to in this very prompt.
 */
function wholeSize(promptText, plan, lore, sections) {
    if (typeof promptText !== 'string') return 0;
    const added = sections.reduce((sum, s) => sum + s.used, 0);
    const ours = plan.pieces.filter(p => p.state !== 'out').reduce((sum, p) => sum + p.text.length, 0)
        + ((lore && lore.sent) || []).reduce((sum, e) => sum + String(e.text || '').length, 0);
    const rest = Math.max(0, promptText.length - ours);
    return added + (ours > 0 && added > 0 ? Math.round(rest * added / ours) : Math.round(rest / 3.35));
}

const text = (v) => (typeof v === 'string' ? v : '');
const whole = (v) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.round(v) : 0);
const STATES = ['sent', 'cut', 'out'];
const tri = (v) => (v === true || v === false ? v : null);

/** A record read back from where it was kept, or null when it isn't one. Anything malformed in it is dropped. */
export function normalizeRecord(raw) {
    if (!raw || typeof raw !== 'object' || raw.v !== RECORD_VERSION || !Array.isArray(raw.sections)) return null;
    const names = raw.names && typeof raw.names === 'object' ? raw.names : {};
    const ref = raw.ref && typeof raw.ref === 'object' && ['worldId', 'campaignId', 'storyId', 'chapterId'].every(k => typeof raw.ref[k] === 'string')
        ? { worldId: raw.ref.worldId, campaignId: raw.ref.campaignId, storyId: raw.ref.storyId, chapterId: raw.ref.chapterId } : null;
    const given = new Map(raw.sections.filter(s => s && typeof s === 'object').map(s => [s.id, s]));
    return {
        v: RECORD_VERSION,
        at: whole(raw.at),
        type: text(raw.type) || 'normal',
        ref,
        names: { world: text(names.world), campaign: text(names.campaign), story: text(names.story), chapter: text(names.chapter) },
        room: whole(raw.room),
        limited: raw.limited !== false,
        total: whole(raw.total),
        loreBudgetHit: raw.loreBudgetHit === true,
        sections: SECTIONS.map((s) => {
            const g = given.get(s.id) || {};
            return {
                id: s.id,
                name: s.name,
                room: typeof g.room === 'number' && Number.isFinite(g.room) && g.room >= 0 ? Math.round(g.room) : null,
                used: whole(g.used),
                pieces: (Array.isArray(g.pieces) ? g.pieces : []).filter(p => p && typeof p === 'object').map(p => ({
                    title: text(p.title), from: text(p.from), text: text(p.text), full: text(p.full), size: whole(p.size),
                    state: STATES.includes(p.state) ? p.state : 'sent', found: tri(p.found),
                })),
            };
        }),
        entries: (Array.isArray(raw.entries) ? raw.entries : []).filter(e => e && typeof e === 'object').map(e => ({
            key: text(e.key), label: text(e.label), where: e.where === 'chat' ? 'chat' : 'prompt', depth: whole(e.depth), text: text(e.text), found: tri(e.found),
        })),
    };
}

/** What the record says in a few numbers, for a summary line: { added, pieces, cut, out, missing }. */
export function tally(record) {
    const pieces = record.sections.flatMap(s => s.pieces);
    return {
        added: record.sections.reduce((sum, s) => sum + s.used, 0),
        pieces: pieces.filter(p => p.state !== 'out').length,
        cut: pieces.filter(p => p.state === 'cut').length,
        out: pieces.filter(p => p.state === 'out').length,
        missing: pieces.filter(p => p.state !== 'out' && p.found === false).length,
    };
}
