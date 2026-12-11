import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../src/library.js';
import * as S from '../src/stats.js';
import * as V from '../src/voices.js';
import { findDes, readDes, planImport, importInto } from '../src/desImport.js';
import { runDesImport } from '../src/desImportRun.js';
import { makeLibraryStore, makeMemoryDisk } from '../src/store.js';
import { renderScreen } from '../src/screens.js';

let seed = 1;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

test('a character keeps aliases, bubble colours and only its own mood pictures', () => {
    const r = L.addCharacter(L.emptyLibrary(), { name: 'Jack', kind: 'player' }, 1, rnd);
    const id = r.character.id;
    const lib = L.updateCharacter(r.library, id, {
        aliases: ['Jackie', 'jack', 'JACKIE', ' Courier '],
        bubble: { fill: true, fillColor: '#AABBCC', inkColor: 'red' },
        expressions: { joy: `dwe-expr-${id}-joy-12.webp`, anger: 'dwe-expr-char_other00000-anger-1.webp', 'Bad Label': `dwe-expr-${id}-x-1.png`, smug_grin: `dwe-expr-${id}-smug_grin-3.png` },
    }, 2);
    const c = lib.characters[0];
    assert.deepEqual(c.aliases, ['Jackie', 'Courier'], 'no repeats, and never the name itself');
    assert.deepEqual(c.bubble, { fill: true, fillColor: '#aabbcc', inkColor: '' });
    assert.deepEqual(Object.keys(c.expressions), ['joy', 'smug_grin']);
    assert.deepEqual(L.filesOf(c), [`dwe-expr-${id}-joy-12.webp`, `dwe-expr-${id}-smug_grin-3.png`]);
    assert.equal(L.expressionLabelsOf(c).at(-1), 'smug_grin', 'their own moods come after the usual ones');
    assert.equal(L.expressionLabel('Smug Grin!'), 'smug_grin');
    assert.equal(L.expressionLabel('???'), '');
    assert.equal(L.expressionFileName(id, 'joy', 'image/webp', 7), `dwe-expr-${id}-joy-7.webp`);
    assert.equal(L.expressionFileName(id, 'Bad Label', 'image/webp', 7), '');
    assert.deepEqual(L.normalizeLibrary(JSON.parse(JSON.stringify(lib))), lib, 'and it all survives a save');
});

test('voices: a standard voice by name, a voice made elsewhere by id, nothing else', () => {
    assert.equal(V.STOCK_VOICES.length, 30);
    assert.deepEqual(V.normalizeVoice({ id: 'kore', note: '  low and slow ' }), { source: 'stock', id: 'Kore', label: '', provider: '', note: 'low and slow' });
    assert.equal(V.normalizeVoice({ id: 'NotAVoice' }), null);
    assert.equal(V.normalizeVoice({ source: 'designed', id: '' }), null);
    const custom = V.normalizeVoice({ source: 'designed', id: 'v123', label: 'Smoky alto', provider: 'google' });
    assert.equal(V.voiceName(custom), 'Smoky alto');
    assert.equal(V.voiceName(V.normalizeVoice({ id: 'Puck' })), 'Puck (Upbeat)');
    const lib = { characters: [{ voice: custom }, { voice: { ...custom } }, { voice: V.normalizeVoice({ id: 'Puck' }) }, { voice: null }] };
    assert.equal(V.customVoicesOf(lib).length, 1);
    assert.equal(V.voiceFromKey('designed:v123', V.customVoicesOf(lib)).label, 'Smoky alto');
    assert.deepEqual(V.voiceFromKey('stock:puck'), { source: 'stock', id: 'Puck' });
    assert.equal(V.voiceFromKey('designed:other', V.customVoicesOf(lib)), null);
    assert.equal(V.voiceFromKey(''), null);
});

