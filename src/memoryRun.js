/**
 * Memory in play: runs a memory pass every so many messages of the
 * chapter that is open, files what it found, and keeps what the latest
 * passes filed so it can be looked over.
 *
 * A pass is one request to the model, sent through SillyTavern's own way
 * of asking for text outside a chat (so the server plugin keeps it going
 * like any reply). Its answer has two halves (src/memoryPass.js): the
 * story's history and canon go to the story's Canon lorebook
 * (src/canonBook.js), and what it says of Workshop characters goes into
 * those characters' own memory (src/memory.js). Nothing is ever written
 * into the chat itself.
 *
 * Everything SillyTavern is asked comes through `st` (src/sillytavern.js)
 * and every file through a store, so this runs under Node with stand-ins.
 */

import { locateChapter, chapterName, displayName } from './model.js';
import { findCharacter } from './library.js';
import { makeCast } from './cast.js';
import { setLinked, linkedAt } from './lorebookLinks.js';
import {
    memoryScopeOf, partOf, withPart, emptyPart, addFacts, setStanding, addBetween, relationWith, standingWith, editFact, removeFact,
    clip, MAX_FACT, MAX_NOW,
} from './memory.js';
import { MARK_KEY, ANSWER_TOKENS, normalizeSettings, normalizeMark, rangeDue, rangeToEnd, pageRanges, settledCount, linesOf, makeNameFinder, buildRequest, readAnswer } from './memoryPass.js';
import { makeCanonBook, canonBookName, knownOf, applyCanon, changeHistoryLine, changeCanon, undoCanon } from './canonBook.js';
import { freeBookName } from './lorebooks.js';
import { makePass, withPass, findItem, withItem, countsOf } from './memoryReview.js';
import { plural } from './words.js';

/** How long after a reply a pass waits before it starts, so SillyTavern has finished with the reply. */
export const START_AFTER = 1500;
/** The most Workshop characters one pass is asked about: the players, then those the messages name. */
export const MAX_PEOPLE = 12;
/** How much of what is on record for a character a pass is shown. */
const SHOWN_FACTS = 12;
const SHOWN_BETWEEN = 4;

/** Why a pass did not finish, in words for the person. */
const WHY = Object.freeze({
    unreadable: 'the model\'s answer was not in the form asked for',
    silent: 'the model gave no answer',
    moved: 'another chat was opened before the answer came',
    failed: 'the model could not be reached',
    saving: 'some of what it found could not be saved',
});

class PassError extends Error {
    constructor(reason) { super(`memory pass: ${reason}`); this.reason = reason; }
}

/** SillyTavern's lorebooks (src/lorebookStore.js) as the plain "books" this module asks for. Inside the app, src/lorebookActions.js gives its own, so a book open on the Lorebooks tab is never written behind its back. */
export function booksOver(lorebooks) {
    return {
        list: (opts) => lorebooks.list(opts),
        names: (opts) => lorebooks.names(opts),
        load: (id) => lorebooks.load(id),
        add: (book) => lorebooks.create(book.id, book),
        async alter(id, change) {
            const book = await lorebooks.load(id);
            if (!book) return null;
            const next = change(book);
            if (!next || next === book) return book;
            const saved = await lorebooks.save(next);
            return saved ? saved.book : null;
        },
    };
}

