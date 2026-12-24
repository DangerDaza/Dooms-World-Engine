/**
 * The Settings screen. Pure: data in, markup out.
 *
 * Settings is a list of sections, each with a page of its own
 * (src/settingsSections.js keeps the list and what each row says). One
 * piece of markup serves both: `<main class="dwe-settings">` holds the list
 * (`dwe-set-rail`) and one section's page (`dwe-set-pane`), and settings.css
 * shows what fits. On a wide screen both stand side by side, so the list is
 * the way between sections. On a narrow one the route decides: the list
 * alone for `{ level: 'settings' }`, the section alone for
 * `{ level: 'settings', section }` (`data-chosen` on the main), with a
 * breadcrumb in the top bar as the way back to the list.
 *
 * A setting is a block here (or in its own part's screens file), drawn
 * only when Settings was handed that part, and `paneOf` says which section
 * it sits in. A block's first `dwe-setting-status` line says how it stands.
 *
 * view: { replies: { keep: { on, state }, awake: { on, supported } } | null, checking,
 *         setup: { place, command, canCopy, copied } | null }
 * and view.accent: { chosen, choices: [{ id, name }] }, when there is an accent to choose
 * and view.dButton: { on, side }, when there is a D button
 * and view.marking: { chosen }, how the narrator marks who is speaking: 'names', 'colours' or 'both' (src/speech.js)
 * and view.look: { chosen }, how Doom Scroll sets a line out: 'rows' or 'cards' (src/chapterScreens.js)
 * and view.ownScreen: true, when SillyTavern's own chat screen can be asked for (src/opensIn.js)
 * and view.personality: { on, quotes, least, most }, when personalities can be sent (src/personalityScreens.js draws it)
 * and view.tracker: { on, fields }, when the scene tracker can be kept (src/castViewScreens.js draws it)
 * and view.items: { on, narrator, notices, packSlots, stashSlots, … }, when items can be tracked (src/itemScreens.js draws it)
 * and view.dice: { rules, stats }, when there are dice (its section is drawn by src/diceScreens.js)
 * and view.limits, when there are space limits to set (src/promptLimitScreens.js)
 * and view.voice, when things can be read aloud (src/voiceScreens.js draws it)
 * and view.gestures: { knock, swipes }, when there are touch gestures to switch (src/gestureScreens.js draws them)
 * and view.images, when pictures can be made (src/imageScreens.js draws the whole of that section)
 * and view.update, Update and the branch list (src/extensionUpdateScreens.js draws it)
 * and view.oldBooks: { done, backup, books, at, asking, busy, removed, failed }, the lorebooks kept here before they were SillyTavern's (src/lorebookMove.js)
 */

import { esc } from './html.js';
import { plural, when } from './words.js';
import { personalitySetting } from './personalityScreens.js';
import { authorNotesSetting } from './authorNoteScreens.js';
import { trackerSetting } from './castViewScreens.js';
import { memoryBlock } from './memoryScreens.js';
import { itemsSetting } from './itemScreens.js';
import { diceBlock } from './diceScreens.js';
import { limitsBlock } from './promptLimitScreens.js';
import { voicesSetting } from './voiceScreens.js';
import { gesturesSetting } from './gestureScreens.js';
import { imagesPane } from './imageScreens.js';
import { updateBlock } from './extensionUpdateScreens.js';
import { keptBlock } from './keptScreens.js';
import { markingChoicesHtml, lookChoicesHtml } from './chapterScreens.js';
import { DES_COPY_LEVEL } from './desCopyScreens.js';
import { IMPORT_LEVEL } from './worldFileScreens.js';
import { FIRST_SECTION, sectionById, sectionOf, sectionList, sectionRoute } from './settingsSections.js';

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

