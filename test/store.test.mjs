import test from 'node:test';
import assert from 'node:assert/strict';
import { makeStore, makeMemoryDisk, fileNameOf, normalizeIndex, toBase64 } from '../src/store.js';
import { makeWorld, addCampaign } from '../src/model.js';

const settingsHome = () => { let v = {}; return { get: () => v, set: (x) => { v = x; }, peek: () => v }; };

test('a world is one file, and the settings keep only a short entry', async () => {
    const disk = makeMemoryDisk();
    const home = settingsHome();
    const store = makeStore(disk, home);
    const w = addCampaign(makeWorld('The Eld', 1), 'Bloodwine', 2).world;
    await store.save(w);
    assert.ok(disk.files.has(fileNameOf(w.id)));
    assert.deepEqual(home.peek().worlds, [{ id: w.id, name: 'The Eld', updatedAt: 2, campaigns: 1, stories: 0, chapters: 0 }]);
    assert.ok(!JSON.stringify(home.peek()).includes('Bloodwine'), 'campaign names stay in the world file, not the settings');
});

test('load reads the file back; a missing or broken file is null', async () => {
    const disk = makeMemoryDisk();
    const w = makeWorld('A', 1);
    await makeStore(disk, settingsHome()).save(w);
    assert.equal((await makeStore(disk, settingsHome()).load(w.id)).name, 'A');
    assert.equal(await makeStore(disk, settingsHome()).load('w_missing00'), null);
    disk.files.set(fileNameOf('w_broken000'), '{not json');
    assert.equal(await makeStore(disk, settingsHome()).load('w_broken000'), null);
    disk.files.set(fileNameOf('w_wrongid00'), JSON.stringify(makeWorld('B', 1)));
    assert.equal(await makeStore(disk, settingsHome()).load('w_wrongid00'), null, 'a file whose id is another world\'s is not trusted');
});

test('remove takes the world out of the list and deletes its file', async () => {
    const disk = makeMemoryDisk();
    const home = settingsHome();
    const store = makeStore(disk, home);
    const a = makeWorld('A', 1); const b = makeWorld('B', 2);
    await store.save(a); await store.save(b);
    await store.remove(a.id);
    assert.deepEqual(store.list().map(w => w.name), ['B']);
    assert.ok(!disk.files.has(fileNameOf(a.id)));
});

test('a failed file write leaves the list as it was', async () => {
    const disk = makeMemoryDisk();
    disk.write = async () => { throw new Error('offline'); };
    const home = settingsHome();
    await assert.rejects(makeStore(disk, home).save(makeWorld('A', 1)));
    assert.deepEqual(home.peek(), {});
});

test('list is newest first, and the index is made safe', () => {
    const idx = normalizeIndex({ worlds: [{ id: 'w_aaaa1111', name: 'Old', updatedAt: 1 }, { id: 'w_aaaa1111', name: 'dupe' }, { id: 'bad' }, { id: 'w_bbbb2222', name: 'New', updatedAt: 9 }] });
    assert.deepEqual(idx.worlds.map(w => w.name), ['Old', 'New']);
    const home = settingsHome(); home.set(idx);
    assert.deepEqual(makeStore(makeMemoryDisk(), home).list().map(w => w.name), ['New', 'Old']);
});

test('toBase64 keeps non-English text intact', () => {
    const s = 'Café — 夜の街 ✨';
    assert.equal(Buffer.from(toBase64(s), 'base64').toString('utf8'), s);
});
