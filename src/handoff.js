/**
 * Ending a chapter so the next one carries on: the pure half. What the
 * model is asked for the handoff note (`noteRequest`) and how its answer is
 * read (`readNote`), where the chapter stopped as the scene tracker last
 * had it (`leftOffOf`, `sceneBlockOf`), the last messages to carry word for
 * word (`tailOf`), and what the model is asked for the next chapter's first
 * message (`bridgeRequest`). src/handoffRun.js sends them; the note's own
 * shape is src/handoffNote.js.
 *
 * Why it is built this way (the research behind it is in the vault, on
 * "Ending a chapter"): a plot summary alone loses the plans people had just
 * made, so the note asks for them first and in a slot of their own; a
 * summary gets people's states and how they stand wrong more than anything
 * else, so every person gets a line and the person checks the note before
 * it is used; how someone sounds is carried by their own words, not a
 * description, so a few real lines go along and each is checked against
 * the chat word for word; and the next chapter's opening is written from
 * the last messages themselves, so it picks up the very moment and voice.
 *
 * The answer is plain labelled lines, like the scene tracker's block, not
 * JSON: one slip by the model loses one line, never the note.
 */

import { linesOf } from './memoryPass.js';
import { speechRules } from './prompts.js';
import { forModel, readWritten, PLAYER } from './openingWriter.js';
import { shownOf } from './sceneTracker.js';
import { normalizeHandoff, NOTE_LIMITS, cut } from './handoffNote.js';
import { DEFAULT_MARKING } from './speech.js';

/** The room the note's answer is given, in tokens. */
export const NOTE_TOKENS = 1600;
/** The room the next chapter's first message is given. */
export const BRIDGE_TOKENS = 1000;
/** How many of the last messages the next chapter's opening is written from, word for word. */
export const TAIL = 10;
/** The most those messages may hold, in characters; the oldest go first. */
export const TAIL_CHARS = 14000;
/** How much of the chapter one request carries, in characters: a longer chapter is read a page at a time, oldest first, each request handed the note so far (as DES's End scene reads a long scene). */
export const PAGE_CHARS = 24000;
/** The most pages a chapter is read in: a longer one is read from that many pages back (memory and Canon hold what is older). */
export const MAX_PAGES = 20;

const flat = (text, max) => cut(String(text || ''), max);

// ─── Where the chapter stopped, as the tracker had it ──────────────────────

/**
 * Where the chapter stopped, in plain lines, from Cast View's list (src/castHere.js: { here, scene }) and the
 * fields the tracker asks for (src/sceneTracker.js normalizeFields): the scene's facts on one line, then who is
 * there with what the tracker last said of each. '' when the list says nothing.
 */
export function leftOffOf(list, fields) {
    if (!list || !fields) return '';
    const facts = shownOf(list.scene || {}, fields.scene || []).map(({ field, value }) => `${field.label}: ${value}`);
    const lines = facts.length ? [facts.join('. ')] : [];
    const people = (list.here || []).map((e) => {
        const told = shownOf(e.details || {}, (fields.person || []).filter(f => f.id !== 'thinks')).map(({ field, value }) => `${field.label.toLowerCase()} ${value}`);
        return `${e.name}${e.player ? ' (player)' : ''}${told.length ? ` (${told.join('; ')})` : ''}`;
    });
    if (people.length) lines.push(`Present: ${people.join(', ')}.`);
    return lines.join('\n');
}

const barless = (v) => String(v || '').replace(/[|\r\n<>]+/g, ' ').replace(/\s+/g, ' ').trim();

/**
 * A scene block saying what the tracker last said, to stand under the next chapter's first message so Cast View
 * and the narrator start from it. The players get no line, as the tracker asks. '' when there is nothing to say.
 */
