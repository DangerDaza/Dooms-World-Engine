/**
 * Making a world's file (src/worldFile.js says what it is): looking
 * through the world once, saying what would go in for the choices made,
 * and writing the file.
 *
 * Everything here only reads: the world, the library, the lorebooks, the
 * chapters' chats and the picture files. No SillyTavern and no page: it
 * is handed the stores, the disk and `st` (src/sillytavern.js), so it
 * runs against memory under `npm test`.
 */

import { makeNameScanner } from './cast.js';
import { displayName, chapterName } from './model.js';
import { castOf, charactersFor, forWorld, picturesOf, booksFor, withoutChapters, chaptersOf, textsOf, headOf, lineOf, fileNameFor, WHO } from './worldFile.js';

/** What a file takes unless told otherwise: the chapters with their chats, the pictures, and the world's own characters. */
export const DEFAULT_OPTIONS = Object.freeze({ chapters: true, pictures: true, who: 'world' });

export function normalizeOptions(raw) {
    const r = raw && typeof raw === 'object' ? raw : {};
    return { chapters: r.chapters !== false, pictures: r.pictures !== false, who: WHO.includes(r.who) ? r.who : 'world' };
}

/**
 * Looks through a world once: reads every chapter's chat, and notes which
 * characters its texts and chats name. Each chat is kept as the line it
 * will be in the file, so it is read from SillyTavern only once.
 *
 * @param {string} worldId
 * @param {{ store: object, characters: object, lorebooks: object, st: object }} deps
 * @param {{ onProgress?: (p: { done: number, total: number, name: string }) => void }} [opt]
 * @returns {Promise<{ world, library, bookList, cast, chats: Map, messages: number, unread: string[] }>}
 *   `chats`: chapter id → { line: Blob, messages }; `unread`: the names of chapters whose chat could not be read.
 */
export async function lookAtWorld(worldId, { store, characters, lorebooks, st }, { onProgress = null, log = console } = {}) {
    const world = await store.load(worldId);
    if (!world) throw new Error('That world could not be read');
    const library = await characters.load();
    const bookList = await lorebooks.list();
    const scan = makeNameScanner(library, { sameCase: true });    // "Hope" the character, not "I hope so": a wrong guess would be carried along for good
    const named = new Set();
    for (const text of textsOf(world)) for (const id of scan(text)) named.add(id);

    const withChat = chaptersOf(world).filter(x => x.chapter.chat);
    const chats = new Map();
    const unread = [];
    let messages = 0;
    for (const [i, { chapter, number }] of withChat.entries()) {
        const name = chapterName(chapter, number);
        if (onProgress) onProgress({ done: i, total: withChat.length, name });
        try {
            const file = await st.readChatFile(chapter.chat);
            for (const m of file.messages) for (const id of scan(m.mes)) named.add(id);
            chats.set(chapter.id, { line: new Blob([lineOf({ kind: 'chat', chapter: chapter.id, header: file.header, messages: file.messages })]), messages: file.messages.length });
            messages += file.messages.length;
        } catch (err) {
            log.warn('[Dooms World Engine] a chapter\'s chat could not be read for the export', err);
            unread.push(name);
        }
    }
    if (onProgress) onProgress({ done: withChat.length, total: withChat.length, name: '' });
    return { world, library, bookList, cast: castOf(world, library, named), chats, messages, unread };
}

/**
 * What the file would hold for these choices, worked out from a look.
 * { world, characters, books: [id], pictures: [{ name, of }], counts }
 */
export function contentsFor(look, options) {
    const opt = normalizeOptions(options);
    const characters = charactersFor(look.cast, opt.who).map(c => forWorld(c, look.world));
    const world = opt.chapters ? look.world : withoutChapters(look.world);
    const books = booksFor(look.world, characters, look.bookList);
    const pictures = opt.pictures ? characters.flatMap(c => picturesOf(c).map(name => ({ name, of: c.id }))) : [];
    const why = (w) => look.cast.filter(x => x.why === w).length;
    let stories = 0;
    for (const c of look.world.campaigns) stories += c.stories.length;
    return {
        options: opt,
        world,
        characters,
        books,
        pictures,
        counts: {
            campaigns: look.world.campaigns.length,
            stories,
            openings: look.world.campaigns.reduce((n, c) => n + c.openings.length, 0) + look.world.openings.length,    // the campaigns' Scene Zero intros
            chapters: opt.chapters ? chaptersOf(look.world).length : 0,
            chats: opt.chapters ? look.chats.size : 0,
            messages: opt.chapters ? look.messages : 0,
            characters: characters.length,
            pictures: pictures.length,
            lorebooks: books.length,
        },
        /** How many characters each choice of "which characters" would take, and why those of the world belong to it. */
        who: { plays: why('plays'), tied: why('tied'), named: why('named'), all: look.library.characters.length },
    };
}

/**
 * Writes the file.
 * @param {object} look      from lookAtWorld
 * @param {object} options   { chapters, pictures, who }
 * @param {{ lorebooks: object, disk: object }} deps
 * @returns {Promise<{ blob: Blob, name: string, counts: object, missing: { lorebooks: string[], pictures: number } }>}
 *   `missing` is what should have gone in and could not be read: lorebooks by name, and how many pictures.
 */
export async function buildFile(look, options, { lorebooks, disk }, { onProgress = null, now = Date.now(), log = console } = {}) {
    const contents = contentsFor(look, options);
    const total = contents.books.length + contents.pictures.length;
    let done = 0;
    const step = (name) => { if (onProgress) onProgress({ done, total, name }); done++; };
    const parts = [
        lineOf(headOf(look.world, contents.options, now)),
        lineOf({ kind: 'world', world: contents.world }),
        lineOf({ kind: 'stats', attributes: look.library.attributes }),
    ];
    const missing = { lorebooks: [], pictures: 0 };
    let lorebookCount = 0;
    for (const id of contents.books) {
        const entry = look.bookList.find(b => b.id === id);
        step(displayName(entry, 'A lorebook'));
        let book = null;
        try { book = await lorebooks.load(id); } catch (err) { log.warn('[Dooms World Engine] a lorebook could not be read for the export', err); }
        if (book) { parts.push(lineOf({ kind: 'lorebook', book })); lorebookCount++; } else missing.lorebooks.push(displayName(entry, 'A lorebook'));
    }
    for (const character of contents.characters) parts.push(lineOf({ kind: 'character', character }));
    let chatCount = 0;
    if (contents.options.chapters) for (const chat of look.chats.values()) { parts.push(chat.line); chatCount++; }
    const nameOf = new Map(contents.characters.map(c => [c.id, c.name]));
    let pictureCount = 0;
    for (const { name, of } of contents.pictures) {
        step(nameOf.get(of) || '');
        let data = null;
        try { data = await disk.readBase64(name); } catch (err) { log.warn('[Dooms World Engine] a picture could not be read for the export', err); }
        if (data) { parts.push(lineOf({ kind: 'picture', name, of, data })); pictureCount++; } else missing.pictures++;
    }
    const counts = { ...contents.counts, chats: chatCount, lorebooks: lorebookCount, pictures: pictureCount };
    parts.push(lineOf({ kind: 'end', counts }));
    if (onProgress) onProgress({ done: total, total, name: '' });
    return { blob: new Blob(parts, { type: 'application/octet-stream' }), name: fileNameFor(look.world, now), counts, missing };
}
