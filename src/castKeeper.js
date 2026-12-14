/**
 * Cast View's list for the chapter in play, and what the person does to
 * it: bring someone in, hide someone, show them again, add someone the
 * narrator made up to the character library. Holds no page; src/castView.js
 * draws what this answers.
 *
 * Other parts of the app ask here who is in the scene:
 *
 *     keeper.list()        { here, earlier, hidden, scene } as of now, or null when no chapter is in play (src/castHere.js)
 *     keeper.part(play)    { cast, castFrom, castFields } for the chapter in play as its prompts are built (src/prompts.js)
 *     keeper.fields()      what the scene tracker asks for: { scene, person } (src/sceneTracker.js)
 *     keeper.scene(play, messages)   the library characters the narrator is voicing, for `scene` on the chapter in
 *                          play (src/play.js `sceneFrom`): the one answer to who is here for whatever is told about them
 *
 * What the person asked for is kept on the chapter (`chapter.cast`) in
 * its world's file, through `store.update`, so it survives a reload and
 * is the same on every device.
 */

import { setChapter, locateChapter } from './model.js';
import { addCharacter, updateCharacter } from './library.js';
import { makeCast, spareColor } from './cast.js';
import { makeHereReader, broughtIn, hidden, shownAgain, emptyKept, normalizeHereFrom, isStrangerKey, voicedHere, arrivingNames, HERE_FROM } from './castHere.js';
import { sceneOf, makeSceneScanner } from './scene.js';
import { normalizeFields, savedFields } from './sceneTracker.js';

/** The kinds of reply that write the newest reply again: it doesn't count while its prompt is built. */
const REDO = ['regenerate', 'swipe'];

/**
 * @param {object} deps
 * @param {object} deps.store       worlds (src/store.js)
 * @param {object} deps.characters  the character library (makeLibraryStore)
 * @param {object} deps.st          src/sillytavern.js
 * @param {object} deps.play        src/play.js
 * @param {{ get(): object | undefined, set(v: object): void }} [deps.prefs]  the `castView` part of the settings:
 *        { from, scene, person }: how Cast View knows who is here, and the facts the tracker asks for
 */
