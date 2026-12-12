import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
    STASH, MAX_APPLIED, normalizeItemPrefs, slotsOf, matchStack, emptyItems, normalizeItems, stacksOf, totalOf,
    applyChange, revertChange, reconcile, forgetChapter, putItem, setItem, removeItem, moveItem, makeHolderFinder,
} from '../src/items.js';

const CAMPAIGN = 'c_campaign01';
const CHAPTER = 'ch_chapter001';
const JACK = 'char_jack000001';
const ELI = 'char_eli0000001';
const players = [{ id: JACK, name: 'Jack Mercer', aliases: ['Jackie'] }, { id: ELI, name: 'Eli Vega', aliases: [] }];
const opt = (extra = {}) => ({ holderOf: makeHolderFinder(players), slotsOf: () => 16, now: 1000, ...extra });
const names = (state, holder) => stacksOf(state, holder).map(s => `${s.count} ${s.name}`);
const change = (who, sign, count, name, note = '') => ({ who, sign, count, name, note });
const reply = (at, sig, ...changes) => ({ at, sig, changes });

/** The items after a chat that says these things, starting from nothing. */
function after(...said) {
    return reconcile(emptyItems(CAMPAIGN), CHAPTER, said, opt()).state;
}

test('settings: on by default, and only the sizes on offer', () => {
    assert.deepEqual(normalizeItemPrefs(undefined), { on: true, narrator: true, notices: true, packSlots: 16, stashSlots: 8 });
    assert.deepEqual(normalizeItemPrefs({ on: false, narrator: false, notices: false, packSlots: 24, stashSlots: 4 }), { on: false, narrator: false, notices: false, packSlots: 24, stashSlots: 4 });
    assert.equal(normalizeItemPrefs({ packSlots: 17 }).packSlots, 16);
    assert.equal(slotsOf(normalizeItemPrefs({}), STASH), 8);
    assert.equal(slotsOf(normalizeItemPrefs({}), JACK), 16);
});

test('a loosely written name finds its stack, and never guesses between two', () => {
    const stacks = [{ id: 'it_a000', name: 'Silver coins', count: 30 }, { id: 'it_b000', name: 'Pack of cigarettes', count: 1 }, { id: 'it_c000', name: 'Iron key', count: 1 }, { id: 'it_d000', name: 'Brass key', count: 1 }, { id: 'it_e000', name: 'Torches', count: 3 }];
    assert.equal(matchStack(stacks, 'silver coins').stack.id, 'it_a000');
    assert.equal(matchStack(stacks, 'Silver Coin').stack.id, 'it_a000', 'singular for plural');
    assert.equal(matchStack(stacks, 'torch').stack.id, 'it_e000');
    assert.equal(matchStack(stacks, 'silver').stack.id, 'it_a000', 'one of its words');
    assert.equal(matchStack(stacks, 'cigarettes').stack.id, 'it_b000');
    assert.equal(matchStack(stacks, 'the iron key').stack.id, 'it_c000');
    assert.equal(matchStack(stacks, 'cig').stack.id, 'it_b000', 'the start of a word');
    assert.deepEqual(matchStack(stacks, 'key').many, ['Iron key', 'Brass key'], 'two keys: neither is taken');
    assert.equal(matchStack(stacks, 'rope'), null);
    assert.equal(matchStack(stacks, 'ke'), null, 'two letters are too few to go by');
});

