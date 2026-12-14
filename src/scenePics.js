/**
 * Scene pictures, the pure half (Dazia, 14 Dec 2026, on the plan for image
 * generation: "Yes to Workshop first with scene pictures next"; in DES,
 * in their words, "every 5 turns or so an AI comes in and reads the last
 * 10-15 messages and makes a picture of it").
 *
 * A scene picture is one still of the story as it stands at a reply. It
 * is made in two steps: the model is asked, outside the chat, to describe
 * the moment as an image generator needs it (`captionRequest`,
 * `readCaption`), and that description is drawn like any picture
 * (`sceneRequest` in src/imageGen.js, through src/imageSources.js).
 *
 * When one is due is read from the chat itself, never counted anywhere:
 * the replies written since the last one that carries a picture
 * (`repliesSince`). So a reply that is deleted, a chat opened on another
 * device and a chapter copied all get it right, and there is no count to
 * go stale. A picture's own tag and file are src/scenePicMarks.js.
 *
 * No SillyTavern and no page in here: src/scenePicsRun.js does the asking
 * and the keeping.
 */

import { linesOf } from './memoryPass.js';
import { forModel } from './openingWriter.js';
import { hasPic } from './scenePicMarks.js';
import { joinLoras, sizeOf, MAX_PROMPT } from './imageGen.js';

/** The most the model may write for one description. */
export const CAPTION_TOKENS = 500;
/** The longest description kept, in letters: room for the style words in front of it. */
export const MAX_CAPTION = 1800;
/** How much of one message, and of all of them, the model is shown. A picture is of the last moment: what led to it matters less the further back it is. */
const MAX_MESSAGE = 2400;
const MAX_TRANSCRIPT = 24000;
/** The most people described to the model. */
export const MAX_PEOPLE = 8;
const LOOK = 600;
const NOW = 160;
/** What the scene tracker says of someone that can't be seen. */
const UNSEEN = new Set(['thinks', 'thoughts', 'thought', 'thinking']);

const flat = (text, max) => {
    const one = String(text || '').replace(/\s+/g, ' ').trim();
    return one.length > max ? `${one.slice(0, max).replace(/\s+\S*$/, '')}…` : one;
};

/** A reply: what the narrator wrote, with words in it. Not the player's message, and not a note of SillyTavern's own. */
export const isReply = (m) => !!m && !m.is_user && !m.is_system && typeof m.mes === 'string' && m.mes.trim() !== '';

// ─── When ──────────────────────────────────────────────────────────────────

/**
 * How many replies the chat has after the last message that carries a
 * picture: every reply when none does, 0 when the newest reply has one.
 */
export function repliesSince(messages) {
    const list = Array.isArray(messages) ? messages : [];
    let n = 0;
    for (let i = list.length - 1; i >= 0; i--) {
        if (hasPic(list[i])) break;
        if (isReply(list[i])) n++;
    }
    return n;
}

/**
 * The reply a picture drawn by itself would be of now: its place in the
 * chat, or -1 when none is due. One is due when scene pictures are on,
 * the newest message is a reply with no picture, and `every` replies have
 * been written since the last picture.
 * @param {object[]} messages
 * @param {{ on: boolean, every: number }} scene  `images.scene` in the settings
 */
export function dueAt(messages, scene) {
    const list = Array.isArray(messages) ? messages : [];
    const last = list.length - 1;
    if (!scene || !scene.on || last < 0 || !isReply(list[last]) || hasPic(list[last])) return -1;
    return repliesSince(list) >= scene.every ? last : -1;
}

/** How many more replies until a picture is drawn by itself; 0 when the next one is due now. */
export function repliesLeft(messages, scene) {
    return Math.max(0, (scene ? scene.every : 0) - repliesSince(messages));
}

// ─── Who and where ─────────────────────────────────────────────────────────

/**
 * The people of a scene for the description, from Cast View's list
 * (src/castHere.js): the players first, then everyone here, those hidden
 * from Cast View but still in the scene included.
 * [{ name, pronouns, look, now: [[label, value]], player }]
 */
export function peopleOf(list) {
    if (!list) return [];
    const entries = [...(list.here || []), ...(list.hidden || []).filter(e => e && e.inScene)];
    const out = [];
    const seen = new Set();
    for (const e of entries) {
        if (!e || !e.name || seen.has(e.key)) continue;
        seen.add(e.key);
        const c = e.character || {};
        const now = [];
        if (e.mood) now.push(['mood', flat(e.mood, NOW)]);
        for (const [k, v] of Object.entries(e.details || {})) {
            if (!v || UNSEEN.has(k) || k === 'mood') continue;
            now.push([flat(k, 32), flat(v, NOW)]);
        }
        out.push({ name: flat(e.name, 80), pronouns: flat(c.pronouns, 40), look: flat(c.appearance, LOOK), now: now.slice(0, 5), player: !!e.player });
        if (out.length >= MAX_PEOPLE) break;
    }
    return out;
}

/** The LoRAs of everyone in a scene, each name once: the players' first. */
export function lorasOf(list) {
    if (!list) return [];
    const entries = [...(list.here || []), ...(list.hidden || []).filter(e => e && e.inScene)];
    return joinLoras(...entries.map(e => (e && e.character && Array.isArray(e.character.loras) ? e.character.loras : [])));
}

/** The scene's own facts (time, weather, place and the person's own) as lines of the request. */
function factsOf(scene) {
    const out = [];
    for (const [k, v] of Object.entries(scene || {})) {
        if (!v) continue;
        out.push(`${flat(k, 32)}: ${flat(v, 200)}`);
        if (out.length >= 8) break;
    }
    return out;
}

