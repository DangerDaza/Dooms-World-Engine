# Dooms World Engine

A SillyTavern extension, rebuilt from the ground up (successor to Doom's
Enhancement Suite, "DES"). Closed licence: see LICENSE.

- Structure: World > Campaign > Story > Chapter > Chat. Every record has its own id, never its name.
- Storage: one file per world in SillyTavern's user files (`dwe-world-<id>.json`); the settings (`extensionSettings.doomsWorldEngine`) keep only a short index. See src/store.js.
- Fresh code only. Never copy files or code from DES or RPG Companion (licence and sole-authorship reasons). DES may be read to learn what a feature should do, then the feature is written anew.
- Leave DES's known problems behind (see the design doc linked in README): no data keyed by names, no swapping global stores, no guessing who is played, no 5,000-line files, one prompt registry, one test command.
- Pure logic lives in plain modules with no SillyTavern imports, so it runs under Node. SillyTavern is reached through `SillyTavern.getContext()` in index.js only, or through small objects passed in.
- Tests: `npm test` (Node's test runner; the browser test uses Playwright and skips when it isn't installed). Run it before every push.
