/**
 * Reading a message: what is narration and who says what. Pure.
 *
 * The narrator is asked (src/prompts.js) to put each spoken line inside a
 * tag that names the speaker:
 *
 *     <say name="Mara" mood="amusement">"You're late."</say>
 *
 * so the chapter view never has to guess a speaker from the words around
 * a quote. The other way, kept for people who prefer it, marks a speaker
 * by colour alone:
 *
 *     <font color=#4ba6d6>"You're late."</font>
 *
 * Both are read always, so a chat written one way still draws right after
 * the other is switched on. This file is the only reader of the marks and
 * prompts.js the only writer of their rules; both use the names below.
 *
 * A message becomes a list of blocks, top to bottom: narration paragraphs
 * and spoken lines. While a reply is still streaming the same function
 * runs on the text so far: a half-written tag at the end is held back,
 * and a tag or mark that hasn't closed yet runs to the end.
 *
 * A message may also carry note tags for other parts of the app (an items
 * line, a roll): they are listed here (NOTE_TAGS), found by
 * src/noteTags.js, and come out as blocks of their own, where they stood.
 */

import { esc } from './html.js';
import { inlineHtml, KNOWN_TAGS } from './inline.js';
import { makeNoteReader, attrsOf } from './noteTags.js';
import { rollNote } from './diceScreens.js';
import { itemsNoteHtml } from './itemMarks.js';
import { QUEST_TAG } from './quests.js';
import { questNoteHtml } from './questScreens.js';

export const SAY_TAG = 'say';
export const SAY_NAME = 'name';
export const SAY_MOOD = 'mood';

/** The two ways a speaker can be marked. */
export const MARKINGS = Object.freeze(['names', 'colours']);
export const normalizeMarking = (v) => (MARKINGS.includes(v) ? v : MARKINGS[0]);

