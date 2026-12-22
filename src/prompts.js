/**
 * The one prompt registry. Every piece of text Dooms World Engine adds to
 * a prompt is an entry here, with a key, a label and where it goes, so
 * one place writes them all, one place clears them all, and the prompt
 * viewer can list them. Pure: entries build text from the chapter in play
 * ({ world, campaign, story, chapter, players, marking, present, strangers, scene },
 * and what other parts add to it, such as `items`, and Cast View's `cast`,
 * `castFrom` and `castFields` (src/castKeeper.js); see src/play.js).
 *
 * `where`: 'prompt' (with the character card, before the chat) or 'chat'
 * (inside the chat history at `depth` messages from the end).
 *
 * `section`: which kind of text the entry is (src/promptSections.js). It
 * decides the share of the context the text may take and where the prompt
 * viewer lists it.
 *
 * `build(play)` returns the entry's text: a string, or a list of pieces
 * when the entry holds more than one kind of text or can lose part of
 * itself and still make sense (a block per character, say). The shape of
 * a piece, and how pieces are kept within a section's share, is at the
 * top of src/promptPlan.js. List what matters most first: what is left
 * out when a section is over its share is taken from the end.
 */

import { EXPRESSION_LABELS } from './library.js';
import { SAY_TAG, SAY_NAME, SAY_MOOD, SAY_COLOR, normalizeMarking } from './speech.js';
import { colorOf } from './cast.js';
import { gather, makePlan } from './promptPlan.js';
import { castPieces, ABOUT_GROUP } from './castPrompt.js';
import { arrivingNames } from './castHere.js';
import { sceneRule } from './sceneTracker.js';
import { rulesText, toolRulesText, verdictText } from './dice.js';
import { playersPastPieces } from './memoryPrompt.js';
import { itemRulesText, itemsCarriedText } from './itemPrompt.js';
import { questsPrompt, questRulesPrompt, cutPrompt } from './quests.js';
import { carriedPieces } from './handoffNote.js';

const lines = (...parts) => parts.filter(p => p && String(p).trim()).join('\n');

/** A level of the setting as two pieces: its name, which is always worth its few words, and its description, which can go when room is short. */
function level(label, rec, rank) {
    if (!rec) return [];
    return [
        { group: 'place', label, text: `${label}: ${rec.name || ''}`.trim() },
        { group: 'place', rank, label: `${label}: description`, text: rec.about || '' },
    ];
}

const NARRATOR = 'You are the narrator of an ongoing roleplay. Describe the world and voice every character in it except the player characters, who are played by the user. Never write the player characters\' actions, words or thoughts.';

/**
 * The narrator's task, then the setting and the player characters. The
 * task is a rule and always sent. Of the rest, the names of the world,
 * campaign, story and chapter and the player characters matter most, and
 * the descriptions go by how near they are: when the setting is over its
 * share the world's description goes first, then the campaign's, then the
 * story's.
 */
function narratorPieces({ world, campaign, story, chapter, players }) {
    return [
        { section: 'rules', label: 'The narrator\'s task', text: NARRATOR },
        ...level('World', world, 3),
        ...level('Campaign', campaign, 2),
        ...level('Story', story, 1),
        { group: 'place', label: 'Chapter', text: chapter && chapter.title ? `Chapter: ${chapter.title}` : '' },
        { group: 'players', head: true, text: 'Player characters, played by the user:' },
        ...players.map(p => {
            const head = p.pronouns ? `${p.name} (${p.pronouns})` : p.name;
            return { group: 'players', label: p.name, text: `- ${head}${p.description ? `: ${p.description.replace(/\n+/g, ' ')}` : ''}` };
        }),
    ];
}

/** The colours that are spoken for, a line each: the players, the Workshop characters the story has named, then anyone else the narrator has coloured. */
function takenColours({ players = [], present = [], strangers = [] }) {
    const known = [...players, ...present.filter(c => !players.some(p => p.id === c.id))].filter(c => c.name).map(c => `- ${c.name}: ${colorOf(c)}`);
    return [...known, ...strangers.filter(s => s && s.name && s.color).map(s => `- ${s.name}: ${s.color}`)];
}

const MOOD_LINE = `- ${SAY_MOOD}: one word from this list: ${EXPRESSION_LABELS.join(', ')}.`;
const NAME_LINE = `- ${SAY_NAME}: the character's name, spelled the same way every time. For someone not named yet, use what the narration calls them, such as "Guard".`;
const OUTSIDE_LINE = `- Narration, actions and thoughts stay outside the tags. One tag holds one speaker's words: close it when the narration cuts in or someone else speaks.`;

