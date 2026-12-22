/**
 * Image generation in a real browser, over the stand-in SillyTavern
 * (test/support/standIn.mjs): the Image generation page of Settings and
 * "Generate picture", "Write it for me" and the LoRAs box on a
 * character's page. What only a page shows is what is looked at here:
 * that a picture arriving redraws nothing (what is being typed stays, in
 * the same box), that a box left by pressing a button does not take the
 * button with it, and that a new picture really becomes the character's.
 *
 * The stand-in page knows nothing of pictures, so this test puts what it
 * needs in from here: ComfyUI behind SillyTavern's own routes, and
 * SillyTavern's Image Generation extension as its /sd command. No picture
 * is ever asked of a real service. Skipped when Playwright isn't
 * installed.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { serveStandIn } from './support/standIn.mjs';
import { findChromium } from './support/realSt.mjs';

const chromium = findChromium();
const skip = !chromium && 'Playwright not installed';

const ids = { mara: 'char_mara0001', jack: 'char_jack0001' };

/** A workflow as ComfyUI exports it for its API, which names its own model. */
const WORKFLOW = JSON.stringify({
    3: { class_type: 'KSampler', inputs: { seed: '%seed%', steps: '%steps%', cfg: '%scale%', sampler_name: '%sampler%', scheduler: '%scheduler%', denoise: 1, model: ['4', 0], positive: ['6', 0], negative: ['7', 0], latent_image: ['5', 0] } },
    4: { class_type: 'CheckpointLoaderSimple', inputs: { ckpt_name: 'moss.safetensors' } },
    5: { class_type: 'EmptyLatentImage', inputs: { width: '%width%', height: '%height%', batch_size: 1 } },
    6: { class_type: 'CLIPTextEncode', inputs: { text: '%prompt%', clip: ['4', 1] } },
    7: { class_type: 'CLIPTextEncode', inputs: { text: '%negative_prompt%', clip: ['4', 1] } },
    8: { class_type: 'VAEDecode', inputs: { samples: ['3', 0], vae: ['4', 2] } },
    9: { class_type: 'SaveImage', inputs: { filename_prefix: 'SillyTavern', images: ['8', 0] } },
});

/**
 * A browser on the stand-in with Mara (an Appearance and a LoRA, no picture) and Jack in the Workshop, and pictures
 * to be had: ComfyUI behind SillyTavern's routes (`window.comfy`), and, with `sd`, SillyTavern's own extension
 * (`window.sd`). `images` is what the settings start with.
 */
async function open({ phone = false, images = { source: 'comfy', comfy: { workflow: 'Moss.json' } }, sd = false, des = null } = {}) {
    const server = await serveStandIn();
    const browser = await chromium.launch();
    const page = await browser.newPage(phone ? { viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true } : { viewport: { width: 1100, height: 900 } });
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    await page.goto(server.url);
    await page.waitForSelector('#dwe-menu-open');
    if (phone) await page.evaluate(() => document.body.classList.add('phone'));
    await page.evaluate(({ ids, images, sd, des, WORKFLOW }) => {
        const now = 1;
        files['dwe-characters.json'] = JSON.stringify({
            version: 1,
            characters: [
                { id: ids.mara, name: 'Mara', kind: 'npc', pronouns: 'she/her', description: 'A fixer with a long memory.', appearance: 'Red coat, grey eyes.', loras: [{ name: 'mira_face', strength: 0.8 }], color: '#e0707c', created: now, updated: now },
                { id: ids.jack, name: 'Jack', kind: 'player', description: 'A courier who owes everyone.', color: '#7fb4ff', created: now, updated: now },
                ...(des ? des.characters : []),
            ],
        });
        settings.doomsWorldEngine = { worlds: [], images };
        // Doom's Enhancement Suite in the same SillyTavern, under whatever name its folder has
        if (des) settings[des.key] = des.settings;

        // A small real picture, so the browser can read it as one
        const canvas = document.createElement('canvas');
        canvas.width = 24; canvas.height = 36;
        const g = canvas.getContext('2d');
        g.fillStyle = '#a03040'; g.fillRect(0, 0, 24, 36);
        const png = canvas.toDataURL('image/png').split(',')[1];
        const bytes = () => Uint8Array.from(atob(png), c => c.charCodeAt(0));

        // ComfyUI, as SillyTavern's server stands in front of it
        window.comfy = { workflows: { 'Moss.json': WORKFLOW, ...(des ? des.workflows : {}) }, up: true, asked: [], saved: [], hold: null, refuse: '' };
        // SillyTavern's Image Generation extension, as its /sd command
        window.sd = { asked: [], deleted: [], hold: null };
        if (sd) {
            settings.sd = { source: 'novel' };
            stctx.SlashCommandParser = { commands: { imagine: { callback: async (args, prompt) => {
                window.sd.asked.push({ prompt, quiet: args.quiet, gallery: args.gallery, negative: args.negative || '', width: args.width, height: args.height, stoppable: !!args._abortController });
                if (window.sd.hold) await window.sd.hold;
                return 'user/images/made by sd.png';
            } } } };
        }
        const before = window.fetch;
        window.fetch = async (url, opt = {}) => {
            const u = String(url);
            const body = () => JSON.parse(opt.body || '{}');
            if (u === '/api/sd/comfy/workflows') return new Response(JSON.stringify(Object.keys(comfy.workflows)));
            if (u === '/api/sd/comfy/workflow') return new Response(JSON.stringify(comfy.workflows[body().file_name] || '{}'));
            if (u === '/api/sd/comfy/save-workflow') { const b = body(); comfy.workflows[b.file_name] = b.workflow; comfy.saved.push(b.file_name); return new Response('{}'); }
            if (u === '/api/sd/comfy/ping') return new Response('', { status: comfy.up ? 200 : 500 });
            if (u === '/api/sd/comfy/generate') {
                const b = body();
                comfy.asked.push({ url: b.url, graph: JSON.parse(b.prompt).prompt });
                // Held until the test lets go, or until it is given up, as a real request is the moment it is aborted
                if (comfy.hold) await Promise.race([comfy.hold, new Promise((r) => { if (opt.signal) opt.signal.addEventListener('abort', r); })]);
                if (opt.signal && opt.signal.aborted) throw new DOMException('Aborted', 'AbortError');
                if (comfy.refuse) return new Response(comfy.refuse, { status: 500 });
                return new Response(JSON.stringify({ format: 'png', data: png }));
            }
            if (u.startsWith('/user/images/')) return new Response(new Blob([bytes()], { type: 'image/png' }));
            if (u === '/api/images/delete') { window.sd.deleted.push(body().path); return new Response('{}'); }
            return before(url, opt);
        };
        window.holdPictures = (who) => { who.hold = new Promise((r) => { who.release = () => { who.hold = null; r(); }; }); };
    }, { ids, images, sd, des, WORKFLOW });
    await page.click('#dwe-menu-open');
    const close = async () => { await browser.close(); server.close(); };
    return { page, errors, close };
}

