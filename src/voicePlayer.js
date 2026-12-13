/**
 * Reading aloud: the player. It takes what is to be read as a list of
 * pieces, each with its voice (src/voiceLines.js `segmentsOf`), asks a
 * service for each piece's sound and plays them in order.
 *
 * - One thing is read at a time. Reading something by hand (`read`) takes
 *   the place of whatever was being read; what is read by itself, a new
 *   reply, waits its turn behind what is being read (`later`).
 * - One request is out at a time: while a piece plays, the next one's
 *   sound is fetched, so there is no gap between two lines. The next
 *   piece may be the first of what waits to be read, so a reply read as
 *   it is written, a few lines at a time, runs on without a gap as well.
 * - A sound is kept for as long as the page is up (the last `KEPT` of
 *   them), so hearing a line again costs nothing.
 * - A piece that fails is left out and the reading goes on; two in a row,
 *   or anything that can't get better by itself (no key, the browser
 *   refusing to play), ends the reading and is kept as `problem` for
 *   whoever shows it. Nothing is ever asked for twice in a loop.
 * - What is read by itself counts against a cap for the visit (`cap`), so
 *   a long evening can't spend more than was meant. Reading by hand is
 *   always done.
 *
 * It knows nothing of the page or of SillyTavern: it is handed `speak`
 * (src/voiceServices.js) and `sound` (src/voiceSound.js), so it runs
 * under Node with stand-ins for both.
 */

import { soundKey } from './voiceLines.js';

/** How many sounds are kept to be heard again. */
export const KEPT = 120;

/** A problem that asking again won't mend. */
const ENDS_IT = ['no-key', 'bad-key', 'no-plugin', 'blocked', 'cap'];

/**
 * @param {object} deps
 * @param {(voice: object, text: string, opt: { signal: AbortSignal }) => Promise<Blob>} deps.speak
 * @param {object} deps.sound   { load(blob) → address, unload(address), play(address, rate) → Promise<'ended' | 'stopped'>, stop(), rate(rate) }
 * @param {() => number} [deps.cap]   the most pieces asked for by themselves in one visit; 0 for no cap
 * @param {(state: object) => void} [deps.onChange]  told whenever what `state()` answers has changed
 */
