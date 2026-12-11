/**
 * Picking a kept reply back up after the page was reloaded.
 *
 * When the page only froze (the usual case when a phone locks), the reply
 * carries on by itself (src/keptReplies.js). When the browser threw the
 * page away, nothing is left in the page to carry on, so each reply is
 * started with a note saying which chat it is for and what that chat
 * looked like. When the chat is next opened and still looks the same, the
 * reply is asked for again the ordinary way, and the request is answered
 * from the kept reply instead of the model.
 *
 * Pure but for what is passed in.
 */

import { KEPT } from './keptReplies.js';

/** SillyTavern's name for the connection in use, to the plugin's name for its replies. */
const TARGET_OF_API = Object.freeze({
    openai: KEPT['/api/backends/chat-completions/generate'],
    textgenerationwebui: KEPT['/api/backends/text-completions/generate'],
    kobold: KEPT['/api/backends/kobold/generate'],
    novel: KEPT['/api/novelai/generate'],
});
export const targetOfApi = (api) => TARGET_OF_API[api] || '';

/** A short stable number for a text (FNV-1a), as text. */
export function hash(text) {
    let h = 0x811c9dc5;
    const s = String(text);
    for (let i = 0; i < s.length; i += 1) {
        h ^= s.charCodeAt(i);
        h = Math.imul(h, 0x01000193);
    }
    return (h >>> 0).toString(36);
}

/** Tells one message from another without keeping its words. */
export function fingerprint(message) {
    if (!message) return 'none';
    return `${message.is_user ? 'u' : 'c'}.${hash(`${message.send_date || ''}|${message.mes || ''}`)}`;
}

/** The note kept with a reply: its chat, and how the chat stood when the reply was asked for. */
export function tagOf({ key, type, messages, browser, group = false }) {
    return { chat: key, type, length: messages.length, last: fingerprint(messages[messages.length - 1]), browser, ...(group ? { group: true } : {}) };
}

/** The kinds of reply that can be asked for again after a reload. A new swipe can't be yet. */
const AGAIN = new Set(['normal', 'regenerate', 'continue']);

/**
 * The kept reply that belongs to the open chat, and how to ask for it
 * again, or null. Only a reply this browser asked for, that no page is
 * reading, in a chat that still ends where it did.
 */
export function choose(replies, { key, messages, browser, target }) {
    if (!key || !browser) return null;
    const last = fingerprint(messages[messages.length - 1]);
    let best = null;
    for (const r of Array.isArray(replies) ? replies : []) {
        const tag = r && r.tag;
        if (!tag || r.taken || r.attached || (r.state !== 'running' && r.state !== 'done')) continue;
        if (tag.chat !== key || tag.browser !== browser || tag.group || r.target !== target || !AGAIN.has(tag.type)) continue;
        let how = '';
        if (tag.length === messages.length && tag.last === last) {
            how = tag.type === 'continue' ? 'continue' : 'normal';
        } else if (tag.type === 'regenerate' && messages.length === tag.length + 1 && messages.length >= 2
            && fingerprint(messages[messages.length - 2]) === tag.last && !messages[messages.length - 1].is_user) {
            // The reply being replaced was still in the saved chat: replace it, as was asked.
            how = 'regenerate';
        }
        if (how && (!best || r.started > best.reply.started)) best = { reply: r, how };
    }
    return best;
}

/** The chat's own name out of its key (`c:<card>|<chat name>`). */
export const chatNameOf = (key) => String(key || '').split('|').slice(1).join('|');

/**
 * This browser's kept replies that are waiting in a chat other than the
 * open one. They can only be picked up in their own chat.
 */
export function waitingElsewhere(replies, { key, browser }) {
    return (Array.isArray(replies) ? replies : []).filter((r) => {
        const tag = r && r.tag;
        return tag && tag.chat && tag.chat !== key && tag.browser === browser && !tag.group && AGAIN.has(tag.type)
            && !r.taken && !r.attached && (r.state === 'running' || r.state === 'done');
    });
}

/**
 * @param {object} deps
 * @param {object} deps.st       the SillyTavern side: onGeneration(name, fn), onChatChanged(fn), chatNow(), api(), connected(), generate(type, options)
 * @param {object} deps.keeper   src/keptReplies.js
 * @param {string} deps.browser  this browser's own id
 * @param {() => boolean} [deps.typing]   whether a message is being written
 * @param {{ pickedUp?(): void, elsewhere?(chatName: string): void }} [deps.notify]
 */
export function makePickup({ st, keeper, browser, typing = () => false, notify = {}, wait = (ms) => new Promise(r => setTimeout(r, ms)), settleMs = 800, retryMs = 1500, retries = 20, log = console }) {
    let asked = null;       // { type } from when a reply is asked for until its request leaves
    let ready = false;      // the request is about to leave
    let generating = false;
    let looking = false;
    let again = false;      // the chat changed while a look was under way
    const told = new Set();   // replies the person has been told are waiting in another chat

    st.onGeneration('started', (type, options, dryRun) => {
        if (dryRun) return;
        generating = true;
        asked = { type: type || 'normal' };
        ready = false;
    });
    st.onGeneration('afterData', (data, dryRun) => { if (!dryRun && asked) ready = true; });
    const done = () => { generating = false; asked = null; ready = false; };
    st.onGeneration('ended', done);
    st.onGeneration('stopped', done);

    /** Looks for a kept reply for the open chat and picks it up. Says so once when one waits in another chat. */
    async function look() {
        if (looking) { again = true; return; }
        looking = true;
        again = false;
        try {
            await wait(settleMs);
            for (let attempt = 0; attempt <= retries; attempt += 1) {
                const chat = st.chatNow();
                if (generating || keeper.following()) return;
                const waiting = await keeper.waiting();
                for (const r of waitingElsewhere(waiting, { key: chat.key, browser })) {
                    if (told.has(r.id)) continue;
                    told.add(r.id);
                    if (notify.elsewhere) notify.elsewhere(chatNameOf(r.tag.chat));
                }
                if (!chat.key) return;
                const found = choose(waiting, { key: chat.key, messages: chat.messages, browser, target: targetOfApi(st.api()) });
                if (!found) return;
                const same = st.chatNow();
                if (same.key !== chat.key || same.messages.length !== chat.messages.length) return;
                if (!st.connected() || typing()) { await wait(retryMs); continue; }
                if (generating || keeper.following()) return;
                keeper.arm(found.reply);
                if (notify.pickedUp) notify.pickedUp();
                try {
                    await st.generate(found.how, found.how === 'normal' ? { automatic_trigger: true } : {});
                } finally {
                    keeper.disarm(found.reply.id);
                }
                return;
            }
        } catch (err) {
            log.warn('[Dooms World Engine] picking a kept reply back up failed', err);
        } finally {
            looking = false;
            if (again) look();
        }
    }

    st.onChatChanged(() => { look(); });

    return {
        look,

        /** The note for the request that is about to leave, or null when it isn't a reply in a chat. */
        take() {
            if (!asked || !ready) return null;
            const { type } = asked;
            asked = null;
            ready = false;
            if (type === 'quiet' || type === 'impersonate') return null;
            const chat = st.chatNow();
            return chat.key ? tagOf({ key: chat.key, type, messages: chat.messages, browser, group: chat.group }) : null;
        },
    };
}