test('the stat list: renaming keeps ids, removing a stat takes its scores from every sheet', () => {
    const first = S.attributesFromRows([], [{ id: '', name: 'Strength', abbr: '', skills: 'Athletics, athletics, Climbing' }, { id: '', name: 'Cool', abbr: 'col', skills: '' }, { id: '', name: '  ', abbr: 'x', skills: 'y' }], rnd);
    assert.deepEqual(first.map(a => [a.name, a.abbr, a.skills.map(s => s.name)]), [['Strength', 'STR', ['Athletics', 'Climbing']], ['Cool', 'COL', []]]);
    const [str, cool] = first;
    const renamed = S.attributesFromRows(first, [{ id: str.id, name: 'Might', abbr: 'MGT', skills: 'climbing, Lifting' }, { id: cool.id, name: 'Cool', abbr: 'COL', skills: '', remove: true }], rnd);
    assert.equal(renamed.length, 1);
    assert.equal(renamed[0].id, str.id);
    assert.equal(renamed[0].skills[0].id, str.skills[1].id, 'a skill is found again by its name');
    assert.notEqual(renamed[0].skills[1].id, str.skills[0].id);

    let lib = L.setAttributes(L.emptyLibrary(), first);
    const r = L.addCharacter(lib, { name: 'Eli' }, 1, rnd);
    lib = L.updateCharacter(r.library, r.character.id, { stats: { scores: { [str.id]: 16, [cool.id]: '8', attr_gone0000: 12, junk: 3 }, skills: [str.skills[0].id, str.skills[1].id], saves: [cool.id, cool.id] } }, 2);
    assert.deepEqual(lib.characters[0].stats.scores, { [str.id]: 16, [cool.id]: 8, attr_gone0000: 12 });
    lib = L.setAttributes(lib, renamed);
    assert.deepEqual(lib.characters[0].stats, { scores: { [str.id]: 16 }, skills: [str.skills[1].id], saves: [] });
    assert.equal(S.scoreOf(lib.characters[0].stats, 'attr_none0000'), 10);
    assert.deepEqual([8, 10, 11, 16, 1].map(S.modifier), [-1, 0, 0, 3, -5]);
    assert.equal(S.formatModifier(3), '+3');
    assert.equal(S.clampScore('99'), 30);
    assert.equal(S.clampScore(''), null);
});

const PIC = 'data:image/png;base64,AAAA';
const desSettings = () => ({
    userCharacters: { Jack: { color: '#ff0000', avatar: '/thumb/jack.png', avatarFullRes: '/full/jack.png', pronouns: 'he/him', injection: { description: 'A courier.', dialogue: '"Yeah."', lorebook: 'Jack Lore' }, voice: { source: 'stock', id: 'Puck', note: 'dry' }, knives: [{ text: 'a debt' }], loras: 'x', linkedPersona: 'p.png' } },
    characterInjection: { Roxy: { description: 'Roxy in the active campaign' }, Nobody: {} },
    campaignBaseShadow: { Roxy: { injection: { description: 'Roxy for every campaign', lorebook: 'Roxy Book' }, avatar: PIC, relationship: 'Friend', with: { Jack: { relationship: 'Lover', description: 'As Jack knows her' } }, voice: { source: 'designed', id: 'v123' } }, Ghost: null },
    npcAvatars: { Roxy: '/campaign/roxy.png', Ghost: '/ghost.png' },
    characterAliases: { roxy: ['Rox'] },
    characterColors: { Roxy: '#00ff00', Rando: '#111111' },
    knownCharacters: { Roxy: {}, Rando: {} },
    characterKnives: { Roxy: [{ text: 'a secret' }] },
    voices: { customVoices: { v123: { id: 'v123', label: 'Smoky alto' } } },
    campaignProfiles: { camp_other: { Vex: { appearance: 'Tall, scarred.' } } },
    attributes: { enabled: true, list: [{ id: 'str', name: 'Strength', abbr: 'STR', enabled: true, skills: ['Athletics'] }, { id: 'dex', name: 'Dexterity', abbr: 'DEX', enabled: true, skills: ['Sleight of Hand', 'Stealth'] }] },
    characterAttributes: { 'npc:Roxy': { dex: 16, str: 10, _prof: ['dex:sleight_of_hand', 'dex:save', 'zzz:nope'] }, 'user:Jack': { str: 8 } },
});

