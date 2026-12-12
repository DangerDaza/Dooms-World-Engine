/**
 * SillyTavern's open chat, for the chapter view: its messages, what
 * changes them, and what a player does to them. Part of the one object
 * the rest of the code gets from src/sillytavern.js (as `st.chat`).
 *
 * The messages are SillyTavern's own array, never a copy, so a reply is
 * processed once (by SillyTavern) and only drawn here. Everything a player
 * does goes through SillyTavern's own functions, so its prompt building,
 * slash commands, saving and events all happen as they do in its own chat
 * screen. That screen is still there underneath, hidden; SillyTavern keeps
 * it in step by itself.
 */

/** The SillyTavern events after which the chat may look different. */
const WATCHED = [
    'CHAT_CHANGED', 'MESSAGE_SENT', 'MESSAGE_RECEIVED', 'MESSAGE_EDITED', 'MESSAGE_UPDATED', 'MESSAGE_DELETED',
    'MESSAGE_SWIPED', 'MESSAGE_SWIPE_DELETED', 'USER_MESSAGE_RENDERED', 'CHARACTER_MESSAGE_RENDERED',
    'GENERATION_STARTED', 'GENERATION_ENDED', 'GENERATION_STOPPED', 'STREAM_TOKEN_RECEIVED',
];

/**
 * @param {() => object} ctx  SillyTavern.getContext
 * @param {object} [opt]
 * @param {Document} [opt.doc]
 */
