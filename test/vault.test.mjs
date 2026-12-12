/**
 * The vault in docs/ is kept in step with the code, and this is the check.
 *
 * docs/ opens in Obsidian as a vault: a page for every part of Dooms World
 * Engine, saying what it does and why it is there. A vault falls behind the
 * moment nothing makes anyone look at it, so `npm test` fails when
 *
 *   - a file that ships is not named on docs/Reference/File map.md, or that
 *     page names a file that is gone;
 *   - a [[link]] or an ![[embedded picture]] leads nowhere;
 *   - a page can't be reached from Home, or two pages share a name;
 *   - a page about a part of the app lacks "what it does" or "why it's there";
 *   - a picture is unused or too heavy, or a file's name would not work on Windows.
 *
 * It reads files and nothing else: no browser, no SillyTavern. How to keep
 * the vault is in docs/Keeping this vault current.md.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const VAULT = path.join(ROOT, 'docs');
const FILE_MAP = 'Reference/File map.md';
const HOME = 'Home.md';

/** Folders in the vault that are the person's own and never checked: their notes, Obsidian's settings, its bin. */
const OWN = ['My notes', '.obsidian', '.trash'];
/** What ships and so must be named on the File map: these files and folders at the top, and every style sheet there. */
const SHIPPED_FILES = ['index.js', 'manifest.json'];
const SHIPPED_FOLDERS = ['src', 'server-plugin', 'test/support', 'test/helpers'];
/** Folders whose pages are each about one part of the app, so each says what it does and why it is there. */
const PART_FOLDERS = ['Screens', 'How it works'];
const PICTURES = 'Pictures';
const MAX_PICTURE = 200 * 1024;
const MAX_PATH = 100;    // characters from the vault's folder down; Windows has 260 for the whole path

const slash = (p) => p.split(path.sep).join('/');

/** Every file under a folder, as paths from `base` with forward slashes. */
function walk(dir, base = dir, skip = []) {
    const out = [];
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        const rel = slash(path.relative(base, full));
        if (skip.includes(rel)) continue;
        if (entry.isDirectory()) out.push(...walk(full, base, skip));
        else out.push(rel);
    }
    return out.sort();
}

/** A page's text without what Obsidian would not read as a link: fenced code, inline code, comments. */
function prose(text) {
    return text
        .replace(/^---\n[\s\S]*?\n---\n/, '')
        .replace(/```[\s\S]*?```/g, '')
        .replace(/`[^`\n]*`/g, '')
        .replace(/%%[\s\S]*?%%/g, '');
}

/** The [[links]] and ![[embeds]] in some text: [{ target, heading, embed }]. `Name|shown` and, inside a table, `Name\|shown`. */
function linksIn(text) {
    const out = [];
    for (const m of text.matchAll(/(!?)\[\[([^\]\n]+?)\]\]/g)) {
        const inner = m[2].split(/\\?\|/)[0];
        const [target, heading = ''] = inner.split('#');
        out.push({ target: target.trim(), heading: heading.trim(), embed: m[1] === '!' });
    }
    return out;
}

const headingsOf = (text) => [...prose(text).matchAll(/^#{1,6}\s+(.+?)\s*$/gm)].map(m => m[1].toLowerCase());

const files = existsSync(VAULT) ? walk(VAULT, VAULT, OWN) : [];
const notes = files.filter(f => f.endsWith('.md'));
const texts = new Map(notes.map(f => [f, readFileSync(path.join(VAULT, f), 'utf8')]));
const byName = new Map();    // a page's name, lower case → the pages that have it
for (const f of notes) {
    const name = path.posix.basename(f, '.md').toLowerCase();
    byName.set(name, [...(byName.get(name) || []), f]);
}
const byPath = new Map(files.map(f => [f.toLowerCase(), f]));

/** The file a link's target names, the way Obsidian finds it: a page by its name, anything else by its name with the ending, either by its path. */
function resolve(target) {
    const t = target.toLowerCase();
    if (byPath.has(t)) return byPath.get(t);
    if (byPath.has(`${t}.md`)) return byPath.get(`${t}.md`);
    if (!t.includes('/')) {
        const pages = byName.get(t);
        if (pages) return pages[0];
        const named = files.filter(f => path.posix.basename(f).toLowerCase() === t);
        if (named.length) return named[0];
    }
    return null;
}

const list = (items) => items.map(i => `\n  - ${i}`).join('');

test('the vault is there and opens on Home', () => {
    assert.ok(existsSync(VAULT), 'The docs folder is gone. It is the vault: every part of the app has a page in it.');
    assert.ok(texts.has(HOME), 'docs/Home.md is gone. It is the page the vault opens on and links to every other page.');
    assert.ok(texts.has(FILE_MAP), `docs/${FILE_MAP} is gone. It names every file that ships.`);
});

test('every file that ships is named on the File map, and the File map names no file that is gone', () => {
    const shipped = [
        ...SHIPPED_FILES.filter(f => existsSync(path.join(ROOT, f))),
        ...readdirSync(ROOT).filter(f => f.endsWith('.css')),
        ...SHIPPED_FOLDERS.flatMap(dir => (existsSync(path.join(ROOT, dir)) ? walk(path.join(ROOT, dir), ROOT) : [])),
    ];
    const named = new Set([...texts.get(FILE_MAP).matchAll(/`([^`\n]+)`/g)].map(m => m[1]));

    const missing = shipped.filter(f => !named.has(f));
    assert.equal(missing.length, 0,
        `These files are not in the vault yet. Add each to docs/${FILE_MAP} (its name between backticks, what it holds, and the page that explains it), `
        + `and write or update that page. See docs/Keeping this vault current.md.${list(missing)}`);

    const paths = [...named].filter(n => n.includes('/') || /^[A-Za-z][\w-]*\.(js|mjs|css|json|md|bat)$/.test(n));
    const gone = paths.filter(n => !existsSync(path.join(ROOT, n)));
    assert.equal(gone.length, 0,
        `docs/${FILE_MAP} names files that are not in the repository. Take each off the page, or put its new name there, and bring the page that explained it up to date.${list(gone)}`);
});

