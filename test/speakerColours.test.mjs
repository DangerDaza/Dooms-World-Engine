/**
 * The colours the narrator has given speakers the Workshop doesn't know
 * (src/speakerColours.js), and their place on the chapter in play and in
 * what the narrator is told (src/play.js, src/prompts.js).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { colouredSpeakersIn, makeStrangerColours, MOST_STRANGERS } from '../src/speakerColours.js';
import { makeCast } from '../src/cast.js';
import { buildPrompts } from '../src/prompts.js';
import { makePlay } from '../src/play.js';
import { makeStore, makeLibraryStore, makeMemoryDisk } from '../src/store.js';
import { makeWorld, addCampaign, addStory, addChapter } from '../src/model.js';
import { normalizeLibrary } from '../src/library.js';
import { chapterRef } from '../src/chapters.js';

const reply = (mes) => ({ name: 'Narrator', is_user: false, is_system: false, mes });
const own = (mes) => ({ name: 'Jack', is_user: true, is_system: false, mes });
const said = (name, color, words = 'Hm.') => `<font color=${color} name="${name}" mood="neutral">"${words}"</font>`;

test('a reply\'s speakers who carry a name and a colour both, each once', () => {
    const text = `Rain. ${said('Guard', '#22AA66')} ${said('guard', '#ffffff')} <say name="Mara" mood="joy">"No colour."</say> <font color=#123456>"No name."</font> <say name="Old Tam" color="#abc">"Aye."</say>`;
    assert.deepEqual(colouredSpeakersIn(text), [{ key: 'guard', name: 'Guard', color: '#22aa66' }, { key: 'old tam', name: 'Old Tam', color: '#aabbcc' }], 'the first colour a name was written in; a name alone or a colour alone is nobody to list');
    assert.deepEqual(colouredSpeakersIn(''), []);
    assert.deepEqual(colouredSpeakersIn(null), []);
});

test('strangers and their colours are read from the chat as it stands: the first colour stays, the latest heard comes first', () => {
    const library = normalizeLibrary({ characters: [{ id: 'char_jack0001', name: 'Jack', kind: 'player', color: '#7fb4ff' }, { id: 'char_mara0001', name: 'Mara Voss', aliases: ['The Fixer'], color: '#e0707c' }] });
    const { find } = makeCast(library, [library.characters[0]]);
    const strangers = makeStrangerColours();
    const chat = [
        reply(`${said('Guard', '#22aa66')} ${said('The Fixer', '#111111')} ${said('Mara', '#222222')}`),
        own(said('Me', '#333333')),    // what the player wrote is never read for marks
        { name: 'System', is_user: false, is_system: true, mes: said('Hidden', '#444444') },
        reply(`${said('Innkeeper', '#aa8800')} ${said('Guard', '#990000')}`),
        reply(said('Old Tam', '#5566ff')),
    ];
    assert.deepEqual(strangers(chat, find), [{ name: 'Old Tam', color: '#5566ff' }, { name: 'Guard', color: '#22aa66' }, { name: 'Innkeeper', color: '#aa8800' }], 'the Workshop\'s own characters are not strangers, by name, alias or first name; the guard keeps the colour he was first given');
    assert.deepEqual(strangers(chat, find, { most: 2 }), [{ name: 'Old Tam', color: '#5566ff' }, { name: 'Guard', color: '#22aa66' }], 'only so many are listed: the most recently heard');
    assert.deepEqual(strangers(chat), strangers(chat, () => null), 'with no Workshop to ask, everyone is a stranger');
    assert.equal(strangers(chat).length, 5);

    // nothing is kept: a reply swiped, edited or deleted takes what it said with it
    chat[0].mes = said('Guard', '#00ffff');
    assert.deepEqual(strangers(chat, find).find(s => s.name === 'Guard'), { name: 'Guard', color: '#00ffff' }, 'an edited reply is read again');
    assert.deepEqual(strangers(chat.slice(1, 4), find), [{ name: 'Innkeeper', color: '#aa8800' }, { name: 'Guard', color: '#990000' }], 'a deleted one leaves nothing behind');
    assert.deepEqual(strangers([], find), []);
    assert.deepEqual(strangers(undefined, find), []);

    // a long chat is read once: an unchanged message is not cut at its marks again
    let reads = 0;
    const counting = { name: 'Narrator', is_user: false, is_system: false, get mes() { reads++; return said('Guard', '#22aa66'); } };
    strangers([counting], find);
    const first = reads;
    strangers([counting], find);
    assert.ok(reads - first <= 2, 'compared, not read again');

    const many = Array.from({ length: MOST_STRANGERS + 6 }, (_, i) => reply(said(`Stranger ${i}`, '#000000')));
    const listed = strangers(many, find);
    assert.equal(listed.length, MOST_STRANGERS);
    assert.equal(listed[0].name, `Stranger ${MOST_STRANGERS + 5}`);
});

async function setup(marking) {
    const disk = makeMemoryDisk();
    let index = {};
    const store = makeStore(disk, { get: () => index, set: (i) => { index = { ...index, ...i }; } });
    const characters = makeLibraryStore(disk);
    const library = normalizeLibrary({ characters: [{ id: 'char_jack0001', name: 'Jack', kind: 'player' }, { id: 'char_mara0001', name: 'Mara', color: '#e0707c' }] });
    const jack = library.characters[0];
    await characters.save(library);
    let w = makeWorld('W', 1);
    const c = addCampaign(w, 'C', 2); w = c.world;
    const s = addStory(w, c.campaign.id, 'S', 3); w = s.world;
    const ch = addChapter(w, c.campaign.id, s.story.id, { title: 'One', players: [jack.id], chat: 'One - x' }, 4); w = ch.world;
    w = await store.save(w);
    const chat = [];
    const applied = [];
    let chosen = marking;
    const st = {
        userName: () => 'Dazia',
        async setUserName() {},
        currentRef: () => chapterRef(w.id, c.campaign.id, s.story.id, ch.chapter.id),
        applyPrompts(p) { applied.push(p); },
        chat: { messages: () => chat },
    };
    let before = '';
    const play = makePlay({ store, characters, st, nameBefore: { get: () => before, set: (n) => { before = n; } }, ...(marking === undefined ? {} : { marking: { get: () => chosen, set: (v) => { chosen = v; } } }), log: { error() {}, warn() {} } });
    const speech = () => buildPrompts(applied[applied.length - 1]).find(e => e.key === 'dwe-speech').text;
    return { play, chat, applied, speech };
}

test('the chapter in play holds the strangers\' colours while speakers are marked both ways, and the narrator is told them', async () => {
    const t = await setup('both');
    t.chat.push(reply(`Mara looks up. ${said('Mara', '#101010')} ${said('Guard', '#22aa66')}`), own('I nod.'), reply(said('Innkeeper', '#aa8800')));
    await t.play.sync();
    assert.deepEqual(t.play.current().present.map(c => c.name), ['Mara'], 'who the story has named is worked out, for their colours');
    assert.deepEqual(t.play.current().strangers, [{ name: 'Innkeeper', color: '#aa8800' }, { name: 'Guard', color: '#22aa66' }]);
    assert.match(t.speech(), /These colours are taken:\n- Jack: #[0-9a-f]{6}\n- Mara: #e0707c\n- Innkeeper: #aa8800\n- Guard: #22aa66$/, 'Mara\'s colour is the Workshop\'s, not the one a line was written in');

    // a reply asked for again is written without the reply it replaces, so what only that reply said is not told
    await t.play.beforeGeneration('regenerate');
    assert.deepEqual(t.play.current().strangers, [{ name: 'Guard', color: '#22aa66' }]);
    await t.play.beforeGeneration('normal');
    assert.equal(t.play.current().strangers.length, 2);

    // by colour alone there are no names to list; by name nothing of colours is worked out at all
    await t.play.setMarking('colours');
    assert.deepEqual([t.play.current().present.map(c => c.name), t.play.current().strangers], [['Mara'], []]);
    assert.match(t.speech(), /These colours are taken:\n- Jack: #[0-9a-f]{6}\n- Mara: #e0707c\nGive anyone else/);
    await t.play.setMarking('names');
    assert.deepEqual([t.play.current().present, t.play.current().strangers], [[], []]);
    assert.doesNotMatch(t.speech(), /colour/);
    await t.play.setMarking('both');
    assert.equal(t.play.current().strangers.length, 2, 'and back');
});

test('where nothing was chosen, a chapter is played with speakers marked both ways', async () => {
    const t = await setup(undefined);
    await t.play.sync();
    assert.equal(t.play.current().marking, 'both');
    assert.match(t.speech(), /^Mark who is speaking, by name and by colour\./);
    const kept = await setup('');
    await kept.play.sync();
    assert.equal(kept.play.current().marking, 'both', 'nothing saved is nothing chosen');
});
