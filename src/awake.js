/**
 * Keeping the screen awake while a reply is being written, so the phone
 * doesn't lock itself halfway through. A first defence only: the person
 * can still lock the phone by hand, and browsers only offer this on https
 * pages and on the device's own address.
 *
 * No SillyTavern or page imports: the browser's pieces are passed in.
 */

/** A timer that never keeps a Node process alive by itself (in a browser it is a plain timer). */
function defaultLater(fn, ms) {
    const timer = setTimeout(fn, ms);
    if (timer && typeof timer.unref === 'function') timer.unref();
    return timer;
}

/**
 * @param {object} deps
 * @param {{ request(kind: string): Promise<object> }|undefined} deps.wakeLock  navigator.wakeLock, where there is one
 * @param {() => boolean} deps.visible   whether the page is showing
 * @param {() => boolean} [deps.on]      the person's switch
 */
export function makeAwake({ wakeLock, visible = () => true, on = () => true, maxMs = 10 * 60 * 1000, later = defaultLater, cancel = (t) => clearTimeout(t), log = console }) {
    let wanted = false;
    let lock = null;
    let asking = false;
    let limit = null;

    async function take() {
        if (!wanted || lock || asking || !wakeLock || !visible() || !on()) return;
        asking = true;
        try {
            const got = await wakeLock.request('screen');
            // The browser lets go by itself when the page is hidden; take() runs again when it shows.
            got.addEventListener('release', () => { if (lock === got) lock = null; });
            if (wanted) lock = got; else got.release().catch(() => {});
        } catch (err) {
            log.debug('[Dooms World Engine] the screen could not be kept awake', err);
        } finally {
            asking = false;
        }
    }

    function letGo() {
        wanted = false;
        if (limit) { cancel(limit); limit = null; }
        const had = lock;
        lock = null;
        if (had) had.release().catch(() => {});
    }

    return {
        supported: () => Boolean(wakeLock),
        held: () => Boolean(lock),

        /** A reply has started. Never held for longer than `maxMs`, in case its end is missed. */
        hold() {
            wanted = true;
            if (limit) cancel(limit);
            limit = later(letGo, maxMs);
            return take();
        },
        letGo,

        /** The page is showing again: take the screen back if a reply is still being written. */
        shown() { return take(); },
    };
}
