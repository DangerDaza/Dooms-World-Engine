/**
 * The vault's pictures (docs/Pictures): the screens as shots.mjs takes
 * them, and two it doesn't reach, each saved as a small WebP for the pages
 * of the vault to show.
 *
 *     node test/support/vaultPictures.mjs                             every picture
 *     node test/support/vaultPictures.mjs worlds-desktop settings-desktop     only these
 *
 * A few show Dooms World Engine beside SillyTavern's own top bar and
 * screen, which the stand-in page only sketches, so they are taken inside
 * a real SillyTavern (FROM_REAL): they need DWE_ST_DIR set (see
 * realSt.mjs), are left as they are when every picture is asked for
 * without it, and are refused by name without it.
 *
 * Give the names of the pictures a change touched, so the others stay as
 * they are in git: a picture taken again is never the same file byte for
 * byte, even when nothing on it moved.
 *
 * Not a test: it makes pictures for a person to look at. Needs Playwright,
 * like shots.mjs.
 */
import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serveStandIn, seedChapter, enterSeeded, ROOT } from './standIn.mjs';
import { findChromium } from './realSt.mjs';

export const OUT = path.join(ROOT, 'docs', 'Pictures');

/** A wide picture is saved this wide, a phone's this wide: half of what was taken, which is plenty on a page. */
const WIDE = 1280;
const PHONE = 585;

