/**
 * Touch gestures, the parts that run without a page: what a tap, a triple
 * tap and a sideways swipe are (src/gestures.js), which side page a swipe
 * means and where it stands under a finger (src/sidePages.js), the one
 * listener and the side pages against a made-up page, and the markup that
 * goes with them (a large Cast View card, the Atlas's page, the Settings
 * sections). What they do in a browser is test/gestures.browser.test.mjs.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { TAP, KNOCK, SWIPE, normalizeGesturePrefs, isTap, makeKnocks, makeSwipe, carriesThrough, countsAsTap, swipesFrom, makeGestures } from '../src/gestures.js';
import { NARROW, SLIDE_MS, swipeMeans, offsetOf, makeSidePages } from '../src/sidePages.js';
import { cardOf, toldHtml, panelHtml } from '../src/castViewScreens.js';
import { atlasPageHtml } from '../src/atlasScreens.js';
import { makeAtlasPage } from '../src/atlasPage.js';
import { gesturesSetting } from '../src/gestureScreens.js';
import { renderSettings } from '../src/settingsScreens.js';

const IN_PHONE = { route: { level: 'settings', section: 'phone' } };    // the section of Settings these are in (src/settingsSections.js)
import { makeSettings } from '../src/settings.js';
import { normalizeFields } from '../src/sceneTracker.js';

// ─── What a tap, a triple tap and a swipe are ────────────────────────────────

test('a tap is a short press that did not move', () => {
    assert.deepEqual({ ...TAP }, { holdMs: 350, slop: 12 });
    const down = { x: 100, y: 200, t: 1000 };
    assert.equal(isTap(down, { x: 100, y: 200, t: 1060 }), true);
    assert.equal(isTap(down, { x: 108, y: 208, t: 1350 }), true, 'a finger is never quite still');
    assert.equal(isTap(down, { x: 100, y: 200, t: 1351 }), false, 'held too long: a long press');
    assert.equal(isTap(down, { x: 113, y: 200, t: 1060 }), false, 'moved too far: a scroll or a drag');
    assert.equal(isTap(down, { x: 100, y: 200, t: 900 }), false, 'a clock that ran backwards counts for nothing');
    assert.equal(isTap(null, down), false);
    assert.equal(isTap(down, null), false);
});

test('a triple tap: three taps, each soon after the last and all on one spot', () => {
    assert.deepEqual({ ...KNOCK }, { taps: 3, gapMs: 450, radius: 48 });
    const knocks = makeKnocks();
    assert.equal(knocks.tap({ x: 100, y: 100, t: 0 }), false);
    assert.equal(knocks.tap({ x: 104, y: 98, t: 200 }), false);
    assert.equal(knocks.count(), 2);
    assert.equal(knocks.tap({ x: 96, y: 105, t: 400 }), true, 'the third completes it');
    assert.equal(knocks.count(), 0, 'and the count starts from nothing');

    // six quick taps are two triple taps, not four
    const six = [0, 150, 300, 450, 600, 750].map(t => knocks.tap({ x: 50, y: 50, t: 2000 + t }));
    assert.deepEqual(six, [false, false, true, false, false, true]);

    // a tap that comes too late starts the count again, with itself
    assert.equal(knocks.tap({ x: 10, y: 10, t: 5000 }), false);
    assert.equal(knocks.tap({ x: 10, y: 10, t: 5200 }), false);
    assert.equal(knocks.tap({ x: 10, y: 10, t: 5651 }), false, '451 ms after the second');
    assert.equal(knocks.count(), 1);
    assert.equal(knocks.tap({ x: 10, y: 10, t: 5800 }), false);
    assert.equal(knocks.tap({ x: 10, y: 10, t: 5950 }), true);

    // so does one that lands too far from the first
    assert.equal(knocks.tap({ x: 100, y: 100, t: 8000 }), false);
    assert.equal(knocks.tap({ x: 140, y: 100, t: 8100 }), false, '40 px away is the same spot');
    assert.equal(knocks.tap({ x: 149, y: 100, t: 8200 }), false, '49 px from the first is another');
    assert.equal(knocks.count(), 1);

    knocks.reset();
    assert.equal(knocks.count(), 0);
    assert.equal(knocks.tap({ x: 1, y: 1, t: 9000 }), false);
    assert.equal(knocks.tap({ x: 1, y: 1, t: 9100 }), false);
    knocks.reset();
    assert.equal(knocks.tap({ x: 1, y: 1, t: 9200 }), false, 'a reset in the middle starts over');
});

test('a swipe is told from a scroll once the finger has gone a little way, and never changes its mind', () => {
    const right = makeSwipe({ x: 100, y: 300, t: 0 });
    assert.equal(right.move({ x: 106, y: 301, t: 10 }), 'wait', 'not far enough to tell');
    assert.equal(right.travel(), 0);
    assert.equal(right.move({ x: 114, y: 302, t: 20 }), 'swipe');
    assert.equal(right.dir(), 'right');
    assert.equal(right.travel(), 0, 'it starts from nothing where it was called a swipe, so a page that follows it doesn\'t jump');
    right.move({ x: 164, y: 330, t: 60 });
    assert.equal(right.travel(), 50);
    assert.equal(right.state(), 'swipe', 'once a swipe it stays one, however far up or down it strays');
    right.move({ x: 134, y: 330, t: 90 });
    assert.equal(right.travel(), 20, 'it shrinks as the finger comes back');
    right.move({ x: 100, y: 330, t: 120 });
    assert.equal(right.travel(), -14, 'and goes below nothing past where it began');

    const left = makeSwipe({ x: 300, y: 300, t: 0 });
    assert.equal(left.move({ x: 280, y: 296, t: 16 }), 'swipe');
    assert.equal(left.dir(), 'left');
    left.move({ x: 200, y: 296, t: 60 });
    assert.equal(left.travel(), 80, 'how far it went its own way, whichever way that is');

    const scroll = makeSwipe({ x: 100, y: 300, t: 0 });
    assert.equal(scroll.move({ x: 102, y: 320, t: 16 }), 'no');
    assert.equal(scroll.move({ x: 300, y: 320, t: 60 }), 'no', 'a scroll stays a scroll');
    assert.equal(scroll.travel(), 0);
    assert.equal(scroll.dir(), '');

    const slanted = makeSwipe({ x: 100, y: 300, t: 0 });
    assert.equal(slanted.move({ x: 112, y: 309, t: 16 }), 'no', 'it must lean well to the side: 12 across and 9 down does not');
    const leaning = makeSwipe({ x: 100, y: 300, t: 0 });
    assert.equal(leaning.move({ x: 115, y: 309, t: 16 }), 'swipe', '15 across and 9 down does');

    // a finger that rested first is a long press: words are being selected
    const held = makeSwipe({ x: 100, y: 300, t: 0 });
    assert.equal(held.move({ x: 101, y: 300, t: 300 }), 'wait');
    assert.equal(held.move({ x: 140, y: 300, t: 520 }), 'no');
    const resting = makeSwipe({ x: 100, y: 300, t: 0 });
    assert.equal(resting.move({ x: 102, y: 300, t: 501 }), 'no', 'even before it has gone anywhere');
});

test('a swipe let go carries through when it went far enough or was flicked, and falls back otherwise', () => {
    const width = 390;
    assert.equal(carriesThrough({ travel: 117, speed: 0, width }), true, 'three tenths of the way across');
    assert.equal(carriesThrough({ travel: 110, speed: 0, width }), false);
    assert.equal(carriesThrough({ travel: 140, speed: 0, width: 900 }), true, 'never asked to go further than 140 px');
    assert.equal(carriesThrough({ travel: 30, speed: 0.6, width }), true, 'a flick');
    assert.equal(carriesThrough({ travel: 20, speed: 0.6, width }), false, 'a flick that went nowhere');
    assert.equal(carriesThrough({ travel: 300, speed: -0.5, width }), false, 'flicked back the way it came');
    assert.equal(carriesThrough({ travel: 300, speed: -0.2, width }), true, 'easing back a little is not a flick back');
    assert.equal(carriesThrough({ travel: 139, speed: 0, width: 0 }), false);

    // the speed is that of the last stretch, in the swipe's own direction
    const s = makeSwipe({ x: 300, y: 100, t: 0 });
    s.move({ x: 285, y: 100, t: 10 });
    s.move({ x: 260, y: 100, t: 400 });
    s.move({ x: 200, y: 100, t: 450 });
    s.move({ x: 180, y: 100, t: 500 });
    assert.equal(s.speed(), 0.8, '80 px in the last 100 ms');
    s.move({ x: 230, y: 100, t: 560 });
    assert.ok(s.speed() < 0, 'coming back is below nothing');
    assert.equal(makeSwipe({ x: 0, y: 0, t: 0 }).speed(), 0);
    assert.equal(SWIPE.decideAt, 10);
});

test('both gestures are on until they are switched off', () => {
    assert.deepEqual(normalizeGesturePrefs(undefined), { knock: true, swipes: true, back: true, inChat: 'stay' });
    assert.deepEqual(normalizeGesturePrefs('no'), { knock: true, swipes: true, back: true, inChat: 'stay' });
    assert.deepEqual(normalizeGesturePrefs({ knock: false }), { knock: false, swipes: true, back: true, inChat: 'stay' });
    assert.deepEqual(normalizeGesturePrefs({ knock: 0, swipes: false, more: 1 }), { knock: true, swipes: false, back: true, inChat: 'stay' }, 'only a plain false switches one off');
});

// ─── The listener, against a made-up page ────────────────────────────────────

/** An element as far as the gestures look at one: what it is inside of, and whether it scrolls sideways. */
function thing({ inside = [], pointer = false, scrolls = false, parent = null } = {}) {
    return {
        nodeType: 1, parentElement: parent, pointer,
        scrollWidth: scrolls ? 900 : 300, clientWidth: 300, overflowX: scrolls ? 'auto' : 'visible',
        closest: (selector) => (inside.some(word => selector.split(', ').includes(word)) ? {} : null),
    };
}

