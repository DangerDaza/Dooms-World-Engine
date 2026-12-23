/**
 * Reading aloud: a message as the lines to be said, and the voice for
 * each. Pure.
 *
 * A message is read the way Doom Scroll draws it: the same blocks, in the
 * same order (src/chapterScreens.js `partsOf`), so the voice always
 * matches the name printed over the line, and a line knows which row of
 * the message it is. A spoken line is its speaker's, everything else is
 * the Narrator's. What another part of the app put in the message (a
 * roll, an items note, the scene block) and anything in a code box is
 * never said.
 *
 * Whose voice: a Workshop character who has one that can be played here
 * is read in it whenever a line is theirs; anyone else, and all
 * narration, is read by the Narrator's voice (`narrator` in the voice
 * settings). The characters are looked up in the chapter's own library,
 * which is the library as the chapter's campaign sees it (src/versions.js),
 * so a campaign's version of a character speaks with that version's voice.
 * With no voice to read a line in, the line is left out and counted.
 *
 * What is asked of a service at once is kept short (`MOST_AT_ONCE`): two
 * neighbouring lines in one voice go together while they fit, and a long
 * one is cut between sentences. The first sound then comes quickly, and a
 * service that counts requests is asked less often.
 */

import { partsOf, kindOf } from './chapterScreens.js';
import { serviceOf, voiceName } from './voices.js';
import { modelFor } from './voiceServices.js';

/** The most letters asked of a service in one go. */
export const MOST_AT_ONCE = 600;
/** The most lines read of one message; a longer one is read that far. */
export const MOST_LINES = 80;

