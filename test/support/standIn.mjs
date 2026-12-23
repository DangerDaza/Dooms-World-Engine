/**
 * A stand-in for SillyTavern's page with a working chat, for the chapter
 * view's browser tests: the containers, getContext, the user-files API kept
 * in memory, and a chat that sends, streams a reply, stops, regenerates,
 * swipes, continues, edits and deletes the way SillyTavern 1.19 does (same
 * events, same order, the same changes to its one list of messages).
 *
 * The test tells it what the "model" answers through window.replies, and
 * how fast through window.pace. A reply can also be made to go wrong the
 * ways a real SillyTavern 1.19 lets one, through window.failures (see
 * `goesWrong` in the page): what it throws or answers, which notice it
 * shows, and what it leaves in the chat are as they were found there.
 */
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

const EVENTS = {
    CHAT_CHANGED: 'chat_id_changed', MESSAGE_SENT: 'message_sent', MESSAGE_RECEIVED: 'message_received', MESSAGE_EDITED: 'message_edited',
    MESSAGE_UPDATED: 'message_updated', MESSAGE_DELETED: 'message_deleted', MESSAGE_SWIPED: 'message_swiped', MESSAGE_SWIPE_DELETED: 'message_swipe_deleted',
    USER_MESSAGE_RENDERED: 'user_message_rendered', CHARACTER_MESSAGE_RENDERED: 'character_message_rendered',
    GENERATION_STARTED: 'generation_started', GENERATION_ENDED: 'generation_ended', GENERATION_STOPPED: 'generation_stopped', STREAM_TOKEN_RECEIVED: 'stream_token_received',
    WORLDINFO_ENTRIES_LOADED: 'worldinfo_entries_loaded',    // lorebook entries are being gathered for a reply: extensions may add theirs (see lore() below)
    WORLDINFO_SCAN_DONE: 'worldinfo_scan_done',              // entries have been picked: extensions may take some back out
    WORLDINFO_UPDATED: 'worldinfo_updated',                  // a lorebook was saved, by SillyTavern's own editor or by an extension through saveWorldInfo
    GENERATE_AFTER_DATA: 'generate_after_data',    // the request for a reply has been built: what the prompt viewer records
    APP_READY: 'app_ready',    // SillyTavern has finished starting. This page says so only when a test calls stReady(), after it has put its files in place
};

