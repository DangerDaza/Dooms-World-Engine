/**
 * Image generation: what its buttons and boxes do.
 *
 *   - The Image generation page of Settings (src/imageScreens.js): each
 *     box is a choice saved as soon as it is left (`change`), Test looks
 *     at the source without making a picture, "Draw a test picture" makes
 *     one and only shows it, "Paste a workflow" keeps one in
 *     SillyTavern's own workflow store, and "Copy DES's image settings"
 *     shows what Doom's Enhancement Suite keeps for pictures and then
 *     brings it (src/imagesFromDes.js). src/settings.js hands these on.
 *   - A character's page in the Workshop (`portrait`, which
 *     src/workshop.js hands on with a small bag of its own): "Generate
 *     picture" draws from the Appearance and LoRAs boxes as they stand,
 *     saved or not; the new picture is shown first and becomes the
 *     character's only when "Use this picture" is pressed; "Write it for
 *     me" has the model write the Appearance box, and saves it at once.
 *
 * One picture is made at a time, whoever asked. A picture that is done
 * is kept here, in memory, until it is used, discarded or replaced, so
 * leaving the page while it is drawn loses nothing; closing SillyTavern's
 * tab does (a picture is not carried on by the server part).
 *
 * Nothing here redraws a screen when something arrives by itself: only
 * the part of the page it belongs to is put in again (src/imagePage.js).
 */

import { normalizeImagePrefs, withChoice, layOver, lorasFromText, lorasToText, portraitRequest, sampleRequest, problemOf } from './imageGen.js';
import { lookRequest, readLook } from './imageWriter.js';
import { desImages, linesOf, withModels, notBrought, workflowLine, broughtWords } from './imagesFromDes.js';
import { owedLoras, fillLoras } from './desImport.js';
import { statusPart, testPart, testedPart, workflowPart, pastePart, samplePart, needsPart, desPart } from './imageScreens.js';
import { portraitBlock } from './characterScreens.js';
import { imagePage } from './imagePage.js';
import { plural } from './words.js';

const PARTS = { status: statusPart, test: testPart, tested: testedPart, workflow: workflowPart, paste: pastePart, sample: samplePart, needs: needsPart, des: desPart };
const SHUT = Object.freeze({ open: false, name: '', text: '', error: '', busy: false });
const pageUrls = { make: (blob) => URL.createObjectURL(blob), drop: (url) => URL.revokeObjectURL(url) };
const pageClock = { every: (fn, ms) => setInterval(fn, ms), stop: (t) => clearInterval(t) };

/** What became of the LoRAs a picture asked for, in a sentence; '' when it asked for none. */
export function loraNote(loras, prefs) {
    const { wanted = 0, placed = 0 } = loras || {};
    if (!wanted) return '';
    if (normalizeImagePrefs(prefs).source !== 'comfy') return `${plural(wanted, 'LoRA')} ${wanted === 1 ? 'was' : 'were'} left out: LoRAs are only used when pictures come from ComfyUI.`;
    if (placed >= wanted) return `${plural(placed, 'LoRA')} went into it.`;
    return `The workflow has no model loader a LoRA can follow, so ${plural(wanted - placed, 'LoRA')} ${wanted - placed === 1 ? 'was' : 'were'} left out.`;
}

/** A choice as its box shows it once kept. */
function shownAs(prefs, name) {
    const [part, field] = String(name).split('.');
    if (field === 'loras') return lorasToText(prefs[part].loras);
    const value = field ? prefs[part][field] : prefs[part];
    return String(value ?? '');
}

