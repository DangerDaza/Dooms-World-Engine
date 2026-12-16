/**
 * What a reply's request was answered, noted for when the reply fails.
 *
 * SillyTavern asks for a reply through one of four routes. When the
 * answer is an error, SillyTavern reads it, shows a passing notice (or,
 * for an error page, nothing) and throws the words away. This stands in
 * front of the page's `fetch` for those four routes and keeps the
 * answer's status and words, so the note under the failed message can
 * give them (src/replyFails.js).
 *
 * It only ever looks. The request goes on to whoever sends it (the kept
 * replies of src/keptReplies.js, or the browser), and SillyTavern gets
 * the very answer that came back: an error's words are read from a copy
 * of the answer, and a reply that is on its way is never read here at all.
 *
 * No SillyTavern imports: `fetchFn` and the rest are passed in.
 */

import { targetOf } from './keptReplies.js';
import { saysError } from './replyFails.js';

const MOST_BODY = 4000;    // letters of an answer kept

/**
 * Whether an answer may be an error worth reading: any that is not a
 * success, and any written as JSON. SillyTavern's server passes a
 * service's error on as JSON, sometimes under status 200, where a reply
 * that is being written comes as an event stream.
 */
const mayBeError = (res) => !res.ok || /json/i.test((res.headers && res.headers.get('Content-Type')) || '');

/**
 * `fetch`, with what answers a reply's request noted.
 * @param {(input: any, init?: object, on?: object) => Promise<Response>} fetchFn  what sends the request on. For a reply's request it is
 *        handed `{ lost(reason, detail) }` as a third argument: called when a reply it was keeping going is lost
 * @param {object} deps
 * @param {{ request(): { answered(a: object): void, dropped(err: any): void, lost(reason: string, detail?: string): void } | null }} deps.fails  src/replyFails.js
 * @param {string} [deps.origin]  the page's origin, so full addresses match too
 */
export function watchAnswers(fetchFn, { fails, origin = '' }) {
    return async function watched(input, init) {
        let note = null;
        try { note = targetOf(input, init, origin) ? fails.request() : null; } catch { note = null; }
        if (!note) return fetchFn(input, init);
        let res = null;
        try {
            res = await fetchFn(input, init, { lost: (reason, detail) => note.lost(String(reason || ''), String(detail || '')) });
        } catch (err) {
            if (!(init && init.signal && init.signal.aborted)) note.dropped(err);    // a request the person stopped did not fail
            throw err;
        }
        try {
            if (mayBeError(res)) {
                const { status, statusText } = res;
                res.clone().text().then((body) => { if (status < 200 || status >= 300 || saysError(body)) note.answered({ status, statusText, body: body.slice(0, MOST_BODY) }); }, () => {});
            }
        } catch { /* an answer that can't be copied is SillyTavern's alone */ }
        return res;
    };
}