test('adding joins the stack of its kind; a new kind takes a box, and a full holder refuses it', () => {
    let s = emptyItems(CAMPAIGN);
    let r = applyChange(s, { holder: JACK, sign: 1, count: 2, name: 'Torch', note: 'pitch-soaked' }, 2);
    assert.equal(r.done.delta, 2);
    r = applyChange(r.state, { holder: JACK, sign: 1, count: 1, name: 'torches' }, 2);
    assert.deepEqual(names(r.state, JACK), ['3 Torch']);
    assert.equal(stacksOf(r.state, JACK)[0].note, 'pitch-soaked');
    r = applyChange(r.state, { holder: JACK, sign: 1, count: 1, name: 'Rope' }, 2);
    assert.deepEqual(names(r.state, JACK), ['3 Torch', '1 Rope']);
    const full = applyChange(r.state, { holder: JACK, sign: 1, count: 1, name: 'Lantern' }, 2);
    assert.equal(full.refused, 'full');
    assert.equal(full.state, r.state, 'nothing changed');
    assert.equal(applyChange(r.state, { holder: JACK, sign: 1, count: 5, name: 'rope' }, 2).done.delta, 5, 'a kind already held still fits');
    assert.equal(totalOf(r.state, JACK), 4);
});

test('taking away: as many as there are at most, the stack gone at none, nothing for a name not held', () => {
    const s = after(reply(1, 'a', change('Jack', 1, 3, 'Torch'), change('Jack', 1, 1, 'Iron key'), change('Jack', 1, 1, 'Brass key')));
    let r = applyChange(s, { holder: JACK, sign: -1, count: 2, name: 'torches' }, 16);
    assert.deepEqual(names(r.state, JACK), ['1 Torch', '1 Iron key', '1 Brass key']);
    assert.equal(r.done.delta, -2);
    r = applyChange(r.state, { holder: JACK, sign: -1, count: 5, name: 'torch' }, 16);
    assert.equal(r.done.delta, -1, 'only one was left');
    assert.deepEqual(names(r.state, JACK), ['1 Iron key', '1 Brass key']);
    assert.equal(applyChange(r.state, { holder: JACK, sign: -1, count: 1, name: 'rope' }, 16).refused, 'missing');
    const unclear = applyChange(r.state, { holder: JACK, sign: -1, count: 1, name: 'key' }, 16);
    assert.equal(unclear.refused, 'unclear');
    assert.deepEqual(unclear.many, ['Iron key', 'Brass key']);
});

test('taking a change back gives up only its own share', () => {
    let s = emptyItems(CAMPAIGN);
    const add = applyChange(s, { holder: JACK, sign: 1, count: 2, name: 'Torch' }, 16);
    s = setItem(add.state, JACK, add.done.item, { count: 1 });    // the player used one by hand
    assert.deepEqual(names(revertChange(s, add.done), JACK), [], 'the other one goes, and no more');

    const five = applyChange(emptyItems(CAMPAIGN), { holder: JACK, sign: 1, count: 5, name: 'Arrow' }, 16);
    const plus = applyChange(five.state, { holder: JACK, sign: 1, count: 3, name: 'arrows' }, 16);
    assert.deepEqual(names(revertChange(plus.state, plus.done), JACK), ['5 Arrow']);
});

test('taking a removal back returns the item to its old box, with its note and symbol', () => {
    let s = after(reply(1, 'a', change('Jack', 1, 1, 'Rope'), change('Jack', 1, 1, 'Iron key', 'opens the cellar'), change('Jack', 1, 1, 'Lantern')));
    const key = stacksOf(s, JACK)[1];
    s = setItem(s, JACK, key.id, { icon: 'key' });
    const gone = applyChange(s, { holder: JACK, sign: -1, count: 1, name: 'iron key' }, 16);
    assert.deepEqual(names(gone.state, JACK), ['1 Rope', '1 Lantern']);
    const back = revertChange(gone.state, gone.done);
    assert.deepEqual(names(back, JACK), ['1 Rope', '1 Iron key', '1 Lantern']);
    assert.deepEqual({ ...stacksOf(back, JACK)[1] }, { id: key.id, name: 'Iron key', count: 1, note: 'opens the cellar', icon: 'key' });
});

