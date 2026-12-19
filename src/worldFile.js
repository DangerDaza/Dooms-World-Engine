/**
 * A world as one file: what goes into it, how it is written and read
 * back, and what bringing it in would do. Pure: no SillyTavern, no page,
 * no store. src/worldFileExport.js gathers and writes one;
 * src/worldFileImport.js brings one in.
 *
 * The file is text, one record a line, each line JSON on its own, so a
 * big file is written and read a line at a time and is never held whole:
 *
 *   { dwe: 'dooms-world-engine/world', v: 2, exportedAt, world: { id, name }, with: { chapters, pictures, characters } }
 *   { kind: 'world', world }                           the world, as its own file holds it
 *   { kind: 'stats', attributes }                      the stat list the characters' sheets point at
 *   { kind: 'lorebook', name, data }                   a whole lorebook: its name in SillyTavern and SillyTavern's own record of it
 *   { kind: 'character', character }                   a whole character, as the library holds it
 *   { kind: 'chat', chapter, header, messages }        a chapter's chat, as its file holds it
 *   { kind: 'picture', name, of, data }                one picture file of the character `of`, as base64
 *   { kind: 'end', counts }                            last: a file without it was cut short
 *
 * Records are written whole, the way the stores hold them, so a field
 * added to a world or a character later travels with no change here, and
 * a lorebook goes as SillyTavern's own record, with everything
 * SillyTavern keeps in it. A kind this version doesn't know is skipped
 * and counted, never an error. Something kept in a file of its own that
 * belongs to a world or a character needs a kind of its own, here and in
 * the two files named above.
 *
 * Version 1 (before 13 Dec 2026, when Dooms World Engine kept lorebooks
 * of its own) wrote `{ kind: 'lorebook', book }`, a book under an id,
 * and its world and characters linked books by that id. Such a file
 * still opens: each of its books is turned into SillyTavern's record
 * under its name, and the links into names (`bookOfLine`, `named`).
 *
 * What goes with a world is worked out from ids, never from names: the
 * characters the world points at or that point at it (a chapter's
 * players; a character's version for one of its campaigns, as
 * `versions: [{ campaign, world, … }]`). The lorebooks are the one thing
 * linked by name, because a lorebook is SillyTavern's and its name is
 * all SillyTavern knows it by: those the world, its campaigns and
 * stories and these characters link. The one exception on the
 * characters' side is said out loud on the Export screen: until every
 * character is tied to its campaigns, the characters a chapter's text
 * names are offered too.
 *
 * Bringing a file in never writes over anything unasked. `planImport`
 * says what would happen, from the choices made on the screen, and only
 * a choice made there replaces something that is already here.
 */

import { normalizeWorld, newId, displayName, MAX_NAME } from './model.js';
import { normalizeCharacter } from './library.js';
import { normalizeAttributes, normalizeSheet, pruneSheet, MAX_ATTRIBUTES, MAX_SKILLS } from './stats.js';
import { isBookName, fitsAFile, fileSafeName, freeBookName, sameBookName } from './lorebooks.js';
import { isSillyTavernBook, sameBookData, sameShown } from './lorebookSillyTavern.js';
import { normalizeOldBook, isOldBookId } from './lorebookOld.js';
import { recordOfOld } from './lorebookMove.js';

export const FILE_MARK = 'dooms-world-engine/world';
/** 2 since lorebooks are SillyTavern's own, by name (13 Dec 2026); a file of version 1 is still read. */
export const FILE_VERSION = 2;
export const FILE_EXT = 'dweworld';
/** The most one picture may weigh, as base64 text. Bigger ones in a file are left out. */
export const MAX_PICTURE = 24 * 1024 * 1024;
/** What a second copy of a world that is already here is called. */
export const COPY_MARK = ' (imported)';

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

// ─── Ids ───────────────────────────────────────────────────────────────────

const ID_ANYWHERE = /(?<![A-Za-z0-9_])(?:w|c|s|ch|op|char|lb|le|attr|sk)_[a-z0-9]{4,32}(?![A-Za-z0-9])/g;

/** Every id written anywhere in a record, as a key or as a value. */
export function idsIn(value) {
    return new Set(JSON.stringify(value ?? null).match(ID_ANYWHERE) || []);
}

