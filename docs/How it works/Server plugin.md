---
tags:
  - dwe/how-it-works
status: on main
since: PR 4
updated: 2026-12-12
---
# Server plugin

The small part of DWE that runs inside SillyTavern's server, on the computer SillyTavern runs on. The screens call it "the server part".

## What it does

It keeps a reply going when the page that asked for it goes away. The page asks the plugin for the reply; the plugin asks SillyTavern on the page's behalf, over a connection of its own that stays open; it keeps every byte that comes back; and it hands them to the page whenever the page connects, from whichever byte the page had reached.

See [[Replies when the phone locks]] for the whole picture.

## Why it's there

SillyTavern cancels a reply the moment the page's connection closes. Only something running on the server can outlast the page. A SillyTavern server plugin is the supported way to run something there.

## How it works

- **One file, no dependencies.** It can be copied into SillyTavern's `plugins` folder by itself. It is also the package's main file, so SillyTavern can load the whole repository from its `plugins` folder.
- **Behind SillyTavern's own sign-in.** All its addresses are under SillyTavern's plugin path, so they pass through SillyTavern's own sign-in and request checks.
- **Only SillyTavern's four reply routes.** It will ask for a reply nowhere else: chat completions, text completions, Kobold and NovelAI.
- **Per user.** Each user's kept replies are their own.
- **In memory only.** Nothing is written to disk. Restarting SillyTavern forgets every kept reply.
- **Every answer carries its mark** (`X-Dwe`), so the page can tell the plugin's word from an error page added on the way.

**What it offers the page:** is it here and which version; start a reply; list this user's kept replies; where one reply stands; the reply's bytes from a given point, live until it ends; stop it, as the Stop button does; mark it as being picked up; forget it.

**Its limits:**

| | |
| --- | --- |
| A finished reply waits to be collected | 12 hours |
| One that failed or was stopped waits | 10 minutes |
| A reply still running after this is stopped | 1 hour |
| Largest reply kept | 32 MB |
| Kept replies per user | 12 |
| A reply a page picked up stays that page's until it has been gone | 1 minute |

## Rules to keep

- One file, Node only, no dependencies.
- The protocol number here and in the page's half are raised together.
- Every answer carries the `X-Dwe` mark.

## Known gaps

- Kept replies do not survive a restart of SillyTavern.
- Not tried with SillyTavern set up with SSL, basic sign-in, accounts or a whitelist; with text-completion, Kobold or NovelAI connections; or installed with SillyTavern's own plugin installer. See [[Not tried for real yet]].

## Where it lives

`server-plugin/dooms-world-engine.mjs`. Tests: `test/serverPlugin.test.mjs`, and `test/sillytavern.test.mjs` in a real SillyTavern.

## Related

- [[Server plugin setup]]
- [[Replies when the phone locks]]
