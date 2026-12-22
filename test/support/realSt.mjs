/**
 * A real SillyTavern for tests: started from an installed copy (or one
 * already running), pointed at the stand-in model, with this extension
 * copied in.
 *
 *     DWE_ST_DIR   a folder holding an installed SillyTavern (its server.js).
 *                  One is started on a spare port with a fresh data folder.
 *     DWE_ST_URL   instead: the address of one that is already running, and
 *     DWE_ST_DATA  its data folder (the one given to --dataRoot).
 *
 * To get a SillyTavern to test against without GitHub:
 *     npm pack sillytavern@1.19.1 && tar xzf sillytavern-*.tgz && (cd package && npm install --omit=dev)
 * and set DWE_ST_DIR to that `package` folder.
 */
import { spawn } from 'node:child_process';
import { cp, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const EXTENSION = 'Dooms-World-Engine';
const SHIPPED = ['index.js', 'manifest.json', 'style.css', 'theme.css', 'chapter.css', 'chapter-list.css', 'campaigns.css', 'worlds.css', 'lore.css', 'cast-view.css', 'dice.css', 'quests.css', 'character-list.css', 'world-file.css', 'items.css', 'prompt-view.css', 'versions.css', 'memory.css', 'author-notes.css', 'openings.css', 'voice.css', 'side-pages.css', 'image-gen.css', 'settings.css', 'clear-view.css', 'handoff.css', 'notices.css', 'src'];

export const wanted = () => !!(process.env.DWE_ST_DIR || (process.env.DWE_ST_URL && process.env.DWE_ST_DATA));

/** Playwright's Chromium, or null when Playwright isn't installed. */
export function findChromium() {
    const require = createRequire(import.meta.url);
    for (const p of [process.env.NODE_PATH, '/opt/node22/lib/node_modules', '/opt/node-tools/node_modules'].filter(Boolean).flatMap(x => x.split(':'))) {
        try { return require(path.join(p, 'playwright')).chromium; } catch { /* next */ }
    }
    try { return require('playwright').chromium; } catch { return null; }
}

const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const sparePort = () => new Promise((resolve, reject) => {
    const s = net.createServer();
    s.on('error', reject);
    s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)); });
});

async function answers(url) {
    try { return (await fetch(url)).ok; } catch { return false; }
}

/** Copies the extension's shipped files into a SillyTavern data folder. */
export async function installExtension(dataRoot) {
    const dest = path.join(dataRoot, 'default-user', 'extensions', EXTENSION);
    await rm(dest, { recursive: true, force: true });
    await mkdir(dest, { recursive: true });
    for (const name of SHIPPED) await cp(path.join(ROOT, name), path.join(dest, name), { recursive: true });
}

/** Takes everything Dooms World Engine has stored out of a data folder (worlds, characters, the stage card and its chats), for a clean start. */
export async function clearStored(dataRoot) {
    const user = path.join(dataRoot, 'default-user');
    const files = path.join(user, 'user', 'files');
    for (const name of await readdir(files).catch(() => [])) if (name.startsWith('dwe-')) await rm(path.join(files, name), { force: true });
    await rm(path.join(user, 'chats', 'dooms-world-engine-stage'), { recursive: true, force: true });
    await rm(path.join(user, 'characters', 'dooms-world-engine-stage.png'), { force: true });
}

/** Points SillyTavern at the stand-in model and switches off its first-run questions. `extra(settings)` may change more. */
export async function seedSettings(dataRoot, modelUrl, extra = null) {
    const file = path.join(dataRoot, 'default-user', 'settings.json');
    const settings = JSON.parse(await readFile(file, 'utf8'));
    settings.firstRun = false;
    settings.main_api = 'openai';
    settings.oai_settings = { ...settings.oai_settings, chat_completion_source: 'custom', custom_url: modelUrl, custom_model: 'mock', stream_openai: true, openai_max_context: 60000, openai_max_tokens: 800 };
    settings.power_user = { ...settings.power_user, auto_connect: true };
    if (settings.extension_settings) delete settings.extension_settings.doomsWorldEngine;
    if (extra) extra(settings);
    await writeFile(file, JSON.stringify(settings, null, 4));
}

/**
 * @param {object} opt
 * @param {string} opt.modelUrl  the stand-in model's address (test/support/mockModel.mjs)
 * @param {(settings: object) => void} [opt.settings]  further changes to SillyTavern's settings
 * @returns {Promise<{ url: string, dataRoot: string, stop(): Promise<void> }>}
 */
export async function startSillyTavern({ modelUrl, settings = null }) {
    if (process.env.DWE_ST_URL && process.env.DWE_ST_DATA) {
        const url = process.env.DWE_ST_URL.replace(/\/$/, '');
        const dataRoot = process.env.DWE_ST_DATA;
        if (!await answers(url)) throw new Error(`No SillyTavern answers at ${url}`);
        await clearStored(dataRoot);
        await installExtension(dataRoot);
        await seedSettings(dataRoot, modelUrl, settings);
        return { url, dataRoot, async stop() {} };
    }
    const dir = process.env.DWE_ST_DIR;
    const port = await sparePort();
    const dataRoot = await mkdtemp(path.join(os.tmpdir(), 'dwe-st-'));
    const child = spawn(process.execPath, ['server.js', '--port', String(port), '--dataRoot', dataRoot, '--browserLaunchEnabled', 'false', '--listen', 'false'], { cwd: dir, stdio: 'ignore' });
    const url = `http://127.0.0.1:${port}`;
    const stop = async () => {
        child.kill();
        await sleep(300);
        await rm(dataRoot, { recursive: true, force: true }).catch(() => {});
    };
    try {
        for (let i = 0; i < 240 && !await answers(url); i++) {    // its first start builds its own files, which takes a while
            if (child.exitCode != null) throw new Error(`SillyTavern stopped with code ${child.exitCode}`);
            await sleep(500);
        }
        if (!await answers(url)) throw new Error('SillyTavern did not start in two minutes');
        await installExtension(dataRoot);
        await seedSettings(dataRoot, modelUrl, settings);
    } catch (err) {
        await stop();
        throw err;
    }
    return { url, dataRoot, stop };
}

/**
 * Opens SillyTavern in a page and waits until it and the extension are
 * ready and a model is connected.
 */
export async function openSillyTavern(page, url) {
    await page.goto(url);
    await page.waitForSelector('#dwe-menu-open', { state: 'attached', timeout: 120000 });
    await page.waitForFunction(() => !document.getElementById('preloader'), null, { timeout: 60000 });
    const connected = () => page.evaluate(() => SillyTavern.getContext().onlineStatus !== 'no_connection');
    for (let i = 0; i < 40 && !await connected(); i++) {
        if (i === 6) await page.evaluate(() => document.getElementById('api_button_openai')?.click());
        await page.waitForTimeout(250);
    }
    if (!await connected()) throw new Error('SillyTavern did not connect to the stand-in model');
}
