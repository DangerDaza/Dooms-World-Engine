/**
 * Not a test: a whole home in memory for the world file tests (worlds,
 * characters, SillyTavern's lorebooks, pictures and the stage card's
 * chats), and a small world to put in it. test/worldFile*.test.mjs share it.
 */
import { makeStore, makeLibraryStore, makeMemoryDisk } from '../../src/store.js';
import { makeLorebookStore, makeMemoryBooks } from '../../src/lorebookStore.js';
import { makeWorld, addCampaign, addStory, addChapter, setChapter, finishChapter } from '../../src/model.js';
import { addOpening } from '../../src/openings.js';
import { addCharacter, updateCharacter, setAttributes } from '../../src/library.js';
import { makeBook, addEntry } from '../../src/lorebooks.js';
import { setLinked } from '../../src/lorebookLinks.js';
import { chatLines, chatFileName, chapterRef } from '../../src/chapters.js';

/** Ids that are the same every run. */
export function counter(start = 0) {
    let n = start;
    return () => { n = (n * 9301 + 49297) % 233280; return n / 233280; };
}

export const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
export const PNG2 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

/**
 * An empty home: stores on one disk in memory, SillyTavern's lorebooks
 * beside it (`stBooks`: { name: record }, the books it starts with), and
 * a stand-in for src/sillytavern.js that refuses to write over a chat.
 */
export function home({ listsChats = true, stBooks = {} } = {}) {
    const disk = makeMemoryDisk();
    let index = {};
    const store = makeStore(disk, { get: () => index, set: (v) => { index = { ...index, ...v }; } });
    const characters = makeLibraryStore(disk);
    const books = makeMemoryBooks(stBooks);
    const lorebooks = makeLorebookStore(books, { log: { log() {}, warn() {}, error() {} } });
    const chats = new Map();
    const asked = [];
    const st = {
        chats,
        asked,
        async readChatFile(name) {
            const lines = chats.get(name);
            if (!lines) throw new Error(`no chat called ${name}`);
            return { header: lines[0], messages: lines.slice(1) };
        },
        async stageChats() { return listsChats ? [...chats.keys()] : null; },
        async chatExists(name) { asked.push(name); return [...chats.keys()].some(k => k.toLowerCase() === name.toLowerCase()); },
        async createChat({ fileName, userName, messages, ref, metadata, created }) {
            if ([...chats.keys()].some(k => k.toLowerCase() === fileName.toLowerCase())) throw new Error(`would write over ${fileName}`);
            chats.set(fileName, chatLines({ userName, messages, ref, metadata, created, now: new Date(0) }));
        },
    };
    return { disk, store, characters, books, lorebooks, st, index: () => index };
}

/** Everything a home holds, as text, to see afterwards what changed. */
export function snapshot(h) {
    const out = {};
    for (const [name, value] of h.disk.files) out[`file:${name}`] = value;
    for (const [name, value] of h.books.data) out[`book:${name}`] = value;
    for (const [name, lines] of h.st.chats) out[`chat:${name}`] = JSON.stringify(lines);
    return out;
}

/** The keys of `after` that `before` has not, and those whose value changed. */
export function changes(before, after) {
    const added = Object.keys(after).filter(k => !(k in before)).sort();
    const changed = Object.keys(before).filter(k => k in after && after[k] !== before[k]).sort();
    const gone = Object.keys(before).filter(k => !(k in after)).sort();
    return { added, changed, gone };
}

/**
 * Night City in a home: one campaign with two stories; a finished chapter
 * and an open one, each with a chat; Jack plays, Mara is named in a chat,
 * Rook is in the Workshop and has nothing to do with it; the world links
 * one of SillyTavern's lorebooks and Mara another; Mara has a portrait and a mood picture;
 * Jack has a sheet on a two-stat list.
 */