const R = '#dwe-root ';
const count = (page, sel) => page.locator(sel).count();
const kept = (page) => page.evaluate(() => settings.doomsWorldEngine.images || null);
const library = (page) => page.evaluate(() => JSON.parse(files['dwe-characters.json']));
const sideways = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const choice = (name) => `${R}[data-image-choice="${name}"]`;
/** Marks an element, so a later look can tell whether it is the same one or one drawn in its place. */
const mark = (page, sel) => page.evaluate((s) => { document.querySelector(s).dweSame = true; }, sel);
const same = (page, sel) => page.evaluate((s) => { const el = document.querySelector(s); return !!el && el.dweSame === true; }, sel);

/** Image generation's section of Settings is up, as the page that was asked for. */
const onImages = (page) => page.waitForSelector(`${R}.dwe-settings[data-chosen] .dwe-set-pane[data-pane="images"]`);
/** Settings' list of sections is up, with no section asked for. */
const onList = (page) => page.waitForSelector(`${R}.dwe-settings:not([data-chosen])`);
/** Out of a section, to where the tabs are: on a narrow screen the crumb leads back to the list; on a wide one the tabs never left. */
async function leaveSection(page) {
    const crumb = page.locator(`${R}.dwe-head-row button.dwe-crumb:has-text("Settings")`);
    if (await crumb.isVisible()) { await crumb.click(); await onList(page); }
}

async function toImagesPage(page) {
    await page.click(`${R}.dwe-tab:has-text("Settings")`);
    await page.click(`${R}.dwe-set-row[data-section="images"]`);
    await onImages(page);
}

async function toMara(page) {
    await page.click(`${R}.dwe-tab:has-text("Characters")`);
    await page.click(`${R}.dwe-item-open:has-text("Mara")`);
    await page.waitForSelector(`${R}form.dwe-sheet [data-image-part=portrait]`);
}