export function makeStChat(ctx, { doc = globalThis.document, log = console } = {}) {
    let running = 0;    // things started here that SillyTavern hasn't finished

    const track = async (fn) => {
        running++;
        try { return await fn(); } finally { running--; }
    };
    const box = () => doc.getElementById('send_textarea');
    const messages = () => { const list = ctx().chat; return Array.isArray(list) ? list : []; };
    /** Whether SillyTavern's own chat screen holds this message (it draws only the latest ones). */
    const drawnBySillyTavern = (i) => !!doc.querySelector(`#chat .mes[mesid="${Number(i)}"]`);

    return {
        /** SillyTavern's own list of messages. Read it, never keep or change it. */
        messages,

        /** Whether a reply is being made, or something started here is still running. */
        busy: () => running > 0 || doc.body.dataset.generating === 'true',

        /** Whether SillyTavern is writing a reply right now: its newest message may be half there. */
        writing: () => doc.body.dataset.generating === 'true',

        /** Whether SillyTavern is connected to a model. */
        connected: () => ctx().onlineStatus !== 'no_connection',

        /** Whether Enter should send (SillyTavern's own setting; on phones it usually makes a new line). */
        sendsOnEnter() {
            try { return !!ctx().shouldSendOnEnter(); } catch { return false; }
        },

        /**
         * Calls fn(what, ...details) after anything that may change the chat.
         * `what` is SillyTavern's event name, such as 'MESSAGE_RECEIVED'.
         * When fn answers a promise, SillyTavern waits for it before it
         * goes on, as it does for any listener. `only` names the events to
         * hear when not all of them are wanted: a part that works while
         * the chapter view is off the page should not be called for every
         * token of a reply.
         * @param {(what: string, ...details: any[]) => any} fn
         * @param {{ only?: string[] }} [opt]
         * @returns {() => void} stop watching
         */
        watch(fn, { only = null } = {}) {
            const c = ctx();
            const hooks = [];
            for (const what of only ? WATCHED.filter(w => only.includes(w)) : WATCHED) {
                const type = c.eventTypes && c.eventTypes[what];
                if (!type) continue;
                const failed = (err) => { log.error('[Dooms World Engine] after a change to the chat', err); };
                const hook = (...details) => {
                    try {
                        const done = fn(what, ...details);
                        return done && typeof done.then === 'function' ? done.catch(failed) : done;
                    } catch (err) { failed(err); return undefined; }
                };
                c.eventSource.on(type, hook);
                hooks.push([type, hook]);
            }
            return () => { for (const [type, hook] of hooks) ctx().eventSource.removeListener(type, hook); };
        },

        /**
         * Sends what the player wrote and asks for the reply, as SillyTavern's
         * own Send does: the text goes into its message box and it takes it
         * from there (so slash commands work too). With no text it only asks
         * for a reply. Resolves when the reply is finished: true, or false
         * when SillyTavern never took the text (it is then given back).
         */
        async send(text) {
            const input = box();
            if (!input) throw new Error('SillyTavern\'s message box was not found');
            input.value = text;
            try {
                await track(() => ctx().generate('normal'));
            } catch (err) {
                log.warn('[Dooms World Engine] the reply did not finish', err);    // SillyTavern says why in its own message
            }
            const left = !!text && input.value === text;
            if (left) input.value = '';
            return !left;
        },

        /** Stops the reply being made. */
        stop() { ctx().stopGeneration(); },

        /** Asks for the last reply again, in place of the one there. */
        regenerate: () => track(() => ctx().generate('regenerate')),

        /** Asks for the last reply to carry on from where it ends. */
        continueReply: () => track(() => ctx().generate('continue')),

        /** Whether this SillyTavern can swipe from outside its own chat screen. */
        canSwipe: () => { const s = ctx().swipe; return !!(s && typeof s.to === 'function'); },

        /**
         * Shows the last message's next or previous version; past the last
         * version, SillyTavern makes a new one. Without its slide animation,
         * which nobody would see.
         * @param {'left' | 'right'} direction
         */
        swipe(direction) {
            const s = ctx().swipe;
            if (!s || typeof s.to !== 'function') return Promise.resolve();
            return track(() => s.to(null, direction, { forceDuration: 0 }));
        },

        /** Changes a message's text, as SillyTavern's own edit does. */
        async edit(i, text) {
            const c = ctx();
            const m = c.chat[i];
            if (!m) return false;
            const next = typeof c.substituteParams === 'function' ? c.substituteParams(text) : text;
            m.mes = next;
            if (Array.isArray(m.swipes) && Number.isInteger(m.swipe_id) && m.swipe_id >= 0 && m.swipe_id < m.swipes.length) m.swipes[m.swipe_id] = next;
            if (m.extra && typeof m.extra === 'object') delete m.extra.display_text;
            if (c.chatMetadata) c.chatMetadata.tainted = true;
            await c.eventSource.emit(c.eventTypes.MESSAGE_EDITED, i);
            if (drawnBySillyTavern(i)) c.updateMessageBlock(i, c.chat[i]);
            await c.eventSource.emit(c.eventTypes.MESSAGE_UPDATED, i);
            await c.saveChat();
            return true;
        },

        /**
         * Puts a message's text right without it counting as the player's
         * edit: no edit events, and names in braces are left as written. For
         * a reply SillyTavern is still handing over (src/dicePlay.js rolls
         * its calls then). The text is changed before this first waits, so
         * with `save: false` SillyTavern's own save, which follows, keeps it.
         */
        async rewrite(i, text, { save = true } = {}) {
            const c = ctx();
            const m = c.chat[i];
            if (!m) return false;
            m.mes = text;
            if (Array.isArray(m.swipes) && Number.isInteger(m.swipe_id) && m.swipe_id >= 0 && m.swipe_id < m.swipes.length) m.swipes[m.swipe_id] = text;
            if (m.extra && typeof m.extra === 'object') delete m.extra.display_text;
            if (drawnBySillyTavern(i)) c.updateMessageBlock(i, m);
            if (save) await c.saveChat();
            return true;
        },

        /**
         * Deletes one message. SillyTavern's own delete does it when its chat
         * screen holds the message; an older one is taken out of the list,
         * saved, and the chat read again so SillyTavern's screen matches.
         */
        async remove(i) {
            const c = ctx();
            if (!c.chat[i]) return false;
            if (drawnBySillyTavern(i) && typeof c.deleteMessage === 'function') { await track(() => c.deleteMessage(i)); return true; }
            await track(async () => {
                c.chat.splice(i, 1);
                if (c.chatMetadata) c.chatMetadata.tainted = true;
                await c.saveChat();
                await c.reloadCurrentChat();
            });
            return true;
        },
    };
}
