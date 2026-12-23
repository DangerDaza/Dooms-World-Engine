/**
 * "Copy from DES" inside a real SillyTavern: a made-up Doom's Enhancement
 * Suite (test/support/desHome.mjs) is put where a real one keeps things
 * (its settings in SillyTavern's settings, its scenes' chats as chat
 * files on narrator cards, its lorebooks among SillyTavern's own), the
 * copy is run from the screen, and SillyTavern's own disk is read
 * afterwards: every DES chat and lorebook is byte for byte as it was,
 * DES's settings are as they were, and each scene is a chapter with a
 * chat file of its own on the stage card.
 * Skipped unless a SillyTavern is at hand: set DWE_ST_DIR
 * (test/support/realSt.mjs says how to get one).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { makeMockModel } from './support/mockModel.mjs';
import { startSillyTavern, openSillyTavern, findChromium, wanted } from './support/realSt.mjs';
import { desSettings, desChats, CARDS, ST_BOOKS } from './support/desHome.mjs';

const chromium = findChromium();
const skip = !chromium ? 'Playwright not installed' : !wanted() ? 'no SillyTavern to test in (set DWE_ST_DIR)' : false;
const R = '#dwe-root ';
const DES_KEY = 'third-party/Dooms-Enhancement-Suite';
const linesOf = (text) => text.trim().split('\n').map(l => JSON.parse(l));

test('everything is copied from DES in a real SillyTavern, and nothing of DES\'s is changed', { skip, timeout: 600000 }, async () => {
    const model = await makeMockModel({ delayMs: 10, chunk: 8 });
    const st = await startSillyTavern({ modelUrl: model.url, settings: (s) => { s.extension_settings = { ...s.extension_settings, [DES_KEY]: desSettings() }; } });
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1100, height: 900 } });
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    const user = path.join(st.dataRoot, 'default-user');
    const filesDir = path.join(user, 'user', 'files');
    const stageDir = path.join(user, 'chats', 'dooms-world-engine-stage');
    const stored = async () => (await readdir(filesDir).catch(() => [])).filter(n => n.startsWith('dwe-')).sort();
    const json = async (name) => JSON.parse(await readFile(path.join(filesDir, name), 'utf8'));
    try {
        // DES's lorebooks and its scenes' chats, on disk the way SillyTavern keeps them.
        await mkdir(path.join(user, 'worlds'), { recursive: true });
        for (const [name, book] of Object.entries(ST_BOOKS)) await writeFile(path.join(user, 'worlds', `${name}.json`), JSON.stringify(book));
        const chatPaths = [];
        for (const [where, lines] of Object.entries(desChats())) {
            const [avatar, file] = where.split('|');
            const dir = path.join(user, 'chats', avatar.replace(/\.png$/, ''));
            await mkdir(dir, { recursive: true });
            chatPaths.push(path.join(dir, `${file}.jsonl`));
            await writeFile(chatPaths[chatPaths.length - 1], lines.map(l => JSON.stringify(l)).join('\n'));
        }

        await openSillyTavern(page, st.url);
        // The narrator cards DES's stories are on, made by SillyTavern itself.
        await page.evaluate(async (cards) => {
            const c = SillyTavern.getContext();
            for (const [avatar, card] of Object.entries(cards)) {
                const res = await fetch('/api/characters/create', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ ch_name: card.name, file_name: avatar.replace(/\.png$/, ''), description: card.description, tags: [] }) });
                if (!res.ok) throw new Error(`making the card ${avatar} answered ${res.status}`);
            }
            await c.getCharacters();
        }, CARDS);
        assert.deepEqual(await page.evaluate((names) => names.filter(n => SillyTavern.getContext().characters.some(c => c.avatar === n)), Object.keys(CARDS)), Object.keys(CARDS), 'the cards are where DES says they are');

        const cameWith = (await readdir(path.join(user, 'worlds'))).filter(n => n.endsWith('.json')).map(n => n.replace(/\.json$/, '')).filter(n => !(n in ST_BOOKS));    // the books this SillyTavern came with
        const before = { chats: await Promise.all(chatPaths.map(p => readFile(p))), books: await Promise.all(Object.keys(ST_BOOKS).map(n => readFile(path.join(user, 'worlds', `${n}.json`)))) };
        const desBefore = await page.evaluate((key) => JSON.stringify(SillyTavern.getContext().extensionSettings[key]), DES_KEY);

        // The preview, from the Worlds screen's button.
        await page.evaluate(() => document.getElementById('dwe-menu-open').click());
        await page.waitForSelector('#dwe-root');
        await page.click(`${R}.dwe-btn:has-text("Copy from DES")`);
        await page.waitForSelector(`${R}form[data-action="des-copy-run"]`, { timeout: 30000 });
        const preview = (await page.locator(`${R}form[data-action="des-copy-run"]`).innerText()).replace(/\s+/g, ' ');
        assert.match(preview, /The 7 lorebooks DES uses are SillyTavern's own.*nothing is copied.*3 characters.*2 new worlds.*2 new campaigns.*4 chapters/);
        assert.match(preview, /Bloodwine - Narrator: 2 scenes/, 'a story is named after the card it was played on');
        assert.doesNotMatch(preview, /can no longer be found in SillyTavern/, 'SillyTavern has every lorebook DES names');
        assert.deepEqual(await stored(), [], 'looking writes nothing');

        // The copy.
        await page.click(`${R}form[data-action="des-copy-run"] button[type=submit]`);
        await page.waitForSelector(`${R}.dwe-import-progress:has-text("Done.")`, { timeout: 120000 });
        const said = (await page.locator(`${R}.dwe-body`).innerText()).replace(/\s+/g, ' ');
        assert.match(said, /2 new worlds and 2 new campaigns/);
        assert.match(said, /4 chapters in 2 new stories/);
        assert.match(said, /SillyTavern's lorebooks attached in 8 places, where DES had them/);
        assert.doesNotMatch(said, /without a chat|could not be read/);

        // On SillyTavern's disk: DES's chats and lorebooks are byte for byte as they were, and its settings too.
        const after = { chats: await Promise.all(chatPaths.map(p => readFile(p))), books: await Promise.all(Object.keys(ST_BOOKS).map(n => readFile(path.join(user, 'worlds', `${n}.json`)))) };
        assert.ok(before.chats.every((b, i) => b.equals(after.chats[i])), 'no DES chat was touched');
        assert.ok(before.books.every((b, i) => b.equals(after.books[i])), 'no SillyTavern lorebook was touched');
        assert.equal(await page.evaluate((key) => JSON.stringify(SillyTavern.getContext().extensionSettings[key]), DES_KEY), desBefore, 'DES\'s settings are as they were');
        for (const avatar of Object.keys(CARDS)) assert.deepEqual((await readdir(path.join(user, 'chats', avatar.replace(/\.png$/, '')))).filter(n => n.endsWith('.jsonl')).length, Object.keys(desChats()).filter(k => k.startsWith(`${avatar}|`)).length, `${avatar} has the chats it had and no more`);

        // The worlds' files, and each chapter's chat as a file of its own on the stage card.
        const names = await stored();
        const worlds = [];
        for (const n of names.filter(x => x.startsWith('dwe-world-'))) worlds.push(await json(n));
        worlds.sort((a, b) => a.name.localeCompare(b.name));
        assert.deepEqual(worlds.map(w => w.name), ['Bloodwine', 'The Eld']);
        const [wine, eld] = worlds;
        const camp = wine.campaigns[0];
        const story = camp.stories[0];
        assert.deepEqual(story.chapters.map(c => [c.title, c.status]), [['Before the scenes', 'ended'], ['The Belt Parcel', 'open']]);
        assert.deepEqual(eld.campaigns[0].stories[0].chapters.map(c => [c.title, c.status]), [['Before the scenes', 'ended'], ['The Long Dark', 'ended']]);
        const chatFiles = (await readdir(stageDir)).filter(n => n.endsWith('.jsonl')).sort();
        assert.equal(chatFiles.length, 4, 'four chapters, four new chat files');
        const all = [...story.chapters, ...eld.campaigns[0].stories[0].chapters];
        for (const ch of all) assert.ok(chatFiles.includes(`${ch.chat}.jsonl`), `${ch.title} has its chat file`);
        const first = linesOf(await readFile(path.join(stageDir, `${story.chapters[0].chat}.jsonl`), 'utf8'));
        assert.deepEqual(first[0].chat_metadata, { dwe: { worldId: wine.id, campaignId: camp.id, storyId: story.id, chapterId: story.chapters[0].id } });
        assert.deepEqual(first.slice(1).map(m => [m.name, m.mes]), [['Narrator', 'The gate of Carrow stood open. <font color="#aa3311">"Late,"</font> said Mara.'], ['Raeth', 'I nod. {not data} [ITEM: +1 coin]']]);

        // Lorebooks, characters, items, quests, memory, and what has no home yet.
        // The lorebooks are SillyTavern's own: none is copied, each is attached by its name where DES had it,
        // and the only new files among SillyTavern's books are the two stories' Canon books, written through SillyTavern's own save.
        assert.deepEqual(names.filter(n => n.startsWith('dwe-lorebook')), [], 'no copy of a lorebook is kept');
        assert.deepEqual(camp.lorebooks.slice().sort(), ['BW Houses', 'BW Lore']);
        assert.deepEqual([wine.lorebooks, eld.lorebooks, eld.campaigns[0].lorebooks], [['House Rules'], ['House Rules'], ['Eld Lore']]);
        assert.deepEqual(story.lorebooks.slice().sort(), ['Canon - Bloodwine - Narrator', 'Scenes Continuity BW']);
        const onDisk = (await readdir(path.join(user, 'worlds'))).filter(n => n.endsWith('.json')).map(n => n.replace(/\.json$/, ''));
        assert.deepEqual(onDisk.filter(n => !(n in ST_BOOKS) && !cameWith.includes(n)).sort(), ['Canon - Bloodwine - Narrator', 'Canon - The Eld']);
        assert.equal(JSON.parse(await readFile(path.join(user, 'worlds', 'Canon - Bloodwine - Narrator.json'), 'utf8')).extensions.dwe.canonOf, story.id, 'the Canon book is marked as its story\'s inside the book');
        const library = await json('dwe-characters.json');
        const raeth = library.characters.find(c => c.name === 'Raeth');
        const mara = library.characters.find(c => c.name === 'Mara');
        assert.deepEqual(mara.versions.map(v => [v.campaign, v.description]), [[camp.id, 'Mara in Carrow.']]);
        assert.deepEqual(mara.lorebooks, ['Mara Book']);
        const items = await json(`dwe-items-${camp.id}.json`);
        assert.deepEqual(items.packs[raeth.id].map(i => [i.name, i.count]), [['Iron key', 1], ['Coins', 42], ['Belt parcel', 1]]);
        assert.deepEqual(story.quests.list.map(q => [q.title, q.status]), [['Reach Carrow', 'done'], ['Free the hoes', 'open'], ['Find the parcel', 'open']]);
        assert.match(JSON.stringify(await json(`dwe-memory-${mara.id}.json`)), /Owes Raeth a favour\./);
        assert.deepEqual(Object.keys((await json('dwe-des-kept.json')).hub.maps), ['hask']);

        // The open chapter plays: it is on the Worlds screen, opens in Doom Scroll, and shows the copied words without DES's blocks.
        await page.click(`${R}.dwe-btn:has-text("See your worlds")`);
        await page.waitForSelector(`${R}.dwe-slide:has-text("Bloodwine")`);
        await page.evaluate((route) => { const b = document.createElement('button'); b.dataset.action = 'go'; b.dataset.route = JSON.stringify(route); document.getElementById('dwe-root').append(b); b.click(); }, { level: 'story', worldId: wine.id, campaignId: camp.id, storyId: story.id });
        const open = `${R}[data-action="chapter-enter"][data-id="${story.chapters[1].id}"]`;
        await page.waitForSelector(open);
        await page.click(open);
        await page.waitForSelector(`${R}.dwe-chapter`, { timeout: 60000 });
        await page.waitForFunction(() => /The parcel was heavier than it looked\./.test(document.querySelector('#dwe-root .dwe-chapter').textContent), null, { timeout: 60000 });
        assert.equal(await page.evaluate(() => /\[ITEM: \+1 Belt parcel\]/.test(document.querySelector('#dwe-root .dwe-chapter').textContent)), false, 'DES\'s tag is not in the copy');
        assert.equal(await page.evaluate(() => SillyTavern.getContext().chatMetadata.dwe.chapterId), story.chapters[1].id, 'SillyTavern has the copied chapter\'s chat open');

        // A second look finds nothing left to bring.
        await page.evaluate(() => { const b = document.createElement('button'); b.dataset.action = 'go'; b.dataset.route = JSON.stringify({ level: 'des-copy' }); document.getElementById('dwe-root').append(b); b.click(); });
        await page.waitForSelector(`${R}.dwe-saved:has-text("Everything from DES is already here.")`, { timeout: 30000 });
        assert.deepEqual(errors, []);
    } finally {
        await browser.close();
        await st.stop();
        await model.close?.();
    }
});
