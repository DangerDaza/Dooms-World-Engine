import test from 'node:test';
import assert from 'node:assert/strict';
import { makeExtensionUpdate, branchesFrom, orderBranches, githubSlug, refusalWords, RELOAD_AFTER } from '../src/extensionUpdate.js';
import { updateBlock } from '../src/extensionUpdateScreens.js';
import { renderSettings } from '../src/settingsScreens.js';
import { makeSettings } from '../src/settings.js';

const URL = 'http://st.local/scripts/extensions/third-party/Dooms-World-Engine/index.js';

/** A SillyTavern that answers the four routes; `answers` overrides one by its path. */
function fakeSt(answers = {}) {
    const asked = [];
    const json = (body, status = 200) => ({ ok: status < 400, status, json: async () => body, text: async () => (typeof body === 'string' ? body : JSON.stringify(body)) });
    const plain = {
        '/api/extensions/discover': () => json([{ name: 'third-party/Dooms-World-Engine', type: 'local' }]),
        '/api/extensions/version': () => json({ currentBranchName: 'main', currentCommitHash: 'abc', isUpToDate: false, remoteUrl: 'https://github.com/DangerDaza/Dooms-World-Engine.git' }),
        '/api/extensions/branches': () => json([
            { name: 'main', current: true }, { name: 'old-local' },
            { name: 'origin/HEAD' }, { name: 'origin/main' }, { name: 'origin/claude/thread' }, { name: 'origin/atlas' },
        ]),
        '/api/extensions/update': () => json({ shortCommitHash: '1234567', isUpToDate: false }),
        '/api/extensions/switch': () => ({ ok: true, status: 204, json: async () => ({}), text: async () => '' }),
    };
    const fetchFn = async (path, init = {}) => {
        asked.push({ path, body: init.body ? JSON.parse(init.body) : null });
        const fn = answers[path] || plain[path];
        if (!fn) throw new Error(`nothing answers ${path}`);
        return fn(init.body ? JSON.parse(init.body) : null, json);
    };
    return { fetchFn, asked };
}

test('the branch list is SillyTavern\'s, each branch once, the one in use first, then main', () => {
    assert.deepEqual(branchesFrom([{ name: 'main' }, { name: 'origin/main' }, { name: 'origin/HEAD' }, { name: 'remotes/origin/x' }, 'y']), [
        { name: 'main', local: true, remote: true }, { name: 'x', local: false, remote: true }, { name: 'y', local: true, remote: false },
    ]);
    assert.deepEqual(orderBranches(['b', 'main', 'a', 'master', 'Project'], 'b'), ['b', 'main', 'master', 'a', 'Project']);
    assert.equal(githubSlug('git@github.com:DangerDaza/Dooms-World-Engine.git'), 'DangerDaza/Dooms-World-Engine');
    assert.equal(githubSlug('https://example.com/x'), '');
});

test('looking asks SillyTavern for the branch in use and the list, for the right folder', async () => {
    const st = fakeSt();
    const up = makeExtensionUpdate({ fetchFn: st.fetchFn, moduleUrl: URL });
    assert.equal(up.view().looked, false);
    await up.look();
    const v = up.view();
    assert.equal(v.current, 'main');
    assert.deepEqual(v.names, ['main', 'atlas', 'claude/thread', 'old-local']);
    assert.equal(v.picked, 'main');
    const branches = st.asked.find(a => a.path === '/api/extensions/branches');
    assert.deepEqual(branches.body, { extensionName: 'Dooms-World-Engine', global: false });
    assert.ok(!st.asked.some(a => a.path.startsWith('https://api.github.com')), 'GitHub is not asked when SillyTavern answers');
});

test('installed for everyone, it says so to SillyTavern', async () => {
    const st = fakeSt({ '/api/extensions/discover': (_, json) => json([{ name: 'third-party/Dooms-World-Engine', type: 'global' }]) });
    const up = makeExtensionUpdate({ fetchFn: st.fetchFn, moduleUrl: URL });
    await up.look();
    assert.equal(st.asked.find(a => a.path === '/api/extensions/version').body.global, true);
});

test('GitHub is asked for the list only when SillyTavern can\'t give one', async () => {
    const st = fakeSt({
        '/api/extensions/branches': (_, json) => json('Internal Server Error', 500),
        'https://api.github.com/repos/DangerDaza/Dooms-World-Engine/branches?per_page=100': (_, json) => json([{ name: 'main' }, { name: 'beta' }]),
    });
    const up = makeExtensionUpdate({ fetchFn: st.fetchFn, moduleUrl: URL });
    await up.look();
    assert.deepEqual(up.view().names, ['main', 'beta']);
});

test('Update pulls the branch in use and says what came of it', async () => {
    const st = fakeSt();
    const up = makeExtensionUpdate({ fetchFn: st.fetchFn, moduleUrl: URL });
    let draws = 0;
    await up.update(() => { draws++; });
    assert.ok(draws >= 2);
    assert.match(up.view().status.text, /^Updated \(1234567\)\. Reload the page/);
    assert.equal(up.view().updated, true);
    assert.match(updateBlock(up.view()), /data-action="update-reload">Reload the page/);

    const same = makeExtensionUpdate({ fetchFn: fakeSt({ '/api/extensions/update': (_, json) => json({ isUpToDate: true }) }).fetchFn, moduleUrl: URL });
    await same.update(() => {});
    assert.equal(same.view().status.text, 'Already up to date.');

    const refused = makeExtensionUpdate({ fetchFn: fakeSt({ '/api/extensions/update': (_, json) => json('Internal Server Error. Check the server logs for more details.', 500) }).fetchFn, moduleUrl: URL });
    await refused.update(() => {});
    assert.equal(refused.view().status.kind, 'bad');
    assert.match(refused.view().status.text, /refused the update\. The usual cause is a file changed/);
    assert.equal(refused.view().busy, '');
});

