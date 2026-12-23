/**
 * Reading aloud, without a browser: a character's voice, a message as
 * lines and the voice for each, the services as SillyTavern's own routes
 * are asked, the player, reading by itself, and the screens.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as V from '../src/voices.js';
import { wavOf, silence, namesItself } from '../src/voiceWav.js';
import { spoken, linesOf, routeOf, asked, voiceFor, segmentsOf, cutText, soundKey, MOST_AT_ONCE } from '../src/voiceLines.js';
import { makeVoiceServices, elevenVoices, directed, problemText, VoiceProblem, SECRET_SLOTS, DEFAULT_MODELS, CUSTOM_MODEL, SERVER_PART, modelId, modelFor } from '../src/voiceServices.js';
import { makeVoicePlayer } from '../src/voicePlayer.js';
import { makeVoices, normalizeVoicePrefs, madeVoices, unheard, messageKey, SETTLE_MS, STREAM_EVERY, MOST_MADE } from '../src/voicePlay.js';
import { voicesSetting, voiceTab, voiceHead, voiceFoot, voiceOptions, playable, whyNot } from '../src/voiceScreens.js';
import { makeVoiceTool } from '../src/voiceTool.js';
import { makeCast } from '../src/cast.js';
import { normalizeLibrary, VERSIONED } from '../src/library.js';
import { libraryIn } from '../src/versions.js';
import { footHtml, messageHtml, partsOf } from '../src/chapterScreens.js';
import { renderSettings } from '../src/settingsScreens.js';

const IN_VOICE = { route: { level: 'settings', section: 'voice' } };    // the section of Settings these are in (src/settingsSections.js)
import { makeSettings } from '../src/settings.js';

const KORE = { source: 'stock', id: 'Kore' };
const ELEVEN = { source: 'elevenlabs', id: 'EXAVITQu4vr4xnSDxMaL', label: 'Sarah', provider: 'elevenlabs' };
const DESIGNED = { source: 'designed', id: 'voice_abc123', label: 'Smoky alto', provider: 'google' };

const library = normalizeLibrary({ characters: [
    { id: 'char_jack000001', name: 'Jack', kind: 'player', color: '#7fb4ff', voice: { ...KORE, note: 'dry and tired' } },
    { id: 'char_mara000001', name: 'Mara Voss', color: '#e0707c', voice: ELEVEN, versions: [{ campaign: 'c_other00001', world: 'w_other00001', voice: { source: 'elevenlabs', id: 'OtherVoice0000000001', label: 'Older Mara' } }] },
    { id: 'char_eli0000001', name: 'Eli' },
    { id: 'char_nyx0000001', name: 'Nyx', voice: DESIGNED },
] });
const [jack, mara, eli, nyx] = library.characters;
const cast = makeCast(library, [jack], [mara, eli, nyx]);
const REPLY = { name: 'Narrator', is_user: false, is_system: false, mes: 'The rain has not stopped.\n\n<say name="Mara Voss" mood="neutral">"One number in it."</say>\n\n<items>Jack +1 burner phone</items>\n\n<say name="Guard">"Move along."</say>\n\nShe waits.', extra: {} };
const OWN = { name: 'Jack', is_user: true, is_system: false, mes: 'I take the phone.\n\n"Who answers?"', extra: {} };

const tick = () => new Promise(r => setImmediate(r));
const settle = async (n = 6) => { for (let i = 0; i < n; i++) await tick(); };

// ─── A character's voice ───────────────────────────────────────────────────

test('a character can keep an ElevenLabs voice, by its id and the name it has there', () => {
    assert.deepEqual(V.normalizeVoice({ source: 'elevenlabs', id: ' EXAVITQu4vr4xnSDxMaL ', label: '  Sarah  ', note: ' soft ' }), { source: 'elevenlabs', id: 'EXAVITQu4vr4xnSDxMaL', label: 'Sarah', provider: 'elevenlabs', note: 'soft' });
    assert.equal(V.normalizeVoice({ source: 'elevenlabs', id: '../../v1/user' }), null, 'the id goes into an address: nothing but letters, digits, _ and -');
    assert.equal(V.normalizeVoice({ source: 'elevenlabs', id: 'a b' }), null);
    assert.equal(V.normalizeVoice({ source: 'elevenlabs', id: '' }), null);
    assert.equal(V.normalizeVoice({ source: 'stock', id: 'kore' }).id, 'Kore');
    assert.equal(V.normalizeVoice({ source: 'stock', id: 'Nobody' }), null);
    assert.deepEqual(V.normalizeVoice(DESIGNED), { ...DESIGNED, note: '' });
    assert.ok(V.VOICE_SOURCES.includes('elevenlabs'));
    assert.ok(VERSIONED.includes('voice'), 'a campaign\'s version of a character has its own voice');
});

test('what kind a voice is says who can read it', () => {
    assert.deepEqual([V.serviceOf(ELEVEN), V.serviceOf(KORE), V.serviceOf(DESIGNED), V.serviceOf({ source: 'cloned', id: 'voice_x' }), V.serviceOf(null)], ['elevenlabs', 'gemini', 'custom', 'custom', '']);
    assert.deepEqual(V.VOICE_KINDS, ['elevenlabs', 'gemini', 'custom']);
    assert.equal(V.voiceName(ELEVEN), 'Sarah');
    assert.equal(V.voiceName({ source: 'elevenlabs', id: 'x1' }), 'ElevenLabs voice');
    assert.equal(V.voiceKey(ELEVEN), 'elevenlabs:EXAVITQu4vr4xnSDxMaL');
    assert.deepEqual(V.voiceFromKey('elevenlabs:EXAVITQu4vr4xnSDxMaL', [ELEVEN]), ELEVEN);
    assert.equal(V.voiceFromKey('elevenlabs:unknown', [ELEVEN]), null);
    assert.deepEqual(V.customVoicesOf(library).map(V.voiceKey), ['elevenlabs:EXAVITQu4vr4xnSDxMaL', 'elevenlabs:OtherVoice0000000001', 'designed:voice_abc123'], 'the voices in use, every version\'s counted, once each');
});

// ─── Sound as bytes ────────────────────────────────────────────────────────

test('raw samples are wrapped as a WAV file a browser can play', () => {
    const wav = wavOf(new Uint8Array([1, 2, 3, 4]), 24000);
    const view = new DataView(wav.buffer, wav.byteOffset, wav.byteLength);
    const word = (at) => String.fromCharCode(...wav.slice(at, at + 4));
    assert.equal(wav.length, 48);
    assert.deepEqual([word(0), word(8), word(12), word(36)], ['RIFF', 'WAVE', 'fmt ', 'data']);
    assert.deepEqual([view.getUint32(4, true), view.getUint16(20, true), view.getUint16(22, true), view.getUint32(24, true), view.getUint16(34, true), view.getUint32(40, true)], [40, 1, 1, 24000, 16, 4], 'its length, plain samples, one channel, the rate, 16 bits, the samples\' length');
    assert.deepEqual([...wav.slice(44)], [1, 2, 3, 4]);
    assert.ok(namesItself(silence()), 'the moment of silence is a whole file');
    assert.ok(namesItself(new Uint8Array([0x49, 0x44, 0x33, 4])), 'an MP3 with its tag');
    assert.equal(namesItself(new Uint8Array([0xff, 0xe3, 0, 0])), false, 'raw samples can begin like an MP3 frame, so that is not taken as one');
    assert.equal(namesItself(new Uint8Array([0, 0])), false);
});

// ─── A message as lines ────────────────────────────────────────────────────

test('what is said is the words alone: no markup, no marks, no code', () => {
    assert.equal(spoken('He said <em>no</em> &amp; left.<br>Then <strong>came back</strong>.'), 'He said no & left. Then came back.');
    assert.equal(spoken('<ul><li>a rope</li><li>a lamp.</li></ul>'), 'a rope. a lamp.');
    assert.equal(spoken('Before <pre><code>x = 1</code></pre> after'), 'Before after');
    assert.equal(spoken('**bold** and `code` and ~~gone~~ # not a heading'), 'bold and code and gone not a heading');
    assert.equal(spoken('&lt;scene&gt; is never said'), 'is never said');
    assert.equal(spoken(''), '');
});

test('a message is read the way Doom Scroll draws it: each line knows its row and whose it is', () => {
    const lines = linesOf(REPLY, cast);
    assert.deepEqual(lines.map(l => [l.row, l.kind, l.who, l.name, l.text]), [
        [0, 'narration', '', '', 'The rain has not stopped.'],
        [1, 'speech', mara.id, 'Mara Voss', '"One number in it."'],
        [3, 'speech', '', 'Guard', '"Move along."'],
        [4, 'narration', '', '', 'She waits.'],
    ], 'the items note is a row of the message but is never said');
    assert.equal(partsOf(REPLY, cast).length, 5, 'rows are counted as the page has them');
    assert.deepEqual(linesOf(OWN, cast).map(l => [l.row, l.kind, l.who, l.text]), [[0, 'own', jack.id, 'I take the phone.'], [1, 'own', jack.id, '"Who answers?"']]);
    assert.deepEqual(linesOf({ name: 'Note', is_user: false, is_system: true, mes: 'An aside.' }, cast), [], 'a note that was never sent is not read');
    assert.deepEqual(linesOf({ ...REPLY, mes: '<scene>\ntime: dusk\n</scene>' }, cast), []);
});

test('each line gets its speaker\'s voice when it can be played here, and the Narrator\'s otherwise', () => {
    const find = (id) => library.characters.find(c => c.id === id) || null;
    const table = { find, narrator: { ...KORE, note: 'calm' }, ready: { elevenlabs: true, google: true }, models: { elevenlabs: 'eleven_v3', google: 'gemini-x-tts' }, via: 'google' };
    const [rain, maraLine, guard] = linesOf(REPLY, cast);
    assert.deepEqual(voiceFor(maraLine, table), { service: 'elevenlabs', id: ELEVEN.id, model: 'eleven_v3', note: '', label: 'Sarah', of: 'self' });
    assert.deepEqual(voiceFor(rain, table), { service: 'google', id: 'Kore', model: 'gemini-x-tts', note: 'calm', label: 'Kore (Firm)', of: 'narrator' });
    assert.equal(voiceFor(guard, table).of, 'narrator', 'someone the Workshop doesn\'t know is read by the Narrator');
    assert.equal(voiceFor({ kind: 'speech', who: eli.id }, table).of, 'narrator', 'and so is a character with no voice');
    assert.equal(voiceFor({ kind: 'speech', who: nyx.id }, table).of, 'narrator', 'and one whose voice can\'t be played here yet');
    assert.equal(voiceFor(maraLine, { ...table, ready: { google: true } }).of, 'narrator', 'ElevenLabs not connected: her lines fall to the Narrator');
    assert.equal(voiceFor(maraLine, { ...table, ready: {} }), null, 'nothing connected: nothing to read it in');
    assert.equal(voiceFor(rain, { ...table, narrator: null }), null, 'no Narrator: narration is left out');

    // the campaign's version of a character speaks with that version's voice
    const there = libraryIn(library, 'c_other00001');
    const findThere = (id) => there.characters.find(c => c.id === id) || null;
    assert.equal(voiceFor(maraLine, { ...table, find: findThere }).id, 'OtherVoice0000000001');
});

test('a stock voice is read by Google or OpenRouter, whichever is chosen and ready; a made voice by Google alone', () => {
    assert.equal(routeOf(KORE, { google: true, openrouter: true }, 'google'), 'google');
    assert.equal(routeOf(KORE, { google: true, openrouter: true }, 'openrouter'), 'openrouter');
    assert.equal(routeOf(KORE, { openrouter: true }, 'google'), 'openrouter', 'the other one stands in');
    assert.equal(routeOf(KORE, {}, 'google'), '');
    assert.equal(routeOf(ELEVEN, { google: true, openrouter: true }), '');
    assert.equal(routeOf(DESIGNED, { google: true, openrouter: true }), '', 'a key alone is not enough for a made voice');
    assert.equal(routeOf(DESIGNED, { custom: true }), 'custom');
    assert.equal(asked({ ...ELEVEN, note: 'whispering' }, { ready: { elevenlabs: true }, models: {} }).note, '', 'ElevenLabs takes no note');
});

test('neighbouring lines in one voice go out together, a long one is cut between sentences, and a line with no voice is counted', () => {
    const narrator = { service: 'google', id: 'Kore', model: 'm', note: '', of: 'narrator' };
    const hers = { service: 'elevenlabs', id: 'v1', model: 'm', note: '', of: 'self' };
    const lines = [
        { row: 0, kind: 'narration', who: '', name: '', text: 'One.' },
        { row: 1, kind: 'narration', who: '', name: '', text: 'Two.' },
        { row: 2, kind: 'speech', who: 'a', name: 'Mara', text: 'Three.' },
        { row: 3, kind: 'speech', who: 'b', name: 'Eli', text: 'Unheard.' },
        { row: 4, kind: 'narration', who: '', name: '', text: 'Four.' },
    ];
    const pick = (line) => (line.who === 'a' ? hers : line.who === 'b' ? null : narrator);
    const { segments, silent, cut } = segmentsOf(lines, pick);
    assert.deepEqual(segments.map(s => [s.rows, s.text, s.voice.id, s.name]), [[[0, 1], 'One. Two.', 'Kore', ''], [[2], 'Three.', 'v1', 'Mara'], [[4], 'Four.', 'Kore', '']]);
    assert.deepEqual([silent, cut], [1, 0]);

    const long = Array.from({ length: 30 }, (_, i) => `Sentence number ${i} goes on a little.`).join(' ');
    const pieces = cutText(long);
    assert.ok(pieces.length > 1 && pieces.every(p => p.length <= MOST_AT_ONCE && /\.$/.test(p)), 'every piece ends where a sentence does');
    assert.equal(pieces.join(' '), long, 'and nothing is lost');
    assert.ok(cutText('word '.repeat(400)).every(p => p.length <= MOST_AT_ONCE), 'one endless sentence is cut between words');
    assert.equal(segmentsOf([{ row: 0, kind: 'narration', who: '', name: '', text: long }], () => narrator).segments.every(s => s.rows[0] === 0), true);
    assert.deepEqual(segmentsOf(Array.from({ length: 5 }, (_, row) => ({ row, kind: 'speech', who: `c${row}`, name: `N${row}`, text: 'Hi.' })), (l) => ({ ...hers, id: l.who }), { mostLines: 3 }).cut, 2);
    assert.notEqual(soundKey(narrator, 'a'), soundKey({ ...narrator, note: 'sad' }, 'a'));
});

// ─── The services ──────────────────────────────────────────────────────────

/** A stand-in for SillyTavern's server: answers by route, and keeps what it was asked. */
function fakeServer(answers = {}) {
    const calls = [];
    const fetchFn = async (url, init) => {
        const body = init && init.body ? JSON.parse(init.body) : null;
        calls.push({ url, body, headers: init.headers });
        const a = answers[url];
        if (a instanceof Error) throw a;
        const r = typeof a === 'function' ? a(body) : a;
        if (!r) return new Response('', { status: 404 });
        if (r instanceof Response) return r;
        return new Response(JSON.stringify(r), { status: 200 });
    };
    return { calls, fetchFn, services: makeVoiceServices({ fetchFn, headers: () => ({ 'Content-Type': 'application/json', 'X-CSRF-Token': 't' }) }) };
}
const SOUND = () => new Response(new Uint8Array([1, 2, 3]), { status: 200, headers: { 'Content-Type': 'audio/mpeg' } });

