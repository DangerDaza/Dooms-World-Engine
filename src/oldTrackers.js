/**
 * Tracker data only on the last messages sent. Pure.
 *
 * A reply carries hidden notes for the parts of the app: the scene block,
 * what changed in a pack, quests pointed out, rolls, a picture's tag
 * (the note tags in src/speech.js), and a chat that came from DES may still
 * hold DES's own tracker blocks and tags. Each is only worth anything while
 * it is recent: further back, the story's own words already say what
 * happened, and the notes only spend the narrator's room. Dazia, 22 Dec
 * 2026: "make sure all tracker data is getting cleared from the message
 * history, it should only be on the last 10 messages at any one time".
 *
 * So, in the list of messages a prompt is about to be built from (index.js
 * `beforePrompt`), every message older than the last `TRACKER_WINDOW` gets
 * a copy without any of them. The chat itself is never touched: the notes
 * stay where they are for Doom Scroll, the items and the dice, which read the
 * chat, not the prompt. Inside the window the other lines of `beforePrompt`
 * still apply (only the newest scene block, no picture tags).
 */

import { NOTE_TAGS } from './speech.js';
import { makeNoteReader } from './noteTags.js';
import { cleanText } from './desChat.js';

/** How many of the newest messages keep their tracker data in what is sent. */
export const TRACKER_WINDOW = 10;

const reader = makeNoteReader(NOTE_TAGS);
const NOTE = new RegExp(`<\\/?(?:${Object.keys(NOTE_TAGS).join('|')})\\b`, 'i');
// DES's leftovers (src/desChat.js): a <trackers> block, a code block or JSON by itself, an [ITEM: …] / [CHECK: …] / [SAVE: …] tag.
const DES_LEFT = /<trackers\b|```|\{|\[\s*(?:ITEMS?|CHECK|SAVE)\s*:/i;

/** A message's text without any tracker data: the app's note tags, and what DES left. The player's own words keep any tag they typed but a roll. */
export function withoutTrackers(text, { own = false } = {}) {
    const src = String(text ?? '');
    let t = NOTE.test(src) ? reader.strip(src, { own }) : src;
    if (DES_LEFT.test(t)) {
        const clean = cleanText(t);
        if (clean !== t.trim()) t = clean;
    }
    return t === src ? src : t.replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n').trim();
}

/**
 * Takes every tracker note out of the messages older than the last
 * `keep`. A changed message is replaced by a copy in the list.
 * @param {object[]} messages  changed in place: some of its places get a copy with a shorter `mes`
 * @param {{ keep?: number }} [o]
 * @returns {number} how many messages were shortened
 */
export function trimOldTrackers(messages, { keep = TRACKER_WINDOW } = {}) {
    if (!Array.isArray(messages)) return 0;
    let n = 0;
    for (let i = 0; i < messages.length - keep; i++) {
        const m = messages[i];
        if (!m || typeof m.mes !== 'string' || !m.mes) continue;
        const mes = withoutTrackers(m.mes, { own: !!m.is_user });
        if (mes === m.mes) continue;
        messages[i] = { ...m, mes };
        n++;
    }
    return n;
}
