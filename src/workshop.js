/**
 * What the buttons on the Characters screens do: the sheet, mood
 * pictures, voice, stats and the stat list.
 *
 * The app (src/app.js) owns the screen and hands this a small `host` to
 * read and change the library and redraw. Returns handlers that answer
 * true when an action was theirs.
 */

import {
    addCharacter, updateCharacter, removeCharacter, findCharacter, setAttributes, aliasesFromText,
    portraitFileName, expressionFileName, expressionLabel, filesOf,
} from './library.js';
import { customVoicesOf, voiceFromKey } from './voices.js';
import { MAX_QUOTES } from './personality.js';
import { attributesFromRows, clampScore, CLASSIC_SIX } from './stats.js';
import { characterIn, updateIn, stagedOn, unusedFiles } from './versions.js';
import { narrowRoster, fillRosterPart } from './characterListPage.js';
import { SHOWS, isWhere, whereChoice } from './characterListScreens.js';
import { lorasFromText } from './imageGen.js';

const COLOR = /^#[0-9a-f]{6}$/i;
const SCREENS = ['characters', 'character', 'stats'];    // the Characters screens; the first is the list
const inside = (route) => !!route && SCREENS.includes(route.level);

/**
 * @param {object} host  { root(), library(), setLibrary(l), setUi(patch), draw(), change(fn, failMessage), go(route), route() }
 * @param {object} deps
 * @param {object} deps.characters   the library store
 * @param {(file: Blob) => Promise<{type: string, base64: string}>} deps.readPicture
 * @param {object} [deps.campaigns]  every campaign a version can be for (src/versionActions.js): { known(): places }
 * @param {() => object[]} [deps.accountVoices]  the voices of the person's ElevenLabs account, as a character keeps one (src/voicePlay.js `refs`)
 * @param {object|null} [deps.images]  src/imageActions.js: "Generate picture" and "Write it for me" on a character's sheet
 */
