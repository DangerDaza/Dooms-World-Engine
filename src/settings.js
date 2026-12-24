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
 * @param {{ view(): { chosen: string }, set(marking: string): void }|null} [deps.marking]  how the narrator marks who is speaking: 'names', 'colours' or 'both' (src/speech.js)
 * @param {object|null} [deps.personality]  src/personality.js: whether personalities are sent, and how many quotes
 * @param {{ view(): { on: boolean, fields: object }, setOn(on: boolean): void }|null} [deps.tracker]  the scene tracker (src/castKeeper.js): whether the narrator keeps it
 * @param {object|null} [deps.items]  src/itemsPlay.js: whether items are tracked, and how
 * @param {object|null} [deps.dice]  src/dicePlay.js: the dice's rules, and what the Dice section's buttons change
 * @param {object|null} [deps.limits]  src/promptLimits.js: how much of the context each kind of added text may take
 * @param {object|null} [deps.voices]  src/voicePlay.js: reading aloud, its services and its choices
 * @param {object|null} [deps.lorebookMove]  src/lorebookMove.js: the lorebooks kept here before they were SillyTavern's, to have the old files removed
 * @param {{ view(): { knock: boolean, swipes: boolean, back: boolean }, set(which: string, on: boolean): void }|null} [deps.gestures]  src/gestures.js: the triple tap, the sideways swipes and the phone's Back (src/phoneBack.js)
 * @param {object|null} [deps.images]  src/imageActions.js: image generation, a section of Settings
 * @param {object|null} [deps.update]  src/extensionUpdate.js: updating Dooms World Engine, and switching its branch
 * @param {object|null} [deps.notes]  src/authorNotes.js makeAuthorNotes: the Author's Note presets
 * @param {object|null} [deps.kept]  src/keptActions.js: the kept copies of worlds and the character file, in Your data
 * @param {{ view(): { chosen: string }, set(look: string): void }|null} [deps.look]  how Doom Scroll sets a line out: 'rows' or 'cards' (src/chapterScreens.js)
 */