export function sceneBlockOf(list, fields) {
    if (!list || !fields) return '';
    const facts = shownOf(list.scene || {}, fields.scene || []).map(({ field, value }) => `${field.label}: ${barless(value)}`);
    const people = (list.here || []).filter(e => !e.player).map((e) => {
        const told = shownOf(e.details || {}, fields.person || []).map(({ field, value }) => `${field.label}: ${barless(value)}`);
        return (fields.person || []).length ? `- ${barless(e.name)}${told.length ? ` | ${told.join(' | ')}` : ''}` : barless(e.name);
    });
    if (!facts.length && !people.length) return '';
    const cast = (fields.person || []).length
        ? (people.length ? ['Cast:', ...people] : ['Cast: none'])
        : [`Cast: ${people.length ? people.join('; ') : 'none'}`];
    return `<scene>\n${[...facts, ...cast].join('\n')}\n</scene>`;
}

// ─── The note's request ────────────────────────────────────────────────────

const SYSTEM = [
    'You keep the continuity of an ongoing roleplay story. A chapter has just ended, and the next chapter starts in a fresh chat that will NOT see these messages. Write the handoff note it starts from, so the story and every character carry on exactly as they were.',
    '',
    'Answer in exactly this form, each heading on its own line, and nothing before or after it:',
    'SUMMARY: one line of at most 160 characters saying what this chapter was about',
    'HAPPENED:',
    '- one short line for each thing that happened, oldest first',
    'PLANS:',
    '- one line for each plan in motion',
    'THREADS:',
    '- one line for each open thread',
    'NOW:',
    '- Name: one line for each person',
    'LEFT OFF: where and when the chapter stopped, who was there and what was happening, in one or two lines',
    'LINES:',
    '- Name: exact words they said',
    '',
    `PLANS come first and matter most. List everything anyone has said, agreed or set up to do next and has not done yet, the player characters' own plans too: where they are going, what they are getting ready for, who they will meet, what they promised to do. Write each in the present or future tense, naming who ("Mira and Jack are getting ready to go to the club tonight"). Leave nothing out because it seems small: a plan made in the last few messages is the most important of all. At most ${NOTE_LIMITS.plans}.`,
    '',
    'HAPPENED: what happened in the chapter, the events that matter later, in at most eight short lines, oldest first. Not a retelling: what the next chapter needs to know happened.',
    '',
    `THREADS: promises and debts still owed (who owes whom what), questions not yet answered, dangers not dealt with, secrets someone is keeping. At most ${NOTE_LIMITS.threads}.`,
    '',
    `NOW: one line for each person who matters going on, the player characters included: where they are, their condition (hurt, tired, drunk, dressed for…), what they want, how they stand with the others, and what they know that others don't. For a player character, only where they are and their condition: never their feelings, thoughts or wishes. At most ${NOTE_LIMITS.now} characters a line. Spell every name exactly as the messages do.`,
    '',
    'LEFT OFF: the last moment of the chapter, so the next can pick it up. Use the scene tracker\'s notes when they are given and agree with the messages.',
    '',
    `LINES: for each character other than the player characters who spoke, one or two of their most typical lines from these messages, copied word for word as they appear, so their voice carries on. At most ${NOTE_LIMITS.lines} in all.`,
    '',
    'Record only what the messages show or say: do not invent, and do not carry the story on. A plan the characters made counts as something the messages say. When a heading has nothing under it, write the heading with nothing after it.',
    '',
    'A long chapter is sent a page at a time. When THE NOTE SO FAR is given, it covers the earlier pages: write the whole note again so it covers everything up to the end of this page. Keep what is still true, add what this page brings, and drop a plan or thread this page shows done.',
].join('\n');

