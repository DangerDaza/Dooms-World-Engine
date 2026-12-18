/**
 * Portraits drawn by themselves inside a real SillyTavern, with a
 * stand-in model and a stand-in ComfyUI on the same machine (no picture is
 * ever asked of anything real). Skipped unless a SillyTavern is at hand
 * (set DWE_ST_DIR; test/support/realSt.mjs says how to get one).
 *
 * What only a real SillyTavern shows: that after a real reply the
 * characters in the scene with no picture are found, an empty Appearance
 * box is written by the model through SillyTavern's own quiet request,
 * the picture is asked of ComfyUI through SillyTavern's own routes with
 * the character's LoRAs, its file lands in SillyTavern's user files, the
 * character library on disk carries it, and Cast View shows it, while the
 * narrator's own replies are asked for exactly as before.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import zlib from 'node:zlib';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { makeMockModel } from './support/mockModel.mjs';
import { startSillyTavern, openSillyTavern, findChromium, wanted, ROOT } from './support/realSt.mjs';

const chromium = findChromium();
const skip = !chromium ? 'Playwright not installed' : !wanted() ? 'no SillyTavern to test in (set DWE_ST_DIR)' : false;
const SCALE = Number(process.env.DWE_SHOT_SCALE) || 1;

const R = '#dwe-root ';
const shot = (page, name) => page.screenshot({ path: path.join(ROOT, 'test', `out-autoportraits-${name}.png`) });

/** A plain picture of one colour as a PNG: what the stand-in ComfyUI draws. */
function plainPng(width, height, [r, g, b]) {
    const table = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
    const crc = (buf) => { let c = 0xffffffff; for (const byte of buf) c = table[(c ^ byte) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
    const part = (type, data) => {
        const head = Buffer.alloc(8); head.writeUInt32BE(data.length, 0); head.write(type, 4, 'latin1');
        const tail = Buffer.alloc(4); tail.writeUInt32BE(crc(Buffer.concat([head.subarray(4), data])), 0);
        return Buffer.concat([head, data, tail]);
    };
    const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4); ihdr[8] = 8; ihdr[9] = 2;
    const line = Buffer.concat([Buffer.from([0]), Buffer.alloc(width * 3, Buffer.from([r, g, b]))]);
    return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), part('IHDR', ihdr), part('IDAT', zlib.deflateSync(Buffer.concat(Array.from({ length: height }, () => line)))), part('IEND', Buffer.alloc(0))]);
}
const PNG = plainPng(256, 256, [224, 176, 112]);

const WORKFLOW = JSON.stringify({
    3: { class_type: 'KSampler', inputs: { seed: '%seed%', steps: '%steps%', cfg: '%scale%', sampler_name: '%sampler%', scheduler: '%scheduler%', denoise: 1, model: ['4', 0], positive: ['6', 0], negative: ['7', 0], latent_image: ['5', 0] } },
    4: { class_type: 'CheckpointLoaderSimple', inputs: { ckpt_name: 'example.safetensors' } },
    5: { class_type: 'EmptyLatentImage', inputs: { width: '%width%', height: '%height%', batch_size: 1 } },
    6: { class_type: 'CLIPTextEncode', inputs: { text: '%prompt%', clip: ['4', 1] } },
    7: { class_type: 'CLIPTextEncode', inputs: { text: '%negative_prompt%', clip: ['4', 1] } },
    8: { class_type: 'VAEDecode', inputs: { samples: ['3', 0], vae: ['4', 2] } },
    9: { class_type: 'SaveImage', inputs: { filename_prefix: 'SillyTavern', images: ['8', 0] } },
});

