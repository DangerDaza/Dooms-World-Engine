/**
 * End chapter, in the chapter view: a tool of the chapter view (the top of
 * src/chapterView.js says what a tool is) with no header button of its
 * own. It is reached from the chapter's ⋯ options ("End chapter", and
 * "Notes from last chapter" when the chapter began with one) and from
 * Finish on the story's chapter list, which opens the chapter with this
 * panel up (`openSoon`). It is the only file of this part that touches the
 * page, and only inside the drawer.
 *
 * The steps: memory reads the end of the chapter and the model writes the
 * note (src/handoffRun.js `prepare`); the person looks it over on one sheet
 * and ends the chapter, or ends it and starts the next; for the next, its
 * title, who plays and its first message, which the model writes from the
 * note and the last messages and the person can change. Nothing is saved
 * until End chapter or Start the next chapter is pressed, and Keep playing
 * leaves everything as it was. The drawer is drawn again only when a step
 * changes, after what was typed has been read, so nothing typed is lost.
 */

import { workingHtml, blockedHtml, sheetHtml, nextHtml, carriedHtml } from './handoffScreens.js';
import { normalizeHandoff, textLines, textNamed } from './handoffNote.js';
import { makeCast } from './cast.js';

export const NAME = 'handoff';
const OPEN_WITHIN = 8000;
const MINE = ['handoff-open', 'handoff-carried', 'handoff-cancel', 'handoff-end', 'handoff-next', 'handoff-again', 'handoff-write', 'handoff-start', 'handoff-back'];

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
    let ui = { step: 'idle' };
    let job = 0;             // counts the notes asked for: an answer for one that was let go is dropped
    let wanted = { id: '', until: 0 };

    const isOpen = () => !!ctx && ctx.drawer.owner() === NAME;
    const current = () => play.current();
    const finder = () => {
        const c = current();
        const cast = c ? makeCast(c.library, c.players) : null;
        return (name) => (cast ? cast.find(name) : null);
    };

    function draw() {
        const body = isOpen() ? ctx.drawer.body() : null;
        if (!body) return;
        let html = '';
        if (ui.step === 'working') html = workingHtml(ui.at);
        else if (ui.step === 'blocked') html = blockedHtml(ui.why);
        else if (ui.step === 'sheet') html = sheetHtml(ui);
        else if (ui.step === 'next') html = nextHtml(ui.next);
        else if (ui.step === 'carried') html = carriedHtml(ui.note, ui);
        body.innerHTML = html;
        body.scrollTop = 0;
    }

    /** The note as the sheet's boxes hold it now. */
    function noteFrom(form, base = null) {
        const data = readForm(form);
        const find = finder();
        return normalizeHandoff({
            plans: textLines(data.get('plans')),
            threads: textLines(data.get('threads')),
            people: textNamed(data.get('people'), 'now', find),
            leftOff: String(data.get('leftOff') || ''),
            lines: textNamed(data.get('lines'), 'text', find),
            next: data.get('next') == null ? (base && base.next) || '' : String(data.get('next') || ''),
            scene: base ? base.scene : '',
            at: (base && base.at) || now(),
        });
    }

    /** Reads the sheet into `ui`, so a step away and back keeps what was typed. */
    function keepSheet(form) {
        if (!form) return;
        ui.note = noteFrom(form, ui.note);
        ui.summary = String(readForm(form).get('summary') || '').trim();
        ui.wish = String(readForm(form).get('next') || '');
    }

    /** Memory reads the end of the chapter and the model writes the note. */
    function begin() {
        const here = handoff.inPlay();
        if (!here) { ui = { step: 'blocked', why: handoff.WHY.gone }; draw(); return; }
        const mine = ++job;
        ui = { step: 'working', at: 'memory', ref: here.ref };
        draw();
        handoff.prepare((step) => { if (mine === job) { ui.at = step; draw(); } }).then((r) => {
            if (mine !== job) return;
            ui = { step: 'sheet', ref: here.ref, note: r.note, summary: r.summary || '', memory: r.memory, why: r.why, wish: '', error: '', busy: false };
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
        ctx.drawer.open(NAME, 'End chapter');
        begin();
    }

    function openCarried() {
        const c = current();
        if (!ctx || ctx.reading || !c) return;
        ++job;
        ctx.drawer.open(NAME, 'From the last chapter');
        ui = { step: 'carried', note: c.chapter.carried, error: '', said: '' };
        draw();
    }

    /** The chapter's ⋯ options are put away when one of their buttons opens this panel. */
    function shutOptions() {
        const options = frame ? frame.querySelector('.dwe-ch-options') : null;
        if (!options || options.hidden) return;
        options.hidden = true;
        const menu = frame.querySelector('[data-action="chapter-options"]');
        if (menu) menu.setAttribute('aria-expanded', 'false');
    }

    const storyRoute = (ref) => ({ level: 'story', worldId: ref.worldId, campaignId: ref.campaignId, storyId: ref.storyId });

    async function end(form) {
        keepSheet(form);
        const ref = ui.ref;
        ui = { ...ui, sheet: undefined, busy: true, error: '' };
        draw();
        try {
            const saved = await handoff.end(ref, { note: ui.note ? { ...ui.note, next: ui.wish || '' } : null, summary: ui.summary });
            host.setWorld(saved);
            try { await play.close(ref.chapterId); } catch (err) { log.warn('[Dooms World Engine] the ended chapter\'s chat was not closed', err); }
            ++job;
            host.say(ui.note ? 'Chapter ended. The next chapter in this story can carry on from its note.' : 'Chapter ended.');
            host.go(storyRoute(ref));
        } catch (err) {
            log.error('[Dooms World Engine] ending the chapter failed', err);
            ui = { ...ui, busy: false, error: 'The chapter could not be ended. Nothing was changed; try again.' };
            draw();
        }
    }

    /** From the sheet to the next chapter's part, which starts writing its first message at once. */
    function toNext(form) {
        keepSheet(form);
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
        if (!form) return;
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

    async function start(form) {
        keepNext(form);
        const f = ui.nextForm;
        if (!f.playerIds.length) { ui.next = { ...ui.next, error: 'Pick at least one player character.' }; draw(); return; }
        if (!f.opening.trim()) { ui.next = { ...ui.next, error: 'The next chapter needs a first message. Press Write it, or type one.' }; draw(); return; }
        const ref = ui.ref;
        ui.next = { ...ui.next, busy: true, error: '' };
        draw();
        try {
            const made = await handoff.startNext(ref, { note: ui.note ? { ...ui.note, next: ui.wish || '' } : null, summary: ui.summary, title: f.title, playerIds: f.playerIds, opening: f.opening });
            ++job;
            host.setWorld(made.world);
            host.go({ ...storyRoute(ref), level: 'chapter', chapterId: made.chapter.id });
        } catch (err) {
            log.error('[Dooms World Engine] starting the next chapter failed', err);
            if (err && err.ended) {
                ++job;
                host.setWorld(err.ended);
                host.say(err.made
                    ? 'This chapter ended and the next one was made, but its chat could not be opened. Open it from the story\'s list.'
                    : 'This chapter ended and its note is saved, but the next one could not start. Start it from the story\'s screen and pick "Carry on from where it stopped".');
                host.go(storyRoute(ref));
                return;
            }
            ui.next = { ...ui.next, busy: false, error: 'The chapter could not be ended. Nothing was changed; try again.' };
            draw();
        }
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

        unmount() { ++job; ctx = null; frame = null; ui = { step: 'idle' }; },

        drawerClosed() { if (!(ui.next && ui.next.busy) && !ui.busy) ++job; ui = { step: 'idle' }; },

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
                case 'handoff-cancel': ++job; if (ctx) ctx.drawer.close(); break;
                case 'handoff-again': keepSheet(form); begin(); break;
                case 'handoff-end': end(form); break;
                case 'handoff-next': toNext(form); break;
                case 'handoff-write': write(form); break;
                case 'handoff-start': start(form); break;
                case 'handoff-back': keepNext(form); ui.step = 'sheet'; draw(); break;
                default: break;
            }
            return true;
        },

        submit(action, form) {
            if (action === 'handoff-carried-save') { saveCarried(form); return true; }
            if (action === 'handoff-sheet' || action === 'handoff-next-form') return true;    // Enter in a box: the buttons say what to do
            return false;
        },
    };
}
