/**
 * What the Settings screen's buttons do.
 */

/**
 * @param {object} deps
 * @param {object|null} deps.replies  src/replies.js, or null outside SillyTavern
 * @param {object|null} [deps.accent] src/accent.js: the accent colour and its choices
 */
export function makeSettings({ replies = null, accent = null }) {
    let checking = false;

    async function check(draw) {
        if (!replies || checking) return;
        checking = true;
        draw();
        try { await replies.recheck(); } finally { checking = false; draw(); }
    }

    return {
        view: () => ({ replies: replies ? replies.view() : null, checking, ...(accent ? { accent: accent.view() } : {}) }),

        /** Called when the Settings screen is opened: what it shows may be stale. */
        entered(draw) { check(draw); },

        click(action, draw) {
            if (accent && action.startsWith('accent-') && accent.choose(action.slice('accent-'.length))) { draw(); return true; }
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
