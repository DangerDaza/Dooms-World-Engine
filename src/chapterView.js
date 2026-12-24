/**
 * The chapter view on the page: SillyTavern's chat drawn as Doom Scroll
 * (narration and each speaker's lines) and kept in step with it, and the
 * message box.
 *
 * How it stays light:
 * - It draws from SillyTavern's own list of messages and keeps no copy of
 *   their text beyond what is on the page.
 * - While a reply is being written it looks at the newest message once a
 *   frame, and replaces only the block of it that changed. Nothing else on
 *   the page is touched.
 * - Any other change (a message sent, deleted, edited, swiped) is one pass
 *   over the drawn messages that rewrites only those that differ.
 * - Only the latest messages are drawn; "Show earlier" adds more, and a long
 *   sitting lets the oldest go again.
 * - It never moves the page while a finger is on it, and follows new text
 *   only while the reader is at the bottom.
 * - Off the page (another screen, or the app closed) it listens to nothing.
 *
 * A finished chapter is only read. It is drawn the same way, but from its
 * file (src/readChat.js, handed to `mount`), never from SillyTavern's open
 * chat: from its first message, a page at a time, with no message box and
 * no buttons on a message, and nothing here that could change it.
 *
 * An ordinary SillyTavern chat (src/plainChat.js, handed to `mount` too)
 * is SillyTavern's open chat like a chapter in play, drawn and written to
 * the same way. Only who is in it differs: nobody plays, the cast is
 * whoever its text names, and unmarked text goes under the name
 * SillyTavern keeps on the message.
 *
 * Tools. Another part of the app that lives in this view (the Items panel,
 * a quest list, Cast View, the dice) is handed to makeChapterView as a
 * tool: a small object, every member optional.
 *
 *   name                          a short word of its own; it names the tool's drawer
 *   footHtml({ i, kind, reading })
 *                                 its button for one message, drawn among that message's own buttons: `i` is the
 *                                 message's place in the chat, `kind` is 'own', 'note' or 'reply'. What it answers
 *                                 may change (a button that says Stop while its message is read aloud): the tool
 *                                 then asks for a look with `ctx.redraw()`
 *   moreHtml({ i, kind, reading })
 *                                 its buttons behind one message's ⋯, after Edit and Delete: asked for only while
 *                                 that message's ⋯ is open, and never in a finished chapter
 *   headHtml(play, { reading })   its button or buttons for the header. They are drawn before ⋯, in the order
 *                                 the tools were given. One that opens the drawer carries the class dwe-ch-tool
 *                                 and data-drawer="<name>", and is marked aria-expanded while that drawer is open
 *   mount(frame, play, ctx)       the view is on the page. `frame` is its .dwe-chapter element and `ctx` is
 *                                 { reading, chat, drawer, redraw }: whether a finished chapter is being read, the
 *                                 chat being shown (SillyTavern's open one, or the finished chapter's: `messages()`),
 *                                 the drawer (below), and `redraw()`, which has the messages' buttons looked at
 *                                 again on the next frame
 *   renew(play)                   the chapter in play was read again
 *   unmount()                     the view is leaving the page; its elements go with it
 *   click(action, btn), submit(action, form), change(input)
 *                                 for any action that doesn't start with `chapter-`; answer true when it was the tool's
 *   escape()                      Escape was pressed; answer true when the tool had something of its own to undo
 *   heard(what, ...details)       the chat changed: SillyTavern's event name, as `st.chat.watch` gives it (a reply
 *                                 arrived, a message was edited, swiped or deleted), and whatever SillyTavern said
 *                                 with it (the kind of reply that is starting). Never for each word of a reply
 *                                 still being written
 *   outgoing(text)                the player is sending `text`; answers the text to hand SillyTavern in its place
 *   sent(taken)                   afterwards: whether SillyTavern took the message
 *   drawerClosed()                the tool's drawer was closed (✕, Escape, or another tool opened it)
 *
 * The drawer is one panel shared by every tool, so two never fight for the
 * screen: `drawer.open(name, title)` opens it for a tool, closing whichever
 * tool had it, and answers the element to draw into; `drawer.close()`,
 * `drawer.owner()` (the name of the tool that has it, or '') and
 * `drawer.body()` (that element while it is open, or null) are the rest.
 * Its shell (title, close button, where it sits) is in chapter.css, as is
 * the look of a header button (dwe-ch-tool, and dwe-ch-tool-count for a
 * small number on it).
 */

import { chapterFrame, messageHtml, editHtml, partsOf, footHtml, kindOf, ownLook, thoughtsOf, versionsOf, sendingHtml, shownText, readProgress, LOOKS, normalizeLook } from './chapterScreens.js';
import { makeCast, makePresence } from './cast.js';
import { makeReadChat } from './readChat.js';
import { tellerOf } from './plainChat.js';
import { marksColours } from './speech.js';
import { failNoteHtml, unsentText } from './replyFailScreens.js';

