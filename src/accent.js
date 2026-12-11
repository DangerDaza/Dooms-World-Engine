/**
 * The accent colour: which of the theme's accents the app wears.
 *
 * The colours themselves are in theme.css, one block per accent. This keeps
 * the list of them, the choice, and has the choice written on the page.
 */

/** The accents, in the order Settings shows them. Each has a block in theme.css under its id. */
export const ACCENTS = [
    { id: 'gold', name: 'Gold' },
    { id: 'crimson', name: 'Crimson' },
    { id: 'violet', name: 'Violet-blue' },
];

export const DEFAULT_ACCENT = 'gold';

/** A saved value as one of the accents: anything else is the default. */
export const accentOf = (value) => (ACCENTS.some(a => a.id === value) ? value : DEFAULT_ACCENT);

/**
 * @param {object} deps
 * @param {{ get(): any, set(value: string): void }} deps.prefs  where the choice is kept
 * @param {(id: string) => void} deps.wear                       writes an accent on the page
 */
export function makeAccent({ prefs, wear }) {
    wear(accentOf(prefs.get()));
    return {
        view: () => ({ chosen: accentOf(prefs.get()), choices: ACCENTS }),

        /** True when `id` is an accent and is now the one worn. */
        choose(id) {
            if (!ACCENTS.some(a => a.id === id)) return false;
            if (accentOf(prefs.get()) !== id) prefs.set(id);
            wear(id);
            return true;
        },
    };
}
