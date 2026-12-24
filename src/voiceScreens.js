/**
 * Reading aloud, on the page. Pure: data in, markup out.
 *
 *   voicesSetting(view)        the "Reading aloud" section of Settings
 *   voiceTab(c, library, ui, view)
 *                              a character's Voice tab in the Workshop
 *   voiceHead(state)           the button in a chapter's header
 *   voiceFoot(state)           the speaker on one message
 *
 * `view` is what src/voicePlay.js `view()` answers: the choices kept in
 * the settings, which services SillyTavern holds a key for (`keys`),
 * whether the server part is there with its voice route (`plugin`), which
 * services can be asked now (`ready`), the ElevenLabs account's voices
 * (`eleven`), whether DES kept a Google key of its own (`desKey`: only yes
 * or no), and what happened to a key just typed (`keyNote`). A key is
 * never part of it: the box one is typed in is always drawn empty.
 *
 * The symbols are drawn for this project, on a 24 by 24 grid in
 * currentColor, like every other (src/icons.js says why).
 */

import { esc } from './html.js';
import { STOCK_VOICES, customVoicesOf, voiceKey, voiceName, serviceOf, MAX_VOICE_NOTE } from './voices.js';
import { ELEVEN_MODELS, GEMINI_MODELS } from './voiceServices.js';

const svg = (body, cls = 'dwe-icon') => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`;
const CONE = '<path d="M4 9.5h3l4.5-3.5v12L7 14.5H4z"/>';
/** A speaker with sound coming out of it: read aloud. */
export const SPEAKER = svg(`${CONE}<path d="M15 9.2a4 4 0 0 1 0 5.6"/><path d="M17.6 6.6a7.6 7.6 0 0 1 0 10.8"/>`);
/** A speaker with a cross beside it: nothing is read by itself. */
export const SPEAKER_QUIET = svg(`${CONE}<path d="M15.5 9.5l5 5"/><path d="M20.5 9.5l-5 5"/>`);
/** A square: stop. */
export const STOP = svg('<rect x="7" y="7" width="10" height="10" rx="1.5"/>');

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const toggle = (action, on) => `<button type="button" class="dwe-btn" data-action="${action}">${on ? 'Switch off' : 'Switch on'}</button>`;

/** Whether a voice can be played with the services that can be asked now. */
export function playable(voice, ready) {
    const kind = serviceOf(voice);
    const r = ready || {};
    if (kind === 'elevenlabs') return !!r.elevenlabs;
    if (kind === 'gemini') return !!(r.google || r.openrouter);
    if (kind === 'custom') return !!r.custom;
    return false;
}

/**
 * The choices of a voice picker, as the options of a select.
 * @param {object|null} current   the voice chosen now
 * @param {object[]} kept         voices made elsewhere that are already in use (src/voices.js `customVoicesOf`)
 * @param {{ voices: object[]|null }} eleven  the ElevenLabs account's voices, once they are known
 * @param {string} none           what "no voice" says here
 */
export function voiceOptions(current, kept, eleven, none) {
    const chosen = voiceKey(current);
    const option = (key, label) => `<option value="${esc(key)}"${key === chosen ? ' selected' : ''}>${esc(label)}</option>`;
    const account = (eleven && eleven.voices) || null;
    const all = [...kept];
    if (current && current.source !== 'stock' && !all.some(v => voiceKey(v) === chosen)) all.push(current);
    const inAccount = new Set((account || []).map(v => `elevenlabs:${v.id}`));
    // An ElevenLabs voice a character keeps that the account no longer lists stays in the picker, so opening the tab never loses it.
    const strays = all.filter(v => v.source === 'elevenlabs' && !inAccount.has(voiceKey(v)));
    const elevenOptions = [
        ...(account || []).map(v => option(`elevenlabs:${v.id}`, v.about ? `${v.name} (${v.about})` : v.name)),
        ...strays.map(v => option(voiceKey(v), account ? `${voiceName(v)} (not in your account now)` : voiceName(v))),
    ].join('');
    const made = all.filter(v => v.source !== 'elevenlabs' && v.source !== 'stock').map(v => option(voiceKey(v), voiceName(v))).join('');
    return `${option('', none)}
        ${elevenOptions ? `<optgroup label="ElevenLabs">${elevenOptions}</optgroup>` : ''}
        ${made ? `<optgroup label="Made with Google in DES">${made}</optgroup>` : ''}
        <optgroup label="Google's standard voices">${STOCK_VOICES.map(v => option(`stock:${v.id}`, `${v.id} (${v.trait})`)).join('')}</optgroup>`;
}

/** What the server part's state means for a voice that needs it, as the end of a sentence. */
const partNeeds = (plugin) => (plugin === 'old'
    ? 'is asked through Dooms World Engine\'s server part, and the one on the SillyTavern computer is an older one. Run its setup file again and restart SillyTavern: Settings, under "Replies when the phone locks", says where the file is.'
    : plugin === 'missing'
        ? 'is asked through Dooms World Engine\'s server part, the same one that keeps replies going when the phone locks, and it is not set up yet. Settings, under "Replies when the phone locks", says how.'
        : 'is asked through Dooms World Engine\'s server part, which didn\'t answer. Check again in Settings, under Reading aloud.');

/** Why a chosen voice can't be heard here yet, or '' when it can. `narrator`: the voice is the Narrator's own, so nobody stands in for it. */
export function whyNot(voice, view, { narrator = false } = {}) {
    if (!voice || !view || playable(voice, view.ready)) return '';
    const kind = serviceOf(voice);
    if (!view.on) return 'Reading aloud is switched off. Switch it on in Settings, under Reading aloud, to hear this voice.';
    if (!view.checked) return '';
    if (kind === 'elevenlabs') return 'ElevenLabs isn\'t connected, so this voice can\'t be played yet. Save your key in Settings, under Reading aloud.';
    if (kind === 'gemini') {
        return view.keys.openrouter && view.plugin !== 'ok'
            ? `This is one of Google's standard voices. SillyTavern has no Google key, and OpenRouter ${partNeeds(view.plugin)}`
            : 'Google\'s standard voices need a Google AI Studio key in SillyTavern, or OpenRouter. Settings, under Reading aloud, connects either.';
    }
    const meanwhile = narrator ? 'Pick another for now.' : 'The Narrator reads these lines meanwhile.';
    if (!view.keys.google) return `This voice was made with Google through DES, and it plays only with the Google key it was made with. Settings, under Reading aloud, can hand that key to SillyTavern. ${meanwhile}`;
    return `This voice was made with Google through DES. It ${partNeeds(view.plugin)} ${meanwhile}`;
}

