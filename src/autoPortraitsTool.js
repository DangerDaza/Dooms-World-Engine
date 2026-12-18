/**
 * Portraits drawn by themselves, in the chapter view: one of its tools
 * (src/chapterView.js), and the only file of theirs that touches the
 * chapter view's page. What it touches is its own: one line over the
 * message box.
 *
 * Everything it knows it asks of src/autoPortraitsRun.js, which it tells
 * that the chapter is up, what the chat did and what was pressed. It
 * keeps no listener of its own on the chat (`heard` is how a tool hears
 * it). A finished chapter gets nothing: a portrait is only drawn while a
 * chapter is played.
 */

import { portraitBar } from './autoPortraitScreens.js';

const BAR = 'dwe-autoportrait-bar';

/**
 * @param {object} deps
 * @param {object} deps.portraits  src/autoPortraitsRun.js
 */
export function makeAutoPortraitsTool({ portraits }) {
    let frame = null;      // the chapter view's frame while this is on it
    let bar = null;        // the line over the message box (a chapter in play only)
    let drawn = '';
    let unhear = null;
    let finished = false;

    function draw() {
        if (!bar) return;
        const html = portraitBar(portraits.view());
        if (html === drawn) return;
        const had = bar.contains(frame.ownerDocument.activeElement);
        bar.innerHTML = html;
        bar.hidden = !html;
        drawn = html;
        if (had) { const btn = bar.querySelector('button'); if (btn) btn.focus({ preventScroll: true }); }    // the button that was pressed has just been replaced
    }

    return {
        name: 'autoportraits',

        mount(target, play, context) {
            frame = target;
            finished = !!context.reading;
            bar = null;
            drawn = '';
            portraits.enter({ reading: finished });
            if (finished) return;
            const before = frame.querySelector('.dwe-ch-compose');
            if (before) {
                before.insertAdjacentHTML('beforebegin', `<div class="${BAR}" hidden></div>`);
                bar = frame.querySelector(`.${BAR}`);
            }
            unhear = portraits.onChange(draw);
            draw();
        },

        unmount() {
            if (unhear) { unhear(); unhear = null; }
            if (frame) portraits.leave();
            frame = null;
            bar = null;
            drawn = '';
        },

        click(action) {
            if (!frame || !action.startsWith('autoportrait-')) return false;
            if (finished) return true;
            switch (action) {
                case 'autoportrait-stop': portraits.stop(); break;
                case 'autoportrait-dismiss': portraits.dismiss(); break;
                default: return false;
            }
            return true;
        },

        heard(what, ...details) {
            if (frame) portraits.heard(what, ...details);
        },
    };
}
