/**
 * The theme: every colour is a variable in theme.css, and the other two
 * style sheets only ever point at those variables. These checks read the
 * files as text, so they run anywhere; the last two open a browser (and
 * are skipped when Playwright isn't installed) to see that changing a
 * variable really re-colours the page, and that the accent chosen in
 * Settings does.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { serveStandIn } from './support/standIn.mjs';
import { ACCENTS, DEFAULT_ACCENT } from '../src/accent.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (name) => readFile(path.join(ROOT, name), 'utf8');

/** The sheets that draw the screens. A new sheet goes on this list. */
const SHEETS = ['style.css', 'chapter.css', 'chapter-list.css', 'campaigns.css', 'worlds.css', 'lore.css', 'cast-view.css', 'dice.css', 'quests.css', 'character-list.css', 'world-file.css', 'items.css', 'prompt-view.css', 'versions.css', 'memory.css', 'author-notes.css', 'openings.css', 'voice.css', 'side-pages.css', 'image-gen.css', 'settings.css', 'clear-view.css', 'handoff.css', 'notices.css'];

/**
 * Variables that are not the theme's to set: a character's own colours
 * (written on the element by the screens), how much of the screen the
 * phone keyboard covers (written by the chapter view), and SillyTavern's
 * text size, top bar height and chat width (the room a pinned side panel of
 * its has, beside Doom Scroll), and the sizes the cleared view slides each part
 * away by (measured and written by src/clearView.js).
 */
const FROM_ELSEWHERE = new Set(['--dwe-char', '--dwe-fill', '--dwe-ink', '--dwe-keyboard', '--dwe-clear-head', '--dwe-clear-cv-w', '--dwe-clear-cv-h', '--mainFontSize', '--topBarBlockSize', '--sheldWidth']);

/** Every colour CSS knows by name. `transparent`, `currentColor` and `inherit` are not on it: they name no colour of their own. */
const NAMED = new Set(`aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood cadetblue
chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki
darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen darkslateblue darkslategray darkslategrey darkturquoise
darkviolet deeppink deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod
gray green greenyellow grey honeydew hotpink indianred indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral
lightcyan lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray lightslategrey
lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen
mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive
olivedrab orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum powderblue purple
rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue slateblue slategray slategrey
snow springgreen steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen`.split(/\s+/));

const withoutComments = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');

/** Every `property: value` of a sheet, with the selector it sits under. Quoted text and url(…) in a value are blanked, so nothing inside them is read as a colour. */
function declarations(css) {
    const quoted = [];    // set aside while the braces are read, so a brace or a semicolon inside one can't mislead
    const text = withoutComments(css).replace(/"[^"]*"|'[^']*'/g, (q) => `"\u0000${quoted.push(q) - 1}\u0000"`).replace(/url\([^)]*\)/g, 'url()');
    const back = (part, keep) => part.replace(/"\u0000(\d+)\u0000"/g, (_, i) => (keep ? quoted[Number(i)] : '""'));
    const out = [];
    for (const m of text.matchAll(/([^{}]*)\{([^{}]*)\}/g)) {
        const selector = back(m[1], true).trim().replace(/\s+/g, ' ');
        for (const part of m[2].split(';')) {
            const at = part.indexOf(':');
            if (at < 0) continue;
            out.push({ selector, property: part.slice(0, at).trim(), value: back(part.slice(at + 1), false).trim().replace(/\s+/g, ' ') });
        }
    }
    return out;
}

