import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeNoticeLog, plainText, normalizeNotices, noticesAsText, MOST, SAME_WITHIN } from '../src/noticeLog.js';
import { renderNoticeLog, whenWords, NOTICES_LEVEL } from '../src/noticeLogScreens.js';
import { makeNoticeLogActions } from '../src/noticeLogActions.js';
import { upOf } from '../src/phoneBack.js';

function fakeToastr() {
    const shown = [];
    const t = {};
    for (const level of ['error', 'warning', 'info', 'success']) t[level] = function (message, title, options) { shown.push({ level, message, title, options, self: this }); return `toast-${shown.length}`; };
    return { t, shown };
}

const memoryHome = (start = []) => { let kept = start; return { get: () => kept, set: (list) => { kept = JSON.parse(JSON.stringify(list)); }, kept: () => kept }; };

test('every pop-up is kept, newest first, and still shown exactly as SillyTavern asked', () => {
    let clock = 1000;
    const log = makeNoticeLog({ now: () => (clock += 20000) });
    const { t, shown } = fakeToastr();
    log.listenTo(t);
    const answer = t.error('The model refused', 'Chat Completion API', { timeOut: 0 });
    t.info('Saved');
    t.success({ ok: true });
    assert.equal(answer, 'toast-1', 'what SillyTavern\'s own answered is answered');
    assert.equal(shown.length, 3);
    assert.deepEqual(shown[0].options, { timeOut: 0 });
    assert.equal(shown[0].self, t, 'called on toastr itself');
    const list = log.list();
    assert.deepEqual(list.map(n => n.level), ['success', 'info', 'error'], 'newest at the top');
    assert.equal(list[2].title, 'Chat Completion API');
    assert.equal(list[2].text, 'The model refused');
    assert.match(list[0].text, /"ok": true/);
});

test('a pop-up that can\'t be read still shows, and listening twice does nothing', () => {
    const log = makeNoticeLog();
    const { t, shown } = fakeToastr();
    const undo = log.listenTo(t);
    const first = t.error;
    log.listenTo(t);
    assert.equal(t.error, first);
    const odd = { toJSON() { throw new Error('no'); } };
    t.warning(odd);
    assert.equal(shown.length, 1);
    undo();
    t.error('after');
    assert.equal(log.list().length, 1, 'put back: nothing more is kept');
});

test('HTML in a notice is kept as plain words; a huge one is cut', () => {
    assert.equal(plainText('Line one<br>Line <b>two</b> &amp; &lt;three&gt;'), 'Line one\nLine two & <three>');
    assert.equal(plainText(new Error('boom')), 'boom');
    assert.equal(plainText(null), '');
    assert.ok(plainText('x'.repeat(10000)).length < 4100);
});

test('the same notice again soon is counted on its row; the list is held to its size', () => {
    let clock = 0;
    const log = makeNoticeLog({ now: () => clock });
    clock = 1000; log.add('error', 'Same');
    clock = 2000; log.add('error', 'Same');
    assert.equal(log.list().length, 1);
    assert.equal(log.list()[0].times, 2);
    clock += SAME_WITHIN + 1; log.add('error', 'Same');
    assert.equal(log.list().length, 2, 'long after, a row of its own');
    for (let i = 0; i < MOST + 20; i++) { clock += 1; log.add('info', `n${i}`); }
    assert.equal(log.list().length, MOST);
    assert.equal(log.list()[0].text, `n${MOST + 19}`);
});

test('the list is kept between visits and cleared on request', () => {
    const home = memoryHome();
    const a = makeNoticeLog({ home, now: () => 5000 });
    a.add('warning', 'Low on room', 'Context');
    const b = makeNoticeLog({ home });
    assert.equal(b.list()[0].text, 'Low on room');
    let heard = 0;
    b.onChange(() => heard++);
    b.clear();
    assert.equal(heard, 1);
    assert.deepEqual(home.kept(), []);
    assert.deepEqual(normalizeNotices([{ level: 'nope', at: 1, text: 'x' }, { level: 'info', at: 0, text: 'x' }, { level: 'info', at: 3, text: '' }, 'junk']), []);
});

test('Copy all is newest first, with the day and time', () => {
    const at = new Date(2026, 11, 22, 9, 5, 7).getTime();
    const text = noticesAsText([{ at: at + 1000, level: 'error', title: 'API', text: 'Bad key', times: 3 }, { at, level: 'success', title: '', text: 'Saved' }]);
    assert.equal(text, '[2026-12-22 09:05:08] [ERROR] (x3) API: Bad key\n[2026-12-22 09:05:07] [DONE] Saved');
    assert.equal(noticesAsText([]), '(no notifications)');
});

const parts = { header: (title, sub, trail) => `<h1>${title}</h1>${trail}`, crumbs: (list) => list.map(c => c.label).join(' › ') };

test('the screen: newest at the top, errors marked, the time and the day when not today', () => {
    const now = new Date(2026, 11, 22, 12, 0, 0).getTime();
    const html = renderNoticeLog({ available: true, canCopy: true, now, list: [
        { at: now - 60000, level: 'error', title: 'API', text: 'Bad <key>' },
        { at: now - 86400000, level: 'info', title: '', text: 'Older' },
    ] }, parts);
    assert.ok(html.indexOf('Bad &lt;key&gt;') < html.indexOf('Older'), 'escaped, newest first');
    assert.match(html, /dwe-nl-error/);
    assert.match(html, /11:59:00/);
    assert.match(html, /Yesterday 12:00:00/);
    assert.match(html, /data-action="notices-copy"/);
    assert.match(html, /Worlds › Notifications/);
    assert.equal(whenWords(new Date(2026, 0, 2, 3, 4, 5).getTime(), now), '2026-01-02 03:04:05');
    assert.match(renderNoticeLog({ available: true, list: [], now }, parts), /No notifications yet/);
    assert.match(renderNoticeLog({ available: false }, parts), /only there inside SillyTavern/);
});

test('Clear asks first, and Copy all puts the text on the clipboard', async () => {
    let route = { level: NOTICES_LEVEL };
    let draws = 0;
    const log = makeNoticeLog({ now: () => 1000 });
    log.add('error', 'Oops');
    let copied = null;
    const acts = makeNoticeLogActions({ draw: () => draws++, go: (r) => { route = r; }, route: () => route }, { notices: log, copy: async (text) => { copied = text; } });
    assert.equal(acts.click('notices-clear'), true);
    assert.equal(acts.view().confirming, true);
    assert.equal(log.list().length, 1, 'nothing gone yet');
    log.add('info', 'A new one while asked');
    const before = draws;
    log.add('info', 'Another');
    assert.equal(draws, before, 'the question is not moved under a finger');
    acts.click('notices-clear-no');
    assert.equal(log.list().length, 3);
    acts.click('notices-copy');
    await new Promise(r => setTimeout(r, 0));
    assert.match(copied, /Oops/);
    assert.equal(acts.view().copied, true);
    acts.click('notices-clear');
    acts.click('notices-clear-yes');
    assert.equal(log.list().length, 0);
    route = { level: 'worlds' };
    assert.equal(acts.click('notices-copy'), false, 'only on its own screen');
    acts.click('notices-open');
    assert.deepEqual(route, { level: NOTICES_LEVEL });
});

test('Back from the notification log leads to the chat, as from the prompt viewer', () => {
    assert.equal(upOf({ level: NOTICES_LEVEL }), 'chat');
});
