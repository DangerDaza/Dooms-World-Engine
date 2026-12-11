/**
 * The theme: every colour is a variable in theme.css, and the other two
 * style sheets only ever point at those variables. These checks read the
 * files as text, so they run anywhere; the last one opens a browser (and
 * is skipped when Playwright isn't installed) to see that changing a
 * variable really re-colours the page.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { serveStandIn } from './support/standIn.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (name) => readFile(path.join(ROOT, name), 'utf8');

/** The sheets that draw the screens. A new sheet goes on this list. */
const SHEETS = ['style.css', 'chapter.css'];

/**
 * Variables that are not the theme's to set: a character's own colours
 * (written on the element by the screens), how much of the screen the
 * phone keyboard covers (written by the chapter view), and SillyTavern's
 * text size and top bar height.
 */
const FROM_ELSEWHERE = new Set(['--dwe-char', '--dwe-fill', '--dwe-ink', '--dwe-keyboard', '--mainFontSize', '--topBarBlockSize']);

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

/** Every `property: value` of a sheet, with the selector it sits under. Quoted text and url(…) are blanked first, so nothing inside them is read as a colour. */
function declarations(css) {
    const text = withoutComments(css).replace(/"[^"]*"|'[^']*'/g, '""').replace(/url\([^)]*\)/g, 'url()');
    const out = [];
    for (const m of text.matchAll(/([^{}]*)\{([^{}]*)\}/g)) {
        const selector = m[1].trim().replace(/\s+/g, ' ');
        for (const part of m[2].split(';')) {
            const at = part.indexOf(':');
            if (at < 0) continue;
            out.push({ selector, property: part.slice(0, at).trim(), value: part.slice(at + 1).trim().replace(/\s+/g, ' ') });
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
    for (const name of SHEETS) {
        const css = await read(name);
        const own = defined(css);
        const missing = [...used(css)].filter(v => !theme.has(v) && !own.has(v) && !FROM_ELSEWHERE.has(v));
        assert.deepEqual(missing, [], `${name} points at variables nothing sets`);
    }
});

test('theme: one block holds the look, and nothing in it is left over', async () => {
    const css = await read('theme.css');
    const all = declarations(css).filter(d => d.property.startsWith('--'));
    const standard = all.filter(d => d.selector === '#dwe-root, #dwe-back');
    assert.ok(standard.length > 30, 'the standard look is the block on #dwe-root and #dwe-back');
    const names = standard.map(d => d.property);
    assert.equal(new Set(names).size, names.length, 'no variable is set twice in the standard look');

    // a further theme may only change what the standard look has; a new variable starts in the standard block
    const known = new Set(names);
    const strangers = all.filter(d => d.selector !== '#dwe-root, #dwe-back' && !known.has(d.property)).map(d => `${d.selector} { ${d.property} }`);
    assert.deepEqual(strangers, []);
    for (const d of all.filter(x => x.selector !== '#dwe-root, #dwe-back')) {
        assert.match(d.selector, /\[data-dwe-theme=/, `${d.selector}: a further theme is a block on [data-dwe-theme="its name"]`);
    }

    const pointedAt = new Set();
    for (const name of [...SHEETS, 'theme.css']) for (const v of used(await read(name))) pointedAt.add(v);
    assert.deepEqual(names.filter(v => !pointedAt.has(v)), [], 'every variable of the theme is used somewhere');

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
        await page.addStyleTag({ content: '#dwe-root[data-dwe-theme="test"] { --dwe-bg: rgb(250, 250, 250); --dwe-text: rgb(20, 20, 20); --dwe-bar: rgb(240, 240, 240); --dwe-accent-fill: rgb(0, 90, 200); }' });
        await page.evaluate(() => { document.getElementById('dwe-root').dataset.dweTheme = 'test'; });
        assert.deepEqual(await look(), { page: 'rgb(250, 250, 250)', words: 'rgb(20, 20, 20)', bar: 'rgb(240, 240, 240)', mark: 'rgb(0, 90, 200)', scheme: 'dark' });

        await page.evaluate(() => { delete document.getElementById('dwe-root').dataset.dweTheme; });
        assert.deepEqual(await look(), standard);
        assert.deepEqual(errors, []);
    } finally {
        await browser.close();
        server.close();
    }
});
