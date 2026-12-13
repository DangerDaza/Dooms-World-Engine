/**
 * The look on its two screens: Windows (a wide screen) and Android (a
 * phone). The typefaces that ship in fonts/, the sizes of what is pressed,
 * and the phone's bottom bar of sections. The first check reads files and
 * runs anywhere; the rest open the stand-in SillyTavern in a browser and
 * are skipped when Playwright isn't installed.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { serveStandIn } from './support/standIn.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('fonts: every face fonts.css names is in fonts/, nothing in fonts/ is left over, and both licences ship with them', async () => {
    const css = await readFile(path.join(ROOT, 'fonts.css'), 'utf8');
    const named = [...css.matchAll(/url\("([^"]+)"\)/g)].map(m => m[1]);
    assert.ok(named.length >= 10);
    assert.ok(named.every(n => /^fonts\/[\w-]+\.woff2$/.test(n)), 'each is a file of ours, beside the sheet: nothing is fetched from anywhere else');
    const held = await readdir(path.join(ROOT, 'fonts'));
    assert.deepEqual(held.filter(f => f.endsWith('.woff2')).sort(), named.map(n => n.slice(6)).sort());
    assert.deepEqual(held.filter(f => !f.endsWith('.woff2')).sort(), ['OFL-Inter.txt', 'OFL-Space-Grotesk.txt']);
    for (const name of ['OFL-Inter.txt', 'OFL-Space-Grotesk.txt']) assert.match(await readFile(path.join(ROOT, 'fonts', name), 'utf8'), /SIL Open Font License, Version 1\.1/, name);
    assert.deepEqual([...new Set([...css.matchAll(/font-family: "([^"]+)"/g)].map(m => m[1]))], ['Dwe Inter', 'Dwe Space Grotesk'], 'under names nothing else on the page or the computer has');
    const theme = await readFile(path.join(ROOT, 'theme.css'), 'utf8');
    assert.match(theme, /--dwe-font: "Dwe Inter", system-ui/);
    assert.match(theme, /--dwe-font-title: "Dwe Space Grotesk", "Dwe Inter", system-ui/);
});

let chromium = null;
try {
    const require = createRequire(import.meta.url);
    for (const p of [process.env.NODE_PATH, '/opt/node22/lib/node_modules', '/opt/node-tools/node_modules'].filter(Boolean).flatMap(x => x.split(':'))) {
        try { ({ chromium } = require(path.join(p, 'playwright'))); break; } catch { /* next */ }
    }
    if (!chromium) ({ chromium } = require('playwright'));
} catch { chromium = null; }
const skip = !chromium && 'Playwright is not installed';

const SIZES = {
    desk: { viewport: { width: 1280, height: 800 } },
    phone: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
};

async function open(size) {
    const server = await serveStandIn();
    const browser = await chromium.launch();
    const page = await browser.newPage(SIZES[size]);
    const errors = [];
    const asked = [];
    page.on('pageerror', e => errors.push(String(e)));
    page.on('request', r => asked.push(r.url()));
    await page.goto(server.url);
    await page.waitForSelector('#dwe-menu-open');
    await page.click('#dwe-menu-open');
    await page.waitForSelector('#dwe-root .dwe-head-row');
    return { page, errors, asked, url: server.url, close: async () => { await browser.close(); server.close(); } };
}

/** Takes the app to a screen the way its own buttons do: a button carrying the route, pressed. */
async function jump(page, route, title) {
    await page.evaluate((r) => {
        const b = document.createElement('button');
        b.hidden = true;
        b.dataset.action = 'go';
        b.dataset.route = JSON.stringify(r);
        document.getElementById('dwe-root').appendChild(b);
        b.click();
        b.remove();
    }, route);
    await page.waitForFunction((want) => (document.querySelector('#dwe-root .dwe-title') || {}).textContent === want, title);
}

const box = (page, sel) => page.evaluate((s) => { const el = document.querySelector(s); if (!el) return null; const r = el.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height }; }, sel);
const css = (page, sel, ...props) => page.evaluate(({ sel, props }) => { const c = getComputedStyle(document.querySelector(sel)); return props.map(k => c[k]); }, { sel, props });

