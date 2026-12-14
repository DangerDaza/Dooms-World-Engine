---
tags:
  - dwe/how-it-works
status: on main
since: PR 5
updated: 2026-12-14
---
# Server plugin setup

The one-time setup of the server part: one file to run on the SillyTavern computer.

## What it does

Once, on the computer SillyTavern runs on:

1. Open SillyTavern's folder and go to DWE's `server-plugin` folder inside it. **Settings** in DWE, under Phone and controls, names the exact folder.
2. Run the setup.
   - **Windows:** double-click `setup-windows.bat`.
   - **Mac or Linux:** run `setup.mjs` with Node from a terminal. Settings shows the exact line, with a **Copy** button.
3. Close SillyTavern and start it again. Its console should say `[Dooms World Engine] server plugin ready`.
4. Reload the SillyTavern page on the phone. Settings now says **Working**.

The setup does two things and nothing else:

- it switches server plugins on in SillyTavern's `config.yaml`, keeping a copy of the file as it was beside it (`config.yaml.before-dooms-world-engine`);
- it copies the server part into SillyTavern's `plugins` folder.

It says what it did, and lists what else is in the `plugins` folder, because switching server plugins on makes SillyTavern load everything there, not only this.

**Running it again is harmless.** It changes only what is out of date. So it is also how the server part is brought up to date after DWE updates: Settings tells you when the two no longer match.

**Reading aloud needs a current server part** for OpenRouter and for the voices made with Google in DES. If you set the server part up before reading aloud arrived, run the setup once more and restart SillyTavern. Settings, under Reading aloud, says when the one it finds is an older one. See [[Reading aloud]].

If it can't find SillyTavern (its data folder was moved, for instance), you can name the folder, and the config file too. The README shows how, and how to do the whole thing by hand.

## Why it's there

> [!quote] Dazia, 11 Dec 2026
> "if it's possible to build it into the settings tab, that's fine"

It is not possible as a button, and that was checked in SillyTavern's own server code (version 1.19.1): there is no route that writes `config.yaml`, writes to the `plugins` folder, or restarts SillyTavern. That is on purpose. A server plugin runs on that computer with full rights, so SillyTavern only lets someone at the computer add one.

So the setup is the next best thing: one file to run there, and Settings tells you exactly where it is and what to type.

## How it works

- `setup.mjs` needs only Node, which SillyTavern needs anyway. No installing.
- `setup-windows.bat` just runs it, so on Windows it is a double-click.
- To name the folder for you, DWE asks SillyTavern where the extension is installed (for one user, or for everyone) and builds the path and the command from that.

## Rules to keep

- **A page can't set the server plugin up, and must not try.** Don't look for a way round that from the page.
- The `.bat` file must keep its Windows line endings.
- The setup touches nothing but `config.yaml` (with a copy kept) and the `plugins` folder.

## Known gaps

- The `.bat` has not been tried on a real Windows computer, nor the setup with Docker or a moved data folder. See [[Not tried for real yet]].
- Restarting SillyTavern stays a step you do by hand.

## Where it lives

`server-plugin/setup.mjs`, `server-plugin/setup-windows.bat`, `src/setupHelp.js` (works out the folder and the command for Settings), `src/settingsScreens.js` (the steps on screen). Tests: `test/setup.test.mjs`, `test/setupHelp.test.mjs`.

## Related

- [[Server plugin]]
- [[Settings]]
- [[Reading aloud]]