function keepBlock({ on, state, pictures = true }, checking, setup) {
    const again = `<button type="button" class="dwe-btn" data-action="keep-check"${checking ? ' disabled' : ''}>${checking ? 'Checking…' : 'Check again'}</button>`;
    let status = '';
    let more = '';
    let tools = toggle('keep-toggle', on);
    if (!on) {
        status = 'Switched off. Replies are sent the way SillyTavern always sends them, and stop if the phone locks.';
    } else if (state === 'ready') {
        status = pictures
            ? 'Working. A reply, and a picture from ComfyUI, now carries on being made on the SillyTavern computer when this page goes away, such as when the phone locks or a tunnel gives up waiting, and is waiting when you come back.'
            : 'Working for replies. Pictures from ComfyUI are not kept going yet, so a tunnel still gives up on one after 100 seconds: run the setup again (step 2), then close SillyTavern, start it again and reload this page.';
        if (!pictures) more = steps(setup);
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
        : 'Switched off. From Doom Scroll, the ‹ at the top left leads to the story or to Worlds, and Settings is the last tab on the top screens. On SillyTavern\'s own screen, Dooms World Engine opens from the wand menu beside the message box.';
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
        <p class="dwe-setting-about">How the narrator is asked to mark each line a character says, so Doom Scroll can give the line to its speaker and colour it. Used from the next reply on. Messages already written keep their marks and still show, whichever is picked. A chapter's options have the same choice.</p>
        <div class="dwe-checks dwe-openings" role="radiogroup" aria-label="How replies mark who is speaking">${markingChoicesHtml('setting-marking', chosen)}</div>
    </section>`;
}

/**
 * How Doom Scroll sets each line out: rows or cards (src/chapterScreens.js). One choice for every chat, and the same
 * one a chapter's options offer; there it changes the chat on the spot, here it is what the next chat opened wears.
 */
function lookBlock({ chosen }) {
    return `<section class="dwe-setting">
        <h2 class="dwe-h2">Rows or cards</h2>
        <p class="dwe-setting-about">How Doom Scroll sets out each line, in every chat. Only the look differs: nothing about the story or what the narrator is told changes. A chapter's options have the same choice.</p>
        <div class="dwe-checks dwe-openings" role="radiogroup" aria-label="How Doom Scroll looks">${lookChoicesHtml('setting-look', chosen)}</div>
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
 * SillyTavern's own chat screen (src/opensIn.js): chats open in Doom Scroll and that screen stays hidden behind it,
 * so this is the way to it when something looks wrong. The D button's menu has the same line; this one is here
 * for when the D button is switched off.
 */
function ownScreenBlock() {
    return `<section class="dwe-setting">
        <h2 class="dwe-h2">SillyTavern's own chat screen</h2>
        <p class="dwe-setting-about">Every chat opens in Doom Scroll, under SillyTavern's top bar, and SillyTavern's own chat screen stays hidden behind it. When this page loads, the last chat you used opens by itself.</p>
        <p class="dwe-setting-about">If something looks wrong in Doom Scroll, you can still have SillyTavern's own screen. It stays up, whatever chat you open, until you open Dooms World Engine again or load the page again. The D button's menu has the same line.</p>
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

const to = (route) => esc(JSON.stringify(route));

/** Copy from DES (src/desCopyScreens.js) has a screen of its own; this says what it is and leads there. */
/** The notification log (src/noticeLogScreens.js): SillyTavern's pop-ups, kept. The D button's menu has a line for it too. */
function noticesBlock() {
    return `<section class="dwe-setting">
        <h2 class="dwe-h2">Notifications</h2>
        <p class="dwe-setting-about">Every pop-up SillyTavern shows (errors, warnings and the rest) is kept here after it is gone, newest at the top, so an error can be read again or copied.</p>
        <div class="dwe-actions"><button type="button" class="dwe-btn" data-action="notices-open">Open notifications</button></div>
    </section>`;
}

function desCopyBlock() {
    return `<section class="dwe-setting">
        <h2 class="dwe-h2">Copy from DES</h2>
        <p class="dwe-setting-about">Brings what you made in Doom's Enhancement Suite over: characters, campaigns, stories with their chats, items, quests, canon and the settings that have a match here. It shows what it would bring before it brings anything. DES is only read, nothing here is written over, and nothing is brought twice, so it can be run again whenever DES has something new.</p>
        <div class="dwe-actions"><button type="button" class="dwe-btn" data-action="go" data-route="${to({ level: DES_COPY_LEVEL })}">Open Copy from DES</button></div>
    </section>`;
}

/** A world as one file (src/worldFileScreens.js): bringing one in starts here; saving one starts at the world itself. */
function worldFileBlock() {
    return `<section class="dwe-setting">
        <h2 class="dwe-h2">A world as one file</h2>
        <p class="dwe-setting-about">A world can be saved as one file, with its characters, pictures, lorebooks and chapter chats, to keep as a backup or to bring into another SillyTavern. Bringing a file in shows what it would do first, and writes over nothing unless you choose so.</p>
        <p class="dwe-setting-about">To save a world, press Export under its sphere on the Worlds screen.</p>
        <div class="dwe-actions"><button type="button" class="dwe-btn" data-action="go" data-route="${to({ level: IMPORT_LEVEL })}">Import a world</button><button type="button" class="dwe-btn" data-action="go" data-route="${to({ level: 'worlds' })}">Go to Worlds</button></div>
    </section>`;
}

const ONLY_INSIDE = '<p class="dwe-empty">These settings are only there inside SillyTavern.</p>';

/**
 * What one section holds: its blocks, top to bottom. A block is there only when Settings was handed its part, so
 * a section with none says so in a line. This is the one place that says which section a setting is in.
 */
function paneOf(id, view, { memory, now }) {
    const v = view || {};
    const blocks = (...list) => list.join('') || ONLY_INSIDE;
    switch (id) {
        case 'look': return blocks(v.accent ? accentBlock(v.accent) : '');
        case 'cast-chat': return blocks(
            v.marking ? markingBlock(v.marking) : '',    // first: every reply depends on it
            v.look ? lookBlock(v.look) : '',
            v.ownScreen ? ownScreenBlock() : '',
        );
        case 'play': return blocks(
            v.tracker ? trackerSetting(v.tracker) : '',
            v.items ? itemsSetting(v.items) : '',
            v.dice ? diceBlock(v.dice) : '',
        );
        case 'narrator': return blocks(
            v.personality ? personalitySetting(v.personality) : '',
            v.notes ? authorNotesSetting(v.notes) : '',
            memoryBlock(memory, now),
            v.limits ? limitsBlock(v.limits) : '',    // its last button leads to the prompt viewer
        );
        case 'images': return imagesPane(v.images || null);
        case 'voice': return blocks(v.voice ? voicesSetting(v.voice) : '');
        case 'phone': return (v.replies ? keepBlock(v.replies.keep, Boolean(v.checking), v.setup || null) + awakeBlock(v.replies.awake) : ONLY_INSIDE)
            + (v.dButton ? dButtonBlock(v.dButton) : '')
            + (v.gestures ? gesturesSetting(v.gestures) : '');    // beside the D button: the triple tap opens its menu
        case 'data': return (v.update ? updateBlock(v.update) : '') + (v.kept ? keptBlock(v.kept, now) : '') + noticesBlock() + desCopyBlock() + worldFileBlock() + (v.oldBooks ? oldBooksBlock(v.oldBooks, now) : '');    // Update first: it is what is looked for here most
        default: return '';
    }
}

/** A section's row in the list: its name, and how it stands in a few words. Pressing it opens the section's page. */
function row(s, here, chosen) {
    return `<button type="button" class="dwe-set-row${here ? ' dwe-set-here' : ''}" data-action="go" data-route="${to(s.route)}" data-section="${s.id}"${here && chosen ? ' aria-current="page"' : ''}><span class="dwe-set-name">${esc(s.name)}</span>${s.status ? `<span class="dwe-set-status">${esc(s.status)}</span>` : ''}</button>`;
}

/**
 * The Settings screen for `route`: the list of sections and one section's page.
 * With no section in the route the first one's page is drawn too (a wide screen shows it beside the list; a narrow
 * one shows the list alone), and nothing is marked as chosen.
 * @param {object|null} view  src/settings.js `view()`
 * @param {{ tabs: Function, header: Function, crumbs?: Function }} parts  from src/screens.js
 * @param {{ route?: object|null, memory?: object|null, now?: number }} [more]
 */
export function renderSettings(view, { tabs, header, crumbs = null }, { route = null, memory = null, now = Date.now() } = {}) {
    const chosen = sectionOf(route);
    const id = chosen || FIRST_SECTION;
    const here = sectionById(id);
    // The tabs stay on a wide screen, where the list is beside the section. A narrow one shows the crumbs in their place (settings.css).
    const nav = tabs('settings') + (chosen && crumbs ? crumbs([{ label: 'Settings', to: sectionRoute('') }, { label: here.name }]) : '');
    const rail = `<nav class="dwe-set-rail" aria-label="The sections of Settings">${sectionList(view, memory).map(s => row(s, s.id === id, !!chosen)).join('')}</nav>`;
    const pane = `<div class="dwe-set-pane${id === 'images' ? ' dwe-images' : ''}" data-pane="${id}">
        <h2 class="dwe-set-title">${esc(here.name)}</h2>
        <p class="dwe-set-about">${esc(here.about)}</p>
        ${paneOf(id, view, { memory, now })}
    </div>`;
    return `${header('Settings', '', nav)}<main class="dwe-body dwe-settings" data-section="${id}"${chosen ? ' data-chosen' : ''}>${rail}${pane}</main>`;
}
