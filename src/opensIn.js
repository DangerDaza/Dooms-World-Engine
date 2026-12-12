/**
 * How chats open: on SillyTavern's own screen, or straight in Cast Chat
 * with SillyTavern's screen hidden. One choice for the whole app, kept
 * with the settings (`opensIn`) and made in Settings:
 *
 *   'off'       every chat opens on SillyTavern's own screen; Cast Chat is a tap away
 *   'chapters'  a chapter opens in Cast Chat; any other chat on SillyTavern's screen
 *   'all'       an ordinary SillyTavern chat opens in Cast Chat too, as it is (src/plainChat.js)
 *
 * It acts at one moment only: when SillyTavern has opened a chat that is
 * not the one it had open before, and Dooms World Engine is not up. So:
 * - ✕ leaves the person on SillyTavern's own screen, and they stay there
 *   until another chat is opened;
 * - a chat SillyTavern reads again (after a delete, or a setting of its
 *   own) doesn't bring Cast Chat back over it;
 * - nobody is taken out of the Workshop or Settings by a chat opening
 *   underneath.
 *
 * The first half is pure. makeOpensIn is told each time SillyTavern has
 * opened a chat (index.js, from src/play.js `onChange`) and asks its host
 * to show it.
 */

export const OPENS_IN = Object.freeze([
    Object.freeze({ id: 'off', name: 'On SillyTavern\'s screen', about: 'Every chat opens on SillyTavern\'s own screen. Cast Chat is one tap away: the Chapter button on a chapter, or the D button\'s menu.' }),
    Object.freeze({ id: 'chapters', name: 'Chapters in Cast Chat', about: 'A chapter opens straight in Cast Chat, with SillyTavern\'s screen hidden. Any other chat opens on SillyTavern\'s own screen.' }),
    Object.freeze({ id: 'all', name: 'Every chat in Cast Chat', about: 'Ordinary SillyTavern chats open straight in Cast Chat too. They are shown as they are and stay ordinary chats: nothing is added to what is sent to the model.' }),
]);

/** What a SillyTavern with nothing chosen does: a chapter is Dooms World Engine's own, so it opens in its own view. */
export const DEFAULT_OPENS_IN = 'chapters';

export const normalizeOpensIn = (value) => (OPENS_IN.some(c => c.id === value) ? value : DEFAULT_OPENS_IN);

/**
 * Where a chat SillyTavern has open should be shown.
 * @param {object} now
 * @param {string} now.choice     the setting
 * @param {boolean} now.fresh     SillyTavern has just opened it, and it is not the chat it had open before
 * @param {boolean} now.appOpen   Dooms World Engine is up
 * @param {boolean} now.chapter   the chat is a chapter in play
 * @param {boolean} now.ordinary  the chat is an ordinary one, that Cast Chat can show as it is
 * @returns {'chapter' | 'chat' | ''}  '' leaves it on SillyTavern's own screen
 */
export function showIn({ choice, fresh, appOpen, chapter, ordinary }) {
    if (!fresh || appOpen) return '';
    const chosen = normalizeOpensIn(choice);
    if (chosen === 'off') return '';
    if (chapter) return 'chapter';
    return chosen === 'all' && ordinary ? 'chat' : '';
}

/**
 * @param {object} deps
 * @param {{ get(): string|undefined, set(value: string): void }} deps.prefs  the setting, kept with the rest of the settings
 * @param {object} deps.host
 * @param {() => boolean} deps.host.isOpen   whether Dooms World Engine is up
 * @param {(what: 'chapter' | 'chat') => any} deps.host.show
 *   brings it up on the chat SillyTavern has open: the chapter in play, or an ordinary chat as it is. It must
 *   only show that chat, never open one: SillyTavern may already be opening the next.
 */
export function makeOpensIn({ prefs, host, log = console }) {
    let last = null;    // the chat SillyTavern had open when last told; null before the first

    const failed = (err) => log.error('[Dooms World Engine] the chat could not be opened in Cast Chat', err);
    /** Runs a step of the host's; whatever goes wrong in it is logged, never thrown at SillyTavern, which is in the middle of opening a chat. */
    const run = (step) => { try { Promise.resolve(step()).catch(failed); } catch (err) { failed(err); } };

    return {
        /** For the Settings screen. */
        view: () => ({ chosen: normalizeOpensIn(prefs.get()), choices: OPENS_IN }),

        /** Takes a choice by id. Answers false for one that isn't on the list. It is used from the next chat opened. */
        choose(id) {
            if (!OPENS_IN.some(c => c.id === id)) return false;
            prefs.set(id);
            return true;
        },

        /**
         * SillyTavern has opened a chat, or closed the one it had.
         * @param {object} chat
         * @param {string} chat.key           what names the open chat ('' with none open)
         * @param {object|null} chat.chapter  the chapter in play there, or null
         * @param {boolean} chat.ordinary     whether it is an ordinary chat Cast Chat can show
         * @returns {'chapter' | 'chat' | ''} what it asked to be shown
         */
        opened({ key = '', chapter = null, ordinary = false }) {
            const fresh = !!key && key !== last;
            last = key;
            let where = '';
            try { where = showIn({ choice: prefs.get(), fresh, appOpen: host.isOpen(), chapter: !!chapter, ordinary }); } catch (err) { log.error('[Dooms World Engine] how chats open could not be read', err); }
            if (where) run(() => host.show(where));
            return where;
        },
    };
}