/** ComfyUI as far as SillyTavern's server asks it. Every workflow it is sent is kept in `prompts`. */
function startComfy() {
    const prompts = [];
    const server = http.createServer((req, res) => {
        const url = new URL(req.url, 'http://comfy');
        const json = (body, status = 200) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)); };
        if (url.pathname === '/system_stats') return json({ system: { os: 'stand-in' } });
        if (url.pathname === '/object_info') return json({ CheckpointLoaderSimple: { input: { required: { ckpt_name: [['example.safetensors']] } } }, KSampler: { input: { required: { sampler_name: [['euler']], scheduler: [['normal']] } } } });
        if (req.method === 'POST' && url.pathname === '/prompt') {
            let body = '';
            req.on('data', (c) => { body += c; });
            req.on('end', () => {
                let graph = null;
                try { graph = JSON.parse(body).prompt; } catch { /* not a request ComfyUI could read */ }
                if (!graph || typeof graph !== 'object') return json({ error: { message: 'invalid prompt' } }, 400);
                prompts.push(graph);
                return json({ prompt_id: `p${prompts.length}` });
            });
            return undefined;
        }
        if (url.pathname.startsWith('/history/')) {
            const id = url.pathname.split('/').pop();
            return json({ [id]: { status: { status_str: 'success', completed: true, messages: [] }, outputs: { 9: { images: [{ filename: 'stand-in_00001_.png', subfolder: '', type: 'output' }] } } } });
        }
        if (url.pathname === '/view') { res.writeHead(200, { 'Content-Type': 'image/png' }); return res.end(PNG); }
        if (url.pathname === '/interrupt') return json({});
        res.writeHead(404);
        return res.end();
    });
    return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ url: `http://127.0.0.1:${server.address().port}`, prompts, close: () => new Promise(r => server.close(r)) })));
}

/** Jack plays and has an Appearance; Mara has none; neither has a picture. */
const LIBRARY = {
    version: 1,
    attributes: [],
    characters: [
        { id: 'char_jack0001', name: 'Jack', kind: 'player', color: '#7fb4ff', appearance: 'A lean man of thirty, sandy hair, a patched grey jacket.', loras: [{ name: 'jack_face', strength: 0.8 }], created: 1, updated: 1 },
        { id: 'char_mara0001', name: 'Mara', kind: 'npc', color: '#e0707c', pronouns: 'she/her', description: 'A fixer on the docks who owes nobody.', loras: [{ name: 'mara_face', strength: 0.7 }], created: 1, updated: 1 },
    ],
};
const OPENING = 'The rain has not stopped in nine days. One lamp lights the loading dock.';
const LOOK = 'a tall woman of forty, short grey hair, a long red wool coat, a scar across one eyebrow';

const until = async (check, what, ms = 30000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) { if (await check()) return; await new Promise(r => setTimeout(r, 50)); }
    throw new Error(`Timed out waiting for ${what}`);
};
const idle = (page) => page.waitForFunction(() => document.body.dataset.generating !== 'true' && !document.querySelector('.dwe-ch-busy') && !document.querySelector('.dwe-ch-send').hidden, null, { timeout: 60000 });

