/**
 * Ending a chapter so the next one carries on: the half that does it.
 *
 *   prepare   reads what memory has not read yet, to the last message, then asks the model for the handoff note
 *   end       saves the note and the one-line summary on the chapter and finishes it
 *   startNext ends the chapter, then starts the next one in the same story with the note carried into it and the
 *             opening written from it, and opens it
 *   writeBridge, bridgeFromStory   the next chapter's first message, from the note and the last messages
 *   setCarried  the note a chapter began with, changed (a plan crossed off once it has happened)
 *
 * Everything SillyTavern is asked comes through `st`, worlds through the store and the model through `ask`
 * (SillyTavern's own way of asking outside a chat, so the server plugin keeps it going and nothing is added to
 * the chat), so this runs under Node with stand-ins. The pure half is src/handoff.js.
 */

import { locateChapter, findCampaign, findStory, setChapter, finishChapter, chapterName, displayName } from './model.js';
import { libraryIn } from './versions.js';
import { findCharacter } from './library.js';
import { makeCast, makeNameScanner } from './cast.js';
import { normalizeHandoff, carriedFrom } from './handoffNote.js';
import { noteRequest, readNote, chapterLines, pagesOf, leftOffOf, sceneBlockOf, tailOf, bridgeRequest, readBridge } from './handoff.js';

/** Why a note could not be written, in words for the person. */
export const WHY = Object.freeze({
    busy: 'a reply is still being written. Wait for it, or stop it, then try again',
    gone: 'this chapter is no longer the one open in SillyTavern',
    failed: 'the model could not be reached. Check that SillyTavern is connected to one',
    silent: 'the model gave no answer',
    unreadable: 'the model\'s answer could not be read',
    moved: 'another chat was opened before the answer came',
});

class HandoffError extends Error {
    constructor(reason) { super(`handoff: ${reason}`); this.reason = reason; }
}

const same = (a, b) => !!a && !!b && a.worldId === b.worldId && a.chapterId === b.chapterId;

/**
 * @param {object} deps
 * @param {object} deps.store        worlds (src/store.js)
 * @param {object} deps.characters   the character library
 * @param {object} deps.st           src/sillytavern.js: currentRef(), chat.messages(), chat.busy(), readChat(file)
 * @param {object} deps.play         src/play.js
 * @param {object} [deps.memory]     src/memoryRun.js: catchUp()
 * @param {object} [deps.keeper]     Cast View's list (src/castKeeper.js): list(), fields(), from()
 * @param {(request: object) => Promise<string>} deps.ask  the model, outside the chat
 * @param {() => string} [deps.marking]  how replies mark who is speaking
 */
