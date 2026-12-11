import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../src/library.js';
import { makeLibraryStore, makeMemoryDisk } from '../src/store.js';

let n = 0;
const rnd = () => ((n++ * 104729) % 36) / 36;

test('characters get ids, so two with one name stay apart', () => {
    let lib = L.emptyLibrary();
    const a = L.addCharacter(lib, { name: 'Mara' }, 1, rnd); lib = a.library;
    const b = L.addCharacter(lib, { name: 'Mara', kind: 'player' }, 2, rnd); lib = b.library;
    assert.notEqual(a.character.id, b.character.id);
    assert.match(a.character.id, /^char_[a-z0-9]{10}$/);
    lib = L.updateCharacter(lib, b.character.id, { pronouns: 'she/her' }, 3);
    assert.equal(L.findCharacter(lib, a.character.id).pronouns, '');
    assert.equal(L.findCharacter(lib, b.character.id).pronouns, 'she/her');
});

test('update keeps id and creation time, ignores bad values, and misses quietly', () => {
    const { library, character } = L.addCharacter(L.emptyLibrary(), { name: 'Roxy' }, 1, rnd);
    const up = L.updateCharacter(library, character.id, { id: 'char_hijacked0', createdAt: 99, color: 'red', kind: 'god', portrait: '../../etc/passwd' }, 5);
    const c = L.findCharacter(up, character.id);
    assert.equal(c.createdAt, 1);
    assert.equal(c.updatedAt, 5);
    assert.equal(c.color, '');
    assert.equal(c.kind, 'npc');
    assert.equal(c.portrait, '');
    assert.equal(L.updateCharacter(library, 'char_nothere00', { name: 'x' }), library);
});

test('players come first in the sorted list', () => {
    let lib = L.emptyLibrary();
    lib = L.addCharacter(lib, { name: 'Zed', kind: 'npc' }, 1, rnd).library;
    lib = L.addCharacter(lib, { name: 'Jack', kind: 'player' }, 1, rnd).library;
    lib = L.addCharacter(lib, { name: 'Ana', kind: 'npc' }, 1, rnd).library;
    assert.deepEqual(L.sortedCharacters(lib).map(c => c.name), ['Jack', 'Ana', 'Zed']);
});

test('portrait names carry the id and a version, and only picture types', () => {
    assert.equal(L.portraitFileName('char_abcd1234', 'image/webp', 1700), 'dwe-portrait-char_abcd1234-1700.webp');
    assert.equal(L.portraitFileName('char_abcd1234', 'text/html', 1), '');
    assert.equal(L.portraitFileName('../x', 'image/png', 1), '');
    const c = L.normalizeCharacter({ id: 'char_abcd1234', portrait: 'dwe-portrait-char_abcd1234-1700.webp' });
    assert.equal(c.portrait, 'dwe-portrait-char_abcd1234-1700.webp');
});

test('the library store: missing file is empty, broken file is an error, saves round-trip', async () => {
    const disk = makeMemoryDisk();
    const s1 = makeLibraryStore(disk);
    assert.deepEqual((await s1.load()).characters, []);
    const { library } = L.addCharacter(L.emptyLibrary(), { name: 'Eli Vega', kind: 'player' }, 1, rnd);
    await s1.save(library);
    assert.equal((await makeLibraryStore(disk).load()).characters[0].name, 'Eli Vega');
    disk.files.set(L.LIBRARY_FILE, '{broken');
    await assert.rejects(makeLibraryStore(disk).load());
});