test('portraits drawn by themselves in a real SillyTavern', { skip, timeout: 600000 }, async () => {
    const model = await makeMockModel({ delayMs: 15, chunk: 8 });
    const comfy = await startComfy();
    const st = await startSillyTavern({ modelUrl: model.url, settings: (s) => {
        s.extension_settings = { ...s.extension_settings, doomsWorldEngine: { images: { source: 'comfy', comfy: { url: comfy.url, workflow: 'DWE portraits.json' }, portrait: { auto: true, style: 'oil portrait', negative: 'text, watermark' } } } };
    } });
    const user = path.join(st.dataRoot, 'default-user');
    const files = path.join(user, 'user', 'files');
    await mkdir(files, { recursive: true });
    await writeFile(path.join(files, 'dwe-characters.json'), JSON.stringify(LIBRARY));
    await mkdir(path.join(user, 'user', 'workflows'), { recursive: true });
    await writeFile(path.join(user, 'user', 'workflows', 'DWE portraits.json'), WORKFLOW);
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: SCALE });
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    const library = async () => JSON.parse(await readFile(path.join(files, 'dwe-characters.json'), 'utf8'));
    const portraits = async () => (await readdir(files)).filter(n => n.startsWith('dwe-portrait-')).sort();

    try {
        await openSillyTavern(page, st.url);
        await page.evaluate(() => document.getElementById('dwe-menu-open').click());
        await page.waitForSelector('#dwe-root');
        for (const [button, name] of [['+ New world', 'Night City'], ['+ New campaign', 'Escrow'], ['+ New story', 'Jack']]) {
            await page.click(`${R}>> text=${button}`);
            await page.fill(`${R}.dwe-input`, name);
            if (button === '+ New story') await page.click(`${R}button[value=only]`); else await page.keyboard.press('Enter');
            await page.click(`${R}.dwe-item-open:has-text("${name}")`);
        }
        await page.click(`${R}>> text=+ Start chapter`);
        await page.waitForSelector('form[data-action=chapter-start]');
        await page.fill('input[name=title]', 'The deal');
        await page.fill('textarea[name=opening]', OPENING);
        await page.check('form[data-action=chapter-start] input[name=players][value=char_jack0001]');
        await page.click(`${R}>> text=Start chapter`);
        await page.waitForSelector('.dwe-chapter', { timeout: 30000 });
        await idle(page);
        await page.waitForTimeout(3600);
        assert.equal(comfy.prompts.length, 0, 'opening a chapter draws nothing: only a reply does');

        // A reply in which Mara speaks
        model.state.lookReplies.push(LOOK);
        model.state.replies.push('A figure steps out of the dark.\n\n<say name="Mara" mood="annoyance">"You\'re late, Jack."</say>');
        await page.fill('.dwe-ch-box', 'I wait under the lamp.');
        await page.click('.dwe-ch-send');
        await until(() => model.state.requests.length > 0, 'the narrator to be asked');
        await until(() => model.state.open === 0, 'the reply to be written');
        await idle(page);

        // Mara first: her Appearance is written by the model, then she is drawn, then Jack, the player
        await until(async () => (await library()).characters.every(c => c.portrait), 'both pictures to be kept', 60000);
        assert.equal(model.state.lookRequests.length, 1, 'only Mara\'s box was empty');
        const asked = model.textOf(model.state.lookRequests[0]);
        assert.match(asked, /The character: Mara \(she\/her\)/);
        assert.match(asked, /A fixer on the docks who owes nobody\./);
        assert.ok(!/\{\{user\}\}|<USER>/.test(asked));
        assert.equal(model.state.requests.length, 1, 'the narrator was asked once, as ever');

        assert.equal(comfy.prompts.length, 2);
        const [maraGraph, jackGraph] = comfy.prompts;
        assert.equal(maraGraph[6].inputs.text, `oil portrait, ${LOOK}`);
        assert.equal(maraGraph[7].inputs.text, 'text, watermark');
        assert.deepEqual([maraGraph[5].inputs.width, maraGraph[5].inputs.height], [1024, 1024]);
        const lorasOf = (graph) => Object.keys(graph).filter(k => k.startsWith('dwe_lora')).map(k => graph[k].inputs.lora_name);
        assert.deepEqual(lorasOf(maraGraph), ['mara_face.safetensors']);
        assert.equal(jackGraph[6].inputs.text, 'oil portrait, A lean man of thirty, sandy hair, a patched grey jacket.');
        assert.deepEqual(lorasOf(jackGraph), ['jack_face.safetensors']);

        // Kept in SillyTavern's user files and on each character, with the Appearance the model wrote
        const kept = await library();
        const mara = kept.characters.find(c => c.id === 'char_mara0001');
        const jack = kept.characters.find(c => c.id === 'char_jack0001');
        assert.match(mara.portrait, /^dwe-portrait-char_mara0001-\d+\.webp$/);
        assert.match(jack.portrait, /^dwe-portrait-char_jack0001-\d+\.webp$/);
        assert.equal(mara.appearance, LOOK);
        assert.deepEqual(await portraits(), [jack.portrait, mara.portrait].sort());

        // On Mara's Cast View card, served back by SillyTavern
        await page.waitForFunction(() => [...document.querySelectorAll('#dwe-root .dwe-cv-card .dwe-cv-pic img')].some(img => /dwe-portrait-char_mara0001-/.test(img.src) && img.complete && img.naturalWidth > 0), null, { timeout: 30000 });
        await page.waitForFunction(() => /Jack has a picture now/.test(document.querySelector('.dwe-autoportrait-bar').textContent), null, { timeout: 30000 });
        await shot(page, 'drawn');

        // The next reply draws nobody, and the narrator's request carries nothing new
        model.state.replies.push('She waves you inside.');
        await page.fill('.dwe-ch-box', 'I follow her.');
        await page.click('.dwe-ch-send');
        await until(() => model.state.requests.length > 1, 'the narrator to be asked again');
        await until(() => model.state.open === 0, 'the reply to be written');
        await idle(page);
        await page.waitForTimeout(4500);
        assert.equal(comfy.prompts.length, 2);
        assert.ok(!JSON.stringify(model.state.requests.at(-1)).includes('dwe-portrait-'), 'nothing of a picture is sent to the narrator');
        assert.deepEqual(errors, []);
    } finally {
        await browser.close();
        await st.stop();
        await comfy.close();
        await model.close();
    }
});
