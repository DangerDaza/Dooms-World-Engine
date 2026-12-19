/**
 * Updating Dooms World Engine, and switching it to another branch, from Settings.
 *
 * Brought over from DES's Update section on Dazia's word (19 Dec 2026: "We need to add an update button with
 * Branch selector literally copy it from Des"). DES's lines were written by Claude sessions working for Dazia
 * (April and May 2026) with one change by Dazia, none by an outside contributor or RPG Companion, so they could
 * come over. The flow is DES's: Update pulls the branch it is on, the list names every branch with the one in use
 * first, and Switch & Reload fetches, checks the picked branch out (as `origin/<name>` when only the remote has
 * it), pulls it and reloads the page so the new code runs. All of it through SillyTavern's own routes
 * (`/api/extensions/version`, `update`, `branches`, `switch`), the ones its own Manage extensions window uses;
 * none of SillyTavern's code is here.
 *
 * Two changes from DES. The branch list is asked of SillyTavern first (`/api/extensions/branches`, which its git
 * fetches with the computer's own sign-in), because this repository is private and GitHub lists a private
 * repository's branches to nobody who isn't signed in; GitHub is asked only when SillyTavern can't say. And whether
 * the extension is installed for everyone is asked of SillyTavern (`/api/extensions/discover`), not guessed from
 * the page's address.
 *
 * Handed `fetchFn`, the headers and `reload`, so it runs under Node.
 */

import { folderOf } from './setupHelp.js';

/** How long the "Switched" line stays up before the page reloads, so it is seen. */
export const RELOAD_AFTER = 1200;

