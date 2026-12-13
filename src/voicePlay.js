/**
 * Reading aloud, in play: the choices about it (`voice` in the settings),
 * which services can be asked, the voices of the person's ElevenLabs
 * account, reading a message of the chapter on the screen, and reading
 * new replies by themselves. Also what the Reading aloud section of Settings and
 * a character's Voice tab show, and what their buttons do.
 *
 * It is handed the services (src/voiceServices.js), the sound
 * (src/voiceSound.js) and a few small things from the app, and touches
 * neither the page nor SillyTavern itself, so it runs under Node. The
 * chapter view's tool (src/voiceTool.js) tells it which chapter is up
 * (`enter`, `renew`, `leave`), what the chat did (`heard`) and what was
 * pressed.
 *
 * Reading by itself. A reply is read once SillyTavern has finished
 * writing it, and only a reply that was written while the chapter was on
 * the screen: opening a chat, an edit or a look at an older version reads
 * nothing. What is remembered of the newest reply is which of its lines
 * were already read, so a reply that is carried on (Continue, or the dice
 * stopping it at a roll and letting it go on) is read from where the
 * reading had got to, never from the top again. A reply the player
 * stopped is not read. Sending a message ends whatever was being read:
 * the story has moved on.
 *
 * Reading while a reply is still being written (`stream`, off to start
 * with) is the same thing done early: by the clock, every `STREAM_EVERY`
 * ms and never on a token, the lines that are finished (every line but
 * the last, which may still grow) are read and remembered as read, and
 * what is left is read when the reply ends, as above.
 */

import { normalizeVoice, voiceKey, voiceFromKey, serviceOf } from './voices.js';
import { makeCast } from './cast.js';
import { linesOf, voiceFor, asked, segmentsOf } from './voiceLines.js';
import { makeVoicePlayer } from './voicePlayer.js';
import { DEFAULT_MODELS, modelId, problemText } from './voiceServices.js';

/** How fast the reading can be played. */
export const SPEEDS = Object.freeze([0.75, 0.9, 1, 1.1, 1.25, 1.5]);
/** The most lines read by themselves in one visit: the choices, 0 for no cap. */
export const CAPS = Object.freeze([100, 300, 600, 1000, 0]);
/** How long after a reply ends its reading starts: long enough to see that the reply is being carried on instead. */
export const SETTLE_MS = 350;
/** How often a reply that is being written is looked at for lines that are finished, when it is read as it is written. */
export const STREAM_EVERY = 900;
/** What a voice says when it is tried out. */
export const SAMPLE_LINE = 'The road is long, but I know the way. Stay close, and keep your voice down.';

const HAS_WORDS = /[\p{L}\p{N}]/u;
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** The most voices made elsewhere that are kept on the list. */
export const MOST_MADE = 200;

/** Voices made with Google elsewhere (designed or cloned in DES), once each, as a picker lists them: [{ source, id, label, provider }]. */
export function madeVoices(raw) {
    const out = [];
    const seen = new Set();
    for (const v of Array.isArray(raw) ? raw : []) {
        const n = normalizeVoice(v);
        if (!n || n.source === 'stock' || n.source === 'elevenlabs' || seen.has(voiceKey(n))) continue;
        seen.add(voiceKey(n));
        out.push({ source: n.source, id: n.id, label: n.label, provider: n.provider });
        if (out.length >= MOST_MADE) break;
    }
    return out;
}