// ─── Settings ──────────────────────────────────────────────────────────────

const modelSelect = (service, chosen, list, label) => {
    const known = list.some(([id]) => id === chosen);
    const options = [...list, ...(known ? [] : [[chosen, chosen]])].map(([id, name]) => `<option value="${esc(id)}"${id === chosen ? ' selected' : ''}>${esc(name)}</option>`).join('');
    return `<label class="dwe-field dwe-voice-field"><span>${label}</span><select class="dwe-input" data-action="voice-model" data-service="${service}">${options}</select></label>`;
};

/** What happened to the key just typed for this service. */
const keyNoteOf = (v, service) => (v.keyNote && (v.keyNote.service || 'elevenlabs') === service
    ? `<p class="dwe-voice-note${v.keyNote.good ? ' dwe-voice-note-good' : ' dwe-error'}" role="status">${esc(v.keyNote.text)}</p>`
    : '');

/** The box a service's key is typed in. Always drawn empty: a key is never read back. */
const keyForm = (service, name, has) => `<form class="dwe-add-form dwe-voice-key" data-action="voice-key" data-service="${service}">
            <input class="dwe-input" type="password" name="key" autocomplete="off" spellcheck="false" aria-label="${name} key" placeholder="${has ? 'Paste a new key to use in place of the one saved' : `Paste your ${name} key`}">
            <button type="submit" class="dwe-btn${has ? '' : ' dwe-btn-main'}">Save key</button>
        </form>`;

