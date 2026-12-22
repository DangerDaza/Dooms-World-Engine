import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeThree, makeLineage, same } from '../src/saveMerge.js';
import { makeStore, makeLibraryStore, makeMemoryDisk, fileNameOf, WORLDS_FILE } from '../src/store.js';
import { makeKeptCopies, KEPT_LIST } from '../src/keptCopies.js';
import { makeWorld, addCampaign, rename } from '../src/model.js';
import { emptyLibrary, addCharacter, updateCharacter, LIBRARY_FILE } from '../src/library.js';
import { makeItemStore, itemsFileOf } from '../src/itemStore.js';

const settingsHome = (v = {}) => ({ get: () => v, set: (x) => { v = x; }, peek: () => v });

test('what only one side changed is taken from that side; where both changed, this page wins', () => {
    const base = { a: 1, b: 1, c: 1 };
    assert.deepEqual(mergeThree(base, { a: 2, b: 1, c: 1 }, { a: 1, b: 3, c: 1 }), { a: 2, b: 3, c: 1 });
    assert.deepEqual(mergeThree(base, { a: 2, b: 1, c: 1 }, { a: 5, b: 1, c: 1 }), { a: 2, b: 1, c: 1 });
    assert.deepEqual(mergeThree(base, { a: 1, b: 1 }, { a: 1, b: 1, c: 1, d: 4 }), { a: 1, b: 1, d: 4 }, 'a field removed here and one added there');
});

test('records are merged one by one: one added there and another changed here both stay', () => {
    const base = { list: [{ id: 'x', n: 1 }, { id: 'y', n: 1 }] };
    const mine = { list: [{ id: 'x', n: 2 }, { id: 'y', n: 1 }] };
    const theirs = { list: [{ id: 'x', n: 1 }, { id: 'y', n: 1 }, { id: 'z', n: 1 }] };
    assert.deepEqual(mergeThree(base, mine, theirs).list, [{ id: 'x', n: 2 }, { id: 'y', n: 1 }, { id: 'z', n: 1 }]);
});

test('a record removed on one side goes, unless the other side changed it', () => {
    const base = [{ id: 'x', n: 1 }, { id: 'y', n: 1 }];
    assert.deepEqual(mergeThree(base, [{ id: 'y', n: 1 }], [{ id: 'x', n: 1 }, { id: 'y', n: 2 }]), [{ id: 'y', n: 2 }], 'removed here, untouched there');
    assert.deepEqual(mergeThree(base, [{ id: 'y', n: 3 }], [{ id: 'x', n: 9 }, { id: 'y', n: 1 }]), [{ id: 'y', n: 3 }, { id: 'x', n: 9 }], 'removed here, changed there: kept');
});

test('a character\'s versions are known by their campaign, and lists of names take both sides\' additions', () => {
    const base = { versions: [{ campaign: 'c_1', a: 1 }], lorebooks: ['A', 'B'] };
    const mine = { versions: [{ campaign: 'c_1', a: 2 }], lorebooks: ['A', 'B', 'C'] };
    const theirs = { versions: [{ campaign: 'c_1', a: 1 }, { campaign: 'c_2', a: 1 }], lorebooks: ['B', 'D'] };
    assert.deepEqual(mergeThree(base, mine, theirs), { versions: [{ campaign: 'c_1', a: 2 }, { campaign: 'c_2', a: 1 }], lorebooks: ['B', 'D', 'C'] });
});

test('same compares data, not objects', () => {
    assert.ok(same({ a: [1, { b: 2 }] }, { a: [1, { b: 2 }] }));
    assert.ok(!same({ a: 1 }, { a: 1, b: 2 }));
    assert.ok(same({ a: 1, b: undefined }, { a: 1 }));
});

test('the lineage finds the version a copy was made from', () => {
    const lineage = makeLineage();
    const v1 = { list: [{ id: 'a' }, { id: 'b' }] };
    const v2 = { list: [{ id: 'a' }, { id: 'b' }, { id: 'c' }] };
    lineage.mark(v1); lineage.mark(v2);
    assert.equal(lineage.originOf({ ...v1, list: [...v1.list, { id: 'x' }] }), v1);
    assert.equal(lineage.originOf({ ...v2, list: v2.list.slice(1) }), v2);
    assert.equal(lineage.originOf({ list: [{ id: 'a' }] }), null, 'a copy built afresh comes from nothing remembered');
});

