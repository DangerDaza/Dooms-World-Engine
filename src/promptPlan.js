/**
 * The plan for the text Dooms World Engine adds to one prompt. Pure.
 *
 * Every registry entry (src/prompts.js) builds its text as pieces, each
 * in a section (src/promptSections.js). The plan measures the pieces,
 * keeps each section within its room, joins what is kept back into one
 * text per entry, and remembers what was sent, cut short or left out, so
 * the prompt viewer can show it.
 *
 * A piece, as an entry's build() returns it (a plain string is one piece
 * in the entry's own section):
 *
 *     { section: 'personality',   which kind of text it is; the entry's own when left out
 *       text: '…',
 *       group: 'char_ab12',       pieces of one group stay together: joined by a line break, groups by a blank line
 *       head: true,               a heading for its group (or, with no group, for the whole entry): kept only while
 *                                 something under it is. It is paid for by the first piece that is kept, out of that
 *                                 piece's section; a heading in a section with no limit ('rules') is paid for there
 *       label: 'Mara',            what the prompt viewer calls it
 *       rank: 0,                  when a section is over its room, higher ranks go first; equal ranks go last one first
 *       whole: true }             never cut short: sent whole or not at all
 *
 * Fitting, per section: pieces are taken in order of rank, then in the
 * order they were listed, so a build() lists what matters most first. A
 * piece is kept while the section has room. The first one that doesn't
 * fit is cut at the end of a line or a sentence, and every piece after it
 * in that section is left out. Nothing is ever cut inside a sentence.
 */

import { SECTIONS, sectionId } from './promptSections.js';

/** A cut that would leave less than this many characters is not worth sending. */
export const MIN_CUT = 80;

const str = (v) => (typeof v === 'string' ? v : '');

function normalizePiece(raw, entry) {
    const r = typeof raw === 'string' ? { text: raw } : raw && typeof raw === 'object' ? raw : {};
    const text = str(r.text).trim();
    if (!text) return null;
    return {
        key: entry.key,
        section: sectionId(str(r.section) || entry.section),
        text,
        group: str(r.group),
        head: r.head === true,
        label: str(r.label),
        rank: typeof r.rank === 'number' && Number.isFinite(r.rank) ? r.rank : 0,
        whole: r.whole === true,
    };
}

/**
 * Every entry's pieces for the chapter in play: [{ key, label, where, depth, pieces }].
 * An entry whose build() throws adds nothing, and the others still go out.
 */
export function gather(play, registry, log = console) {
    return registry.map((entry) => {
        let built = '';
        try { built = entry.build(play); } catch (err) { log.error(`[Dooms World Engine] the prompt entry ${entry.key} could not be built`, err); }
        const pieces = (Array.isArray(built) ? built : [built]).map(raw => normalizePiece(raw, entry)).filter(Boolean);
        return { key: entry.key, label: entry.label, where: entry.where, depth: entry.depth, pieces };
    });
}

/** Every text the plan will want measured, each once. */
export function textsOf(gathered) {
    return [...new Set(gathered.flatMap(e => e.pieces.map(p => p.text)))];
}

/**
 * A text cut to fit `room` tokens, at the end of a line or a sentence
 * (or, when there is neither, of a word), and never inside an item of a
 * list: { text, size }, or null when what would be left is too little to
 * send.
 * @param {string} text
 * @param {number} size  how many tokens the whole text is
 * @param {number} room  how many it may be
 */
