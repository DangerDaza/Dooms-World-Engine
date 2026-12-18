/**
 * Image generation inside a real SillyTavern, with a stand-in ComfyUI on
 * the same machine (no picture is ever asked of anything real).
 *
 * What only a real SillyTavern shows: that its own ComfyUI routes take
 * what the Image generation page sends them (a workflow kept in its own
 * store under a name, one read back, ComfyUI asked whether it is up and
 * for a picture), that what reaches ComfyUI is the workflow filled in
 * with the character's Appearance and LoRAs, and that SillyTavern's own
 * Image Generation extension, asked the way its /sd command is, draws at
 * the size chosen here, posts nothing, and has its own copy of the
 * picture removed once we hold it. And that "Copy DES's image settings"
 * finds Doom's Enhancement Suite's settings in SillyTavern's own settings
 * file, under whatever name its folder has, reads the workflow DES uses
 * through SillyTavern's own store, and leaves the page able to draw with
 * it: a workflow written DES's way is filled the way DES fills it.
 *
 * Skipped unless a SillyTavern is at hand: set DWE_ST_DIR to an installed
 * copy (test/support/realSt.mjs says how to get one). DWE_SHOT_SCALE=2
 * saves sharper pictures (test/out-images-….png).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { makeMockModel } from './support/mockModel.mjs';
import { startSillyTavern, openSillyTavern, findChromium, wanted, ROOT } from './support/realSt.mjs';

const chromium = findChromium();
const skip = !chromium ? 'Playwright not installed' : !wanted() ? 'no SillyTavern to test in (set DWE_ST_DIR)' : false;
const SCALE = Number(process.env.DWE_SHOT_SCALE) || 1;

const R = '#dwe-root ';
const choice = (name) => `${R}[data-image-choice="${name}"]`;
const shot = (page, name) => page.screenshot({ path: path.join(ROOT, 'test', `out-images-${name}.png`) });

/** One pixel, as a PNG: the picture the stand-in ComfyUI makes. */
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

/** A workflow as ComfyUI exports it for its API, which names its own model. */
const WORKFLOW = JSON.stringify({
    3: { class_type: 'KSampler', inputs: { seed: '%seed%', steps: '%steps%', cfg: '%scale%', sampler_name: '%sampler%', scheduler: '%scheduler%', denoise: 1, model: ['4', 0], positive: ['6', 0], negative: ['7', 0], latent_image: ['5', 0] } },
    4: { class_type: 'CheckpointLoaderSimple', inputs: { ckpt_name: 'example.safetensors' } },
    5: { class_type: 'EmptyLatentImage', inputs: { width: '%width%', height: '%height%', batch_size: 1 } },
    6: { class_type: 'CLIPTextEncode', inputs: { text: '%prompt%', clip: ['4', 1] } },
    7: { class_type: 'CLIPTextEncode', inputs: { text: '%negative_prompt%', clip: ['4', 1] } },
    8: { class_type: 'VAEDecode', inputs: { samples: ['3', 0], vae: ['4', 2] } },
    9: { class_type: 'SaveImage', inputs: { filename_prefix: 'SillyTavern', images: ['8', 0] } },
}, null, 2);

/**
 * A workflow as one made for DES is written: it names its own model, text encoder and VAE, has the prompt inside a
 * longer piece of text, and a file name with a word of ComfyUI's own between percent signs.
 */
