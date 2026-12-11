// The one-time setup of the server part (server-plugin/setup.mjs), tried on
// throwaway folders that look like SillyTavern's.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { PLUGIN_FILE, findSillyTavern, isSillyTavern, readArgs, setUp, switchOn } from '../server-plugin/setup.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PART = path.join(REPO, 'server-plugin');
const DEFAULT_CONFIG = [
    '# -- DATA CONFIGURATION --',
    'dataRoot: ./data',
    'listen: false',
    '# -- SERVER PLUGIN CONFIGURATION --',
    '# Enable UNSAFE server plugins',
    'enableServerPlugins: false',
    '# Attempt to automatically update server plugins on startup',
    'enableServerPluginsAutoUpdate: true',
    '',
].join('\n');

/** A folder that looks like SillyTavern's. `config: null` is one that was never started. */
function fakeSillyTavern(t, { config = DEFAULT_CONFIG, plugins = true } = {}) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dwe-setup-'));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    fs.writeFileSync(path.join(dir, 'server.js'), '');
    fs.writeFileSync(path.join(dir, 'plugins.js'), '');
    fs.mkdirSync(path.join(dir, 'default'));
    fs.writeFileSync(path.join(dir, 'default', 'config.yaml'), DEFAULT_CONFIG);
    if (config !== null) fs.writeFileSync(path.join(dir, 'config.yaml'), config);
    if (plugins) {
        fs.mkdirSync(path.join(dir, 'plugins'));
        fs.writeFileSync(path.join(dir, 'plugins', '.gitkeep'), '');
    }
    return dir;
}

/** Dooms World Engine's server-plugin folder, copied to where an install puts it. */
function installIn(st, place) {
    const to = path.join(st, ...place.split('/'), 'server-plugin');
    fs.mkdirSync(to, { recursive: true });
    for (const name of [PLUGIN_FILE, 'setup.mjs', 'setup-windows.bat']) fs.copyFileSync(path.join(PART, name), path.join(to, name));
    return to;
}

const read = file => fs.readFileSync(file, 'utf8');

// ---- the switch -----------------------------------------------------------

test('the switch: false becomes true and every other byte stays', () => {
    const { text, changed } = switchOn(DEFAULT_CONFIG);
    assert.equal(changed, true);
    assert.equal(text, DEFAULT_CONFIG.replace('enableServerPlugins: false', 'enableServerPlugins: true'));
    assert.match(text, /^enableServerPluginsAutoUpdate: true$/m, 'the setting with the longer name is left alone');
});

test('the switch: already on, in any spelling, changes nothing', () => {
    for (const on of ['enableServerPlugins: true', 'enableServerPlugins:   True  # mine', 'enableServerPlugins: "true"', "enableServerPlugins: 'true'"]) {
        const text = `listen: false\n${on}\n`;
        assert.deepEqual(switchOn(text), { text, changed: false }, on);
    }
});

test('the switch: a comment after the value and Windows line endings are kept', () => {
    const before = 'listen: false\r\nenableServerPlugins: false   # unsafe\r\nport: 8000\r\n';
    assert.deepEqual(switchOn(before), {
        text: 'listen: false\r\nenableServerPlugins: true   # unsafe\r\nport: 8000\r\n',
        changed: true,
    });
    assert.equal(switchOn('enableServerPlugins:\nport: 8000\n').text, 'enableServerPlugins: true\nport: 8000\n', 'an empty value is filled in, with the space YAML needs');
});

