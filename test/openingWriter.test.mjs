/**
 * Scene Zero intros, the two ways one arrives without being typed: "Write
 * one for me" (what the model is asked, what is kept of its answer, and
 * the button, which works on the form as it stands), and a SillyTavern
 * character's greetings copied into a campaign's list.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../src/model.js';
import { addOpening, findOpening } from '../src/openings.js';
import { writerRequest, readWritten, forModel, namedIn, PLAYER, WRITE_TOKENS, MOST_NAMED } from '../src/openingWriter.js';
import { greetingsOf, inPlainWords, cardChoices } from '../src/openingCards.js';
import { renderIntros, renderNewStory, renderStoryIntro, introPick, introFormOpen, WRITE_ROW, WRITE_HINT } from '../src/openingScreens.js';
import { renderScreen } from '../src/screens.js';
import { renderChapters } from '../src/chapterListScreens.js';
import { makeOpeningActions } from '../src/openingActions.js';
import { makeSillyTavern } from '../src/sillytavern.js';
import { makeStore, makeMemoryDisk } from '../src/store.js';
import { STAGE_AVATAR } from '../src/chapters.js';

let n = 0;
const rnd = () => { n = (n + 7) % 36; return n / 36; };

const LIBRARY = { characters: [
    { id: 'char_jack0001', name: 'Jack', kind: 'player', pronouns: 'he/him', description: 'A courier who\nowes money.', aliases: [], versions: [] },
    { id: 'char_eli00001', name: 'Eli', kind: 'player', description: '', aliases: [], versions: [] },
    { id: 'char_mara0001', name: 'Mara', kind: 'npc', pronouns: 'she/her', description: 'A fixer with a long memory.', aliases: ['the fixer'], color: '#5f9ea0', versions: [] },
    { id: 'char_hope0001', name: 'Hope', kind: 'npc', description: 'Runs the noodle bar.', aliases: [], versions: [] },
] };

function build() {
    let w = M.makeWorld('Night City', 1, rnd);
    w = M.setAbout(w, [], 'Rain, neon, and debts that outlive the people who owe them.', 1);
    const c = M.addCampaign(w, 'Escrow', 2, rnd); w = c.world;
    w = M.setAbout(w, [c.campaign.id], 'A deal gone sideways.', 2);
    const a = addOpening(w, c.campaign.id, { title: 'Under the overpass', text: 'Rain. {{user}} is late.' }, 3, rnd); w = a.world;
    const s = M.addStory(w, c.campaign.id, 'Jack', 5, rnd); w = s.world;
    return { w, cid: c.campaign.id, sid: s.story.id, rain: a.opening };
}
const campaignOf = (w, cid) => M.findCampaign(w, cid);

// ─── What the model is asked ───────────────────────────────────────────────

test('the model is told the world, the campaign, who plays, who the notes name, and the notes', () => {
    const { w, cid } = build();
    const r = writerRequest({ world: w, campaign: campaignOf(w, cid), library: LIBRARY, playerIds: ['char_jack0001'], title: 'The noodle bar', notes: 'Mara is waiting at the counter. I hope she is alone.' });
    assert.equal(r.maxTokens, WRITE_TOKENS);
    assert.match(r.system, /^You write the opening scene of a roleplay story: the narrator's first message\./);
    assert.match(r.system, /Write only the scene itself/);
    assert.match(r.system, /Never write their words or thoughts/);
    assert.match(r.system, /write \{user\}, exactly so, braces included/);
    assert.doesNotMatch(r.system, /names together/, 'one player: nothing about several');
    assert.match(r.system, /<font color=#5f9ea0 name="Mara" mood="amusement">/, 'the intro is marked the way replies are: by name and colour both, where nothing was chosen');

    assert.match(r.prompt, /^World: Night City\nRain, neon, and debts/);
    assert.match(r.prompt, /\n\nCampaign: Escrow\nA deal gone sideways\./);
    assert.doesNotMatch(r.prompt, /\nStory:/, 'no story yet');
    assert.match(r.prompt, /The player character, written as \{user\}:\n- Jack \(he\/him\): A courier who owes money\./, 'a description goes on one line');
    assert.match(r.prompt, /People the notes name:\n- Mara \(she\/her\): A fixer with a long memory\./);
    assert.doesNotMatch(r.prompt, /Hope/, '"I hope" is not Hope');
    assert.match(r.prompt, /It is called: The noodle bar/);
    assert.match(r.prompt, /What should happen, from the notes of the person who will play it:\nMara is waiting at the counter\. I hope she is alone\./);
    assert.match(r.prompt, /Write the opening scene now\.$/);
});

test('with nothing typed and nobody picked, the model is left to choose, and still leaves the name open', () => {
    const { w, cid } = build();
    const r = writerRequest({ world: w, campaign: campaignOf(w, cid), library: LIBRARY });
    assert.doesNotMatch(r.prompt, /player character|People the notes name|It is called/);
    assert.match(r.prompt, /Nothing in particular was asked for\. Choose a strong way into this campaign\./);
    assert.match(r.system, /write \{user\}, exactly so/);
    // nothing at all to go by still asks for a scene
    assert.match(writerRequest().prompt, /Write the opening scene now\.$/);
});

test('two players are the open name together; a name in the title counts; a player is never listed twice', () => {
    const { w, cid } = build();
    const r = writerRequest({ world: w, campaign: campaignOf(w, cid), library: LIBRARY, playerIds: ['char_jack0001', 'char_eli00001', 'char_gone0001'], title: 'Hope and Jack', notes: '' });
    assert.match(r.system, /There are 2 player characters, and \{user\} becomes their names together, such as "Jack and Eli"\./);
    assert.match(r.prompt, /The player characters, written together as \{user\}:\n- Jack \(he\/him\): A courier who owes money\.\n- Eli\n/);
    assert.match(r.prompt, /People the notes name:\n- Hope: Runs the noodle bar\.\n/);
    assert.equal((r.prompt.match(/- Jack/g) || []).length, 1);
});

test('a story and its earlier chapters go along when a later chapter is opened', () => {
    const { w, cid, sid } = build();
    const story = { ...M.findStory(campaignOf(w, cid), sid), about: 'Jack tries to get even.', chapters: [{ id: 'ch_1', title: 'The drop', summary: 'The case went missing.' }, { id: 'ch_2', title: '', summary: 'Mara named her price.' }, { id: 'ch_3', title: 'Quiet', summary: '' }] };
    const first = writerRequest({ world: w, campaign: campaignOf(w, cid), story, title: 'Jack' });
    assert.match(first.prompt, /Story: Jack\nJack tries to get even\./);
    assert.doesNotMatch(first.prompt, /Earlier chapters/, 'a story\'s own intro is not a later chapter');
    const later = writerRequest({ world: w, campaign: campaignOf(w, cid), story, title: 'What is owed', chapter: true });
    assert.match(later.system, /^You write the opening of a new chapter of a roleplay story/);
    assert.match(later.prompt, /Earlier chapters of this story:\n- The drop: The case went missing\.\n- Mara named her price\.\n\n/);
    assert.match(later.prompt, /The chapter is called: What is owed/);
    assert.match(later.prompt, /Choose a strong way into this chapter\.\n\nWrite the chapter's opening now\.$/);
});

test('speech is marked the way the person chose for replies', () => {
    const { w, cid } = build();
    const r = writerRequest({ world: w, campaign: campaignOf(w, cid), library: LIBRARY, playerIds: ['char_jack0001'], notes: 'Mara waits.', marking: 'colours' });
    assert.match(r.system, /Mark who is speaking with colour\./);
    assert.match(r.system, /- Mara: #5f9ea0/, 'someone the notes name keeps their colour');
    assert.doesNotMatch(r.system, /<say /);
    const names = writerRequest({ world: w, campaign: campaignOf(w, cid), library: LIBRARY, playerIds: ['char_jack0001'], notes: 'Mara waits.', marking: 'names' });
    assert.match(names.system, /<say name="Mara" mood="amusement">/);
    assert.doesNotMatch(names.system, /font|colour/);
    const both = writerRequest({ world: w, campaign: campaignOf(w, cid), library: LIBRARY, playerIds: ['char_jack0001'], notes: 'Mara waits.', marking: 'both' });
    assert.match(both.system, /Mark who is speaking, by name and by colour\./);
    assert.match(both.system, /These colours are taken:\n- Jack: #[0-9a-f]{6}\n- Mara: #5f9ea0$/, 'with both, the colours of who plays and of whoever the notes name');
});

test('long notes and descriptions are held to a size, and only so many characters are brought in', () => {
    const { w, cid } = build();
    const many = { characters: Array.from({ length: 12 }, (_, i) => ({ id: `char_many${String(i).padStart(4, '0')}`, name: `Person${i}`, kind: 'npc', description: 'x '.repeat(600), aliases: [], versions: [] })) };
    const r = writerRequest({ world: w, campaign: campaignOf(w, cid), library: many, notes: `${many.characters.map(c => c.name).join(', ')} ${'and so on '.repeat(900)}` });
    assert.equal((r.prompt.match(/^- Person\d+:/gm) || []).length, MOST_NAMED);
    assert.ok(r.prompt.length < 6000 + 6 * 520 + 1500, 'the request stays a sensible size');
    assert.equal(namedIn(null, 'Mara').length, 0);
    assert.deepEqual(namedIn(LIBRARY, 'Jack met Mara', ['char_jack0001']).map(c => c.name), ['Mara']);
});

// ─── What is kept of its answer ────────────────────────────────────────────

test('the answer is kept as the scene alone', () => {
    assert.equal(readWritten('  The rain has not stopped.\r\n\r\n<say name="Mara" mood="annoyance">"Late."</say>  '), 'The rain has not stopped.\n\n<say name="Mara" mood="annoyance">"Late."</say>');
    assert.equal(readWritten('```\nThe rain has not stopped.\n```'), 'The rain has not stopped.');
    assert.equal(readWritten('```text\nThe rain.\nMore rain.\n```'), 'The rain.\nMore rain.');
    assert.equal(readWritten('Here is the opening scene:\n\nThe rain has not stopped.'), 'The rain has not stopped.');
    assert.equal(readWritten('Sure, here\'s an opening for Escrow:\nThe rain has not stopped.'), 'The rain has not stopped.');
    assert.equal(readWritten('Here the road ends: nothing but water.\nIt has rained for days.'), 'Here the road ends: nothing but water.\nIt has rained for days.', 'a scene that starts with "Here" is left alone');
    assert.equal(readWritten(''), '');
    assert.equal(readWritten(null), '');
    assert.equal(readWritten('   \n '), '');
});

test('an answer longer than an intro can be is cut at the end of a sentence', () => {
    const long = 'It rains on Kessler. '.repeat(400);    // 8,400 characters
    const kept = readWritten(long);
    assert.ok(kept.length <= M.MAX_OPENING && kept.length > M.MAX_OPENING - 30);
    assert.match(kept, /Kessler\.$/);
    const unbroken = 'x'.repeat(M.MAX_OPENING + 50);
    assert.equal(readWritten(unbroken).length, M.MAX_OPENING, 'with no sentence to end on, it is simply cut');
});

// ─── The open name ──────────────────────────────────────────────────────────

test('nothing sent to the model carries {{user}}: SillyTavern would put a name there', () => {
    assert.equal(PLAYER, '{user}');
    assert.equal(forModel('{{user}} waits. {{ User }} too, and <USER>, and <user>.'), '{user} waits. {user} too, and {user}, and {user}.');
    assert.equal(forModel('{{char}} and {user} are left as they are'), '{{char}} and {user} are left as they are');
    assert.equal(forModel(null), '');
    const { w, cid } = build();
    // wherever the person could have typed it: the world, the campaign, the story, a description, the title, the notes
    const world = { ...w, about: 'Where {{user}} owes everyone.' };
    const campaign = { ...campaignOf(w, cid), about: '<USER> has a week.' };
    const library = { characters: LIBRARY.characters.map(c => (c.name === 'Mara' ? { ...c, description: 'Never liked {{user}}.' } : c)) };
    const r = writerRequest({ world, campaign, story: { name: 'Even', about: '{{user}} gets even.', chapters: [] }, library, playerIds: ['char_jack0001'], title: '{{user}} wakes', notes: 'Mara finds {{user}} asleep.' });
    assert.doesNotMatch(r.system + r.prompt, /\{\{|<USER>/i);
    assert.match(r.prompt, /Where \{user\} owes everyone\./);
    assert.match(r.prompt, /\{user\} has a week\./);
    assert.match(r.prompt, /\{user\} gets even\./);
    assert.match(r.prompt, /Never liked \{user\}\./);
    assert.match(r.prompt, /It is called: \{user\} wakes/);
    assert.match(r.prompt, /Mara finds \{user\} asleep\./);
});

test('what the model wrote for the name becomes {{user}}, however it wrote it', () => {
    assert.equal(readWritten('{user} wakes. { User } stirs. {{user}} and {{ user }} and <USER>.'), '{{user}} wakes. {{user}} stirs. {{user}} and {{user}} and {{user}}.');
    assert.equal(readWritten('<say name="Mara" mood="neutral">"Up, {user}."</say>'), '<say name="Mara" mood="neutral">"Up, {{user}}."</say>');
    // one player, and the model wrote the name out: opened, as a whole word only
    assert.equal(readWritten('Jack wakes. It is Jack\'s case. Jackie laughs. "Jack!"', { players: ['Jack'] }), '{{user}} wakes. It is {{user}}\'s case. Jackie laughs. "{{user}}!"');
    assert.equal(readWritten('Raeth  Flameveil wakes. Raeth looks about.', { players: ['Raeth Flameveil'] }), '{{user}} wakes. Raeth looks about.', 'the whole name, never a part of it');
    assert.equal(readWritten('A.J. (the courier) wakes. AxJy sleeps.', { players: ['A.J.'] }), '{{user}} (the courier) wakes. AxJy sleeps.', 'a name is read as written, not as a pattern');
    assert.equal(readWritten('Élan wakes. Élanor sleeps.', { players: ['Élan'] }), '{{user}} wakes. Élanor sleeps.');
    // several players: a single name is somebody in particular
    assert.equal(readWritten('Jack wakes. Eli is gone. {user} are late.', { players: ['Jack', 'Eli'] }), 'Jack wakes. Eli is gone. {{user}} are late.');
    assert.equal(readWritten('Jack wakes.', { players: ['', null] }), 'Jack wakes.');
    assert.equal(readWritten('Jack wakes.'), 'Jack wakes.', 'nobody picked: nothing to open');
});

// ─── A SillyTavern character's greetings ───────────────────────────────────

test('a card\'s first message and alternate greetings become intros, in its own words', () => {
    const card = {
        name: 'Seraphina',
        first_mes: 'ignored when data has one',
        data: {
            name: 'Seraphina',
            first_mes: '*{{char}} looks up.* "You are awake, {{user}}."\r\n\r\n<USER> says nothing. <BOT> smiles.',
            alternate_greetings: ['The glade is quiet tonight.', '', '  ', 'The glade is quiet tonight.', '{{ Char }} is not here.', 42],
        },
    };
    assert.deepEqual(greetingsOf(card), [
        { title: 'Seraphina: first message', text: '*Seraphina looks up.* "You are awake, {{user}}."\n\n{{user}} says nothing. Seraphina smiles.' },
        { title: 'Seraphina: greeting 2', text: 'The glade is quiet tonight.' },
        { title: 'Seraphina: greeting 6', text: 'Seraphina is not here.' },
    ], 'empty ones and a repeat are left out; each keeps its own number on the card');
    assert.equal(inPlainWords('{{char}} costs $1', '$& Co').startsWith('$& Co costs'), true, 'a name is put in as written');
});

test('an older card, a card with nothing, and no card at all', () => {
    assert.deepEqual(greetingsOf({ name: 'Old', first_mes: 'Hello there.' }), [{ title: 'Old: first message', text: 'Hello there.' }]);
    assert.deepEqual(greetingsOf({ name: 'Mute', data: { first_mes: '', alternate_greetings: [] } }), []);
    assert.deepEqual(greetingsOf(null), []);
    assert.deepEqual(greetingsOf('nope'), []);
    const long = greetingsOf({ name: 'N'.repeat(200), data: { first_mes: 'y'.repeat(M.MAX_OPENING + 500) } })[0];
    assert.equal(long.title.length, M.MAX_NAME);
    assert.match(long.title, /: first message$/);
    assert.equal(long.text.length, M.MAX_OPENING);
});

test('the characters to choose from: by name, without the stage card', () => {
    const list = cardChoices([{ name: 'Zed', avatar: 'Zed.png' }, null, { name: 'Narrator', avatar: STAGE_AVATAR }, { name: 'amy', avatar: 'amy.png' }, { name: '', avatar: 'Nameless 2.png' }, { name: 'No file' }], STAGE_AVATAR);
    assert.deepEqual(list, [{ avatar: 'amy.png', name: 'amy' }, { avatar: 'Nameless 2.png', name: 'Nameless 2' }, { avatar: 'Zed.png', name: 'Zed' }]);
    assert.deepEqual(cardChoices(undefined), []);
});

test('SillyTavern is asked for a whole card only when it has that card, and the card is only read', async () => {
    const asked = [];
    const ctx = () => ({ characters: [{ name: 'Seraphina', avatar: 'Seraphina.png' }, { name: 'Narrator', avatar: STAGE_AVATAR }], getRequestHeaders: () => ({}) });
    const fetchFn = async (url, opt) => { asked.push([url, JSON.parse(opt.body)]); return { ok: true, json: async () => ({ name: 'Seraphina', data: { first_mes: 'Hello.' } }) }; };
    const st = makeSillyTavern(ctx, { fetchFn, loadScript: async () => ({}) });
    assert.deepEqual(st.cards(), [{ avatar: 'Seraphina.png', name: 'Seraphina' }]);
    assert.equal(await st.readCard('Nobody.png'), null);
    assert.equal(await st.readCard(''), null);
    assert.equal(asked.length, 0, 'a card SillyTavern does not have is not asked about');
    assert.deepEqual(greetingsOf(await st.readCard('Seraphina.png')), [{ title: 'Seraphina: first message', text: 'Hello.' }]);
    assert.deepEqual(asked, [['/api/characters/get', { avatar_url: 'Seraphina.png' }]]);
});

// ─── On the page ───────────────────────────────────────────────────────────

test('"Write one for me" is under every box an intro is typed in', () => {
    const { w, cid, sid, rain } = build();
    const campaign = campaignOf(w, cid);
    const story = M.findStory(campaign, sid);
    assert.match(WRITE_ROW, /data-action="intro-write">Write one for me<\/button>/);
    assert.match(WRITE_ROW, /data-action="intro-write-undo" hidden>Put back what I had<\/button>/);
    assert.ok(WRITE_ROW.includes(WRITE_HINT));
    const has = (html) => (html.match(/data-action="intro-write"/g) || []).length;
    assert.equal(has(renderIntros(campaign, { introForm: 'new' })), 1, 'a new intro');
    assert.equal(has(renderIntros(campaign, { introForm: rain.id })), 1, 'an intro being changed');
    assert.equal(has(renderIntros(campaign, {})), 0, 'no form, no button');
    assert.equal(has(renderNewStory(w, campaign, LIBRARY, { storyForm: true })), 1, 'a new story');
    assert.equal(has(introPick({ ...campaign, openings: [] }, { opening: '' })), 1, 'with nothing to choose from');
    const mine = { ...story, opening: { title: 'Mine', text: 'Only here.', from: '' } };
    assert.equal(has(renderStoryIntro(campaign, mine, { storyIntro: 'edit' })), 1, 'a story\'s own, being changed');
    assert.equal(has(renderStoryIntro(campaign, story, { storyIntro: 'pick' })), 1, 'a story choosing one');
    const start = renderChapters(w, campaign, story, { starting: true }, LIBRARY, { errorLine: () => '', now: 9 });
    assert.equal(has(start), 1, 'the form that starts a chapter');
    assert.doesNotMatch(start, /generator comes later/);
    // the row sits with the box it writes into
    assert.match(renderIntros(campaign, { introForm: 'new' }), /<textarea[^>]*name="text"[\s\S]*?<\/textarea><\/label>\s*<div class="dwe-intro-write">/);
    assert.match(renderNewStory(w, campaign, LIBRARY, { storyForm: true }), /<textarea[^>]*name="opening"[\s\S]*?<\/textarea>\s*<div class="dwe-intro-write">/);
});

test('the form that copies a character\'s intros: the character, then what it opens with', () => {
    const { w, cid } = build();
    const campaign = campaignOf(w, cid);
    const plain = renderIntros(campaign, {});
    assert.match(plain, /data-action="intro-new">\+ New intro<\/button>\s*<button type="button" class="dwe-btn dwe-intro-from-card" data-action="intro-cards-open">Copy from a SillyTavern character<\/button>/);
    const cards = [{ avatar: 'amy.png', name: 'Amy <3' }, { avatar: 'Seraphina.png', name: 'Seraphina' }];
    const first = renderIntros(campaign, { cardIntros: { cards, avatar: '', name: '', greetings: null } });
    assert.match(first, /<form class="dwe-start dwe-sheet dwe-intro-form dwe-intro-cards" data-action="intro-cards">/);
    assert.match(first, /<select class="dwe-input" name="card" autofocus><option value="amy\.png">Amy &lt;3<\/option><option value="Seraphina\.png">Seraphina<\/option><\/select>/);
    assert.match(first, /class="dwe-btn dwe-btn-main" name="how" value="show">Show its intros</);
    assert.doesNotMatch(first, /value="copy"|name="greet"|intro-new/);
    assert.match(first, /The character is only read/);

    const greetings = [{ title: 'Seraphina: first message', text: 'You are awake.' }, { title: 'Seraphina: greeting 2', text: 'Rain. {{user}} is late.' }];
    const second = renderIntros(campaign, { cardIntros: { cards, avatar: 'Seraphina.png', name: 'Seraphina', greetings }, error: 'Tick at least one to copy.' });
    assert.match(second, /<option value="Seraphina\.png" selected>/);
    assert.match(second, /<input type="hidden" name="shown" value="Seraphina\.png">/);
    assert.match(second, /<legend>What Seraphina opens with<\/legend>/);
    assert.match(second, /name="greet" value="0" checked>\s*<span><strong>Seraphina: first message<\/strong><span class="dwe-item-meta">You are awake\.</);
    assert.match(second, /name="greet" value="1" disabled>\s*<span><strong>Seraphina: greeting 2<\/strong><span class="dwe-item-meta">Already in this campaign's intros\. Rain\./, 'one the list already holds can\'t be ticked');
    assert.match(second, /name="how" value="copy">Copy to this campaign's intros</);
    assert.match(second, /name="how" value="show">Show the chosen character's intros</);
    assert.equal((second.match(/Tick at least one to copy\./g) || []).length, 1);
    assert.match(renderIntros(campaign, { cardIntros: { cards, avatar: 'amy.png', name: 'Amy <3', greetings: null }, busy: true }), /value="show" disabled>[\s\S]*Reading…/);
});

test('an intro form\'s error is shown once, in the form', () => {
    const { w, cid, sid } = build();
    const campaign = campaignOf(w, cid);
    const mine = M.addStory(w, cid, { name: 'Mine', opening: { title: 't', text: 'x', from: '' } }, 6, rnd);
    const at = (route, ui) => renderScreen(route, { world: mine.world, library: LIBRARY, ui: { ...ui, error: 'Something to fix.' } });
    const count = (html) => (html.match(/Something to fix\./g) || []).length;
    const onCampaign = { level: 'campaign', worldId: w.id, campaignId: cid };
    assert.equal(count(at(onCampaign, { introForm: 'new' })), 1);
    assert.equal(count(at(onCampaign, { storyForm: true })), 1);
    assert.equal(count(at(onCampaign, { cardIntros: { cards: [{ avatar: 'a.png', name: 'A' }], avatar: '', name: '', greetings: null } })), 1);
    assert.equal(count(at(onCampaign, {})), 1, 'with no form up, the screen says it');
    const onStory = { level: 'story', worldId: w.id, campaignId: cid, storyId: mine.story.id };
    assert.equal(count(at(onStory, { storyIntro: 'edit' })), 1);
    assert.equal(count(at(onStory, { storyIntro: 'pick' })), 1);
    assert.equal(count(at(onStory, { storyIntro: 'ask' })), 1, 'a question has no error line of its own');
    assert.equal(count(at({ ...onStory, storyId: sid }, {})), 1);
    assert.equal(introFormOpen({}), false);
    assert.equal(introFormOpen({ storyIntro: 'ask' }), false);
    assert.ok(campaign);
});

// ─── The buttons ───────────────────────────────────────────────────────────

/** The actions over a pretend app and a pretend page: forms and boxes as plain objects. */
async function rig(world, { at = 'campaign', sid = '', answers = [], cards = undefined, ask = undefined } = {}) {
    const disk = makeMemoryDisk();
    let index = {};
    const store = makeStore(disk, { get: () => index, set: (i) => { index = { ...index, ...i }; } });
    const t = { world: await store.save(world), ui: {}, asked: [], store, said: [] };
    const cid = world.campaigns[0].id;
    const host = {
        world: () => t.world,
        setWorld(w) { t.world = w; },
        route: () => (at === 'story' ? { level: 'story', worldId: world.id, campaignId: cid, storyId: sid } : { level: 'campaign', worldId: world.id, campaignId: cid }),
        showUi(patch) { t.ui = { ...patch }; },
        async change(fn) { try { await fn(); t.ui = {}; return true; } catch { t.ui = { error: 'failed' }; return false; } },
        needLibrary: async () => true,
        library: () => LIBRARY,
        async begin() {},
    };
    const read = (f) => ({ get: (k) => (k in f.fields ? f.fields[k] : null), getAll: (k) => [].concat(f.fields[k] ?? []) });
    // The page: a spot is the button's own pretend row, with a box that holds a value.
    const page = {
        spotOf: (btn) => (btn && btn.spot) || null,
        textOf: (spot) => spot.value,
        isThere: (spot) => !spot.gone,
        say(spot, words, bad = false) { spot.says = words; spot.bad = bad; t.said.push(words); },
        setWriting(spot, yes) { spot.writing = yes; if (yes) spot.wasWriting = true; },
        put(spot, written) { spot.before = spot.value; spot.value = written; },
        swap(spot) { const kept = spot.before; spot.before = spot.value; spot.value = kept; },
    };
    const asker = ask === null ? null : (ask || (async (request) => { t.asked.push(request); const next = answers.shift(); if (next instanceof Error) throw next; return next ?? ''; }));
    t.actions = makeOpeningActions(host, { store, readForm: read, now: () => 99, page, ask: asker, marking: () => 'names', cards, log: { warn() {} } });
    t.form = (fields, dataset = {}) => ({ dataset, fields });
    /** A "Write one for me" button in a form, with the box beside it holding `value`. */
    t.writeBtn = (form, value = '') => ({ form, spot: { value, gone: false }, dataset: {} });
    t.settle = () => new Promise(r => setTimeout(r, 5));
    t.campaign = () => t.world.campaigns[0];
    return t;
}