test('DES is found by what it holds, and read as its characters for every campaign', () => {
    const all = { doomsWorldEngine: { worlds: [], userCharacters: {}, npcAvatars: {} }, quickReply: { a: 1 }, 'third-party/Some-Folder': desSettings() };
    const des = findDes(all, 'doomsWorldEngine');
    assert.equal(des.key, 'third-party/Some-Folder');
    assert.equal(findDes({ other: { x: 1 } }, 'doomsWorldEngine'), null);

    const found = readDes(des.settings, { dooms_tracker: { characterColors: { roxy: '#123456' }, bubbleFills: { Roxy: { fill: '#000000' } } } });
    assert.deepEqual(found.characters.map(c => c.key), ['user:jack', 'npc:roxy', 'npc:ghost', 'npc:vex'], 'a name with nothing written for it is not a character');
    const [jack, roxy, ghost, vex] = found.characters;
    assert.deepEqual([jack.kind, jack.picture, jack.pronouns, jack.lorebook, jack.voice.id], ['player', '/full/jack.png', 'he/him', 'Jack Lore', 'Puck']);
    assert.equal(roxy.description, 'Roxy for every campaign', 'the version for every campaign, not the active campaign\'s');
    assert.equal(roxy.picture, PIC);
    assert.equal(roxy.color, '#123456', 'the open chat\'s colour comes first');
    assert.deepEqual(roxy.bubble, { fill: true, fillColor: '#000000', inkColor: '' });
    assert.deepEqual(roxy.aliases, ['Rox']);
    assert.equal(roxy.voice.label, 'Smoky alto');
    assert.deepEqual(roxy.with, [{ player: 'Jack', relationship: 'Lover', description: 'As Jack knows her' }]);
    assert.equal(ghost.picture, '/ghost.png', 'a character only a campaign has comes as that campaign\'s');
    assert.equal(vex.appearance, 'Tall, scarred.');
    assert.equal(readDes(des.settings).characters[1].color, '#00ff00');
    assert.ok(!JSON.stringify(found).includes('a secret') && !JSON.stringify(found).includes('a debt'), 'knives stay behind');
});

test('importing adds each character once, maps stats to the library\'s ids, and never overwrites', () => {
    const found = readDes(desSettings());
    const first = importInto(L.emptyLibrary(), found, { now: 5, random: rnd });
    assert.equal(first.added.length, 4);
    const lib = first.library;
    const [str, dex] = lib.attributes;
    assert.deepEqual([str.name, str.from, dex.skills.map(s => s.name)], ['Strength', 'des:str', ['Sleight of Hand', 'Stealth']]);
    const roxy = lib.characters.find(c => c.name === 'Roxy');
    assert.deepEqual(roxy.stats, { scores: { [dex.id]: 16 }, skills: [dex.skills[0].id], saves: [dex.id] });
    assert.deepEqual([roxy.imported.key, roxy.imported.lorebook, roxy.imported.relationship, roxy.imported.pending], ['npc:roxy', 'Roxy Book', 'Friend', true]);
    assert.equal(lib.characters.find(c => c.name === 'Jack').stats.scores[str.id], 8);
    assert.match(roxy.id, /^char_/);

    // edited here, then imported again: nothing changes, nothing doubles
    const edited = L.updateCharacter(lib, roxy.id, { description: 'Rewritten in DWE', color: '' }, 6);
    const changed = desSettings();
    changed.campaignBaseShadow.Roxy.injection.description = 'Changed in DES later';
    changed.userCharacters.Eli = { injection: { description: 'New in DES' } };
    const again = importInto(edited, readDes(changed, { dooms_tracker: { characterColors: { Roxy: '#abcdef' } } }), { now: 7, random: rnd });
    assert.deepEqual(again.added.map(c => c.name), ['Eli']);
    assert.equal(again.library.attributes.length, 2);
    const roxy2 = again.library.characters.find(c => c.id === roxy.id);
    assert.equal(roxy2.description, 'Rewritten in DWE');
    assert.equal(roxy2.color, '#abcdef', 'only a colour still missing is filled in');
    assert.equal(planImport(again.library, readDes(changed)).fresh.length, 0);
});

