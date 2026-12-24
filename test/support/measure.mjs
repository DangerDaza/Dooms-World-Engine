/**
 * Times the chapter view against SillyTavern's own chat screen, in a real
 * SillyTavern with a stand-in model, on one long chat: typing in the
 * message box, a reply streaming in, scrolling, and opening.
 *
 *     DWE_ST_DIR=/path/to/sillytavern node test/support/measure.mjs [messages] [cpu slowdown] [--phone] [--scene]
 *
 * --scene ends every reply, the streamed one too, with a scene tracker block
 * (src/sceneTracker.js), as a chapter played with the tracker on has them.
 *
 * (or DWE_ST_URL + DWE_ST_DATA; see realSt.mjs). Not a test: it prints
 * numbers for a person to read. "main thread" is the time the page's one
 * thread spent working, which is what makes a page feel slow; frames are
 * the gaps between the moments the page could draw (16.7 ms is 60 a second).
 */
import { makeMockModel } from './mockModel.mjs';
import { startSillyTavern, openSillyTavern, findChromium } from './realSt.mjs';

const MESSAGES = Number(process.argv[2]) || 1500;
const SLOWDOWN = Number(process.argv[3]) || 1;
const PHONE = process.argv.includes('--phone');
const SCENE = process.argv.includes('--scene');
const BLOCK = (i) => `\n\n<scene>\nTime: ${9 + (i % 3)}:${10 + (i % 50)} PM\nDate: Friday\nWeather: Heavy rain\nPlace: The back room of the noodle bar\nCast:\n- Mara | Mood: amused | Doing: leaning on the door | Wearing: grey raincoat | Thinks: He is faster than he looks.\n- Guard | Mood: bored | Doing: watching the street\n</scene>`;
const RUNS = 3;
const R = '#dwe-root ';
const TYPED = 'I look around the room slowly and ask what happened here last night. ';
const REPLY = Array.from({ length: 6 }, (_, i) => `The rain keeps on against the glass while the room goes quiet, and somebody at the back sets a cup down a little too hard (${i}).\n\n<say name="Mara" mood="amusement">"You always ask the question nobody wants to answer, and *then* you look surprised when the room goes cold."</say> She does not look away.\n\n<say name="Guard" mood="annoyance">"Leave it. Nobody saw a thing, and nobody is going to start seeing things now."</say>`).join('\n\n');

const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const median = (list) => { const s = [...list].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : 0; };
const round = (n, d = 1) => Math.round(n * 10 ** d) / 10 ** d;

function framesOf(times) {
    const gaps = times.slice(1).map((t, i) => t - times[i]).sort((a, b) => a - b);
    if (!gaps.length) return { frames: 0 };
    return { frames: gaps.length, median: round(gaps[Math.floor(gaps.length / 2)]), p95: round(gaps[Math.floor(gaps.length * 0.95)]), worst: round(gaps[gaps.length - 1]), over33: gaps.filter(g => g > 33.4).length, over50: gaps.filter(g => g > 50).length };
}

