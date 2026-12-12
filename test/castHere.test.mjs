/**
 * Who is in the scene (src/castHere.js): the narrator's hidden line, the
 * chat when there is none, and what the person asked for.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { listedIn, withoutLine, makeHereReader, broughtIn, hidden, shownAgain, emptyKept, voicedHere, arrivingNames, strangerKey, RECENT, MAX_LISTED } from '../src/castHere.js';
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

const read = (messages, more = {}) => makeHereReader()({ library, cast, players, messages, ...more });
const names = (list) => list.map(e => e.name);

test('the hidden line: names as written, the last one in a reply, and nobody', () => {
    assert.deepEqual(listedIn('Rain. <cast>Mara; Rook</cast>'), ['Mara', 'Rook']);
    assert.deepEqual(listedIn('<cast>Mara</cast> more <cast> Rook , "Guard" ; Mara (asleep)\nrook </cast>'), ['Rook', 'Guard', 'Mara']);
    assert.deepEqual(listedIn('Alone at last. <cast></cast>'), []);
    assert.deepEqual(listedIn('<cast>nobody</cast>'), []);
    assert.equal(listedIn('No line here.'), null);
    assert.equal(listedIn('Half written <cast>Mara; Ro'), null, 'a line still being written says nothing yet');
    assert.equal(listedIn(`<cast>${Array.from({ length: 40 }, (_, i) => `N${i}`).join(';')}</cast>`).length, MAX_LISTED);
});

test('the hidden line is taken out of a text, finished or not', () => {
    assert.equal(withoutLine('Rain falls. <cast>Mara</cast>'), 'Rain falls. ');
    assert.equal(withoutLine('Rain falls. <cast>Mara; Ro'), 'Rain falls. ');
    assert.equal(withoutLine('Rain falls. <cast'), 'Rain falls. ');
    assert.equal(withoutLine('A <castle> stands.'), 'A <castle> stands.');
});

test('the players are always here, first, even in an empty chat', () => {
    const list = read([]);
    assert.deepEqual(names(list.here), ['Jack']);
    assert.equal(list.here[0].player, true);
    assert.deepEqual(list.earlier, []);
});

test('the newest reply\'s line says who is here; those it leaves out were here earlier', () => {
    const list = read([
        reply(`${say('Mara', 'annoyance', 'Late.')} ${say('Rook', 'neutral', 'Very.')} <cast>Mara; Rook</cast>`),
        own('I shrug.'),
        reply(`Rook leaves. ${say('Mara', 'joy', 'Good.')} ${say('Guard', 'neutral', 'Halt.')} <cast>Mara; Guard</cast>`),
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

test('someone listed but silent is here; a player named in the line is not listed twice', () => {
    const list = read([reply('The room is quiet. <cast>Jack; Sable; The Fixer</cast>')]);
    assert.deepEqual(names(list.here), ['Jack', 'Mara', 'Sable']);
    assert.equal(list.here.filter(e => e.name === 'Jack').length, 1);
});

test('an empty line means only the players are here', () => {
    const list = read([reply(`${say('Mara', 'joy', 'Bye.')} <cast>Mara</cast>`), own('I leave.'), reply('The street is empty. <cast></cast>')]);
    assert.deepEqual(names(list.here), ['Jack']);
    assert.deepEqual(names(list.earlier), ['Mara']);
});

test('with no line, whoever spoke or was named in the last few messages is here', () => {
    const old = Array.from({ length: RECENT }, () => own('I wait.'));
    const list = read([
        reply(say('Sable', 'neutral', 'Long ago.')),
        ...old,
        reply(`Rook counts the door twice. ${say('Mara', 'amusement', 'Sable sent me.')}`),
    ]);
    assert.deepEqual(names(list.here), ['Jack', 'Mara', 'Rook'], 'Rook is named in the narration; Sable only inside what Mara says');
    assert.deepEqual(names(list.earlier), ['Sable']);
});

test('with no line, someone the player names is here', () => {
    const list = read([reply('Rain.'), own('I turn to Rook.')]);
    assert.deepEqual(names(list.here), ['Jack', 'Rook']);
});

test('a note that is never sent to the AI says nothing about the scene', () => {
    const list = read([note('Mara should be angry here.'), reply('Rain.')]);
    assert.deepEqual(names(list.here), ['Jack']);
});

test('while a reply is written: the last line stands, speakers join at once, and the one talking is marked', () => {
    const messages = [
        reply(`${say('Mara', 'neutral', 'Wait.')} <cast>Mara</cast>`),
        own('I wait.'),
        reply(`The door opens. ${say('Rook', 'neutral', 'That him?')} <say name="Mara" mood="amusement">"That's`),
    ];
    const list = read(messages, { busy: true });
    assert.deepEqual(names(list.here), ['Jack', 'Mara', 'Rook']);
    assert.deepEqual(list.here.filter(e => e.speaking).map(e => e.name), ['Mara']);
    assert.equal(list.here[1].mood, 'amusement');

    messages[2] = reply(`${messages[2].mes} him."</say> Rook grunts. <cast>Ro`);
    const later = read(messages, { busy: true });
    assert.deepEqual(names(later.here), ['Jack', 'Mara', 'Rook'], 'a half-written line changes nothing');
    assert.deepEqual(later.here.filter(e => e.speaking), [], 'narration has taken over');

    messages[2] = reply(`${messages[2].mes}ok</cast>`);
    const done = read(messages, { busy: false });
    assert.deepEqual(names(done.here), ['Jack', 'Rook'], 'the finished line is the narrator\'s word');
    assert.deepEqual(names(done.earlier), ['Mara']);
});

test('order: players, then the others by when the chapter first saw them', () => {
    const list = read([
        reply(`${say('Rook', 'neutral', 'First.')} <cast>Rook</cast>`),
        reply(`${say('Mara', 'neutral', 'Second.')} <cast>Mara; Rook</cast>`),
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
    const messages = [reply(`${say('Mara', 'neutral', 'Wait.')} <cast>Mara</cast>`)];
    const kept = broughtIn(emptyKept(), ids.sable, messages.length);
    let list = read(messages, { kept });
    assert.deepEqual(names(list.here), ['Jack', 'Mara', 'Sable']);
    assert.deepEqual(arrivingNames(list), ['Sable']);

    messages.push(own('I look up.'));
    assert.deepEqual(arrivingNames(read(messages, { kept })), ['Sable'], 'still arriving: no reply yet');

    messages.push(reply('The door ope'));
    assert.deepEqual(arrivingNames(read(messages, { kept, busy: true })), ['Sable'], 'the reply that brings them in is still being written');

    messages[2] = reply(`The door opens. ${say('Sable', 'neutral', 'Evening.')} <cast>Mara; Sable</cast>`);
    list = read(messages, { kept });
    assert.deepEqual(names(list.here), ['Jack', 'Mara', 'Sable']);
    assert.deepEqual(arrivingNames(list), [], 'the narrator has answered');

    messages[2] = reply('Nobody comes. <cast>Mara</cast>');
    list = read(messages, { kept });
    assert.deepEqual(names(list.here), ['Jack', 'Mara'], 'the narrator\'s line has the last word');
    assert.deepEqual(names(list.earlier), ['Sable']);
});

test('when the reply after an arrival is written again, they are arriving again', () => {
    const messages = [reply('Rain. <cast></cast>'), own('I wait.'), reply('Nobody comes. <cast></cast>')];
    const kept = broughtIn(emptyKept(), ids.sable, 1);
    assert.deepEqual(arrivingNames(read(messages, { kept })), []);
    assert.deepEqual(arrivingNames(read(messages, { kept, redo: true })), ['Sable']);
});

test('with no lines at all, someone brought in stays for the last few messages', () => {
    const messages = [reply('Rain.'), own('I wait.'), reply('More rain.')];
    const kept = broughtIn(emptyKept(), ids.sable, 1);
    assert.deepEqual(names(read(messages, { kept }).here), ['Jack', 'Sable']);
    for (let i = 0; i < RECENT; i++) messages.push(own('I wait.'));
    assert.deepEqual(names(read(messages, { kept }).here), ['Jack']);
    assert.deepEqual(names(read(messages, { kept }).earlier), ['Sable']);
});

test('someone hidden is shown nowhere but in the hidden list, and can be shown again', () => {
    const messages = [reply(`${say('Mara', 'neutral', 'Hm.')} ${say('Guard', 'neutral', 'Halt.')} <cast>Mara; Guard; Rook</cast>`)];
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
    const list = read([reply(`${say('Guard', 'neutral', 'Halt.')} <cast>Mara; Guard; Eli Vega</cast>`)]);
    assert.deepEqual(voicedHere(list).map(c => c.name).sort(), ['Eli Vega', 'Mara'], 'a player character who is not played in this chapter is voiced by the narrator');
    assert.deepEqual(voicedHere(null), []);
});

test('a long chat is read once: only new or changed messages are read again', () => {
    const reader = makeHereReader();
    const messages = Array.from({ length: 400 }, (_, i) => reply(`${say(i % 2 ? 'Mara' : 'Rook', 'neutral', `Line ${i}.`)} <cast>Mara; Rook</cast>`));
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
    messages[399].mes = `${say('Sable', 'neutral', 'New.')} <cast>Sable</cast>`;
    assert.deepEqual(names(ask().here), ['Jack', 'Sable']);
});
