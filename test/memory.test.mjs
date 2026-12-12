import test from 'node:test';
import assert from 'node:assert/strict';
import * as Y from '../src/memory.js';
import { makeMemoryStore } from '../src/memoryStore.js';
import { makeMemoryDisk } from '../src/store.js';

let n = 0;
const rnd = () => ((n++ * 104729) % 36) / 36;

const MARA = 'char_mara000001';
const JACK = 'char_jack000001';
const RENN = 'char_renn000001';
const ELD = 'c_bloodwine01';
const CITY = 'c_nightcity01';
const meta = { by: 'pass', src: { w: 'w_eld0000001', c: ELD, s: 's_story00001', ch: 'ch_chapter001' }, label: 'Free them, The Belt Parcel' };

/** A part with facts added, for brevity. */
const part = (texts, scope = ELD) => Y.addFacts(Y.emptyPart(scope), texts, meta, 5, rnd).part;

test('text is cut at the end of a sentence or a word, never inside a word', () => {
    assert.equal(Y.clip('  Short   enough. ', 40), 'Short enough.');
    assert.equal(Y.clip('First sentence here. Second one is long and goes on and on', 32), 'First sentence here.');
    const cut = Y.clip('One two three four five six seven eight nine ten eleven twelve', 30);
    assert.equal(cut, 'One two three four five six…');
    assert.ok(cut.length <= 30);
    assert.equal(Y.clip('Supercalifragilisticexpialidocious', 10), 'Supercali…', 'one word longer than the room is all that is cut mid-word');
    assert.equal(Y.clip(null, 10), '');
});

test('facts are added once, whatever the punctuation or letter case, and say where they came from', () => {
    const r = Y.addFacts(Y.emptyPart(ELD), ['Lost her left eye in the cellar fight.', 'lost her LEFT eye, in the cellar fight', '  ', 'Owns the Gilded Eel now'], meta, 7, rnd);
    assert.deepEqual(r.added.map(f => f.text), ['Lost her left eye in the cellar fight.', 'Owns the Gilded Eel now']);
    assert.match(r.added[0].id, /^mf_[a-z0-9]{10}$/);
    assert.deepEqual([r.added[0].at, r.added[0].by, r.added[0].label, r.added[0].src.ch], [7, 'pass', 'Free them, The Belt Parcel', 'ch_chapter001']);
    const again = Y.addFacts(r.part, ['Owns the Gilded Eel now.'], meta, 8, rnd);
    assert.equal(again.part, r.part, 'nothing new: the same part back');
    assert.deepEqual(again.added, []);
});

test('a full list lets go of the oldest fact a pass wrote, and keeps yours', () => {
    let p = Y.addFacts(Y.emptyPart(ELD), ['Mine, written by hand'], { by: 'you' }, 1, rnd).part;
    p = Y.addFacts(p, Array.from({ length: Y.MAX_FACTS - 1 }, (_, i) => `Fact number ${i}`), meta, 2, rnd).part;
    assert.equal(p.facts.length, Y.MAX_FACTS);
    const r = Y.addFacts(p, ['One more than fits'], meta, 3, rnd);
    assert.equal(r.part.facts.length, Y.MAX_FACTS);
    assert.equal(r.part.facts[0].text, 'Mine, written by hand');
    assert.ok(!r.part.facts.some(f => f.text === 'Fact number 0'), 'the oldest pass fact made room');
    assert.equal(r.part.facts.at(-1).text, 'One more than fits');
});

test('a relationship is how one stands with another, and what happened between them', () => {
    let p = Y.setStanding(Y.emptyPart(ELD), JACK, 'Trusts him with her life, though she will not say so.', 'pass', 4);
    assert.deepEqual(Y.relationWith(p, JACK), { to: JACK, now: 'Trusts him with her life, though she will not say so.', nowAt: 4, nowBy: 'pass', facts: [] });
    assert.equal(Y.setStanding(p, JACK, 'Trusts him with her life, though she will not say so.', 'pass', 9), p, 'the same standing changes nothing');
    const b = Y.addBetween(p, JACK, ['Jack took a blade meant for her.', 'jack took a blade meant for her'], meta, 5, rnd);
    assert.equal(b.added.length, 1);
    p = b.part;
    p = Y.setStanding(p, JACK, 'Owes him and resents it.', 'you', 6);
    assert.deepEqual([Y.relationWith(p, JACK).now, Y.relationWith(p, JACK).nowBy, Y.relationWith(p, JACK).facts.length], ['Owes him and resents it.', 'you', 1]);
    assert.deepEqual(Y.setStanding(Y.emptyPart(ELD), 'not-an-id', 'x').relations, [], 'only another character can be stood with');
    const gone = Y.setStanding(Y.setStanding(Y.emptyPart(ELD), RENN, 'Wary.'), RENN, '');
    assert.deepEqual(gone.relations, [], 'no standing and no facts: no relationship');
    assert.equal(Y.removeRelation(p, JACK).relations.length, 0);
    assert.equal(Y.removeRelation(p, RENN), p);
});

