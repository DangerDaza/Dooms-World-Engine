/**
 * "Write one for me": an intro written by the model, for any box an intro
 * is typed in (Dazia, 10 Dec 2026: openings you write yourself, and the
 * opening generator kept beside them).
 *
 * Pure: what the model is asked (`writerRequest`) and what is kept of its
 * answer (`readWritten`). src/openingActions.js sends the request outside
 * the chat (`st.ask`, as a memory pass is sent), so nothing is added to a
 * chat and the server plugin keeps it going like any other request.
 *
 * The model is told the world, the campaign and the story as their
 * descriptions have them, who plays (when the form has that), anyone from
 * the Workshop the person's notes name, and the notes themselves: whatever
 * is in the box already. It is asked to leave the player character's name
 * open, so what it writes can sit in a campaign's list and be played by
 * anyone (`fillNames` in src/openings.js puts the names in when a story
 * starts), and to mark who speaks the way replies do, so the intro is
 * drawn in Doom Scroll like any other narration.
 *
 * The open name is `{{user}}` in an intro, but never in what the model is
 * sent: SillyTavern puts the name it has for the person in place of
 * `{{user}}` and `<USER>` in everything it sends, a request outside the
 * chat included, so the model would be told a name and write that name.
 * The request says `{user}` (`PLAYER`), which SillyTavern leaves alone,
 * everywhere, the person's own notes included (`forModel`), and
 * `readWritten` turns it back into `{{user}}`.
 */

import { MAX_OPENING } from './model.js';
import { speechRules } from './prompts.js';
import { DEFAULT_MARKING } from './speech.js';
import { makeNameScanner } from './cast.js';

/** The most the model may write: a few paragraphs and room to spare. */
export const WRITE_TOKENS = 900;
/** The most Workshop characters the notes can bring in. */
export const MOST_NAMED = 6;
/** The player character's name as the model is sent it and asked to write it: one pair of braces, which SillyTavern leaves alone. */
export const PLAYER = '{user}';
/** How much of a description goes along. */
const ABOUT = 700;
const PERSON = 500;

/** A text as it can be sent: every `{{user}}` and `<USER>` in it as `PLAYER`, so SillyTavern puts no name in. */
export const forModel = (text) => String(text ?? '').replace(/\{\{\s*user\s*\}\}|<USER>/gi, PLAYER);

const flat = (text, max) => {
    const one = String(text || '').replace(/\s+/g, ' ').trim();
    return one.length > max ? `${one.slice(0, max).replace(/\s+\S*$/, '')}…` : one;
};

const level = (label, rec) => {
    if (!rec || !(rec.name || rec.about)) return '';
    const about = flat(rec.about, ABOUT);
    return `${label}: ${rec.name || 'Unnamed'}${about ? `\n${about}` : ''}`;
};

const person = (c) => {
    const head = c.pronouns ? `${c.name} (${c.pronouns})` : c.name;
    const about = flat(c.description, PERSON);
    return `- ${head}${about ? `: ${about}` : ''}`;
};

/**
 * The Workshop characters a text names, as records of `library`, without the players. A name counts only with its
 * capital ("Hope", not "I hope so"), as everywhere a name leads to something being done.
 */
export function namedIn(library, text, playerIds = []) {
    if (!library || !text) return [];
    const ids = makeNameScanner(library, { sameCase: true })(text);
    return library.characters.filter(c => ids.has(c.id) && !playerIds.includes(c.id)).slice(0, MOST_NAMED);
}

/**
 * What the model is asked for one intro: { system, prompt, maxTokens }.
 * @param {object} a
 * @param {object} a.world
 * @param {object} a.campaign
 * @param {object|null} [a.story]          the story it is for, when there is one; { name, about, chapters } as far as known
 * @param {object|null} [a.library]        the characters as this campaign sees them (`libraryIn`)
 * @param {string[]} [a.playerIds]         who plays, when the form says so
 * @param {string} [a.title]               the intro's title, or the story's or chapter's name
 * @param {string} [a.notes]               what was in the box: taken as what should happen
 * @param {boolean} [a.chapter]            it opens a later chapter of the story, not the story itself
 * @param {'names'|'colours'|'both'} [a.marking]  how replies mark who is speaking (src/speech.js)
 */
