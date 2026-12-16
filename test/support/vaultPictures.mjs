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
 * and a reply that failed in Cast Chat (the note under the message, at a desk and on a phone with its Details open).
 */
export const TAKEN_HERE = Object.freeze(['d-button-menu', 'make-chat-a-chapter-desktop', 'reply-failed-desktop', 'reply-failed-phone']);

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
        const here = [...await takeHere(browser, names.filter(n => TAKEN_HERE.includes(n) && !n.startsWith('reply-failed'))), ...await takeFailed(browser, names.filter(n => n.startsWith('reply-failed')))];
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