/** The vault's name for a picture: the picture of shots.mjs it is made from. A new picture for the vault is a line here. */
export const FROM_SHOTS = Object.freeze({
    'worlds-desktop': 'worlds-desktop',
    'worlds-phone': 'worlds-phone',
    'worlds-edit-desktop': 'worlds-edit-desktop',
    'campaign-cards-desktop': 'world-desktop',
    'campaign-cards-phone': 'world-phone',
    'campaign-form-desktop': 'world-campaign-edit-desktop',
    'campaign-desktop': 'campaign-continue-desktop',
    'scene-zero-intros-desktop': 'campaign-desktop',
    'scene-zero-new-story-desktop': 'campaign-story-new-desktop',
    'scene-zero-new-story-phone': 'campaign-story-new-phone',
    'scene-zero-story-desktop': 'story-intro-desktop',
    'scene-zero-written-desktop': 'campaign-intro-written-desktop',
    'scene-zero-card-intros-desktop': 'campaign-intro-cards-desktop',
    'scene-zero-card-intros-phone': 'campaign-intro-cards-phone',
    'chapter-list-desktop': 'story-chapters-desktop',
    'chapter-start-desktop': 'story-start-desktop',
    'chapter-finish-desktop': 'story-finish-desktop',
    'cast-chat-rows-desktop': 'chapter-rows-desktop',
    'cast-chat-cards-desktop': 'chapter-cards-desktop',
    'cast-chat-rows-phone': 'chapter-rows-end-phone',
    'chapter-options-desktop': 'chapter-options-desktop',
    'chapter-writing-phone': 'chapter-writing-phone',
    'chapter-finished-desktop': 'chapter-finished-desktop',
    'cast-view-phone': 'chapter-rows-phone',
    'cast-view-character-desktop': 'cast-view-character-desktop',
    'cast-view-scene-desktop': 'cast-view-scene-desktop',
    'cast-view-arriving-desktop': 'cast-view-arriving-desktop',
    'cast-view-full-phone': 'cast-view-full-phone',
    'atlas-page-phone': 'atlas-phone',
    'triple-tap-menu-phone': 'triple-tap-menu-phone',
    'prompt-viewer-desktop': 'prompt-viewer-desktop',
    'prompt-viewer-phone': 'prompt-viewer-phone',
    'items-panel-desktop': 'chapter-items-desktop',
    'items-panel-phone': 'chapter-items-phone',
    'items-item-desktop': 'chapter-item-desktop',
    'quests-story-desktop': 'story-quests-desktop',
    'quests-chapter-desktop': 'chapter-quests-desktop',
    'quests-chapter-phone': 'chapter-quests-phone',
    'quests-offer-phone': 'chapter-quest-offer-phone',
    'workshop-list-desktop': 'characters-desktop',
    'workshop-list-phone': 'characters-phone',
    'workshop-find-desktop': 'characters-find-desktop',
    'workshop-where-desktop': 'characters-where-desktop',
    'workshop-identity-desktop': 'character-desktop',
    'workshop-personality-desktop': 'character-personality-desktop',
    'workshop-expressions-desktop': 'character-moods-desktop',
    'workshop-voice-desktop': 'character-voice-desktop',
    'workshop-stats-desktop': 'character-stats-desktop',
    'campaign-versions-desktop': 'character-version-desktop',
    'campaign-versions-new-desktop': 'character-version-new-desktop',
    'campaign-versions-phone': 'character-version-phone',
    'copy-from-des-desktop': 'des-copy-desktop',
    'copy-from-des-phone': 'des-copy-phone',
    'lorebooks-desktop': 'lore-entry-desktop',
    'lorebooks-attach-desktop': 'lore-attach-desktop',
    'lorebooks-select-several-desktop': 'lore-select-attach-desktop',
    'lorebooks-phone': 'lorebook-phone',
    'settings-desktop': 'settings-desktop',
    'settings-phone': 'settings-phone',
    'settings-section-desktop': 'settings-cast-chat-desktop',
    'settings-section-phone': 'settings-cast-chat-phone',
    'dice-rolls-desktop': 'chapter-dice-desktop',
    'dice-rolls-phone': 'chapter-dice-phone',
    'dice-picker-desktop': 'chapter-dice-picker-desktop',
    'dice-picker-phone': 'chapter-dice-picker-phone',
    'dice-waiting-desktop': 'chapter-dice-waiting-desktop',
    'ordinary-chat-desktop': 'chat-ordinary-desktop',
    'ordinary-chat-phone': 'chat-ordinary-phone',
    'memory-panel-desktop': 'chapter-memory-desktop',
    'memory-panel-phone': 'chapter-memory-phone',
    'note-panel-desktop': 'chapter-note-desktop',
    'note-panel-phone': 'chapter-note-phone',
    'note-settings-desktop': 'settings-narrator-desktop',
    'workshop-memory-desktop': 'character-memory-desktop',
    'reading-aloud-settings-desktop': 'settings-voice-desktop',
    'reading-aloud-voice-tab-desktop': 'character-voice-on-desktop',
    'reading-aloud-cast-chat-desktop': 'chapter-voice-desktop',
    'reading-aloud-cast-chat-phone': 'chapter-voice-phone',
    'image-generation-desktop': 'images-page-desktop',
    'image-generation-sillytavern-desktop': 'images-page-sillytavern-desktop',
    'image-generation-test-picture-desktop': 'images-page-sample-desktop',
    'image-generation-des-desktop': 'images-des-desktop',
    'image-generation-des-brought-desktop': 'images-des-brought-desktop',
    'image-generation-workshop-desktop': 'character-picture-new-desktop',
    'image-generation-workshop-phone': 'character-picture-new-phone',
    'scene-picture-desktop': 'chapter-scenepic-desktop',
    'scene-picture-phone': 'chapter-scenepic-phone',
    'scene-picture-drawing-desktop': 'chapter-scenepic-making-desktop',
    'scene-picture-remove-desktop': 'chapter-scenepic-remove-desktop',
    'scene-picture-settings-desktop': 'images-page-scenes-desktop',
    'world-export-desktop': 'world-export-desktop',
    'world-import-desktop': 'world-import-review-desktop',
    'world-import-phone': 'world-import-review-phone',
});

/**
 * The pictures taken inside a real SillyTavern (shots.mjs --st), because SillyTavern's own top bar or chat screen
 * is what they show: the vault's name, and the picture of shots.mjs it is made from.
 */
export const FROM_REAL = Object.freeze({
    'how-chats-open-desktop': 'chapter-rows-desktop',
    'how-chats-open-phone': 'chapter-rows-end-phone',
    'own-screen-menu': 'chat-own-screen-desktop',
});
const realAtHand = () => !!(process.env.DWE_ST_DIR || (process.env.DWE_ST_URL && process.env.DWE_ST_DATA));

/** The pictures taken with a fuller library (shots.mjs --crowd), so the Workshop's tiles show as they do with a real one, and how many are added. */
export const CROWDED = Object.freeze(['workshop-list-desktop', 'workshop-list-phone', 'workshop-find-desktop', 'workshop-where-desktop']);
const CROWD = 60;