test('the switch: a config without the setting gets it at the end', () => {
    const lf = switchOn('listen: false\nport: 8000');
    assert.equal(lf.changed, true);
    assert.match(lf.text, /^listen: false\nport: 8000\n# Added by Dooms World Engine's setup[^\n]*\nenableServerPlugins: true\n$/);

    const crlf = switchOn('listen: false\r\n');
    assert.match(crlf.text, /^listen: false\r\n# Added[^\r\n]*\r\nenableServerPlugins: true\r\n$/);

    assert.match(switchOn('').text, /^# Added[^\n]*\nenableServerPlugins: true\n$/);
    assert.equal(switchOn(lf.text).changed, false, 'a second go finds it on');
});

test('the switch: a line that only mentions the setting is not the setting', () => {
    const before = '# enableServerPlugins: false\n  enableServerPlugins: false\n';
    const { text, changed } = switchOn(before);
    assert.equal(changed, true);
    assert.ok(text.startsWith(before), 'neither the comment nor the nested key was touched');
    assert.match(text, /\nenableServerPlugins: true\n$/);
});

// ---- finding SillyTavern --------------------------------------------------

test('finding SillyTavern: from where an install puts Dooms World Engine, for one person or for everyone', (t) => {
    const st = fakeSillyTavern(t);
    assert.equal(isSillyTavern(st), true);
    const elsewhere = os.tmpdir();
    for (const place of ['data/default-user/extensions/Dooms-World-Engine', 'public/scripts/extensions/third-party/Dooms-World-Engine']) {
        const from = installIn(st, place);
        assert.equal(findSillyTavern({ cwd: elsewhere, from }), st, place);
    }
});

test('finding SillyTavern: the folder it is run from, or the folder named, wins', (t) => {
    const st = fakeSillyTavern(t);
    const other = fakeSillyTavern(t);
    const from = installIn(other, 'data/default-user/extensions/Dooms-World-Engine');
    assert.equal(findSillyTavern({ cwd: st, from }), st, 'run from another SillyTavern: that one');
    assert.equal(findSillyTavern({ given: st, cwd: os.tmpdir(), from }), st, 'named: that one');
    assert.equal(findSillyTavern({ given: path.basename(st), cwd: path.dirname(st), from }), st, 'named from where it is run');
    assert.equal(findSillyTavern({ given: path.join(st, 'plugins'), cwd: st, from }), '', 'a named folder that is not SillyTavern is not swapped for another');
});

test('finding SillyTavern: nowhere near one, it says so and changes nothing', (t) => {
    const lonely = fs.mkdtempSync(path.join(os.tmpdir(), 'dwe-lonely-'));
    t.after(() => fs.rmSync(lonely, { recursive: true, force: true }));
    assert.equal(isSillyTavern(lonely), false);
    assert.equal(findSillyTavern({ cwd: lonely, from: lonely }), '');

    const result = setUp({ cwd: lonely, from: PART });
    assert.equal(result.ok, false);
    assert.match(result.lines.join('\n'), /SillyTavern's folder was not found from here\./);
    assert.match(result.lines.join('\n'), /node ".*setup\.mjs"/, 'and gives the command to run from SillyTavern\'s folder');
    assert.deepEqual(fs.readdirSync(lonely), []);

    const named = setUp({ given: lonely, cwd: lonely, from: PART });
    assert.equal(named.ok, false);
    assert.match(named.lines[0], /is not SillyTavern's folder/);
});

// ---- the whole setup ------------------------------------------------------

test('the setup: copies the server part, switches plugins on, keeps the old config, and says what is next', (t) => {
    const st = fakeSillyTavern(t);
    const from = installIn(st, 'data/default-user/extensions/Dooms-World-Engine');

    const result = setUp({ cwd: os.tmpdir(), from });
    const said = result.lines.join('\n');
    assert.equal(result.ok, true, said);
    assert.equal(read(path.join(st, 'plugins', PLUGIN_FILE)), read(path.join(PART, PLUGIN_FILE)));
    assert.equal(read(path.join(st, 'config.yaml')), DEFAULT_CONFIG.replace('enableServerPlugins: false', 'enableServerPlugins: true'));
    assert.equal(read(path.join(st, 'config.yaml.before-dooms-world-engine')), DEFAULT_CONFIG);
    assert.match(said, /Copied the server part into the plugins folder/);
    assert.match(said, /Switched server plugins on in config\.yaml/);
    assert.match(said, /kept beside it, as config\.yaml\.before-dooms-world-engine/);
    assert.match(said, /Done\. Close SillyTavern and start it again, then reload its page\./);
    assert.doesNotMatch(said, /will now also load/, 'nothing else is in the plugins folder');
    assert.deepEqual(fs.readdirSync(st).sort(), ['config.yaml', 'config.yaml.before-dooms-world-engine', 'data', 'default', 'plugins', 'plugins.js', 'server.js'], 'nothing else was made');
});

test('the setup: a second go changes nothing, and after an update it brings only the server part up to date', (t) => {
    const st = fakeSillyTavern(t);
    const from = installIn(st, 'data/default-user/extensions/Dooms-World-Engine');
    setUp({ cwd: os.tmpdir(), from });
    const stamp = file => fs.statSync(path.join(st, file)).mtimeMs;
    const before = [stamp('config.yaml'), stamp(path.join('plugins', PLUGIN_FILE))];

    const again = setUp({ cwd: os.tmpdir(), from });
    assert.equal(again.ok, true);
    assert.match(again.lines.join('\n'), /already in the plugins folder, and up to date\./);
    assert.match(again.lines.join('\n'), /Server plugins were already switched on/);
    assert.deepEqual([stamp('config.yaml'), stamp(path.join('plugins', PLUGIN_FILE))], before, 'no file was written');

    // An update of Dooms World Engine brings a newer server part; the copy in plugins is now old.
    fs.appendFileSync(path.join(from, PLUGIN_FILE), '\n// newer\n');
    // The person changed their config since; the first backup must not be lost to a later one.
    fs.appendFileSync(path.join(st, 'config.yaml'), 'port: 8123\n');
    const updated = setUp({ cwd: os.tmpdir(), from });
    assert.equal(updated.ok, true);
    assert.match(updated.lines.join('\n'), /Brought the server part in the plugins folder up to date\./);
    assert.equal(read(path.join(st, 'plugins', PLUGIN_FILE)), read(path.join(from, PLUGIN_FILE)));
    assert.match(read(path.join(st, 'config.yaml')), /port: 8123\n$/, 'the config was left alone');
    assert.equal(read(path.join(st, 'config.yaml.before-dooms-world-engine')), DEFAULT_CONFIG);
});

test('the setup: plugins switched off again later keeps the first copy of the config', (t) => {
    const st = fakeSillyTavern(t);
    const from = installIn(st, 'data/default-user/extensions/Dooms-World-Engine');
    setUp({ cwd: os.tmpdir(), from });
    fs.writeFileSync(path.join(st, 'config.yaml'), 'listen: true\nenableServerPlugins: false\n');

    assert.equal(setUp({ cwd: os.tmpdir(), from }).ok, true);
    assert.equal(read(path.join(st, 'config.yaml')), 'listen: true\nenableServerPlugins: true\n');
    assert.equal(read(path.join(st, 'config.yaml.before-dooms-world-engine')), DEFAULT_CONFIG, 'the copy is of the config before the very first go');
});

test('the setup: a whole copy of Dooms World Engine in the plugins folder is the server part already', (t) => {
    const st = fakeSillyTavern(t);
    const from = installIn(st, 'data/default-user/extensions/Dooms-World-Engine');
    installIn(st, 'plugins/Dooms-World-Engine');

    const result = setUp({ cwd: os.tmpdir(), from });
    assert.equal(result.ok, true);
    assert.match(result.lines.join('\n'), /already in the plugins folder, as "Dooms-World-Engine"/);
    assert.equal(fs.existsSync(path.join(st, 'plugins', PLUGIN_FILE)), false, 'no second copy beside it');
    assert.match(read(path.join(st, 'config.yaml')), /^enableServerPlugins: true$/m);
    assert.doesNotMatch(result.lines.join('\n'), /will now also load/);
});

test('the setup: says what else in the plugins folder SillyTavern will now load', (t) => {
    const st = fakeSillyTavern(t);
    const from = installIn(st, 'data/default-user/extensions/Dooms-World-Engine');
    fs.mkdirSync(path.join(st, 'plugins', 'someone-elses'));
    fs.writeFileSync(path.join(st, 'plugins', 'old-thing.js'), '');
    fs.writeFileSync(path.join(st, 'plugins', 'notes.txt'), '');

    const said = setUp({ cwd: os.tmpdir(), from }).lines.join('\n');
    assert.match(said, /will now also load what else is in its plugins folder: old-thing\.js, someone-elses\. Take out anything there you don't trust\./);

    assert.doesNotMatch(setUp({ cwd: os.tmpdir(), from }).lines.join('\n'), /will now also load/, 'only said when the switch is flipped');
});

test('the setup: a SillyTavern with no plugins folder gets one', (t) => {
    const st = fakeSillyTavern(t, { plugins: false });
    const from = installIn(st, 'data/default-user/extensions/Dooms-World-Engine');
    assert.equal(setUp({ cwd: os.tmpdir(), from }).ok, true);
    assert.equal(fs.existsSync(path.join(st, 'plugins', PLUGIN_FILE)), true);
});

test('the setup: a SillyTavern that was never started has no config yet, and is told so', (t) => {
    const st = fakeSillyTavern(t, { config: null });
    const from = installIn(st, 'data/default-user/extensions/Dooms-World-Engine');

    const result = setUp({ cwd: os.tmpdir(), from });
    const said = result.lines.join('\n');
    assert.equal(result.ok, false);
    assert.match(said, /config\.yaml was not found/);
    assert.match(said, /start it once, close it, and run this again/);
    assert.match(said, /Not finished yet: see above\./);
    assert.equal(fs.existsSync(path.join(st, 'config.yaml')), false, 'it does not make a config of its own');
    assert.equal(fs.existsSync(path.join(st, 'plugins', PLUGIN_FILE)), true, 'the server part is in place for the next go');
});

test('the setup: a config kept somewhere else is the one changed', (t) => {
    const st = fakeSillyTavern(t);
    const from = installIn(st, 'data/default-user/extensions/Dooms-World-Engine');
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'dwe-home-'));
    t.after(() => fs.rmSync(home, { recursive: true, force: true }));
    fs.writeFileSync(path.join(home, 'my.yaml'), DEFAULT_CONFIG);

    const result = setUp({ config: 'my.yaml', cwd: home, from });
    assert.equal(result.ok, true, result.lines.join('\n'));
    assert.match(read(path.join(home, 'my.yaml')), /^enableServerPlugins: true$/m);
    assert.equal(read(path.join(home, 'my.yaml.before-dooms-world-engine')), DEFAULT_CONFIG);
    assert.equal(read(path.join(st, 'config.yaml')), DEFAULT_CONFIG, 'the one in SillyTavern\'s folder is left alone');
});

// ---- as the person runs it ------------------------------------------------

test('the command line: a folder, a config, both or neither', () => {
    assert.deepEqual(readArgs([]), { given: '', config: '' });
    assert.deepEqual(readArgs(['C:\\SillyTavern']), { given: 'C:\\SillyTavern', config: '' });
    assert.deepEqual(readArgs(['--config', '/x/config.yaml']), { given: '', config: '/x/config.yaml' });
    assert.deepEqual(readArgs(['--config', '/x/config.yaml', '/st']), { given: '/st', config: '/x/config.yaml' });
    assert.deepEqual(readArgs(['/st', '--config']), { given: '/st', config: '' });
});

test('run with node from its own folder, as the Windows file does: it sets up and says so', (t) => {
    const st = fakeSillyTavern(t);
    const from = installIn(st, 'data/default-user/extensions/Dooms-World-Engine');

    const out = execFileSync(process.execPath, ['setup.mjs'], { cwd: from, encoding: 'utf8' });
    assert.match(out, /^Dooms World Engine: setting up the server part/);
    assert.ok(out.includes(`SillyTavern is in ${fs.realpathSync(st)}`) || out.includes(`SillyTavern is in ${st}`), out);
    assert.match(out, /Done\. Close SillyTavern and start it again/);
    assert.match(read(path.join(st, 'config.yaml')), /^enableServerPlugins: true$/m);
    assert.equal(fs.existsSync(path.join(st, 'plugins', PLUGIN_FILE)), true);
});

test('run with node from SillyTavern\'s folder, as the Settings tab\'s command does', (t) => {
    const st = fakeSillyTavern(t);
    installIn(st, 'data/default-user/extensions/Dooms-World-Engine');

    const out = execFileSync(process.execPath, ['data/default-user/extensions/Dooms-World-Engine/server-plugin/setup.mjs'], { cwd: st, encoding: 'utf8' });
    assert.match(out, /Done\. Close SillyTavern and start it again/);
    assert.match(read(path.join(st, 'config.yaml')), /^enableServerPlugins: true$/m);
});

test('run where there is no SillyTavern: it ends with an error code and the way out', (t) => {
    const lonely = fs.mkdtempSync(path.join(os.tmpdir(), 'dwe-lonely-'));
    t.after(() => fs.rmSync(lonely, { recursive: true, force: true }));
    for (const name of [PLUGIN_FILE, 'setup.mjs']) fs.copyFileSync(path.join(PART, name), path.join(lonely, name));

    const run = spawnSync(process.execPath, ['setup.mjs'], { cwd: lonely, encoding: 'utf8' });
    assert.equal(run.status, 1);
    assert.match(run.stdout, /SillyTavern's folder was not found from here\./);
});

test('the Windows file runs the setup from its own folder and stays open to be read', () => {
    const bat = read(path.join(PART, 'setup-windows.bat'));
    assert.match(bat, /cd \/d "%~dp0"/);
    assert.match(bat, /node setup\.mjs %\*/);
    assert.match(bat, /\r\npause\r\n$/);
    assert.equal(bat.replace(/\r\n/g, '').includes('\n'), false, 'Windows line endings throughout');
});