// ─── The description ───────────────────────────────────────────────────────

/** The messages up to and including the reply at `at`, the last `read` of them, as plain lines short enough to send. */
export function storyLines(messages, at, read) {
    const to = Math.min(Array.isArray(messages) ? messages.length : 0, at + 1);
    const lines = linesOf(messages, Math.max(0, to - Math.max(1, read)), to);
    const out = [];
    let size = 0;
    for (let i = lines.length - 1; i >= 0; i--) {
        let text = lines[i].text;
        if (text.length > MAX_MESSAGE) text = `[…the start of this message is left out…]\n${text.slice(-MAX_MESSAGE).replace(/^\S*\s+/, '')}`;    // a picture is of how the message ends
        if (size + text.length > MAX_TRANSCRIPT && out.length) break;
        size += text.length;
        out.unshift({ name: lines[i].name, text });
    }
    return out;
}

const SHAPES = { square: 'square', tall: 'upright, taller than it is wide', wide: 'wide, wider than it is tall' };

/**
 * What the model is asked for one picture: { system, prompt, maxTokens }.
 * @param {object} a
 * @param {{ name: string, text: string }[]} a.lines    the story so far, the latest last (`storyLines`)
 * @param {object[]} [a.people]   `peopleOf`
 * @param {Record<string, string>} [a.scene]  the scene's facts as the tracker has them
 * @param {string} [a.guide]      the person's own guidance for every description
 * @param {string} [a.size]       the picture's shape: 'square', 'tall' or 'wide'
 */
export function captionRequest({ lines = [], people = [], scene = null, guide = '', size = 'wide' } = {}) {
    const shape = SHAPES[sizeOf(size).id] || SHAPES.wide;
    const system = [
        'You write the description an image generator draws one picture from. You are given the latest part of a story. Describe the single moment it ends on, as one still picture.',
        'Say only what can be seen: where it is and what the place looks like, the light, the time of day and the weather, who is in the picture, how each of them looks and what they have on, what each is doing at that moment, where they are to one another, and the look on their faces.',
        'An image generator knows nobody by name, so never write a name. Describe each person by how they look instead, such as "a tall woman with short grey hair in a red wool coat", from the looks given to you, and keep to those looks. What someone is said to have on right now counts over the clothes in their usual look.',
        'Only those who are in the moment itself belong in the picture: leave out anyone who is only spoken of. No speech, no thoughts, nothing that happened before or happens next, and no writing or captions in the picture.',
        `The picture is ${shape}. Write one paragraph of plain description, between 60 and 140 words.`,
        'Write only the description itself: nothing before it, nothing after it, no quotes round it.',
    ].join('\n');
    const who = people.map((p) => {
        const head = `- ${p.name}${p.pronouns ? ` (${p.pronouns})` : ''}${p.player ? ', played by the player' : ''}: ${p.look || 'no look is on record, so describe them as the story does'}`;
        const now = (p.now || []).map(([k, v]) => `${k}: ${v}`).join('; ');
        return now ? `${head}\n  Right now: ${now}` : head;
    });
    const facts = factsOf(scene);
    const wish = flat(guide, 1000);
    const prompt = [
        who.length ? `Who is in the scene, and how each of them looks:\n${who.join('\n')}` : '',
        facts.length ? `Where and when:\n${facts.join('\n')}` : '',
        wish ? `The person playing asks this of every description. Where it differs from the rules above, follow it:\n${wish}` : '',
        `The story so far, the latest last:\n\n${lines.map(l => `${l.name}: ${l.text}`).join('\n\n') || '(nothing has been written yet)'}`,
        'Describe the moment the story ends on now.',
    ].filter(Boolean).join('\n\n');
    return { system: forModel(system), prompt: forModel(prompt), maxTokens: CAPTION_TOKENS };
}

/**
 * What is kept of the model's answer: the description, without a code
 * fence or quotes round it, without a line of the model's own before it
 * or a label in front, on one line, and no longer than a prompt takes (cut
 * at the end of a sentence or a comma). '' when it said nothing.
 */
export function readCaption(answer) {
    let text = String(answer ?? '').replace(/\r\n?/g, '\n').trim();
    const fence = text.match(/^```[a-z]*\n([\s\S]*?)\n?```$/i);
    if (fence) text = fence[1].trim();
    text = text.replace(/^(?:sure|certainly|of course|okay|here(?:'s| is| are))\b[^\n]{0,140}:[ \t]*\n+/i, '').trim();
    text = text.replace(/^\**(?:description|scene|picture|image|prompt|caption)(?: (?:description|prompt))?\**\s*:\s*\**/i, '').trim();
    text = text.replace(/\{\{[^{}]*\}\}|\{user\}|<USER>/gi, ' ').replace(/<[^<>]*>/g, ' ');
    text = text.split('\n').map(l => l.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '').trim()).filter(Boolean).join(' ');
    text = text.replace(/\*+/g, '').replace(/\s+/g, ' ').replace(/^[\s,"'“”‘’]+|[\s,"'“”‘’]+$/g, '');
    const max = Math.min(MAX_CAPTION, MAX_PROMPT);
    if (text.length <= max) return text;
    const cut = text.slice(0, max);
    const stop = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf(', '));
    return (stop > max * 0.5 ? cut.slice(0, stop + 1) : cut).replace(/[,\s]+$/, '').trim();
}