test('ElevenLabs\' list of voices becomes what the picker shows', () => {
    const list = elevenVoices({ voices: [
        { voice_id: 'bbb', name: 'Zed', category: 'premade', labels: { gender: 'male', age: 'old', accent: 'british' }, preview_url: 'https://storage.example/zed.mp3' },
        { voice_id: 'aaa', name: 'Ada', category: 'cloned', labels: {}, preview_url: 'javascript:alert(1)' },
        { voice_id: 'aaa', name: 'Ada again' },
        { voice_id: 'bad id!', name: 'Nope' },
        null,
    ] });
    assert.deepEqual(list, [{ id: 'aaa', name: 'Ada', about: 'cloned', sample: '' }, { id: 'bbb', name: 'Zed', about: 'male, old, british', sample: 'https://storage.example/zed.mp3' }]);
    assert.deepEqual(elevenVoices(null), []);
    assert.equal(directed('Hello.', 'in a low rasp.'), 'Say this in a low rasp: Hello.');
    assert.equal(directed('Hello.', ''), 'Hello.');
    assert.equal(modelId('eleven_v3'), 'eleven_v3');
    assert.equal(modelId('../etc'), '');
});

test('a key is handed to SillyTavern\'s own slot and nothing of it is kept; the page is only told which slots are filled', async () => {
    const s = fakeServer({
        '/api/secrets/write': { id: 'new' },
        '/api/secrets/read': { api_key_elevenlabs: [{ id: '1', value: '***', active: true }], api_key_makersuite: null, api_key_openrouter: [] },
    });
    assert.equal(await s.services.saveKey('elevenlabs', '  sk_secret_123  '), true);
    assert.deepEqual(s.calls[0], { url: '/api/secrets/write', body: { key: 'api_key_elevenlabs', value: 'sk_secret_123', label: 'Dooms World Engine' }, headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': 't' } });
    assert.equal(await s.services.saveKey('nobody', 'x'), false, 'only a service that has a slot');
    assert.equal(await s.services.saveKey('elevenlabs', '   '), false);
    assert.equal(s.calls.length, 1);
    assert.deepEqual(await s.services.keys(), { elevenlabs: true, google: false, openrouter: false });
    assert.deepEqual(SECRET_SLOTS, { elevenlabs: 'api_key_elevenlabs', google: 'api_key_makersuite', openrouter: 'api_key_openrouter' }, 'the slots SillyTavern itself uses');
});

test('a line is asked of SillyTavern\'s own routes, in the shape each takes', async () => {
    const s = fakeServer({ '/api/speech/elevenlabs/synthesize': SOUND, '/api/google/generate-native-tts': SOUND, '/api/speech/elevenlabs/voices': { voices: [{ voice_id: 'v1', name: 'One' }] } });
    const a = await s.services.speak({ service: 'elevenlabs', id: 'v1', model: 'eleven_v3', note: '' }, 'Hello there.');
    assert.equal(a.size, 3);
    assert.deepEqual(s.calls[0], { url: '/api/speech/elevenlabs/synthesize', body: { voiceId: 'v1', request: { text: 'Hello there.', model_id: 'eleven_v3' } }, headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': 't' } });
    await s.services.speak({ service: 'google', id: 'Kore', model: '', note: 'calm' }, 'Hello there.');
    assert.deepEqual(s.calls[1].body, { text: 'Say this calm: Hello there.', voice: 'Kore', model: DEFAULT_MODELS.google, api: 'makersuite' });
    assert.deepEqual(await s.services.voices(), [{ id: 'v1', name: 'One', about: '', sample: '' }]);
    await assert.rejects(s.services.speak({ service: 'smoke', id: 'x' }, 'Hi'), (e) => e instanceof VoiceProblem && e.why === 'refused');
    assert.ok(s.calls.every(c => !JSON.stringify(c).includes('sk_')), 'no request carries a key: SillyTavern\'s server adds it');
});

test('what goes wrong is told apart: no key, refused, no answer, no sound', async () => {
    const why = async (answers, voice) => { try { await fakeServer(answers).services.speak(voice, 'Hi'); return 'fine'; } catch (e) { return `${e.why}|${e.service}`; } };
    const eleven = { service: 'elevenlabs', id: 'v1', model: 'm' };
    const google = { service: 'google', id: 'Kore', model: 'm' };
    assert.equal(await why({ '/api/speech/elevenlabs/synthesize': () => new Response('', { status: 400 }) }, eleven), 'no-key|elevenlabs', 'SillyTavern\'s answer when its slot is empty');
    assert.equal(await why({ '/api/speech/elevenlabs/synthesize': () => new Response('', { status: 500 }) }, eleven), 'refused|elevenlabs');
    assert.equal(await why({ '/api/speech/elevenlabs/synthesize': new TypeError('Failed to fetch') }, eleven), 'network|elevenlabs');
    assert.equal(await why({ '/api/speech/elevenlabs/synthesize': () => new Response(new Uint8Array(0), { status: 200 }) }, eleven), 'empty|elevenlabs');
    assert.equal(await why({ '/api/google/generate-native-tts': () => new Response(JSON.stringify({ error: 'API key not valid. Please pass a valid API key.' }), { status: 400 }) }, google), 'no-key|google');
    assert.equal(await why({ '/api/google/generate-native-tts': () => new Response(JSON.stringify({ error: 'Model not found' }), { status: 404 }) }, google), 'refused|google');
    await assert.rejects(fakeServer({ '/api/speech/elevenlabs/voices': () => new Response('', { status: 400 }) }).services.voices(), (e) => e.why === 'no-key');
    const aborted = Object.assign(new Error('gone'), { name: 'AbortError' });
    await assert.rejects(fakeServer({ '/api/speech/elevenlabs/synthesize': aborted }).services.speak(eleven, 'Hi'), (e) => e.name === 'AbortError', 'a reading that was stopped is not a problem');
    for (const p of [{ why: 'no-key', service: 'elevenlabs' }, { why: 'no-key', service: 'google' }, { why: 'refused', service: 'elevenlabs' }, { why: 'refused', service: 'google', said: 'Model not found' }, { why: 'network' }, { why: 'empty', service: 'google' }, { why: 'blocked' }, { why: 'cap' }]) {
        const text = problemText(p);
        assert.ok(text.length > 30 && /[.]$/.test(text), `says what to do: ${p.why}`);
    }
});

// ─── The player ────────────────────────────────────────────────────────────

/** A stand-in for the sound: each play ends when the test says so. */
function fakeSound() {
    const playing = [];
    const log = [];
    let n = 0;
    return {
        log,
        playing,
        load: (blob) => { const address = `blob:${++n}:${blob.text}`; log.push(`load ${blob.text}`); return address; },
        unload: (address) => log.push(`unload ${address}`),
        play(address, rate) { log.push(`play ${address.replace(/^blob:\d+:/, '')}@${rate}`); return new Promise((resolve, reject) => playing.push({ address, resolve, reject })); },
        stop() { for (const p of playing.splice(0)) p.resolve('stopped'); log.push('stop'); },
        rate: (r) => log.push(`rate ${r}`),
        prime: () => log.push('prime'),
        now: () => {},
        /** The sound playing now has reached its end. */
        end() { const p = playing.shift(); if (p) p.resolve('ended'); },
        refuse() { const p = playing.shift(); if (p) p.reject(Object.assign(new Error('no'), { name: 'NotAllowedError' })); },
    };
}
const quiet = { warn() {}, error() {}, log() {} };
const voice = (id = 'v1') => ({ service: 'elevenlabs', id, model: 'm', note: '' });
const seg = (text, id = 'v1', rows = [0]) => ({ rows, text, voice: voice(id), name: id });

test('the player says the pieces in order, fetching the next while one plays, and keeps what it fetched', async () => {
    const sound = fakeSound();
    const askedFor = [];
    const states = [];
    const player = makeVoicePlayer({ speak: async (v, text) => { askedFor.push(text); return { text }; }, sound, onChange: (s) => states.push(`${s.key}:${s.at}:${s.fetching ? 'f' : 'p'}`), log: quiet });
    player.read({ key: 'msg:3', segments: [seg('one', 'v1', [0]), seg('two', 'v1', [1]), seg('three', 'v1', [2])] });
    await settle();
    assert.deepEqual(askedFor, ['one', 'two'], 'the second is asked for while the first plays, and no further');
    assert.deepEqual([player.state().key, player.state().at, player.state().rows, player.has('msg:3')], ['msg:3', 0, [0], true]);
    sound.end();
    await settle();
    assert.deepEqual(askedFor, ['one', 'two', 'three']);
    assert.deepEqual(player.state().rows, [1]);
    sound.end(); await settle();
    sound.end(); await settle();
    assert.deepEqual([player.state().key, player.has('msg:3')], ['', false]);
    assert.deepEqual(sound.log.filter(l => l.startsWith('play')), ['play one@1', 'play two@1', 'play three@1']);
    assert.equal(states[states.length - 1], ':-1:p');

    // heard again: nothing is asked for a second time
    player.read({ key: 'msg:3', segments: [seg('one'), seg('two')] });
    await settle();
    sound.end(); await settle(); sound.end(); await settle();
    assert.deepEqual(askedFor, ['one', 'two', 'three']);
});

test('reading by hand takes over; what is read by itself waits its turn; stop ends everything', async () => {
    const sound = fakeSound();
    const player = makeVoicePlayer({ speak: async (v, text) => ({ text }), sound, log: quiet });
    player.read({ key: 'msg:1', segments: [seg('a'), seg('b')] });
    await settle();
    player.later({ key: 'msg:2', auto: true, segments: [seg('c')] });
    assert.deepEqual([player.has('msg:1'), player.has('msg:2'), player.state().queued], [true, true, 1]);
    sound.end(); await settle(); sound.end(); await settle();
    assert.deepEqual([player.state().key, player.state().auto], ['msg:2', true], 'the waiting one follows');
    player.read({ key: 'msg:9', segments: [seg('z')] });
    await settle();
    assert.deepEqual([player.state().key, player.has('msg:2')], ['msg:9', false]);
    assert.equal(player.stop(), true);
    assert.deepEqual([player.state().key, player.state().queued], ['', 0]);
    assert.equal(player.stop(), false, 'nothing was being read');
    await settle();
    assert.equal(sound.playing.length, 0);
});

test('a piece that fails is left out; two in a row, or a missing key, ends the reading; nothing is asked twice', async () => {
    const sound = fakeSound();
    const askedFor = [];
    let fail = (text) => text === 'bad';
    const player = makeVoicePlayer({ speak: async (v, text) => { askedFor.push(text); if (fail(text)) throw new VoiceProblem('refused', 'elevenlabs'); return { text }; }, sound, log: quiet });
    player.read({ key: 'k', segments: [seg('bad'), seg('good'), seg('fine')] });
    await settle();
    assert.equal(sound.log.filter(l => l.startsWith('play')).join(), 'play good@1', 'the reading goes on past the piece that failed');
    assert.equal(player.state().problem.why, 'refused');
    sound.end(); await settle(); sound.end(); await settle();
    assert.equal(player.state().problem, null, 'a piece that played clears it');

    fail = () => true;
    askedFor.length = 0;
    player.read({ key: 'k2', segments: [seg('x1'), seg('x2'), seg('x3'), seg('x4')] });
    await settle(10);
    assert.deepEqual(askedFor, ['x1', 'x2'], 'two failures in a row and it gives up');
    assert.equal(player.state().key, '');

    askedFor.length = 0;
    const keyless = makeVoicePlayer({ speak: async (v, text) => { askedFor.push(text); throw new VoiceProblem('no-key', 'elevenlabs'); }, sound, log: quiet });
    keyless.read({ key: 'k3', segments: [seg('y1'), seg('y2')] });
    await settle(10);
    assert.deepEqual([askedFor, keyless.state().problem.why, keyless.state().key], [['y1'], 'no-key', '']);

    const blocked = makeVoicePlayer({ speak: async (v, text) => ({ text }), sound, log: quiet });
    blocked.read({ key: 'k4', segments: [seg('q1'), seg('q2')] });
    await settle();
    sound.refuse();
    await settle();
    assert.deepEqual([blocked.state().problem.why, blocked.state().key], ['blocked', ''], 'the browser would not play by itself');
});

test('only what is read by itself counts against the cap, and the cap stops it', async () => {
    const sound = fakeSound();
    const askedFor = [];
    const player = makeVoicePlayer({ speak: async (v, text) => { askedFor.push(text); return { text }; }, sound, cap: () => 2, log: quiet });
    player.read({ key: 'hand', segments: [seg('h1'), seg('h2'), seg('h3')] });
    await settle(); sound.end(); await settle(); sound.end(); await settle(); sound.end(); await settle();
    assert.equal(player.state().asked, 0, 'reading by hand is never counted');
    player.later({ key: 'auto', auto: true, segments: [seg('a1'), seg('a2'), seg('a3')] });
    await settle(); sound.end(); await settle(); sound.end(); await settle(10);
    assert.deepEqual([askedFor.includes('a3'), player.state().capped, player.state().problem.why, player.state().key], [false, true, 'cap', '']);
    player.carryOn();
    assert.deepEqual([player.state().asked, player.state().capped, player.state().problem], [0, false, null]);
    player.read({ key: 'sample', segments: [{ url: 'https://storage.example/s.mp3', rows: [], name: '' }] });
    await settle();
    assert.equal(sound.log[sound.log.length - 1], 'play https://storage.example/s.mp3@1', 'a voice\'s own sample is played as it is: nothing is asked for');
    player.speed(1.25);
    assert.equal(sound.log[sound.log.length - 1], 'rate 1.25');
});

// ─── Reading in play ───────────────────────────────────────────────────────

test('the choices about reading aloud are kept whole, and start switched off', () => {
    assert.deepEqual(normalizeVoicePrefs(undefined), { on: false, auto: true, stream: false, own: false, speed: 1, cap: 300, narrator: null, via: 'google', desKeyGiven: false, made: [], models: { ...DEFAULT_MODELS } });
    const p = normalizeVoicePrefs({ on: true, auto: false, stream: true, own: true, speed: 1.25, cap: 0, narrator: { source: 'stock', id: 'puck', note: 'warm' }, via: 'openrouter', desKeyGiven: true, made: [DESIGNED, { ...DESIGNED, label: 'Again' }, KORE, ELEVEN, null, { source: 'cloned', id: 'voice_c1', label: 'My own', note: 'not kept here' }], models: { elevenlabs: 'eleven_v4', google: '<bad>' }, key: 'sk_should_not_be_here', googleApiKey: 'AIza_should_not_be_here' });
    assert.deepEqual(p, {
        on: true, auto: false, stream: true, own: true, speed: 1.25, cap: 0, narrator: { source: 'stock', id: 'Puck', label: '', provider: '', note: 'warm' }, via: 'openrouter', desKeyGiven: true,
        made: [{ source: 'designed', id: 'voice_abc123', label: 'Smoky alto', provider: 'google' }, { source: 'cloned', id: 'voice_c1', label: 'My own', provider: '' }],
        models: { elevenlabs: 'eleven_v4', google: DEFAULT_MODELS.google },
    });
    assert.equal('key' in p || 'googleApiKey' in p, false, 'nothing but the choices is kept');
    assert.equal(JSON.stringify(p).includes('should_not_be_here'), false);
    assert.equal(madeVoices(Array.from({ length: MOST_MADE + 20 }, (_, i) => ({ source: 'designed', id: `voice_${i}` }))).length, MOST_MADE);
    assert.deepEqual(madeVoices('nope'), []);
    assert.equal(normalizeVoicePrefs({ speed: 7, cap: 12 }).speed, 1);
    assert.equal(normalizeVoicePrefs({ speed: 7, cap: 12 }).cap, 300);
});

test('a reply that was carried on is read from where the reading had got to', () => {
    const L = (...texts) => texts.map((text, row) => ({ row, text }));
    assert.deepEqual(unheard(L('a', 'b', 'c'), ['a', 'b']).map(l => l.text), ['c']);
    assert.deepEqual(unheard(L('a', 'b and more'), ['a', 'b']).map(l => l.text), ['and more'], 'the rest of a line that grew');
    assert.deepEqual(unheard(L('a', 'b'), ['a', 'b']), []);
    assert.deepEqual(unheard(L('a', 'x', 'y'), ['a', 'b']).map(l => l.text), ['x', 'y'], 'a line that was rewritten is read again');
    assert.deepEqual(unheard(L('a'), []).map(l => l.text), ['a']);
    assert.deepEqual(unheard(L('a', 'b.'), ['a', 'b']).map(l => l.text), [], 'only a mark was added: nothing to say');
    assert.equal(messageKey(4), 'msg:4');
});

/** Everything `makeVoices` is handed, as stand-ins, and a chapter on the screen. */
function world({ prefs = {}, keys = { elevenlabs: true, google: true, openrouter: false }, list = [{ id: ELEVEN.id, name: 'Sarah', about: 'female', sample: 'https://storage.example/sarah.mp3' }], messages = [], stopped = false, plugin = 'missing', desKey = '' } = {}) {
    let kept = { on: true, narrator: { ...KORE, note: 'calm' }, ...prefs };
    const sound = fakeSound();
    const spokenLines = [];
    const asks = [];    // every voice a line was asked in, as the service was handed it
    const said = [];
    const waits = [];
    const saved = [];
    const flags = { stopped, keys, list, voicesFail: null, saveFail: null, stReads: false, plugin, desKey };
    const services = {
        keys: async () => ({ ...flags.keys }),
        serverPart: async () => flags.plugin,
        voices: async () => { if (flags.voicesFail) throw flags.voicesFail; return flags.list; },
        saveKey: async (service, key, label) => { if (flags.saveFail) throw flags.saveFail; saved.push(label ? [service, key, label] : [service, key]); flags.keys = { ...flags.keys, [service]: true }; return true; },
        speak: async (v, text) => { spokenLines.push(`${v.service}/${v.id}: ${text}`); asks.push(v); return { text }; },
    };
    const voices = makeVoices({
        prefs: { get: () => kept, set: (v) => { kept = v; } },
        services, sound,
        present: () => [mara, eli, nyx],
        stoppedByPlayer: () => flags.stopped,
        say: (text) => said.push(text),
        stReads: () => flags.stReads,
        desKey: () => flags.desKey,
        wait: (fn, ms) => { waits.push({ fn, ms }); return waits.length; },
        unwait: (t) => { waits[t - 1] = null; },
        log: quiet,
    });
    const chat = { messages: () => messages };
    const record = { chapter: { id: 'ch_1', title: 'Rain' }, library, players: [jack], present: [mara, eli, nyx] };
    /** The wait before a finished reply is read has passed. */
    const due = async () => { const w = waits.find(Boolean); if (w) { waits[waits.indexOf(w)] = null; w.fn(); } await settle(8); };
    /** The next look at a reply that is being written is due. */
    const look = async () => { const t = waits.find(x => x && x.ms === STREAM_EVERY); if (t) { waits[waits.indexOf(t)] = null; t.fn(); } await settle(8); };
    return { voices, sound, spokenLines, asks, said, waits, saved, flags, chat, record, messages, due, look, prefs: () => kept };
}

test('a new reply is read once it is finished: each character in their voice, the Narrator for the rest', async () => {
    const w = world({ messages: [OWN] });
    w.voices.enter({ chat: w.chat, record: w.record });
    w.voices.heard('GENERATION_STARTED', 'normal', {}, false);
    w.messages.push(REPLY);
    w.voices.heard('GENERATION_ENDED');
    assert.equal(w.waits.filter(Boolean).length, 1);
    assert.equal(w.waits[0].ms, SETTLE_MS);
    assert.deepEqual(w.spokenLines, [], 'nothing is asked until the reply has settled');
    await w.due();
    assert.deepEqual(w.spokenLines, ['google/Kore: The rain has not stopped.', `elevenlabs/${ELEVEN.id}: "One number in it."`]);
    assert.deepEqual([w.voices.state().key, w.voices.state().auto, w.voices.reads(1), w.voices.reads(0)], ['msg:1', true, true, false]);
    w.sound.end(); await settle();
    assert.deepEqual(w.voices.state().rows, [1]);
    assert.equal(w.voices.state().name, 'Mara Voss');
    w.sound.end(); await settle();
    assert.equal(w.spokenLines[2], 'google/Kore: "Move along." She waits.', 'the guard has no voice: the Narrator reads the line, and the narration after it with it');
    assert.deepEqual(w.voices.state().rows, [3, 4]);
});

test('nothing is read that was not written while the chapter was up, or that the player stopped', async () => {
    const reply = { ...REPLY };
    const w = world({ messages: [OWN, reply] });
    w.voices.enter({ chat: w.chat, record: w.record });
    w.voices.heard('GENERATION_ENDED');    // an ending with no start heard: a chat that was opened mid-reply
    w.voices.heard('CHAT_CHANGED');
    w.voices.heard('MESSAGE_EDITED', 1);
    assert.equal(w.waits.filter(Boolean).length, 0);

    w.voices.heard('GENERATION_STARTED', 'quiet', {}, false);
    w.voices.heard('GENERATION_ENDED');
    w.voices.heard('GENERATION_STARTED', 'normal', {}, true);    // a dry run
    w.voices.heard('GENERATION_ENDED');
    assert.equal(w.waits.filter(Boolean).length, 0, 'a background request and a dry run are no reply');

    w.flags.stopped = true;
    w.voices.heard('GENERATION_STARTED', 'normal', {}, false);
    w.voices.heard('GENERATION_ENDED');
    assert.equal(w.waits.filter(Boolean).length, 0, 'stopped by hand: not read');

    // carried on afterwards: only what was added is read
    w.flags.stopped = false;
    w.voices.heard('GENERATION_STARTED', 'continue', {}, false);
    reply.mes = `${reply.mes}\n\nThen the lights go out.`;
    w.voices.heard('GENERATION_ENDED');
    await w.due();
    assert.deepEqual(w.spokenLines, ['google/Kore: Then the lights go out.'], 'what was there when it was stopped counts as read');

    const off = world({ prefs: { auto: false }, messages: [OWN] });
    off.voices.enter({ chat: off.chat, record: off.record });
    off.voices.heard('GENERATION_STARTED', 'normal', {}, false);
    off.messages.push(REPLY);
    off.voices.heard('GENERATION_ENDED');
    assert.equal(off.waits.filter(Boolean).length, 0, 'reading by itself is switched off');
});

test('a reply stopped at a roll and carried on is read once, and a reply continued later only from what is new', async () => {
    const m = { ...REPLY, mes: 'The lock resists.' };
    const w = world({ messages: [OWN, m] });
    w.voices.enter({ chat: w.chat, record: w.record });
    // the dice stop the reply at its call, and carry it on at once
    w.voices.heard('GENERATION_STARTED', 'normal', {}, false);
    w.voices.heard('GENERATION_ENDED');
    assert.equal(w.waits.filter(Boolean).length, 1);
    w.voices.heard('GENERATION_STARTED', 'continue', {}, false);
    assert.equal(w.waits.filter(Boolean).length, 0, 'the reading that was about to start is put off');
    m.mes = 'The lock resists. Then it gives.';
    w.voices.heard('GENERATION_ENDED');
    await w.due();
    assert.deepEqual(w.spokenLines, ['google/Kore: The lock resists. Then it gives.'], 'all of it, once');
    w.sound.end(); await settle();

    // much later the player presses Continue: only what it adds is read
    w.voices.heard('GENERATION_STARTED', 'continue', {}, false);
    m.mes = 'The lock resists. Then it gives.\n\nBeyond it, a stair.';
    w.voices.heard('GENERATION_ENDED');
    await w.due();
    assert.deepEqual(w.spokenLines.slice(1), ['google/Kore: Beyond it, a stair.']);
});

test('sending a message, a swipe and leaving all end the reading; the player\'s own message is read only when asked', async () => {
    const w = world({ messages: [OWN, REPLY] });
    w.voices.enter({ chat: w.chat, record: w.record });
    await w.voices.toggle(1);
    await settle();
    assert.equal(w.voices.reads(1), true);
    w.voices.outgoing();
    assert.equal(w.voices.reads(1), false, 'the story has moved on');
    assert.ok(w.sound.log.includes('prime'), 'the tap that sends lets a later reply be read');

    await w.voices.toggle(1); await settle();
    w.voices.heard('GENERATION_STARTED', 'swipe', {}, false);
    assert.equal(w.voices.reads(1), false, 'the reply being read is on its way out');

    await w.voices.toggle(1); await settle();
    w.voices.heard('MESSAGE_DELETED', 1);
    assert.equal(w.voices.reads(1), false);

    await w.voices.toggle(1); await settle();
    w.voices.leave();
    assert.equal(w.voices.state().key, '');

    const own = world({ prefs: { own: true }, messages: [OWN] });
    own.voices.enter({ chat: own.chat, record: own.record });
    own.voices.heard('MESSAGE_SENT', 0);
    await settle(8);
    assert.deepEqual(own.spokenLines, ['google/Kore: I take the phone. "Who answers?"'], 'in the played character\'s own voice');
    const notOwn = world({ messages: [OWN] });
    notOwn.voices.enter({ chat: notOwn.chat, record: notOwn.record });
    notOwn.voices.heard('MESSAGE_SENT', 0);
    await settle(8);
    assert.deepEqual(notOwn.spokenLines, []);
});

test('the speaker on a message reads it and stops it, and says why when it can\'t', async () => {
    const w = world({ messages: [OWN, REPLY] });
    w.voices.enter({ chat: w.chat, record: w.record });
    await w.voices.toggle(1); await settle();
    assert.deepEqual([w.voices.state().key, w.voices.state().auto], ['msg:1', false]);
    await w.voices.toggle(1);
    assert.equal(w.voices.state().key, '', 'pressed again: it stops');

    const none = world({ keys: { elevenlabs: false, google: false, openrouter: false }, messages: [OWN, REPLY] });
    none.voices.enter({ chat: none.chat, record: none.record });
    await none.voices.toggle(1); await settle();
    assert.match(none.said[0], /No voice service is connected yet/);

    const mute = world({ prefs: { narrator: null }, keys: { elevenlabs: false, google: true, openrouter: false }, messages: [OWN, REPLY] });
    mute.voices.enter({ chat: mute.chat, record: mute.record });
    await mute.voices.toggle(1); await settle();
    assert.match(mute.said[0], /the Narrator has none yet/, 'Mara\'s ElevenLabs voice can\'t be played and there is no Narrator to stand in');

    const part = world({ prefs: { narrator: null }, messages: [OWN, REPLY] });
    part.voices.enter({ chat: part.chat, record: part.record });
    await part.voices.toggle(1); await settle();
    assert.deepEqual(part.spokenLines, [`elevenlabs/${ELEVEN.id}: "One number in it."`], 'only her line has a voice');
    assert.match(part.said[0], /Some lines were left out/);

    // a finished chapter can be read by hand, and never by itself
    const fin = world({ messages: [OWN, REPLY] });
    fin.voices.enter({ chat: fin.chat, record: fin.record, reading: true });
    fin.voices.heard('GENERATION_STARTED', 'normal', {}, false);
    fin.voices.heard('GENERATION_ENDED');
    assert.equal(fin.waits.filter(Boolean).length, 0);
    await fin.voices.toggle(1); await settle();
    assert.equal(fin.voices.reads(1), true);
});

test('a voice is tried out: an ElevenLabs voice by its own sample, a Google voice by a short line', async () => {
    const w = world();
    await w.voices.check();
    await w.voices.hear(ELEVEN); await settle();
    assert.deepEqual(w.spokenLines, [], 'nothing is asked of ElevenLabs');
    assert.equal(w.sound.log[w.sound.log.length - 1], 'play https://storage.example/sarah.mp3@1');
    await w.voices.hear(ELEVEN);
    assert.equal(w.voices.state().key, '', 'pressed again: it stops');
    await w.voices.hear({ ...KORE, note: 'bright' }); await settle();
    assert.match(w.spokenLines[0], /^google\/Kore: The road is long/);
    await w.voices.hear(DESIGNED); await settle();
    assert.match(w.said[w.said.length - 1], /made with Google through DES/);
    await w.voices.hear(null);
    assert.match(w.said[w.said.length - 1], /Pick one first/);
});

test('Settings: a key goes to SillyTavern and is never kept in the settings; choices are saved as they are made', async (t) => {
    formsAreFields(t);
    const w = world({ prefs: { on: false, narrator: null }, keys: { elevenlabs: false, google: false, openrouter: false } });
    let draws = 0;
    const draw = () => { draws++; };
    assert.equal(w.voices.click('voice-toggle', null, draw), true);
    await settle();
    assert.equal(w.prefs().on, true);
    assert.ok(draws >= 1, 'drawn again once SillyTavern was asked which keys it holds');
    assert.deepEqual([w.voices.view().checked, w.voices.view().ready], [true, { elevenlabs: false, google: false, openrouter: false, custom: false }]);

    const form = fakeForm({ key: '  sk_live_secret_1234  ' }, { service: 'elevenlabs' });
    assert.equal(w.voices.submit('voice-key', form, draw), true);
    await settle(10);
    assert.deepEqual(w.saved, [['elevenlabs', 'sk_live_secret_1234']]);
    assert.equal(JSON.stringify(w.prefs()).includes('sk_live'), false, 'the settings never hold the key');
    assert.equal(JSON.stringify(w.voices.view()).includes('sk_live'), false, 'and nothing drawn does');
    assert.deepEqual(w.voices.view().keyNote, { service: 'elevenlabs', good: true, text: 'Saved. SillyTavern keeps the key from here on.' });
    assert.deepEqual(w.voices.refs(), [{ source: 'elevenlabs', id: ELEVEN.id, label: 'Sarah', provider: 'elevenlabs' }], 'the account\'s voices can now be picked');

    assert.equal(w.voices.submit('voice-key', fakeForm({ key: '   ' }, { service: 'elevenlabs' }), draw), true);
    assert.equal(w.voices.view().keyNote.good, false);
    w.flags.saveFail = new VoiceProblem('refused', 'elevenlabs');
    w.voices.submit('voice-key', fakeForm({ key: 'sk_x' }, { service: 'elevenlabs' }), draw);
    await settle(10);
    assert.match(w.voices.view().keyNote.text, /didn't take the key/);
    assert.equal(w.voices.submit('something-else', form, draw), false);

    assert.equal(w.voices.change(fakeInput('voice-narrator', `elevenlabs:${ELEVEN.id}`)), true);
    assert.deepEqual(w.prefs().narrator, { source: 'elevenlabs', id: ELEVEN.id, label: 'Sarah', provider: 'elevenlabs', note: '' });
    w.voices.change(fakeInput('voice-narrator', 'stock:Puck'));
    w.voices.change(fakeInput('voice-narrator-note', 'like a storyteller'));
    assert.deepEqual([w.prefs().narrator.id, w.prefs().narrator.note], ['Puck', 'like a storyteller']);
    w.voices.change(fakeInput('voice-model', 'eleven_v3', { service: 'elevenlabs' }));
    w.voices.change(fakeInput('voice-model', 'not a model!', { service: 'google' }));
    assert.deepEqual(w.prefs().models, { elevenlabs: 'eleven_v3', google: DEFAULT_MODELS.google });
    w.voices.change(fakeInput('voice-cap', '600'));
    assert.equal(w.prefs().cap, 600);
    assert.equal(w.voices.change(fakeInput('limits-share', '5')), false, 'not one of the voices\' boxes');
    w.voices.click('voice-faster'); w.voices.click('voice-faster');
    assert.equal(w.prefs().speed, 1.25);
    w.voices.click('voice-own-toggle'); w.voices.click('voice-auto-toggle');
    assert.deepEqual([w.prefs().own, w.prefs().auto], [true, false]);
    assert.equal(w.voices.click('dice-on'), false);
    w.voices.change(fakeInput('voice-narrator', ''));
    assert.equal(w.prefs().narrator, null);
});

/** FormData is the browser's; here a form is its fields. */
function formsAreFields(t) {
    const RealFormData = globalThis.FormData;
    globalThis.FormData = class { constructor(form) { this.f = form.fields; } get(k) { return k in this.f ? this.f[k] : null; } };
    t.after(() => { globalThis.FormData = RealFormData; });
}
const fakeForm = (fields, dataset = {}) => ({ fields, dataset });
const fakeInput = (action, value, more = {}) => ({ dataset: { action, ...more }, value });

test('the screens only draw again when there is something new to see', async () => {
    const w = world();
    let draws = 0;
    w.voices.entered(() => { draws++; });
    await settle(8);
    assert.equal(draws, 1, 'the first look: the keys and the account\'s voices arrived');
    w.voices.entered(() => { draws++; });
    await settle(8);
    assert.equal(draws, 1, 'nothing changed, so a box being typed in is left alone');
    w.flags.keys = { elevenlabs: false, google: true, openrouter: false };
    w.voices.entered(() => { draws++; });
    await settle(8);
    assert.equal(draws, 2);
    assert.equal(w.voices.view().eleven.voices, null, 'the key is gone, and so is the list');
});

// ─── The screens ───────────────────────────────────────────────────────────

const VIEW = (over = {}) => ({
    ...normalizeVoicePrefs({ on: true, narrator: KORE }), speeds: [0.75, 0.9, 1, 1.1, 1.25, 1.5], caps: [100, 300, 600, 1000, 0],
    checked: true, checking: false, reachable: true, keys: { elevenlabs: true, google: true, openrouter: false }, ready: { elevenlabs: true, google: true, openrouter: false, custom: false }, plugin: 'missing', desKey: false,
    eleven: { voices: [{ id: ELEVEN.id, name: 'Sarah', about: 'female, young', sample: '' }], listing: false, problem: '' }, keyNote: null, asked: 0, capped: false, playing: '', stReads: false, ...over,
});

test('the Settings section says how things stand, and the box a key is typed in is always empty', () => {
    const off = voicesSetting(VIEW({ on: false }));
    assert.match(off, /<h2 class="dwe-h2">Reading aloud<\/h2>/);
    assert.match(off, /Switched off\. Nothing is read aloud/);
    assert.equal(off.includes('voice-key'), false, 'nothing else is drawn while it is off');

    const on = voicesSetting(VIEW());
    assert.match(on, /dwe-setting-good" role="status">On\. Doom Scroll reads the story aloud/);
    assert.match(on, /Connected\. Your account has 1 voice,/);
    assert.match(on, /<form class="dwe-add-form dwe-voice-key" data-action="voice-key" data-service="elevenlabs">\s*<input class="dwe-input" type="password" name="key" autocomplete="off"/);
    assert.equal(/name="key"[^>]*value=/.test(on), false, 'a key is never drawn');
    assert.match(on, /never kept in Dooms World Engine's settings, in a world's file or in an export/);
    assert.match(on, /data-action="voice-model" data-service="elevenlabs"><option value="eleven_flash_v2_5" selected>/);
    assert.match(on, /data-action="voice-narrator">[\s\S]*<optgroup label="ElevenLabs"><option value="elevenlabs:EXAVITQu4vr4xnSDxMaL">Sarah \(female, young\)<\/option>[\s\S]*<option value="stock:Kore" selected>/);
    assert.match(on, /data-action="voice-cap">[\s\S]*<option value="300" selected>300 lines<\/option>[\s\S]*<option value="0">No limit<\/option>/);
    assert.match(on, /data-action="voice-slower">Slower/);

    assert.match(voicesSetting(VIEW({ keys: { elevenlabs: false, google: false }, ready: {}, eleven: { voices: null, listing: false, problem: '' } })), /On, but no voice service is connected yet/);
    assert.match(voicesSetting(VIEW({ narrator: null })), /The Narrator has no voice yet/);
    assert.match(voicesSetting(VIEW({ narrator: DESIGNED })), /the Narrator&#39;s voice can&#39;t be played yet[\s\S]*made with Google through DES\. It is asked through Dooms World Engine&#39;s server part, the same one that keeps replies going when the phone locks, and it is not set up yet\.[\s\S]*Pick another for now\./);
    assert.match(voicesSetting(VIEW({ checked: false })), /Asking SillyTavern which voice services/);
    assert.match(voicesSetting(VIEW({ reachable: false })), /SillyTavern could not be asked/);
    assert.match(voicesSetting(VIEW({ keyNote: { service: 'elevenlabs', good: false, text: 'It <failed>.' } })), /dwe-error" role="status">It &lt;failed&gt;\./);
    assert.equal((voicesSetting(VIEW({ keyNote: { service: 'google', good: true, text: 'Saved here.' } })).match(/Saved here\./g) || []).length, 1, 'a note is shown once, with the service it is about');
    assert.match(voicesSetting(VIEW({ capped: true, asked: 300 })), /data-action="voice-carry-on">Carry on reading/);
    assert.match(voicesSetting(VIEW({ stReads: true })), /every reply would be read twice/);
    assert.equal(voicesSetting(VIEW({ stReads: true, auto: false })).includes('read twice'), false);
    assert.match(voicesSetting(VIEW({ models: { elevenlabs: 'eleven_custom_9', google: DEFAULT_MODELS.google } })), /<option value="eleven_custom_9" selected>eleven_custom_9<\/option>/, 'a model chosen by hand stays in the list');
    assert.equal(playable(ELEVEN, { elevenlabs: true }), true);
    assert.equal(playable(DESIGNED, { google: true }), false);
});

test('Settings draws the section among the others and hands its buttons, boxes and form on', async (t) => {
    formsAreFields(t);
    const w = world({ prefs: { on: true } });
    const settings = makeSettings({ voices: w.voices });
    const html = renderSettings(settings.view(), { tabs: () => '', header: () => '' }, IN_VOICE);
    assert.match(html, /Reading aloud/);
    let draws = 0;
    assert.equal(settings.click('voice-own-toggle', () => { draws++; }), true);
    assert.equal(w.prefs().own, true);
    assert.equal(draws, 1);
    assert.equal(settings.change(fakeInput('voice-cap', '100'), () => { draws++; }), true);
    assert.equal(settings.submit('voice-key', fakeForm({ key: 'sk_abc' }, { service: 'elevenlabs' }), () => { draws++; }), true);
    await settle(10);
    assert.deepEqual(w.saved, [['elevenlabs', 'sk_abc']]);
    assert.equal(settings.submit('other', {}, () => {}), false);
    draws = 0;
    assert.equal(settings.click('voice-hear', () => { draws++; }, { form: null }), true);
    assert.equal(draws, 0, '"Hear it" never draws the screen again: a voice picked but not saved would be lost');
    assert.equal(makeSettings({}).submit('voice-key', {}, () => {}), false);
});

test('a character\'s Voice tab offers the account\'s voices, the ones made in DES and Google\'s, and never loses the one chosen', () => {
    const tab = voiceTab(mara, library, {}, VIEW());
    assert.match(tab, /<form class="dwe-sheet dwe-voice-tab" data-action="voice-save" data-id="char_mara000001"/);
    assert.match(tab, /<optgroup label="ElevenLabs"><option value="elevenlabs:EXAVITQu4vr4xnSDxMaL" selected>Sarah \(female, young\)<\/option><option value="elevenlabs:OtherVoice0000000001">Older Mara \(not in your account now\)<\/option><\/optgroup>/);
    assert.match(tab, /<optgroup label="Made with Google in DES"><option value="designed:voice_abc123">Smoky alto<\/option>/);
    assert.match(tab, /<optgroup label="Google's standard voices"><option value="stock:Zephyr">/);
    assert.match(tab, /data-action="voice-hear"/);
    assert.equal((tab.match(/ selected>/g) || []).length, 1);

    const noList = voiceTab(mara, library, {}, VIEW({ keys: { elevenlabs: false, google: true }, ready: { google: true }, eleven: { voices: null, listing: false, problem: '' } }));
    assert.match(noList, /<option value="elevenlabs:EXAVITQu4vr4xnSDxMaL" selected>Sarah<\/option>/, 'kept by its name while the account can\'t be asked');
    assert.match(noList, /ElevenLabs isn&#39;t connected, so this voice can&#39;t be played yet/);
    assert.match(voiceTab(eli, library, {}, VIEW({ keys: { elevenlabs: false, google: true }, ready: { google: true }, eleven: { voices: null, listing: false, problem: '' } })), /To pick an ElevenLabs voice, save your ElevenLabs key in Settings/);
    assert.match(voiceTab(nyx, library, {}, VIEW()), /made with Google through DES\. It is asked through Dooms World Engine&#39;s server part[\s\S]*The Narrator reads these lines meanwhile\./);
    assert.equal(/dwe-voice-note/.test(voiceTab(nyx, library, {}, VIEW({ plugin: 'ok', ready: { elevenlabs: true, google: true, openrouter: false, custom: true } }))), false, 'with the server part in place a voice made in DES can be played, and nothing is said');
    assert.match(voiceTab(eli, library, { saved: true }, VIEW()), /<option value="" selected>No voice: the Narrator reads their lines<\/option>[\s\S]*class="dwe-saved"/);
    assert.match(voiceTab(jack, library, {}, VIEW({ on: false })), /Reading aloud is switched off\. The voice chosen here is kept/);
    assert.match(voiceTab(jack, library, {}, null), /<option value="stock:Kore" selected>/, 'drawn without the services too');
    assert.equal((voiceOptions(null, [], null, 'None').match(/<option /g) || []).length, 31);
    const custom = JSON.parse(tab.match(/data-custom="([^"]*)"/)[1].replace(/&quot;/g, '"'));
    assert.deepEqual(custom.map(V.voiceKey), ['elevenlabs:EXAVITQu4vr4xnSDxMaL', 'elevenlabs:OtherVoice0000000001', 'designed:voice_abc123']);
});

test('Doom Scroll\'s two buttons: the header\'s says what a press does, a message\'s reads it or stops it', () => {
    assert.equal(voiceHead({ on: false, auto: true }), '');
    assert.match(voiceHead({ on: true, auto: true }), /class="dwe-ch-tool dwe-voice-button dwe-voice-auto" data-action="voice-auto" aria-pressed="true" aria-label="New replies are read aloud\. Press to switch that off"/);
    assert.match(voiceHead({ on: true, auto: false }), /data-action="voice-auto" aria-pressed="false"/);
    assert.match(voiceHead({ on: true, auto: true, busy: true }), /data-action="voice-quiet" aria-label="Stop reading aloud"/);
    assert.equal(voiceHead({ on: true, auto: true, reading: true }), '', 'a finished chapter has no new replies');
    assert.match(voiceHead({ on: true, auto: false, reading: true, busy: true }), /voice-quiet/);
    assert.match(voiceFoot({ i: 4, on: true, kind: 'reply' }), /class="dwe-tool dwe-voice-read" data-action="voice-read" data-i="4" aria-pressed="false" aria-label="Read this message aloud"/);
    assert.match(voiceFoot({ i: 4, on: true, kind: 'own', reads: true }), /dwe-voice-reads" data-action="voice-read" data-i="4" aria-pressed="true" aria-label="Stop reading this message"/);
    assert.equal(voiceFoot({ i: 4, on: false }), '');
    assert.equal(voiceFoot({ i: 4, on: true, kind: 'note' }), '');
});

test('a tool\'s button is drawn among a message\'s own, and alone on a finished chapter\'s message', () => {
    const mine = '<button class="x">S</button>';
    assert.ok(footHtml({ i: 2, kind: 'reply', tools: mine }).startsWith(`${mine}<button type="button" class="dwe-tool dwe-tool-more"`));
    assert.equal(footHtml({ i: 2, kind: 'reply', locked: true, tools: mine }), mine);
    assert.equal(footHtml({ i: 2, kind: 'reply', locked: true }), '');
    assert.ok(messageHtml(REPLY, 2, cast, { tools: mine }).includes(`<div class="dwe-msg-foot">${mine}<button`));
    assert.equal(footHtml({ i: 2, kind: 'reply', confirming: true, tools: mine }).includes(mine), false, 'not beside "Delete this message?"');
});

test('the chapter tool tells the voices what happened and draws nothing while reading aloud is off', async () => {
    const w = world({ prefs: { on: false }, messages: [OWN, REPLY] });
    const said = [];
    const tool = makeVoiceTool({ voices: w.voices, say: (t) => said.push(t) });
    assert.equal(tool.headHtml(w.record, { reading: false }), '');
    assert.equal(tool.footHtml({ i: 1, kind: 'reply' }), '');
    const frame = fakeFrame();
    tool.mount(frame, w.record, { chat: w.chat, reading: false, redraw() {} });
    assert.equal(tool.click('voice-read', { dataset: { i: '1' } }), false, 'off: nothing of the view is the tool\'s');
    assert.deepEqual(frame.classes, []);
    tool.unmount();

    const on = world({ messages: [OWN, REPLY] });
    const tool2 = makeVoiceTool({ voices: on.voices, say: (t) => said.push(t) });
    assert.match(tool2.headHtml(on.record, { reading: false }), /^<span class="dwe-voice-slot"><button type="button" class="dwe-ch-tool dwe-voice-button dwe-voice-auto"/);
    assert.match(tool2.footHtml({ i: 1, kind: 'reply' }), /data-action="voice-read" data-i="1"/);
    let looks = 0;
    const frame2 = fakeFrame();
    tool2.mount(frame2, on.record, { chat: on.chat, reading: false, redraw() { looks++; } });
    assert.deepEqual(frame2.classes, ['dwe-ch-voiced']);
    assert.equal(tool2.click('voice-read', { dataset: { i: '1' } }), true);
    await settle(8);
    assert.equal(on.voices.reads(1), true);
    assert.ok(looks > 0, 'the view is asked to look at its buttons again');
    assert.match(tool2.footHtml({ i: 1, kind: 'reply' }), /aria-label="Stop reading this message"/);
    assert.match(frame2.slot.innerHTML, /voice-quiet/, 'the header button is Stop while something is read');
    assert.equal(tool2.click('voice-quiet', {}), true);
    assert.equal(on.voices.reads(1), false);
    assert.match(frame2.slot.innerHTML, /data-action="voice-auto" aria-pressed="true"/);
    assert.equal(tool2.click('voice-auto', {}), true);
    assert.equal(on.prefs().auto, false);
    assert.match(said[said.length - 1], /no longer read aloud/);
    assert.match(frame2.slot.innerHTML, /aria-pressed="false"/);
    assert.equal(tool2.click('quest-panel', {}), false);
    assert.equal(tool2.outgoing('hello'), undefined, 'nothing rides on what is sent');
    tool2.unmount();
    assert.equal(tool2.click('voice-read', { dataset: { i: '1' } }), false);
});

/** As much of the chapter view's frame as the tool touches. */
function fakeFrame() {
    const slot = { innerHTML: '', contains: () => false, querySelector: () => null };
    const classes = [];
    return {
        slot, classes,
        classList: { add: (c) => classes.push(c) },
        ownerDocument: { activeElement: null },
        querySelector: (sel) => (sel === '.dwe-voice-slot' ? slot : null),
    };
}

// ─── The server part: OpenRouter, and the voices made with Google ──────────

/** An answer of the server part's: marked as its own unless told otherwise. */
const PART = (body, { status = 200, type = 'application/json', mark = true } = {}) => new Response(body instanceof Uint8Array ? body : JSON.stringify(body), { status, headers: { 'Content-Type': type, ...(mark ? { 'X-Dwe': '1' } : {}) } });
const SPEAK = `${SERVER_PART}/voice/speak`;

test('the model a service is asked for: a voice made with Google only ever a Gemini 3.8', () => {
    assert.equal(modelFor('elevenlabs', { elevenlabs: 'eleven_v3', google: 'g' }), 'eleven_v3');
    assert.equal(modelFor('google', { google: 'gemini-3.1-flash-tts-preview' }), 'gemini-3.1-flash-tts-preview');
    assert.equal(modelFor('openrouter', { google: 'gemini-3.8-flash-tts' }), 'gemini-3.8-flash-tts', 'OpenRouter reads the same voices with the same model');
    assert.equal(modelFor('custom', { google: 'gemini-3.8-flash-tts' }), 'gemini-3.8-flash-tts');
    assert.equal(modelFor('custom', { google: 'gemini-3.1-flash-tts-preview' }), CUSTOM_MODEL, 'an older model can\'t take a made voice');
    assert.equal(modelFor('custom', {}), CUSTOM_MODEL);
    assert.equal(modelFor('google'), DEFAULT_MODELS.google);
    assert.deepEqual(asked(DESIGNED, { ready: { custom: true }, models: { google: 'gemini-3.1-flash-tts-preview' } }), { service: 'custom', id: 'voice_abc123', model: CUSTOM_MODEL, note: '', label: 'Smoky alto' });
    assert.equal(asked(KORE, { ready: { openrouter: true }, models: { google: 'gemini-3.8-flash-lite-tts' } }).model, 'gemini-3.8-flash-lite-tts');
});

test('a voice made with Google, and OpenRouter, are asked of the server part, with no key in the request', async () => {
    const s = fakeServer({ [SPEAK]: () => PART(new Uint8Array([1, 2, 3, 4]), { type: 'audio/wav' }) });
    const a = await s.services.speak({ service: 'custom', id: 'voice_abc123', model: 'gemini-3.8-flash-tts', note: 'low' }, 'Stay close.');
    assert.equal(a.size, 4);
    assert.deepEqual(s.calls[0], { url: SPEAK, body: { service: 'custom', voice: 'voice_abc123', model: 'gemini-3.8-flash-tts', text: 'Stay close.', note: 'low' }, headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': 't' } });
    await s.services.speak({ service: 'openrouter', id: 'Kore', model: '', note: '' }, 'Hi.');
    assert.deepEqual(s.calls[1].body, { service: 'openrouter', voice: 'Kore', model: DEFAULT_MODELS.google, text: 'Hi.', note: '' });
    assert.equal(SERVER_PART, '/api/plugins/dooms-world-engine');
});

test('only the server part\'s own answers are believed, and each refusal is told apart', async () => {
    const why = async (answer, service = 'custom') => { try { await fakeServer({ [SPEAK]: answer }).services.speak({ service, id: 'voice_x', model: CUSTOM_MODEL }, 'Hi'); return 'fine'; } catch (e) { return `${e.why}|${e.said}`; } };
    assert.equal(await why(() => new Response('<html>Bad gateway</html>', { status: 502 })), 'network|answered 502', 'a tunnel\'s error page is nobody\'s word');
    assert.equal(await why(() => new Response(new Uint8Array([1, 2, 3]), { status: 200, headers: { 'Content-Type': 'audio/wav' } })), 'network|answered 200', 'nor is an answer that looks fine but is not marked');
    assert.equal(await why(() => new Response('Not found', { status: 404 })), 'no-plugin|answered 404', 'the server part is not there');
    assert.equal(await why(() => PART({ error: 'unknown-service' }, { status: 400 })), 'no-plugin|');
    assert.equal(await why(() => PART({ error: 'no-key' }, { status: 400 })), 'no-key|');
    assert.equal(await why(() => PART({ error: 'bad-key', status: 400, said: 'API key not valid.' }, { status: 424 })), 'bad-key|API key not valid.');
    assert.equal(await why(() => PART({ error: 'no-voice', status: 404, said: 'Voice not found.' }, { status: 424 })), 'no-voice|Voice not found.');
    assert.equal(await why(() => PART({ error: 'spent', status: 429, said: 'Quota.' }, { status: 424 })), 'spent|Quota.');
    assert.equal(await why(() => PART({ error: 'unreached', status: 0, said: '' }, { status: 424 })), 'refused|Google could not be reached from the SillyTavern computer');
    assert.equal(await why(() => PART({ error: 'timeout', status: 0, said: '' }, { status: 424 }), 'openrouter'), 'refused|OpenRouter could not be reached from the SillyTavern computer');
    assert.equal(await why(() => PART({ error: 'refused', status: 400, said: 'Something else.' }, { status: 424 })), 'refused|Something else.');
    assert.equal(await why(() => PART({ error: 'busy' }, { status: 429 })), 'refused|busy');
    assert.equal(await why(() => PART(new Uint8Array(0), { type: 'audio/wav' })), 'empty|');
    assert.equal(await why(new TypeError('Failed to fetch')), 'network|Failed to fetch');
    for (const p of [{ why: 'no-key', service: 'openrouter' }, { why: 'no-key', service: 'custom' }, { why: 'bad-key', service: 'custom', said: 'API key not valid.' }, { why: 'no-voice', service: 'custom', said: 'Voice not found.' }, { why: 'no-plugin', service: 'custom' }, { why: 'no-plugin', service: 'openrouter' }, { why: 'spent', service: 'openrouter' }, { why: 'refused', service: 'openrouter', said: 'No.' }]) {
        const text = problemText(p);
        assert.ok(text.length > 40 && /[.]$/.test(text), `says what to do: ${p.why} ${p.service}`);
    }
    assert.match(problemText({ why: 'no-voice', service: 'custom' }), /belongs to the Google project of the key DES used/);
});

test('whether the server part is there with its voice route', async () => {
    const part = (answer) => fakeServer(answer === undefined ? {} : { [`${SERVER_PART}/status`]: answer }).services.serverPart();
    assert.equal(await part(() => PART({ ok: true, protocol: 1, voices: 1, inside: true })), 'ok');
    assert.equal(await part(() => PART({ ok: true, protocol: 1, inside: true })), 'old', 'from before it could ask for voices');
    assert.equal(await part(undefined), 'missing');
    assert.equal(await part(() => new Response('<html>', { status: 502 })), 'unknown');
    assert.equal(await part(() => new Response(JSON.stringify({ voices: 1 }), { status: 200 })), 'unknown', 'not marked as the server part\'s: not believed');
    assert.equal(await part(new TypeError('Failed to fetch')), 'unknown');
    assert.equal(await part(() => new Response('not json', { status: 200, headers: { 'X-Dwe': '1' } })), 'unknown');
});

test('a key can be labelled as SillyTavern\'s key manager will show it', async () => {
    const s = fakeServer({ '/api/secrets/write': { id: 'new' } });
    await s.services.saveKey('google', 'AIza-1', 'From DES, by Dooms World Engine');
    await s.services.saveKey('openrouter', 'sk-or-1');
    assert.deepEqual(s.calls.map(c => c.body), [{ key: 'api_key_makersuite', value: 'AIza-1', label: 'From DES, by Dooms World Engine' }, { key: 'api_key_openrouter', value: 'sk-or-1', label: 'Dooms World Engine' }]);
});

test('while the last piece of one reading plays, the first piece of the next is fetched, and only once', async () => {
    const sound = fakeSound();
    const askedFor = [];
    const player = makeVoicePlayer({ speak: async (v, text) => { askedFor.push(text); if (text === 'bad') throw new VoiceProblem('refused', 'elevenlabs'); return { text }; }, sound, log: quiet });
    player.later({ key: 'msg:1', auto: true, segments: [seg('one'), seg('two')] });
    await settle();
    player.later({ key: 'msg:1', auto: true, segments: [seg('three'), seg('four')] });
    await settle();
    assert.deepEqual(askedFor, ['one', 'two'], 'not yet: "one" is not the last piece');
    sound.end(); await settle();
    assert.deepEqual(askedFor, ['one', 'two', 'three'], 'while "two", the last piece, plays');
    sound.end(); await settle();
    assert.deepEqual(askedFor, ['one', 'two', 'three', 'four'], '"three" plays from what was fetched, and "four" is fetched behind it');
    sound.end(); await settle();    // "four" plays: the last piece, with nothing waiting
    player.later({ key: 'msg:1', auto: true, segments: [seg('five')] });    // lines that arrive while it plays
    await settle();
    assert.deepEqual(askedFor.slice(4), ['five'], 'fetched at once, so there is no gap');
    sound.end(); await settle();
    assert.deepEqual(sound.log.filter(l => l.startsWith('play')), ['play one@1', 'play two@1', 'play three@1', 'play four@1', 'play five@1']);
    assert.equal(askedFor.filter(t => t === 'five').length, 1);

    // one that fails while fetched ahead is left out when its turn comes, and not asked for again
    player.later({ key: 'msg:2', auto: true, segments: [seg('bad'), seg('six')] });
    await settle();
    sound.end(); await settle();
    assert.equal(askedFor.filter(t => t === 'bad').length, 1);
    assert.equal(sound.log.filter(l => l.startsWith('play')).pop(), 'play six@1');
    assert.equal(player.state().problem.why, 'refused');

    // stopping forgets what was fetched ahead
    player.later({ key: 'msg:3', auto: true, segments: [seg('seven')] });
    await settle();
    player.stop();
    sound.end(); await settle();
    assert.equal(sound.log.some(l => l === 'play seven@1'), false);
});

test('with the server part in place a voice made in DES is read in itself, and OpenRouter can read the standard voices', async () => {
    const reply = { ...REPLY, mes: '<say name="Nyx">"Hush."</say>\n\nShe waits.' };
    const w = world({ plugin: 'ok', keys: { elevenlabs: false, google: true, openrouter: true }, messages: [OWN, reply] });
    w.voices.enter({ chat: w.chat, record: w.record });
    await w.voices.toggle(1);
    await settle();
    assert.deepEqual(w.voices.view().ready, { elevenlabs: false, google: true, openrouter: true, custom: true });
    assert.equal(w.voices.view().plugin, 'ok');
    assert.deepEqual(w.spokenLines, ['custom/voice_abc123: "Hush."', 'google/Kore: She waits.']);
    assert.deepEqual(w.asks[0], { service: 'custom', id: 'voice_abc123', model: CUSTOM_MODEL, note: '', of: 'self', label: 'Smoky alto' });
    w.voices.stop();

    // OpenRouter first, when that is chosen
    assert.equal(w.voices.click('voice-via-toggle'), true);
    assert.equal(w.prefs().via, 'openrouter');
    await w.voices.toggle(0);
    await settle();
    assert.equal(w.asks[w.asks.length - 1].service, 'openrouter', 'the player\'s own stock voice goes by OpenRouter now');
    assert.equal(w.asks[w.asks.length - 1].model, DEFAULT_MODELS.google);
    assert.equal(w.asks[w.asks.length - 1].note, 'dry and tired', 'with the note on how they speak');
    w.voices.click('voice-via-toggle');
    assert.equal(w.prefs().via, 'google');
    w.voices.stop();

    // without the server part, the Narrator stands in for a made voice, and OpenRouter can't be asked
    const bare = world({ plugin: 'missing', keys: { elevenlabs: false, google: true, openrouter: true }, messages: [OWN, reply] });
    bare.voices.enter({ chat: bare.chat, record: bare.record });
    await bare.voices.toggle(1);
    await settle();
    assert.deepEqual(bare.voices.view().ready, { elevenlabs: false, google: true, openrouter: false, custom: false });
    assert.deepEqual(bare.spokenLines, ['google/Kore: "Hush." She waits.']);
    const old = world({ plugin: 'old', keys: { elevenlabs: false, google: true, openrouter: true } });
    await old.voices.check();
    assert.equal(old.voices.view().ready.custom, false, 'an older server part has no voice route');
    await old.voices.hear(DESIGNED);
    assert.match(old.said[0], /server part, which is not set up here yet, or is an older one/);
});

test('the Google key DES kept is handed to SillyTavern when asked, and is never kept here', async (t) => {
    formsAreFields(t);
    const w = world({ keys: { elevenlabs: false, google: false, openrouter: false }, plugin: 'ok', desKey: '  AIza-des-key-0001  ' });
    await w.voices.check();
    assert.equal(w.voices.view().desKey, true, 'only that there is one');
    assert.equal(w.voices.view().ready.custom, false, 'no Google key yet');
    let draws = 0;
    assert.equal(w.voices.click('voice-des-key', null, () => { draws++; }), true);
    await settle(10);
    assert.deepEqual(w.saved, [['google', 'AIza-des-key-0001', 'From DES, by Dooms World Engine']]);
    assert.equal(w.prefs().desKeyGiven, true);
    assert.equal(JSON.stringify(w.prefs()).includes('AIza'), false, 'the settings never hold the key');
    assert.equal(JSON.stringify(w.voices.view()).includes('AIza'), false, 'and nothing drawn does');
    assert.deepEqual([w.voices.view().keyNote.service, w.voices.view().keyNote.good], ['google', true]);
    assert.equal(w.voices.view().ready.custom, true);
    assert.ok(draws >= 1);

    const none = world({ desKey: '' });
    none.voices.click('voice-des-key');
    await settle();
    assert.deepEqual(none.saved, []);
    assert.equal(none.voices.view().keyNote.good, false);
    assert.equal(none.voices.view().desKey, false);

    const failing = world({ desKey: 'AIza-2' });
    failing.flags.saveFail = new VoiceProblem('refused', 'google');
    failing.voices.click('voice-des-key');
    await settle(10);
    assert.equal(failing.prefs().desKeyGiven, undefined, 'nothing is noted when SillyTavern didn\'t take it');
    assert.match(failing.voices.view().keyNote.text, /nothing changed/);

    // a Google or an OpenRouter key typed in Settings goes to that service's slot
    w.voices.submit('voice-key', fakeForm({ key: 'sk-or-123' }, { service: 'openrouter' }));
    await settle(10);
    assert.deepEqual(w.saved[1], ['openrouter', 'sk-or-123']);
    assert.deepEqual(w.voices.view().keyNote, { service: 'openrouter', good: true, text: 'Saved. SillyTavern keeps the key from here on.' });
    w.voices.submit('voice-key', fakeForm({ key: 'AIza-typed' }, { service: 'google' }));
    w.voices.submit('voice-key', fakeForm({ key: 'x' }, { service: 'somewhere-else' }));
    await settle(10);
    assert.deepEqual(w.saved.slice(2), [['google', 'AIza-typed'], ['elevenlabs', 'x']], 'an unknown service is never a slot');
});

test('read as it is written: each line once the next has begun, and the rest when the reply ends', async () => {
    const m = { name: 'Narrator', is_user: false, is_system: false, mes: '', extra: {} };
    const w = world({ prefs: { stream: true }, messages: [OWN] });
    w.voices.enter({ chat: w.chat, record: w.record });
    await w.voices.check();
    const looks = () => w.waits.filter(x => x && x.ms === STREAM_EVERY).length;
    w.voices.heard('GENERATION_STARTED', 'normal', {}, false);
    assert.equal(looks(), 1, 'looked at by the clock, never on a token');
    await w.look();
    assert.deepEqual(w.spokenLines, [], 'nothing is written yet');
    w.messages.push(m);
    m.mes = 'The rain has not';
    await w.look();
    assert.deepEqual(w.spokenLines, [], 'one line, and it may still grow');
    m.mes = 'The rain has not stopped.\n\n<say name="Mara Voss">"One number in it."</say>\n\nShe wai';
    await w.look();
    assert.deepEqual(w.spokenLines, ['google/Kore: The rain has not stopped.', `elevenlabs/${ELEVEN.id}: "One number in it."`], 'the two finished lines; the third is still being written');
    assert.equal(w.voices.state().auto, true);
    await w.look();
    assert.equal(w.spokenLines.length, 2, 'nothing new: nothing asked');
    m.mes = 'The rain has not stopped.\n\n<say name="Mara Voss">"One number in it."</say>\n\nShe waits.\n\nThen the lights go';
    await w.look();
    w.sound.end(); await settle();
    w.sound.end(); await settle();
    assert.equal(w.spokenLines[2], 'google/Kore: She waits.');
    m.mes = 'The rain has not stopped.\n\n<say name="Mara Voss">"One number in it."</say>\n\nShe waits.\n\nThen the lights go out.';
    w.voices.heard('GENERATION_ENDED');
    assert.equal(looks(), 0, 'the looking ends with the reply');
    await w.due();
    w.sound.end(); await settle();
    assert.deepEqual(w.spokenLines.slice(2), ['google/Kore: She waits.', 'google/Kore: Then the lights go out.'], 'the rest, and nothing twice');

    // a reply asked for again: what the old one said is not read while the new one has not begun
    w.voices.stop();
    const before = w.spokenLines.length;
    w.voices.heard('GENERATION_STARTED', 'swipe', {}, false);
    await w.look();
    assert.equal(w.spokenLines.length, before, 'the old words are still there, and are left alone');
    m.swipe_id = 1;
    m.mes = 'Somewhere a door closes.\n\nNobody mov';
    await w.look();
    assert.deepEqual(w.spokenLines.slice(before), ['google/Kore: Somewhere a door closes.']);
    w.flags.stopped = true;
    w.voices.heard('GENERATION_ENDED');
    assert.equal(w.waits.filter(Boolean).length, 0, 'stopped by hand: the rest is not read');

    // switched off, a reply is not looked at while it is written
    const off = world({ messages: [OWN] });
    off.voices.enter({ chat: off.chat, record: off.record });
    off.voices.heard('GENERATION_STARTED', 'normal', {}, false);
    assert.equal(off.waits.filter(Boolean).length, 0);
    assert.equal(off.voices.click('voice-stream-toggle'), true);
    assert.equal(off.prefs().stream, true);
    off.voices.click('voice-stream-toggle');
    assert.equal(off.prefs().stream, false);
});

test('read as it is written, a reply that is carried on is read from what is new', async () => {
    const m = { name: 'Narrator', is_user: false, is_system: false, mes: 'The lock resists.\n\nThen it gives.', extra: {} };
    const w = world({ prefs: { stream: true }, messages: [OWN, m] });
    w.voices.enter({ chat: w.chat, record: w.record });
    await w.voices.check();
    w.voices.heard('GENERATION_STARTED', 'continue', {}, false);
    await w.look();
    assert.deepEqual(w.spokenLines, []);
    m.mes = 'The lock resists.\n\nThen it gives. Slowly.\n\nBeyond it, a st';
    await w.look();
    assert.deepEqual(w.spokenLines, ['google/Kore: Slowly.'], 'only the rest of the line that grew');
    m.mes = 'The lock resists.\n\nThen it gives. Slowly.\n\nBeyond it, a stair.';
    w.voices.heard('GENERATION_ENDED');
    await w.due();
    w.sound.end(); await settle();
    assert.deepEqual(w.spokenLines, ['google/Kore: Slowly.', 'google/Kore: Beyond it, a stair.']);
    // leaving ends the looking
    w.voices.heard('GENERATION_STARTED', 'normal', {}, false);
    w.voices.leave();
    assert.equal(w.waits.filter(Boolean).length, 0);
});

test('Settings: Google, OpenRouter and the voices made in DES each say how they stand', () => {
    const none = voicesSetting(VIEW({ keys: { elevenlabs: true, google: false, openrouter: false }, ready: { elevenlabs: true, google: false, openrouter: false, custom: false } }));
    assert.match(none, /<h3 class="dwe-voice-h3">Google's voices<\/h3>\s*<p class="dwe-voice-status" role="status">Not connected\. Paste a Google AI Studio key below\./);
    assert.match(none, /<form class="dwe-add-form dwe-voice-key" data-action="voice-key" data-service="google">\s*<input class="dwe-input" type="password" name="key" autocomplete="off"[^>]*placeholder="Paste your Google AI Studio key">/);
    assert.match(none, /data-voice-made>The voices you designed or cloned with Google in DES need the Google key they were made with\./);
    assert.match(none, /<h3 class="dwe-voice-h3">OpenRouter<\/h3>\s*<p class="dwe-voice-status" role="status">Not connected\. OpenRouter can read Google&#39;s standard voices too/);
    assert.match(none, /data-service="openrouter">/);
    assert.equal(none.includes('voice-des-key'), false, 'DES kept no key: nothing to hand over');
    assert.equal(none.includes('voice-via-toggle'), false);
    assert.equal(/name="key"[^>]*value=/.test(none), false, 'no key box ever has a value');

    const des = voicesSetting(VIEW({ keys: { elevenlabs: true, google: false, openrouter: false }, ready: { elevenlabs: true }, desKey: true }));
    assert.match(des, /<button type="button" class="dwe-btn dwe-btn-main" data-action="voice-des-key">Use the Google key DES kept<\/button>/);
    assert.match(des, /it becomes the Google key in use, for Google's models in chat as well\. Keys SillyTavern already had stay in its key manager, and DES is not changed\./);
    assert.match(voicesSetting(VIEW({ desKey: true, desKeyGiven: true })), /data-action="voice-des-key">Hand over DES's Google key again<\/button>[\s\S]*SillyTavern was given the Google key DES kept\./);

    const missing = voicesSetting(VIEW({ keys: { elevenlabs: true, google: true, openrouter: true } }));
    assert.match(missing, /data-voice-made>A voice you designed or cloned with Google in DES is asked through Dooms World Engine&#39;s server part, the same one that keeps replies going when the phone locks, and it is not set up yet\./);
    assert.match(missing, /SillyTavern has an OpenRouter key, but OpenRouter is asked through Dooms World Engine&#39;s server part/);
    assert.match(voicesSetting(VIEW({ plugin: 'old' })), /the one on the SillyTavern computer is an older one\. Run its setup file again and restart SillyTavern/);
    assert.match(voicesSetting(VIEW({ plugin: 'unknown' })), /server part, which didn&#39;t answer/);

    const all = voicesSetting(VIEW({ plugin: 'ok', keys: { elevenlabs: true, google: true, openrouter: true }, ready: { elevenlabs: true, google: true, openrouter: true, custom: true }, made: [DESIGNED] }));
    assert.match(all, /dwe-setting-good" role="status" data-voice-made>The voices you designed or cloned with Google in DES can be played\./);
    assert.match(all, /dwe-setting-good" role="status">Connected\. OpenRouter can read Google&#39;s standard voices/);
    assert.match(all, /read by Google first, and by OpenRouter when SillyTavern has no Google key\.<\/p>\s*<div class="dwe-actions"><button type="button" class="dwe-btn" data-action="voice-via-toggle">Ask OpenRouter first<\/button>/);
    assert.match(voicesSetting(VIEW({ plugin: 'ok', via: 'openrouter', keys: { elevenlabs: true, google: true, openrouter: true }, ready: { elevenlabs: true, google: true, openrouter: true, custom: true } })), /data-action="voice-via-toggle">Ask Google first/);
    assert.match(all, /data-action="voice-narrator">[\s\S]*<optgroup label="Made with Google in DES"><option value="designed:voice_abc123">Smoky alto<\/option><\/optgroup>/, 'the Narrator can be given a voice made in DES');
    assert.match(all, /A reply is read once it is finished\.<\/p>\s*<div class="dwe-actions"><button type="button" class="dwe-btn" data-action="voice-stream-toggle">Start while it is still being written<\/button>/);
    assert.match(voicesSetting(VIEW({ stream: true })), /A reply is read while it is still being written[\s\S]*data-action="voice-stream-toggle">Wait until a reply is finished/);
    assert.equal(voicesSetting(VIEW({ auto: false })).includes('voice-stream-toggle'), false, 'nothing to choose while nothing is read by itself');

    assert.equal(playable(DESIGNED, { custom: true }), true);
    assert.equal(playable(KORE, { openrouter: true }), true);
    assert.match(whyNot(KORE, VIEW({ keys: { elevenlabs: true, google: false, openrouter: true }, ready: { elevenlabs: true } })), /SillyTavern has no Google key, and OpenRouter is asked through Dooms World Engine's server part/);
    assert.match(whyNot(DESIGNED, VIEW({ keys: { elevenlabs: true, google: false, openrouter: false }, ready: { elevenlabs: true } })), /plays only with the Google key it was made with[\s\S]*The Narrator reads these lines meanwhile\./);
    assert.equal(whyNot(DESIGNED, VIEW({ plugin: 'ok', ready: { custom: true } })), '');
});

test('the voices Copy from DES listed can be picked for any character, and for the Narrator', async () => {
    const other = { source: 'cloned', id: 'voice_mine01', label: 'My own voice', provider: '' };
    const tab = voiceTab(eli, library, {}, VIEW({ made: [DESIGNED, other] }));
    assert.match(tab, /<optgroup label="Made with Google in DES"><option value="designed:voice_abc123">Smoky alto<\/option><option value="cloned:voice_mine01">My own voice<\/option><\/optgroup>/, 'once each, with the ones characters already use');
    const custom = JSON.parse(tab.match(/data-custom="([^"]*)"/)[1].replace(/&quot;/g, '"'));
    assert.ok(custom.some(v => v.id === 'voice_mine01'), 'so "Hear it" can try one before it is saved');

    const w = world({ prefs: { made: [other] }, plugin: 'ok' });
    await w.voices.check();
    assert.deepEqual(w.voices.refs().map(V.voiceKey), [`elevenlabs:${ELEVEN.id}`, 'cloned:voice_mine01'], 'what the Workshop resolves a picked voice among');
    assert.equal(w.voices.change(fakeInput('voice-narrator', 'cloned:voice_mine01')), true);
    assert.deepEqual(w.prefs().narrator, { source: 'cloned', id: 'voice_mine01', label: 'My own voice', provider: '', note: 'calm' }, 'the note on how the Narrator speaks stays');
    assert.deepEqual(w.voices.view().made, [other]);
});