function elevenBlock(v) {
    const has = !!v.keys.elevenlabs;
    const list = v.eleven.voices;
    const status = !has ? 'Not connected. Paste your ElevenLabs API key below. You find it on elevenlabs.io, under your profile, as "API Keys".'
        : v.eleven.listing ? 'Connected. Fetching the voices of your account…'
            : v.eleven.problem ? `SillyTavern has a key, but ElevenLabs didn't answer with it. ${v.eleven.problem}`
                : list ? `Connected. Your account has ${plural(list.length, 'voice')}, and each can be picked on a character's Voice tab in the Workshop.`
                    : 'SillyTavern has a key for ElevenLabs.';
    const good = has && !v.eleven.problem && !!list;
    return `<div class="dwe-voice-part">
        <h3 class="dwe-voice-h3">ElevenLabs</h3>
        <p class="dwe-voice-status${good ? ' dwe-setting-good' : ''}" role="status">${esc(status)}</p>
        ${keyForm('elevenlabs', 'ElevenLabs API', has)}${keyNoteOf(v, 'elevenlabs')}
        <p class="dwe-item-meta">The key is handed to SillyTavern, which keeps it with its other API keys on the computer SillyTavern runs on. It is never kept in Dooms World Engine's settings, in a world's file or in an export, and this page can't read it back. To take the key away, use SillyTavern's own key manager.</p>
        ${has ? modelSelect('elevenlabs', v.models.elevenlabs, ELEVEN_MODELS, 'ElevenLabs model') : ''}
    </div>`;
}

/** The voices designed or cloned with Google in DES: whether they can be played, and DES's own Google key. */
function madeInDes(v) {
    const has = !!v.keys.google;
    const status = v.ready.custom
        ? 'The voices you designed or cloned with Google in DES can be played. Each belongs to the Google project of the key it was made with, so it plays only while SillyTavern holds that key.'
        : !has ? 'The voices you designed or cloned with Google in DES need the Google key they were made with.'
            : `A voice you designed or cloned with Google in DES ${partNeeds(v.plugin)}`;
    const hand = v.desKey
        ? `<div class="dwe-actions"><button type="button" class="dwe-btn${v.desKeyGiven ? '' : ' dwe-btn-main'}" data-action="voice-des-key">${v.desKeyGiven ? 'Hand over DES\'s Google key again' : 'Use the Google key DES kept'}</button></div>
        <p class="dwe-item-meta">${v.desKeyGiven ? 'SillyTavern was given the Google key DES kept. ' : 'DES kept a Google key of its own in its settings, and the voices you made there belong to it. '}This hands that key to SillyTavern, where it becomes the Google key in use, for Google's models in chat as well. Keys SillyTavern already had stay in its key manager, and DES is not changed.</p>`
        : '';
    return `<p class="dwe-voice-status${v.ready.custom ? ' dwe-setting-good' : ''}" role="status" data-voice-made>${esc(status)}</p>${hand}`;
}

function googleBlock(v) {
    const has = !!v.keys.google;
    const status = has
        ? 'Connected. SillyTavern has a Google AI Studio key, so Google\'s thirty standard voices can be used.'
        : 'Not connected. Paste a Google AI Studio key below. You get one at aistudio.google.com, under "Get API key".';
    return `<div class="dwe-voice-part">
        <h3 class="dwe-voice-h3">Google's voices</h3>
        <p class="dwe-voice-status${has ? ' dwe-setting-good' : ''}" role="status">${esc(status)}</p>
        ${keyForm('google', 'Google AI Studio', has)}${keyNoteOf(v, 'google')}
        <p class="dwe-item-meta">This is the Google key SillyTavern keeps under API Connections, so a key saved here is also the one SillyTavern uses when a Google model writes the story.</p>
        ${has ? modelSelect('google', v.models.google, GEMINI_MODELS, 'Google model') : ''}
        ${madeInDes(v)}
    </div>`;
}

