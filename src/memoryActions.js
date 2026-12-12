/**
 * What memory's buttons do: the "Memory" section of Settings, the screen
 * that shows what the latest passes noted (to fix or delete), and a
 * character's Memory tab in the Workshop.
 *
 * The app (src/app.js) owns the screen and hands this a small `host`.
 * Passes themselves are src/memoryRun.js; this only shows them and
 * changes what they filed. Returns handlers that answer true when an
 * action was theirs.
 */

import { displayName } from './model.js';
import { withPart, addFacts, addBetween, setStanding, editFact, removeFact, removeRelation, isCharacterId, isScope } from './memory.js';
import { MEMORY_REVIEW } from './memoryScreens.js';

const BLANK = Object.freeze({ fixing: '', asking: '', error: '', saved: false });
const CANT_SAVE = 'That change could not be saved. Nothing was lost; check the connection to SillyTavern and try again.';

/**
 * @param {object} host  { draw(), route(), isOpen(), typing() }
 * @param {object} deps
 * @param {object|null} deps.memory    passes and their settings (src/memoryRun.js), or null outside SillyTavern
 * @param {object|null} deps.memories  characters' memories (src/memoryStore.js)
 * @param {object} deps.store          worlds, for the names of the campaigns a history can be started in
 * @param {(form: object) => { get(name: string): any }} [deps.readForm]  a form's fields; tests pass their own
 */
