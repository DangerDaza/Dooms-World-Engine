/**
 * Where the setup file is inside SillyTavern's folder, and its command.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { folderOf, placeOf, commandOf, makeSetupHelp } from '../src/setupHelp.js';

const URL_OF = 'https://st.example/scripts/extensions/third-party/Dooms-World-Engine/index.js';

test('the extension\'s folder is read from the address its files are served at', () => {
    assert.equal(folderOf(URL_OF), 'Dooms-World-Engine');
    assert.equal(folderOf('http://127.0.0.1:8000/scripts/extensions/third-party/My%20Fork/index.js'), 'My Fork');
    assert.equal(folderOf('http://127.0.0.1:8000/ext/index.js'), '', 'not served as a SillyTavern extension');
    assert.equal(folderOf('http://x/scripts/extensions/third-party/%E0%A4%A/index.js'), '', 'a name that can\'t be read');
    assert.equal(folderOf(undefined), '');
});

test('its place is under one user\'s data, or with SillyTavern\'s own files when installed for everyone', () => {
    assert.equal(placeOf({ folder: 'Dooms-World-Engine', type: 'local', handle: 'default-user' }), 'data/default-user/extensions/Dooms-World-Engine');
    assert.equal(placeOf({ folder: 'Dooms-World-Engine', type: 'local', handle: 'dazia' }), 'data/dazia/extensions/Dooms-World-Engine');
    assert.equal(placeOf({ folder: 'Dooms-World-Engine', type: 'global', handle: 'dazia' }), 'public/scripts/extensions/third-party/Dooms-World-Engine');
    assert.equal(placeOf({ folder: 'Dooms-World-Engine', type: 'local', handle: '' }), '', 'whose data isn\'t known');
    assert.equal(placeOf({ folder: 'Dooms-World-Engine', type: '', handle: 'dazia' }), '');
    assert.equal(placeOf({ folder: 'Dooms-World-Engine', type: 'system', handle: 'dazia' }), '');
    assert.equal(placeOf({ folder: '', type: 'local', handle: 'dazia' }), '');
    assert.equal(commandOf('data/dazia/extensions/Dooms-World-Engine'), 'node data/dazia/extensions/Dooms-World-Engine/server-plugin/setup.mjs');
    assert.equal(commandOf(''), '');
});

test('no command is offered for a name that would need quoting in a terminal', () => {
    for (const folder of ['My Fork', 'a;rm -rf x', 'a&b', '$(x)', '..', 'a/b', 'a"b', "a'b", 'a`b`']) {
        const place = placeOf({ folder, type: 'global', handle: 'dazia' });
        if (folder === '..') { assert.equal(place, 'public/scripts/extensions/third-party/..'); continue; }
        assert.equal(place, '', folder);
    }
    assert.equal(placeOf({ folder: 'Dooms-World-Engine', type: 'local', handle: 'a b' }), '');
    assert.equal(placeOf({ folder: 'Dooms-World-Engine', type: 'local', handle: 'x;y' }), '');
});

/** A stand-in for SillyTavern's two answers. */
function server({ list = [{ type: 'system', name: 'tts' }, { type: 'local', name: 'third-party/Dooms-World-Engine' }], me = { handle: 'dazia', admin: true }, fail = false } = {}) {
    const asked = [];
    const fetchFn = async (path, init) => {
        asked.push([path, init.headers['X-CSRF-Token']]);
        if (fail) throw new TypeError('Failed to fetch');
        if (path === '/api/extensions/discover') return new Response(JSON.stringify(list));
        if (path === '/api/users/me') return new Response(JSON.stringify(me));
        return new Response('', { status: 404 });
    };
    return { asked, fetchFn };
}

test('SillyTavern is asked once where the extension is, and the command follows', async () => {
    const s = server();
    const help = makeSetupHelp({ fetchFn: s.fetchFn, headers: () => ({ 'X-CSRF-Token': 't' }), moduleUrl: URL_OF, copy: async () => {} });
    assert.deepEqual(help.view(), { place: '', command: '', canCopy: true, copied: false });
    await Promise.all([help.find(), help.find()]);
    await help.find();
    assert.deepEqual(s.asked.sort(), [['/api/extensions/discover', 't'], ['/api/users/me', 't']]);
    assert.deepEqual(help.view(), {
        place: 'data/dazia/extensions/Dooms-World-Engine',
        command: 'node data/dazia/extensions/Dooms-World-Engine/server-plugin/setup.mjs',
        canCopy: true, copied: false,
    });

    const everyone = server({ list: [{ type: 'global', name: 'third-party/Dooms-World-Engine' }] });
    const forAll = makeSetupHelp({ fetchFn: everyone.fetchFn, headers: () => ({}), moduleUrl: URL_OF });
    await forAll.find();
    assert.equal(forAll.view().place, 'public/scripts/extensions/third-party/Dooms-World-Engine');
    assert.equal(forAll.view().canCopy, false);
});

test('when it can\'t be found out, nothing is guessed, and it is asked again next time', async () => {
    const down = server({ fail: true });
    const help = makeSetupHelp({ fetchFn: down.fetchFn, headers: () => ({}), moduleUrl: URL_OF });
    await help.find();
    assert.equal(help.view().place, '');
    await help.find();
    assert.equal(down.asked.length, 4, 'asked again');

    const other = server({ list: [{ type: 'local', name: 'third-party/Something-Else' }] });
    const missing = makeSetupHelp({ fetchFn: other.fetchFn, headers: () => ({}), moduleUrl: URL_OF });
    await missing.find();
    assert.equal(missing.view().command, '');

    const elsewhere = server();
    const notSt = makeSetupHelp({ fetchFn: elsewhere.fetchFn, headers: () => ({}), moduleUrl: 'http://127.0.0.1/ext/index.js' });
    await notSt.find();
    assert.deepEqual(elsewhere.asked, [], 'not served as a SillyTavern extension: nothing to ask');
});

test('Copy puts the command on the clipboard, and says whether it did', async () => {
    const s = server();
    const clipboard = [];
    let allowed = true;
    const help = makeSetupHelp({ fetchFn: s.fetchFn, headers: () => ({}), moduleUrl: URL_OF, copy: async (text) => { if (!allowed) throw new Error('NotAllowedError'); clipboard.push(text); } });
    assert.equal(await help.copy(), false, 'nothing to copy before the place is known');
    await help.find();
    assert.equal(await help.copy(), true);
    assert.deepEqual(clipboard, ['node data/dazia/extensions/Dooms-World-Engine/server-plugin/setup.mjs']);
    assert.equal(help.view().copied, true);
    allowed = false;
    assert.equal(await help.copy(), false);
    assert.equal(help.view().copied, false, 'the browser refused');
});