/**
 * How the narrator marks who is speaking: by name, by colour as DES does,
 * or by both at once (`marking`, one choice for the whole app).
 * src/speech.js reads what this asks for, all three ways.
 *
 * Wherever a colour is asked for, the narrator is told which colours are
 * taken: the Workshop's own for the players and for every Workshop
 * character the story has named (`present`; a steady spare colour for one
 * with none saved), and with both, the colours it has already given to
 * anyone the Workshop doesn't know (`strangers`, src/speakerColours.js).
 * It is told every time, so it needn't see its own earlier marks.
 *
 * Also given to the model when it writes an intro (src/openingWriter.js),
 * so an intro is marked the way replies are.
 */
export function speechRules({ marking, players = [], present = [], strangers = [] }) {
    const way = normalizeMarking(marking);
    if (way === 'colours') {
        const taken = takenColours({ players, present });
        return lines(
            'Mark who is speaking with colour. Wrap every line a character says aloud, quotation marks included, in a font tag with that speaker\'s colour:',
            '<font color=#5f9ea0>"You\'re late."</font>',
            taken.length ? 'A speaker keeps one colour for the whole story. These colours are taken:' : 'A speaker keeps one colour for the whole story.',
            ...taken,
            'Give anyone else a colour of their own, easy to tell from the others, and keep it for them.',
            'Narration, actions and thoughts stay outside the tags.',
        );
    }
    if (way === 'both') {
        const taken = takenColours({ players, present, strangers });
        return lines(
            'Mark who is speaking, by name and by colour. Wrap every line a character says aloud, quotation marks included, in a font tag that gives the speaker\'s colour, their name and their mood:',
            `<font ${SAY_COLOR}=#5f9ea0 ${SAY_NAME}="Mara" ${SAY_MOOD}="amusement">"You're late."</font>`,
            `- ${SAY_COLOR}: the speaker's own colour, the same one for the whole story.${taken.length ? ' Use the colours listed below as they are.' : ''} Give anyone ${taken.length ? 'not listed' : 'new'} a colour of their own, easy to tell from the others, and keep it for them.`,
            NAME_LINE,
            MOOD_LINE,
            OUTSIDE_LINE,
            taken.length ? 'These colours are taken:' : '',
            ...taken,
        );
    }
    return lines(
        `Mark who is speaking. Put every line a character says aloud, quotation marks included, inside a ${SAY_TAG} tag that names the speaker and gives their mood:`,
        `<${SAY_TAG} ${SAY_NAME}="Mara" ${SAY_MOOD}="amusement">"You're late."</${SAY_TAG}>`,
        NAME_LINE,
        MOOD_LINE,
        OUTSIDE_LINE,
    );
}

/**
 * The same rule again in one line, near the end of the chat (DES puts its
 * colouring rule at the end too): the full rule goes out with the card, a
 * long chat away from where the reply is written, and a Regex script may
 * have taken every mark out of the earlier replies the narrator is shown.
 * It sits one message from the end, so the player's message stays the last
 * thing the narrator reads, as everywhere in this registry that is not an
 * instruction for one reply alone.
 */