/** Two pages on one SillyTavern: a PC and a phone, each with its own store over the same files. */
function twoDevices() {
    const disk = makeMemoryDisk();
    let t = 1000;
    const now = () => (t += 10000);    // past FRESH_MS on every look, as when a person moves between devices
    const pc = { home: settingsHome() }, phone = { home: settingsHome() };
    for (const d of [pc, phone]) {
        d.kept = makeKeptCopies(disk, { now });
        d.store = makeStore(disk, d.home, { kept: d.kept, shared: true, now });
        d.chars = makeLibraryStore(disk, { kept: d.kept, now });
    }
    return { disk, pc, phone };
}

test('a character added on the phone survives a change the PC makes from its old copy', async () => {
    const { disk, pc, phone } = twoDevices();
    const first = addCharacter(emptyLibrary(), { name: 'Ottla' }, 1);
    await pc.chars.save(first.library);
    const pcCopy = await pc.chars.load();
    const phoneCopy = await phone.chars.load();
    await phone.chars.save(addCharacter(phoneCopy, { name: 'Hope' }, 2).library);    // made on the phone
    const saved = await pc.chars.save(updateCharacter(pcCopy, first.character.id, { description: 'Tall' }, 3));    // the PC's copy is from before Hope
    assert.deepEqual(saved.characters.map(c => c.name), ['Ottla', 'Hope']);
    assert.equal(saved.characters[0].description, 'Tall');
    assert.deepEqual(JSON.parse(disk.files.get(LIBRARY_FILE)).characters.map(c => c.name), ['Ottla', 'Hope'], 'and the file says so');
    const kept = await pc.kept.list();
    assert.ok(kept.copies.some(c => c.of === LIBRARY_FILE && c.why === 'changed'), 'a copy was kept before the two were merged');
});

test('a world changed on both devices keeps both changes, and update starts from the file', async () => {
    const { pc, phone } = twoDevices();
    const w = addCampaign(makeWorld('The Eld', 1), 'Bloodwine', 2).world;
    await pc.store.save(w);
    const pcCopy = await pc.store.load(w.id);
    const phoneCopy = await phone.store.load(w.id);
    await phone.store.save(addCampaign(phoneCopy, 'Miros', 3).world);
    const saved = await pc.store.save(rename(pcCopy, [], 'The Eld Reborn', 4));
    assert.equal(saved.name, 'The Eld Reborn');
    assert.deepEqual(saved.campaigns.map(c => c.name), ['Bloodwine', 'Miros']);
    const after = await phone.store.update(w.id, (world) => rename(world, [], 'Eld', 5));
    assert.deepEqual(after.campaigns.map(c => c.name), ['Bloodwine', 'Miros'], 'the phone\'s update is made to the world as the PC left it');
    assert.equal(after.name, 'Eld');
});

test('an older copy saved from the same page does not undo what that page already saved', async () => {
    const disk = makeMemoryDisk();
    const chars = makeLibraryStore(disk);
    const a = addCharacter(emptyLibrary(), { name: 'A' }, 1);
    const one = await chars.save(a.library);
    const b = addCharacter(one, { name: 'B' }, 2);
    await chars.save(b.library);
    const late = await chars.save(updateCharacter(one, a.character.id, { description: 'x' }, 3));    // made from the copy before B
    assert.deepEqual(late.characters.map(c => c.name), ['A', 'B']);
});

