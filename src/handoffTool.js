/**
 * End chapter, in the chapter view: a tool of the chapter view (the top of
 * src/chapterView.js says what a tool is) with no header button of its
 * own. It is reached from the chapter's ⋯ options ("End chapter", and
 * "Notes from last chapter" when the chapter began with one) and from
 * Finish on the story's chapter list, which opens the chapter with End
 * chapter up (`openSoon`). It is the only file of this part that touches
 * the page.
 *
 * End chapter has a page of its own over the chat, laid out after DES's End
 * scene (Dazia, 22 Dec 2026), written fresh. Its steps: reading, a bar for
 * every request (memory reads what it has not read yet, then the summary is
 * written a page at a time: src/handoffRun.js `prepare`); the summary,
 * filled in, to fix or pass straight on; what Canon took from the chapter,
 * each to fix or delete (that changes at once, where it was filed); and the
 * ending, each part with its bar. End and start the next chapter goes
 * through the next chapter's title, players and first message first; End
 * and continue here starts it at once with the same players and the first
 * message the model writes. Nothing of the chapter is ended until one of
 * the three End buttons is pressed, and Keep playing leaves the summary
 * unsaved. The page is drawn again only when a step changes, after what was
 * typed has been read, so nothing typed is lost. The note a chapter began
 * with is changed in the shared drawer, as before.
 */

import { readingHtml, blockedHtml, summaryHtml, canonHtml, endingHtml, nextHtml, carriedHtml } from './handoffScreens.js';
import { normalizeHandoff, textLines, textNamed } from './handoffNote.js';
import { makeCast } from './cast.js';

export const NAME = 'handoff';
const OPEN_WITHIN = 8000;
const MINE = ['handoff-open', 'handoff-carried', 'handoff-cancel', 'handoff-end', 'handoff-next', 'handoff-continue', 'handoff-again', 'handoff-write',
    'handoff-start', 'handoff-back', 'handoff-to-canon', 'handoff-back-summary', 'handoff-back-canon', 'handoff-canon-save', 'handoff-canon-drop'];

/**
 * @param {object} deps
 * @param {object} deps.handoff  src/handoffRun.js
 * @param {object} deps.play     src/play.js: the chapter in play
 * @param {object} deps.host     { go(route), setWorld(world), say(text) }: the app's screens
 * @param {(form: object) => { get(name: string): any, getAll(name: string): any[] }} [deps.readForm]
 */
