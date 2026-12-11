# Dooms World Engine

A SillyTavern extension, rebuilt from the ground up (successor to Doom's
Enhancement Suite, "DES"). Closed licence: see LICENSE.

- Structure: World > Campaign > Story > Chapter > Chat. Every record has its own id, never its name.
- Storage: one file per world in SillyTavern's user files (`dwe-world-<id>.json`); the settings (`extensionSettings.doomsWorldEngine`) keep only a short index. See src/store.js. Lorebooks are one file per book with a short list file beside them. See src/lorebookStore.js.
- Fresh code only. Never copy files or code from DES or RPG Companion (licence and sole-authorship reasons). DES may be read to learn what a feature should do, then the feature is written anew.
- Leave DES's known problems behind (see the design doc linked in README): no data keyed by names, no swapping global stores, no guessing who is played, no 5,000-line files, one prompt registry, one test command.
- Pure logic lives in plain modules with no SillyTavern imports, so it runs under Node. SillyTavern is reached through `SillyTavern.getContext()` in index.js only, or through small objects passed in.
- Tests: `npm test` (Node's test runner; the browser test uses Playwright and skips when it isn't installed). Run it before every push. `DWE_SILLYTAVERN=/path/to/SillyTavern npm test` also runs `test/sillytavern.test.mjs` in a real SillyTavern (own port, throwaway data, a stand-in model); use it for anything that touches how replies are sent.

## Where things live

Worlds, characters and lorebooks are three libraries side by side.
Characters and lorebooks are not owned by a world or a campaign; a world,
campaign, story or chapter points at the ones it uses by id.

| File | What it holds |
| --- | --- |
| `index.js` | The only place that touches SillyTavern directly: builds everything and wires it together. |
| `src/model.js` | Worlds: World > Campaign > Story > Chapter, saved openings. Pure. |
| `src/library.js` | The character library: sheet, aliases, colours, mood pictures, voice, stats sheet, `imported`. Pure. |
| `src/stats.js`, `src/voices.js` | The stat list and sheets; the voice list and a character's voice. Pure. |
| `src/store.js` | Files. `makeStore` (worlds + index), `makeLibraryStore` (characters), the disks. |
| `src/chapters.js`, `src/play.js` | A chapter as a SillyTavern chat; starting, entering, and keeping SillyTavern set up for it. |
| `src/prompts.js` | The one prompt registry. Every piece of prompt text is an entry here; nothing else calls `setExtensionPrompt`. |
| `src/sillytavern.js` | Everything asked of SillyTavern (stage card, chats, name, prompts, sprites), behind one object. |
| `src/screens.js`, `src/characterScreens.js` | Screens as HTML strings. Pure: route and data in, markup out. |
| `src/app.js` | Which screen is up and what the world screens' buttons do. |
| `src/workshop.js` | What the Characters screens' buttons do. Gets a small `host` from app.js. |
| `src/desImport.js`, `src/desImportRun.js` | The one-time import of DES Workshop characters (reads DES's data, never writes it). |
| `src/lorebooks.js` | The lorebook library: books, entries, keywords, the short list. Pure. |
| `src/lorebookStore.js` | Lorebook files: one per book, and the short list. |
| `src/lorebookLinks.js` | Which books a world, campaign, story or character links to, and which a chapter uses. Pure. |
| `src/lorebookSillyTavern.js` | Lorebooks to and from SillyTavern's shape: the import, and the entries handed to its lorebook engine. Pure. |
| `src/lorePlay.js` | Hands the open chapter's books to SillyTavern's lorebook engine before each reply. |
| `src/lorebookScreens.js`, `src/lorebookActions.js` | The Lorebooks screens and what their buttons do; the "Lorebooks" block on a world, campaign, story and character. |
| `server-plugin/dooms-world-engine.mjs` | The SillyTavern server plugin: runs a reply on the server so it survives the page going away. One file, Node only, no dependencies; also the package's `main`, so SillyTavern can load the whole repo from its `plugins` folder. |
| `src/keptReplies.js`, `src/pickup.js`, `src/awake.js` | The page's half: `fetch` for SillyTavern's four reply routes goes through the plugin and reconnects after a lost connection; a reply that outlived its page is picked up when its chat opens; the screen is kept awake meanwhile. Pure. |
| `src/replies.js` | Puts those three together and wires them to SillyTavern and the page (`window.fetch` is replaced here, once). |
| `src/settingsScreens.js`, `src/settings.js` | The Settings tab and what its buttons do. A new setting gets a section here. |

## Conventions

- Files in SillyTavern's user files, all flat, all starting `dwe-`: `dwe-world-<id>.json`, `dwe-characters.json`, `dwe-lorebooks.json` (the short list), `dwe-lorebook-<id>.json`, `dwe-portrait-<charId>-<n>.<ext>`, `dwe-expr-<charId>-<label>-<n>.<ext>`. Names may only use letters, digits, `_`, `-` and `.` (SillyTavern refuses anything else). A new picture gets a new name and the old file is removed, so caches never show a stale one.
- Ids: `w_`, `c_`, `s_`, `ch_`, `op_`, `char_`, `attr_`, `sk_`, `lb_` (lorebook), `le_` (lorebook entry) + 10 characters (`newId` in model.js). Every loader runs its `normalize…` function, which drops anything malformed; add new fields there.
- Screens never touch the DOM or the store. Buttons carry `data-action` (and `data-id`); forms carry `data-action` and are read with `FormData`. A new section gets its own screens file and its own controller like `src/workshop.js`, so `app.js` and `screens.js` only gain a route and a line of dispatch.
- Lorebooks: a world, campaign, story and character each keep `lorebooks: [id]`; nothing owns a book. Lorebook text reaches a prompt one way only: `src/lorePlay.js` hands the open chapter's entries to SillyTavern's lorebook engine each time it gathers entries (its `WORLDINFO_ENTRIES_LOADED` moment, SillyTavern 1.13.2 or newer), so SillyTavern does the matching. Never switch books on or off in SillyTavern's own list, and never write its lorebook files. SillyTavern is AGPL: use its field names as a file format, never its code.
- Text shown to the person is plain and says what happened and what to do next. Deleting always asks first.
- The page and the server plugin speak a small protocol (`PROTOCOL` in both `src/keptReplies.js` and the plugin). Raise both numbers together when a change means an old plugin can't serve a new page; Settings then tells the person to update the plugin. Every answer of the plugin's carries the `X-Dwe` header, and the page believes only answers that do: an error page from a tunnel or proxy must never be read as the plugin's word, and the model must never be asked twice for one reply. Anything that asks the model for text through SillyTavern's own routes is kept going by the plugin without doing anything; don't add another way of sending.
- Several threads build in this repo at once. Fetch and merge `main` before every push, and keep changes to the shared files (`index.js`, `src/app.js`, `src/screens.js`, `style.css`, the stand-in page at the top of `test/browser.test.mjs`) small and additive; put the real work in new modules and new test files. A browser test for a new section can bring its own small stand-in page, as `test/lorebooks.browser.test.mjs` does.