test('the Image generation page: found from Settings, tested, a workflow pasted, and a test picture drawn with nothing redrawn', { skip }, async () => {
    const t = await open();
    const { page } = t;
    try {
        // Settings' list says how pictures stand, and its row leads to the section
        await page.click(`${R}.dwe-tab:has-text("Settings")`);
        assert.equal(await page.textContent(`${R}.dwe-set-row[data-section="images"] .dwe-set-status`), 'ComfyUI, workflow "Moss.json"');
        await page.click(`${R}.dwe-set-row[data-section="images"]`);
        await onImages(page);
        assert.equal(await page.textContent(`${R}.dwe-set-title`), 'Image generation');
        assert.match(await page.textContent(`${R}[data-image-part=status]`), /Pictures come from ComfyUI at http:\/\/127\.0\.0\.1:8188, with the workflow "Moss\.json"\./);
        assert.equal(await page.isVisible(`${R}.dwe-head-row .dwe-tabs`), true, 'on a wide screen the tabs stay');
        assert.equal(await page.isVisible(`${R}.dwe-head-row .dwe-crumbs`), false, 'and the crumbs are a narrow screen\'s');

        // SillyTavern's workflows are asked for by themselves, and the chosen one is picked
        await page.waitForFunction(() => document.querySelectorAll('#dwe-root [data-image-choice="comfy.workflow"] option').length === 2);
        assert.equal(await page.inputValue(choice('comfy.workflow')), 'Moss.json');

        // An address typed and Test pressed straight away: the box is kept on being left, and the press is not lost
        await page.fill(choice('comfy.url'), 'http://10.0.0.5:8188/');
        await page.click(`${R}[data-action=images-test]`);
        await page.waitForSelector(`${R}.dwe-images-result`);
        assert.match(await page.textContent(`${R}.dwe-images-result`), /ComfyUI answered at http:\/\/10\.0\.0\.5:8188, and the workflow "Moss\.json" is ready\./);
        assert.equal((await kept(page)).comfy.url, 'http://10.0.0.5:8188', 'kept without the slash on its end');
        assert.equal(await page.inputValue(choice('comfy.url')), 'http://10.0.0.5:8188', 'and the box is put right');
        assert.match(await page.textContent(`${R}[data-image-part=status]`), /ComfyUI at http:\/\/10\.0\.0\.5:8188/);

        // ComfyUI not running: Test says so in words
        await page.evaluate(() => { comfy.up = false; });
        await page.click(`${R}[data-action=images-test]`);
        await page.waitForFunction(() => /did not answer/.test((document.querySelector('#dwe-root .dwe-images-result') || {}).textContent || ''));
        assert.equal(await count(page, `${R}.dwe-images-result.dwe-images-bad`), 1);
        await page.evaluate(() => { comfy.up = true; });

        // Paste a workflow: ComfyUI's ordinary save is refused with the form left as typed, an API export is kept and chosen
        await page.click(`${R}[data-action=images-paste-open]`);
        await page.fill(`${R}.dwe-images-paste-form [name=name]`, 'Portraits v2');
        await page.fill(`${R}.dwe-images-paste-form [name=workflow]`, '{"nodes":[],"links":[]}');
        await page.click(`${R}.dwe-images-paste-form button[type=submit]`);
        await page.waitForSelector(`${R}.dwe-images-paste-form .dwe-error`);
        assert.match(await page.textContent(`${R}.dwe-images-paste-form .dwe-error`), /export the workflow as API/);
        assert.equal(await page.inputValue(`${R}.dwe-images-paste-form [name=name]`), 'Portraits v2');
        await page.fill(`${R}.dwe-images-paste-form [name=workflow]`, WORKFLOW);
        await page.click(`${R}.dwe-images-paste-form button[type=submit]`);
        await page.waitForFunction(() => !document.querySelector('#dwe-root .dwe-images-paste-form'));
        assert.deepEqual(await page.evaluate(() => comfy.saved), ['Portraits v2.json']);
        assert.equal((await kept(page)).comfy.workflow, 'Portraits v2.json');
        assert.equal(await page.inputValue(choice('comfy.workflow')), 'Portraits v2.json');
        // The same name again is refused: SillyTavern would write over the one it has without a word
        await page.click(`${R}[data-action=images-paste-open]`);
        await page.fill(`${R}.dwe-images-paste-form [name=name]`, 'portraits V2');
        await page.fill(`${R}.dwe-images-paste-form [name=workflow]`, WORKFLOW);
        await page.click(`${R}.dwe-images-paste-form button[type=submit]`);
        await page.waitForSelector(`${R}.dwe-images-paste-form .dwe-error`);
        assert.match(await page.textContent(`${R}.dwe-images-paste-form .dwe-error`), /already keeps a workflow called "portraits V2"/);
        await page.click(`${R}[data-action=images-paste-cancel]`);
        await page.selectOption(choice('comfy.workflow'), 'Moss.json');
        await page.waitForFunction(() => settings.doomsWorldEngine.images.comfy.workflow === 'Moss.json');

        // The portrait's choices are kept as they are made
        await page.selectOption(choice('portrait.size'), 'tall');
        await page.fill(choice('portrait.loras'), 'moss_style:0.6');
        await page.fill(choice('portrait.negative'), 'text, watermark');
        await page.fill(choice('portrait.style'), 'oil painting');

        // A test picture, held while it is drawn. What is typed meanwhile stays, in the same box, when the picture arrives.
        await page.evaluate(() => holdPictures(comfy));
        await page.click(`${R}[data-action=images-sample]`);
        await page.waitForSelector(`${R}[data-action=images-stop]`);
        assert.equal(await count(page, `${R}[data-image-part=sample] [data-image-clock]`), 1);
        await mark(page, choice('portrait.style'));
        await page.click(choice('portrait.style'));
        await page.keyboard.type(', soft light');
        await page.waitForFunction(() => comfy.asked.length === 1);
        const asked = await page.evaluate(() => comfy.asked.at(-1));
        assert.equal(asked.url, 'http://10.0.0.5:8188');
        assert.match(asked.graph[6].inputs.text, /^oil painting, a weathered traveller/);
        assert.equal(asked.graph[7].inputs.text, 'text, watermark');
        assert.deepEqual([asked.graph[5].inputs.width, asked.graph[5].inputs.height], [864, 1536]);
        assert.deepEqual(asked.graph.dwe_lora_1.inputs, { model: ['4', 0], lora_name: 'moss_style.safetensors', strength_model: 0.6 });
        assert.deepEqual(asked.graph[3].inputs.model, ['dwe_lora_1', 0], 'the sampler takes its model through the LoRA');
        await page.evaluate(() => comfy.release());
        await page.waitForSelector(`${R}.dwe-images-preview img`);
        assert.match(await page.getAttribute(`${R}.dwe-images-preview img`, 'src'), /^blob:/);
        assert.match(await page.textContent(`${R}.dwe-images-preview figcaption`), /Only a test: it is not kept anywhere\. 1 LoRA went into it\./);
        assert.equal(await same(page, choice('portrait.style')), true, 'the box being typed in was not drawn again');
        assert.equal(await page.inputValue(choice('portrait.style')), 'oil painting, soft light');
        assert.equal(await page.evaluate(() => document.activeElement && document.activeElement.dataset.imageChoice), 'portrait.style', 'and it kept the cursor');
        assert.equal(await page.evaluate(() => Object.keys(files).filter(n => /portrait|images/.test(n)).length), 0, 'a test picture is kept nowhere');

        // Stop gives a picture up and says nothing
        await page.evaluate(() => holdPictures(comfy));
        await page.click(`${R}[data-action=images-sample]`);
        await page.click(`${R}[data-action=images-stop]`);
        await page.waitForSelector(`${R}[data-action=images-sample]`);
        assert.equal(await count(page, `${R}[data-image-part=sample] .dwe-error`), 0);
        await page.evaluate(() => comfy.release());

        // ComfyUI's refusal is shown in its own words
        await page.evaluate(() => { comfy.refuse = 'Value not in list: ckpt_name'; });
        await page.click(`${R}[data-action=images-sample]`);
        await page.waitForSelector(`${R}[data-image-part=sample] .dwe-error`);
        assert.match(await page.textContent(`${R}[data-image-part=sample] .dwe-error`), /ComfyUI did not make the picture: Value not in list: ckpt_name\./);
        await page.evaluate(() => { comfy.refuse = ''; });

        // The other source: the page changes its sections, and nothing chosen for ComfyUI is lost
        await page.check(`${R}[data-image-choice=source][value=sillytavern]`);
        await page.waitForSelector(`${R}.dwe-images-st`);
        assert.equal(await count(page, choice('comfy.url')), 0);
        assert.match(await page.textContent(`${R}[data-image-part=status]`), /switched off or not loaded/);
        const now = await kept(page);
        assert.deepEqual([now.source, now.comfy.url, now.comfy.workflow, now.portrait.size, now.portrait.style], ['sillytavern', 'http://10.0.0.5:8188', 'Moss.json', 'tall', 'oil painting, soft light']);
        assert.ok(!JSON.stringify(now).toLowerCase().includes('key'), 'no key is kept with the choices');

        // On a wide screen the list stays beside the section: its row is lit, and any other section is one press away
        assert.equal(await page.getAttribute(`${R}.dwe-set-here`, 'data-section'), 'images');
        await page.click(`${R}.dwe-set-row[data-section="look"]`);
        await page.waitForSelector(`${R}.dwe-settings[data-chosen] .dwe-set-pane[data-pane="look"]`);
        assert.equal(await count(page, choice('source')), 0, 'the section\'s boxes went with it');
        assert.deepEqual(t.errors, []);
    } finally {
        await t.close();
    }
});

