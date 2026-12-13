/**
 * Reading aloud: the services that turn a line into sound, ElevenLabs and
 * Google's Gemini voices, each asked through SillyTavern's own server.
 *
 * The page never holds a key and never talks to a service itself. A key
 * lives in SillyTavern's secrets on the SillyTavern computer, in the slot
 * SillyTavern's own TTS panel uses for that service (`SECRET_SLOTS`), and
 * SillyTavern's server adds it to a request on its way out. So a key is
 * never in Dooms World Engine's settings, a world's file or an export, the
 * page can only be told whether a slot is filled, and everything works
 * the same through a tunnel. A key typed in Settings is handed to
 * SillyTavern to keep (`saveKey`) and forgotten here.
 *
 * SillyTavern's routes are used as they are (its field names are a file
 * format; none of its code is here):
 *
 *   POST /api/secrets/read                     which slots are filled
 *   POST /api/secrets/write                    { key, value, label }
 *   POST /api/speech/elevenlabs/voices         the account's voices
 *   POST /api/speech/elevenlabs/synthesize     { voiceId, request } → sound
 *   POST /api/google/generate-native-tts       { text, voice, model } → sound
 *
 * SillyTavern says little when ElevenLabs refuses (a bare 500; the reason
 * is in SillyTavern's console), so `problemText` says what to check.
 * Handed `fetch` and SillyTavern's request headers, so it runs under Node.
 */

/** Where SillyTavern keeps each service's key. */
export const SECRET_SLOTS = Object.freeze({ elevenlabs: 'api_key_elevenlabs', google: 'api_key_makersuite', openrouter: 'api_key_openrouter' });

export const ELEVEN_MODELS = Object.freeze([
    ['eleven_flash_v2_5', 'Flash v2.5: quick and half the price'],
    ['eleven_multilingual_v2', 'Multilingual v2: steady, natural'],
    ['eleven_v3', 'v3: the most expressive of its generation'],
    ['eleven_v4_turbo', 'v4 Turbo: quick, newest'],
    ['eleven_v4', 'v4: the richest, and the slowest'],
]);
export const GEMINI_MODELS = Object.freeze([
    ['gemini-3.1-flash-tts-preview', 'Gemini 3.1 Flash (what SillyTavern itself uses)'],
    ['gemini-3.8-flash-lite-tts', 'Gemini 3.8 Flash-Lite (cheaper)'],
    ['gemini-3.8-flash-tts', 'Gemini 3.8 Flash (richer)'],
]);
export const DEFAULT_MODELS = Object.freeze({ elevenlabs: ELEVEN_MODELS[0][0], google: GEMINI_MODELS[0][0] });

const MODEL_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{1,79}$/;
/** A model's id as a service would take it, or '' for anything else. */
export const modelId = (v) => (typeof v === 'string' && MODEL_ID.test(v.trim()) ? v.trim() : '');

const SERVICE_NAME = { elevenlabs: 'ElevenLabs', google: 'Google', custom: 'Google', openrouter: 'OpenRouter' };
export const serviceName = (service) => SERVICE_NAME[service] || 'The voice service';

/**
 * Something that stopped a line being read. `why`:
 * 'no-key' (SillyTavern has no key for the service), 'refused' (the
 * service, or SillyTavern for it, answered with an error), 'network'
 * (no answer at all), 'empty' (an answer with no sound in it).
 */
export class VoiceProblem extends Error {
    constructor(why, service = '', said = '') {
        super(`${service || 'voice'}: ${why}${said ? ` (${said})` : ''}`);
        this.name = 'VoiceProblem';
        this.why = why;
        this.service = service;
        this.said = said;
    }
}

/** What to tell the person about a problem, in plain words. */
export function problemText(problem) {
    const why = problem && problem.why;
    const service = problem && problem.service;
    const name = serviceName(service);
    if (why === 'no-key') {
        return service === 'google' || service === 'custom'
            ? 'SillyTavern has no Google AI Studio key, so Google\'s voices can\'t be asked. Add one in SillyTavern under API Connections, then check again in Settings.'
            : 'No ElevenLabs key is saved yet. Add one under Settings, in the Voices section.';
    }
    if (why === 'network') return 'SillyTavern didn\'t answer, so nothing was read. Check the connection and try again.';
    if (why === 'empty') return `${name} answered without any sound. Try the line again.`;
    if (why === 'blocked') return 'The browser wouldn\'t play sound by itself. Tap the speaker on a message once, and it will from then on.';
    if (why === 'cap') return 'Reading by itself has stopped: as many lines as Settings allows have been asked for this visit. Settings, under Voices, lets it carry on. The speaker on a message still reads it.';
    if (service === 'google' || service === 'custom') return `Google wouldn't read that${problem.said ? `: ${problem.said}` : '.'} Check the Google AI Studio key in SillyTavern and the model chosen in Settings.`;
    return 'ElevenLabs wouldn\'t read that. Check that the key is right, that there are credits left, that the voice is still in your account and that your plan has the model chosen in Settings. SillyTavern\'s console says exactly why.';
}

const clean = (v, max) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const ELEVEN_ID = /^[A-Za-z0-9_-]{1,64}$/;

/**
 * ElevenLabs' answer to "which voices does this account have", as the
 * picker needs them: [{ id, name, about, sample }], by name. `about` is
 * what ElevenLabs says of the voice (a woman's, young, American; whether
 * it was cloned or designed), `sample` the address of its own short
 * recording, which costs nothing to play.
 */
