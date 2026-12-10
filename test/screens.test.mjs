import test from 'node:test';
import assert from 'node:assert/strict';
import { renderScreen, esc } from '../src/screens.js';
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
    raw.campaigns[0].stories[0].chapters = [{ id: 'ch_aaaa1111', title: 'The deal', status: 'ended', players: ['Jack'] }, { id: 'ch_bbbb2222' }];
    const html = renderScreen({ level: 'story', worldId: w.id, campaignId: c.id, storyId: s.id }, { world: normalizeWorld(raw) });
    assert.match(html, /The deal/);
    assert.match(html, /Ended · played as Jack/);
    assert.match(html, /Chapter 2/);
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
    const { w, c } = build();
    const r = { level: 'world', worldId: w.id };
    assert.match(renderScreen(r, { world: w, ui: { adding: true } }), /data-action="add-save"/);
    assert.match(renderScreen(r, { world: w, ui: { renaming: c.id } }), /value="Escrow"/);
    assert.match(renderScreen(r, { world: w, ui: { confirming: c.id } }), /Delete "Escrow" and everything in it\?/);
});
