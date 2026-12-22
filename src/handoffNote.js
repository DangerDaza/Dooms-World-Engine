/**
 * The handoff note: what one chapter hands the next, so the story and its
 * characters carry on in a fresh chat without the old one (Dazia, 22 Dec
 * 2026: "take what DWE has and build it and change it into a functioning
 * system", on the research that found a plot summary alone drops what
 * people were about to do).
 *
 * A chapter keeps the note written when it ended (`chapter.handoff`) and
 * the chapter after it keeps a copy (`chapter.carried`), which is the one
 * told to the narrator and the one crossed off as the story goes on; the
 * ended chapter's own stays as it was written.
 *
 * The note, in the order it matters (research: plans and promises are what
 * summaries lose first):
 *
 *   plans     what anyone, the player characters too, has said or set up to do next
 *   threads   promises, debts, questions and dangers still open
 *   people    each character's state right now: [{ name, id, now }] (`id` when the Workshop knows them)
 *   happened  what happened in the chapter, in a few short lines (the record DES's End scene kept as "What happened")
 *   leftOff   where and when the chapter stopped, and who was there
 *   lines     a few of each character's own lines from the chapter, word for word: [{ name, id, text }]
 *   next      what the player wants to happen next: only for the next chapter's opening, never told in play
 *   scene     a scene block made from the tracker's last word (src/handoff.js `sceneBlockOf`), put under the
 *             next chapter's first message so Cast View knows who is there from the start
 *   at        when it was written
 *
 * Pure, and brings in nothing, so src/model.js can read it.
 */

export const NOTE_LIMITS = Object.freeze({
    plans: 8, threads: 8, people: 16, lines: 12,
    item: 260,       // one plan or thread
    now: 320,        // one character's state
    leftOff: 700,
    happened: 1500,
    line: 300,       // one line someone said
    name: 80,
    next: 1500,
    scene: 2500,
});

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const oneLine = (v) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');

/** A text cut to `max` at the end of a word, never in the middle of one. */
export function cut(value, max) {
    const s = oneLine(value);
    if (s.length <= max) return s;
    const part = s.slice(0, max);
    const space = part.lastIndexOf(' ');
    return `${(space > max * 0.6 ? part.slice(0, space) : part).replace(/[\s,;:]+$/, '')}…`;
}

/** Several lines of text kept as lines (for where we left off): each tidied, empty ones dropped, the whole cut to `max`. */
function block(value, max) {
    const lines = String(typeof value === 'string' ? value : '').replace(/\r\n?/g, '\n').split('\n').map(oneLine).filter(Boolean);
    const out = [];
    let size = 0;
    for (const line of lines) {
        if (size + line.length > max) break;
        out.push(line);
        size += line.length + 1;
    }
    return out.join('\n');
}

const isCharacterId = (id) => typeof id === 'string' && /^char_[a-z0-9]{4,32}$/.test(id);

function texts(list, most, max) {
    const out = [];
    for (const t of Array.isArray(list) ? list : []) {
        const s = cut(typeof t === 'string' ? t : '', max);
        if (s && !out.some(x => x.toLowerCase() === s.toLowerCase())) out.push(s);
        if (out.length >= most) break;
    }
    return out;
}

function named(list, most, field, max) {
    const out = [];
    for (const r of Array.isArray(list) ? list : []) {
        if (!isObj(r)) continue;
        const name = cut(r.name, NOTE_LIMITS.name);
        const value = cut(r[field], max);
        if (!name || !value) continue;
        if (field === 'now' && out.some(x => x.name.toLowerCase() === name.toLowerCase())) continue;    // one state per person
        if (field === 'text' && out.some(x => x.text === value)) continue;
        out.push({ name, id: isCharacterId(r.id) ? r.id : '', [field]: value });
        if (out.length >= most) break;
    }
    return out;
}

/**
 * A note made safe, or null when it holds nothing worth carrying (no plan, thread, state, place or line).
 * Every loader runs it, as `normalizeChapter` does for `handoff` and `carried`.
 */
export function normalizeHandoff(raw) {
    if (!isObj(raw)) return null;
    const note = {
        plans: texts(raw.plans, NOTE_LIMITS.plans, NOTE_LIMITS.item),
        threads: texts(raw.threads, NOTE_LIMITS.threads, NOTE_LIMITS.item),
        people: named(raw.people, NOTE_LIMITS.people, 'now', NOTE_LIMITS.now),
        happened: block(raw.happened, NOTE_LIMITS.happened),
        leftOff: block(raw.leftOff, NOTE_LIMITS.leftOff),
        lines: named(raw.lines, NOTE_LIMITS.lines, 'text', NOTE_LIMITS.line),
        next: String(typeof raw.next === 'string' ? raw.next : '').replace(/\r\n?/g, '\n').trim().slice(0, NOTE_LIMITS.next),
        scene: typeof raw.scene === 'string' && /^<scene>[\s\S]*<\/scene>$/i.test(raw.scene.trim()) ? raw.scene.trim().slice(0, NOTE_LIMITS.scene) : '',
        at: Number.isFinite(raw.at) && raw.at > 0 ? Math.round(raw.at) : 0,
    };
    const empty = !note.plans.length && !note.threads.length && !note.people.length && !note.happened && !note.leftOff && !note.lines.length;
    return empty ? null : note;
}