export function makeWorkshop(host, { characters, readPicture, campaigns = null, accountVoices = () => [], images = null, gone = () => {}, now = () => Date.now(), log = console }) {
    const FRESH = Object.freeze({ find: '', where: '', show: 'all', scroll: 0 });
    let roster = { ...FRESH };    // the list: what its find box holds, which world or campaign and which characters it shows, and how far down it was when a character was opened from it

    const save = async (library) => { host.setLibrary(await characters.save(library)); };
    /** Removes picture files nothing points at any more. A file another version still uses is kept: versions share pictures until one changes its own. */
    const removeFiles = (files) => { for (const f of unusedFiles(host.library(), files)) characters.removeFile(f).catch(err => log.warn('[Dooms World Engine] old picture not removed', err)); };

    // A character's page shows one of their versions: Base, or a campaign's
    // (src/versions.js). What a button there reads and changes is that
    // version. Each handler takes `staged(id)` before it waits for
    // anything, so a change lands on the version it was made on even when
    // the person has moved to another by the time a picture is read.
    /** The version of a character on the screen now: a campaign's id, or '' for Base. */
    const staged = (id) => stagedOn(host.route(), findCharacter(host.library(), id));
    /** The character as that version has them, or null. */
    const find = (id, v) => { const c = findCharacter(host.library(), id); return c ? characterIn(c, v) : null; };
    /** The library with fields changed on that version: the per-version ones on it, the shared ones on the character. */
    const put = (id, v, fields) => updateIn(host.library(), id, v, fields, now());
    const picture = async (file) => { try { return await readPicture(file); } catch (err) { err.pictureError = true; throw err; } };

    // ─── The sheet ─────────────────────────────────────────────────────────

    async function add(name, kind) {
        let made = null;
        await host.change(async () => {
            const r = addCharacter(host.library(), { name, kind }, now());
            await save(r.library);
            made = r.character;
        });
        if (made) host.go({ level: 'character', characterId: made.id });
    }

    async function saveSheet(id, form) {
        const data = new FormData(form);
        const text = (k) => String(data.get(k) || '');
        const colour = (k, off) => (data.get(off) != null || !COLOR.test(text(k)) ? '' : text(k));
        if (!text('name').trim()) return;
        const v = staged(id);
        const ok = await host.change(async () => {
            await save(put(id, v, {
                name: text('name'),
                kind: text('kind') || 'npc',
                pronouns: text('pronouns'),
                aliases: aliasesFromText(text('aliases')),
                description: text('description'),
                appearance: text('appearance'),
                ...(data.get('loras') != null ? { loras: lorasFromText(text('loras')) } : {}),    // the LoRAs a picture of them is made with, as typed: one to a line
                color: colour('color', 'colorNone'),
                bubble: { fill: data.get('bubbleFill') != null, fillColor: colour('bubbleFillColor', 'bubbleFillAuto'), inkColor: colour('bubbleInkColor', 'bubbleInkAuto') },
            }));
        });
        if (ok) host.setUi({ saved: true });
    }

    /**
     * A picture becomes the character's, on version `v`: read, kept under a new name, and the one it replaces removed
     * when nothing else uses it. `saved()` is called once it is theirs, before the page is drawn again. Answers whether it worked.
     */
    async function keepPortrait(id, v, file, saved = () => {}) {
        const old = (find(id, v) || {}).portrait || '';
        const ok = await host.change(async () => {
            const pic = await picture(file);
            const name = portraitFileName(id, pic.type, now());
            if (!name) throw new Error('Unsupported picture type');
            await characters.savePortrait(name, pic.base64);
            await save(put(id, v, { portrait: name }));
            saved();
        });
        if (ok && old) removeFiles([old]);
        return ok;
    }

    async function setPortrait(id, file) {
        const v = staged(id);
        host.setUi({ busyPortrait: true });
        await keepPortrait(id, v, file);
    }

    /**
     * Saves a character's Appearance on version `v` without drawing the page again, for "Write it for me": a redraw would
     * replace the box (and drop a phone's keyboard), and anything else typed on the sheet stays as it is until Save.
     * Answers whether it was saved.
     */
    async function saveLook(id, v, appearance) {
        if (!findCharacter(host.library(), id)) return false;
        try {
            host.setLibrary(await characters.save(put(id, v, { appearance })));
            return true;
        } catch (err) {
            log.warn('[Dooms World Engine] a written Appearance could not be saved', err);
            return false;
        }
    }

    /** What image generation is lent for a character's page (src/imageActions.js `portrait`): which version is up, the character as it has them, keeping a picture it made, and saving a written Appearance. */
    const lent = { root: () => (host.root ? host.root() : null), route: () => host.route(), staged, find, keep: keepPortrait, saveLook };

    async function clearPortrait(id) {
        const v = staged(id);
        const old = (find(id, v) || {}).portrait || '';
        const ok = await host.change(async () => { await save(put(id, v, { portrait: '' })); });
        if (ok && old) removeFiles([old]);
    }

    /** A campaign's version takes Base's picture (the same file, shared until one of them changes its own); the one it had goes when nothing else uses it. */
    async function baseToVersion(id) {
        const v = staged(id);
        const base = (find(id, '') || {}).portrait || '';
        if (!v || !base) return;
        const old = (find(id, v) || {}).portrait || '';
        if (old === base) return;
        const ok = await host.change(async () => { await save(put(id, v, { portrait: base })); });
        if (ok && old) removeFiles([old]);
    }

    async function deleteCharacter(id) {
        const c = findCharacter(host.library(), id);
        const ok = await host.change(async () => { await save(removeCharacter(host.library(), id)); });
        if (!ok) return;
        if (c) removeFiles(filesOf(c));
        gone(id);    // what else was kept for them (their memory) goes too
        host.go({ level: 'characters' });
    }

    // ─── Personality ───────────────────────────────────────────────────────

    /** The Personality form as typed: the description, and the text of every quote box, empty ones too. */
    function personalityOf(form) {
        const data = new FormData(form);
        return { personality: String(data.get('personality') || ''), quotes: data.getAll('quote').map(String) };
    }

    async function savePersonality(id, form) {
        const v = staged(id);    // a campaign's version has a personality and quotes of its own
        const typed = personalityOf(form);
        const ok = await host.change(async () => {
            await save(put(id, v, { personality: typed.personality, quotes: typed.quotes }));
        });
        if (ok) host.setUi({ saved: true });
        else host.setUi({ persona: { id, ...typed, focus: null } });    // what was typed stays in the boxes to try again
    }

    /** A quote box added or taken away. What is typed is kept as it is; nothing is saved until Save. */
    function changeQuoteBoxes(id, btn, change) {
        const form = btn.closest('form');
        if (!form) return;
        const typed = personalityOf(form);
        host.setUi({ saved: false, error: '', persona: { id, personality: typed.personality, ...change(typed.quotes) } });
    }

    // ─── Mood pictures ─────────────────────────────────────────────────────

    /** Saves pictures as moods: [{ label, file }]. Returns how many could not be used. */
    async function setExpressions(id, items) {
        const replaced = [];
        let skipped = 0;
        const v = staged(id);
        host.setUi({ busyPortrait: true });
        const ok = await host.change(async () => {
            let stamp = now();
            const next = { ...(find(id, v) || { expressions: {} }).expressions };
            for (const { label, file } of items) {
                if (!label) { skipped++; continue; }
                let pic;
                try { pic = await picture(file); } catch (err) { if (items.length === 1) throw err; skipped++; continue; }
                const name = expressionFileName(id, label, pic.type, ++stamp);
                if (!name) { skipped++; continue; }
                await characters.savePortrait(name, pic.base64);
                if (next[label]) replaced.push(next[label]);
                next[label] = name;
            }
            await save(put(id, v, { expressions: next }));
        });
        if (ok) {
            removeFiles(replaced);
            if (skipped) host.setUi({ error: `${skipped} of ${items.length} files could not be used. Name each after its mood, such as joy.png, and use PNG, JPEG or WebP pictures.` });
        }
    }

    async function removeExpression(id, label) {
        const v = staged(id);
        const c = find(id, v);
        const old = c && c.expressions[label];
        if (!old) return;
        const next = { ...c.expressions };
        delete next[label];
        const ok = await host.change(async () => { await save(put(id, v, { expressions: next })); });
        if (ok) removeFiles([old]);
    }

    // ─── Voice and stats ───────────────────────────────────────────────────

    async function saveVoice(id, form) {
        const data = new FormData(form);
        const chosen = voiceFromKey(String(data.get('voice') || ''), [...accountVoices(), ...customVoicesOf(host.library())]);    // the account's own first: it has the voice's name as it is now
        const v = staged(id);
        const ok = await host.change(async () => {
            await save(put(id, v, { voice: chosen ? { ...chosen, note: String(data.get('note') || '') } : null }));
        });
        if (ok) host.setUi({ saved: true });
    }

    async function saveStats(id, form) {
        const data = new FormData(form);
        const scores = {};
        for (const a of host.library().attributes) {
            const s = clampScore(String(data.get(`score:${a.id}`) || ''));
            if (s !== null) scores[a.id] = s;
        }
        const ok = await host.change(async () => {
            await save(updateCharacter(host.library(), id, { stats: { scores, skills: data.getAll('skill').map(String), saves: data.getAll('save').map(String) } }, now()));
        });
        if (ok) host.setUi({ saved: true });
    }

    async function saveStatList(rows) {
        const ok = await host.change(async () => { await save(setAttributes(host.library(), attributesFromRows(host.library().attributes, rows))); });
        if (ok) host.setUi({ saved: true });
    }

    function statRowsOf(form) {
        const data = new FormData(form);
        const removed = new Set(data.getAll('remove').map(String));
        const names = data.getAll('name').map(String);
        const abbrs = data.getAll('abbr').map(String);
        const skills = data.getAll('skills').map(String);
        return data.getAll('id').map(String).map((id, i) => ({ id, name: names[i] || '', abbr: abbrs[i] || '', skills: skills[i] || '', remove: removed.has(id) }));
    }

    // ─── The list ──────────────────────────────────────────────────────────

    /**
     * Called before the app goes from one screen to another. The list keeps
     * what was typed in its find box, and its place, while a character (or
     * the stat list) is looked at; going anywhere else, or
     * coming in from anywhere else, starts it afresh.
     */
    function leaving(from, to) {
        const fromList = inside(from) && from.level === 'characters';
        if (!inside(from) || !inside(to) || (fromList && to.level === 'characters')) { roster = { ...FRESH }; return; }
        if (!fromList) return;
        const el = host.root ? host.root() : null;
        roster = { ...roster, scroll: el ? el.scrollTop : 0 };
    }

    /** Called once a Characters screen is drawn: back on the list, it is put where it was left. */
    function arrived(route) {
        if (route.level !== 'characters' || !roster.scroll) return;
        const el = host.root ? host.root() : null;
        if (el) el.scrollTop = roster.scroll;
        roster = { ...roster, scroll: 0 };
    }

    /**
     * Something in the list's bar was typed in or chosen. Typing in the find
     * box narrows the tiles where they stand, with no redraw. A choice (which
     * world or campaign, which characters are shown) draws the list again.
     */
    function input(target) {
        const kind = target && target.dataset ? target.dataset.rosterInput : '';
        if (kind === 'find') {
            roster = { ...roster, find: String(target.value || '').slice(0, 80) };
            narrowRoster(host.root ? host.root() : null, roster.find);
            return true;
        }
        if (kind === 'show') {
            roster = { ...roster, show: SHOWS.includes(target.value) ? target.value : 'all' };
            host.draw();
            return true;
        }
        if (kind === 'where') {
            roster = { ...roster, where: isWhere(target.value) ? target.value : '' };
            host.draw();
            return true;
        }
        return false;
    }

    /**
     * Called when the campaigns have been read, or read again and found
     * changed, while the list is up. The list is not drawn a second time
     * for that (hundreds of tiles, and someone may be typing): only its
     * "where" choice is put in. With a world or campaign already chosen the
     * tiles themselves depend on it, so then the list is drawn again.
     */
    function placed() {
        if ((host.route() || {}).level !== 'characters') return;
        if (roster.where) { host.draw(); return; }
        fillRosterPart(host.root ? host.root() : null, 'where', whereChoice(campaigns ? campaigns.known() : [], host.library(), ''));
    }

    return {
        add,
        roster: () => roster,
        leaving,
        arrived,
        input,
        placed,
        /** Called when a Characters screen is opened. */
        entered() {},

        click(action, btn) {
            const id = btn.dataset.id || '';
            switch (action) {
                case 'char-delete-yes': deleteCharacter(id); return true;
                case 'char-portrait-remove': clearPortrait(id); return true;
                case 'char-portrait-base': baseToVersion(id); return true;
                case 'expr-remove': removeExpression(id, btn.dataset.label || ''); return true;
                case 'quote-add': changeQuoteBoxes(id, btn, (quotes) => (quotes.length < MAX_QUOTES ? { quotes: [...quotes, ''], focus: quotes.length } : { quotes, focus: null })); return true;
                case 'quote-remove': changeQuoteBoxes(id, btn, (quotes) => ({ quotes: quotes.filter((_, i) => i !== Number(btn.dataset.index)), focus: null })); return true;
                case 'statdefs-classic': saveStatList(CLASSIC_SIX.map(a => ({ id: '', ...a }))); return true;
                case 'roster-clear': roster = { ...FRESH }; host.draw(); return true;
                default: return !!images && images.portrait(action, btn, lent);
            }
        },

        submit(action, form) {
            const id = form.dataset.id || '';
            switch (action) {
                case 'char-save': saveSheet(id, form); return true;
                case 'personality-save': savePersonality(id, form); return true;
                case 'voice-save': saveVoice(id, form); return true;
                case 'stats-save': saveStats(id, form); return true;
                case 'statdefs-save': saveStatList(statRowsOf(form)); return true;
                case 'expr-custom': {
                    const data = new FormData(form);
                    const file = data.get('picture');
                    const label = expressionLabel(data.get('label'));
                    if (!label) { host.setUi({ error: 'Give the mood a name made of letters or numbers.' }); return true; }
                    if (file && file.size) setExpressions(id, [{ label, file }]);
                    return true;
                }
                default: return false;
            }
        },

        change(input) {
            const files = input.files ? [...input.files] : [];
            if (!files.length) return false;
            const id = input.dataset.id || '';
            switch (input.dataset.action) {
                case 'char-portrait': setPortrait(id, files[0]); return true;
                case 'expr-upload': setExpressions(id, [{ label: input.dataset.label || '', file: files[0] }]); return true;
                case 'expr-bulk': setExpressions(id, files.map(file => ({ label: expressionLabel(String(file.name || '').replace(/\.[^.]*$/, '')), file }))); return true;
                default: return false;
            }
        },
    };
}
