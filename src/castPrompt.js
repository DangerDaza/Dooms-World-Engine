/**
 * What the narrator is told about the characters in the scene: a short
 * note on each, sent with every reply while they are around. Pure.
 *
 * The chapter in play says who is in the scene (`play.scene`,
 * src/scene.js). Each of them gets one block, headed by their name and put
 * together from parts, so everything said about one character is said in
 * one place:
 *
 *     Mara Voss (she/her)
 *     Personality: Dry and guarded. Loyal once won over.
 *     Things Mara Voss would say:
 *     - "You're late. Again."
 *
 * A part is { key, section, build(character, play) => text, rule?, rank? }:
 * `build` gives its lines for one character ('' for nothing to say),
 * `section` is the kind of text it is, for whatever shares out the room in
 * a prompt, `rule` is one line of how to use it, said once at the top
 * when any character has that part, and `rank` says how soon it goes when
 * its section is over its share (higher first; src/promptPlan.js). A new
 * kind of fact about a character (what they remember, who they are to
 * each other) is a new part in CAST_PARTS, built in its own module. A
 * character with nothing to say about them gets no block, and with no
 * blocks there is no text at all.
 *
 * The text is made as a list of pieces in reading order, the most recently
 * named character first, so that it can be measured and cut piece by
 * piece from the end:
 *   { section, text, group, label }             one part of one character (group: the character's id)
 *   { head: true, text, group, label }          the heading over a character's parts
 * Pieces of one group are joined by a line end and groups by an empty
 * line; a heading with nothing left under it is not written.
 *
 * It goes out as the entry `dwe-cast` in src/prompts.js.
 */

import { pickQuotes, quoted, normalizeSending } from './personality.js';
import { standingPart, pastPart } from './memoryPrompt.js';

/** How many characters get a block in one reply: the most recently named ones. */
export const CAST_MAX = 8;

/** The group of the opening lines, which say what the notes are. */
export const ABOUT_GROUP = 'about';

const sendingOf = (play) => normalizeSending(play && play.personality);
const nameOf = (c) => String(c.name || '').trim() || 'this character';

const personalityPart = {
    key: 'personality',
    section: 'personality',
    build: (c, play) => (sendingOf(play).on && c.personality ? `Personality: ${c.personality.replace(/\n{2,}/g, '\n')}` : ''),
};

const quotesPart = {
    key: 'quotes',
    section: 'personality',
    rule: 'The quotes are examples of a character\'s voice, not lines to reuse: write new lines that sound like them.',
    build(c, play) {
        const sending = sendingOf(play);
        const list = sending.on ? pickQuotes(c.quotes || [], sending.quotes, play && play.turn) : [];
        return list.length ? [`Things ${nameOf(c)} would say:`, ...list.map(q => `- ${quoted(q)}`)].join('\n') : '';
    },
};

/** The parts of a character's block, in the order they are written. */
export const CAST_PARTS = Object.freeze([personalityPart, quotesPart, standingPart, pastPart]);    // the last two are memory: how they stand with the others here, and their past (src/memoryPrompt.js)

/** One character's pieces: the heading and each part that has something to say, or none at all. */
export function characterPieces(character, play = null, parts = CAST_PARTS) {
    if (!character) return [];
    const label = nameOf(character);
    const pieces = [];
    for (const part of parts) {
        const text = String(part.build(character, play) || '').trim();
        if (text) pieces.push({ section: part.section || 'other', text, group: character.id, label, part: part.key, ...(typeof part.rank === 'number' ? { rank: part.rank } : {}) });
    }
    if (!pieces.length) return [];
    return [{ head: true, text: character.pronouns ? `${label} (${character.pronouns})` : label, group: character.id, label }, ...pieces];
}

/**
 * Every piece for the chapter in play: a line on what the notes are, then
 * each character in the scene who has something written, the most recently
 * named first, no more than `max` of them. Empty when there is nothing to
 * tell.
 */
export function castPieces(play, { parts = CAST_PARTS, max = CAST_MAX } = {}) {
    const scene = play && Array.isArray(play.scene) ? play.scene : [];
    const cast = [];
    let told = 0;
    for (const c of scene) {
        if (told >= max) break;
        const pieces = characterPieces(c, play, parts);
        if (!pieces.length) continue;
        cast.push(...pieces);
        told++;
    }
    if (!cast.length) return [];
    const used = new Set(cast.map(p => p.part));
    const rules = parts.filter(p => p.rule && used.has(p.key)).map(p => p.rule);
    const about = ['Notes on characters who have come up in the story just now. Being listed here does not mean a character is present. Whenever one of them speaks or acts, keep them true to their notes.', ...rules].join(' ');
    return [{ section: 'rules', text: about, group: ABOUT_GROUP, label: 'About these notes' }, ...cast];
}

/** Pieces as one text: a group's pieces under each other, an empty line between groups, no heading left with nothing under it. */
export function piecesText(pieces) {
    const groups = [];
    for (const p of pieces || []) {
        const last = groups[groups.length - 1];
        if (last && last.group === p.group) last.pieces.push(p); else groups.push({ group: p.group, pieces: [p] });
    }
    return groups
        .filter(g => g.pieces.some(p => !p.head))
        .map(g => g.pieces.map(p => p.text).join('\n'))
        .join('\n\n');
}

/** The whole text for the chapter in play; '' when there is nothing to tell. */
export const castText = (play, opt) => piecesText(castPieces(play, opt));

/** What is told about one character while they are in the scene, as it would be written; '' when nothing is. */
export const characterText = (character, play = null, parts = CAST_PARTS) => piecesText(characterPieces(character, play, parts));
