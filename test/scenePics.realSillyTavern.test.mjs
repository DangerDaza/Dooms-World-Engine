/**
 * Scene pictures inside a real SillyTavern, with a stand-in model and a
 * stand-in ComfyUI on the same machine (no picture is ever asked of
 * anything real). Skipped unless a SillyTavern is at hand (set
 * DWE_ST_DIR; test/support/realSt.mjs says how to get one).
 *
 * What only a real SillyTavern shows: that a picture drawn by itself
 * after a reply is asked of ComfyUI through SillyTavern's own routes with
 * the description, the style words and everyone's LoRAs in it, that its
 * file is in SillyTavern's user files and is served back to the chat,
 * that the chat as SillyTavern saved it carries the picture's tag, and
 * above all that the request SillyTavern really sends the narrator
 * carries nothing of a picture (the stand-in page builds its own request
 * and can't show that). Also what its Continue does to a reply that has a
 * picture.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import zlib from 'node:zlib';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { makeMockModel } from './support/mockModel.mjs';
import { startSillyTavern, openSillyTavern, findChromium, wanted, ROOT } from './support/realSt.mjs';
import { picsIn } from '../src/scenePicMarks.js';

const chromium = findChromium();
const skip = !chromium ? 'Playwright not installed' : !wanted() ? 'no SillyTavern to test in (set DWE_ST_DIR)' : false;
const SCALE = Number(process.env.DWE_SHOT_SCALE) || 1;

const R = '#dwe-root ';
const shot = (page, name) => page.screenshot({ path: path.join(ROOT, 'test', `out-scenepics-${name}.png`) });

/** A plain picture of one colour as a PNG: what the stand-in ComfyUI draws, wide like a scene. */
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
const PNG = plainPng(768, 432, [48, 80, 112]);

/** A workflow as ComfyUI exports it for its API, which names its own model. */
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

const LIBRARY = {
    version: 1,
    attributes: [],
    characters: [
        { id: 'char_jack0001', name: 'Jack', kind: 'player', color: '#7fb4ff', appearance: 'A lean man of thirty, sandy hair, a patched grey jacket.', loras: [{ name: 'jack_face', strength: 0.8 }], created: 1, updated: 1 },
        { id: 'char_mara0001', name: 'Mara', kind: 'npc', color: '#e0707c', appearance: 'A tall woman with short grey hair, in a long red wool coat.', loras: [{ name: 'mara_face', strength: 0.7 }], created: 1, updated: 1 },
    ],
};
const OPENING = 'The rain has not stopped in nine days. One lamp lights the loading dock.\n\n<say name="Mara" mood="annoyance">"You\'re late, Jack."</say>';
const reply = (n) => `Reply ${n}: the rain keeps on.\n\n<say name="Mara" mood="neutral">"Line ${n}."</say>`;
const CAPTION = 'A tall woman with short grey hair in a long red wool coat stands under one lamp on a loading dock at night, heavy rain behind her, facing a lean man in a patched grey jacket.';

const until = async (check, what, ms = 30000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) { if (await check()) return; await new Promise(r => setTimeout(r, 50)); }
    throw new Error(`Timed out waiting for ${what}`);
};
const idle = (page) => page.waitForFunction(() => document.body.dataset.generating !== 'true' && !document.querySelector('.dwe-ch-busy') && !document.querySelector('.dwe-ch-send').hidden, null, { timeout: 60000 });
const chatOf = (page) => page.evaluate(() => SillyTavern.getContext().chat.map(m => m.mes));
const bar = (page) => page.evaluate(() => { const b = document.querySelector('.dwe-scenepic-bar'); return b && !b.hidden ? b.innerText.replace(/\s+/g, ' ').trim() : ''; });

