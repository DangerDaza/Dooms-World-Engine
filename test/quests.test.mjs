/**
 * Quests, without a browser: the list a story keeps (ids, one main quest,
 * ended quests kept), what the narrator is told, the cut to a quest, and
 * what the narrator points out being offered and never applied by itself.
 * test/questScreens.test.mjs has the markup and the buttons;
 * test/quests.browser.test.mjs has them in a browser.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as Q from '../src/quests.js';
import * as M from '../src/model.js';
import { buildPrompts } from '../src/prompts.js';

const CH = 'ch_aaaa000001';
const CH2 = 'ch_bbbb000002';
let n = 0;
const id = () => `q_test${String(++n).padStart(6, '0')}`;
/** A list with the quests named, in order; a name starting with * is the main quest. */
function logOf(...titles) {
    let log = Q.emptyQuests();
    const ids = {};
    for (const t of titles) {
        const main = t.startsWith('*');
        const title = main ? t.slice(1) : t;
        const r = Q.addQuest(log, { id: id(), title, main }, 100);
        log = r.log;
        ids[title] = r.quest.id;
    }
    return { log, ids };
}
const titles = (list) => list.map(q => `${q.main ? '*' : ''}${q.title}`);
const reply = (mes) => ({ name: 'Narrator', is_user: false, is_system: false, mes });

// ─── The list ──────────────────────────────────────────────────────────────

test('quests: a story starts with none, and a file from before quests reads as none', () => {
    assert.deepEqual(Q.normalizeQuests(undefined), Q.emptyQuests());
    assert.deepEqual(Q.normalizeQuests('nonsense'), Q.emptyQuests());
    const story = M.normalizeStory({ id: 's_abcd000001', name: 'Jack', chapters: [] });
    assert.deepEqual(story.quests, Q.emptyQuests());
});

test('quests: every quest has its own id, and the same open title is never listed twice', () => {
    const { log, ids } = logOf('Find the courier', 'Pay Mara back');
    assert.equal(log.list.length, 2);
    assert.match(ids['Find the courier'], /^q_/);
    const again = Q.addQuest(log, { id: id(), title: '  find the COURIER. ' }, 200);
    assert.equal(again.added, false);
    assert.equal(again.quest.id, ids['Find the courier']);
    assert.equal(again.log, log);
    // no title, or an id that isn't one, adds nothing
    assert.equal(Q.addQuest(log, { id: id(), title: '   ' }).quest, null);
    assert.equal(Q.addQuest(log, { id: 'nope', title: 'Something' }).quest, null);
});

test('quests: one main quest at a time; making another the main quest makes the old one a side quest', () => {
    let { log, ids } = logOf('*Find the courier', 'Pay Mara back', 'Fix the bike');
    assert.deepEqual(titles(Q.openQuests(log)), ['*Find the courier', 'Pay Mara back', 'Fix the bike']);
    log = Q.setMain(log, ids['Fix the bike']);
    assert.deepEqual(titles(Q.openQuests(log)), ['*Fix the bike', 'Find the courier', 'Pay Mara back']);    // the main quest leads; the rest keep the order they were added in
    assert.equal(Q.mainQuest(log).id, ids['Fix the bike']);
    log = Q.setMain(log, ids['Fix the bike'], false);
    assert.equal(Q.mainQuest(log), null);
    // a new quest added as the main quest takes the place too
    const r = Q.addQuest(Q.setMain(log, ids['Pay Mara back']), { id: id(), title: 'Leave the city', main: true }, 300);
    assert.deepEqual(titles(Q.openQuests(r.log)), ['*Leave the city', 'Find the courier', 'Pay Mara back', 'Fix the bike']);
    // a file that somehow holds two open main quests keeps the first
    const two = Q.normalizeQuests({ list: [{ id: 'q_aaaa01', title: 'A', main: true }, { id: 'q_aaaa02', title: 'B', main: true }] });
    assert.deepEqual(titles(two.list), ['*A', 'B']);
});