/** Whether a note still has something to tell the narrator. */
export const hasNote = (note) => !!normalizeHandoff(note);

/**
 * The chapter a story's next chapter carries on from: its last finished chapter, when that one ended with a note.
 * A note older than the last finished chapter is never carried: it would skip what happened since.
 */
export function carriedFrom(story) {
    const ended = (story && Array.isArray(story.chapters) ? story.chapters : []).filter(ch => ch.status === 'ended');
    const last = ended[ended.length - 1];
    return last && last.handoff ? last : null;
}

// ─── The sheet: a note as boxes of lines, and back ─────────────────────────

/** A list as a box holds it: one entry a line. */
export const linesText = (list) => (Array.isArray(list) ? list.join('\n') : '');

/** A box's lines as a list, bullets and empty lines dropped. */
export const textLines = (text) => String(text ?? '').replace(/\r\n?/g, '\n').split('\n').map(l => l.replace(/^\s*(?:[-*•·]+|\d{1,2}[.)])\s*/, '').trim()).filter(Boolean);

/** "Name: what" lines, for the states and the lines someone said. */
export const namedText = (list, field) => (Array.isArray(list) ? list.map(r => `${r.name}: ${r[field]}`).join('\n') : '');

/**
 * A box of "Name: what" lines back as [{ name, id, [field] }]. A line with no name before a colon is left out.
 * `find(name)` answers the Workshop character a name belongs to, or null, so a renamed or re-spelled line keeps
 * its character.
 */
export function textNamed(text, field, find = () => null) {
    const out = [];
    for (const line of textLines(text)) {
        const at = line.indexOf(':');
        if (at < 1) continue;
        const name = oneLine(line.slice(0, at)).replace(/^[*_"]+|[*_"]+$/g, '');
        const value = oneLine(line.slice(at + 1));
        if (!name || !value) continue;
        const who = find(name);
        out.push({ name, id: who && isCharacterId(who.id) ? who.id : '', [field]: value });
    }
    return out;
}

// ─── What the narrator is told in the next chapter ─────────────────────────

/** Said above the note: it is for the narrator, never something to retell. */
export const NOTE_HEAD = 'Where the story stands, from the end of the last chapter. These are notes for you, the narrator: let them guide what happens and how people act. Do not retell or quote them.';

/**
 * The note as prompt pieces (src/promptPlan.js), for the entry `dwe-carried` (src/prompts.js). What matters most
 * is kept longest when a section is short of room: the plans and threads, where things stand, then each person's
 * state, then the lines that show how they sound. Nothing of `next` or `scene` is told: the first is only for the
 * opening, the second is the tracker's own.
 * @param {object|null} note  a chapter's `carried` note
 */
export function carriedPieces(note) {
    const n = normalizeHandoff(note);
    if (!n) return [];
    const pieces = [{ section: 'trackers', head: true, label: 'From the last chapter', text: NOTE_HEAD }];
    if (n.leftOff) pieces.push({ section: 'trackers', label: 'Where we left off', text: `Where it stopped:\n${n.leftOff}` });
    if (n.plans.length) pieces.push({ section: 'trackers', label: 'Plans in motion', text: `Plans in motion (each still to happen until the story shows it):\n${n.plans.map(p => `- ${p}`).join('\n')}` });
    if (n.threads.length) pieces.push({ section: 'trackers', label: 'Open threads', text: `Open threads and promises:\n${n.threads.map(t => `- ${t}`).join('\n')}` });
    if (n.happened) pieces.push({ section: 'trackers', label: 'What happened', text: `What happened in the last chapter:\n${n.happened}` });
    if (n.people.length) {
        pieces.push({ section: 'relationships', group: 'now', head: true, label: 'Each person right now', text: 'Each person right now:' });
        n.people.forEach((p, i) => pieces.push({ section: 'relationships', group: 'now', rank: i, label: p.name, text: `- ${p.name}: ${p.now}` }));
    }
    if (n.lines.length) {
        pieces.push({ section: 'personality', group: 'lines', head: true, label: 'How they sound', text: 'How they sound: lines they said in the last chapter, for their voice, not to repeat:' });
        n.lines.forEach((l, i) => pieces.push({ section: 'personality', group: 'lines', rank: i, label: l.name, text: `- ${l.name}: "${l.text.replace(/^["“]+|["”]+$/g, '')}"` }));
    }
    return pieces;
}

/** How long a note is, roughly, in words: for the sheet's line saying what the next chapter carries. */
export const noteWords = (note) => {
    const n = normalizeHandoff(note);
    if (!n) return 0;
    const all = [...n.plans, ...n.threads, n.happened, n.leftOff, ...n.people.map(p => `${p.name} ${p.now}`), ...n.lines.map(l => `${l.name} ${l.text}`)].join(' ');
    return all.split(/\s+/).filter(Boolean).length;
};