test('the chat is the record: a reply\'s changes are made once, however often it is looked at', () => {
    const said = [reply(1, 'Jack +1 iron key', change('Jack', 1, 1, 'Iron key')), reply(3, 'party +30 silver', change('party', 1, 30, 'Silver coins'))];
    const first = reconcile(emptyItems(CAMPAIGN), CHAPTER, said, opt());
    assert.equal(first.changed, true);
    assert.deepEqual(first.events.map(e => [e.kind, e.holder, e.name, e.delta]), [['done', JACK, 'Iron key', 1], ['done', STASH, 'Silver coins', 30]]);
    assert.deepEqual(names(first.state, JACK), ['1 Iron key']);
    assert.deepEqual(names(first.state, STASH), ['30 Silver coins']);
    const again = reconcile(first.state, CHAPTER, said, opt());
    assert.equal(again.changed, false);
    assert.equal(again.state, first.state);
    assert.equal(first.state.log.length, 2);
});

test('a reply that was deleted, swiped away or edited has its changes taken back', () => {
    const one = reply(1, 'Jack +2 torch', change('Jack', 1, 2, 'Torch'));
    const two = reply(3, 'Jack -1 torch; Jack +1 rope', change('Jack', -1, 1, 'torch'), change('Jack', 1, 1, 'Rope'));
    const s = after(one, two);
    assert.deepEqual(names(s, JACK), ['1 Torch', '1 Rope']);

    const deleted = reconcile(s, CHAPTER, [one], opt());
    assert.deepEqual(names(deleted.state, JACK), ['2 Torch']);
    assert.deepEqual(deleted.events.map(e => [e.kind, e.name, e.delta]), [['back', 'Rope', 1], ['back', 'Torch', -1]], 'newest first');

    const edited = reconcile(s, CHAPTER, [one, reply(3, 'Jack +1 lantern', change('Jack', 1, 1, 'Lantern'))], opt());
    assert.deepEqual(names(edited.state, JACK), ['2 Torch', '1 Lantern']);

    const none = reconcile(s, CHAPTER, [], opt());
    assert.deepEqual(names(none.state, JACK), []);
    assert.equal(none.state.applied.length, 0);
});

test('a reply that only moved in the chat is the same reply', () => {
    const one = reply(1, 'Jack +2 torch', change('Jack', 1, 2, 'Torch'));
    const two = reply(5, 'Jack +1 rope', change('Jack', 1, 1, 'Rope'));
    const s = after(one, two);
    // A message before the second reply was deleted: it is at 4 now.
    const moved = reconcile(s, CHAPTER, [one, { ...two, at: 4 }], opt());
    assert.equal(moved.events.length, 0);
    assert.deepEqual(names(moved.state, JACK), ['2 Torch', '1 Rope']);
    assert.deepEqual(moved.state.applied.map(a => a.at), [1, 4]);
    assert.equal(reconcile(moved.state, CHAPTER, [one, { ...two, at: 4 }], opt()).changed, false);
});

test('two replies that say the same thing are two changes', () => {
    const a = reply(1, 'Jack +1 arrow', change('Jack', 1, 1, 'Arrow'));
    const b = reply(3, 'Jack +1 arrow', change('Jack', 1, 1, 'Arrow'));
    const s = after(a, b);
    assert.deepEqual(names(s, JACK), ['2 Arrow']);
    const one = reconcile(s, CHAPTER, [a], opt());
    assert.deepEqual(names(one.state, JACK), ['1 Arrow']);
});