/** The ids a world owns: its own, and its campaigns', their intros', its stories' and its chapters'. */
export function worldIds(world) {
    const ids = new Set([world.id]);
    for (const c of world.campaigns) {
        ids.add(c.id);
        for (const o of c.openings) ids.add(o.id);
        for (const s of c.stories) {
            ids.add(s.id);
            for (const ch of s.chapters) ids.add(ch.id);
        }
    }
    for (const o of world.openings) ids.add(o.id);
    return ids;
}

/** A world's chapters with where each is: [{ campaign, story, chapter, number }]. */
export function chaptersOf(world) {
    const out = [];
    for (const campaign of world.campaigns) for (const story of campaign.stories) story.chapters.forEach((chapter, i) => out.push({ campaign, story, chapter, number: i + 1 }));
    return out;
}

/** A record with every id that `map` knows changed for its new one, wherever it is written: as a value or as a key. */
export function rekey(value, map) {
    if (!map || !map.size) return value;
    if (typeof value === 'string') return map.get(value) ?? value;
    if (Array.isArray(value)) return value.map(v => rekey(v, map));
    if (isObj(value)) return Object.fromEntries(Object.entries(value).map(([k, v]) => [map.get(k) ?? k, rekey(v, map)]));
    return value;
}

// ─── What goes with a world ────────────────────────────────────────────────

/** Which characters a file takes: those of the world (tied to it or named in it), only those tied to it, or the whole Workshop. */
export const WHO = Object.freeze(['world', 'tied', 'all']);

/** The text a world keeps outside its chats, where a character may be named. */
export function textsOf(world) {
    const out = [world.about];
    for (const c of world.campaigns) {
        out.push(c.about);
        for (const o of c.openings) out.push(o.text);
        for (const s of c.stories) {
            out.push(s.about, s.opening ? s.opening.text : '');
            for (const ch of s.chapters) out.push(ch.summary, ch.recap);
        }
    }
    for (const o of world.openings) out.push(o.text);
    return out.filter(Boolean);
}

/**
 * Every character with why it belongs to the world, or '' when it doesn't:
 *   'plays'  it is a player of one of the world's chapters
 *   'tied'   the world points at it some other way, or it points at the world (a version for one of its campaigns)
 *   'named'  one of the world's texts or chats names it (`named`: the ids found, by src/worldFileExport.js)
 * In the library's order.
 */
export function castOf(world, library, named = new Set()) {
    const own = worldIds(world);
    const pointed = idsIn(world);
    const players = new Set(chaptersOf(world).flatMap(x => x.chapter.players));
    const pointsHere = (c) => { for (const id of idsIn(c)) if (own.has(id)) return true; return false; };
    return library.characters.map((character) => {
        const why = players.has(character.id) ? 'plays' : pointed.has(character.id) || pointsHere(character) ? 'tied' : named.has(character.id) ? 'named' : '';
        return { character, why };
    });
}

/** The characters a file takes, from `castOf` and one of WHO. */
export function charactersFor(cast, who = 'world') {
    return cast.filter(x => who === 'all' || x.why === 'plays' || x.why === 'tied' || (who === 'world' && x.why === 'named')).map(x => x.character);
}

const versionsOf = (c) => (c && Array.isArray(c.versions) ? c.versions.filter(isObj) : []);

/**
 * A character as it goes into a world's file: whole, but of its versions
 * only this world's. Its versions for other worlds' campaigns stay home.
 */
export function forWorld(character, world) {
    if (!Array.isArray(character.versions)) return character;
    const campaigns = new Set(world.campaigns.map(c => c.id));
    return { ...character, versions: versionsOf(character).filter(v => v.world === world.id || campaigns.has(v.campaign)) };
}

const walk = (value, visit) => {
    if (Array.isArray(value)) { for (const v of value) walk(v, visit); return; }
    if (isObj(value)) { for (const v of Object.values(value)) walk(v, visit); return; }
    visit(value);
};

/**
 * The picture files a character's record names, wherever in it: its
 * portrait and mood pictures, and those of its versions. Only a name
 * that carries the character's own id counts, so a record can never
 * name another character's file (or anything that is not a picture).
 */