test('a fact is reworded or taken out wherever it is, and a reworded one is yours', () => {
    let p = part(['Lost her left eye.']);
    p = Y.addBetween(p, JACK, ['Jack took a blade meant for her.'], meta, 5, rnd).part;
    const own = p.facts[0].id;
    const between = Y.relationWith(p, JACK).facts[0].id;
    assert.deepEqual(Y.findFact(p, between).to, JACK);
    assert.equal(Y.findFact(p, 'mf_nothere000'), null);
    p = Y.editFact(p, own, 'Lost her right eye.');
    p = Y.editFact(p, between, 'Jack took a bullet meant for her.');
    assert.deepEqual([p.facts[0].text, p.facts[0].by], ['Lost her right eye.', 'you']);
    assert.deepEqual([Y.relationWith(p, JACK).facts[0].text, Y.relationWith(p, JACK).facts[0].by], ['Jack took a bullet meant for her.', 'you']);
    assert.equal(Y.editFact(p, own, '   '), p, 'an empty text changes nothing');
    assert.equal(Y.editFact(p, 'mf_nothere000', 'x'), p);
    p = Y.removeFact(p, between);
    assert.equal(Y.relationWith(p, JACK), null, 'a relationship with nothing left in it is gone');
    p = Y.removeFact(p, own);
    assert.ok(Y.isEmptyPart(p));
});

test('a memory is in parts, one for each campaign, and an empty part is not kept', () => {
    let m = Y.emptyMemory(MARA);
    m = Y.withPart(m, ELD, (p) => Y.addFacts(p, ['Lost her left eye.'], meta, 5, rnd).part, { world: 'w_eld0000001', label: 'The Eld › Bloodwine' }, 5);
    m = Y.withPart(m, CITY, (p) => Y.setStanding(p, JACK, 'Has never met him.'), { world: 'w_city000001', label: 'Night City › Escrow' }, 6);
    assert.deepEqual(m.parts.map(p => [p.scope, p.world, p.label]), [[ELD, 'w_eld0000001', 'The Eld › Bloodwine'], [CITY, 'w_city000001', 'Night City › Escrow']]);
    assert.equal(m.updatedAt, 6);
    assert.equal(Y.partOf(m, ELD).facts.length, 1);
    assert.deepEqual(Y.partOf(m, CITY).facts, [], 'what happened in one campaign is not in another');
    assert.deepEqual(Y.partOf(m, 'c_elsewhere01'), Y.emptyPart('c_elsewhere01'));
    assert.equal(Y.withPart(m, ELD, (p) => p), m, 'no change: the same memory back');
    assert.equal(Y.withPart(m, 'nonsense', (p) => Y.addFacts(p, ['x'], meta).part), m);
    assert.equal(Y.locateFact(m, Y.partOf(m, ELD).facts[0].id).scope, ELD);
    const less = Y.withPart(m, ELD, (p) => Y.removeFact(p, p.facts[0].id), null, 7);
    assert.deepEqual(less.parts.map(p => p.scope), [CITY]);
    assert.ok(Y.isEmptyMemory(Y.forget(less, JACK, 8)), 'forgetting a deleted character takes them out of every part');
    assert.equal(Y.memoryScopeOf({ campaign: { id: ELD } }), ELD);
    assert.equal(Y.memoryScopeOf(null), '');
});

test('a memory file is made safe: bad parts, bad facts and a relationship with oneself are dropped', () => {
    const good = { id: 'mf_goodfact01', text: 'True.', at: 3, by: 'you', src: { w: 'w_eld0000001', c: 'nope' }, label: 'L' };
    const raw = {
        id: 'char_someoneelse',
        parts: [
            { scope: ELD, world: 'bad', label: '  Bloodwine  ', facts: [good, { id: 'bad', text: 'x' }, { id: 'mf_emptyfact1', text: ' ' }, good], relations: [{ to: MARA, now: 'Loves herself.' }, { to: JACK, now: 'Fine.' }, { to: JACK, now: 'Twice.' }, { to: RENN }] },
            { scope: ELD, facts: [good] },
            { scope: 'w_notacampaign', facts: [good] },
            { scope: '', facts: [] },
            'junk',
        ],
        updatedAt: 9,
    };
    const m = Y.normalizeMemory(raw, MARA);
    assert.equal(m.id, MARA);
    assert.equal(m.parts.length, 1);
    assert.deepEqual(m.parts[0].facts, [{ id: 'mf_goodfact01', text: 'True.', at: 3, by: 'you', src: { w: 'w_eld0000001', c: '', s: '', ch: '' }, label: 'L' }]);
    assert.deepEqual(m.parts[0].relations.map(r => [r.to, r.now]), [[JACK, 'Fine.']]);
    assert.deepEqual([m.parts[0].world, m.parts[0].label], ['', 'Bloodwine']);
    assert.equal(Y.normalizeMemory({}, 'not-a-character'), null);
    assert.deepEqual(Y.normalizeMemory(null, MARA), Y.emptyMemory(MARA));
});