test('no two pages share a name', () => {
    const twice = [...byName.values()].filter(pages => pages.length > 1).map(pages => pages.join('  and  '));
    assert.equal(twice.length, 0, `A [[link]] finds a page by its name, so two pages can't have the same one. Rename one of each pair.${list(twice)}`);
});

test('every link and every embedded picture leads somewhere', () => {
    const broken = [];
    for (const [file, text] of texts) {
        for (const link of linksIn(prose(text))) {
            const to = link.target ? resolve(link.target) : file;    // [[#Heading]] is a heading on the page itself
            if (!to) { broken.push(`${file}: [[${link.target}]] has no page or file of that name`); continue; }
            if (link.heading && to.endsWith('.md') && !headingsOf(texts.get(to)).includes(link.heading.toLowerCase())) {
                broken.push(`${file}: [[${link.target}#${link.heading}]] names a heading that page doesn't have`);
            }
        }
    }
    assert.equal(broken.length, 0, `These links are broken. Fix the name, or write the page. (A link with other words shown inside a table is written [[Page\\|words]].)${list(broken)}`);
});

test('every page can be reached from Home', () => {
    const seen = new Set([HOME]);
    const queue = [HOME];
    while (queue.length) {
        const file = queue.shift();
        const text = file.endsWith('.canvas') ? canvasText(file) : texts.get(file) || '';
        for (const link of linksIn(file.endsWith('.canvas') ? text : prose(text))) {
            const to = link.target && resolve(link.target);
            if (to && !seen.has(to)) { seen.add(to); queue.push(to); }
        }
    }
    const lost = notes.filter(f => !seen.has(f));
    assert.equal(lost.length, 0, `Nothing leads to these pages. Link each from docs/Home.md or from the page it belongs with.${list(lost)}`);
});

test('a page about a part of the app says what it does, why it is there and where it lives', () => {
    const thin = [];
    for (const file of notes.filter(f => PART_FOLDERS.some(dir => f.startsWith(`${dir}/`)))) {
        const heads = headingsOf(texts.get(file));
        const lacks = [];
        if (!heads.some(h => h.startsWith('what '))) lacks.push('"## What it does"');
        if (!heads.includes('why it\'s there')) lacks.push('"## Why it\'s there"');
        if (!heads.includes('where it lives')) lacks.push('"## Where it lives"');
        if (lacks.length) thin.push(`${file}: no ${lacks.join(', no ')}`);
    }
    assert.equal(thin.length, 0, `Every page in ${PART_FOLDERS.join(' and ')} follows the layout in docs/Keeping this vault current.md.${list(thin)}`);
});

test('every page has its tags, and none names a folder on someone\'s computer', () => {
    const untagged = notes.filter(f => !/^---\n[\s\S]*?^tags:/m.test(texts.get(f)));
    assert.equal(untagged.length, 0, `These pages have no tags at their top. Copy the first lines of a page beside them.${list(untagged)}`);
    const personal = notes.filter(f => /[A-Za-z]:\\Users\\|\/Users\/[A-Za-z]|\/home\/[a-z]/.test(texts.get(f)));
    assert.equal(personal.length, 0, `These pages name a folder on someone's own computer. The vault says where things are inside SillyTavern's folder, never on whose machine.${list(personal)}`);
});