const PAGE = `<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/ext/style.css">
<style>
  /* Laid out as SillyTavern 1.19 lays its page out: a top bar as wide as the chat column, its buttons and drawers in
     a holder over it, and the chat column under it. The sizes are SillyTavern's own variables, which our sheets read. */
  :root { --topBarBlockSize: 36px; --sheldWidth: 50vw; }
  @media (max-width: 1000px) { :root { --sheldWidth: 100vw; } }
  html { transform: translateZ(0); }
  body { margin: 0; height: 100dvh; overflow: hidden; background: #16181d; }
  body.phone { position: fixed; touch-action: none; }
  #top-bar { position: absolute; left: 0; right: 0; margin: 0 auto; width: var(--sheldWidth); height: var(--topBarBlockSize); z-index: 3005; background: #2a2d35; }
  #top-settings-holder { position: relative; z-index: 3005; display: flex; justify-content: center; margin: 0 auto; width: var(--sheldWidth); height: var(--topBarBlockSize); }
  #st-button { background: none; border: 0; padding: 0 12px; color: #b9bdc7; font: 13px system-ui, sans-serif; cursor: pointer; }
  .drawer-content { display: none; position: absolute; top: var(--topBarBlockSize); left: 0; right: 0; margin: 0 auto; padding: 12px; background: #2a2d35; color: #ddd; }
  .drawer-content.openDrawer { display: block; }
  #sheld { position: absolute; top: var(--topBarBlockSize); left: 0; right: 0; margin: 0 auto; width: var(--sheldWidth); z-index: 30; }
  /* SillyTavern's wand menu is a popup; here it stays open at the side, over its chat and under Doom Scroll, so a test can press it from SillyTavern's own screen */
  #extensionsMenu { position: absolute; top: calc(var(--topBarBlockSize) + 48px); left: 0; z-index: 31; }
</style></head><body>
<div id="top-bar"></div>
<div id="top-settings-holder"><button id="st-button" onclick="document.getElementById('st-drawer').classList.toggle('openDrawer')">SillyTavern's top bar</button>
  <div id="st-drawer" class="drawer-content"><button id="st-in-drawer">In SillyTavern's drawer</button></div></div>
<div id="sheld"><div id="chat"></div><textarea id="send_textarea"></textarea></div>
<div id="extensionsMenu"></div>
<div id="toast-container"></div>
<script>
  window.files = {};
  window.pictures = {};       // what was uploaded that is not text, by file name, as base64: served back as the bytes it was
  window.filesFromOutside = false;    // true: a file not kept here is asked of the server, where a test can answer for it
  window.settings = {};
  window.jQuery = (fn) => fn();
  window.chats = {};          // stage-card chats by file name: the lines of each file
  window.prompts = {};        // extension prompts by key
  window.replies = [];        // what the model answers next
  window.pace = { ms: 8, chars: 6 };
  window.shown = 100;         // how many of the latest messages SillyTavern's own screen draws
  window.context = 0;         // how many tokens a prompt has room for; 0 is "can't be told", so nothing is held to a share
  window.sent = [];           // the request built for each reply: its messages, as a chat completion gets them
  window.log = [];            // what was asked of SillyTavern, in order
  window.cardChats = {};      // the chat a card was last in, by the card's file: selecting that card opens it, as SillyTavern does. A card not named here is only selected
  window.asked = [];          // what the model was asked outside the chat (generateRaw): a memory pass
  window.answers = [];        // what it answers to those next; '{}' when there is nothing
  window.toasts = [];         // SillyTavern's passing notices, as they were asked for
  window.worldInfo = {};      // SillyTavern's own lorebooks, as its files hold them: { name: { entries: { uid: entry }, extensions } }. A test puts books here; what the app saves lands here
  window.worldInfoOn = [];    // the books switched on in SillyTavern's own list (its selected_world_info). Push to it, never put another list in its place
  window.failures = [];       // what goes wrong with the next reply, in place of an answer from window.replies: see goesWrong
  window.errorNotices = [];   // SillyTavern's error notices, as they were asked for
  window.noticeMs = 4000;     // how long an error notice stays on the page
  window.toastr = {
    info(text, title, opt) { toasts.push({ text, opt: opt || {} }); },
    /** An error notice, on the page the way toastr puts one: built whole, then put in the holder, and gone after a while. */
    error(text, title) {
      errorNotices.push({ text, title: title || '' });
      const el = document.createElement('div');
      el.className = 'toast toast-error';
      el.innerHTML = '<div class="toast-title"></div><div class="toast-message"></div>';
      el.firstChild.textContent = title || '';
      el.lastChild.textContent = text || '';
      document.getElementById('toast-container').prepend(el);
      setTimeout(() => el.remove(), noticeMs);
    },
  };
  const T = ${JSON.stringify(EVENTS)};
  const listeners = {};
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const chat = [];
  let openFile = '';
  let stopped = false;
  let generating = false;

  /** SillyTavern's own chat screen: only the latest messages have an element. */
  function draw() {
    const from = Math.max(0, chat.length - shown);
    document.getElementById('chat').innerHTML = chat.slice(from).map((m, k) => '<div class="mes" mesid="' + (from + k) + '"></div>').join('');
  }
  const emit = (t, ...a) => stctx.eventSource.emit(t, ...a);
  const busy = (on) => { generating = on; document.body.dataset.generating = String(on); };

  /**
   * A lorebook pass, far simpler than SillyTavern's own: gathers the
   * entries extensions hand over, picks those that are always on or have a
   * keyword in the last two messages, highest order first, lets extensions
   * take some back out, and answers the text of what is left.
   */
  async function lore() {
    const lists = { globalLore: [], characterLore: [], chatLore: [], personaLore: [] };
    for (const name of worldInfoOn) for (const e of Object.values((worldInfo[name] || {}).entries || {})) lists.globalLore.push({ ...structuredClone(e), world: name });    // the books switched on in SillyTavern itself
    await emit(T.WORLDINFO_ENTRIES_LOADED, lists);
    const recent = chat.slice(-2).map(m => String(m.mes)).join('\\n').toLowerCase();
    const sorted = [...lists.globalLore, ...lists.characterLore, ...lists.chatLore, ...lists.personaLore].filter(e => e && !e.disable).sort((a, b) => (b.order || 0) - (a.order || 0));
    const picked = new Map(sorted.filter(e => e.constant || (e.key || []).some(k => k && recent.includes(String(k).toLowerCase()))).map(e => [e.world + '.' + e.uid, e]));
    await emit(T.WORLDINFO_SCAN_DONE, { activated: { entries: picked }, sortedEntries: sorted, budget: { current: 0, overflowed: false }, state: { next: 0 } });
    return [...picked.values()].map(e => e.content).join('\\n');
  }

  /** The request for a reply, the way SillyTavern builds one for a chat completion: the added text that goes before the chat, the lorebook entries, then the chat with the rest of it put in at its depth. */
  function request(entries = '') {
    const added = Object.keys(prompts).sort().map(k => prompts[k]).filter(p => p.text);
    const messages = chat.map(m => ({ role: m.is_user ? 'user' : 'assistant', content: m.mes }));
    for (const p of added.filter(p => p.where === 1)) messages.splice(Math.max(0, messages.length - p.depth), 0, { role: 'system', content: stctx.substituteParams(p.text) });
    return [...added.filter(p => p.where === 0).map(p => ({ role: 'system', content: stctx.substituteParams(p.text) })), ...(entries ? [{ role: 'system', content: entries }] : []), ...messages];
  }

  /** Writes the model's next answer into a message a few characters at a time, as SillyTavern's streaming does. */
  async function stream(m, start) {
    const text = replies.length ? replies.shift() : 'Nothing stirs.';
    let got = '';
    for (let i = 0; i < text.length && !stopped; i += pace.chars) {
      got = text.slice(0, i + pace.chars);
      await emit(T.STREAM_TOKEN_RECEIVED, got);
      m.mes = start + got;
      await sleep(pace.ms);
    }
    m.mes = start + got;
    if (stopped) await emit(T.GENERATION_STOPPED);
  }

  /**
   * A reply that goes wrong, each way as a real SillyTavern 1.19.1 was seen to do it. What goes wrong is one of:
   *   { before: true }                  its own server does not answer: handled in generate, before anything is taken
   *   { status, body, title?, text? }   the request is answered with an error before a word is written. A notice is
   *                                     shown when title or text is given (SillyTavern shows none for an error page).
   *                                     It throws "Got response status N"; a swipe goes back to the version before and throws nothing
   *   { cut: n }                        the connection drops after n letters of the reply: no notice, nothing thrown, nothing answered
   *   { midway: n, title?, text? }      an error arrives after n letters: a notice, and the reply counts as finished
   *   { empty: true }                   the model answers nothing: an empty reply that counts as finished
   */
  async function goesWrong(type, wrong) {
    let m = chat[chat.length - 1];
    const done = async () => { busy(false); await emit(T.GENERATION_ENDED, chat.length); };
    const fresh = (text) => { m = { name: 'Narrator', is_user: false, is_system: false, mes: text, extra: {}, swipe_id: 0, swipes: [text] }; chat.push(m); draw(); };
    if (wrong.status) {
      window.generateAnswer = { status: wrong.status, statusText: wrong.statusText || '', body: wrong.body || '', type: wrong.type || '' };
      const res = await fetch('/api/backends/chat-completions/generate', { method: 'POST', headers: stctx.getRequestHeaders(), body: JSON.stringify({ stream: true }) });
      await res.text().catch(() => '');
      if (wrong.title || wrong.text) toastr.error(wrong.text || '', wrong.title || '');
      if (type === 'swipe') {
        m.swipe_id = Math.max(0, m.swipes.length - 1);
        m.mes = m.swipes[m.swipe_id];
        await emit(T.MESSAGE_SWIPED, chat.length - 1);
        await done();
        return undefined;
      }
      await done();
      throw new Error('Got response status ' + res.status);
    }
    const whole = replies.length ? replies.shift() : 'Nothing stirs.';
    const part = wrong.empty ? '' : whole.slice(0, wrong.cut != null ? wrong.cut : wrong.midway);
    const start = wrong.empty ? '' : (part || '...');    // SillyTavern starts a reply with three dots, and they stay when nothing arrives
    if (type === 'continue' && m && !m.is_user) m.mes += part;
    else if (type === 'swipe') { m.mes = start; m.swipes[m.swipe_id] = start; }
    else fresh(start);
    if (wrong.midway != null && (wrong.title || wrong.text)) toastr.error(wrong.text || '', wrong.title || '');
    const finished = wrong.cut == null;
    if (finished || type === 'normal' || type === 'regenerate') await emit(T.MESSAGE_RECEIVED, chat.length - 1, type);
    if (finished) await emit(T.CHARACTER_MESSAGE_RENDERED, chat.length - 1, type);
    await stctx.saveChat();
    await done();
    return finished ? m.mes : undefined;
  }

  let tainted = false;    // the open chat has been played on (a message sent): see swipe.to
  async function generate(type) {
    log.push('generate ' + type);
    if (generating) return;
    stopped = false;
    busy(true);
    await emit(T.GENERATION_STARTED, type, {}, false);
    const box = document.getElementById('send_textarea');
    const text = box.value;
    const wrong = failures.length ? failures.shift() : null;
    if (wrong && wrong.before) {    // SillyTavern asks its own server first; with no answer nothing is taken and nothing is asked
      busy(false);
      await emit(T.GENERATION_ENDED, chat.length);
      toastr.error(wrong.text || 'Verify that the server is running and accessible.', wrong.title || 'ST Server cannot be reached');
      throw new Error('Server unreachable');
    }
    if (type === 'normal' && text) {
      box.value = '';
      if (text.startsWith('/')) { log.push('slash ' + text); busy(false); await emit(T.GENERATION_ENDED, chat.length); return; }
      tainted = true;    // played on: the first message no longer goes round its versions (SillyTavern keeps this as chat_metadata.tainted)
      chat.push({ name: stctx.name1, is_user: true, is_system: false, mes: text, extra: {} });
      await stctx.saveChat();
      await emit(T.MESSAGE_SENT, chat.length - 1);
      draw();
      await emit(T.USER_MESSAGE_RENDERED, chat.length - 1);
    }
    if (type === 'regenerate' && chat.length && !chat[chat.length - 1].is_user) {
      chat.pop();
      draw();
      await emit(T.MESSAGE_DELETED, chat.length);
    }
    await sleep(pace.ms);    // the prompt is built and sent
    const built = { prompt: request(await lore()) };
    sent.push(built.prompt);
    await emit(T.GENERATE_AFTER_DATA, built, false);
    if (wrong) return goesWrong(type, wrong);
    let m = chat[chat.length - 1];
    if (type === 'continue' && m && !m.is_user) {
      await stream(m, m.mes);
    } else if (type === 'swipe') {
      m.mes = '...';
      await stream(m, '');
    } else {
      m = { name: 'Narrator', is_user: false, is_system: false, mes: '...', extra: {}, swipe_id: 0, swipes: ['...'] };
      chat.push(m);
      draw();
      await stream(m, '');
    }
    m.swipes = m.swipes || [m.mes];
    m.swipes[m.swipe_id] = m.mes;
    await emit(T.MESSAGE_RECEIVED, chat.length - 1, type);
    await emit(T.CHARACTER_MESSAGE_RENDERED, chat.length - 1, type);
    await stctx.saveChat();
    busy(false);
    await emit(T.GENERATION_ENDED, chat.length);
    return stopped ? undefined : m.mes;    // SillyTavern answers with the reply it finished, and with nothing for one that was stopped
  }

  window.stctx = {
    extensionSettings: window.settings,
    saveSettingsDebounced() {},
    getRequestHeaders: () => ({ 'Content-Type': 'application/json' }),
    characters: [{ name: 'Seraphina', avatar: 'Seraphina.png' }],
    characterId: '0',
    groupId: null,
    name1: 'Dazia',
    onlineStatus: 'Valid',
    chat,
    chatMetadata: {},
    eventTypes: T,
    eventSource: {
      on(t, fn) { (listeners[t] = listeners[t] || []).push(fn); },
      removeListener(t, fn) { listeners[t] = (listeners[t] || []).filter(f => f !== fn); },
      async emit(t, ...a) { for (const fn of [...(listeners[t] || [])]) await fn(...a); },
      count: (t) => (listeners[t] || []).length,
    },
    groups: [],
    powerUserSettings: { auto_load_chat: false },
    async getCharacters() {},
    async selectCharacterById(i) {
      stctx.characterId = String(i);
      const last = cardChats[(stctx.characters[i] || {}).avatar];
      if (last && openFile !== last) await stctx.openCharacterChat(last);
    },
    async openCharacterChat(file) {
      const lines = chats[file];
      if (!lines) throw new Error('no such chat');
      openFile = file;
      stctx.chatId = file;    // what SillyTavern's getCurrentChatId answers: the open chat's file name
      stctx.chatMetadata = structuredClone(lines[0].chat_metadata || {});
      chat.length = 0;
      tainted = false;
      chat.push(...structuredClone(lines.slice(1)));
      draw();
      await emit(T.CHAT_CHANGED, file);
    },
    setExtensionPrompt(key, text, where, depth) { prompts[key] = { text, where, depth }; },
    // SillyTavern's lorebooks, as its context offers them. It offers no way to remove one: that is in /scripts/world-info.js, as there.
    getWorldInfoNames: () => Object.keys(worldInfo),
    async loadWorldInfo(name) { log.push('read book ' + name); return name in worldInfo ? structuredClone(worldInfo[name]) : { entries: {} }; },    // a name it has no book for reads as an empty book, as in SillyTavern
    async saveWorldInfo(name, data) { worldInfo[name] = structuredClone(data); log.push('save book ' + name); await emit(T.WORLDINFO_UPDATED, name, data); },
    async updateWorldInfoList() { log.push('list books'); },
    reloadWorldInfoEditor(name) { log.push('editor ' + name); },
    getTokenCountAsync: async (text) => Math.ceil(String(text).length / 4),    // a made-up tokenizer: four characters to a token
    /**
     * A question to the model outside the chat: nothing is added to the chat. Kept as it is sent: SillyTavern puts
     * the person's name in place of {{user}} and <USER> in the question and the system prompt, as it does in any prompt.
     */
    async generateRaw(request) {
      const named = (text) => (typeof text === 'string' ? text.replace(/\{\{user\}\}|<USER>/gi, stctx.name1) : text);
      asked.push({ ...request, prompt: named(request.prompt), systemPrompt: named(request.systemPrompt) });
      await sleep(pace.ms);
      const next = answers.length ? answers.shift() : '{}';
      if (next instanceof Error) throw next;
      return next;
    },
    /** What SillyTavern keeps with the open chat is written to its file, as its own debounced save does. */
    saveMetadataDebounced() {
      if (openFile && chats[openFile]) chats[openFile] = [{ ...chats[openFile][0], chat_metadata: structuredClone(stctx.chatMetadata) }, ...chats[openFile].slice(1)];
    },
    shouldSendOnEnter: () => !document.body.classList.contains('phone'),
    substituteParams: (s) => String(s).replaceAll('{{user}}', stctx.name1),
    generate,
    stopGeneration() { log.push('stop'); stopped = true; return generating; },
    async saveChat() {
      if (!openFile) return;
      chats[openFile] = [{ ...chats[openFile][0], chat_metadata: structuredClone(stctx.chatMetadata) }, ...structuredClone(chat)];
      log.push('save');
    },
    async reloadCurrentChat() { log.push('reload'); await stctx.openCharacterChat(openFile); },
    /** What SillyTavern's closeCurrentChat does: no chat is open afterwards. Reached through /script.js, as there. */
    async closeChat() {
      log.push('close');
      openFile = '';
      stctx.chatId = undefined;
      stctx.chatMetadata = {};
      chat.length = 0;
      tainted = false;
      draw();
      await emit(T.CHAT_CHANGED, undefined);
      return true;
    },
    updateMessageBlock(i) { log.push('redraw ' + i); },
    async deleteMessage(i) {
      log.push('delete ' + i);
      if (!document.querySelector('#chat .mes[mesid="' + i + '"]')) return;    // SillyTavern only deletes what its screen holds
      chat.splice(i, 1);
      draw();
      await emit(T.MESSAGE_DELETED, chat.length);
      await stctx.saveChat();
    },
    swipe: {
      async to(event, direction) {
        log.push('swipe ' + direction);
        const m = chat[chat.length - 1];
        if (!m || m.is_user) return;
        m.swipes = m.swipes || [m.mes];
        m.swipe_id = m.swipe_id || 0;
        if (direction === 'left') {
          if (m.swipe_id === 0) return;
          m.swipe_id--;
        } else if (m.swipe_id < m.swipes.length - 1) {
          m.swipe_id++;
        } else if (chat.length === 1 && !tainted) {
          m.swipe_id = 0;    // the first message of a chat not played on yet goes back to its first version (SillyTavern's "pristine greeting")
        } else {
          m.swipe_id = m.swipes.length;    // past the last version: a new one is written
          await emit(T.MESSAGE_SWIPED, chat.length - 1);
          await generate('swipe');
          return;
        }
        m.mes = m.swipes[m.swipe_id];
        await emit(T.MESSAGE_SWIPED, chat.length - 1);
        await stctx.saveChat();
      },
    },
  };
  window.SillyTavern = { getContext: () => stctx };
  /** SillyTavern has finished starting: what a test calls once its files and settings are in place. */
  window.stReady = () => emit(T.APP_READY);
  const realFetch = window.fetch.bind(window);
  window.fetch = async (url, opt = {}) => {
    const u = String(url);
    if (u.startsWith('/user/files/')) {
      const name = decodeURIComponent(u.slice(12).split('?')[0]);
      if (name in files && name in pictures) return new Response(Uint8Array.from(atob(pictures[name]), c => c.charCodeAt(0)));
      if (name in files) return new Response(files[name]);
      return window.filesFromOutside ? realFetch(url, opt) : new Response('', { status: 404 });    // shots.mjs serves its stand-in pictures itself
    }
    if (u === '/api/backends/chat-completions/generate') {    // only a reply that goes wrong asks here: answered as the test said
      const a = window.generateAnswer || { status: 200, body: '' };
      window.generateAnswer = null;
      const kind = a.type || ('{['.includes(String(a.body).trim().charAt(0)) && String(a.body).trim() ? 'application/json' : 'text/html');
      return new Response(a.body, { status: a.status, statusText: a.statusText || '', headers: { 'Content-Type': kind } });
    }
    if (u === '/api/files/upload') {
      const b = JSON.parse(opt.body);
      files[b.name] = new TextDecoder().decode(Uint8Array.from(atob(b.data), c => c.charCodeAt(0)));
      if (b.name.endsWith('.json')) delete pictures[b.name]; else pictures[b.name] = b.data;
      return new Response('{}');
    }
    if (u === '/api/files/verify') { const b = JSON.parse(opt.body); return new Response(JSON.stringify(Object.fromEntries(b.urls.map(url => [url, url.replace('user/files/', '') in files])))); }
    if (u === '/api/characters/chats') { log.push('list chats'); return new Response(JSON.stringify(Object.keys(chats).map(name => ({ file_name: name + '.jsonl', file_id: name })))); }
    if (u === '/api/characters/create') { const b = JSON.parse(opt.body); stctx.characters.push({ name: b.ch_name, avatar: b.file_name + '.png' }); return new Response(b.file_name + '.png'); }
    if (u === '/api/characters/get') { const b = JSON.parse(opt.body); log.push('read card ' + b.avatar_url); const card = stctx.characters.find(c => c && c.avatar === b.avatar_url); return card ? new Response(JSON.stringify(card)) : new Response('', { status: 404 }); }    // a whole card, as SillyTavern's server reads it from the card's file
    if (u === '/api/chats/save') { const b = JSON.parse(opt.body); chats[b.file_name] = b.chat; return new Response('{}'); }
    if (u === '/api/chats/get') { const b = JSON.parse(opt.body); log.push('read ' + b.file_name); return new Response(JSON.stringify(chats[b.file_name] || [])); }
    if (u === '/api/settings/get') return new Response(JSON.stringify({ world_names: Object.keys(window.worldInfo || {}) }));    // SillyTavern's own lorebooks: window.worldInfo is { name: { entries } }
    if (u === '/api/worldinfo/get') { const b = JSON.parse(opt.body); return new Response(JSON.stringify((window.worldInfo || {})[b.name] || null)); }
    if (u === '/api/worldinfo/list') return new Response(JSON.stringify(Object.keys(worldInfo).map(name => ({ file_id: name, name, extensions: worldInfo[name].extensions || {} }))));    // every book with what its file keeps beside the entries, in one answer
    if (u === '/api/worldinfo/edit') { const b = JSON.parse(opt.body); worldInfo[b.name] = b.data; log.push('save book ' + b.name); return new Response('{}'); }
    if (u === '/api/worldinfo/delete') { const b = JSON.parse(opt.body); delete worldInfo[b.name]; log.push('delete book ' + b.name); return new Response('{}'); }
    if (u === '/api/files/delete') { const b = JSON.parse(opt.body); delete files[b.path.replace('user/files/', '')]; delete pictures[b.path.replace('user/files/', '')]; return new Response('{}'); }
    return realFetch(url, opt);
  };
</script>
<script type="module" src="/ext/index.js"></script>
</body></html>`;

