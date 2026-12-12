/**
 * The Personality tab of a character's page: a short description of how
 * they are, a box for each quote, and what the narrator is told from them.
 * Also the Settings section about sending them. Pure: data in, markup out.
 *
 * ui.persona, when the person has added or taken away a quote box since
 * the last save: { id, personality, quotes: [text of every box], focus: index | null }.
 * The boxes are then drawn as typed; nothing is saved until Save.
 */

import { esc } from './html.js';
import { plural } from './words.js';
import { MAX_PERSONALITY, MAX_QUOTE, MAX_QUOTES, normalizeSending, pickQuotes } from './personality.js';
import { characterText } from './castPrompt.js';

/** Empty boxes ready to type in: a few for a character with no quotes yet, one after the quotes there are. */
const boxesFor = (quotes) => [...quotes, ...Array(quotes.length ? 1 : 3).fill('')].slice(0, MAX_QUOTES);

/** What the narrator is told about this character, as saved, and when. */
function toldBlock(c, sending) {
    const name = esc(c.name || 'this character');
    const when = `<p class="dwe-item-meta">Sent with each reply while ${name} is in the scene: named in the last few messages, or in the message you send. Not sent in a chapter where you play ${name} yourself.</p>`;
    if (!sending.on) return `<section class="dwe-told"><h2 class="dwe-h2">What the narrator is told</h2><p class="dwe-empty">Nothing: sending personalities is switched off in Settings.</p></section>`;
    const text = characterText(c, { personality: sending, turn: 0 });
    if (!text) return `<section class="dwe-told"><h2 class="dwe-h2">What the narrator is told</h2><p class="dwe-empty">Nothing yet. Write a personality or a quote, and it goes out with each reply while ${name} is in the scene.</p></section>`;
    const more = c.quotes.length > pickQuotes(c.quotes, sending.quotes, 0).length
        ? `<p class="dwe-item-meta">${name} has ${plural(c.quotes.length, 'quote')}. ${sending.quotes} go out each time, the next ones along with every message you send.</p>`
        : '';
    return `<section class="dwe-told"><h2 class="dwe-h2">What the narrator is told</h2><p class="dwe-about-text">${esc(text)}</p>${when}${more}</section>`;
}

/**
 * @param {object} c        the character, as saved
 * @param {object} ui       the screen's passing state (saved, persona)
 * @param {object} [opt]
 * @param {object|null} [opt.sending]  the choices about sending ({ on, quotes }; src/personality.js), when known
 */
export function renderPersonality(c, ui = {}, { sending = null } = {}) {
    const draft = ui.persona && ui.persona.id === c.id ? ui.persona : null;
    const personality = draft ? draft.personality : c.personality;
    const boxes = draft ? (draft.quotes.length ? draft.quotes : ['']) : boxesFor(c.quotes);
    const focus = draft && Number.isInteger(draft.focus) ? draft.focus : -1;
    const name = esc(c.name || 'this character');
    const sends = normalizeSending(sending);
    const rows = boxes.map((quote, i) => `<li class="dwe-quote">
            <textarea class="dwe-input" name="quote" rows="2" maxlength="${MAX_QUOTE}" aria-label="Quote ${i + 1}" placeholder="${i === 0 ? '&quot;You\'re late. Again.&quot;' : 'Another thing they would say'}"${i === focus ? ' autofocus' : ''}>${esc(quote)}</textarea>
            <button type="button" class="dwe-btn" data-action="quote-remove" data-id="${esc(c.id)}" data-index="${i}" title="Remove this quote" aria-label="Remove quote ${i + 1}">✕</button>
        </li>`).join('');
    const full = boxes.length >= MAX_QUOTES;
    return `<form class="dwe-sheet" data-action="personality-save" data-id="${esc(c.id)}">
        <p class="dwe-sub">How ${name} is, and how they talk. The narrator is reminded of it whenever ${name} is in the scene, so they stay themselves.</p>
        <label class="dwe-field"><span>Personality: a short description</span><textarea class="dwe-input dwe-textarea dwe-textarea-short" name="personality" maxlength="${MAX_PERSONALITY}" rows="5" placeholder="Dry and guarded. Loyal once won over, and never forgets a slight. Hates being rushed.">${esc(personality)}</textarea></label>
        <fieldset class="dwe-fieldset"><legend>Quotes: things they would say</legend>
            <p class="dwe-item-meta">One quote to a box, in their own words. Up to ${sends.quotes} go out with each reply, taking turns when there are more.</p>
            <ol class="dwe-quotes">${rows}</ol>
            <button type="button" class="dwe-add" data-action="quote-add" data-id="${esc(c.id)}"${full ? ' disabled' : ''}>${full ? `${MAX_QUOTES} quotes is the most a character keeps` : '+ Another quote'}</button>
        </fieldset>
        <div class="dwe-actions">
            <button type="submit" class="dwe-btn dwe-btn-main">Save</button>
            ${ui.saved ? '<span class="dwe-saved" role="status">Saved</span>' : ''}
            ${draft ? '<span class="dwe-item-meta" role="status">Not saved yet. Nothing changes until you save.</span>' : ''}
        </div>
    </form>${toldBlock(c, sends)}`;
}

/**
 * The Settings section: whether personalities are sent, and how many
 * quotes go with each.
 * view: { on, quotes, least, most } (src/personality.js makePersonalitySending)
 */
export function personalitySetting({ on, quotes, least, most }) {
    const status = on
        ? `On. While a character is in the scene, the narrator is told their personality and up to ${plural(quotes, 'quote')} of theirs with each reply. A character with more takes turns through them.`
        : 'Switched off. Personalities and quotes stay on your characters, but the narrator is not told them.';
    const count = on
        ? `<button type="button" class="dwe-btn" data-action="personality-fewer"${quotes <= least ? ' disabled' : ''}>Fewer quotes</button>
           <button type="button" class="dwe-btn" data-action="personality-more"${quotes >= most ? ' disabled' : ''}>More quotes</button>`
        : '';
    return `<section class="dwe-setting">
        <h2 class="dwe-h2">Personalities</h2>
        <p class="dwe-setting-about">What you write on a character's Personality tab in the Workshop: how they are, and things they would say.</p>
        <p class="dwe-setting-status${on ? ' dwe-setting-good' : ''}" role="status">${esc(status)}</p>
        <div class="dwe-actions"><button type="button" class="dwe-btn" data-action="personality-toggle">${on ? 'Switch off' : 'Switch on'}</button>${count}</div>
    </section>`;
}