async function main() {
    const chromium = findChromium();
    const model = await makeMockModel({ delayMs: 12, chunk: 6 });
    const st = await startSillyTavern({ modelUrl: model.url, settings: (s) => { s.power_user.chat_truncation = 100; } });    // SillyTavern's own default: its screen draws the latest 100
    const browser = await chromium.launch();
    const page = await browser.newPage(PHONE ? { viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 800 } });
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Performance.enable');
    const metrics = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m => [m.name, m.value]));
    const spent = (a, b) => ({ main: round((b.TaskDuration - a.TaskDuration) * 1000), script: round((b.ScriptDuration - a.ScriptDuration) * 1000), layout: round((b.LayoutDuration - a.LayoutDuration) * 1000), style: round((b.RecalcStyleDuration - a.RecalcStyleDuration) * 1000) });
    const watch = () => page.evaluate(() => {
        const w = window.__watch = { on: true, times: [], long: [] };
        const loop = (t) => { if (!w.on) return; w.times.push(t); requestAnimationFrame(loop); };
        requestAnimationFrame(loop);
        w.observer = new PerformanceObserver((l) => { for (const e of l.getEntries()) w.long.push(e.duration); });
        w.observer.observe({ type: 'longtask' });
    });
    const unwatch = () => page.evaluate(() => { const w = window.__watch; w.on = false; w.observer.disconnect(); return { times: w.times, long: w.long }; });
    const idle = () => page.waitForFunction(() => document.body.dataset.generating !== 'true', null, { timeout: 120000 });

    try {
        await openSillyTavern(page, st.url);

        // a chapter, through the app's own screens
        await page.evaluate(() => document.getElementById('dwe-menu-open').click());
        await page.click(`${R}.dwe-tab:has-text("Characters")`);
        for (const [button, name] of [['+ New player character', 'Jack'], ['+ New NPC', 'Mara']]) {
            await page.click(`${R}>> text=${button}`);
            await page.fill(`${R}.dwe-input`, name);
            await page.keyboard.press('Enter');
            await page.waitForSelector(`${R}form.dwe-sheet`);
            await page.click(`${R}.dwe-crumb:has-text("Characters")`);
        }
        await page.click(`${R}.dwe-tab:has-text("Worlds")`);
        for (const [button, name] of [['+ New world', 'Night City'], ['+ New campaign', 'Escrow'], ['+ New story', 'Jack']]) {
            await page.click(`${R}>> text=${button}`);
            await page.fill(`${R}.dwe-input`, name);
            if (button === '+ New story') await page.click(`${R}button[value=only]`); else await page.keyboard.press('Enter');    // a new story's form can start it as well: this makes it and stays on the campaign
            await page.click(`${R}.dwe-item-open:has-text("${name}")`);
        }
        await page.click(`${R}>> text=+ Start chapter`);
        await page.fill('input[name=title]', 'The long night');
        await page.fill('textarea[name=opening]', 'It begins.');
        await page.click(`${R}>> text=Start chapter`);
        await page.waitForSelector('.dwe-chapter', { timeout: 30000 });

        // a long chat: written into SillyTavern's own list, saved, and read again from the file
        await page.evaluate(async ({ count, reply, blocks }) => {
            const c = SillyTavern.getContext();
            const paragraphs = reply.split('\n\n');
            const said = (i) => paragraphs.slice(i % 3, (i % 3) + 4).join('\n\n') + (blocks ? blocks[i % blocks.length] : '');
            for (let i = c.chat.length; i < count; i++) {
                const stamp = new Date(Date.now() - (count - i) * 60000).toISOString();
                c.chat.push(i % 2
                    ? { name: c.name1, is_user: true, is_system: false, send_date: stamp, mes: `I keep my voice level. "Then tell me what you did see, ${i}." I wait, and I do not look at the door.`, extra: {} }
                    : { name: 'Narrator', is_user: false, is_system: false, send_date: stamp, mes: said(i), extra: {}, swipe_id: 0, swipes: [said(i)] });
            }
            await c.saveChat();
            await c.reloadCurrentChat();
        }, { count: MESSAGES, reply: REPLY, blocks: SCENE ? Array.from({ length: 60 }, (_, i) => BLOCK(i)) : null });
        await page.waitForFunction((n) => SillyTavern.getContext().chat.length === n, MESSAGES);
        await sleep(1500);
        if (SLOWDOWN > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: SLOWDOWN });

        /** SillyTavern's own chat screen, by the D button's last line: Doom Scroll has no ✕, and that screen stays until the chapter is asked for again. */
        const ownScreen = async () => { await page.click('#dwe-d .dwe-d-button'); await page.click('#dwe-d [data-do="own"]'); await page.waitForSelector('#dwe-root', { state: 'detached' }); };
        const modes = {
            sillytavern: {
                label: 'SillyTavern\'s own chat screen',
                async enter() { if (await page.locator('#dwe-root').count()) { await ownScreen(); } await sleep(500); },
                box: '#send_textarea', send: '#send_but', list: '#chat', drawn: () => page.evaluate(() => document.querySelectorAll('#chat .mes').length),
            },
            chapter: {
                label: 'Dooms World Engine chapter view',
                async enter() { if (!await page.locator('#dwe-root').count()) { await page.click('#dwe-back'); } await page.waitForSelector('.dwe-chapter'); await sleep(500); },
                box: '.dwe-ch-box', send: '.dwe-ch-send', list: '.dwe-ch-scroll', drawn: () => page.evaluate(() => document.querySelectorAll('.dwe-ch-messages > .dwe-msg').length),
            },
        };
        const results = {};

        for (const [key, mode] of Object.entries(modes)) {
            const out = results[key] = { label: mode.label };
            await mode.enter();

            // opening: from SillyTavern's screen to the chapter view, drawn
            if (key === 'chapter') {
                const opens = [];
                for (let i = 0; i < RUNS; i++) {
                    await ownScreen();
                    await sleep(300);
                    opens.push(await page.evaluate(() => new Promise((resolve) => {
                        const t0 = performance.now();
                        document.getElementById('dwe-back').click();
                        requestAnimationFrame(() => requestAnimationFrame(() => resolve(performance.now() - t0)));
                    })));
                    await page.waitForSelector('.dwe-chapter');
                }
                out.open = { ms: round(median(opens)) };
            }
            out.drawn = await mode.drawn();

            // typing
            const typing = [];
            for (let i = 0; i < RUNS; i++) {
                await page.click(mode.box);
                await sleep(200);
                const a = await metrics();
                await page.keyboard.type(TYPED, { delay: 30 });
                const b = await metrics();
                typing.push(spent(a, b));
                await page.fill(mode.box, '');
                await sleep(200);
            }
            out.typing = { keys: TYPED.length, mainPerKey: round(median(typing.map(t => t.main)) / TYPED.length, 2), scriptPerKey: round(median(typing.map(t => t.script)) / TYPED.length, 2), layoutPerKey: round(median(typing.map(t => t.layout + t.style)) / TYPED.length, 2) };

            // a reply streaming in
            const streams = [];
            for (let i = 0; i < RUNS; i++) {
                model.state.replies.push(SCENE ? REPLY + BLOCK(7) : REPLY);
                await page.fill(mode.box, 'What happened here?');
                const asked = model.state.requests.length;
                await page.click(mode.send);
                while (model.state.requests.length === asked || model.state.open === 0) await sleep(5);
                await watch();
                const a = await metrics();
                const t0 = Date.now();
                await idle();
                const b = await metrics();
                const seen = await unwatch();
                streams.push({ ...spent(a, b), seconds: (Date.now() - t0) / 1000, ...framesOf(seen.times), long: seen.long.length, longMs: round(seen.long.reduce((x, y) => x + y, 0)) });
                await sleep(800);
            }
            const pick = (k) => round(median(streams.map(s => s[k])));
            out.stream = { characters: REPLY.length, seconds: pick('seconds'), main: pick('main'), script: pick('script'), layout: round(median(streams.map(s => s.layout + s.style))), frames: pick('frames'), frameMedian: pick('median'), frameP95: pick('p95'), frameWorst: pick('worst'), over33: pick('over33'), over50: pick('over50'), longTasks: pick('long') };

            // scrolling up through the list and back
            const scrolls = [];
            const box = await page.locator(mode.list).boundingBox();
            await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
            for (let i = 0; i < RUNS; i++) {
                await watch();
                const a = await metrics();
                for (let k = 0; k < 50; k++) { await page.mouse.wheel(0, -260); await sleep(16); }
                for (let k = 0; k < 50; k++) { await page.mouse.wheel(0, 260); await sleep(16); }
                const b = await metrics();
                const seen = await unwatch();
                scrolls.push({ ...spent(a, b), ...framesOf(seen.times) });
                await sleep(300);
            }
            const sp = (k) => round(median(scrolls.map(s => s[k])));
            out.scroll = { main: sp('main'), frames: sp('frames'), frameMedian: sp('median'), frameP95: sp('p95'), frameWorst: sp('worst'), over33: sp('over33') };
        }

        const a = results.sillytavern;
        const b = results.chapter;
        const row = (what, x, y) => `| ${what} | ${x} | ${y} |`;
        console.log(`\nChat of ${MESSAGES} messages${SCENE ? ', a scene block on every reply' : ''}, CPU slowed ${SLOWDOWN}x, ${PHONE ? 'phone-sized' : 'desktop-sized'} screen. Median of ${RUNS} runs.\n`);
        console.log(row('', a.label, b.label));
        console.log('| --- | --- | --- |');
        console.log(row('Messages drawn', a.drawn, b.drawn));
        console.log(row('Typing: main thread per key (ms)', a.typing.mainPerKey, b.typing.mainPerKey));
        console.log(row('Typing: of which script (ms)', a.typing.scriptPerKey, b.typing.scriptPerKey));
        console.log(row('Typing: of which layout and style (ms)', a.typing.layoutPerKey, b.typing.layoutPerKey));
        console.log(row(`Streaming ${REPLY.length} characters: seconds`, a.stream.seconds, b.stream.seconds));
        console.log(row('Streaming: main thread (ms)', a.stream.main, b.stream.main));
        console.log(row('Streaming: of which script (ms)', a.stream.script, b.stream.script));
        console.log(row('Streaming: of which layout and style (ms)', a.stream.layout, b.stream.layout));
        console.log(row('Streaming: frames drawn', a.stream.frames, b.stream.frames));
        console.log(row('Streaming: frame gap median / 95th / worst (ms)', `${a.stream.frameMedian} / ${a.stream.frameP95} / ${a.stream.frameWorst}`, `${b.stream.frameMedian} / ${b.stream.frameP95} / ${b.stream.frameWorst}`));
        console.log(row('Streaming: frames slower than 30 a second', a.stream.over33, b.stream.over33));
        console.log(row('Streaming: tasks over 50 ms', a.stream.longTasks, b.stream.longTasks));
        console.log(row('Scrolling: main thread (ms)', a.scroll.main, b.scroll.main));
        console.log(row('Scrolling: frame gap median / 95th / worst (ms)', `${a.scroll.frameMedian} / ${a.scroll.frameP95} / ${a.scroll.frameWorst}`, `${b.scroll.frameMedian} / ${b.scroll.frameP95} / ${b.scroll.frameWorst}`));
        console.log(row('Scrolling: frames slower than 30 a second', a.scroll.over33, b.scroll.over33));
        console.log(row('Opening the view on this chat (ms)', '', b.open.ms));
        console.log(`\n${JSON.stringify(results)}`);
    } finally {
        await browser.close();
        await model.close();
        await st.stop();
    }
}

main().catch((err) => { console.error(err); process.exitCode = 1; });
