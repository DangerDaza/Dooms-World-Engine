import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../src/model.js';

let n = 0;
const rnd = () => ((n++ * 7919) % 36) / 36;

test('makeWorld gives an id, a name and no campaigns', () => {
    const w = M.makeWorld('  The   Eld  ', 1000, rnd);
    assert.match(w.id, /^w_[a-z0-9]{10}$/);
    assert.equal(w.name, 'The Eld');
    assert.deepEqual(w.campaigns, []);
    assert.equal(w.createdAt, 1000);
});

test('campaigns and stories are added by id, and the world is not changed in place', () => {
    const w0 = M.makeWorld('Night City', 1, rnd);
    const { world: w1, campaign } = M.addCampaign(w0, 'Escrow', 2, rnd);
    assert.equal(w0.campaigns.length, 0);
    assert.equal(w1.campaigns.length, 1);
    assert.equal(w1.updatedAt, 2);
    const { world: w2, story } = M.addStory(w1, campaign.id, 'Jack', 3, rnd);
    assert.equal(M.findStory(M.findCampaign(w2, campaign.id), story.id).name, 'Jack');
    assert.equal(M.addStory(w1, 'c_missing0', 'x', 4, rnd), null);
});

test('two things with the same name stay apart', () => {
    let w = M.makeWorld('W', 1, rnd);
    const a = M.addCampaign(w, 'Same', 2, rnd); w = a.world;
    const b = M.addCampaign(w, 'Same', 3, rnd); w = b.world;
    assert.notEqual(a.campaign.id, b.campaign.id);
    w = M.rename(w, [b.campaign.id], 'Other', 4);
    assert.deepEqual(w.campaigns.map(c => c.name), ['Same', 'Other']);
});

test('rename and remove reach worlds, campaigns and stories, and miss quietly', () => {
    let w = M.makeWorld('W', 1, rnd);
    const { world: w1, campaign } = M.addCampaign(w, 'C', 2, rnd);
    const { world: w2, story } = M.addStory(w1, campaign.id, 'S', 3, rnd);
    assert.equal(M.rename(w2, [], 'W2', 4).name, 'W2');
    assert.equal(M.rename(w2, [campaign.id, story.id], 'S2', 4).campaigns[0].stories[0].name, 'S2');
    assert.equal(M.rename(w2, ['c_nothere00'], 'x', 4), w2);
    const w3 = M.remove(w2, [campaign.id, story.id], 5);
    assert.equal(w3.campaigns[0].stories.length, 0);
    assert.equal(M.remove(w3, [campaign.id], 6).campaigns.length, 0);
    assert.equal(M.remove(w3, ['c_nothere00'], 6), w3);
});

test('normalizeWorld drops bad records and duplicates, and keeps good ones', () => {
    const w = M.normalizeWorld({
        id: 'w_abcd1234', name: 'X', campaigns: [
            { id: 'c_abcd1234', name: 'A', stories: [{ id: 's_abcd1234', chapters: [{ id: 'ch_abcd1234', status: 'weird', players: ['char_jack0001', 'Jack', 5, '', 'char_jack0001'] }, { id: 'nope' }] }] },
            { id: 'c_abcd1234', name: 'dupe' },
            { id: 'bad', name: 'bad' },
            'junk',
        ],
    });
    assert.equal(w.campaigns.length, 1);
    const ch = w.campaigns[0].stories[0].chapters;
    assert.equal(ch.length, 1);
    assert.equal(ch[0].status, 'open');
    assert.deepEqual(ch[0].players, ['char_jack0001'], 'players are character ids, once each');
    assert.equal(M.normalizeWorld({ id: 'nope' }), null);
    assert.equal(M.normalizeWorld(null), null);
});

test('indexEntryOf counts what a world holds', () => {
    let w = M.makeWorld('W', 1, rnd);
    const a = M.addCampaign(w, 'C', 2, rnd); w = a.world;
    w = M.addStory(w, a.campaign.id, 'S1', 3, rnd).world;
    w = M.addStory(w, a.campaign.id, 'S2', 4, rnd).world;
    assert.deepEqual(M.indexEntryOf(w), { id: w.id, name: 'W', updatedAt: 4, campaigns: 1, stories: 2, chapters: 0, type: 'planet', colours: '', seed: M.seedOf(w.id) });
});

