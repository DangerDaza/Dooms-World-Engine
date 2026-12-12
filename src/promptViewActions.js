/**
 * What the prompt viewer's buttons do, and when it is drawn again.
 */

import { PROMPT_LEVEL, recordAsText } from './promptViewScreens.js';

/**
 * @param {object} host
 * @param {() => void} host.draw
 * @param {(route: object) => any} host.go
 * @param {() => object} host.route
 * @param {object} deps
 * @param {object|null} deps.pipe  src/promptPipe.js, or null outside SillyTavern
 * @param {((text: string) => Promise<void>)|null} [deps.copy]  puts text on the clipboard, where the page can
 */
export function makePromptViewActions(host, { pipe = null, copy = null, now = () => Date.now(), log = console }) {
    let openAll = false;
    let copied = false;

    const here = () => host.route().level === PROMPT_LEVEL;
    if (pipe) pipe.onRecord(() => { if (here()) { copied = false; host.draw(); } });    // a reply was asked for while the viewer was up

    return {
        owns: (level) => level === PROMPT_LEVEL,
        view: () => ({ available: Boolean(pipe), record: pipe ? pipe.last() : null, openAll, copied, canCopy: Boolean(copy), now: now() }),

        /** Called when the viewer is opened or left: it starts closed up again. */
        entered() { openAll = false; copied = false; },

        click(action) {
            if (action === 'prompt-open') { host.go({ level: PROMPT_LEVEL }); return true; }
            if (!here()) return false;
            if (action === 'prompt-all') { openAll = !openAll; host.draw(); return true; }
            if (action === 'prompt-copy') {
                const record = pipe && pipe.last();
                if (record && copy) {
                    Promise.resolve(copy(recordAsText(record)))
                        .then(() => { copied = true; if (here()) host.draw(); })
                        .catch(err => log.warn('[Dooms World Engine] the prompt could not be copied', err));
                }
                return true;
            }
            return false;
        },
    };
}