const DES_WORKFLOW = JSON.stringify({
    1: { class_type: 'UNETLoader', inputs: { unet_name: 'moss_image.safetensors', weight_dtype: 'default' } },
    2: { class_type: 'CLIPLoader', inputs: { clip_name: 'big_text_encoder.safetensors', type: 'flux2' } },
    3: { class_type: 'VAELoader', inputs: { vae_name: 'small-vae.safetensors' } },
    5: { class_type: 'CLIPTextEncode', inputs: { text: 'Anime illustration, %prompt%, clean line art', clip: ['2', 0] } },
    6: { class_type: 'CLIPTextEncode', inputs: { text: '%negative_prompt%', clip: ['2', 0] } },
    7: { class_type: 'EmptyLatentImage', inputs: { width: '%width%', height: '%height%', batch_size: 1 } },
    8: { class_type: 'KSampler', inputs: { seed: '%seed%', steps: '%steps%', cfg: '%scale%', sampler_name: '%sampler%', scheduler: '%scheduler%', denoise: 1, model: ['1', 0], positive: ['5', 0], negative: ['6', 0], latent_image: ['7', 0] } },
    9: { class_type: 'VAEDecode', inputs: { samples: ['8', 0], vae: ['3', 0] } },
    10: { class_type: 'SaveImage', inputs: { filename_prefix: 'DES/%year%/scene', images: ['9', 0] } },
}, null, 2);

/** The name DES's folder has in this SillyTavern: its settings are kept under it, and found by what they hold. */
const DES_KEY = 'colored-dialogues';

/** What DES's Long Shot build keeps, as far as pictures go: a ComfyUI setup whose workflow names its own model, so the model boxes are empty. */
const desSettings = (comfyUrl) => ({
    userCharacters: {},
    characterInjection: { Mara: { description: 'A fixer.' } },
    characterLoras: { Mara: 'des_mara:0.5' },
    knownCharacters: { Mara: {} },
    characterColors: {},
    imageGen: {
        v: 1, source: 'comfy', apiKey: 'sk-should-never-travel',
        comfy: { url: comfyUrl, workflow: 'DES Scene Moss.json', steps: 8, cfg: 1, sampler: 'er_sde', scheduler: 'simple', model: '', clip: '', vae: '', timeoutSec: 300 },
        portraits: { mode: 'only_missing', size: 'square', preamble: 'moss style', negative: 'blurry', notify: true, loras: [{ name: 'moss_style', strength: 0.6 }] },
        places: { size: 'landscape', preamble: 'wide establishing shot', negative: '', auto: true },
    },
    scenePictures: { enabled: true, every: 4, window: 14, size: 'landscape', preamble: 'cinematic', negative: '', guide: 'Short tags.' },
});

/**
 * ComfyUI as far as SillyTavern's server asks it: whether it is up, what
 * it can load, a workflow to run, how that went, and the picture. Every
 * workflow it is sent is kept in `prompts`, as ComfyUI would get it.
 */
