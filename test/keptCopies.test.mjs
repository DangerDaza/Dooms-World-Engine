import test from 'node:test';
import assert from 'node:assert/strict';
import { makeKeptCopies, normalizeKept, copyNameOf, groupKept, KEEP, KEEP_EVERY, KEPT_LIST } from '../src/keptCopies.js';
import { makeMemoryDisk } from '../src/store.js';

test('an ordinary save keeps a copy at most every so often; a merge, a put back or a delete always does', async () => {
    const disk = makeMemoryDisk();
    let t = 1000;
    const kept = makeKeptCopies(disk, { now: () => t });
    assert.ok(await kept.keep('dwe-characters.json', 'one'));
    t += 1000;
    assert.equal(await kept.keep('dwe-characters.json', 'two'), null, 'too soon after the last');
    assert.ok(await kept.keep('dwe-characters.json', 'three', 'changed'));
    t += KEEP_EVERY;
    assert.ok(await kept.keep('dwe-characters.json', 'four'));
    assert.ok(await kept.keep('dwe-world-w_aaaa1111.json', 'a world', 'before', 'The Eld'), 'each file has its own clock');
    const list = await kept.list();
    assert.equal(list.copies.length, 4);
    assert.equal(await kept.read(list.copies[0].id), 'one');
});

test('only the last few copies of a file are kept, and the older files are removed', async () => {
    const disk = makeMemoryDisk();
    let t = 0;
    const kept = makeKeptCopies(disk, { now: () => (t += KEEP_EVERY) });
    for (let i = 0; i < KEEP + 2; i++) await kept.keep('dwe-characters.json', `v${i}`);
    const list = await kept.list();
    assert.equal(list.copies.length, KEEP);
    const texts = await Promise.all(list.copies.map(c => kept.read(c.id)));
    assert.deepEqual(texts.sort(), ['v2', 'v3', 'v4', 'v5', 'v6']);
    assert.equal([...disk.files.keys()].filter(n => n.startsWith('dwe-kept-')).length, KEEP, 'the copies past the last few are gone from disk');
});

test('a copy that cannot be made never stops the save it comes before', async () => {
    const disk = makeMemoryDisk();
    disk.write = async () => { throw new Error('offline'); };
    const kept = makeKeptCopies(disk, { log: { warn() {} } });
    assert.equal(await kept.keep('dwe-characters.json', 'x'), null);
    assert.equal(await kept.keep('not ours.json', 'x'), null, 'only our own files');
});

test('the list is made safe and grouped by file, newest first', () => {
    const list = normalizeKept({ copies: [
        { id: copyNameOf('dwe-characters.json', 5), of: 'dwe-characters.json', at: 5, why: 'before', name: 'Characters' },
        { id: copyNameOf('dwe-world-w_a.json', 9), of: 'dwe-world-w_a.json', at: 9, why: 'odd', name: 'A' },
        { id: '../etc', of: 'dwe-characters.json', at: 1 },
        { id: copyNameOf('dwe-characters.json', 7), of: 'dwe-characters.json', at: 7 },
    ] });
    assert.equal(list.copies.length, 3);
    assert.equal(list.copies[1].why, 'before');
    const groups = groupKept(list);
    assert.deepEqual(groups.map(g => [g.of, g.name, g.copies.map(c => c.at)]), [['dwe-world-w_a.json', 'A', [9]], ['dwe-characters.json', 'Characters', [7, 5]]]);
    assert.equal(copyNameOf('dwe-world-w_abc.json', 12.4), 'dwe-kept-world-w_abc-12.json');
    assert.equal(KEPT_LIST, 'dwe-kept.json');
});

import { keptBlock, ago } from '../src/keptScreens.js';
import { makeKeptActions } from '../src/keptActions.js';
import { makeStore, makeLibraryStore, fileNameOf } from '../src/store.js';
import { makeWorld } from '../src/model.js';
import { emptyLibrary, addCharacter } from '../src/library.js';

test('the block lists each file\'s copies, and Put this back asks first', () => {
    const now = 10 * 3600000;
    const list = normalizeKept({ copies: [
        { id: copyNameOf('dwe-characters.json', now - 5 * 60000), of: 'dwe-characters.json', at: now - 5 * 60000, why: 'changed', name: 'Characters' },
        { id: copyNameOf('dwe-world-w_aaaa1111.json', now - 2 * 3600000), of: 'dwe-world-w_aaaa1111.json', at: now - 2 * 3600000, why: 'removed', name: 'The Eld' },
    ] });
    const html = keptBlock({ list, failed: false, asking: '', busy: false, done: '', error: '' }, now);
    assert.match(html, /Kept copies/);
    assert.match(html, /2 copies kept/);
    assert.match(html, /Characters \(every character in the Workshop\)/);
    assert.match(html, /5 minutes ago, before changes from another device were merged in/);
    assert.match(html, /World: The Eld/);
    assert.match(html, /2 hours ago, before the world was deleted/);
    assert.equal((html.match(/data-action="kept-back"/g) || []).length, 2);
    const asking = keptBlock({ list, failed: false, asking: list.copies[0].id, busy: false, done: '', error: '' }, now);
    assert.match(asking, /Put this version back\?/);
    assert.match(asking, /data-action="kept-back-yes"/);
    assert.match(keptBlock({ list: normalizeKept({}), failed: false, asking: '' }, now), /No copies yet/);
    assert.match(keptBlock({ list: null, failed: true }, now), /could not be read/);
    assert.equal(ago(now - 10000, now), 'Just now');
});

test('putting a copy back goes through the store that owns the file, and the page takes it up', async () => {
    const disk = makeMemoryDisk();
    let t = 0;
    const now = () => (t += KEEP_EVERY);
    const kept = makeKeptCopies(disk, { now });
    const store = makeStore(disk, { get: () => ({}), set() {} }, { kept, now });
    const characters = makeLibraryStore(disk, { kept, now });
    const w = await store.save(makeWorld('The Eld', 1));
    await store.save({ ...w, name: 'Renamed' });
    const one = await characters.save(addCharacter(emptyLibrary(), { name: 'A' }, 1).library);
    await characters.save(addCharacter(one, { name: 'B' }, 2).library);
    const back = { world: null, library: null };
    const actions = makeKeptActions({ kept, store, characters, worldBack: (x) => { back.world = x; }, libraryBack: (x) => { back.library = x; } });
    await actions.entered();
    const copies = actions.view().list.copies;
    const worldCopy = copies.find(c => c.of === fileNameOf(w.id));
    const libCopy = copies.find(c => c.of === 'dwe-characters.json');
    let draws = 0;
    assert.ok(actions.click('kept-back', worldCopy.id, () => draws++));
    assert.equal(actions.view().asking, worldCopy.id);
    actions.click('kept-back-yes', worldCopy.id, () => draws++);
    await new Promise(r => setTimeout(r, 20));
    assert.equal(back.world.name, 'The Eld');
    assert.match(actions.view().done, /The Eld was put back/);
    actions.click('kept-back-yes', libCopy.id, () => draws++);
    await new Promise(r => setTimeout(r, 20));
    assert.deepEqual(back.library.characters.map(c => c.name), ['A']);
    assert.ok(draws >= 4);
});