function page({ prefs = undefined } = {}) {
    const heard = {};
    let kept = prefs;
    let t = 0;
    const calls = [];
    const doc = {
        addEventListener: (name, fn, how) => { heard[name] = fn; calls.push(['on', name, how]); },
        removeEventListener: (name) => { delete heard[name]; },
    };
    const win = { innerWidth: 390, getComputedStyle: (el) => ({ cursor: el.pointer ? 'pointer' : 'auto', overflowX: el.overflowX, touchAction: 'auto' }) };
    const touch = (x, y, id = 1) => ({ identifier: id, clientX: x, clientY: y });
    const fire = (name, target, changed, touches = name === 'touchend' || name === 'touchcancel' ? [] : changed) => { if (heard[name]) heard[name]({ target, changedTouches: changed, touches }); };
    const finger = {
        down: (target, x, y) => fire('touchstart', target, [touch(x, y)]),
        move: (target, x, y, ms = 16) => { t += ms; fire('touchmove', target, [touch(x, y)]); },
        up: (target, x, y, ms = 0) => { t += ms; fire('touchend', target, [touch(x, y)]); },
        tap(target, x, y, { gap = 120 } = {}) { t += gap; this.down(target, x, y); t += 40; this.up(target, x, y); },
    };
    return { doc, win, heard, calls, finger, fire, touch, now: () => t, wait: (ms) => { t += ms; }, prefs: { get: () => kept, set: (v) => { kept = v; } }, kept: () => kept };
}