/** Serves the stand-in page at / and the extension's own files under /ext/ (from `root`: this checkout unless another is named). */
export function serveStandIn(root = ROOT) {
    return new Promise((resolve) => {
        const server = http.createServer(async (req, res) => {
            if (req.url === '/') { res.writeHead(200, { 'Content-Type': 'text/html' }); res.end(PAGE); return; }
            if (req.url === '/script.js') { res.writeHead(200, { 'Content-Type': 'text/javascript' }); res.end('export function setUserName(n) { window.stctx.name1 = n; }\nexport function closeCurrentChat() { return window.stctx.closeChat(); }\nexport let active_character = \'\';\nexport let active_group = \'\';\nexport function setActiveCharacter(key) { window.stctx.activeCharacter = key; active_character = key; }\nexport function setActiveGroup(key) { active_group = key; }\nexport function getMaxContextSize() { return window.context; }'); return; }
            // SillyTavern's own way of removing a lorebook, and its list of the books switched on, are in this file of its and not in the context.
            if (req.url === '/scripts/world-info.js') { res.writeHead(200, { 'Content-Type': 'text/javascript' }); res.end('export const selected_world_info = window.worldInfoOn;\nexport const world_info = { charLore: [] };\nexport async function deleteWorldInfo(name) { if (!(name in window.worldInfo)) return false; delete window.worldInfo[name]; const i = window.worldInfoOn.indexOf(name); if (i >= 0) window.worldInfoOn.splice(i, 1); window.log.push(\'delete book \' + name); return true; }'); return; }
            if (req.url.startsWith('/ext/')) {
                const file = path.join(root, req.url.slice(5).split('?')[0]);
                if (!file.startsWith(root)) { res.writeHead(403); res.end(); return; }
                try {
                    const body = await readFile(file);
                    res.writeHead(200, { 'Content-Type': file.endsWith('.css') ? 'text/css' : 'text/javascript' });
                    res.end(body);
                } catch { res.writeHead(404); res.end(); }
                return;
            }
            res.writeHead(404);
            res.end();
        });
        server.listen(0, '127.0.0.1', () => resolve({ url: `http://127.0.0.1:${server.address().port}/`, close: () => server.close() }));
    });
}