test('quests: completing or abandoning keeps the quest, with when and in which chapter; it can be opened again', () => {
    let { log, ids } = logOf('*Find the courier', 'Pay Mara back');
    log = Q.endQuest(log, ids['Pay Mara back'], { status: 'done', outcome: 'Paid in full, with interest.', chapterId: CH }, 5000);
    log = Q.endQuest(log, ids['Find the courier'], { status: 'dropped', chapterId: CH2 }, 6000);
    assert.deepEqual(Q.openQuests(log), []);
    const ended = Q.endedQuests(log);
    assert.deepEqual(ended.map(q => [q.title, q.status, q.endedIn, q.endedAt]), [['Find the courier', 'dropped', CH2, 6000], ['Pay Mara back', 'done', CH, 5000]]);    // the latest first
    assert.equal(ended[1].outcome, 'Paid in full, with interest.');
    // ending twice changes nothing
    assert.equal(Q.endQuest(log, ids['Pay Mara back']), log);
    // reopened: open again, the end forgotten; the old main quest is the main quest again while no other is
    log = Q.reopenQuest(log, ids['Find the courier']);
    const back = Q.findQuest(log, ids['Find the courier']);
    assert.deepEqual([back.status, back.main, back.endedAt, back.endedIn, back.outcome], ['open', true, 0, '', '']);
    // ...but not when another quest took the place meanwhile
    const ab = logOf('*A', 'B');
    let other = Q.endQuest(ab.log, ab.ids.A, {}, 10);
    other = Q.setMain(other, ab.ids.B);
    other = Q.reopenQuest(other, ab.ids.A);
    assert.deepEqual(titles(Q.openQuests(other)), ['*B', 'A']);
});

test('quests: editing changes the words and nothing else; an empty title is refused; deleting takes the quest away', () => {
    let { log, ids } = logOf('Find the courier');
    const q = ids['Find the courier'];
    const edited = Q.editQuest(log, q, { title: ' Find  the missing courier ', details: 'Last seen\nat the docks.' });
    assert.deepEqual([Q.findQuest(edited, q).title, Q.findQuest(edited, q).details], ['Find the missing courier', 'Last seen at the docks.']);
    assert.equal(Q.findQuest(edited, q).addedAt, 100);
    assert.equal(Q.editQuest(log, q, { title: '   ' }), log);
    assert.equal(Q.editQuest(log, q, { title: 'Find the courier' }), log);    // nothing changed: the same list back
    assert.equal(Q.editQuest(log, 'q_missing0001', { title: 'X' }), log);
    // how it ended can be written once it has ended
    const done = Q.editQuest(Q.endQuest(log, q, {}, 9), q, { outcome: 'He was never found.' });
    assert.equal(Q.findQuest(done, q).outcome, 'He was never found.');
    assert.deepEqual(Q.removeQuest(log, q).list, []);
    assert.equal(Q.removeQuest(log, 'q_missing0001'), log);
});

test('quests: a change is made to one story of a world and leaves the rest as it was', () => {
    let w = M.makeWorld('Night City', 1);
    const c = M.addCampaign(w, 'Escrow', 2); w = c.world;
    const s1 = M.addStory(w, c.campaign.id, 'Jack', 3); w = s1.world;
    const s2 = M.addStory(w, c.campaign.id, 'Eli', 4); w = s2.world;
    const next = Q.changeQuests(w, s1.story.id, log => Q.addQuest(log, { id: id(), title: 'Find the courier' }, 50).log, 60);
    assert.equal(next.updatedAt, 60);
    assert.deepEqual(Q.questsOf(next, s1.story.id).list.map(q => q.title), ['Find the courier']);
    assert.deepEqual(Q.questsOf(next, s2.story.id).list, []);
    assert.equal(next.campaigns[0].stories[1], w.campaigns[0].stories[1]);
    assert.equal(Q.changeQuests(w, s1.story.id, log => log), w);    // nothing to do: the same world back, so nothing is saved
    assert.equal(Q.changeQuests(w, 's_missing0001', log => Q.setNarrator(log, 'off')), w);
    assert.equal(Q.questsOf(w, 's_missing0001'), null);
    // and it survives the world's file being read again
    const again = M.normalizeWorld(JSON.parse(JSON.stringify(next)));
    assert.deepEqual(Q.questsOf(again, s1.story.id), Q.questsOf(next, s1.story.id));
});