/**
 * @param {object} deps
 * @param {{ get(): any, set(v: any): void }} deps.prefs  `images` in the settings
 * @param {object|null} deps.sources   src/imageSources.js, or null outside SillyTavern (nothing is shown then)
 * @param {((request: object) => Promise<string>)|null} [deps.ask]  asks the model outside the chat (`st.ask`), for "Write it for me"
 * @param {{ settings(): object|null, read(): object|null }|null} [deps.des]  what Doom's Enhancement Suite keeps in this SillyTavern, only ever read: its settings as they are, and its characters (src/desImport.js `readDes`)
 * @param {{ load(): Promise<object>, save(library: object): Promise<object> }|null} [deps.characters]  the library store, for the LoRAs DES keeps for characters who are here with none
 * @param {(library: object) => void} [deps.libraryChanged]  told the library as saved, so nothing holds an older copy
 * @param {() => Element|null} [deps.root]  the app's root element, for the parts put in again
 * @param {object} [deps.page]   src/imagePage.js
 * @param {{ make(blob: Blob): string, drop(url: string): void }} [deps.urls]  an address for a picture held in memory
 */
export function makeImages({ prefs, sources = null, ask = null, des = null, characters = null, libraryChanged = () => {}, root = () => null, page = imagePage, urls = pageUrls, clock = pageClock, now = () => Date.now(), log = console }) {
    let workflows = null;      // the names SillyTavern keeps, once asked
    let listing = false;
    let listFailed = false;
    let test = null;           // { busy, ok, words }
    let seen = null;           // the chosen workflow as last looked at: { name, kind, asks, named }
    let fromDes = null;        // how "Copy DES's image settings" stands: { state, … } (src/imageScreens.js `desPart`)
    let paste = SHUT;
    let sample = { url: '', error: '', note: '' };
    let job = null;            // the picture being made: { kind, id, v, since, handle }
    let made = null;           // a portrait made and not yet used: { id, v, blob, url, note, saving }
    let flaw = null;           // what went wrong with a portrait: { id, v, words }
    let ticking = null;
    let writing = false;
    let shop = null;           // the Workshop's bag, as last handed over

    const get = () => normalizeImagePrefs(prefs.get());
    const set = (next) => prefs.set(normalizeImagePrefs(next));
    const facts = () => (sources ? sources.facts() : { sdReady: false, sdService: '' });

    const view = () => (sources ? {
        prefs: get(), facts: facts(), canWrite: !!ask,
        workflows, listing, listFailed, test, paste, sample, seen,
        des: des && des.settings() ? (fromDes || { state: 'idle' }) : null,
        job: job ? { kind: job.kind, id: job.id, v: job.v, since: job.since } : null,
        made: made ? { id: made.id, v: made.v, url: made.url, note: made.note, saving: made.saving } : null,
        flaw,
        now: now(),
    } : null);

    const wordsOf = (err, what = 'The picture could not be made') => {
        if (err && err.said) return err.message;
        log.warn(`[Dooms World Engine] ${what}`, err);
        return `${what}. Check the connection to SillyTavern and try again.`;
    };

    /** Puts parts of the Image generation page in again, where it is up. */
    function show(...names) {
        const el = root();
        const v = view();
        if (!el || !v) return;
        for (const name of names) page.swap(el, name, PARTS[name](v));
    }

    /** Puts the picture block of the character on the screen in again, where a character's sheet is up. */
    function showPortrait() {
        if (!shop) return;
        const r = shop.route() || {};
        if (r.level !== 'character') return;
        const v = shop.staged(r.characterId);
        const c = shop.find(r.characterId, v);
        if (c) page.swap(shop.root(), 'portrait', portraitBlock(c, {}, view(), v, (shop.find(r.characterId, '') || {}).portrait || ''));
    }

    const refresh = () => { show('sample'); showPortrait(); };

    // ─── One picture at a time ─────────────────────────────────────────────

    /** Starts on a picture and answers { result } or { error } once it is over, never throwing. */
    function begin(kind, request, { id = '', v = '' } = {}) {
        const handle = sources.start(get(), request);
        const mine = { kind, id, v, since: now(), handle };
        job = mine;
        ticking = clock.every(() => page.clock(root(), Math.max(0, Math.round((now() - mine.since) / 1000))), 1000);
        const over = (out) => {
            if (job === mine) { job = null; clock.stop(ticking); ticking = null; }
            return out;
        };
        return handle.done.then(result => over({ result }), error => over({ error }));
    }

    function stop() {
        if (job) job.handle.stop();
    }

    async function drawSample() {
        if (job || !sources) return;
        sample = { ...sample, error: '' };
        const used = get();
        const out = begin('sample', sampleRequest(used));
        refresh();
        const { result, error } = await out;
        if (error) sample = { ...sample, error: error.stopped ? '' : wordsOf(error) };
        else {
            if (sample.url) urls.drop(sample.url);
            sample = { url: urls.make(result.picture), error: '', note: loraNote(result.loras, used) };
        }
        refresh();
    }

    function dropMade() {
        if (made) urls.drop(made.url);
        made = null;
    }

    /** "Generate picture" (and "Try again"): draws from the sheet as it stands on the page, saved or not. */
    async function makePortrait(btn) {
        if (job || !sources) return;
        const id = btn.dataset.id || '';
        const v = shop.staged(id);
        const c = shop.find(id, v);
        if (!c) return;
        const sheet = page.sheetOf(btn);
        const used = get();
        const request = portraitRequest(used, { appearance: sheet ? sheet.appearance : c.appearance, loras: sheet ? lorasFromText(sheet.loras) : c.loras });
        const problem = request.problem || problemOf(used, facts());
        if (problem) {
            flaw = { id, v, words: request.problem ? problem : `${problem} Pictures are set up on the Image generation page in Settings.` };
            showPortrait();
            return;
        }
        flaw = null;
        const out = begin('portrait', request, { id, v });
        refresh();
        const { result, error } = await out;
        if (error) {
            if (!error.stopped) flaw = { id, v, words: wordsOf(error) };
        } else {
            dropMade();
            made = { id, v, blob: result.picture, url: urls.make(result.picture), note: loraNote(result.loras, used), saving: false };
        }
        refresh();
    }

    /** "Use this picture": the new picture becomes the character's, on the version it was made for. What is typed in the sheet stays. */
    async function keepPortrait(btn) {
        const id = btn.dataset.id || '';
        const mine = made;
        if (!mine || mine.saving || mine.id !== id || mine.v !== shop.staged(id)) return;
        made = { ...mine, saving: true };
        flaw = null;
        showPortrait();
        const was = page.typed(shop.root());
        const ok = await shop.keep(id, mine.v, mine.blob, () => { if (made && made.blob === mine.blob) dropMade(); });
        page.putTyped(shop.root(), was);
        if (!ok && made && made.blob === mine.blob) { made = { ...made, saving: false }; showPortrait(); }
    }

    function discardPortrait(btn) {
        const id = btn.dataset.id || '';
        if (!made || made.saving || made.id !== id) return;
        dropMade();
        flaw = null;
        showPortrait();
    }

    /**
     * "Write it for me": the model writes the Appearance box, from the sheet as it stands, and what it wrote is saved
     * at once to the version it was asked on (Dazia, 22 Dec 2026: it was lost on leaving the page). Only the Appearance
     * is saved; anything else typed on the sheet waits for Save, and the page is not drawn again.
     */
    async function writeLook(btn) {
        const spot = page.spotOf(btn);
        if (!spot || writing) return;
        if (!ask) { page.say(spot, 'Writing one needs SillyTavern, connected to a model.', true); return; }
        const id = btn.dataset.id || '';
        const v = shop.staged(id);
        const c = shop.find(id, v) || {};
        const was = c.appearance || '';
        const bag = shop;
        const sheet = page.sheetOf(btn) || {};
        writing = true;
        page.setWriting(spot, true);
        let written = '';
        let failed = false;
        try {
            written = readLook(await ask(lookRequest({
                name: sheet.name ?? c.name,
                pronouns: sheet.pronouns ?? c.pronouns,
                description: sheet.description ?? c.description,
                notes: page.textOf(spot),
            })));
        } catch (err) {
            failed = true;
            log.warn('[Dooms World Engine] writing a character\'s look failed', err);
        }
        writing = false;
        const there = page.isThere(spot);
        if (there) page.setWriting(spot, false);
        if (failed || !written) {
            if (!there) return;
            if (failed) page.say(spot, 'The model could not be asked. Check that SillyTavern is connected to one, then try again. Nothing in the box was changed.', true);
            else page.say(spot, 'The model wrote nothing. Try again. Nothing in the box was changed.', true);
            return;
        }
        if (there) page.put(spot, written);
        // A page left while the model wrote still gets what it wrote, unless the Appearance was saved otherwise meanwhile.
        else if (((bag.find(id, v) || {}).appearance || '') !== was) return;
        const saved = bag.saveLook ? await bag.saveLook(id, v, written) : false;
        if (there && page.isThere(spot)) page.said(spot, saved);
    }

    /** "Put back what I had" (or what was written): the box swaps back, and what it now holds is saved, as writing it was. */
    async function swapLook(btn) {
        const spot = page.spotOf(btn);
        if (!spot || writing) return;
        if (!page.swapBack(spot)) return;
        const id = btn.dataset.id || (spot.write && spot.write.dataset ? spot.write.dataset.id : '') || '';    // the undo button carries no id: its row's "Write it for me" does
        const bag = shop;
        const saved = bag.saveLook ? await bag.saveLook(id, bag.staged(id), page.textOf(spot)) : false;
        if (page.isThere(spot)) page.said(spot, saved, true);
    }

    // ─── The Image generation page ─────────────────────────────────────────

    async function list() {
        if (listing || !sources) return;
        listing = true;
        listFailed = false;
        show('workflow');
        try { workflows = await sources.workflows(); } catch (err) { listFailed = true; log.warn('[Dooms World Engine] SillyTavern\'s ComfyUI workflows could not be listed', err); }
        listing = false;
        show('workflow');
    }

    async function runTest() {
        if (!sources || (test && test.busy)) return;
        test = { busy: true, ok: false, words: '' };
        show('test');
        let found;
        try { found = await sources.test(get()); } catch (err) { found = { ok: false, words: wordsOf(err, 'The test could not be run'), workflows: null }; }
        test = { busy: false, ok: !!found.ok, words: found.words };
        if (found.workflows) { workflows = found.workflows; listFailed = false; }
        if (found.seen && found.seen.name === get().comfy.workflow) seen = found.seen;
        show('test', 'workflow', 'status', 'needs');
    }

    /**
     * Looks at the workflow that is chosen, so the page can say what it needs of the Model, CLIP and VAE boxes
     * (which model files it names for itself, which it asks for). One that can't be read says nothing: the Test does.
     */
    async function lookAtWorkflow() {
        const chosen = () => (get().source === 'comfy' ? get().comfy.workflow : '');
        const name = chosen();
        if (!sources || !name) { seen = null; show('needs'); return; }
        if (seen && seen.name === name) { show('needs'); return; }
        seen = null;
        show('needs');
        let found = null;
        try { found = await sources.look(name); } catch (err) { if (!(err && err.said)) log.warn('[Dooms World Engine] the chosen ComfyUI workflow could not be looked at', err); }
        if (chosen() !== name) return;    // another was chosen meanwhile
        seen = found;
        show('needs');
    }

    // ─── "Copy DES's image settings" ───────────────────────────────────────

    const desBusy = () => !!fromDes && ['looking', 'bringing'].includes(fromDes.state);
    /** DES's image settings as they are kept now: { raw, part }, each null when there is none. */
    const desNow = () => { const raw = des ? des.settings() : null; return { raw, part: raw ? desImages(raw) : null }; };

    /** The button: reads what DES keeps for pictures and shows it against what is here. Nothing is changed. */
    async function lookAtDes() {
        if (!des || desBusy()) return;
        const { raw, part } = desNow();
        if (!part) {
            fromDes = { state: 'none', words: raw ? 'DES keeps no image settings in this SillyTavern yet. Open its Image Generation page there once, and it will.' : 'Doom\'s Enhancement Suite\'s settings were not found in this SillyTavern.' };
            show('des');
            return;
        }
        const mine = fromDes = { state: 'looking' };
        show('des');
        const after = layOver(get(), part);
        // The workflow DES uses is one of SillyTavern's own: it is looked at, so what it needs can be said before anything is brought.
        let theirs = null;
        let problem = '';
        if (sources && part.comfy && part.comfy.workflow) {
            const name = after.comfy.workflow;
            try {
                if ((await sources.workflows()).includes(name)) theirs = await sources.look(name);
                else problem = `SillyTavern keeps no workflow called "${name.replace(/\.json$/i, '')}", though DES names it. The name is brought as it is, and no picture can be made until that workflow is pasted in again or another is chosen.`;
            } catch (err) { log.warn('[Dooms World Engine] the workflow DES uses could not be looked at', err); }
        }
        let loras = 0;
        try {
            const found = characters && des.read ? des.read() : null;
            if (found) loras = owedLoras(await characters.load(), found).length;
        } catch (err) { log.warn('[Dooms World Engine] the LoRAs DES keeps for characters could not be counted', err); }
        if (fromDes !== mine) return;
        const lines = linesOf(part, get(), theirs);
        const whole = layOver(get(), withModels(part, get(), theirs));    // as it would stand here, the names DES's workflow gives the empty boxes included
        fromDes = { state: 'shown', lines, seen: theirs, workflow: workflowLine(part, { seen: theirs, problem, comfy: whole.comfy }), loras, notes: notBrought(raw, { models: lines.some(l => l.from === 'workflow' && !l.same) }) };
        show('des');
    }

    /** DES's LoRAs for the characters who are here with none. Answers how many gained some; nobody else is touched. */
    async function bringLoras() {
        const found = characters && des && des.read ? des.read() : null;
        if (!found) return 0;
        const { library, filled } = fillLoras(await characters.load(), found);
        if (!filled) return 0;
        libraryChanged(await characters.save(library));
        return filled;
    }

    /**
     * "Use these here": DES's image settings as it keeps them at this moment are laid over the choices here, the LoRAs
     * filled in, and the source tested at once, so the page says whether what was brought can draw. DES is only read.
     */
    async function useDes(draw) {
        if (!fromDes || fromDes.state !== 'shown') return;
        const { part } = desNow();
        if (!part) { fromDes = { state: 'failed', words: 'DES\'s image settings are no longer there to bring. Nothing was changed.' }; show('des'); return; }
        // The names read out of DES's workflow go with it only while that is still the workflow DES names
        const seenThen = fromDes.seen && fromDes.seen.name === layOver(get(), part).comfy.workflow ? fromDes.seen : null;
        const changed = linesOf(part, get(), seenThen).filter(l => !l.same).length;
        set(layOver(get(), withModels(part, get(), seenThen)));
        test = null;
        seen = null;
        workflows = null;
        const mine = fromDes = { ...fromDes, state: 'bringing' };
        draw();    // the boxes hold what was brought
        let loras = 0;
        let missed = false;
        try { loras = await bringLoras(); } catch (err) { missed = true; log.warn('[Dooms World Engine] the LoRAs DES keeps for characters were not filled in', err); }
        if (fromDes !== mine) return;
        fromDes = { state: 'done', words: `${broughtWords({ changed, loras })}${missed ? ' The characters\' LoRAs could not be filled in, because the character library could not be saved: press the button again to try once more.' : ''}` };
        show('des');
        runTest();
    }

    async function keepPasted(form) {
        if (!sources || paste.busy) return;
        const typed = page.pasteOf(form);
        paste = { open: true, name: typed.name, text: typed.text, error: '', busy: true };
        show('paste');
        try {
            const kept = await sources.saveWorkflow(typed.name, typed.text);
            try { workflows = await sources.workflows(); } catch { workflows = [...new Set([...(workflows || []), kept])]; }
            listFailed = false;
            set(withChoice(get(), 'comfy.workflow', kept));
            paste = SHUT;
            test = null;
            lookAtWorkflow();
        } catch (err) {
            paste = { open: true, name: typed.name, text: typed.text, error: wordsOf(err, 'The workflow could not be kept'), busy: false };
        }
        show('paste', 'workflow', 'status', 'tested');
    }

    return {
        view,
        /** The choices as they stand, for anything else that makes a picture (scene pictures: src/scenePicsRun.js). */
        prefs: get,

        /** Whether a picture is being made now, whoever asked. */
        busy: () => !!job,

        /** Why no picture can be asked for right now, in words for the person, or '' when one can. */
        problem: () => (sources ? problemOf(get(), facts()) : 'Pictures can only be made inside SillyTavern.'),

        /**
         * One picture for another part of the app, through the same gate as every other: { done, stop() }, or null
         * when a picture is being made already. `done` answers { result } or { error } and never throws; what is
         * done with the picture is the caller's business.
         */
        make(kind, request) {
            if (job || !sources) return null;
            const done = begin(kind, request);
            const mine = job;
            refresh();    // the page's own buttons say that a picture is being made
            return { done: done.then((out) => { refresh(); return out; }), stop: () => { if (job === mine) mine.handle.stop(); } };
        },

        /** Called when Settings is opened: what the page shows may be stale. */
        entered() {
            test = null;
            paste = SHUT;
            seen = null;
            if (!desBusy()) fromDes = null;
            if (sources && get().source === 'comfy') { list(); lookAtWorkflow(); }
        },

        /** Something typed or picked in a box of the Image generation page. Answers whether it was one of its boxes. */
        change(input, draw) {
            const name = input && input.dataset ? input.dataset.imageChoice : '';
            if (!name) return false;
            const ticked = input.type === 'checkbox';
            const next = withChoice(get(), name, ticked ? (input.checked ? 'yes' : '') : String(input.value ?? ''));
            set(next);
            test = null;    // what a test found may no longer hold
            if (name === 'source') {
                draw();     // the choice decides which sections the page has
                if (next.source === 'comfy' && !workflows) list();
                if (next.source === 'comfy') lookAtWorkflow();
            } else {
                if (!ticked) page.setBox(input, shownAs(next, name));
                // Never a part that holds a button: a box is often left by pressing one, and a button put in again under the press loses it.
                show('status', 'tested', 'needs', ...(name === 'comfy.workflow' ? ['workflow'] : []));
                if (name === 'comfy.workflow') lookAtWorkflow();
            }
            return true;
        },

        /** A button of the Image generation page. Answers whether it was one. */
        click(action, draw = () => {}) {
            switch (action) {
                case 'images-des-look': lookAtDes(); return true;
                case 'images-des-use': useDes(draw); return true;
                case 'images-des-leave': if (!desBusy()) { fromDes = null; show('des'); } return true;
                case 'images-test': runTest(); return true;
                case 'images-sample': drawSample(); return true;
                case 'images-stop': stop(); return true;
                case 'images-paste-open': paste = { ...SHUT, open: true }; show('paste'); return true;
                case 'images-paste-cancel': paste = SHUT; show('paste'); return true;
                default: return false;
            }
        },

        /** A form of the Image generation page was sent. Answers whether it was one. */
        submit(action, form) {
            if (action !== 'images-paste-save') return false;
            keepPasted(form);
            return true;
        },

        /**
         * A button on a character's page in the Workshop. `bag` is what src/workshop.js lends:
         * { root(), route(), staged(id), find(id, v), keep(id, v, picture, saved) }. Answers whether the button was one of these.
         */
        portrait(action, btn, bag) {
            if (!['portrait-make', 'portrait-keep', 'portrait-discard', 'portrait-stop', 'look-write', 'look-undo'].includes(action)) return false;
            shop = bag;
            switch (action) {
                case 'portrait-make': makePortrait(btn); break;
                case 'portrait-keep': keepPortrait(btn); break;
                case 'portrait-discard': discardPortrait(btn); break;
                case 'portrait-stop': stop(); break;
                case 'look-write': writeLook(btn); break;
                default: swapLook(btn);
            }
            return true;
        },

        /** "Copy from DES": DES's image settings laid over the choices here (src/imageGen.js `prefsFromDes`). */
        apply(part) {
            set(layOver(get(), part));
            workflows = null;
            seen = null;
        },
    };
}