test('the listener: three taps on one spot are a triple tap, and nothing pressed, scrolled or switched off is', () => {
    const p = page();
    const knocks = [];
    const g = makeGestures({ doc: p.doc, win: p.win, prefs: p.prefs, now: p.now, on: { knock: (at) => knocks.push(at) } });
    const chat = thing();
    for (let i = 0; i < 3; i++) p.finger.tap(chat, 200, 300);
    assert.deepEqual(knocks, [], 'nothing is heard before it is started');

    g.start();
    g.start();
    assert.deepEqual(p.calls.map(c => c[1]), ['touchstart', 'touchmove', 'touchend', 'touchcancel'], 'started once');
    for (const [, name, how] of p.calls) assert.deepEqual(how, { capture: true, passive: true }, `${name} can hold no scroll up`);

    for (let i = 0; i < 3; i++) p.finger.tap(chat, 200 + i, 300 - i);
    assert.deepEqual(knocks, [{ x: 202, y: 298 }], 'it lands where the third tap did');

    // on a button, a link, a text box: each tap is its own business
    p.wait(2000);
    for (const inside of [['button'], ['a[href]'], ['textarea'], ['[data-action]'], ['.menu_button'], ['.drawer-content'], ['[role="dialog"]'], ['[data-no-knock]']]) {
        for (let i = 0; i < 3; i++) p.finger.tap(thing({ inside }), 200, 300);
        p.wait(2000);
    }
    for (let i = 0; i < 3; i++) p.finger.tap(thing({ pointer: true }), 200, 300);
    assert.equal(knocks.length, 1, 'nor on anything made to look pressed');

    // two taps, one on a button, one more: the button's tap broke the run
    p.wait(2000);
    p.finger.tap(chat, 200, 300);
    p.finger.tap(chat, 200, 300);
    p.finger.tap(thing({ inside: ['button'] }), 200, 300);
    p.finger.tap(chat, 200, 300);
    assert.equal(knocks.length, 1);

    // a long press and a scroll are not taps
    p.wait(2000);
    p.finger.tap(chat, 200, 300);
    p.finger.tap(chat, 200, 300);
    p.finger.down(chat, 200, 300); p.wait(400); p.finger.up(chat, 200, 300);
    p.finger.tap(chat, 200, 300);
    assert.equal(knocks.length, 1, 'a long press in the middle');
    p.wait(2000);
    p.finger.tap(chat, 200, 300);
    p.finger.tap(chat, 200, 300);
    p.finger.down(chat, 200, 300); p.finger.move(chat, 200, 340); p.finger.up(chat, 200, 340);
    assert.equal(knocks.length, 1, 'a scroll in the middle');

    // a second finger is a pinch
    p.wait(2000);
    p.finger.tap(chat, 200, 300);
    p.finger.tap(chat, 200, 300);
    p.fire('touchstart', chat, [p.touch(250, 300, 2)], [p.touch(200, 300, 1), p.touch(250, 300, 2)]);
    p.finger.tap(chat, 200, 300);
    assert.equal(knocks.length, 1);

    // switched off, and on again
    p.wait(2000);
    g.set('knock', false);
    assert.deepEqual(p.kept(), { knock: false, swipes: true, back: true, inChat: 'stay' });
    assert.deepEqual(g.view(), { knock: false, swipes: true, back: true, inChat: 'stay' });
    for (let i = 0; i < 3; i++) p.finger.tap(chat, 200, 300);
    assert.equal(knocks.length, 1);
    g.set('knock', true);
    g.set('something', false);
    assert.deepEqual(p.kept(), { knock: true, swipes: true, back: true, inChat: 'stay' }, 'only the three it knows');
    p.wait(2000);
    for (let i = 0; i < 3; i++) p.finger.tap(chat, 200, 300);
    assert.equal(knocks.length, 2);

    g.stop();
    assert.deepEqual(Object.keys(p.heard), []);
});

