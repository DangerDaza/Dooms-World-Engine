/** The cleared view's pure half (src/clearView.js): what three taps do, from how things stand. The page's half is test/clearView.browser.test.mjs. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { knockMeans } from '../src/clearView.js';

test('clear view: three taps clear Doom Scroll, bring a cleared one back, and open the D menu anywhere else', () => {
    assert.equal(knockMeans({ castChat: true }), 'clear');
    assert.equal(knockMeans({ castChat: true, cleared: true }), 'show');
    assert.equal(knockMeans({ castChat: false }), 'menu', 'no chat to clear: the D menu, as before');
    assert.equal(knockMeans({ castChat: true, menuBusy: true }), 'menu', 'the D menu open, or just put away by the first tap: the taps are the menu\'s');
    assert.equal(knockMeans({ castChat: true, cleared: true, menuBusy: true }), 'show');
    assert.equal(knockMeans(), 'menu');
});