export const PAGE = 30;      // messages drawn on entering, and more with each "Show earlier"
export const MOST = 150;     // past this many drawn, the oldest are let go while the newest are being read
export const KEEP = 60;
const NEAR = 8;              // this close to the bottom, in pixels, counts as reading the newest
const RECAST_EVERY = 30;     // frames between looks at who a streaming reply has named (only while lines are written in a speaker's colour)

const NOT_CONNECTED = 'SillyTavern isn\'t connected to a model, so nobody can reply. Connect under the plug icon in SillyTavern\'s bar at the top, then send again. Your message is still in the box.';
const NOT_TAKEN = 'SillyTavern didn\'t take the message, so nothing was sent. It is back in the box. SillyTavern\'s own notice says why.';
const BUSY = 'Wait for the reply to finish, or press Stop, before changing a message.';
const NOT_CONNECTED_AGAIN = 'SillyTavern isn\'t connected to a model, so nobody can reply. Connect under the plug icon in SillyTavern\'s bar at the top, then try again.';

/** What a button may still do while a finished chapter is read. */
const READING_ACTIONS = ['chapter-options', 'chapter-later'];

const blankUi = () => ({ editing: -1, confirming: -1, open: -1 });

/**
 * @param {object} deps
 * @param {object} deps.st    src/sillytavern.js (its `chat` is the open chat)
 * @param {object} deps.play  src/play.js: the chapter in play
 * @param {{ get(): string, set(look: string): void }} [deps.look]  where the chosen look of Doom Scroll is kept ('rows' or 'cards'); kept here when left out
 * @param {object[]} [deps.tools]  the parts of the app that live in this view (see the top of this file)
 * @param {Window} [deps.win]
 */