test('a change the items can\'t take is said once and not asked again', () => {
    const said = [reply(1, 'x', change('Jack', -1, 1, 'rope'), change('Mara', 1, 1, 'Dagger'), change('Jack', 1, 1, 'Coin'))];
    const first = reconcile(emptyItems(CAMPAIGN), CHAPTER, said, opt());
    assert.deepEqual(first.events.map(e => [e.kind, e.why, e.name]), [['refused', 'missing', 'rope'], ['refused', 'who', 'Dagger'], ['done', '', 'Coin']]);
    assert.equal(first.events[1].who, 'Mara');
    assert.deepEqual(names(first.state, JACK), ['1 Coin']);
    assert.equal(reconcile(first.state, CHAPTER, said, opt()).changed, false);

    const allRefused = [reply(1, 'y', change('Mara', 1, 1, 'Dagger'))];
    const r = reconcile(emptyItems(CAMPAIGN), CHAPTER, allRefused, opt());
    assert.equal(r.changed, true);
    assert.equal(reconcile(r.state, CHAPTER, allRefused, opt()).changed, false, 'kept on the list though nothing was made');
});

test('a full pack refuses a new kind, and the refusal names why', () => {
    const said = [reply(1, 'x', change('Jack', 1, 1, 'Rope'), change('Jack', 1, 1, 'Lantern'), change('Jack', 1, 2, 'rope'))];
    const r = reconcile(emptyItems(CAMPAIGN), CHAPTER, said, opt({ slotsOf: () => 1 }));
    assert.deepEqual(r.events.map(e => [e.kind, e.why]), [['done', ''], ['refused', 'full'], ['done', '']]);
    assert.deepEqual(names(r.state, JACK), ['3 Rope']);
});

test('a reply still being written is left as the list has it', () => {
    const one = reply(1, 'Jack +2 torch', change('Jack', 1, 2, 'Torch'));
    const s = after(one);
    // The reply at 1 is being carried on: whatever it reads as right now, nothing moves.
    const writing = reconcile(s, CHAPTER, [reply(1, 'Jack +2 tor', change('Jack', 1, 2, 'tor'))], opt({ hold: 1 }));
    assert.equal(writing.changed, false);
    const fresh = reconcile(s, CHAPTER, [one, reply(3, 'Jack +1 ro', change('Jack', 1, 1, 'ro'))], opt({ hold: 3 }));
    assert.equal(fresh.changed, false, 'a new reply is not read until it is whole');
    const whole = reconcile(s, CHAPTER, [one, reply(3, 'Jack +1 rope', change('Jack', 1, 1, 'Rope'))], opt());
    assert.deepEqual(names(whole.state, JACK), ['2 Torch', '1 Rope']);
});

test('chapters of one campaign share the packs and keep their own lists', () => {
    const other = 'ch_chapter002';
    const s = after(reply(1, 'Jack +1 rope', change('Jack', 1, 1, 'Rope')));
    const next = reconcile(s, other, [reply(1, 'Jack +1 lantern', change('Jack', 1, 1, 'Lantern'))], opt());
    assert.deepEqual(names(next.state, JACK), ['1 Rope', '1 Lantern']);
    // The second chapter's chat is emptied: only its own change goes back.
    const emptied = reconcile(next.state, other, [], opt());
    assert.deepEqual(names(emptied.state, JACK), ['1 Rope']);
    assert.equal(emptied.state.applied.length, 1);
    // A deleted chapter leaves what it changed.
    const forgotten = forgetChapter(next.state, other);
    assert.deepEqual(names(forgotten, JACK), ['1 Rope', '1 Lantern']);
    assert.deepEqual(forgotten.applied.map(a => a.chapter), [CHAPTER]);
    assert.equal(forgetChapter(forgotten, other), forgotten);
});

test('a very long chapter settles its oldest changes', () => {
    const said = [];
    for (let i = 0; i < MAX_APPLIED + 1; i++) said.push(reply(i * 2 + 1, `Jack +1 coin ${i}`, change('Jack', 1, 1, 'Coin')));
    const r = reconcile(emptyItems(CAMPAIGN), CHAPTER, said, opt());
    assert.equal(totalOf(r.state, JACK), MAX_APPLIED + 1);
    assert.ok(r.state.applied.length < MAX_APPLIED);
    assert.ok(r.state.settled[CHAPTER] > 0);
    assert.equal(reconcile(r.state, CHAPTER, said, opt()).changed, false, 'the settled ones are not made twice');
    const cleared = reconcile(r.state, CHAPTER, [], opt());
    assert.equal(totalOf(cleared.state, JACK), r.state.settled[CHAPTER] > 0 ? MAX_APPLIED + 1 - cleared.events.length : 0);
    assert.ok(totalOf(cleared.state, JACK) > 0, 'what was settled stays');
});