test('a character\'s page: a picture is drawn from the sheet as typed, shown first, and theirs once used, with what was typed still there', { skip }, async () => {
    const t = await open();
    const { page } = t;
    try {
        await toMara(page);
        const A = `${R}form.dwe-sheet textarea[name=appearance]`;
        const D = `${R}form.dwe-sheet textarea[name=description]`;
        assert.equal(await page.inputValue(`${R}form.dwe-sheet textarea[name=loras]`), 'mira_face:0.8');
        assert.match(await page.textContent(`${R}.dwe-image-from`), /Pictures: ComfyUI, workflow "Moss\.json"\./);

        // Typed and not saved: that is what the picture is drawn from
        await page.fill(A, 'Blue coat, silver hair');
        await page.fill(D, 'Typed, and not saved yet.');
        await mark(page, D);
        await page.evaluate(() => holdPictures(comfy));
        await page.click(`${R}[data-action=portrait-make]`);
        await page.waitForSelector(`${R}[data-action=portrait-stop]`);
        assert.match(await page.textContent(`${R}.dwe-image-below`), /Drawing Mara from the Appearance box\./);
        await page.waitForFunction(() => comfy.asked.length === 1);
        const asked = await page.evaluate(() => comfy.asked.at(-1).graph);
        assert.equal(asked[6].inputs.text, 'Blue coat, silver hair');
        assert.equal(asked.dwe_lora_1.inputs.lora_name, 'mira_face.safetensors');
        assert.equal(asked.dwe_lora_1.inputs.strength_model, 0.8);
        await page.click(D);
        await page.keyboard.type(' More, while it draws.');
        await page.evaluate(() => comfy.release());
        await page.waitForSelector(`${R}.dwe-image-made img`);
        assert.match(await page.getAttribute(`${R}.dwe-image-made img`, 'src'), /^blob:/);
        assert.match(await page.textContent(`${R}.dwe-image-made figcaption`), /It is not theirs until it is used\. 1 LoRA went into it\./);
        assert.equal(await same(page, D), true, 'the sheet was not drawn again when the picture arrived');
        assert.equal(await page.inputValue(D), 'Typed, and not saved yet. More, while it draws.');
        assert.equal((await library(page)).characters[0].portrait || '', '', 'not theirs yet');

        // Discard: gone, and the button is back
        await page.click(`${R}[data-action=portrait-discard]`);
        assert.equal(await count(page, `${R}.dwe-image-made`), 0);
        assert.equal(await count(page, `${R}[data-action=portrait-make]`), 1);

        // Again, and used: it is the character's picture, as a file of theirs; what was typed is still in the boxes, unsaved
        await page.click(`${R}[data-action=portrait-make]`);
        await page.waitForSelector(`${R}.dwe-image-made img`);
        await page.click(`${R}[data-action=portrait-keep]`);
        await page.waitForSelector(`${R}form.dwe-sheet img.dwe-portrait`);
        await page.waitForFunction(() => !document.querySelector('#dwe-root .dwe-image-made'));
        const mara = (await library(page)).characters[0];
        assert.match(mara.portrait, /^dwe-portrait-char_mara0001-\d+\.(webp|png)$/);
        assert.ok(await page.evaluate((name) => name in pictures, mara.portrait), 'the picture is kept as a file of the character\'s');
        assert.match(await page.getAttribute(`${R}form.dwe-sheet img.dwe-portrait`, 'src'), new RegExp(mara.portrait.replace('.', '\\.')));
        assert.equal(await page.inputValue(A), 'Blue coat, silver hair', 'what was typed came through the redraw');
        assert.equal(await page.inputValue(D), 'Typed, and not saved yet. More, while it draws.');
        assert.deepEqual([mara.appearance, mara.description], ['Red coat, grey eyes.', 'A fixer with a long memory.'], 'and using a picture saved nothing else');
        assert.equal(await count(page, `${R}[data-action=char-portrait-remove]`), 1);

        // Save keeps the sheet, the LoRAs box with it
        await page.fill(`${R}form.dwe-sheet textarea[name=loras]`, 'mira_face:0.9\nmoss_style');
        await page.click(`${R}form.dwe-sheet button[type=submit]`);
        await page.waitForSelector(`${R}.dwe-saved`);
        const saved = (await library(page)).characters[0];
        assert.deepEqual(saved.loras, [{ name: 'mira_face', strength: 0.9 }, { name: 'moss_style', strength: 1 }]);
        assert.equal(saved.appearance, 'Blue coat, silver hair');
        assert.equal(saved.portrait, mara.portrait);

        // "Write it for me": the model's line lands in the box with no redraw, and can be put back
        await mark(page, A);
        await page.evaluate(() => { answers.push('Here is the description:\n\nlate twenties, lean build, blue coat, silver hair'); });
        await page.click(`${R}[data-action=look-write]`);
        await page.waitForFunction(() => document.querySelector('#dwe-root form.dwe-sheet textarea[name=appearance]').value.startsWith('late twenties'));
        assert.equal(await page.inputValue(A), 'late twenties, lean build, blue coat, silver hair');
        assert.equal(await same(page, A), true);
        const request = await page.evaluate(() => asked.at(-1));
        assert.match(request.prompt, /The character: Mara \(she\/her\)/);
        assert.match(request.prompt, /fill in what it leaves out:\nBlue coat, silver hair/);
        await page.waitForSelector(`${R}.dwe-look-says:has-text("Written and saved")`);
        assert.equal((await library(page)).characters[0].appearance, 'late twenties, lean build, blue coat, silver hair', 'what was written is saved at once');
        assert.equal(await same(page, A), true, 'with no redraw');
        assert.equal(await page.isVisible(`${R}[data-action=look-undo]`), true);
        await page.click(`${R}[data-action=look-undo]`);
        assert.equal(await page.inputValue(A), 'Blue coat, silver hair');
        await page.waitForSelector(`${R}.dwe-look-says:has-text("What you had is back, and saved")`);
        assert.equal((await library(page)).characters[0].appearance, 'Blue coat, silver hair', 'putting it back is saved too');

        // Nothing in the Appearance box: said under the picture, and nothing is asked
        const before = await page.evaluate(() => comfy.asked.length);
        await page.fill(A, '   ');
        await page.click(`${R}[data-action=portrait-make]`);
        await page.waitForSelector(`${R}.dwe-image-below .dwe-error`);
        assert.match(await page.textContent(`${R}.dwe-image-below .dwe-error`), /There is nothing to draw from yet\./);
        assert.equal(await page.evaluate(() => comfy.asked.length), before);

        // The Expressions tab says where pictures are set up, and every such line leads to the one page
        await page.click(`${R}.dwe-subtabs .dwe-tab:has-text("Expressions")`);
        await page.waitForSelector(`${R}.dwe-image-from`);
        assert.match(await page.textContent(`${R}.dwe-image-from`), /Mood pictures are added by hand for now/);
        await page.click(`${R}.dwe-image-from [data-action=go]`);
        await onImages(page);
        assert.deepEqual(t.errors, []);
    } finally {
        await t.close();
    }
});