test('the listener: a sideways swipe is offered to whoever wants it, followed, and settled when the finger lifts', () => {
    const p = page();
    const told = [];
    let wants = true;
    const g = makeGestures({
        doc: p.doc, win: p.win, prefs: p.prefs, now: p.now,
        on: {
            knock: () => told.push('knock'),
            swipe(dir, target) {
                told.push(`swipe ${dir}`);
                if (!wants) return null;
                return { move: (travel) => told.push(`move ${travel}`), end: (through) => told.push(`end ${through}`), cancel: () => told.push('cancel') };
            },
        },
    });
    g.start();
    const chat = thing();

    // a slow drag a third of the way across: carried through
    p.finger.down(chat, 100, 300);
    p.finger.move(chat, 105, 300);
    assert.deepEqual(told, [], 'not yet known to be a swipe');
    p.finger.move(chat, 120, 302);
    p.finger.move(chat, 180, 305);
    p.finger.move(chat, 250, 305);
    p.finger.up(chat, 250, 305, 200);
    assert.deepEqual(told, ['swipe right', 'move 0', 'move 60', 'move 130', 'end true']);

    // let go early and slowly: it falls back
    told.length = 0;
    p.finger.down(chat, 300, 300);
    p.finger.move(chat, 280, 300);
    p.finger.move(chat, 250, 300, 300);
    p.finger.up(chat, 250, 300, 300);
    assert.deepEqual(told, ['swipe left', 'move 0', 'move 30', 'end false']);

    // a finger that comes back past where it started never moves the page the wrong way
    told.length = 0;
    p.finger.down(chat, 100, 300);
    p.finger.move(chat, 120, 300);
    p.finger.move(chat, 90, 300);
    p.finger.up(chat, 90, 300, 300);
    assert.deepEqual(told, ['swipe right', 'move 0', 'move 0', 'end false']);

    // a scroll is never offered
    told.length = 0;
    p.finger.down(chat, 100, 300);
    p.finger.move(chat, 102, 330);
    p.finger.move(chat, 300, 330);
    p.finger.up(chat, 300, 330);
    assert.deepEqual(told, []);

    // nothing there wants it: asked once, and the rest of that finger's way is not looked at
    wants = false;
    p.finger.down(chat, 100, 300);
    p.finger.move(chat, 120, 300);
    p.finger.move(chat, 200, 300);
    p.finger.up(chat, 200, 300);
    assert.deepEqual(told, ['swipe right']);
    wants = true;

    // never from a box that is typed in, a thing that scrolls sideways itself, or anything that says so
    told.length = 0;
    for (const from of [thing({ inside: ['textarea'] }), thing({ inside: ['input'] }), thing({ inside: ['[data-no-swipe]'] }), thing({ scrolls: true }), thing({ parent: thing({ scrolls: true }) })]) {
        p.finger.down(from, 100, 300);
        p.finger.move(from, 130, 300);
        p.finger.move(from, 260, 300);
        p.finger.up(from, 260, 300);
    }
    assert.deepEqual(told, []);

    // the browser took the finger away (a second finger, the page left): the swipe is called off
    p.finger.down(chat, 100, 300);
    p.finger.move(chat, 130, 300);
    p.fire('touchcancel', chat, [p.touch(130, 300)]);
    assert.deepEqual(told, ['swipe right', 'move 0', 'cancel']);
    told.length = 0;
    p.finger.down(chat, 100, 300);
    p.finger.move(chat, 130, 300);
    p.finger.down(chat, 100, 300);    // its end was never heard
    assert.deepEqual(told, ['swipe right', 'move 0', 'cancel'], 'a finger whose end was never heard is let go of at the next');
    p.finger.up(chat, 100, 300);

    // a swipe is not a tap, and breaks a run of taps
    told.length = 0;
    p.wait(2000);
    p.finger.tap(chat, 200, 300);
    p.finger.tap(chat, 200, 300);
    p.finger.down(chat, 200, 300); p.finger.move(chat, 230, 300); p.finger.up(chat, 232, 300);
    p.finger.tap(chat, 200, 300);
    assert.ok(!told.includes('knock'));

    // switched off, no swipe is looked for at all
    told.length = 0;
    g.set('swipes', false);
    p.finger.down(chat, 100, 300);
    p.finger.move(chat, 130, 300);
    p.finger.move(chat, 260, 300);
    p.finger.up(chat, 260, 300);
    assert.deepEqual(told, []);
    assert.deepEqual(p.kept(), { knock: true, swipes: false, back: true, inChat: 'stay' });
});

