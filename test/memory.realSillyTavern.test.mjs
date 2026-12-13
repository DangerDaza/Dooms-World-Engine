/**
 * Memory inside a real SillyTavern, with a stand-in model: a chapter is
 * played through the app's own screens until a pass is due, and what
 * SillyTavern then sends is read. The pass is one request outside the
 * chat, with the settled messages and nothing of the narrator's setup;
 * what it answers lands in the characters' files, the story's Canon
 * lorebook (a real SillyTavern book, written through SillyTavern's own
 * save) and the chat's own header on SillyTavern's disk; and the next
 * reply's request carries it: what the character in the scene remembers,
 * the player character's past, and the Canon lorebook's entries through
 * SillyTavern's own lorebook engine. Skipped unless a SillyTavern is at
 * hand: set DWE_ST_DIR (test/support/realSt.mjs says how to get one).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { makeMockModel } from './support/mockModel.mjs';
import { startSillyTavern, openSillyTavern, findChromium, wanted } from './support/realSt.mjs';
import { bookFromSillyTavern } from '../src/lorebookSillyTavern.js';

const chromium = findChromium();
const skip = !chromium ? 'Playwright not installed' : !wanted() ? 'no SillyTavern to test in (set DWE_ST_DIR)' : false;

const R = '#dwe-root ';
const OPENING = 'The rain has not stopped in nine days. Mara waits under the awning of the Gilded Eel.\n\n<say name="Mara" mood="annoyance">"You\'re late, Jack."</say>';
const ANSWER = {
    history: ['Jack reached the Gilded Eel late and blamed the traffic.'],
    canon: [{ name: 'The Gilded Eel', kind: 'place', keys: ['Gilded Eel'], text: 'A gambling den on the east docks. Mara works out of its back room.' }],
    characters: [
        { name: 'Mara', facts: ['Mara runs her trade from the back of the Gilded Eel.'] },
        { name: 'Jack', facts: ['Jack is always late, and always blames the traffic.'] },
    ],
    relationships: [{ from: 'Mara', to: 'Jack', now: 'Annoyed with him, but still gives him work.', facts: ['Jack kept Mara waiting in the rain.'] }],
};

const until = async (check, what, ms = 30000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) { if (await check()) return; await new Promise(r => setTimeout(r, 50)); }
    throw new Error(`Timed out waiting for ${what}`);
};
const idle = (page) => page.waitForFunction(() => document.body.dataset.generating !== 'true' && !document.querySelector('.dwe-ch-busy') && !document.querySelector('.dwe-ch-send').hidden, null, { timeout: 60000 });

/** Sends what the player typed and gives back the request the model got for it. */
async function send(page, model, text, reply) {
    const before = model.state.requests.length;
    model.state.replies.push(reply);
    await page.fill('.dwe-ch-box', text);
    await page.click('.dwe-ch-send');
    await until(() => model.state.requests.length > before, 'the model to be asked');
    await idle(page);
    return model.state.requests[before];
}

async function newCharacter(page, button, name) {
    await page.click(`${R}>> text=${button}`);
    await page.fill(`${R}.dwe-input`, name);
    await page.keyboard.press('Enter');
    await page.waitForSelector(`${R}form[data-action=char-save]`);
    await page.click(`${R}.dwe-crumb:has-text("Characters")`);
}

/** A file of ours in SillyTavern's user files, as the page reads it; null when it is not there. */
const userFile = (page, name) => page.evaluate(async (n) => {
    const res = await fetch(`/user/files/${n}`, { cache: 'no-store' });
    return res.ok ? res.json() : null;
}, name);