function openRouterBlock(v) {
    const has = !!v.keys.openrouter;
    const first = v.via === 'openrouter';
    const status = v.ready.openrouter ? 'Connected. OpenRouter can read Google\'s standard voices, paid for from your OpenRouter credit.'
        : !has ? 'Not connected. OpenRouter can read Google\'s standard voices too, paid for from your OpenRouter credit, with no Google key. Paste an OpenRouter key below, or leave this be.'
            : `SillyTavern has an OpenRouter key, but OpenRouter ${partNeeds(v.plugin)}`;
    const order = has
        ? `<p class="dwe-voice-status" role="status">${first ? 'Google\'s standard voices are read by OpenRouter first, and by Google when OpenRouter can\'t be asked.' : 'Google\'s standard voices are read by Google first, and by OpenRouter when SillyTavern has no Google key.'}</p>
        <div class="dwe-actions"><button type="button" class="dwe-btn" data-action="voice-via-toggle">${first ? 'Ask Google first' : 'Ask OpenRouter first'}</button></div>`
        : '';
    return `<div class="dwe-voice-part">
        <h3 class="dwe-voice-h3">OpenRouter</h3>
        <p class="dwe-voice-status${v.ready.openrouter ? ' dwe-setting-good' : ''}" role="status">${esc(status)}</p>
        ${keyForm('openrouter', 'OpenRouter', has)}${keyNoteOf(v, 'openrouter')}
        <p class="dwe-item-meta">This is the OpenRouter key SillyTavern keeps under API Connections, so a key saved here is also the one SillyTavern uses when an OpenRouter model writes the story. A voice made in DES can't be read by OpenRouter: those are Google's alone.</p>
        ${order}
    </div>`;
}

function narratorBlock(v) {
    const n = v.narrator;
    const why = n ? whyNot(n, v, { narrator: true }) : '';
    const note = n && serviceOf(n) !== 'elevenlabs'
        ? `<label class="dwe-field dwe-voice-field"><span>How the Narrator speaks</span><input class="dwe-input" data-action="voice-narrator-note" maxlength="${MAX_VOICE_NOTE}" value="${esc(n.note || '')}" placeholder="Such as: calm and unhurried, like a storyteller by a fire"></label>`
        : '';
    return `<div class="dwe-voice-part">
        <h3 class="dwe-voice-h3">The Narrator</h3>
        <p class="dwe-item-meta">The Narrator reads everything that isn't somebody's line, and the lines of anyone who has no voice of their own.</p>
        <label class="dwe-field dwe-voice-field"><span>The Narrator's voice</span><select class="dwe-input" data-action="voice-narrator">${voiceOptions(n, v.made || [], v.eleven, 'No voice: narration is not read')}</select></label>
        ${note}
        ${why ? `<p class="dwe-voice-note" role="status">${esc(why)}</p>` : ''}
        ${n ? '<div class="dwe-actions"><button type="button" class="dwe-btn" data-action="voice-hear-narrator" title="Press again to stop">Hear it</button></div>' : ''}
    </div>`;
}

function autoBlock(v) {
    const status = v.auto
        ? 'On. Each new reply is read by itself. The speaker in a chapter\'s header switches this off and on, and stops a reading.'
        : 'Switched off. Nothing is read until you press the speaker on a message.';
    const when = v.stream
        ? 'A reply is read while it is still being written, each line as soon as the next one has begun.'
        : 'A reply is read once it is finished.';
    const at = v.speeds.indexOf(v.speed);
    const cap = v.caps.map(n => `<option value="${n}"${n === v.cap ? ' selected' : ''}>${n ? `${n} lines` : 'No limit'}</option>`).join('');
    const spent = v.capped
        ? `<p class="dwe-voice-note" role="status">Reading by itself has stopped: ${plural(v.asked, 'line')} have been asked for since this page was loaded, which is the limit.</p><div class="dwe-actions"><button type="button" class="dwe-btn" data-action="voice-carry-on">Carry on reading</button></div>`
        : v.asked ? `<p class="dwe-item-meta">${plural(v.asked, 'line')} asked for since this page was loaded.</p>` : '';
    return `<div class="dwe-voice-part">
        <h3 class="dwe-voice-h3">Reading new replies by itself</h3>
        <p class="dwe-voice-status${v.auto ? ' dwe-setting-good' : ''}" role="status">${esc(status)}</p>
        <div class="dwe-actions">${toggle('voice-auto-toggle', v.auto)}</div>
        ${v.auto ? `<p class="dwe-voice-status" role="status">${when}</p>
        <div class="dwe-actions"><button type="button" class="dwe-btn" data-action="voice-stream-toggle">${v.stream ? 'Wait until a reply is finished' : 'Start while it is still being written'}</button></div>
        <p class="dwe-item-meta">Started early, the reading begins sooner, and a reply you stop or swipe away partway may already have been read in part and paid for.</p>` : ''}
        <p class="dwe-voice-status" role="status">${v.own ? 'Your own messages are read too, in your character\'s voice.' : 'Your own messages are not read.'}</p>
        <div class="dwe-actions"><button type="button" class="dwe-btn" data-action="voice-own-toggle">${v.own ? 'Don\'t read my messages' : 'Read my messages too'}</button></div>
        <label class="dwe-field dwe-voice-field"><span>The most lines read by themselves before it stops and asks</span><select class="dwe-input" data-action="voice-cap">${cap}</select></label>
        <p class="dwe-item-meta">Every line read is a request your voice service counts. This stops a long evening from spending more than you meant. It counts from when the page was loaded, and the speaker on a message always works.</p>
        ${spent}
    </div>
    <div class="dwe-voice-part">
        <h3 class="dwe-voice-h3">Speed</h3>
        <p class="dwe-voice-status" role="status">${v.speed === 1 ? 'Normal speed.' : `${v.speed} times normal speed.`}</p>
        <div class="dwe-actions">
            <button type="button" class="dwe-btn" data-action="voice-slower"${at <= 0 ? ' disabled' : ''}>Slower</button>
            <button type="button" class="dwe-btn" data-action="voice-faster"${at >= v.speeds.length - 1 ? ' disabled' : ''}>Faster</button>
        </div>
    </div>`;
}

