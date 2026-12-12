/**
 * Who is in the scene (src/castHere.js): the narrator's scene block, the
 * chat when there is none, and what the person asked for.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { listedIn, makeHereReader, broughtIn, hidden, shownAgain, emptyKept, voicedHere, arrivingNames, strangerKey, RECENT, MAX_LISTED } from '../src/castHere.js';
import { makeCast } from '../src/cast.js';
import { normalizeLibrary } from '../src/library.js';
import { normalizeChapter } from '../src/model.js';

const ids = { jack: 'char_jack000001', mara: 'char_mara000001', rook: 'char_rook000001', sable: 'char_sable00001', eli: 'char_eli0000001' };
const library = normalizeLibrary({ characters: [
    { id: ids.jack, kind: 'player', name: 'Jack', color: '#7fb4ff' },
    { id: ids.eli, kind: 'player', name: 'Eli Vega' },
    { id: ids.mara, kind: 'npc', name: 'Mara', aliases: ['The Fixer'], color: '#e0707c' },
    { id: ids.rook, kind: 'npc', name: 'Rook', color: '#cfae3c' },
    { id: ids.sable, kind: 'npc', name: 'Sable' },
] });
const of = (id) => library.characters.find(c => c.id === id);
const players = [of(ids.jack)];
const cast = makeCast(library, players, library.characters);

const say = (name, mood, line) => `<say name="${name}" mood="${mood}">"${line}"</say>`;
const reply = (mes) => ({ name: 'Narrator', is_user: false, is_system: false, mes });
const own = (mes) => ({ name: 'Jack', is_user: true, is_system: false, mes });
const note = (mes) => ({ name: 'Note', is_user: false, is_system: true, mes });

/** A scene block that only says who is here. */
const here = (...who) => `<scene>Cast: ${who.length ? who.join('; ') : 'none'}</scene>`;

const read = (messages, more = {}) => makeHereReader()({ library, cast, players, messages, ...more });
const names = (list) => list.map(e => e.name);

test('the scene block: names as written, the last block in a reply, and nobody', () => {
    assert.deepEqual(listedIn(`Rain. ${here('Mara', 'Rook')}`), ['Mara', 'Rook']);
    assert.deepEqual(listedIn(`${here('Mara')} more <scene>\nCast: Rook , "Guard" ; Mara (asleep); rook\n</scene>`), ['Rook', 'Guard', 'Mara']);
    assert.deepEqual(listedIn('Rain.\n<scene>\nTime: noon\nCast:\n- Mara | Mood: wary\n- Rook\n</scene>'), ['Mara', 'Rook']);
    assert.deepEqual(listedIn(`Alone at last. ${here()}`), []);
    assert.deepEqual(listedIn('<scene>Cast: nobody</scene>'), []);
    assert.equal(listedIn('No block here.'), null);
    assert.equal(listedIn('<scene>Time: noon</scene>'), null, 'a block that leaves the cast out doesn\'t say');
    assert.equal(listedIn(`<scene>Cast: ${Array.from({ length: 40 }, (_, i) => `N${i}`).join(';')}</scene>`).length, MAX_LISTED);
});

test('the players are always here, first, even in an empty chat', () => {
    const list = read([]);
    assert.deepEqual(names(list.here), ['Jack']);
    assert.equal(list.here[0].player, true);
    assert.deepEqual(list.earlier, []);
});

test('the newest reply\'s block says who is here; those it leaves out were here earlier', () => {
    const list = read([
        reply(`${say('Mara', 'annoyance', 'Late.')} ${say('Rook', 'neutral', 'Very.')} <scene>Cast: Mara; Rook</scene>`),
        own('I shrug.'),
        reply(`Rook leaves. ${say('Mara', 'joy', 'Good.')} ${say('Guard', 'neutral', 'Halt.')} <scene>Cast: Mara; Guard</scene>`),
    ]);
    assert.deepEqual(names(list.here), ['Jack', 'Mara', 'Guard']);
    assert.deepEqual(names(list.earlier), ['Rook']);
    const mara = list.here[1];
    assert.equal(mara.id, ids.mara);
    assert.equal(mara.character, of(ids.mara));
    assert.equal(mara.mood, 'joy', 'their latest mood');
    const guard = list.here[2];
    assert.equal(guard.character, null, 'someone the library does not know has no character');
    assert.equal(guard.key, strangerKey('Guard'));
    assert.equal(guard.id, '');
});