test('the import copies pictures, says what it could not copy, and carries on after being cut short', async () => {
    const disk = makeMemoryDisk();
    const characters = makeLibraryStore(disk);
    const found = readDes(desSettings());
    const quiet = { warn() {}, error() {} };
    let t = 100;
    const now = () => ++t;
    const sprites = { Roxy: [{ label: 'Joy', address: '/s/roxy/joy.png' }, { label: 'smug grin', address: '/s/roxy/smug.png' }, { label: '???', address: '/s/x.png' }], Jack: [{ label: 'joy', address: '/broken.png' }] };
    const deps = {
        found, characters, now, random: rnd, log: quiet,
        loadPicture: async (address) => { if (address.includes('broken') || address.includes('ghost')) throw new Error('404'); return { type: 'image/webp', base64: `pic:${address}` }; },
        listSprites: async (name) => sprites[name] || [],
    };

    // cut short: the pictures of the second character on can't be saved
    let saves = 0;
    const flaky = { ...characters, savePortrait: async (...a) => { if (++saves > 1) throw new Error('offline'); return characters.savePortrait(...a); } };
    const cut = await runDesImport({ ...deps, characters: flaky });
    assert.equal(cut.added, 4);
    assert.equal(cut.pictures, 1);
    assert.ok(cut.missed.includes('Roxy'));

    // a library that never got its pictures: mark everyone pending again and run once more
    const lib = await characters.load();
    await characters.save({ ...lib, characters: lib.characters.map(c => ({ ...c, portrait: '', expressions: {}, imported: { ...c.imported, pending: true } })) });
    const progress = [];
    const r = await runDesImport({ ...deps, onProgress: p => progress.push(`${p.done}/${p.total}`) });
    assert.equal(r.added, 0, 'nobody is added twice');
    assert.deepEqual([r.pictures, r.expressions], [2, 2]);
    assert.deepEqual(r.missed.sort(), ['Ghost', 'Jack']);
    assert.deepEqual(progress, ['0/4', '1/4', '2/4', '3/4', '4/4']);
    const roxy = r.library.characters.find(c => c.name === 'Roxy');
    assert.match(roxy.portrait, /^dwe-portrait-char_/);
    assert.deepEqual(Object.keys(roxy.expressions), ['joy', 'smug_grin']);
    assert.equal(disk.files.get(roxy.expressions.joy), 'base64:pic:/s/roxy/joy.png');
    assert.ok(r.library.characters.every(c => c.imported.pending === false));
    assert.equal(planImport(r.library, found).pending.length, 0);
});

test('a character\'s page has its tabs, and the import screen says what it will do', () => {
    const found = readDes(desSettings());
    let lib = importInto(L.emptyLibrary(), found, { now: 5, random: rnd }).library;
    const roxy = lib.characters.find(c => c.name === 'Roxy');
    lib = L.updateCharacter(lib, roxy.id, { expressions: { joy: `dwe-expr-${roxy.id}-joy-1.webp` } }, 6);
    const page = (tab) => renderScreen({ level: 'character', characterId: roxy.id, tab }, { library: lib });
    assert.match(page(), /name="aliases"[^>]*value="Rox"/);
    assert.match(page(), /Brought over from DES/);
    assert.match(page(), /<strong>With Jack:<\/strong> Lover\. As Jack knows her/);
    assert.match(page('expressions'), /dwe-expr-has[\s\S]*data-action="expr-remove"[^>]*data-label="joy"/);
    assert.match(page('expressions'), /data-label="neutral"/);
    assert.match(page('voice'), /<optgroup label="Your own voices"><option value="designed:v123" selected>Smoky alto<\/option>/);
    assert.match(page('voice'), /value="stock:Kore">Kore \(Firm\)/);
    assert.match(page('stats'), /Dexterity[\s\S]*value="16"[\s\S]*\+3/);
    assert.match(page('stats'), /name="skill" value="sk_[a-z0-9]+" checked> Sleight of Hand/);
    assert.match(renderScreen({ level: 'stats' }, { library: lib }), /name="name"[^>]*value="Strength"/);
    assert.match(renderScreen({ level: 'stats' }, { library: L.emptyLibrary() }), /Start with the classic six/);

    const imp = (state) => renderScreen({ level: 'import' }, { library: lib, importState: state });
    assert.match(imp({ status: 'none' }), /No Doom's Enhancement Suite characters were found/);
    assert.match(imp({ status: 'ready', plan: { total: 4, fresh: 3, pending: 1, colours: 0, already: 1, players: 1, npcs: 2 } }), /3 are new: 1 player character and 2 NPCs[\s\S]*1 is here but still waiting for pictures[\s\S]*Bring over 3 characters/);
    assert.match(imp({ status: 'ready', plan: { total: 4, fresh: 0, pending: 0, colours: 0, already: 4, players: 0, npcs: 0 } }), /Everything from DES is already here/);
    assert.match(imp({ status: 'running', plan: {}, progress: { done: 2, total: 4, name: 'Roxy' } }), /Copying pictures: 2 of 4 \(Roxy\)/);
    assert.match(imp({ status: 'done', result: { added: 4, pictures: 2, expressions: 1, missed: ['Ghost'] } }), /Brought over 4 characters, with 2 portraits and 1 mood picture[\s\S]*could not be copied for: Ghost/);
});
