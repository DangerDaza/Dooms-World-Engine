/**
 * The Settings screen. Pure: data in, markup out.
 *
 * view: { replies: { keep: { on, state }, awake: { on, supported } } | null, checking,
 *         setup: { place, command, canCopy, copied } | null }
 * and view.accent: { chosen, choices: [{ id, name }] }, when there is an accent to choose
 * and view.dButton: { on, side }, when there is a D button
 * and view.marking: { chosen }, how the narrator marks who is speaking: 'names', 'colours' or 'both' (src/speech.js)
 * and view.ownScreen: true, when SillyTavern's own chat screen can be asked for (src/opensIn.js)
 * and view.personality: { on, quotes, least, most }, when personalities can be sent (src/personalityScreens.js draws it)
 * and view.tracker: { on, fields }, when the scene tracker can be kept (src/castViewScreens.js draws it)
 * and view.items: { on, narrator, notices, packSlots, stashSlots, … }, when items can be tracked (src/itemScreens.js draws it)
 * and view.dice: { rules, stats }, when there are dice (its section is drawn by src/diceScreens.js)
 * and view.limits, when there are space limits to set (src/promptLimitScreens.js)
 * and view.voice, when things can be read aloud (src/voiceScreens.js draws it)
 * and view.gestures: { knock, swipes }, when there are touch gestures to switch (src/gestureScreens.js draws them)
 * and view.images, when pictures can be made (src/imageScreens.js draws its block here, and its own page)
 * and view.oldBooks: { done, backup, books, at, asking, busy, removed, failed }, the lorebooks kept here before they were SillyTavern's (src/lorebookMove.js)
 */

import { esc } from './html.js';
import { plural, when } from './words.js';
import { personalitySetting } from './personalityScreens.js';
import { trackerSetting } from './castViewScreens.js';
import { memoryBlock } from './memoryScreens.js';
import { itemsSetting } from './itemScreens.js';
import { diceBlock } from './diceScreens.js';
import { limitsBlock } from './promptLimitScreens.js';
import { voicesSetting } from './voiceScreens.js';
import { gesturesSetting } from './gestureScreens.js';
import { imagesSetting } from './imageScreens.js';
import { markingChoicesHtml } from './chapterScreens.js';

const toggle = (action, on) => `<button type="button" class="dwe-btn" data-action="${action}">${on ? 'Switch off' : 'Switch on'}</button>`;

const FOLDER = 'Dooms-World-Engine';

/**
 * The one-time setup on the SillyTavern computer. Also in README.md.
 * `setup` names the folder and the command exactly, once SillyTavern has
 * been asked where the extension is; until then both places it can be are named.
 */
function steps(setup) {
    const place = setup && setup.place;
    const where = place
        ? `<code>${esc(place)}/server-plugin</code>`
        : `<code>data/default-user/extensions/${FOLDER}/server-plugin</code> (or <code>public/scripts/extensions/third-party/${FOLDER}/server-plugin</code> if it was installed for everyone)`;
    const command = (setup && setup.command) || `node data/default-user/extensions/${FOLDER}/server-plugin/setup.mjs`;
    const copy = setup && setup.command && setup.canCopy
        ? ` <button type="button" class="dwe-btn" data-action="setup-copy">${setup.copied ? 'Copied' : 'Copy'}</button>`
        : '';
    return `<p class="dwe-item-meta">This page can't do it for you: SillyTavern only lets a server part be added from the computer it runs on. One file there does it.</p>
<ol class="dwe-steps">
    <li>On the computer SillyTavern runs on, open SillyTavern's folder and go to ${where}.</li>
    <li>On Windows, double-click <code>setup-windows.bat</code>. On a Mac or Linux, open a terminal in SillyTavern's folder and run:<br><code class="dwe-command">${esc(command)}</code>${copy}<br>It switches server plugins on in <code>config.yaml</code>, keeping a copy of the file as it was, and puts the server part in SillyTavern's <code>plugins</code> folder.</li>
    <li>Close SillyTavern and start it again, then reload this page.</li>
</ol>
<details class="dwe-more"><summary>Do it by hand instead</summary>
<ol class="dwe-steps">
    <li>Open <code>config.yaml</code> in SillyTavern's folder and change <code>enableServerPlugins: false</code> to <code>enableServerPlugins: true</code>.</li>
    <li>Copy the file <code>server-plugin/dooms-world-engine.mjs</code> from Dooms World Engine's folder into SillyTavern's <code>plugins</code> folder.</li>
    <li>Close SillyTavern and start it again, then reload this page.</li>
</ol>
</details>`;
}