test('with SillyTavern\'s Image Generation as the source the picture is asked of its /sd command, fetched, and its own copy removed', { skip }, async () => {
    const t = await open({ images: { source: 'sillytavern', portrait: { size: 'tall', negative: 'text' } }, sd: true });
    const { page } = t;
    try {
        await toImagesPage(page);
        assert.match(await page.textContent(`${R}[data-image-part=status]`), /Pictures come from SillyTavern's Image Generation, which is set to NovelAI Diffusion\./);
        assert.equal(await count(page, choice('comfy.url')), 0);
        await page.click(`${R}[data-action=images-test]`);
        await page.waitForSelector(`${R}.dwe-images-result.dwe-setting-good`);
        assert.match(await page.textContent(`${R}.dwe-images-result`), /Its own model, sampler and prompt settings apply; the size is the one chosen here\./);

        await leaveSection(page);
        await toMara(page);
        assert.match(await page.textContent(`${R}.dwe-image-from`), /Pictures: SillyTavern's Image Generation \(NovelAI Diffusion\)\./);
        await page.click(`${R}[data-action=portrait-make]`);
        await page.waitForSelector(`${R}.dwe-image-made img`);
        const asked = await page.evaluate(() => sd.asked);
        assert.deepEqual(asked, [{ prompt: 'Red coat, grey eyes.', quiet: 'true', gallery: 'false', negative: 'text', width: '864', height: '1536', stoppable: true }]);
        assert.match(await page.textContent(`${R}.dwe-image-made figcaption`), /1 LoRA was left out: LoRAs are only used when pictures come from ComfyUI\./);
        assert.deepEqual(await page.evaluate(() => sd.deleted), ['user/images/made by sd.png'], 'SillyTavern\'s own copy is not left lying in its images folder');
        assert.equal(await page.evaluate(() => comfy.asked.length), 0);

        await page.click(`${R}[data-action=portrait-keep]`);
        await page.waitForSelector(`${R}form.dwe-sheet img.dwe-portrait`);
        assert.match((await library(page)).characters[0].portrait, /^dwe-portrait-char_mara0001-/);
        assert.deepEqual(t.errors, []);
    } finally {
        await t.close();
    }
});

test('before anything is set up, Generate picture says what is missing and leads to the page', { skip }, async () => {
    const t = await open({ images: null });
    const { page } = t;
    try {
        await toMara(page);
        assert.match(await page.textContent(`${R}.dwe-image-from`), /SillyTavern's Image Generation extension is switched off or not loaded\./);
        assert.match(await page.textContent(`${R}.dwe-image-from [data-action=go]`), /Set up image generation/);
        await page.click(`${R}[data-action=portrait-make]`);
        await page.waitForSelector(`${R}.dwe-image-below .dwe-error`);
        assert.match(await page.textContent(`${R}.dwe-image-below .dwe-error`), /switched off or not loaded\. Pictures are set up on the Image generation page in Settings\./);
        assert.equal(await count(page, `${R}.dwe-image-from .dwe-btn-main`), 1);
        await page.click(`${R}.dwe-image-from [data-action=go]`);
        await onImages(page);
        assert.equal(await page.isChecked(`${R}[data-image-choice=source][value=sillytavern]`), true);
        assert.deepEqual(t.errors, []);
    } finally {
        await t.close();
    }
});

test('on a phone the page and a character\'s new picture fit the screen', { skip }, async () => {
    const t = await open({ phone: true });
    const { page } = t;
    try {
        await toImagesPage(page);
        await page.waitForFunction(() => document.querySelectorAll('#dwe-root [data-image-choice="comfy.workflow"] option').length === 2);
        assert.ok(await sideways(page) <= 0, 'the Image generation page does not scroll sideways');
        await page.click(`${R}[data-action=images-paste-open]`);
        assert.ok(await sideways(page) <= 0, 'nor with the paste form open');
        const wide = await page.evaluate(() => [...document.querySelectorAll('#dwe-root .dwe-images .dwe-input')].filter(el => el.getBoundingClientRect().right > window.innerWidth + 1).length);
        assert.equal(wide, 0, 'every box ends inside the screen');
        await page.click(`${R}[data-action=images-sample]`);
        await page.waitForSelector(`${R}.dwe-images-preview img`);
        assert.ok(await sideways(page) <= 0);
        assert.ok(await page.evaluate(() => document.querySelector('#dwe-root .dwe-images-preview img').getBoundingClientRect().width <= window.innerWidth), 'the test picture is no wider than the screen');

        // On a phone the section is a page of its own: no list beside it, and the crumb in the top bar leads back to the list
        assert.equal(await page.isVisible(`${R}.dwe-set-rail`), false);
        assert.equal(await page.isVisible(`${R}.dwe-head-row .dwe-tabs`), false);
        assert.deepEqual(await page.locator(`${R}.dwe-head-row .dwe-crumb`).allTextContents(), ['Settings', 'Image generation']);
        await page.click(`${R}.dwe-head-row button.dwe-crumb:has-text("Settings")`);
        await onList(page);
        assert.equal(await page.isVisible(`${R}.dwe-set-rail`), true);
        assert.equal(await page.isVisible(`${R}.dwe-set-pane`), false, 'the list alone');
        assert.ok(await sideways(page) <= 0, 'the list of sections does not scroll sideways');
        await toMara(page);
        await page.click(`${R}[data-action=portrait-make]`);
        await page.waitForSelector(`${R}.dwe-image-made img`);
        assert.ok(await sideways(page) <= 0, 'a character\'s page with a new picture does not scroll sideways');
        const buttons = await page.evaluate(() => [...document.querySelectorAll('#dwe-root .dwe-image-made .dwe-btn')].map(b => { const r = b.getBoundingClientRect(); return r.left >= 0 && r.right <= window.innerWidth + 1 && r.height >= 30; }));
        assert.deepEqual(buttons, [true, true, true], 'Use this picture, Try again and Discard are all on the screen and big enough to press');
        assert.deepEqual(t.errors, []);
    } finally {
        await t.close();
    }
});

// ─── "Copy DES's image settings" ───────────────────────────────────────────

/**
 * A workflow as one made for DES is written: it names its own model, text encoder and VAE, and has the prompt inside a
 * longer piece of text.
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
});

const roxy = 'char_roxy0001';

/** DES as its Long Shot build keeps it, in a folder of another name: its image settings, and LoRAs for Roxy, who was brought here before LoRAs came along. */
const DES = {
    key: 'colored-dialogues',
    settings: {
        userCharacters: {},
        characterInjection: { Roxy: { description: 'Roxy.' } },
        characterLoras: { Roxy: 'roxy_face:0.8' },
        knownCharacters: { Roxy: {} },
        characterColors: {},
        imageGen: {
            v: 1, source: 'comfy',
            comfy: { url: 'http://127.0.0.1:8189', workflow: 'DES Scene Moss.json', steps: 8, cfg: 1, sampler: 'er_sde', scheduler: 'simple', model: '', clip: '', vae: '', timeoutSec: 300 },
            portraits: { mode: 'off', size: 'portrait', preamble: 'moss style, portrait', negative: '', notify: true, loras: [{ name: 'moss_style', strength: 0.6 }] },
            places: { size: 'square', preamble: '', negative: '', auto: false },
        },
        scenePictures: { enabled: true, every: 4, window: 14, size: 'landscape', preamble: 'cinematic', negative: '', guide: '' },
    },
    workflows: { 'DES Scene Moss.json': DES_WORKFLOW },
    characters: [{ id: roxy, name: 'Roxy', kind: 'npc', description: 'Roxy.', color: '#d070c0', imported: { from: 'des', key: 'npc:roxy', name: 'Roxy', pending: false, at: 1 }, created: 1, updated: 1 }],
};

const DES_PART = `${R}[data-image-part=des]`;

test('"Copy DES\'s image settings": shown first, brought on "Use these here", tested, and a picture drawn with DES\'s own workflow', { skip }, async () => {
    const t = await open({ images: {}, des: DES });
    const { page } = t;
    try {
        // The Workshop first, so the app holds the library: a copy of it must not be left stale by what the button saves
        await page.click(`${R}.dwe-tab:has-text("Characters")`);
        await page.waitForSelector(`${R}.dwe-item-open:has-text("Roxy")`);
        await toImagesPage(page);
        assert.equal(await count(page, choice('comfy.url')), 0, 'SillyTavern\'s extension is the source to begin with');
        assert.equal(await page.textContent(`${DES_PART} [data-action=images-des-look]`), 'Copy DES\'s image settings');

        // Something typed in a box DES leaves empty, and the button pressed straight from it: the box is kept, and the press is not lost
        await page.fill(choice('portrait.negative'), 'my own words');
        await page.click(`${DES_PART} [data-action=images-des-look]`);
        await page.waitForSelector(`${DES_PART} .dwe-images-des-panel [data-action=images-des-use]`);
        assert.equal((await kept(page)).portrait.negative, 'my own words');
        assert.equal(await count(page, `${DES_PART} [data-des-line]`), 18);
        assert.equal(await count(page, `${DES_PART} .dwe-images-des-new`), 17, 'only the shape of scene pictures is the same here already');
        assert.match(await page.textContent(`${DES_PART} [data-des-line="comfy.workflow"]`), /Workflow\s*DES Scene Moss\s*here now: empty/);
        assert.match(await page.textContent(`${DES_PART} [data-des-line="comfy.url"]`), /http:\/\/127\.0\.0\.1:8189\s*here now: http:\/\/127\.0\.0\.1:8188/);
        assert.match(await page.textContent(`${DES_PART} [data-des-line="scene.size"]`), /the same here/);
        // DES's own Model, CLIP and VAE boxes are empty: the names are read out of its workflow, and said to be
        assert.match(await page.textContent(`${DES_PART} [data-des-line="comfy.model"]`), /Model\s*moss_image\.safetensors\s*named in DES's workflow,\s*here now: empty/);
        assert.match(await page.textContent(`${DES_PART} [data-des-line="comfy.clip"]`), /CLIP\s*big_text_encoder\.safetensors\s*named in DES's workflow,\s*here now: empty/);
        assert.match(await page.textContent(`${DES_PART} [data-des-line="comfy.vae"]`), /VAE\s*small-vae\.safetensors\s*named in DES's workflow,\s*here now: empty/);
        assert.match(await page.textContent(`${DES_PART} .dwe-images-des-workflow`), /This workflow names its own model \(moss_image\.safetensors\), text encoder \(big_text_encoder\.safetensors\) and VAE \(small-vae\.safetensors\), so it takes nothing from the Model, CLIP and VAE boxes\./);
        assert.match(await page.textContent(`${DES_PART} .dwe-images-des-notes`), /DES leaves its Model, CLIP and VAE boxes empty, because its workflow loads those files itself\./);
        assert.match(await page.textContent(`${DES_PART} .dwe-images-des-loras`), /1 character here has no LoRAs where DES keeps some/);
        assert.match(await page.textContent(`${DES_PART} .dwe-images-des-notes`), /DES draws scene pictures by itself\. Here that switch stays as you set it/);
        assert.deepEqual([(await kept(page)).source, (await kept(page)).comfy.workflow], ['sillytavern', ''], 'looking changes nothing');
        assert.deepEqual((await library(page)).characters.find(c => c.id === roxy).loras || [], []);
        assert.equal(await page.isDisabled(`${DES_PART} [data-action=images-des-look]`), true);

        // "Leave mine as they are", then the button again
        await page.click(`${DES_PART} [data-action=images-des-leave]`);
        await page.waitForFunction(() => !document.querySelector('#dwe-root .dwe-images-des-panel'));
        assert.equal((await kept(page)).source, 'sillytavern');
        await page.click(`${DES_PART} [data-action=images-des-look]`);
        await page.waitForSelector(`${DES_PART} [data-action=images-des-use]`);

        // "Use these here": the section is drawn with DES's choices in its boxes, the source is tested, and the page says it can draw
        await page.click(`${DES_PART} [data-action=images-des-use]`);
        await page.waitForSelector(`${DES_PART} .dwe-images-result.dwe-setting-good`);
        assert.equal(await page.textContent(`${DES_PART} .dwe-images-result`), '17 choices here were changed to what DES keeps. 1 character who had no LoRAs here got the ones DES keeps for them.');
        assert.equal(await page.inputValue(choice('comfy.url')), 'http://127.0.0.1:8189');
        await page.waitForFunction(() => document.querySelectorAll('#dwe-root [data-image-choice="comfy.workflow"] option').length === 3);
        assert.equal(await page.inputValue(choice('comfy.workflow')), 'DES Scene Moss.json');
        assert.deepEqual([await page.inputValue(choice('comfy.steps')), await page.inputValue(choice('comfy.cfg')), await page.inputValue(choice('comfy.sampler')), await page.inputValue(choice('comfy.scheduler')), await page.inputValue(choice('comfy.timeout'))], ['8', '1', 'er_sde', 'simple', '300']);
        assert.deepEqual([await page.inputValue(choice('comfy.model')), await page.inputValue(choice('comfy.clip')), await page.inputValue(choice('comfy.vae'))], ['moss_image.safetensors', 'big_text_encoder.safetensors', 'small-vae.safetensors'], 'all the model info: the files DES\'s workflow names, for a workflow that asks for them');
        assert.deepEqual([await page.inputValue(choice('portrait.size')), await page.inputValue(choice('portrait.style')), await page.inputValue(choice('portrait.loras')), await page.inputValue(choice('portrait.negative'))], ['tall', 'moss style, portrait', 'moss_style:0.6', 'my own words']);
        assert.deepEqual([await page.inputValue(choice('scene.every')), await page.inputValue(choice('scene.read')), await page.inputValue(choice('scene.style'))], ['4', '14', 'cinematic']);
        assert.equal(await page.isChecked(choice('scene.on')), false, 'DES drew scene pictures by itself; here that is still off');
        await page.waitForSelector(`${R}[data-image-part=tested] .dwe-images-result`);
        const tested = await page.textContent(`${R}[data-image-part=tested] .dwe-images-result`);
        assert.match(tested, /ComfyUI answered at http:\/\/127\.0\.0\.1:8189, and the workflow "DES Scene Moss\.json" is ready\. This workflow names its own model \(moss_image\.safetensors\)/);
        assert.ok(!/%model%/.test(tested), 'no "%model%: fill in the matching box" is left');
        assert.equal(await count(page, `${R}[data-image-part=tested] .dwe-images-bad`), 0);
        assert.match(await page.textContent(`${R}[data-image-part=needs]`), /names its own model \(moss_image\.safetensors\), text encoder \(big_text_encoder\.safetensors\) and VAE \(small-vae\.safetensors\), so it takes nothing from the Model, CLIP and VAE boxes/);
        assert.match(await page.textContent(`${R}[data-image-part=status]`), /Pictures come from ComfyUI at http:\/\/127\.0\.0\.1:8189, with the workflow "DES Scene Moss\.json"\./);
        const now = await kept(page);
        assert.deepEqual([now.source, now.comfy.workflow, now.scene.on], ['comfy', 'DES Scene Moss.json', false]);
        assert.deepEqual((await library(page)).characters.find(c => c.id === roxy).loras, [{ name: 'roxy_face', strength: 0.8 }]);
        assert.deepEqual((await library(page)).characters.find(c => c.id === ids.mara).loras, [{ name: 'mira_face', strength: 0.8 }], 'LoRAs set here are as they were');
        assert.deepEqual(await page.evaluate((key) => JSON.stringify(settings[key]), DES.key), JSON.stringify(DES.settings), 'DES was only read');

        // A test picture: DES's workflow is filled the way DES fills it, at DES's address
        await page.click(`${R}[data-action=images-sample]`);
        await page.waitForSelector(`${R}.dwe-images-preview img`);
        const asked = await page.evaluate(() => comfy.asked[0]);
        assert.equal(asked.url, 'http://127.0.0.1:8189');
        assert.match(asked.graph[5].inputs.text, /^Anime illustration, moss style, portrait, a weathered traveller .*, clean line art$/);
        assert.deepEqual([asked.graph[8].inputs.steps, asked.graph[8].inputs.cfg, asked.graph[8].inputs.sampler_name, asked.graph[7].inputs.width, asked.graph[7].inputs.height], [8, 1, 'er_sde', 864, 1536]);
        assert.equal(asked.graph[10].inputs.filename_prefix, 'DES/%year%/scene', 'ComfyUI\'s own words are left for ComfyUI');
        assert.deepEqual(asked.graph.dwe_lora_1.inputs, { model: ['1', 0], lora_name: 'moss_style.safetensors', strength_model: 0.6 });
        assert.ok(!JSON.stringify(asked.graph).includes('%prompt%'));

        // Pressed again: nothing is left to bring
        await page.click(`${DES_PART} [data-action=images-des-look]`);
        await page.waitForSelector(`${DES_PART} .dwe-images-des-panel`);
        assert.match(await page.textContent(`${DES_PART} .dwe-images-des-panel`), /Everything DES keeps for pictures is already set here\./);
        assert.equal(await count(page, `${DES_PART} [data-action=images-des-use]`), 0);
        await page.click(`${DES_PART} [data-action=images-des-leave]`);

        // The Workshop holds the library as it was saved: Roxy's LoRAs are in her box, and saving her sheet keeps them
        await page.click(`${R}.dwe-tab:has-text("Characters")`);
        await page.click(`${R}.dwe-item-open:has-text("Roxy")`);
        await page.waitForSelector(`${R}form.dwe-sheet [name=loras]`);
        assert.equal(await page.inputValue(`${R}form.dwe-sheet [name=loras]`), 'roxy_face:0.8');
        await page.fill(`${R}form.dwe-sheet [name=description]`, 'Roxy, a little older.');
        await page.click(`${R}form.dwe-sheet button[type=submit]`);
        await page.waitForFunction((id) => JSON.parse(files['dwe-characters.json']).characters.find(c => c.id === id).description === 'Roxy, a little older.', roxy);
        assert.deepEqual((await library(page)).characters.find(c => c.id === roxy).loras, [{ name: 'roxy_face', strength: 0.8 }]);
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});

test('on a phone what DES keeps is listed within the screen, and without DES there is no button', { skip }, async () => {
    const t = await open({ phone: true, images: {}, des: DES });
    const { page } = t;
    try {
        await toImagesPage(page);
        await page.click(`${DES_PART} [data-action=images-des-look]`);
        await page.waitForSelector(`${DES_PART} [data-action=images-des-use]`);
        assert.ok(await sideways(page) <= 0, 'nothing runs off the side');
        const wide = await page.evaluate(() => { const panel = document.querySelector('#dwe-root .dwe-images-des-panel').getBoundingClientRect(); return [...document.querySelectorAll('#dwe-root [data-des-line]')].every(el => { const r = el.getBoundingClientRect(); return r.left >= panel.left && r.right <= panel.right + 0.5; }); });
        assert.equal(wide, true, 'every line is inside its panel');
        await page.click(`${DES_PART} [data-action=images-des-use]`);
        await page.waitForSelector(`${R}[data-image-part=tested] .dwe-images-result`);
        assert.equal(await page.inputValue(choice('comfy.workflow')), 'DES Scene Moss.json');
        assert.ok(await sideways(page) <= 0);
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }

    const bare = await open({ images: {} });
    try {
        await toImagesPage(bare.page);
        assert.equal(await count(bare.page, `${DES_PART}`), 1);
        assert.equal(await count(bare.page, `${DES_PART} button`), 0, 'DES was never used in this SillyTavern: nothing is offered');
        assert.deepEqual(bare.errors, []);
    } finally { await bare.close(); }
});