export async function nightCity(h, { random = counter(7) } = {}) {
    let lib = await h.characters.load();
    lib = setAttributes(lib, [
        { id: 'attr_might00001', name: 'Might', abbr: 'MIG', skills: [{ id: 'sk_climb000001', name: 'Climb' }, { id: 'sk_lift0000001', name: 'Lift' }] },
        { id: 'attr_wits000001', name: 'Wits', abbr: 'WIT', skills: [{ id: 'sk_spot0000001', name: 'Spot' }] },
    ]);
    let r = addCharacter(lib, { name: 'Jack', kind: 'player' }, 10, random); lib = r.library; const jack = r.character;
    r = addCharacter(lib, { name: 'Mara', kind: 'npc' }, 11, random); lib = r.library; const mara = r.character;
    r = addCharacter(lib, { name: 'Rook', kind: 'npc' }, 12, random); lib = r.library; const rook = r.character;

    const portrait = `dwe-portrait-${mara.id}-1.png`;
    const smile = `dwe-expr-${mara.id}-joy-2.png`;
    await h.disk.writeBase64(portrait, PNG);
    await h.disk.writeBase64(smile, PNG2);

    // Three books of SillyTavern's own: the world links the first, Mara the second, nothing the third.
    const cityBook = await h.lorebooks.create('The city', addEntry(makeBook('The city'), { title: 'Rain', content: 'It always rains.', keys: ['rain'] }).book);
    const maraBook = await h.lorebooks.create('Mara\'s past', addEntry(makeBook('Mara\'s past'), { title: 'The fire', content: 'She does not talk about it.' }).book);
    const otherBook = await h.lorebooks.create('Somewhere else');

    lib = updateCharacter(lib, jack.id, { description: 'A courier.', stats: { scores: { attr_might00001: 14 }, skills: ['sk_climb000001'], saves: ['attr_wits000001'] } }, 13);
    lib = updateCharacter(lib, mara.id, { description: 'A fixer.', color: '#aa3355', portrait, expressions: { joy: smile }, lorebooks: [maraBook.id] }, 14);
    await h.characters.save(lib);

    let w = makeWorld('Night City', 30, random, { type: 'city' });
    const c = addCampaign(w, { name: 'Escrow', about: 'A debt comes due.' }, 31, random); w = c.world;
    const s1 = addStory(w, c.campaign.id, 'The long run', 32, random); w = s1.world;
    const s2 = addStory(w, c.campaign.id, 'Side jobs', 33, random); w = s2.world;
    w = setLinked(w, [], [cityBook.id], 34);
    w = addOpening(w, c.campaign.id, { title: 'Rain on glass', text: 'Rain runs down the glass.' }, 35, random).world;    // one of the campaign's Scene Zero intros

    const ch1 = addChapter(w, c.campaign.id, s1.story.id, { title: 'The drop', players: [jack.id] }, 40, random); w = ch1.world;
    const chat1 = chatFileName('The drop', ch1.chapter.id);
    w = setChapter(w, ch1.chapter.id, { chat: chat1 }, 41);
    w = finishChapter(w, ch1.chapter.id, { summary: 'A parcel changes hands.' }, 42);
    const ch2 = addChapter(w, c.campaign.id, s1.story.id, { title: 'What is owed', players: [jack.id] }, 43, random); w = ch2.world;
    const chat2 = chatFileName('What is owed', ch2.chapter.id);
    w = setChapter(w, ch2.chapter.id, { chat: chat2 }, 44);

    const ref = (id) => chapterRef(w.id, c.campaign.id, s1.story.id, id);
    h.st.chats.set(chat1, chatLines({
        userName: 'Jack', ref: ref(ch1.chapter.id), created: '2026-12-01T10:00:00.000Z', now: new Date(0),
        metadata: { note_prompt: 'Keep it noir.', note_interval: 1, note_depth: 4, tainted: true, variables: { secret: 1 } },
        messages: [
            { name: 'Narrator', is_user: false, mes: 'Mara waits under the awning.', swipes: ['Mara waits under the awning.', 'Nobody is there.'], swipe_id: 0, extra: {} },
            { name: 'Jack', is_user: true, mes: 'I hand it over.' },
        ],
    }));
    h.st.chats.set(chat2, chatLines({
        userName: 'Jack', ref: ref(ch2.chapter.id), now: new Date(0),
        messages: [{ name: 'Narrator', is_user: false, mes: 'The phone rings.' }],
    }));
    w = await h.store.save(w);

    return {
        world: w, campaign: c.campaign, story: s1.story, story2: s2.story,
        drop: ch1.chapter.id, owed: ch2.chapter.id, chat1, chat2,
        jack: jack.id, mara: mara.id, rook: rook.id,
        portrait, smile, cityBook: cityBook.id, maraBook: maraBook.id, otherBook: otherBook.id,
    };
}