/**
 * The ones taken here, over the stand-in page: the D button's menu, the screen it leads to from an ordinary chat,
 * a reply that failed in Cast Chat (the note under the message, at a desk and on a phone with its Details open),
 * and a missing portrait drawn by itself (while it is drawn, once it is on the card, and the switch in Settings).
 */
export const TAKEN_HERE = Object.freeze([
    'd-button-menu', 'make-chat-a-chapter-desktop', 'reply-failed-desktop', 'reply-failed-phone',
    'missing-portrait-drawing-desktop', 'missing-portrait-done-desktop', 'missing-portrait-done-phone', 'missing-portrait-settings-desktop',
]);

/** A short chapter for the pictures of a reply that failed, and the answer that fails it: a service out of free requests. */
const FAILED_CHAT = [
    { name: 'Narrator', is_user: false, is_system: false, extra: {}, mes: 'Rain sheets off the overpass. The buyer\'s car idles at the far end, lights off.\n\n<say name="Mara" mood="wary">"He came alone. That is either very good or very bad."</say>' },
    { name: 'Jack', is_user: true, is_system: false, extra: {}, mes: 'I keep the case under my coat and walk out to meet him.' },
    { name: 'Narrator', is_user: false, is_system: false, extra: {}, mes: 'Gravel shifts under your boots. A window slides down a hand\'s width.\n\n<say name="Mara" mood="wary">"Slowly, Jack."</say>' },
];
const FAILED_ANSWER = { status: 429, statusText: 'Too Many Requests', body: JSON.stringify({ error: { message: 'Rate limit exceeded: free-models-per-day. Add 10 credits to unlock 1000 free model requests per day', code: 429 } }), title: 'Chat Completion API', text: 'Rate limit exceeded: free-models-per-day' };