export function picturesOf(character) {
    const mine = new RegExp(`^dwe-[a-z]{1,20}-${character.id}-[A-Za-z0-9_-]{1,80}\\.(?:png|jpe?g|webp|gif)$`, 'i');
    const out = new Set();
    walk(character, (v) => { if (typeof v === 'string' && mine.test(v)) out.add(v); });
    return [...out];
}

/** Every lorebook name the world, its campaigns and stories, and these characters (and their campaign versions) link, each once, in that order. */
export function linkedBooks(world, characters = []) {
    const out = [];
    const add = (names) => { for (const n of Array.isArray(names) ? names : []) if (isBookName(n) && !out.some(x => sameBookName(x, n))) out.push(n); };
    add(world.lorebooks);
    for (const c of world.campaigns) {
        add(c.lorebooks);
        for (const s of c.stories) add(s.lorebooks);
    }
    for (const c of characters) {
        add(c.lorebooks);
        for (const v of Array.isArray(c.versions) ? c.versions : []) add(v && v.lorebooks);    // a campaign version's own books
    }
    return out;
}

/**
 * The lorebooks a world's file takes: of those the world or these
 * characters link, the ones SillyTavern has (`names`), under
 * SillyTavern's own spelling. { books: [name], missing: [name] }:
 * `missing` are links to a book SillyTavern has none of.
 */
export function booksFor(world, characters, names) {
    const books = [];
    const missing = [];
    for (const wanted of linkedBooks(world, characters)) {
        const there = names.find(n => sameBookName(n, wanted));
        if (there) { if (!books.includes(there)) books.push(there); } else missing.push(wanted);
    }
    return { books, missing };
}

/** The world with its chapters left out: its campaigns with their intros, its stories and the descriptions only. */
export function withoutChapters(world) {
    return { ...world, campaigns: world.campaigns.map(c => ({ ...c, stories: c.stories.map(s => ({ ...s, chapters: [] })) })) };
}

// ─── Writing ───────────────────────────────────────────────────────────────

const two = (n) => String(n).padStart(2, '0');

/** What the file is called: the world's name and the day, with nothing a computer refuses in a file name. */
export function fileNameFor(world, now = Date.now()) {
    const name = displayName(world, 'World').replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').replace(/^[. ]+|[. ]+$/g, '').slice(0, 60).trim() || 'World';
    const d = new Date(now);
    return `${name} ${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}.${FILE_EXT}`;
}

/** One record as a line of the file. */
export const lineOf = (record) => `${JSON.stringify(record)}\n`;

/** The file's first line. */
export function headOf(world, options, now = Date.now()) {
    return {
        dwe: FILE_MARK,
        v: FILE_VERSION,
        exportedAt: now,
        world: { id: world.id, name: world.name },
        with: { chapters: !!options.chapters, pictures: !!options.pictures, characters: WHO.includes(options.who) ? options.who : 'world' },
    };
}

// ─── Reading ───────────────────────────────────────────────────────────────

/** A file's text, a piece at a time: from a picked file (or any Blob), a string, or pieces of text already. */
async function* piecesOf(source, onBytes) {
    if (typeof source === 'string') { yield source; return; }
    if (source && typeof source.stream === 'function') {
        const reader = source.stream().getReader();
        const decoder = new TextDecoder();
        let read = 0;
        for (;;) {
            const { value, done } = await reader.read();
            if (done) break;
            read += value.byteLength;
            if (onBytes) onBytes(read);
            yield decoder.decode(value, { stream: true });
        }
        const tail = decoder.decode();
        if (tail) yield tail;
        return;
    }
    if (source && typeof source.text === 'function') { yield await source.text(); return; }
    for await (const piece of source) yield String(piece);
}

/** A file's lines, one at a time, blank ones left out. A long line is put together once, not searched again with every piece. */
export async function* textLines(source, onBytes = null) {
    let held = [];
    for await (const piece of piecesOf(source, onBytes)) {
        let from = 0;
        for (let at = piece.indexOf('\n', from); at >= 0; at = piece.indexOf('\n', from)) {
            held.push(piece.slice(from, at));
            const line = held.join('');
            held = [];
            from = at + 1;
            if (line.trim()) yield line;
        }
        if (from < piece.length) held.push(piece.slice(from));
    }
    const last = held.join('');
    if (last.trim()) yield last;
}

