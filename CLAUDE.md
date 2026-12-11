# Dooms World Engine

A SillyTavern extension, rebuilt from the ground up (successor to Doom's
Enhancement Suite, "DES"). Closed licence: see LICENSE.

- Structure: World > Campaign > Story > Chapter > Chat. Every record has its own id, never its name.
- Storage: one file per world in SillyTavern's user files (`dwe-world-<id>.json`); the settings (`extensionSettings.doomsWorldEngine`) keep only a short index. See src/store.js. Lorebooks are one file per book with a short list file beside them. See src/lorebookStore.js.
- Fresh code only. Never copy files or code from DES or RPG Companion (licence and sole-authorship reasons). DES may be read to learn what a feature should do, then the feature is written anew. One exception, by Dazia's word (10 Dec 2026): how DES's chat bubbles look is Dazia's own work and may be brought over. That covers their styling and the colour choices that go with it (now in `chapter.css`, `src/chapterScreens.js` and `inkOn` in `src/cast.js`), nothing else. Before bringing anything further over under it, check in DES's history that the lines are Dazia's (or a Claude session's working for them) and not an outside contributor's or RPG Companion's.
- Names: what DES called bubble chat is **Cast Chat** here, and what DES called the Present Characters Panel is the **Cast View** (not built yet). Screens and notes use those names; nothing says "bubble". Saved files still call a character's fill settings `bubble`, and the Workshop's form fields are still `bubbleFill…`: leave those, a rename there would need the saved files converted.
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
| `src/chapterView.js`, `src/chapterScreens.js`, `chapter.css` | The chapter view: a chapter's chat as Cast Chat (narration and each speaker's lines, as rows or cards), kept in step with SillyTavern, and the message box. The screens file is pure markup; the view file is the only one that touches its DOM. |
| `src/stChat.js` | SillyTavern's open chat for the chapter view, as `st.chat`: its messages, its events, and send, stop, regenerate, swipe, continue, edit, delete. |
| `src/speech.js`, `src/inline.js` | Reading a message: speaker marks (`<say name mood>` and `<font color>`), blocks, and inline marks to safe HTML. Pure. |
| `src/cast.js` | Who a spoken line belongs to and how it looks in Cast Chat; which characters a chapter's text has named. Pure. |
| `src/lorebooks.js` | The lorebook library: books, entries, keywords, the short list. Pure. |
| `src/lorebookStore.js` | Lorebook files: one per book, and the short list. |
| `src/lorebookLinks.js` | Which books a world, campaign, story or character links to, and which a chapter uses. Pure. |
| `src/lorebookSillyTavern.js` | Lorebooks to and from SillyTavern's shape: the import, and the entries handed to its lorebook engine. Pure. |
| `src/lorePlay.js` | Hands the open chapter's books to SillyTavern's lorebook engine before each reply. |
| `src/lorebookScreens.js`, `src/lorebookActions.js` | The Lorebooks screens and what their buttons do; the "Lorebooks" block on a world, campaign, story and character. |
| `server-plugin/dooms-world-engine.mjs` | The SillyTavern server plugin: runs a reply on the server so it survives the page going away. One file, Node only, no dependencies; also the package's `main`, so SillyTavern can load the whole repo from its `plugins` folder. |
| `src/keptReplies.js`, `src/pickup.js`, `src/awake.js` | The page's half: `fetch` for SillyTavern's four reply routes goes through the plugin and reconnects after a lost connection; a reply that outlived its page is picked up when its chat opens; the screen is kept awake meanwhile. Pure. |
| `src/replies.js` | Puts those three together and wires them to SillyTavern and the page (`window.fetch` is replaced here, once). |
| `server-plugin/setup.mjs`, `server-plugin/setup-windows.bat` | The one-time setup, run on the SillyTavern computer: switches `enableServerPlugins` on in `config.yaml` (keeping a copy) and puts the plugin in SillyTavern's `plugins` folder. Node only, no dependencies; the `.bat` just runs it and must keep its Windows line endings. |
| `src/setupHelp.js` | Works out where that setup file is inside SillyTavern's folder, so Settings can name the folder and the command. Pure. |
| `src/settingsScreens.js`, `src/settings.js` | The Settings tab and what its buttons do. A new setting gets a section here. |
| `src/dButton.js` | The D button: a small D at the edge of the screen, over SillyTavern's own screen and over the app. Its menu opens the app or Settings and leads back to where Settings was opened from. The first half is pure; `makeDButton` is the only part that touches the page. |

