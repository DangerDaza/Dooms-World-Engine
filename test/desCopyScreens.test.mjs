/**
 * The "Copy from DES" screen and what its buttons do, with a made-up DES
 * and a whole home in memory (test/support/desHome.mjs).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { renderScreen } from '../src/screens.js';
import { makeDesCopyActions } from '../src/desCopyActions.js';
import { DES_COPY_LEVEL } from '../src/desCopyScreens.js';
import { lookAtDes, planFor } from '../src/desCopyRun.js';
import { makeWorld, addCampaign } from '../src/model.js';
import { counter } from './support/worldFileHome.mjs';
import { T0, setUp, worldsOf } from './support/desHome.mjs';

const screen = (state, ui = {}) => renderScreen({ level: DES_COPY_LEVEL }, { desCopy: state, ui });
const form = (fields) => ({ __fields: fields });
const readForm = (f) => ({ entries: () => Object.entries(f.__fields) });

/** The controller on a home, with a host that remembers what it was told. */
function controller(s, { route = { level: DES_COPY_LEVEL } } = {}) {
    const told = { draws: 0, library: null, worlds: [] };
    const host = { draw() { told.draws++; }, route: () => route, setLibrary(lib) { told.library = lib; }, worldsChanged(ids) { told.worlds.push(...ids); } };
    const c = makeDesCopyActions(host, { ...s.deps, readForm, now: s.opt.now, log: s.opt.log });
    return { c, told };
}

