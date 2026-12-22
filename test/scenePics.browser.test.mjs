/**
 * Scene pictures in a real browser, over the stand-in SillyTavern with a
 * working chat (test/support/standIn.mjs): a picture drawn by itself
 * after a reply and one asked for by hand, where it lands, what the page
 * shows meanwhile, drawing one again and removing one, the Scene pictures
 * part of Settings, and that the narrator is sent nothing of a picture.
 *
 * The stand-in page knows nothing of pictures, so this test puts ComfyUI
 * in behind SillyTavern's own routes, and serves the files a picture is
 * kept in back to the page's <img>. No picture is ever asked of a real
 * service, and the "model" that describes a scene is the stand-in's.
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

const CAPTION = 'A tall woman in a red coat lifts the bar of a heavy door while a lean man in a grey coat waits in the rain at dusk.';
const CHARACTERS = [
    { id: 'char_jack0001', name: 'Jack', kind: 'player', appearance: 'A lean man of thirty, sandy hair, a patched grey coat.', loras: [{ name: 'jack_face', strength: 0.8 }], color: '#7fb4ff', created: 1, updated: 1 },
    { id: 'char_mara0001', name: 'Mara', kind: 'npc', appearance: 'A tall woman with short grey hair, in a red wool coat.', loras: [{ name: 'mara_face', strength: 0.7 }], color: '#e0707c', created: 1, updated: 1 },
];
const reply = (mes) => ({ name: 'Narrator', is_user: false, is_system: false, mes, extra: {} });
const own = (mes) => ({ name: 'Jack', is_user: true, is_system: false, mes, extra: {} });
/** A chapter of `n` turns, Mara speaking in each reply. */
const turns = (n) => Array.from({ length: n }, (_, k) => [own(`I do thing ${k}.`), reply(`Reply ${k}.\n\n<say name="Mara" mood="wary">"Line ${k}."</say>`)]).flat();
const IMAGES = { source: 'comfy', comfy: { workflow: 'Moss.json' }, scene: { on: true, every: 5, read: 6, style: 'digital illustration', loras: [{ name: 'moss_style', strength: 0.6 }] } };

/**
 * A browser on the stand-in with a chapter of `messages`, ComfyUI behind SillyTavern's routes (`window.comfy`), and
 * a model that describes a scene when asked to (`window.described`: every such request; anything else it is asked
 * outside the chat, such as a memory pass, is answered with nothing).
 */
