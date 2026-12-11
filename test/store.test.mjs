import test from 'node:test';
import assert from 'node:assert/strict';
import { makeStore, makeMemoryDisk, fileNameOf, normalizeIndex, toBase64 } from '../src/store.js';
import { makeWorld, addCampaign, setLook, seedOf } from '../src/model.js';

const settingsHome = () => { let v = {}; return { get: () => v, set: (x) => { v = x; }, peek: () => v }; };

test('a world is one file, and the settings keep only a short entry', async () => {
    const disk = makeMemoryDisk();
    const home = settingsHome();
    const store = makeStore(disk, home);
    const w = addCampaign(makeWorld('The Eld', 1), 'Bloodwine', 2).world;
    await store.save(w);
    assert.ok(disk.files.has(fileNameOf(w.id)));
    assert.deepEqual(home.peek().worlds, [{ id: w.id, name: 'The Eld', updatedAt: 2, campaigns: 1, stories: 0, chapters: 0, type: 'planet', colours: '', seed: seedOf(w.id) }]);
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

test('the index keeps how each world\'s sphere is drawn, and an entry from before there were kinds is a planet', async () => {
    const disk = makeMemoryDisk();
    const home = settingsHome();
    const store = makeStore(disk, home);
    const city = await store.save(makeWorld('Night City', 1, Math.random, { type: 'city', colours: 'neon', seed: 7 }));
    assert.deepEqual(store.list().map(w => [w.type, w.colours, w.seed]), [['city', 'neon', 7]]);
    await store.save(setLook(city, { type: 'realm' }, 2));
    assert.deepEqual(store.list().map(w => [w.type, w.colours, w.seed]), [['realm', 'neon', 7]]);
    assert.equal(JSON.parse(disk.files.get(fileNameOf(city.id))).type, 'realm', 'and the world\'s own file says so too');

    const old = normalizeIndex({ worlds: [{ id: 'w_aaaa1111', name: 'Old', updatedAt: 1, campaigns: 2 }, { id: 'w_bbbb2222', type: 'moon', colours: 'Not A Name', seed: -3 }] });
    assert.deepEqual(old.worlds.map(w => [w.type, w.colours, w.seed]), [['planet', '', seedOf('w_aaaa1111')], ['planet', '', seedOf('w_bbbb2222')]]);
    disk.files.set(fileNameOf('w_aaaa1111'), JSON.stringify({ id: 'w_aaaa1111', name: 'Old', campaigns: [] }));
    const loaded = await makeStore(disk, settingsHome()).load('w_aaaa1111');
    assert.deepEqual([loaded.type, loaded.colours, loaded.seed], ['planet', '', old.worlds[0].seed], 'the file and the index agree on an old world without being told');
});

test('toBase64 keeps non-English text intact', () => {
    const s = 'Café — 夜の街 ✨';
    assert.equal(Buffer.from(toBase64(s), 'base64').toString('utf8'), s);
});