test('the screen says what it is doing while it looks, and when DES is not in this SillyTavern', () => {
    const looking = screen(null);
    assert.match(looking, /<h1[^>]*>Copy from DES<\/h1>|Copy from DES/);
    assert.match(looking, /Looking at what DES holds/);
    assert.match(looking, /data-route="\{&quot;level&quot;:&quot;worlds&quot;\}"[^>]*>Worlds</, 'the way back up is a crumb');
    const none = screen({ status: 'none' });
    assert.match(none, /Doom's Enhancement Suite was not found in this SillyTavern/);
    assert.match(none, /data-action="des-copy-again">Look again</);
    assert.match(none, /What comes across/);
    assert.match(screen({ status: 'error', error: 'DES could not be looked at.' }), /role="alert">DES could not be looked at\.[\s\S]*Try again/);
});

test('the preview: characters, a place for each campaign and story, each chapter and what it carries, lorebooks, settings, and what is kept', async () => {
    const s = setUp();
    const plan = planFor(await lookAtDes(s.deps, s.opt));
    const html = screen({ status: 'ready', plan });
    assert.match(html, /<form class="dwe-sheet dwe-descopy" data-action="des-copy-run">/);
    assert.match(html, /Nothing in DES is changed or removed, and nothing you have here is written over/);
    assert.match(html, /Found 3 characters in DES\.[\s\S]*3 are new: 1 player character and 2 NPCs[\s\S]*1 campaign version will be added/);
    // a campaign's place: what it holds, and the choice with its suggestion picked
    assert.match(html, /<span>The Eld: 1 story and 1 lorebook<\/span><select class="dwe-input" name="campaign:camp_eld" data-action="des-copy-option"><option value="">Leave it in DES for now<\/option><optgroup label="Make it new"><option value="new:p:hask" selected>A new campaign in a new world, The Eld<\/option><option value="new:n">A new campaign in a new world of its own<\/option><\/optgroup><\/select>/);
    assert.match(html, /<span>Bloodwine: 1 story, 2 lorebooks and 1 character version<\/span>/);
    assert.match(html, /<span>Night City: nothing in it<\/span><select class="dwe-input" name="campaign:camp_nc" data-action="des-copy-option"><option value="" selected>/);
    // a story's place, its chapters, and what it carried
    assert.match(html, /<span>Bloodwine - Narrator: 2 scenes<\/span><select class="dwe-input" name="story:hask~2" data-action="des-copy-option">[\s\S]*?<option value="d:camp_bw" selected>With Bloodwine<\/option>/);
    assert.match(html, /Becomes a new story in Bloodwine › Bloodwine\./);
    assert.match(html, /<li>Before the scenes <span class="dwe-item-meta">will be copied as a finished chapter<\/span><\/li><li>The Belt Parcel <span class="dwe-item-meta">will be copied, and stays open to play<\/span><\/li>/);
    assert.match(html, /It also carries 3 items, 3 quests, 3 canon entries and 1 scene record\. They are copied once, into the new story\./);
    assert.match(html, /<h2 class="dwe-h2">Lorebooks<\/h2><ul class="dwe-plain"><li>The 7 lorebooks DES uses are SillyTavern's own, and Dooms World Engine uses SillyTavern's books as they are, so nothing is copied\. They are attached where DES had them: a campaign's to the campaign, a character's to the character, and the ones DES had on everywhere to the world\.<\/li><\/ul>/);
    assert.match(html, /<input type="checkbox" name="settings" data-action="des-copy-option" checked><span>Set Items, Dice and how Doom Scroll looks here the way DES had them<\/span>/);
    assert.match(html, /Kept for later[\s\S]*Maps, places, clocks, a world's cast and its news have no home in Dooms World Engine yet/);
    assert.match(html, /<button type="submit" class="dwe-btn dwe-btn-main">Copy from DES<\/button><span class="dwe-item-meta">3 characters, 1 campaign version, 2 new worlds, 2 new campaigns and 4 chapters<\/span>/);
    assert.equal(html.includes('<script'), false);

    // a name from DES is only ever shown as text
    const odd = planFor(await lookAtDes(setUp({ des: { ...s.des, lorebook: { ...s.des.lorebook, campaigns: { camp_bw: { id: 'camp_bw', name: '<b>Bold</b>', books: [] } } } } }).deps, s.opt));
    assert.match(screen({ status: 'ready', plan: odd }), /&lt;b&gt;Bold&lt;\/b&gt;/);
    assert.equal(screen({ status: 'ready', plan: odd }).includes('<b>Bold</b>'), false);
});

test('the preview with campaigns already here offers them, and says which chapters are here already', async () => {
    const s = setUp();
    const r = counter(11);
    let w = makeWorld('The Eld', T0, r);
    const a = addCampaign(w, 'Bloodwine', T0, r); w = a.world;
    await s.h.store.save(w);
    const plan = planFor(await lookAtDes(s.deps, s.opt));
    const html = screen({ status: 'ready', plan });
    assert.match(html, new RegExp(`name="campaign:camp_bw"[^>]*><option value="">Leave it in DES for now</option><optgroup label="It is this campaign"><option value="c:${w.id}:${a.campaign.id}" selected>The Eld › Bloodwine</option></optgroup><optgroup label="Make it new"><option value="new:w:${w.id}">A new campaign in The Eld</option>`));
    assert.match(html, new RegExp(`name="story:hask"[\\s\\S]*?<optgroup label="Into a campaign here"><option value="c:${w.id}:${a.campaign.id}">The Eld › Bloodwine</option>`));
    assert.match(html, /Becomes a new story in The Eld › Bloodwine\./);

    await (async () => { const { runDesCopy } = await import('../src/desCopyRun.js'); await runDesCopy(s.deps, {}, s.opt); })();
    const again = screen({ status: 'ready', plan: planFor(await lookAtDes(s.deps, s.opt)) });
    assert.match(again, /<li>The Belt Parcel <span class="dwe-item-meta">already here<\/span><\/li>/);
    assert.match(again, /What it carried \(3 items, 3 quests, 3 canon entries and 1 scene record\) was copied before and is not copied again\./);
    assert.match(again, /3 are already here and will be left as they are/);
    assert.match(again, /The 7 lorebooks DES uses are SillyTavern's own/);
    assert.equal(again.includes('will be attached to the campaign'), false, 'every book is where DES had it already');
    assert.match(again, /name="settings" data-action="des-copy-option"><span>/, 'settings are not ticked a second time');
    assert.match(again, /<span class="dwe-saved">Everything from DES is already here\.<\/span>/);
    assert.equal(again.includes('type="submit"'), false);
});

test('while it copies the screen says how far it is, and at the end what is here now', () => {
    const run = screen({ status: 'running', progress: { done: 3, total: 12, what: 'chapters', name: 'Bloodwine: The Belt Parcel' } });
    assert.match(run, /Copying chats: 4 of 12 \(Bloodwine: The Belt Parcel\)…[\s\S]*<progress class="dwe-progress" max="12" value="3">/);
    assert.match(run, /If it is cut short, run it again and it carries on where it stopped/);
    assert.match(screen({ status: 'running' }), /Copying: 1 of 1…/);
    const result = { worlds: 1, campaigns: 2, stories: 2, chapters: 4, noChat: 1, marked: 1, missedBooks: ['Lost Book'], attached: 5, characters: { added: 3, versions: 1, colours: 2, pictures: 3, expressions: 4, missed: ['Vex'] }, items: 4, itemsLeft: ['Anvil'], quests: 3, canon: 2, facts: 1, history: 5, settings: ['items'], kept: true, changed: [] };
    const html = screen({ status: 'done', result });
    assert.match(html, /Done\. DES is as it was, and this is here now:/);
    for (const line of [/3 characters and 1 campaign version, with 3 portraits and 4 mood pictures/, /2 dialogue colours filled in/, /1 new world and 2 new campaigns/, /4 chapters in 2 new stories, each chat a new file of its own/, /1 chapter you already had is now known as its DES scene/, /SillyTavern's lorebooks attached in 5 places, where DES had them/, /4 kinds of item in the packs and the stash/, /3 quests/, /2 canon entries and 5 lines of history in the stories' Canon lorebooks/, /1 fact filed with the characters they are about/, /the settings that match/, /maps, places, clocks and news, saved untouched for later/]) assert.match(html, line);
    assert.match(html, /1 chapter came in without a chat, because DES no longer has it\./);
    assert.match(html, /There was no room for: Anvil\./);
    assert.match(html, /SillyTavern has no lorebook of these names any more, so they were not attached: Lost Book\./);
    assert.match(html, /Some pictures could not be copied for: Vex\./);
    assert.match(html, /See your worlds[\s\S]*See the characters[\s\S]*Look again/);
    const nothing = { ...result, worlds: 0, campaigns: 0, stories: 0, chapters: 0, noChat: 0, marked: 0, missedBooks: [], attached: 0, characters: { added: 0, versions: 0, colours: 0, pictures: 0, expressions: 0, missed: [] }, items: 0, itemsLeft: [], quests: 0, canon: 0, facts: 0, history: 0, settings: [], kept: true };
    assert.match(screen({ status: 'done', result: nothing }), /Done\. Everything from DES was already here\./);
});

test('opening the screen only looks; a changed choice makes the plan again; the button copies with what the form says', async () => {
    const s = setUp();
    const { c, told } = controller(s);
    assert.equal(c.owns(DES_COPY_LEVEL), true);
    assert.equal(c.owns('characters'), false);
    await c.entered();
    assert.equal(c.view().status, 'ready');
    assert.equal(s.h.disk.files.size, 0, 'looking writes nothing');
    assert.equal(s.h.st.chats.size, 0);
    assert.ok(told.draws >= 2, 'once to say it is looking, once with the plan');

    // Leaving Bloodwine behind: its story has nowhere to go, and its version of Mara waits.
    const fields = { 'campaign:camp_eld': 'new:p:hask', 'campaign:camp_bw': '', 'campaign:camp_nc': '', 'story:hask': 'd:camp_eld', 'story:hask~2': 'd:camp_bw', settings: 'on' };
    const input = { form: form(fields), closest: (sel) => (sel === '[data-action="des-copy-option"]' ? input : null) };
    assert.equal(c.change(input), true);
    assert.deepEqual(c.view().plan.stories.map(x => x.to.kind), ['new', 'none']);
    assert.deepEqual([c.view().plan.counts.chapters, c.view().plan.characters.versions, c.view().plan.characters.waiting], [2, 0, 1]);
    assert.equal(c.change({ closest: () => null }), false, 'a change anywhere else is not this screen\'s');
    assert.equal(c.click('something-else'), false);
    assert.equal(c.submit('something-else', form({})), false);

    assert.equal(c.submit('des-copy-run', form(fields)), true);
    assert.equal(c.view().status, 'running');
    assert.equal(c.submit('des-copy-run', form(fields)), true, 'a second press while it runs starts nothing');
    await c.settled();
    assert.equal(c.view().status, 'done');
    assert.deepEqual([c.view().result.worlds, c.view().result.campaigns, c.view().result.chapters, c.view().result.characters.added, c.view().result.characters.versions], [1, 1, 2, 3, 0]);
    assert.equal('library' in c.view().result, false);
    assert.equal(told.library.characters.length, 3, 'the screens are handed the new library');
    const worlds = await worldsOf(s.h);
    assert.deepEqual(worlds.map(w => w.name), ['The Eld']);
    assert.deepEqual(told.worlds, [worlds[0].id], 'and told which worlds changed');
    assert.equal(s.h.st.chats.size, 2);

    // "Look again" shows what is left: the campaign that was left behind is still offered.
    assert.equal(c.click('des-copy-again'), true);
    await c.settled();
    assert.equal(c.view().status, 'ready');
    assert.deepEqual(c.view().plan.campaigns.map(x => [x.name, x.to.kind]), [['The Eld', 'here'], ['Bloodwine', 'new'], ['Night City', 'none']]);
    assert.equal(c.view().plan.counts.chapters, 2);
});

test('a copy that stops says so and keeps the choices; with no DES, or outside SillyTavern, there is nothing to run', async () => {
    const s = setUp();
    const { c } = controller(s);
    await c.entered();
    const create = s.h.st.createChat;
    s.h.st.createChat = async () => { throw new Error('the connection dropped'); };
    const fields = { 'campaign:camp_eld': '', 'campaign:camp_bw': 'new:n', 'campaign:camp_nc': '', 'story:hask': '', 'story:hask~2': 'd:camp_bw' };
    c.submit('des-copy-run', form(fields));
    await c.settled();
    assert.equal(c.view().status, 'failed');
    assert.match(screen(c.view()), /role="alert">The copy stopped before it finished\. Nothing was lost, and what was copied is kept\. Run it again to carry on\./);
    assert.deepEqual(c.view().plan.campaigns.map(x => x.to.kind), ['none', 'here', 'none'], 'the campaign it made is found again, and what was left behind is still left');
    assert.equal(c.view().plan.settings.on, false, 'the settings box was not ticked');
    s.h.st.createChat = create;
    c.submit('des-copy-run', form(fields));
    await c.settled();
    assert.deepEqual([c.view().status, c.view().result.campaigns, c.view().result.chapters], ['done', 0, 2]);

    const none = controller(setUp({ des: null }));
    await none.c.entered();
    assert.equal(none.c.view().status, 'none');
    none.c.submit('des-copy-run', form({}));
    assert.equal(none.c.view().status, 'none');

    const bare = setUp();
    const outside = makeDesCopyActions({ draw() {}, route: () => ({ level: DES_COPY_LEVEL }), setLibrary() {}, worldsChanged() {} }, { store: bare.h.store, characters: bare.h.characters, log: bare.opt.log });
    await outside.entered();
    assert.equal(outside.view().status, 'none');

    // A look that was overtaken, or a screen that was left, draws nothing over another screen.
    const away = controller(setUp(), { route: { level: 'worlds' } });
    await away.c.entered();
    assert.equal(away.told.draws, 0);
    assert.equal(away.c.view().status, 'ready');
});