// ─── What the narrator is told ─────────────────────────────────────────────

test('quests: the narrator is told the open quests, the main one first, and what ended lately; nothing when there are none', () => {
    assert.equal(Q.questsPrompt(Q.emptyQuests()), '');
    let { log, ids } = logOf('*Find the courier', 'Pay Mara back', 'Fix the bike');
    log = Q.editQuest(log, ids['Find the courier'], { details: 'Last seen at the docks.' });
    log = Q.endQuest(log, ids['Fix the bike'], { status: 'done', outcome: 'Runs again' }, 10);
    const text = Q.questsPrompt(log);
    assert.match(text, /^Quests: /);
    assert.match(text, /Main quest: Find the courier\. Last seen at the docks\./);
    assert.match(text, /Side quests:\n- Pay Mara back/);
    assert.match(text, /Ended earlier:\n- Fix the bike \(completed: Runs again\)/);
    assert.match(text, /Never complete or advance one for the player characters/);
    // with no main quest the list is simply the open quests
    assert.match(Q.questsPrompt(Q.setMain(log, ids['Find the courier'], false)), /Open quests:\n- Find the courier/);
});

test('quests: the prompt registry carries the quests of the story in play, and clears them with no chapter', () => {
    let w = M.makeWorld('Night City', 1);
    const c = M.addCampaign(w, 'Escrow', 2); w = c.world;
    const s = M.addStory(w, c.campaign.id, 'Jack', 3); w = s.world;
    const ch = M.addChapter(w, c.campaign.id, s.story.id, { title: 'The deal' }, 4); w = ch.world;
    w = Q.changeQuests(w, s.story.id, log => Q.addQuest(log, { id: id(), title: 'Find the courier', main: true }, 5).log);
    const where = M.locateChapter(w, ch.chapter.id);
    const play = { world: w, ...where, players: [{ id: 'char_aaaa0001', name: 'Jack' }], marking: 'names', present: [] };
    const byKey = Object.fromEntries(buildPrompts(play).map(p => [p.key, p]));
    assert.match(byKey['dwe-quests'].text, /Main quest: Find the courier/);
    assert.match(byKey['dwe-quest-rules'].text, /<quests>/);
    assert.equal(byKey['dwe-quest-cut'].text, '');
    for (const p of buildPrompts(null)) assert.equal(p.text, '');
    // switched off for a story, replies are no longer asked to point quests out
    const off = { ...play, story: { ...play.story, quests: Q.setNarrator(play.story.quests, 'off') } };
    assert.equal(Object.fromEntries(buildPrompts(off).map(p => [p.key, p]))['dwe-quest-rules'].text, '');
});

// ─── Cut to a quest ────────────────────────────────────────────────────────

