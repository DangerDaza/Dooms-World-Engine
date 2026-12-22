/**
 * Playing chapters: starting one, entering one, and keeping SillyTavern
 * set up for the chapter that's open (its prompts and the player's name).
 */

import { addChapter, setChapter, findCampaign, findStory, locateChapter, playedChapter } from './model.js';
import { addOpening, fillNames, settleOpening } from './openings.js';
import { findCharacter } from './library.js';
import { chatFileName, chapterRef } from './chapters.js';
import { normalizeMarking, marksColours, DEFAULT_MARKING } from './speech.js';
import { makePresence, makeCast } from './cast.js';
import { makeStrangerColours } from './speakerColours.js';
import { libraryIn } from './versions.js';
import { sceneOf, makeSceneScanner } from './scene.js';
import { normalizeSending } from './personality.js';

/** "Jack", "Jack and Eli", "Jack, Eli and Roxy". */
export function joinNames(names) {
    const list = names.filter(Boolean);
    if (list.length <= 1) return list[0] || '';
    return `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`;
}

/** A chapter's "last played" is written at most this often, so a world's file isn't saved for every message. */
export const PLAYED_EVERY = 2 * 60 * 1000;

/**
 * @param {object} deps
 * @param {object} deps.store       worlds
 * @param {object} deps.characters  the character library
 * @param {object} deps.st          src/sillytavern.js
 * @param {{ get(): string, set(name: string): void }} deps.nameBefore  the user's own name, kept while a chapter has it
 * @param {{ show(ref): void, hide(): void }} [deps.backButton]
 * @param {{ get(): string, set(v: string): void }} [deps.marking]  how replies mark who is speaking: 'names', 'colours' or 'both' (src/speech.js)
 * @param {{ get(): object }} [deps.personality]  whether personalities are sent, and how many quotes (src/personality.js)
 */
