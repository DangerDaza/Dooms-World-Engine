/**
 * The D button's pure half (src/dButton.js): what its menu offers, where
 * it comes to rest, and its section on the Settings screen. What it does
 * on a page is in test/dButton.browser.test.mjs.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_PLACE, LEADS_TO, backAfter, menuFor, menuHtml, normalizePlace, normalizePrefs, placeAt, placeOf } from '../src/dButton.js';
import { renderSettings } from '../src/settingsScreens.js';

const IN_PHONE = { route: { level: 'settings', section: 'phone' } };    // the section of Settings these are in (src/settingsSections.js)
import { makeSettings } from '../src/settings.js';

const labels = (state) => menuFor(state).map(item => `${item.do}: ${item.label}`);

test('the D button\'s menu: the way in from SillyTavern, Worlds, the Workshop and Settings from anywhere, and the way back', () => {
    assert.deepEqual(labels({ open: false }), ['open: Open Dooms World Engine', 'workshop: Workshop', 'settings: Settings', 'notices: Notifications']);
    assert.deepEqual(labels({ open: false, level: 'worlds' }), ['open: Open Dooms World Engine', 'workshop: Workshop', 'settings: Settings', 'notices: Notifications'], 'left on Worlds: "open" leads there already');
    assert.deepEqual(labels({ open: false, level: 'settings', cameFrom: { level: 'chapter' } }), ['open: Open Dooms World Engine', 'worlds: Worlds', 'workshop: Workshop', 'settings: Settings', 'notices: Notifications'], 'closed is closed, wherever it was left');

    assert.deepEqual(labels({ open: true, level: 'worlds' }), ['workshop: Workshop', 'settings: Settings', 'notices: Notifications', 'own: Show SillyTavern\'s own screen']);
    assert.deepEqual(labels({ open: true, level: 'chapter' }), ['worlds: Worlds', 'workshop: Workshop', 'settings: Settings', 'notices: Notifications', 'own: Show SillyTavern\'s own screen']);
    assert.deepEqual(labels({ open: true, level: 'lorebook' }), ['worlds: Worlds', 'workshop: Workshop', 'settings: Settings', 'notices: Notifications', 'own: Show SillyTavern\'s own screen']);
    assert.deepEqual(labels({ open: true, level: 'chapter', cameFrom: { level: 'story' } }), ['worlds: Worlds', 'workshop: Workshop', 'settings: Settings', 'notices: Notifications', 'own: Show SillyTavern\'s own screen'], 'no way back is offered from a screen the button did not lead to');

    // where they already are is not offered; the way back is, when the button brought them here
    assert.deepEqual(labels({ open: true, level: 'settings' }), ['worlds: Worlds', 'workshop: Workshop', 'notices: Notifications', 'own: Show SillyTavern\'s own screen']);
    assert.deepEqual(labels({ open: true, level: 'settings', cameFrom: { level: 'chapter', chapterId: 'ch_1' } }), ['worlds: Worlds', 'back: Back to the chapter', 'workshop: Workshop', 'notices: Notifications', 'own: Show SillyTavern\'s own screen']);
    for (const level of ['characters', 'character', 'stats']) {
        assert.deepEqual(labels({ open: true, level }), ['worlds: Worlds', 'settings: Settings', 'notices: Notifications', 'own: Show SillyTavern\'s own screen'], `${level} is a Workshop screen`);
        assert.deepEqual(labels({ open: true, level, cameFrom: { level: 'chapter' } }), ['worlds: Worlds', 'back: Back to the chapter', 'settings: Settings', 'notices: Notifications', 'own: Show SillyTavern\'s own screen']);
    }
    for (const [level, label] of [['story', 'Back to the story'], ['campaign', 'Back to the campaign'], ['world', 'Back to the world'], ['character', 'Back to the character'], ['lorebooks', 'Back to Lorebooks'], ['lorebook', 'Back to the lorebook'], ['lore-entry', 'Back to the lorebook entry'], ['lore-import', 'Back to where you were']]) {
        assert.equal(menuFor({ open: true, level: 'settings', cameFrom: { level } }).find(item => item.do === 'back').label, label);
    }
});

test('the D button\'s menu: the prompt viewer while a chapter is in play, from SillyTavern\'s screen and from the app', () => {
    assert.deepEqual(labels({ open: false, chapter: true }), ['open: Open Dooms World Engine', 'workshop: Workshop', 'settings: Settings', 'prompt: Prompt viewer', 'notices: Notifications']);
    assert.deepEqual(labels({ open: true, level: 'chapter', chapter: true }), ['worlds: Worlds', 'workshop: Workshop', 'settings: Settings', 'prompt: Prompt viewer', 'notices: Notifications', 'own: Show SillyTavern\'s own screen']);
    assert.deepEqual(labels({ open: true, level: 'settings', chapter: true }), ['worlds: Worlds', 'workshop: Workshop', 'prompt: Prompt viewer', 'notices: Notifications', 'own: Show SillyTavern\'s own screen']);
    assert.deepEqual(labels({ open: true, level: 'prompt', chapter: true }), ['worlds: Worlds', 'workshop: Workshop', 'settings: Settings', 'notices: Notifications', 'own: Show SillyTavern\'s own screen'], 'not offered on the viewer itself');
    assert.deepEqual(labels({ open: true, level: 'chapter', chapter: false }), ['worlds: Worlds', 'workshop: Workshop', 'settings: Settings', 'notices: Notifications', 'own: Show SillyTavern\'s own screen'], 'no chapter in play: there is no prompt of ours to show');
    assert.equal(backAfter({ level: 'prompt' }, null), null, 'from the viewer to the Workshop or Settings: the menu has its own line for the viewer, so no "back"');
});

test('the D button\'s menu: the notification log from anywhere, but not on itself', () => {
    assert.equal(menuFor({ open: false }).some(item => item.do === 'notices'), true, 'from SillyTavern\'s own screen too');
    assert.equal(menuFor({ open: true, level: 'chapter' }).some(item => item.do === 'notices'), true);
    assert.deepEqual(labels({ open: true, level: 'notices' }), ['worlds: Worlds', 'workshop: Workshop', 'settings: Settings', 'own: Show SillyTavern\'s own screen'], 'not offered on the log itself');
    assert.equal(backAfter({ level: 'notices' }, null), null, 'it has its own line, so no "back" to it');
});

test('Worlds, the top of the app, is in the D button\'s menu on every screen but Worlds itself', () => {
    const LEVELS = ['world', 'campaign', 'story', 'chapter', 'characters', 'character', 'stats', 'des-copy', 'lorebooks', 'lorebook', 'lore-entry', 'settings', 'adopt-chat', 'prompt'];
    for (const level of LEVELS) {
        for (const open of [true, false]) {
            const items = menuFor({ open, level, chat: true, cameFrom: { level: 'story' } });
            assert.equal(items.filter(item => item.do === 'worlds').length, 1, `${level}, ${open ? 'open' : 'closed'}`);
            assert.equal(items[open ? 0 : 1].do, 'worlds', `${level}: it comes first, after "open" when the app is away`);
        }
    }
    assert.equal(menuFor({ open: true, level: 'worlds' }).some(item => item.do === 'worlds'), false, 'not offered where they already are');
    assert.equal(menuFor({ open: false, level: 'worlds' }).some(item => item.do === 'worlds'), false, 'nor twice when "open" leads there');
});

test('the D button leads to the Workshop\'s front page and to Settings, and knows which screens are which', () => {
    assert.deepEqual(LEADS_TO, { worlds: { level: 'worlds' }, workshop: { level: 'characters' }, settings: { level: 'settings' }, adopt: { level: 'adopt-chat' }, cast: { level: 'chat' }, prompt: { level: 'prompt' }, notices: { level: 'notices' } });
    assert.deepEqual(['settings', 'characters', 'character', 'stats'].map(placeOf), ['settings', 'workshop', 'workshop', 'workshop']);
    assert.deepEqual(['worlds', 'world', 'campaign', 'story', 'chapter', 'lorebooks', 'lorebook', 'des-copy', '', undefined].map(placeOf), ['', '', '', '', '', '', '', '', '', ''], 'the copy from DES brings worlds as well as characters, so it is no Workshop screen');
});

test('where "back" leads after the D button has taken them somewhere', () => {
    const chapter = { level: 'chapter', worldId: 'w_1', chapterId: 'ch_1' };
    const sheet = { level: 'character', characterId: 'char_1' };
    assert.equal(backAfter(null, null), null, 'from SillyTavern\'s screen there is nowhere in the app to go back to');
    assert.equal(backAfter(null, chapter), null, 'and what was remembered before no longer counts');
    assert.equal(backAfter(chapter, null), chapter);
    assert.equal(backAfter({ level: 'world', worldId: 'w_1' }, chapter).level, 'world', 'a new start replaces an old one');

    // from one of the menu's places to the other, back is still where they first were
    assert.equal(backAfter({ level: 'settings' }, chapter), chapter);
    assert.equal(backAfter({ level: 'characters' }, chapter), chapter);
    assert.equal(backAfter(sheet, chapter), chapter);

    // with nothing remembered: a character's sheet is worth going back to; the two places the menu offers anyway are not
    assert.equal(backAfter(sheet, null), sheet);
    assert.equal(backAfter({ level: 'stats' }, null).level, 'stats');
    assert.equal(backAfter({ level: 'settings' }, null), null);
    assert.equal(backAfter({ level: 'characters' }, null), null);

    // Worlds and "Make this chat a chapter" have lines of their own in the menu, so neither is a place to go back to
    assert.equal(backAfter({ level: 'worlds' }, null), null);
    assert.equal(backAfter({ level: 'worlds' }, chapter), null);
    assert.equal(backAfter({ level: 'adopt-chat' }, null), null);
    assert.equal(backAfter({ level: 'lorebook', bookId: 'lb_1' }, null).level, 'lorebook', 'a lorebook is');
});

test('the D button\'s menu is markup with nothing unescaped in it', () => {
    const html = menuHtml([{ do: 'settings', label: 'Settings' }, { do: 'x"y', label: '<b>&' }]);
    assert.match(html, /^<button type="button" class="dwe-d-item" role="menuitem" data-do="settings">Settings<\/button>/);
    assert.ok(html.includes('data-do="x&quot;y">&lt;b&gt;&amp;</button>'));
    assert.equal(menuHtml([]), '');
});

test('the D button\'s place: an edge and a part of the way down, whatever was stored', () => {
    assert.deepEqual(normalizePlace(null), { ...DEFAULT_PLACE });
    assert.deepEqual(normalizePlace('left'), { ...DEFAULT_PLACE });
    assert.deepEqual(normalizePlace({ side: 'left', y: 0.75 }), { side: 'left', y: 0.75 });
    assert.deepEqual(normalizePlace({ side: 'top', y: '0.5' }), { ...DEFAULT_PLACE }, 'an edge it doesn\'t know and a height that isn\'t a number');
    assert.deepEqual(normalizePlace({ side: 'right', y: 7 }), { side: 'right', y: 1 });
    assert.deepEqual(normalizePlace({ side: 'right', y: -3 }), { side: 'right', y: 0 });
    assert.deepEqual(normalizePlace({ side: 'left', y: NaN }), { side: 'left', y: DEFAULT_PLACE.y });
    assert.equal(DEFAULT_PLACE.side, 'right');
});

test('the D button comes to rest on the nearer edge, at the height it was let go', () => {
    const room = { width: 390, highest: 6, lowest: 706 };    // a phone: its top can be anywhere from 6 to 706
    assert.deepEqual(placeAt({ left: 300, top: 356, size: 40 }, room), { side: 'right', y: 0.5 });
    assert.deepEqual(placeAt({ left: 100, top: 6, size: 40 }, room), { side: 'left', y: 0 });
    assert.deepEqual(placeAt({ left: 174, top: 706, size: 40 }, room), { side: 'left', y: 1 }, 'its middle is just left of the screen\'s middle');
    assert.deepEqual(placeAt({ left: 176, top: 900, size: 40 }, room), { side: 'right', y: 1 }, 'never past the end of its travel');
    assert.deepEqual(placeAt({ left: 0, top: -50, size: 40 }, room), { side: 'left', y: 0 });
    assert.equal(placeAt({ left: 0, top: 239.3, size: 40 }, room).y, 0.333, 'kept to three places');
    assert.deepEqual(placeAt({ left: 0, top: 10, size: 40 }, { width: 390, highest: 6, lowest: 6 }), { side: 'left', y: DEFAULT_PLACE.y }, 'a screen with no room to travel');
});

test('the D button\'s setting is only whether it was switched off', () => {
    assert.deepEqual(normalizePrefs(undefined), { hidden: false });
    assert.deepEqual(normalizePrefs({}), { hidden: false });
    assert.deepEqual(normalizePrefs({ hidden: 'yes' }), { hidden: false });
    assert.deepEqual(normalizePrefs({ hidden: true, more: 1 }), { hidden: true });
});

const parts = { tabs: (here) => `<nav data-here="${here}"></nav>`, header: (title, sub, crumbs) => `<header>${title}${crumbs}</header>` };
const repliesView = { keep: { on: true, state: 'ready' }, awake: { on: true, supported: true } };

test('the Settings screen has the D button\'s switch, and says how to get in without it', () => {
    const on = renderSettings({ replies: repliesView, checking: false, setup: null, dButton: { on: true, side: 'right' } }, parts, IN_PHONE);
    assert.match(on, /<h2 class="dwe-h2">The D button<\/h2>/);
    assert.match(on, /On\. A small D floats at the edge of the screen, here and over SillyTavern\. Tap it to open Dooms World Engine, the Workshop or these settings\./);
    assert.match(on, /Drag it up or down to move it\. It stays where you leave it on this device\./);
    assert.match(on, /data-action="d-toggle">Switch off</);
    assert.match(on, /data-action="d-side">Move it to the left edge</, 'the other edge is a button, not only a drag');
    assert.match(renderSettings({ replies: repliesView, checking: false, setup: null, dButton: { on: true, side: 'left' } }, parts, IN_PHONE), /data-action="d-side">Move it to the right edge</);
    assert.ok(on.indexOf('The D button') > on.indexOf('Screen awake'), 'after the settings that were there');

    const off = renderSettings({ replies: repliesView, checking: false, setup: null, dButton: { on: false, side: 'right' } }, parts, IN_PHONE);
    assert.match(off, /Switched off\. From Doom Scroll, the ‹ at the top left leads to the story or to Worlds, and Settings is the last tab on the top screens\. On SillyTavern&#39;s own screen, Dooms World Engine opens from the wand menu beside the message box\./);
    assert.match(off, /data-action="d-toggle">Switch on</);
    assert.ok(!off.includes('d-side'), 'nothing to move while it is off');

    assert.ok(!renderSettings({ replies: repliesView, checking: false, setup: null, dButton: null }, parts, IN_PHONE).includes('The D button'), 'no button, no section');
    assert.ok(!renderSettings({ replies: repliesView, checking: false }, parts, IN_PHONE).includes('The D button'));

    // outside SillyTavern's reply routes the switch is still there
    const bare = renderSettings({ replies: null, checking: false, setup: null, dButton: { on: true, side: 'right' } }, parts, IN_PHONE);
    assert.match(bare, /These settings are only there inside SillyTavern\.[\s\S]*The D button/);
});

test('the Settings controller switches the D button and moves it across, with or without the reply settings', () => {
    for (const replies of [null, { view: () => repliesView, recheck: async () => {}, setKeep() {}, setAwake() {} }]) {
        let shown = true;
        let side = 'right';
        let drawn = 0;
        const dButton = { view: () => ({ on: shown, side }), setShown(next) { shown = next; }, setSide(next) { side = next; } };
        const settings = makeSettings({ replies, dButton });
        assert.deepEqual(settings.view().dButton, { on: true, side: 'right' });
        assert.equal(settings.click('d-toggle', () => { drawn++; }), true);
        assert.equal(shown, false);
        assert.deepEqual(settings.view().dButton, { on: false, side: 'right' });
        assert.equal(settings.click('d-toggle', () => { drawn++; }), true);
        assert.equal(shown, true);
        assert.equal(settings.click('d-side', () => { drawn++; }), true);
        assert.equal(side, 'left');
        assert.equal(settings.click('d-side', () => { drawn++; }), true);
        assert.equal(side, 'right');
        assert.equal(drawn, 4, 'the screen is drawn again each time');
    }
    const without = makeSettings({ replies: null });
    assert.equal('dButton' in without.view(), false, 'no button: nothing about it in what the screen is given');
    assert.equal(without.click('d-toggle', () => {}), false, 'no button: the press is someone else\'s');
    assert.equal(without.click('d-side', () => {}), false);
});