test('someone listed but silent is here; a player named in the block is not listed twice', () => {
    const list = read([reply('The room is quiet. <scene>Cast: Jack; Sable; The Fixer</scene>')]);
    assert.deepEqual(names(list.here), ['Jack', 'Sable', 'Mara'], 'in the order the block lists them; "The Fixer" is Mara');
    assert.equal(list.here.filter(e => e.name === 'Jack').length, 1);
});

test('"Cast: none" means only the players are here', () => {
    const list = read([reply(`${say('Mara', 'joy', 'Bye.')} <scene>Cast: Mara</scene>`), own('I leave.'), reply('The street is empty. <scene>Cast: none</scene>')]);
    assert.deepEqual(names(list.here), ['Jack']);
    assert.deepEqual(names(list.earlier), ['Mara']);
});

test('with no block, whoever spoke or was named in the last few messages is here', () => {
    const old = Array.from({ length: RECENT }, () => own('I wait.'));
    const list = read([
        reply(say('Sable', 'neutral', 'Long ago.')),
        ...old,
        reply(`Rook counts the door twice. ${say('Mara', 'amusement', 'Sable sent me.')}`),
    ]);
    assert.deepEqual(names(list.here), ['Jack', 'Mara', 'Rook'], 'Rook is named in the narration; Sable only inside what Mara says');
    assert.deepEqual(names(list.earlier), ['Sable']);
});

test('with no block, someone the player names is here', () => {
    const list = read([reply('Rain.'), own('I turn to Rook.')]);
    assert.deepEqual(names(list.here), ['Jack', 'Rook']);
});

test('a note that is never sent to the AI says nothing about the scene', () => {
    const list = read([note('Mara should be angry here.'), reply('Rain.')]);
    assert.deepEqual(names(list.here), ['Jack']);
});

test('while a reply is written: the last block stands, speakers join at once, and the one talking is marked', () => {
    const messages = [
        reply(`${say('Mara', 'neutral', 'Wait.')} <scene>Cast: Mara</scene>`),
        own('I wait.'),
        reply(`The door opens. ${say('Rook', 'neutral', 'That him?')} <say name="Mara" mood="amusement">"That's`),
    ];
    const list = read(messages, { busy: true });
    assert.deepEqual(names(list.here), ['Jack', 'Mara', 'Rook']);
    assert.deepEqual(list.here.filter(e => e.speaking).map(e => e.name), ['Mara']);
    assert.equal(list.here[1].mood, 'amusement');

    messages[2] = reply(`${messages[2].mes} him."</say> Rook grunts. <scene>Cast: Ro`);
    const later = read(messages, { busy: true });
    assert.deepEqual(names(later.here), ['Jack', 'Mara', 'Rook'], 'a half-written line changes nothing');
    assert.deepEqual(later.here.filter(e => e.speaking), [], 'narration has taken over');

    messages[2] = reply(`${messages[2].mes}ok</scene>`);
    const done = read(messages, { busy: false });
    assert.deepEqual(names(done.here), ['Jack', 'Rook'], 'the finished block is the narrator\'s word');
    assert.deepEqual(names(done.earlier), ['Mara']);
});

test('order: players, then the others by when the chapter first saw them', () => {
    const list = read([
        reply(`${say('Rook', 'neutral', 'First.')} <scene>Cast: Rook</scene>`),
        reply(`${say('Mara', 'neutral', 'Second.')} <scene>Cast: Mara; Rook</scene>`),
    ]);
    assert.deepEqual(names(list.here), ['Jack', 'Rook', 'Mara']);
});

test('a speaker marked by colour alone is found by their colour; an unknown colour is nobody', () => {
    const list = read([reply('<font color=#cfae3c>"Twice."</font> <font color=#123456>"Who?"</font>')]);
    assert.deepEqual(names(list.here), ['Jack', 'Rook']);
});

test('a line in a say tag named Narrator is not a character', () => {
    const list = read([reply(say('Narrator', 'neutral', 'It rains.'))]);
    assert.deepEqual(names(list.here), ['Jack']);
});

