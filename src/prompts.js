/**
 * The one prompt registry. Every piece of text Dooms World Engine adds to
 * a prompt is an entry here, with a key, a label and where it goes, so
 * one place writes them all, one place clears them all, and an inspector
 * can list them. Pure: entries build text from the chapter in play
 * ({ world, campaign, story, chapter, players, marking, present }; see
 * src/play.js; Cast View adds `cast` and `castFrom`, src/castKeeper.js).
 *
 * `where`: 'prompt' (with the character card, before the chat) or 'chat'
 * (inside the chat history at `depth` messages from the end).
 */

import { EXPRESSION_LABELS } from './library.js';
import { SAY_TAG, SAY_NAME, SAY_MOOD } from './speech.js';
import { colorOf } from './cast.js';
import { CAST_TAG, arrivingNames } from './castHere.js';

const lines = (...parts) => parts.filter(p => p && String(p).trim()).join('\n');

function section(label, rec, nameKey = 'name') {
    if (!rec) return '';
    const name = rec[nameKey] || '';
    return lines(`${label}: ${name}`.trim(), rec.about || '');
}

function playersBlock(players) {
    if (!players.length) return '';
    return lines('Player characters, played by the user:', ...players.map(p => {
        const head = p.pronouns ? `${p.name} (${p.pronouns})` : p.name;
        return `- ${head}${p.description ? `: ${p.description.replace(/\n+/g, ' ')}` : ''}`;
    }));
}

/**
 * How the narrator marks who is speaking: by name (the usual way) or by
 * colour alone. src/speech.js reads what this asks for, both ways.
 */
function speechRules({ marking, players = [], present = [] }) {
    if (marking === 'colours') {
        const taken = [...players, ...present.filter(c => !players.some(p => p.id === c.id))].filter(c => c.name).map(c => `- ${c.name}: ${colorOf(c)}`);
        return lines(
            'Mark who is speaking with colour. Wrap every line a character says aloud, quotation marks included, in a font tag with that speaker\'s colour:',
            '<font color=#5f9ea0>"You\'re late."</font>',
            taken.length ? 'A speaker keeps one colour for the whole story. These colours are taken:' : 'A speaker keeps one colour for the whole story.',
            ...taken,
            'Give anyone else a colour of their own, easy to tell from the others, and keep it for them.',
            'Narration, actions and thoughts stay outside the tags.',
        );
    }
    return lines(
        `Mark who is speaking. Put every line a character says aloud, quotation marks included, inside a ${SAY_TAG} tag that names the speaker and gives their mood:`,
        `<${SAY_TAG} ${SAY_NAME}="Mara" ${SAY_MOOD}="amusement">"You're late."</${SAY_TAG}>`,
        `- ${SAY_NAME}: the character's name, spelled the same way every time. For someone not named yet, use what the narration calls them, such as "Guard".`,
        `- ${SAY_MOOD}: one word from this list: ${EXPRESSION_LABELS.join(', ')}.`,
        `- Narration, actions and thoughts stay outside the tags. One tag holds one speaker's words: close it when the narration cuts in or someone else speaks.`,
    );
}

/**
 * Asks the narrator to end each reply with one hidden line naming who is
 * in the scene. src/castHere.js reads it, for Cast View; src/speech.js
 * keeps it off the page.
 */
function hereRule({ marking }) {
    return lines(
        `End every reply with one last line that says who is in the scene at that moment, inside a ${CAST_TAG} tag:`,
        `<${CAST_TAG}>Mara; Rook; Guard</${CAST_TAG}>`,
        '- List every character who is there, whether or not they spoke, with a semicolon between them. Leave out the player characters, anyone who has left, and anyone who is only talked about.',
        marking === 'colours' ? '- Spell each name the same way every time.' : `- Spell each name as in the ${SAY_TAG} tags, the same way every time.`,
        `- When nobody else is there, write <${CAST_TAG}></${CAST_TAG}>.`,
        'The line is read by the app and never shown to the player. Write nothing after it.',
    );
}

/** "Sable", "Sable and Rook", "Sable, Rook and Mara". */
const listed = (names) => (names.length <= 1 ? names[0] || '' : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);

/** Tells the narrator that someone was brought into the scene by hand (Cast View's "Bring in"), until it has answered. */
function arrivalsNote(names) {
    if (!names.length) return '';
    return `[${listed(names)} ${names.length === 1 ? 'comes' : 'come'} into the scene now. Write their arrival into this reply.]`;
}

export const REGISTRY = Object.freeze([
    {
        key: 'dwe-narrator',
        label: 'Narrator and setting',
        where: 'prompt',
        depth: 0,
        build: ({ world, campaign, story, chapter, players }) => lines(
            'You are the narrator of an ongoing roleplay. Describe the world and voice every character in it except the player characters, who are played by the user. Never write the player characters\' actions, words or thoughts.',
            '',
            section('World', world),
            section('Campaign', campaign),
            section('Story', story),
            chapter && chapter.title ? `Chapter: ${chapter.title}` : '',
            '',
            playersBlock(players),
        ).replace(/\n{3,}/g, '\n\n').trim(),
    },
    {
        key: 'dwe-speech',
        label: 'Who is speaking',
        where: 'prompt',
        depth: 0,
        build: (play) => speechRules(play),
    },
    {
        key: 'dwe-here',
        label: 'Who is in the scene',
        where: 'prompt',
        depth: 0,
        build: (play) => (play.castFrom === 'narrator' ? hereRule(play) : ''),    // `castFrom` and `cast` come from Cast View (src/castKeeper.js)
    },
    {
        key: 'dwe-arrivals',
        label: 'Someone brought into the scene',
        where: 'chat',
        depth: 0,
        build: (play) => arrivalsNote(arrivingNames(play.cast)),
    },
]);

/** Every entry's text for the chapter in play; '' for each when no chapter is (so it's cleared). */
export function buildPrompts(play, registry = REGISTRY) {
    return registry.map(e => ({ key: e.key, label: e.label, where: e.where, depth: e.depth, text: play ? e.build(play) : '' }));
}