export function makeHandoff({ store, characters, st, play, memory = null, keeper = null, ask, marking = () => undefined, now = () => Date.now(), log = console }) {

    /** The chapter in play, while it is the open chat and still open: { ref, current }, or null. */
    function inPlay() {
        const current = play.current();
        const ref = st.currentRef();
        if (!current || !ref || current.chapter.id !== ref.chapterId || current.chapter.status !== 'open') return null;
        return { ref, current };
    }

    /**
     * Reads the chapter for the person to look over, as DES's End scene does: first memory reads whatever it has
     * not read yet, to the last message, a page at a time, so the story's Canon is up to date; then the note is
     * written a page at a time, oldest first, each request handed the note so far. `onStep({ canon, note })` is
     * told the state of every request as it goes ('wait', 'run', 'done', 'failed', 'skipped'), for the bars.
     * Answers { note, summary, memory, why, failedAt }: `memory` how memory's reading went ({ ran, why, pages }),
     * `why` '' or the reason the note could not be read (the person is offered Try again, never blank boxes:
     * `note` then holds what the earlier pages gave, or only what the tracker said). Throws only when the
     * chapter is not there to end.
     */
    async function prepare(onStep = () => {}) {
        const here = inPlay();
        if (!here) throw new HandoffError('gone');
        if (st.chat.busy()) throw new HandoffError('busy');
        const { ref } = here;
        const bars = { canon: memory && memory.settings && memory.settings().on === false ? [] : ['run'], note: ['wait'] };
        const tell = () => { try { onStep({ canon: bars.canon.slice(), note: bars.note.slice() }); } catch { /* the screen is gone */ } };
        tell();

        let mem = { ran: false, why: 'off', pages: 0 };
        if (memory) {
            try {
                mem = await memory.catchUp({ onStep: (states) => { bars.canon = states; tell(); } });
            } catch (err) { log.warn('[Dooms World Engine] the last memory pass failed', err); mem = { ran: false, why: 'failed', pages: 0 }; }
        }
        if (!mem.pages) bars.canon = [];
        if (!same(st.currentRef(), ref)) throw new HandoffError('gone');

        const current = play.current() || here.current;
        const messages = st.chat.messages();
        const list = keeper ? keeper.list() : null;
        const fields = keeper ? keeper.fields() : null;
        const tracked = keeper && keeper.from() === 'tracker';
        const leftOff = leftOffOf(list, fields);
        const scene = tracked ? sceneBlockOf(list, fields) : '';
        const lines = chapterLines(messages);
        const pages = pagesOf(lines);
        const source = lines.map(l => l.text).join('\n');
        const library = current.library;
        const named = makeNameScanner(library, { sameCase: true })(source);
        const players = current.players.map(p => p.name).filter(Boolean);
        const people = library.characters.filter(c => named.has(c.id) && !current.players.some(p => p.id === c.id)).map(c => c.name).filter(Boolean).slice(0, 24);
        const cast = makeCast(library, current.players);
        const number = current.story.chapters.findIndex(ch => ch.id === current.chapter.id) + 1;
        const find = (name) => cast.find(name);

        bars.note = (pages.length ? pages : [[]]).map((x, i) => (i === 0 ? 'run' : 'wait'));
        tell();
        let note = null;
        let summary = '';
        let why = '';
        let failedAt = 0;
        for (let i = 0; i < bars.note.length; i++) {
            bars.note[i] = 'run';
            tell();
            let answer = '';
            try {
                answer = await ask(noteRequest({
                    story: displayName(current.story, 'Untitled story'), chapter: chapterName(current.chapter, number), players, people,
                    leftOff, carried: current.chapter.carried, lines: pages[i] || [], soFar: note, summary, page: i + 1, pages: bars.note.length,
                }));
                if (!String(answer || '').trim()) why = 'silent';
            } catch (err) {
                log.warn('[Dooms World Engine] the handoff note was not written', err);
                why = 'failed';
            }
            if (!same(st.currentRef(), ref)) throw new HandoffError('moved');
            const read = why ? null : readNote(answer, { source, find, players });
            if (!why && !read.note) why = 'unreadable';
            if (why) { bars.note[i] = 'failed'; failedAt = i + 1; break; }
            note = read.note;
            summary = read.summary || summary;
            bars.note[i] = 'done';
        }
        for (let i = 0; i < bars.note.length; i++) if (bars.note[i] === 'wait') bars.note[i] = 'skipped';
        tell();
        const kept = normalizeHandoff({ ...(note || {}), leftOff: (note && note.leftOff) || leftOff, scene, at: now() });
        return { note: kept, summary, memory: mem, why: why ? WHY[why] : '', failedAt, pages: bars.note.length };
    }

    /** Saves the note and summary on the chapter and finishes it, in one change. Answers the saved world. */
    async function end(ref, { note = null, summary = '' } = {}) {
        const clean = normalizeHandoff(note ? { ...note, at: note.at || now() } : null);
        const line = String(summary || '').replace(/\s+/g, ' ').trim();
        let ended = false;
        const saved = await store.update(ref.worldId, (world) => {
            const where = locateChapter(world, ref.chapterId);
            if (!where || where.chapter.status !== 'open') return world;
            ended = true;
            const noted = setChapter(world, ref.chapterId, { handoff: clean, ...(line ? { summary: line } : {}) }, now());
            return finishChapter(noted, ref.chapterId, {}, now());
        });
        const where = saved && locateChapter(saved, ref.chapterId);
        if (!ended || !where || where.chapter.status !== 'ended') throw new Error('The chapter was not finished: it was not open any more');
        return saved;
    }

    /** Characters as a campaign has them, and the records of some of them by id. */
    async function libraryFor(campaignId) {
        return libraryIn(await characters.load(), campaignId);
    }

    /**
     * The next chapter's first message, written from `note` and the last messages of the chapter before. '' when
     * the model wrote nothing. Throws when it could not be asked.
     */
    async function writeBridge({ world, campaign, story, playerIds = [], title = '', note, next = '', messages = [] }) {
        const library = await libraryFor(campaign.id);
        const players = playerIds.map(id => findCharacter(library, id)).filter(Boolean);
        const n = normalizeHandoff(note);
        const people = n ? n.people.map(p => (p.id ? findCharacter(library, p.id) : null)).filter(c => c && !playerIds.includes(c.id)) : [];
        const answer = await ask(bridgeRequest({ world, campaign, story, players, people, note: n, tail: tailOf(messages), next, title, marking: marking() }));
        return readBridge(answer, players);
    }

    /**
     * A first message with the note's scene block under it, while the scene tracker is on, so Cast View and the
     * narrator start from where the last chapter stopped. As it was when the tracker is off or the note has none.
     */
    function withScene(opening, note) {
        const n = normalizeHandoff(note);
        return [String(opening || '').trim(), n && n.scene && keeper && keeper.from() === 'tracker' ? n.scene : ''].filter(Boolean).join('\n\n');
    }

    return {
        WHY,
        carriedFrom,
        withScene,
        prepare,
        end,
        writeBridge,

        /** The chapter in play, when one can be ended now: { ref, current }, or null. */
        inPlay,

        /** The last messages of the chapter in play, for the opening written while it is still open. */
        messagesNow: () => (st.chat ? st.chat.messages() : []),

        /**
         * The next chapter's first message for a story whose last chapter ended with a note (the chapter start
         * form's "Carry on from where it stopped"): the old chapter's messages are read from its file, never
         * opened in SillyTavern. `notes` is what was typed in the box, taken as what should happen next. Throws
         * when the story has no note to carry on from.
         */
        async bridgeFromStory({ world, campaignId, storyId, playerIds = [], title = '', notes = '' }) {
            const campaign = findCampaign(world, campaignId);
            const story = findStory(campaign, storyId);
            const from = carriedFrom(story);
            if (!from) throw new Error('This story has no note to carry on from');
            let messages = [];
            try { messages = from.chat ? await st.readChat(from.chat) : []; } catch (err) { log.warn('[Dooms World Engine] the last chapter\'s messages could not be read; the opening is written from its note alone', err); }
            return writeBridge({ world, campaign, story, playerIds, title, note: from.handoff, next: notes, messages });
        },

        /**
         * Ends the chapter in play and starts the next one in its story, with `note` carried into it and `opening`
         * (the scene block from the note under it) as its first message, then opens it. Answers { world, chapter,
         * ended }: `ended` the world as it was saved with the old chapter finished, so a start that fails after it
         * still has a world to show. A start that fails leaves the old chapter ended with its note saved.
         */
        async startNext(ref, { note, summary = '', title = '', playerIds = [], opening = '' }) {
            const ended = await end(ref, { note, summary });
            const n = normalizeHandoff(note);
            const text = withScene(opening, n);
            const carried = n ? { ...n, scene: '' } : null;
            let made = null;
            try {
                made = await play.start(ended, ref.campaignId, ref.storyId, { title, playerIds, opening: text, carried });
                await play.enter(made.world, made.chapter.id);
                return { ...made, ended };
            } catch (err) {
                err.ended = made ? made.world : ended;    // the old chapter is finished, with its note, whatever became of the new one
                err.made = made ? made.chapter : null;    // the new one was made and only its chat could not be opened
                throw err;
            }
        },

        /**
         * What Canon took from the chapter in play: every item the latest memory passes filed and that is still
         * there, oldest first, for the Canon screen ([{ id, kind, text, who, whom, name, state }]).
         */
        canonItems() {
            const passes = memory && memory.passes ? memory.passes() : null;
            if (!passes) return [];
            return passes.slice().reverse().flatMap(p => p.items).filter(i => i.state !== 'removed');
        },

        /** Rewords one thing Canon took, where it was filed. */
        fixCanon: (itemId, text) => (memory ? memory.fix(itemId, text) : Promise.resolve(false)),

        /** Takes one thing Canon took back out. */
        dropCanon: (itemId) => (memory ? memory.drop(itemId) : Promise.resolve(false)),

        /** Why memory could not read, in words. */
        memoryWhy: (reason) => (memory && memory.why ? memory.why(reason) : WHY.failed),

        /** The note the chapter in play began with, changed; the prompts are written again with it. Answers the saved world. */
        async setCarried(ref, note) {
            const clean = normalizeHandoff(note);
            const saved = await store.update(ref.worldId, (world) => (locateChapter(world, ref.chapterId) ? setChapter(world, ref.chapterId, { carried: clean }, now()) : world));
            if (play.current() && play.current().chapter.id === ref.chapterId) await play.refresh();
            return saved;
        },
    };
}