export function makeHandoffTool({ handoff, play, host, readForm = (form) => new FormData(form), now = () => Date.now(), log = console }) {
    let ctx = null;          // what the chapter view handed over, while it is up
    let frame = null;        // the chapter view's element
    let page = null;         // End chapter's own page, while it is up
    let ui = { step: 'idle' };
    let job = 0;             // counts the reads asked for: an answer for one that was let go is dropped
    let wanted = { id: '', until: 0 };

    const current = () => play.current();
    const finder = () => {
        const c = current();
        const cast = c ? makeCast(c.library, c.players) : null;
        return (name) => (cast ? cast.find(name) : null);
    };
    const busy = () => ui.step === 'ending' && !ui.error;

    function showPage() {
        if (!frame) return null;
        if (!page || !page.isConnected) {
            const doc = frame.ownerDocument;
            page = doc.createElement('div');
            page.className = 'dwe-ho-page';
            page.setAttribute('role', 'dialog');
            page.setAttribute('aria-label', 'End chapter');
            page.setAttribute('data-no-swipe', '');
            page.innerHTML = '<div class="dwe-ho-page-in"></div>';
            frame.appendChild(page);
        }
        return page.firstElementChild;
    }

    function hidePage() {
        if (page) page.remove();
        page = null;
    }

    function draw() {
        if (ui.step === 'carried') {
            const body = ctx && ctx.drawer.owner() === NAME ? ctx.drawer.body() : null;
            if (body) { body.innerHTML = carriedHtml(ui.note, ui); body.scrollTop = 0; }
            return;
        }
        if (ui.step === 'idle') { hidePage(); return; }
        const body = showPage();
        if (!body) return;
        let html = '';
        if (ui.step === 'reading') html = readingHtml(ui.bars);
        else if (ui.step === 'blocked') html = blockedHtml(ui.why);
        else if (ui.step === 'summary') html = summaryHtml(ui);
        else if (ui.step === 'canon') html = canonHtml({ items: ui.items, memory: ui.memory, memoryWhy: ui.memoryWhy, wish: ui.wish, said: ui.said, error: ui.error, busyId: ui.busyId });
        else if (ui.step === 'ending') html = endingHtml(ui.parts, { error: ui.error });
        else if (ui.step === 'next') html = nextHtml(ui.next);
        body.innerHTML = html;
        if (ui.step !== 'reading' && ui.step !== 'ending') page.scrollTop = 0;
    }

    /** Only the bars, while reading: the rest of the page stays as it is. */
    function drawBars() {
        if (ui.step !== 'reading' || !page) return draw();
        const body = page.firstElementChild;
        if (body) body.innerHTML = readingHtml(ui.bars);
    }

    /** The note as the summary's boxes hold it now. */
    function noteFrom(form, base = null) {
        const data = readForm(form);
        const find = finder();
        const text = (name, fallback) => (data.get(name) == null ? fallback : String(data.get(name) || ''));
        return normalizeHandoff({
            plans: data.get('plans') == null ? (base && base.plans) || [] : textLines(data.get('plans')),
            happened: text('happened', (base && base.happened) || ''),
            threads: data.get('threads') == null ? (base && base.threads) || [] : textLines(data.get('threads')),
            people: data.get('people') == null ? (base && base.people) || [] : textNamed(data.get('people'), 'now', find),
            leftOff: text('leftOff', (base && base.leftOff) || ''),
            lines: data.get('lines') == null ? (base && base.lines) || [] : textNamed(data.get('lines'), 'text', find),
            next: (base && base.next) || '',
            scene: base ? base.scene : '',
            at: (base && base.at) || now(),
        });
    }

    /** Reads the summary into `ui`, so a step away and back keeps what was typed. */
    function keepSummary(form) {
        if (!form || ui.step !== 'summary') return;
        ui.note = noteFrom(form, ui.note);
        const s = readForm(form).get('summary');
        if (s != null) ui.summary = String(s).trim();
    }

    /** Reads what happens next and every Canon box still being typed in. */
    function keepCanon(form) {
        if (!form || ui.step !== 'canon') return;
        const data = readForm(form);
        if (data.get('next') != null) ui.wish = String(data.get('next') || '');
    }

    /** Memory reads the end of the chapter and the summary is written, with a bar for every request. */
    function begin() {
        const here = handoff.inPlay();
        if (!here) { ui = { step: 'blocked', why: handoff.WHY.gone }; draw(); return; }
        const mine = ++job;
        const wish = ui.wish || '';
        ui = { step: 'reading', ref: here.ref, bars: { canon: ['run'], note: ['wait'] }, wish };
        draw();
        handoff.prepare((bars) => { if (mine === job && ui.step === 'reading') { ui.bars = bars; drawBars(); } }).then((r) => {
            if (mine !== job) return;
            ui = {
                step: 'summary', ref: here.ref, note: r.note, summary: r.summary || '', memory: r.memory, why: r.why, failedAt: r.failedAt, pages: r.pages,
                memoryWhy: r.memory && r.memory.why ? handoff.memoryWhy(r.memory.why) : '', wish, error: '',
            };
            draw();
        }, (err) => {
            if (mine !== job) return;
            if (!err || !err.reason) log.error('[Dooms World Engine] getting the chapter ready to end failed', err);
            ui = { step: 'blocked', why: (err && err.reason && handoff.WHY[err.reason]) || handoff.WHY.failed };
            draw();
        });
    }

    function open() {
        if (!ctx || ctx.reading) return;
        wanted = { id: '', until: 0 };
        if (ctx.drawer.owner() === NAME) ctx.drawer.close();
        ui = { step: 'idle' };
        begin();
    }

    function close() {
        if (busy()) return false;
        ++job;
        ui = { step: 'idle' };
        hidePage();
        return true;
    }

    function openCarried() {
        const c = current();
        if (!ctx || ctx.reading || !c) return;
        ++job;
        hidePage();
        ctx.drawer.open(NAME, 'From the last chapter');
        ui = { step: 'carried', note: c.chapter.carried, error: '', said: '' };
        draw();
    }

    /** The chapter's ⋯ options are put away when one of their buttons opens this. */
    function shutOptions() {
        const options = frame ? frame.querySelector('.dwe-ch-options') : null;
        if (!options || options.hidden) return;
        options.hidden = true;
        const menu = frame.querySelector('[data-action="chapter-options"]');
        if (menu) menu.setAttribute('aria-expanded', 'false');
    }

    const storyRoute = (ref) => ({ level: 'story', worldId: ref.worldId, campaignId: ref.campaignId, storyId: ref.storyId });
    const noteToSave = () => (ui.note ? { ...ui.note, next: ui.wish || '' } : null);

    function toCanon(form) {
        keepSummary(form);
        ui.step = 'canon';
        ui.items = handoff.canonItems();
        ui.said = '';
        ui.error = '';
        draw();
    }

    async function canonSave(btn, form) {
        const id = btn && btn.getAttribute('data-id');
        if (!id || !form) return;
        keepCanon(form);
        const box = form.querySelector(`[name="item-${id}"]`);
        const text = box ? String(box.value || '').trim() : '';
        if (!text) { ui.error = 'That line is empty. Delete it instead, or type what it should say.'; draw(); return; }
        ui.busyId = id;
        let ok = false;
        try { ok = await handoff.fixCanon(id, text); } catch (err) { log.warn('[Dooms World Engine] a Canon line was not changed', err); }
        if (ui.step !== 'canon') return;
        ui.busyId = '';
        ui.items = handoff.canonItems();
        ui.said = ok ? 'Saved.' : '';
        ui.error = ok ? '' : 'That line could not be changed. Nothing was lost; try again.';
        draw();
    }

    async function canonDrop(btn, form) {
        const id = btn && btn.getAttribute('data-id');
        if (!id) return;
        keepCanon(form);
        ui.busyId = id;
        let ok = false;
        try { ok = await handoff.dropCanon(id); } catch (err) { log.warn('[Dooms World Engine] a Canon line was not taken out', err); }
        if (ui.step !== 'canon') return;
        ui.busyId = '';
        ui.items = handoff.canonItems();
        ui.said = ok ? 'Deleted.' : '';
        ui.error = ok ? '' : 'That line could not be taken out. Try again.';
        draw();
    }

    function ending(parts) {
        ui.back = ui.step;
        ui.step = 'ending';
        ui.error = '';
        ui.parts = parts;
        draw();
    }
    const part = (i, state) => { if (ui.parts && ui.parts[i]) { ui.parts[i].state = state; draw(); } };

    async function end(form) {
        keepCanon(form);
        const ref = ui.ref;
        const hadNote = !!ui.note;
        ending([
            { label: 'Save the summary', hint: 'for the next chapter', state: 'run' },
            { label: 'Finish the chapter', hint: 'it stays in the story\'s list to read', state: 'wait' },
            { label: 'Close its chat', state: 'wait' },
        ]);
        try {
            const saved = await handoff.end(ref, { note: noteToSave(), summary: ui.summary });
            part(0, 'done');
            part(1, 'done');
            host.setWorld(saved);
            part(2, 'run');
            try { await play.close(ref.chapterId); part(2, 'done'); } catch (err) { part(2, 'failed'); log.warn('[Dooms World Engine] the ended chapter\'s chat was not closed', err); }
            ++job;
            hidePage();
            host.say(hadNote ? 'Chapter ended. The next chapter in this story can carry on from its summary.' : 'Chapter ended.');
            ui = { step: 'idle' };
            host.go(storyRoute(ref));
        } catch (err) {
            log.error('[Dooms World Engine] ending the chapter failed', err);
            if (ui.step !== 'ending') return;
            ui.parts.forEach(p => { if (p.state !== 'done') p.state = 'skipped'; });
            ui.error = 'The chapter could not be ended. Nothing was changed; try again.';
            draw();
        }
    }

    /** From Canon to the next chapter's part, which starts writing its first message at once. */
    function toNext(form) {
        keepCanon(form);
        const c = current();
        if (!c) return;
        const players = c.library.characters.filter(ch => ch.kind === 'player').map(ch => ({ id: ch.id, name: ch.name }));
        const had = ui.nextForm;
        ui.nextForm = had || { title: '', playerIds: c.chapter.players.slice(), opening: '', said: '' };
        ui.step = 'next';
        ui.next = { ...ui.nextForm, players, number: c.story.chapters.length + 1, writing: false, error: '', busy: false };
        draw();
        if (!had || !had.opening) write(null);
    }

    function keepNext(form) {
        if (!form || ui.step !== 'next') return;
        const data = readForm(form);
        ui.nextForm = { ...ui.nextForm, title: String(data.get('title') || '').trim(), playerIds: data.getAll('players').map(String), opening: String(data.get('opening') || '') };
        ui.next = { ...ui.next, ...ui.nextForm };
    }

    /** The model writes the next chapter's first message. */
    async function write(form) {
        keepNext(form);
        const c = current();
        if (!c) return;
        const mine = job;
        ui.next = { ...ui.next, writing: true, error: '', said: '' };
        draw();
        let text = '';
        let said = '';
        try {
            text = await handoff.writeBridge({ world: c.world, campaign: c.campaign, story: c.story, playerIds: ui.nextForm.playerIds, title: ui.nextForm.title, note: ui.note, next: ui.wish, messages: handoff.messagesNow() });
            if (!text) said = 'The model wrote nothing. Try again, or write it yourself.';
        } catch (err) {
            log.warn('[Dooms World Engine] the next chapter\'s first message was not written', err);
            said = 'The model could not be asked. Check that SillyTavern is connected to one, then try again, or write it yourself.';
        }
        if (mine !== job || ui.step !== 'next') return;
        if (text) ui.nextForm.opening = text;
        ui.nextForm.said = said;
        ui.next = { ...ui.next, ...ui.nextForm, writing: false };
        draw();
    }

    /** Ends this chapter and starts the next: `f` is its title, players and first message. */
    async function startWith(f, first) {
        const ref = ui.ref;
        let made = null;
        try {
            made = await handoff.startNext(ref, { note: noteToSave(), summary: ui.summary, title: f.title, playerIds: f.playerIds, opening: f.opening });
        } catch (err) {
            log.error('[Dooms World Engine] starting the next chapter failed', err);
            if (err && err.ended) {
                ++job;
                hidePage();
                ui = { step: 'idle' };
                host.setWorld(err.ended);
                host.say(err.made
                    ? 'This chapter ended and the next one was made, but its chat could not be opened. Open it from the story\'s list.'
                    : 'This chapter ended and its summary is saved, but the next one could not start. Start it from the story\'s screen and pick "Carry on from where it stopped".');
                host.go(storyRoute(ref));
                return;
            }
            if (ui.step !== 'ending') return;
            ui.parts.forEach(p => { if (p.state !== 'done') p.state = 'skipped'; });
            ui.error = 'The chapter could not be ended. Nothing was changed; try again.';
            draw();
            return;
        }
        // Starting the next chapter opens it, and the chapter view may already have been drawn again for it.
        if (ui.step === 'ending' && ui.parts) { ui.parts.forEach((p, i) => { if (i >= first) p.state = 'done'; }); draw(); }
        ++job;
        hidePage();
        ui = { step: 'idle' };
        host.setWorld(made.world);
        host.go({ ...storyRoute(ref), level: 'chapter', chapterId: made.chapter.id });
    }

    function start(form) {
        keepNext(form);
        const f = ui.nextForm;
        if (!f.playerIds.length) { ui.next = { ...ui.next, error: 'Pick at least one player character.' }; draw(); return; }
        if (!f.opening.trim()) { ui.next = { ...ui.next, error: 'The next chapter needs a first message. Press Write it, or type one.' }; draw(); return; }
        ending([
            { label: 'Save the summary and finish this chapter', state: 'run' },
            { label: 'Start the next chapter', hint: f.title || '', state: 'run' },
        ]);
        startWith(f, 0);
    }

    /** End and continue here: the same players, the first message the model writes, and straight in. */
    async function continueHere(form) {
        keepCanon(form);
        const c = current();
        if (!c) return;
        ending([
            { label: 'Write the next chapter\'s first message', hint: 'from the summary and the last messages', state: 'run' },
            { label: 'Save the summary and finish this chapter', state: 'wait' },
            { label: 'Start the next chapter', state: 'wait' },
        ]);
        const playerIds = c.chapter.players.slice();
        let opening = '';
        try {
            opening = await handoff.writeBridge({ world: c.world, campaign: c.campaign, story: c.story, playerIds, title: '', note: ui.note, next: ui.wish, messages: handoff.messagesNow() });
        } catch (err) { log.warn('[Dooms World Engine] the next chapter\'s first message was not written', err); }
        if (ui.step !== 'ending') return;
        if (!opening) {
            part(0, 'failed');
            ui.parts[1].state = 'skipped';
            ui.parts[2].state = 'skipped';
            ui.error = 'The model wrote no first message, so nothing was ended. Try again, or use End and start the next chapter to write it yourself.';
            draw();
            return;
        }
        ui.parts[0].state = 'done';
        ui.parts[1].state = 'run';
        ui.parts[2].state = 'run';
        draw();
        startWith({ title: '', playerIds, opening }, 1);
    }

    async function saveCarried(form) {
        const c = current();
        const ref = c ? { worldId: c.world.id, chapterId: c.chapter.id } : null;
        if (!ref) return;
        const note = noteFrom(form, c.chapter.carried);
        try {
            const saved = await handoff.setCarried(ref, note);
            host.setWorld(saved);
            ui = { step: 'carried', note: (current() && current().chapter.carried) || note, error: '', said: note ? 'Saved. The narrator is told this from the next reply on.' : 'Saved. The note is empty now, so nothing more from the last chapter is told.' };
        } catch (err) {
            log.error('[Dooms World Engine] the note from the last chapter was not saved', err);
            ui = { ...ui, error: 'That change could not be saved. Nothing was lost; try again.', said: '' };
        }
        draw();
    }

    return {
        name: NAME,

        mount(el, given, handed) {
            frame = el;
            ctx = handed;
            ui = { step: 'idle' };
            const c = current();
            if (wanted.id && wanted.until >= now() && c && c.chapter.id === wanted.id && !ctx.reading) open();
            else if (wanted.until < now()) wanted = { id: '', until: 0 };
        },

        unmount() { ++job; hidePage(); ctx = null; frame = null; ui = { step: 'idle' }; },

        drawerClosed() { if (ui.step === 'carried') ui = { step: 'idle' }; },

        /** Escape and the phone's Back put End chapter's page away, except while the chapter is being ended. */
        escape() {
            if (!page) return false;
            if (busy()) return true;
            return close();
        },

        /** Opens End chapter for `chapterId` as soon as the chapter view shows it (Finish on the chapter list). */
        openSoon(chapterId) {
            const c = current();
            if (ctx && !ctx.reading && c && c.chapter.id === chapterId) { open(); return; }
            wanted = { id: chapterId, until: now() + OPEN_WITHIN };
        },

        click(action, btn) {
            if (!MINE.includes(action)) return false;
            const form = btn && btn.form ? btn.form : null;
            if (action === 'handoff-open' || action === 'handoff-carried') shutOptions();
            switch (action) {
                case 'handoff-open': open(); break;
                case 'handoff-carried': openCarried(); break;
                case 'handoff-cancel': if (ui.step === 'carried') { if (ctx) ctx.drawer.close(); } else close(); break;
                case 'handoff-again': keepSummary(form); begin(); break;
                case 'handoff-to-canon': toCanon(form); break;
                case 'handoff-back-summary': keepCanon(form); ui.step = 'summary'; ui.error = ''; draw(); break;
                case 'handoff-back-canon': ui.step = 'canon'; ui.error = ''; ui.items = handoff.canonItems(); draw(); break;
                case 'handoff-canon-save': canonSave(btn, form); break;
                case 'handoff-canon-drop': canonDrop(btn, form); break;
                case 'handoff-end': end(form); break;
                case 'handoff-next': toNext(form); break;
                case 'handoff-continue': continueHere(form); break;
                case 'handoff-write': write(form); break;
                case 'handoff-start': start(form); break;
                case 'handoff-back': keepNext(form); ui.step = 'canon'; ui.items = handoff.canonItems(); draw(); break;
                default: break;
            }
            return true;
        },

        submit(action, form) {
            if (action === 'handoff-carried-save') { saveCarried(form); return true; }
            if (action === 'handoff-sheet' || action === 'handoff-next-form' || action === 'handoff-canon') return true;    // Enter in a box: the buttons say what to do
            return false;
        },
    };
}