export function makeVoicePlayer({ speak, sound, cap = () => 0, onChange = () => {}, log = console }) {
    let job = null;         // what is being read: { key, segments, auto, title }
    let waiting = [];       // what is read after it
    let at = -1;            // the piece being said
    let fetching = false;   // its sound is still being asked for
    let turn = 0;           // goes up whenever what is being read changes, so an answer that comes late knows it is not wanted
    let abort = null;
    let rate = 1;
    let asked = 0;          // pieces asked for by themselves this visit
    let problem = null;     // the last thing that went wrong: { why, service, said }
    let warm = null;        // the first piece of what is read next, fetched while the last piece of this plays: { segment, sound }
    const kept = new Map(); // soundKey → address, the oldest first

    const state = () => {
        const seg = job && at >= 0 ? job.segments[at] : null;
        return { key: job ? job.key : '', auto: !!(job && job.auto), at, rows: seg ? seg.rows || [] : [], name: seg ? seg.name || '' : '', fetching, queued: waiting.length, asked, capped: capped(), problem };
    };
    const changed = () => { try { onChange(state()); } catch (err) { log.error('[Dooms World Engine] reading aloud', err); } };
    const capped = () => { const most = Number(cap()) || 0; return most > 0 && asked >= most; };
    const problemOf = (err) => ({ why: (err && err.why) || (err && err.name === 'NotAllowedError' ? 'blocked' : 'refused'), service: (err && err.service) || '', said: String((err && err.said) || '') });

    /** A piece's sound: kept from before, or asked for now. */
    async function soundOf(segment, auto, signal) {
        if (segment.url) return segment.url;    // a sound that needs no asking (a voice's own sample)
        const key = soundKey(segment.voice, segment.text);
        const had = kept.get(key);
        if (had) { kept.delete(key); kept.set(key, had); return had; }
        if (auto) {
            if (capped()) throw Object.assign(new Error('the cap for this visit is reached'), { why: 'cap' });
            asked++;
        }
        const blob = await speak(segment.voice, segment.text, { signal });
        const address = sound.load(blob);
        kept.set(key, address);
        while (kept.size > KEPT) { const [oldest, gone] = kept.entries().next().value; kept.delete(oldest); sound.unload(gone); }
        return address;
    }

    function halt() {
        turn++;
        if (abort) abort.abort();
        abort = null;
        sound.stop();
        job = null;
        at = -1;
        fetching = false;
        warm = null;
    }

    /** While the last piece of what is being read plays, the first piece of what waits is fetched. */
    function warmUp() {
        const next = waiting[0];
        if (!job || !next || !abort || fetching || at !== job.segments.length - 1) return;
        if (warm && warm.segment === next.segments[0]) return;
        warm = { segment: next.segments[0], sound: soundOf(next.segments[0], next.auto, abort.signal) };
        warm.sound.catch(() => {});    // looked at when its turn comes
    }

    async function run() {
        const mine = ++turn;
        const control = new AbortController();
        abort = control;
        let failed = 0;
        while (job && mine === turn) {
            const now = job;
            let ahead = null;    // the next piece's sound, being fetched while this one plays
            for (let k = 0; k < now.segments.length; k++) {
                at = k;
                fetching = true;
                changed();
                let address = '';
                try {
                    const ready = ahead && ahead.k === k ? ahead.sound : warm && warm.segment === now.segments[k] ? warm.sound : null;
                    warm = null;
                    address = await (ready || soundOf(now.segments[k], now.auto, control.signal));
                } catch (err) {
                    if (mine !== turn) return;
                    problem = problemOf(err);
                    failed++;
                    log.warn('[Dooms World Engine] a line could not be read aloud', err);
                    if (ENDS_IT.includes(problem.why) || failed >= 2) { waiting = []; halt(); changed(); return; }
                    ahead = null;
                    continue;    // this piece is left out
                }
                if (mine !== turn) return;
                fetching = false;
                changed();
                ahead = k + 1 < now.segments.length ? { k: k + 1, sound: soundOf(now.segments[k + 1], now.auto, control.signal) } : null;
                if (ahead) ahead.sound.catch(() => {});    // looked at when its turn comes
                else warmUp();
                try {
                    await sound.play(address, rate);
                } catch (err) {
                    if (mine !== turn) return;
                    problem = problemOf(err);
                    log.warn('[Dooms World Engine] a sound could not be played', err);
                    waiting = [];
                    halt();
                    changed();
                    return;
                }
                if (mine !== turn) return;
                failed = 0;
                problem = null;
            }
            job = waiting.shift() || null;
            at = -1;
        }
        if (mine !== turn) return;
        abort = null;
        fetching = false;
        changed();
    }

    return {
        /** Reads this now, in place of whatever was being read or was waiting. `job` is { key, segments, auto?, title? }. */
        read(next) {
            waiting = [];
            halt();
            if (!next || !next.segments || !next.segments.length) { changed(); return; }
            problem = null;
            job = next;
            run();
        },

        /** Reads this after what is being read now, or at once when nothing is. */
        later(next) {
            if (!next || !next.segments || !next.segments.length) return;
            if (job) { waiting.push(next); warmUp(); changed(); return; }
            job = next;
            run();
        },

        /** Stops reading, and forgets what was waiting to be read. Answers whether anything was being read. */
        stop() {
            const was = !!job || waiting.length > 0;
            waiting = [];
            halt();
            if (was) changed();
            return was;
        },

        /** How fast sound is played: 1 is as it was made. */
        speed(next) {
            rate = Number(next) > 0 ? Number(next) : 1;
            sound.rate(rate);
        },

        state,
        /** Whether this is being read, or waits to be. */
        has: (key) => (!!job && job.key === key) || waiting.some(j => j.key === key),
        /** Starts the visit's count again, after its cap was reached. */
        carryOn() { asked = 0; if (problem && problem.why === 'cap') problem = null; changed(); },
        /** Forgets the last thing that went wrong. */
        settle() { if (problem) { problem = null; changed(); } },
    };
}
