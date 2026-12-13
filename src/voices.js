/**
 * Voices: which voice reads a character's lines. Pure data.
 *
 * STOCK_VOICES are Google's prebuilt Gemini text-to-speech voices with the
 * trait Google gives each, as listed at
 * https://ai.google.dev/gemini-api/docs/speech-generation (Voice options).
 * A character can also keep a voice of the person's ElevenLabs account
 * (`elevenlabs`: its id there and the name it has there), or one made
 * with Google through DES (a designed or cloned voice), known only by its
 * id and the label it was given.
 *
 * What kind a voice is, and so which service can read it aloud, is
 * `serviceOf`. Which service does read it, and what happens when none
 * here can, is src/voiceLines.js.
 */

export const STOCK_VOICES = Object.freeze([
    ['Zephyr', 'Bright'], ['Puck', 'Upbeat'], ['Charon', 'Informative'], ['Kore', 'Firm'], ['Fenrir', 'Excitable'],
    ['Leda', 'Youthful'], ['Orus', 'Firm'], ['Aoede', 'Breezy'], ['Callirrhoe', 'Easy-going'], ['Autonoe', 'Bright'],
    ['Enceladus', 'Breathy'], ['Iapetus', 'Clear'], ['Umbriel', 'Easy-going'], ['Algieba', 'Smooth'], ['Despina', 'Smooth'],
    ['Erinome', 'Clear'], ['Algenib', 'Gravelly'], ['Rasalgethi', 'Informative'], ['Laomedeia', 'Upbeat'], ['Achernar', 'Soft'],
    ['Alnilam', 'Firm'], ['Schedar', 'Even'], ['Gacrux', 'Mature'], ['Pulcherrima', 'Forward'], ['Achird', 'Friendly'],
    ['Zubenelgenubi', 'Casual'], ['Vindemiatrix', 'Gentle'], ['Sadachbia', 'Lively'], ['Sadaltager', 'Knowledgeable'], ['Sulafat', 'Warm'],
].map(([id, trait]) => Object.freeze({ id, trait })));

export const VOICE_SOURCES = Object.freeze(['stock', 'designed', 'cloned', 'elevenlabs']);
/** The kinds of voice (`serviceOf`). */
export const VOICE_KINDS = Object.freeze(['elevenlabs', 'gemini', 'custom']);
export const MAX_VOICE_NOTE = 300;

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const line = (v, max) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const stockById = new Map(STOCK_VOICES.map(v => [v.id.toLowerCase(), v]));

export const stockVoice = (id) => stockById.get(String(id || '').toLowerCase()) || null;

/**
 * A character's voice, or null for none: { source, id, label, provider, note }.
 * `note` is how they speak (pace, accent, mood), passed to the voice with every line.
 */
export function normalizeVoice(raw) {
    if (!isObj(raw)) return null;
    const id = line(raw.id, 200);
    if (!id) return null;
    const source = VOICE_SOURCES.includes(raw.source) ? raw.source : 'stock';
    if (source === 'stock') {
        const stock = stockVoice(id);
        if (!stock) return null;
        return { source, id: stock.id, label: '', provider: providerOf(raw.provider), note: note(raw.note) };
    }
    if (source === 'elevenlabs') {
        if (!ELEVEN_ID.test(id)) return null;    // the id goes into an address on the way to ElevenLabs: letters and digits only
        return { source, id, label: line(raw.label, 80), provider: 'elevenlabs', note: note(raw.note) };
    }
    return { source, id, label: line(raw.label, 80), provider: providerOf(raw.provider), note: note(raw.note) };
}

const providerOf = (p) => (p === 'google' || p === 'openrouter' ? p : '');
const ELEVEN_ID = /^[A-Za-z0-9_-]{1,64}$/;

/**
 * The kind of voice this is, which says who can read it aloud:
 * 'elevenlabs' (a voice of the person's ElevenLabs account), 'gemini' (one
 * of Google's stock voices, which Google and OpenRouter both carry),
 * 'custom' (a voice designed or cloned with Google, which only Google
 * itself can play, in the project it was made in), or '' for no voice.
 */
export function serviceOf(voice) {
    if (!voice || !voice.id) return '';
    if (voice.source === 'elevenlabs') return 'elevenlabs';
    return voice.source === 'stock' ? 'gemini' : 'custom';
}
const note = (v) => (typeof v === 'string' ? v.trim().slice(0, MAX_VOICE_NOTE) : '');

/** The value a voice has in a picker: '' none, 'stock:Kore', 'designed:<id>', 'elevenlabs:<id>'. */
export const voiceKey = (voice) => (voice ? `${voice.source}:${voice.id}` : '');

/** What to call a voice on screen. */
export function voiceName(voice) {
    if (!voice) return 'No voice';
    if (voice.source === 'stock') { const s = stockVoice(voice.id); return s ? `${s.id} (${s.trait})` : voice.id; }
    return voice.label || (voice.source === 'elevenlabs' ? 'ElevenLabs voice' : voice.source === 'cloned' ? 'Cloned voice' : 'Designed voice');
}

/** The voices made elsewhere that any character in the library uses, in any of their versions, once each. */
export function customVoicesOf(library) {
    const seen = new Map();
    for (const c of library ? library.characters : []) {
        for (const { voice: v } of [c, ...(c.versions || [])]) {
            if (v && v.source !== 'stock' && !seen.has(voiceKey(v))) seen.set(voiceKey(v), { source: v.source, id: v.id, label: v.label, provider: v.provider });
        }
    }
    return [...seen.values()];
}

/** The voice a picker value stands for, among the stock voices and the given custom ones; null for none or unknown. */
export function voiceFromKey(key, customs = []) {
    const k = String(key || '');
    if (k.startsWith('stock:')) { const s = stockVoice(k.slice(6)); return s ? { source: 'stock', id: s.id } : null; }
    return customs.find(v => voiceKey(v) === k) || null;
}