/** The "Reading aloud" section of Settings. */
export function voicesSetting(v) {
    const any = Object.values(v.ready || {}).some(Boolean);
    const status = !v.on ? 'Switched off. Nothing is read aloud, and Doom Scroll shows no speaker buttons.'
        : !v.checked ? 'On. Asking SillyTavern which voice services it holds a key for…'
            : !v.reachable ? 'On, but SillyTavern could not be asked which voice services it holds a key for. Check the connection, then check again.'
                : !any ? 'On, but no voice service is connected yet, so nothing can be read. Connect ElevenLabs, Google or OpenRouter below.'
                    : !v.narrator ? 'On. A character with a voice is read in it. The Narrator has no voice yet, so narration and anyone without a voice are not read: pick one below.'
                        : !playable(v.narrator, v.ready) ? 'On. A character with a voice is read in it, but the Narrator\'s voice can\'t be played yet, so narration is not read. See below.'
                            : 'On. Doom Scroll reads the story aloud: each character in their own voice whenever they speak, and the Narrator for everything else.';
    const good = v.on && v.checked && v.reachable && any && !!v.narrator && playable(v.narrator, v.ready);
    const again = v.on ? `<button type="button" class="dwe-btn" data-action="voice-check"${v.checking ? ' disabled' : ''}>${v.checking ? 'Checking…' : 'Check again'}</button>` : '';
    const twice = v.on && v.auto && v.stReads
        ? '<p class="dwe-voice-note dwe-error" role="status">SillyTavern\'s own TTS is also set to read new messages by itself, so every reply would be read twice. Switch one of the two off: SillyTavern\'s is under Extensions, TTS, "Auto Generation".</p>'
        : '';
    const rest = v.on ? `${twice}${elevenBlock(v)}${googleBlock(v)}${openRouterBlock(v)}${narratorBlock(v)}${autoBlock(v)}` : '';
    return `<section class="dwe-setting dwe-voice-setting">
        <h2 class="dwe-h2">Reading aloud</h2>
        <p class="dwe-setting-about">Doom Scroll can read the story to you. Each character speaks in the voice picked on their Voice tab in the Workshop, and the Narrator reads the rest. The voices come from ElevenLabs, from Google or through OpenRouter, on your own account with them.</p>
        <p class="dwe-setting-status${good ? ' dwe-setting-good' : ''}" role="status">${esc(status)}</p>
        <div class="dwe-actions">${toggle('voice-toggle', v.on)}${again}</div>
        ${rest}
    </section>`;
}

// ─── The Workshop ──────────────────────────────────────────────────────────

/**
 * A character's Voice tab. `c` is the character as the version on the
 * screen has them, so the voice shown and saved is that version's.
 */