const PICTURE_NAME = /^dwe-[a-z]{1,20}-(char_[a-z0-9]{4,32})-[A-Za-z0-9_-]{1,80}\.(?:png|jpe?g|webp|gif)$/i;
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;
const CHAPTER_ID = /^ch_[a-z0-9]{4,32}$/;
const isMessage = (m) => isObj(m) && typeof m.mes === 'string';

/**
 * A lorebook line that can be trusted: { name, data, was }. `data` is
 * SillyTavern's record. `was` is the id the book had in a file of
 * version 1 ('' otherwise), where the line held the book as Dooms World
 * Engine kept it then; its name there may not be one a file can have,
 * so `name` is that name made safe.
 */
export function bookOfLine(record) {
    if (!isObj(record)) return null;
    if (isObj(record.book)) {
        const old = normalizeOldBook(record.book);
        if (!old) return null;
        return { name: fileSafeName(old.name) || fileSafeName(old.from) || 'Lorebook', data: recordOfOld(old), was: old.id };
    }
    if (!fitsAFile(record.name) || !isSillyTavernBook(record.data)) return null;    // a name SillyTavern could not have given a book is not a book of its
    return { name: record.name, data: record.data, was: '' };
}

/** A list of lorebook links from a file of version 1, as names: `to` leads from an old id to its book's name; an old id with no book in the file is left out. */
const namedList = (list, to) => {
    const out = [];
    for (const v of Array.isArray(list) ? list : []) {
        const name = to.has(v) ? to.get(v) : isOldBookId(v) ? '' : v;
        if (name && !out.includes(name)) out.push(name);
    }
    return out;
};

/** A world and characters from a file of version 1 with every lorebook link turned from an id into its book's name. */
export function named(world, characters, to) {
    return {
        world: {
            ...world,
            lorebooks: namedList(world.lorebooks, to),
            campaigns: world.campaigns.map(c => ({
                ...c,
                lorebooks: namedList(c.lorebooks, to),
                stories: c.stories.map(s => ({ ...s, lorebooks: namedList(s.lorebooks, to) })),
            })),
        },
        characters: characters.map(c => (Array.isArray(c.lorebooks) ? { ...c, lorebooks: namedList(c.lorebooks, to) } : c)),
    };
}

/** A picture line that can be trusted: named as a picture of the character it says it is of, and holding base64 of a fair size. */
export function pictureOf(record) {
    if (!isObj(record) || typeof record.name !== 'string' || typeof record.data !== 'string') return null;
    const m = PICTURE_NAME.exec(record.name);
    if (!m || m[1] !== record.of) return null;
    if (!record.data || record.data.length > MAX_PICTURE || record.data.length % 4 !== 0 || !BASE64.test(record.data)) return null;
    return { name: record.name, of: record.of, data: record.data };
}

/** A chat line that can be trusted: { chapter, header, messages }, with only real messages kept. */
export function chatOf(record) {
    if (!isObj(record) || !CHAPTER_ID.test(record.chapter || '') || !Array.isArray(record.messages)) return null;
    return { chapter: record.chapter, header: isObj(record.header) ? record.header : null, messages: record.messages.filter(isMessage) };
}

function headFrom(record) {
    if (!isObj(record) || record.dwe !== FILE_MARK) return { ok: false, error: 'not-ours' };
    if (!Number.isInteger(record.v) || record.v < 1) return { ok: false, error: 'not-ours' };
    if (record.v > FILE_VERSION) return { ok: false, error: 'newer' };
    const w = isObj(record.world) ? record.world : {};
    const opt = isObj(record.with) ? record.with : {};
    return {
        ok: true,
        head: {
            v: record.v,
            exportedAt: Number.isFinite(record.exportedAt) && record.exportedAt > 0 ? record.exportedAt : 0,
            world: { id: typeof w.id === 'string' ? w.id : '', name: typeof w.name === 'string' ? w.name.slice(0, MAX_NAME) : '' },
            with: { chapters: opt.chapters !== false, pictures: opt.pictures !== false, characters: WHO.includes(opt.characters) ? opt.characters : 'world' },
        },
    };
}