test('the listener: whatever a gesture opens may fail without the page hearing of it', () => {
    const p = page();
    const said = [];
    const g = makeGestures({
        doc: p.doc, win: p.win, now: p.now, log: { error: (...a) => said.push(a[0]) },
        on: { knock: () => { throw new Error('no menu'); }, swipe: () => ({ move() { throw new Error('stuck'); }, end() { throw new Error('stuck'); }, cancel() {} }) },
    });
    g.start();
    const chat = thing();
    for (let i = 0; i < 3; i++) p.finger.tap(chat, 200, 300);
    p.finger.down(chat, 100, 300);
    p.finger.move(chat, 130, 300);
    p.finger.up(chat, 260, 300);
    assert.equal(said.length, 3, 'each is said once and nothing is thrown at the page');
    assert.deepEqual(g.view(), { knock: true, swipes: true, back: true, inChat: 'stay' }, 'with no settings handed in, all are on');
    g.set('knock', false);
    assert.deepEqual(g.view(), { knock: true, swipes: true, back: true, inChat: 'stay' }, 'and there is nowhere to keep a change');
});

test('what a tap counts on and where a swipe starts, asked of an element', () => {
    const win = { getComputedStyle: (el) => ({ cursor: el.pointer ? 'pointer' : 'auto', overflowX: el.overflowX, touchAction: el.touchAction || 'auto' }) };
    assert.equal(countsAsTap(thing(), win), true);
    assert.equal(countsAsTap(null, win), false);
    assert.equal(countsAsTap(thing({ inside: ['summary'] }), win), false);
    assert.equal(countsAsTap(thing({ inside: ['[role="menu"]'] }), win), false);
    assert.equal(countsAsTap({ closest: () => null }, { getComputedStyle() { throw new Error('not an element'); } }), true, 'a thing whose style can\'t be read is still a place to tap');
    assert.equal(swipesFrom(thing(), win), true);
    assert.equal(swipesFrom(null, win), false);
    assert.equal(swipesFrom(thing({ inside: ['select'] }), win), false);
    const row = thing({ scrolls: true });
    assert.equal(swipesFrom(thing({ parent: row }), win), false, 'inside a row that scrolls sideways');
    row.touchAction = 'pan-y';
    assert.equal(swipesFrom(thing({ parent: row }), win), true, 'unless a finger can\'t scroll it that way');
    row.touchAction = 'pan-x pan-y';
    assert.equal(swipesFrom(thing({ parent: row }), win), false);
});

// ─── The side pages ──────────────────────────────────────────────────────────

test('which page a swipe means: pulled in by its edge, and pushed back the way it came', () => {
    assert.deepEqual(swipeMeans('right', ''), { side: 'left', opening: true }, 'a finger going right pulls the left page in');
    assert.deepEqual(swipeMeans('left', ''), { side: 'right', opening: true });
    assert.deepEqual(swipeMeans('left', 'left'), { side: 'left', opening: false }, 'the left page goes back to the left');
    assert.deepEqual(swipeMeans('right', 'right'), { side: 'right', opening: false });
    assert.equal(swipeMeans('right', 'left'), null, 'further the same way does nothing: one page at a time');
    assert.equal(swipeMeans('left', 'right'), null);
    assert.equal(swipeMeans('up', ''), null);
});

test('where a page stands under a finger', () => {
    assert.equal(offsetOf('left', true, 0, 390), -390, 'just off the left edge to begin with');
    assert.equal(offsetOf('left', true, 100, 390), -290);
    assert.equal(offsetOf('left', true, 600, 390), 0, 'never past fully in');
    assert.equal(offsetOf('right', true, 100, 390), 290);
    assert.equal(offsetOf('left', false, 100, 390), -100, 'closing: it leaves by the edge it came from');
    assert.equal(offsetOf('right', false, 100, 390), 100);
    assert.equal(offsetOf('right', false, -20, 390), 0, 'and never the wrong way');
    assert.equal(NARROW, '(max-width: 999px)', 'the width under which Cast View is a row');
    assert.equal(SLIDE_MS, 220);
});

/** A made-up window and chapter frame for the side pages. */
function sideHome({ narrow = true } = {}) {
    const timers = [];
    const media = { matches: narrow, listeners: [], addEventListener(_name, fn) { this.listeners.push(fn); } };
    const win = {
        innerWidth: 390, matchMedia: () => media,
        setTimeout: (fn) => { timers.push(fn); return timers.length; },
        clearTimeout: (id) => { if (id) timers[id - 1] = null; },
    };
    const doc = { activeElement: null };
    const frame = { contains: (t) => !!t && t.inFrame !== false };
    const el = (name) => ({ name, dataset: {}, style: {}, offsetWidth: 390, ownerDocument: doc, closest: (s) => (s === '.dwe-chapter' ? frame : null), contains(t) { return !!t && t.on === this; } });
    const made = (name, said) => { const e = el(name); return { el: e, ready: () => true, show: () => said.push(`show ${name}`), hide: () => said.push(`hide ${name}`) }; };
    const onChat = { inFrame: true, closest: (s) => (s.includes('.dwe-ch-scroll') ? {} : null) };
    const runTimers = () => { for (let i = 0; i < timers.length; i++) { const fn = timers[i]; timers[i] = null; if (fn) fn(); } };
    return { win, doc, media, made, onChat, runTimers, el };
}