test('the look: the shipped typefaces are what the page is set in, and nothing is fetched from elsewhere for them', { skip }, async () => {
    const t = await open('desk');
    const { page } = t;
    try {
        await page.evaluate(() => document.fonts.ready);
        const fonts = await page.evaluate(() => ({
            words: getComputedStyle(document.getElementById('dwe-root')).fontFamily.split(',')[0].trim(),
            title: getComputedStyle(document.querySelector('#dwe-root .dwe-title')).fontFamily.split(',')[0].trim(),
            brand: getComputedStyle(document.querySelector('#dwe-root .dwe-brand')).fontFamily.split(',')[0].trim(),
            d: getComputedStyle(document.getElementById('dwe-d')).fontFamily.split(',')[0].trim(),
            loaded: [...new Set([...document.fonts].filter(f => f.status === 'loaded').map(f => f.family.replace(/"/g, '')))].sort(),
        }));
        assert.deepEqual(fonts, { words: '"Dwe Inter"', title: '"Dwe Space Grotesk"', brand: '"Dwe Space Grotesk"', d: '"Dwe Inter"', loaded: ['Dwe Inter', 'Dwe Space Grotesk'] });
        const files = t.asked.filter(u => /\.woff2?(\?|$)/.test(u));
        assert.ok(files.length >= 2 && files.every(u => u.startsWith(`${t.url}ext/fonts/`)), 'only from the extension\'s own folder');
        assert.ok(files.length <= 4, `only the scripts on the page are fetched, not every file (${files.length})`);
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});

test('the look on Windows: the sections are tabs in the top bar, things to press are 40 high, and there is no bottom bar', { skip }, async () => {
    const t = await open('desk');
    const { page } = t;
    try {
        const tabs = await box(page, '#dwe-root .dwe-head-row > .dwe-tabs');
        const bar = await box(page, '#dwe-root .dwe-head-row');
        assert.ok(tabs.top >= bar.top && tabs.bottom <= bar.bottom, 'inside the top bar');
        assert.deepEqual(await css(page, '#dwe-root .dwe-tab-icon', 'display'), ['none'], 'words only');
        assert.deepEqual(await css(page, '#dwe-root .dwe-add', 'minHeight'), ['48px']);
        await page.click('#dwe-root .dwe-tab:has-text("Settings")');
        await page.waitForSelector('#dwe-root .dwe-setting .dwe-btn');
        assert.deepEqual(await css(page, '#dwe-root .dwe-setting .dwe-btn', 'minHeight', 'borderTopLeftRadius'), ['40px', '8px']);
        await jump(page, { level: 'world-import' }, 'Import a world');
        assert.equal(await page.locator('#dwe-root .dwe-tabs-foot').count(), 1, 'a deeper screen carries the sections for a phone');
        assert.deepEqual(await css(page, '#dwe-root .dwe-tabs-foot', 'display'), ['none'], 'and a wide screen does not show them');
        assert.deepEqual(await css(page, '#dwe-root .dwe-body', 'paddingBottom'), ['48px']);
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});

test('the look on Android: the top bar stays up, the sections are a bar along the bottom on every screen, and things to press are 48 high', { skip }, async () => {
    const t = await open('phone');
    const { page } = t;
    const screen = SIZES.phone.viewport;
    /** The bar is on the bottom edge, as wide as the screen, with four sections a thumb can hit. */
    const bar = async (sel, what) => {
        const b = await box(page, sel);
        assert.ok(b, `${what}: there is a bottom bar`);
        assert.deepEqual([b.left, Math.round(b.bottom), b.width, b.height], [0, screen.height, screen.width, 60], what);
        const tabs = await page.evaluate((s) => [...document.querySelectorAll(`${s} .dwe-tab`)].map(el => { const r = el.getBoundingClientRect(); return { label: el.textContent.trim(), wide: r.width, high: r.height, icon: getComputedStyle(el.querySelector('.dwe-tab-icon')).display }; }), sel);
        assert.deepEqual(tabs.map(x => x.label), ['Worlds', 'Characters', 'Lorebooks', 'Settings'], what);
        assert.ok(tabs.every(x => x.wide >= 88 && x.high >= 48 && x.icon === 'block'), `${what}: each with its symbol, and big enough to press`);
        return b;
    };
    try {
        // a front screen: its own tabs are the bar
        await bar('#dwe-root .dwe-head-row > .dwe-tabs', 'Worlds');
        assert.deepEqual(await css(page, '#dwe-root .dwe-head-row', 'position'), ['sticky'], 'the top bar stays up');
        assert.deepEqual(await css(page, '#dwe-root .dwe-tab-here .dwe-tab-icon', 'backgroundColor'), ['rgba(230, 180, 80, 0.12)'], 'the section that is up is lit');

        // Settings is long: its last part ends clear of the bar, and the bar stays put while the screen scrolls
        await page.click('#dwe-root .dwe-tab:has-text("Settings")');
        await page.waitForSelector('#dwe-root .dwe-setting .dwe-btn');
        assert.deepEqual(await css(page, '#dwe-root .dwe-setting .dwe-btn', 'minHeight', 'borderTopLeftRadius'), ['48px', '10px']);
        await page.evaluate(() => { const root = document.getElementById('dwe-root'); root.scrollTop = root.scrollHeight; });
        const foot = await bar('#dwe-root .dwe-head-row > .dwe-tabs', 'Settings, scrolled to the end');
        const last = await page.evaluate(() => { const all = document.querySelectorAll('#dwe-root .dwe-body > *'); return all[all.length - 1].getBoundingClientRect().bottom; });
        assert.ok(last <= foot.top, 'the last thing on the screen is above the bar');
        assert.equal((await box(page, '#dwe-root .dwe-head-row')).top, 0, 'and the top bar is still at the top');

        // the D button's tab never sits over the bar
        const d = await page.evaluate(() => { const el = document.getElementById('dwe-d'); el.style.setProperty('--dwe-d-y', '1'); return el.getBoundingClientRect().bottom; });
        assert.ok(d <= foot.top, 'the D button stops above the bar');

        // a deeper screen: crumbs in the top bar, and the sections still along the bottom, the one it is in marked
        await jump(page, { level: 'world-import' }, 'Import a world');
        await bar('#dwe-root .dwe-tabs-foot', 'a deeper screen');
        assert.equal(await page.textContent('#dwe-root .dwe-tabs-foot .dwe-tab-in'), 'Worlds');
        assert.equal(await page.locator('#dwe-root .dwe-head-row .dwe-tabs').count(), 0);
        await page.click('#dwe-root .dwe-tabs-foot .dwe-tab:has-text("Characters")');
        await page.waitForFunction(() => (document.querySelector('#dwe-root .dwe-title') || {}).textContent === 'Characters');
        assert.equal(await page.textContent('#dwe-root .dwe-head-row .dwe-tab-here'), 'Characters');

        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, 'nothing made the page wider than the screen');
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});