test('someone brought in is here, arriving, until the narrator has answered', () => {
    const messages = [reply(`${say('Mara', 'neutral', 'Wait.')} <scene>Cast: Mara</scene>`)];
    const kept = broughtIn(emptyKept(), ids.sable, messages.length);
    let list = read(messages, { kept });
    assert.deepEqual(names(list.here), ['Jack', 'Mara', 'Sable']);
    assert.deepEqual(arrivingNames(list), ['Sable']);

    messages.push(own('I look up.'));
    assert.deepEqual(arrivingNames(read(messages, { kept })), ['Sable'], 'still arriving: no reply yet');

    messages.push(reply('The door ope'));
    assert.deepEqual(arrivingNames(read(messages, { kept, busy: true })), ['Sable'], 'the reply that brings them in is still being written');

    messages[2] = reply(`The door opens. ${say('Sable', 'neutral', 'Evening.')} <scene>Cast: Mara; Sable</scene>`);
    list = read(messages, { kept });
    assert.deepEqual(names(list.here), ['Jack', 'Mara', 'Sable']);
    assert.deepEqual(arrivingNames(list), [], 'the narrator has answered');

    messages[2] = reply('Nobody comes. <scene>Cast: Mara</scene>');
    list = read(messages, { kept });
    assert.deepEqual(names(list.here), ['Jack', 'Mara'], 'the narrator\'s block has the last word');
    assert.deepEqual(names(list.earlier), ['Sable']);
});

test('when the reply after an arrival is written again, they are arriving again', () => {
    const messages = [reply('Rain. <scene>Cast: none</scene>'), own('I wait.'), reply('Nobody comes. <scene>Cast: none</scene>')];
    const kept = broughtIn(emptyKept(), ids.sable, 1);
    assert.deepEqual(arrivingNames(read(messages, { kept })), []);
    assert.deepEqual(arrivingNames(read(messages, { kept, redo: true })), ['Sable']);
});

test('with no blocks at all, someone brought in stays for the last few messages', () => {
    const messages = [reply('Rain.'), own('I wait.'), reply('More rain.')];
    const kept = broughtIn(emptyKept(), ids.sable, 1);
    assert.deepEqual(names(read(messages, { kept }).here), ['Jack', 'Sable']);
    for (let i = 0; i < RECENT; i++) messages.push(own('I wait.'));
    assert.deepEqual(names(read(messages, { kept }).here), ['Jack']);
    assert.deepEqual(names(read(messages, { kept }).earlier), ['Sable']);
});

test('someone hidden is shown nowhere but in the hidden list, and can be shown again', () => {
    const messages = [reply(`${say('Mara', 'neutral', 'Hm.')} ${say('Guard', 'neutral', 'Halt.')} <scene>Cast: Mara; Guard; Rook</scene>`)];
    let kept = hidden(hidden(emptyKept(), ids.mara), strangerKey('Guard'));
    let list = read(messages, { kept });
    assert.deepEqual(names(list.here), ['Jack', 'Rook']);
    assert.deepEqual(names(list.earlier), []);
    assert.deepEqual(names(list.hidden), ['Guard', 'Mara']);
    kept = shownAgain(kept, ids.mara);
    list = read(messages, { kept });
    assert.deepEqual(names(list.here), ['Jack', 'Mara', 'Rook']);
    assert.deepEqual(names(list.hidden), ['Guard']);
});

test('bringing someone in un-hides them, and hiding someone takes them out of those brought in', () => {
    let kept = hidden(emptyKept(), ids.sable);
    kept = broughtIn(kept, ids.sable, 4);
    assert.deepEqual(kept, { in: [{ id: ids.sable, at: 4 }], out: [] });
    kept = hidden(kept, ids.sable);
    assert.deepEqual(kept, { in: [], out: [ids.sable] });
});

test('a chapter keeps what was asked, and drops anything malformed', () => {
    const ch = normalizeChapter({ id: 'ch_abcd123456', cast: { in: [{ id: ids.sable, at: 3 }, { id: 'nope', at: 1 }, { id: ids.rook, at: -2 }, { id: ids.sable, at: 9 }], out: [ids.mara, '~guard', 'guard', 7, '~'] } });
    assert.deepEqual(ch.cast, { in: [{ id: ids.rook, at: 0 }, { id: ids.sable, at: 9 }], out: [ids.mara, '~guard'] });
    assert.deepEqual(normalizeChapter({ id: 'ch_abcd123456' }).cast, { in: [], out: [] });
});

test('the characters the narrator voices: everyone here the library knows, players left out', () => {
    const list = read([reply(`${say('Guard', 'neutral', 'Halt.')} <scene>Cast: Mara; Guard; Eli Vega</scene>`)]);
    assert.deepEqual(voicedHere(list).map(c => c.name).sort(), ['Eli Vega', 'Mara'], 'a player character who is not played in this chapter is voiced by the narrator');
    assert.deepEqual(voicedHere(null), []);
});