function startComfy() {
    const prompts = [];
    const server = http.createServer((req, res) => {
        const url = new URL(req.url, 'http://comfy');
        const json = (body, status = 200) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)); };
        if (url.pathname === '/system_stats') return json({ system: { os: 'stand-in' } });
        if (url.pathname === '/object_info') {
            return json({
                CheckpointLoaderSimple: { input: { required: { ckpt_name: [['example.safetensors']] } } },
                UNETLoader: { input: { required: { unet_name: [[]] } } },
                VAELoader: { input: { required: { vae_name: [[]] } } },
                KSampler: { input: { required: { sampler_name: [['euler', 'dpmpp_2m']], scheduler: [['normal', 'karras']] } } },
            });
        }
        if (req.method === 'POST' && url.pathname === '/prompt') {
            let body = '';
            req.on('data', (c) => { body += c; });
            req.on('end', () => {
                let graph = null;
                try { graph = JSON.parse(body).prompt; } catch { /* not a request ComfyUI could read */ }
                if (!graph || typeof graph !== 'object') return json({ error: { message: 'invalid prompt' } }, 400);
                prompts.push(graph);
                json({ prompt_id: `p${prompts.length}` });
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

/** Every file under a folder, as paths from it. */
async function filesUnder(dir, at = '') {
    const out = [];
    for (const e of await readdir(path.join(dir, at), { withFileTypes: true }).catch(() => [])) {
        if (e.isDirectory()) out.push(...await filesUnder(dir, path.join(at, e.name)));
        else out.push(path.join(at, e.name));
    }
    return out;
}

test('image generation in a real SillyTavern', { skip, timeout: 600000 }, async (t) => {
    const model = await makeMockModel({ delayMs: 15, chunk: 6 });
    const comfy = await startComfy();
    // SillyTavern's own Image Generation extension, set to the stand-in ComfyUI with the workflow SillyTavern ships.
    const st = await startSillyTavern({ modelUrl: model.url, settings: (s) => {
        s.extension_settings = { ...s.extension_settings, sd: { ...(s.extension_settings || {}).sd, source: 'comfy', comfy_type: 'standard', comfy_url: comfy.url, comfy_workflow: 'Default_Comfy_Workflow.json', model: 'example.safetensors', sampler: 'euler', scheduler: 'normal', prompt_prefix: 'best quality', negative_prompt: 'lowres', steps: 12, scale: 5, width: 512, height: 512 } };
        // Doom's Enhancement Suite was used in this SillyTavern: its settings are in the same file, under its folder's name.
        s.extension_settings[DES_KEY] = desSettings(comfy.url);
    } });
    // The workflow DES uses is one of SillyTavern's own, in its workflows folder.
    await mkdir(path.join(st.dataRoot, 'default-user', 'user', 'workflows'), { recursive: true });
    await writeFile(path.join(st.dataRoot, 'default-user', 'user', 'workflows', 'DES Scene Moss.json'), DES_WORKFLOW);
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: SCALE });
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    const user = path.join(st.dataRoot, 'default-user');
    const library = async () => JSON.parse(await readFile(path.join(user, 'user', 'files', 'dwe-characters.json'), 'utf8'));
    const kept = () => page.evaluate(() => SillyTavern.getContext().extensionSettings.doomsWorldEngine.images || null);
    const toImages = async () => {    // Settings is a list of sections: the D button's "Settings", then the row of "Image generation"
        await page.click('#dwe-d .dwe-d-button');
        await page.click('.dwe-d-menu [data-do="settings"]');
        await page.click(`${R}.dwe-set-row[data-section="images"]`);
        await page.waitForSelector(`${R}.dwe-settings[data-chosen] .dwe-set-pane[data-pane="images"]`);
    };
    const toMara = async () => {
        await page.click('#dwe-d .dwe-d-button');
        await page.click('.dwe-d-menu [data-do="workshop"]');
        await page.click(`${R}.dwe-item-open:has-text("Mara")`);
        await page.waitForSelector(`${R}form.dwe-sheet [data-image-part=portrait]`);
    };
    try {
        await openSillyTavern(page, st.url);
        await page.evaluate(() => document.getElementById('dwe-menu-open').click());
        await page.waitForSelector('#dwe-root');
        // a character with a look and a LoRA, through the app's own screens
        await page.click(`${R}.dwe-tab:has-text("Characters")`);
        await page.click(`${R}>> text=+ New NPC`);
        await page.fill(`${R}.dwe-input`, 'Mara');
        await page.keyboard.press('Enter');
        await page.waitForSelector(`${R}form.dwe-sheet`);
        await page.fill(`${R}form.dwe-sheet textarea[name=description]`, 'A fixer who has never once been early.');
        await page.fill(`${R}form.dwe-sheet textarea[name=appearance]`, 'lean woman, dark red hair cut to the jaw, long charcoal coat');
        await page.fill(`${R}form.dwe-sheet textarea[name=loras]`, 'mara_face:0.8');
        await page.click(`${R}form.dwe-sheet button[type=submit]`);
        await page.waitForSelector(`${R}.dwe-saved`);
        assert.deepEqual((await library()).characters[0].loras, [{ name: 'mara_face', strength: 0.8 }], 'the LoRAs box is saved with the sheet');

        await t.test('SillyTavern\'s own Image Generation is found as it is set, and Test says so without a picture', async () => {
            assert.match(await page.innerText(`${R}.dwe-image-from`), /Pictures: SillyTavern's Image Generation \(ComfyUI\)\./, 'a character\'s page says where pictures come from');
            await toImages();
            assert.match(await page.innerText(`${R}[data-image-part=status]`), /Pictures come from SillyTavern's Image Generation, which is set to ComfyUI\./);
            await page.click(`${R}[data-action=images-test]`);
            await page.waitForSelector(`${R}.dwe-images-result.dwe-setting-good`);
            assert.equal(comfy.prompts.length, 0);

            // SillyTavern's own look stays off the page: no shadow on its words, our own boxes
            const looks = await page.evaluate(() => {
                const q = (s) => document.querySelector(`#dwe-root .dwe-images ${s}`);
                return { shadow: getComputedStyle(q('.dwe-h2')).textShadow, tall: Math.round(q('select.dwe-input').getBoundingClientRect().height) >= 36, radio: getComputedStyle(q('input[type=radio]')).display !== 'none' };
            });
            assert.deepEqual(looks, { shadow: 'none', tall: true, radio: true });
            await shot(page, 'page-sillytavern');
        });

        await t.test('a picture asked of SillyTavern\'s extension is drawn at the size chosen here, posted nowhere, and its own copy removed', async () => {
            await page.selectOption(choice('portrait.size'), 'tall');
            await page.fill(choice('portrait.negative'), 'text, watermark');
            await page.fill(choice('portrait.style'), 'portrait, soft light');
            await page.click(`${R}.dwe-h2 >> nth=0`);    // the last box is left, and so kept
            await page.waitForFunction(() => (SillyTavern.getContext().extensionSettings.doomsWorldEngine.images || { portrait: {} }).portrait.style === 'portrait, soft light');
            const before = await page.evaluate(() => { const sd = SillyTavern.getContext().extensionSettings.sd; return { width: sd.width, height: sd.height, source: sd.source }; });
            const posted = () => page.evaluate(() => SillyTavern.getContext().chat.map(m => `${m.name}: ${String(m.mes).slice(0, 40)}${m.extra && (m.extra.image || m.extra.media) ? ' [picture]' : ''}`));
            const chatBefore = await posted();    // SillyTavern's own welcome, when no chat is open

            await toMara();
            await page.click(`${R}[data-action=portrait-make]`);
            await page.waitForSelector(`${R}.dwe-image-made img`, { timeout: 60000 });
            assert.equal(comfy.prompts.length, 1, 'SillyTavern\'s extension asked its ComfyUI once');
            const graph = comfy.prompts[0];
            assert.match(graph[6].inputs.text, /portrait, soft light, lean woman, dark red hair cut to the jaw, long charcoal coat/, 'our style words and the Appearance box reached the prompt');
            assert.match(graph[6].inputs.text, /best quality/, 'with the extension\'s own prompt prefix, which is its to add');
            assert.match(graph[7].inputs.text, /text, watermark/);
            assert.deepEqual([graph[5].inputs.width, graph[5].inputs.height], [864, 1536], 'the size chosen on our page, for this picture');
            assert.equal(graph[4].inputs.ckpt_name, 'example.safetensors', 'the extension\'s own model');
            assert.ok(!Object.keys(graph).some(k => k.startsWith('dwe_lora')), 'SillyTavern\'s extension takes no LoRAs from us');
            assert.match(await page.innerText(`${R}.dwe-image-made figcaption`), /1 LoRA was left out: LoRAs are only used when pictures come from ComfyUI\./);

            // its own settings are as they were, nothing was posted, and its copy of the picture is gone
            const after = await page.evaluate(() => { const sd = SillyTavern.getContext().extensionSettings.sd; return { width: sd.width, height: sd.height, source: sd.source }; });
            assert.deepEqual(after, before, 'the extension\'s own size is put back');
            assert.deepEqual(await posted(), chatBefore, 'nothing is posted to a chat');
            let left = ['?'];
            for (let i = 0; i < 40 && left.length; i++) { left = (await filesUnder(path.join(user, 'user', 'images'))).filter(n => /\.(png|jpe?g|webp)$/i.test(n)); if (left.length) await new Promise(r => setTimeout(r, 100)); }
            assert.deepEqual(left, [], 'SillyTavern\'s copy is not left lying in its images folder');
            assert.equal((await library()).characters[0].portrait || '', '', 'and the picture is not the character\'s until it is used');
            await shot(page, 'made-by-sillytavern');

            await page.click(`${R}[data-action=portrait-keep]`);
            await page.waitForSelector(`${R}form.dwe-sheet img.dwe-portrait`);
            const mara = (await library()).characters[0];
            assert.match(mara.portrait, /^dwe-portrait-char_[A-Za-z0-9]+-\d+\.(webp|png)$/);
            assert.ok((await readdir(path.join(user, 'user', 'files'))).includes(mara.portrait), 'used: it is a file of the character\'s, in SillyTavern\'s user files');
        });

        await t.test('ComfyUI as the source: a workflow pasted into SillyTavern\'s own store, tested, and filled in with the character\'s look and LoRAs', async () => {
            await toImages();
            await page.check(`${R}[data-image-choice=source][value=comfy]`);
            await page.waitForSelector(`${R}.dwe-images-comfy`);
            // SillyTavern's own list arrives by itself, the workflow it ships among them
            await page.waitForSelector(`${choice('comfy.workflow')} option[value="Default_Comfy_Workflow.json"]`, { state: 'attached' });
            await page.fill(choice('comfy.url'), `${comfy.url}/`);
            await page.click(`${R}[data-action=images-test]`);    // pressed straight from the box: the address is kept and the press is not lost
            await page.waitForSelector(`${R}.dwe-images-result`);
            assert.match(await page.innerText(`${R}.dwe-images-result`), /ComfyUI answered at http:\/\/127\.0\.0\.1:\d+\. Now choose a workflow\./);
            assert.equal((await kept()).comfy.url, comfy.url);

            // The workflow SillyTavern ships asks for a model by name: Test says which box to fill
            await page.selectOption(choice('comfy.workflow'), 'Default_Comfy_Workflow.json');
            await page.click(`${R}[data-action=images-test]`);
            await page.waitForFunction(() => /is not ready/.test((document.querySelector('#dwe-root .dwe-images-result') || {}).textContent || ''));
            assert.match(await page.innerText(`${R}.dwe-images-result`), /It asks for %model%: fill in the matching box on the Image generation page\./);

            // Pasted: kept by SillyTavern's own route in its own folder, and chosen
            await page.click(`${R}[data-action=images-paste-open]`);
            await page.fill(`${R}.dwe-images-paste-form [name=name]`, 'DWE portraits');
            await page.fill(`${R}.dwe-images-paste-form [name=workflow]`, WORKFLOW);
            await page.click(`${R}.dwe-images-paste-form button[type=submit]`);
            await page.waitForFunction(() => !document.querySelector('#dwe-root .dwe-images-paste-form'));
            assert.equal(await page.inputValue(choice('comfy.workflow')), 'DWE portraits.json');
            assert.deepEqual(JSON.parse(await readFile(path.join(user, 'user', 'workflows', 'DWE portraits.json'), 'utf8')), JSON.parse(WORKFLOW));
            // The same name again: refused, and SillyTavern's file is as it was
            await page.click(`${R}[data-action=images-paste-open]`);
            await page.fill(`${R}.dwe-images-paste-form [name=name]`, 'dwe PORTRAITS');
            await page.fill(`${R}.dwe-images-paste-form [name=workflow]`, WORKFLOW.replace('example.safetensors', 'other.safetensors'));
            await page.click(`${R}.dwe-images-paste-form button[type=submit]`);
            await page.waitForSelector(`${R}.dwe-images-paste-form .dwe-error`);
            assert.match(await page.innerText(`${R}.dwe-images-paste-form .dwe-error`), /already keeps a workflow called "dwe PORTRAITS"/);
            assert.ok((await readFile(path.join(user, 'user', 'workflows', 'DWE portraits.json'), 'utf8')).includes('example.safetensors'));
            await page.click(`${R}[data-action=images-paste-cancel]`);

            await page.click(`${R}[data-action=images-test]`);
            await page.waitForFunction(() => /is ready/.test((document.querySelector('#dwe-root .dwe-images-result') || {}).textContent || ''));
            assert.match(await page.innerText(`${R}[data-image-part=status]`), /with the workflow "DWE portraits\.json"\./);
            await page.fill(choice('portrait.loras'), 'painterly_style:0.5');
            await page.click(`${R}.dwe-h2 >> nth=0`);
            await shot(page, 'page-comfy');

            // A test picture: asked of ComfyUI through SillyTavern, shown, and kept nowhere
            const asked = comfy.prompts.length;
            const files = (await readdir(path.join(user, 'user', 'files'))).length;
            await page.click(`${R}[data-action=images-sample]`);
            await page.waitForSelector(`${R}.dwe-images-preview img`, { timeout: 60000 });
            assert.equal(comfy.prompts.length, asked + 1);
            assert.match(await page.innerText(`${R}.dwe-images-preview figcaption`), /1 LoRA went into it\./);
            assert.equal((await readdir(path.join(user, 'user', 'files'))).length, files, 'a test picture is not kept');

            // The character's picture: the workflow as ComfyUI got it
            await toMara();
            assert.match(await page.innerText(`${R}.dwe-image-from`), /Pictures: ComfyUI, workflow "DWE portraits\.json"\./);
            const old = (await library()).characters[0].portrait;
            await page.click(`${R}[data-action=portrait-make]`);
            await page.waitForSelector(`${R}.dwe-image-made img`, { timeout: 60000 });
            const graph = comfy.prompts.at(-1);
            assert.equal(graph[6].inputs.text, 'portrait, soft light, lean woman, dark red hair cut to the jaw, long charcoal coat');
            assert.equal(graph[7].inputs.text, 'text, watermark');
            assert.deepEqual([graph[5].inputs.width, graph[5].inputs.height, graph[3].inputs.steps, graph[3].inputs.cfg, graph[3].inputs.sampler_name, graph[3].inputs.scheduler], [864, 1536, 25, 7, 'euler', 'normal']);
            assert.ok(Number.isInteger(graph[3].inputs.seed) && graph[3].inputs.seed >= 0, 'a seed of its own');
            assert.deepEqual(graph.dwe_lora_1.inputs, { model: ['4', 0], lora_name: 'mara_face.safetensors', strength_model: 0.8 }, 'the character\'s own LoRA first');
            assert.deepEqual(graph.dwe_lora_2.inputs, { model: ['dwe_lora_1', 0], lora_name: 'painterly_style.safetensors', strength_model: 0.5 }, 'then the one every portrait gets');
            assert.deepEqual(graph[3].inputs.model, ['dwe_lora_2', 0], 'and the sampler draws through both');
            assert.ok(!JSON.stringify(graph).includes('%'), 'nothing in the workflow is left to be filled in');
            assert.match(await page.innerText(`${R}.dwe-image-made figcaption`), /The one they have stays until this one is used\. 2 LoRAs went into it\./);
            await shot(page, 'made-by-comfy');

            await page.click(`${R}[data-action=portrait-keep]`);
            await page.waitForFunction((was) => { const img = document.querySelector('#dwe-root form.dwe-sheet img.dwe-portrait'); return !!img && !img.src.includes(was) && !document.querySelector('#dwe-root .dwe-image-made'); }, old);
            const mara = (await library()).characters[0];
            assert.notEqual(mara.portrait, old);
            const now = await readdir(path.join(user, 'user', 'files'));
            assert.ok(now.includes(mara.portrait), 'the new picture is kept');
            for (let i = 0; i < 40 && (await readdir(path.join(user, 'user', 'files'))).includes(old); i++) await new Promise(r => setTimeout(r, 100));
            assert.ok(!(await readdir(path.join(user, 'user', 'files'))).includes(old), 'and the one it replaced is removed');
        });

        await t.test('nothing about pictures is kept that should not be: no key, and the choices are the settings\' own', async () => {
            const all = JSON.stringify(await page.evaluate(() => SillyTavern.getContext().extensionSettings.doomsWorldEngine));
            assert.ok(!/api[_-]?key|secret|token"/i.test(all), 'no key in our settings');
            const mine = await kept();
            assert.deepEqual(Object.keys(mine).sort(), ['comfy', 'portrait', 'scene', 'source']);
            assert.equal(mine.scene.on, false, 'scene pictures are off until they are switched on');
            assert.deepEqual([mine.source, mine.comfy.workflow, mine.portrait.size], ['comfy', 'DWE portraits.json', 'tall']);
        });

        await t.test('"Copy DES\'s image settings": DES is found under its folder\'s name, shown, brought, and its own workflow draws', async () => {
            const des = () => page.evaluate((key) => JSON.stringify(SillyTavern.getContext().extensionSettings[key]), DES_KEY);
            const wasDes = await des();
            await toImages();
            const part = `${R}[data-image-part=des]`;
            await page.fill(choice('comfy.model'), 'mine.safetensors');
            await page.click(`${part} [data-action=images-des-look]`);    // pressed straight from a box: the box is kept and the press is not lost
            await page.waitForSelector(`${part} [data-action=images-des-use]`);
            assert.equal((await kept()).comfy.model, 'mine.safetensors');
            assert.match(await page.innerText(`${part} [data-des-line="comfy.workflow"]`), /DES Scene Moss\s+here now: DWE portraits/);
            assert.match(await page.innerText(`${part} [data-des-line="comfy.steps"]`), /8\s+here now: 25/);
            assert.match(await page.innerText(`${part} [data-des-line="comfy.url"]`), /the same here/);
            assert.equal(await page.locator(`${part} [data-des-line="comfy.model"]`).count(), 0, 'the Model box holds a name typed here, which is not changed: it is not on the list');
            assert.match(await page.innerText(`${part} [data-des-line="comfy.clip"]`), /big_text_encoder\.safetensors\s+named in DES's workflow,\s+here now: empty/, 'DES leaves its CLIP box empty: the name is read out of its workflow');
            assert.match(await page.innerText(`${part} [data-des-line="comfy.vae"]`), /small-vae\.safetensors\s+named in DES's workflow,\s+here now: empty/);
            assert.match(await page.innerText(`${part} .dwe-images-des-workflow`), /This workflow names its own model \(moss_image\.safetensors\), text encoder \(big_text_encoder\.safetensors\) and VAE \(small-vae\.safetensors\)/, 'read through SillyTavern\'s own workflow store');
            assert.equal(await page.locator(`${part} .dwe-images-des-loras`).count(), 0, 'Mara was made here, not brought from DES: her LoRAs are hers');
            assert.match(await page.innerText(`${part} .dwe-images-des-notes`), /DES draws scene pictures by itself[\s\S]*DES draws a portrait by itself for a character with none[\s\S]*nothing starts drawing by itself because of a copy[\s\S]*pictures of places stay in DES/);
            assert.equal((await kept()).comfy.workflow, 'DWE portraits.json', 'looking changes nothing');
            await shot(page, 'des-shown');

            await page.click(`${part} [data-action=images-des-use]`);
            await page.waitForSelector(`${part} .dwe-images-result.dwe-setting-good`);
            assert.match(await page.innerText(`${part} .dwe-images-result`), /^\d+ choices here were changed to what DES keeps\.$/);
            await page.waitForSelector(`${R}[data-image-part=tested] .dwe-images-result`);
            const tested = await page.innerText(`${R}[data-image-part=tested] .dwe-images-result`);
            assert.match(tested, /ComfyUI answered at http:\/\/127\.0\.0\.1:\d+, and the workflow "DES Scene Moss\.json" is ready\. This workflow names its own model \(moss_image\.safetensors\)/);
            assert.ok(!tested.includes('%model%'), 'no "%model%: fill in the matching box" is left');
            const now = await kept();
            assert.deepEqual([now.source, now.comfy.workflow, now.comfy.steps, now.comfy.cfg, now.comfy.sampler, now.comfy.scheduler, now.comfy.timeout], ['comfy', 'DES Scene Moss.json', 8, 1, 'er_sde', 'simple', 300]);
            assert.deepEqual([now.comfy.model, now.portrait.size, now.portrait.style, now.portrait.negative, now.portrait.loras], ['mine.safetensors', 'square', 'moss style', 'blurry', [{ name: 'moss_style', strength: 0.6 }]], 'a box DES leaves empty stays as it is here');
            assert.deepEqual([now.comfy.clip, now.comfy.vae], ['big_text_encoder.safetensors', 'small-vae.safetensors'], 'the empty boxes hold the files DES\'s workflow names');
            assert.deepEqual([now.scene.on, now.scene.every, now.scene.read, now.scene.size, now.scene.style, now.scene.guide], [false, 4, 14, 'wide', 'cinematic', 'Short tags.'], 'DES\'s choices for scene pictures, but never its switch');
            assert.equal(await page.inputValue(choice('comfy.workflow')), 'DES Scene Moss.json');
            assert.equal(await des(), wasDes, 'DES\'s settings are as they were');
            assert.deepEqual((await library()).characters[0].loras, [{ name: 'mara_face', strength: 0.8 }]);
            assert.ok(!JSON.stringify(await page.evaluate(() => SillyTavern.getContext().extensionSettings.doomsWorldEngine)).includes('never-travel'), 'no key came over');
            await shot(page, 'des-brought');

            // A test picture: SillyTavern's server hands ComfyUI DES's workflow, filled the way DES fills it
            const asked = comfy.prompts.length;
            await page.click(`${R}[data-action=images-sample]`);
            await page.waitForSelector(`${R}.dwe-images-preview img`, { timeout: 60000 });
            assert.equal(comfy.prompts.length, asked + 1);
            const graph = comfy.prompts.at(-1);
            assert.match(graph[5].inputs.text, /^Anime illustration, moss style, a weathered traveller .*, clean line art$/);
            assert.equal(graph[6].inputs.text, 'blurry');
            assert.deepEqual([graph[8].inputs.steps, graph[8].inputs.cfg, graph[8].inputs.sampler_name, graph[8].inputs.scheduler, graph[7].inputs.width, graph[7].inputs.height], [8, 1, 'er_sde', 'simple', 1024, 1024]);
            assert.deepEqual([graph[1].inputs.unet_name, graph[2].inputs.clip_name, graph[3].inputs.vae_name], ['moss_image.safetensors', 'big_text_encoder.safetensors', 'small-vae.safetensors'], 'the workflow\'s own model, text encoder and VAE');
            assert.equal(graph[10].inputs.filename_prefix, 'DES/%year%/scene', 'ComfyUI\'s own word is left for ComfyUI');
            assert.deepEqual(graph.dwe_lora_1.inputs, { model: ['1', 0], lora_name: 'moss_style.safetensors', strength_model: 0.6 }, 'the LoRA DES gives every portrait');
            assert.ok(!JSON.stringify(graph).includes('%prompt%'));
        });

        assert.deepEqual(errors, []);
    } finally {
        await browser.close();
        await st.stop();
        await comfy.close();
        await model.close();
    }
});
