/**
 * What the AI is told of what characters remember, while a chapter is
 * played. Pure: it reads `play.memory`, a Map from a character's id to
 * their part of memory for the chapter's campaign, which src/memoryRun.js
 * `prepare` fills before each reply (a prompt entry can't read files).
 *
 *   memoryPart   a part of a character's block in the cast prompt
 *                (src/castPrompt.js CAST_PARTS): how a character in the
 *                scene stands with the others there, then their own past.
 *   playersPast  the player characters' own past, as a prompt entry of
 *                its own (`dwe-player-past` in src/prompts.js): the cast
 *                prompt is about the characters the narrator voices, and
 *                the players are not among them.
 *
 * A relationship is only told when both of its people are in the scene
 * (or one is a player character of the chapter).
 */

import { emptyPart, tellOf } from './memory.js';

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
 * prompt tells it: a "With <name>:" line for each of the others there
 * they have something with, then "Their past:". '' when there is nothing.
 */
export function castPart(character, play) {
    if (!character) return '';
    return tellOf(character, partFor(character, play), around(character, play));
}

/** The part of a character's block in the cast prompt (src/castPrompt.js). */
export const memoryPart = Object.freeze({
    key: 'memory',
    section: 'relationships',
    rule: 'A character\'s "With" lines are how they see that person now, from their own side, and "Their past" is what has happened to them: keep both true.',
    build: castPart,
});

/**
 * The player characters' own past: one line for each who has any, the
 * newest facts when there are more than fit. How a player character
 * feels about anyone is the player's to play, so it is not told.
 * '' when there is nothing.
 */
export function playersPast(play) {
    const lines = [];
    for (const p of (play && play.players) || []) {
        const told = tellOf(p, { ...partFor(p, play), relations: [] }, [], { budget: PLAYER_PAST_BUDGET });
        if (told) lines.push(`- ${p.name || 'A player character'}: ${told.replace(/^Their past: /, '')}`);
    }
    return lines.length ? ['What has happened to the player characters earlier in this campaign. Keep it true:', ...lines].join('\n') : '';
}
