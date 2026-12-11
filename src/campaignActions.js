/**
 * What the buttons on a world's campaign cards do: open the form for a new
 * campaign or an existing one, save it (name, symbol, description), and
 * delete one after asking.
 *
 * The app (src/app.js) owns the screen and hands this a small `host`.
 * Returns handlers that answer true when an action was theirs.
 */

import { addCampaign, setCampaign, remove, findCampaign } from './model.js';

/**
 * @param {object} host  { world(), setWorld(w), setUi(patch), openUi(patch), change(fn, failMessage) }
 *                       setUi adds to the screen's state; openUi starts from a blank one, closing whatever else was open.
 * @param {object} deps
 * @param {object} deps.worlds   the world store (src/store.js makeStore)
 * @param {(form: HTMLFormElement) => { get(name: string): unknown }} [deps.readForm]
 */
export function makeCampaignActions(host, { worlds, readForm = (form) => new FormData(form), now = () => Date.now() }) {
    /** What the form holds right now, so drawing it again loses nothing that was typed. */
    function typed(form) {
        if (!form) return null;
        const data = readForm(form);
        const field = (k) => String(data.get(k) ?? '');
        return { name: field('name'), icon: field('icon'), about: field('about') };
    }
    const formOf = (el) => (el && el.closest ? el.closest('form') : null);

    async function save(id, form) {
        const draft = typed(form);
        const back = { campaignForm: id || 'new', draft };
        if (!draft.name.trim()) { host.setUi({ ...back, error: 'A campaign needs a name.' }); return; }
        if (id && !findCampaign(host.world(), id)) { host.openUi({ error: 'That campaign is no longer in this world.' }); return; }
        const ok = await host.change(async () => {
            const next = id ? setCampaign(host.world(), id, draft, now()) : addCampaign(host.world(), draft, now()).world;
            host.setWorld(await worlds.save(next));
        });
        if (!ok) host.setUi(back);    // the form again, as it was typed, under the note that saving failed
    }

    async function del(id) {
        await host.change(async () => { host.setWorld(await worlds.save(remove(host.world(), [id], now()))); });
    }

    return {
        /** A button was pressed. */
        click(action, btn) {
            const id = (btn && btn.dataset && btn.dataset.id) || '';
            switch (action) {
                case 'campaign-new': host.openUi({ campaignForm: 'new' }); return true;
                case 'campaign-edit': host.openUi({ campaignForm: id }); return true;
                case 'campaign-cancel': host.openUi({}); return true;
                case 'campaign-delete-ask': host.setUi({ confirming: id, draft: typed(formOf(btn)), error: '' }); return true;
                case 'campaign-delete-no': host.setUi({ confirming: '', draft: typed(formOf(btn)) }); return true;
                case 'campaign-delete-yes': del(id); return true;
                default: return false;
            }
        },
        /** A form was sent. */
        submit(action, form) {
            if (action !== 'campaign-save') return false;
            save((form.dataset && form.dataset.id) || '', form);
            return true;
        },
    };
}