test('chapters, openings and descriptions', () => {
    let w = M.makeWorld('W', 1, rnd);
    const a = M.addCampaign(w, 'C', 2, rnd); w = a.world;
    const b = M.addStory(w, a.campaign.id, 'S', 3, rnd); w = b.world;
    assert.equal(M.addChapter(w, a.campaign.id, 's_nothere00', {}, 4, rnd), null);
    const r = M.addChapter(w, a.campaign.id, b.story.id, { title: 'One', players: ['char_jack0001'] }, 4, rnd);
    assert.match(r.chapter.id, /^ch_/);
    assert.equal(r.chapter.startedAt, 4);
    const at = M.locateChapter(r.world, r.chapter.id);
    assert.equal(at.story.id, b.story.id);
    assert.equal(at.chapter.title, 'One');
    assert.equal(M.locateChapter(r.world, 'ch_nothere00'), null);
    const w2 = M.setChapter(r.world, r.chapter.id, { chat: 'One - x', id: 'ch_hijack000', startedAt: 99 }, 5);
    const ch = M.locateChapter(w2, r.chapter.id).chapter;
    assert.equal(ch.chat, 'One - x');
    assert.equal(ch.startedAt, 4, 'id and start time are kept');
    assert.equal(M.setChapter(w2, 'ch_nothere00', { chat: 'x' }, 6), w2);

    const o = M.saveOpening(w2, { title: 'Rain', text: '  It rains.  ' }, 7, rnd);
    assert.match(o.opening.id, /^op_/);
    assert.equal(o.world.openings[0].text, 'It rains.');
    assert.equal(M.saveOpening(w2, { text: '   ' }, 7, rnd).opening, null);
    assert.equal(M.removeOpening(o.world, o.opening.id, 8).openings.length, 0);
    assert.equal(M.normalizeWorld(JSON.parse(JSON.stringify(o.world))).openings.length, 1, 'openings survive a save');

    const d = M.setAbout(w2, [a.campaign.id, b.story.id], 'About S', 9);
    assert.equal(M.findStory(M.findCampaign(d, a.campaign.id), b.story.id).about, 'About S');
    assert.equal(M.setAbout(w2, [], 'About W', 9).about, 'About W');
    assert.equal(M.setAbout(w2, [a.campaign.id], 'About C', 9).campaigns[0].about, 'About C');
});

test('a world has a kind, colours and a seed; one saved before there were kinds is a planet', () => {
    const old = M.normalizeWorld({ id: 'w_aaaa1111', name: 'The Eld', campaigns: [] });
    assert.equal(old.type, 'planet');
    assert.equal(old.colours, '');
    assert.equal(old.seed, M.seedOf('w_aaaa1111'));
    assert.equal(M.normalizeWorld({ id: 'w_aaaa1111' }).seed, old.seed, 'the same every time it is read');
    assert.notEqual(M.seedOf('w_aaaa1111'), M.seedOf('w_aaaa1112'));
    assert.ok(Number.isInteger(old.seed) && old.seed >= 0 && old.seed < M.MAX_SEED);

    const city = M.makeWorld('Night City', 1, rnd, { type: 'city', colours: 'neon', seed: 12 });
    assert.deepEqual([city.type, city.colours, city.seed], ['city', 'neon', 12]);
    assert.equal(M.makeWorld('Plain', 1, rnd).type, 'planet');
    assert.match(M.makeWorld('Named', 1, rnd, { id: 'w_notmine000', name: 'x' }).id, /^w_[a-z0-9]{10}$/, 'a look never brings an id or a name with it');
    assert.equal(M.makeWorld('Named', 1, rnd, { name: 'x' }).name, 'Named');

    for (const bad of [{ type: 'moon' }, { type: 7 }, { colours: 'Two Words' }, { colours: '<b>' }, { seed: -1 }, { seed: 1.5 }, { seed: '12' }]) {
        const w = M.normalizeWorld({ id: 'w_aaaa1111', type: 'city', colours: 'neon', seed: 12, ...bad });
        if ('type' in bad) assert.equal(w.type, 'planet', JSON.stringify(bad));
        if ('colours' in bad) assert.equal(w.colours, '', JSON.stringify(bad));
        if ('seed' in bad) assert.equal(w.seed, M.seedOf('w_aaaa1111'), JSON.stringify(bad));
    }
    assert.equal(M.normalizeWorld({ id: 'w_aaaa1111', seed: M.MAX_SEED + 5 }).seed, 5);
});

test('setLook changes only what it is given, and the index entry carries the look', () => {
    const w = M.makeWorld('Night City', 1, rnd, { type: 'city', colours: 'neon', seed: 12 });
    const realm = M.setLook(w, { type: 'realm' }, 5);
    assert.deepEqual([realm.type, realm.colours, realm.seed, realm.updatedAt], ['realm', 'neon', 12, 5]);
    assert.equal(w.type, 'city', 'the world is not changed in place');
    assert.deepEqual(M.setLook(w, { type: 'nowhere', seed: 3 }, 5).type, 'planet');
    assert.equal(M.setLook(w, {}, 5).seed, 12);
    const e = M.indexEntryOf(realm);
    assert.deepEqual([e.type, e.colours, e.seed], ['realm', 'neon', 12]);
    assert.deepEqual(M.WORLD_TYPES, ['planet', 'city', 'realm', 'land', 'station']);
});
