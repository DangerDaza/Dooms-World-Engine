/**
 * Portraits drawn by themselves, in a real browser over the stand-in
 * SillyTavern with a working chat (test/support/standIn.mjs): the switch
 * in Settings, and a Workshop character in the scene with no picture
 * getting one after a reply, with the line over the message box meanwhile
 * and the picture on their Cast View card after.
 *
 * The stand-in page knows nothing of pictures, so this test puts ComfyUI
 * in behind SillyTavern's own routes and serves the files back to the
 * page's <img>. No picture is ever asked of a real service, and the
 * "model" that writes an empty Appearance box is the test's own.
 * Skipped when Playwright isn't installed.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { serveStandIn, seedChapter, enterSeeded } from './support/standIn.mjs';
import { findChromium } from './support/realSt.mjs';

const chromium = findChromium();
const skip = !chromium && 'Playwright not installed';

const WORKFLOW = JSON.stringify({
    3: { class_type: 'KSampler', inputs: { seed: '%seed%', steps: '%steps%', cfg: '%scale%', sampler_name: '%sampler%', scheduler: '%scheduler%', denoise: 1, model: ['4', 0], positive: ['6', 0], negative: ['7', 0], latent_image: ['5', 0] } },
    4: { class_type: 'CheckpointLoaderSimple', inputs: { ckpt_name: 'moss.safetensors' } },
    5: { class_type: 'EmptyLatentImage', inputs: { width: '%width%', height: '%height%', batch_size: 1 } },
    6: { class_type: 'CLIPTextEncode', inputs: { text: '%prompt%', clip: ['4', 1] } },
    7: { class_type: 'CLIPTextEncode', inputs: { text: '%negative_prompt%', clip: ['4', 1] } },
    8: { class_type: 'VAEDecode', inputs: { samples: ['3', 0], vae: ['4', 2] } },
    9: { class_type: 'SaveImage', inputs: { filename_prefix: 'SillyTavern', images: ['8', 0] } },
});

const LOOK = 'an old man with a white beard, broad shoulders, a flour-white apron';
const CHARACTERS = [
    { id: 'char_jack0001', name: 'Jack', kind: 'player', appearance: 'A lean man of thirty, sandy hair, a patched grey coat.', portrait: 'dwe-portrait-char_jack0001-1.png', color: '#7fb4ff', created: 1, updated: 1 },
    { id: 'char_odoo0001', name: 'Odo', kind: 'npc', pronouns: 'he/him', description: 'The miller, old and kind.', loras: [{ name: 'odo_face', strength: 0.7 }], color: '#e0b070', created: 1, updated: 1 },
];
const reply = (mes) => ({ name: 'Narrator', is_user: false, is_system: false, mes, extra: {} });
const own = (mes) => ({ name: 'Jack', is_user: true, is_system: false, mes, extra: {} });
const IMAGES = { source: 'comfy', comfy: { workflow: 'Moss.json' }, portrait: { auto: true, style: 'oil portrait' } };

/** A browser on the stand-in with a chapter, ComfyUI behind SillyTavern's routes (`window.comfy`), and a model that writes a look (`window.looks`). */
async function open({ phone = false, images = IMAGES } = {}) {
    const server = await serveStandIn();
    const browser = await chromium.launch();
    const page = await browser.newPage(phone ? { viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 860 } });
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    await page.route('**/user/files/dwe-portrait-*', async (route) => {
        const name = decodeURIComponent(new URL(route.request().url()).pathname.split('/').pop());
        const data = await page.evaluate((n) => (window.pictures && window.pictures[n]) || null, name);
        if (!data) return route.fulfill({ status: 404, body: '' });
        return route.fulfill({ status: 200, contentType: 'image/webp', body: Buffer.from(data, 'base64') });
    });
    await page.goto(server.url);
    await page.waitForSelector('#dwe-menu-open');
    if (phone) await page.evaluate(() => document.body.classList.add('phone'));
    const ids = await seedChapter(page, { messages: [own('I knock at the mill.'), reply('Nobody answers.')], characters: CHARACTERS });
    await page.evaluate(({ images, WORKFLOW, LOOK }) => {
        settings.doomsWorldEngine = { ...settings.doomsWorldEngine, images, memory: { on: false } };
        const canvas = document.createElement('canvas');
        canvas.width = 64; canvas.height = 64;
        const g = canvas.getContext('2d');
        g.fillStyle = '#e0b070'; g.fillRect(0, 0, 64, 64);
        const png = canvas.toDataURL('image/png').split(',')[1];
        window.comfy = { workflows: { 'Moss.json': WORKFLOW }, asked: [], hold: null };
        window.holdPictures = () => { comfy.hold = new Promise((r) => { comfy.release = () => { comfy.hold = null; r(); }; }); };
        const before = window.fetch;
        window.fetch = async (url, opt = {}) => {
            const u = String(url);
            const body = () => JSON.parse(opt.body || '{}');
            if (u === '/api/sd/comfy/workflows') return new Response(JSON.stringify(Object.keys(comfy.workflows)));
            if (u === '/api/sd/comfy/workflow') return new Response(JSON.stringify(comfy.workflows[body().file_name] || '{}'));
            if (u === '/api/sd/comfy/ping') return new Response('');
            if (u === '/api/sd/comfy/generate') {
                comfy.asked.push(JSON.parse(body().prompt).prompt);
                if (comfy.hold) await comfy.hold;
                return new Response(JSON.stringify({ format: 'png', data: png }));
            }
            return before(url, opt);
        };
        window.looks = [];
        stctx.generateRaw = async (request) => {
            await new Promise(r => setTimeout(r, 30));
            if (!/You describe how a character looks/.test(request.systemPrompt || '')) return '{}';
            looks.push(request);
            return LOOK;
        };
    }, { images, WORKFLOW, LOOK });
    await enterSeeded(page);
    return { page, errors, ids, close: async () => { await browser.close(); server.close(); } };
}