/**
 * Reads a file through once and says what it holds, keeping the small
 * things (the world, the characters, the lorebooks, the stat list) and
 * only counting the big ones (chats and pictures), which are read again
 * when it is brought in.
 *
 * { ok: true, head, world, attributes, books: [{ name, data, old? }], characters, chats: Map(chapterId → { messages }),
 *   pictures: Map(name → { of, size }), unknown, damaged, complete }
 * or { ok: false, error }: 'empty', 'not-ours', 'newer' (made by a later version), 'no-world'.
 * `damaged` counts lines that could not be read; `complete` is false for
 * a file that was cut short. Either way what could be read is still there.
 */
export async function inspectFile(source, { onBytes = null } = {}) {
    const found = { head: null, world: null, attributes: [], books: [], characters: [], chats: new Map(), pictures: new Map(), unknown: 0, damaged: 0, complete: false };
    const seen = { books: [], characters: new Set() };
    const was = new Map();    // a file of version 1: a book's old id → its name
    let first = true;
    for await (const text of textLines(source, onBytes)) {
        let record = null;
        try { record = JSON.parse(text); } catch { record = undefined; }
        if (first) {
            first = false;
            const head = headFrom(record);
            if (!head.ok) return head;
            found.head = head.head;
            continue;
        }
        if (!isObj(record)) { found.damaged++; continue; }
        if (record.kind === 'world') {
            const world = found.world ? null : normalizeWorld(record.world);
            if (world) found.world = world; else found.damaged++;
        } else if (record.kind === 'stats') {
            found.attributes = normalizeAttributes(record.attributes);
        } else if (record.kind === 'lorebook') {
            const book = bookOfLine(record);
            if (!book || (book.was ? was.has(book.was) : seen.books.some(n => sameBookName(n, book.name)))) { found.damaged++; continue; }
            const name = book.was ? freeBookName(book.name, seen.books) : book.name;    // two old books could share a name; two files can't
            seen.books.push(name);
            if (book.was) was.set(book.was, name);
            found.books.push(book.was ? { name, data: book.data, old: true } : { name, data: book.data });
        } else if (record.kind === 'character') {
            const character = normalizeCharacter(record.character);
            if (character && !seen.characters.has(character.id)) { seen.characters.add(character.id); found.characters.push(character); } else found.damaged++;
        } else if (record.kind === 'chat') {
            const chat = chatOf(record);
            if (chat && !found.chats.has(chat.chapter)) found.chats.set(chat.chapter, { messages: chat.messages.length }); else found.damaged++;
        } else if (record.kind === 'picture') {
            const picture = pictureOf(record);
            if (picture && !found.pictures.has(picture.name)) found.pictures.set(picture.name, { of: picture.of, size: Math.floor(picture.data.length * 3 / 4) }); else found.damaged++;
        } else if (record.kind === 'end') {
            found.complete = true;
        } else {
            found.unknown++;
        }
    }
    if (first) return { ok: false, error: 'empty' };
    if (!found.world) return { ok: false, error: 'no-world' };
    if (found.head.v < 2) Object.assign(found, named(found.world, found.characters, was));
    return { ok: true, ...found };
}

// ─── What bringing a file in would do ──────────────────────────────────────

/** Whether two records hold the same thing, whenever each was last saved. Both must have come through the same normalizer. */
export function sameRecord(a, b) {
    const bare = (r) => JSON.stringify({ ...r, updatedAt: 0 });
    return bare(a) === bare(b);
}

/** A world under new ids throughout, for a second copy of one that is already here: { world, idMap } (old id → new id). */
export function reId(world, random = Math.random) {
    const idMap = new Map();
    for (const id of worldIds(world)) idMap.set(id, newId(id.slice(0, id.indexOf('_')), random));
    return { world: rekey(world, idMap), idMap };
}

const sameName = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();

/**
 * The stat list with what the incoming characters' sheets need from the
 * file's list. A stat or skill that is here already, by id or under the
 * same name, is used as it is; one that isn't is added while there is
 * room. { attributes, map, added }: `map` leads from an id in the file to
 * the id here that stands for it, `added` counts new stats and skills.
 */
