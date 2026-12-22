/**
 * The phone's Back button, the parts that need no page (src/phoneBack.js):
 * where Back goes up to from each screen, and the steps of ours on a
 * history made up here. Its browser test is test/phoneBack.browser.test.mjs.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { upOf, stepOf, makePhoneBack, DEPTH } from '../src/phoneBack.js';
import { normalizeGesturePrefs } from '../src/gestures.js';

test('upOf: each screen goes up as its crumbs do, and Worlds is the top', () => {
    const w = { worldId: 'w_1', campaignId: 'c_1', storyId: 's_1' };
    assert.equal(upOf({ level: 'worlds' }), null);
    assert.deepEqual(upOf({ level: 'world', worldId: 'w_1' }), { level: 'worlds' });
    assert.deepEqual(upOf({ level: 'campaign', ...w }), { level: 'world', worldId: 'w_1' });
    assert.deepEqual(upOf({ level: 'story', ...w }), { level: 'campaign', worldId: 'w_1', campaignId: 'c_1' });
    assert.deepEqual(upOf({ level: 'chapter', ...w, chapterId: 'ch_1' }), { level: 'story', ...w });
    assert.deepEqual(upOf({ level: 'chat' }), { level: 'worlds' });
    assert.deepEqual(upOf({ level: 'character', characterId: 'char_1', tab: 'voice', version: 'c_1' }), { level: 'characters' });
    assert.deepEqual(upOf({ level: 'stats', back: 'char_1' }), { level: 'character', characterId: 'char_1', tab: 'stats' });
    assert.deepEqual(upOf({ level: 'stats' }), { level: 'characters' });
    assert.deepEqual(upOf({ level: 'characters' }), { level: 'worlds' });
    assert.deepEqual(upOf({ level: 'lore-entry', bookId: 'Eld', entryId: 'le_0001' }), { level: 'lorebook', bookId: 'Eld' });
    assert.deepEqual(upOf({ level: 'lorebook', bookId: 'Eld' }), { level: 'lorebooks' });
    assert.deepEqual(upOf({ level: 'lorebooks' }), { level: 'worlds' });
    assert.deepEqual(upOf({ level: 'settings', section: 'phone' }), { level: 'settings' });
    assert.deepEqual(upOf({ level: 'settings' }), { level: 'worlds' });
    assert.deepEqual(upOf({ level: 'world-export', worldId: 'w_1' }), { level: 'world', worldId: 'w_1' });
    assert.deepEqual(upOf({ level: 'world-import' }), { level: 'worlds' });
    assert.deepEqual(upOf({ level: 'des-copy' }), { level: 'worlds' });
    assert.equal(upOf({ level: 'prompt' }), 'chat');
    assert.equal(upOf({ level: 'adopt-chat' }), 'aside');
    assert.deepEqual(upOf(null), { level: 'worlds' });
});

test('stepOf: only our own marks count', () => {
    assert.equal(stepOf(null), 0);
    assert.equal(stepOf({}), 0);
    assert.equal(stepOf({ dweBack: 3 }), 3);
    assert.equal(stepOf({ dweBack: DEPTH + 1 }), 0);
    assert.equal(stepOf({ dweBack: '2' }), 0);
});

test('the switch is on until switched off', () => {
    assert.equal(normalizeGesturePrefs(null).back, true);
    assert.equal(normalizeGesturePrefs({ back: false }).back, false);
});

test('in the chat Back does nothing until set to leave (Dazia: "default to do nothing")', () => {
    assert.equal(normalizeGesturePrefs(null).inChat, 'stay');
    assert.equal(normalizeGesturePrefs({ inChat: 'leave' }).inChat, 'leave');
    assert.equal(normalizeGesturePrefs({ inChat: 'go' }).inChat, 'stay');
});

/** A window with a history that behaves as a browser's does, popstate after each traversal. */
function fakeWindow({ active = true } = {}) {
    const listeners = {};
    const entries = [{ state: null }];
    let at = 0;
    const fire = (name, e = {}) => { for (const fn of listeners[name] || []) fn(e); };
    const win = {
        location: { href: 'https://st.example/' },
        navigator: { userActivation: { isActive: active } },
        addEventListener(name, fn) { (listeners[name] = listeners[name] || []).push(fn); },
        removeEventListener(name, fn) { listeners[name] = (listeners[name] || []).filter(f => f !== fn); },
        history: {
            get state() { return entries[at].state; },
            pushState(state) { entries.splice(at + 1); entries.push({ state }); at += 1; },
            go(n) { at = Math.max(0, Math.min(entries.length - 1, at + n)); win.pending.push(() => fire('popstate')); },
        },
        pending: [],
        /** The browser's own Back: false when it would leave the page. */
        back() { if (at === 0) return false; at -= 1; fire('popstate'); win.flush(); return true; },
        flush() { while (win.pending.length) win.pending.shift()(); },
        tap() { fire('pointerup'); fire('click'); },
        get length() { return entries.length; },
    };
    return win;
}

test('makePhoneBack: a tap puts the steps on; each Back is heard; at the top it asks once and the next Back leaves', () => {
    const win = fakeWindow();
    const said = [];
    let ups = 2;    // two levels to go up, then the top
    const back = makePhoneBack({ win, enabled: () => true, on: { back: () => (ups-- > 0), top: () => said.push('top') } });
    back.start();
    assert.equal(win.length, 1, 'nothing is added before a tap');
    win.tap();
    assert.equal(back.step(), DEPTH);
    win.tap();
    assert.equal(win.length, DEPTH + 1, 'a second tap adds nothing while the steps are all there');
    assert.equal(win.back(), true);
    assert.equal(win.back(), true);
    assert.deepEqual(said, []);
    assert.equal(win.back(), true);
    assert.deepEqual(said, ['top']);
    assert.equal(back.step(), 0, 'walked back over without a word');
    assert.deepEqual(said, ['top'], 'the walk back is not heard as Backs');
    assert.equal(win.back(), false, 'the next Back leaves');
});

test('makePhoneBack: nothing is added without the person\'s touch, or while switched off', () => {
    const quiet = fakeWindow({ active: false });
    makePhoneBack({ win: quiet, enabled: () => true, on: { back: () => true, top() {} } }).start();
    quiet.tap();
    assert.equal(quiet.length, 1);

    const off = fakeWindow();
    makePhoneBack({ win: off, enabled: () => false, on: { back: () => true, top() {} } }).start();
    off.tap();
    assert.equal(off.length, 1);
});

test('makePhoneBack: switched off after the steps were put on, they are walked back over', () => {
    const win = fakeWindow();
    let on = true;
    const heard = [];
    const back = makePhoneBack({ win, enabled: () => on, on: { back: () => { heard.push('back'); return true; }, top() {} } });
    back.start();
    win.tap();
    on = false;
    back.off();
    win.flush();
    assert.equal(back.step(), 0);
    assert.deepEqual(heard, []);
    assert.equal(win.back(), false);
});

test('makePhoneBack: a Back that fails inside is taken as dealt with, never as leaving', () => {
    const win = fakeWindow();
    const back = makePhoneBack({ win, enabled: () => true, on: { back: () => { throw new Error('boom'); }, top() { throw new Error('no'); } }, log: { error() {} } });
    back.start();
    win.tap();
    assert.equal(win.back(), true);
    assert.equal(back.step(), DEPTH - 1);
});
