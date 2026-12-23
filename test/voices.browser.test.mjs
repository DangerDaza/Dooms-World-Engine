/**
 * Reading aloud in a real browser, over the stand-in SillyTavern with a
 * working chat (test/support/standIn.mjs). SillyTavern's own routes for
 * keys and for sound are answered here, the way SillyTavern 1.19.1 answers
 * them, with a short real sound, so the page's own <audio> plays it to its
 * end. Skipped when Playwright isn't installed.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { serveStandIn, seedChapter, enterSeeded } from './support/standIn.mjs';
import { findChromium } from './support/realSt.mjs';
import { wavOf } from '../src/voiceWav.js';

const chromium = findChromium();
const skip = !chromium && 'Playwright not installed';

const SARAH = 'EXAVITQu4vr4xnSDxMaL';
const KEY = 'sk_test_never_kept_0123456789';
const OPENING = { name: 'Narrator', is_user: false, is_system: false, mes: 'The rain has not stopped in nine days.\n\n<say name="Mara" mood="neutral">"You\'re late, Jack."</say>', extra: {} };
const CHARACTERS = (ids, mara = { source: 'elevenlabs', id: SARAH, label: 'Sarah' }) => [
    { id: ids.jack, name: 'Jack', kind: 'player', color: '#7fb4ff', created: 1, updated: 1 },
    { id: ids.mara, name: 'Mara', kind: 'npc', color: '#e0707c', created: 1, updated: 1, ...(mara ? { voice: mara } : {}) },
];
const IDS = { jack: 'char_jack0001', mara: 'char_mara0001' };

/** A sound a browser can play: a quiet tone, `ms` long. */
function tone(ms = 150, rate = 8000) {
    const n = Math.round(rate * ms / 1000);
    const bytes = new Uint8Array(n * 2);
    const view = new DataView(bytes.buffer);
    for (let i = 0; i < n; i++) view.setInt16(i * 2, Math.round(Math.sin(i / 6) * 800), true);
    return Buffer.from(wavOf(bytes, rate));
}

/**
 * Opens the stand-in page with SillyTavern's voice routes answered.
 * `st.key`: whether SillyTavern holds an ElevenLabs key; `st.asked`: every request for sound, in order.
 */
async function open({ voice = null, messages = [OPENING], characters = null, phone = false, key = true, google = true } = {}) {
    const server = await serveStandIn();
    const browser = await chromium.launch();    // the browser's own rule about sound stands: a page may only play after the person has pressed something
    const page = await browser.newPage(phone ? { viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 820 } });
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    const st = { key, google, written: [], asked: [], ms: 150, refuse: false };
    const json = (route, body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    await page.route('**/api/secrets/read', (route) => json(route, { api_key_elevenlabs: st.key ? [{ id: '1', value: '*******6789', label: 'Dooms World Engine', active: true }] : null, api_key_makersuite: st.google ? [{ id: '2', value: '***', active: true }] : null }));
    await page.route('**/api/secrets/write', (route) => { const body = route.request().postDataJSON(); st.written.push(body); if (body.key === 'api_key_elevenlabs') st.key = true; return json(route, { id: 'new' }); });
    await page.route('**/api/speech/elevenlabs/voices', (route) => (st.key
        ? json(route, { voices: [{ voice_id: SARAH, name: 'Sarah', category: 'premade', labels: { gender: 'female', age: 'young' }, preview_url: '' }, { voice_id: 'pNInz6obpgDQGcFmaJgB', name: 'Adam', category: 'premade', labels: { gender: 'male' } }] })
        : route.fulfill({ status: 400, body: '' })));
    const sound = (service) => (route) => {
        const body = route.request().postDataJSON();
        st.asked.push({ service, ...body });
        if (st.refuse) return route.fulfill({ status: 500, body: '' });
        return route.fulfill({ status: 200, contentType: 'audio/wav', body: tone(st.ms) });
    };
    await page.route('**/api/speech/elevenlabs/synthesize', sound('elevenlabs'));
    await page.route('**/api/google/generate-native-tts', sound('google'));
    await page.goto(server.url);
    await page.waitForSelector('#dwe-menu-open');
    if (phone) await page.evaluate(() => document.body.classList.add('phone'));
    const ids = await seedChapter(page, { messages, characters: characters || CHARACTERS(IDS) });
    if (voice) await page.evaluate((v) => { settings.doomsWorldEngine = { ...settings.doomsWorldEngine, voice: v }; }, voice);
    return { page, errors, ids, st, close: async () => { await browser.close(); server.close(); } };
}

