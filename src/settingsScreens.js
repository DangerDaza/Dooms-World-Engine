/**
 * The Settings screen. Pure: data in, markup out.
 *
 * view: { replies: { keep: { on, state }, awake: { on, supported } } | null, checking }
 * and view.accent: { chosen, choices: [{ id, name }] } | null
 */

import { esc } from './html.js';

const toggle = (action, on) => `<button type="button" class="dwe-btn" data-action="${action}">${on ? 'Switch off' : 'Switch on'}</button>`;

/** The one-time setup on the SillyTavern computer. Also in README.md. */
const STEPS = `<ol class="dwe-steps">
    <li>On the computer SillyTavern runs on, open <code>config.yaml</code> in the SillyTavern folder and change <code>enableServerPlugins: false</code> to <code>enableServerPlugins: true</code>.</li>
    <li>Copy the file <code>server-plugin/dooms-world-engine.mjs</code> from Dooms World Engine's folder into SillyTavern's <code>plugins</code> folder.</li>
    <li>Restart SillyTavern, then reload this page.</li>
</ol>
<p class="dwe-item-meta">Dooms World Engine's folder is inside SillyTavern, under <code>data/default-user/extensions</code> (or <code>public/scripts/extensions/third-party</code> if it was installed for everyone). The README has the steps in full.</p>`;

function keepBlock({ on, state }, checking) {
    const again = `<button type="button" class="dwe-btn" data-action="keep-check"${checking ? ' disabled' : ''}>${checking ? 'Checking…' : 'Check again'}</button>`;
    let status = '';
    let more = '';
    let tools = toggle('keep-toggle', on);
    if (!on) {
        status = 'Switched off. Replies are sent the way SillyTavern always sends them, and stop if the phone locks.';
    } else if (state === 'ready') {
        status = 'Working. A reply now carries on being written on the SillyTavern computer when this page goes away, such as when the phone locks, and is waiting when you come back.';
    } else if (state === 'missing') {
        status = 'Not set up yet. Until it is, SillyTavern drops a reply when the phone locks. It needs a small server part added to SillyTavern, once:';
        more = STEPS;
        tools = again + tools;
    } else if (state === 'old') {
        status = 'The server part and this version of Dooms World Engine don\'t match, so replies are being sent the usual way. Copy the file again (step 2), restart SillyTavern and reload this page.';
        more = STEPS;
        tools = again + tools;
    } else if (state === 'broken') {
        status = 'The server part is installed, but it could not reach SillyTavern from the inside, so replies are being sent the usual way and stop if the phone locks. It is tried again with every reply. If it keeps happening, SillyTavern\'s console says why.';
        tools = again + tools;
    } else {
        status = 'SillyTavern could not be asked whether the server part is installed. Check the connection, then check again.';
        tools = again + tools;
    }
    const good = on && state === 'ready';
    return `<section class="dwe-setting">
        <h2 class="dwe-h2">Replies when the phone locks</h2>
        <p class="dwe-setting-status${good ? ' dwe-setting-good' : ''}" role="status">${esc(status)}</p>${more}
        <div class="dwe-actions">${tools}</div>
    </section>`;
}

function awakeBlock({ on, supported }) {
    if (!supported) {
        return `<section class="dwe-setting">
            <h2 class="dwe-h2">Screen awake</h2>
            <p class="dwe-setting-status">This browser doesn't let a page keep the screen awake here. It needs an https address (or SillyTavern on this same device) and a current browser.</p>
        </section>`;
    }
    const status = on
        ? 'On. The screen stays awake while a reply is being written, so the phone doesn\'t lock itself halfway. Locking it by hand still works.'
        : 'Switched off. The phone may lock itself while a reply is being written.';
    return `<section class="dwe-setting">
        <h2 class="dwe-h2">Screen awake</h2>
        <p class="dwe-setting-status${on ? ' dwe-setting-good' : ''}" role="status">${esc(status)}</p>
        <div class="dwe-actions">${toggle('awake-toggle', on)}</div>
    </section>`;
}

/** The accent colour. Each choice wears its own accent (data-dwe-accent; theme.css), so it shows the colour it would give. */
function accentBlock({ chosen, choices }) {
    const buttons = choices.map((c) => {
        const here = c.id === chosen;
        return `<button type="button" class="dwe-accent-choice${here ? ' dwe-accent-here' : ''}" data-action="accent-${esc(c.id)}" data-dwe-accent="${esc(c.id)}" aria-pressed="${here}"><span class="dwe-accent-sample" aria-hidden="true">Aa</span><span class="dwe-accent-name">${esc(c.name)}</span></button>`;
    }).join('');
    return `<section class="dwe-setting">
        <h2 class="dwe-h2">Accent colour</h2>
        <p class="dwe-setting-status">The colour of the main buttons and highlights. It changes as soon as you pick one, and is remembered.</p>
        <div class="dwe-accent-choices" role="group" aria-label="Accent colour">${buttons}</div>
    </section>`;
}

export function renderSettings(view, { tabs, header }) {
    const replies = view && view.replies;
    const body = replies
        ? keepBlock(replies.keep, Boolean(view.checking)) + awakeBlock(replies.awake)
        : '<p class="dwe-empty">These settings are only there inside SillyTavern.</p>';
    const look = view && view.accent ? accentBlock(view.accent) : '';
    return `${header('Settings', '', tabs('settings'))}<main class="dwe-body">${look}${body}</main>`;
}