test('the side pages: a swipe brings one in under the finger, it stays or falls back, and the swipe back puts it away', () => {
    const h = sideHome();
    const said = [];
    const pages = makeSidePages({ win: h.win });
    const cast = h.made('cast', said);
    const atlas = h.made('atlas', said);
    pages.put('left', cast);
    pages.put('right', atlas);
    assert.equal(pages.which(), '');

    // a finger going right: the left page, following it
    let s = pages.swipe('right', h.onChat);
    assert.ok(s);
    assert.deepEqual(said, ['show cast']);
    assert.equal(cast.el.dataset.slide, 'moving');
    assert.equal(cast.el.style.transform, 'translate3d(-390px, 0, 0)');
    s.move(150);
    assert.equal(cast.el.style.transform, 'translate3d(-240px, 0, 0)');
    assert.equal(pages.swipe('left', h.onChat), null, 'one finger at a time');
    s.end(true);
    assert.equal(cast.el.dataset.slide, 'open');
    assert.equal(cast.el.style.transform, '', 'the sheet takes it the rest of the way');
    assert.equal(pages.which(), 'left');

    // with it open, further the same way does nothing, and a swipe elsewhere than on it does nothing
    assert.equal(pages.swipe('right', { on: cast.el }), null);
    assert.equal(pages.swipe('left', h.onChat), null, 'the swipe back starts on the page itself');

    // the swipe back, let go too early: it stays
    s = pages.swipe('left', { on: cast.el });
    s.move(40);
    assert.equal(cast.el.style.transform, 'translate3d(-40px, 0, 0)');
    s.end(false);
    assert.equal(cast.el.dataset.slide, 'open');
    assert.equal(pages.which(), 'left');

    // and carried through: it goes, and is called away once it has slid out
    s = pages.swipe('left', { on: cast.el });
    s.move(200);
    s.end(true);
    assert.equal(cast.el.dataset.slide, 'closing');
    assert.equal(pages.which(), '', 'the chat is what is up, at once');
    assert.deepEqual(said, ['show cast']);
    h.runTimers();
    assert.deepEqual(said, ['show cast', 'hide cast']);
    assert.equal('slide' in cast.el.dataset, false);

    // a finger going left: the right page; let go early, it falls back and is away again
    said.length = 0;
    s = pages.swipe('left', h.onChat);
    assert.equal(atlas.el.style.transform, 'translate3d(390px, 0, 0)');
    s.move(30);
    s.end(false);
    assert.equal(atlas.el.dataset.slide, 'closing');
    h.runTimers();
    assert.deepEqual(said, ['show atlas', 'hide atlas']);
    assert.equal(pages.which(), '');

    // called off by the browser while opening: away again; while closing: it stays
    s = pages.swipe('left', h.onChat);
    s.cancel();
    h.runTimers();
    assert.equal('slide' in atlas.el.dataset, false);
    pages.open('right');
    assert.equal(pages.which(), 'right');
    s = pages.swipe('right', { on: atlas.el });
    s.cancel();
    assert.equal(atlas.el.dataset.slide, 'open');

    // one page at a time: opening the other by hand puts this one away at once
    said.length = 0;
    assert.equal(pages.open('left'), true);
    assert.equal(pages.which(), 'left');
    assert.equal('slide' in atlas.el.dataset, false);
    assert.deepEqual(said, ['hide atlas', 'show cast']);
    assert.equal(pages.open('left'), true, 'already up');
    assert.equal(pages.close(), true);
    assert.equal(pages.close(), false, 'nothing was up');
    h.runTimers();

    // a page caught again while it slides out is not shown a second time
    said.length = 0;
    pages.open('left');
    pages.close();
    s = pages.swipe('right', h.onChat);
    s.end(true);
    h.runTimers();
    assert.deepEqual(said, ['show cast'], 'never hidden in between, so never shown again');
    assert.equal(pages.which(), 'left');
    pages.close({ now: true });
    assert.deepEqual(said, ['show cast', 'hide cast']);
});