test('a long chat is read once: only new or changed messages are read again', () => {
    const reader = makeHereReader();
    const messages = Array.from({ length: 400 }, (_, i) => reply(`${say(i % 2 ? 'Mara' : 'Rook', 'neutral', `Line ${i}.`)} <scene>Cast: Mara; Rook</scene>`));
    let reads = 0;
    for (const m of messages) {
        let text = m.mes;
        Object.defineProperty(m, 'mes', { get() { reads++; return text; }, set(v) { text = v; } });
    }
    const ask = () => reader({ library, cast, players, messages });
    ask();
    const first = reads;
    ask();
    assert.ok(reads - first < first, 'the second look reads less than the first');
    messages[399].mes = `${say('Sable', 'neutral', 'New.')} <scene>Cast: Sable</scene>`;
    assert.deepEqual(names(ask().here), ['Jack', 'Sable']);
});

test('with no block, a name counts only with its capital: "I hope so" is not Hope', () => {
    const lib = normalizeLibrary({ characters: [{ id: ids.jack, kind: 'player', name: 'Jack' }, { id: ids.sable, kind: 'npc', name: 'Hope' }] });
    const me = [lib.characters[0]];
    const ask = (messages) => makeHereReader()({ library: lib, cast: makeCast(lib, me, lib.characters), players: me, messages });
    assert.deepEqual(names(ask([reply('Rain.'), own('I hope so.')]).here), ['Jack']);
    assert.deepEqual(names(ask([reply('Rain.'), own('I look for Hope.')]).here), ['Jack', 'Hope']);
});

test('what the blocks say of someone is kept field by field, the newest word on each', () => {
    const list = read([
        reply('Rain.\n<scene>\nCast:\n- Mara | Mood: wary | Doing: checking the time | Wearing: grey coat\n- Rook | Doing: blocking the door\n</scene>'),
        own('I nod.'),
        reply('She smiles.\n<scene>\nCast:\n- Mara | Mood: amused | Doing: counting the money\n- Rook\n</scene>'),
    ]);
    assert.deepEqual(list.here[1].details, { mood: 'amused', doing: 'counting the money', wearing: 'grey coat' }, 'the coat is still on though the newest block left it out');
    assert.deepEqual(list.here[2].details, { doing: 'blocking the door' });
    assert.deepEqual(list.here[0].details, {}, 'nothing is tracked of a player');
});

test('the scene\'s own facts are kept the same way, and the newest reply need not repeat them', () => {
    const list = read([
        reply(`Rain.\n<scene>\nTime: 9:40 PM\nWeather: Heavy rain\nPlace: Kessler overpass\n${'Cast: Mara'}\n</scene>`),
        own('We go in.'),
        reply('Inside.\n<scene>\nTime: 9:55 PM\nPlace: The back room\nCast: Mara; Sable\n</scene>'),
        own('I sit.'),
        reply('A reply with no block at all.'),
    ]);
    assert.deepEqual(list.scene, { time: '9:55 PM', weather: 'Heavy rain', place: 'The back room' });
    assert.deepEqual(read([reply('Rain.')]).scene, {});
});

test('a mood from the block shows when they did not speak with one in that reply; a spoken mood stands', () => {
    const silent = read([reply('Mara waits.\n<scene>\nCast:\n- Mara | Mood: anger\n</scene>')]);
    assert.equal(silent.here[1].mood, 'anger');
    const spoke = read([reply(`${say('Mara', 'joy', 'At last.')}\n<scene>\nCast:\n- Mara | Mood: relieved\n</scene>`)]);
    assert.equal(spoke.here[1].mood, 'joy', 'the mood of the say tag picks the picture');
    assert.equal(spoke.here[1].details.mood, 'relieved', 'and the block\'s word is still kept');
});

test('someone hidden from Cast View is still voiced while the story has them here', () => {
    const messages = [reply(`${say('Mara', 'neutral', 'Hm.')} ${here('Mara', 'Rook')}`)];
    const list = read(messages, { kept: hidden(emptyKept(), ids.mara) });
    assert.deepEqual(names(list.here), ['Jack', 'Rook']);
    assert.deepEqual(voicedHere(list).map(c => c.name).sort(), ['Mara', 'Rook']);
    messages.push(own('I wait.'), reply(`Mara leaves. ${here('Rook')}`));
    assert.deepEqual(voicedHere(read(messages, { kept: hidden(emptyKept(), ids.mara) })).map(c => c.name), ['Rook'], 'once she has left she is not');
});

test('the characters the narrator voices come whoever was last heard of first', () => {
    const list = read([
        reply(`${say('Rook', 'neutral', 'First.')} ${here('Rook', 'Mara')}`),
        own('And?'),
        reply(`${say('Sable', 'neutral', 'Last.')}`),
    ], { busy: true });
    assert.deepEqual(voicedHere(list).map(c => c.name), ['Sable', 'Rook', 'Mara']);
});
