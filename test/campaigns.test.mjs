/**
 * A world's campaigns as cards: the symbol a campaign keeps, the drawn
 * symbols, the cards and their form as markup, and what the buttons do.
 * All of it without a browser; test/campaigns.browser.test.mjs opens one.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeWorld, addCampaign, addStory, addChapter, setCampaign, normalizeWorld, findCampaign, MAX_NAME, MAX_ABOUT } from '../src/model.js';
import { ICONS, DEFAULT_ICON, iconOf, iconSvg } from '../src/icons.js';
import { renderCampaignCards, renderIconPicker, campaignFormOpen, brief, CARD_ABOUT } from '../src/campaignScreens.js';
import { makeCampaignActions } from '../src/campaignActions.js';
import { renderScreen } from '../src/screens.js';

/** A world with "Escrow" (two stories, three chapters, a description) and "Paper Crown" (nothing in it yet). */
function build() {
    let n = 0;
    const rnd = () => ((n++ * 7) % 36) / 36;    // ids that differ, the same on every run
    let w = makeWorld('Night City', 1, rnd);
    const a = addCampaign(w, { name: 'Escrow', icon: 'briefcase', about: 'A deal gone sideways.' }, 2, rnd); w = a.world;
    const s1 = addStory(w, a.campaign.id, 'Jack', 3, rnd); w = s1.world;
    const s2 = addStory(w, a.campaign.id, 'Eli', 4, rnd); w = s2.world;
    w = addChapter(w, a.campaign.id, s1.story.id, { title: 'The drop' }, 5, rnd).world;
    w = addChapter(w, a.campaign.id, s1.story.id, { title: 'What is owed' }, 6, rnd).world;
    w = addChapter(w, a.campaign.id, s2.story.id, { title: 'Noodles' }, 7, rnd).world;
    const b = addCampaign(w, 'Paper Crown', 8, rnd); w = b.world;
    return { w, escrow: a.campaign.id, crown: b.campaign.id };
}

// ─── The model ─────────────────────────────────────────────────────────────

test('a campaign keeps a symbol, and one from before symbols reads as none picked', () => {
    const { w, escrow, crown } = build();
    assert.equal(findCampaign(w, escrow).icon, 'briefcase');
    assert.equal(findCampaign(w, escrow).about, 'A deal gone sideways.');
    assert.equal(findCampaign(w, crown).icon, '', 'made with only a name: no symbol picked');

    const old = JSON.parse(JSON.stringify(w));
    for (const c of old.campaigns) delete c.icon;    // a file saved before campaigns had symbols
    const read = normalizeWorld(old);
    assert.deepEqual(read.campaigns.map(c => c.icon), ['', '']);
    assert.equal(read.campaigns[0].stories.length, 2, 'and nothing else of it is touched');

    for (const bad of [5, null, ['sword'], 'Sword', 'sw ord', '<svg>', '../x', 'a'.repeat(41)]) {
        assert.equal(normalizeWorld({ ...old, campaigns: [{ ...old.campaigns[0], icon: bad }] }).campaigns[0].icon, '', `${JSON.stringify(bad)} is not a symbol's id`);
    }
    assert.equal(normalizeWorld({ ...old, campaigns: [{ ...old.campaigns[0], icon: 'not-drawn-yet' }] }).campaigns[0].icon, 'not-drawn-yet', 'an id is kept even if this version has no drawing for it');
});