test('pictures are used, light, and where they belong', () => {
    const pictures = files.filter(f => /\.(webp|png|jpe?g|gif|svg)$/i.test(f));
    const stray = pictures.filter(f => !f.startsWith(`${PICTURES}/`));
    assert.equal(stray.length, 0, `Pictures go in docs/${PICTURES}.${list(stray)}`);

    const embedded = new Set();
    for (const text of texts.values()) for (const link of linksIn(prose(text))) { const to = link.embed && resolve(link.target); if (to) embedded.add(to); }
    const unused = pictures.filter(f => !embedded.has(f));
    assert.equal(unused.length, 0, `No page shows these pictures. Show each on its page with ![[its name]], or delete it.${list(unused)}`);

    const heavy = pictures.filter(f => statSync(path.join(VAULT, f)).size > MAX_PICTURE).map(f => `${f} (${Math.round(statSync(path.join(VAULT, f)).size / 1024)} KB)`);
    assert.equal(heavy.length, 0, `These pictures are over ${MAX_PICTURE / 1024} KB. The vault is downloaded with the extension, so pictures stay small: retake them with node test/support/vaultPictures.mjs.${list(heavy)}`);
});

test('every name works on Windows and is short enough', () => {
    const bad = files.filter(f => f.split('/').some(part => /[<>:"\\|?*#^[\]]/.test(part) || /[ .]$/.test(part) || /^ /.test(part)));
    assert.equal(bad.length, 0, `These names hold a character Windows or Obsidian's links can't take (< > : " \\ | ? * # ^ [ ]), or start or end with a space or a dot.${list(bad)}`);
    const long = files.filter(f => f.length > MAX_PATH);
    assert.equal(long.length, 0, `These paths are over ${MAX_PATH} characters, which can be too long inside a SillyTavern folder on Windows.${list(long)}`);
});

/** The text of a canvas's cards, so its links are followed like a page's. */
function canvasText(file) {
    try {
        const canvas = JSON.parse(readFileSync(path.join(VAULT, file), 'utf8'));
        return (canvas.nodes || []).map(n => (n.type === 'file' ? `[[${n.file}]]` : n.text || '')).join('\n');
    } catch { return ''; }
}

test('a canvas is well formed, and its cards lead to pages that exist', () => {
    const SIDES = ['top', 'right', 'bottom', 'left'];
    const wrong = [];
    for (const file of files.filter(f => f.endsWith('.canvas'))) {
        let canvas = null;
        try { canvas = JSON.parse(readFileSync(path.join(VAULT, file), 'utf8')); } catch (err) { wrong.push(`${file}: not valid JSON (${err.message})`); continue; }
        const nodes = Array.isArray(canvas.nodes) ? canvas.nodes : [];
        const edges = Array.isArray(canvas.edges) ? canvas.edges : [];
        const ids = new Set();
        for (const n of nodes) {
            if (typeof n.id !== 'string' || !n.id) { wrong.push(`${file}: a card has no id`); continue; }
            if (ids.has(n.id)) wrong.push(`${file}: two cards share the id ${n.id}`);
            ids.add(n.id);
            if (!['text', 'file', 'link', 'group'].includes(n.type)) wrong.push(`${file}: card ${n.id} has the kind "${n.type}"`);
            if (![n.x, n.y, n.width, n.height].every(Number.isInteger)) wrong.push(`${file}: card ${n.id} needs whole numbers for x, y, width and height`);
            if (n.type === 'text' && typeof n.text !== 'string') wrong.push(`${file}: card ${n.id} has no text`);
            if (n.type === 'file' && !resolve(String(n.file || ''))) wrong.push(`${file}: card ${n.id} shows ${n.file}, which is not in the vault`);
            if (n.type === 'text') for (const link of linksIn(n.text || '')) if (!resolve(link.target)) wrong.push(`${file}: card ${n.id} links to [[${link.target}]], which has no page`);
        }
        const edgeIds = new Set();
        for (const e of edges) {
            if (typeof e.id !== 'string' || !e.id || edgeIds.has(e.id)) wrong.push(`${file}: a line has no id, or shares one (${e.id})`);
            edgeIds.add(e.id);
            if (!ids.has(e.fromNode) || !ids.has(e.toNode)) wrong.push(`${file}: line ${e.id} joins a card that isn't there`);
            for (const s of [e.fromSide, e.toSide]) if (s !== undefined && !SIDES.includes(s)) wrong.push(`${file}: line ${e.id} leaves or arrives at "${s}"`);
        }
    }
    assert.equal(wrong.length, 0, `The map in the vault needs mending.${list(wrong)}`);
});