/** Waits until `fn` answers true, looking every few moments; fails after five seconds. */
async function until(fn, ms = 5000) {
    const end = Date.now() + ms;
    while (!fn()) { if (Date.now() > end) throw new Error('waited too long'); await new Promise(r => setTimeout(r, 25)); }
}

const ON = { on: true, narrator: { source: 'stock', id: 'Kore', note: 'calm' } };
const idle = (page) => page.waitForFunction(() => document.body.dataset.generating !== 'true' && !document.querySelector('.dwe-ch-send').hidden && !document.querySelector('.dwe-ch-busy'));
const quiet = (page) => page.waitForFunction(() => !document.querySelector('.dwe-voice-busy') && !document.querySelector('.dwe-voice-now'));
const toSettings = async (page) => { await page.click('#dwe-d .dwe-d-button'); await page.click('.dwe-d-menu [data-do="settings"]'); await page.click('.dwe-set-row[data-section="voice"]'); await page.waitForSelector('.dwe-voice-setting'); };    // Settings is a list of sections: this is "Reading aloud"
const saidTo = (st) => st.asked.map(a => (a.service === 'elevenlabs' ? `elevenlabs/${a.voiceId}: ${a.request.text}` : `google/${a.voice}: ${a.text}`));
const say = async (page, text, reply) => {
    await page.evaluate((r) => { replies.push(r); }, reply);
    await page.fill('.dwe-ch-box', text);
    await page.click('.dwe-ch-send');
    await page.waitForFunction(() => document.body.dataset.generating === 'true');
    await idle(page);
};