export function makeChapterView({ st, play, look = null, tools = [], win = globalThis.window, log = console }) {
    let chat = st.chat;          // the messages being shown: SillyTavern's open chat, or a finished chapter's (src/readChat.js)
    let reading = null;          // what `mount` was handed for a finished chapter, while one is being read
    let given = null;            // what `mount` was handed in place of the chapter in play: a finished chapter, or an ordinary chat
    let plain = false;           // an ordinary SillyTavern chat is up (src/plainChat.js)
    const presence = makePresence();    // who an ordinary chat's text has named
    let chosenLook = LOOKS[0];
    const looks = look || { get: () => chosenLook, set: (v) => { chosenLook = v; } };
    const drafts = new Map();    // chapter id → what was left in the message box

    let root = null;             // the app's element while this view is on it
    let el = null;               // this view's own elements
    let now = null;              // the chapter in play being shown
    let cast = null;
    let castVersion = 0;
    let presentKey = '';         // who the cast was last made with, to know when it is out of date
    let sinceCast = 0;           // frames since the cast was last checked while a reply streams
    let first = 0;               // the place in the chat of the first drawn message
    let items = [];              // one per drawn message, in order
    let ui = blankUi();
    let frame = 0;               // the waiting animation frame, or 0
    let changed = false;         // something other than the newest message's text may differ
    let stuck = true;            // following the newest text
    let holding = false;         // a finger is on the list
    let lastTop = 0;             // where the list was scrolled to when last looked at
    let wasBusy = false;
    let sending = null;          // { text, from } while a sent message waits for SillyTavern to take it
    let stopWatching = null;
    let stopFailures = null;     // ends hearing of a failed reply (st.chat.onFailure)
    let failed = null;           // the last reply's failure, while its note is under the newest message (src/replyFails.js)
    let failedHtml = '';         // that note as it was last put on the page
    let offersAgain = false;     // nothing is being written and no note is up: the newest message, when it is the player's own, offers "Send again"
    let sizeWatch = null;

    const growsByHand = !(win.CSS && win.CSS.supports && win.CSS.supports('field-sizing', 'content'));
    const q = (sel) => root.querySelector(sel);
    const fromHtml = (html) => { const t = root.ownerDocument.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };

    // ─── Tools and their drawer ─────────────────────────────────────────────

    let drawerOwner = '';        // the name of the tool whose drawer is open, or ''

    /** The tools that take part: every one in a chapter, none in an ordinary chat, which has no chapter for them to work on and is sent as it was written. */
    const toolsHere = () => (plain ? [] : tools);

    /** Calls fn with each tool. One tool failing never stops the view or the other tools. */
    function eachTool(fn) {
        for (const tool of toolsHere()) {
            try { fn(tool); } catch (err) { log.error('[Dooms World Engine] a chapter tool failed', err); }
        }
    }

    /** Offers something to each tool in turn until one says it was theirs. */
    function someTool(method, ...args) {
        for (const tool of toolsHere()) {
            if (typeof tool[method] !== 'function') continue;
            try { if (tool[method](...args)) return true; } catch (err) { log.error('[Dooms World Engine] a chapter tool failed', err); return true; }
        }
        return false;
    }

    const markDrawerButtons = () => { for (const b of root.querySelectorAll('.dwe-ch-head [data-drawer]')) b.setAttribute('aria-expanded', b.dataset.drawer === drawerOwner ? 'true' : 'false'); };

    function closeDrawer() {
        if (!root || !drawerOwner) return false;
        const name = drawerOwner;
        const had = el.drawer.contains(root.ownerDocument.activeElement);
        drawerOwner = '';
        el.drawer.hidden = true;
        el.drawerBody.innerHTML = '';
        delete el.drawer.dataset.tool;
        el.frame.classList.remove('dwe-ch-drawer-open');
        markDrawerButtons();
        eachTool((tool) => { if (tool.name === name && tool.drawerClosed) tool.drawerClosed(); });
        if (had) { const btn = root.querySelector(`.dwe-ch-head [data-drawer="${name}"]`); if (btn) btn.focus(); }    // back to the button that opened it
        follow();
        return true;
    }

    const drawer = {
        open(name, title = '') {
            if (!root || !name) return null;
            if (drawerOwner && drawerOwner !== name) closeDrawer();
            const fresh = drawerOwner !== name;
            drawerOwner = name;
            el.drawerTitle.textContent = title;
            el.drawer.setAttribute('aria-label', title);
            el.drawer.dataset.tool = name;
            el.drawer.hidden = false;
            el.frame.classList.add('dwe-ch-drawer-open');
            markDrawerButtons();
            if (fresh) { el.drawerBody.innerHTML = ''; el.drawerBody.scrollTop = 0; el.drawer.focus({ preventScroll: true }); }
            follow();
            return el.drawerBody;
        },
        close: () => closeDrawer(),
        owner: () => drawerOwner,
        body: () => (root && drawerOwner ? el.drawerBody : null),
    };

    // ─── The cast ───────────────────────────────────────────────────────────

    const idsOf = (list) => list.map(c => c.id).join(' ');

    /** Who an ordinary chat's text has named so far: the cast its coloured lines are matched against. */
    const presentHere = () => presence(now.library, [], chat.messages());

    /** Whose a message's unmarked text is: the narrator's in a chapter (''), the message's own name in an ordinary chat. */
    const teller = (m) => (plain ? tellerOf(m) : '');

    function castFrom(current) {
        now = current;
        const present = plain ? presentHere() : (now.present || []);
        presentKey = idsOf(present);
        cast = makeCast(now.library, now.players, present);
        castVersion++;
    }

    /**
     * With lines written in a speaker's colour, whose colour is whose depends on who
     * the text has named so far. Keeps the cast up with that; answers whether
     * it changed.
     */
    function recast() {
        sinceCast = 0;
        if (reading || (!plain && !marksColours(now.marking))) return false;    // a finished chapter's cast was worked out when it was read
        const present = plain ? presentHere() : play.present();    // an ordinary chat may hold marks of either kind, so who it names is always kept up
        const key = idsOf(present);
        if (key === presentKey) return false;
        presentKey = key;
        cast = makeCast(now.library, now.players, present);
        castVersion++;
        return true;
    }

    // ─── Drawing ────────────────────────────────────────────────────────────

    /** What a message's own element depends on: change it and the whole element is made again. */
    function shapeOf(m, i) {
        if (ui.editing === i) return 'editing';
        const kind = kindOf(m);
        if (kind !== 'own') return `${kind}|${thoughtsOf(m) ? 't' : ''}`;
        const look = ownLook(m, cast);
        return `own|${look.name}|${look.color}|${look.picture}`;
    }

    /** The buttons the tools put on one message, as markup. */
    function toolFeet(i, kind) {
        let html = '';
        eachTool((tool) => { if (tool.footHtml) html += tool.footHtml({ i, kind, reading: !!reading }) || ''; });
        return html;
    }

    /** What the tools put behind one message's ⋯, as markup. */
    function toolMore(i, kind) {
        let html = '';
        eachTool((tool) => { if (tool.moreHtml) html += tool.moreHtml({ i, kind, reading: !!reading }) || ''; });
        return html;
    }

    const footState = (i, m, n) => ({ i, kind: kindOf(m), last: i === n - 1, open: ui.open === i, confirming: ui.confirming === i, canSwipe: chat.canSwipe(), versions: versionsOf(m), locked: !!reading, tools: toolFeet(i, kindOf(m)), more: ui.open === i && !reading ? toolMore(i, kindOf(m)) : '', again: offersAgain && i === n - 1 });

    /** A drawn message's record, with what was last put on the page for it. */
    function stamp(item, m, i, parts, streaming, foot) {
        item.m = m;
        item.i = i;
        item.shape = shapeOf(m, i);
        item.text = shownText(m);
        item.version = m.swipe_id;
        item.versions = Array.isArray(m.swipes) ? m.swipes.length : 0;
        item.thoughts = thoughtsOf(m);
        item.streaming = streaming;
        item.cast = castVersion;
        item.parts = parts ? parts.map(p => ({ key: p.key, text: p.text })) : [];
        item.foot = foot;
        return item;
    }

    function build(m, i, n, streaming) {
        if (ui.editing === i) return stamp({ el: fromHtml(editHtml(m, i)) }, m, i, null, streaming, '');
        const parts = partsOf(m, cast, { streaming, teller: teller(m) });
        const state = footState(i, m, n);
        return stamp({ el: fromHtml(messageHtml(m, i, cast, { ...state, streaming, parts })) }, m, i, parts, streaming, footHtml(state));
    }

    /** Puts a message's blocks on the page, touching only those that differ from what is there. */
    function drawParts(item, parts) {
        const body = item.el.classList.contains('dwe-msg-body') ? item.el : item.el.querySelector('.dwe-msg-body');
        const before = item.parts;
        for (let k = 0; k < parts.length; k++) {
            const p = parts[k];
            if (k >= before.length) { body.insertAdjacentHTML('beforeend', p.html); continue; }
            const node = body.children[k];
            if (before[k].key !== p.key) node.outerHTML = p.html;
            else if (before[k].text !== p.text) (node.classList.contains('dwe-txt') ? node : node.querySelector('.dwe-txt')).innerHTML = p.text;
        }
        while (body.children.length > parts.length) body.lastElementChild.remove();
        item.parts = parts.map(p => ({ key: p.key, text: p.text }));
    }

    /** Brings one drawn message up to date. Answers whether anything on the page changed. */
    function refresh(item, m, i, n, streaming, { footToo = true } = {}) {
        if (item.m !== m || item.i !== i || item.shape !== shapeOf(m, i)) {
            const next = build(m, i, n, streaming);
            item.el.replaceWith(next.el);
            Object.assign(item, next);
            return true;
        }
        if (ui.editing === i) return false;    // the edit box is the player's; leave it be
        let touched = false;
        const text = shownText(m);
        const versions = Array.isArray(m.swipes) ? m.swipes.length : 0;
        if (item.text !== text || item.streaming !== streaming || item.version !== m.swipe_id || item.versions !== versions || item.cast !== castVersion) {
            drawParts(item, partsOf(m, cast, { streaming, teller: teller(m) }));
            item.text = text;
            item.streaming = streaming;
            item.version = m.swipe_id;
            item.versions = versions;
            item.cast = castVersion;
            touched = true;
        }
        const thoughts = thoughtsOf(m);
        if (item.thoughts !== thoughts) {
            const box = item.el.querySelector('.dwe-thoughts-text');
            if (box) box.textContent = thoughts;
            item.thoughts = thoughts;
            touched = true;
        }
        if (footToo) {
            const foot = footHtml(footState(i, m, n));
            if (item.foot !== foot) {
                const holder = item.el.querySelector('.dwe-msg-foot');
                if (holder) holder.innerHTML = foot;
                item.foot = foot;
                touched = true;
            }
        }
        return touched;
    }

    /** Whether the newest message is a reply still being written. */
    const writing = (list, busy) => busy && list.length > 0 && !list[list.length - 1].is_user;

    /**
     * How the last reply failed, when it did and the chat still stands as it
     * left it (src/replyFails.js, through `st.chat.failure`). A finished
     * chapter has no replies to fail.
     */
    const failureNow = () => (!reading && typeof chat.failure === 'function' ? chat.failure() : null);

    /** One pass over the drawn messages: add, drop and rewrite whatever differs from SillyTavern's list. */
    function reconcile() {
        recast();
        const list = chat.messages();
        const n = list.length;
        const busy = chat.busy();
        // A reply that failed leaves a note under the newest message. A message that was never sent is told of over
        // the message box instead (`send`), where its words are again.
        const fail = busy || sending ? null : failureNow();
        failed = fail && fail.kind !== 'unsent' ? fail : null;
        offersAgain = !reading && !busy && !sending && !failed;
        if (first > n) first = Math.max(0, n - PAGE);
        if (sending && list.slice(sending.from).some(m => m.is_user)) el.sending.innerHTML = '';    // SillyTavern has the message now; it is drawn from the list
        const want = n - first;
        const live = writing(list, busy);
        for (let k = 0; k < want; k++) {
            const i = first + k;
            const streaming = live && i === n - 1;
            if (k < items.length) refresh(items[k], list[i], i, n, streaming);
            else { const item = build(list[i], i, n, streaming); el.messages.appendChild(item.el); items.push(item); }
        }
        while (items.length > want) items.pop().el.remove();
        if (!reading && stuck && !holding && items.length > MOST) {
            for (const gone of items.splice(0, items.length - KEEP)) gone.el.remove();
            first = n - items.length;
        }
        el.earlier.hidden = first === 0;
        el.none.hidden = n > 0 || busy || !!sending;
        el.waiting.hidden = !(busy || sending) || live;
        if (el.failed) {
            const note = failed ? failNoteHtml(failed, { canSwipe: chat.canSwipe() }) : '';
            if (note !== failedHtml) { el.failed.innerHTML = note; failedHtml = note; }    // only when it differs, so its Details stay open while they are read
        }
        if (reading) {
            const more = chat.hasMore();
            el.later.hidden = !more;
            el.shown.hidden = !more;
            if (more) el.shown.textContent = readProgress(n, chat.total());
        }
        if (busy !== wasBusy) {
            el.send.hidden = busy;
            el.stop.hidden = !busy;
            el.list.classList.toggle('dwe-ch-busy', busy);
            wasBusy = busy;
        }
    }

    const follow = () => { if (el && !reading && stuck && !holding) { el.scroll.scrollTop = el.scroll.scrollHeight; lastTop = el.scroll.scrollTop; } };    // a chapter being read stays where its reader is

    function tick() {
        frame = 0;
        if (!root) return;
        const list = chat.messages();
        const n = list.length;
        const busy = chat.busy();
        const newest = items[items.length - 1];
        const sameShape = !changed && busy === wasBusy && n - first === items.length && (!newest || newest.m === list[n - 1]);
        changed = false;
        if (!sameShape || (busy && ++sinceCast >= RECAST_EVERY && recast())) { reconcile(); follow(); } else if (newest && refresh(newest, list[n - 1], n - 1, n, writing(list, busy), { footToo: false })) follow();
        if (busy || sending) frame = win.requestAnimationFrame(tick);
    }

    /** Brings the page up to date now: for what the player just pressed, which should answer at once. */
    function redraw() {
        changed = false;
        reconcile();
        follow();
    }

    /** Asks for a look at the chat on the next frame. `all`: more than the newest message's text may differ. */
    function wake(all = true) {
        if (all) changed = true;
        if (root && !frame) frame = win.requestAnimationFrame(tick);
    }

    // ─── The reader's place ────────────────────────────────────────────────

    /**
     * The reader lets go of the newest text only by moving up themselves,
     * and takes it up again by reaching the bottom. Text growing below them
     * is neither.
     */
    function onScroll() {
        if (!el || holding) return;    // a scroll the browser reports late, after the view has left the page, is nobody's
        const s = el.scroll;
        if (s.scrollHeight - s.scrollTop - s.clientHeight <= NEAR) stuck = true;
        else if (s.scrollTop < lastTop - 1) stuck = false;
        lastTop = s.scrollTop;
        el.latest.hidden = stuck || !!reading;
    }
    const onTouchStart = () => { holding = true; };
    const onTouchEnd = () => { holding = false; onScroll(); };

    /** On phones whose keyboard covers the page instead of shrinking it, makes room for the keyboard. */
    function fit() {
        const vv = win.visualViewport;
        if (!root || !vv) return;
        const covered = win.innerHeight - vv.height - vv.offsetTop;
        root.style.setProperty('--dwe-keyboard', covered > 60 ? `${Math.round(covered)}px` : '0px');
        follow();
    }

    /** Where the browser can't size the message box to its text by itself, this does. */
    function grow() {
        el.box.style.height = 'auto';
        if (el.box.value) el.box.style.height = `${el.box.scrollHeight + 2}px`;
    }
    const setBox = (text) => { el.box.value = text; if (growsByHand) grow(); };

    function showError(text) {
        el.error.textContent = text;
        el.error.hidden = !text;
    }

    // ─── What the player does ──────────────────────────────────────────────

    async function send() {
        if (reading || chat.busy() || sending) return;
        const text = el.box.value;
        showError('');
        if (!chat.connected()) { showError(NOT_CONNECTED); return; }
        const chapterId = now.chapter.id;
        let out = text;    // what SillyTavern is handed: the player's words, and whatever a tool rides on them (a roll)
        eachTool((tool) => { if (tool.outgoing) { const next = tool.outgoing(out); if (typeof next === 'string') out = next; } });
        sending = { text, from: chat.messages().length };
        setBox('');
        if (out.trim()) el.sending.innerHTML = sendingHtml(out, st.userName(), cast);
        ui = blankUi();
        stuck = true;
        el.latest.hidden = true;
        follow();
        wake();
        let taken = false;
        try { taken = await chat.send(out); } catch (err) { log.error('[Dooms World Engine] sending failed', err); }
        sending = null;
        eachTool((tool) => { if (tool.sent) tool.sent(taken); });
        if (!root || !now || now.chapter.id !== chapterId) {    // the view moved on while the reply was written
            if (!taken) drafts.set(chapterId, text);
            return;
        }
        el.sending.innerHTML = '';
        if (!taken) {
            setBox(text);
            const fail = failureNow();
            showError(fail && fail.kind === 'unsent' ? unsentText(fail) : NOT_TAKEN);
        }
        wake();
    }

    /** Runs something SillyTavern does to the chat, and keeps the page in step while it runs. */
    async function act(fn, { toBottom = false } = {}) {
        if (reading) return;
        if (chat.busy() || sending) { showError(BUSY); return; }
        showError('');
        ui = blankUi();
        if (toBottom) { stuck = true; el.latest.hidden = true; }
        const done = fn();
        wake();
        try { await done; } catch (err) {
            log.error('[Dooms World Engine] the chapter view', err);
            if (!failureNow()) showError('That didn\'t work. Nothing was changed; try again.');    // a reply that failed says so itself, under the newest message
        }
        wake();
    }

    /**
     * Asks again for a reply that failed, or that the newest message never
     * got. `how` is what the failed reply left to do (src/replyFailScreens.js
     * `waysOf`). The player's message is in the chat already and is never
     * added a second time: asking for a reply with nothing in the box is
     * SillyTavern's own way of asking for one.
     */
    function retry(how) {
        if (reading) return;
        if (!chat.connected()) { showError(NOT_CONNECTED_AGAIN); return; }
        const ask = how === 'continue' ? () => chat.continueReply()
            : how === 'regenerate' ? () => chat.regenerate()
                : how === 'swipe' ? () => chat.swipe('right')
                    : () => chat.send('');
        act(ask, { toBottom: true });
    }

    function showEarlier() {
        const s = el.scroll;
        const height = s.scrollHeight;
        const top = s.scrollTop;
        const list = chat.messages();
        const from = Math.max(0, first - PAGE);
        const added = [];
        const holder = root.ownerDocument.createDocumentFragment();
        for (let i = from; i < first && i < list.length; i++) {
            const item = build(list[i], i, list.length, false);
            holder.appendChild(item.el);
            added.push(item);
        }
        el.messages.prepend(holder);
        items = [...added, ...items];
        first = from;
        el.earlier.hidden = first === 0;
        s.scrollTop = top + (s.scrollHeight - height);    // what was being read stays where it was
        lastTop = s.scrollTop;
        onScroll();
    }

    function openEdit(i) {
        if (reading) return;
        if (chat.busy() || sending) { showError(BUSY); return; }
        showError('');
        ui = { ...blankUi(), editing: i };
        reconcile();
        const box = root.querySelector('.dwe-ch-editbox');
        if (box) { box.focus(); box.setSelectionRange(box.value.length, box.value.length); }
    }

    function click(action, btn) {
        if (!root) return false;
        if (!action.startsWith('chapter-')) return someTool('click', action, btn);
        if (action === 'chapter-drawer-close') { closeDrawer(); return true; }
        if (reading && !READING_ACTIONS.includes(action)) return true;    // nothing that changes a finished chapter
        const i = Number(btn.dataset.i);
        switch (action) {
            case 'chapter-later': if (reading && chat.more()) redraw(); break;
            case 'chapter-stop': chat.stop(); wake(); break;
            case 'chapter-latest': stuck = true; el.latest.hidden = true; follow(); break;
            case 'chapter-earlier': showEarlier(); break;
            case 'chapter-options': {
                const open = el.options.hidden;
                el.options.hidden = !open;
                btn.setAttribute('aria-expanded', open ? 'true' : 'false');
                break;
            }
            case 'chapter-tools': ui = { ...blankUi(), open: ui.open === i ? -1 : i }; redraw(); break;
            case 'chapter-edit': openEdit(i); break;
            case 'chapter-edit-cancel': ui = blankUi(); redraw(); break;
            case 'chapter-delete-ask': ui = { ...blankUi(), confirming: i }; redraw(); break;
            case 'chapter-delete-no': ui = blankUi(); redraw(); break;
            case 'chapter-delete-yes': act(() => chat.remove(i)); break;
            case 'chapter-regenerate': act(() => chat.regenerate(), { toBottom: true }); break;
            case 'chapter-continue': act(() => chat.continueReply(), { toBottom: true }); break;
            case 'chapter-swipe': act(() => chat.swipe(btn.dataset.way === 'left' ? 'left' : 'right'), { toBottom: true }); break;
            case 'chapter-again': retry('again'); break;
            case 'chapter-retry': retry(btn.dataset.how || 'again'); break;
            case 'chapter-fail-dismiss': if (typeof chat.forgetFailure === 'function') chat.forgetFailure(); redraw(); break;
            default: return false;
        }
        return true;
    }

    function submit(action, form) {
        if (!root) return false;
        if (!action.startsWith('chapter-')) return someTool('submit', action, form);
        if (reading) return true;
        if (action === 'chapter-send') send();
        else if (action === 'chapter-edit-save') {
            const i = Number(form.dataset.i);
            const text = String(new FormData(form).get('text') ?? '');
            act(() => chat.edit(i, text));
        } else return false;
        return true;
    }

    /** A choice in the options changed. */
    function change(input) {
        if (!root) return false;
        if (someTool('change', input)) return true;
        if (!input.checked) return false;
        if (input.dataset.action === 'chapter-look') {
            const chosen = normalizeLook(input.value);
            looks.set(chosen);
            for (const one of LOOKS) el.frame.classList.toggle(`dwe-look-${one}`, one === chosen);    // only the styles differ: nothing is drawn again
            follow();
            return true;
        }
        if (input.dataset.action !== 'chapter-marking' || reading) return false;
        play.setMarking(input.value).then(() => { if (root) renew(); });
        return true;
    }

    function onKey(e) {
        if (e.key !== 'Enter' || e.shiftKey || e.isComposing || !chat.sendsOnEnter()) return;
        e.preventDefault();
        send();
    }

    /**
     * The phone's Back (src/phoneBack.js) closes the nearest thing that is open here: a tool's page or sheet,
     * the drawer, an edit, a question, the options. It never stops a reply. False: nothing was open.
     */
    function back() {
        if (!root) return false;
        if (someTool('escape')) return true;
        if (closeDrawer()) return true;
        if (ui.editing >= 0 || ui.confirming >= 0 || ui.open >= 0) { ui = blankUi(); redraw(); return true; }
        if (!el.options.hidden) { el.options.hidden = true; el.menu.setAttribute('aria-expanded', 'false'); return true; }
        return false;
    }

    /** Escape here undoes the nearest thing: what Back closes, then a reply being written. False: nothing to undo. */
    function escape() {
        if (!root) return false;
        if (back()) return true;
        if (chat.busy()) { chat.stop(); wake(); return true; }
        return !!el.box && root.ownerDocument.activeElement === el.box;    // Escape while writing never closes the app
    }

    // ─── On and off the page ───────────────────────────────────────────────

    /** Takes up the chapter in play again: its cast, and how speakers are marked. */
    function renew() {
        if (plain) { if (root && recast()) wake(); return; }    // an ordinary chat has no chapter to read again: only who it names may have changed
        const current = play.current();
        if (!current || !root || reading) return;
        castFrom(current);
        eachTool((tool) => { if (tool.renew) tool.renew(now); });
        wake();
    }

    function unmount() {
        if (!root) return;
        eachTool((tool) => { if (tool.unmount) tool.unmount(); });
        drawerOwner = '';
        if (now && el && el.box) drafts.set(now.chapter.id, el.box.value);
        if (frame) win.cancelAnimationFrame(frame);
        frame = 0;
        if (stopWatching) stopWatching();
        if (stopFailures) stopFailures();
        if (sizeWatch) sizeWatch.disconnect();
        if (win.visualViewport) { win.visualViewport.removeEventListener('resize', fit); win.visualViewport.removeEventListener('scroll', fit); }
        if (el && el.scroll) {    // the browser may still have a scroll to report for a list that is about to go
            el.scroll.removeEventListener('scroll', onScroll);
            el.scroll.removeEventListener('touchstart', onTouchStart);
            el.scroll.removeEventListener('touchend', onTouchEnd);
            el.scroll.removeEventListener('touchcancel', onTouchEnd);
        }
        root.querySelector('.dwe-chapter')?.remove();
        root.classList.remove('dwe-root-chapter');
        root.style.removeProperty('--dwe-keyboard');
        root = null;
        el = null;
        now = null;
        items = [];
        stopWatching = null;
        stopFailures = null;
        failed = null;
        failedHtml = '';
        sizeWatch = null;
        chat = st.chat;
        reading = null;
        given = null;
        plain = false;
    }

    /**
     * Shows a chapter on the app's element. Answers false when that chapter
     * isn't the one in play (SillyTavern has another chat open, or none).
     * @param {Element} target
     * @param {string} chapterId
     * @param {{ current: object, messages: object[] } | { current: object, live: true } | null} [source]
     *   in place of the chapter in play: a finished chapter to read (src/play.js `read`), or, with `live`, an
     *   ordinary chat that SillyTavern has open (src/plainChat.js `chatRecord`), shown and written to as it is
     */
    function mount(target, chapterId, source = null) {
        const current = source ? source.current : play.current();
        if (!current || (chapterId && current.chapter.id !== chapterId)) { unmount(); return false; }
        if (root === target && now && now.chapter.id === current.chapter.id && given === source && target.querySelector('.dwe-chapter')) return true;
        unmount();
        root = target;
        given = source;
        plain = !!(source && source.live);
        reading = plain ? null : source;
        chat = reading ? makeReadChat(source.messages) : st.chat;
        castFrom(current);
        ui = blankUi();
        root.classList.add('dwe-root-chapter');
        let heads = '';
        eachTool((tool) => { if (tool.headHtml) heads += tool.headHtml(now, { reading: !!reading }) || ''; });
        root.innerHTML = chapterFrame(now, { draft: drafts.get(now.chapter.id) || '', look: normalizeLook(looks.get()), reading: !!reading, tools: heads });
        el = {
            frame: q('.dwe-chapter'), scroll: q('.dwe-ch-scroll'), list: q('.dwe-ch-list'), messages: q('.dwe-ch-messages'), earlier: q('.dwe-ch-earlier'), none: q('.dwe-ch-none'),
            sending: q('.dwe-ch-sending'), waiting: q('.dwe-ch-waiting'), failed: q('.dwe-ch-failed'), latest: q('.dwe-ch-latest'), error: q('.dwe-ch-error'),
            box: q('.dwe-ch-box'), send: q('.dwe-ch-send'), stop: q('.dwe-ch-stop'), options: q('.dwe-ch-options'), menu: q('.dwe-ch-menu'),
            later: q('.dwe-ch-later'), shown: q('.dwe-ch-shown'),
            drawer: q('.dwe-ch-drawer'), drawerTitle: q('.dwe-ch-drawer-title'), drawerBody: q('.dwe-ch-drawer-body'),
        };
        drawerOwner = '';
        first = reading ? 0 : Math.max(0, chat.messages().length - PAGE);    // a finished chapter is read from its start
        items = [];
        stuck = !reading;
        holding = false;
        lastTop = 0;
        wasBusy = false;
        changed = false;
        failed = null;
        failedHtml = '';
        reconcile();
        follow();
        el.scroll.addEventListener('scroll', onScroll, { passive: true });
        el.scroll.addEventListener('touchstart', onTouchStart, { passive: true });
        el.scroll.addEventListener('touchend', onTouchEnd, { passive: true });
        el.scroll.addEventListener('touchcancel', onTouchEnd, { passive: true });
        if (el.box) {
            el.box.addEventListener('keydown', onKey);
            if (growsByHand) { el.box.addEventListener('input', grow); grow(); }
        }
        stopWatching = chat.watch((what, ...details) => {
            const whole = what !== 'STREAM_TOKEN_RECEIVED';
            wake(whole);
            if (whole) eachTool((tool) => { if (tool.heard) tool.heard(what, ...details); });
        });
        // A failed reply's note may have more to say a moment after the reply ended (what the request was answered is read late).
        if (!reading && typeof chat.onFailure === 'function') stopFailures = chat.onFailure(() => wake());
        if (el.failed) el.failed.addEventListener('toggle', follow, true);    // its Details, opened at the end of the chat, are brought into view (a toggle does not bubble: heard on its way down)
        if (win.ResizeObserver) { sizeWatch = new win.ResizeObserver(follow); sizeWatch.observe(el.scroll); }
        if (win.visualViewport) { win.visualViewport.addEventListener('resize', fit); win.visualViewport.addEventListener('scroll', fit); fit(); }
        if (chat.busy()) wake();
        const ctx = { reading: !!reading, chat, drawer, redraw: () => wake() };
        eachTool((tool) => { if (tool.mount) tool.mount(el.frame, now, ctx); });
        return true;
    }

    return {
        mount,
        unmount,
        /** After SillyTavern opened a chat for the same chapter again (a reload), or the library changed. */
        renew,
        mounted: () => !!root,
        /** Whether what is up is a finished chapter, only read. */
        reading: () => !!reading,
        /** Whether what is up is an ordinary SillyTavern chat, not a chapter. */
        plain: () => plain,
        chapterId: () => (now ? now.chapter.id : ''),
        click,
        submit,
        change,
        escape,
        back,
    };
}