test('the button: the model is asked with what the form holds, and its answer goes in the box', async () => {
    const { w } = build();
    const t = await rig(w, { answers: ['Here is the opening scene:\n\n{user} finds Mara at the counter. Jack is late.', 'A second try.'] });
    const form = t.form({ name: ' The long   way back ', players: ['char_jack0001'], openingId: 'new', opening: 'ignored: the box is read from the page' }, { action: 'story-start' });
    const btn = t.writeBtn(form, 'Mara is waiting at the counter.');
    assert.equal(t.actions.click('intro-write', btn), true);
    assert.equal(btn.spot.writing, true, 'marked at once');
    await t.settle();
    assert.equal(btn.spot.writing, false);
    assert.equal(btn.spot.value, '{{user}} finds Mara at the counter. {{user}} is late.', 'the scene alone is put in the box, with the name left open as an intro has it');
    assert.equal(btn.spot.before, 'Mara is waiting at the counter.', 'what was there is kept');
    assert.deepEqual(t.ui, {}, 'the screen was not redrawn');
    assert.equal(t.asked.length, 1);
    const r = t.asked[0];
    assert.match(r.prompt, /World: Night City/);
    assert.match(r.prompt, /Campaign: Escrow\nA deal gone sideways\./);
    assert.match(r.prompt, /Story: The long way back/, 'the story being named');
    assert.match(r.prompt, /The player character, written as \{user\}:\n- Jack/);
    assert.match(r.prompt, /People the notes name:\n- Mara/);
    assert.match(r.prompt, /It is called: The long way back/);
    assert.match(r.prompt, /Mara is waiting at the counter\.\n\nWrite the opening scene now\.$/);
    assert.equal(r.maxTokens, WRITE_TOKENS);

    // "Put back what I had" swaps the two, and pressing again asks again
    assert.equal(t.actions.click('intro-write-undo', btn), true);
    assert.equal(btn.spot.value, 'Mara is waiting at the counter.');
    t.actions.click('intro-write-undo', btn);
    assert.equal(btn.spot.value, '{{user}} finds Mara at the counter. {{user}} is late.');
    t.actions.click('intro-write', btn);
    await t.settle();
    assert.equal(btn.spot.value, 'A second try.');
    assert.match(t.asked[1].prompt, /\n\{user\} finds Mara at the counter\. \{user\} is late\./, 'what is in the box now is the notes');
    assert.ok(!t.asked.some(a => /\{\{|<USER>/i.test(a.prompt + a.system)), 'nothing SillyTavern would put a name into is ever sent');
    assert.equal(findOpening(t.campaign(), 'nothing'), null);
    assert.equal(t.campaign().openings.length, 1, 'writing saves nothing');
});

test('the button on each form: an intro of the campaign, a story\'s own, and a later chapter', async () => {
    const { w, cid, sid } = build();
    // a campaign's intro: no story, no players
    const a = await rig(w, { answers: ['One.'] });
    const intro = a.writeBtn(a.form({ title: 'Fortieth floor', text: '' }, { action: 'intro-save' }), '');
    a.actions.click('intro-write', intro);
    await a.settle();
    assert.equal(intro.spot.value, 'One.');
    assert.doesNotMatch(a.asked[0].prompt, /\nStory:|player character/);
    assert.match(a.asked[0].prompt, /It is called: Fortieth floor/);
    assert.match(a.asked[0].prompt, /Nothing in particular was asked for/);

    // a story's own intro, on the story's screen: the story goes along
    const b = await rig(w, { at: 'story', sid, answers: ['Two.'] });
    const own = b.writeBtn(b.form({ title: '', text: '' }, { action: 'story-intro-save', how: 'edit' }), 'Start at the docks.');
    b.actions.click('intro-write', own);
    await b.settle();
    assert.match(b.asked[0].prompt, /Story: Jack/);
    assert.match(b.asked[0].system, /^You write the opening scene/);

    // the form that starts a chapter: the story's first chapter is still its opening scene, a later one is a chapter
    const c = await rig(w, { at: 'story', sid, answers: ['Three.'] });
    const firstChapter = c.writeBtn(c.form({ title: '', players: ['char_jack0001', 'char_eli00001'], openingId: 'new', opening: '' }, { action: 'chapter-start' }), '');
    c.actions.click('intro-write', firstChapter);
    await c.settle();
    assert.match(c.asked[0].system, /^You write the opening scene/);
    assert.match(c.asked[0].system, /such as "Jack and Eli"/);

    const played = M.addChapter(w, cid, sid, { title: 'The drop', players: ['char_jack0001'], chat: 'x' }, 7, rnd).world;
    const withSummary = { ...played, campaigns: played.campaigns.map(k => ({ ...k, stories: k.stories.map(s => ({ ...s, chapters: s.chapters.map(ch => ({ ...ch, summary: 'The case went missing.' })) })) })) };
    const d = await rig(withSummary, { at: 'story', sid, answers: ['Four.'] });
    const later = d.writeBtn(d.form({ title: 'What is owed', players: ['char_jack0001'], openingId: 'new', opening: '' }, { action: 'chapter-start' }), '');
    d.actions.click('intro-write', later);
    await d.settle();
    assert.match(d.asked[0].system, /^You write the opening of a new chapter/);
    assert.match(d.asked[0].prompt, /Earlier chapters of this story:\n- The drop: The case went missing\./);
    assert.match(d.asked[0].prompt, /The chapter is called: What is owed/);
});

test('the button when it can\'t: no model, a failure, nothing written, a form that went away, a second press', async () => {
    const { w } = build();
    const form = { dataset: { action: 'intro-save' }, fields: { title: 'T', text: '' } };

    const none = await rig(w, { ask: null });
    const a = none.writeBtn(form, 'Keep me.');
    none.actions.click('intro-write', a);
    await none.settle();
    assert.match(a.spot.says, /needs SillyTavern, connected to a model/);
    assert.equal(a.spot.bad, true);
    assert.equal(a.spot.wasWriting, undefined, 'never marked as writing');
    assert.equal(a.spot.value, 'Keep me.');

    const t = await rig(w, { answers: [new Error('no connection'), '', '   ', 'Lost.'] });
    const b = t.writeBtn(form, 'Keep me.');
    t.actions.click('intro-write', b);
    await t.settle();
    assert.match(b.spot.says, /could not be asked[\s\S]*Nothing in the box was changed/);
    assert.equal(b.spot.bad, true);
    assert.equal(b.spot.writing, false);
    assert.equal(b.spot.value, 'Keep me.');
    t.actions.click('intro-write', b);
    await t.settle();
    assert.match(b.spot.says, /wrote nothing/);
    assert.equal(b.spot.value, 'Keep me.');
    t.actions.click('intro-write', b);
    await t.settle();
    assert.match(b.spot.says, /wrote nothing/, 'only spaces is nothing');

    // the form is closed while the model writes: its answer is dropped
    t.actions.click('intro-write', b);
    b.spot.gone = true;
    const saidBefore = t.said.length;
    await t.settle();
    assert.equal(b.spot.value, 'Keep me.');
    assert.equal(t.said.length, saidBefore, 'nothing is said to a form that is gone');

    // a second press while the model writes asks nothing more
    let release = null;
    const slow = await rig(w, { ask: (request) => new Promise((resolve) => { slow.asked.push(request); release = () => resolve('Done.'); }) });
    const c = slow.writeBtn(form, '');
    const other = slow.writeBtn(form, 'Other box.');
    slow.actions.click('intro-write', c);
    await slow.settle();
    slow.actions.click('intro-write', c);
    slow.actions.click('intro-write', other);
    await slow.settle();
    assert.equal(slow.asked.length, 1);
    assert.equal(other.spot.wasWriting, undefined);
    release();
    await slow.settle();
    assert.equal(c.spot.value, 'Done.');
    slow.actions.click('intro-write', other);
    await slow.settle();
    assert.equal(slow.asked.length, 2, 'and once it is back, another can be asked for');

    // a button that is in no form, or has no box, does nothing
    assert.equal(t.actions.click('intro-write', { dataset: {} }), true);
    assert.equal(t.actions.click('intro-write-undo', { dataset: {} }), true);
});

test('the buttons: a character\'s intros are read, ticked and copied into the campaign\'s list', async () => {
    const { w } = build();
    const read = [];
    const SERAPHINA = { name: 'Seraphina', data: { first_mes: '{{char}} looks up. "You are awake, {{user}}."', alternate_greetings: ['Rain. {{user}} is late.', 'The glade is quiet tonight.'] } };
    const cards = {
        list: () => [{ avatar: 'amy.png', name: 'Amy' }, { avatar: 'Seraphina.png', name: 'Seraphina' }, { avatar: 'mute.png', name: 'Mute' }, { avatar: 'broken.png', name: 'Broken' }],
        async read(avatar) { read.push(avatar); if (avatar === 'broken.png') throw new Error('500'); return avatar === 'Seraphina.png' ? SERAPHINA : avatar === 'mute.png' ? { name: 'Mute', data: {} } : null; },
    };
    const t = await rig(w, { cards });
    const show = { value: 'show' };
    const copy = { value: 'copy' };

    assert.equal(t.actions.click('intro-cards-open', {}), true);
    assert.deepEqual(t.ui, { cardIntros: { cards: cards.list(), avatar: '', name: '', greetings: null } });

    assert.equal(t.actions.submit('intro-cards', t.form({ card: 'nobody.png' }), show), true);
    await t.settle();
    assert.match(t.ui.error, /Choose a character first/);
    t.actions.submit('intro-cards', t.form({ card: 'mute.png' }), show);
    await t.settle();
    assert.match(t.ui.error, /Mute has no first message and no alternate greetings/);
    assert.equal(t.ui.cardIntros.avatar, 'mute.png', 'the form stays on the character chosen');
    t.actions.submit('intro-cards', t.form({ card: 'broken.png' }), show);
    await t.settle();
    assert.match(t.ui.error, /Broken could not be read/);
    t.actions.submit('intro-cards', t.form({ card: 'amy.png' }), show);
    await t.settle();
    assert.match(t.ui.error, /Amy could not be read/, 'a card that is not there');

    // copying before anything is shown, or for a character other than the one shown
    t.actions.submit('intro-cards', t.form({ card: 'Seraphina.png', shown: 'Seraphina.png', greet: ['0'] }), copy);
    await t.settle();
    assert.match(t.ui.error, /Show the character's intros first/);
    assert.equal(t.campaign().openings.length, 1);

    t.actions.submit('intro-cards', t.form({ card: 'Seraphina.png' }), show);
    assert.equal(t.ui.busy, true, 'reading is said at once');
    await t.settle();
    assert.equal(t.ui.error, undefined);
    assert.deepEqual(t.ui.cardIntros.greetings.map(g => g.title), ['Seraphina: first message', 'Seraphina: greeting 2', 'Seraphina: greeting 3']);
    assert.equal(t.ui.cardIntros.name, 'Seraphina');

    t.actions.submit('intro-cards', t.form({ card: 'Seraphina.png', shown: 'Seraphina.png' }), copy);
    await t.settle();
    assert.match(t.ui.error, /Tick at least one/);
    assert.ok(t.ui.cardIntros.greetings, 'the list stays up');

    // the select was moved on to another character, but what is copied is what is shown
    t.actions.submit('intro-cards', t.form({ card: 'amy.png', shown: 'Seraphina.png', greet: ['0', '1', '2'] }), copy);
    await t.settle();
    assert.deepEqual(t.ui, {}, 'the form closes');
    assert.deepEqual(t.campaign().openings.map(o => o.title), ['Under the overpass', 'Seraphina: first message', 'Seraphina: greeting 3'], 'the one the list already had is not added twice');
    assert.equal(t.campaign().openings[1].text, 'Seraphina looks up. "You are awake, {{user}}."');
    assert.deepEqual((await t.store.load(w.id)).campaigns[0].openings.map(o => o.title), t.campaign().openings.map(o => o.title), 'on file');
    assert.deepEqual(read, ['mute.png', 'broken.png', 'amy.png', 'Seraphina.png'], 'the card was read once, and only read');

    // with no cards to offer, and outside SillyTavern
    const empty = await rig(w, { cards: { list: () => [], read: async () => null } });
    empty.actions.click('intro-cards-open', {});
    assert.match(empty.ui.error, /no characters to copy intros from/);
    const outside = await rig(w, {});
    outside.actions.click('intro-cards-open', {});
    assert.match(outside.ui.error, /only be copied inside SillyTavern/);
    assert.equal(outside.actions.submit('intro-cards', outside.form({ card: 'x' }), show), true);
});

test('a full list takes what it has room for, and says how many', async () => {
    let { w, cid } = build();
    for (let i = 0; i < M.MAX_OPENINGS - 2; i++) w = addOpening(w, cid, { title: `Filler ${i}`, text: `Filler text ${i}.` }, 10 + i).world;    // ids of their own: the made-up generator above repeats
    assert.equal(campaignOf(w, cid).openings.length, M.MAX_OPENINGS - 1);
    const cards = { list: () => [{ avatar: 's.png', name: 'S' }], read: async () => ({ name: 'S', data: { first_mes: 'One.', alternate_greetings: ['Two.', 'Three.'] } }) };
    const t = await rig(w, { cards });
    t.actions.submit('intro-cards', t.form({ card: 's.png' }), { value: 'show' });
    await t.settle();
    t.actions.submit('intro-cards', t.form({ card: 's.png', shown: 's.png', greet: ['0', '1', '2'] }), { value: 'copy' });
    await t.settle();
    assert.equal(t.campaign().openings.length, M.MAX_OPENINGS);
    assert.equal(t.campaign().openings[M.MAX_OPENINGS - 1].text, 'One.');
    assert.match(t.ui.error, /list is full: 1 of 3 were copied/);
});