/** The choices about reading aloud, as kept in the settings under `voice`. */
export function normalizeVoicePrefs(raw) {
    const r = isObj(raw) ? raw : {};
    const models = isObj(r.models) ? r.models : {};
    return {
        on: r.on === true,                 // anything is read aloud at all
        auto: r.auto !== false,            // new replies are read by themselves
        stream: r.stream === true,         // … from while they are still being written, not once they are finished
        own: r.own === true,               // the player's own messages are read too
        speed: SPEEDS.includes(Number(r.speed)) ? Number(r.speed) : 1,
        cap: CAPS.includes(Number(r.cap)) ? Number(r.cap) : 300,
        narrator: normalizeVoice(r.narrator),    // the voice that reads narration and anyone with no voice of their own
        via: r.via === 'openrouter' ? 'openrouter' : 'google',    // who reads Google's stock voices first
        desKeyGiven: r.desKeyGiven === true,    // the Google key DES kept was handed to SillyTavern from here (only that it was: never the key)
        made: madeVoices(r.made),          // the voices made with Google in DES, so any character can be given one
        models: { elevenlabs: modelId(models.elevenlabs) || DEFAULT_MODELS.elevenlabs, google: modelId(models.google) || DEFAULT_MODELS.google },
    };
}

/** What a message being read goes by in the player. */
export const messageKey = (i) => `msg:${Number(i)}`;

/**
 * The lines of a reply that were not there when it was last read by
 * itself: everything after the lines already read, and the rest of a line
 * that has grown since.
 * @param {{ text: string }[]} lines
 * @param {string[]} heard  the lines' words as they were read
 */
export function unheard(lines, heard) {
    if (!heard || !heard.length) return lines;
    let k = 0;
    while (k < lines.length && k < heard.length && lines[k].text === heard[k]) k++;
    if (k < lines.length && k < heard.length && lines[k].text.startsWith(heard[k])) {
        const rest = lines[k].text.slice(heard[k].length).trim();
        return [...(HAS_WORDS.test(rest) ? [{ ...lines[k], text: rest }] : []), ...lines.slice(k + 1)];
    }
    return lines.slice(k);
}

const NOTHING_READY = 'No voice service is connected yet, so nothing can be read aloud. Settings, under Reading aloud, says how to connect one.';
const NO_VOICE = 'Nobody in this message has a voice that can be played here, and the Narrator has none yet. Pick the Narrator\'s voice in Settings, under Reading aloud.';
const SOME_SILENT = 'Some lines were left out: their speaker has no voice that can be played here, and the Narrator has none. Pick the Narrator\'s voice in Settings, under Reading aloud.';

/**
 * @param {object} deps
 * @param {{ get(): any, set(value: object): void }} deps.prefs  where the choices are kept (`voice` in the settings)
 * @param {object} deps.services  src/voiceServices.js
 * @param {object} deps.sound     src/voiceSound.js
 * @param {() => object[]} [deps.present]  who the chapter in play's text has named so far (src/play.js `present`), for lines marked by colour
 * @param {() => boolean} [deps.stoppedByPlayer]  whether the reply that just ended was stopped by the player, not at a roll (src/dicePlay.js)
 * @param {(text: string) => void} [deps.say]  a short passing notice
 * @param {(service: string) => void} [deps.keySaved]  a key was handed to SillyTavern: its own screens can be told
 * @param {() => boolean} [deps.stReads]  whether SillyTavern's own TTS is set to read new messages by itself, which would read every reply a second time
 * @param {() => string} [deps.desKey]  the Google key DES kept in its own settings, when it kept one: read at the moment it is handed to SillyTavern, and never kept here
 */