test('a campaign\'s name, symbol and description change together, and nothing else of it does', () => {
    const { w, escrow, crown } = build();
    const before = findCampaign(w, escrow);
    const next = setCampaign(w, escrow, { name: '  Escrow,   closed ', icon: 'key', about: 'Paid in full.\n\nAlmost.  ' }, 50);
    const after = findCampaign(next, escrow);
    assert.equal(after.name, 'Escrow, closed');
    assert.equal(after.icon, 'key');
    assert.equal(after.about, 'Paid in full.\n\nAlmost.');
    assert.equal(after.id, before.id);
    assert.equal(after.createdAt, before.createdAt);
    assert.deepEqual(after.stories, before.stories, 'its stories and chapters are as they were');
    assert.equal(next.updatedAt, 50);
    assert.deepEqual(findCampaign(next, crown), findCampaign(w, crown), 'the other campaign is untouched');
    assert.equal(findCampaign(w, escrow).name, 'Escrow', 'the world handed in is not changed');

    assert.equal(findCampaign(setCampaign(w, escrow, { icon: 'moon' }, 51), escrow).name, 'Escrow', 'only what the patch holds changes');
    assert.equal(findCampaign(setCampaign(w, escrow, { icon: '<b>' }, 51), escrow).icon, '', 'a symbol that is not an id clears it');
    assert.equal(findCampaign(setCampaign(w, escrow, { id: 'c_other00000', stories: [], lorebooks: ['lb_aaaa1111'] }, 51), escrow).stories.length, 2, 'a patch cannot reach anything else');
    assert.equal(setCampaign(w, 'c_gone000000', { name: 'x' }, 52), w, 'the same world back when the campaign is not there');
    assert.equal(findCampaign(setCampaign(w, escrow, { name: 'n'.repeat(200), about: 'a'.repeat(5000) }, 53), escrow).name.length, MAX_NAME);
    assert.equal(findCampaign(setCampaign(w, escrow, { about: 'a'.repeat(5000) }, 53), escrow).about.length, MAX_ABOUT);
});

// ─── The symbols ───────────────────────────────────────────────────────────

