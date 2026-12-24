/**
 * Scene pictures in play: one picture of the story as it stands at a
 * reply, drawn when it is asked for by hand or, once switched on, by
 * itself every so many replies (src/scenePics.js says when).
 *
 * One picture is: the model describes the moment, outside the chat
 * (`ask`, SillyTavern's own quiet request, so nothing is added to a chat
 * and the server part keeps it going); that description is drawn by the
 * source chosen in Settings, through the one gate every picture goes
 * through (src/imageActions.js `make`: one picture at a time, whoever
 * asked); the picture is kept as a file of ours; and its tag is written
 * at the end of the reply it was drawn for (src/scenePicMarks.js), which
 * is all that is kept of it. Doom Scroll draws it from there.
 *
 * What it is careful about:
 *   - A picture takes a minute, and the story goes on meanwhile. The reply
 *     is known by its message, not its place in the chat, and when the
 *     picture is done it is looked for again: a reply that was deleted,
 *     swiped to another version or is in another chapter by then gets
 *     nothing, and the file is removed again.
 *   - A reply that is being written on (a Continue) is not written to
 *     until it is finished: the words still arriving would be lost.
 *   - A picture drawn by itself never nags. One that fails is tried again
 *     after the next reply; after two in a row they wait until one is
 *     asked for by hand. A reply the player stopped gets none.
 *   - It never writes a prompt and nothing of a picture is sent to the
 *     narrator (index.js takes the tags out of what a prompt is built
 *     from: `trimPics`).
 *
 * Touches neither the page nor SillyTavern itself: it is handed the chat,
 * the disk and the rest, so it runs under Node. src/scenePicsTool.js is
 * its place in the chapter view.
 */

import { isReply, dueAt, storyLines, peopleOf, lorasOf, captionRequest, readCaption } from './scenePics.js';
import { sceneFileName, chapterOfFile, picTag, picsIn, withPic, withoutPic, swapPic } from './scenePicMarks.js';
import { normalizeImagePrefs, sceneRequest } from './imageGen.js';
import { loraNote } from './imageActions.js';

/** How long after a reply ends a picture is started by itself: the dice may carry the reply on, and a memory pass starts first. */
export const START_AFTER = 2500;
/** After this many pictures in a row that failed, none is drawn by itself until one is asked for by hand. */
export const MAX_FAILS = 2;
/** How often a picture that is ready looks whether its reply can be written to, and for how long at most. */
const LOOK_EVERY = 700;
const LOOKS = 900;
/** How long another request of ours to the model is waited for before the description is asked for anyway. */
const OTHERS = 170;
/** The longest side a scene picture is kept at, in pixels: the largest shape there is. A larger one is made smaller before it is kept. */
export const SCENE_SIDE = 1536;
/** How long a passing line stays. */
export const NOTE_MS = 9000;

const said = (message, extra = {}) => Object.assign(new Error(message), { said: true, ...extra });
const ONE_AT_A_TIME = 'Another picture is being made. One at a time.';

/**
 * @param {object} deps
 * @param {() => object} deps.prefs     `images` in the settings, as they stand (src/imageActions.js `prefs`)
 * @param {{ make(kind: string, request: object): { done: Promise<object>, stop(): void } | null, busy(): boolean, problem(): string }} deps.images  src/imageActions.js
 * @param {(request: object) => Promise<string>} deps.ask   asks the model outside the chat (`st.ask`)
 * @param {object} deps.chat            src/stChat.js: messages(), busy(), rewrite(i, text, { save })
 * @param {{ current(): object | null }} deps.play  src/play.js
 * @param {{ listAt(messages: object[]): object | null }} deps.keeper  src/castKeeper.js: who is in the scene as of a point in the chat
 * @param {{ writeBase64(name: string, base64: string): Promise<void>, remove(name: string): Promise<void> }} deps.disk
 * @param {(picture: Blob) => Promise<{ type: string, base64: string, width: number, height: number }>} deps.toPicture  a picture as the file that is kept
 * @param {() => boolean} [deps.others]           whether another request of ours to the model is running (a memory pass)
 * @param {() => boolean} [deps.stoppedByPlayer]  whether the reply that just ended was stopped by the player (src/dicePlay.js)
 */