export function makeSettings({ replies = null, setup = null, accent = null, dButton = null, ownScreen = null, marking = null, personality = null, tracker = null, items = null, dice = null, limits = null, voices = null, lorebookMove = null, gestures = null, images = null, look = null, update = null, notes = null, kept = null, readForm = (form) => new FormData(form) }) {
    let checking = false;
    let shown = { draw: () => {}, section: '' };    // the page of Settings opened last: the list (''), or one section's
    /** Something asked after when Settings was opened has answered: drawn where it shows, which is the list and its own section's page. */
    const arrived = (id) => { if (!shown.section || shown.section === id) shown.draw(); };
    let oldBooks = { asking: false, busy: false, removed: null, failed: false };    // the old lorebook files: asked about, being removed, how many went

    /** Removes the old lorebook files, after the person said yes. */
    async function removeOldBooks(draw) {
        if (!lorebookMove || oldBooks.busy) return;
        oldBooks = { asking: false, busy: true, removed: null, failed: false };
        draw();
        try {
            oldBooks = { asking: false, busy: false, removed: await lorebookMove.removeBackup(), failed: false };
        } catch (err) {
            console.error('[Dooms World Engine] the old lorebook files could not be removed', err);
            oldBooks = { asking: false, busy: false, removed: null, failed: true };
        }
        draw();
    }

    async function check(draw) {
        if (!replies || checking) return;
        checking = true;
        draw();
        try { await replies.recheck(); } finally { checking = false; draw(); }
    }

    return {
        view: () => ({ replies: replies ? replies.view() : null, checking, setup: setup ? setup.view() : null, ...(accent ? { accent: accent.view() } : {}), ...(dButton ? { dButton: dButton.view() } : {}), ...(ownScreen ? { ownScreen: true } : {}), ...(marking ? { marking: marking.view() } : {}), ...(look ? { look: look.view() } : {}), ...(personality ? { personality: personality.view() } : {}), ...(tracker ? { tracker: tracker.view() } : {}), ...(items ? { items: items.settingsView() } : {}), ...(dice ? { dice: dice.view() } : {}), ...(limits ? { limits: limits.view() } : {}), ...(voices ? { voice: voices.view() } : {}), ...(gestures ? { gestures: gestures.view() } : {}), ...(images && images.view() ? { images: images.view() } : {}), ...(update ? { update: update.view() } : {}), ...(notes ? { notes: { presets: notes.list(), ui: notes.ui() } } : {}), ...(kept ? { kept: kept.view() } : {}), ...(lorebookMove ? { oldBooks: { ...lorebookMove.view(), ...oldBooks } } : {}) }),

        /**
         * Called when the Settings screen is opened: what it shows may be stale.
         * `section` is the section whose page was asked for ('' for the list). The list asks after everything,
         * since it says how each section stands; a section's page asks only after its own. An answer is drawn
         * only where it shows (`arrived`), so nothing that arrives for another section draws a page again under
         * what is being typed there.
         */
        entered(draw, section = '') {
            if (notes) notes.reset();
            shown = { draw, section };
            const here = (id) => !section || section === id;
            if (here('phone')) {
                check(() => arrived('phone'));
                if (setup) setup.find().then(() => arrived('phone'), () => {});
            }
            if (voices && here('voice')) voices.entered(() => arrived('voice'));
            if (images && here('images')) images.entered();
            if (update && here('data')) update.look().then(() => arrived('data'), () => {});
            if (kept && here('data')) kept.entered().then(() => arrived('data'), () => {});
            if (lorebookMove && here('data')) { oldBooks = { asking: false, busy: false, removed: null, failed: false }; lorebookMove.settled().then(() => arrived('data'), () => {}); }    // whether the old files are still there is known once it has looked
        },

        /** Something typed or picked in a box. Answers whether it was one of this screen's. */
        change(input, draw) {
            if (update && input.dataset.action === 'update-branch') { update.pick(input.value); return true; }    // nothing to draw: the list already shows it
            if (marking && input.dataset.action === 'setting-marking') { if (input.checked) { marking.set(input.value); draw(); } return true; }
            if (look && input.dataset.action === 'setting-look') { if (input.checked) { look.set(input.value); draw(); } return true; }
            if (limits && limits.change(input)) { draw(); return true; }
            if (voices && voices.change(input)) { draw(); return true; }
            if (images && images.change(input, draw)) return true;    // it draws only what the choice changed: a box left by pressing a button must not take the button with it
            return false;
        },

        /** A form of this screen was sent. Answers whether it was one of this screen's. */
        submit(action, form, draw) {
            if (notes && action === 'an-save') { const f = readForm(form); notes.submit((form.dataset && form.dataset.id) || 'new', (k) => f.get(k)); draw(); return true; }
            if (images && images.submit(action, form)) return true;
            return !!voices && voices.submit(action, form, draw);
        },

        click(action, draw, btn = null) {
            if (limits && limits.click(action, btn)) { draw(); return true; }
            if (notes && action.startsWith('an-') && notes.act(action, (btn && btn.dataset && btn.dataset.id) || '')) { draw(); return true; }
            if (accent && action.startsWith('accent-') && accent.choose(action.slice('accent-'.length))) { draw(); return true; }
            if (ownScreen && action === 'own-screen') { ownScreen(); return true; }
            if (action === 'd-toggle' && dButton) { dButton.setShown(!dButton.view().on); draw(); return true; }
            if (action === 'd-side' && dButton) { dButton.setSide(dButton.view().side === 'left' ? 'right' : 'left'); draw(); return true; }
            if (gestures && action === 'gesture-knock') { gestures.set('knock', !gestures.view().knock); draw(); return true; }
            if (gestures && action === 'gesture-swipes') { gestures.set('swipes', !gestures.view().swipes); draw(); return true; }
            if (gestures && (action === 'gesture-inchat-stay' || action === 'gesture-inchat-leave')) { gestures.setInChat(action.slice('gesture-inchat-'.length)); draw(); return true; }
            if (gestures && action === 'gesture-back') { gestures.set('back', !gestures.view().back); draw(); return true; }
            if (personality && action === 'personality-toggle') { personality.setOn(!personality.view().on); draw(); return true; }
            if (tracker && action === 'tracker-toggle') { tracker.setOn(!tracker.view().on); draw(); return true; }
            if (personality && (action === 'personality-fewer' || action === 'personality-more')) { personality.nudge(action === 'personality-more' ? 1 : -1); draw(); return true; }
            if (items && action.startsWith('items-') && items.setting(action)) { draw(); return true; }
            if (dice && dice.act(action)) { draw(); return true; }
            if (images && images.click(action, draw)) return true;    // each of its buttons puts its own part of the page in again; the one that brings DES's image settings draws the section, since every box may have changed
            // "Hear it" on a character's Voice tab is the voices' too, and must not draw the tab again: what was picked there is not saved yet.
            if (voices && action === 'voice-hear') return voices.click(action, btn);
            if (voices && voices.click(action, btn, draw)) { draw(); return true; }
            if (kept && action.startsWith('kept-') && kept.click(action, (btn && btn.dataset && btn.dataset.id) || '', draw)) return true;
            if (update && action === 'update-pull') { update.update(draw); return true; }
            if (update && action === 'update-switch') { update.ask(draw); return true; }
            if (update && action === 'update-switch-yes') { update.switchTo(draw); return true; }
            if (update && action === 'update-switch-no') { update.keep(draw); return true; }
            if (update && action === 'update-reload') { update.reload(); return true; }
            if (lorebookMove && action === 'lore-old-remove') { oldBooks = { ...oldBooks, asking: true, removed: null, failed: false }; draw(); return true; }
            if (lorebookMove && action === 'lore-old-keep') { oldBooks = { ...oldBooks, asking: false }; draw(); return true; }
            if (lorebookMove && action === 'lore-old-remove-yes') { removeOldBooks(draw); return true; }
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