/** What a finished pass filed, in a few words: "2 history lines, 1 canon entry and 3 character facts". */
export function summaryOf(counts) {
    const parts = [];
    if (counts.history) parts.push(plural(counts.history, 'history line'));
    if (counts.canon) parts.push(plural(counts.canon, 'canon entry', 'canon entries'));
    if (counts.facts) parts.push(plural(counts.facts, 'character fact'));
    if (counts.relationships) parts.push(plural(counts.relationships, 'relationship change'));
    if (!parts.length) return 'nothing new';
    return parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

/**
 * @param {object} deps
 * @param {object} deps.store        worlds (src/store.js)
 * @param {object} deps.characters   the character library
 * @param {object} deps.memories     characters' memories (src/memoryStore.js)
 * @param {object} deps.books        SillyTavern's lorebooks: { list(), names(), load(name), add(book), alter(name, change) } (booksOver, or the app's own)
 * @param {object} deps.st           src/sillytavern.js: currentRef(), chat.messages(), chat.busy(), meta(key), setMeta(key, value), ask({ system, prompt, maxTokens })
 * @param {{ get(): object|undefined, set(value: object): void }} deps.prefs  where the settings are kept
 * @param {(text: string, review?: boolean) => void} [deps.say]  a short passing notice; `review` when it is about something to look over
 * @param {(worldId: string) => void} [deps.worldChanged]  a world was changed here (a Canon book was attached to a story)
 */
export function makeMemory({
    store, characters, memories, books, st, prefs, say = () => {}, worldChanged = () => {},
    wait = (ms) => new Promise(r => setTimeout(r, ms)), now = () => Date.now(), random = Math.random, log = console,
}) {
    let running = false;
    let last = null;            // how the latest pass went: { at, ok, byHand, counts, skipped, why }
    let fails = 0;              // passes that failed in a row
    let notBefore = 0;          // after a failure: no pass by itself until this many messages are settled
    const watchers = [];
    let finder = null;          // the name finder, and the library it was made for
    let finderFor = null;

    const read = () => normalizeSettings(prefs.get());
    const changed = () => { for (const fn of watchers) { try { fn(); } catch (err) { log.error('[Dooms World Engine] memory', err); } } };
    const sameChapter = (a, b) => !!a && !!b && a.worldId === b.worldId && a.chapterId === b.chapterId;
    const mark = () => normalizeMark(st.meta(MARK_KEY));

    function namedIn(library, text) {
        if (library !== finderFor) { finder = makeNameFinder(library); finderFor = library; }
        return finder(text);
    }

    /** The chapter whose chat is open, with what a pass needs: { world, campaign, story, chapter, number, library, players }, or null. */
    async function chapterOf(ref) {
        const world = await store.load(ref.worldId);
        const where = world && locateChapter(world, ref.chapterId);
        if (!where || where.chapter.status !== 'open') return null;
        const library = await characters.load();
        const players = where.chapter.players.map(id => findCharacter(library, id)).filter(Boolean);
        return { world, ...where, number: where.story.chapters.indexOf(where.chapter) + 1, library, players };
    }

    /** A character's part of memory for this chapter; an empty one when it can't be read. */
    async function partFor(character, scope) {
        try { return partOf(await memories.load(character.id), scope); } catch (err) {
            log.warn(`[Dooms World Engine] ${character.name || character.id}'s memory could not be read`, err);
            return emptyPart(scope);
        }
    }

    /**
     * The story's Canon book, or null when it has none yet. It is found by
     * the mark it carries inside its file (the story's id), never by its
     * name, so it may be renamed; of two that carry the mark, the one the
     * story is attached to is taken.
     */
    async function canonBookOf(story) {
        for (const fresh of [false, true]) {
            const marked = (await books.list({ fresh })).filter(b => b.canonOf === story.id);
            const linked = new Set(story.lorebooks || []);
            for (const line of [...marked.filter(b => linked.has(b.id)), ...marked.filter(b => !linked.has(b.id))]) {
                const book = await books.load(line.id);
                if (book) return book;
            }
        }
        return null;
    }

    /** Makes a story's Canon book, a new book in SillyTavern under a name nothing there has, and attaches it to the story, so its chapters use it. */
    async function startCanonBook(play) {
        const book = await books.add(makeCanonBook(play.story, freeBookName(canonBookName(play.story.name), await books.names({ fresh: true }))));
        const path = [play.campaign.id, play.story.id];
        await store.update(play.world.id, (w) => {
            const had = linkedAt(w, path);
            return had.includes(book.id) ? w : setLinked(w, path, [...had, book.id], now());
        });
        worldChanged(play.world.id);
        return book;
    }

    /** Files a pass's answer. Answers what was filed (for the review list), the history entry, and how much could not be placed. */
    async function file(play, found, people, historyEntryId) {
        const scope = memoryScopeOf(play);
        const place = { world: play.world.id, label: `${displayName(play.world, 'Untitled world')} › ${displayName(play.campaign, 'Untitled campaign')}` };
        const title = chapterName(play.chapter, play.number);
        const meta = {
            by: 'pass',
            src: { w: play.world.id, c: play.campaign.id, s: play.story.id, ch: play.chapter.id },
            label: `${displayName(play.story, 'Untitled story')}, ${title}`,
        };
        const cast = makeCast({ characters: people }, play.players);
        const items = [];
        let skipped = 0;
        let unsaved = 0;
        let historyId = historyEntryId;

        // A canon entry about a Workshop character belongs with the character.
        const canon = [];
        const facts = found.characters.map(c => ({ ...c }));
        for (const c of found.canon) {
            const who = c.kind === 'person' ? cast.find(c.name) : null;
            if (who) facts.push({ name: who.name, facts: [clip(c.text, MAX_FACT)] }); else canon.push(c);
        }

        for (const c of facts) {
            const who = cast.find(c.name);
            if (!who) { skipped += c.facts.length; continue; }
            let added = [];
            try {
                await memories.update(who.id, (m) => withPart(m, scope, (p) => { const r = addFacts(p, c.facts, meta, now(), random); added = r.added; return r.part; }, place, now()));
            } catch (err) {
                log.error(`[Dooms World Engine] ${who.name}'s memory could not be saved`, err);
                unsaved += c.facts.length;
                continue;
            }
            for (const f of added) items.push({ kind: 'fact', char: who.id, scope, fact: f.id, who: who.name, text: f.text });
        }

        for (const r of found.relationships) {
            const from = cast.find(r.from);
            const to = cast.find(r.to);
            if (!from || !to || from.id === to.id) { skipped += 1; continue; }
            let before = null;
            let after = null;
            let added = [];
            try {
                await memories.update(from.id, (m) => withPart(m, scope, (p) => {
                    before = relationWith(p, to.id);
                    const stood = r.now ? setStanding(p, to.id, r.now, 'pass', now()) : p;
                    const b = addBetween(stood, to.id, r.facts, meta, now(), random);
                    added = b.added;
                    after = relationWith(b.part, to.id);
                    return b.part;
                }, place, now()));
            } catch (err) {
                log.error(`[Dooms World Engine] ${from.name}'s memory could not be saved`, err);
                unsaved += 1;
                continue;
            }
            const pair = { char: from.id, scope, to: to.id, who: from.name, whom: to.name };
            if (after && after.now && after.now !== (before ? before.now : '')) items.push({ kind: 'standing', ...pair, text: after.now, before: before ? before.now : '', beforeBy: before ? before.nowBy : 'pass' });
            for (const f of added) items.push({ kind: 'between', ...pair, fact: f.id, text: f.text });
        }

        if (found.history.length || canon.length) {
            try {
                const book = (await canonBookOf(play.story)) || await startCanonBook(play);
                let filed = null;
                await books.alter(book.id, (b) => { filed = applyCanon(b, { history: found.history, canon }, { historyEntryId, chapterName: title }); return filed.book; });
                if (filed) {
                    historyId = filed.historyEntryId || historyId;
                    for (const i of filed.items) items.push({ ...i, book: book.id });
                }
            } catch (err) {
                log.error('[Dooms World Engine] the story\'s Canon lorebook could not be saved', err);
                unsaved += found.history.length + canon.length;
            }
        }
        return { items, historyId, skipped, unsaved };
    }

    /** One pass over the messages from `range.from` to `range.to` of the chapter at `ref`. */
    async function run(ref, range, byHand) {
        const play = await chapterOf(ref);
        if (!play) return null;
        const messages = st.chat.messages();
        const lines = linesOf(messages, range.from, range.to);
        if (!lines.length) {
            st.setMeta(MARK_KEY, { ...mark(), upTo: range.to });
            return { counts: countsOf([]), skipped: 0, unsaved: 0 };
        }
        const text = lines.map(l => `${l.name}: ${l.text}`).join('\n');
        const named = namedIn(play.library, text);
        const people = [...play.players, ...play.library.characters.filter(c => named.has(c.id) && !play.players.some(p => p.id === c.id))].slice(0, MAX_PEOPLE);
        const scope = memoryScopeOf(play);
        const parts = new Map();
        for (const c of people) parts.set(c.id, await partFor(c, scope));
        const shown = people.map((c) => {
            const part = parts.get(c.id);
            const withOthers = [];
            for (const other of people) {
                if (other.id === c.id) continue;
                const rel = relationWith(part, other.id);
                const stood = standingWith(c, part, other);
                if (stood.now || (rel && rel.facts.length)) withOthers.push({ name: other.name, now: stood.now, facts: rel ? rel.facts.slice(-SHOWN_BETWEEN).map(f => f.text) : [] });
            }
            return { name: c.name, aliases: c.aliases || [], player: play.players.some(p => p.id === c.id), facts: part.facts.slice(-SHOWN_FACTS).map(f => f.text), with: withOthers };
        });
        const before = mark();
        const book = await canonBookOf(play.story);
        const request = buildRequest({
            story: displayName(play.story, 'Untitled story'),
            chapter: chapterName(play.chapter, play.number),
            people: shown,
            known: knownOf(book, text, before.history, chapterName(play.chapter, play.number)),
            lines,
        });

        let answer = '';
        try { answer = await st.ask({ system: request.system, prompt: request.prompt, maxTokens: ANSWER_TOKENS }); } catch (err) {
            log.warn('[Dooms World Engine] the memory pass was not answered', err);
            throw new PassError('failed');
        }
        if (!String(answer || '').trim()) throw new PassError('silent');
        const found = readAnswer(answer);
        if (!found) throw new PassError('unreadable');
        if (!sameChapter(st.currentRef(), ref)) throw new PassError('moved');

        // Read from here on: whatever happens to the filing, these messages are not read a second time.
        st.setMeta(MARK_KEY, { ...mark(), upTo: Math.max(mark().upTo, range.to) });
        const filed = await file(play, found, people, before.history);
        if (sameChapter(st.currentRef(), ref)) {
            const m = mark();
            const pass = makePass({ from: range.from + 1, to: range.to, byHand, items: filed.items }, now(), random);
            st.setMeta(MARK_KEY, { ...m, history: filed.historyId || m.history, passes: filed.items.length ? withPass(m.passes, pass) : m.passes });
        }
        return { counts: countsOf(filed.items), skipped: filed.skipped, unsaved: filed.unsaved };
    }

    /**
     * Runs a pass now if one is due (or, by hand, whenever there is
     * something to read). Answers { ran, why }.
     */
    async function pass(byHand = false, toEnd = false) {
        if (running) return { ran: false, why: 'running' };
        const ref = st.currentRef();
        if (!ref) return { ran: false, why: 'no-chapter' };
        const settings = read();
        if (!byHand && !settings.on) return { ran: false, why: 'off' };
        const messages = st.chat.messages();
        const range = toEnd ? rangeToEnd(mark(), messages, settings) : rangeDue(mark(), messages, settings, byHand);
        if (!range) return { ran: false, why: 'not-due' };
        if (!byHand && settledCount(messages) < notBefore) return { ran: false, why: 'waiting' };
        running = true;
        changed();
        try {
            const done = await run(ref, range, byHand);
            if (!done) return { ran: false, why: 'no-chapter' };
            fails = 0;
            notBefore = 0;
            last = { at: now(), ok: !done.unsaved, byHand, counts: done.counts, skipped: done.skipped, why: done.unsaved ? WHY.saving : '' };
            if (done.unsaved) say(`Memory: ${WHY.saving}. Check the connection to SillyTavern.`);
            else if (done.counts.all) say(`Memory noted ${summaryOf(done.counts)}.`, true);
            else if (byHand) say('Memory read the latest messages and found nothing new to note.');
            return { ran: true, why: '' };
        } catch (err) {
            const reason = err instanceof PassError ? err.reason : 'failed';
            if (!(err instanceof PassError)) log.error('[Dooms World Engine] the memory pass stopped', err);
            fails += 1;
            // Tried again when the story has moved on a little; after three in a row, only at the usual pace.
            notBefore = range.to + (fails >= 3 ? settings.every : 2);
            last = { at: now(), ok: false, byHand, counts: countsOf([]), skipped: 0, why: WHY[reason] || WHY.failed };
            if (byHand || fails === 1) say(`Memory was not updated: ${last.why}.${byHand ? '' : ' It will be tried again as the story goes on.'}`);
            return { ran: false, why: reason };
        } finally {
            running = false;
            changed();
        }
    }

    /**
     * The Canon book an item of the review list was filed in. The item
     * names the book as it was called then; when SillyTavern has no book
     * of that name any more (it was renamed, or the item is from before
     * the books were SillyTavern's own), the open chapter's story's Canon
     * book is the one.
     */
    async function bookOfItem(item, change) {
        const book = await books.alter(item.book, change);
        if (book) return book;
        const ref = st.currentRef();
        const play = ref ? await chapterOf(ref) : null;
        const canon = play ? await canonBookOf(play.story) : null;
        return canon && canon.id !== item.book ? books.alter(canon.id, change) : null;
    }

    /** Changes the real thing an item of the review list points at. `text` empty takes it out (or puts back what was there before the pass). */
    async function amend(item, text) {
        if (item.kind === 'history') return !!await bookOfItem(item, (b) => changeHistoryLine(b, item.entry, item.text, text));
        if (item.kind === 'canon') return !!await bookOfItem(item, (b) => (text ? changeCanon(b, item.entry, text, item.name) : undoCanon(b, item.entry, item.before, item.name)));
        await memories.update(item.char, (m) => withPart(m, item.scope, (p) => {
            if (item.kind === 'standing') return setStanding(p, item.to, text || item.before, text ? 'you' : item.beforeBy, now());
            return text ? editFact(p, item.fact, text) : removeFact(p, item.fact);
        }, null, now()));
        return true;
    }

    /** The text an item holds after being reworded, cut the way its home cuts it. */
    const fitted = (item, text) => (item.kind === 'canon' || item.kind === 'history' ? String(text || '').replace(/\s+/g, ' ').trim().slice(0, 1200) : clip(text, item.kind === 'standing' ? MAX_NOW : MAX_FACT));

    async function review(itemId, text) {
        const ref = st.currentRef();
        if (!ref) return false;
        const at = findItem(mark().passes, itemId);
        if (!at || at.item.state === 'removed') return false;
        const clean = text === null ? '' : fitted(at.item, text);
        if (text !== null && (!clean || clean === at.item.text)) return false;
        if (!await amend(at.item, clean)) return false;
        if (!sameChapter(st.currentRef(), ref)) return true;
        const m = mark();
        st.setMeta(MARK_KEY, { ...m, passes: withItem(m.passes, itemId, clean ? { text: clean, state: 'changed' } : { state: 'removed' }) });
        changed();
        return true;
    }

    return {
        /** The person's settings: { on, every, read }. */
        settings: read,
        set(patch) { prefs.set(normalizeSettings({ ...read(), ...patch })); changed(); },

        /** Calls fn whenever a pass starts or ends, a setting changes or the review list does. */
        watch(fn) { watchers.push(fn); },

        /** Called when a reply has finished: runs a pass when one is due. Never throws. */
        async afterReply() {
            try {
                if (!read().on || !st.currentRef()) return;
                await wait(START_AFTER);
                if (st.chat.busy()) return;    // another reply is already being written; the one after it will do
                await pass(false);
            } catch (err) {
                log.error('[Dooms World Engine] memory after a reply', err);
            }
        },

        /** Runs a pass over the latest messages now, whether one is due or not. */
        runNow: () => pass(true),

        /**
         * Reads every message no pass has read yet, to the last one, the newest reply included: for a chapter
         * that is ending (src/handoffRun.js). Waits for a pass already running, then answers { ran, why } as
         * `runNow` does (`why` 'nothing' when every message was read already, 'off' while memory is switched off,
         * which leaves the person's choice alone).
         */
        async catchUp({ onStep = () => {} } = {}) {
            if (!read().on) return { ran: false, why: 'off', pages: 0 };
            for (let i = 0; running && i < 120; i++) await wait(500);    // the pass already running reads its part first
            if (running) return { ran: false, why: 'running', pages: 0 };
            const ref = st.currentRef();
            if (!ref) return { ran: false, why: 'no-chapter', pages: 0 };
            const messages = st.chat.messages();
            const range = rangeToEnd(mark(), messages, read());
            if (!range) return { ran: false, why: 'nothing', pages: 0 };
            const pages = pageRanges(messages, range.from, range.to);
            const states = pages.map(() => 'wait');
            const tell = () => { try { onStep(states.slice()); } catch { /* the screen is gone */ } };
            running = true;
            changed();
            let why = '';
            try {
                for (let i = 0; i < pages.length; i++) {
                    states[i] = 'run';
                    tell();
                    try {
                        const done = await run(ref, pages[i], true);
                        if (!done) { why = 'no-chapter'; states[i] = 'failed'; break; }
                        states[i] = 'done';
                    } catch (err) {
                        why = err instanceof PassError ? err.reason : 'failed';
                        if (!(err instanceof PassError)) log.error('[Dooms World Engine] the memory pass stopped', err);
                        states[i] = 'failed';
                        break;
                    }
                }
                for (let i = 0; i < states.length; i++) if (states[i] === 'wait') states[i] = 'skipped';
                tell();
                fails = 0;
                last = { at: now(), ok: !why, byHand: true, counts: countsOf([]), skipped: 0, why: why ? (WHY[why] || WHY.failed) : '' };
                return { ran: !why, why, pages: pages.length };
            } finally {
                running = false;
                changed();
            }
        },

        /** Why a pass could not be done, in words. */
        why: (reason) => WHY[reason] || WHY.failed,

        /** What the Settings screen shows: the settings, whether a pass is running, how the last one went, and how many messages until the next. */
        view() {
            const s = read();
            const ref = st.currentRef();
            let left = null;
            if (ref) {
                const messages = st.chat.messages();
                const settled = settledCount(messages);
                left = Math.max(0, s.every - (settled - Math.min(mark().upTo, settled)));
            }
            return { ...s, running, last, chapter: !!ref, left };
        },

        /** The chapter whose chat is open, by its ids ({ worldId, campaignId, storyId, chapterId }), or null. */
        here: () => st.currentRef(),

        /** What the latest passes filed in the open chapter, newest first; null when no chapter is open. */
        passes() {
            return st.currentRef() ? mark().passes.slice().reverse() : null;
        },

        /** Rewords one thing a pass filed, where it was filed. Answers whether it did. */
        fix: (itemId, text) => review(itemId, String(text ?? '')),

        /** Takes out one thing a pass filed (a canon entry or a standing that was there before goes back to what it was). */
        drop: (itemId) => review(itemId, null),

        /**
         * The memory of everyone a prompt may tell about, read before the
         * prompts are written (a prompt entry can't read files): a Map from
         * a character's id to their part of memory for this chapter's
         * campaign, for the chapter's players and whoever is in the scene.
         * It goes on the chapter in play as `memory` (`play.addPart`), where
         * src/memoryPrompt.js reads it. Never throws.
         */
        async inScene(play) {
            const out = new Map();
            if (!play) return out;
            const scope = memoryScopeOf(play);
            const players = play.players || [];
            for (const c of [...players, ...(play.scene || []).filter(x => !players.some(p => p.id === x.id))]) out.set(c.id, await partFor(c, scope));
            return out;
        },
    };
}
