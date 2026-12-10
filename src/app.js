/**
 * The app: which screen is up, and what each button does.
 * Talks to the store for worlds and to the shell for the full-screen view.
 */

import { makeWorld, addCampaign, addStory, rename, remove, findCampaign } from './model.js';
import { renderScreen } from './screens.js';

const BLANK_UI = { adding: false, renaming: '', confirming: '', error: '' };

export function makeApp({ store, shell, now = () => Date.now(), log = console }) {
    let route = { level: 'worlds' };
    let ui = { ...BLANK_UI };
    let world = null;
    let busy = false;

    const root = () => shell.root();

    function draw() {
        const el = root();
        if (!el) return;
        el.innerHTML = renderScreen(route, { worlds: store.list(), world, ui, now: now() });
        const focus = el.querySelector('[autofocus]');
        if (focus) focus.focus();
    }

    async function go(next) {
        route = next;
        ui = { ...BLANK_UI };
        if (route.level === 'worlds') { world = null; draw(); return; }
        if (!world || world.id !== route.worldId) {
            world = null;
            draw();
            try {
                world = await store.load(route.worldId);
                if (!world) ui.error = 'This world\'s file could not be read. It may have been moved or deleted.';
            } catch (err) {
                log.error('[Dooms World Engine] loading a world failed', err);
                ui.error = 'This world could not be loaded. Check the connection to SillyTavern and try again.';
            }
        }
        draw();
    }

    /** Runs a change to the world (or the list), saves it, and redraws. */
    async function change(fn) {
        if (busy) return;
        busy = true;
        try {
            await fn();
            ui = { ...BLANK_UI };
        } catch (err) {
            log.error('[Dooms World Engine] saving failed', err);
            ui = { ...BLANK_UI, error: 'That change could not be saved. Nothing was lost; try again.' };
        } finally {
            busy = false;
            draw();
        }
    }

    /** The path model.js uses for an item on the current screen: [] world, [campaignId], [campaignId, storyId]. */
    const pathOf = (id) => (route.level === 'world' ? [id] : route.level === 'campaign' ? [route.campaignId, id] : []);

    async function add(name) {
        await change(async () => {
            if (route.level === 'worlds') {
                const made = makeWorld(name, now());
                await store.save(made);
            } else if (route.level === 'world') {
                world = await store.save(addCampaign(world, name, now()).world);
            } else if (route.level === 'campaign') {
                const r = addStory(world, route.campaignId, name, now());
                if (r) world = await store.save(r.world);
            }
        });
    }

    async function renameItem(id, name) {
        await change(async () => {
            if (route.level === 'worlds') {
                const w = await store.load(id);
                if (w) await store.save(rename(w, [], name, now()));
            } else {
                world = await store.save(rename(world, pathOf(id), name, now()));
            }
        });
    }

    async function deleteItem(id) {
        await change(async () => {
            if (route.level === 'worlds') await store.remove(id);
            else world = await store.save(remove(world, pathOf(id), now()));
        });
    }

    function nameOf(id) {
        if (route.level === 'worlds') return (store.list().find(w => w.id === id) || {}).name || '';
        if (route.level === 'world') return (findCampaign(world, id) || {}).name || '';
        const c = findCampaign(world, route.campaignId);
        return ((c && c.stories.find(s => s.id === id)) || {}).name || '';
    }

    function onClick(e) {
        const btn = e.target.closest('[data-action]');
        if (!btn || btn.tagName === 'FORM') return;
        const id = btn.dataset.id || '';
        switch (btn.dataset.action) {
            case 'close': shell.hide(); break;
            case 'go': go(JSON.parse(btn.dataset.route)); break;
            case 'add-open': ui = { ...BLANK_UI, adding: true }; draw(); break;
            case 'add-cancel': case 'rename-cancel': case 'delete-no': ui = { ...BLANK_UI }; draw(); break;
            case 'rename-open': ui = { ...BLANK_UI, renaming: id }; draw(); break;
            case 'delete-ask': ui = { ...BLANK_UI, confirming: id }; draw(); break;
            case 'delete-yes': deleteItem(id); break;
            default: break;
        }
    }

    function onSubmit(e) {
        const form = e.target.closest('form[data-action]');
        if (!form) return;
        e.preventDefault();
        const name = String(new FormData(form).get('name') || '').trim();
        if (!name) return;
        if (form.dataset.action === 'add-save') add(name);
        else if (form.dataset.action === 'rename-save') renameItem(form.dataset.id, name);
    }

    function onKey(e) {
        if (e.key === 'Escape' && e.target.closest && e.target.closest('.dwe-add-form')) {
            e.preventDefault();
            ui = { ...BLANK_UI };
            draw();
        }
    }

    return {
        open() {
            const el = shell.show();
            if (!el.dataset.wired) {
                el.addEventListener('click', onClick);
                el.addEventListener('submit', onSubmit);
                el.addEventListener('keydown', onKey);
                el.dataset.wired = '1';
            }
            draw();
        },
        go,
        state: () => ({ route, ui, world, nameOf }),
    };
}