export function writerRequest({ world, campaign, story = null, library = null, playerIds = [], title = '', notes = '', chapter = false, marking = DEFAULT_MARKING } = {}) {
    const everyone = (library && library.characters) || [];
    const players = playerIds.map(id => everyone.find(c => c.id === id)).filter(c => c && c.name);
    const wish = String(notes || '').trim().slice(0, MAX_OPENING);
    const named = namedIn(library, `${title}\n${wish}`, players.map(p => p.id));
    const earlier = chapter && story ? (story.chapters || []).filter(ch => ch.summary).slice(-6).map(ch => `- ${ch.title ? `${ch.title}: ` : ''}${ch.summary}`) : [];

    const system = [
        `You write the ${chapter ? 'opening of a new chapter' : 'opening scene'} of a roleplay story: the narrator's first message. Set the scene the player character walks into: where it is, what is happening and who is there. Stop at a moment where the player can act.`,
        'Write only the scene itself, in two to four paragraphs: no title, no notes, nothing before or after it.',
        'The player character is played by the user. Never write their words or thoughts, and no action of theirs beyond what puts them in the scene.',
        `Wherever the player character's name would go, write ${PLAYER}, exactly so, braces included. The name is put in when the story starts.${players.length > 1 ? ` There are ${players.length} player characters, and ${PLAYER} becomes their names together, such as "${players[0].name} and ${players[1].name}".` : ''}`,
        speechRules({ marking, players, present: named }),
    ].join('\n\n');

    const prompt = [
        level('World', world),
        level('Campaign', campaign),
        story ? level('Story', story) : '',
        earlier.length ? `Earlier chapters of this story:\n${earlier.join('\n')}` : '',
        players.length ? `${players.length > 1 ? `The player characters, written together as ${PLAYER}` : `The player character, written as ${PLAYER}`}:\n${players.map(person).join('\n')}` : '',
        named.length ? `People the notes name:\n${named.map(person).join('\n')}` : '',
        title ? `${chapter ? 'The chapter is called' : 'It is called'}: ${flat(title, 120)}` : '',
        wish ? `What should happen, from the notes of the person who will play it:\n${wish}` : `Nothing in particular was asked for. Choose a strong way into ${chapter ? 'this chapter' : 'this campaign'}.`,
        `Write the ${chapter ? 'chapter\'s opening' : 'opening scene'} now.`,
    ].filter(Boolean).join('\n\n');

    return { system: forModel(system), prompt: forModel(prompt), maxTokens: WRITE_TOKENS };
}

const NAME_EDGE = '[\\p{L}\\p{N}_]';
const asPattern = (name) => name.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');

/**
 * What is kept of the model's answer: the scene, without a code fence round it or a line of the model's own
 * before it ("Here is the opening scene:"), with the player character's name left open as `{{user}}`, and no
 * longer than an intro can be (cut at the end of a sentence). '' when it said nothing.
 *
 * The name is open wherever the model wrote `PLAYER` as asked, or `{{user}}` or `<USER>` of its own accord. When
 * one character plays and the model wrote their whole name out instead, that is opened too, so the intro can be
 * kept for anyone; with several players a single name is somebody in particular, and is left as written.
 * @param {string} answer
 * @param {object} [opt]
 * @param {string[]} [opt.players]  the names of who plays, when the form said so
 */
export function readWritten(answer, { players = [] } = {}) {
    let text = String(answer ?? '').replace(/\r\n?/g, '\n').trim();
    const fence = text.match(/^```[a-z]*\n([\s\S]*?)\n?```$/i);
    if (fence) text = fence[1].trim();
    text = text.replace(/^(?:sure|certainly|of course|okay|here(?:'s| is| are))\b[^\n]{0,140}:[ \t]*\n+/i, '').trim();
    text = text.replace(/\{\{\s*user\s*\}\}|(?<!\{)\{\s*user\s*\}(?!\})|<USER>/gi, '{{user}}');
    const names = players.map(n => String(n || '').trim()).filter(Boolean);
    if (names.length === 1) text = text.replace(new RegExp(`(?<!${NAME_EDGE})${asPattern(names[0])}(?!${NAME_EDGE})`, 'gu'), '{{user}}');
    if (text.length <= MAX_OPENING) return text;
    const cut = text.slice(0, MAX_OPENING);
    const ends = [...cut.matchAll(/[.!?…"”')>](?=\s)/g)];
    const last = ends.length ? ends[ends.length - 1].index + 1 : 0;
    return (last > MAX_OPENING * 0.5 ? cut.slice(0, last) : cut).trim();
}
