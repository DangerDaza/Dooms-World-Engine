/**
 * Portraits drawn by themselves, in play (Dazia, 18 Dec 2026: "There
 * should be an option to generate pics for characters that don't have
 * them as they enter chat", "Des does this"). Once switched on (Settings,
 * Image generation, Portraits: `images.portrait.auto`), a moment after a
 * reply ends every Workshop character Cast View has as here with no
 * picture gets one (src/autoPortraits.js says who), one at a time.
 *
 * One portrait is: the character's Appearance box, written by the model
 * first when it is empty (`ask`, SillyTavern's own quiet request, the
 * same request as "Write it for me"); drawn through the one gate every
 * picture goes through (src/imageActions.js `make`: one picture at a
 * time, whoever asked), from that and their LoRAs, with the Portraits
 * choices; kept as a file of ours; and put on the character as the
 * campaign in play has them (their version for it, or Base when they
 * have none). It is theirs at once: there is no "Use this picture" step
 * for a picture nobody is looking at. An Appearance the model wrote goes
 * in their empty box with it, so the next picture of them matches.
 *
 * What it is careful about:
 *   - Only an empty picture is filled. The library is read again just
 *     before the picture is put on, and one the person set meanwhile
 *     wins: the new file is removed and nothing changes.
 *   - It waits its turn: while another picture is being made (a scene
 *     picture, a portrait by hand) or a memory pass is asking the model.
 *   - It never nags. One that fails is not tried again for that
 *     character until the chapter is opened again; two failures in a row
 *     and none is drawn by itself until then. A reply the player stopped
 *     starts nothing.
 *   - The library saved here is handed back (`landed`), so the app's own
 *     copy, Cast View and Doom Scroll show the new picture and a later save
 *     in the Workshop can't take it away again.
 *
 * Touches neither the page nor SillyTavern itself: it is handed what it
 * uses, so it runs under Node. src/autoPortraitsTool.js is its place in
 * the chapter view.
 */

import { owedPortraits, wornNotes, lacksPortrait } from './autoPortraits.js';
import { normalizeImagePrefs, portraitRequest } from './imageGen.js';
import { lookRequest, readLook } from './imageWriter.js';
import { loraNote } from './imageActions.js';
import { findCharacter, portraitFileName } from './library.js';
import { characterIn, updateIn } from './versions.js';

/** How long after a reply ends portraits are looked for: a moment after scene pictures' own, so one due after the same reply starts first. */
export const START_AFTER = 3000;
/** After this many portraits in a row that failed, none is drawn by itself until the chapter is opened again. */
export const MAX_FAILS = 2;
/** How often it looks whether its turn has come, and for how long at most (about ten minutes). */
const LOOK_EVERY = 700;
const LOOKS = 900;
/** How long a passing line stays. */
export const NOTE_MS = 9000;

const said = (message, extra = {}) => Object.assign(new Error(message), { said: true, ...extra });

/**
 * @param {object} deps
 * @param {() => object} deps.prefs     `images` in the settings, as they stand (src/imageActions.js `prefs`)
 * @param {{ make(kind: string, request: object): { done: Promise<object>, stop(): void } | null, busy(): boolean, problem(): string }} deps.images  src/imageActions.js
 * @param {((request: object) => Promise<string>) | null} deps.ask   asks the model outside the chat (`st.ask`), for an empty Appearance box
 * @param {{ list(): object | null }} deps.keeper   src/castKeeper.js: who is in the scene now
 * @param {{ current(): object | null }} deps.play  src/play.js: the chapter in play, its campaign and its library as that campaign has them
 * @param {{ load(): Promise<object>, save(library: object): Promise<object>, savePortrait(name: string, base64: string): Promise<void>, removeFile(name: string): Promise<void> }} deps.characters  the library store
 * @param {(picture: Blob) => Promise<{ type: string, base64: string }>} deps.toPicture  a picture as the file that is kept
 * @param {(library: object) => Promise<void> | void} [deps.landed]   told the library as saved, once a picture is on a character
 * @param {{ busy(): boolean }} [deps.chat]        src/stChat.js: the library is handed back once no reply is being written
 * @param {() => boolean} [deps.others]            whether another request of ours is running (a memory pass, a scene picture)
 * @param {() => boolean} [deps.stoppedByPlayer]   whether the reply that just ended was stopped by the player (src/dicePlay.js)
 */