test('the side pages: where a swipe may start, a page that is not ready, a wide screen, and an owner that leaves', () => {
    const h = sideHome();
    const said = [];
    const pages = makeSidePages({ win: h.win });
    const cast = h.made('cast', said);
    pages.put('left', cast);

    assert.equal(pages.swipe('left', h.onChat), null, 'the right side has no page');
    assert.equal(pages.swipe('right', { inFrame: true, closest: () => null }), null, 'not from the message box or anywhere else outside the chat');
    assert.equal(pages.swipe('right', { inFrame: true, closest: (sel) => (sel.includes('.dwe-ch-scroll') || sel.includes('.dwe-ch-drawer') ? {} : null) }), null, 'not from a panel that is up over the chat');
    assert.equal(pages.swipe('right', { inFrame: false, closest: () => ({}) }), null, 'not from outside the chapter');
    assert.equal(pages.swipe('right', null), null);
    const notYet = { ...cast, ready: () => false };
    pages.put('left', notYet);
    assert.equal(pages.swipe('right', h.onChat), null);
    assert.equal(pages.open('left'), false);
    pages.put('left', cast);
    assert.deepEqual(said, []);

    // a box being typed in loses the focus: the page is coming over it
    let blurred = 0;
    h.doc.activeElement = { matches: (sel) => sel.includes('textarea'), blur: () => { blurred += 1; } };
    const s = pages.swipe('right', h.onChat);
    assert.equal(blurred, 1);
    h.doc.activeElement = null;

    // the owner leaves the screen in the middle of a swipe: its page is taken away, and the finger settles nothing
    pages.drop('left', cast);
    assert.deepEqual(said, ['show cast', 'hide cast']);
    s.move(100);
    s.end(true);
    assert.equal('slide' in cast.el.dataset, false);
    assert.equal(pages.which(), '');
    pages.drop('left', cast);
    assert.equal(pages.open('left'), false, 'no page there any more');

    // a wide screen has no side pages, and one that becomes wide loses the one that is up
    pages.put('left', cast);
    pages.open('left');
    h.media.matches = false;
    for (const fn of h.media.listeners) fn();
    assert.equal(pages.which(), '');
    assert.equal('slide' in cast.el.dataset, false);
    assert.equal(pages.swipe('right', h.onChat), null);
    assert.equal(pages.open('left'), false);

    const wide = makeSidePages({ win: sideHome({ narrow: false }).win });
    wide.put('left', cast);
    wide.put('top', cast);
    assert.equal(wide.swipe('right', h.onChat), null);
});

// ─── The markup that goes with them ──────────────────────────────────────────

const fields = normalizeFields({});
const stranger = (name, details = {}) => ({ key: `name:${name.toLowerCase()}`, id: '', name, character: null, player: false, mood: '', details, speaking: false, arriving: false });

test('a card on the whole-screen Cast View says what the tracker last said of its character', () => {
    const e = stranger('Mara', { mood: 'wary', doing: 'checking the time', wearing: 'grey raincoat', thinks: 'He had better have it.' });
    const told = toldHtml(e, fields.person);
    for (const word of ['Mood', 'wary', 'Doing', 'checking the time', 'Wearing', 'grey raincoat', 'Thinks', 'He had better have it.']) assert.ok(told.includes(word), `it lacks "${word}"`);
    assert.equal((told.match(/dwe-cv-told-row/g) || []).length, 4);
    assert.equal((told.match(/dwe-cv-thinks/g) || []).length, 1, 'a thought is marked, to be set apart');
    assert.equal(toldHtml(stranger('Guard'), fields.person), '', 'nothing said of them: nothing shown');
    assert.equal(toldHtml(e, []), '', 'nothing asked for: nothing shown');
    assert.equal(toldHtml(e, null), '');

    const small = cardOf(e);
    const large = cardOf(e, { told: fields.person });
    assert.equal(small.told, '');
    assert.match(small.html, /<span class="dwe-cv-told"><\/span><\/button>$/, 'the row of faces keeps the place for it empty');
    assert.equal(large.told, told);
    assert.ok(large.html.includes(told));
    assert.equal(large.sig, small.sig, 'the same card either way, so it is changed in place and never made anew');

    const evil = '<img src=x onerror=alert(1)>';
    assert.ok(!cardOf(stranger('Guard', { mood: evil, doing: evil }), { told: fields.person }).html.includes('<img src=x'), 'nothing a model wrote is taken as markup');

    const panel = panelHtml();
    assert.match(panel, /class="dwe-cv-full-x" data-action="cast-full-close"/, 'the panel carries the ✕ that puts the whole-screen page away');
    assert.equal((panel.match(/class="dwe-cv-x"/g) || []).length, 0, 'which is not a sheet\'s ✕');
});

test('the Atlas page names the world, says it is not built yet, and how to go back', () => {
    const html = atlasPageHtml({ world: 'Eld <& Co>' });
    assert.match(html, /^<div class="dwe-side-clip"><section class="dwe-side dwe-atlas" data-side="right" aria-label="Atlas">/, 'the page from the right stands in the frame that cuts off what is outside the screen');
    assert.match(html, /<\/section><\/div>$/);
    assert.ok(html.includes('Eld &lt;&amp; Co&gt;'));
    assert.ok(!html.includes('Eld <&'));
    assert.match(html, /Not built yet/);
    assert.match(html, /data-action="atlas-close"/);
    assert.match(html, /swipe back to the right or press ✕/);
    assert.match(html, /<svg/, 'its mark is one of the project\'s own symbols');
    assert.match(atlasPageHtml(), /This world/);
    assert.match(atlasPageHtml({ world: '   ' }), /the map of this world/);
});