export function cutToFit(text, size, room) {
    if (!(room > 0) || !(size > 0) || size <= room) return null;
    const target = Math.floor(text.length * (room / size) * 0.95);    // a little under, since tokens are not all one length
    if (target < MIN_CUT) return null;
    const head = text.slice(0, target);
    const least = target / 2;    // a stop earlier than this would throw away more than it is worth
    let stop = head.lastIndexOf('\n');
    for (const m of head.matchAll(/[.!?…]["'”’)\]]*(?=\s)/g)) stop = Math.max(stop, m.index + m[0].length);
    if (stop < least) stop = head.lastIndexOf(' ');
    let end = stop >= least ? stop : head.length;
    // a list item ("- …") is sent whole or not at all: a cut inside one goes back to the end of the line before it
    const lineStart = head.lastIndexOf('\n', end - 1) + 1;
    if (lineStart > 0 && end < text.length && text[end] !== '\n' && /^\s*[-*•]\s/.test(text.slice(lineStart, lineStart + 6))) end = lineStart - 1;
    const cut = head.slice(0, end).trimEnd();
    if (cut.length < MIN_CUT) return null;
    return { text: cut, size: Math.max(1, Math.ceil(size * cut.length / text.length)) };
}

/**
 * The plan.
 * @param {object[]} gathered  from gather()
 * @param {object} opt
 * @param {(text: string) => number} opt.sizeOf  a text's size in tokens
 * @param {object} [opt.room]  { sectionId: tokens }; a section not named has no limit
 * @returns {{
 *   prompts: { key, label, where, depth, text }[],    what to write, one per entry ('' clears it)
 *   pieces: { key, section, label, group, head, text, full, size, state }[],    state: 'sent', 'cut' or 'out'; `full` is the whole text of a cut piece
 *   sections: { id, name, room, used, sent, cut, out }[],    room null: no limit
 * }}
 */
export function makePlan(gathered, { sizeOf, room = {} }) {
    const roomFor = (id) => (typeof room[id] === 'number' ? room[id] : Infinity);
    const all = gathered.flatMap(e => e.pieces.map(p => ({ ...p, size: sizeOf(p.text), state: 'out', full: '' })));
    const heads = new Map();    // 'entry key|group' -> its heading
    for (const p of all) if (p.head && !heads.has(`${p.key}|${p.group}`)) heads.set(`${p.key}|${p.group}`, p);
    const used = {};
    const closed = new Set();
    const order = all.filter(p => !p.head).map((p, at) => ({ p, at })).sort((a, b) => (a.p.rank - b.p.rank) || (a.at - b.at));
    for (const { p } of order) {
        if (closed.has(p.section)) continue;
        const owed = [heads.get(`${p.key}|`), p.group ? heads.get(`${p.key}|${p.group}`) : null].filter(h => h && h.state === 'out');
        const mine = owed.filter(h => h.section === p.section || Number.isFinite(roomFor(h.section)));    // the rest sit in a section with no limit, and are counted there
        const headCost = mine.reduce((sum, h) => sum + h.size, 0);
        const left = roomFor(p.section) - (used[p.section] || 0);
        let cost = p.size + headCost;
        if (cost > left) {
            closed.add(p.section);
            const cut = p.whole ? null : cutToFit(p.text, p.size, left - headCost);
            if (!cut) continue;
            p.full = p.text;
            p.text = cut.text;
            p.size = cut.size;
            p.state = 'cut';
            cost = cut.size + headCost;
        } else {
            p.state = 'sent';
        }
        for (const h of owed) {
            h.state = 'sent';
            if (mine.includes(h)) h.section = p.section; else used[h.section] = (used[h.section] || 0) + h.size;
        }
        used[p.section] = (used[p.section] || 0) + cost;
    }
    const prompts = gathered.map((entry) => {
        let text = '';
        let before = null;
        for (const p of all) {
            if (p.key !== entry.key || p.state === 'out') continue;
            text += before ? (before.group && before.group === p.group ? '\n' : '\n\n') : '';
            text += p.text;
            before = p;
        }
        return { key: entry.key, label: entry.label, where: entry.where, depth: entry.depth, text };
    });
    const count = (id, state) => all.filter(p => !p.head && p.section === id && p.state === state).length;
    const sections = SECTIONS.map(s => ({
        id: s.id,
        name: s.name,
        room: Number.isFinite(roomFor(s.id)) ? roomFor(s.id) : null,
        used: used[s.id] || 0,
        sent: count(s.id, 'sent'),
        cut: count(s.id, 'cut'),
        out: count(s.id, 'out'),
    }));
    return { prompts, pieces: all, sections };
}