const MARK = new RegExp(`<(\\/?)(${SAY_TAG}|font)\\b([^<>]*)>`, 'gi');
const FONT_COLOR = /\bcolor\s*=\s*["']?\s*(#[0-9a-f]{6}|#[0-9a-f]{3})(?![0-9a-f])/i;
const OPENS_WITH_QUOTE = /^\s*["'\u201c\u2018\u00ab\u300c]/;
const FENCE = /```(?:[^\n`]*\n)?([\s\S]*?)(?:\n?```|$)/g;
/** The start of a tag whose end hasn't arrived yet, at the very end of the text. */
const HALF_TAG = new RegExp(`<\\/?(?:(?:${SAY_TAG}|${KNOWN_TAGS})\\b[^<>\\n]{0,160}|[a-z]{0,6})$`, 'i');
const RULE = /^([-*_])(?:[ \t]*\1){2,}$/;
const HAS_WORDS = /[\p{L}\p{N}]/u;
const EMPTY_MARK = /<font\b[^<>]*>\s*$/i;    // a colour mark with nothing in it yet
/** Whether a paragraph says anything: words once its tags are set aside, or a scene break. */
const worded = (p) => HAS_WORDS.test(p.replace(/<[^<>]*>/g, '')) || RULE.test(p);
const BULLET = /^\s*[-*+]\s+(?=\S)/;
const NUMBERED = /^\s*\d+[.)]\s+(?=\S)/;
const QUOTED = /^\s*>\s?/;

const clean = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

/**
 * The note tags a message may carry for a part of the app, by name
 * (src/noteTags.js finds them). A part adds its tag with one line here:
 *
 *     items: { draw: itemsNoteHtml },
 *
 * - `draw(note, { cast, streaming, own })` answers the HTML of a small row
 *   that stands where the tag stood, or '' to draw nothing (the tag is
 *   still taken out of the words). `note` is { tag, attrs, inner, raw,
 *   closed }; `own` says the message is the player's. It must be pure, and
 *   escape whatever it shows (src/html.js).
 * - `single: true`: the tag has attributes only and no closing tag.
 * - `own: true`: the tag is also read in what the player wrote. Without
 *   it, a tag is read in replies only.
 *
 * Keep each part's function in that part's own pure module, and have that
 * module read tags with src/noteTags.js, never by bringing this file in.
 */
export const NOTE_TAGS = Object.freeze({
    scene: { draw: () => '' },    // the scene tracker's block (src/sceneTracker.js): read by Cast View, never drawn among the words
    items: { draw: itemsNoteHtml },    // what a reply says changed in a pack (src/itemMarks.js)
    // A roll, where it was called or where the player made it (src/dice.js writes the tag, src/dicePlay.js rolls it).
    check: { single: true, own: true, draw: rollNote },
    save: { single: true, own: true, draw: rollNote },
    [QUEST_TAG]: { draw: questNoteHtml },    // quests the narrator points out at the end of a reply (src/quests.js)
});

const noteReaders = new WeakMap();
/** The reader for a list of note tags, made once for each list. */
function readerOf(tags) {
    if (!noteReaders.has(tags)) noteReaders.set(tags, makeNoteReader(tags));
    return noteReaders.get(tags);
}

/** Speakers compare by name: "Mara" and " mara " are one speaker. One marked only by colour compares by the colour. */
export const speakerKey = (name, color = '') => clean(name, 80).toLowerCase() || String(color || '').toLowerCase();

/** #abc and #AABBCC as #aabbcc. */
const fullHex = (hex) => (hex.length === 4 ? `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}` : hex).toLowerCase();

/**
 * The text cut at each speaker mark, in order:
 * [{ kind: 'narration' | 'speech', name, mood, color, text }].
 * A say tag names its speaker. A font tag is a speaker's only when what it
 * colours starts with a quotation mark; any other coloured text stays where
 * it is, as coloured text.
 */
export function segmentsOf(text) {
    const src = String(text ?? '');
    const out = [];
    let speaker = null;    // { name, mood, color, by: 'say' | 'font' } while inside a mark
    let at = 0;
    const cut = (m) => {
        const part = src.slice(at, m ? m.index : src.length);
        if (part) out.push(speaker ? { kind: 'speech', name: speaker.name, mood: speaker.mood, color: speaker.color, text: part } : { kind: 'narration', name: '', mood: '', color: '', text: part });
        if (m) at = m.index + m[0].length;
    };
    for (const m of src.matchAll(MARK)) {
        const closing = !!m[1];
        if (m[2].toLowerCase() === SAY_TAG) {
            cut(m);
            const a = closing ? null : attrsOf(m[3]);
            speaker = a ? { name: clean(a[SAY_NAME], 80), mood: clean(a[SAY_MOOD], 32).toLowerCase(), color: '', by: 'say' } : null;    // a tag with no name is still speech: a line with no name on it
        } else if (closing) {
            if (speaker && speaker.by === 'font') { cut(m); speaker = null; }
        } else if (!speaker) {
            const c = FONT_COLOR.exec(m[3]);
            if (c && OPENS_WITH_QUOTE.test(src.slice(m.index + m[0].length))) { cut(m); speaker = { name: '', mood: '', color: fullHex(c[1]), by: 'font' }; }
        }
    }
    cut(null);
    return out;
}

function narrationHtml(text, open) {
    if (RULE.test(text)) return '<hr class="dwe-rule">';
    const lines = text.split('\n');
    const heading = lines.length === 1 && /^#{1,6}\s+(.+)$/.exec(text);
    if (heading) return `<strong class="dwe-heading">${inlineHtml(heading[1], { open })}</strong>`;
    const listOf = (mark, tagName) => `<${tagName} class="dwe-listing">${lines.map((l, i) => `<li>${inlineHtml(l.replace(mark, ''), { open: open && i === lines.length - 1 })}</li>`).join('')}</${tagName}>`;
    if (lines.every(l => BULLET.test(l))) return listOf(BULLET, 'ul');
    if (lines.every(l => NUMBERED.test(l))) return listOf(NUMBERED, 'ol');
    if (lines.every(l => QUOTED.test(l))) return `<blockquote class="dwe-aside">${inlineHtml(lines.map(l => l.replace(QUOTED, '')).join('\n'), { open })}</blockquote>`;
    return inlineHtml(text, { open });
}

/** Prose (anything outside a code fence) into raw blocks, joining one speaker's back-to-back lines. */
function proseInto(out, chunk, speech) {
    const segments = speech ? segmentsOf(chunk) : [{ kind: 'narration', text: chunk }];
    const blank = { name: '', mood: '', color: '' };
    let gap = '';    // what was skipped since the last block, to know how two joined lines were set apart
    for (const seg of segments) {
        if (seg.kind === 'speech') {
            const text = seg.text.trim();
            if (!text) { gap += seg.text; continue; }
            const last = out[out.length - 1];
            if (last && last.kind === 'speech' && speakerKey(last.name, last.color) === speakerKey(seg.name, seg.color) && (!seg.mood || seg.mood === last.mood)) {
                last.text += (gap.includes('\n') ? '\n' : ' ') + text;
            } else out.push({ kind: 'speech', name: seg.name, mood: seg.mood, color: seg.color, text });
            gap = '';
            continue;
        }
        const paragraphs = seg.text.split(/\n[ \t]*\n\s*/).map(p => p.trim()).filter(worded);
        if (!paragraphs.length) { gap += seg.text; continue; }    // only a stray comma, dash or space between two tags
        for (const text of paragraphs) out.push({ kind: 'narration', ...blank, text });
        gap = '';
    }
}

/**
 * A message's blocks, top to bottom.
 * @param {string} text
 * @param {object} [opt]
 * @param {boolean} [opt.streaming]  the text is still being written
 * @param {boolean} [opt.speech]     read say tags (off for what the player wrote)
 * @param {boolean} [opt.own]        the text is the player's own: only note tags listed with `own` are read
 * @param {object} [opt.noteTags]    the note tags to read (NOTE_TAGS)
 * @returns {{ kind: 'narration' | 'speech' | 'code' | 'note', name: string, mood: string, color: string, html: string, note?: object }[]}
 *   A 'note' block is a note tag, where it stood: `note` is { tag, attrs, inner, raw, closed } and `html` is
 *   empty, because drawing it is its own part's work (src/chapterScreens.js asks NOTE_TAGS).
 */
export function blocksOf(text, { streaming = false, speech = true, own = false, noteTags = NOTE_TAGS } = {}) {
    const notes = readerOf(noteTags);
    let src = String(text ?? '').replace(/\r\n?/g, '\n');
    if (streaming) src = notes.held(src.replace(HALF_TAG, '').replace(EMPTY_MARK, ''));
    const raw = [];
    /** Words outside a code fence: the note tags come out where they stand, the rest is prose. */
    const prose = (chunk) => {
        if (!speech && !own) { proseInto(raw, chunk, speech); return; }    // a note that was never sent: nothing in it is read
        for (const piece of notes.cut(chunk, { streaming, own })) {
            if (piece.note) raw.push({ kind: 'note', name: '', mood: '', color: '', text: '', note: piece.note });
            else proseInto(raw, piece.text, speech);
        }
    };
    let at = 0;
    for (const m of src.matchAll(FENCE)) {
        prose(src.slice(at, m.index));
        raw.push({ kind: 'code', name: '', mood: '', color: '', text: m[1] });
        at = m.index + m[0].length;
    }
    prose(src.slice(at));
    return raw.map((b, i) => {
        if (b.kind === 'note') return { kind: 'note', name: '', mood: '', color: '', html: '', note: b.note };
        const open = streaming && i === raw.length - 1;
        const html = b.kind === 'code' ? `<pre class="dwe-code"><code>${esc(b.text)}</code></pre>`
            : b.kind === 'speech' ? inlineHtml(b.text, { open })
                : narrationHtml(b.text, open);
        return { kind: b.kind, name: b.name, mood: b.mood, color: b.color, html };
    });
}

/**
 * A message's words with its note tags taken out whole.
 * @param {string} text
 * @param {{ own?: boolean, noteTags?: object }} [opt]  `own`: the text is the player's, where only tags listed with `own` are read
 */
export const withoutNotes = (text, { own = false, noteTags = NOTE_TAGS } = {}) => readerOf(noteTags).strip(String(text ?? ''), { own });

/** The words of a message with the say tags and the note tags taken out: for a preview line or for reading aloud. */
export const plainText = (text, { noteTags = NOTE_TAGS } = {}) => withoutNotes(text, { noteTags }).replace(MARK, '').replace(/\s+/g, ' ').trim();