export function makePlay({ store, characters, st, nameBefore, backButton = { show() {}, hide() {} }, marking = { get: () => DEFAULT_MARKING, set() {} }, personality = { get: () => null }, authorNote = { forNew: () => '' }, now = () => Date.now(), log = console }) {
    /**
     * The chapter in play, for the open chat, or null:
     * { world, campaign, story, chapter, players, library, marking, present, strangers, scene, turn, personality }.
     * `library` and `players` are the characters as the chapter's campaign
     * has them: its own version of each where it has one, Base otherwise.
     * `present` (the library characters the chapter's text has named) is only
     * worked out when the narrator colours speakers' lines (by colour, or by
     * name and colour both), which is all it is for. `strangers` is the
     * colours the narrator has given speakers the Workshop doesn't know
     * (src/speakerColours.js), read from the chat when lines carry a name and
     * a colour both, so the narrator can be told them again.
     * `scene` is who is in the scene now (src/scene.js): what is told about a
     * character while they are around goes by it. `turn` counts the player's
     * messages so far.
     */
    let current = null;
    const listeners = [];
    const parts = [];    // what other parts of the app add to the chapter in play (addPart)
    const presence = makePresence();
    const strangerColours = makeStrangerColours();
    const sceneScanner = makeSceneScanner();
    /** Who is in the scene. The chat's names until something that keeps a list of its own takes this over (`sceneFrom`: Cast View does). */
    let sceneFor = (play, messages) => sceneOf(play.library, { players: play.players, messages, scan: sceneScanner(play.library) });
    const sameRef = (a, b) => !!a && !!b && a.worldId === b.worldId && a.chapterId === b.chapterId;

    /** A chapter with what drawing and prompting it needs, or null when it isn't in that world any more. */
    async function recordOf(world, chapterId) {
        const where = world && locateChapter(world, chapterId);
        if (!where) return null;
        const library = libraryIn(await characters.load(), where.campaign.id);    // everyone as this chapter's campaign has them (src/versions.js)
        const players = where.chapter.players.map(id => findCharacter(library, id)).filter(Boolean);
        return { world, ...where, players, library, marking: normalizeMarking(marking.get()), present: [], strangers: [], scene: [], turn: 0, personality: normalizeSending(personality.get()) };
    }

    /**
     * The chapter in play for a chat, or null. A finished chapter is never
     * in play: it is only read (see `read`), so a chat of one that
     * SillyTavern has open gets no prompts, no player name and no way back.
     */
    async function playOf(ref, type = '') {
        const play = await recordOf(await store.load(ref.worldId), ref.chapterId);
        if (!play || play.chapter.status !== 'open') return null;
        play.present = presentIn(play);
        const messages = storyFor(type);
        play.strangers = strangersIn(play, messages);
        play.scene = sceneFor(play, messages);
        play.turn = messages.reduce((n, m) => n + (m && m.is_user ? 1 : 0), 0);
        for (const part of parts) {    // after `scene`, so a part can fetch what it holds on who is here
            try { Object.assign(play, await part(play, ref, { type, messages })); } catch (err) { log.warn('[Dooms World Engine] a part of the chapter in play could not be read', err); }    // the chapter still plays without it
        }
        return play;
    }

    /** The messages a reply will be written from. One asked for again, or swiped, is written without the reply it takes the place of. */
    function storyFor(type) {
        const all = st.chat ? st.chat.messages() : [];
        const last = all[all.length - 1];
        return (type === 'regenerate' || type === 'swipe') && last && !last.is_user ? all.slice(0, -1) : all;
    }

    /** Notes that the chapter in play was played just now. Not waited for: nothing else depends on it. */
    function notePlayed() {
        if (!current || typeof store.update !== 'function') return;
        const { id: worldId } = current.world;
        const { id: chapterId, playedAt } = current.chapter;
        if (now() - playedAt < PLAYED_EVERY) return;
        store.update(worldId, (world) => {
            const where = locateChapter(world, chapterId);
            return where && now() - where.chapter.playedAt >= PLAYED_EVERY ? playedChapter(world, chapterId, now()) : world;
        }).catch(err => log.warn('[Dooms World Engine] last played not saved', err));
    }

    /**
     * A story begun with every intro as swipes keeps the one showing on its first chapter's first message once that
     * chapter is played on (src/openings.js `settleOpening`). Looked at whenever a reply starts; only saved when it
     * changes something, and not waited for.
     */
    function settleIntro() {
        if (!current || typeof store.update !== 'function' || !st.chat) return;
        const first = st.chat.messages()[0] || null;
        const ids = { campaignId: current.campaign.id, storyId: current.story.id, chapterId: current.chapter.id };
        const userName = joinNames(current.players.map(p => p.name));
        if (settleOpening(current.world, ids, first, userName, now()) === current.world) return;
        const seen = { mes: first.mes, swipes: first.swipes, is_user: first.is_user };    // as it was when the reply began
        store.update(current.world.id, world => settleOpening(world, ids, seen, userName, now()))
            .catch(err => log.warn('[Dooms World Engine] the intro this story began with was not saved', err));
    }

    /** The library characters a chapter's descriptions and chat have named. Only worked out when the narrator colours speakers' lines. */
    function presentIn(play) {
        if (!play || !marksColours(play.marking)) return [];
        return presence(play.library, [play.world.about, play.campaign.about, play.story.about], st.chat ? st.chat.messages() : []);
    }

    /** The colours the narrator has given speakers the Workshop doesn't know, in the messages a reply will be written from. Only with names and colours both: a colour alone has no name to list it under. */
    function strangersIn(play, messages) {
        if (!play || play.marking !== 'both') return [];
        return strangerColours(messages, makeCast(play.library, play.players, play.present).find);
    }

    async function usePlayerName(players) {
        const name = joinNames(players.map(p => p.name));
        if (!name) return;
        if (!nameBefore.get()) nameBefore.set(st.userName() || '');
        await st.setUserName(name);
    }

    async function restoreName() {
        const before = nameBefore.get();
        if (!before) return;
        nameBefore.set('');
        await st.setUserName(before);
    }

    /** Called whenever SillyTavern opens a chat. */
    async function sync() {
        const ref = st.currentRef();
        try {
            current = ref ? await playOf(ref) : null;
        } catch (err) {
            log.error('[Dooms World Engine] reading the chapter failed', err);
            current = null;
        }
        await st.applyPrompts(current);
        if (current) { await usePlayerName(current.players); backButton.show(ref); } else { await restoreName(); backButton.hide(); }
        for (const fn of listeners) { try { fn(current, ref); } catch (err) { log.error('[Dooms World Engine] after a chat change', err); } }
    }

    return {
        sync,
        current: () => current,
        /** Who the chapter's text has named, as of now (cheap to ask again: only new or changed messages are read). */
        present: () => presentIn(current),
        /** Who is in the scene, as of the last time the prompts were written (src/scene.js). */
        scene: () => (current ? current.scene : []),
        /** The chapter the open chat belongs to (ids only), or null. */
        currentRef: () => st.currentRef(),
        /** Calls fn(current, ref) each time SillyTavern has opened a chat and it has been read. */
        onChange(fn) { listeners.push(fn); },

        /**
         * Lets another part of the app add what it knows to the chapter in
         * play, so its prompts (src/prompts.js) can be built from it.
         * `fn(play, ref, about)` answers the fields to add, such as
         * { items }, and may be async. It runs each time the chapter in
         * play is read: when its chat opens, before every reply, and on
         * `refresh`. By then `scene` and `turn` are known, and the prompts
         * are not written until every part has answered, so this is the
         * place to fetch what a prompt needs about who is here. `about` is
         * { type, messages }: SillyTavern's word for the kind of reply
         * being started ('' when none is), and the messages that reply
         * will be written from, which leave out a reply that is being
         * asked for again. A part that fails is left out and the chapter
         * plays on.
         */
        addPart(fn) { parts.push(fn); },

        /**
         * Hands "who is in the scene" to the one part of the app that keeps
         * that list (Cast View). `fn(play, messages)` answers library
         * character records, the most recently active first, without the
         * chapter's players; `messages` is the chat a reply will be written
         * from. There is one answer, so there is one such function.
         */
        sceneFrom(fn) { if (typeof fn === 'function') sceneFor = fn; },

        /**
         * Reads the chapter in play again and writes its prompts again:
         * for a part whose own data changed (an item picked up, a quest
         * done) between two replies. Answers the chapter in play.
         */
        async refresh() {
            const ref = st.currentRef();
            if (!ref) return current;
            let next = null;
            try { next = await playOf(ref); } catch (err) { log.warn('[Dooms World Engine] chapter not re-read', err); return current; }
            if (!sameRef(st.currentRef(), ref)) return current;    // SillyTavern opened another chat meanwhile; sync() has that one
            current = next;
            await st.applyPrompts(current);
            return current;
        },

        /** Switches how replies mark who is speaking, from the next reply on. */
        async setMarking(value) {
            marking.set(normalizeMarking(value));
            const ref = st.currentRef();
            if (!ref) return;
            try { current = await playOf(ref); } catch (err) { log.warn('[Dooms World Engine] chapter not re-read', err); }
            await st.applyPrompts(current);
        },

        /**
         * Re-reads the chapter before each reply, so edits to descriptions
         * apply at once and the scene is the one the reply is written in.
         * Called when SillyTavern starts on a reply (`type` is its word for
         * the kind: 'regenerate', 'swipe', …) and again once the player's
         * new message is in the chat, which it is not yet at the start.
         * SillyTavern waits for this, so the prompts are measured and
         * written before it builds the reply's prompt.
         */
        async beforeGeneration(type = '') {
            const ref = st.currentRef();
            if (!ref) { await st.applyPrompts(null); return; }
            try { current = await playOf(ref, typeof type === 'string' ? type : ''); } catch (err) { log.warn('[Dooms World Engine] chapter not re-read', err); }
            notePlayed();
            settleIntro();
            await st.applyPrompts(current);
        },

        /**
         * Starts a chapter: records it and writes its chat with the opening
         * as the narrator's first message, `{{user}}` in it filled in with
         * who plays, and any `more` openings as swipes of that message. With `keepOpening`, the opening as it was written is
         * added to the campaign's intros (src/openings.js). With `carried`, the chapter keeps that handoff note
         * (src/handoffNote.js) to tell the narrator. `world` is saved
         * as it was handed over with the chapter in it, so a story that was
         * made for this chapter and not saved yet is saved in the same step.
         * Returns the saved world and the chapter.
         */
        async start(world, campaignId, storyId, { title, playerIds, opening, more = [], keepOpening = false, openingTitle = '', carried = null }) {
            const story = findStory(findCampaign(world, campaignId), storyId);
            if (!story) throw new Error('That story is no longer there');
            const library = await characters.load();
            const players = playerIds.map(id => findCharacter(library, id)).filter(Boolean);
            if (!players.length) throw new Error('Pick at least one player character');
            const made = addChapter(world, campaignId, storyId, { title, players: players.map(p => p.id) }, now());
            const fileName = chatFileName(title || `Chapter ${story.chapters.length + 1}`, made.chapter.id);
            let next = setChapter(made.world, made.chapter.id, { chat: fileName, ...(carried ? { carried } : {}) }, now());    // `carried`: the note it begins with, from the chapter before (src/handoffNote.js)
            if (keepOpening && String(opening || '').trim()) next = addOpening(next, campaignId, { title: openingTitle || title, text: opening }, now()).world;
            const userName = joinNames(players.map(p => p.name));
            // The Author's Note presets marked "always" (src/authorNotes.js) start in the new chat's own note.
            const note = String(authorNote.forNew() || '');
            await st.createChat({ fileName, userName, opening: fillNames(opening, userName), more: more.map(text => fillNames(text, userName)), ref: chapterRef(world.id, campaignId, storyId, made.chapter.id), metadata: note ? { note_prompt: note } : null });
            const saved = await store.save(next);
            return { world: saved, chapter: locateChapter(saved, made.chapter.id).chapter };
        },

        /**
         * Makes a copy of an ordinary chat into a new chapter at the end of
         * a story, the way `start` makes one with an opening: the chapter is
         * the campaign's open one from now on. `messages` must already be
         * a copy (src/adoptChat.js copyMessages); the chat they came from is
         * not touched. Returns the saved world and the chapter.
         */
        async adopt(world, campaignId, storyId, { title, playerIds, messages }) {
            const story = findStory(findCampaign(world, campaignId), storyId);
            if (!story) throw new Error('That story is no longer there');
            const library = await characters.load();
            const players = playerIds.map(id => findCharacter(library, id)).filter(Boolean);
            if (!players.length) throw new Error('Pick at least one player character');
            if (!Array.isArray(messages) || !messages.length) throw new Error('That chat has no messages');
            const made = addChapter(world, campaignId, storyId, { title, players: players.map(p => p.id) }, now());
            const fileName = chatFileName(title || `Chapter ${story.chapters.length + 1}`, made.chapter.id);
            const next = setChapter(made.world, made.chapter.id, { chat: fileName }, now());
            await st.createChat({ fileName, userName: joinNames(players.map(p => p.name)), messages, ref: chapterRef(world.id, campaignId, storyId, made.chapter.id) });
            const saved = await store.save(next);
            return { world: saved, chapter: locateChapter(saved, made.chapter.id).chapter };
        },

        /** Opens a chapter's chat; sync() then sets the prompts and the name. A chapter whose chat is the one open is entered as it stands. */
        async enter(world, chapterId) {
            const where = locateChapter(world, chapterId);
            if (!where || !where.chapter.chat) throw new Error('That chapter has no chat');
            if (where.chapter.status !== 'open') throw new Error('That chapter is finished; it can only be read');
            const here = () => !!current && current.chapter.id === chapterId && sameRef(st.currentRef(), { worldId: world.id, chapterId });
            if (here()) { notePlayed(); return; }
            await st.openChat(where.chapter.chat);
            if (!here()) await sync();    // SillyTavern waits for sync() itself when it opens a chat; this is for when it didn't
            if (!here()) throw new Error('SillyTavern opened a different chat');
            notePlayed();
        },

        /**
         * A finished chapter, to read: { current, messages }. `current` is
         * shaped like the chapter in play and `messages` come from the
         * chat's file. The chat is not opened in SillyTavern, so nothing
         * there (its own screen, its shortcuts, another extension) can add
         * to a finished chapter.
         */
        async read(world, chapterId) {
            const record = await recordOf(world, chapterId);
            if (!record || !record.chapter.chat) throw new Error('That chapter has no chat');
            const messages = await st.readChat(record.chapter.chat);
            record.present = makePresence()(record.library, [record.world.about, record.campaign.about, record.story.about], messages);    // so lines marked by colour alone still find their speaker
            return { current: record, messages };
        },

        /** Whether SillyTavern is writing a reply in this chapter's chat right now. A chapter can't be finished under it. */
        replying(chapterId) {
            const ref = st.currentRef();
            return !!ref && ref.chapterId === chapterId && !!st.chat && st.chat.busy();
        },

        /**
         * After a chapter was finished: when its chat is the one SillyTavern
         * has open, closes it there, and stops treating it as in play.
         */
        async close(chapterId) {
            const ref = st.currentRef();
            if (!ref || ref.chapterId !== chapterId) return;
            try { await st.closeChat(); } catch (err) { log.warn('[Dooms World Engine] the finished chapter\'s chat was not closed', err); }
            await sync();
        },
    };
}