/** A note written back in the form the model is asked for, for the next page's request. */
export function noteText(note, summary = '') {
    const n = normalizeHandoff(note) || { plans: [], threads: [], people: [], happened: '', leftOff: '', lines: [] };
    const list = (items) => items.map(i => `- ${i}`).join('\n');
    return [
        `SUMMARY: ${summary || ''}`.trim(),
        `HAPPENED:\n${list(String(n.happened || '').split('\n').filter(Boolean))}`,
        `PLANS:\n${list(n.plans)}`,
        `THREADS:\n${list(n.threads)}`,
        `NOW:\n${n.people.map(p => `- ${p.name}: ${p.now}`).join('\n')}`,
        `LEFT OFF: ${n.leftOff.replace(/\n/g, ' ')}`,
        `LINES:\n${n.lines.map(l => `- ${l.name}: "${l.text}"`).join('\n')}`,
    ].map(x => x.trim()).join('\n');
}

/**
 * What the model is asked for the handoff note: { system, prompt, maxTokens }.
 * @param {object} what
 * @param {string} what.story      the story's name
 * @param {string} what.chapter    the chapter's name
 * @param {string[]} what.players  the player characters' names
 * @param {string[]} [what.people] the Workshop characters the chapter named, so names are spelled the same
 * @param {string} [what.leftOff]  where it stopped as the tracker had it (`leftOffOf`)
 * @param {object|null} [what.carried]  the note this chapter began with: to read, not to copy
 * @param {{ name: string, text: string }[]} what.lines  the chapter's messages (`linesOf`)
 */
export function noteRequest({ story = '', chapter = '', players = [], people = [], leftOff = '', carried = null, lines = [], soFar = null, summary = '', page = 1, pages = 1 }) {
    const parts = [`STORY: ${story || 'Untitled story'}\nCHAPTER THAT JUST ENDED: ${chapter || 'Untitled chapter'}`];
    if (players.length) parts.push(`PLAYER CHARACTERS (played by the user): ${players.join(', ')}`);
    if (people.length) parts.push(`OTHER CHARACTERS ON RECORD (spell them so): ${people.join(', ')}`);
    const before = normalizeHandoff(carried);
    if (before) {
        const was = [];
        if (before.plans.length) was.push(`Plans then:\n${before.plans.map(p => `- ${p}`).join('\n')}`);
        if (before.threads.length) was.push(`Threads then:\n${before.threads.map(t => `- ${t}`).join('\n')}`);
        parts.push(`THE NOTE THIS CHAPTER BEGAN WITH (for reference: keep a plan or thread only if it is still open at the end of these messages; drop what was done)\n${was.join('\n') || 'Nothing listed.'}`);
    }
    const sofar = normalizeHandoff(soFar);
    if (sofar && page > 1) parts.push(`THE NOTE SO FAR (it covers pages 1 to ${page - 1}; write it again to cover this page too)\n${noteText(sofar, summary)}`);
    if (leftOff && page >= pages) parts.push(`THE SCENE TRACKER'S LAST NOTES\n${leftOff}`);
    const where = pages > 1 ? ` (page ${page} of ${pages}${page >= pages ? ', the last: the chapter ends here' : ''})` : '';
    parts.push(`THE CHAPTER'S MESSAGES${where}${lines.length ? ', oldest first' : ''}\n${lines.map(l => `${l.name}: ${l.text}`).join('\n\n') || '(none)'}`);
    parts.push('Write the handoff note now, in the form asked for.');
    return { system: forModel(SYSTEM), prompt: forModel(parts.join('\n\n')), maxTokens: NOTE_TOKENS };
}

// ─── Reading the answer ────────────────────────────────────────────────────