export function speechReminder({ marking }) {
    const way = normalizeMarking(marking);
    const tag = way === 'colours' ? `<font ${SAY_COLOR}=#…>`
        : way === 'both' ? `<font ${SAY_COLOR}=#… ${SAY_NAME}="…" ${SAY_MOOD}="…">`
            : `<${SAY_TAG} ${SAY_NAME}="…" ${SAY_MOOD}="…">`;
    return `[Every line said aloud in this reply goes inside its speaker's ${tag} tag, as the rules for marking who is speaking set out.]`;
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

/**
 * The notes on the cast as pieces, so each part of each character is
 * measured by itself, and what is trimmed comes off the end: the
 * character named longest ago goes first.
 * The opening lines say what the notes are, so they are a heading over
 * the whole entry: sent while any note is, and never left by themselves.
 * They are a rule, so they take nothing from the notes' own share.
 */
function castNotes(play) {
    return castPieces(play).map(p => (p.group === ABOUT_GROUP
        ? { ...p, head: true, group: '' }
        : { ...p, label: p.part && !p.head ? `${p.label}: ${p.part}` : p.label }));
}

export const REGISTRY = Object.freeze([
    {
        key: 'dwe-narrator',
        label: 'Narrator and setting',
        where: 'prompt',
        depth: 0,
        section: 'setting',
        build: narratorPieces,
    },
    {
        // The note the chapter began with, from the end of the chapter before (src/handoffNote.js): plans, threads, where
        // it stopped, each person now and how they sound. With the card, where it stays the same all chapter long.
        key: 'dwe-carried',
        label: 'From the last chapter',
        where: 'prompt',
        depth: 0,
        section: 'trackers',
        build: ({ chapter }) => carriedPieces(chapter && chapter.carried),
    },
    {
        key: 'dwe-speech',
        label: 'Who is speaking',
        where: 'prompt',
        depth: 0,
        section: 'rules',
        build: (play) => speechRules(play),
    },
    {
        // The rule above again, in one line near where the reply is written: just before the chat's last message.
        key: 'dwe-speech-again',
        label: 'Who is speaking: the reminder',
        where: 'chat',
        depth: 1,
        section: 'rules',
        build: (play) => speechReminder(play),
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
        section: 'personality',
        build: (play) => castNotes(play),
    },
    {
        // What has happened to the player characters earlier in this campaign (src/memoryPrompt.js). The cast entry above
        // is about the characters the narrator voices; the players are not among them, so their past has this line of its own.
        key: 'dwe-player-past',
        label: 'The player characters\' past',
        where: 'chat',
        depth: 4,
        section: 'relationships',
        build: (play) => playersPastPieces(play),
    },
    {
        // How the narrator records a change to what the player characters carry (src/itemPrompt.js). Empty while items are off.
        key: 'dwe-item-rules',
        label: 'Items: how to record a change',
        where: 'prompt',
        depth: 0,
        section: 'rules',
        build: (play) => itemRulesText(play),
    },
    {
        // What the player characters carry now. In the chat, just before its last message: it changes often, and the text before it stays as it was.
        key: 'dwe-items',
        label: 'Items carried now',
        where: 'chat',
        depth: 1,
        section: 'trackers',
        build: (play) => itemsCarriedText(play),
    },
    {
        key: 'dwe-quest-rules',
        label: 'How a reply points out a quest',
        where: 'prompt',
        depth: 0,
        section: 'rules',
        build: ({ story }) => questRulesPrompt(story && story.quests),
    },
    {
        key: 'dwe-quests',
        label: 'The story\'s quests',
        where: 'chat',
        depth: 1,
        section: 'trackers',
        build: ({ story }) => questsPrompt(story && story.quests),
    },
    {
        // What this one reply is asked to do, so it is a rule: cut short, the skip would not happen.
        key: 'dwe-quest-cut',
        label: 'Cut to a quest',
        where: 'chat',
        depth: 0,
        section: 'rules',
        build: ({ story, chapter, players = [] }) => cutPrompt(story && story.quests, { chapterId: chapter && chapter.id, players: players.map(p => p.name) }),
    },
    // Dice (src/dice.js words both; `dice` is added to the chapter in play by src/dicePlay.js).
    {
        key: 'dwe-dice-rules',
        label: 'Dice: how the narrator calls for a roll',
        where: 'prompt',
        depth: 0,
        section: 'rules',
        build: ({ dice, players }) => (dice ? (dice.tool ? toolRulesText({ ...dice, players }) : rulesText({ ...dice, players })) : ''),    // the tool when the connection can call one, as DES asks; the tag otherwise
    },
    {
        // What this one reply must tell, so it is a rule: cut short or left out, the narrator would decide a roll the dice already made.
        key: 'dwe-dice-verdict',
        label: 'Dice: the rolls this reply must play out',
        where: 'chat',
        depth: 0,
        section: 'rules',
        build: ({ dice }) => (dice ? verdictText(dice.due, { continuing: dice.continuing }) : ''),
    },
]);

/** Every entry cleared: what is written when no chapter is in play. */
export const clearedPrompts = (registry = REGISTRY) => registry.map(e => ({ key: e.key, label: e.label, where: e.where, depth: e.depth, text: '' }));

/**
 * Every entry's whole text for the chapter in play, with nothing left out;
 * '' for each when no chapter is (so it's cleared). What is really written
 * goes through src/promptPipe.js, which keeps each section to its share.
 */
export function buildPrompts(play, registry = REGISTRY) {
    return play ? makePlan(gather(play, registry), { sizeOf: () => 0 }).prompts : clearedPrompts(registry);
}
