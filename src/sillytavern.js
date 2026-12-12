/**
 * Everything Dooms World Engine asks of SillyTavern, in one place: the
 * hidden stage card, chapter chats, the player's name, the prompts and
 * its lorebooks.
 * The rest of the code gets this object and never touches SillyTavern.
 */

import { STAGE_FILE, STAGE_AVATAR, STAGE_NAME, chatLines, refOfMetadata } from './chapters.js';
import { buildPrompts, REGISTRY } from './prompts.js';
import { makeStChat } from './stChat.js';
import { cardChoices } from './openingCards.js';

const POSITION = { prompt: 0, chat: 1 };    // SillyTavern's extension_prompt_types IN_PROMPT, IN_CHAT
const GENERATION_EVENTS = { started: 'GENERATION_STARTED', afterData: 'GENERATE_AFTER_DATA', ended: 'GENERATION_ENDED', stopped: 'GENERATION_STOPPED' };
const ROLE_SYSTEM = 0;

/**
 * @param {() => object} ctx  SillyTavern.getContext
 * @param {object} [opt]
 * @param {() => Promise<object>} [opt.loadScript]  SillyTavern's script.js, for setting the player's name
 * @param {() => Promise<object>} [opt.loadGroups]  SillyTavern's scripts/group-chats.js, for opening a group's chat again at the start
 */