## Conventions

- Files in SillyTavern's user files, all flat, all starting `dwe-`: `dwe-world-<id>.json`, `dwe-characters.json`, `dwe-lorebooks.json` (the short list), `dwe-lorebook-<id>.json`, `dwe-portrait-<charId>-<n>.<ext>`, `dwe-expr-<charId>-<label>-<n>.<ext>`. Names may only use letters, digits, `_`, `-` and `.` (SillyTavern refuses anything else). A new picture gets a new name and the old file is removed, so caches never show a stale one.
- Ids: `w_`, `c_`, `s_`, `ch_`, `op_`, `char_`, `attr_`, `sk_`, `lb_` (lorebook), `le_` (lorebook entry) + 10 characters (`newId` in model.js). Every loader runs its `normalize…` function, which drops anything malformed; add new fields there.
- Screens never touch the DOM or the store. Buttons carry `data-action` (and `data-id`); forms carry `data-action` and are read with `FormData`. A new section gets its own screens file and its own controller like `src/workshop.js`, so `app.js` and `screens.js` only gain a route and a line of dispatch.
- Lorebooks: a world, campaign, story and character each keep `lorebooks: [id]`; nothing owns a book. Lorebook text reaches a prompt one way only: `src/lorePlay.js` hands the open chapter's entries to SillyTavern's lorebook engine each time it gathers entries (its `WORLDINFO_ENTRIES_LOADED` moment, SillyTavern 1.13.2 or newer), so SillyTavern does the matching. Never switch books on or off in SillyTavern's own list, and never write its lorebook files. SillyTavern is AGPL: use its field names as a file format, never its code.
- Text shown to the person is plain and says what happened and what to do next. Deleting always asks first.
- The D button (`#dwe-d`) is the one thing of ours that stays up on both screens: `src/shell.js` keeps it by id when it hides SillyTavern. It sits over SillyTavern's chat but under SillyTavern's own drawers, menus and popups, and over the app, so it never covers something that was opened on purpose. On a screen 960px wide or less it is a slim tab on the edge itself, because words run to the edge there. Where it sits is kept in the browser (`localStorage`, `dwe-d-place`), since a phone and a desk want different spots; whether it is shown is with the settings (`dButton.hidden`). A new way into a screen is a line in its menu (`menuFor`), not a second floating button.
- A page can't set the server plugin up, and must not try: SillyTavern 1.19.1 has no route that writes `config.yaml` or its `plugins` folder or restarts it, by design. The setup is `server-plugin/setup.mjs`, run by the person on that computer; Settings only says where it is. Don't look for a way round that from the page.
- The page and the server plugin speak a small protocol (`PROTOCOL` in both `src/keptReplies.js` and the plugin). Raise both numbers together when a change means an old plugin can't serve a new page; Settings then tells the person to update the plugin. Every answer of the plugin's carries the `X-Dwe` header, and the page believes only answers that do: an error page from a tunnel or proxy must never be read as the plugin's word, and the model must never be asked twice for one reply. Anything that asks the model for text through SillyTavern's own routes is kept going by the plugin without doing anything; don't add another way of sending.
- The chapter view draws from SillyTavern's own `chat` array and never keeps a copy of it. While a reply streams it looks at the newest message once a frame and replaces only the block that changed; anything it does to the chat goes through `st.chat`, which calls SillyTavern's own functions. Keep it that way: no second message store, no redrawing the list on a token.
- Message text reaches the page only through `src/speech.js` and `src/inline.js`, which escape everything that isn't one of their own marks. The speaker marks are written by `src/prompts.js` and read by `src/speech.js`, nowhere else.
- Tests that need a browser share `test/support/`: `standIn.mjs` (a stand-in SillyTavern page with a working chat), `realSt.mjs` and `mockModel.mjs` (a real SillyTavern with a stand-in model, used when `DWE_ST_DIR` is set). Never assert on a Playwright element handle (`assert.equal(await page.$(…), null)`): when it fails, Node tries to print the whole browser and runs out of memory. Count with `page.locator(…).count()` instead.
- Several threads build in this repo at once. Fetch and merge `main` before every push, and keep changes to the shared files (`index.js`, `src/app.js`, `src/screens.js`, `style.css`, the stand-in page at the top of `test/browser.test.mjs`) small and additive; put the real work in new modules and new test files. A browser test for a new section can bring its own small stand-in page, as `test/lorebooks.browser.test.mjs` does.