export function mergeStats(mine, theirs, sheets) {
    const used = new Set();
    for (const s of sheets) {
        for (const id of Object.keys(s.scores)) used.add(id);
        for (const id of s.saves) used.add(id);
        for (const id of s.skills) used.add(id);
    }
    let attributes = mine;
    const map = new Map();
    let added = 0;
    for (const a of theirs) {
        if (!used.has(a.id) && !a.skills.some(s => used.has(s.id))) continue;
        const here = attributes.find(x => x.id === a.id) || attributes.find(x => sameName(x.name, a.name));
        if (!here) {
            if (attributes.length >= MAX_ATTRIBUTES) continue;
            attributes = [...attributes, a];
            added++;
            continue;
        }
        if (here.id !== a.id) map.set(a.id, here.id);
        let skills = here.skills;
        for (const s of a.skills) {
            if (!used.has(s.id)) continue;
            const known = skills.find(x => x.id === s.id) || skills.find(x => sameName(x.name, s.name));
            if (known) { if (known.id !== s.id) map.set(s.id, known.id); continue; }
            if (skills.length >= MAX_SKILLS) continue;
            skills = [...skills, s];
            added++;
        }
        if (skills !== here.skills) attributes = attributes.map(x => (x.id === here.id ? { ...x, skills } : x));
    }
    return { attributes: normalizeAttributes(attributes), map, added };
}

/**
 * A character from a file put together with the one of the same id that
 * is here (`mine`, or null when it is new).
 *
 *   new here           the file's, as it is
 *   take 'mine'        mine, as it is; a version the file has for a campaign mine has none for is added
 *   take 'theirs'      the file's; its versions take the place of mine for the same campaigns, and my
 *                      versions for other campaigns (other worlds') stay
 *
 * `idMap` is for a world that came in under new ids: the file's versions
 * are for the new campaigns then, so they are always added and never
 * replace one of mine. Answers `mine` itself when nothing changes.
 */
export function mergeCharacter(mine, theirs, take = 'mine', idMap = null) {
    const coming = versionsOf(theirs).map(v => rekey(v, idMap));
    const versioned = Array.isArray(theirs.versions) || (!!mine && Array.isArray(mine.versions));
    const withVersions = (base, list) => (versioned ? { ...base, versions: list } : base);
    if (!mine) return withVersions(theirs, coming);
    const kept = versionsOf(mine);
    if (take === 'theirs') {
        const replaced = new Set(coming.map(v => v.campaign));
        return withVersions(theirs, [...kept.filter(v => !replaced.has(v.campaign)), ...coming]);
    }
    const have = new Set(kept.map(v => v.campaign));
    const extra = coming.filter(v => !have.has(v.campaign));
    return extra.length ? withVersions(mine, [...kept, ...extra]) : mine;
}

/**
 * A character with every picture that can't be had taken out: `ok(name)`
 * says whether a file is in the import or on the disk already. Where the
 * character here (`mine`) has a picture in the same place, that one
 * stays; otherwise the place is left empty, so nothing ever names a file
 * that isn't there. Its versions are gone through the same way.
 */
export function withoutMissingPictures(record, mine, ok) {
    const out = { ...record };
    if (typeof out.portrait === 'string' && out.portrait && !ok(out.portrait)) out.portrait = mine && typeof mine.portrait === 'string' ? mine.portrait : '';
    if (isObj(out.expressions)) {
        const next = {};
        for (const [label, file] of Object.entries(out.expressions)) {
            if (ok(file)) next[label] = file;
            else if (mine && isObj(mine.expressions) && mine.expressions[label]) next[label] = mine.expressions[label];
        }
        out.expressions = next;
    }
    if (Array.isArray(out.versions)) out.versions = out.versions.map(v => (isObj(v) ? withoutMissingPictures(v, versionsOf(mine).find(m => m.campaign === v.campaign) || null, ok) : v));
    return out;
}

const withoutVersions = (c) => { const { versions, ...rest } = c; return rest; };

/** Whether the character here and the file's are the same where both speak: the character itself, and each version both have. */
function sameCharacter(mine, theirs, compareVersions) {
    if (!sameRecord(withoutVersions(mine), withoutVersions(theirs))) return false;
    if (!compareVersions) return true;
    const kept = versionsOf(mine);
    return versionsOf(theirs).every((v) => { const m = kept.find(x => x.campaign === v.campaign); return !m || sameRecord(m, v); });
}