/** A branch's name as the list shows it: `origin/` taken off, and SillyTavern's `remotes/` too. */
export const bareBranch = (name) => String(name || '').trim().replace(/^remotes\//, '').replace(/^origin\//, '');

/**
 * SillyTavern's branch list (local branches, then `origin/…`) as names, each once, with where it is.
 * `origin/HEAD` is not a branch. Answers [{ name, local, remote }].
 */
export function branchesFrom(list) {
    const found = new Map();
    for (const b of Array.isArray(list) ? list : []) {
        const raw = String(typeof b === 'string' ? b : (b && b.name) || '').trim();
        if (!raw || /(^|\/)HEAD$/.test(raw) || raw.includes(' -> ')) continue;
        const remote = /^(remotes\/)?origin\//.test(raw);
        const name = bareBranch(raw);
        if (!name) continue;
        const was = found.get(name) || { name, local: false, remote: false };
        if (remote) was.remote = true; else was.local = true;
        found.set(name, was);
    }
    return [...found.values()];
}

/** The order DES shows them in: the branch in use first, then main, then master, then the rest by name. */
export function orderBranches(names, current = '') {
    const weight = (n) => (n === 'main' ? 0 : n === 'master' ? 1 : 2);
    return [...new Set(names)].sort((a, b) => {
        if (current) {
            if (a === current) return -1;
            if (b === current) return 1;
        }
        return weight(a) - weight(b) || a.localeCompare(b);
    });
}

/** The repository's `owner/name` on GitHub, from SillyTavern's remote address or the manifest's home page. */
export function githubSlug(url) {
    const found = /github\.com[/:]([^/]+\/[^/]+?)(?:\.git)?\/?$/.exec(String(url || '').trim());
    return found ? found[1] : '';
}

/**
 * Why SillyTavern refused, in words. It answers a refused checkout or pull with a bare 500 and keeps the reason
 * in its console; almost always a file changed inside the extension's folder that git would write over.
 */
export function refusalWords(raw, doing = 'switch') {
    const text = String(raw || '').trim();
    if (!text || /internal server error|^HTTP 5\d\d$/i.test(text)) {
        return doing === 'update'
            ? 'SillyTavern refused the update. The usual cause is a file changed inside Dooms World Engine\'s folder that the update would write over; SillyTavern\'s console names it. Undo or put aside that change there, then update again.'
            : 'SillyTavern refused the switch. The usual cause is a file changed inside Dooms World Engine\'s folder that the switch would write over; SillyTavern\'s console names it. Undo or put aside that change there, then switch again.';
    }
    if (/^forbidden/i.test(text)) return 'Dooms World Engine is installed for everyone on this SillyTavern, and only an admin account can update it. Sign in as an admin and try again.';
    return text;
}

/** What the branch the list should pick is, after the list has changed. */
function pickAfter(names, picked, current) {
    if (picked && names.includes(picked)) return picked;
    if (current && names.includes(current)) return current;
    return names[0] || '';
}

/**
 * @param {object} deps
 * @param {typeof fetch} deps.fetchFn
 * @param {() => object} [deps.headers]  SillyTavern's request headers
 * @param {string} [deps.moduleUrl]  the address the extension's own files are served at (its folder's name is in it)
 * @param {() => void} [deps.reload]  loads the page again
 * @param {(fn: () => void, ms: number) => any} [deps.later]
 */
export function makeExtensionUpdate({ fetchFn, headers = () => ({}), moduleUrl = '', reload = () => {}, later = (fn, ms) => setTimeout(fn, ms) }) {
    const folder = folderOf(moduleUrl);
    let global = null;          // installed for everyone; null until SillyTavern has said
    let current = '';           // the branch checked out now
    let branches = [];          // [{ name, local, remote }]
    let names = [];             // the list's order
    let picked = '';
    let looking = null;
    let looked = false;
    let busy = '';              // 'update' or 'switch' while one runs
    let asking = false;         // "Switch to …?" is up
    let status = null;          // { kind: 'good' | 'bad' | 'note', text }
    let updated = false;        // a newer version is on disk, and the page is still running the old one

    const post = (path, body) => fetchFn(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers() },
        body: JSON.stringify(body),
    });
    const said = async (res) => { try { return await res.text(); } catch { return ''; } };
    const who = () => ({ extensionName: folder, global: global === true });

    async function findGlobal() {
        if (global !== null) return;
        try {
            const res = await fetchFn('/api/extensions/discover', { headers: headers(), cache: 'no-store' });
            const all = res.ok ? await res.json() : null;
            const mine = (Array.isArray(all) ? all : []).find(x => x && x.name === `third-party/${folder}`);
            if (mine) global = mine.type === 'global';
        } catch { /* asked again next time */ }
    }

    async function look() {
        await findGlobal();
        let remoteUrl = '';
        try {
            const res = await post('/api/extensions/version', who());
            if (res.ok) {
                const data = await res.json().catch(() => ({}));
                current = String((data && (data.currentBranchName || data.currentBranch)) || '').trim();
                remoteUrl = String((data && data.remoteUrl) || '').trim();
            }
        } catch { /* the list may still be had */ }
        let found = [];
        try {
            const res = await post('/api/extensions/branches', who());
            if (res.ok) found = branchesFrom(await res.json().catch(() => []));
        } catch { /* GitHub next */ }
        if (!found.length) {
            const slug = githubSlug(remoteUrl) || 'DangerDaza/Dooms-World-Engine';
            try {
                const res = await fetchFn(`https://api.github.com/repos/${slug}/branches?per_page=100`, { headers: { Accept: 'application/vnd.github+json' } });
                if (res.ok) {
                    const data = await res.json();
                    found = (Array.isArray(data) ? data : []).map(b => ({ name: String((b && b.name) || ''), local: false, remote: true })).filter(b => b.name);
                }
            } catch { /* nothing more to ask */ }
        }
        if (current && !found.some(b => b.name === current)) found.unshift({ name: current, local: true, remote: false });
        branches = found;
        names = orderBranches(found.map(b => b.name), current);
        picked = pickAfter(names, picked, current);
        looked = true;
    }

    /** Pulls the branch it is on. Answers SillyTavern's answer, or throws with its words. */
    async function pull() {
        const res = await post('/api/extensions/update', who());
        if (!res.ok) throw new Error((await said(res)) || `HTTP ${res.status}`);
        return res.json().catch(() => ({}));
    }

    return {
        view: () => ({ folder, current, names, picked, looked, busy, asking, status, updated }),

        /** Asks SillyTavern where things stand, once per visit to the section. Resolves when it has answered. */
        look() {
            if (!folder) { looked = true; return Promise.resolve(); }
            if (!looking) looking = look().finally(() => { looking = null; });
            return looking;
        },

        pick(name) {
            if (names.includes(name)) picked = name;
            asking = false;
        },

        /** Update: pulls the latest of the branch in use. `draw` is called as it goes. */
        async update(draw) {
            if (busy || !folder) return;
            busy = 'update';
            asking = false;
            status = { kind: 'note', text: 'Asking SillyTavern…' };
            draw();
            try {
                await findGlobal();
                const result = await pull();
                if (result.isUpToDate) {
                    status = { kind: 'good', text: updated ? 'Already up to date. Reload the page to use the version that was brought.' : 'Already up to date.' };
                } else {
                    updated = true;
                    status = { kind: 'good', text: `Updated${result.shortCommitHash ? ` (${result.shortCommitHash})` : ''}. Reload the page to use the new version.` };
                }
            } catch (err) {
                console.error('[Dooms World Engine] the update failed', err);
                status = { kind: 'bad', text: `The update failed. ${refusalWords(err && err.message, 'update')}` };
            } finally {
                busy = '';
                draw();
            }
        },

        /** Switch & Reload, first press: asks before anything is done. */
        ask(draw) {
            if (busy) return;
            status = null;
            if (!picked) { status = { kind: 'note', text: 'Pick a branch first.' }; draw(); return; }
            if (current && picked === current) { status = { kind: 'note', text: `Already on ${current}. Use Update to get its latest.` }; draw(); return; }
            asking = true;
            draw();
        },

        keep(draw) { asking = false; status = { kind: 'note', text: 'Not switched.' }; draw(); },

        /** Switch & Reload, once the person said yes: fetch, check the branch out, pull it, reload the page. */
        async switchTo(draw) {
            if (busy || !folder || !picked) return;
            const target = picked;
            const branch = branches.find(b => b.name === target) || { name: target, local: false, remote: true };
            busy = 'switch';
            asking = false;
            try {
                await findGlobal();
                status = { kind: 'note', text: 'Fetching the latest…' };
                draw();
                try { await pull(); } catch { /* a stale branch in use must not stop a switch */ }
                status = { kind: 'note', text: `Switching to ${target}…` };
                draw();
                const trySwitch = (name) => post('/api/extensions/switch', { ...who(), branch: name });
                // SillyTavern makes a local branch from `origin/<name>` when there is none yet, and checks out the one there is when there is.
                let res = await trySwitch(branch.remote ? `origin/${target}` : target);
                if (!res.ok) {
                    const first = await said(res);
                    if (!branch.remote && /does not exist|not found|unknown branch/i.test(first)) res = await trySwitch(`origin/${target}`);
                    if (!res.ok) throw new Error((res.bodyUsed ? first : await said(res)) || first || `HTTP ${res.status}`);
                }
                try { await pull(); } catch { /* it is switched; the pull is a nicety */ }
                current = target;
                names = orderBranches(names, current);
                status = { kind: 'good', text: `Switched to ${target}. Reloading…` };
                busy = 'reload';
                draw();
                later(() => { try { reload(); } catch { /* the line says to reload */ } }, RELOAD_AFTER);
            } catch (err) {
                console.error('[Dooms World Engine] the branch switch failed', err);
                status = { kind: 'bad', text: `The switch failed. ${refusalWords(err && err.message, 'switch')}` };
                busy = '';
                draw();
            }
        },

        reload() { reload(); },
    };
}
