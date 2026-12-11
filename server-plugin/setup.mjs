#!/usr/bin/env node
/**
 * Dooms World Engine: the one-time setup of the server part.
 *
 * Run it on the computer SillyTavern runs on, with Node (which SillyTavern
 * needs anyway):
 *
 *     node setup.mjs [SillyTavern's folder] [--config <its config.yaml>]
 *
 * It does the two things SillyTavern only lets someone at that computer
 * do: it switches server plugins on in config.yaml, and it puts the server
 * part (dooms-world-engine.mjs, next to this file) into SillyTavern's
 * `plugins` folder. Nothing else is touched, and config.yaml as it was is
 * kept beside it. Run again, it changes only what is out of date, so it
 * is also how the server part is brought up to date after an update.
 * SillyTavern has to be closed and started again afterwards.
 *
 * A page can't do any of this: SillyTavern has no route that writes its
 * config, its plugins folder, or restarts it, and that is on purpose.
 *
 * No dependencies. The steps are exported so they can be tested.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const PLUGIN_FILE = 'dooms-world-engine.mjs';
const KEY = 'enableServerPlugins';

/** Whether a folder is SillyTavern's own. */
export function isSillyTavern(dir, io = fs) {
    return ['server.js', 'plugins.js', path.join('default', 'config.yaml')].every(name => io.existsSync(path.join(dir, name)));
}

/**
 * SillyTavern's folder: the one given, else the one this is run from, else
 * one above this file (Dooms World Engine's folder is inside SillyTavern's,
 * unless its data was moved elsewhere). '' when none of them is.
 */
export function findSillyTavern({ given = '', cwd = process.cwd(), from = HERE } = {}, io = fs) {
    if (given) {
        const dir = path.resolve(cwd, given);
        return isSillyTavern(dir, io) ? dir : '';
    }
    if (isSillyTavern(cwd, io)) return path.resolve(cwd);
    let dir = path.resolve(from);
    for (let i = 0; i < 12; i += 1) {
        if (isSillyTavern(dir, io)) return dir;
        const up = path.dirname(dir);
        if (up === dir) break;
        dir = up;
    }
    return '';
}

/**
 * config.yaml's text with server plugins switched on, everything else
 * (comments, order, line endings) as it was. `changed` is false when they
 * were on already.
 */