export function makeAutoPortraits({
    prefs, images, ask = null, keeper, play, characters, toPicture, landed = () => {}, chat = { busy: () => false },
    others = () => false, stoppedByPlayer = () => false,
    wait = (fn, ms) => setTimeout(fn, ms), unwait = (t) => clearTimeout(t), now = () => Date.now(), log = console,
}) {
    let scene = null;        // { reading } while a chapter is on the screen
    let armed = false;       // a reply is being written that was asked for while the chapter was up
    let pending = null;      // the wait after a reply
    let round = false;       // portraits are being worked through
    let job = null;          // the portrait being made: { id, name, stage, since, stopped, handle }
    let note = null;         // a line for the person: { kind: 'done' | 'error', words, setup }
    let noteTimer = null;
    let tried = new Set();   // characters drawn or tried while the chapter has been up
    let fails = 0;
    let paused = false;
    const watchers = [];

    const get = () => normalizeImagePrefs(prefs());
    const pause = (ms) => new Promise(done => wait(done, ms));
    const tell = () => { for (const fn of [...watchers]) { try { fn(); } catch (err) { log.error('[Dooms World Engine] portraits: a watcher failed', err); } } };

    function dropPending() {
        if (pending === null) return;
        unwait(pending);
        pending = null;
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

    const drop = (file) => { if (file) Promise.resolve().then(() => characters.removeFile(file)).catch(err => log.warn('[Dooms World Engine] a portrait\'s file was not removed', err)); };

    /** Waits while `busy()` holds, at most about ten minutes. Answers false when it still holds or the portrait was stopped. */
    async function waitWhile(busy, mine) {
        for (let k = 0; k < LOOKS && busy(); k++) {
            await pause(LOOK_EVERY);
            if (mine.stopped) return false;
        }
        return !busy();
    }

    /** One portrait, start to finish. Answers what became of it; never throws what is the person's to read. */
    async function make(mine, entry, campaignId) {
        const problem = images.problem();
        if (problem) return { error: said(problem), setup: true };
        if (!(await waitWhile(() => images.busy() || others(), mine))) return mine.stopped ? { stopped: true } : { soft: true };
        const current = play.current();
        const c = current && current.campaign && current.campaign.id === campaignId ? findCharacter(current.library, mine.id) : null;
        if (!c || !lacksPortrait(c)) return { gone: true };    // the chapter moved on, or they have one now
        const used = get();
        let appearance = typeof c.appearance === 'string' ? c.appearance.trim() : '';
        let written = '';
        if (!appearance) {
            if (!ask) return { error: said('Their Appearance box is empty, and writing it needs SillyTavern connected to a model.') };
            mine.stage = 'writing';
            mine.since = now();
            tell();
            try {
                written = readLook(await ask(lookRequest({ name: c.name, pronouns: c.pronouns, description: c.description, notes: wornNotes(entry) })));
            } catch (err) {
                log.warn('[Dooms World Engine] a character\'s look could not be asked for', err);
                return mine.stopped ? { stopped: true } : { error: said('Their Appearance box is empty, and the model could not be asked to write it. Check that SillyTavern is connected to one.') };
            }
            if (mine.stopped) return { stopped: true };
            if (!written) return { error: said('Their Appearance box is empty, and the model wrote nothing for it.') };
            appearance = written;
        }
        const request = portraitRequest(used, { appearance, loras: c.loras });
        if (request.problem) return { error: said(request.problem) };
        const handle = images.make('portrait', request);
        if (!handle) return { soft: true };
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
        let file = '';
        try {
            const pic = await toPicture(result.picture);
            file = portraitFileName(mine.id, pic.type, now());
            if (!file) throw new Error(`a portrait of type ${pic.type} can't be kept`);
            await characters.savePortrait(file, pic.base64);
        } catch (err) {
            log.warn('[Dooms World Engine] a portrait could not be kept', err);
            return { error: said('The picture was drawn, but it could not be kept in SillyTavern\'s files. Check the connection to SillyTavern.') };
        }
        // Put on the character as the library is now: a picture set meanwhile wins, and an Appearance typed meanwhile stays.
        let saved = null;
        try {
            const library = await characters.load();
            const base = findCharacter(library, mine.id);
            const as = base ? characterIn(base, campaignId) : null;
            if (!as || !lacksPortrait(as)) { drop(file); return { gone: true }; }
            const fields = { portrait: file };
            if (written && !(typeof as.appearance === 'string' && as.appearance.trim())) fields.appearance = written;
            saved = await characters.save(updateIn(library, mine.id, campaignId, fields, now()));
        } catch (err) {
            log.warn('[Dooms World Engine] a portrait could not be put on its character', err);
            drop(file);
            return { error: said('The picture was drawn, but the character library could not be saved. Check the connection to SillyTavern.') };
        }
        handBack(saved);
        return { done: true, wrote: !!written, loras: result.loras, used };
    }

    /** The library as saved goes back to the app once no reply is being written, so Cast View and Doom Scroll show the picture. */
    async function handBack(saved) {
        for (let k = 0; k < LOOKS && chat.busy(); k++) await pause(LOOK_EVERY);
        try { await landed(saved); } catch (err) { log.warn('[Dooms World Engine] the chapter was not told of a new portrait', err); }
    }

    /** Works through the characters owed a portrait, one at a time, until one fails or the chapter is left. */
    async function work(owed, campaignId) {
        round = true;
        for (const entry of owed) {
            if (!scene || scene.reading || paused || !get().portrait.auto) break;
            const mine = { id: entry.id, name: entry.name || 'Someone', stage: 'waiting', since: now(), stopped: false, handle: null };
            job = mine;
            const out = await make(mine, entry, campaignId).catch(error => ({ error }));
            job = null;
            if (out.soft) { tell(); break; }                          // never their turn: tried again after the next reply
            tried.add(mine.id);
            if (out.stopped) { tell(); break; }                       // Stop ends the round; the rest are tried after the next reply
            if (out.gone) { tell(); continue; }
            if (out.done) {
                fails = 0;
                const words = [`${mine.name} has a picture now.`, out.wrote ? 'Their Appearance box was empty, so the model wrote it first: it is on their page in the Workshop, to change if you like.' : '', loraNote(out.loras, out.used)];
                say({ kind: 'done', words: words.filter(Boolean).join(' '), setup: false }, true);
                tell();
                continue;
            }
            const error = out.error;
            let words = error && error.said ? error.message : 'The picture could not be made. Check the connection to SillyTavern.';
            if (!(error && error.said)) log.warn('[Dooms World Engine] a portrait could not be made', error);
            fails++;
            if (out.setup || fails >= MAX_FAILS) { paused = true; words += ' No more are drawn by themselves until the chapter is opened again.'; }
            else words += ' The others are tried after the next reply.';
            say({ kind: 'error', words: `No picture of ${mine.name} was drawn. ${words}`, setup: !!out.setup });
            tell();
            break;
        }
        round = false;
    }

    /** A reply has just been finished and left alone: whoever is here with no picture gets one. */
    function byItself() {
        if (!scene || scene.reading || round || paused || !get().portrait.auto) return;
        const current = play.current();
        if (!current || !current.campaign) return;
        const owed = owedPortraits(keeper.list(), { tried });
        if (owed.length) work(owed, current.campaign.id).catch(err => { round = false; job = null; log.error('[Dooms World Engine] portraits were not drawn', err); });
    }

    /** What the chat did, as SillyTavern names it, while the chapter is on the screen. */
    function heard(what, ...details) {
        if (!scene || scene.reading) return;
        if (what === 'GENERATION_STARTED') {
            const [type, , dryRun] = details;
            if (dryRun || type === 'quiet' || type === 'impersonate') return;
            armed = true;
            dropPending();
            return;
        }
        if (what === 'GENERATION_ENDED') {
            if (!armed) return;
            armed = false;
            dropPending();
            if (stoppedByPlayer()) return;
            pending = wait(() => { pending = null; try { byItself(); } catch (err) { log.error('[Dooms World Engine] portraits were not looked for', err); } }, START_AFTER);
            return;
        }
        if (what === 'MESSAGE_SENT') {
            if (note && note.kind !== 'error') { clearNote(); tell(); }    // the story has moved on
            return;
        }
        if (what === 'CHAT_CHANGED') dropPending();
    }

    return {
        /** What the chapter view's line shows: { on, job: { name, stage, since } | null, note, paused, now }. Nothing while a portrait only waits its turn. */
        view() {
            return {
                on: get().portrait.auto,
                job: job && job.stage !== 'waiting' ? { name: job.name, stage: job.stage, since: job.since } : null,
                note,
                paused,
                now: now(),
            };
        },

        /** Calls fn whenever what `view` answers has changed. Answers a function that stops it. */
        onChange(fn) {
            watchers.push(fn);
            return () => { const i = watchers.indexOf(fn); if (i >= 0) watchers.splice(i, 1); };
        },

        /** The chapter view is up: a chapter in play, or a finished one that is only read. A new visit tries everyone afresh. */
        enter({ reading = false } = {}) { scene = { reading }; armed = false; tried = new Set(); fails = 0; paused = false; },

        /** The chapter view is leaving. A portrait being made is still finished and kept; no other is started. */
        leave() { dropPending(); scene = null; armed = false; },

        heard,

        /** Whether a portrait is being made or waits its turn now. */
        busy: () => !!job,

        /** Stop: the portrait being made is given up, and none other is started until the next reply. */
        stop() {
            if (!job) return false;
            job.stopped = true;
            if (job.handle) job.handle.stop();
            tell();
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
