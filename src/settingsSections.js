/**
 * The sections of Settings. Pure.
 *
 * Settings is a list of eight sections, each with a page of its own
 * (Dazia, 14 Dec 2026: "We need to redo the settings menu and make it
 * actually useful and have sections"). This is the list, which section a
 * route means, and the line each one says about how it stands now, for the
 * list: a few words, so the whole of Settings can be read at a glance.
 *
 * What a section holds is src/settingsScreens.js. A new setting joins the
 * section it belongs to there; a ninth section is a line here, and is not
 * to be added lightly: the list is meant to fit a phone's screen.
 *
 * route: { level: 'settings' } is the list, and
 *        { level: 'settings', section: <id> } a section's page.
 */

import { sourceShort } from './imageGen.js';

export const SETTINGS_LEVEL = 'settings';

/** The sections, in the order they are listed: what is seen first, then play, then the services, then housekeeping. */
export const SETTINGS_SECTIONS = Object.freeze([
    { id: 'look', name: 'Look', about: 'The colour Dooms World Engine wears.' },
    { id: 'cast-chat', name: 'Doom Scroll', about: 'How a chat is set out, how the narrator marks who is speaking, and the way to SillyTavern\'s own chat screen.' },
    { id: 'play', name: 'Playing a chapter', about: 'The parts that play along inside a chapter: the scene tracker, items and dice.' },
    { id: 'narrator', name: 'What the narrator is told', about: 'What goes out with each reply about your characters, your Author’s Note presets, what is remembered from the story, and how much room it may all take.' },
    { id: 'images', name: 'Image generation', about: 'Where the pictures Dooms World Engine makes come from, and how they are made.' },
    { id: 'voice', name: 'Reading aloud', about: 'Doom Scroll reading the story to you, and the voice services it reads with.' },
    { id: 'phone', name: 'Phone and controls', about: 'Replies that carry on when the phone locks, the D button, and touch gestures.' },
    { id: 'data', name: 'Your data', about: 'Updating Dooms World Engine, kept copies of your worlds and characters, the notification log, bringing things in from DES, a world as one file, and old files.' },
].map(Object.freeze));

/** The section shown beside the list on a wide screen when none was asked for. */
export const FIRST_SECTION = SETTINGS_SECTIONS[0].id;

export const sectionById = (id) => SETTINGS_SECTIONS.find(s => s.id === id) || null;

/** The section a route asks for: its id, or '' for the list itself (and for a section that is not one). */
export function sectionOf(route) {
    if (!route || route.level !== SETTINGS_LEVEL) return '';
    return sectionById(route.section) ? route.section : '';
}

export const sectionRoute = (id) => (id ? { level: SETTINGS_LEVEL, section: id } : { level: SETTINGS_LEVEL });

const onOff = (name, on) => `${name} ${on ? 'on' : 'off'}`;
const capital = (text) => (text ? text[0].toUpperCase() + text.slice(1) : '');

const MARKED = { names: 'by name', colours: 'by colour', both: 'by name and colour' };
const VOICE_SERVICES = [['elevenlabs', 'ElevenLabs'], ['google', 'Google'], ['openrouter', 'OpenRouter']];

function phoneLine(replies) {
    if (!replies) return '';
    const { on, state } = replies.keep || {};
    if (!on) return 'Replies stop when the phone locks';
    if (state === 'ready') return 'Replies carry on when the phone locks';
    if (state === 'missing') return 'The phone-lock fix is not set up yet';
    if (state === 'old') return 'The phone-lock fix needs its setup run again';
    return 'The phone-lock fix could not be reached';
}

function voiceLine(voice) {
    if (!voice.on) return 'Off';
    const names = VOICE_SERVICES.filter(([id]) => voice.ready && voice.ready[id]).map(([, name]) => name);
    if (names.length) return `On, with ${names.join(' and ')}`;
    return voice.checked && voice.reachable ? 'On, but no voice service is connected' : 'On';
}

/**
 * How a section stands now, in a few words; '' when there is nothing to say (outside SillyTavern, say).
 * @param {string} id  a section's id
 * @param {object|null} view  src/settings.js `view()`
 * @param {object|null} [memory]  src/memoryActions.js `state()`, for whether memory is on
 */
export function statusOf(id, view, memory = null) {
    const v = view || {};
    switch (id) {
        case 'look': {
            const chosen = v.accent && (v.accent.choices || []).find(c => c.id === v.accent.chosen);
            return chosen ? `${chosen.name} accent` : '';
        }
        case 'cast-chat': {
            const marked = v.marking && MARKED[v.marking.chosen];
            const look = v.look ? (v.look.chosen === 'cards' ? 'cards' : 'rows') : '';
            if (marked) return `Speakers marked ${marked}${look ? `, in ${look}` : ''}`;
            return look ? `In ${look}` : '';
        }
        case 'play': return capital([
            v.tracker ? onOff('scene tracker', v.tracker.on) : '',
            v.items ? onOff('items', v.items.on) : '',
            v.dice && v.dice.rules ? onOff('dice', v.dice.rules.on) : '',
        ].filter(Boolean).join(', '));
        case 'narrator': return capital([
            v.personality ? onOff('personalities', v.personality.on) : '',
            memory && memory.view ? onOff('memory', memory.view.on) : '',
            v.limits ? onOff('space limits', v.limits.on) : '',
        ].filter(Boolean).join(', '));
        case 'images': return v.images ? sourceShort(v.images.prefs, v.images.facts) : '';
        case 'voice': return v.voice ? voiceLine(v.voice) : '';
        case 'phone': return phoneLine(v.replies) || (v.dButton ? capital(onOff('the D button', v.dButton.on)) : '');
        case 'data': return `${v.update ? (v.update.current ? `On ${v.update.current}, ` : 'Update, ') : ''}${v.kept ? 'kept copies, ' : ''}Copy from DES, a world as a file${v.oldBooks && v.oldBooks.backup && (v.oldBooks.removed === null || v.oldBooks.removed === undefined) ? ', old lorebook copies' : ''}`;
        default: return '';
    }
}

/** The list as the screen draws it: [{ id, name, about, status, route }]. */
export function sectionList(view, memory = null) {
    return SETTINGS_SECTIONS.map(s => ({ ...s, status: statusOf(s.id, view, memory), route: sectionRoute(s.id) }));
}
