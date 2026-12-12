/**
 * The one prompt registry. Every piece of text Dooms World Engine adds to
 * a prompt is an entry here, with a key, a label and where it goes, so
 * one place writes them all, one place clears them all, and an inspector
 * can list them. Pure: entries build text from the chapter in play
 * ({ world, campaign, story, chapter, players, marking, present, scene },
 * and what other parts add to it, such as `items`, and Cast View's `cast`,
 * `castFrom` and `castFields` (src/castKeeper.js); see src/play.js).
 *
 * `where`: 'prompt' (with the character card, before the chat) or 'chat'
 * (inside the chat history at `depth` messages from the end).
 */

import { EXPRESSION_LABELS } from './library.js';
import { SAY_TAG, SAY_NAME, SAY_MOOD } from './speech.js';
import { colorOf } from './cast.js';
import { castText } from './castPrompt.js';
import { arrivingNames } from './castHere.js';
import { sceneRule } from './sceneTracker.js';
import { itemRulesText, itemsCarriedText } from './itemPrompt.js';
import { questsPrompt, questRulesPrompt, cutPrompt } from './quests.js';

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
 * The scene tracker: asks the narrator to end each reply with a hidden
 * block saying what the scene is like and who is in it (src/sceneTracker.js
 * writes the words and reads the block; src/speech.js keeps it off the
 * page). Which facts are asked for is the person's choice, kept by Cast
 * View (`castFields`).
 */
function hereRule(play) {
    if (play.castFrom !== 'tracker' || !play.castFields) return '';
    return sceneRule({ fields: play.castFields, players: (play.players || []).map(p => p.name).filter(Boolean) });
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
        label: 'Scene tracker',
        where: 'prompt',
        depth: 0,
        section: 'rules',    // an instruction the reply depends on: never trimmed
        build: (play) => hereRule(play),    // `castFrom`, `castFields` and `cast` come from Cast View (src/castKeeper.js)
    },
    {
        key: 'dwe-arrivals',
        label: 'Someone brought into the scene',
        where: 'chat',
        depth: 0,
        section: 'rules',
        build: (play) => arrivalsNote(arrivingNames(play.cast)),
    },
    {
        // Who the characters in the scene are: personality, quotes, and whatever else is kept about a character (src/castPrompt.js).
        // In the chat, a few messages from the end, where it is read last and the text before it stays as it was.
        key: 'dwe-cast',
        label: 'The cast in the scene',
        where: 'chat',
        depth: 4,
        build: (play) => castText(play),
    },
    {
        // How the narrator records a change to what the player characters carry (src/itemPrompt.js). Empty while items are off.
        key: 'dwe-item-rules',
        label: 'Items: how to record a change',
        where: 'prompt',
        depth: 0,
        build: (play) => itemRulesText(play),
    },
    {
        // What the player characters carry now. In the chat, just before its last message: it changes often, and the text before it stays as it was.
        key: 'dwe-items',
        label: 'Items carried now',
        where: 'chat',
        depth: 1,
        build: (play) => itemsCarriedText(play),
    },
    {
        key: 'dwe-quest-rules',
        label: 'How a reply points out a quest',
        where: 'prompt',
        depth: 0,
        build: ({ story }) => questRulesPrompt(story && story.quests),
    },
    {
        key: 'dwe-quests',
        label: 'The story\'s quests',
        where: 'chat',
        depth: 1,
        build: ({ story }) => questsPrompt(story && story.quests),
    },
    {
        key: 'dwe-quest-cut',
        label: 'Cut to a quest',
        where: 'chat',
        depth: 0,
        build: ({ story, chapter, players = [] }) => cutPrompt(story && story.quests, { chapterId: chapter && chapter.id, players: players.map(p => p.name) }),
    },
]);

/** Every entry's text for the chapter in play; '' for each when no chapter is (so it's cleared). */
export function buildPrompts(play, registry = REGISTRY) {
    return registry.map(e => ({ key: e.key, label: e.label, where: e.where, depth: e.depth, text: play ? e.build(play) : '' }));
}