test('by hand: add, change, rename into another stack, remove', () => {
    let s = emptyItems(CAMPAIGN);
    let r = putItem(s, JACK, { name: '  Iron   key ', count: 1, note: 'cellar' }, 16, 5);
    assert.equal(r.item.name, 'Iron key');
    assert.equal(r.state.updatedAt, 5);
    r = putItem(r.state, JACK, { name: 'iron keys', count: 2 }, 16, 6);
    assert.deepEqual(names(r.state, JACK), ['3 Iron key']);
    assert.equal(putItem(r.state, JACK, { name: '   ' }, 16).refused, 'name');
    assert.equal(putItem(r.state, JACK, { name: 'Rope' }, 1).refused, 'full');
    assert.equal(putItem(r.state, 'someone', { name: 'Rope' }, 16).refused, 'name');
    s = putItem(r.state, JACK, { name: 'Rope', icon: 'rope' }, 16, 7).state;
    const [key, rope] = stacksOf(s, JACK);
    assert.equal(rope.icon, 'rope');
    s = setItem(s, JACK, key.id, { count: 7, note: 'attic', icon: 'key' });
    assert.deepEqual({ ...stacksOf(s, JACK)[0] }, { id: key.id, name: 'Iron key', count: 7, note: 'attic', icon: 'key' });
    assert.equal(setItem(s, JACK, key.id, { name: '' }), s, 'an empty name changes nothing');
    assert.equal(setItem(s, JACK, 'it_nothere0', { count: 2 }), s);
    const joined = setItem(s, JACK, rope.id, { name: 'iron key' });
    assert.deepEqual(names(joined, JACK), ['8 Iron key']);
    assert.deepEqual(names(removeItem(s, JACK, key.id), JACK), ['1 Rope']);
    assert.deepEqual(names(setItem(s, JACK, rope.id, { count: 0 }), JACK), ['7 Iron key']);
});

test('by hand: move some or all to another holder', () => {
    let s = putItem(emptyItems(CAMPAIGN), JACK, { name: 'Arrow', count: 10, note: 'barbed', icon: 'arrow' }, 16).state;
    const arrow = stacksOf(s, JACK)[0];
    let r = moveItem(s, JACK, arrow.id, STASH, 4, 8);
    assert.equal(r.moved, 4);
    assert.deepEqual(names(r.state, JACK), ['6 Arrow']);
    assert.deepEqual(names(r.state, STASH), ['4 Arrow']);
    assert.equal(stacksOf(r.state, STASH)[0].note, 'barbed');
    assert.equal(stacksOf(r.state, STASH)[0].icon, 'arrow');
    r = moveItem(r.state, JACK, arrow.id, STASH, 99, 8);
    assert.equal(r.moved, 6, 'no more than there are');
    assert.deepEqual(names(r.state, JACK), []);
    assert.deepEqual(names(r.state, STASH), ['10 Arrow']);
    assert.equal(r.state.packs[JACK], undefined, 'an empty pack is not kept');

    s = putItem(s, ELI, { name: 'Rope' }, 16).state;
    assert.equal(moveItem(s, JACK, arrow.id, ELI, 1, 1).refused, 'full');
    assert.equal(moveItem(s, JACK, arrow.id, JACK, 1, 16).refused, 'missing');
    assert.equal(moveItem(s, JACK, 'it_nothere0', ELI, 1, 16).refused, 'missing');
});

