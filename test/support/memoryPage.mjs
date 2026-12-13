/**
 * What memory's browser tests share (test/memory.browser.test.mjs,
 * test/memoryPass.browser.test.mjs, test/memoryScreens.browser.test.mjs): the
 * stand-in SillyTavern with a seeded chapter and a small cast, an answer
 * for a memory pass, and the few steps every one of them takes. They are
 * three files so that they run side by side and none is long.
 *
 * The stand-in answers a pass with the next of window.answers ('{}' when
 * there is none) and keeps what was asked in window.asked.
 */
import { serveStandIn, seedChapter } from './standIn.mjs';
import { findChromium } from './realSt.mjs';
import { bookFromSillyTavern } from '../../src/lorebookSillyTavern.js';

const chromium = findChromium();
export const skip = !chromium && 'Playwright not installed';

export const said = (mes) => ({ name: 'Narrator', is_user: false, is_system: false, mes, extra: {} });
export const told = (mes) => ({ name: 'Jack', is_user: true, is_system: false, mes, extra: {} });
export const OPENING = [
    said('The rain has not stopped in nine days.\n\n<say name="Mara" mood="annoyance">"You\'re late, Jack."</say>'),
    told('"I had to lose a tail," I tell Mara.'),
    said('Mara snorts and pushes the back door of the Gilded Eel open.'),
];
export const CAST = [
    { id: 'char_jack0001', name: 'Jack', kind: 'player', description: 'A courier who owes everyone.', color: '#7fb4ff' },
    { id: 'char_mara0001', name: 'Mara', kind: 'npc', aliases: ['The Fixer'], color: '#e0707c' },
    { id: 'char_renn0001', name: 'Renn', kind: 'npc' },
];
export const ANSWER = {
    history: ['Jack reached the Gilded Eel late, after losing a tail.'],
    canon: [
        { name: 'The Gilded Eel', kind: 'place', keys: ['Gilded Eel', 'Eel'], text: 'A gambling den on the east docks. Mara works out of its back room.' },
        { name: 'Old Tom', kind: 'person', keys: ['Tom'], text: 'The doorman of the Gilded Eel.' },
    ],
    characters: [
        { name: 'Mara', facts: ['Mara runs her trade from the back of the Gilded Eel.'] },
        { name: 'Jack', facts: ['Jack is being followed by someone he does not know.'] },
        { name: 'Nobody Known', facts: ['Is not in the Workshop.'] },
    ],
    relationships: [{ from: 'Mara', to: 'Jack', now: 'Annoyed with him, but still gives him work.', facts: ['Jack kept Mara waiting in the rain.'] }],
};
export const CHAT = 'The deal - ch_test00001';
export const QUILL = '.dwe-ch-tool[data-drawer="memory"]';

export async function open({ messages = OPENING, phone = false, memory = { on: true, every: 2, read: 4 } } = {}) {
    const server = await serveStandIn();
    const browser = await chromium.launch();
    const page = await browser.newPage(phone ? { viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true } : { viewport: { width: 1100, height: 800 } });
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    await page.goto(server.url);
    await page.waitForSelector('#dwe-menu-open');
    if (phone) await page.evaluate(() => document.body.classList.add('phone'));
    const ids = await seedChapter(page, { messages, characters: CAST });
    if (memory) await page.evaluate((m) => { settings.doomsWorldEngine.memory = m; }, memory);
    const close = async () => { await browser.close(); server.close(); };
    return { page, errors, ids, close };
}

export const count = (page, sel) => page.locator(sel).count();
export const idle = (page) => page.waitForFunction(() => document.body.dataset.generating !== 'true' && !document.querySelector('.dwe-ch-busy'));
export const file = (page, name) => page.evaluate((n) => (n in files ? JSON.parse(files[n]) : null), name);
export const memoryOf = (page, id) => file(page, `dwe-memory-${id}.json`);
export const mark = (page) => page.evaluate((c) => chats[c][0].chat_metadata.dwe_memory || null, CHAT);
/** The story's Canon book, read out of the stand-in SillyTavern's own lorebooks (found by its mark) and shown as the screens show a book. */
export const canonBook = async (page) => {
    const found = await page.evaluate(() => { const name = Object.keys(worldInfo).find(n => ((worldInfo[n].extensions || {}).dwe || {}).canonOf); return name ? { name, data: worldInfo[name] } : null; });
    return found ? bookFromSillyTavern(found.name, found.data) : null;
};
export const wide = (page) => page.evaluate(() => { const r = document.getElementById('dwe-root'); return r.scrollWidth - r.clientWidth; });

/** The player says `text`, the narrator answers `reply`, and both are waited for. */
export async function send(page, text, reply = 'Rain.') {
    await page.evaluate((r) => { replies.push(r); }, reply);
    await page.fill('.dwe-ch-box', text);
    await page.click('.dwe-ch-send');
    await idle(page);
}

/** Waits until the passes have read `upTo` messages and filed what they found. */
export const read = (page, upTo, passes = null) => page.waitForFunction(({ c, upTo, passes }) => {
    const m = chats[c][0].chat_metadata.dwe_memory;
    return !!m && m.upTo === upTo && (passes === null || (m.passes || []).length === passes);
}, { c: CHAT, upTo, passes });

export async function openMemoryTab(page, name) {
    await page.click('#dwe-menu-open');
    await page.click('.dwe-tab:has-text("Characters")');
    await page.click(`.dwe-item-open:has-text("${name}")`);
    await page.click('.dwe-subtabs .dwe-tab:has-text("Memory")');
    await page.waitForSelector('.dwe-mem-char [data-action=mem-part-open], .dwe-mem-char .dwe-mem-part');
}


/** From the Worlds screen back into the seeded chapter. */
export async function enterSeeded2(page) {
    await page.click('.dwe-item-open:has-text("Night City")');
    await page.click('.dwe-item-open:has-text("Escrow")');
    await page.click('.dwe-item-open:has-text("Jack")');
    await page.click('.dwe-item-open:has-text("The deal")');
    await page.waitForSelector('.dwe-chapter');
}