test('voices: Settings switches reading aloud on, hands the key to SillyTavern and keeps none of it', { skip }, async () => {
    const t = await open({ key: false });
    const { page, st } = t;
    try {
        await page.click('#dwe-menu-open');
        await toSettings(page);
        const section = page.locator('.dwe-voice-setting');
        assert.match(await section.locator('.dwe-setting-status').innerText(), /^Switched off\. Nothing is read aloud/);
        assert.equal(await section.locator('.dwe-voice-key').count(), 0);

        await section.locator('[data-action="voice-toggle"]').click();
        await page.waitForSelector('.dwe-voice-key');
        await page.waitForFunction(() => /Not connected\. Paste your ElevenLabs API key/.test(document.querySelector('.dwe-voice-setting').textContent));
        assert.match(await section.locator('.dwe-setting-status').innerText(), /The Narrator has no voice yet/, 'Google is connected through SillyTavern\'s own key');

        // the key goes to SillyTavern's own slot, and the account's voices arrive
        await page.fill('.dwe-voice-key input[name="key"]', KEY);
        await page.click('.dwe-voice-key button[type="submit"]');
        await page.waitForFunction(() => /Connected\. Your account has 2 voices/.test(document.querySelector('.dwe-voice-setting').textContent));
        assert.deepEqual(st.written, [{ key: 'api_key_elevenlabs', value: KEY, label: 'Dooms World Engine' }]);
        assert.match(await section.locator('.dwe-voice-note-good').innerText(), /Saved\. SillyTavern keeps the key from here on\./);
        assert.equal(await page.inputValue('.dwe-voice-key input[name="key"]'), '', 'the box is empty again');
        const kept = await page.evaluate(() => JSON.stringify({ settings, files, local: { ...localStorage } }));
        assert.equal(kept.includes(KEY), false, 'the key is in no setting, no file and nothing the browser keeps');
        assert.equal((await page.content()).includes(KEY), false, 'and nowhere on the page');

        // the Narrator's voice, from the account or from Google's own
        await page.selectOption('[data-action="voice-narrator"]', `elevenlabs:${SARAH}`);
        await page.waitForFunction(() => /On\. Doom Scroll reads the story aloud/.test(document.querySelector('.dwe-voice-setting .dwe-setting-status').textContent));
        assert.deepEqual(await page.evaluate(() => settings.doomsWorldEngine.voice.narrator), { source: 'elevenlabs', id: SARAH, label: 'Sarah', provider: 'elevenlabs', note: '' });
        assert.equal(await page.locator('[data-action="voice-narrator-note"]').count(), 0, 'an ElevenLabs voice takes no direction');
        await page.selectOption('[data-action="voice-narrator"]', 'stock:Kore');
        await page.fill('[data-action="voice-narrator-note"]', 'calm, like a storyteller');
        await page.locator('[data-action="voice-narrator-note"]').blur();
        await page.waitForFunction(() => settings.doomsWorldEngine.voice.narrator.note === 'calm, like a storyteller');

        // hearing it asks Google for one short line, through SillyTavern
        await page.click('[data-action="voice-hear-narrator"]');
        await until(() => st.asked.length === 1);
        assert.deepEqual([st.asked[0].voice, st.asked[0].api, /^Say this calm, like a storyteller: The road is long/.test(st.asked[0].text)], ['Kore', 'makersuite', true]);

        await page.locator('.dwe-voice-setting').screenshot({ path: 'test/out-voice-settings.png' });

        // the other choices
        await page.selectOption('[data-action="voice-model"][data-service="elevenlabs"]', 'eleven_v3');
        await page.selectOption('[data-action="voice-cap"]', '100');
        await page.click('[data-action="voice-faster"]');
        await page.click('[data-action="voice-own-toggle"]');
        assert.deepEqual(await page.evaluate(() => { const v = settings.doomsWorldEngine.voice; return [v.on, v.models.elevenlabs, v.cap, v.speed, v.own, v.auto]; }), [true, 'eleven_v3', 100, 1.1, true, true]);
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});

test('voices: a character\'s Voice tab lists the account\'s voices, saves one on the character and lets it be heard', { skip }, async () => {
    const t = await open({ voice: ON, characters: CHARACTERS(IDS, null) });
    const { page, st, ids } = t;
    try {
        await page.click('#dwe-menu-open');
        await page.click('.dwe-tab:has-text("Characters")');
        await page.click('.dwe-item-open:has-text("Mara")');
        await page.click('.dwe-subtabs .dwe-tab:has-text("Voice")');
        await page.waitForSelector(`.dwe-voice-tab option[value="elevenlabs:${SARAH}"]`, { state: 'attached' });
        assert.deepEqual(await page.locator('.dwe-voice-tab optgroup').evaluateAll(list => list.map(g => g.label)), ['ElevenLabs', 'Google\'s standard voices']);
        assert.equal(await page.locator(`.dwe-voice-tab option[value="elevenlabs:${SARAH}"]`).textContent(), 'Sarah (female, young)');

        // heard before it is saved: the voice picked on the form, and what was picked stays picked
        await page.selectOption('.dwe-voice-tab select[name="voice"]', `elevenlabs:${SARAH}`);
        await page.click('[data-action="voice-hear"]');
        await until(() => st.asked.length === 1);
        assert.deepEqual([st.asked[0].voiceId, st.asked[0].request.model_id, /^The road is long/.test(st.asked[0].request.text)], [SARAH, 'eleven_flash_v2_5', true]);
        assert.equal(await page.inputValue('.dwe-voice-tab select[name="voice"]'), `elevenlabs:${SARAH}`, 'hearing it did not draw the tab again');

        await page.click('.dwe-voice-tab button[type="submit"]');
        await page.waitForSelector('.dwe-voice-tab .dwe-saved');
        await page.screenshot({ path: 'test/out-voice-tab.png' });
        const mara = await page.evaluate((id) => JSON.parse(files['dwe-characters.json']).characters.find(c => c.id === id), ids.mara);
        assert.deepEqual(mara.voice, { source: 'elevenlabs', id: SARAH, label: 'Sarah', provider: 'elevenlabs', note: '' });
        assert.equal(await page.inputValue('.dwe-voice-tab select[name="voice"]'), `elevenlabs:${SARAH}`);
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});

test('voices: the speaker on a message reads it, each line in its voice, with the line being read marked', { skip }, async () => {
    const t = await open({ voice: ON });
    const { page, st } = t;
    try {
        await enterSeeded(page);
        const head = page.locator('.dwe-ch-head .dwe-voice-button');
        assert.equal(await head.count(), 1);
        assert.equal(await head.getAttribute('data-action'), 'voice-auto');
        assert.equal(await head.getAttribute('aria-pressed'), 'true');
        const speaker = page.locator('.dwe-msg[data-i="0"] .dwe-voice-read');
        assert.equal(await speaker.count(), 1);
        assert.equal(await speaker.getAttribute('aria-label'), 'Read this message aloud');

        st.ms = 700;    // long enough to look while each line plays
        await speaker.click();
        await page.waitForSelector('.dwe-msg[data-i="0"] .dwe-nar.dwe-voice-now');
        assert.equal(await page.locator('.dwe-voice-now').count(), 1, 'the narration is marked while the Narrator reads it');
        assert.equal(await page.locator('.dwe-ch-head .dwe-voice-button').getAttribute('data-action'), 'voice-quiet', 'the header button stops the reading');
        assert.equal(await page.locator('.dwe-msg[data-i="0"] .dwe-voice-read').getAttribute('aria-label'), 'Stop reading this message');
        await page.waitForSelector('.dwe-msg[data-i="0"] .dwe-say.dwe-voice-now');
        assert.equal(await page.locator('.dwe-voice-now').count(), 1, 'then Mara\'s line, and only it');
        await page.screenshot({ path: 'test/out-voice-reading.png' });
        await quiet(page);
        assert.deepEqual(saidTo(st), ['google/Kore: Say this calm: The rain has not stopped in nine days.', `elevenlabs/${SARAH}: "You're late, Jack."`]);
        assert.equal(await page.locator('.dwe-ch-head .dwe-voice-button').getAttribute('data-action'), 'voice-auto');
        assert.equal(await page.locator('.dwe-msg[data-i="0"] .dwe-voice-read').getAttribute('aria-label'), 'Read this message aloud');

        // heard again: the sound is kept, nothing is asked a second time; and pressing while it reads stops it
        await page.locator('.dwe-msg[data-i="0"] .dwe-voice-read').click();
        await page.waitForSelector('.dwe-voice-now');
        await page.locator('.dwe-msg[data-i="0"] .dwe-voice-read').click();
        await quiet(page);
        assert.equal(st.asked.length, 2);
        await page.locator('.dwe-msg[data-i="0"] .dwe-voice-read').click();
        await page.waitForSelector('.dwe-voice-now');
        await page.click('.dwe-ch-head .dwe-voice-button');
        await quiet(page);
        assert.equal(st.asked.length, 2);
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});

test('voices: a new reply is read by itself once it is finished, and the header button switches that off', { skip }, async () => {
    const t = await open({ voice: ON });
    const { page, st } = t;
    try {
        await enterSeeded(page);
        assert.equal(st.asked.length, 0, 'opening a chapter reads nothing');
        await say(page, 'I sit down.', 'She does not look up.\n\n<say name="Mara" mood="neutral">"Sit. We have a problem."</say>');
        await page.waitForFunction(() => !!document.querySelector('.dwe-voice-now') || !!document.querySelector('.dwe-voice-busy'));
        await quiet(page);
        assert.deepEqual(saidTo(st), ['google/Kore: Say this calm: She does not look up.', `elevenlabs/${SARAH}: "Sit. We have a problem."`], 'the reply only: the player\'s own message is not read');

        // sending while something is read ends the reading
        st.ms = 1500;
        await say(page, 'What problem?', 'A long pause.');
        await page.waitForSelector('.dwe-voice-now');
        st.ms = 150;
        await say(page, 'Mara?', 'Nothing.');
        await page.waitForFunction(() => !!document.querySelector('.dwe-voice-now') || !!document.querySelector('.dwe-voice-busy'));
        await quiet(page);
        assert.deepEqual(saidTo(st).slice(2), ['google/Kore: Say this calm: A long pause.', 'google/Kore: Say this calm: Nothing.']);

        // switched off in the header: nothing more is read by itself, and the choice is kept
        await page.click('.dwe-ch-head .dwe-voice-button');
        assert.equal(await page.locator('.dwe-ch-head .dwe-voice-button').getAttribute('aria-pressed'), 'false');
        assert.equal(await page.evaluate(() => settings.doomsWorldEngine.voice.auto), false);
        const before = st.asked.length;
        await say(page, 'Fine.', 'The door closes.');
        await page.waitForTimeout(700);
        assert.equal(st.asked.length, before);
        assert.equal(await page.locator('.dwe-msg .dwe-voice-read').count(), await page.locator('.dwe-msg').count(), 'every message still has its speaker');
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});

test('voices: switched off there is nothing of it in Doom Scroll; a refusal is said once and the reading ends', { skip }, async () => {
    const off = await open({});
    try {
        await enterSeeded(off.page);
        assert.equal(await off.page.locator('.dwe-voice-button, .dwe-voice-read, .dwe-voice-slot').count(), 0);
        assert.equal(await off.page.locator('.dwe-chapter.dwe-ch-voiced').count(), 0);
        await say(off.page, 'Hello.', 'Hello yourself.');
        await off.page.waitForTimeout(500);
        assert.equal(off.st.asked.length, 0);
        assert.deepEqual(off.errors, []);
    } finally { await off.close(); }

    const t = await open({ voice: ON });
    const { page, st } = t;
    try {
        await enterSeeded(page);
        st.refuse = true;
        await page.locator('.dwe-msg[data-i="0"] .dwe-voice-read').click();
        await page.waitForFunction(() => toasts.some(x => /wouldn't read that/.test(x.text)));
        await quiet(page);
        assert.equal(st.asked.length, 2, 'each line was tried once, and no more');
        // the message's speaker is put right with the view's next look, a frame after the reading ends: wait for that frame
        await page.waitForFunction(() => { const b = document.querySelector('.dwe-msg[data-i="0"] .dwe-voice-read'); return !!b && b.getAttribute('aria-label') === 'Read this message aloud'; }, null, { timeout: 5000 }).catch(() => {});
        assert.equal(await page.locator('.dwe-msg[data-i="0"] .dwe-voice-read').getAttribute('aria-label'), 'Read this message aloud');
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});

test('voices: on a phone the speakers fit, and a finished chapter can still be read aloud', { skip }, async () => {
    const t = await open({ voice: ON, phone: true });
    const { page, st } = t;
    try {
        await enterSeeded(page);
        const fits = await page.evaluate(() => {
            const wide = document.documentElement.clientWidth;
            return [...document.querySelectorAll('.dwe-voice-button, .dwe-voice-read')].every(el => { const r = el.getBoundingClientRect(); return r.left >= 0 && r.right <= wide && r.width >= 36 && r.height >= 36; }) && document.documentElement.scrollWidth <= wide;
        });
        assert.equal(fits, true, 'both buttons are on the screen, big enough for a finger, and the page does not scroll sideways');
        await page.screenshot({ path: 'test/out-voice-phone.png' });

        // finish the chapter, then read it: no buttons of its own, but its speakers stay
        await page.click('.dwe-ch-back');
        await page.waitForSelector('.dwe-toc-here');
        await page.click('.dwe-toc-here >> text=Finish');
        await page.click('text=Finish without a note');
        await page.waitForSelector('.dwe-toc-done');
        await page.click('.dwe-toc-done .dwe-toc-main');
        await page.waitForSelector('.dwe-chapter.dwe-ch-reading.dwe-ch-voiced');
        assert.equal(await page.locator('.dwe-msg .dwe-tool-more').count(), 0);
        const speaker = page.locator('.dwe-msg[data-i="0"] .dwe-voice-read');
        assert.equal(await speaker.isVisible(), true);
        assert.equal(await page.locator('.dwe-ch-head .dwe-voice-button').count(), 0, 'nothing to read by itself in a finished chapter');
        await speaker.click();
        await page.waitForSelector('.dwe-voice-now');
        assert.equal(await page.locator('.dwe-ch-head .dwe-voice-button').getAttribute('data-action'), 'voice-quiet', 'but the way to stop a reading is there while one runs');
        await quiet(page);
        assert.equal(st.asked.length, 2);
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});