test('quests: a cut makes its quest the main quest and rides the next reply with the player\'s "when"', () => {
    let { log, ids } = logOf('*Find the courier', 'Pay Mara back');
    log = Q.editQuest(log, ids['Pay Mara back'], { details: 'She wants it by Friday.' });
    const armed = Q.armCut(log, ids['Pay Mara back'], { chapterId: CH, at: 12, when: ' by nightfall. ' }, 700);
    assert.deepEqual(armed.cut, { questId: ids['Pay Mara back'], when: 'by nightfall', chapterId: CH, at: 12, armedAt: 700 });
    assert.deepEqual(titles(Q.openQuests(armed)), ['*Pay Mara back', 'Find the courier']);
    const text = Q.cutPrompt(armed, { chapterId: CH, players: 'Jack and Eli' });
    assert.match(text, /^\[Skip ahead to a quest\. Jack and Eli chose to go straight to this quest: "Pay Mara back"\./);
    assert.match(text, /What is known about it: She wants it by Friday\./);
    assert.match(text, /The quest begins by nightfall\./);
    assert.match(text, /with the first move left to Jack and Eli/);
    assert.match(text, /The other open quests \(Find the courier\) stay as they are/);
    assert.match(text, /\]$/);
    // with no "when" the narrator judges the time; in another chapter nothing rides
    assert.match(Q.cutPrompt(Q.armCut(log, ids['Pay Mara back'], { chapterId: CH, at: 12 }), { chapterId: CH }), /Judge how much time passes/);
    assert.equal(Q.cutPrompt(armed, { chapterId: CH2 }), '');
    assert.equal(Q.cutPrompt(log, { chapterId: CH }), '');
    // square brackets and straight quotes in a title can't break out of the instruction
    const odd = Q.addQuest(log, { id: id(), title: 'Read the "ledger" ] now' });
    assert.match(Q.cutPrompt(Q.armCut(odd.log, odd.quest.id, { chapterId: CH, at: 1 }), { chapterId: CH }), /this quest: "Read the \u201cledger\u201d  now"\./);
    // a quest that isn't in the list, or one that ended, can't be cut to
    assert.equal(Q.armCut(log, 'q_missing0001', { chapterId: CH, at: 1 }), log);
    assert.equal(Q.armCut(Q.endQuest(log, ids['Pay Mara back']), ids['Pay Mara back'], { chapterId: CH, at: 1 }).cut, null);
});

test('quests: a cut holds while its reply is asked for again, and is over when the story moves on', () => {
    const cut = { questId: 'q_aaaa000001', when: '', chapterId: CH, at: 12, armedAt: 1 };
    assert.equal(Q.cutIsOver(cut, 'normal', 12), false);        // the cut's own reply is about to be written
    assert.equal(Q.cutIsOver(cut, 'normal', 13), true);         // it is there already: this is the next reply
    assert.equal(Q.cutIsOver(cut, 'regenerate', 13), false);    // the cut's reply, asked for again
    assert.equal(Q.cutIsOver(cut, 'swipe', 13), false);
    assert.equal(Q.cutIsOver(cut, 'continue', 13), false);
    assert.equal(Q.cutIsOver(cut, 'regenerate', 15), true);
    assert.equal(Q.cutIsOver(cut, 'quiet', 20), false);         // a request of another kind neither keeps nor ends it
    assert.equal(Q.cutIsOver(null, 'normal', 99), false);
});

test('quests: ending or deleting the quest calls its cut off, and a saved cut to a missing quest is dropped', () => {
    const { log, ids } = logOf('Find the courier', 'Pay Mara back');
    const armed = Q.armCut(log, ids['Find the courier'], { chapterId: CH, at: 3 });
    assert.equal(Q.endQuest(armed, ids['Find the courier']).cut, null);
    assert.equal(Q.removeQuest(armed, ids['Find the courier']).cut, null);
    assert.notEqual(Q.endQuest(armed, ids['Pay Mara back']).cut, null);
    assert.equal(Q.clearCut(armed).cut, null);
    assert.equal(Q.clearCut(log), log);
    assert.equal(Q.normalizeQuests({ list: log.list, cut: { questId: 'q_gone000001', chapterId: CH, at: 3 } }).cut, null);
    assert.equal(Q.normalizeQuests({ list: log.list, cut: { questId: ids['Find the courier'], chapterId: 'nope', at: 3 } }).cut, null);
});

// ─── What the narrator pointed out ─────────────────────────────────────────

test('quests: a reply\'s notes are read from its quests tag, however loosely it was written', () => {
    assert.deepEqual(Q.marksOf('The door closes.\n<quests>\nnew: Find the missing courier\ndone: "Pay Mara back".\n</quests>'), [
        { kind: 'new', title: 'Find the missing courier' }, { kind: 'done', title: 'Pay Mara back' },
    ]);
    assert.deepEqual(Q.marksOf('<quests>- New = Steal the ledger\n* DONE - Fix the bike\nsomething else entirely</quests>'), [
        { kind: 'new', title: 'Steal the ledger' }, { kind: 'done', title: 'Fix the bike' },
    ]);
    assert.deepEqual(Q.marksOf('<quests>new: still being written'), [{ kind: 'new', title: 'still being written' }]);    // a tag that never closed
    assert.deepEqual(Q.marksOf('No tag here. new: nothing'), []);
    assert.deepEqual(Q.marksOf(''), []);
});

