/**
 * The app: which screen is up, and what each button does.
 * Talks to the store for worlds and to the shell for the full-screen view.
 */

import { makeWorld, addCampaign, addStory, rename, remove, setAbout, findCampaign } from './model.js';
import { addCharacter, updateCharacter, removeCharacter, findCharacter, portraitFileName } from './library.js';
import { renderScreen } from './screens.js';

const BLANK_UI = { adding: false, renaming: '', confirming: '', error: '', saved: false, busyPortrait: false, editingAbout: false, starting: false, draft: null, busy: false };

/**
 * @param {object} deps
 * @param {object} deps.store         worlds (src/store.js makeStore)
 * @param {object} deps.characters    the character library (makeLibraryStore)
 * @param {object} deps.shell         the full-screen view (src/shell.js)
 * @param {(file: File) => Promise<{type: string, base64: string}>} [deps.readPortrait]  picture file to portrait
 * @param {object} [deps.play]        starting and entering chapters (src/play.js)
 */
export function makeApp({ store, characters, shell, readPortrait, play = null, now = () => Date.now(), log = console }) {
    let route = { level: 'worlds' };
    let ui = { ...BLANK_UI };
    let world = null;
    let library = null;
    let busy = false;

    const root = () => shell.root();

    function draw() {
        const el = root();
        if (!el) return;
        el.innerHTML = renderScreen(route, { worlds: store.list(), world, library, ui, now: now() });
        const focus = el.querySelector('[autofocus]');
        if (focus) focus.focus();
    }

    async function go(next) {
        route = next;
        ui = { ...BLANK_UI };
        if (route.level === 'worlds') { world = null; draw(); return; }
        if (route.level === 'characters' || route.level === 'character') {
            if (!library) { draw(); await loadLibrary(); }
            draw();
            return;
        }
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
        if (route.level === 'story' && !library) { draw(); await loadLibrary(); }
        draw();
    }

    async function loadLibrary() {
        try { library = await characters.load(); return true; } catch (err) {
            log.error('[Dooms World Engine] loading the character library failed', err);
            ui.error = 'The character library could not be loaded. Nothing was changed; try again.';
            return false;
        }
    }

    /** Runs a change to the world (or the list), saves it, and redraws. */
    async function change(fn, failMessage = 'That change could not be saved. Nothing was lost; try again.') {
        if (busy) return;
        busy = true;
        try {
            await fn();
            ui = { ...BLANK_UI };
        } catch (err) {
            log.error('[Dooms World Engine] saving failed', err);
            ui = { ...BLANK_UI, error: err && err.pictureError ? 'That picture could not be read. Try a PNG, JPEG or WebP file.' : failMessage };
        } finally {
            busy = false;
            draw();
        }
    }

    /** The path model.js uses for an item on the current screen: [] world, [campaignId], [campaignId, storyId]. */
    const pathOf = (id) => (route.level === 'world' ? [id] : route.level === 'campaign' ? [route.campaignId, id] : []);

    async function add(name, kind = 'npc') {
        if (route.level === 'characters') {
            let made = null;
            await change(async () => {
                const r = addCharacter(library, { name, kind }, now());
                library = await characters.save(r.library);
                made = r.character;
            });
            if (made) go({ level: 'character', characterId: made.id });
            return;
        }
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

    async function saveCharacter(id, form) {
        const data = new FormData(form);
        await change(async () => {
            library = await characters.save(updateCharacter(library, id, {
                name: String(data.get('name') || ''),
                kind: String(data.get('kind') || 'npc'),
                pronouns: String(data.get('pronouns') || ''),
                color: String(data.get('color') || ''),
                description: String(data.get('description') || ''),
            }, now()));
        });
        if (!ui.error) { ui.saved = true; draw(); }
    }

    async function setPortrait(id, file) {
        const old = (findCharacter(library, id) || {}).portrait || '';
        ui = { ...BLANK_UI, busyPortrait: true };
        draw();
        await change(async () => {
            let pic;
            try { pic = await readPortrait(file); } catch (err) { err.pictureError = true; throw err; }
            const name = portraitFileName(id, pic.type, now());
            if (!name) throw new Error('Unsupported picture type');
            await characters.savePortrait(name, pic.base64);
            library = await characters.save(updateCharacter(library, id, { portrait: name }, now()));
        });
        if (!ui.error && old) characters.removeFile(old).catch(err => log.warn('[Dooms World Engine] old portrait not removed', err));
    }

    async function clearPortrait(id) {
        const old = (findCharacter(library, id) || {}).portrait || '';
        await change(async () => { library = await characters.save(updateCharacter(library, id, { portrait: '' }, now())); });
        if (!ui.error && old) characters.removeFile(old).catch(err => log.warn('[Dooms World Engine] old portrait not removed', err));
    }

    async function deleteCharacter(id) {
        const old = (findCharacter(library, id) || {}).portrait || '';
        await change(async () => { library = await characters.save(removeCharacter(library, id)); });
        if (!ui.error) {
            if (old) characters.removeFile(old).catch(err => log.warn('[Dooms World Engine] portrait not removed', err));
            go({ level: 'characters' });
        }
    }

    /** The path setAbout uses for the level on screen. */
    const herePath = () => (route.level === 'campaign' ? [route.campaignId] : route.level === 'story' ? [route.campaignId, route.storyId] : []);

    async function saveAbout(about) {
        await change(async () => { world = await store.save(setAbout(world, herePath(), about, now())); });
    }

    async function openStart() {
        ui = { ...BLANK_UI, starting: true };
        if (!library) { draw(); await loadLibrary(); }
        draw();
    }

    /** Reads the start form, starts the chapter, and opens its chat. */
    async function startChapter(form) {
        if (busy) return;
        const data = new FormData(form);
        const draft = {
            title: String(data.get('title') || '').trim(),
            players: data.getAll('players').map(String),
            openingId: String(data.get('openingId') || 'new'),
            opening: String(data.get('opening') || ''),
            keepOpening: data.get('keepOpening') != null,
        };
        const stay = (error) => { ui = { ...BLANK_UI, starting: true, draft, error }; draw(); };
        if (!play) { stay('Chapters can only be started inside SillyTavern.'); return; }
        if (!draft.players.length) { stay('Pick at least one player character.'); return; }
        const reused = draft.openingId !== 'new' ? world.openings.find(o => o.id === draft.openingId) : null;
        busy = true;
        ui = { ...BLANK_UI, starting: true, draft, busy: true };
        draw();
        let made = null;
        try {
            const r = await play.start(world, route.campaignId, route.storyId, {
                title: draft.title,
                playerIds: draft.players,
                opening: reused ? reused.text : draft.opening,
                keepOpening: !reused && draft.keepOpening,
            });
            world = r.world;
            made = r.chapter;
            await play.enter(world, made.id);
            busy = false;
            ui = { ...BLANK_UI };
            shell.hide();
        } catch (err) {
            busy = false;
            log.error('[Dooms World Engine] starting a chapter failed', err);
            if (made) { ui = { ...BLANK_UI, error: 'The chapter was made, but its chat could not be opened. Tap it below to try again.' }; draw(); } else stay('The chapter could not be started. Nothing was saved; try again.');
        }
    }

    async function enterChapter(id) {
        if (busy) return;
        if (!play) { ui = { ...BLANK_UI, error: 'Chapters can only be opened inside SillyTavern.' }; draw(); return; }
        busy = true;
        try {
            await play.enter(world, id);
            ui = { ...BLANK_UI };
            shell.hide();
        } catch (err) {
            log.error('[Dooms World Engine] opening a chapter failed', err);
            ui = { ...BLANK_UI, error: 'That chapter\'s chat could not be opened. It may have been deleted in SillyTavern.' };
            draw();
        } finally {
            busy = false;
        }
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
            case 'add-open': ui = { ...BLANK_UI, adding: btn.dataset.kind || true }; draw(); break;
            case 'add-cancel': case 'rename-cancel': case 'delete-no': ui = { ...BLANK_UI }; draw(); break;
            case 'rename-open': ui = { ...BLANK_UI, renaming: id }; draw(); break;
            case 'delete-ask': ui = { ...BLANK_UI, confirming: id }; draw(); break;
            case 'delete-yes': deleteItem(id); break;
            case 'char-delete-yes': deleteCharacter(id); break;
            case 'char-portrait-remove': clearPortrait(id); break;
            case 'about-open': ui = { ...BLANK_UI, editingAbout: true }; draw(); break;
            case 'about-cancel': case 'start-cancel': ui = { ...BLANK_UI }; draw(); break;
            case 'start-open': openStart(); break;
            case 'chapter-enter': enterChapter(id); break;
            default: break;
        }
    }

    function onSubmit(e) {
        const form = e.target.closest('form[data-action]');
        if (!form) return;
        e.preventDefault();
        if (form.dataset.action === 'about-save') { saveAbout(String(new FormData(form).get('about') || '')); return; }
        if (form.dataset.action === 'chapter-start') { startChapter(form); return; }
        const name = String(new FormData(form).get('name') || '').trim();
        if (!name) return;
        if (form.dataset.action === 'char-save') { saveCharacter(form.dataset.id, form); return; }
        if (form.dataset.action === 'add-save') add(name, String(new FormData(form).get('kind') || 'npc'));
        else if (form.dataset.action === 'rename-save') renameItem(form.dataset.id, name);
    }

    function onChange(e) {
        const input = e.target.closest('input[type=file][data-action="char-portrait"]');
        if (input && input.files && input.files[0]) setPortrait(input.dataset.id, input.files[0]);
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
                el.addEventListener('change', onChange);
                el.dataset.wired = '1';
            }
            draw();
        },
        go,
        state: () => ({ route, ui, world, nameOf }),
    };
}
