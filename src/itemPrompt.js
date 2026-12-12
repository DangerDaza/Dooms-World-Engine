/**
 * What the narrator is told about items. Pure.
 *
 * Two pieces, each an entry in the one prompt registry (src/prompts.js):
 * the rules for recording a change (with the character card, so they stay
 * put), and the list of what is carried now (inside the chat, near its
 * end, because it changes). Both are built from `items` on the chapter in
 * play, which src/itemsPlay.js puts there; with none, both are empty.
 */

import { STASH, stacksOf } from './items.js';

const firstName = (p) => String(p.name || '').trim().split(/\s+/)[0] || '';

/**
 * How to record a change, for a narrator that may: '' when items are off
 * or the narrator may not change them.
 * @param {{ items?: { prefs: object } | null, players?: object[] }} play
 */
export function itemRulesText({ items, players = [] }) {
    if (!items || !items.prefs.on || !items.prefs.narrator) return '';
    const names = players.map(firstName).filter(Boolean);
    const a = names[0] || 'Jack';
    const b = names[1] || a;
    const who = names.length > 1
        ? `a player character by name (${names.join(', ')}), or "party" for the stash they share`
        : `${a}, or "party" for the shared stash`;
    return [
        'Items. The player characters carry items, and what they carry now is listed for you near the end of the chat. Keep to that list: nobody uses or hands over what they do not have.',
        'When the story puts an item in a pack or takes one out (found, bought, given, stolen, used up, lost, broken), end your reply with one items tag that says so:',
        `<items>${a} +1 iron key (opens the cellar); ${b} -2 arrows; party +30 silver coins</items>`,
        '- One entry for each change, with semicolons between them: who, + or -, how many, the item, and a few words about it in brackets when it needs them.',
        `- Who is ${who}.`,
        '- For an item already on the list, use the name it has there.',
        '- Record only what changes hands in this reply, and only once. Leave the tag out when nothing changed. Never record what is only seen, offered or talked about, or what other characters carry.',
    ].join('\n');
}

const NOTE_ROOM = 60;

function stackText(s) {
    const note = s.note ? ` (${s.note.length > NOTE_ROOM ? `${s.note.slice(0, NOTE_ROOM - 1).trimEnd()}…` : s.note})` : '';
    return `${s.name}${s.count > 1 ? ` x${s.count}` : ''}${note}`;
}

/**
 * What is carried now, as one short block: '' when items are off.
 * @param {{ items?: { prefs: object, state: object } | null, players?: object[] }} play
 */
export function itemsCarriedText({ items, players = [] }) {
    if (!items || !items.prefs.on) return '';
    const line = (label, holder) => {
        const stacks = stacksOf(items.state, holder);
        return `${label}: ${stacks.length ? stacks.map(stackText).join(', ') : 'nothing'}`;
    };
    const stash = stacksOf(items.state, STASH);
    const lines = players.map(p => line(p.name, p.id));
    if (stash.length || players.length > 1) lines.push(line('Party stash', STASH));
    if (!lines.length) return '';
    return ['[Items carried now]', ...lines].join('\n');
}
