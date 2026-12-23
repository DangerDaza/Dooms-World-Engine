/**
 * A world's export and import inside a real SillyTavern, with a stand-in
 * model: a world is made and played through the app's own screens (a
 * character with a real picture, a chapter with a reply from the model),
 * exported, and brought back in twice. Checks the file that was saved,
 * and on SillyTavern's own disk that nothing was written over: the first
 * chat is byte for byte as it was, the imported chapters have chat files
 * of their own, and a picture comes back as the bytes it was. The world
 * links one of SillyTavern's own lorebooks: the file carries what the
 * book says, a book SillyTavern still has is left byte for byte as it
 * was, and one SillyTavern no longer has is made there again.
 * Skipped unless a SillyTavern is at hand: set DWE_ST_DIR
 * (test/support/realSt.mjs says how to get one).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { makeMockModel } from './support/mockModel.mjs';
import { startSillyTavern, openSillyTavern, findChromium, wanted } from './support/realSt.mjs';
import { makeBook, addEntry } from '../src/lorebooks.js';
import { sillyTavernFromBook } from '../src/lorebookSillyTavern.js';

const chromium = findChromium();
const skip = !chromium ? 'Playwright not installed' : !wanted() ? 'no SillyTavern to test in (set DWE_ST_DIR)' : false;
const R = '#dwe-root ';

const until = async (check, what, ms = 30000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) { if (await check()) return; await new Promise(r => setTimeout(r, 100)); }
    throw new Error(`Timed out waiting for ${what}`);
};
const idle = (page) => page.waitForFunction(() => document.body.dataset.generating !== 'true', null, { timeout: 60000 });
const linesOf = (text) => text.trim().split('\n').map(l => JSON.parse(l));
const middle = (name) => `${R}.dwe-slide-here:has-text("${name}")`;

/** Brings a world's sphere to the middle of the Worlds row. */
async function bringToMiddle(page, name) {
    await page.waitForSelector(`${R}.dwe-slide:has-text("${name}")`);
    if (!await page.locator(middle(name)).count()) await page.click(`${R}.dwe-slide-open:has-text("${name}")`);
    await page.waitForSelector(middle(name));
}

/** Picks a file on the Import screen and waits for what it holds to be shown. */
async function pick(page, file) {
    await page.setInputFiles(`${R}.dwe-wfile input[type=file]`, file);
    await page.waitForSelector(`${R}form[data-action=world-import-run]`, { timeout: 30000 });
}

