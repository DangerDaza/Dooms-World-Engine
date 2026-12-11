/**
 * Dooms World Engine: entry point.
 * Adds "Dooms World Engine" to SillyTavern's Extensions menu and opens the
 * full-screen app from it.
 */

import { makeStore, makeLibraryStore, makeSillyTavernDisk, SETTINGS_KEY } from './src/store.js';
import { fileToPortrait } from './src/images.js';
import { makeShell } from './src/shell.js';
import { makeApp } from './src/app.js';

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
    const app = makeApp({ store, characters, shell, readPortrait: fileToPortrait });
    addMenuEntry(() => app.open());
    console.log('[Dooms World Engine] ready');
});