export function voiceTab(c, library, ui, view = null) {
    // The voices made elsewhere: those any character already uses, and those Copy from DES listed.
    const kept = [...new Map([...customVoicesOf(library), ...((view && view.made) || [])].map(v => [voiceKey(v), v])).values()];
    const eleven = view ? view.eleven : null;
    const why = view ? whyNot(c.voice, view) : '';
    const state = !view ? ''
        : !view.on ? '<p class="dwe-item-meta">Reading aloud is switched off. The voice chosen here is kept, and used once it is switched on in Settings, under Reading aloud.</p>'
            : view.eleven.listing ? '<p class="dwe-item-meta" role="status">Fetching the voices of your ElevenLabs account…</p>'
                : !view.keys.elevenlabs && view.checked && !why ? '<p class="dwe-item-meta">To pick an ElevenLabs voice, save your ElevenLabs key in Settings, under Reading aloud. Your account\'s voices then show up in this list.</p>'
                    : '';
    // The voices made elsewhere are named on the form, so "Hear it" can try one of them before it is saved.
    const custom = esc(JSON.stringify(kept));
    return `<form class="dwe-sheet dwe-voice-tab" data-action="voice-save" data-id="${esc(c.id)}" data-custom="${custom}">
        <label class="dwe-field"><span>Voice</span><select class="dwe-input" name="voice">
            ${voiceOptions(c.voice, kept, eleven, 'No voice: the Narrator reads their lines')}
        </select></label>
        <label class="dwe-field"><span>How they speak</span><textarea class="dwe-input dwe-textarea dwe-textarea-short" name="note" maxlength="${MAX_VOICE_NOTE}" rows="3" placeholder="Pace, accent, mood. Such as: low and unhurried, with a slight rasp.">${esc(c.voice ? c.voice.note : '')}</textarea></label>
        <p class="dwe-item-meta">Google's voices are told how to speak with every line. An ElevenLabs voice already has its own way of speaking, so this is not sent to it.</p>
        ${state}${why ? `<p class="dwe-voice-note" role="status">${esc(why)}</p>` : ''}
        <div class="dwe-actions"><button type="submit" class="dwe-btn dwe-btn-main">Save</button><button type="button" class="dwe-btn" data-action="voice-hear" title="Press again to stop">Hear it</button>${ui.saved ? '<span class="dwe-saved" role="status">Saved</span>' : ''}</div>
        <p class="dwe-item-meta">${esc(c.name || 'This character')} is read in this voice whenever they speak in Doom Scroll. Hearing an ElevenLabs voice here plays its own sample and costs nothing; a Google voice says one short line.</p>
    </form>`;
}

// ─── Doom Scroll ─────────────────────────────────────────────────────────────

/**
 * The button in a chapter's header: Stop while something is read;
 * otherwise whether new replies are read by themselves, which a press
 * switches. Nothing at all while reading aloud is off.
 * @param {{ on: boolean, auto: boolean, busy: boolean, reading: boolean }} s  `busy`: something is being read; `reading`: a finished chapter
 */
export function voiceHead({ on = false, auto = false, busy = false, reading = false } = {}) {
    if (!on) return '';
    if (busy) return `<button type="button" class="dwe-ch-tool dwe-voice-button dwe-voice-busy" data-action="voice-quiet" aria-label="Stop reading aloud" title="Stop reading aloud">${STOP}</button>`;
    if (reading) return '';    // a finished chapter has no new replies to read
    const label = auto ? 'New replies are read aloud. Press to switch that off' : 'New replies are not read aloud. Press to switch that on';
    return `<button type="button" class="dwe-ch-tool dwe-voice-button${auto ? ' dwe-voice-auto' : ''}" data-action="voice-auto" aria-pressed="${auto ? 'true' : 'false'}" aria-label="${label}" title="${auto ? 'Reading new replies aloud: on' : 'Reading new replies aloud: off'}">${auto ? SPEAKER : SPEAKER_QUIET}</button>`;
}

/**
 * The speaker on one message: reads it, or stops the reading of it.
 * @param {{ i: number, on: boolean, kind: string, reads: boolean }} s  `reads`: this message is being read or waits to be
 */
export function voiceFoot({ i, on = false, kind = 'reply', reads = false } = {}) {
    if (!on || kind === 'note') return '';
    const at = `data-i="${Number(i)}"`;
    return reads
        ? `<button type="button" class="dwe-tool dwe-voice-read dwe-voice-reads" data-action="voice-read" ${at} aria-pressed="true" aria-label="Stop reading this message" title="Stop reading">${STOP}</button>`
        : `<button type="button" class="dwe-tool dwe-voice-read" data-action="voice-read" ${at} aria-pressed="false" aria-label="Read this message aloud" title="Read aloud">${SPEAKER}</button>`;
}