export function makeMemoryActions(host, { memory = null, memories = null, store = null, readForm = (form) => new FormData(form), now = () => Date.now(), random = Math.random, log = console }) {
    let ui = { ...BLANK };
    let tab = null;    // the Memory tab that is up: { id, memory, loading, failed, editing, asking, adding, campaigns, error }

    const onTab = (route) => route.level === 'character' && route.tab === 'memory';
    const shows = (route) => route.level === 'settings' || route.level === MEMORY_REVIEW || onTab(route);
    const settle = (patch = {}) => { if (tab) tab = { ...tab, editing: '', asking: '', adding: '', error: '', ...patch }; };

    /** Reads the character's memory for the tab; `quiet` when it is only being brought up to date. */
    async function readTab(id, quiet = false) {
        if (!memories) return;
        if (!quiet || !tab || tab.id !== id) tab = { id, memory: null, loading: true, failed: false, editing: '', asking: '', adding: '', campaigns: tab && tab.id === id ? tab.campaigns : null, error: '' };
        let read = null;
        let failed = false;
        try { read = await memories.load(id); } catch (err) {
            log.error('[Dooms World Engine] a character\'s memory could not be read', err);
            failed = true;
        }
        if (!tab || tab.id !== id) return;    // another character's tab was opened meanwhile
        tab = { ...tab, memory: read, loading: false, failed };
    }

    // A pass started or ended, or a setting changed: the screens that show it follow, unless something is being typed there.
    if (memory) {
        memory.watch(() => {
            const route = host.route();
            if (!host.isOpen() || !shows(route) || host.typing()) return;
            if (onTab(route)) {
                if (tab && !tab.editing && !tab.adding && !tab.asking) readTab(route.characterId, true).then(() => host.draw());
                return;
            }
            host.draw();
        });
    }

    /** Every campaign of every world that can be read: [{ id, world, label }], for starting a history in one. */
    async function readCampaigns() {
        const out = [];
        for (const line of store ? store.list() : []) {
            let world = null;
            try { world = await store.load(line.id); } catch (err) { log.warn('[Dooms World Engine] a world could not be read for its campaigns', err); }
            if (!world) continue;
            for (const c of world.campaigns) out.push({ id: c.id, world: world.id, label: `${displayName(world, 'Untitled world')} › ${displayName(c, 'Untitled campaign')}` });
        }
        return out.sort((a, b) => a.label.localeCompare(b.label));
    }

    /** Changes one part of the tab's character's memory, and shows it. */
    async function changePart(scope, change, place = null) {
        if (!tab || !memories || !isScope(scope)) return;
        const id = tab.id;
        try {
            const next = await memories.update(id, (m) => withPart(m, scope, change, place, now()));
            if (tab && tab.id === id) { tab = { ...tab, memory: next }; settle(); }
        } catch (err) {
            log.error('[Dooms World Engine] a character\'s memory could not be saved', err);
            if (tab && tab.id === id) tab = { ...tab, error: CANT_SAVE };
        }
        host.draw();
    }

    const yours = () => ({ by: 'you', src: {}, label: '' });
    const textOf = (form) => String(readForm(form).get('text') || '').trim();

    /** Rewords or takes out one thing a pass filed (the review screen). */
    async function review(run) {
        let ok = false;
        try { ok = await run(); } catch (err) { log.error('[Dooms World Engine] changing what memory noted failed', err); }
        ui = ok ? { ...BLANK } : { ...BLANK, error: CANT_SAVE };
        host.draw();
    }

    return {
        owns: (level) => level === MEMORY_REVIEW,

        /** What the screens show: null when there is no memory here (outside SillyTavern). */
        state: () => (memory ? { view: memory.view(), passes: memory.passes(), here: memory.here(), ui, tab } : null),

        /** Called when any screen is opened: clears what was half done, and reads a character's memory when their Memory tab is the screen. */
        entered(route) {
            ui = { ...BLANK };
            if (!onTab(route)) { tab = null; return Promise.resolve(); }
            return readTab(route.characterId).then(() => host.draw());
        },

        click(action, btn) {
            if (!action.startsWith('mem-')) return false;
            const d = btn.dataset || {};
            switch (action) {
                // Settings and the review screen
                case 'mem-toggle': if (memory) memory.set({ on: !memory.settings().on }); ui = { ...BLANK }; host.draw(); return true;
                case 'mem-run':
                    if (memory) {
                        ui = { ...BLANK };
                        memory.runNow().then((r) => {
                            if (!r.ran && (r.why === 'not-due' || r.why === 'no-chapter')) { ui = { ...BLANK, error: r.why === 'not-due' ? 'There are no messages to read yet.' : 'Open a chapter first. Memory reads the chapter that is open.' }; host.draw(); }
                        }, (err) => log.error('[Dooms World Engine] memory could not be updated', err));
                    }
                    return true;
                case 'mem-fix-open': ui = { ...BLANK, fixing: d.id || '' }; host.draw(); return true;
                case 'mem-drop-ask': ui = { ...BLANK, asking: d.id || '' }; host.draw(); return true;
                case 'mem-fix-cancel': case 'mem-drop-no': ui = { ...BLANK }; host.draw(); return true;
                case 'mem-drop-yes': if (memory) review(() => memory.drop(d.id || '')); return true;

                // A character's Memory tab
                case 'mem-edit': settle({ editing: d.key || '' }); host.draw(); return true;
                case 'mem-ask': settle({ asking: d.key || '' }); host.draw(); return true;
                case 'mem-add': settle({ adding: d.key || '' }); host.draw(); return true;
                case 'mem-edit-cancel': settle(); host.draw(); return true;
                case 'mem-part-open':
                    settle({ adding: 'part' });
                    host.draw();
                    if (tab && !tab.campaigns) {
                        const id = tab.id;
                        readCampaigns().then((list) => { if (tab && tab.id === id) { tab = { ...tab, campaigns: list }; host.draw(); } });
                    }
                    return true;
                case 'mem-fact-delete': changePart(d.scope || '', (p) => removeFact(p, d.id || '')); return true;
                case 'mem-forget': changePart(d.scope || '', (p) => removeRelation(p, d.to || '')); return true;
                default: return true;    // one of memory's, but nothing to do
            }
        },

        submit(action, form) {
            if (!action.startsWith('mem-')) return false;
            const d = form.dataset || {};
            const scope = d.scope || '';
            switch (action) {
                case 'mem-pace-save': {
                    if (!memory) return true;
                    const data = readForm(form);
                    memory.set({ every: Number(data.get('every')), read: Number(data.get('read')) });
                    ui = { ...BLANK, saved: true };
                    host.draw();
                    return true;
                }
                case 'mem-fix-save': {
                    const text = textOf(form);
                    if (!memory || !text) return true;
                    const at = (memory.passes() || []).flatMap(p => p.items).find(i => i.id === d.id);
                    if (at && at.text === text) { ui = { ...BLANK }; host.draw(); return true; }    // nothing was changed
                    review(() => memory.fix(d.id || '', text));
                    return true;
                }
                case 'mem-fact-save': { const text = textOf(form); if (text) changePart(scope, (p) => editFact(p, d.id || '', text)); return true; }
                case 'mem-fact-add': { const text = textOf(form); if (text) changePart(scope, (p) => addFacts(p, [text], yours(), now(), random).part); return true; }
                case 'mem-standing-save': changePart(scope, (p) => setStanding(p, d.to || '', textOf(form), 'you', now())); return true;
                case 'mem-between-add': { const text = textOf(form); if (text) changePart(scope, (p) => addBetween(p, d.to || '', [text], yours(), now(), random).part); return true; }
                case 'mem-relation-add': {
                    const to = String(readForm(form).get('to') || '');
                    const text = textOf(form);
                    if (isCharacterId(to) && text) changePart(scope, (p) => setStanding(p, to, text, 'you', now()));
                    return true;
                }
                case 'mem-part-add': {
                    const picked = String(readForm(form).get('scope') || '');
                    const text = textOf(form);
                    const campaign = ((tab && tab.campaigns) || []).find(k => k.id === picked);
                    if (campaign && text) changePart(picked, (p) => addFacts(p, [text], yours(), now(), random).part, { world: campaign.world, label: campaign.label });
                    return true;
                }
                default: return true;
            }
        },
    };
}
