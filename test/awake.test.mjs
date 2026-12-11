import test from 'node:test';
import assert from 'node:assert/strict';
import { makeAwake } from '../src/awake.js';

/** A stand-in for navigator.wakeLock. */
function screen() {
    const s = { asked: 0, live: [], fail: false };
    s.wakeLock = {
        async request(kind) {
            assert.equal(kind, 'screen');
            s.asked += 1;
            if (s.fail) throw new DOMException('not allowed', 'NotAllowedError');
            const lock = { released: false, listeners: [], addEventListener(name, fn) { this.listeners.push(fn); }, async release() { this.released = true; this.listeners.forEach(fn => fn()); } };
            s.live.push(lock);
            return lock;
        },
    };
    s.held = () => s.live.filter(l => !l.released).length;
    return s;
}
const timers = () => { const t = { fns: [] }; t.later = (fn) => { t.fns.push(fn); return t.fns.length; }; t.cancel = (n) => { t.fns[n - 1] = null; }; t.run = () => t.fns.splice(0).forEach(fn => fn && fn()); return t; };
const quiet = { debug() {} };

test('the screen is held while a reply is written and let go after', async () => {
    const s = screen();
    const awake = makeAwake({ wakeLock: s.wakeLock, log: quiet });
    assert.equal(awake.supported(), true);
    await awake.hold();
    assert.equal(s.held(), 1);
    assert.equal(awake.held(), true);
    await awake.hold();
    assert.equal(s.asked, 1, 'asked for once, however many replies overlap');
    awake.letGo();
    assert.equal(s.held(), 0);
    assert.equal(awake.held(), false);
});

test('the browser lets go when the page hides; it is taken back when the page shows mid-reply', async () => {
    const s = screen();
    let visible = true;
    const awake = makeAwake({ wakeLock: s.wakeLock, visible: () => visible, log: quiet });
    await awake.hold();
    visible = false;
    await s.live[0].release();          // what the browser does
    assert.equal(awake.held(), false);
    await awake.shown();
    assert.equal(s.asked, 1, 'not while hidden');
    visible = true;
    await awake.shown();
    assert.equal(s.held(), 1);
    awake.letGo();
    await awake.shown();
    assert.equal(s.held(), 0, 'and not once the reply is over');
});

test('it is never held past its limit, even if a reply\'s end is missed', async () => {
    const s = screen();
    const t = timers();
    const awake = makeAwake({ wakeLock: s.wakeLock, later: t.later, cancel: t.cancel, log: quiet });
    await awake.hold();
    t.run();
    assert.equal(s.held(), 0);
});

test('switched off, unsupported or refused: nothing happens and nothing breaks', async () => {
    const s = screen();
    let on = false;
    const awake = makeAwake({ wakeLock: s.wakeLock, on: () => on, log: quiet });
    await awake.hold();
    assert.equal(s.asked, 0);
    awake.letGo();

    const none = makeAwake({ wakeLock: undefined, log: quiet });
    assert.equal(none.supported(), false);
    await none.hold();
    none.letGo();

    on = true;
    s.fail = true;
    await awake.hold();
    assert.equal(awake.held(), false);
});

test('a reply that ends while the screen is still being asked for doesn\'t leave it held', async () => {
    const s = screen();
    const awake = makeAwake({ wakeLock: s.wakeLock, log: quiet });
    const asking = awake.hold();
    awake.letGo();
    await asking;
    assert.equal(s.held(), 0);
});
