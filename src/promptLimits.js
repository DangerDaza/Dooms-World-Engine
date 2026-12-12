/**
 * The space limits in Settings: what the section shows, and what its
 * buttons and boxes do. The saved setting's shape is in
 * src/promptSections.js.
 */

import { LIMITED, normalizeLimits, withShare, totalShare, roomOf, defaultShares } from './promptSections.js';

/**
 * @param {object} deps
 * @param {{ get(): object|undefined, set(value: object): void }} deps.prefs  the saved setting
 * @param {object|null} [deps.pipe]  src/promptPipe.js: the room there is now, the last prompt, and writing the prompts again
 */
export function makePromptLimits({ prefs, pipe = null, log = console }) {
    const limits = () => normalizeLimits(prefs.get());

    function save(next) {
        prefs.set(normalizeLimits(next));
        if (pipe) Promise.resolve(pipe.again()).catch(err => log.warn('[Dooms World Engine] the prompts were not written again after the limits changed', err));
    }

    return {
        view() {
            const now = limits();
            let context = 0;
            try { context = pipe ? pipe.space().context : 0; } catch { context = 0; }
            const room = roomOf({ ...now, on: true }, context);
            const record = pipe ? pipe.last() : null;
            const usedIn = new Map(record ? record.sections.map(s => [s.id, s.used]) : []);
            return {
                on: now.on,
                total: totalShare(now),
                context,
                hasRecord: Boolean(record),
                rows: LIMITED.map(s => ({
                    id: s.id, name: s.name, about: s.about, share: now.shares[s.id], starts: s.share,
                    room: Number.isFinite(room[s.id]) ? room[s.id] : null,
                    used: usedIn.has(s.id) ? usedIn.get(s.id) : null,
                })),
            };
        },

        /** A button. Answers whether it was one of these. */
        click(action, btn) {
            const now = limits();
            const id = (btn && btn.dataset && btn.dataset.id) || '';
            switch (action) {
                case 'limits-toggle': save({ ...now, on: !now.on }); return true;
                case 'limits-reset': save({ ...now, shares: defaultShares() }); return true;
                case 'limit-less': save(withShare(now, id, (now.shares[id] ?? 0) - 1)); return true;
                case 'limit-more': save(withShare(now, id, (now.shares[id] ?? 0) + 1)); return true;
                default: return false;
            }
        },

        /** A share typed into its box. Answers whether the input was one of these. */
        change(input) {
            if (!input || !input.dataset || input.dataset.action !== 'limit-share') return false;
            const typed = String(input.value || '').trim();
            if (typed !== '' && Number.isFinite(Number(typed))) save(withShare(limits(), input.dataset.id || '', Number(typed)));
            return true;
        },
    };
}
