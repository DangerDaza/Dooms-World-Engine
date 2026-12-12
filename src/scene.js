/**
 * Who is in the scene now: the Workshop characters the narrator is
 * voicing at this point of a chapter. Pure.
 *
 * This is the one answer to "who is here" for anything that tells the
 * narrator about a character while they are around (src/castPrompt.js).
 * The chapter in play carries it as `scene` (src/play.js).
 *
 * In the app the Cast View keeps the list (src/castKeeper.js `scene`,
 * handed to src/play.js with `sceneFrom`): who the scene tracker says is
 * here, and whoever the player's newest message names. What is here is
 * how the answer is worked out from the chat alone, which is what the
 * Cast View falls back on and what stands when nothing else was handed
 * in: everyone named, by name or alias, in the last few messages, the
 * player's newest one included. A name counts only when it
 * is written with its capital, so "I hope so" does not bring in Hope.
 * The chapter's own player characters are never in it: the person plays
 * them, the narrator does not, and they are `players` already.
 */

import { makeNameScanner } from './cast.js';

/** How many of the latest messages are read for names. */
export const SCENE_MESSAGES = 6;

/**
 * A reader of names for one library, kept until the library changes, so
 * its list of names is put together once and not for every reply.
 * @returns {(library: object) => (text: string) => Set<string>}
 */
export function makeSceneScanner() {
    let scan = null;
    let scannedFor = null;
    return (library) => {
        if (library !== scannedFor) { scan = makeNameScanner(library, { sameCase: true }); scannedFor = library; }
        return scan;
    };
}

/**
 * The library characters in the scene, the most recently named first.
 * @param {{ characters: object[] } | null} library
 * @param {object} [opt]
 * @param {object[]} [opt.players]   the chapter's player characters: never in the answer
 * @param {object[]} [opt.messages]  the chat, oldest first (SillyTavern's own messages; only `mes` and `is_system` are read)
 * @param {number} [opt.last]        how many of the latest messages to read
 * @param {(text: string) => Set<string>} [opt.scan]  a reader of names for this library, when one is kept
 * @returns {object[]} character records
 */
export function sceneOf(library, { players = [], messages = [], last = SCENE_MESSAGES, scan = null } = {}) {
    if (!library || !Array.isArray(library.characters) || !library.characters.length) return [];
    const read = scan || makeNameScanner(library, { sameCase: true });
    const played = new Set(players.map(p => p && p.id));
    const ids = [];
    let left = Math.max(0, Math.floor(last));
    for (let i = messages.length - 1; i >= 0 && left > 0; i--) {
        const m = messages[i];
        if (!m || typeof m.mes !== 'string' || m.is_system) continue;    // a hidden message is not part of the story being told
        left--;
        for (const id of read(m.mes)) if (!played.has(id) && !ids.includes(id)) ids.push(id);
    }
    const byId = new Map(library.characters.map(c => [c.id, c]));
    return ids.map(id => byId.get(id)).filter(Boolean);
}