test('who a change is for', () => {
    const who = makeHolderFinder(players);
    assert.equal(who('Jack'), JACK);
    assert.equal(who('jack mercer'), JACK);
    assert.equal(who('Jackie'), JACK);
    assert.equal(who("Jack's pack"), JACK);
    assert.equal(who('Eli:'), ELI);
    assert.equal(who('to Eli'), ELI);
    assert.equal(who('party'), STASH);
    assert.equal(who('the party stash'), STASH);
    assert.equal(who('Shared'), STASH);
    assert.equal(who('Jack and Eli'), STASH, 'what they hold together');
    assert.equal(who('Mara'), null, 'not a player character');
    assert.equal(who(''), null, 'two players: nobody named is nobody');
    assert.equal(who('you'), null);

    const alone = makeHolderFinder([players[0]]);
    assert.equal(alone(''), JACK, 'one player: theirs');
    assert.equal(alone('you'), JACK);
    assert.equal(alone('pack'), JACK);
    assert.equal(alone('Mara'), null);
    assert.equal(alone('pouch'), STASH);

    const twins = makeHolderFinder([{ id: JACK, name: 'Jack Mercer' }, { id: ELI, name: 'Jack Vega' }]);
    assert.equal(twins('Jack Vega'), ELI);
    assert.equal(twins('Jack Mercer'), JACK);
    assert.equal(makeHolderFinder([])('Jack'), null);
    assert.equal(makeHolderFinder([])('party'), STASH);
});

test('a file is made safe when read', () => {
    assert.equal(normalizeItems(null, CAMPAIGN), null);
    assert.equal(normalizeItems({ id: 'c_another001' }, CAMPAIGN), null, 'another campaign\'s record');
    assert.equal(normalizeItems({}, 'nonsense'), null);
    const clean = normalizeItems({
        id: CAMPAIGN,
        packs: {
            [JACK]: [{ id: 'it_one0000001', name: 'Rope', count: 2 }, { id: 'it_one0000001', name: 'Lantern', count: 1 }, { name: 'rope', count: 1, note: 'frayed' }, { name: '', count: 3 }, { name: 'Ghost', count: 0 }, 'junk'],
            nobody: [{ name: 'Coin', count: 1 }],
            [ELI]: [],
        },
        stash: [{ name: 'Silver coins', count: 30.4, icon: 'coins', note: 'x'.repeat(500) }],
        applied: [{ chapter: CHAPTER, at: 3, sig: 's', done: [{ holder: JACK, item: 'it_one0000001', name: 'Rope', delta: 2, at: 0 }, { holder: 'x', name: 'y', delta: 1 }], when: 9 }, { chapter: 'bad', at: 1, sig: 's' }, { chapter: CHAPTER, at: -1, sig: 's' }],
        settled: { [CHAPTER]: 4, bad: 2 },
        log: [{ kind: 'done', name: 'Rope', delta: 2, holder: JACK, when: 9 }, { kind: 'nonsense', name: 'x' }],
        updatedAt: 12,
    }, CAMPAIGN);
    assert.deepEqual(names(clean, JACK), ['3 Rope', '1 Lantern']);
    assert.equal(stacksOf(clean, JACK)[0].note, 'frayed');
    assert.notEqual(stacksOf(clean, JACK)[1].id, 'it_one0000001', 'two stacks never share an id');
    assert.deepEqual(Object.keys(clean.packs), [JACK]);
    assert.equal(clean.stash[0].count, 30);
    assert.equal(clean.stash[0].note.length, 160);
    assert.equal(clean.applied.length, 1);
    assert.equal(clean.applied[0].done.length, 1);
    assert.deepEqual(clean.settled, { [CHAPTER]: 4 });
    assert.equal(clean.log.length, 1);
    assert.equal(clean.updatedAt, 12);
    assert.deepEqual(normalizeItems(JSON.parse(JSON.stringify(clean)), CAMPAIGN), clean, 'reading what was written changes nothing');
});
