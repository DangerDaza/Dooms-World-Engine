/**
 * A SillyTavern character card's greetings as Scene Zero intros.
 *
 * Intros stand in place of a card's intros, so the ones a card already has
 * can be copied into a campaign's list: its first message and each of its
 * alternate greetings. The card is only read (src/sillytavern.js,
 * `readCard`), never written, and nothing ties the campaign to it
 * afterwards: what is copied is text.
 *
 * Pure. SillyTavern's card is used as a file format here (its field names:
 * `first_mes`, `data.alternate_greetings`), none of its code.
 */

import { MAX_NAME, MAX_OPENING } from './model.js';

const text = (v) => (typeof v === 'string' ? v : '');

/**
 * A greeting's words for a place that has no card: the card's own name where it said `{{char}}`, and `{{user}}`
 * kept for whoever plays (the older `<BOT>` and `<USER>` read the same way).
 */
export function inPlainWords(greeting, name) {
    return text(greeting)
        .replace(/\r\n?/g, '\n')
        .replace(/\{\{\s*char\s*\}\}|<BOT>/gi, () => name)
        .replace(/<USER>/gi, '{{user}}');
}

const titled = (name, rest) => `${name.slice(0, Math.max(1, MAX_NAME - rest.length))}${rest}`;

/**
 * The greetings a card carries, in its own order, as { title, text }: the first message, then each alternate
 * greeting. Empty ones are left out, and one that says the same as an earlier one is given once.
 * @param {object|null} card   a whole card as SillyTavern serves it
 */
export function greetingsOf(card) {
    if (!card || typeof card !== 'object') return [];
    const data = card.data && typeof card.data === 'object' ? card.data : {};
    const name = text(data.name || card.name).replace(/\s+/g, ' ').trim() || 'Unnamed';
    const raw = [text(data.first_mes) || text(card.first_mes), ...(Array.isArray(data.alternate_greetings) ? data.alternate_greetings.map(text) : [])];
    const seen = new Set();
    const out = [];
    raw.forEach((greeting, i) => {
        const body = inPlainWords(greeting, name).trim().slice(0, MAX_OPENING).trim();
        if (!body || seen.has(body)) return;
        seen.add(body);
        out.push({ title: titled(name, i === 0 ? ': first message' : `: greeting ${i + 1}`), text: body });
    });
    return out;
}

/** SillyTavern's cards as a list to choose from: [{ avatar, name }] by name, without the card named `not` (the stage card). */
export function cardChoices(characters, not = '') {
    return (Array.isArray(characters) ? characters : [])
        .filter(c => c && typeof c.avatar === 'string' && c.avatar && c.avatar !== not)
        .map(c => ({ avatar: c.avatar, name: text(c.name).trim() || c.avatar.replace(/\.png$/i, '') }))
        .sort((a, b) => a.name.localeCompare(b.name) || a.avatar.localeCompare(b.avatar));
}
