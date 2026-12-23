/**
 * A chat as Doom's Enhancement Suite (DES) left it, made ready to be a
 * chapter's chat here. Pure: messages in, a cleaned copy out; the chat it
 * came from is never changed.
 *
 * DES had the narrator end a reply with things written for DES itself and
 * hid them on its own screen: a tracker block (a `<trackers>` tag, a JSON
 * code block, or JSON by itself), and tags for items and dice
 * (`[ITEM: …]`, `[CHECK: …]`, `[SAVE: …]`). Left in, Doom Scroll would show
 * them as words, so the copy goes without them. What the story said is
 * kept as it was written, colour marks and all: Doom Scroll reads those.
 */

import { STAGE_NAME } from './chapters.js';

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** Where the `{` at `start` closes, counting what is inside quotes as text; -1 when it never does. */
function closeOf(text, start) {
    let open = 0;
    let quoted = false;
    for (let i = start; i < text.length; i++) {
        const ch = text[i];
        if (quoted) {
            if (ch === '\\') i++;
            else if (ch === '"') quoted = false;
        } else if (ch === '"') quoted = true;
        else if (ch === '{') open++;
        else if (ch === '}' && --open === 0) return i;
    }
    return -1;
}

/** Whether a `{ … }` is data: it reads as JSON and holds something. An empty pair of braces is anyone's. */
const isData = (piece) => { try { const v = JSON.parse(piece); return isObj(v) && Object.keys(v).length > 0; } catch { return false; } };

/** The text without any `{ … }` that is data rather than words. A brace in the story's own words is left alone. */
function withoutData(text) {
    let out = '';
    let at = 0;
    for (let tries = 0; tries < 500; tries++) {
        const i = text.indexOf('{', at);
        if (i < 0) break;
        const end = closeOf(text, i);
        if (end > i && isData(text.slice(i, end + 1))) {
            out += text.slice(at, i);
            at = end + 1;
        } else {
            out += text.slice(at, i + 1);
            at = i + 1;
        }
    }
    return out + text.slice(at);
}

const TRACKERS = /<trackers>[\s\S]*?(?:<\/trackers>|$)/gi;
const FENCE = /```[ \t]*([a-z0-9]*)[ \t]*\n?([\s\S]*?)(?:```|$)/gi;
const TAGS = /[ \t]*\[\s*(?:ITEMS?|CHECK|SAVE)\s*:[^\]\n]*\]/gi;

/** A message's words without what DES had the narrator write for DES. */
export function cleanText(text) {
    let t = String(text ?? '');
    if (!t) return '';
    t = t.replace(TRACKERS, '');
    // A code block is taken out when it is data (DES's tracker block); any other is the story's own.
    t = t.replace(FENCE, (whole, kind, body) => (kind.toLowerCase() === 'json' || /^\s*[{[]/.test(body) ? '' : whole));
    if (t.includes('{')) t = withoutData(t);
    t = t.replace(TAGS, '');
    return t.replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n').trim();
}

/** A record without anything DES kept on it under its own name. */
function withoutDes(record) {
    const out = {};
    for (const [key, value] of Object.entries(record)) if (!/^dooms[_A-Z]/.test(key)) out[key] = value;
    return out;
}

/**
 * The messages of a DES chat as a chapter's chat keeps them:
 * { messages, players, dropped }. Each is a copy with the tracker blocks
 * and tags out of its words (every version of a reply included), nothing
 * of DES's on it, and the narrator's messages under the stage card's
 * name. A reply that held nothing but a tracker block is left out
 * (`dropped` counts them). `players` are the names the person's own
 * messages carry, the most used first.
 */
export function cleanChat(list) {
    const messages = [];
    const names = new Map();
    let dropped = 0;
    for (const raw of Array.isArray(list) ? list : []) {
        if (!isObj(raw) || typeof raw.mes !== 'string') continue;
        const m = withoutDes(JSON.parse(JSON.stringify(raw)));
        const mine = m.is_user === true;
        m.mes = mine ? m.mes : cleanText(m.mes);
        if (Array.isArray(m.swipes)) m.swipes = m.swipes.map(s => (typeof s === 'string' && !mine ? cleanText(s) : s));
        if (isObj(m.extra)) {
            m.extra = withoutDes(m.extra);
            if (typeof m.extra.display_text === 'string' && !mine) m.extra.display_text = cleanText(m.extra.display_text);
        }
        if (Array.isArray(m.swipe_info)) m.swipe_info = m.swipe_info.map(info => (isObj(info) && isObj(info.extra) ? { ...info, extra: withoutDes(info.extra) } : info));
        if (mine) {
            const name = typeof m.name === 'string' ? m.name.trim() : '';
            if (name) names.set(name, (names.get(name) || 0) + 1);
        } else {
            delete m.force_avatar;       // the card DES had this reply shown as; here every reply is the stage card's
            delete m.original_avatar;
            if (m.is_system !== true) {
                if (!m.mes && raw.mes.trim()) { dropped++; continue; }
                m.name = STAGE_NAME;
            }
        }
        messages.push(m);
    }
    const players = [...names].sort((a, b) => b[1] - a[1]).map(([name]) => name);
    return { messages, players, dropped };
}