export function makeVoices({ prefs, services, sound, present = () => [], stoppedByPlayer = () => false, say = () => {}, keySaved = () => {}, stReads = () => false, desKey = () => '', wait = (fn, ms) => setTimeout(fn, ms), unwait = (t) => clearTimeout(t), log = console }) {
    const get = () => normalizeVoicePrefs(prefs.get());
    const set = (patch) => prefs.set({ ...get(), ...patch });

    let keys = { elevenlabs: false, google: false, openrouter: false };    // which services SillyTavern holds a key for
    let plugin = 'unknown';     // the server part and its voice route: 'ok', 'old', 'missing' or 'unknown'
    let checked = false;        // SillyTavern has been asked once
    let reachable = true;       // … and answered
    let checking = null;        // the asking, while it runs
    let list = null;            // the ElevenLabs account's voices, once fetched
    let listing = false;
    let listProblem = '';
    let keyNote = null;         // what happened to the key just typed: { service, good, text }
    let told = null;            // the problem last put in a notice
    let toldSilent = false;
    const listeners = new Set();

    let scene = null;           // { chat, record, reading } while a chapter is on the screen
    let armed = false;          // a reply is being written that was asked for while the chapter was up
    let pending = null;         // the wait before a finished reply is read
    let heardOf = null;         // { m, swipe, texts }: the newest reply and its lines as they were last read by themselves
    let ticking = null;         // the wait before a reply being written is looked at again
    let before = null;          // { m, text }: the newest message as it was when the reply was asked for

    const player = makeVoicePlayer({
        speak: (voice, text, opt) => services.speak(voice, text, opt),
        sound,
        cap: () => get().cap,
        onChange(state) {
            if (state.problem && state.problem !== told) { told = state.problem; say(problemText(state.problem)); }
            if (state.key && !state.fetching && scene) sound.now({ title: state.name || 'Narrator', by: (scene.record.chapter && scene.record.chapter.title) || 'Dooms World Engine' });
            for (const fn of [...listeners]) { try { fn(state); } catch (err) { log.error('[Dooms World Engine] reading aloud', err); } }
        },
        log,
    });
    player.speed(get().speed);

    /** Which services can be asked now. OpenRouter and the voices made with Google need the server part as well as a key. */
    const ready = () => ({ elevenlabs: keys.elevenlabs, google: keys.google, openrouter: keys.openrouter && plugin === 'ok', custom: keys.google && plugin === 'ok' });
    const anyReady = () => Object.values(ready()).some(Boolean);
    const table = () => { const p = get(); return { ready: ready(), models: p.models, via: p.via }; };

    async function loadList() {
        if (listing) return;
        listing = true;
        listProblem = '';
        try { list = await services.voices(); } catch (err) { listProblem = problemText(err); log.warn('[Dooms World Engine] the ElevenLabs voices could not be listed', err); } finally { listing = false; }
    }

    /** Asks SillyTavern which keys it holds, and ElevenLabs for the account's voices when they are not known yet (`again`: even when they are). */
    function check({ again = false } = {}) {
        if (checking) return checking;
        checking = (async () => {
            const part = services.serverPart ? services.serverPart().catch(() => 'unknown') : Promise.resolve('missing');
            try { keys = { ...keys, ...(await services.keys()) }; reachable = true; } catch (err) { reachable = false; log.warn('[Dooms World Engine] SillyTavern was not asked which voice keys it holds', err); }
            plugin = await part;
            checked = true;
            if (!keys.elevenlabs) { list = null; listProblem = ''; } else if (again || !list) await loadList();
        })().finally(() => { checking = null; });
        return checking;
    }
    const whenChecked = () => (checked ? Promise.resolve() : check());
    /** What the screens show of the services, as one text: it differs whenever they would look different. */
    const shown = () => JSON.stringify([checked, reachable, keys, plugin, listing, listProblem, list ? list.map(v => v.id) : null]);

    /** Why a voice can't be tried out, in plain words. */
    function cantPlay(voice) {
        const kind = serviceOf(voice);
        if (kind === 'elevenlabs') return 'ElevenLabs isn\'t connected yet. Save your key in Settings, under Reading aloud, and this voice can be heard.';
        if (kind === 'gemini') return 'Google\'s standard voices need a Google AI Studio key in SillyTavern, or OpenRouter. Settings, under Reading aloud, says how to connect either.';
        if (kind === 'custom') {
            return !keys.google
                ? 'This voice was made with Google through DES, and it plays only with the Google key it was made with. Settings, under Reading aloud, can hand that key to SillyTavern.'
                : 'This voice was made with Google through DES. Those are asked through Dooms World Engine\'s server part, which is not set up here yet, or is an older one. Settings, under Reading aloud, says what to do.';
        }
        return 'There is no voice to hear yet. Pick one first.';
    }

    /** The voices that can be picked beside Google's standard ones, as a character keeps one: the ElevenLabs account's, and those made with Google in DES. */
    const refs = () => [...(list || []).map(v => ({ source: 'elevenlabs', id: v.id, label: v.name, provider: 'elevenlabs' })), ...get().made];
    const fromKey = (key, more = []) => voiceFromKey(key, [...refs(), ...more]);

    // ─── Reading the chapter on the screen ─────────────────────────────────

    const castNow = () => { const r = scene.record; return makeCast(r.library, r.players, scene.reading ? (r.present || []) : present()); };

    /** How a line finds its voice: among the chapter's own characters, who are as its campaign sees them. */
    function voices() {
        const r = scene.record;
        const byId = new Map();
        for (const c of [...(r.players || []), ...((r.library && r.library.characters) || [])]) if (!byId.has(c.id)) byId.set(c.id, c);
        const p = get();
        const t = { find: (id) => byId.get(id) || null, narrator: p.narrator, ...table() };
        return (line) => voiceFor(line, t);
    }

    /** Has these lines of message `i` read: at once, or (`auto`) after what is being read. Answers whether there was anything to read. */
    function begin(i, lines, { auto = false } = {}) {
        const { segments, silent } = segmentsOf(lines, voices());
        if (silent && segments.length && !toldSilent) { toldSilent = true; say(SOME_SILENT); }
        if (!segments.length) return false;
        const job = { key: messageKey(i), auto, segments };
        if (auto) player.later(job); else player.read(job);
        return true;
    }

    const newest = () => { const all = scene.chat.messages(); const i = all.length - 1; const m = all[i]; return m && !m.is_user && !m.is_system ? { i, m } : null; };
    const sameAsHeard = (m) => !!heardOf && heardOf.m === m && heardOf.swipe === m.swipe_id;
    const noteHeard = (m, lines) => { heardOf = { m, swipe: m.swipe_id, texts: lines.map(l => l.text) }; };
    const dropPending = () => { if (pending !== null) { unwait(pending); pending = null; return true; } return false; };
    const stopWatching = () => { if (ticking !== null) { unwait(ticking); ticking = null; } };

    /** A reply is being written: its lines that are finished are read. The last line is left, since it may still grow. */
    function readSoFar() {
        if (!checked || !anyReady()) return;
        const last = newest();
        if (!last || (before && before.m === last.m && before.text === last.m.mes)) return;    // nothing has been written yet: what is there is what was there
        const lines = linesOf(last.m, castNow()).slice(0, -1);
        const fresh = sameAsHeard(last.m) ? unheard(lines, heardOf.texts) : lines;
        if (!fresh.length) return;    // nothing finished since the last look; what was read stays as it was noted
        noteHeard(last.m, lines);
        begin(last.i, fresh, { auto: true });
    }

    /** While a reply is written and it is to be read as it is written, it is looked at by the clock. */
    function watchWriting() {
        stopWatching();
        const wanted = () => { const p = get(); return p.on && p.auto && p.stream; };
        if (!wanted()) return;
        const last = newest();
        before = last ? { m: last.m, text: last.m.mes } : null;
        const look = () => {
            ticking = null;
            if (!scene || scene.reading || !armed || !wanted()) return;
            try { readSoFar(); } catch (err) { log.error('[Dooms World Engine] a reply was not read as it was written', err); }
            ticking = wait(look, STREAM_EVERY);
        };
        ticking = wait(look, STREAM_EVERY);
    }

    /** The newest reply has just been finished: what of it has not been read yet is read. */
    async function readNew() {
        await whenChecked();
        const p = get();
        if (!scene || scene.reading || !p.on || !p.auto) return;
        const last = newest();
        if (!last) return;
        const lines = linesOf(last.m, castNow());
        const fresh = sameAsHeard(last.m) ? unheard(lines, heardOf.texts) : lines;
        noteHeard(last.m, lines);
        if (anyReady()) begin(last.i, fresh, { auto: true });
    }

    /** The player's own message has just gone into the chat: it is read, when that was asked for. */
    async function readOwn(at) {
        await whenChecked();
        if (!scene || scene.reading || !anyReady()) return;
        const all = scene.chat.messages();
        const i = Number.isInteger(at) && all[at] && all[at].is_user ? at : all.length - 1;
        if (all[i] && all[i].is_user) begin(i, linesOf(all[i], castNow()), { auto: true });
    }

    const readingMessage = () => player.state().key.startsWith('msg:') || player.state().queued > 0;

    /** What the chat did, as SillyTavern names it, while the chapter is on the screen. */
    function heard(what, ...details) {
        if (!scene || scene.reading) return;
        const p = get();
        if (what === 'GENERATION_STARTED') {
            const [type, , dryRun] = details;
            if (dryRun || type === 'quiet' || type === 'impersonate') return;
            armed = true;
            if (type === 'regenerate' || type === 'swipe') { dropPending(); if (readingMessage()) player.stop(); watchWriting(); return; }    // the reply being read is on its way out
            if (type === 'continue' && !dropPending()) {
                // An older reply is being carried on: what it says now counts as read. (With a reading still waiting to
                // start, the reply only just ended and is being carried on at once, as after a roll: all of it is read when it ends.)
                const last = newest();
                if (last && !sameAsHeard(last.m)) noteHeard(last.m, linesOf(last.m, castNow()));
            }
            watchWriting();
            return;
        }
        if (what === 'GENERATION_ENDED') {
            stopWatching();
            if (!armed) return;
            armed = false;
            dropPending();
            if (!p.on || !p.auto) return;
            if (stoppedByPlayer()) { const last = newest(); if (last) noteHeard(last.m, linesOf(last.m, castNow())); return; }    // stopped by hand: not read, and a Continue reads only what it adds
            pending = wait(() => { pending = null; readNew().catch(err => log.error('[Dooms World Engine] a reply was not read aloud', err)); }, SETTLE_MS);
            return;
        }
        if (what === 'MESSAGE_SENT') {
            if (p.on && p.auto && p.own) readOwn(details[0]).catch(err => log.error('[Dooms World Engine] a message was not read aloud', err));
            return;
        }
        if (['MESSAGE_DELETED', 'MESSAGE_SWIPED', 'MESSAGE_SWIPE_DELETED', 'MESSAGE_EDITED', 'CHAT_CHANGED'].includes(what)) {
            dropPending();
            if (readingMessage()) player.stop();    // what was being read may no longer be what the message says
        }
    }

    /** The speaker on a message was pressed: that message is read, or the reading of it stopped. */
    async function toggle(i) {
        sound.prime();
        if (player.has(messageKey(i))) { player.stop(); return; }
        if (!scene) return;
        await whenChecked();
        if (!scene) return;
        const m = scene.chat.messages()[i];
        if (!m) return;
        if (!anyReady()) { say(NOTHING_READY); return; }
        const lines = linesOf(m, castNow());
        if (!begin(i, lines)) say(lines.length ? NO_VOICE : 'There is nothing in this message to read aloud.');
    }

    /** Tries a voice out: an ElevenLabs voice by its own short recording, which costs nothing; any other by having it say a line. */
    async function hear(voice) {
        sound.prime();
        if (!voice) { say(cantPlay(null)); return; }
        const key = `sample:${voiceKey(voice)}`;
        if (player.has(key)) { player.stop(); return; }
        await whenChecked();
        const known = voice.source === 'elevenlabs' ? (list || []).find(v => v.id === voice.id) : null;
        if (known && known.sample) { player.read({ key, segments: [{ url: known.sample, rows: [], name: '' }] }); return; }
        const as = asked(voice, table());
        if (!as) { say(cantPlay(voice)); return; }
        player.read({ key, segments: [{ text: SAMPLE_LINE, voice: as, rows: [], name: '' }] });
    }

    // ─── Settings and the Voice tab ────────────────────────────────────────

    function view() {
        const p = get();
        const s = player.state();
        return {
            ...p,
            speeds: SPEEDS, caps: CAPS,
            checked, checking: !!checking, reachable,
            keys: { ...keys }, ready: ready(), plugin,
            desKey: !!String(desKey() || '').trim(),
            eleven: { voices: list, listing, problem: listProblem },
            keyNote,
            asked: s.asked, capped: s.capped,
            playing: s.key,
            stReads: !!stReads(),
        };
    }

    /** A button of the Reading aloud section or of a character's Voice tab. Answers whether it was one; `draw` is called again when something that was waited for is done. */
    function click(action, btn = null, draw = () => {}) {
        if (!action.startsWith('voice-')) return false;
        const p = get();
        const after = (done) => { Promise.resolve(done).then(draw, (err) => { log.error('[Dooms World Engine] voices', err); draw(); }); };
        switch (action) {
            case 'voice-toggle':
                set({ on: !p.on });
                if (p.on) player.stop(); else { sound.prime(); after(check()); }
                return true;
            case 'voice-auto-toggle':
                set({ auto: !p.auto });
                if (p.auto) { dropPending(); if (player.state().auto) player.stop(); } else sound.prime();    // the press lets sound play later without one
                return true;
            case 'voice-own-toggle': set({ own: !p.own }); return true;
            case 'voice-stream-toggle': set({ stream: !p.stream }); if (p.stream) stopWatching(); return true;
            case 'voice-via-toggle': set({ via: p.via === 'openrouter' ? 'google' : 'openrouter' }); return true;
            case 'voice-des-key': {
                // The Google key DES kept in its own settings is handed to SillyTavern to keep. It passes through here and is not kept.
                const key = String(desKey() || '').trim();
                if (!key) { keyNote = { service: 'google', good: false, text: 'DES has no Google key of its own to hand over.' }; return true; }
                after((async () => {
                    try {
                        await services.saveKey('google', key, 'From DES, by Dooms World Engine');
                        try { await keySaved('google'); } catch (err) { log.warn('[Dooms World Engine] SillyTavern\'s own screens were not told of the new key', err); }
                        set({ desKeyGiven: true });
                        await check({ again: true });
                        keyNote = { service: 'google', good: true, text: 'Done. SillyTavern now keeps the Google key DES used, and uses it from here on. DES was not changed.' };
                    } catch (err) {
                        keyNote = { service: 'google', good: false, text: 'SillyTavern didn\'t take the key, so nothing changed. Check the connection and try again.' };
                        log.warn('[Dooms World Engine] DES\'s Google key was not handed over', err);
                    }
                })());
                return true;
            }
            case 'voice-slower': case 'voice-faster': {
                const at = SPEEDS.indexOf(p.speed) + (action === 'voice-faster' ? 1 : -1);
                if (at >= 0 && at < SPEEDS.length) { set({ speed: SPEEDS[at] }); player.speed(SPEEDS[at]); }
                return true;
            }
            case 'voice-check': keyNote = null; after(check({ again: true })); return true;
            case 'voice-carry-on': player.carryOn(); return true;
            case 'voice-stop': player.stop(); return true;
            case 'voice-hear-narrator': hear(p.narrator).catch(err => log.error('[Dooms World Engine] voices', err)); return true;
            case 'voice-hear': {
                const form = btn && btn.form;
                if (!form) return true;
                const data = new FormData(form);
                const picked = fromKey(String(data.get('voice') || ''), form.dataset.custom ? safeList(form.dataset.custom) : []);
                hear(picked ? normalizeVoice({ ...picked, note: String(data.get('note') || '') }) : null).catch(err => log.error('[Dooms World Engine] voices', err));    // nothing is drawn again: what was picked on the form is not saved yet
                return true;
            }
            default: return false;
        }
    }

    /** The voices made elsewhere that a form listed beside its picker, so one of them can be tried out before it is saved. */
    function safeList(text) {
        try { const v = JSON.parse(text); return Array.isArray(v) ? v.map(normalizeVoice).filter(Boolean) : []; } catch { return []; }
    }

    /** Something picked or typed in the Reading aloud section. Answers whether it was one of its boxes. */
    function change(input) {
        const action = input && input.dataset ? input.dataset.action : '';
        if (!action || !action.startsWith('voice-')) return false;
        const p = get();
        const value = String(input.value ?? '');
        if (action === 'voice-narrator') {
            const picked = fromKey(value, p.narrator ? [p.narrator] : []);
            set({ narrator: picked ? { ...picked, note: p.narrator ? p.narrator.note : '' } : null });
        } else if (action === 'voice-narrator-note') {
            if (p.narrator) set({ narrator: { ...p.narrator, note: value } });
        } else if (action === 'voice-model') {
            const service = input.dataset.service;
            if (service !== 'elevenlabs' && service !== 'google') return true;
            set({ models: { ...p.models, [service]: modelId(value) || DEFAULT_MODELS[service] } });
        } else if (action === 'voice-cap') {
            set({ cap: Number(value) });
        } else return false;
        return true;
    }

    /** A form of the Reading aloud section: the box a key is typed in. Answers whether it was one. */
    function submit(action, form, draw = () => {}) {
        if (action !== 'voice-key') return false;
        const service = ['elevenlabs', 'google', 'openrouter'].includes(form.dataset.service) ? form.dataset.service : 'elevenlabs';
        const key = String(new FormData(form).get('key') || '').trim();
        if (!key) { keyNote = { service, good: false, text: 'Paste the key into the box first.' }; draw(); return true; }
        (async () => {
            try {
                await services.saveKey(service, key);
                try { await keySaved(service); } catch (err) { log.warn('[Dooms World Engine] SillyTavern\'s own screens were not told of the new key', err); }
                await check({ again: true });
                keyNote = service === 'elevenlabs' && listProblem
                    ? { service, good: false, text: 'The key is saved, but ElevenLabs didn\'t answer with it. Check that it was copied whole and try again.' }
                    : { service, good: true, text: 'Saved. SillyTavern keeps the key from here on.' };
            } catch (err) {
                keyNote = { service, good: false, text: 'SillyTavern didn\'t take the key, so it is not saved. Check the connection and try again.' };
                log.warn('[Dooms World Engine] the key was not saved', err);
            }
            draw();
        })();
        return true;
    }

    return {
        get,
        view,
        click,
        change,
        submit,
        check,
        refs,
        /** Called once at the start: when reading aloud is on, SillyTavern is asked which keys it holds. */
        start() { if (get().on) check().catch(() => {}); },
        /** The Voices section or a character's Voice tab was opened: what they show is asked for, and `draw` called when it is known. */
        entered(draw = () => {}) {
            const had = keyNote;
            keyNote = null;
            const before = shown();
            const after = () => { if (had || shown() !== before) draw(); };    // drawn again only when there is something new to see: a redraw empties a box being typed in
            check().then(after, after);
        },

        /** The chapter view is up with this chapter. `chat` is the chat it shows; `reading`: a finished chapter. */
        enter({ chat, record, reading = false }) { scene = { chat, record, reading }; armed = false; heardOf = null; },
        renew(record) { if (scene) scene = { ...scene, record }; },
        leave() { dropPending(); stopWatching(); scene = null; armed = false; heardOf = null; before = null; player.stop(); },
        heard,
        /** The player is sending a message: whatever was being read ends, and the tap lets later sound play. */
        outgoing() { dropPending(); stopWatching(); player.stop(); if (get().on) sound.prime(); },
        toggle,
        hear,
        stop: () => player.stop(),
        state: () => player.state(),
        /** Whether message `i` is being read, or waits to be. */
        reads: (i) => player.has(messageKey(i)),
        /** Calls fn(state) whenever what is being read changes. Answers a function that ends it. */
        onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    };
}