/** What in a value names a colour outright, if anything. */
function colourIn(value) {
    const hex = value.match(/#[0-9a-fA-F]{3,8}\b/);
    if (hex) return hex[0];
    const fn = value.match(/\b(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(/);
    if (fn) return `${fn[1]}(…)`;
    for (const word of value.toLowerCase().split(/[^a-z-]+/)) if (NAMED.has(word)) return word;
    return '';
}

const used = (css) => new Set([...withoutComments(css).matchAll(/var\(\s*(--[\w-]+)/g)].map(m => m[1]));
const defined = (css) => new Set(declarations(css).filter(d => d.property.startsWith('--')).map(d => d.property));

test('theme: the other style sheets never name a colour', async () => {
    for (const name of SHEETS) {
        const found = declarations(await read(name))
            .map(d => ({ ...d, colour: colourIn(d.value) }))
            .filter(d => d.colour)
            .map(d => `${name}: ${d.selector} { ${d.property}: ${d.value} } names ${d.colour}`);
        assert.deepEqual(found, [], 'a colour belongs in theme.css as a variable, and the sheet points at it with var(--dwe-…)');
    }
});

test('theme: the check itself can tell a colour from a variable', () => {
    for (const value of ['#fff', '1px solid #1e222c', 'rgba(0, 0, 0, 0.4)', 'hsl(210 10% 20%)', 'white', '0 0 0 1px black inset', 'linear-gradient(red, var(--dwe-bg))', 'oklch(70% 0.1 200)']) {
        assert.notEqual(colourIn(value), '', value);
    }
    for (const value of ['var(--dwe-text)', 'transparent', 'currentColor', 'inherit', 'color-mix(in srgb, var(--dwe-char) 12%, transparent)', '1px solid var(--dwe-line)', 'color 0.12s, background-color 0.12s', 'none', 'var(--dwe-fill, var(--dwe-surface))']) {
        assert.equal(colourIn(value), '', value);
    }
    const found = declarations('/* #fff */ .a::after { content: "#fff"; color: var(--x); } @media (max-width: 700px) { .b { background: url(#fff) } }');
    assert.deepEqual(found.map(d => colourIn(d.value)), ['', '', ''], 'comments, quoted text and url(…) are not read');
});

test('theme: every variable a sheet points at exists', async () => {
    const theme = defined(await read('theme.css'));
    const own = new Set();    // what the sheets set themselves, such as the page's width and gutter in style.css: any of them may use it
    for (const name of SHEETS) for (const v of defined(await read(name))) own.add(v);
    for (const name of SHEETS) {
        const css = await read(name);
        const missing = [...used(css)].filter(v => !theme.has(v) && !own.has(v) && !FROM_ELSEWHERE.has(v));
        assert.deepEqual(missing, [], `${name} points at variables nothing sets`);
    }
});

const THEME = '#dwe-root, #dwe-back, #dwe-d';    // the app, and the two things of ours that float over SillyTavern's own screen
/** The accent a block of theme.css is for, or '' when it isn't an accent's. */
const accentOfBlock = (selector) => (selector.match(/\[data-dwe-accent="([\w-]+)"\]/) || [])[1] || '';

test('theme: one block holds the look, each accent is a block of the same variables, and nothing is left over', async () => {
    const css = await read('theme.css');
    const all = declarations(css).filter(d => d.property.startsWith('--'));
    const standard = all.filter(d => d.selector === THEME);
    assert.ok(standard.length > 30, 'the standard look is the block on #dwe-root, #dwe-back and #dwe-d');
    const names = standard.map(d => d.property);
    assert.equal(new Set(names).size, names.length, 'no variable is set twice in the standard look');

    // the accents: one block for each in src/accent.js, all setting the same variables
    const accents = {};
    for (const d of all) { const id = accentOfBlock(d.selector); if (id) (accents[id] = accents[id] || []).push(d); }
    assert.deepEqual(Object.keys(accents).sort(), ACCENTS.map(a => a.id).sort(), 'theme.css has a block for each accent in src/accent.js, and no other');
    const first = accents[DEFAULT_ACCENT].map(d => d.property).sort();
    assert.ok(first.length >= 6);
    for (const [id, list] of Object.entries(accents)) {
        assert.deepEqual(list.map(d => d.property).sort(), first, `${id} sets the same variables as ${DEFAULT_ACCENT}`);
        const selector = list[0].selector;
        assert.ok(selector.includes(`#dwe-root [data-dwe-accent="${id}"]`), `${id} can be worn by one thing on a screen (the choices in Settings)`);
        if (id === DEFAULT_ACCENT) assert.ok(selector.startsWith(`${THEME},`), `${id} is what the app wears when nothing is chosen`);
        else assert.ok(selector.startsWith(`[data-dwe-accent="${id}"] #dwe-root, [data-dwe-accent="${id}"] #dwe-back,`), `${id} is worn when the page says so`);
    }
    assert.deepEqual(first.filter(v => names.includes(v)), [], 'an accent\'s variables are set by the accents alone');

    // a further theme may only change what there already is; a new variable starts in the standard block
    const known = new Set([...names, ...first]);
    const others = all.filter(d => d.selector !== THEME && !accentOfBlock(d.selector));
    assert.deepEqual(others.filter(d => !known.has(d.property)).map(d => `${d.selector} { ${d.property} }`), []);
    for (const d of others) assert.match(d.selector, /\[data-dwe-theme=/, `${d.selector}: a further theme is a block on [data-dwe-theme="its name"]`);

    const pointedAt = new Set();
    for (const name of [...SHEETS, 'theme.css']) for (const v of used(await read(name))) pointedAt.add(v);
    assert.deepEqual([...known].filter(v => !pointedAt.has(v)), [], 'every variable of the theme is used somewhere');

    const sheet = await read('style.css');
    assert.ok(sheet.indexOf('@import url("theme.css")') >= 0 && sheet.indexOf('@import url("theme.css")') < sheet.indexOf('@import url("chapter.css")'), 'style.css brings the theme in first');
});

let chromium = null;
try {
    const require = createRequire(import.meta.url);
    for (const p of [process.env.NODE_PATH, '/opt/node22/lib/node_modules', '/opt/node-tools/node_modules'].filter(Boolean).flatMap(x => x.split(':'))) {
        try { ({ chromium } = require(path.join(p, 'playwright'))); break; } catch { /* next */ }
    }
    if (!chromium) ({ chromium } = require('playwright'));
} catch { chromium = null; }

test('theme: the page wears it, and changing a variable re-colours the page', { skip: !chromium && 'Playwright is not installed' }, async () => {
    const server = await serveStandIn();
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage({ viewport: { width: 1100, height: 760 } });
        const errors = [];
        page.on('pageerror', e => errors.push(String(e)));
        await page.goto(server.url);
        await page.waitForSelector('#dwe-menu-open');
        await page.click('#dwe-menu-open');
        await page.waitForSelector('#dwe-root .dwe-head-row');

        const look = () => page.evaluate(() => {
            const root = document.getElementById('dwe-root');
            const css = (el, p) => getComputedStyle(el).getPropertyValue(p).trim();
            return {
                page: css(root, 'background-color'),
                words: css(root, 'color'),
                bar: css(root.querySelector('.dwe-head-row'), 'background-color'),
                mark: css(root.querySelector('.dwe-brand-mark'), 'background-color'),
                scheme: css(root, 'color-scheme'),
            };
        });

        const standard = await look();
        assert.deepEqual(standard, { page: 'rgb(13, 15, 20)', words: 'rgb(232, 234, 240)', bar: 'rgb(18, 20, 27)', mark: 'rgb(230, 180, 80)', scheme: 'dark' }, 'the standard look is dark');

        // what a further theme does: the same variables, other values
        await page.addStyleTag({ content: '[data-dwe-theme="test"] #dwe-root { --dwe-bg: rgb(250, 250, 250); --dwe-text: rgb(20, 20, 20); --dwe-bar: rgb(240, 240, 240); } [data-dwe-theme="test"][data-dwe-accent] #dwe-root { --dwe-accent-fill: rgb(0, 90, 200); }' });
        await page.evaluate(() => { document.documentElement.dataset.dweTheme = 'test'; });
        assert.deepEqual(await look(), { page: 'rgb(250, 250, 250)', words: 'rgb(20, 20, 20)', bar: 'rgb(240, 240, 240)', mark: 'rgb(0, 90, 200)', scheme: 'dark' });

        await page.evaluate(() => { delete document.documentElement.dataset.dweTheme; });
        assert.deepEqual(await look(), standard);
        assert.deepEqual(errors, []);
    } finally {
        await browser.close();
        server.close();
    }
});

test('theme: the accent chosen in Settings re-colours the app at once and is remembered', { skip: !chromium && 'Playwright is not installed' }, async () => {
    const server = await serveStandIn();
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage({ viewport: { width: 1100, height: 760 } });
        const errors = [];
        page.on('pageerror', e => errors.push(String(e)));
        await page.goto(server.url);
        await page.waitForSelector('#dwe-menu-open');
        assert.equal(await page.evaluate(() => document.documentElement.dataset.dweAccent), 'gold', 'gold is worn from the start, before the app is opened');
        await page.click('#dwe-menu-open');
        await page.click('#dwe-root .dwe-tab:has-text("Settings")');
        await page.waitForSelector('#dwe-root .dwe-accent-choice');

        const bg = (sel) => page.evaluate((s) => getComputedStyle(document.querySelector(s)).backgroundColor, sel);
        const state = () => page.evaluate(() => ({
            worn: document.documentElement.dataset.dweAccent,
            saved: (settings.doomsWorldEngine || {}).accent || '',
            pressed: [...document.querySelectorAll('#dwe-root .dwe-accent-choice')].filter(b => b.getAttribute('aria-pressed') === 'true').map(b => b.textContent.replace('Aa', '').trim()),
            samples: [...document.querySelectorAll('#dwe-root .dwe-accent-sample')].map(e => getComputedStyle(e).backgroundColor),
        }));
        const SAMPLES = ['rgb(230, 180, 80)', 'rgb(233, 69, 96)', 'rgb(124, 134, 248)'];

        assert.deepEqual(await state(), { worn: 'gold', saved: '', pressed: ['Gold'], samples: SAMPLES }, 'each choice shows its own colour');
        assert.equal(await bg('#dwe-root .dwe-brand-mark'), 'rgb(230, 180, 80)');

        await page.click('#dwe-root .dwe-accent-choice:has-text("Crimson")');
        assert.deepEqual(await state(), { worn: 'crimson', saved: 'crimson', pressed: ['Crimson'], samples: SAMPLES }, 'the choices keep their own colours whatever is worn');
        assert.equal(await bg('#dwe-root .dwe-brand-mark'), 'rgb(233, 69, 96)', 'the app changed at once');

        await page.click('#dwe-root .dwe-accent-choice:has-text("Violet-blue")');
        assert.deepEqual(await state(), { worn: 'violet', saved: 'violet', pressed: ['Violet-blue'], samples: SAMPLES });
        assert.equal(await bg('#dwe-root .dwe-brand-mark'), 'rgb(124, 134, 248)');

        // it holds on the other screens, and after the app is closed and opened again
        await page.click('#dwe-root .dwe-tab:has-text("Worlds")');
        await page.click('#dwe-root .dwe-close');
        await page.waitForSelector('#dwe-root', { state: 'detached' });
        await page.click('#dwe-menu-open');
        await page.waitForSelector('#dwe-root .dwe-brand-mark');
        assert.equal(await bg('#dwe-root .dwe-brand-mark'), 'rgb(124, 134, 248)');

        await page.click('#dwe-root .dwe-tab:has-text("Settings")');
        await page.click('#dwe-root .dwe-accent-choice:has-text("Gold")');
        assert.deepEqual(await state(), { worn: 'gold', saved: 'gold', pressed: ['Gold'], samples: SAMPLES });
        assert.deepEqual(errors, []);
    } finally {
        await browser.close();
        server.close();
    }
});
