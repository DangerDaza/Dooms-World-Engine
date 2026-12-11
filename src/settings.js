/**
 * What the Settings screen's buttons do.
 */

/**
 * @param {object} deps
 * @param {object|null} deps.replies  src/replies.js, or null outside SillyTavern
 */
export function makeSettings({ replies = null }) {
    let checking = false;

    async function check(draw) {
        if (!replies || checking) return;
        checking = true;
        draw();
        try { await replies.recheck(); } finally { checking = false; draw(); }
    }

    return {
        view: () => ({ replies: replies ? replies.view() : null, checking }),

        /** Called when the Settings screen is opened: what it shows may be stale. */
        entered(draw) { check(draw); },

        click(action, draw) {
            if (!replies) return false;
            switch (action) {
                case 'keep-toggle': replies.setKeep(!replies.view().keep.on); draw(); return true;
                case 'awake-toggle': replies.setAwake(!replies.view().awake.on); draw(); return true;
                case 'keep-check': check(draw); return true;
                default: return false;
            }
        },
    };
}