test('Switch & Reload asks first, then fetches, checks out origin/<branch>, pulls and reloads', async () => {
    const st = fakeSt();
    let reloaded = 0;
    const timers = [];
    const up = makeExtensionUpdate({ fetchFn: st.fetchFn, moduleUrl: URL, reload: () => { reloaded++; }, later: (fn, ms) => timers.push({ fn, ms }) });
    await up.look();
    up.ask(() => {});
    assert.match(up.view().status.text, /Already on main/, 'the branch in use is not switched to');
    up.pick('atlas');
    up.ask(() => {});
    assert.equal(up.view().asking, true);
    assert.match(updateBlock(up.view()), /Switch Dooms World Engine to the branch "atlas"\?[\s\S]*update-switch-yes[\s\S]*update-switch-no/);
    assert.equal(st.asked.filter(a => a.path === '/api/extensions/switch').length, 0, 'nothing is switched before yes');
    st.asked.length = 0;
    await up.switchTo(() => {});
    assert.deepEqual(st.asked.map(a => a.path), ['/api/extensions/update', '/api/extensions/switch', '/api/extensions/update']);
    assert.equal(st.asked[1].body.branch, 'origin/atlas');
    assert.equal(up.view().current, 'atlas');
    assert.match(up.view().status.text, /Switched to atlas\. Reloading/);
    assert.equal(reloaded, 0);
    assert.equal(timers[0].ms, RELOAD_AFTER);
    timers[0].fn();
    assert.equal(reloaded, 1);
});

test('"Don\'t switch" switches nothing; a branch only here is checked out by its own name', async () => {
    const st = fakeSt();
    const up = makeExtensionUpdate({ fetchFn: st.fetchFn, moduleUrl: URL, later: () => {} });
    await up.look();
    up.pick('old-local');
    up.ask(() => {});
    up.keep(() => {});
    assert.equal(up.view().asking, false);
    assert.equal(up.view().status.text, 'Not switched.');
    up.ask(() => {});
    await up.switchTo(() => {});
    assert.equal(st.asked.find(a => a.path === '/api/extensions/switch').body.branch, 'old-local');
});

test('a refused switch says why and reloads nothing', async () => {
    let reloaded = 0;
    const st = fakeSt({ '/api/extensions/switch': (_, json) => json('Internal Server Error. Check the server logs for more details.', 500) });
    const up = makeExtensionUpdate({ fetchFn: st.fetchFn, moduleUrl: URL, reload: () => { reloaded++; }, later: (fn) => fn() });
    await up.look();
    up.pick('atlas');
    await up.switchTo(() => {});
    assert.equal(up.view().status.kind, 'bad');
    assert.match(up.view().status.text, /refused the switch/);
    assert.equal(up.view().current, 'main');
    assert.equal(reloaded, 0);
    assert.match(refusalWords('Forbidden: No permission to update global extensions.'), /only an admin account/);
});

test('the block sits first in Your data, and Settings hands its buttons and list to it', async () => {
    const st = fakeSt();
    const update = makeExtensionUpdate({ fetchFn: st.fetchFn, moduleUrl: URL, later: () => {} });
    const settings = makeSettings({ update });
    const parts = { tabs: () => '', header: (t, s, n) => `<header>${t}${n}</header>` };
    const data = { route: { level: 'settings', section: 'data' } };
    let html = renderSettings(settings.view(), parts, data);
    assert.match(html, /Loading branches…/);
    assert.ok(html.indexOf('dwe-update') < html.indexOf('<h2 class="dwe-h2">Copy from DES'), 'Update comes first');

    let drawn = 0;
    settings.entered(() => { drawn++; }, 'data');
    await update.look();
    await new Promise(r => setTimeout(r, 0));
    assert.ok(drawn >= 1, 'the section is drawn again once SillyTavern answered');
    html = renderSettings(settings.view(), parts, data);
    assert.match(html, /<option value="main" selected>main \(current\)<\/option>/);
    assert.match(html, /On the branch <code>main<\/code>/);

    assert.equal(settings.change({ dataset: { action: 'update-branch' }, value: 'atlas' }, () => {}), true);
    assert.equal(update.view().picked, 'atlas');
    assert.equal(settings.click('update-switch', () => {}), true);
    assert.equal(update.view().asking, true);
    assert.equal(settings.click('update-switch-no', () => {}), true);
    assert.equal(update.view().asking, false);
    assert.match(renderSettings(settings.view(), parts, { route: { level: 'settings' } }), /On main, Copy from DES/);
});

test('with no folder to name, it says to use SillyTavern\'s own window', async () => {
    const up = makeExtensionUpdate({ fetchFn: async () => { throw new Error('not asked'); }, moduleUrl: '' });
    await up.look();
    assert.match(updateBlock(up.view()), /Manage extensions window/);
});