export function makeScenePics({
    prefs, images, ask, chat, play, keeper, disk, toPicture, others = () => false, stoppedByPlayer = () => false,
    wait = (fn, ms) => setTimeout(fn, ms), unwait = (t) => clearTimeout(t), now = () => Date.now(), log = console,
}) {
    let scene = null;        // { reading } while a chapter is on the screen
    let armed = false;       // a reply is being written that was asked for while the chapter was up
    let pending = null;      // the wait after a reply, before a picture is started by itself
    let job = null;          // the picture being made: { chapterId, m, swipe, mode, oldFile, stage, since, stopped, handle }
    let note = null;         // a line for the person: { kind: 'done' | 'said' | 'error', words, setup }
    let noteTimer = null;
    let asking = null;       // a picture waiting to be removed, until the person says yes: { m, file }
    let fails = 0;
    let paused = false;
    const watchers = [];

    const get = () => normalizeImagePrefs(prefs());
    const pause = (ms) => new Promise(done => wait(done, ms));
    const tell = () => { for (const fn of [...watchers]) { try { fn(); } catch (err) { log.error('[Dooms World Engine] scene pictures: a watcher failed', err); } } };
    const chapterNow = () => { const c = play.current(); return c && c.chapter ? c.chapter.id : ''; };
    const swipeOf = (m) => (Number.isInteger(m.swipe_id) ? m.swipe_id : 0);

    function dropPending() {
        if (pending === null) return false;
        unwait(pending);
        pending = null;
        return true;
    }

    function clearNote() {
        if (noteTimer !== null) { unwait(noteTimer); noteTimer = null; }
        note = null;
    }

    /** Shows a line. A passing one goes by itself; one that needs reading stays until it is dismissed or the story moves on. */
    function say(next, passing = false) {
        clearNote();
        note = next;
        if (passing) noteTimer = wait(() => { noteTimer = null; if (note === next) { note = null; tell(); } }, NOTE_MS);
    }

    const drop = (file) => { if (file) Promise.resolve().then(() => disk.remove(file)).catch(err => log.warn('[Dooms World Engine] a scene picture\'s file was not removed', err)); };

    /** Whether the reply a picture is being made for is still there to take it: in this chapter, in the chat, the same version. */
    const stillThere = (mine) => chapterNow() === mine.chapterId && chat.messages().includes(mine.m) && swipeOf(mine.m) === mine.swipe;

    /** Has the chat saved once SillyTavern is done writing: a tag written meanwhile is in the chat, but not yet in its file. */
    async function saveLater(mine) {
        for (let k = 0; k < LOOKS; k++) {
            await pause(LOOK_EVERY);
            if (chat.busy()) continue;
            const i = chat.messages().indexOf(mine.m);
            if (i >= 0 && chapterNow() === mine.chapterId) await chat.rewrite(i, mine.m.mes);
            return;
        }
    }

    /** Writes the picture's tag into its reply. Answers false when the reply is no longer there to take it. */
    async function land(mine, kept) {
        for (let k = 0; k < LOOKS; k++) {
            if (!stillThere(mine)) return false;
            const messages = chat.messages();
            const i = messages.indexOf(mine.m);
            const busy = chat.busy();
            if (busy && i === messages.length - 1) {    // the reply itself is being written on: what is written to it now would be lost
                if (mine.stage !== 'waiting') { mine.stage = 'waiting'; tell(); }
                await pause(LOOK_EVERY);
                continue;
            }
            const tag = picTag(kept);
            const had = !!mine.oldFile && picsIn(mine.m.mes).some(p => p.file === mine.oldFile);
            await chat.rewrite(i, had ? swapPic(mine.m.mes, mine.oldFile, tag) : withPic(mine.m.mes, tag), { save: !busy });
            if (busy) saveLater(mine).catch(err => log.warn('[Dooms World Engine] a scene picture was not saved with its chat', err));
            if (had && chapterOfFile(mine.oldFile) === mine.chapterId) drop(mine.oldFile);
            return true;
        }
        return false;
    }

    /** One picture, start to finish. Answers what became of it; never throws what is the person's to read. */
    async function make(mine, used) {
        const problem = images.problem();
        if (problem) return { error: said(problem), setup: true };
        if (images.busy()) return { error: said(ONE_AT_A_TIME), soft: true };
        for (let k = 0; k < OTHERS && others(); k++) {    // a memory pass is asking the model: one request of ours at a time
            await pause(LOOK_EVERY);
            if (mine.stopped) return { stopped: true };
        }
        if (!stillThere(mine)) return { gone: true };
        const messages = chat.messages();
        const at = messages.indexOf(mine.m);
        const list = keeper.listAt(messages.slice(0, at + 1));    // who is here, and where, as of that reply
        let caption = '';
        try {
            caption = readCaption(await ask(captionRequest({
                lines: storyLines(messages, at, used.scene.read),
                people: peopleOf(list),
                scene: list ? list.scene : null,
                guide: used.scene.guide,
                size: used.scene.size,
            })));
        } catch (err) {
            log.warn('[Dooms World Engine] the description of a scene could not be asked for', err);
            return mine.stopped ? { stopped: true } : { error: said('The model could not be asked to describe the scene. Check that SillyTavern is connected to one, then try again.') };
        }
        if (mine.stopped) return { stopped: true };
        if (!caption) return { error: said('The model wrote no description of the scene to draw from. Try again.') };
        const handle = images.make('scene', sceneRequest(used, { caption, loras: lorasOf(list) }));
        if (!handle) return { error: said(ONE_AT_A_TIME), soft: true };
        mine.stage = 'drawing';
        mine.since = now();
        mine.handle = handle;
        tell();
        const { result, error } = await handle.done;
        mine.handle = null;
        if (error) return error.stopped ? { stopped: true } : { error };
        if (mine.stopped) return { stopped: true };
        mine.stage = 'keeping';
        tell();
        let kept = null;
        try {
            const pic = await toPicture(result.picture);
            const file = sceneFileName(mine.chapterId, pic.type, now());
            if (!file) throw new Error(`a scene picture of type ${pic.type} can't be kept`);
            await disk.writeBase64(file, pic.base64);
            kept = { file, width: pic.width, height: pic.height };
        } catch (err) {
            log.warn('[Dooms World Engine] a scene picture could not be kept', err);
            return { error: said('The picture was drawn, but it could not be kept in SillyTavern\'s files. Check the connection to SillyTavern and try again.') };
        }
        let landed = false;
        try { landed = await land(mine, kept); } catch (err) { log.warn('[Dooms World Engine] a scene picture could not be put in its reply', err); }
        if (!landed) { drop(kept.file); return { gone: true }; }
        return { done: true, loras: result.loras };
    }

    /** Starts on a picture of the reply at `at`. Answers whether it was started. */
    function run(at, mode, oldFile = '') {
        if (job) return false;
        const chapterId = chapterNow();
        const m = chat.messages()[at];
        if (!chapterId || !isReply(m)) return false;
        const used = get();
        const mine = { chapterId, m, swipe: swipeOf(m), mode, oldFile, stage: 'reading', since: now(), stopped: false, handle: null };
        job = mine;
        asking = null;
        clearNote();
        tell();
        make(mine, used).catch(error => ({ error })).then((out) => {
            if (job === mine) job = null;
            const byItself = mode === 'auto';
            if (out.done) {
                fails = 0;
                paused = false;
                say({ kind: 'done', words: ['A picture of the scene was added.', loraNote(out.loras, used)].filter(Boolean).join(' '), setup: false }, true);
            } else if (out.gone) {
                if (!byItself) say({ kind: 'said', words: 'The reply the picture was for is no longer there, so the picture was not kept.', setup: false }, true);
            } else if (out.error && !(byItself && out.soft)) {
                let words = out.error && out.error.said ? out.error.message : 'The picture could not be made. Check the connection to SillyTavern and try again.';
                if (!(out.error && out.error.said)) log.warn('[Dooms World Engine] a scene picture could not be made', out.error);
                if (byItself) {
                    fails++;
                    if (fails >= MAX_FAILS) { paused = true; words += ' Scene pictures now wait until you ask for one by hand: a reply\'s ⋯, then "Picture this scene".'; }
                    else words += ' Another is tried after the next reply.';
                }
                say({ kind: 'error', words: byItself ? `No picture of the scene was drawn. ${words}` : words, setup: !!out.setup });
            }
            tell();
        });
        return true;
    }

    /** A reply has just been finished and left alone: a picture is started when one is due. */
    function byItself() {
        if (!scene || scene.reading || job || paused || chat.busy()) return;
        const at = dueAt(chat.messages(), get().scene);
        if (at >= 0) run(at, 'auto');
    }

    /** What the chat did, as SillyTavern names it, while the chapter is on the screen. */
    function heard(what, ...details) {
        if (!scene || scene.reading) return;
        if (what === 'GENERATION_STARTED') {
            const [type, , dryRun] = details;
            if (dryRun || type === 'quiet' || type === 'impersonate') return;
            armed = true;
            dropPending();    // the reply is being carried on or written again: what it ends as is what counts
            return;
        }
        if (what === 'GENERATION_ENDED') {
            if (!armed) return;
            armed = false;
            dropPending();
            if (stoppedByPlayer()) return;
            pending = wait(() => { pending = null; try { byItself(); } catch (err) { log.error('[Dooms World Engine] a scene picture was not started', err); } }, START_AFTER);
            return;
        }
        if (what === 'MESSAGE_SENT') {
            if (note) { clearNote(); tell(); }    // the story has moved on
            return;
        }
        if (['MESSAGE_DELETED', 'MESSAGE_SWIPED', 'MESSAGE_SWIPE_DELETED', 'MESSAGE_EDITED', 'CHAT_CHANGED'].includes(what)) {
            dropPending();
            if (asking && !chat.messages().includes(asking.m)) { asking = null; tell(); }
        }
    }

    /** The picture a message shows now, if any: its file's name, or ''. */
    function fileAt(i) {
        const m = chat.messages()[i];
        const pics = m && typeof m.mes === 'string' ? picsIn(m.mes) : [];
        return pics.length ? pics[0].file : '';
    }

    return {
        /** What the chapter view's line shows: { on, job: { stage, since, mode } | null, note, asking, paused, elsewhere }. */
        view() {
            return {
                on: get().scene.on,
                job: job ? { stage: job.stage, since: job.since, mode: job.mode } : null,
                note,
                asking: !!asking,
                paused,
                elsewhere: !job && images.busy(),    // a picture is being made somewhere else in the app
                now: now(),
            };
        },

        /** Calls fn whenever what `view` answers has changed, or a picture went into the chat. Answers a function that stops it. */
        onChange(fn) {
            watchers.push(fn);
            return () => { const i = watchers.indexOf(fn); if (i >= 0) watchers.splice(i, 1); };
        },

        /** The chapter view is up: a chapter in play, or a finished one that is only read. */
        enter({ reading = false } = {}) { scene = { reading }; armed = false; fails = 0; paused = false; },

        /** The chapter view is leaving. A picture being made is still finished and kept, if its reply is still there. */
        leave() { dropPending(); scene = null; armed = false; asking = null; },

        heard,
        fileAt,

        /** "Picture this scene", and "Draw it again" on a reply that has one: a picture of the scene as of the reply at `i`. */
        make(i) {
            if (!scene || scene.reading) return false;
            if (job || images.busy()) { say({ kind: 'said', words: ONE_AT_A_TIME, setup: false }, true); tell(); return false; }
            return run(i, 'hand', fileAt(i));
        },

        /** "Remove picture": asks first. */
        askRemove(i) {
            if (!scene || scene.reading || job) return false;
            const m = chat.messages()[i];
            const file = fileAt(i);
            if (!m || !file) return false;
            clearNote();
            asking = { m, file };
            tell();
            return true;
        },

        keep() {
            if (!asking) return false;
            asking = null;
            tell();
            return true;
        },

        /** The answer was yes: the tag leaves the reply, and the file is removed when it was drawn in this chapter. */
        async remove() {
            const a = asking;
            if (!a) return false;
            asking = null;
            const i = chat.messages().indexOf(a.m);
            if (i < 0) { tell(); return false; }
            if (chat.busy()) {
                say({ kind: 'said', words: 'Wait for the reply to finish, then remove the picture.', setup: false }, true);
                tell();
                return false;
            }
            try {
                await chat.rewrite(i, withoutPic(a.m.mes, a.file));
            } catch (err) {
                log.warn('[Dooms World Engine] a scene picture was not removed', err);
                say({ kind: 'error', words: 'The picture could not be removed. Check the connection to SillyTavern and try again.', setup: false });
                tell();
                return false;
            }
            if (chapterOfFile(a.file) === chapterNow()) drop(a.file);
            tell();
            return true;
        },

        /** Stop: the picture being made is given up. */
        stop() {
            if (!job) return false;
            job.stopped = true;
            if (job.handle) job.handle.stop();
            else { job = null; tell(); }    // still being described: the answer, when it comes, is dropped
            return true;
        },

        dismiss() {
            if (!note) return false;
            clearNote();
            tell();
            return true;
        },
    };
}