/**
 * Puts a world, a campaign, a story, two characters and one started chapter
 * straight into the stand-in's files, then opens the app on the chapter.
 * Returns the ids. `messages` are the chat's lines after the header.
 */
export async function seedChapter(page, { messages = [], marking = '', characters = null } = {}) {
    const ids = { world: 'w_test000001', campaign: 'c_test000001', story: 's_test000001', chapter: 'ch_test00001', jack: 'char_jack0001', mara: 'char_mara0001' };
    await page.evaluate(({ ids, messages, marking, characters }) => {
        const now = 1;
        const chatFile = `The deal - ${ids.chapter}`;
        const world = {
            version: 1, id: ids.world, name: 'Night City', about: 'Rain, neon and debt.', created: now, updated: now, openings: [],
            campaigns: [{ id: ids.campaign, name: 'Escrow', about: '', created: now, updated: now, stories: [{ id: ids.story, name: 'Jack', about: '', created: now, updated: now,
                chapters: [{ id: ids.chapter, title: 'The deal', players: [ids.jack], chat: chatFile, created: now, updated: now }] }] }],
        };
        files[`dwe-world-${ids.world}.json`] = JSON.stringify(world);
        files['dwe-characters.json'] = JSON.stringify({
            version: 1,
            characters: characters || [
                { id: ids.jack, name: 'Jack', kind: 'player', description: 'A courier who owes everyone.', color: '#7fb4ff', created: now, updated: now },
                { id: ids.mara, name: 'Mara', kind: 'npc', aliases: ['The Fixer'], color: '#e0707c', created: now, updated: now },
            ],
        });
        settings.doomsWorldEngine = { worlds: [{ id: ids.world, name: 'Night City', campaigns: 1, updated: now }], ...(marking ? { marking } : {}) };
        stctx.characters.push({ name: 'Narrator', avatar: 'dooms-world-engine-stage.png' });
        chats[chatFile] = [
            { user_name: 'Jack', character_name: 'Narrator', chat_metadata: { dwe: { worldId: ids.world, campaignId: ids.campaign, storyId: ids.story, chapterId: ids.chapter } } },
            ...messages,
        ];
    }, { ids, messages, marking, characters });
    return ids;
}

/** Opens the app and enters the seeded chapter. */
export async function enterSeeded(page) {
    await page.click('#dwe-menu-open');
    await page.click('.dwe-item-open:has-text("Night City")');
    await page.click('.dwe-item-open:has-text("Escrow")');
    await page.click('.dwe-item-open:has-text("Jack")');
    await page.click('.dwe-item-open:has-text("The deal")');
    await page.waitForSelector('.dwe-chapter');
}