test('scene pictures in a real SillyTavern', { skip, timeout: 600000 }, async (t) => {
    const model = await makeMockModel({ delayMs: 15, chunk: 8 });
    const comfy = await startComfy();
    const st = await startSillyTavern({ modelUrl: model.url, settings: (s) => {
        s.extension_settings = { ...s.extension_settings, doomsWorldEngine: { images: { source: 'comfy', comfy: { url: comfy.url, workflow: 'DWE scenes.json' }, scene: { on: true, every: 2, read: 6, style: 'digital illustration', negative: 'text, watermark', loras: [{ name: 'moss_style', strength: 0.6 }] } } } };
    } });
    const user = path.join(st.dataRoot, 'default-user');
    const files = path.join(user, 'user', 'files');
    await mkdir(files, { recursive: true });
    await writeFile(path.join(files, 'dwe-characters.json'), JSON.stringify(LIBRARY));
    await mkdir(path.join(user, 'user', 'workflows'), { recursive: true });
    await writeFile(path.join(user, 'user', 'workflows', 'DWE scenes.json'), WORKFLOW);    // where SillyTavern keeps its ComfyUI workflows
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: SCALE });
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));

    const sceneFiles = async () => (await readdir(files)).filter(n => n.startsWith('dwe-scene-')).sort();
    /** The chapter's chat file as SillyTavern saved it: its messages' text. */
    const saved = async () => {
        const dir = path.join(user, 'chats', 'dooms-world-engine-stage');
        const name = (await readdir(dir)).find(n => n.startsWith('The deal') && n.endsWith('.jsonl'));
        return (await readFile(path.join(dir, name), 'utf8')).trim().split('\n').map(l => JSON.parse(l)).slice(1).map(m => m.mes);
    };
    /** Sends a message and waits for the narrator's reply to be whole. */
    const say = async (text, answer) => {
        model.state.replies.push(answer);
        const before = model.state.requests.length;
        await page.fill('.dwe-ch-box', text);
        await page.click('.dwe-ch-send');
        await until(() => model.state.requests.length > before, 'the narrator to be asked');
        await until(() => model.state.open === 0, 'the reply to be written');
        await idle(page);
        return model.textOf(model.state.requests.at(-1));
    };
    /** Waits until message `i` carries a picture whose file has arrived on the page; answers the file's name. */
    const pictured = async (i) => {
        await page.waitForFunction((n) => { const img = document.querySelector(`#dwe-root .dwe-msg[data-i="${n}"] .dwe-scenepic-img`); return !!img && img.complete && img.naturalWidth > 0; }, i, { timeout: 60000 });
        return page.evaluate((n) => document.querySelector(`#dwe-root .dwe-msg[data-i="${n}"] .dwe-scenepic`).dataset.file, i);
    };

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

        let first = '';
        await t.test('after the second reply a picture is drawn by itself: described by the model, asked of ComfyUI with everyone\'s LoRAs, kept as a file and put under its reply', async () => {
            model.state.sceneReplies.push(CAPTION);
            await say('I shake the rain off my jacket.', reply(1));
            assert.equal(model.state.sceneRequests.length, 0, 'nothing is asked while the reply is still new');
            first = await pictured(2);
            assert.match(first, /^dwe-scene-ch_[a-z0-9]+-\d+\.webp$/);

            // the description: asked once, outside the chat, of the story so far and how everyone looks
            assert.equal(model.state.sceneRequests.length, 1);
            const asked = model.textOf(model.state.sceneRequests[0]);
            assert.match(asked, /Mara: A tall woman with short grey hair, in a long red wool coat\./, 'how the characters in the scene look');
            assert.match(asked, /Jack, played by the player: A lean man of thirty/);
            assert.match(asked, /Narrator: Reply 1: the rain keeps on\./, 'the story so far, the newest reply in it');
            assert.ok(!/<say|<scene|<pic/.test(asked), 'as plain words, with no tags');

            // the picture: SillyTavern's own ComfyUI route, the workflow filled in
            assert.equal(comfy.prompts.length, 1);
            const graph = comfy.prompts[0];
            assert.equal(graph[6].inputs.text, `digital illustration, ${CAPTION}`);
            assert.equal(graph[7].inputs.text, 'text, watermark');
            assert.deepEqual([graph[5].inputs.width, graph[5].inputs.height], [1536, 864], 'the wide shape');
            const loras = Object.keys(graph).filter(k => k.startsWith('dwe_lora')).sort().map(k => [graph[k].inputs.lora_name, graph[k].inputs.strength_model]);
            assert.deepEqual(loras, [['jack_face.safetensors', 0.8], ['mara_face.safetensors', 0.7], ['moss_style.safetensors', 0.6]], 'the player\'s LoRA, the others in the scene, then the one every scene picture gets');
            assert.ok(!JSON.stringify(graph).includes('%'), 'nothing in the workflow is left to be filled in');

            // where it is kept: one file in SillyTavern's user files, and one tag at the end of its reply, in the chat and in the saved file
            assert.deepEqual(await sceneFiles(), [first]);
            const chat = await chatOf(page);
            assert.equal(chat.length, 3);
            assert.deepEqual(picsIn(chat[2]).map(p => [p.file, p.width, p.height]), [[first, 768, 432]]);
            assert.ok(chat[2].startsWith(reply(1)), 'the reply\'s own words are untouched');
            await until(async () => (await saved())[2] === chat[2], 'SillyTavern to save the chat with the picture in it');
            assert.equal((await chatOf(page)).filter(m => /<pic/.test(m)).length, 1);
            assert.deepEqual(await page.evaluate(() => SillyTavern.getContext().chat.map(m => !!(m.extra && (m.extra.image || m.extra.media)))), [false, false, false], 'nothing is posted as a picture of SillyTavern\'s own');
            await shot(page, 'drawn');
        });

        await t.test('the narrator is sent nothing of a picture, and the next picture waits its turn', async () => {
            const sent = await say('I look past her at the door.', reply(2));
            assert.ok(sent.includes('Reply 1: the rain keeps on.'), 'the pictured reply is in the request');
            assert.ok(!/<pic|dwe-scene-/.test(sent), 'without its picture');
            assert.ok(!JSON.stringify(model.state.requests.at(-1)).includes('dwe-scene-'));
            assert.equal(picsIn((await chatOf(page))[2]).length, 1, 'and the chat itself still holds it');

            // one reply since the picture: none is due (the wait is longer than a picture takes to start)
            await page.waitForTimeout(4500);
            assert.equal(model.state.sceneRequests.length, 1);
            assert.equal(comfy.prompts.length, 1);
            assert.equal(await bar(page), '');

            // the second reply since: the next one, and what the model is shown of the story has no picture in it
            await say('I walk to the door.', reply(3));
            const second = await pictured(6);
            assert.notEqual(second, first);
            assert.equal(model.state.sceneRequests.length, 2);
            assert.ok(!/<pic|dwe-scene-/.test(model.textOf(model.state.sceneRequests[1])));
            assert.deepEqual(await sceneFiles(), [first, second].sort());
        });

        await t.test('a reply with a picture, carried on: its picture stays where it was drawn and the new words follow it', async () => {
            const before = await chatOf(page);
            const file = picsIn(before[6])[0].file;
            model.state.replies.push(' The door opens a hand\'s width.');
            const asked = model.state.requests.length;
            await page.click(`${R}.dwe-msg[data-i="6"] [data-action="chapter-continue"]`);
            await until(() => model.state.requests.length > asked, 'the narrator to be asked to carry on');
            await until(() => model.state.open === 0, 'the reply to be written');
            await idle(page);
            const after = await chatOf(page);
            assert.equal(after.length, before.length);
            assert.ok(after[6].startsWith(before[6]), 'what was written, its picture included, is as it was');
            assert.match(after[6], /The door opens a hand's width\.$/);
            assert.deepEqual(picsIn(after[6]).map(p => p.file), [file], 'one picture, the same one');
            await pictured(6);
            assert.ok((await sceneFiles()).includes(file));
            await page.waitForTimeout(4500);
            assert.equal(model.state.sceneRequests.length, 2, 'and carrying a pictured reply on draws no new one');
        });

        await t.test('by hand: "Picture this scene" on an earlier reply, then Remove picture takes the tag and the file', async () => {
            model.state.sceneReplies.push('A loading dock door, half open, rain beyond it.');
            await page.click(`${R}.dwe-msg[data-i="4"] [data-action="chapter-tools"]`);
            await page.click(`${R}.dwe-msg[data-i="4"] [data-action="scenepic-make"]`);
            const mine = await pictured(4);
            assert.equal(model.state.sceneRequests.length, 3);
            const told = model.textOf(model.state.sceneRequests[2]);
            assert.ok(told.includes('Reply 2: the rain keeps on.') && !told.includes('Reply 3'), 'the story as it stood at that reply, and no further');
            assert.equal(comfy.prompts.at(-1)[6].inputs.text, 'digital illustration, A loading dock door, half open, rain beyond it.');
            assert.equal((await sceneFiles()).length, 3);
            await shot(page, 'by-hand');

            // the reply's ⋯ stays open across the picture arriving, and now offers the picture's own two buttons
            assert.equal(await page.locator(`${R}.dwe-msg[data-i="4"] [data-action="scenepic-make"]`).innerText(), 'Draw picture again');
            await page.click(`${R}.dwe-msg[data-i="4"] [data-action="scenepic-remove-ask"]`);
            assert.match(await bar(page), /Remove this picture from the chapter\? Its file is deleted too\./);
            assert.equal((await sceneFiles()).length, 3, 'asking removes nothing');
            await page.click(`${R}[data-action="scenepic-remove-yes"]`);
            await until(async () => !(await sceneFiles()).includes(mine), 'the picture\'s file to be removed');
            const chat = await chatOf(page);
            assert.equal(picsIn(chat[4]).length, 0);
            assert.equal(chat[4], reply(2), 'the reply is as the narrator wrote it');
            await until(async () => (await saved())[4] === reply(2), 'SillyTavern to save the chat without it');
            assert.equal(await page.locator(`${R}.dwe-msg[data-i="4"] .dwe-scenepic`).count(), 0);
            assert.equal(await page.locator(`${R}.dwe-scenepic`).count(), 2, 'the other pictures stay');
        });

        assert.deepEqual(errors, []);
    } finally {
        await browser.close();
        await st.stop();
        await comfy.close();
        await model.close();
    }
});