const idle = (page) => page.waitForFunction(() => document.body.dataset.generating !== 'true' && !document.querySelector('.dwe-ch-send').hidden && !document.querySelector('.dwe-ch-busy'));
async function say(page, text, answer) {
    await page.evaluate((r) => { replies.push(r); }, answer);
    await page.fill('.dwe-ch-box', text);
    await page.click('.dwe-ch-send');
    await page.waitForFunction(() => document.body.dataset.generating === 'true');
    await idle(page);
}
const bar = (page) => page.evaluate(() => { const b = document.querySelector('.dwe-autoportrait-bar'); return b && !b.hidden ? b.innerText.replace(/\s+/g, ' ').trim() : ''; });
const odo = (page) => page.evaluate(() => JSON.parse(files['dwe-characters.json']).characters.find(c => c.name === 'Odo'));

test('a character in the scene with no picture gets one after a reply, and Cast View shows it', { skip }, async () => {
    const t = await open();
    const { page } = t;
    try {
        assert.equal(await page.locator('.dwe-cv-card:has-text("Odo") .dwe-cv-pic img').count(), 0);
        await page.evaluate(() => holdPictures());
        await say(page, 'I knock again, louder.', 'The door opens.\n\n<say name="Odo" mood="wary">"Who\'s there at this hour?"</say>');

        // Odo's Appearance box is empty: the model writes it, then it is drawn, and the line says so
        await page.waitForFunction(() => /Odo has no picture yet\. Drawing one/.test(document.querySelector('.dwe-autoportrait-bar').textContent), null, { timeout: 8000 });
        assert.match(await bar(page), /^Odo has no picture yet\. Drawing one: \d+ seconds so far\. Stop$/);
        const looks = await page.evaluate(() => looks);
        assert.equal(looks.length, 1);
        assert.match(looks[0].prompt, /The character: Odo \(he\/him\)/);
        const asked = await page.evaluate(() => comfy.asked);
        assert.equal(asked.length, 1, 'Jack has a picture: only Odo is drawn');
        assert.equal(asked[0]['6'].inputs.text, `oil portrait, ${LOOK}`);
        assert.deepEqual([asked[0]['5'].inputs.width, asked[0]['5'].inputs.height], [1024, 1024]);
        assert.deepEqual(Object.values(asked[0]).filter(n => n.class_type === 'LoraLoaderModelOnly').map(n => n.inputs.lora_name), ['odo_face.safetensors'], 'his own LoRAs');

        // Typed meanwhile is left alone
        await page.fill('.dwe-ch-box', 'I wait on the step');
        await page.evaluate(() => comfy.release());
        await page.waitForFunction(() => /Odo has a picture now/.test(document.querySelector('.dwe-autoportrait-bar').textContent), null, { timeout: 8000 });
        assert.equal(await page.inputValue('.dwe-ch-box'), 'I wait on the step');

        // Kept on him, with the Appearance the model wrote, and on his Cast View card
        const saved = await odo(page);
        assert.match(saved.portrait, /^dwe-portrait-char_odoo0001-\d+\.webp$/);
        assert.equal(saved.appearance, LOOK);
        assert.ok(await page.evaluate((n) => n in files, saved.portrait));
        await page.waitForFunction(() => [...document.querySelectorAll('.dwe-cv-card .dwe-cv-pic img')].some(img => /dwe-portrait-char_odoo0001-/.test(img.src) && img.complete && img.naturalWidth > 0), null, { timeout: 8000 });
        assert.match(await bar(page), /^Odo has a picture now\. Their Appearance box was empty, so the model wrote it first: it is on their page in the Workshop, to change if you like\. 1 LoRA went into it\./);

        // The next reply draws nobody
        await page.fill('.dwe-ch-box', '');
        await say(page, 'I step in.', 'The kitchen is warm.\n\n<say name="Odo">"Sit."</say>');
        await page.waitForTimeout(3600);
        assert.equal(await page.evaluate(() => comfy.asked.length), 1);
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});

test('the switch in Settings starts off, and nothing is drawn while it is', { skip }, async () => {
    const t = await open({ images: { source: 'comfy', comfy: { workflow: 'Moss.json' } } });
    const { page } = t;
    const R = '#dwe-root ';
    const box = `${R}[data-image-choice="portrait.auto"]`;
    try {
        await say(page, 'I knock again, louder.', 'The door opens.\n\n<say name="Odo">"Who\'s there?"</say>');
        await page.waitForTimeout(3600);
        assert.equal(await page.evaluate(() => comfy.asked.length + looks.length), 0, 'nothing is drawn unasked');
        assert.equal(await bar(page), '');

        await page.click('#dwe-d .dwe-d-button');
        await page.click('.dwe-d-menu [data-do="settings"]');
        await page.click(`${R}.dwe-set-row[data-section="images"]`);
        await page.waitForSelector(box);
        assert.equal(await page.isChecked(box), false);
        await page.check(box);
        assert.equal(await page.evaluate(() => settings.doomsWorldEngine.images.portrait.auto), true);
        assert.equal(await page.isChecked(box), true);
        await page.fill(`${R}[data-image-choice="portrait.style"]`, 'oil portrait');
        await page.click(`${R}[data-image-choice="portrait.negative"]`);
        assert.equal(await page.isChecked(box), true, 'leaving another box does not redraw the switch');
        assert.deepEqual(await page.evaluate(() => settings.doomsWorldEngine.images.portrait), { size: 'square', style: 'oil portrait', negative: '', loras: [], auto: true });
        await page.uncheck(box);
        assert.equal(await page.evaluate(() => settings.doomsWorldEngine.images.portrait.auto), false);
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});