export function makeSillyTavern(ctx, { loadScript = () => import('/script.js'), loadGroups = () => import('/scripts/group-chats.js'), fetchFn = (...a) => fetch(...a), log = console } = {}) {
    let script = null;
    const scriptFns = async () => {
        if (!script) { try { script = await loadScript(); } catch (err) { log.warn('[Dooms World Engine] script.js not reachable', err); script = {}; } }
        return script;
    };
    const post = async (url, body) => {
        const res = await fetchFn(url, { method: 'POST', headers: ctx().getRequestHeaders(), body: JSON.stringify(body) });
        if (!res.ok) throw new Error(`${url} answered ${res.status}`);
        return res;
    };
    const stageIndex = () => ctx().characters.findIndex(c => c && c.avatar === STAGE_AVATAR);
    let planner = null;    // src/promptPipe.js, once index.js has made it

    /** The only place text is given to SillyTavern for a prompt. */
    function setPrompts(list) {
        const c = ctx();
        for (const p of list) c.setExtensionPrompt(p.key, p.text, POSITION[p.where], p.depth, false, ROLE_SYSTEM);
    }

    /** The stage card's index, making the card the first time. */
    async function ensureStage() {
        let i = stageIndex();
        if (i >= 0) return i;
        await post('/api/characters/create', {
            ch_name: STAGE_NAME,
            file_name: STAGE_FILE,
            description: '',
            creator_notes: 'Hosts Dooms World Engine chapters. Kept hidden from the character list; please don\'t edit or delete it.',
            tags: [],
        });
        await ctx().getCharacters();
        i = stageIndex();
        if (i < 0) throw new Error('The stage card could not be made');
        return i;
    }

    /** Sets SillyTavern's name for the user (what {{user}} and the user's messages use). */
    async function setUserName(name) {
        const s = await scriptFns();
        if (typeof s.setUserName === 'function') s.setUserName(name, { toastPersonaNameChange: false });
    }

    return {
        ensureStage,
        setUserName,
        /** The open chat's messages and what a player does to them (src/stChat.js). */
        chat: makeStChat(ctx, { log }),
        userName: () => ctx().name1,

        /**
         * Writes a new chapter's chat file on the stage card: with an opening, or with `messages` (a copy of another
         * chat's, src/adoptChat.js). SillyTavern writes over a file of the same name without a word, so the name
         * must be a free one: a new chapter's id makes it so, and src/worldFileImport.js asks `stageChats` first.
         */
        async createChat({ fileName, userName, opening, messages = null, ref, metadata = null, created = '' }) {
            await ensureStage();
            await post('/api/chats/save', { ch_name: STAGE_NAME, file_name: fileName, chat: chatLines({ userName, opening, messages, ref, metadata, created }), avatar_url: STAGE_AVATAR, force: false });
        },

        /**
         * Opens a chapter's chat. SillyTavern is then told the stage card
         * is the one in use, as a tap on a card in its own list tells it:
         * that is what its "Auto-load Last Chat" goes by, so where that
         * is switched on, the chat it brings back as the page loads is
         * the chapter and not whichever card was tapped before it. With
         * it switched off, src/opensIn.js opens the last chat itself.
         */
        async openChat(fileName) {
            const i = await ensureStage();
            const c = ctx();
            if (String(c.characterId) !== String(i) || c.groupId) await c.selectCharacterById(i);
            await ctx().openCharacterChat(fileName);
            const s = await scriptFns();
            if (typeof s.setActiveCharacter === 'function') {
                try { s.setActiveCharacter(STAGE_AVATAR); ctx().saveSettingsDebounced(); } catch (err) { log.warn('[Dooms World Engine] SillyTavern was not told which chat is the last one', err); }
            }
        },

        /** The chapter the open chat belongs to, or null. */
        currentRef: () => refOfMetadata(ctx().chatMetadata),

        // ─── The last chat, at the start (src/opensIn.js) ───────────────────

        /**
         * Calls fn once SillyTavern has finished starting: its settings
         * and characters are read, and a chat can be opened. SillyTavern
         * calls it at once when it had finished already.
         */
        onReady(fn) {
            const c = ctx();
            const type = (c.eventTypes || {}).APP_READY;
            if (type) c.eventSource.on(type, fn);
        },

        /**
         * Whether SillyTavern is opening its own last chat as it starts:
         * its "Auto-load Last Chat" is switched on, and the character or
         * group it names as last in use is still there. It starts on that
         * before it says it is ready and does not wait for it, so a chat
         * opened from here at the same moment would cross it.
         */
        async autoLoads() {
            const c = ctx();
            if (!c.powerUserSettings || !c.powerUserSettings.auto_load_chat) return false;
            const s = await scriptFns();
            if (s.active_character) return (c.characters || []).some(x => x && x.avatar === s.active_character);
            if (s.active_group) return (c.groups || []).some(g => g && String(g.id) === String(s.active_group));
            return false;
        },

        /**
         * Opens the chat a character's card was last in, as a tap on the
         * card in SillyTavern's own list does. `avatar` is the card's
         * file. Answers whether that card's chat is the one open now;
         * false for a card that is gone.
         */
        async openCard(avatar) {
            const c = ctx();
            const i = (c.characters || []).findIndex(x => x && x.avatar === avatar);
            if (i < 0) return false;
            await c.selectCharacterById(i);
            const now = ctx();
            return !now.groupId && String(now.characterId) === String(i);
        },

        /** Opens the chat a group was last in. Answers whether that group's chat is the one open now; false for a group that is gone. */
        async openGroup(id) {
            if (!(ctx().groups || []).some(g => g && String(g.id) === String(id))) return false;
            let fns = null;
            try { fns = await loadGroups(); } catch (err) { log.warn('[Dooms World Engine] SillyTavern\'s group chats are not reachable', err); return false; }
            if (!fns || typeof fns.openGroupById !== 'function') return false;
            await fns.openGroupById(String(id));    // its own answer is false for a group that was selected already, so it is not gone by
            return String(ctx().groupId || '') === String(id);
        },

        /**
         * A chapter's chat as its file holds it: its messages, in order.
         * Only read, and the chat is not opened: this is how a finished
         * chapter is shown, so nothing can be written to it.
         */
        async readChat(fileName) {
            const lines = await (await post('/api/chats/get', { ch_name: STAGE_NAME, file_name: fileName, avatar_url: STAGE_AVATAR })).json();
            if (!Array.isArray(lines) || !lines.length) throw new Error('That chat file is missing or empty');
            return lines.filter(m => m && typeof m === 'object' && typeof m.mes === 'string');    // the first line is the file's header, not a message
        },

        /**
         * A chapter's chat whole, for a world's export: { header, messages }. `header` is the file's first line
         * (who it was written as, when, and its chat_metadata); null in a file that has none. Only read.
         */
        async readChatFile(fileName) {
            const lines = await (await post('/api/chats/get', { ch_name: STAGE_NAME, file_name: fileName, avatar_url: STAGE_AVATAR })).json();
            if (!Array.isArray(lines) || !lines.length) throw new Error('That chat file is missing or empty');
            const isMessage = (m) => m && typeof m === 'object' && typeof m.mes === 'string';
            const first = lines[0];
            return { header: first && typeof first === 'object' && !isMessage(first) ? first : null, messages: lines.filter(isMessage) };
        },

        /**
         * The names of the chat files the stage card has (without ".jsonl"), or null when SillyTavern would not
         * say: it gives the same answer for "no chats yet" and for "something went wrong", so that answer is
         * never read as "none". Ask `chatExists` about one name then.
         */
        async stageChats() {
            await ensureStage();
            const list = await (await post('/api/characters/chats', { avatar_url: STAGE_AVATAR, simple: true })).json();
            if (!Array.isArray(list)) return null;
            return list.map(f => String((f && (f.file_id || f.file_name)) || '').replace(/\.jsonl$/i, '')).filter(Boolean);
        },

        /** Whether the stage card has a chat file of this name with anything in it. */
        async chatExists(fileName) {
            const lines = await (await post('/api/chats/get', { ch_name: STAGE_NAME, file_name: fileName, avatar_url: STAGE_AVATAR })).json();
            return Array.isArray(lines) && lines.length > 0;
        },

        /** One of SillyTavern's own cards by its picture's file name: { name, description }, or null when there is no such card. */
        cardOf(avatar) {
            const card = (ctx().characters || []).find(c => c && c.avatar === avatar);
            if (!card) return null;
            return { name: String(card.name || ''), description: String(card.description || (card.data && card.data.description) || '') };
        },

        /** SillyTavern's own cards to choose from: [{ avatar, name }] by name, without the stage card. */
        cards: () => cardChoices(ctx().characters, STAGE_AVATAR),

        /**
         * One of SillyTavern's cards, whole, as its server reads it from the card's file: its greetings are in
         * `first_mes` and `data.alternate_greetings` (src/openingCards.js). null when there is no such card. Only
         * read. The server is asked, not the page's own list, which may hold only the start of each card.
         */
        async readCard(avatar) {
            if (!avatar || !(ctx().characters || []).some(c => c && c.avatar === avatar)) return null;
            const card = await (await post('/api/characters/get', { avatar_url: avatar })).json();
            return card && typeof card === 'object' ? card : null;
        },

        /**
         * A chat on any card, whole: { header, messages }, or null when the card or the chat is not there. Only
         * read, for copying a chat DES kept (src/desCopyRun.js). The card is looked for first and SillyTavern is
         * not asked about one it does not have: asked for a chat of a card with no chat folder, it makes the folder.
         */
        async readCardChat({ card, file }) {
            const found = (ctx().characters || []).find(c => c && c.avatar === card);
            const name = String(file || '').replace(/\.jsonl$/i, '');
            if (!found || !name) return null;
            const lines = await (await post('/api/chats/get', { ch_name: found.name, file_name: name, avatar_url: card })).json();
            if (!Array.isArray(lines) || !lines.length) return null;
            const isMessage = (m) => m && typeof m === 'object' && typeof m.mes === 'string';
            const first = lines[0];
            return { header: first && typeof first === 'object' && !isMessage(first) ? first : null, messages: lines.filter(isMessage) };
        },

        /** Closes the open chat, leaving SillyTavern with no chat open. Answers whether it did. */
        async closeChat() {
            const s = await scriptFns();
            return typeof s.closeCurrentChat === 'function' ? !!(await s.closeCurrentChat()) : false;
        },

        /**
         * Writes every registry prompt for the chapter in play (null clears
         * them all). With a planner (src/promptPipe.js) the text is kept
         * within the space limits and recorded for the prompt viewer; what
         * comes back is a promise to wait for before a reply is built.
         */
        applyPrompts(play) {
            if (planner) return planner.apply(play);
            setPrompts(buildPrompts(play, REGISTRY));
            return Promise.resolve();
        },

        /** Hands the writing of prompts to a planner: { apply(play) }. */
        plannedBy(next) { planner = next; },

        /** Writes these prompts as they are: [{ key, text, where, depth }]. */
        setPrompts,

        /** A text's size in tokens, by SillyTavern's own counter for the connection in use. */
        async countTokens(text) {
            const c = ctx();
            if (typeof c.getTokenCountAsync !== 'function') throw new Error('This SillyTavern has no token counter to ask');
            return c.getTokenCountAsync(String(text || ''));
        },

        /**
         * How many tokens a prompt has room for: the context size less the
         * reply's length, as SillyTavern itself works it out. 0 when it
         * can't be told.
         */
        promptRoom() {
            if (!script) scriptFns();    // asked for now, there the next time
            try {
                if (script && typeof script.getMaxContextSize === 'function') {
                    const n = Number(script.getMaxContextSize());
                    if (Number.isFinite(n) && n > 0) return Math.floor(n);
                }
            } catch (err) { log.warn('[Dooms World Engine] SillyTavern could not say how big the context is', err); }
            const c = ctx();
            const chat = c.mainApi === 'openai' ? c.chatCompletionSettings : null;
            const n = chat ? Number(chat.openai_max_context) - (Number(chat.openai_max_tokens) || 0) : Number(c.maxContext);
            return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
        },

        // ─── Replies (src/replies.js) ───────────────────────────────────────

        /** What SillyTavern sends with every request of its own. */
        headers: () => ctx().getRequestHeaders(),

        /**
         * The open chat: a key that names it, its messages as they stand, and whether it is a group's;
         * also its name and whose it is (a card's or a group's name), for the screens, and the card's
         * file or the group's id, by which it is opened again at the start (src/opensIn.js).
         */
        chatNow() {
            const c = ctx();
            const id = typeof c.getCurrentChatId === 'function' ? c.getCurrentChatId() : c.chatId;
            const card = c.groupId ? null : (c.characters || [])[c.characterId];
            const group = c.groupId ? (c.groups || []).find(g => g && String(g.id) === String(c.groupId)) : null;
            const who = c.groupId ? `g:${c.groupId}` : (card ? `c:${card.avatar}` : '');
            return {
                key: id && who ? `${who}|${id}` : '',
                messages: Array.isArray(c.chat) ? c.chat : [],
                group: Boolean(c.groupId),
                name: id ? String(id) : '',
                who: String((group && group.name) || (card && card.name) || ''),
                card: card ? String(card.avatar || '') : '',
                groupId: c.groupId ? String(c.groupId) : '',
            };
        },

        /** SillyTavern's name for the connection in use ('openai', 'textgenerationwebui', ...). */
        api: () => ctx().mainApi,
        connected: () => ctx().onlineStatus !== 'no_connection',

        /** Asks for a reply, as the Send button does. */
        generate: (type, options) => ctx().generate(type, options),

        /**
         * Reply events by plain name: started, afterData (its request is about to leave), ended, stopped.
         * fn gets what SillyTavern passes: (type, options, dryRun) when started, (request, dryRun) for afterData.
         */
        onGeneration(name, fn) {
            const c = ctx();
            const type = c.eventTypes[GENERATION_EVENTS[name]];
            if (type) c.eventSource.on(type, fn);
        },

        // ─── Memory (src/memoryRun.js) ──────────────────────────────────────

        /**
         * Asks the model one question outside the chat and answers its
         * words: nothing is added to the chat and none of its prompts go
         * along. Sent the way SillyTavern sends anything of its own, with
         * the connection in use, so the server plugin keeps it going too.
         * '' when the model said nothing.
         */
        async ask({ system = '', prompt = '', maxTokens = 0 } = {}) {
            const c = ctx();
            if (typeof c.generateRaw !== 'function') throw new Error('This SillyTavern cannot be asked outside a chat');
            try {
                const answer = await c.generateRaw({ prompt, systemPrompt: system, responseLength: maxTokens > 0 ? maxTokens : null, trimNames: false });
                return typeof answer === 'string' ? answer : '';
            } catch (err) {
                if (err && /no message generated/i.test(String(err.message))) return '';
                throw err;
            }
        },

        /** Something kept with the open chat, in its own file, under `key` (undefined when there is none). */
        meta: (key) => (ctx().chatMetadata || {})[key],

        /** Keeps `value` with the open chat under `key`; SillyTavern writes it to the chat's file shortly. */
        setMeta(key, value) {
            const c = ctx();
            if (!c.chatMetadata) return;
            c.chatMetadata[key] = value;
            if (typeof c.saveMetadataDebounced === 'function') c.saveMetadataDebounced();
            else if (typeof c.saveMetadata === 'function') c.saveMetadata();
        },

        /** The mood pictures SillyTavern keeps under a character's name: [{ label, address }]. */
        async sprites(name) {
            const res = await fetchFn(`/api/sprites/get?name=${encodeURIComponent(name)}`, { headers: ctx().getRequestHeaders() });
            if (!res.ok) throw new Error(`Listing sprites answered ${res.status}`);
            const list = await res.json();
            return (Array.isArray(list) ? list : []).filter(s => s && typeof s.label === 'string' && typeof s.path === 'string').map(s => ({ label: s.label, address: s.path }));
        },

        /** Whether this SillyTavern lets an extension add lorebook entries before it scans for a reply (1.13.2 and newer). */
        takesLoreEntries: () => Boolean((ctx().eventTypes || {}).WORLDINFO_ENTRIES_LOADED),

        /**
         * Calls fn with the lorebook entries SillyTavern has gathered, each
         * time it is about to scan them; fn may add to the lists and
         * SillyTavern waits for it. Answers false when this SillyTavern has
         * no such moment.
         */
        onLoreEntriesLoaded(fn) {
            const c = ctx();
            const type = (c.eventTypes || {}).WORLDINFO_ENTRIES_LOADED;
            if (!type) return false;
            c.eventSource.on(type, fn);
            return true;
        },

        /**
         * Calls fn each time a pass of SillyTavern's lorebook scan is done,
         * with what it has picked so far (a Map it lets a listener take
         * entries out of); SillyTavern waits for it. Answers false when
         * this SillyTavern has no such moment.
         */
        onLoreScanDone(fn) {
            const c = ctx();
            const type = (c.eventTypes || {}).WORLDINFO_SCAN_DONE;
            if (!type) return false;
            c.eventSource.on(type, fn);
            return true;
        },

        /** The names of SillyTavern's own lorebooks (World Info files). */
        async lorebookNames() {
            const c = ctx();
            if (typeof c.getWorldInfoNames === 'function') return c.getWorldInfoNames();
            const data = await (await post('/api/settings/get', {})).json();
            return Array.isArray(data && data.world_names) ? data.world_names : [];
        },

        /** One of SillyTavern's own lorebooks as its file holds it, or null. Only ever read. */
        async readLorebook(name) {
            const c = ctx();
            if (typeof c.loadWorldInfo === 'function') return (await c.loadWorldInfo(name)) || null;
            return (await post('/api/worldinfo/get', { name })).json();
        },

        onChatChanged(fn) { const c = ctx(); c.eventSource.on(c.eventTypes.CHAT_CHANGED, fn); },
        /** Calls fn each time SillyTavern becomes connected to a model (not when the connection goes). An older SillyTavern that doesn't say so is left alone. */
        onConnected(fn) {
            const c = ctx();
            const name = c.eventTypes && c.eventTypes.ONLINE_STATUS_CHANGED;
            if (name) c.eventSource.on(name, (status) => { if (status && status !== 'no_connection') fn(); });
        },
        /** Calls fn(type) when SillyTavern starts on a reply; `type` is its word for the kind ('normal', 'regenerate', 'swipe', 'continue', …). It waits for fn. */
        onGenerationStarted(fn) { const c = ctx(); c.eventSource.on(c.eventTypes.GENERATION_STARTED, fn); },
        /**
         * Calls fn once the player's new message is in the chat. When a reply
         * is asked for, that is after it has started (so the message is not
         * there yet at onGenerationStarted) and before SillyTavern reads the
         * prompts; it waits for fn.
         */
        onMessageSent(fn) {
            const c = ctx();
            const type = (c.eventTypes || {}).MESSAGE_SENT;
            if (type) c.eventSource.on(type, fn);
        },
    };
}