test('the Atlas as a chapter tool: it takes the right side, ✕ and Escape put it away, and it leaves with the chapter', () => {
    const calls = [];
    let up = '';
    const pages = { put: (side, page) => calls.push(['put', side, page]), drop: (side, page) => calls.push(['drop', side, page]), close: () => { calls.push(['close']); up = ''; return true; }, which: () => up };
    const tool = makeAtlasPage({ pages });
    assert.equal(tool.name, 'atlas');
    assert.equal(tool.headHtml, undefined, 'no button in the header');
    assert.equal(tool.click('atlas-close'), false, 'not on the page yet');
    assert.equal(tool.escape(), false);

    let held = '';
    const section = { remove: () => { throw new Error('the page is taken off with its frame, not out of it'); } };
    const clip = { remove: () => { held = ''; } };
    const frame = { insertAdjacentHTML: (where, html) => { assert.equal(where, 'beforeend'); held = html; }, querySelector: (sel) => (!held ? null : sel === '.dwe-atlas' ? section : sel === '.dwe-side-clip' ? clip : null) };
    tool.mount(frame, { world: { name: 'Night City' } });
    assert.ok(held.includes('Night City'));
    assert.equal(tool.mounted(), true);
    const page = calls[0][2];
    assert.deepEqual(calls.map(c => c.slice(0, 2)), [['put', 'right']]);
    assert.equal(page.el, section);
    assert.equal(page.ready(), true);

    assert.equal(tool.click('cast-card'), false, 'not its button');
    assert.equal(tool.escape(), false, 'its page is not up');
    up = 'left';
    assert.equal(tool.escape(), false, 'the other page is not its to close');
    up = 'right';
    assert.equal(tool.escape(), true);
    assert.equal(tool.click('atlas-close'), true);
    assert.equal(calls.filter(c => c[0] === 'close').length, 2);

    tool.unmount();
    assert.deepEqual(calls[calls.length - 1], ['drop', 'right', page]);
    assert.equal(held, '');
    assert.equal(tool.mounted(), false);
    assert.equal(page.el, null);
    tool.unmount();
});

test('Settings: the triple tap, the swipes and the Back button each have a section and a switch', () => {
    const on = gesturesSetting({ knock: true, swipes: true });
    assert.match(on, /dwe-setting-knock[\s\S]*Triple tap[\s\S]*dwe-setting-good[\s\S]*data-action="gesture-knock">Switch off</);
    assert.match(on, /dwe-setting-swipes[\s\S]*Swipes in a chapter[\s\S]*dwe-setting-good[\s\S]*data-action="gesture-swipes">Switch off</);
    assert.match(on, /Cast View in from the left/);
    assert.match(on, /the Atlas in from the right/);
    const off = gesturesSetting({ knock: false, swipes: false, back: false });
    assert.match(off, /data-action="gesture-knock">Switch on</);
    assert.match(off, /data-action="gesture-swipes">Switch on</);
    assert.match(off, /data-action="gesture-back">Switch on</);
    assert.match(on, /dwe-setting-back[\s\S]*Back button[\s\S]*dwe-setting-good[\s\S]*data-action="gesture-back">Switch off</);
    assert.ok(!off.includes('dwe-setting-good'));

    const parts = { tabs: () => '', header: () => '' };
    assert.ok(!renderSettings({ replies: null }, parts, IN_PHONE).includes('dwe-setting-knock'), 'not drawn when Settings is not handed the gestures');
    const screen = renderSettings({ replies: null, gestures: { knock: true, swipes: false } }, parts, IN_PHONE);
    assert.match(screen, /dwe-setting-knock/);
    assert.match(screen, /data-action="gesture-swipes">Switch on</);

    // the buttons switch each on and off, and the screen is drawn again
    let kept = { knock: true, swipes: true, back: true };
    let draws = 0;
    const gestures = { view: () => kept, set: (which, isOn) => { kept = { ...kept, [which]: isOn }; }, setInChat: (way) => { kept = { ...kept, inChat: way }; } };
    const settings = makeSettings({ gestures });
    assert.deepEqual(settings.view().gestures, { knock: true, swipes: true, back: true });
    const press = (action) => settings.click(action, () => { draws += 1; });
    assert.equal(press('gesture-knock'), true);
    assert.deepEqual(kept, { knock: false, swipes: true, back: true });
    assert.equal(press('gesture-swipes'), true);
    assert.equal(press('gesture-knock'), true);
    assert.deepEqual(kept, { knock: true, swipes: false, back: true });
    assert.equal(press('gesture-back'), true);
    assert.equal(kept.back, false);
    assert.equal(press('gesture-inchat-leave'), true);
    assert.equal(kept.inChat, 'leave');
    assert.equal(press('gesture-inchat-stay'), true);
    assert.equal(kept.inChat, 'stay');
    assert.equal(draws, 6);
    assert.equal('gestures' in makeSettings({}).view(), false);
});
