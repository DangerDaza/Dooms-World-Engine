import test from 'node:test';
import assert from 'node:assert/strict';
import { renderScreen, esc, STAGE } from '../src/screens.js';
import { makeWorld, addCampaign, addStory, normalizeWorld } from '../src/model.js';

const build = () => {
    let w = makeWorld('Night City', 1);
    const c = addCampaign(w, 'Escrow', 2); w = c.world;
    const s = addStory(w, c.campaign.id, 'Jack', 3); w = s.world;
    return { w, c: c.campaign, s: s.story };
};

test('Worlds lists each world with its counts, or says there are none', () => {
    const html = renderScreen({ level: 'worlds' }, { worlds: [{ id: 'w_aaaa1111', name: 'The Eld', campaigns: 2, stories: 1, chapters: 0, updatedAt: 0 }] });
    assert.match(html, /The Eld/);
    assert.match(html, /2 campaigns · 1 story · 0 chapters/);
    assert.match(renderScreen({ level: 'worlds' }, { worlds: [] }), /No worlds yet/);
});

test('each level shows its children and a breadcrumb back up', () => {
    const { w, c, s } = build();
    const world = renderScreen({ level: 'world', worldId: w.id }, { world: w });
    assert.match(world, /Escrow/);
    assert.match(world, /New campaign/);
    const camp = renderScreen({ level: 'campaign', worldId: w.id, campaignId: c.id }, { world: w });
    assert.match(camp, /Jack/);
    assert.match(camp, /data-action="go"[^>]*&quot;level&quot;:&quot;world&quot;/);
    const story = renderScreen({ level: 'story', worldId: w.id, campaignId: c.id, storyId: s.id }, { world: w });
    assert.match(story, /No chapters yet/);
    assert.match(story, /Worlds<\/button>.*Night City<\/button>.*Escrow<\/button>.*aria-current="page">Jack/s);
});

test('chapters show their title, state and who played', () => {
    const { w, c, s } = build();
    const raw = JSON.parse(JSON.stringify(w));
    raw.campaigns[0].stories[0].chapters = [{ id: 'ch_aaaa1111', title: 'The deal', status: 'ended', players: ['char_jack0001', 'char_gone0001'] }, { id: 'ch_bbbb2222' }];
    const library = { characters: [{ id: 'char_jack0001', name: 'Jack', kind: 'player' }] };
    const html = renderScreen({ level: 'story', worldId: w.id, campaignId: c.id, storyId: s.id }, { world: normalizeWorld(raw), library });
    assert.match(html, /The deal/);
    assert.match(html, /Finished<\/span>/, 'a finished chapter says so');
    assert.match(html, /<span class="dwe-item-meta">as Jack</, 'who played it, by the names the library still knows');
    assert.match(html, /Chapter 2/);
    assert.match(html, /data-action="chapter-enter" data-id="ch_aaaa1111"/);
});

test('names are escaped', () => {
    const html = renderScreen({ level: 'worlds' }, { worlds: [{ id: 'w_aaaa1111', name: '<img src=x onerror=alert(1)>', campaigns: 0, stories: 0, chapters: 0 }] });
    assert.ok(!html.includes('<img'));
    assert.equal(esc('"a" & \'b\''), '&quot;a&quot; &amp; &#39;b&#39;');
});

test('a missing campaign or story falls back one level with a note', () => {
    const { w, c } = build();
    assert.match(renderScreen({ level: 'campaign', worldId: w.id, campaignId: 'c_gone0000' }, { world: w }), /no longer in this world/);
    assert.match(renderScreen({ level: 'story', worldId: w.id, campaignId: c.id, storyId: 's_gone0000' }, { world: w }), /no longer in this campaign/);
});

test('add, rename and delete-confirm states render their forms', () => {
    const { w, c, s } = build();
    const r = { level: 'campaign', worldId: w.id, campaignId: c.id };    // a world's campaigns are cards with a form of their own: test/campaigns.test.mjs
    assert.match(renderScreen(r, { world: w, ui: { storyForm: true } }), /data-action="story-start"/);    // a new story has a form of its own: test/openings.test.mjs
    assert.match(renderScreen(r, { world: w, ui: { renaming: s.id } }), /value="Jack"/);
    assert.match(renderScreen(r, { world: w, ui: { confirming: s.id } }), /Delete "Jack" and everything in it\?/);
});

test('each level shows its description, or offers to add one', () => {
    const { w, c } = build();
    const r = { level: 'world', worldId: w.id };
    assert.match(renderScreen(r, { world: w }), /No description yet/);
    assert.match(renderScreen(r, { world: { ...w, about: 'Rain & <neon>' } }), /Rain &amp; &lt;neon&gt;/);
    assert.match(renderScreen(r, { world: w, ui: { editingAbout: true } }), /data-action="about-save"/);
    assert.match(renderScreen({ level: 'campaign', worldId: w.id, campaignId: c.id }, { world: w }), /Add description/);
});

test('the start form lists player characters and saved openings, and keeps a draft', () => {
    const { w, c, s } = build();
    const route = { level: 'story', worldId: w.id, campaignId: c.id, storyId: s.id };
    const none = renderScreen(route, { world: w, library: { characters: [{ id: 'char_ana00001', name: 'Ana', kind: 'npc' }] }, ui: { starting: true } });
    assert.match(none, /needs at least one player character/);
    const library = { characters: [{ id: 'char_jack0001', name: 'Jack', kind: 'player' }, { id: 'char_eli00001', name: 'Eli', kind: 'player' }, { id: 'char_ana00001', name: 'Ana', kind: 'npc' }] };
    const world = { ...w, campaigns: w.campaigns.map(x => (x.id === c.id ? { ...x, openings: [{ id: 'op_aaaa1111', title: 'Rain', text: 'It rains.' }] } : x)) };    // one of the campaign's intros
    const html = renderScreen(route, { world, library, ui: { starting: true } });
    assert.match(html, /data-action="chapter-start"/);
    assert.match(html, /value="char_jack0001">/);
    assert.ok(!html.includes('char_ana00001'), 'non-player characters are not offered');
    assert.match(html, /value="op_aaaa1111">/);
    assert.match(html, /value="new" checked/);
    const kept = renderScreen(route, { world, library, ui: { starting: true, error: 'Pick at least one player character.', draft: { title: 'Ch 1', players: ['char_eli00001'], openingId: 'op_aaaa1111', opening: 'draft <text>', keepOpening: true } } });
    assert.match(kept, /value="Ch 1"/);
    assert.match(kept, /value="char_eli00001" checked/);
    assert.match(kept, /value="op_aaaa1111" checked/);
    assert.match(kept, /draft &lt;text&gt;<\/textarea>/);
    assert.equal((kept.match(/Pick at least one player character/g) || []).length, 1, 'the error shows once, in the form');
});

test('the top bar names the app and its stage, and the name leads back to Worlds', () => {
    assert.equal(STAGE, 'Alpha');
    for (const route of [{ level: 'worlds' }, { level: 'characters' }, { level: 'lorebooks' }, { level: 'settings' }]) {
        const html = renderScreen(route, {});
        assert.match(html, /<div class="dwe-head-row"><button type="button" class="dwe-brand" data-action="go" data-route="[^"]*worlds[^"]*" title="All worlds">/, route.level);
        assert.match(html, /<span class="dwe-brand-name">Dooms World Engine<\/span><span class="dwe-brand-stage">Alpha<\/span><\/button>/, route.level);
    }
});
