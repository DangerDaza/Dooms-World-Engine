/**
 * What the versions strip's buttons do (src/versionScreens.js): making a
 * campaign's version of a character and removing one. It also keeps the
 * list of every campaign a version can be for, read from the worlds'
 * files, which the import from DES uses too.
 *
 * The app (src/app.js) owns the screen and hands this a small `host`.
 */

import { findCharacter } from './library.js';
import { addVersion, removeVersion, versionOf, unusedFiles, placesIn, placeOf } from './versions.js';
import { removalOf } from './versionScreens.js';

/**
 * @param {object} host  { library(), setLibrary(l), setUi(patch), showUi(patch), change(fn), go(route), route() }
 * @param {object} deps
 * @param {object} deps.store        worlds (src/store.js makeStore)
 * @param {object} deps.characters   the library store
 */
export function makeVersionActions(host, { store, characters, now = () => Date.now(), log = console }) {
    let view = { ready: false, places: [], unread: 0 };
    let reading = null;

    /**
     * Reads every world for its campaigns. A world that can't be read is
     * counted and its campaigns left out, never guessed at. Answers
     * whether the list changed, so the screen is only drawn again for
     * something new.
     */
    async function readPlaces() {
        const worlds = [];
        let unread = 0;
        for (const entry of store.list()) {
            try {
                const world = await store.load(entry.id);
                if (world) worlds.push(world); else unread++;
            } catch (err) {
                log.warn('[Dooms World Engine] a world was not read for its campaigns', err);
                unread++;
            }
        }
        const next = { ready: true, places: placesIn(worlds), unread };
        const changed = JSON.stringify(next) !== JSON.stringify(view);
        view = next;
        return changed;
    }

    /** One read at a time; a second asker waits for the first. */
    function refresh() {
        if (!reading) reading = readPlaces().finally(() => { reading = null; });
        return reading;
    }

    async function add(id, form) {
        const data = new FormData(form);
        const campaign = String(data.get('campaign') || '');
        const place = placeOf(view.places, campaign);
        if (!place) { host.setUi({ error: 'Pick the campaign the new version is for.' }); return; }
        const tab = (host.route() || {}).tab;
        let made = false;
        await host.change(async () => {
            const next = addVersion(host.library(), id, { campaign, world: place.world, from: String(data.get('from') || '') }, now());
            if (next === host.library()) return;
            host.setLibrary(await characters.save(next));
            made = true;
        });
        if (made) host.go({ level: 'character', characterId: id, ...(tab ? { tab } : {}), version: campaign });
    }

    async function remove(id, campaign) {
        const version = versionOf(findCharacter(host.library(), id), campaign);
        if (!version) return;
        const files = [version.portrait, ...Object.values(version.expressions)];
        const tab = (host.route() || {}).tab;
        const ok = await host.change(async () => { host.setLibrary(await characters.save(removeVersion(host.library(), id, campaign, now()))); });
        if (!ok) return;
        for (const file of unusedFiles(host.library(), files)) characters.removeFile(file).catch(err => log.warn('[Dooms World Engine] old picture not removed', err));
        host.go({ level: 'character', characterId: id, ...(tab ? { tab } : {}) });
    }

    return {
        /** { ready, places, unread } for the screens. */
        view: () => view,

        /** Every campaign a version can be for, read afresh: [{ world, worldName, campaign, campaignName, icon }]. */
        async places() { await refresh(); return view.places; },

        /** Called when a Characters screen is opened. Answers (later) whether there is something new to draw. */
        entered(route) {
            return ['characters', 'character', 'import'].includes(route.level) ? refresh() : Promise.resolve(false);
        },

        click(action, btn) {
            switch (action) {
                case 'version-add-open': host.showUi({ versionForm: true }); return true;
                case 'version-add-cancel': host.showUi({}); return true;
                case 'version-remove-ask': host.showUi({ confirming: removalOf(btn.dataset.version || '') }); return true;
                case 'version-remove-yes': remove(btn.dataset.id || '', btn.dataset.version || ''); return true;
                default: return false;
            }
        },

        submit(action, form) {
            if (action !== 'version-add') return false;
            add(form.dataset.id || '', form);
            return true;
        },
    };
}
