/**
 * What the notification log's buttons do, and when it is drawn again.
 */

import { NOTICES_LEVEL } from './noticeLogScreens.js';
import { noticesAsText } from './noticeLog.js';

/**
 * @param {object} host
 * @param {() => void} host.draw
 * @param {(route: object) => any} host.go
 * @param {() => object} host.route
 * @param {object} deps
 * @param {object|null} deps.notices  src/noticeLog.js, or null outside SillyTavern
 * @param {((text: string) => Promise<void>)|null} [deps.copy]  puts text on the clipboard, where the page can
 */
export function makeNoticeLogActions(host, { notices = null, copy = null, now = () => Date.now(), log = console }) {
    let confirming = false;
    let copied = false;

    const here = () => host.route().level === NOTICES_LEVEL;
    // A notice that comes while the log is up shows at the top at once, unless Clear is being asked about: that box must not move under a finger.
    if (notices) notices.onChange(() => { if (here() && !confirming) { copied = false; host.draw(); } });

    return {
        owns: (level) => level === NOTICES_LEVEL,
        view: () => ({ available: Boolean(notices), list: notices ? notices.list() : [], confirming, copied, canCopy: Boolean(copy), now: now() }),

        /** Called when the log is opened: nothing is being asked, nothing copied. */
        entered() { confirming = false; copied = false; },

        click(action) {
            if (action === 'notices-open') { host.go({ level: NOTICES_LEVEL }); return true; }
            if (!here()) return false;
            if (action === 'notices-copy') {
                if (notices && copy) {
                    Promise.resolve(copy(noticesAsText(notices.list())))
                        .then(() => { copied = true; if (here()) host.draw(); })
                        .catch(err => log.warn('[Dooms World Engine] the notifications could not be copied', err));
                }
                return true;
            }
            if (action === 'notices-clear') { confirming = true; host.draw(); return true; }
            if (action === 'notices-clear-no') { confirming = false; host.draw(); return true; }
            if (action === 'notices-clear-yes') {
                confirming = false;
                if (notices) notices.clear();    // its change draws the screen again
                host.draw();
                return true;
            }
            return false;
        },
    };
}