const only = (ids, have) => ids.filter(id => have.has(id));

/** The world with every link to a lorebook or a character that is neither in the file nor here taken off, and no chapter naming a chat yet. `books(names)` answers the links to keep, as the books are called here. */
function settle(world, books, people, now) {
    return normalizeWorld({
        ...world,
        updatedAt: now,
        lorebooks: books(world.lorebooks),
        campaigns: world.campaigns.map(c => ({
            ...c,
            lorebooks: books(c.lorebooks),
            stories: c.stories.map(s => ({
                ...s,
                lorebooks: books(s.lorebooks),
                chapters: s.chapters.map(ch => ({ ...ch, chat: '', players: only(ch.players, people) })),
            })),
        })),
    });
}

/**
 * What bringing a file in would do, without doing any of it.
 *
 * @param {object} found    what `inspectFile` read
 * @param {object} here     what is here now:
 *   worldHere   the world of the same id, as the Worlds list has it ({ id, name, … }), or null
 *   library     the character library
 *   bookNames   the names of the lorebooks SillyTavern has
 *   sameBooks   Map(name here → SillyTavern's record) for each of the file's books that is here too (null for one that can't be read)
 *   onDisk      Set of the picture files, of those the file's characters name, that are here already
 * @param {object} choices  what the screen was told:
 *   world       'copy' (a second world beside mine; the default) or 'replace' (the file's in place of mine)
 *   characters  'mine' (keep mine; the default) or 'theirs', for the characters that are here and differ
 *   lorebooks   the same, for lorebooks
 *
 * @returns {{
 *   mode: 'add'|'copy'|'replace', world: object, idMap: Map,
 *   library: object|null,                      the library to save, or null when it stays as it is
 *   characters: { added: object[], changed: object[], same: number, differ: object[], take: string, gained: number },
 *   books: { write: [{ name, data, replace }], added: number, same: number, differ: [{ id, name }], take: string },
 *   stats: { added: number },
 *   pictures: { write: Set<string>, remove: string[], missing: number },
 *   chats: Map<string, string>,                the file's chapter id → the chapter it becomes here
 * }}
 */
