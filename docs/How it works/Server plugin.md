---
tags:
  - dwe/how-it-works
status: on main
since: PR 4
changed: PR 41
updated: 2026-12-22
---
# Server plugin

The small part of DWE that runs inside SillyTavern's server, on the computer SillyTavern runs on. The screens call it "the server part".

## What it does

It has three jobs.

**It keeps a reply going when the page that asked for it goes away.** The page asks the plugin for the reply; the plugin asks SillyTavern on the page's behalf, over a connection of its own that stays open; it keeps every byte that comes back; and it hands them to the page whenever the page connects, from whichever byte the page had reached. See [[Replies when the phone locks]] for the whole picture.

**It keeps a ComfyUI picture going the same way.** A picture asked for through SillyTavern's own ComfyUI route, by SillyTavern's Image Generation extension or by DWE's own ComfyUI choice, is started by the plugin and kept until the page collects it. Dazia's phone, through a Cloudflare tunnel, showed the tunnel's own "524: A timeout occurred" page in place of a picture (22 Dec 2026): the tunnel gives up on any request that waits more than 100 seconds, and SillyTavern tells ComfyUI to stop the moment the page's connection closes. Through the plugin no request of the page's waits that long, and nothing tells ComfyUI to stop.

**It reads a line aloud where SillyTavern can't.** For [[Reading aloud]], it asks OpenRouter, or Google for a voice that was designed or cloned in DES, for one piece of text as sound, and hands the sound back to the page. It reads the key for that service from SillyTavern's own store of API keys, there on the server, so the page never holds one. See [[Voices]].

## Why it's there

SillyTavern cancels a reply the moment the page's connection closes. Only something running on the server can outlast the page. A SillyTavern server plugin is the supported way to run something there.

The second job is there because Dazia asked for OpenRouter and for the voices made in DES to work from the first day (13 Dec 2026), and SillyTavern 1.19.1 has no route for either: its Google speech route knows only the standard voices by name, and it has no speech route for OpenRouter at all. The key has to be added on the server, and the server part was already there.

## How it works

- **One file, no dependencies.** It can be copied into SillyTavern's `plugins` folder by itself. It is also the package's main file, so SillyTavern can load the whole repository from its `plugins` folder.
- **Behind SillyTavern's own sign-in.** All its addresses are under SillyTavern's plugin path, so they pass through SillyTavern's own sign-in and request checks.
- **Only SillyTavern's four reply routes, and its ComfyUI picture route.** It will ask nowhere else: chat completions, text completions, Kobold, NovelAI, and ComfyUI's picture. A finished picture waits 15 minutes to be collected (a reply 12 hours), since a picture is large.
- **Only two voice services, at addresses written into it:** Google's and OpenRouter's. Nothing the page sends can change where a request, or the key with it, goes. The page names the service, the voice, the model, the text and a note on how to speak, and each is checked before anything is asked.
- **The key is read on the server, for each request,** from the signed-in user's own SillyTavern keys: the Google slot for a voice made with Google, the OpenRouter slot for OpenRouter. It is never sent to the page, never written anywhere, and taken out of any error text before the page is answered.
- **Per user.** Each user's kept replies are their own.
- **In memory only.** Nothing is written to disk. Restarting SillyTavern forgets every kept reply.
- **Every answer carries its mark** (`X-Dwe`), so the page can tell the plugin's word from an error page added on the way.

**What it offers the page:** is it here, which version, and whether it can read aloud; start a reply; list this user's kept replies; where one reply stands; the reply's bytes from a given point, live until it ends; stop it, as the Stop button does; mark it as being picked up; forget it; and read one piece of text aloud.

**Reading a piece aloud:** Google is asked the way DES asked it, and the newer way Google offers is tried when the first is refused as unknown. OpenRouter is asked for a sound file, and once more in its plainer form if it refuses that. Either way the page gets a sound a browser can play. When the service refuses, the page is told which kind of trouble it was (no key, a key turned down, a voice Google does not know, out of credit, anything else), with the service's own words.

**Its limits:**

| | |
| --- | --- |
| A finished reply waits to be collected | 12 hours |
| One that failed or was stopped waits | 10 minutes |
| A reply still running after this is stopped | 1 hour |
| Largest reply kept | 32 MB |
| Kept replies per user | 12 |
| A reply a page picked up stays that page's until it has been gone | 1 minute |
| Longest piece of text read aloud in one request | 4,000 letters |
| Largest sound handed back | 32 MB |
| A voice service is waited for | 90 seconds |
| Pieces being read aloud at once, for one user | 6 |

## Rules to keep

- One file, Node only, no dependencies.
- The protocol number here and in the page's half are raised together.
- Every answer carries the `X-Dwe` mark.
- The voice route asks only the two addresses written into it, and a key never leaves the server except on its way to its own service.
- Trouble at a voice service is answered as 424, never 502: a tunnel may swap a 502 for an error page of its own, and the page would lose the reason.
- A request to a voice service that is given up on (too long, too big, the page gone) is dropped without an error being passed into it. Passing one made Node raise an error nothing was listening for, which stops SillyTavern itself. `test/voicePlugin.test.mjs` keeps it so.
- A new job gets its own number in the status answer (as `voices` is), so the page can tell an older server part from a current one without the reply protocol changing.

## Known gaps

- Kept replies do not survive a restart of SillyTavern.
- A server part set up before 22 Dec 2026 does not keep pictures going. Settings, under Phone and controls, says so; running the setup file again and restarting SillyTavern brings it up to date.
- Only ComfyUI pictures are kept going. SillyTavern's Image Generation extension set to another service (Stable Diffusion WebUI, NovelAI and so on) still asks the usual way, and a tunnel can still give up on it; DWE then says so in a sentence instead of the tunnel's page.
- A server part set up before reading aloud arrived has no voice route. Settings, under Reading aloud, says so; running the setup file again and restarting SillyTavern brings it up to date. See [[Server plugin setup]].
- The voice route has not asked a real Google or OpenRouter. Both were stood in for on the test computer.
- Not tried with SillyTavern set up with SSL, basic sign-in, accounts or a whitelist; with text-completion, Kobold or NovelAI connections; or installed with SillyTavern's own plugin installer. See [[Not tried for real yet]].

## Where it lives

`server-plugin/dooms-world-engine.mjs`. Tests: `test/serverPlugin.test.mjs`, `test/voicePlugin.test.mjs`, and `test/sillytavern.test.mjs` in a real SillyTavern (a picture through a stand-in tunnel that gives up after 1.5 seconds and a ComfyUI that takes 4).

## Related

- [[Server plugin setup]]
- [[Replies when the phone locks]]
- [[Reading aloud]]
- [[Voices]]