test('memory in a real SillyTavern: one request outside the chat, what it files, and what the narrator is told next', { skip, timeout: 600000 }, async () => {
    const model = await makeMockModel({ delayMs: 5, chunk: 12 });
    const st = await startSillyTavern({ modelUrl: model.url, settings: (s) => { s.extension_settings = { ...s.extension_settings, doomsWorldEngine: { memory: { on: true, every: 2, read: 6 } } }; } });
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1100, height: 800 } });
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    try {
        await openSillyTavern(page, st.url);
        await page.evaluate(() => document.getElementById('dwe-menu-open').click());
        await page.waitForSelector('#dwe-root');
        await page.click(`${R}.dwe-tab:has-text("Characters")`);
        await newCharacter(page, '+ New player character', 'Jack');
        await newCharacter(page, '+ New NPC', 'Mara');
        await page.click(`${R}.dwe-tab:has-text("Worlds")`);
        for (const [button, name] of [['+ New world', 'Night City'], ['+ New campaign', 'Escrow'], ['+ New story', 'Jack']]) {
            await page.click(`${R}>> text=${button}`);
            await page.fill(`${R}.dwe-input`, name);
            if (button === '+ New story') await page.click(`${R}button[value=only]`); else await page.keyboard.press('Enter');    // a new story's form can start it as well: this makes it and stays on the campaign
            await page.click(`${R}.dwe-item-open:has-text("${name}")`);
        }
        await page.click(`${R}>> text=+ Start chapter`);
        await page.waitForSelector('form[data-action=chapter-start]');
        await page.fill('input[name=title]', 'The deal');
        await page.fill('textarea[name=opening]', OPENING);
        await page.click(`${R}>> text=Start chapter`);
        await page.waitForSelector('.dwe-chapter', { timeout: 30000 });
        const library = await userFile(page, 'dwe-characters.json');
        const jack = library.characters.find(c => c.name === 'Jack');
        const mara = library.characters.find(c => c.name === 'Mara');

        // 1. the first reply settles two messages: a pass is asked for a moment after it, outside the chat
        model.state.memoryReplies.push(JSON.stringify(ANSWER));
        const first = await send(page, model, 'I shrug. "Traffic."', '<say name="Mara" mood="annoyance">"Traffic."</say> She does not believe it.');
        assert.ok(!model.textOf(first).includes('Their past:'), 'nothing is remembered yet');
        await until(() => model.state.memoryRequests.length === 1, 'the memory pass to be asked');
        const pass = model.state.memoryRequests[0];
        assert.equal(pass.stream, false, 'not written out a piece at a time');
        assert.equal(pass.max_tokens, 2000);
        assert.deepEqual(pass.messages.map(m => m.role), ['system', 'user'], 'two messages: what to do, and what to read');
        const asked = String(pass.messages[1].content);
        assert.match(asked, /Narrator: The rain has not stopped in nine days\./);
        assert.match(asked, /Mara: "You're late, Jack\."/);
        assert.match(asked, /Jack: I shrug\. "Traffic\."/);
        assert.ok(!asked.includes('She does not believe it'), 'the newest reply waits until it is answered');
        assert.ok(!model.textOf(pass).includes('You are the narrator of an ongoing roleplay'), 'none of the narrator\'s setup goes with it');
        assert.equal(model.state.requests.length, 1, 'and the narrator was asked once, for the reply');

        // 2. what it answered is on SillyTavern's disk: with the characters, the story and the chat
        await until(async () => !!(await userFile(page, `dwe-memory-${mara.id}.json`)), 'Mara\'s memory to be written');
        await until(() => page.evaluate(() => ((SillyTavern.getContext().chatMetadata.dwe_memory || {}).passes || []).length === 1), 'the chat to keep what was noted');
        const hers = (await userFile(page, `dwe-memory-${mara.id}.json`)).parts[0];
        assert.equal(hers.label, 'Night City › Escrow');
        assert.deepEqual(hers.facts.map(f => f.text), ['Mara runs her trade from the back of the Gilded Eel.']);
        assert.deepEqual(hers.relations.map(r => [r.to, r.now, r.facts.map(f => f.text)]), [[jack.id, 'Annoyed with him, but still gives him work.', ['Jack kept Mara waiting in the rain.']]]);
        assert.deepEqual((await userFile(page, `dwe-memory-${jack.id}.json`)).parts[0].facts.map(f => f.text), ['Jack is always late, and always blames the traffic.']);
        // the Canon book is a real SillyTavern book: a file among its own lorebooks, marked as this story's, and the story links it by name
        const worlds = path.join(st.dataRoot, 'default-user', 'worlds');
        await until(async () => (await readdir(worlds).catch(() => [])).includes('Canon - Jack.json'), 'SillyTavern to have the Canon book');
        const onDisk = JSON.parse(await readFile(path.join(worlds, 'Canon - Jack.json'), 'utf8'));
        const book = bookFromSillyTavern('Canon - Jack', onDisk);
        assert.deepEqual(book.entries.map(e => [e.title, e.always]), [['History: The deal', true], ['The Gilded Eel', false]]);
        const index = await page.evaluate(() => SillyTavern.getContext().extensionSettings.doomsWorldEngine.worlds);
        const world = await userFile(page, `dwe-world-${index[0].id}.json`);
        const story = world.campaigns[0].stories[0];
        assert.equal(onDisk.extensions.dwe.canonOf, story.id, 'marked inside the book, which is how it is found');
        assert.deepEqual(story.lorebooks, ['Canon - Jack'], 'and attached to its story by name');
        assert.equal(await userFile(page, 'dwe-lorebooks.json'), null, 'no copy of a lorebook is kept in our files');
        assert.ok(await page.evaluate(() => SillyTavern.getContext().getWorldInfoNames?.().includes('Canon - Jack') ?? [...document.querySelectorAll('#world_info option')].some(o => o.textContent === 'Canon - Jack')), 'and SillyTavern lists it among its own');
        assert.ok(!(await page.evaluate(() => [...document.querySelectorAll('#world_info option:checked')].map(o => o.textContent))).includes('Canon - Jack'), 'without it being switched on in SillyTavern\'s own list');
        assert.equal(await page.evaluate(() => SillyTavern.getContext().chat.length), 3, 'nothing was added to the chat');
        assert.equal(await page.evaluate(() => SillyTavern.getContext().chatMetadata.dwe_memory.upTo), 2);
        // the chat's own file carries it, so it is still there when the chapter is opened another day
        const stage = path.join(st.dataRoot, 'default-user', 'chats', 'dooms-world-engine-stage');
        await until(async () => {
            for (const name of await readdir(stage).catch(() => [])) {
                const head = JSON.parse((await readFile(path.join(stage, name), 'utf8')).split('\n')[0]);
                if (head.chat_metadata && head.chat_metadata.dwe_memory && head.chat_metadata.dwe_memory.upTo === 2) return true;
            }
            return false;
        }, 'the chat file to carry how far memory has read');

        // 3. SillyTavern's own notice leads to the panel
        await page.click('#toast-container .toast:has-text("Memory noted 1 history line, 1 canon entry, 2 character facts and 2 relationship changes.")');
        await page.waitForSelector('.dwe-ch-drawer .dwe-mem-review');
        assert.equal(await page.locator('.dwe-mem-review .dwe-mem-item').count(), 6);

        // 4. something fixed there is changed where it was filed
        await page.click('.dwe-mem-item:has-text("Mara runs her trade") [data-action=mem-fix-open]');
        await page.fill('.dwe-mem-review textarea[name=text]', 'Mara runs her trade from the cellar of the Gilded Eel.');
        await page.click('.dwe-mem-review button[type=submit]');
        await page.waitForSelector('.dwe-mem-item:has-text("from the cellar") .dwe-mem-tag:has-text("Fixed")');
        assert.deepEqual((await userFile(page, `dwe-memory-${mara.id}.json`)).parts[0].facts.map(f => f.text), ['Mara runs her trade from the cellar of the Gilded Eel.']);
        await page.click('.dwe-chapter [data-action=chapter-drawer-close]');

        // 5. the next reply is told all of it: Mara's side, Jack's past, and the Canon lorebook through SillyTavern's lorebook engine
        const next = await send(page, model, '"So what is the job, Mara?" I ask, with a nod at the Gilded Eel.', '<say name="Mara" mood="neutral">"A parcel."</say>');
        const text = model.textOf(next);
        assert.ok(text.includes('Mara\nWith Jack: Annoyed with him, but still gives him work. Jack kept Mara waiting in the rain.\nTheir past: Mara runs her trade from the cellar of the Gilded Eel.'), `what Mara remembers: ${text}`);
        assert.ok(text.includes('A character\'s "With" lines are how they see that person now'), 'and what those lines are for');
        assert.ok(text.includes('What has happened to the player characters earlier in this campaign. Keep it true:\n- Jack: Jack is always late, and always blames the traffic.'), 'the player character\'s past');
        assert.ok(text.includes('What has happened so far in "The deal":\n- Jack reached the Gilded Eel late and blamed the traffic.'), 'the chapter\'s history, always on');
        assert.ok(text.includes('The Gilded Eel: A gambling den on the east docks. Mara works out of its back room.'), 'the canon entry, because its name came up');
        const setup = next.messages.findIndex(m => String(m.content).includes('You are the narrator of an ongoing roleplay'));
        const told = next.messages.findIndex(m => String(m.content).includes('With Jack: Annoyed with him'));
        assert.ok(setup >= 0 && told > setup, 'what is remembered goes inside the chat, after the narrator\'s setup');
        assert.equal(next.messages.filter(m => String(m.content).includes('With Jack: Annoyed with him')).length, 1, 'said once');

        // 6. the second pass is shown what is on record, so it is not noted twice; its empty answer files nothing
        await until(() => model.state.memoryRequests.length === 2, 'the second memory pass');
        const again = String(model.state.memoryRequests[1].messages[1].content);
        assert.ok(again.includes('Annoyed with him, but still gives him work.') && again.includes('Jack reached the Gilded Eel late and blamed the traffic.'));
        await until(() => page.evaluate(() => SillyTavern.getContext().chatMetadata.dwe_memory.upTo === 4), 'the second pass to finish');
        assert.equal(await page.evaluate(() => SillyTavern.getContext().chatMetadata.dwe_memory.passes.length), 1);
        assert.deepEqual(errors, []);
    } finally {
        await browser.close();
        await st.stop();
        await model.close?.();
    }
});