export function elevenVoices(answer) {
    const list = answer && Array.isArray(answer.voices) ? answer.voices : [];
    const seen = new Set();
    const out = [];
    for (const raw of list) {
        if (!raw || typeof raw !== 'object') continue;
        const id = clean(raw.voice_id, 64);
        if (!ELEVEN_ID.test(id) || seen.has(id)) continue;
        seen.add(id);
        const labels = raw.labels && typeof raw.labels === 'object' ? raw.labels : {};
        const traits = [labels.gender, labels.age, labels.accent, labels.description].map(v => clean(v, 30)).filter(Boolean);
        const kind = { cloned: 'cloned', professional: 'cloned', generated: 'designed' }[clean(raw.category, 20)] || '';
        const sample = clean(raw.preview_url, 500);
        out.push({ id, name: clean(raw.name, 80) || id, about: [...traits, kind].filter(Boolean).join(', '), sample: /^https:\/\//i.test(sample) ? sample : '' });
    }
    return out.sort((a, b) => a.name.localeCompare(b.name));
}

/** How a note on how someone speaks is put to a Gemini voice: as the direction before the line, the way Google's own guide does. */
export const directed = (text, note) => (note ? `Say this ${note.replace(/[\s.:;,]+$/, '')}: ${text}` : text);

/**
 * @param {object} deps
 * @param {typeof fetch} deps.fetchFn
 * @param {() => object} deps.headers  what SillyTavern sends with every request of its own
 */
export function makeVoiceServices({ fetchFn, headers }) {
    async function post(url, body, service, signal) {
        try {
            return await fetchFn(url, { method: 'POST', headers: headers(), body: JSON.stringify(body || {}), ...(signal ? { signal } : {}) });
        } catch (err) {
            if (err && err.name === 'AbortError') throw err;
            throw new VoiceProblem('network', service, String((err && err.message) || ''));
        }
    }

    /** The sound in an answer, or the problem it is. */
    async function soundOf(res, service) {
        if (!res.ok) {
            let said = '';
            try { const j = await res.clone().json(); said = clean(typeof j.error === 'string' ? j.error : (j.error && j.error.message) || '', 200); } catch { /* an answer with no words in it */ }
            if (service === 'elevenlabs' && res.status === 400) throw new VoiceProblem('no-key', service);    // SillyTavern's own answer when its ElevenLabs slot is empty
            if (service === 'google' && /api key|API_KEY/i.test(said) && (res.status === 400 || res.status === 401 || res.status === 403)) throw new VoiceProblem('no-key', service, said);
            throw new VoiceProblem('refused', service, said || `answered ${res.status}`);
        }
        const blob = await res.blob();
        if (!blob || !blob.size) throw new VoiceProblem('empty', service);
        return blob;
    }

    return {
        /** Which services SillyTavern holds a key for: { elevenlabs, google, openrouter }. Only ever yes or no: a key itself never comes to the page. */
        async keys() {
            const res = await post('/api/secrets/read', {}, '');
            if (!res.ok) throw new VoiceProblem('network', '', `answered ${res.status}`);
            const state = await res.json();
            const filled = (slot) => { const v = state && state[slot]; return Array.isArray(v) ? v.length > 0 : !!v; };
            return { elevenlabs: filled(SECRET_SLOTS.elevenlabs), google: filled(SECRET_SLOTS.google), openrouter: filled(SECRET_SLOTS.openrouter) };
        },

        /** Hands a key to SillyTavern to keep in the service's slot. Nothing of it stays here. */
        async saveKey(service, key) {
            const slot = SECRET_SLOTS[service];
            const value = String(key ?? '').trim();
            if (!slot || !value) return false;
            const res = await post('/api/secrets/write', { key: slot, value, label: 'Dooms World Engine' }, service);
            if (!res.ok) throw new VoiceProblem('refused', service, `answered ${res.status}`);
            return true;
        },

        /** The voices of the ElevenLabs account the saved key belongs to. */
        async voices() {
            const res = await post('/api/speech/elevenlabs/voices', {}, 'elevenlabs');
            if (res.status === 400) throw new VoiceProblem('no-key', 'elevenlabs');
            if (!res.ok) throw new VoiceProblem('refused', 'elevenlabs', `answered ${res.status}`);
            return elevenVoices(await res.json());
        },

        /**
         * One piece of text as sound.
         * @param {{ service: string, id: string, model: string, note?: string }} voice
         * @param {string} text
         * @param {{ signal?: AbortSignal }} [opt]
         * @returns {Promise<Blob>}
         */
        async speak(voice, text, { signal = null } = {}) {
            if (voice.service === 'elevenlabs') {
                const request = { text, ...(voice.model ? { model_id: voice.model } : {}) };
                return soundOf(await post('/api/speech/elevenlabs/synthesize', { voiceId: voice.id, request }, 'elevenlabs', signal), 'elevenlabs');
            }
            if (voice.service === 'google') {
                return soundOf(await post('/api/google/generate-native-tts', { text: directed(text, voice.note), voice: voice.id, model: voice.model || DEFAULT_MODELS.google, api: 'makersuite' }, 'google', signal), 'google');
            }
            throw new VoiceProblem('refused', voice.service, 'no such service');
        },
    };
}