async function open({ phone = false, images = IMAGES, messages = turns(4), memory = false } = {}) {
    const server = await serveStandIn();
    const browser = await chromium.launch();
    const page = await browser.newPage(phone ? { viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 860 } });
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    // A picture's file, as the <img> asks SillyTavern for it: from what the page has kept
    await page.route('**/user/files/dwe-scene-*', async (route) => {
        const name = decodeURIComponent(new URL(route.request().url()).pathname.split('/').pop());
        const data = await page.evaluate((n) => (window.pictures && window.pictures[n]) || null, name);
        if (!data) return route.fulfill({ status: 404, body: '' });
        return route.fulfill({ status: 200, contentType: 'image/webp', body: Buffer.from(data, 'base64') });
    });
    await page.goto(server.url);
    await page.waitForSelector('#dwe-menu-open');
    if (phone) await page.evaluate(() => document.body.classList.add('phone'));
    const ids = await seedChapter(page, { messages, characters: CHARACTERS });
    await page.evaluate(({ images, memory, WORKFLOW, CAPTION }) => {
        settings.doomsWorldEngine = { ...settings.doomsWorldEngine, images, memory: { on: memory } };
        const canvas = document.createElement('canvas');
        canvas.width = 96; canvas.height = 54;
        const g = canvas.getContext('2d');
        g.fillStyle = '#305070'; g.fillRect(0, 0, 96, 54);
        g.fillStyle = '#a03040'; g.fillRect(30, 14, 20, 34);
        const png = canvas.toDataURL('image/png').split(',')[1];
        window.comfy = { workflows: { 'Moss.json': WORKFLOW }, asked: [], hold: null, refuse: '' };
        window.holdPictures = () => { comfy.hold = new Promise((r) => { comfy.release = () => { comfy.hold = null; r(); }; }); };
        const before = window.fetch;
        window.fetch = async (url, opt = {}) => {
            const u = String(url);
            const body = () => JSON.parse(opt.body || '{}');
            if (u === '/api/sd/comfy/workflows') return new Response(JSON.stringify(Object.keys(comfy.workflows)));
            if (u === '/api/sd/comfy/workflow') return new Response(JSON.stringify(comfy.workflows[body().file_name] || '{}'));
            if (u === '/api/sd/comfy/ping') return new Response('');
            if (u === '/api/sd/comfy/generate') {
                const b = body();
                comfy.asked.push({ url: b.url, graph: JSON.parse(b.prompt).prompt });
                if (comfy.hold) await Promise.race([comfy.hold, new Promise((r) => { if (opt.signal) opt.signal.addEventListener('abort', r); })]);
                if (opt.signal && opt.signal.aborted) throw new DOMException('Aborted', 'AbortError');
                if (comfy.refuse) return new Response(comfy.refuse, { status: 500 });
                return new Response(JSON.stringify({ format: 'png', data: png }));
            }
            return before(url, opt);
        };
        // The model outside the chat: a scene is described; anything else (a memory pass) gets an answer that says nothing
        window.described = [];
        window.atOnce = { now: 0, most: 0 };
        window.caption = CAPTION;
        window.holdModel = () => { window.modelHold = new Promise((r) => { window.modelRelease = () => { window.modelHold = null; r(); }; }); };
        stctx.generateRaw = async (request) => {
            atOnce.now++;
            atOnce.most = Math.max(atOnce.most, atOnce.now);
            try {
                await new Promise(r => setTimeout(r, 30));
                if (!/Describe the moment the story ends on now\.$/.test(request.prompt)) { asked.push(request); return '{}'; }
                described.push(request);
                if (window.modelHold) await window.modelHold;
                if (window.caption instanceof Error) throw window.caption;
                return window.caption;
            } finally { atOnce.now--; }
        };
    }, { images, memory, WORKFLOW, CAPTION });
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
const count = (page, sel) => page.locator(sel).count();
const bar = (page) => page.evaluate(() => { const b = document.querySelector('.dwe-scenepic-bar'); return b && !b.hidden ? b.innerText.replace(/\s+/g, ' ').trim() : ''; });
const chat = (page) => page.evaluate(() => stctx.chat.map(m => m.mes));
const sceneFiles = (page) => page.evaluate(() => Object.keys(files).filter(n => n.startsWith('dwe-scene-')));
/** A picture is on the page with its file arrived. */
const loaded = (page) => page.waitForFunction(() => [...document.querySelectorAll('.dwe-scenepic-img')].some(img => img.complete && img.naturalWidth > 0));
/** What the narrator would be sent: the chat as SillyTavern hands it to the extension before a prompt is built (the stand-in builds its own request without asking). */
const forPrompt = (page) => page.evaluate(() => { const copies = stctx.chat.map(m => m); window.dweBeforePrompt(copies, 0, () => {}, 'normal'); return { copies: copies.map(m => m.mes), chat: stctx.chat.map(m => m.mes) }; });
const sideways = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
/** Opens the ⋯ of the message at `i` (its Edit, Delete and whatever the tools add). */
const more = (page, i) => page.click(`.dwe-msg[data-i="${i}"] [data-action="chapter-tools"]`);

