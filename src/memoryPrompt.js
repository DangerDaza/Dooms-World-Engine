/**
 * What the AI is told of what characters remember, while a chapter is
 * played. Pure: it reads `play.memory`, a Map from a character's id to
 * their part of memory for the chapter's campaign, which src/memoryRun.js
 * `prepare` fills before each reply (a prompt entry can't read files).
 *
 *   standingPart, pastPart   two parts of a character's block in the cast
 *                prompt (src/castPrompt.js CAST_PARTS): how a character in
 *                the scene stands with the others there, then their own
 *                past.
 *   playersPastPieces   the player characters' own past, as a prompt
 *                entry of its own (`dwe-player-past` in src/prompts.js):
 *                the cast prompt is about the characters the narrator
 *                voices, and the players are not among them.
 *
 * A relationship is only told when both of its people are in the scene
 * (or one is a player character of the chapter).
 *
 * All of it is in the section 'relationships' (src/promptSections.js), and
 * what matters most is kept longest when that section is over its share
 * (src/promptPlan.js): how the characters in the scene stand with each
 * other and with the players stays to the last, the players' own past
 * goes before that, and the past of the characters in the scene goes
 * first. Within each, whoever was named longest ago goes first.
 */

import { emptyPart, tellOf, tellParts } from './memory.js';

/** How much of one player character's past a prompt carries, in characters. */
export const PLAYER_PAST_BUDGET = 700;

/** A character's part of memory as `play.memory` holds it; an empty one when it was not read, or is not a part at all. */
function partFor(character, play) {
    const part = play && play.memory && typeof play.memory.get === 'function' ? play.memory.get(character.id) : null;
    return part && Array.isArray(part.facts) && Array.isArray(part.relations) ? part : emptyPart();
}

/** Everyone a character in this chapter can be told about: its players, then whoever else is in the scene, each once. */
function around(character, play) {
    const all = [...((play && play.players) || []), ...((play && play.scene) || [])];
    return all.filter((c, i) => c && c.id !== character.id && all.findIndex(x => x && x.id === c.id) === i);
}

/**
 * What a character in the scene remembers, as their block in the cast
 * prompt tells it when nothing is left out: a "With <name>:" line for
 * each of the others there they have something with, then "Their past:".
 * '' when there is nothing.
 */
export function castPart(character, play) {
    if (!character) return '';
    return tellOf(character, partFor(character, play), around(character, play));
}

const halves = (character, play) => (character ? tellParts(character, partFor(character, play), around(character, play)) : { standing: [], past: '' });

/** When the section is over its share, what goes first has the highest number (src/promptPlan.js `rank`). */
const RANK_PLAYERS_PAST = 1;
const RANK_CAST_PAST = 2;

/** The parts of a character's block in the cast prompt (src/castPrompt.js): how they stand with the others here, and their past. */
export const standingPart = Object.freeze({
    key: 'relationships',
    section: 'relationships',
    rule: 'A character\'s "With" lines are how they see that person now, from their own side: keep them true.',
    build: (character, play) => halves(character, play).standing.join('\n'),
});

export const pastPart = Object.freeze({
    key: 'past',
    section: 'relationships',
    rank: RANK_CAST_PAST,
    rule: '"Their past" is what has happened to a character: keep it true.',
    build: (character, play) => halves(character, play).past,
});

/** The group the pieces of the players' past share, so they are written under each other. */
const PLAYERS_GROUP = 'players-past';

/**
 * The player characters' own past, as pieces (src/promptPlan.js): a
 * heading, then one line for each player who has any, the newest facts
 * when there are more than fit. A line is an item of a list, so it is
 * sent whole or not at all. How a player character feels about anyone is
 * the player's to play, so it is not told. Empty when there is nothing.
 */
export function playersPastPieces(play) {
    const pieces = [];
    for (const p of (play && play.players) || []) {
        const told = tellOf(p, { ...partFor(p, play), relations: [] }, [], { budget: PLAYER_PAST_BUDGET });
        const name = p.name || 'A player character';
        if (told) pieces.push({ group: PLAYERS_GROUP, rank: RANK_PLAYERS_PAST, label: `${name}: past`, text: `- ${name}: ${told.replace(/^Their past: /, '')}` });
    }
    if (!pieces.length) return [];
    return [{ head: true, group: PLAYERS_GROUP, label: 'About the players\' past', text: 'What has happened to the player characters earlier in this campaign. Keep it true:' }, ...pieces];
}

/** The same as one text, as it is written when nothing is left out; '' when there is nothing. */
export const playersPast = (play) => playersPastPieces(play).map(p => p.text).join('\n');
