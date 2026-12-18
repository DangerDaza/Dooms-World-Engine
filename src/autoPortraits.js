/**
 * Portraits drawn by themselves, the pure half (Dazia, 18 Dec 2026:
 * "There should be an option to generate pics for characters that don't
 * have them as they enter chat", and "Des does this"). Written fresh from
 * what DES's Long Shot build did with its "Only missing" portraits; none
 * of its code is here.
 *
 * Who gets one: a Workshop character Cast View has as here (the players
 * too) whose picture, as the campaign in play has them, is empty. Someone
 * the narrator made up has no record to keep a picture on and is left
 * out, and so is anyone hidden from Cast View or already tried while the
 * chapter has been on the screen. A picture the person set is never
 * replaced: only an empty one is filled.
 *
 * What it is drawn from is what a portrait drawn by hand is drawn from:
 * the character's Appearance box and LoRAs (src/imageGen.js
 * `portraitRequest`). With an empty Appearance box the model is asked to
 * write one first (src/imageWriter.js `lookRequest`, "Write it for me"),
 * from who they are and what the scene tracker says they have on.
 *
 * Pure: src/autoPortraitsRun.js is the run.
 */

/** Some text, on one line and no longer than `max`. */
const flat = (v, max) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');

/** Whether a character, as the campaign in play has them, has no picture. */
export const lacksPortrait = (c) => !!c && !(typeof c.portrait === 'string' && c.portrait.trim());

/**
 * Of Cast View's list (src/castKeeper.js `list()`), the entries that are
 * owed a portrait now, in the order they are drawn: the cast, whoever was
 * heard of last first, then the players. `tried` holds the ids already
 * drawn or tried while the chapter has been up.
 * @param {{ here?: object[] } | null} list
 * @param {{ tried?: Set<string> }} [o]
 * @returns {object[]} Cast View's entries ({ id, name, character, player, details })
 */
export function owedPortraits(list, { tried = new Set() } = {}) {
    const here = list && Array.isArray(list.here) ? list.here : [];
    const seen = new Set();
    const owed = here.filter((e) => {
        if (!e || !e.id || !e.character || e.character.id !== e.id || seen.has(e.id) || tried.has(e.id)) return false;
        seen.add(e.id);
        return lacksPortrait(e.character);
    });
    const cast = owed.filter(e => !e.player).sort((a, b) => (b.lastAt ?? -1) - (a.lastAt ?? -1));
    return [...cast, ...owed.filter(e => e.player)];
}

/**
 * What the scene tracker says a character has on just now, as notes for
 * the model writing their look: '' when it says nothing.
 * @param {{ details?: object }} entry  Cast View's entry
 */
export function wornNotes(entry) {
    const worn = flat(entry && entry.details ? entry.details.wearing : '', 300);
    return worn ? `Wearing just now: ${worn}` : '';
}