test('quests: what the narrator points out is offered, never applied; a note the story already covers is left out', () => {
    const { log, ids } = logOf('*Find the courier', 'Pay Mara back');
    const chat = [
        reply('An opening.'),
        { name: 'Jack', is_user: true, mes: 'I pay her. <quests>new: Players cannot point out quests</quests>' },
        reply('She counts it twice.\n<quests>\ndone: Pay Mara back\nnew: Find the courier\nnew: Steal the ledger\ndone: A quest nobody has\n</quests>'),
    ];
    const offered = Q.suggestionsFrom(log, chat);
    assert.deepEqual(offered.map(s => [s.kind, s.title, s.questId]), [['done', 'Pay Mara back', ids['Pay Mara back']], ['new', 'Steal the ledger', '']]);
    assert.equal(log.list.length, 2);    // reading changed nothing
    // switched off for the story, nothing is offered
    assert.deepEqual(Q.suggestionsFrom(Q.setNarrator(log, 'off'), chat), []);
    // "done" finds its quest when the narrator shortened or lengthened the title, but never guesses between two
    const near = Q.suggestionsFrom(log, [reply('<quests>done: the courier</quests>')]);
    assert.deepEqual(near.map(s => s.questId), [ids['Find the courier']]);
    const one = Q.suggestionsFrom(log, [reply('<quests>done: Find the courier at last</quests>')]);
    assert.deepEqual(one.map(s => s.questId), [ids['Find the courier']]);
    const both = logOf('Find the courier', 'Find the courier\'s bag').log;
    assert.deepEqual(Q.suggestionsFrom(both, [reply('<quests>done: courier</quests>')]), []);
});

test('quests: an answered suggestion is not made again; a swiped or deleted reply takes its notes with it', () => {
    const { log, ids } = logOf('Pay Mara back');
    const first = reply('She counts it twice.\n<quests>\ndone: Pay Mara back\nnew: Steal the ledger\n</quests>');
    const [done, fresh] = Q.suggestionsFrom(log, [first]);
    // turned down: neither is offered again from that reply
    let answered = Q.answerSuggestion(Q.answerSuggestion(log, done.key), fresh.key);
    assert.deepEqual(Q.suggestionsFrom(answered, [first]), []);
    assert.equal(Q.answerSuggestion(answered, done.key), answered);
    // a later reply may say the quest is done again (it wasn't yet, the first time), but a turned-down new quest stays turned down
    const later = reply('The debt is settled for good.\n<quests>\ndone: Pay Mara back\nnew: Steal the ledger\n</quests>');
    assert.deepEqual(Q.suggestionsFrom(answered, [first, later]).map(s => s.kind), ['done']);
    // the reply swiped to another version, or deleted: its notes are gone
    assert.deepEqual(Q.suggestionsFrom(log, [reply('She waves the money away.')]), []);
    assert.deepEqual(Q.suggestionsFrom(log, []), []);
    // taken: the quest is in the list, so the note has nothing left to offer
    const taken = Q.addQuest(log, { id: id(), title: fresh.title, from: 'narrator', chapterId: CH }, 9).log;
    assert.deepEqual(Q.suggestionsFrom(taken, [first]).map(s => s.kind), ['done']);
    const finished = Q.endQuest(taken, ids['Pay Mara back'], { chapterId: CH }, 10);
    assert.deepEqual(Q.suggestionsFrom(finished, [first]), []);
    // only the newest messages are read
    const old = [first, ...Array.from({ length: Q.SUGGEST_WINDOW }, () => reply('Later.'))];
    assert.deepEqual(Q.suggestionsFrom(log, old), []);
});