function keepBlock({ on, state }, checking, setup) {
    const again = `<button type="button" class="dwe-btn" data-action="keep-check"${checking ? ' disabled' : ''}>${checking ? 'Checking…' : 'Check again'}</button>`;
    let status = '';
    let more = '';
    let tools = toggle('keep-toggle', on);
    if (!on) {
        status = 'Switched off. Replies are sent the way SillyTavern always sends them, and stop if the phone locks.';
    } else if (state === 'ready') {
        status = 'Working. A reply now carries on being written on the SillyTavern computer when this page goes away, such as when the phone locks, and is waiting when you come back.';
    } else if (state === 'missing') {
        status = 'Not set up yet. Until it is, SillyTavern drops a reply when the phone locks. It needs a small server part added to SillyTavern, once.';
        more = steps(setup);
        tools = again + tools;
    } else if (state === 'old') {
        status = 'The server part and this version of Dooms World Engine don\'t match, so replies are being sent the usual way. Run the setup again (step 2), then close SillyTavern, start it again and reload this page.';
        more = steps(setup);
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

/** The D button (src/dButton.js): on or off, and which edge it is on. How far down it sits is set by dragging it. */
function dButtonBlock({ on, side }) {
    const status = on
        ? 'On. A small D floats at the edge of the screen, here and over SillyTavern. Tap it to open Dooms World Engine, the Workshop or these settings. Drag it up or down to move it. It stays where you leave it on this device.'
        : 'Switched off. From Cast Chat, the ‹ at the top left leads to the story or to Worlds, and Settings is the last tab on the top screens. On SillyTavern\'s own screen, Dooms World Engine opens from the wand menu beside the message box.';
    const across = on ? `<button type="button" class="dwe-btn" data-action="d-side">Move it to the ${side === 'left' ? 'right' : 'left'} edge</button>` : '';
    return `<section class="dwe-setting">
        <h2 class="dwe-h2">The D button</h2>
        <p class="dwe-setting-status${on ? ' dwe-setting-good' : ''}" role="status">${esc(status)}</p>
        <div class="dwe-actions">${toggle('d-toggle', on)}${across}</div>
    </section>`;
}

/**
 * How the narrator marks who is speaking (src/speech.js): by name, by colour, or both. One choice for the whole
 * app, and the same one a chapter's options offer. Picking one is a change in a box, not a button (settings.js `change`).
 */
function markingBlock({ chosen }) {
    return `<section class="dwe-setting">
        <h2 class="dwe-h2">Who is speaking</h2>
        <p class="dwe-setting-about">How the narrator is asked to mark each line a character says, so Cast Chat can give the line to its speaker and colour it. Used from the next reply on. Messages already written keep their marks and still show, whichever is picked. A chapter's options have the same choice.</p>
        <div class="dwe-checks dwe-openings" role="radiogroup" aria-label="How replies mark who is speaking">${markingChoicesHtml('setting-marking', chosen)}</div>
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
        <p class="dwe-setting-about">The colour of the main buttons and highlights. It changes as soon as you pick one, and is remembered.</p>
        <div class="dwe-accent-choices" role="group" aria-label="Accent colour">${buttons}</div>
    </section>`;
}

/**
 * SillyTavern's own chat screen (src/opensIn.js): chats open in Cast Chat and that screen stays hidden behind it,
 * so this is the way to it when something looks wrong. The D button's menu has the same line; this one is here
 * for when the D button is switched off.
 */
function ownScreenBlock() {
    return `<section class="dwe-setting">
        <h2 class="dwe-h2">SillyTavern's own chat screen</h2>
        <p class="dwe-setting-about">Every chat opens in Cast Chat, under SillyTavern's top bar, and SillyTavern's own chat screen stays hidden behind it. When this page loads, the last chat you used opens by itself.</p>
        <p class="dwe-setting-about">If something looks wrong in Cast Chat, you can still have SillyTavern's own screen. It stays up, whatever chat you open, until you open Dooms World Engine again or load the page again. The D button's menu has the same line.</p>
        <div class="dwe-actions"><button type="button" class="dwe-btn" data-action="own-screen">Show SillyTavern's own screen</button></div>
    </section>`;
}

/**
 * The lorebooks Dooms World Engine kept for itself before it linked to SillyTavern's (src/lorebookMove.js).
 * Once they are moved the old files stay as a backup, and this is where they are removed. Shown only while
 * there are any, or just after they went.
 */
export function oldBooksBlock(old, now = Date.now()) {
    if (!old) return '';
    if (old.removed !== null && old.removed !== undefined) {
        return `<section class="dwe-setting">
        <h2 class="dwe-h2">Old lorebook copies</h2>
        <p class="dwe-setting-status dwe-setting-good" role="status">Removed. The old copies are gone. Your lorebooks are SillyTavern's own, and none of them was touched.</p>
    </section>`;
    }
    if (!old.backup) return '';
    const about = `Dooms World Engine used to keep its own copies of lorebooks. ${old.done
        ? `They were moved to SillyTavern${old.at ? ` ${when(old.at, now)}` : ''}, and every link now names SillyTavern's own book. The old copies${old.books ? ` (${plural(old.books, 'book')})` : ''} are still kept as a backup. Nothing reads them any more.`
        : 'They have not all been moved to SillyTavern yet, so the old copies stay. The Lorebooks tab says what is left and can try again.'}`;
    const actions = !old.done ? ''
        : old.busy ? '<div class="dwe-actions"><button type="button" class="dwe-btn" disabled>Removing…</button></div>'
        : old.asking ? `<div class="dwe-actions"><span class="dwe-confirm">Remove the old copies for good? SillyTavern's lorebooks are not touched. This can't be undone.</span>
            <button type="button" class="dwe-btn dwe-btn-danger" data-action="lore-old-remove-yes">Remove them</button>
            <button type="button" class="dwe-btn" data-action="lore-old-keep">Keep them</button></div>`
        : '<div class="dwe-actions"><button type="button" class="dwe-btn" data-action="lore-old-remove">Remove the old copies</button></div>';
    return `<section class="dwe-setting">
        <h2 class="dwe-h2">Old lorebook copies</h2>
        <p class="dwe-setting-about">${esc(about)}</p>
        ${old.failed ? '<p class="dwe-error" role="alert">The old copies could not all be removed. Nothing else was changed; try again.</p>' : ''}
        ${actions}
    </section>`;
}

export function renderSettings(view, { tabs, header }, { memory = null, now = Date.now() } = {}) {
    const replies = view && view.replies;
    const dButton = view && view.dButton;
    const body = (replies
        ? keepBlock(replies.keep, Boolean(view.checking), view.setup || null) + awakeBlock(replies.awake)
        : '<p class="dwe-empty">These settings are only there inside SillyTavern.</p>')
        + (view && view.marking ? markingBlock(view.marking) : '')    // first of what plays inside a chapter: every reply depends on it
        + (view && view.personality ? personalitySetting(view.personality) : '')
        + (view && view.tracker ? trackerSetting(view.tracker) : '')
        + (view && view.items ? itemsSetting(view.items) : '')
        + (view && view.dice ? diceBlock(view.dice) : '')    // with the other things that play inside a chapter
        + (view && view.images ? imagesSetting(view.images) : '')    // its page is its own (route `settings`, section `images`); this says how it stands and leads there
        + (view && view.voice ? voicesSetting(view.voice) : '')
        + (dButton ? dButtonBlock(dButton) : '')
        + (view && view.gestures ? gesturesSetting(view.gestures) : '');    // beside the D button: the triple tap opens its menu
    const look = view && view.accent ? accentBlock(view.accent) : '';
    const own = view && view.ownScreen ? ownScreenBlock() : '';
    const limits = view && view.limits ? limitsBlock(view.limits) : '';
    const oldBooks = view && view.oldBooks ? oldBooksBlock(view.oldBooks, now) : '';
    return `${header('Settings', '', tabs('settings'))}<main class="dwe-body">${look}${own}${body}${limits}${memoryBlock(memory, now)}${oldBooks}</main>`;
}