test('scene pictures: one is drawn by itself after the fifth reply, lands under it, and the narrator is sent nothing of it', { skip }, async () => {
    const t = await open();
    const { page } = t;
    try {
        assert.equal(await count(page, '.dwe-scenepic'), 0);
        assert.equal(await bar(page), '');
        await page.evaluate(() => holdPictures());
        await say(page, 'I knock at the mill.', 'The bar lifts.\n\n<say name="Mara" mood="wary">"Get in."</say>');

        // A moment after the reply the scene is described, then drawn; the line over the message box says so
        await page.waitForFunction(() => /Drawing the scene/.test(document.querySelector('.dwe-scenepic-bar').textContent), null, { timeout: 8000 });
        assert.match(await bar(page), /^A picture of the scene is on its way\. Drawing the scene\. \d+ seconds so far\. Stop$/);
        const described = await page.evaluate(() => window.described);
        assert.equal(described.length, 1);
        assert.match(described[0].prompt, /- Jack, played by the player: A lean man of thirty, sandy hair, a patched grey coat\./);
        assert.match(described[0].prompt, /- Mara: A tall woman with short grey hair, in a red wool coat\.\n {2}Right now: mood: wary/);
        assert.match(described[0].prompt, /Jack: I knock at the mill\.\n\nNarrator: The bar lifts\.\nMara: "Get in\."\n\nDescribe the moment/);
        assert.ok(!described[0].prompt.includes('Reply 0.'), 'only the last six messages');
        assert.match(described[0].systemPrompt, /never write a name/);

        // What ComfyUI was asked: the style words and the description, wide, with the LoRAs of who is in the scene
        const asked = await page.evaluate(() => comfy.asked);
        assert.equal(asked.length, 1);
        const graph = asked[0].graph;
        assert.equal(graph['6'].inputs.text, `digital illustration, ${CAPTION}`);
        assert.deepEqual([graph['5'].inputs.width, graph['5'].inputs.height], [1536, 864]);
        const loras = Object.values(graph).filter(n => n.class_type === 'LoraLoaderModelOnly').map(n => n.inputs.lora_name).sort();
        assert.deepEqual(loras, ['jack_face.safetensors', 'mara_face.safetensors', 'moss_style.safetensors']);

        // What is being typed meanwhile is left alone, in the same box
        await page.fill('.dwe-ch-box', 'I shake the rain off my');
        await page.evaluate(() => { document.querySelector('.dwe-ch-box').dweSame = true; });
        await page.evaluate(() => comfy.release());
        await loaded(page);
        assert.equal(await page.inputValue('.dwe-ch-box'), 'I shake the rain off my');
        assert.equal(await page.evaluate(() => document.querySelector('.dwe-ch-box').dweSame), true, 'nothing was redrawn round the message box');

        // The picture is under the reply it was drawn for, kept as a file of ours, and the chat's file has its tag
        const files = await sceneFiles(page);
        assert.equal(files.length, 1);
        assert.match(files[0], new RegExp(`^dwe-scene-${t.ids.chapter}-\\d+\\.webp$`));
        const texts = await chat(page);
        assert.equal(texts[9], `The bar lifts.\n\n<say name="Mara" mood="wary">"Get in."</say>\n\n<pic file="${files[0]}" w="96" h="54"/>`);
        assert.equal(await count(page, '.dwe-msg[data-i="9"] .dwe-tagnote-pic .dwe-scenepic'), 1);
        assert.equal(await count(page, '.dwe-scenepic'), 1);
        assert.match(await page.evaluate(() => { const saved = Object.values(chats).find(c => c.length > 5); return saved[saved.length - 1].mes; }), /<pic file="dwe-scene-/, 'saved with the chat');
        assert.match(await bar(page), /^A picture of the scene was added\. 3 LoRAs went into it\./);
        const box = await page.evaluate(() => { const a = document.querySelector('.dwe-scenepic').getBoundingClientRect(); return { w: Math.round(a.width), h: Math.round(a.height) }; });
        assert.deepEqual(box, { w: 96, h: 54 }, 'at its own size and shape');

        // What a prompt is built from: the story without the picture's tag, and the chat itself untouched
        const built = await forPrompt(page);
        assert.equal(built.copies[9], 'The bar lifts.\n\n<say name="Mara" mood="wary">"Get in."</say>', 'the reply itself is sent, and nothing of the picture');
        assert.ok(built.copies.every(mes => !mes.includes('<pic') && !mes.includes('dwe-scene-')));
        assert.match(built.chat[9], /<pic file="dwe-scene-/, 'the chat still holds it');

        // The next reply: no second picture is due
        await page.fill('.dwe-ch-box', '');
        await say(page, 'I shake the rain off.', 'The kitchen is warm.');
        await page.waitForTimeout(3200);
        assert.equal(await page.evaluate(() => window.described.length), 1, 'the count starts again from the picture');
        assert.equal(await count(page, '.dwe-scenepic'), 1);
        assert.equal(await page.evaluate(() => atOnce.most), 1);
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});

test('scene pictures: asked for by hand on a phone, stopped, drawn again and removed', { skip }, async () => {
    const t = await open({ phone: true, images: { ...IMAGES, scene: { ...IMAGES.scene, on: false } }, messages: turns(3) });
    const { page } = t;
    try {
        // Off, nothing is drawn by itself; a reply's ⋯ has "Picture this scene"
        await say(page, 'I wait.', 'Nothing stirs.');
        await page.waitForTimeout(3000);
        assert.equal(await page.evaluate(() => window.described.length), 0, 'nothing is drawn unasked');
        assert.equal(await count(page, '[data-action="scenepic-make"]'), 0, 'folded away behind ⋯');
        await more(page, 7);
        assert.equal(await page.innerText('.dwe-msg[data-i="7"] [data-action="scenepic-make"]'), 'Picture this scene');
        assert.equal(await count(page, '.dwe-msg[data-i="6"] [data-action="scenepic-make"]'), 0, 'only a reply has it');

        // Stop while the scene is described: nothing is drawn
        await page.evaluate(() => holdModel());
        await page.click('.dwe-msg[data-i="7"] [data-action="scenepic-make"]');
        await page.waitForFunction(() => /The model is describing the scene/.test(document.querySelector('.dwe-scenepic-bar').textContent));
        assert.equal(await bar(page), 'The model is describing the scene… Stop');
        await page.waitForSelector('.dwe-msg[data-i="7"] [data-action="scenepic-make"][disabled]');    // one at a time
        await page.click('[data-action="scenepic-stop"]');
        await page.waitForFunction(() => document.querySelector('.dwe-scenepic-bar').hidden);
        await page.evaluate(() => modelRelease());
        await page.waitForTimeout(300);
        assert.equal(await page.evaluate(() => comfy.asked.length), 0);

        // Stop while it is drawn
        await page.evaluate(() => holdPictures());
        await page.click('.dwe-msg[data-i="7"] [data-action="scenepic-make"]');
        await page.waitForFunction(() => /Drawing the scene/.test(document.querySelector('.dwe-scenepic-bar').textContent));
        assert.ok(await sideways(page) <= 0, 'the line fits a phone');
        await page.click('[data-action="scenepic-stop"]');
        await page.waitForFunction(() => document.querySelector('.dwe-scenepic-bar').hidden);
        assert.deepEqual(await sceneFiles(page), []);
        assert.equal(await count(page, '.dwe-scenepic'), 0);
        await page.evaluate(() => comfy.release());

        // Drawn: under the reply it was asked on, here an older one
        await more(page, 5);
        await page.click('.dwe-msg[data-i="5"] [data-action="scenepic-make"]');
        await loaded(page);
        const first = (await sceneFiles(page))[0];
        assert.equal((await chat(page))[5], `Reply 2.\n\n<say name="Mara" mood="wary">"Line 2."</say>\n\n<pic file="${first}" w="96" h="54"/>`);
        assert.match(await page.evaluate(() => window.described[window.described.length - 1].prompt), /Narrator: Reply 2\.\nMara: "Line 2\."\n\nDescribe the moment/, 'the story as it stood at that reply');
        assert.equal(await count(page, '.dwe-msg[data-i="5"] .dwe-scenepic'), 1);
        assert.ok(await sideways(page) <= 0, 'the page does not scroll sideways');
        const wide = await page.evaluate(() => { const a = document.querySelector('.dwe-scenepic').getBoundingClientRect(); return a.right <= window.innerWidth && a.left >= 0; });
        assert.ok(wide, 'the picture is inside the screen');

        // A reply that has one: Draw picture again, Remove picture
        assert.deepEqual(await page.locator('.dwe-msg[data-i="5"] .dwe-scenepic-tool').allInnerTexts(), ['Draw picture again', 'Remove picture']);
        await page.click('.dwe-msg[data-i="5"] [data-action="scenepic-make"]');
        await page.waitForFunction((was) => { const a = document.querySelector('.dwe-scenepic'); return !!a && a.dataset.file !== was; }, first);
        await loaded(page);
        const second = (await sceneFiles(page));
        assert.equal(second.length, 1, 'the one it replaced is removed');
        assert.notEqual(second[0], first);
        assert.equal(await count(page, '.dwe-scenepic'), 1);

        // Remove asks first
        await page.click('.dwe-msg[data-i="5"] [data-action="scenepic-remove-ask"]');
        assert.equal(await bar(page), 'Remove this picture from the chapter? Its file is deleted too. Remove Keep');
        await page.click('[data-action="scenepic-remove-no"]');
        assert.equal(await count(page, '.dwe-scenepic'), 1);
        await page.click('.dwe-msg[data-i="5"] [data-action="scenepic-remove-ask"]');
        await page.keyboard.press('Escape');
        assert.equal(await bar(page), '', 'Escape takes the question away');
        assert.equal(await count(page, '.dwe-chapter'), 1, 'and leads nowhere');
        await page.click('.dwe-msg[data-i="5"] [data-action="scenepic-remove-ask"]');
        await page.click('[data-action="scenepic-remove-yes"]');
        await page.waitForFunction(() => !document.querySelector('.dwe-scenepic'));
        assert.equal((await chat(page))[5], 'Reply 2.\n\n<say name="Mara" mood="wary">"Line 2."</say>');
        assert.deepEqual(await sceneFiles(page), []);
        assert.equal(await page.innerText('.dwe-msg[data-i="5"] [data-action="scenepic-make"]'), 'Picture this scene');
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});

test('scene pictures: one that fails says why and is tried after the next reply; one that can\'t be set up leads to Settings', { skip }, async () => {
    const t = await open();
    const { page } = t;
    try {
        await page.evaluate(() => { comfy.refuse = 'ComfyUI returned an error.'; });
        await say(page, 'I knock.', 'No answer.');
        await page.waitForFunction(() => /No picture of the scene was drawn/.test(document.querySelector('.dwe-scenepic-bar').textContent), null, { timeout: 8000 });
        assert.match(await bar(page), /^No picture of the scene was drawn\. ComfyUI did not make the picture\..* Another is tried after the next reply\./);
        assert.deepEqual(await sceneFiles(page), []);
        await page.click('[data-action="scenepic-dismiss"]');
        assert.equal(await bar(page), '');

        // The next reply: tried again, and this time it works
        await page.evaluate(() => { comfy.refuse = ''; });
        await say(page, 'I knock again.', 'The bar lifts.');
        await loaded(page);
        assert.equal(await count(page, '.dwe-msg[data-i="11"] .dwe-scenepic'), 1);

        // The model has nothing to say: by hand, the line says so
        await page.evaluate(() => { window.caption = ''; });
        await more(page, 9);
        await page.click('.dwe-msg[data-i="9"] [data-action="scenepic-make"]');
        await page.waitForFunction(() => /wrote no description/.test(document.querySelector('.dwe-scenepic-bar').textContent));
        assert.equal(await page.evaluate(() => comfy.asked.length), 2, 'nothing was drawn from nothing');

        // No workflow chosen: the line leads to the Image generation section
        await page.evaluate(() => { settings.doomsWorldEngine = { ...settings.doomsWorldEngine, images: { ...settings.doomsWorldEngine.images, comfy: { workflow: '' } } }; window.caption = 'A door.'; });
        await page.click('.dwe-msg[data-i="9"] [data-action="scenepic-make"]');
        await page.waitForFunction(() => /No ComfyUI workflow is chosen yet/.test(document.querySelector('.dwe-scenepic-bar').textContent));
        await page.click('.dwe-scenepic-bar .dwe-image-setup');
        await page.waitForSelector('#dwe-root .dwe-set-pane[data-pane="images"] .dwe-images-scene');
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});

test('scene pictures: a memory pass and a description never ask the model at once; a picture whose file is gone says so; a finished chapter shows its pictures and changes nothing', { skip }, async () => {
    const gone = 'dwe-scene-ch_test00001-1765730000000.webp';
    const messages = turns(9);
    messages[3].mes += `\n\n<pic file="${gone}" w="1536" h="864"/>`;
    const t = await open({ memory: true, messages, images: { ...IMAGES, scene: { ...IMAGES.scene, every: 6 } } });
    const { page } = t;
    try {
        // A picture whose file is not there gives way to a line that says so, and keeps no empty room
        await page.waitForSelector('.dwe-msg[data-i="3"] .dwe-scenepic[data-gone]');
        assert.equal(await page.innerText('.dwe-msg[data-i="3"] .dwe-scenepic'), 'This picture\'s file is no longer in SillyTavern\'s files.');

        // Ten settled messages: a memory pass is due after this reply, and so is a picture (six replies since the last)
        await say(page, 'I knock at the mill.', 'The bar lifts.');
        await loaded(page);
        assert.ok((await page.evaluate(() => asked.length)) >= 1, 'the memory pass ran');
        assert.equal(await page.evaluate(() => window.described.length), 1);
        assert.equal(await page.evaluate(() => atOnce.most), 1, 'one request of ours to the model at a time');

        // Finished: read from its file, with both pictures' rows and nothing to press on them
        await page.click('.dwe-ch-back');
        await page.click('.dwe-toc-here >> text=Finish');
        await page.click('text=Finish without a note');
        await page.click('.dwe-toc-done >> text=Read');
        await page.waitForSelector('.dwe-chapter.dwe-ch-reading');
        await page.waitForSelector('.dwe-scenepic[data-gone]');
        assert.equal(await count(page, '.dwe-scenepic'), 2);
        await loaded(page);
        assert.equal(await count(page, '.dwe-scenepic-bar'), 0);
        assert.equal(await count(page, '[data-action^="scenepic-"]'), 0);
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});

test('scene pictures: their part of Settings, off until switched on, each box kept as it is left', { skip }, async () => {
    const t = await open({ images: { source: 'comfy', comfy: { workflow: 'Moss.json' } } });
    const { page } = t;
    const R = '#dwe-root ';
    const kept = () => page.evaluate(() => settings.doomsWorldEngine.images.scene || null);
    const box = (name) => `${R}[data-image-choice="scene.${name}"]`;
    try {
        await page.click('#dwe-d .dwe-d-button');
        await page.click('.dwe-d-menu [data-do="settings"]');
        await page.click(`${R}.dwe-set-row[data-section="images"]`);
        await page.waitForSelector(`${R}.dwe-images-scene`);
        assert.equal(await page.isChecked(box('on')), false, 'nothing is drawn unasked');
        assert.equal(await page.inputValue(box('every')), '5');
        assert.equal(await page.inputValue(box('read')), '12');
        assert.equal(await page.inputValue(box('size')), 'wide');
        assert.equal(await page.isChecked(box('cast')), true);

        await page.check(box('on'));
        assert.equal((await kept()).on, true);
        await page.fill(box('every'), '0');
        await page.click(box('style'));    // leaving a box keeps it
        assert.equal((await kept()).every, 1);
        assert.equal(await page.inputValue(box('every')), '1', 'the box is put right');
        await page.fill(box('style'), 'oil painting, warm light');
        await page.fill(box('guide'), 'Write it as short tags.');
        await page.selectOption(box('size'), 'tall');
        await page.uncheck(box('cast'));
        await page.fill(box('loras'), 'moss_style:0.6');
        await page.click(box('negative'));
        assert.deepEqual(await kept(), { size: 'tall', style: 'oil painting, warm light', negative: '', loras: [{ name: 'moss_style', strength: 0.6 }], on: true, every: 1, read: 12, guide: 'Write it as short tags.', cast: false });
        assert.equal(await page.isChecked(box('on')), true, 'the tick boxes were not redrawn under the typing');
        assert.equal(await page.evaluate(() => JSON.stringify(settings.doomsWorldEngine.images.portrait)), JSON.stringify({ size: 'square', style: '', negative: '', loras: [], auto: false }), 'a portrait\'s choices are untouched');
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});