export function switchOn(text) {
    const line = new RegExp(`^(${KEY}[ \\t]*:[ \\t]*)([^#\\r\\n]*?)([ \\t]*(?:#.*)?)$`, 'm');
    const found = line.exec(text);
    if (found) {
        const value = found[2].trim().replace(/^(['"])(.*)\1$/, '$2').toLowerCase();
        if (value === 'true') return { text, changed: false };
        return { text: text.replace(line, (whole, key, was, rest) => `${/[ \t]$/.test(key) ? key : `${key} `}true${rest}`), changed: true };
    }
    const eol = text.includes('\r\n') ? '\r\n' : '\n';
    const gap = text === '' || text.endsWith('\n') ? '' : eol;
    return { text: `${text}${gap}# Added by Dooms World Engine's setup: lets SillyTavern load what is in its plugins folder${eol}${KEY}: true${eol}`, changed: true };
}

/** A copy of the whole repository in the plugins folder is the server part already (SillyTavern keeps that one up to date itself). */
function clonedIn(plugins, io) {
    if (!io.existsSync(plugins)) return '';
    for (const name of io.readdirSync(plugins)) {
        if (io.existsSync(path.join(plugins, name, 'server-plugin', PLUGIN_FILE))) return name;
    }
    return '';
}

/** What else SillyTavern will load from its plugins folder once plugins are on. */
function othersIn(plugins, ours, io) {
    if (!io.existsSync(plugins)) return [];
    return io.readdirSync(plugins).filter((name) => {
        if (name === PLUGIN_FILE || name === ours || name.startsWith('.')) return false;
        const full = path.join(plugins, name);
        return io.statSync(full).isDirectory() || /\.(js|cjs|mjs)$/.test(name);
    });
}

/**
 * Does the setup. Returns the lines to show the person, and whether it is
 * done. Throws only what the disk throws (no permission, and the like).
 *
 * @param {object} [opt]
 * @param {string} [opt.given]   SillyTavern's folder, when the person names it
 * @param {string} [opt.config]  its config.yaml, when it isn't the one in that folder
 * @param {string} [opt.cwd]     where this is run from
 * @param {string} [opt.from]    the folder holding this file and the server part
 */
export function setUp({ given = '', config = '', cwd = process.cwd(), from = HERE } = {}, io = fs) {
    const lines = [];
    const st = findSillyTavern({ given, cwd, from }, io);
    if (!st) {
        lines.push(
            given ? `"${path.resolve(cwd, given)}" is not SillyTavern's folder: it has no server.js.` : 'SillyTavern\'s folder was not found from here.',
            'Open a terminal in SillyTavern\'s folder (the one with server.js in it) and run this there:',
            `    node "${path.join(path.resolve(from), 'setup.mjs')}"`,
        );
        return { ok: false, lines };
    }
    lines.push(`SillyTavern is in ${st}`, '');

    // 1. The server part, into the plugins folder.
    const plugins = path.join(st, 'plugins');
    const clone = clonedIn(plugins, io);
    if (clone) {
        lines.push(`The server part is already in the plugins folder, as "${clone}". SillyTavern keeps that copy up to date itself.`);
    } else {
        const target = path.join(plugins, PLUGIN_FILE);
        const fresh = io.readFileSync(path.join(from, PLUGIN_FILE));
        const had = io.existsSync(target) ? io.readFileSync(target) : null;
        if (had && Buffer.compare(had, fresh) === 0) {
            lines.push('The server part is already in the plugins folder, and up to date.');
        } else {
            io.mkdirSync(plugins, { recursive: true });
            io.writeFileSync(target, fresh);
            lines.push(had ? 'Brought the server part in the plugins folder up to date.' : `Copied the server part into the plugins folder (${PLUGIN_FILE}).`);
        }
    }

    // 2. The switch in config.yaml.
    const file = config ? path.resolve(cwd, config) : path.join(st, 'config.yaml');
    let done = true;
    if (!io.existsSync(file)) {
        done = false;
        lines.push(
            `config.yaml was not found (${file}).`,
            'If SillyTavern has never been started, start it once, close it, and run this again.',
            'If it is started with a config file kept somewhere else, change enableServerPlugins to true in that file.',
        );
    } else {
        const before = io.readFileSync(file, 'utf8');
        const after = switchOn(before);
        if (!after.changed) {
            lines.push('Server plugins were already switched on in config.yaml.');
        } else {
            const backup = `${file}.before-dooms-world-engine`;
            if (!io.existsSync(backup)) io.writeFileSync(backup, before);
            io.writeFileSync(file, after.text);
            lines.push(
                'Switched server plugins on in config.yaml (enableServerPlugins: true).',
                `config.yaml as it was is kept beside it, as ${path.basename(backup)}.`,
            );
            const others = othersIn(plugins, clone, io);
            if (others.length) lines.push(`SillyTavern will now also load what else is in its plugins folder: ${others.join(', ')}. Take out anything there you don't trust.`);
        }
    }

    lines.push('', done
        ? 'Done. Close SillyTavern and start it again, then reload its page. Dooms World Engine > Settings should then say "Working".'
        : 'Not finished yet: see above.');
    return { ok: done, lines };
}

/** The command line: an optional folder, and --config <file>. */
export function readArgs(argv) {
    const opt = { given: '', config: '' };
    for (let i = 0; i < argv.length; i += 1) {
        if (argv[i] === '--config') { opt.config = argv[i + 1] || ''; i += 1; } else if (!argv[i].startsWith('--') && !opt.given) opt.given = argv[i];
    }
    return opt;
}

const asked = process.argv[1] ? (() => { try { return pathToFileURL(fs.realpathSync(process.argv[1])).href; } catch { return ''; } })() : '';
if (asked === import.meta.url) {
    console.log('Dooms World Engine: setting up the server part (replies that keep going when the phone locks)\n');
    try {
        const result = setUp(readArgs(process.argv.slice(2)));
        console.log(result.lines.join('\n'));
        process.exitCode = result.ok ? 0 : 1;
    } catch (err) {
        console.log(`It could not be finished: ${err.message}`);
        console.log('If that is about permission, run this again from a terminal that is allowed to change SillyTavern\'s folder.');
        process.exitCode = 1;
    }
}
