/**
 * What the buttons on the Characters screens do: the sheet, mood
 * pictures, voice, stats, the stat list, and the import from DES.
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
import { planImport } from './desImport.js';
import { runDesImport } from './desImportRun.js';
import { narrowRoster } from './characterListPage.js';
import { SHOWS } from './characterListScreens.js';

const COLOR = /^#[0-9a-f]{6}$/i;
const SCREENS = ['characters', 'character', 'stats', 'import'];    // the Characters screens; the first is the list
const inside = (route) => !!route && SCREENS.includes(route.level);

/**
 * @param {object} host  { root(), library(), setLibrary(l), setUi(patch), draw(), change(fn, failMessage), go(route), route() }
 * @param {object} deps
 * @param {object} deps.characters   the library store
 * @param {(file: Blob) => Promise<{type: string, base64: string}>} deps.readPicture
 * @param {object} [deps.des]        { read(): found|null, loadPicture(address), listSprites(name), keepAwake(): Promise<() => void> }
 */
export function makeWorkshop(host, { characters, readPicture, des = null, gone = () => {}, now = () => Date.now(), log = console }) {
    let imp = null;    // the import screen's state (see renderImport)
    const FRESH = Object.freeze({ find: '', show: 'all', scroll: 0 });
    let roster = { ...FRESH };    // the list: what its find box holds, which characters it shows, and how far down it was when a character was opened from it

    const save = async (library) => { host.setLibrary(await characters.save(library)); };
    const removeFiles = (files) => { for (const f of files) characters.removeFile(f).catch(err => log.warn('[Dooms World Engine] old picture not removed', err)); };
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
        const ok = await host.change(async () => {
            await save(updateCharacter(host.library(), id, {
                name: text('name'),
                kind: text('kind') || 'npc',
                pronouns: text('pronouns'),
                aliases: aliasesFromText(text('aliases')),
                description: text('description'),
                appearance: text('appearance'),
                color: colour('color', 'colorNone'),
                bubble: { fill: data.get('bubbleFill') != null, fillColor: colour('bubbleFillColor', 'bubbleFillAuto'), inkColor: colour('bubbleInkColor', 'bubbleInkAuto') },
            }, now()));
        });
        if (ok) host.setUi({ saved: true });
    }

    async function setPortrait(id, file) {
        const old = (findCharacter(host.library(), id) || {}).portrait || '';
        host.setUi({ busyPortrait: true });
        const ok = await host.change(async () => {
            const pic = await picture(file);
            const name = portraitFileName(id, pic.type, now());
            if (!name) throw new Error('Unsupported picture type');
            await characters.savePortrait(name, pic.base64);
            await save(updateCharacter(host.library(), id, { portrait: name }, now()));
        });
        if (ok && old) removeFiles([old]);
    }

    async function clearPortrait(id) {
        const old = (findCharacter(host.library(), id) || {}).portrait || '';
        const ok = await host.change(async () => { await save(updateCharacter(host.library(), id, { portrait: '' }, now())); });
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
        const typed = personalityOf(form);
        const ok = await host.change(async () => {
            await save(updateCharacter(host.library(), id, { personality: typed.personality, quotes: typed.quotes }, now()));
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
        host.setUi({ busyPortrait: true });
        const ok = await host.change(async () => {
            let stamp = now();
            const next = { ...(findCharacter(host.library(), id) || { expressions: {} }).expressions };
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
            await save(updateCharacter(host.library(), id, { expressions: next }, now()));
        });
        if (ok) {
            removeFiles(replaced);
            if (skipped) host.setUi({ error: `${skipped} of ${items.length} files could not be used. Name each after its mood, such as joy.png, and use PNG, JPEG or WebP pictures.` });
        }
    }

    async function removeExpression(id, label) {
        const c = findCharacter(host.library(), id);
        const old = c && c.expressions[label];
        if (!old) return;
        const next = { ...c.expressions };
        delete next[label];
        const ok = await host.change(async () => { await save(updateCharacter(host.library(), id, { expressions: next }, now())); });
        if (ok) removeFiles([old]);
    }

    // ─── Voice and stats ───────────────────────────────────────────────────

    async function saveVoice(id, form) {
        const data = new FormData(form);
        const chosen = voiceFromKey(String(data.get('voice') || ''), customVoicesOf(host.library()));
        const ok = await host.change(async () => {
            await save(updateCharacter(host.library(), id, { voice: chosen ? { ...chosen, note: String(data.get('note') || '') } : null }, now()));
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

    // ─── Import from DES ───────────────────────────────────────────────────

    const countsOf = (plan) => ({ total: plan.total, fresh: plan.fresh.length, pending: plan.pending.length, colours: plan.colours.length, already: plan.already, players: plan.players, npcs: plan.npcs });

    /** Looks at what DES holds and shows what an import would do. Changes nothing. */
    function lookAtDes() {
        if (imp && imp.status === 'running') return;
        let found = null;
        try { found = des ? des.read() : null; } catch (err) { log.error('[Dooms World Engine] reading DES failed', err); }
        imp = found && found.characters.length && host.library() ? { status: 'ready', plan: countsOf(planImport(host.library(), found)) } : { status: 'none' };
    }

    async function runImport() {
        if (!des || (imp && imp.status === 'running')) return;
        const found = des.read();
        if (!found) { imp = { status: 'none' }; host.draw(); return; }
        const plan = countsOf(planImport(host.library(), found));
        imp = { status: 'running', plan, progress: { done: 0, total: plan.fresh + plan.pending, name: '' } };
        host.draw();
        let awake = null;
        try { awake = des.keepAwake ? await des.keepAwake() : null; } catch { awake = null; }
        try {
            const result = await runDesImport({
                found,
                characters,
                loadPicture: des.loadPicture,
                listSprites: des.listSprites,
                onProgress: (progress) => { imp = { ...imp, progress }; host.draw(); },
                now,
                log,
            });
            host.setLibrary(result.library);
            imp = { status: 'done', plan, result: { added: result.added, colours: result.colours, pictures: result.pictures, expressions: result.expressions, missed: result.missed } };
        } catch (err) {
            log.error('[Dooms World Engine] the import from DES stopped', err);
            try { host.setLibrary(await characters.load()); } catch { /* the library on screen stays */ }
            imp = { status: 'failed', plan: countsOf(planImport(host.library(), found)) };
        } finally {
            if (awake) { try { awake(); } catch { /* nothing to release */ } }
            host.draw();
        }
    }

    // ─── The list ──────────────────────────────────────────────────────────

    /**
     * Called before the app goes from one screen to another. The list keeps
     * what was typed in its find box, and its place, while a character (or
     * the stat list, or the import) is looked at; going anywhere else, or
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
     * characters are shown) draws the list again.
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
        return false;
    }

    return {
        add,
        importState: () => imp,
        roster: () => roster,
        leaving,
        arrived,
        input,
        /** Called when a Characters screen is opened. */
        entered(route) { if (route.level === 'import') lookAtDes(); },

        click(action, btn) {
            const id = btn.dataset.id || '';
            switch (action) {
                case 'char-delete-yes': deleteCharacter(id); return true;
                case 'char-portrait-remove': clearPortrait(id); return true;
                case 'expr-remove': removeExpression(id, btn.dataset.label || ''); return true;
                case 'quote-add': changeQuoteBoxes(id, btn, (quotes) => (quotes.length < MAX_QUOTES ? { quotes: [...quotes, ''], focus: quotes.length } : { quotes, focus: null })); return true;
                case 'quote-remove': changeQuoteBoxes(id, btn, (quotes) => ({ quotes: quotes.filter((_, i) => i !== Number(btn.dataset.index)), focus: null })); return true;
                case 'statdefs-classic': saveStatList(CLASSIC_SIX.map(a => ({ id: '', ...a }))); return true;
                case 'import-run': runImport(); return true;
                case 'roster-clear': roster = { ...FRESH }; host.draw(); return true;
                default: return false;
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