const HAS_WORDS = /[\p{L}\p{N}]/u;
const ENTITY = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': '\'' };
const ENDS_SENTENCE = /[.!?…:;,]["'”’)\]]*$/;

/**
 * A drawn block's words as they are said: its markup, whatever marks were
 * left as typed and anything that only looked like a tag taken out.
 * @param {string} html  what src/speech.js made of the block
 */
export function spoken(html) {
    const items = String(html ?? '')
        .replace(/<pre\b[\s\S]*?<\/pre>/gi, ' ')
        .replace(/<hr\b[^>]*>/gi, ' ')
        .replace(/<br\b[^>]*>/gi, ' ')
        .split(/<\/li>/i);
    const said = items.map((item, i) => {
        const text = item
            .replace(/<[^>]*>/g, '')
            .replace(/&(?:amp|lt|gt|quot|#39);/g, (e) => ENTITY[e])
            .replace(/<\/?[a-z][^<>\n]{0,80}>/gi, ' ')    // a tag nobody knows was shown as text: it is not said
            .replace(/[*`~]+/g, '')
            .replace(/(^|\s)#{1,6}\s+/g, '$1')
            .replace(/\s+/g, ' ')
            .trim();
        if (!text || i === items.length - 1) return text;
        return ENDS_SENTENCE.test(text) ? text : `${text}.`;    // one thing on a list ends before the next begins
    });
    return said.filter(Boolean).join(' ');
}

/**
 * The lines of a message, top to bottom:
 * [{ row, kind: 'speech' | 'narration' | 'own', who, name, text }].
 * `row` is the line's place among the message's rows on the page, `who`
 * the Workshop character whose line it is (their id, or '' when the
 * Workshop doesn't know them or it is narration), `name` the name it goes
 * under. A note that was never sent to the AI has no lines.
 * @param {object} m     a message of the chat
 * @param {object} cast  src/cast.js `makeCast`, for the chapter being read
 */
export function linesOf(m, cast) {
    const kind = kindOf(m);
    if (kind === 'note') return [];
    const players = cast.players || [];
    const me = kind === 'own' ? (cast.find(m.name) || (players.length === 1 ? players[0] : null)) : null;
    const out = [];
    partsOf(m, cast).forEach((p, row) => {
        if (p.kind !== 'speech' && p.kind !== 'narration' && p.kind !== 'own') return;
        const text = spoken(p.text);
        if (!HAS_WORDS.test(text)) return;
        if (p.kind === 'own') out.push({ row, kind: 'own', who: me ? me.id : '', name: me ? me.name : String(m.name || ''), text });
        else if (p.kind === 'speech') {
            const look = cast.lookOf({ name: p.name, color: p.color });
            out.push({ row, kind: 'speech', who: look.id, name: look.name, text });
        } else out.push({ row, kind: 'narration', who: '', name: '', text });
    });
    return out;
}

/**
 * Which service reads a voice, or '' when none that is ready can:
 * ElevenLabs its own; one of Google's stock voices by Google or by
 * OpenRouter, the one chosen first (`via`) and the other when that one
 * isn't ready, since both carry the same voices; a voice designed or
 * cloned with Google by Google alone ('custom').
 * @param {object | null} voice
 * @param {{ elevenlabs?: boolean, google?: boolean, openrouter?: boolean, custom?: boolean }} ready
 * @param {'google' | 'openrouter'} [via]
 */
export function routeOf(voice, ready = {}, via = 'google') {
    const kind = serviceOf(voice);
    if (kind === 'elevenlabs') return ready.elevenlabs ? 'elevenlabs' : '';
    if (kind === 'custom') return ready.custom ? 'custom' : '';
    if (kind !== 'gemini') return '';
    return (via === 'openrouter' ? ['openrouter', 'google'] : ['google', 'openrouter']).find(r => ready[r]) || '';
}

/**
 * A voice as a service is asked for it: { service, id, model, note, label },
 * or null when no service that is ready can read it. ElevenLabs takes no
 * note on how someone speaks, so none is sent there.
 * @param {object | null} voice  as a character keeps it (src/voices.js)
 * @param {object} table
 * @param {object} table.ready   which services can be asked (`routeOf`)
 * @param {object} table.models  the models chosen: { elevenlabs, google } (which one a service is asked for is `modelFor`)
 * @param {string} [table.via]   who reads Google's stock voices first
 */
export function asked(voice, { ready = {}, models = {}, via = 'google' } = {}) {
    const service = routeOf(voice, ready, via);
    if (!service) return null;
    return { service, id: voice.id, model: modelFor(service, models), note: service === 'elevenlabs' ? '' : String(voice.note || ''), label: voiceName(voice) };
}

/**
 * The voice a line is read in, or null when there is none to read it in.
 * @param {{ kind: string, who: string }} line
 * @param {object} table  as for `asked`, and:
 * @param {(id: string) => object | null} table.find  a character of the chapter's library by id
 * @param {object | null} table.narrator              the Narrator's voice (as a character's: src/voices.js)
 * @returns {{ service: string, id: string, model: string, note: string, of: 'self' | 'narrator', label: string } | null}
 */
export function voiceFor(line, { find, narrator = null, ...table }) {
    const own = line.who ? asked((find(line.who) || {}).voice || null, table) : null;
    if (own) return { ...own, of: 'self' };
    const told = asked(narrator, table);
    return told ? { ...told, of: 'narrator' } : null;
}

/** Two requests with one key would be answered with the same sound. */
export const soundKey = (voice, text) => `${voice.service}|${voice.id}|${voice.model}|${voice.note}|${text}`;
const sameVoice = (a, b) => a.service === b.service && a.id === b.id && a.model === b.model && a.note === b.note;

/** A long text as pieces of at most `most` letters, cut between sentences, or between words where one sentence is longer than that. */
export function cutText(text, most = MOST_AT_ONCE) {
    const src = String(text ?? '').trim();
    if (src.length <= most) return src ? [src] : [];
    const out = [];
    let now = '';
    const push = () => { if (now) out.push(now); now = ''; };
    for (const sentence of src.split(/(?<=[.!?…]["'”’)\]]*)\s+/)) {
        if (sentence.length > most) {
            push();
            for (const word of sentence.split(/\s+/)) {
                if (now && now.length + 1 + word.length > most) push();
                now = now ? `${now} ${word}` : word.slice(0, most);
            }
            continue;
        }
        if (now && now.length + 1 + sentence.length > most) push();
        now = now ? `${now} ${sentence}` : sentence;
    }
    push();
    return out;
}

/**
 * What to ask the services for, in order, to read these lines:
 * `segments` [{ rows, text, voice, name }] (`rows`: the rows of the
 * message lit while it is said; `name`: who is speaking, '' for the
 * Narrator), `silent` (lines with no voice to read them, left out) and
 * `cut` (lines past the most that are read of one message).
 * @param {object[]} lines                       from `linesOf`
 * @param {(line: object) => object | null} pick  the voice for a line (`voiceFor`)
 */
export function segmentsOf(lines, pick, { most = MOST_AT_ONCE, mostLines = MOST_LINES } = {}) {
    const segments = [];
    let silent = 0;
    let joinable = false;    // the last segment may take the next line too
    for (const line of lines.slice(0, mostLines)) {
        const voice = pick(line);
        if (!voice) { silent++; joinable = false; continue; }
        const name = voice.of === 'self' ? line.name : '';
        const last = segments[segments.length - 1];
        if (joinable && last && sameVoice(last.voice, voice) && last.name === name && last.text.length + 1 + line.text.length <= most) {
            last.text += ` ${line.text}`;
            last.rows.push(line.row);
            continue;
        }
        const pieces = cutText(line.text, most);
        for (const text of pieces) segments.push({ rows: [line.row], text, voice, name });
        joinable = pieces.length === 1;
    }
    return { segments, silent, cut: Math.max(0, lines.length - mostLines) };
}