test('what came over from DES stands in until there is a standing of their own', () => {
    const jack = { id: JACK, name: 'Jack', aliases: ['Jackie'], kind: 'player' };
    const eli = { id: 'char_eli0000001', name: 'Eli', aliases: [], kind: 'player' };
    const renn = { id: RENN, name: 'Renn', aliases: [], kind: 'npc' };
    const mara = { id: MARA, name: 'Mara', imported: { from: 'des', relationship: 'Rival', with: [{ player: 'jackie', relationship: 'Lover', description: 'They met on the docks' }] } };
    assert.equal(Y.importedStanding(mara, jack), 'Lover. They met on the docks.');
    assert.equal(Y.importedStanding(mara, eli), 'Rival', 'the one kept for "the player" in general');
    assert.equal(Y.importedStanding(mara, renn), '', 'DES kept nothing between two NPCs');
    assert.equal(Y.importedStanding({ id: MARA, imported: null }, jack), '');
    assert.deepEqual(Y.standingWith(mara, Y.emptyPart(ELD), jack), { now: 'Lover. They met on the docks.', from: 'des' });
    assert.deepEqual(Y.standingWith(mara, Y.setStanding(Y.emptyPart(ELD), JACK, 'Done with him.'), jack), { now: 'Done with him.', from: 'memory' });
    assert.deepEqual(Y.standingWith(mara, Y.emptyPart(ELD), renn), { now: '', from: '' });
});

test('in a campaign that has its own version of a character, that version\'s text from DES stands in first', () => {
    const OTHER = 'c_other00001';
    const jack = { id: JACK, name: 'Jack', aliases: [], kind: 'player' };
    const eli = { id: 'char_eli0000001', name: 'Eli', aliases: [], kind: 'player' };
    const mara = {
        id: MARA, name: 'Mara',
        imported: { from: 'des', relationship: 'Rival', with: [{ player: 'Jack', relationship: 'Stranger', description: '' }, { player: 'Eli', relationship: 'Old friend', description: '' }] },
        versions: [
            { campaign: ELD, imported: { from: 'des', campaign: 'eld', relationship: '', with: [{ player: 'Jack', relationship: 'Wife', description: 'Married in the Eld' }] } },
            { campaign: OTHER, imported: null },
        ],
    };
    assert.equal(Y.importedStanding(mara, jack, ELD), 'Wife. Married in the Eld.', 'the Eld\'s version says how she stands with him there');
    assert.equal(Y.importedStanding(mara, eli, ELD), 'Old friend.', 'what that version says nothing of is still read from the character\'s own notes');
    assert.equal(Y.importedStanding(mara, jack, OTHER), 'Stranger.', 'a version that brought no notes leaves the character\'s own');
    assert.equal(Y.importedStanding(mara, jack, 'c_none000001'), 'Stranger.', 'and so does a campaign with no version');
    assert.equal(Y.importedStanding(mara, jack), 'Stranger.', 'and no campaign at all');
    assert.deepEqual(Y.standingWith(mara, Y.emptyPart(ELD), jack), { now: 'Wife. Married in the Eld.', from: 'des' });
    assert.deepEqual(Y.standingWith(mara, Y.emptyPart(OTHER), jack), { now: 'Stranger.', from: 'des' });
    assert.deepEqual(Y.standingWith(mara, Y.setStanding(Y.emptyPart(ELD), JACK, 'Done with him.'), jack), { now: 'Done with him.', from: 'memory' });
});

test('the AI is told how a character stands with the others in the scene first, then their past', () => {
    const mara = { id: MARA, name: 'Mara' };
    const jack = { id: JACK, name: 'Jack', aliases: [] };
    const renn = { id: RENN, name: 'Renn', aliases: [] };
    let p = part(['Lost her left eye in the cellar fight', 'Owns the Gilded Eel now.']);
    p = Y.setStanding(p, JACK, 'Trusts him with her life');
    p = Y.addBetween(p, JACK, ['First.', 'Second.', 'Third.', 'Fourth.'], meta, 5, rnd).part;
    p = Y.setStanding(p, RENN, 'Owes him forty crowns and avoids him.');
    assert.equal(Y.tellOf(mara, p, [mara, jack]), 'With Jack: Trusts him with her life. Second. Third. Fourth.\nTheir past: Lost her left eye in the cellar fight. Owns the Gilded Eel now.');
    assert.ok(!Y.tellOf(mara, p, [jack]).includes('Renn'), 'someone who is not in the scene is left out');
    assert.match(Y.tellOf(mara, p, [renn, jack]), /^With Renn: .*\nWith Jack: /);
    assert.equal(Y.tellOf(mara, Y.emptyPart(ELD), [jack]), '');
    assert.equal(Y.tellOf(mara, p, []), 'Their past: Lost her left eye in the cellar fight. Owns the Gilded Eel now.');
});

