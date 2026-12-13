/**
 * What the Settings screen's buttons do.
 */

/**
 * @param {object} deps
 * @param {object|null} deps.replies  src/replies.js, or null outside SillyTavern
 * @param {object|null} [deps.setup]  src/setupHelp.js: where the setup file is, and its command
 * @param {object|null} [deps.accent] src/accent.js: the accent colour and its choices
 * @param {object|null} [deps.dButton]  src/dButton.js: the D button, to switch it on and off and move it across
 * @param {(() => void)|null} [deps.ownScreen]  puts the app away for SillyTavern's own chat screen, and keeps that screen up (src/opensIn.js `hold`)
 * @param {object|null} [deps.personality]  src/personality.js: whether personalities are sent, and how many quotes
 * @param {{ view(): { on: boolean, fields: object }, setOn(on: boolean): void }|null} [deps.tracker]  the scene tracker (src/castKeeper.js): whether the narrator keeps it
 * @param {object|null} [deps.items]  src/itemsPlay.js: whether items are tracked, and how
 * @param {object|null} [deps.dice]  src/dicePlay.js: the dice's rules, and what the Dice section's buttons change
 * @param {object|null} [deps.limits]  src/promptLimits.js: how much of the context each kind of added text may take
 * @param {object|null} [deps.voices]  src/voicePlay.js: reading aloud, its services and its choices
 */
export function makeSettings({ replies = null, setup = null, accent = null, dButton = null, ownScreen = null, personality = null, tracker = null, items = null, dice = null, limits = null, voices = null }) {
    let checking = false;

    async function check(draw) {
        if (!replies || checking) return;
        checking = true;
        draw();
        try { await replies.recheck(); } finally { checking = false; draw(); }
    }

    return {
        view: () => ({ replies: replies ? replies.view() : null, checking, setup: setup ? setup.view() : null, ...(accent ? { accent: accent.view() } : {}), ...(dButton ? { dButton: dButton.view() } : {}), ...(ownScreen ? { ownScreen: true } : {}), ...(personality ? { personality: personality.view() } : {}), ...(tracker ? { tracker: tracker.view() } : {}), ...(items ? { items: items.settingsView() } : {}), ...(dice ? { dice: dice.view() } : {}), ...(limits ? { limits: limits.view() } : {}), ...(voices ? { voice: voices.view() } : {}) }),

        /** Called when the Settings screen is opened: what it shows may be stale. */
        entered(draw) {
            check(draw);
            if (setup) setup.find().then(draw, () => {});
            if (voices) voices.entered(draw);
        },

        /** Something typed or picked in a box. Answers whether it was one of this screen's. */
        change(input, draw) {
            if (limits && limits.change(input)) { draw(); return true; }
            if (voices && voices.change(input)) { draw(); return true; }
            return false;
        },

        /** A form of this screen was sent. Answers whether it was one of this screen's. */
        submit(action, form, draw) {
            return !!voices && voices.submit(action, form, draw);
        },

        click(action, draw, btn = null) {
            if (limits && limits.click(action, btn)) { draw(); return true; }
            if (accent && action.startsWith('accent-') && accent.choose(action.slice('accent-'.length))) { draw(); return true; }
            if (ownScreen && action === 'own-screen') { ownScreen(); return true; }
            if (action === 'd-toggle' && dButton) { dButton.setShown(!dButton.view().on); draw(); return true; }
            if (action === 'd-side' && dButton) { dButton.setSide(dButton.view().side === 'left' ? 'right' : 'left'); draw(); return true; }
            if (personality && action === 'personality-toggle') { personality.setOn(!personality.view().on); draw(); return true; }
            if (tracker && action === 'tracker-toggle') { tracker.setOn(!tracker.view().on); draw(); return true; }
            if (personality && (action === 'personality-fewer' || action === 'personality-more')) { personality.nudge(action === 'personality-more' ? 1 : -1); draw(); return true; }
            if (items && action.startsWith('items-') && items.setting(action)) { draw(); return true; }
            if (dice && dice.act(action)) { draw(); return true; }
            // "Hear it" on a character's Voice tab is the voices' too, and must not draw the tab again: what was picked there is not saved yet.
            if (voices && action === 'voice-hear') return voices.click(action, btn);
            if (voices && voices.click(action, btn, draw)) { draw(); return true; }
            if (!replies) return false;
            switch (action) {
                case 'keep-toggle': replies.setKeep(!replies.view().keep.on); draw(); return true;
                case 'awake-toggle': replies.setAwake(!replies.view().awake.on); draw(); return true;
                case 'keep-check': check(draw); return true;
                case 'setup-copy': if (setup) setup.copy().then(draw, () => {}); return true;
                default: return false;
            }
        },
    };
}