export function makeCastKeeper({ store, characters, st, play, prefs = { get: () => ({}), set() {} }, now = () => Date.now(), log = console }) {
    const reader = makeHereReader();
    const namesIn = makeSceneScanner();
    const lists = new WeakMap();    // the chapter in play as its prompts are built → its list, so `scene` and `part` read the chat once
    const asked = new Map();     // chapter id → what the person asked for, as last changed here
    const listeners = [];
    let redo = false;
    let announced = false;       // the prompts as last built tell the narrator of someone arriving
    let castFor = null;          // { library, players, key, cast }: remade only when one of those differs

    const from = () => normalizeHereFrom((prefs.get() || {}).from);
    let fieldsFor = null;        // { scene, person, fields }: worked out again only when the saved lists differ
    const fields = () => {
        const saved = prefs.get() || {};
        if (!fieldsFor || fieldsFor.scene !== saved.scene || fieldsFor.person !== saved.person) fieldsFor = { scene: saved.scene, person: saved.person, fields: normalizeFields(saved) };
        return fieldsFor.fields;
    };
    const keptOf = (chapter) => asked.get(chapter.id) || chapter.cast || emptyKept();
    const tell = () => { for (const fn of listeners) { try { fn(); } catch (err) { log.error('[Dooms World Engine] Cast View', err); } } };

    function castOf(record, present) {
        const key = present.map(c => c.id).join(' ');
        if (!castFor || castFor.library !== record.library || castFor.players !== record.players || castFor.key !== key) {
            castFor = { library: record.library, players: record.players, key, cast: makeCast(record.library, record.players, present) };
        }
        return castFor.cast;
    }

    /**
     * The list for a chapter in play. `record` is shaped like play.current().
     * For the page it is the chat as it stands, a reply being written
     * included; for a prompt (`messages` given, or `again`) it is the chat
     * the reply will be written from.
     */
    function listOf(record, { again = false, messages = null } = {}) {
        const present = record.present && record.present.length ? record.present : play.present();
        const prompting = again || !!messages;
        return reader({
            library: record.library,
            cast: castOf(record, present || []),
            players: record.players,
            messages: messages || st.chat.messages(),
            kept: keptOf(record.chapter),
            busy: prompting ? false : st.chat.busy(),
            redo: messages ? false : again,
        });
    }

    /** Builds the prompts again after the list changed by hand. */
    async function prompt() {
        try {
            if (typeof play.refresh === 'function') await play.refresh(); else await play.beforeGeneration();
        } catch (err) { log.warn('[Dooms World Engine] prompts not rebuilt after a Cast View change', err); }
    }

    /** Changes what the person asked for in the open chapter, shows it at once, and saves it. Answers whether it was saved. */
    async function ask(change) {
        const current = play.current();
        if (!current) return false;
        const { id: worldId } = current.world;
        const { id: chapterId } = current.chapter;
        const before = keptOf(current.chapter);
        const next = change(before);
        asked.set(chapterId, next);
        tell();
        try {
            await store.update(worldId, (world) => (locateChapter(world, chapterId) ? setChapter(world, chapterId, { cast: next }, now()) : world));
        } catch (err) {
            log.error('[Dooms World Engine] Cast View change not saved', err);
            if (asked.get(chapterId) === next) asked.set(chapterId, before);
            tell();
            return false;
        }
        await prompt();
        tell();
        return true;
    }

    play.onChange((current) => {
        for (const id of [...asked.keys()]) if (!current || current.chapter.id !== id) asked.delete(id);    // what was asked in another chapter is in its world's file
        tell();
    });

    return {
        /** Who is in the scene now: { here, earlier, hidden }, or null when no chapter is in play. */
        list() {
            const current = play.current();
            return current ? listOf(current) : null;
        },

        /**
         * The same as of a point in the chat: `messages` is the chat up to and including a reply, and the list is
         * who was here, and where, once that reply was written. For a picture of that moment (src/scenePicsRun.js).
         */
        listAt(messages) {
            const current = play.current();
            return current ? listOf(current, { messages }) : null;
        },

        /**
         * A finished chapter's cast, read from its messages: its players,
         * then everyone it had, with nobody "earlier".
         * @param {object} record     as src/play.js `read` gives it (`current`)
         * @param {object[]} messages
         */
        listRead(record, messages) {
            const list = makeHereReader()({ library: record.library, cast: makeCast(record.library, record.players, record.present || []), players: record.players, messages, kept: record.chapter.cast || emptyKept() });
            const players = list.here.filter(e => e.player);
            const rest = [...list.here.filter(e => !e.player), ...list.earlier].sort((a, b) => a.firstAt - b.firstAt || a.nth - b.nth);
            return { here: [...players, ...rest], earlier: [], hidden: [], scene: list.scene };
        },

        /**
         * The library characters the narrator is voicing now, for `scene`
         * on the chapter in play: everyone Cast View has as here whom the
         * Workshop knows, whoever was last heard of first, and before them
         * anyone the player's newest message names (the narrator has not
         * answered it yet, so no reply could have said so). Never a player.
         * @param {object} record     the chapter in play, as its prompts are built
         * @param {object[]} messages the chat the reply will be written from
         */
        scene(record, messages) {
            if (!record || !record.chapter) return [];
            const list = listOf(record, { messages });
            lists.set(record, list);
            const out = [];
            const last = messages[messages.length - 1];
            if (last && last.is_user) out.push(...sceneOf(record.library, { players: record.players, messages, last: 1, scan: namesIn(record.library) }));
            for (const c of voicedHere(list)) if (!out.includes(c)) out.push(c);
            return out;
        },

        /** For the chapter in play as its prompts are built: who is in the scene, whether the narrator keeps the tracker, and what it asks for. */
        part(record) {
            if (!record || !record.chapter || record.chapter.status !== 'open') return {};
            const cast = lists.get(record) || listOf(record, { again: redo });
            announced = arrivingNames(cast).length > 0;
            return { cast, castFrom: from(), castFields: fields() };
        },

        /** A reply is about to be asked for; `type` is SillyTavern's word for which kind. Call before the prompts are built. */
        starting(type) { redo = REDO.includes(type); },
        /**
         * The reply is finished or was stopped. When it was told of someone
         * arriving, the prompts are built again now, so that note is gone
         * as soon as it is answered and not only when the next reply starts.
         */
        async ended() {
            redo = false;
            if (!announced) return;
            announced = false;
            await prompt();
            tell();
        },

        from,
        choices: HERE_FROM,
        fields,
        /**
         * Changes what the tracker asks for, from the next reply on.
         * @param {'scene' | 'person'} kind
         * @param {object[]} list  the fields now asked for (src/sceneTracker.js)
         */
        async setFields(kind, list) {
            if (kind !== 'scene' && kind !== 'person') return;
            prefs.set({ ...(prefs.get() || {}), [kind]: savedFields(list) });
            tell();
            await prompt();
            tell();
        },
        /** Switches how Cast View knows who is here, from the next reply on. */
        async setFrom(value) {
            prefs.set({ ...(prefs.get() || {}), from: normalizeHereFrom(value) });
            tell();
            await prompt();
            tell();
        },

        /** Brings a Workshop character into the scene: here at once, and the narrator is told with the next reply. */
        bring: (id) => ask(kept => broughtIn(kept, id, st.chat.messages().length)),
        /** Takes someone off Cast View in this chapter, by key, until they are shown again. */
        hide: (key) => ask(kept => hidden(kept, key)),
        show: (key) => ask(kept => shownAgain(kept, key)),

        /**
         * Adds someone the library doesn't know, by the name the story
         * gave them, as an NPC in the colour their lines already have.
         * Answers the character, or null when it could not be saved.
         */
        async adopt(key) {
            const current = play.current();
            const entry = current && isStrangerKey(key) ? [...listOf(current).here, ...listOf(current).earlier, ...listOf(current).hidden].find(e => e.key === key) : null;
            if (!entry) return null;
            try {
                const library = await characters.load();
                const made = addCharacter(library, { name: entry.name, kind: 'npc' }, now());
                await characters.save(updateCharacter(made.library, made.character.id, { color: spareColor(entry.name) }, now()));
                await play.sync();    // the chapter in play takes up the library as it is now
                tell();
                return made.character;
            } catch (err) {
                log.error('[Dooms World Engine] adding a character from Cast View failed', err);
                return null;
            }
        },

        /** Calls fn() whenever the list may have changed by something other than the chat itself. */
        onChange(fn) { listeners.push(fn); },
    };
}
