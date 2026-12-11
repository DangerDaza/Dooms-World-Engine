/**
 * Dooms World Engine: entry point.
 * Adds "Dooms World Engine" to SillyTavern's Extensions menu and opens the
 * full-screen app from it.
 */

import { makeStore, makeLibraryStore, makeSillyTavernDisk, SETTINGS_KEY } from './src/store.js';
import { fileToPortrait } from './src/images.js';
import { makeShell } from './src/shell.js';
import { makeApp } from './src/app.js';
import { makeSillyTavern } from './src/sillytavern.js';
import { makePlay } from './src/play.js';

const ctx = () => SillyTavern.getContext();

function settingsHome() {
    return {
        get() { return ctx().extensionSettings[SETTINGS_KEY] || {}; },
        set(index) {
            const c = ctx();
            c.extensionSettings[SETTINGS_KEY] = { ...(c.extensionSettings[SETTINGS_KEY] || {}), ...index };
            c.saveSettingsDebounced();
        },
    };
}

/** The user's own name, kept in the settings while a chapter has replaced it, so a reload can't lose it. */
function nameBeforeHome() {
    return {
        get() { return (ctx().extensionSettings[SETTINGS_KEY] || {}).nameBefore || ''; },
        set(name) {
            const c = ctx();
            c.extensionSettings[SETTINGS_KEY] = { ...(c.extensionSettings[SETTINGS_KEY] || {}), nameBefore: name };
            c.saveSettingsDebounced();
        },
    };
}

/** A small "Back to the story" button over SillyTavern's chat while a chapter is open. */
function makeBackButton(onClick) {
    let btn = null;
    let ref = null;
    return {
        show(next) {
            ref = next;
            if (!btn) {
                btn = document.createElement('button');
                btn.type = 'button';
                btn.id = 'dwe-back';
                btn.innerHTML = '<span class="fa-solid fa-earth-americas" aria-hidden="true"></span> Story';
                btn.title = 'Back to this chapter\'s story in Dooms World Engine';
                btn.addEventListener('click', () => onClick(ref));
                document.body.appendChild(btn);
            }
            btn.hidden = false;
        },
        hide() { ref = null; if (btn) btn.hidden = true; },
    };
}

function addMenuEntry(open) {
    const menu = document.getElementById('extensionsMenu');
    if (!menu || document.getElementById('dwe-menu-open')) return;
    const item = document.createElement('div');
    item.id = 'dwe-menu-open';
    item.className = 'list-group-item flex-container flexGap5 interactable';
    item.tabIndex = 0;
    item.innerHTML = '<div class="fa-solid fa-earth-americas extensionsMenuExtensionButton"></div><span>Dooms World Engine</span>';
    item.addEventListener('click', open);
    item.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
    menu.appendChild(item);
}

jQuery(() => {
    const disk = makeSillyTavernDisk(() => ctx().getRequestHeaders());
    const store = makeStore(disk, settingsHome());
    const characters = makeLibraryStore(disk);
    const shell = makeShell(document);
    const st = makeSillyTavern(ctx);
    let app = null;
    const backButton = makeBackButton((ref) => {
        app.open();
        if (ref) app.go({ level: 'story', worldId: ref.worldId, campaignId: ref.campaignId, storyId: ref.storyId });
    });
    const play = makePlay({ store, characters, st, nameBefore: nameBeforeHome(), backButton });
    app = makeApp({ store, characters, shell, readPortrait: fileToPortrait, play });
    addMenuEntry(() => app.open());
    st.onChatChanged(() => play.sync());
    st.onGenerationStarted(() => play.beforeGeneration());
    play.sync();
    console.log('[Dooms World Engine] ready');
});