test('a world made on the phone shows in the PC\'s list, and one deleted there goes', async () => {
    const { disk, pc, phone } = twoDevices();
    const a = await pc.store.save(makeWorld('A', 1));
    await phone.store.refresh();
    assert.deepEqual(phone.store.list().map(w => w.name), ['A']);
    const b = await phone.store.save(makeWorld('B', 2));
    assert.equal(await pc.store.refresh(), true);
    assert.deepEqual(pc.store.list().map(w => w.name).sort(), ['A', 'B']);
    await phone.store.remove(a.id);
    await pc.store.refresh();
    assert.deepEqual(pc.store.list().map(w => w.name), ['B']);
    assert.ok(disk.files.has(WORLDS_FILE));
    assert.ok(b);
});

test('the shared list starts from the settings, and keeps a world only this page knows while its file is there', async () => {
    const disk = makeMemoryDisk();
    const home = settingsHome();
    const store = makeStore(disk, home);    // an older page, before the shared list
    const a = await store.save(makeWorld('A', 1));
    home.set({ v: 1, worlds: [...home.peek().worlds, { id: 'w_gone000000', name: 'Gone', updatedAt: 5 }] });
    const shared = makeStore(disk, home, { shared: true });
    await shared.refresh();
    assert.deepEqual(JSON.parse(disk.files.get(WORLDS_FILE)).worlds.map(w => w.id).sort(), [a.id, 'w_gone000000'].sort(), 'the first look starts the shared list from the settings, as they are');
    disk.files.set(WORLDS_FILE, JSON.stringify({ v: 1, worlds: [] }));    // another device's list, which names neither
    await shared.refresh();
    assert.deepEqual(shared.list().map(w => w.id), [a.id], 'a world whose file is gone is not brought back; one whose file is there stays');
    assert.deepEqual(JSON.parse(disk.files.get(WORLDS_FILE)).worlds.map(w => w.id), [a.id]);
});

test('a deleted world is kept as a copy, and putting a copy back writes it as it was', async () => {
    const { disk, pc } = twoDevices();
    const w = await pc.store.save(makeWorld('The Eld', 1));
    await pc.store.remove(w.id);
    assert.ok(!disk.files.has(fileNameOf(w.id)));
    const copy = (await pc.kept.list()).copies.find(c => c.of === fileNameOf(w.id) && c.why === 'removed');
    assert.ok(copy);
    assert.equal(copy.name, 'The Eld');
    const back = await pc.store.restore(w.id, await pc.kept.read(copy.id));
    assert.equal(back.name, 'The Eld');
    assert.deepEqual(pc.store.list().map(x => x.name), ['The Eld']);
    await assert.rejects(pc.store.restore(w.id, JSON.stringify(makeWorld('Other', 1))), /could not be read/, 'a copy of another world is refused');
});

test('the character file\'s copy is put back, and what was there is kept first', async () => {
    const { disk, pc } = twoDevices();
    const one = await pc.chars.save(addCharacter(emptyLibrary(), { name: 'A' }, 1).library);
    await pc.chars.save(addCharacter(one, { name: 'B' }, 2).library);
    const copies = (await pc.kept.list()).copies.filter(c => c.of === LIBRARY_FILE);
    assert.equal(copies.length, 1, 'the first save had no file to keep; the second kept the first');
    const back = await pc.chars.restore(await pc.kept.read(copies[0].id));
    assert.deepEqual(back.characters.map(c => c.name), ['A']);
    assert.ok((await pc.kept.list()).copies.some(c => c.why === 'restore'));
    assert.ok(disk.files.has(KEPT_LIST));
});

test('items: an update starts from the file, so another device\'s change stays', async () => {
    const disk = makeMemoryDisk();
    const pc = makeItemStore(disk), phone = makeItemStore(disk);
    await pc.load('c_aaaaaaaaaa');
    await phone.update('c_aaaaaaaaaa', (s) => ({ ...s, updatedAt: 5 }));
    const after = await pc.update('c_aaaaaaaaaa', (s) => ({ ...s, settled: { ch_aaaaaaaaaa: 3 } }));
    assert.equal(after.updatedAt, 5, 'the phone\'s change is in what the PC wrote');
    assert.deepEqual(JSON.parse(disk.files.get(itemsFileOf('c_aaaaaaaaaa'))).settled, { ch_aaaaaaaaaa: 3 });
    assert.equal(pc.held('c_aaaaaaaaaa'), after);
});
