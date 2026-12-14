/**
 * Scene pictures in the chapter view: one of its tools
 * (src/chapterView.js), and the only scene pictures file that touches the
 * chapter view's page. What it touches is its own: one line over the
 * message box, and a mark on a picture whose file would not load.
 *
 * Everything it knows it asks of src/scenePicsRun.js, which it tells that
 * the chapter is up, what the chat did and what was pressed. It keeps no
 * listener of its own on the chat (`heard` is how a tool hears it). A
 * picture in a reply is drawn by the chapter view from the reply's own
 * text; when one was added or removed, the view is asked for a look
 * (`ctx.redraw`).
 */

import { sceneMore, sceneBar } from './scenePicScreens.js';

const BAR = 'dwe-scenepic-bar';

/**
 * @param {object} deps
 * @param {object} deps.pics  src/scenePicsRun.js
 */
export function makeScenePicsTool({ pics }) {
    let frame = null;      // the chapter view's frame while this is on it
    let ctx = null;
    let bar = null;        // the line over the message box (a chapter in play only)
    let drawn = '';
    let unhear = null;
    let finished = false;

    /** A picture's file did not load: the picture gives way to a line that says so. (An `error` does not bubble, so this listens on the way down.) */
    const onError = (ev) => {
        const img = ev.target;
        if (!img || !img.classList || !img.classList.contains('dwe-scenepic-img')) return;
        const holder = img.closest('.dwe-scenepic');
        if (holder) holder.dataset.gone = 'yes';
    };

    function draw() {
        if (ctx) ctx.redraw();    // a picture may have gone into a reply or out of it, and the ⋯ buttons say whether one is being made
        if (!bar) return;
        const html = sceneBar(pics.view());
        if (html === drawn) return;
        const had = bar.contains(frame.ownerDocument.activeElement);
        bar.innerHTML = html;
        bar.hidden = !html;
        drawn = html;
        if (had) { const btn = bar.querySelector('button'); if (btn) btn.focus({ preventScroll: true }); }    // the button that was pressed has just been replaced
    }

    return {
        name: 'scenepics',

        /** Behind a reply's ⋯: "Picture this scene", or what can be done with the picture it has. Nothing in a finished chapter. */
        moreHtml({ i, kind, reading }) {
            if (reading || kind !== 'reply' || !frame || finished) return '';
            const v = pics.view();
            return sceneMore({ i, file: pics.fileAt(i), busy: !!v.job || v.elsewhere });
        },

        mount(target, play, context) {
            frame = target;
            ctx = context;
            finished = !!context.reading;
            bar = null;
            drawn = '';
            frame.addEventListener('error', onError, true);
            pics.enter({ reading: finished });
            if (finished) return;    // a finished chapter shows its pictures and nothing more
            const before = frame.querySelector('.dwe-ch-compose');
            if (before) {
                before.insertAdjacentHTML('beforebegin', `<div class="${BAR}" hidden></div>`);
                bar = frame.querySelector(`.${BAR}`);
            }
            unhear = pics.onChange(draw);
            draw();
        },

        unmount() {
            if (unhear) { unhear(); unhear = null; }
            if (frame) { frame.removeEventListener('error', onError, true); pics.leave(); }
            frame = null;
            ctx = null;
            bar = null;
            drawn = '';
        },

        click(action, btn) {
            if (!frame || !action.startsWith('scenepic-')) return false;
            if (finished) return true;
            switch (action) {
                case 'scenepic-make': pics.make(Number(btn.dataset.i)); break;
                case 'scenepic-remove-ask': pics.askRemove(Number(btn.dataset.i)); break;
                case 'scenepic-remove-yes': pics.remove(); break;
                case 'scenepic-remove-no': pics.keep(); break;
                case 'scenepic-stop': pics.stop(); break;
                case 'scenepic-dismiss': pics.dismiss(); break;
                default: return false;
            }
            return true;
        },

        /** Escape takes the question about removing a picture away. */
        escape() {
            return !!frame && !finished && pics.keep();
        },

        heard(what, ...details) {
            if (frame) pics.heard(what, ...details);
        },
    };
}