/** The headings a model may write, each under the slot it fills. */
const HEADINGS = [
    ['summary', /^(?:chapter\s+)?summary$/],
    ['happened', /^(?:what\s+happened|happened|events?|recap|story\s+so\s+far)$/],
    ['plans', /^(?:plans?(?:\s+in\s+motion)?|upcoming\s+plans?|next\s+steps?)$/],
    ['threads', /^(?:(?:open|unresolved)\s+)?threads?(?:\s+and\s+promises)?$|^promises$/],
    ['people', /^(?:now|right\s+now|characters?(?:\s+now)?|people(?:\s+now)?|where\s+everyone\s+(?:is|stands))$/],
    ['leftOff', /^(?:(?:where\s+(?:we|it|they)\s+)?left\s+off|last\s+moment|where\s+it\s+stopped)$/],
    ['lines', /^(?:(?:voice\s+)?lines|quotes|voices?)$/],
];
const HEAD = /^\s*(?:#{1,4}\s*)?[*_]{0,2}\s*([A-Za-z][A-Za-z ]{1,40}?)\s*[*_]{0,2}\s*[:：]\s*[*_]{0,2}\s*(.*)$/;
/** A heading on a line of its own with no colon, as models often write them: "## PLANS", "**Plans in motion**", "PLANS". */
const BARE_HEAD = /^\s*(?:#{1,4}\s*)?[*_]{0,2}\s*([A-Za-z][A-Za-z ]{1,40}?)\s*[*_]{0,2}\s*$/;
const BULLET = /^\s*(?:[-*•·–]+|\d{1,2}[.)])\s+/;

/** A text as compared word for word: small letters, one kind of quote mark, single spaces, no marks of ours. */
export function plainForm(text) {
    return String(text ?? '')
        .replace(/<\/?[a-z][^<>]*>/gi, ' ')
        .replace(/[*_`]+/g, '')
        .replace(/[“”«»„]/g, '"').replace(/[‘’‚]/g, "'")
        .replace(/[…]/g, '...')
        .replace(/\s+/g, ' ')
        .trim()
        .toLowerCase();
}

const unquote = (s) => s.replace(/^\s*["'“”‘’]+|["'“”‘’]+\s*$/g, '').trim();

/**
 * The model's answer as a note and a summary: { note, summary }, `note` as src/handoffNote.js keeps it (or null
 * when nothing could be read). A line someone "said" that is not in the chapter word for word is dropped: the note
 * must only ever hand on their real voice.
 * @param {string} answer
 * @param {object} [opt]
 * @param {string} [opt.source]   the chapter's words, every line someone could have said (the request's messages)
 * @param {(name: string) => object|null} [opt.find]  the Workshop character a name belongs to
 * @param {string[]} [opt.players]  the player characters' names: no lines are kept for them
 */
export function readNote(answer, { source = '', find = () => null, players = [] } = {}) {
    const slots = { summary: [], happened: [], plans: [], threads: [], people: [], leftOff: [], lines: [] };
    let at = '';
    const text = String(answer ?? '').replace(/\r\n?/g, '\n').replace(/<think(?:ing)?>[\s\S]*?<\/think(?:ing)?>/gi, '').replace(/^```[a-z]*\n|\n```\s*$/gim, '');
    const keyOf = (words) => (HEADINGS.find(([, re]) => re.test(words.trim().toLowerCase().replace(/\s+/g, ' '))) || [])[0] || '';
    for (const raw of text.split('\n')) {
        const line = raw.trim();
        if (!line) continue;
        const bare = !BULLET.test(raw) ? line.match(BARE_HEAD) : null;
        if (bare && keyOf(bare[1])) { at = keyOf(bare[1]); continue; }
        const head = !BULLET.test(raw) ? line.match(HEAD) : null;
        const key = head ? keyOf(head[1]) : '';
        if (key) {
            at = key;
            const rest = head[2].replace(/[*_]+$/, '').trim();
            if (rest && !/^(?:none|nothing|n\/?a|-)\.?$/i.test(rest)) slots[at].push(rest);
            continue;
        }
        if (!at) continue;
        const item = line.replace(BULLET, '').replace(/^[*_]+|[*_]+$/g, '').trim();
        if (item && !/^(?:none|nothing|n\/?a)\.?$/i.test(item)) slots[at].push(item);
    }
    const pair = (s) => {
        const m = s.match(/^\**([^:*]{1,80}?)\**\s*[:：]\s*(.+)$/);
        return m ? [m[1].trim(), m[2].trim()] : null;
    };
    const asked = new Set(players.map(p => p.toLowerCase()));
    const whole = plainForm(source);
    const people = [];
    for (const s of slots.people) {
        const p = pair(s);
        if (!p) continue;
        const who = find(p[0]);
        people.push({ name: who ? who.name : p[0], id: who ? who.id : '', now: p[1] });
    }
    const lines = [];
    for (const s of slots.lines) {
        const p = pair(s);
        if (!p) continue;
        const said = unquote(p[1]);
        const who = find(p[0]);
        const name = who ? who.name : p[0];
        if (asked.has(name.toLowerCase()) || said.length < 4) continue;
        if (whole && !whole.includes(plainForm(said))) continue;    // not in the chapter as written: not their real voice
        lines.push({ name, id: who ? who.id : '', text: said });
    }
    const note = normalizeHandoff({ plans: slots.plans, threads: slots.threads, people, happened: slots.happened.join('\n'), leftOff: slots.leftOff.join('\n'), lines });
    return { note, summary: cut(slots.summary.join(' '), 200) };
}

// ─── The last messages, word for word ──────────────────────────────────────

/** The chapter's last `n` messages as the next opening is shown them: [{ name, text }], the oldest dropped first past `max` characters. */
export function tailOf(messages, n = TAIL, max = TAIL_CHARS) {
    const list = Array.isArray(messages) ? messages : [];
    const lines = linesOf(list, Math.max(0, list.length - n * 2), list.length).slice(-n);    // twice as far back, for notes and empty messages that are skipped
    let size = lines.reduce((s, l) => s + l.text.length, 0);
    while (lines.length > 1 && size > max) size -= lines.shift().text.length;
    return lines;
}

/** Every line of the chapter, oldest first, as the note's requests carry them. */
export const chapterLines = (messages) => {
    const list = Array.isArray(messages) ? messages : [];
    const out = [];
    // linesOf stops at its own most; read it in stretches so a long chapter comes whole
    for (let to = list.length; to > 0; to -= 10) out.unshift(...linesOf(list, Math.max(0, to - 10), to));    // ten messages stay under its most
    return out;
};

/**
 * The chapter's lines as pages of at most `budget` characters, oldest first: a line is never split, and only the
 * last `most` pages are kept (a longer chapter is read from that many pages back).
 */
export function pagesOf(lines, budget = PAGE_CHARS, most = MAX_PAGES) {
    const pages = [];
    let page = [];
    let size = 0;
    for (const l of Array.isArray(lines) ? lines : []) {
        const n = l.name.length + l.text.length + 4;
        if (page.length && size + n > budget) { pages.push(page); page = []; size = 0; }
        page.push(l);
        size += n;
    }
    if (page.length) pages.push(page);
    return pages.slice(-most);
}

// ─── The next chapter's first message ──────────────────────────────────────

const level = (label, rec) => (rec && (rec.name || rec.about) ? `${label}: ${rec.name || 'Unnamed'}${rec.about ? `\n${flat(rec.about, 600)}` : ''}` : '');
const person = (c) => `- ${c.pronouns ? `${c.name} (${c.pronouns})` : c.name}${c.description ? `: ${flat(c.description, 400)}` : ''}`;

/**
 * What the model is asked for the first message of the chapter that carries on: { system, prompt, maxTokens }.
 * It is shown the note and the last messages of the chapter before, word for word, and asked to pick up the very
 * moment, not to retell it. The player characters' names are sent as `{user}` (src/openingWriter.js `forModel`),
 * so SillyTavern puts no other name in; `readWritten` turns them back.
 * @param {object} a
 * @param {object} a.world
 * @param {object} a.campaign
 * @param {object} a.story
 * @param {object[]} a.players     the player characters' records
 * @param {object[]} [a.people]    the Workshop characters the note names (records)
 * @param {object} a.note          the note (src/handoffNote.js)
 * @param {{ name: string, text: string }[]} [a.tail]  the last messages (`tailOf`)
 * @param {string} [a.next]        what the player wants to happen next
 * @param {string} [a.title]       the new chapter's title
 * @param {string} [a.marking]     how replies mark who is speaking (src/speech.js)
 */
export function bridgeRequest({ world, campaign, story, players = [], people = [], note, tail = [], next = '', title = '', marking = DEFAULT_MARKING }) {
    const n = normalizeHandoff(note) || { plans: [], threads: [], people: [], leftOff: '', lines: [] };
    const asUser = (text) => {
        let out = String(text || '');
        for (const p of players) if (p.name) out = out.replace(new RegExp(`(?<![\\p{L}\\p{N}_])${p.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}_])`, 'gu'), PLAYER);
        return out;
    };
    const wish = String(next || n.next || '').trim().slice(0, NOTE_LIMITS.next);
    const system = [
        'You write the first message of a new chapter of an ongoing roleplay story: the narrator\'s first message in a fresh chat. The new chapter carries straight on from where the last one stopped.',
        wish
            ? 'The player has said what should happen next. Start from there: if time has passed or the place has changed, say so in a line and set the new scene, keeping everyone as the note has them.'
            : 'Pick up the very moment the last messages end on. Do not retell or sum up what happened: the player was there. Move it on a little, with the plans in motion under way, and stop at a moment where the player can act.',
        'Keep every character exactly as they were: where they are, what they wear, how they feel about each other, and how they talk (their lines show it). Write two to four paragraphs and nothing else: no title, no notes.',
        `The player characters are played by the user. Never write their words, thoughts or choices. Wherever a player character's name would go, write ${PLAYER}, exactly so, braces included.${players.length > 1 ? ` There are ${players.length} player characters, and ${PLAYER} stands for them together.` : ''}`,
        speechRules({ marking, players, present: people }),
    ].join('\n\n');
    const noteText = [
        n.leftOff ? `Where it stopped:\n${n.leftOff}` : '',
        n.plans.length ? `Plans in motion:\n${n.plans.map(p => `- ${p}`).join('\n')}` : '',
        n.threads.length ? `Open threads:\n${n.threads.map(t => `- ${t}`).join('\n')}` : '',
        n.people.length ? `Each person right now:\n${n.people.map(p => `- ${p.name}: ${p.now}`).join('\n')}` : '',
        n.lines.length ? `How they sound:\n${n.lines.map(l => `- ${l.name}: "${l.text}"`).join('\n')}` : '',
    ].filter(Boolean).join('\n\n');
    const prompt = [
        level('World', world),
        level('Campaign', campaign),
        level('Story', story),
        players.length ? `${players.length > 1 ? 'The player characters, written together' : 'The player character, written'} as ${PLAYER}:\n${players.map(person).join('\n')}` : '',
        people.length ? `Others in the story:\n${people.map(person).join('\n')}` : '',
        noteText ? `THE NOTE THE LAST CHAPTER ENDED WITH\n${noteText}` : '',
        tail.length ? `THE LAST MESSAGES OF THE LAST CHAPTER, word for word, oldest first\n${tail.map(l => `${l.name}: ${l.text}`).join('\n\n')}` : '',
        title ? `The new chapter is called: ${flat(title, 120)}` : '',
        wish ? `What should happen next, in the player's words:\n${wish}` : 'Nothing more was asked: carry straight on.',
        'Write the new chapter\'s first message now.',
    ].filter(Boolean).join('\n\n');
    return { system: forModel(asUser(system)), prompt: forModel(asUser(prompt)), maxTokens: BRIDGE_TOKENS };
}

/** What is kept of the model's first message: as an intro is kept (src/openingWriter.js `readWritten`). */
export const readBridge = (answer, players = []) => readWritten(answer, { players: players.map(p => p.name).filter(Boolean) });