export function planImport(found, here, choices = {}, { now = Date.now(), random = Math.random } = {}) {
    const take = { characters: choices.characters === 'theirs' ? 'theirs' : 'mine', lorebooks: choices.lorebooks === 'theirs' ? 'theirs' : 'mine' };
    const mode = !here.worldHere ? 'add' : choices.world === 'replace' ? 'replace' : 'copy';

    // The lorebooks, which are SillyTavern's: one it has no book of that name for is made; one that is here is left
    // alone unless it differs and the file's was asked for. Capitals aside, since SillyTavern keeps a book as a file.
    const bookNames = Array.isArray(here.bookNames) ? here.bookNames : [];
    const calledHere = (name) => bookNames.find(n => sameBookName(n, name)) || '';
    const books = { write: [], added: 0, same: 0, differ: [], take: take.lorebooks };
    const known = bookNames.slice();    // what a link may name once the file is in, as each book is called here
    for (const book of found.books) {
        const there = calledHere(book.name);
        if (!there) { books.write.push({ name: book.name, data: book.data, replace: false }); books.added++; known.push(book.name); continue; }
        const mine = here.sameBooks ? here.sameBooks.get(there) : null;
        if (mine && (sameBookData(mine, book.data) || (book.old && sameShown(mine, book.data)))) { books.same++; continue; }    // an old file never held SillyTavern's whole record
        books.differ.push({ id: there, name: there });
        if (take.lorebooks === 'theirs') books.write.push({ name: there, data: book.data, replace: true });
    }
    const linksHere = (names) => {
        const out = [];
        for (const n of Array.isArray(names) ? names : []) {
            const name = known.find(k => sameBookName(k, n));
            if (name && !out.includes(name)) out.push(name);
        }
        return out;
    };

    // The world: as it is, or under new ids beside the one that is here.
    let world = found.world;
    let idMap = new Map();
    if (mode === 'copy') {
        ({ world, idMap } = reId(found.world, random));
        const mark = COPY_MARK;
        world = { ...world, name: `${displayName(world, 'World').slice(0, MAX_NAME - mark.length)}${mark}` };
    }
    const mineById = new Map(here.library.characters.map(c => [c.id, c]));
    const people = new Set([...mineById.keys(), ...found.characters.map(c => c.id)]);
    world = settle(world, linksHere, people, now);

    // The characters. One that is new comes from the file; one that is here stays mine unless it differs and the
    // file's was asked for. Either way a version the file has for a campaign mine has none for is added.
    const rows = found.characters.map((raw) => {
        const c = forWorld(raw, found.world);
        const mine = mineById.get(c.id) || null;
        const differs = !!mine && !sameCharacter(mine, c, mode !== 'copy');
        return { c, mine, differs, taken: !mine || (differs && take.characters === 'theirs') };
    });
    const stats = mergeStats(here.library.attributes, found.attributes, rows.filter(r => r.taken).map(r => normalizeSheet(r.c.stats)));
    const characters = { added: [], changed: [], same: 0, differ: [], take: take.characters, gained: 0 };
    const pictures = { write: new Set(), remove: [], missing: 0 };
    const next = new Map();
    for (const { c, mine, differs, taken } of rows) {
        if (mine && !differs) characters.same++;
        if (differs) characters.differ.push({ id: c.id, name: c.name });
        const inFile = (name) => { const p = found.pictures.get(name); return !!p && p.of === c.id; };
        const base = taken ? { ...c, stats: pruneSheet(normalizeSheet(rekey(c.stats, stats.map)), stats.attributes), lorebooks: linksHere(c.lorebooks), versions: versionsOf(c).map(v => (Array.isArray(v.lorebooks) ? { ...v, lorebooks: linksHere(v.lorebooks) } : v)) } : c;
        let merged = mergeCharacter(mine, base, mine && taken ? 'theirs' : 'mine', idMap);
        if (merged === mine) continue;
        const kept = new Set(mine ? picturesOf(mine) : []);
        const ok = (name) => inFile(name) || here.onDisk.has(name) || kept.has(name);
        pictures.missing += picturesOf(merged).filter(name => !ok(name)).length;
        merged = normalizeCharacter(withoutMissingPictures(merged, mine, ok));
        if (!merged || (mine && JSON.stringify(merged) === JSON.stringify(mine))) continue;
        next.set(c.id, merged);
        if (!mine) characters.added.push(merged);
        else { characters.changed.push(merged); if (!taken) characters.gained++; }
        const after = new Set(picturesOf(merged));
        for (const name of after) if (inFile(name) && !here.onDisk.has(name)) pictures.write.add(name);
        if (mine) for (const name of picturesOf(mine)) if (!after.has(name)) pictures.remove.push(name);
    }
    const grew = stats.added > 0;
    const library = next.size || grew ? {
        ...here.library,
        attributes: stats.attributes,
        characters: [...here.library.characters.map(c => next.get(c.id) || c), ...characters.added],
    } : null;

    // The chats: each of the file's, for the chapter it belongs to here.
    const chats = new Map();
    for (const { chapter } of chaptersOf(found.world)) if (found.chats.has(chapter.id)) chats.set(chapter.id, idMap.get(chapter.id) || chapter.id);

    return { mode, world, idMap, library, characters, books, stats: { added: stats.added }, pictures, chats };
}

/** A name for a chat file that nothing has yet: the one wanted, or that with (2), (3)… `taken` holds the names in use, in small letters. */
export function freeName(wanted, taken) {
    if (!taken.has(wanted.toLowerCase())) return wanted;
    for (let n = 2; n < 10000; n++) {
        const name = `${wanted} (${n})`;
        if (!taken.has(name.toLowerCase())) return name;
    }
    return `${wanted} (${Date.now()})`;
}

/** The parts of a chat's header that come along when it is brought in: the author's note. Everything else the header held stays in the file. */
export const KEPT_METADATA = Object.freeze(['note_prompt', 'note_interval', 'note_position', 'note_depth', 'note_role']);

export function keptMetadata(header) {
    const meta = header && isObj(header.chat_metadata) ? header.chat_metadata : {};
    const out = {};
    for (const key of KEPT_METADATA) if (['string', 'number'].includes(typeof meta[key])) out[key] = meta[key];
    return out;
}