/** The pictures of a reply that failed: a fresh page each, a message sent, and the note that stands under it. [{ name, png, width }] */
async function takeFailed(browser, names) {
    const taken = [];
    for (const name of names) {
        const phone = name.endsWith('-phone');
        const server = await serveStandIn();
        const page = await browser.newPage(phone ? { viewport: { width: 390, height: 760 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true } : { viewport: { width: 1200, height: 700 }, deviceScaleFactor: 2 });
        try {
            await page.goto(server.url);
            await page.waitForSelector('#dwe-menu-open');
            if (phone) await page.evaluate(() => document.body.classList.add('phone'));
            await seedChapter(page, { messages: FAILED_CHAT });
            await page.evaluate((answer) => { settings.doomsWorldEngine = { ...settings.doomsWorldEngine, memory: { on: false } }; window.noticeMs = 50; failures.push(answer); }, FAILED_ANSWER);
            await enterSeeded(page);
            await page.fill('.dwe-ch-box', 'I hold the case up where he can see it, and wait.');
            await page.click('.dwe-ch-send');
            await page.waitForFunction(() => /The answer said/.test(document.querySelector('.dwe-fail-said')?.textContent || ''));
            if (phone) { await page.click('.dwe-fail-details summary'); await page.waitForSelector('.dwe-fail-raw', { state: 'visible' }); }
            await page.waitForTimeout(400);    // the app fades in, and SillyTavern's own notice goes: a picture taken at once comes out dim
            taken.push({ name, png: await page.screenshot(), width: phone ? PHONE : 1200 });
        } finally {
            await page.close();
            await server.close();
        }
    }
    return taken;
}

/** A short chapter for the pictures of a missing portrait: Odo is in the scene and has none, Jack has his. */
const MILL_CHAT = [
    { name: 'Jack', is_user: true, is_system: false, extra: {}, mes: 'I knock at the mill door, twice, and wait in the rain.' },
    { name: 'Narrator', is_user: false, is_system: false, extra: {}, mes: 'Nothing for a while but the wheel turning in the race. Then a bolt draws back.' },
];
const MILL_REPLY = 'The door opens a hand\'s width. Flour hangs in the lamplight behind an old man in an apron.\n\n<say name="Odo" mood="wary">"Who\'s there at this hour? The road\'s no place for anyone tonight."</say>';
const MILL_PEOPLE = [
    { id: 'char_jack0001', name: 'Jack', kind: 'player', appearance: 'A lean man of thirty, sandy hair, a patched grey coat.', portrait: 'dwe-portrait-char_jack0001-1.png', color: '#7fb4ff', created: 1, updated: 1 },
    { id: 'char_odoo0001', name: 'Odo', kind: 'npc', pronouns: 'he/him', description: 'The miller, old and kind.', loras: [{ name: 'odo_face', strength: 0.7 }], color: '#e0b070', created: 1, updated: 1 },
];
const MILL_WORKFLOW = JSON.stringify({
    3: { class_type: 'KSampler', inputs: { seed: '%seed%', steps: '%steps%', cfg: '%scale%', sampler_name: '%sampler%', scheduler: '%scheduler%', denoise: 1, model: ['4', 0], positive: ['6', 0], negative: ['7', 0], latent_image: ['5', 0] } },
    4: { class_type: 'CheckpointLoaderSimple', inputs: { ckpt_name: 'moss.safetensors' } },
    5: { class_type: 'EmptyLatentImage', inputs: { width: '%width%', height: '%height%', batch_size: 1 } },
    6: { class_type: 'CLIPTextEncode', inputs: { text: '%prompt%', clip: ['4', 1] } },
    7: { class_type: 'CLIPTextEncode', inputs: { text: '%negative_prompt%', clip: ['4', 1] } },
    8: { class_type: 'VAEDecode', inputs: { samples: ['3', 0], vae: ['4', 2] } },
    9: { class_type: 'SaveImage', inputs: { filename_prefix: 'SillyTavern', images: ['8', 0] } },
});

/**
 * The pictures of a portrait drawn by itself: the line over the message box while Odo is drawn, the picture on his
 * card after, and the switch in Settings. ComfyUI is stood in for behind SillyTavern's routes, and "draws" a plain
 * painted head; the model that writes his empty Appearance box is the page's own. [{ name, png, width }]
 */
async function takeMissing(browser, names) {
    const taken = [];
    const desk = names.filter(n => n.endsWith('-desktop'));
    const phone = names.filter(n => n.endsWith('-phone'));
    for (const wanted of [desk, phone]) {
        if (!wanted.length) continue;
        const onPhone = wanted === phone;
        const server = await serveStandIn();
        const page = await browser.newPage(onPhone ? { viewport: { width: 390, height: 760 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true } : { viewport: { width: 1200, height: 700 }, deviceScaleFactor: 2 });
        try {
            await page.route('**/user/files/dwe-portrait-*', async (route) => {
                const name = decodeURIComponent(new URL(route.request().url()).pathname.split('/').pop());
                const data = await page.evaluate((n) => (window.pictures && window.pictures[n]) || null, name);
                if (!data) return route.fulfill({ status: 404, body: '' });
                return route.fulfill({ status: 200, contentType: name.endsWith('.webp') ? 'image/webp' : 'image/png', body: Buffer.from(data, 'base64') });
            });
            await page.goto(server.url);
            await page.waitForSelector('#dwe-menu-open');
            if (onPhone) await page.evaluate(() => document.body.classList.add('phone'));
            await seedChapter(page, { messages: MILL_CHAT, characters: MILL_PEOPLE });
            await page.evaluate((workflow) => {
                settings.doomsWorldEngine = { ...settings.doomsWorldEngine, memory: { on: false }, images: { source: 'comfy', comfy: { workflow: 'Moss.json' }, portrait: { auto: true, style: 'oil portrait, head and shoulders' } } };
                /** A plain painted head: background, shoulders, face, hair or beard. */
                const head = (ground, coat, skin, hair, beard) => {
                    const canvas = document.createElement('canvas');
                    canvas.width = 256; canvas.height = 256;
                    const g = canvas.getContext('2d');
                    const bg = g.createRadialGradient(128, 90, 20, 128, 128, 200);
                    bg.addColorStop(0, ground[0]); bg.addColorStop(1, ground[1]);
                    g.fillStyle = bg; g.fillRect(0, 0, 256, 256);
                    g.fillStyle = coat; g.beginPath(); g.ellipse(128, 262, 112, 78, 0, 0, Math.PI * 2); g.fill();
                    g.fillStyle = skin; g.beginPath(); g.ellipse(128, 118, 50, 62, 0, 0, Math.PI * 2); g.fill();
                    g.fillStyle = hair; g.beginPath(); g.ellipse(128, 76, 54, 30, 0, Math.PI, Math.PI * 2); g.fill();
                    if (beard) { g.fillStyle = beard; g.beginPath(); g.ellipse(128, 156, 44, 42, 0, 0, Math.PI); g.fill(); }
                    return canvas.toDataURL('image/png').split(',')[1];
                };
                window.pictures = { 'dwe-portrait-char_jack0001-1.png': head(['#4a5a70', '#1c2230'], '#5a5f66', '#d9b08c', '#c8a060', '') };
                const odo = head(['#7a6040', '#2a2018'], '#e8e2d0', '#e0b890', '#f2f0ea', '#f2f0ea');
                window.comfy = { workflows: { 'Moss.json': workflow }, hold: null };
                window.holdPictures = () => { comfy.hold = new Promise((r) => { comfy.release = () => { comfy.hold = null; r(); }; }); };
                const before = window.fetch;
                window.fetch = async (url, opt = {}) => {
                    const u = String(url);
                    const body = () => JSON.parse(opt.body || '{}');
                    if (u === '/api/sd/comfy/workflows') return new Response(JSON.stringify(Object.keys(comfy.workflows)));
                    if (u === '/api/sd/comfy/workflow') return new Response(JSON.stringify(comfy.workflows[body().file_name] || '{}'));
                    if (u === '/api/sd/comfy/ping') return new Response('');
                    if (u === '/api/sd/comfy/generate') {
                        if (comfy.hold) await comfy.hold;
                        return new Response(JSON.stringify({ format: 'png', data: odo }));
                    }
                    return before(url, opt);
                };
                stctx.generateRaw = async (request) => {
                    await new Promise(r => setTimeout(r, 30));
                    if (!/You describe how a character looks/.test(request.systemPrompt || '')) return '{}';
                    return 'an old man with a white beard, broad shoulders, a flour-white apron';
                };
            }, MILL_WORKFLOW);
            await enterSeeded(page);
            await page.evaluate(() => holdPictures());
            await page.evaluate((r) => { replies.push(r); }, MILL_REPLY);
            await page.fill('.dwe-ch-box', 'I pull my hood back so he can see my face.');
            await page.click('.dwe-ch-send');
            await page.waitForFunction(() => /Drawing one/.test(document.querySelector('.dwe-autoportrait-bar')?.textContent || ''), null, { timeout: 15000 });
            await page.waitForTimeout(2200);    // a count of seconds that reads like one
            const shot = async (name) => { await page.waitForTimeout(400); taken.push({ name, png: await page.screenshot(), width: onPhone ? PHONE : 1200 }); };
            if (wanted.includes('missing-portrait-drawing-desktop')) await shot('missing-portrait-drawing-desktop');
            await page.evaluate(() => comfy.release());
            await page.waitForFunction(() => /has a picture now/.test(document.querySelector('.dwe-autoportrait-bar')?.textContent || ''), null, { timeout: 15000 });
            await page.waitForFunction(() => [...document.querySelectorAll('.dwe-cv-pic img, .dwe-cv-face img')].some(img => /char_odoo0001/.test(img.src) && img.complete && img.naturalWidth > 0), null, { timeout: 15000 }).catch(() => {});
            for (const name of ['missing-portrait-done-desktop', 'missing-portrait-done-phone']) if (wanted.includes(name)) await shot(name);
            if (wanted.includes('missing-portrait-settings-desktop')) {
                await page.click('#dwe-d .dwe-d-button');
                await page.click('.dwe-d-menu [data-do="settings"]');
                await page.click('#dwe-root .dwe-set-row[data-section="images"]');
                const part = page.locator('#dwe-root [data-image-choice="portrait.auto"]');
                await part.waitFor();
                await part.scrollIntoViewIfNeeded();
                await page.waitForTimeout(400);
                const box = await page.evaluate(() => {    // the Portraits part, from its heading down to the switch
                    const input = document.querySelector('#dwe-root [data-image-choice="portrait.auto"]');
                    const r = input.closest('.dwe-images-kind').getBoundingClientRect();
                    const end = input.closest('label').getBoundingClientRect().bottom;
                    return { x: r.left, y: r.top, width: r.width, height: end - r.top };
                });
                const clip = { x: Math.max(0, box.x - 16), y: Math.max(0, box.y - 16), width: box.width + 32, height: box.height + 40 };
                taken.push({ name: 'missing-portrait-settings-desktop', png: await page.screenshot({ clip }), width: Math.round(clip.width) });
            }
        } finally {
            await page.close();
            await server.close();
        }
    }
    return taken;
}

const ORDINARY_CHAT = [
    { name: 'Seraphina', is_user: false, is_system: false, mes: 'The forest is quiet tonight.', extra: {}, send_date: 'December 1, 2026 9:00pm' },
    { name: 'Jack', is_user: true, is_system: false, mes: 'I light a fire.', extra: {}, send_date: 'December 1, 2026 9:01pm' },
];

/** The two pictures shots.mjs has no way to: [{ name, png, width }]. */
async function takeHere(browser, names) {
    if (!names.length) return [];
    const server = await serveStandIn();
    const page = await browser.newPage({ viewport: { width: 1200, height: 660 }, deviceScaleFactor: 2 });
    const taken = [];
    try {
        await page.goto(server.url);
        await page.waitForSelector('#dwe-d .dwe-d-button');
        await seedChapter(page);
        await page.click('#dwe-d .dwe-d-button');    // the app is left in the Workshop first, so the menu has its "Worlds" line: the way to the top
        await page.click('#dwe-d [data-do=workshop]');
        await page.waitForSelector('#dwe-root .dwe-tab-here');
        await page.click('#dwe-d .dwe-d-button');
        await page.click('#dwe-d [data-do=own]');    // SillyTavern's own screen, where the menu has every line
        await page.waitForSelector('#dwe-root', { state: 'detached' });
        await page.evaluate((lines) => {    // an ordinary chat, open in SillyTavern
            stctx.chatId = 'Seraphina - 2026-12-01';
            stctx.chatMetadata = {};
            stctx.chat.push(...structuredClone(lines));
        }, ORDINARY_CHAT);
        await page.click('#dwe-d .dwe-d-button');
        await page.waitForSelector('#dwe-d [data-do=adopt]');
        if (names.includes('d-button-menu')) {
            const box = await page.locator('#dwe-d .dwe-d-menu').boundingBox();
            const button = await page.locator('#dwe-d .dwe-d-button').boundingBox();
            const left = Math.max(0, Math.min(box.x, button.x) - 24);
            const top = Math.max(0, Math.min(box.y, button.y) - 24);
            const clip = { x: left, y: top, width: Math.max(box.x + box.width, button.x + button.width) + 24 - left, height: Math.max(box.y + box.height, button.y + button.height) + 24 - top };
            taken.push({ name: 'd-button-menu', png: await page.screenshot({ clip }), width: Math.round(clip.width) });
        }
        if (names.includes('make-chat-a-chapter-desktop')) {
            await page.click('#dwe-d [data-do=adopt]');
            await page.waitForSelector('form[data-action=adopt-save]');
            await page.fill('input[name=title]', 'By the fire');
            await page.waitForTimeout(300);    // the app fades in: a picture taken at once comes out dim
            taken.push({ name: 'make-chat-a-chapter-desktop', png: await page.screenshot(), width: 1200 });
        }
    } finally {
        await page.close();
        await server.close();
    }
    return taken;
}

/** The vault's test turns down a picture over 200 KB, so a tall one (Settings, with every section) is squeezed a little harder until it is well under. */
const ROOMY = 180 * 1024;
const QUALITIES = [0.8, 0.7, 0.6, 0.5];

/** A PNG as a WebP no wider than `width`, made by the browser so nothing has to be installed for it. */
async function toWebp(page, png, width) {
    let webp = null;
    for (const quality of QUALITIES) {
        webp = await webpAt(page, png, width, quality);
        if (webp.length <= ROOMY) break;
    }
    return webp;
}

async function webpAt(page, png, width, quality) {
    const data = await page.evaluate(async ({ b64, width, quality }) => {
        const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
        const scale = Math.min(1, width / bitmap.width);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(bitmap.width * scale);
        canvas.height = Math.round(bitmap.height * scale);
        const pen = canvas.getContext('2d');
        pen.imageSmoothingQuality = 'high';
        pen.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        return canvas.toDataURL('image/webp', quality).split(',')[1];
    }, { b64: png.toString('base64'), width, quality });
    return Buffer.from(data, 'base64');
}

async function main() {
    const asked = process.argv.slice(2);
    const known = [...Object.keys(FROM_SHOTS), ...TAKEN_HERE, ...Object.keys(FROM_REAL)];
    const unknown = asked.filter(n => !known.includes(n));
    if (unknown.length) { console.error(`Not one of the vault's pictures: ${unknown.join(', ')}.\nThey are: ${known.join(', ')}`); process.exit(1); }
    const needReal = asked.filter(n => FROM_REAL[n]);
    if (needReal.length && !realAtHand()) { console.error(`These are taken inside a real SillyTavern, so DWE_ST_DIR must be set (see test/support/realSt.mjs): ${needReal.join(', ')}`); process.exit(1); }
    const names = (asked.length ? asked : known).filter(n => !FROM_REAL[n] || realAtHand());
    if (!asked.length && !realAtHand()) console.log(`Left as they are (they need a real SillyTavern, DWE_ST_DIR): ${Object.keys(FROM_REAL).join(', ')}`);
    const chromium = findChromium();
    if (!chromium) { console.error('Playwright is not installed, so no pictures can be taken.'); process.exit(1); }

    const fromShots = names.filter(n => FROM_SHOTS[n]);
    const temp = await mkdtemp(path.join(os.tmpdir(), 'dwe-vault-'));
    const folderOf = (name) => path.join(temp, CROWDED.includes(name) ? 'crowd' : 'plain');
    const browser = await chromium.launch();
    try {
        for (const crowded of [false, true]) {    // shots.mjs once for each kind of library that is asked for
            const wanted = fromShots.filter(n => CROWDED.includes(n) === crowded);
            if (!wanted.length) continue;
            const only = wanted.every(n => n.endsWith('-phone')) ? ['--only', 'phone'] : wanted.every(n => n.endsWith('-desktop')) ? ['--only', 'desktop'] : [];
            const run = spawnSync(process.execPath, [path.join(ROOT, 'test', 'support', 'shots.mjs'), '--out', folderOf(wanted[0]), ...only, ...(crowded ? ['--crowd', String(CROWD)] : [])], { stdio: 'inherit' });
            if (run.status !== 0) throw new Error('shots.mjs did not finish');
        }
        const fromReal = names.filter(n => FROM_REAL[n]);
        if (fromReal.length) {    // shots.mjs once more, inside a real SillyTavern
            const only = fromReal.every(n => FROM_REAL[n].endsWith('-phone')) ? ['--only', 'phone'] : fromReal.every(n => FROM_REAL[n].endsWith('-desktop')) ? ['--only', 'desktop'] : [];
            const run = spawnSync(process.execPath, [path.join(ROOT, 'test', 'support', 'shots.mjs'), '--st', '--out', path.join(temp, 'real'), ...only], { stdio: 'inherit' });
            if (run.status !== 0) throw new Error('shots.mjs --st did not finish');
        }
        const mine = (n) => n.startsWith('reply-failed') || n.startsWith('missing-portrait');
        const here = [
            ...await takeHere(browser, names.filter(n => TAKEN_HERE.includes(n) && !mine(n))),
            ...await takeFailed(browser, names.filter(n => n.startsWith('reply-failed'))),
            ...await takeMissing(browser, names.filter(n => n.startsWith('missing-portrait'))),
        ];
        await mkdir(OUT, { recursive: true });
        const page = await browser.newPage();
        for (const name of fromShots) {
            const webp = await toWebp(page, await readFile(path.join(folderOf(name), `${FROM_SHOTS[name]}.png`)), name.endsWith('-phone') ? PHONE : WIDE);
            await writeFile(path.join(OUT, `${name}.webp`), webp);
            console.log(`${name}.webp  ${Math.round(webp.length / 1024)} KB`);
        }
        for (const name of fromReal) {
            const webp = await toWebp(page, await readFile(path.join(temp, 'real', `${FROM_REAL[name]}.png`)), FROM_REAL[name].endsWith('-phone') ? PHONE : WIDE);
            await writeFile(path.join(OUT, `${name}.webp`), webp);
            console.log(`${name}.webp  ${Math.round(webp.length / 1024)} KB`);
        }
        for (const { name, png, width } of here) {
            const webp = await toWebp(page, png, width);
            await writeFile(path.join(OUT, `${name}.webp`), webp);
            console.log(`${name}.webp  ${Math.round(webp.length / 1024)} KB`);
        }
        console.log(`The vault's pictures are in ${OUT}`);
    } finally {
        await browser.close();
        await rm(temp, { recursive: true, force: true });
    }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    main().catch((err) => { console.error(err); process.exit(1); });
}