test('when there is more than fits, the newest facts are the ones told, oldest first', () => {
    const mara = { id: MARA, name: 'Mara' };
    const p = part(Array.from({ length: 40 }, (_, i) => `Something lasting happened to her, number ${i}.`));
    const told = Y.tellOf(mara, p, [], { budget: 200 });
    assert.ok(told.length <= 200 + 'Their past: '.length);
    assert.match(told, /number 39\.$/);
    assert.ok(!told.includes('number 0.'));
    assert.ok(told.indexOf('number 38') < told.indexOf('number 39'));
});

// ─── The files ─────────────────────────────────────────────────────────────

test('each character has a file of their own, written only when there is something in it', async () => {
    const disk = makeMemoryDisk();
    const store = makeMemoryStore(disk);
    assert.deepEqual(await store.load(MARA), Y.emptyMemory(MARA));
    assert.equal(disk.files.size, 0, 'reading makes no file');
    const saved = await store.update(MARA, (m) => Y.withPart(m, ELD, (p) => Y.addFacts(p, ['Lost her left eye.'], meta, 5, rnd).part, null, 5));
    assert.deepEqual([...disk.files.keys()], [Y.memoryFileName(MARA)]);
    assert.equal(Y.memoryFileName(MARA), 'dwe-memory-char_mara000001.json');
    assert.equal((await makeMemoryStore(disk).load(MARA)).parts[0].facts[0].text, 'Lost her left eye.');
    assert.equal(await store.update(MARA, (m) => m), saved, 'no change: nothing written, the same memory back');
    await store.update(MARA, (m) => Y.withPart(m, ELD, (p) => Y.removeFact(p, p.facts[0].id)));
    assert.equal(disk.files.size, 0, 'a memory with nothing left has no file');
    await assert.rejects(() => store.load('w_notacharacter'), /Not a character/);
});

test('changes are made one after another to the memory as it stands, so none is lost', async () => {
    const disk = makeMemoryDisk();
    const slow = { ...disk, write: async (name, text) => { await new Promise(r => setTimeout(r, 5)); return disk.write(name, text); } };
    const store = makeMemoryStore(slow);
    await Promise.all([
        store.update(MARA, (m) => Y.withPart(m, ELD, (p) => Y.addFacts(p, ['From a pass.'], meta, 1, rnd).part)),
        store.update(MARA, (m) => Y.withPart(m, ELD, (p) => Y.addFacts(p, ['From the Workshop.'], { by: 'you' }, 2, rnd).part)),
        store.update(MARA, (m) => Y.withPart(m, CITY, (p) => Y.setStanding(p, JACK, 'Wary.'))),
    ]);
    const m = await makeMemoryStore(disk).load(MARA);
    assert.deepEqual(Y.partOf(m, ELD).facts.map(f => f.text), ['From a pass.', 'From the Workshop.']);
    assert.equal(Y.relationWith(Y.partOf(m, CITY), JACK).now, 'Wary.');
});

test('a file that cannot be read is never written over, and a deleted character\'s file goes', async () => {
    const disk = makeMemoryDisk({ [Y.memoryFileName(MARA)]: '{not json' });
    const store = makeMemoryStore(disk);
    await assert.rejects(() => store.load(MARA), /could not be read/);
    await assert.rejects(() => store.update(MARA, (m) => Y.withPart(m, ELD, (p) => Y.addFacts(p, ['x'], meta).part)), /could not be read/);
    assert.equal(disk.files.get(Y.memoryFileName(MARA)), '{not json');

    const removed = [];
    const d2 = makeMemoryDisk();
    const watched = { ...d2, remove: async (name) => { removed.push(name); return d2.remove(name); } };
    const s2 = makeMemoryStore(watched);
    await s2.remove(JACK);
    assert.deepEqual(removed, [], 'nothing to remove: SillyTavern is not asked to delete a file that is not there');
    await s2.update(JACK, (m) => Y.withPart(m, ELD, (p) => Y.addFacts(p, ['x'], meta).part));
    await s2.remove(JACK);
    assert.deepEqual(removed, [Y.memoryFileName(JACK)]);
    assert.deepEqual(await s2.load(JACK), Y.emptyMemory(JACK));
});