test('the symbols: each has an id a file can keep, a name, and a drawing in the colour of the words round it', () => {
    assert.ok(ICONS.length >= 36, 'a good few to choose from');
    assert.equal(new Set(ICONS.map(i => i.id)).size, ICONS.length, 'no id twice');
    assert.equal(new Set(ICONS.map(i => i.label)).size, ICONS.length, 'no name twice');
    let w = makeWorld('W', 1);
    for (const icon of ICONS) {
        assert.match(icon.id, /^[a-z0-9-]{1,40}$/);
        assert.ok(icon.label && icon.label === icon.label.trim());
        const made = addCampaign(w, { name: icon.label, icon: icon.id }, 2);
        assert.equal(made.campaign.icon, icon.id, `${icon.id} survives being saved`);
        // Line drawings only: shapes, in no colour of their own, with nothing that could run or load.
        const tags = [...icon.body.matchAll(/<\/?([a-z]+)/g)].map(m => m[1]);
        for (const t of tags) assert.ok(['path', 'circle', 'ellipse', 'rect', 'g'].includes(t), `${icon.id} uses <${t}>`);
        assert.ok(!/#[0-9a-f]{3,8}\b|rgb|hsl|url\(|href|style=|\son[a-z]+=/i.test(icon.body), `${icon.id} names no colour and links to nothing`);
        for (const m of icon.body.matchAll(/(fill|stroke)="([^"]*)"/g)) assert.ok(['currentColor', 'none'].includes(m[2]), `${icon.id}: ${m[0]}`);
    }
    assert.equal(iconOf(DEFAULT_ICON).id, 'banner');
    assert.equal(iconOf('').id, 'banner', 'none picked: the plain banner');
    assert.equal(iconOf('not-drawn-yet').id, 'banner', 'an id this version does not have: the plain banner');
    assert.equal(iconOf('skull').label, 'Skull');
    const svg = iconSvg('skull');
    assert.match(svg, /^<svg class="dwe-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor"[^>]* aria-hidden="true" focusable="false">/);
    assert.ok(svg.includes(iconOf('skull').body));
    assert.match(iconSvg('x', 'a"b'), /class="a&quot;b"/);
});

// ─── The cards ─────────────────────────────────────────────────────────────

test('the cards: a symbol, the name, a short description and what it holds; the whole card opens the campaign', () => {
    const { w, escrow, crown } = build();
    const html = renderCampaignCards(w, {});
    assert.match(html, /<h2 class="dwe-h2">Campaigns<\/h2>/);
    assert.equal(html.split('<li class="dwe-ccard"').length - 1, 2, 'a card for each campaign');
    const cards = html.split('<li class="dwe-ccard');
    const first = cards[1];
    assert.ok(first.includes(`data-action="go" data-route="{&quot;level&quot;:&quot;campaign&quot;,&quot;worldId&quot;:&quot;${w.id}&quot;,&quot;campaignId&quot;:&quot;${escrow}&quot;}"`));
    assert.match(first, /class="dwe-ccard-open dwe-item-open"/, 'opened by the same selector as every other list');
    assert.ok(first.includes(`<span class="dwe-ccard-symbol">${iconSvg('briefcase')}</span>`));
    assert.match(first, /<span class="dwe-ccard-name">Escrow<\/span>/);
    assert.match(first, /<span class="dwe-ccard-about">A deal gone sideways\.<\/span>/);
    assert.equal(first.match(/<span class="dwe-ccard-meta">(.*?)<\/span><\/span>/)[1].replace(/<[^>]+>/g, ''), '2 stories · 3 chapters');
    assert.ok(first.includes(`data-action="campaign-edit" data-id="${escrow}" aria-label="Edit Escrow">Edit</button>`), 'Edit is a button of its own, always there');
    assert.ok(first.indexOf('campaign-edit') > first.indexOf('</button>'), 'and not inside the button that opens the card');

    const second = cards[2];
    assert.ok(second.includes(iconSvg('banner')), 'no symbol picked: the plain banner');
    assert.match(second, /dwe-ccard-about-none">No description yet\./);
    assert.match(second.replace(/<[^>]+>/g, ''), /0 stories · 0 chapters/);
    assert.ok(second.includes(`data-id="${crown}"`));

    const add = cards[3];
    assert.match(add, /^ dwe-ccard-new">/);
    assert.match(add, /data-action="campaign-new"/);
    assert.equal(add.slice(add.indexOf('<button')).replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim(), '+ New campaign');
    assert.ok(!html.includes('No campaigns in this world yet'));

    const empty = renderCampaignCards(makeWorld('Empty', 1), {});
    assert.match(empty, /No campaigns in this world yet\./);
    assert.match(empty, /data-action="campaign-new"/);
});

test('a card shows the start of a long description, cut at a word, and never trusts what was typed', () => {
    const long = `${'Nine days of rain and nobody is answering. '.repeat(20)}`;
    const cut = brief(long);
    assert.ok(cut.length <= CARD_ABOUT + 1);
    assert.match(cut, /[a-z]…$/, 'ends on a whole word');
    assert.equal(brief('Short  and\n\nsweet. '), 'Short and sweet.', 'one line, however it was typed');
    assert.equal(brief(''), '');
    assert.equal(brief('x'.repeat(400)).length, CARD_ABOUT + 1, 'one long word is cut where it must be');

    let w = makeWorld('W', 1);
    w = addCampaign(w, { name: '<img src=x onerror=alert(1)>', icon: 'sword', about: `"><script>alert(2)</script> ${long}` }, 2).world;
    const html = renderCampaignCards(w, {});
    assert.ok(!html.includes('<img') && !html.includes('<script'));
    assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;<\/span>/);
    assert.match(html, /aria-label="Edit &lt;img src=x onerror=alert\(1\)&gt;"/);
    assert.match(html, /&quot;&gt;&lt;script&gt;/);
    assert.ok(html.length < 3000, 'the card is handed a short piece of the description, not all of it');
    assert.match(renderCampaignCards(addCampaign(makeWorld('W', 1), '', 2).world, {}), /Untitled campaign/);
});

// ─── The form ──────────────────────────────────────────────────────────────

test('the form for a new campaign: a name, the symbols to pick from, a description', () => {
    const { w } = build();
    const ui = { campaignForm: 'new' };
    assert.equal(campaignFormOpen(w, ui), true);
    const html = renderCampaignCards(w, ui);
    assert.match(html, /^<form class="dwe-cform dwe-sheet" data-action="campaign-save">\s*<h2 class="dwe-h2 dwe-cform-head">New campaign<\/h2>/);
    assert.ok(!html.includes('dwe-ccards'), 'the form stands in place of the cards');
    assert.match(html, /<input class="dwe-input" name="name" maxlength="80" value="" placeholder="Name of the new campaign" autofocus required>/);
    assert.ok(html.indexOf('name="name"') < html.indexOf('name="icon"'), 'the name comes first: type it and press Enter');
    assert.equal(html.split('type="radio" name="icon"').length - 1, ICONS.length, 'every symbol is a choice');
    assert.equal(html.split(' checked>').length - 1, 1);
    assert.match(html, /value="banner" checked>/, 'the plain banner to start with');
    assert.match(html, /<textarea class="dwe-input dwe-textarea dwe-textarea-short" name="about" maxlength="2000"[^>]*><\/textarea>/);
    assert.match(html, /<button type="submit" class="dwe-btn dwe-btn-main">Create<\/button>/);
    assert.match(html, /data-action="campaign-cancel">Cancel</);
    assert.ok(!html.includes('campaign-delete'), 'nothing to delete yet');

    const picker = renderIconPicker('moon');
    assert.match(picker, /<fieldset class="dwe-fieldset dwe-icon-picker"><legend>Symbol<\/legend>/);
    assert.ok(picker.includes(`<label class="dwe-icon-pick" title="Moon"><input type="radio" name="icon" value="moon" checked><span class="dwe-icon-face">${iconSvg('moon')}</span><span class="dwe-icon-word">Moon</span></label>`), 'each choice has its picture and its name');
    assert.match(renderIconPicker('nope'), /value="banner" checked>/);
    assert.match(renderIconPicker('', { name: 'sign', legend: 'Sign' }), /<legend>Sign<\/legend>[\s\S]*name="sign" value="banner" checked/);
});

test('the form for a campaign being edited: what it has now, or what was typed, and deleting asks first', () => {
    const { w, escrow, crown } = build();
    const html = renderCampaignCards(w, { campaignForm: escrow });
    assert.ok(html.startsWith(`<form class="dwe-cform dwe-sheet" data-action="campaign-save" data-id="${escrow}">`));
    assert.match(html, /<h2 class="dwe-h2 dwe-cform-head" tabindex="-1" autofocus>Edit campaign<\/h2>/, 'an edit starts at its heading, so a phone keeps its keyboard down');
    assert.match(html, /name="name" maxlength="80" value="Escrow" placeholder="Name" required>/);
    assert.match(html, /value="briefcase" checked>/);
    assert.equal(html.split(' checked>').length - 1, 1);
    assert.match(html, />A deal gone sideways\.<\/textarea>/);
    assert.match(html, /<button type="submit" class="dwe-btn dwe-btn-main">Save<\/button>/);
    assert.ok(html.includes(`data-action="campaign-delete-ask" data-id="${escrow}">Delete campaign</button>`));
    assert.ok(!html.includes('campaign-delete-yes'));

    const typed = renderCampaignCards(w, { campaignForm: escrow, draft: { name: 'Escrow "two"', icon: 'key', about: '</textarea><b>' } });
    assert.match(typed, /value="Escrow &quot;two&quot;"/);
    assert.match(typed, /value="key" checked>/);
    assert.match(typed, />&lt;\/textarea&gt;&lt;b&gt;<\/textarea>/);

    const asking = renderCampaignCards(w, { campaignForm: escrow, confirming: escrow, draft: { name: 'Typed', icon: 'key', about: '' } });
    assert.match(asking, /Delete "Escrow" and everything in it \(2 stories, 3 chapters\)\?/, 'it says what goes with it, by its saved name');
    assert.ok(asking.includes(`class="dwe-btn dwe-btn-danger" data-action="campaign-delete-yes" data-id="${escrow}">Delete</button>`));
    assert.match(asking, /data-action="campaign-delete-no">Keep</);
    assert.match(asking, /value="Typed"/, 'what was typed is still in the form');
    assert.ok(!asking.includes('type="submit"'), 'the question is answered first');
    assert.match(renderCampaignCards(w, { campaignForm: crown, confirming: crown }), /Delete "Paper Crown"\? It has no stories yet\./);
    assert.ok(!renderCampaignCards(w, { campaignForm: crown, confirming: escrow }).includes('campaign-delete-yes'), 'a question about another campaign is not this form\'s');

    assert.equal(campaignFormOpen(w, { campaignForm: 'c_gone000000' }), false);
    assert.match(renderCampaignCards(w, { campaignForm: 'c_gone000000' }), /dwe-ccards/, 'a campaign that is gone has no form: the cards again');
});

test('a world\'s screen shows the cards, and a note about saving shows in the form while it is up', () => {
    const { w, escrow } = build();
    const r = { level: 'world', worldId: w.id };
    const world = renderScreen(r, { world: w });
    assert.match(world, /dwe-ccards/);
    assert.ok(world.indexOf('dwe-ccards') < world.indexOf('About this world') && world.indexOf('About this world') < world.indexOf('dwe-about'), 'the cards come first, then what the world is about');
    assert.ok(!world.includes('data-action="add-open"') && !world.includes('data-action="rename-open"'), 'the old list and its buttons are gone from this screen');

    const failed = renderScreen(r, { world: w, ui: { error: 'That change could not be saved.' } });
    assert.ok(failed.indexOf('dwe-error') < failed.indexOf('dwe-about'), 'with the cards up, the note is at the top of the screen');

    const inForm = renderScreen(r, { world: w, ui: { campaignForm: escrow, error: 'A campaign needs a name.' } });
    assert.equal(inForm.split('class="dwe-error"').length - 1, 1, 'said once');
    assert.ok(inForm.indexOf('dwe-error') > inForm.indexOf('data-action="campaign-save"'), 'inside the form, beside what was typed');
    assert.match(renderScreen({ level: 'campaign', worldId: w.id, campaignId: escrow }, { world: w }), /Stories/, 'a card leads to the campaign\'s stories, as before');
});

// ─── The buttons ───────────────────────────────────────────────────────────

/** The actions over a pretend app: the screen's state, a store that can be made to fail, and forms as plain objects. */
function rig(world) {
    const t = { world, ui: {}, saves: 0, fail: false };
    const BLANK = { campaignForm: '', confirming: '', draft: null, error: '' };
    const host = {
        world: () => t.world,
        setWorld(w) { t.world = w; },
        setUi(patch) { t.ui = { ...t.ui, ...patch }; },
        openUi(patch) { t.ui = { ...BLANK, ...patch }; },
        async change(fn) {
            try { await fn(); t.ui = { ...BLANK }; return true; } catch { t.ui = { ...BLANK, error: 'That change could not be saved. Nothing was lost; try again.' }; return false; }
        },
    };
    const worlds = { async save(w) { if (t.fail) throw new Error('offline'); t.saves++; return w; } };
    const form = (fields, id = '') => ({ dataset: id ? { id } : {}, fields });
    const button = (id = '', inForm = null) => ({ dataset: id ? { id } : {}, closest: (sel) => (sel === 'form' ? inForm : null) });
    t.form = form;
    t.button = button;
    t.actions = makeCampaignActions(host, { worlds, readForm: (f) => ({ get: (k) => f.fields[k] }), now: () => 99 });
    return t;
}
const settle = () => new Promise(r => setTimeout(r, 0));

test('the buttons: make a campaign with its symbol and description, and edit one', async () => {
    const { w, escrow } = build();
    const t = rig(w);
    assert.equal(t.actions.click('rename-open', t.button()), false, 'not one of these');
    assert.equal(t.actions.submit('add-save', t.form({})), false);

    assert.equal(t.actions.click('campaign-new', t.button()), true);
    assert.deepEqual(t.ui, { campaignForm: 'new', confirming: '', draft: null, error: '' });
    assert.equal(t.actions.submit('campaign-save', t.form({ name: ' Bloodwine ', icon: 'chalice', about: 'A court that wakes at dusk.' })), true);
    await settle();
    assert.equal(t.world.campaigns.length, 3);
    const made = t.world.campaigns[2];
    assert.deepEqual([made.name, made.icon, made.about, made.createdAt], ['Bloodwine', 'chalice', 'A court that wakes at dusk.', 99]);
    assert.match(made.id, /^c_[a-z0-9]{10}$/);
    assert.equal(t.ui.campaignForm, '', 'saved: the cards again');
    assert.equal(t.saves, 1);

    t.actions.click('campaign-edit', t.button(escrow));
    assert.equal(t.ui.campaignForm, escrow);
    t.actions.submit('campaign-save', t.form({ name: 'Escrow II', icon: 'key', about: '' }, escrow));
    await settle();
    const edited = findCampaign(t.world, escrow);
    assert.deepEqual([edited.name, edited.icon, edited.about, edited.stories.length], ['Escrow II', 'key', '', 2]);
    assert.equal(t.world.campaigns.length, 3, 'edited, not added');

    t.actions.click('campaign-new', t.button());
    t.actions.click('campaign-cancel', t.button());
    assert.equal(t.ui.campaignForm, '');
    assert.equal(t.saves, 2, 'cancel saves nothing');

    // A form with only a name box sent by Enter, as the older tests and a quick hand do it.
    t.actions.submit('campaign-save', t.form({ name: 'Quick' }));
    await settle();
    assert.deepEqual([t.world.campaigns[3].name, t.world.campaigns[3].icon, t.world.campaigns[3].about], ['Quick', '', '']);
});

test('the buttons: nothing typed is lost to a missing name or a save that fails', async () => {
    const { w, escrow } = build();
    const t = rig(w);
    t.actions.click('campaign-new', t.button());
    t.actions.submit('campaign-save', t.form({ name: '   ', icon: 'moon', about: 'Kept.' }));
    await settle();
    assert.equal(t.world.campaigns.length, 2, 'nothing made without a name');
    assert.deepEqual(t.ui, { campaignForm: 'new', confirming: '', draft: { name: '   ', icon: 'moon', about: 'Kept.' }, error: 'A campaign needs a name.' });

    t.fail = true;
    t.actions.submit('campaign-save', t.form({ name: 'Escrow II', icon: 'key', about: 'Typed a lot.' }, escrow));
    await settle();
    assert.equal(findCampaign(t.world, escrow).name, 'Escrow', 'not changed');
    assert.equal(t.ui.campaignForm, escrow, 'the form is up again');
    assert.deepEqual(t.ui.draft, { name: 'Escrow II', icon: 'key', about: 'Typed a lot.' });
    assert.match(t.ui.error, /could not be saved/);

    t.fail = false;
    t.actions.submit('campaign-save', t.form({ name: 'Ghost' }, 'c_gone000000'));
    await settle();
    assert.equal(t.ui.error, 'That campaign is no longer in this world.');
    assert.equal(t.ui.campaignForm, '');
    assert.equal(t.saves, 0);
});

test('the buttons: deleting asks first, keeps what was typed while it asks, and Keep changes nothing', async () => {
    const { w, escrow } = build();
    const t = rig(w);
    t.actions.click('campaign-edit', t.button(escrow));
    const open = t.form({ name: 'Half typed', icon: 'skull', about: 'x' }, escrow);
    t.actions.click('campaign-delete-ask', t.button(escrow, open));
    assert.equal(t.ui.confirming, escrow);
    assert.equal(t.ui.campaignForm, escrow, 'still in the form');
    assert.deepEqual(t.ui.draft, { name: 'Half typed', icon: 'skull', about: 'x' });
    assert.equal(t.world.campaigns.length, 2, 'asking deletes nothing');

    t.actions.click('campaign-delete-no', t.button('', open));
    assert.equal(t.ui.confirming, '');
    assert.deepEqual(t.ui.draft, { name: 'Half typed', icon: 'skull', about: 'x' });
    assert.equal(t.world.campaigns.length, 2);
    assert.equal(t.saves, 0);

    t.actions.click('campaign-delete-ask', t.button(escrow, open));
    t.actions.click('campaign-delete-yes', t.button(escrow, open));
    await settle();
    assert.deepEqual(t.world.campaigns.map(c => c.name), ['Paper Crown']);
    assert.equal(t.world.updatedAt, 99);
    assert.equal(t.ui.campaignForm, '');
    assert.equal(t.saves, 1);
});