test('a world exported and brought back in, in a real SillyTavern', { skip, timeout: 600000 }, async () => {
    const model = await makeMockModel({ delayMs: 10, chunk: 8 });
    const st = await startSillyTavern({ modelUrl: model.url });
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1100, height: 900 }, acceptDownloads: true });
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    const user = path.join(st.dataRoot, 'default-user');
    const filesDir = path.join(user, 'user', 'files');
    const stageDir = path.join(user, 'chats', 'dooms-world-engine-stage');
    const stored = async () => (await readdir(filesDir)).filter(n => n.startsWith('dwe-')).sort();
    const chatFiles = async () => (await readdir(stageDir)).filter(n => n.endsWith('.jsonl')).sort();
    // one of SillyTavern's own lorebooks, on its disk the way it keeps them
    const bookFile = path.join(user, 'worlds', 'Eld Lore.json');
    const SAYS = [['The Eld', 'The Eld is an old kingdom.'], ['Weather', 'It always rains in the Eld.']];
    await mkdir(path.join(user, 'worlds'), { recursive: true });
    await writeFile(bookFile, JSON.stringify(sillyTavernFromBook([{ title: SAYS[0][0], keys: ['Eld'], content: SAYS[0][1] }, { title: SAYS[1][0], content: SAYS[1][1], always: true }].reduce((b, e) => addEntry(b, e).book, makeBook('Eld Lore')))));
    const bookBytes = await readFile(bookFile);
    const said = (data) => Object.values(data.entries).map(e => [e.comment, e.content]);
    try {
        await openSillyTavern(page, st.url);
        await page.evaluate(() => document.getElementById('dwe-menu-open').click());
        await page.waitForSelector('#dwe-root');

        // a player character with a real picture, and an NPC the chapter will name
        await page.click(`${R}.dwe-tab:has-text("Characters")`);
        await page.click(`${R}>> text=+ New player character`);
        await page.fill(`${R}.dwe-input`, 'Jack');
        await page.keyboard.press('Enter');
        await page.waitForSelector(`${R}form[data-action=char-save]`);
        const PNG = await page.screenshot({ clip: { x: 0, y: 0, width: 24, height: 24 } });
        await page.setInputFiles(`${R}input[data-action=char-portrait]`, { name: 'jack.png', mimeType: 'image/png', buffer: PNG });
        await page.waitForSelector(`${R}[data-action=char-portrait-remove]`);
        await page.click(`${R}.dwe-crumb:has-text("Characters")`);
        await page.click(`${R}>> text=+ New NPC`);
        await page.fill(`${R}.dwe-input`, 'Mara');
        await page.keyboard.press('Enter');
        await page.waitForSelector(`${R}form[data-action=char-save]`);
        await page.click(`${R}.dwe-crumb:has-text("Characters")`);

        // a world, a campaign, a story, and a chapter with one exchange with the model
        await page.click(`${R}.dwe-tab:has-text("Worlds")`);
        await page.click(`${R}>> text=+ New world`);
        await page.fill(`${R}.dwe-world-form input[name=name]`, 'The Eld');
        await page.keyboard.press('Enter');
        await page.waitForSelector(middle('The Eld'));
        await page.click(`${R}.dwe-worlds-tools >> text=Open`);
        // the world shares SillyTavern's book with everything in it: a link by the book's name
        await page.click(`${R}>> text=Choose lorebooks`);
        await page.check(`${R}label.dwe-check:has-text("Eld Lore") input`);
        await page.click(`${R}form[data-action=links-save] >> text=Save`);
        await page.waitForSelector(`${R}.dwe-links-rows .dwe-lore-row:has-text("Eld Lore")`);
        for (const [button, name] of [['+ New campaign', 'Bloodwine'], ['+ New story', 'Vael']]) {
            await page.click(`${R}>> text=${button}`);
            await page.fill(`${R}input[name=name]`, name);
            if (button === '+ New story') await page.click(`${R}button[value=only]`); else await page.keyboard.press('Enter');    // a new story's form can start it as well: this makes it and stays on the campaign
            await page.click(`${R}.dwe-item-open:has-text("${name}")`);
        }
        await page.click(`${R}>> text=+ Start chapter`);
        await page.waitForSelector(`${R}form[data-action=chapter-start]`);
        await page.fill(`${R}input[name=title]`, 'The Belt Parcel');
        await page.fill(`${R}textarea[name=opening]`, 'Mara waits at the gate with a parcel.');
        await page.click(`${R}form[data-action=chapter-start] >> text=Start chapter`);
        await page.waitForSelector('.dwe-chapter .dwe-ch-box', { timeout: 30000 });
        model.state.replies.push('Mara hands it over without a word.');
        await page.fill('.dwe-ch-box', 'I take the parcel.');
        await page.click('.dwe-ch-send');
        await until(() => page.evaluate(() => SillyTavern.getContext().chat.length >= 3), 'the model\'s reply');
        await idle(page);
        await page.waitForTimeout(1500);    // SillyTavern saves the chat after a reply
        const first = await page.evaluate(() => { const c = SillyTavern.getContext(); return { id: c.getCurrentChatId(), ref: c.chatMetadata.dwe, texts: c.chat.map(m => m.mes) }; });
        const firstFile = path.join(stageDir, `${first.id}.jsonl`);
        const firstChat = await readFile(firstFile, 'utf8');
        const portrait = (await stored()).find(n => n.startsWith('dwe-portrait-'));
        assert.ok(portrait, 'the character\'s picture is a file of its own');
        const portraitBytes = await readFile(path.join(filesDir, portrait));
        const charactersBefore = await readFile(path.join(filesDir, 'dwe-characters.json'), 'utf8');

        // ── Export ──
        await page.click(`${R}.dwe-ch-where .dwe-crumb:has-text("Worlds")`).catch(async () => { await page.click(`${R}.dwe-ch-back`); await page.click(`${R}.dwe-crumb:has-text("Worlds")`); });
        await bringToMiddle(page, 'The Eld');
        await page.click(`${R}.dwe-worlds-tools >> text=Export`);
        await page.waitForSelector(`${R}form[data-action=world-export-run]`, { timeout: 30000 });
        assert.match(await page.textContent(`${R}form[data-action=world-export-run]`), /The 2 in this world: 1 plays in it, 1 is named in its chapters/);
        assert.match(await page.textContent(`${R}form[data-action=world-export-run]`), /The 1 chapter and its chat \(3 messages\)/);
        const [download] = await Promise.all([page.waitForEvent('download'), page.click(`${R}form[data-action=world-export-run] button[type=submit]`)]);
        assert.match(download.suggestedFilename(), /^The Eld \d{4}-\d\d-\d\d\.dweworld$/);
        const made = await download.path();
        await page.waitForSelector(`${R}.dwe-wfile-save`);
        const file = linesOf(await readFile(made, 'utf8'));
        assert.equal(file[0].dwe, 'dooms-world-engine/world');
        assert.deepEqual(file.map(l => l.kind || 'head'), ['head', 'world', 'stats', 'lorebook', 'character', 'character', 'chat', 'picture', 'end']);
        assert.equal(file[1].world.id, first.ref.worldId);
        assert.deepEqual(file[1].world.lorebooks, ['Eld Lore'], 'the world links the book by its name');
        const bookLine = file.find(l => l.kind === 'lorebook');
        assert.deepEqual([bookLine.name, said(bookLine.data)], ['Eld Lore', SAYS], 'the file carries what SillyTavern\'s book says, so it is whole without this SillyTavern');
        assert.ok(bookBytes.equals(await readFile(bookFile)), 'exporting changed nothing in SillyTavern\'s book');
        assert.deepEqual(file.filter(l => l.kind === 'character').map(l => l.character.name).sort(), ['Jack', 'Mara']);
        const chatLine = file.find(l => l.kind === 'chat');
        assert.equal(chatLine.chapter, first.ref.chapterId);
        assert.deepEqual(chatLine.messages.map(m => m.mes), first.texts);
        assert.deepEqual(chatLine.header.chat_metadata.dwe, first.ref);
        const pictureLine = file.find(l => l.kind === 'picture');
        assert.equal(pictureLine.name, portrait);
        assert.ok(Buffer.from(pictureLine.data, 'base64').equals(portraitBytes), 'the picture in the file is the picture on disk, byte for byte');
        assert.equal(await readFile(firstFile, 'utf8'), firstChat, 'exporting changed nothing in the chat');

        // ── Import beside the world that is here ──
        await page.click(`${R}.dwe-wfile >> text=Back to Worlds`);
        await page.click(`${R}.dwe-worlds-import .dwe-btn`);
        await pick(page, made);
        const review = await page.textContent(`${R}form[data-action=world-import-run]`);
        assert.match(review, /You already have this world: "The Eld"/);
        assert.match(review, /2 characters are in your Workshop already, the same as in the file\. Nothing to do\./);
        assert.match(review, /1 lorebook is in SillyTavern already, the same as in the file\. Nothing to do\./);
        assert.ok(await page.isChecked(`${R}input[name=world][value=copy]`), 'beside mine is what is picked to start with');
        const before = { files: await stored(), chats: await chatFiles() };
        await page.click(`${R}form[data-action=world-import-run] button[type=submit]`);
        await page.waitForSelector(`${R}.dwe-wfile >> text=Open the world`, { timeout: 30000 });
        assert.match(await page.textContent(`${R}.dwe-wfile`), /"The Eld \(imported\)" is in your worlds, beside the one you had/);
        const after = { files: await stored(), chats: await chatFiles() };
        assert.equal(after.files.length, before.files.length + 1, 'one new world file, and nothing else');
        assert.equal(after.chats.length, before.chats.length + 1, 'one new chat file');
        assert.equal(await readFile(firstFile, 'utf8'), firstChat, 'the first chapter\'s chat is untouched');
        assert.equal(await readFile(path.join(filesDir, 'dwe-characters.json'), 'utf8'), charactersBefore, 'the characters were left exactly as they were');
        assert.ok(bookBytes.equals(await readFile(bookFile)), 'and SillyTavern\'s lorebook is byte for byte as it was');
        const newWorldFile = after.files.find(n => !before.files.includes(n));
        const copy = JSON.parse(await readFile(path.join(filesDir, newWorldFile), 'utf8'));
        assert.notEqual(copy.id, first.ref.worldId);
        assert.deepEqual(copy.lorebooks, ['Eld Lore'], 'the copy links the same book: a book is SillyTavern\'s, not a world\'s');
        const copied = copy.campaigns[0].stories[0].chapters[0];
        assert.notEqual(copied.id, first.ref.chapterId);
        assert.equal(copied.status, 'open');
        const newChatName = after.chats.find(n => !before.chats.includes(n));
        assert.equal(`${copied.chat}.jsonl`, newChatName);
        const newChat = linesOf(await readFile(path.join(stageDir, newChatName), 'utf8'));
        assert.deepEqual(newChat[0].chat_metadata.dwe, { worldId: copy.id, campaignId: copy.campaigns[0].id, storyId: copy.campaigns[0].stories[0].id, chapterId: copied.id });
        assert.deepEqual(newChat.slice(1).map(m => m.mes), first.texts);

        // the imported chapter opens in Doom Scroll and plays on
        await page.click(`${R}.dwe-wfile >> text=Open the world`);
        await page.click(`${R}.dwe-item-open:has-text("Bloodwine")`);
        await page.click(`${R}.dwe-item-open:has-text("Vael")`);
        await page.click(`${R}.dwe-item-open:has-text("The Belt Parcel")`);
        await page.waitForSelector('.dwe-chapter .dwe-ch-box', { timeout: 30000 });
        assert.equal(await page.locator('.dwe-chapter .dwe-msg').count(), 3);
        assert.equal(await page.evaluate(() => SillyTavern.getContext().chatMetadata.dwe.worldId), copy.id);
        model.state.replies.push('The gate closes behind you.');
        await page.fill('.dwe-ch-box', 'I walk on.');
        await page.click('.dwe-ch-send');
        await until(() => page.evaluate(() => SillyTavern.getContext().chat.length >= 5), 'a reply in the imported chapter');
        await idle(page);
        await page.waitForTimeout(1500);
        assert.equal(await readFile(firstFile, 'utf8'), firstChat, 'playing the copy leaves the first chapter\'s chat untouched');

        // ── Import after the world and a character were deleted: both come back, the picture as the bytes it was ──
        await page.click(`${R}.dwe-ch-where .dwe-crumb:has-text("Worlds")`).catch(async () => { await page.click(`${R}.dwe-ch-back`); await page.click(`${R}.dwe-crumb:has-text("Worlds")`); });
        await page.click(`${R}.dwe-tab:has-text("Characters")`);
        await page.click(`${R}.dwe-item-open:has-text("Jack")`);
        await page.click(`${R}[data-action=delete-ask]`);
        await page.click(`${R}[data-action=char-delete-yes]`);
        await until(async () => !(await stored()).includes(portrait), 'the picture to go with its character');
        await page.click(`${R}.dwe-tab:has-text("Worlds")`);
        await bringToMiddle(page, 'The Eld');
        assert.equal((await page.textContent(`${R}.dwe-slide-here .dwe-slide-name`)).trim(), 'The Eld');
        await page.click(`${R}.dwe-worlds-tools [data-action=delete-ask]`);
        await page.click(`${R}.dwe-worlds-tools [data-action=delete-yes]`);
        await until(async () => !(await stored()).includes(`dwe-world-${first.ref.worldId}.json`), 'the world\'s file to go');
        // and the lorebook is deleted in SillyTavern itself, as if the file were brought to a SillyTavern that never had it
        await page.evaluate(async () => { const wi = await import('/scripts/world-info.js'); await wi.deleteWorldInfo('Eld Lore'); });
        await until(async () => !(await readdir(path.join(user, 'worlds'))).includes('Eld Lore.json'), 'SillyTavern to delete its book');
        await page.click(`${R}.dwe-worlds-import .dwe-btn`);
        await pick(page, made);
        const again = await page.textContent(`${R}form[data-action=world-import-run]`);
        assert.match(again, /"The Eld" is not in your worlds yet\. It is added as it is\./);
        assert.match(again, /1 character is new and is added to your Workshop\./);
        assert.match(again, /1 lorebook is new and is added to SillyTavern\./);
        const chatsBefore = await chatFiles();
        await page.click(`${R}form[data-action=world-import-run] button[type=submit]`);
        await page.waitForSelector(`${R}.dwe-wfile >> text=Open the world`, { timeout: 30000 });
        assert.ok(portraitBytes.equals(await readFile(path.join(filesDir, portrait))), 'the picture came back as the bytes it was');
        const back = JSON.parse(await readFile(path.join(filesDir, `dwe-world-${first.ref.worldId}.json`), 'utf8'));
        const backChapter = back.campaigns[0].stories[0].chapters[0];
        assert.equal(backChapter.id, first.ref.chapterId, 'a world that was not here keeps its ids');
        assert.equal(backChapter.chat, `${first.id} (2)`, 'its chat is a new file beside the one that was still there');
        assert.equal((await chatFiles()).length, chatsBefore.length + 1);
        assert.equal(await readFile(firstFile, 'utf8'), firstChat, 'and the one that was still there is untouched');
        const library = JSON.parse(await readFile(path.join(filesDir, 'dwe-characters.json'), 'utf8'));
        assert.equal(library.characters.find(c => c.name === 'Jack').portrait, portrait);
        assert.deepEqual(said(JSON.parse(await readFile(bookFile, 'utf8'))), SAYS, 'the lorebook is one of SillyTavern\'s own again, saying what it said');
        assert.ok(await page.evaluate(() => SillyTavern.getContext().getWorldInfoNames().includes('Eld Lore')), 'and SillyTavern lists it');
        assert.deepEqual(back.lorebooks, ['Eld Lore']);
        assert.deepEqual((await stored()).filter(n => n.startsWith('dwe-lorebook')), [], 'no copy of a lorebook was ever kept in our files');
        assert.deepEqual(errors, []);
    } finally {
        await browser.close();
        await st.stop();
        await model.close?.();
    }
});
