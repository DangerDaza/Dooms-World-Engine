/**
 * Reading aloud inside a real SillyTavern, with a stand-in model.
 *
 * What is real here: SillyTavern's own secrets (a key typed in Settings
 * ends up in its secrets file and nowhere else), its own answers when a
 * service has no key, its page and styles around our buttons, a chapter
 * written by its own chat, and the sound played by the browser. What is
 * stood in for: the two services themselves. No request leaves this
 * computer: once a key is saved, SillyTavern's routes that would go on to
 * ElevenLabs or Google are answered here, in the shapes SillyTavern
 * 1.19.1 gives back, and what the page asked of them is checked against
 * what SillyTavern's routes take.
 *
 * Skipped unless a SillyTavern is at hand: set DWE_ST_DIR to an installed
 * copy (test/support/realSt.mjs says how to get one). Pictures are saved
 * as test/out-voice-st-….png.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { readFile, readdir } from 'node:fs/promises';
import { makeMockModel } from './support/mockModel.mjs';
import { startSillyTavern, openSillyTavern, findChromium, wanted, ROOT } from './support/realSt.mjs';
import { wavOf } from '../src/voiceWav.js';

const chromium = findChromium();
const skip = !chromium ? 'Playwright not installed' : !wanted() ? 'no SillyTavern to test in (set DWE_ST_DIR)' : false;
const SCALE = Number(process.env.DWE_SHOT_SCALE) || 1;

const R = '#dwe-root ';
const NEW = `${R}form[data-action=story-start]`;
const SARAH = 'EXAVITQu4vr4xnSDxMaL';
const KEY = 'sk_real_st_test_never_sent_anywhere_0001';
const INTRO = 'The rain has not stopped in nine days.\n\n<say name="Mara" mood="neutral">"You\'re late, {{user}}."</say>';
const REPLY = 'She does not look up.\n\n<say name="Mara" mood="neutral">"Sit. We have a problem."</say>';

const shot = (page, name) => page.screenshot({ path: path.join(ROOT, 'test', `out-voice-st-${name}.png`) });
const until = async (check, what, ms = 30000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) { if (await check()) return; await new Promise(r => setTimeout(r, 50)); }
    throw new Error(`Timed out waiting for ${what}`);
};
const idle = (page) => page.waitForFunction(() => document.body.dataset.generating !== 'true' && !document.querySelector('.dwe-ch-busy') && !document.querySelector('.dwe-ch-send').hidden, null, { timeout: 60000 });
const quiet = (page) => page.waitForFunction(() => !document.querySelector('.dwe-voice-busy') && !document.querySelector('.dwe-voice-now'), null, { timeout: 30000 });

function tone(ms = 400, rate = 8000) {
    const n = Math.round(rate * ms / 1000);
    const bytes = new Uint8Array(n * 2);
    const view = new DataView(bytes.buffer);
    for (let i = 0; i < n; i++) view.setInt16(i * 2, Math.round(Math.sin(i / 6) * 800), true);
    return Buffer.from(wavOf(bytes, rate));
}

test('reading aloud in a real SillyTavern', { skip, timeout: 600000 }, async (t) => {
    const model = await makeMockModel({ delayMs: 15, chunk: 6 });
    const st = await startSillyTavern({ modelUrl: model.url });
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: SCALE });
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    const user = path.join(st.dataRoot, 'default-user');
    const asked = [];    // what the page asked SillyTavern's sound routes for, once they are answered here
    /** Asks SillyTavern itself, as its own page would. */
    const ask = (url, body = {}) => page.evaluate(async ({ url, body }) => {
        const res = await fetch(url, { method: 'POST', headers: SillyTavern.getContext().getRequestHeaders(), body: JSON.stringify(body) });
        let json = null;
        try { json = await res.clone().json(); } catch { /* not JSON */ }
        return { status: res.status, json };
    }, { url, body });
    try {
        await openSillyTavern(page, st.url);
        await page.evaluate(() => document.getElementById('dwe-menu-open').click());
        await page.waitForSelector('#dwe-root');

        // a player character, an NPC, a world and a campaign, through the app's own screens
        await page.click(`${R}.dwe-tab:has-text("Characters")`);
        for (const [button, name] of [['+ New player character', 'Jack'], ['+ New NPC', 'Mara']]) {
            await page.click(`${R}>> text=${button}`);
            await page.fill(`${R}.dwe-input`, name);
            await page.keyboard.press('Enter');
            await page.waitForSelector(`${R}form.dwe-sheet`);
            await page.click(`${R}.dwe-crumb:has-text("Characters")`);
        }
        await page.click(`${R}.dwe-tab:has-text("Worlds")`);
        for (const [button, name] of [['+ New world', 'Night City'], ['+ New campaign', 'Escrow']]) {
            await page.click(`${R}>> text=${button}`);
            await page.fill(`${R}.dwe-input`, name);
            await page.keyboard.press('Enter');
            await page.click(`${R}.dwe-item-open:has-text("${name}")`);
        }

        await t.test('SillyTavern holds no key yet: Settings says so, and SillyTavern\'s own routes answer the way the page expects', async () => {
            await page.click('#dwe-d .dwe-d-button');
            await page.click('.dwe-d-menu [data-do="settings"]');
            await page.click(`${R}.dwe-set-row[data-section="voice"]`);    // Settings is a list of sections: this is "Reading aloud"
            await page.waitForSelector(`${R}.dwe-voice-setting`);
            assert.match(await page.innerText(`${R}.dwe-voice-setting .dwe-setting-status`), /^Switched off/);
            await page.click(`${R}[data-action="voice-toggle"]`);
            await page.waitForFunction(() => /no voice service is connected yet/.test(document.querySelector('#dwe-root .dwe-voice-setting .dwe-setting-status').textContent));
            assert.match(await page.innerText(`${R}.dwe-voice-setting`), /Not connected\. Paste your ElevenLabs API key/);
            assert.match(await page.innerText(`${R}.dwe-voice-setting`), /Not connected\. Paste a Google AI Studio key below\./);
            assert.match(await page.innerText(`${R}.dwe-voice-setting`), /The voices you designed or cloned with Google in DES need the Google key they were made with\./, 'and says what the voices made in DES need');
            assert.match(await page.innerText(`${R}.dwe-voice-setting`), /Not connected\. OpenRouter can read Google's standard voices too/);

            const state = await ask('/api/secrets/read');
            assert.equal(state.status, 200);
            assert.equal(state.json.api_key_elevenlabs, null, 'the slot the page reads is the one SillyTavern reports');
            assert.equal(state.json.api_key_makersuite, null);
            assert.equal((await ask('/api/speech/elevenlabs/voices')).status, 400, 'no key: SillyTavern refuses before asking ElevenLabs, which the page reads as "no key"');
            assert.equal((await ask('/api/speech/elevenlabs/synthesize', { voiceId: SARAH, request: { text: 'Hello.' } })).status, 400);

            // SillyTavern's own look stays off the section: no shadow on its words, our own boxes
            const looks = await page.evaluate(() => {
                const q = (s) => document.querySelector(`#dwe-root .dwe-voice-setting ${s}`);
                const box = q('.dwe-voice-key input');
                return { shadow: getComputedStyle(q('.dwe-voice-h3')).textShadow, type: box.type, tall: Math.round(box.getBoundingClientRect().height) >= 38 };
            });
            assert.deepEqual(looks, { shadow: 'none', type: 'password', tall: true });
        });

        // From here on a key is saved, so SillyTavern would go on to the services. They are answered here instead.
        await page.route('**/api/speech/elevenlabs/voices', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ voices: [{ voice_id: SARAH, name: 'Sarah', category: 'premade', labels: { gender: 'female', age: 'young' }, preview_url: '' }] }) }));
        await page.route('**/api/speech/elevenlabs/synthesize', (route) => { asked.push(route.request().postDataJSON()); return route.fulfill({ status: 200, contentType: 'audio/mpeg', body: tone() }); });
        await page.route('**/api/google/generate-native-tts', (route) => { asked.push(route.request().postDataJSON()); return route.fulfill({ status: 200, contentType: 'audio/wav', body: tone() }); });

        await t.test('a key typed in Settings is kept by SillyTavern, in its secrets, and nowhere else', async () => {
            await page.fill(`${R}.dwe-voice-key input[name="key"]`, KEY);
            await page.click(`${R}.dwe-voice-key button[type="submit"]`);
            await page.waitForFunction(() => /Connected\. Your account has 1 voice/.test(document.querySelector('#dwe-root .dwe-voice-setting').textContent));
            assert.equal(await page.inputValue(`${R}.dwe-voice-key input[name="key"]`), '');

            const secrets = JSON.parse(await readFile(path.join(user, 'secrets.json'), 'utf8'));
            const slot = secrets.api_key_elevenlabs;
            assert.equal(Array.isArray(slot) ? slot.find(s => s.active).value : slot, KEY, 'in SillyTavern\'s own secrets file, in the slot its TTS panel reads');
            const state = await ask('/api/secrets/read');
            assert.equal(state.json.api_key_elevenlabs.length, 1);
            assert.equal(JSON.stringify(state.json).includes(KEY), false, 'SillyTavern never hands the key back to a page');

            // nothing of ours holds it: not the settings file, not our files, not the page
            await page.selectOption(`${R}[data-action="voice-narrator"]`, `elevenlabs:${SARAH}`);
            await page.evaluate(() => SillyTavern.getContext().saveSettingsDebounced());
            await until(async () => /"voice":\s*\{/.test(await readFile(path.join(user, 'settings.json'), 'utf8')), 'the voice settings to be saved');
            const settings = await readFile(path.join(user, 'settings.json'), 'utf8');
            assert.equal(settings.includes(KEY), false, 'SillyTavern\'s settings file, where Dooms World Engine\'s settings live, has no key in it');
            assert.match(settings, new RegExp(`"narrator":\\s*\\{[^}]*"id":\\s*"${SARAH}"`));
            for (const name of await readdir(path.join(user, 'user', 'files')).catch(() => [])) {
                if (name.startsWith('dwe-')) assert.equal((await readFile(path.join(user, 'user', 'files', name), 'utf8')).includes(KEY), false, `${name} has no key in it`);
            }
            assert.equal((await page.content()).includes(KEY), false);
            await page.evaluate(() => { const r = document.getElementById('dwe-root'); r.scrollTop = document.querySelector('.dwe-voice-setting').offsetTop - 12; });
            await shot(page, 'settings');
        });

        await t.test('a character is given a voice of the account on their Voice tab', async () => {
            await page.click(`${R}.dwe-tab:has-text("Characters")`);
            await page.click(`${R}.dwe-item-open:has-text("Mara")`);
            await page.click(`${R}.dwe-subtabs .dwe-tab:has-text("Voice")`);
            await page.waitForSelector(`${R}.dwe-voice-tab option[value="elevenlabs:${SARAH}"]`, { state: 'attached' });
            await page.selectOption(`${R}.dwe-voice-tab select[name="voice"]`, `elevenlabs:${SARAH}`);
            await page.click(`${R}.dwe-voice-tab button[type="submit"]`);
            await page.waitForSelector(`${R}.dwe-voice-tab .dwe-saved`);
            await until(async () => /"source":\s*"elevenlabs"/.test(await readFile(path.join(user, 'user', 'files', 'dwe-characters.json'), 'utf8').catch(() => '')), 'the voice to be saved on the character');
            await shot(page, 'voice-tab');
        });

        await t.test('Doom Scroll reads a message aloud when its speaker is pressed, each line in its voice', async () => {
            await page.click(`${R}.dwe-crumb:has-text("Characters")`);
            await page.click(`${R}.dwe-tab:has-text("Worlds")`);
            await page.click(`${R}.dwe-item-open:has-text("Night City")`);
            await page.click(`${R}.dwe-item-open:has-text("Escrow")`);
            await page.click(`${R}>> text=+ New story`);
            await page.fill(`${NEW} input[name=name]`, 'The long way back');
            await page.fill(`${NEW} textarea[name=opening]`, INTRO);
            await page.click(`${NEW} button[value=start]`);
            await page.waitForSelector('.dwe-chapter .dwe-ch-box', { timeout: 30000 });
            await idle(page);
            assert.equal(asked.length, 0, 'the intro is not read by itself: nobody asked for a reply');

            // under SillyTavern's own styles the two buttons are ours: no shadow, a finger's size, the theme's colours
            const looks = await page.evaluate(() => {
                const head = document.querySelector('.dwe-ch-head .dwe-voice-button');
                const foot = document.querySelector('.dwe-msg .dwe-voice-read');
                const size = (el) => { const r = el.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; };
                return { head: size(head), foot: size(foot).every(n => n >= 36), shadow: getComputedStyle(foot).textShadow, pressed: head.getAttribute('aria-pressed') };
            });
            assert.deepEqual(looks, { head: [40, 40], foot: true, shadow: 'none', pressed: 'true' });

            await page.click('.dwe-msg[data-i="0"] .dwe-voice-read');
            await page.waitForSelector('.dwe-msg[data-i="0"] .dwe-nar.dwe-voice-now');
            await page.waitForSelector('.dwe-msg[data-i="0"] .dwe-say.dwe-voice-now');
            await shot(page, 'reading');
            await quiet(page);
            // exactly what SillyTavern's route takes: { voiceId, request }, and `request` is what goes on to ElevenLabs
            assert.deepEqual(asked, [
                { voiceId: SARAH, request: { text: 'The rain has not stopped in nine days.', model_id: 'eleven_flash_v2_5' } },
                { voiceId: SARAH, request: { text: '"You\'re late, Jack."', model_id: 'eleven_flash_v2_5' } },
            ], 'the Narrator and Mara share a voice here, but narration and her line are still two pieces: who is speaking differs');
        });

        await t.test('a new reply written by SillyTavern is read once it is finished, and no sooner', async () => {
            asked.length = 0;
            model.state.replies.push(REPLY);
            await page.fill('.dwe-ch-box', 'I sit down.');
            await page.click('.dwe-ch-send');
            await page.waitForFunction(() => document.body.dataset.generating === 'true', null, { timeout: 30000 });
            assert.equal(asked.length, 0, 'nothing is asked while the reply is still being written');
            await idle(page);
            await until(() => asked.length === 2, 'the reply to be read');
            await quiet(page);
            assert.deepEqual(asked.map(a => a.request.text), ['She does not look up.', '"Sit. We have a problem."']);

            // a new version of the reply stops the reading of the old one, and is read in its turn
            asked.length = 0;
            model.state.replies.push('The lights go out.');
            await page.click('.dwe-msg:last-child [data-action="chapter-regenerate"]');
            await page.waitForFunction(() => document.body.dataset.generating === 'true', null, { timeout: 30000 });
            await idle(page);
            await until(() => asked.length === 1, 'the new version to be read');
            await quiet(page);
            assert.deepEqual(asked.map(a => a.request.text), ['The lights go out.']);
        });

        await t.test('switched to read as it is written, the first lines are asked for while the reply is still being written, and nothing twice', async () => {
            asked.length = 0;
            // the choice as its button in Settings makes it; the reply is written slowly enough to be looked at a few times
            await page.evaluate(() => { const s = SillyTavern.getContext().extensionSettings.doomsWorldEngine; s.voice = { ...s.voice, stream: true }; });
            const was = { delayMs: model.state.delayMs, chunk: model.state.chunk };
            Object.assign(model.state, { delayMs: 70, chunk: 4 });
            const LINES = ['The power comes back with a hum.', '"There," Mara says. "Told you."', 'She slides the folder across the table.', 'It is thinner than it should be.'];
            model.state.replies.push(`${LINES[0]}\n\n<say name="Mara" mood="neutral">${LINES[1]}</say>\n\n${LINES[2]}\n\n${LINES[3]}`);
            await page.fill('.dwe-ch-box', 'I wait.');
            await page.click('.dwe-ch-send');
            await until(() => asked.length >= 1, 'the first line to be asked for');
            assert.equal(await page.evaluate(() => document.body.dataset.generating === 'true'), true, 'the reply is still being written');
            await idle(page);
            // neighbouring lines in one voice go out as one piece, so how many pieces there are depends on when each look fell: the words are what count
            const words = () => asked.map(a => a.request.text).join(' ');
            await until(() => words().length >= LINES.join(' ').length, 'the rest of the reply to be read', 60000);
            await quiet(page);
            assert.equal(words(), LINES.join(' '), 'every line once, in order');
            assert.ok(asked.length >= 2, 'in more than one piece: it did not wait for the end');
            Object.assign(model.state, was);
            await page.evaluate(() => { const s = SillyTavern.getContext().extensionSettings.doomsWorldEngine; s.voice = { ...s.voice, stream: false }; });
        });

        await t.test('Google\'s voices go through SillyTavern\'s own route, with how the speaker talks put before the line', async () => {
            // a Google key in SillyTavern's own slot, as its API Connections screen would save it
            assert.equal((await ask('/api/secrets/write', { key: 'api_key_makersuite', value: 'AIza_test_never_sent', label: 'test' })).status, 200);
            await page.click('#dwe-d .dwe-d-button');
            await page.click('.dwe-d-menu [data-do="settings"]');
            await page.click(`${R}.dwe-set-row[data-section="voice"]`);
            await page.waitForFunction(() => /Connected\. SillyTavern has a Google AI Studio key/.test(document.querySelector('#dwe-root .dwe-voice-setting').textContent), null, { timeout: 15000 });
            await page.selectOption(`${R}[data-action="voice-narrator"]`, 'stock:Kore');
            await page.fill(`${R}[data-action="voice-narrator-note"]`, 'calm and unhurried');
            await page.locator(`${R}[data-action="voice-narrator-note"]`).blur();
            asked.length = 0;
            await page.click(`${R}[data-action="voice-hear-narrator"]`);
            await until(() => asked.length === 1, 'Google to be asked');
            assert.deepEqual({ ...asked[0], text: asked[0].text.slice(0, 44) }, { text: 'Say this calm and unhurried: The road is lon', voice: 'Kore', model: 'gemini-3.1-flash-tts-preview', api: 'makersuite' }, 'the fields SillyTavern\'s route reads: text, voice, model');
            await quiet(page);
        });

        assert.deepEqual(errors, [], 'no errors on the page');
    } finally {
        await browser.close();
        await st.stop();
        await model.close();
    }
});
