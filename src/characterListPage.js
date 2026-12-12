/**
 * The two things the Workshop's front screen changes on the page without a
 * redraw: which tiles the find box leaves, and the "where" choice in the
 * bar, which is put in once the campaigns have been read.
 *
 * A redraw would build every tile again, fetch its picture again, and on a
 * phone drop the keyboard from under the person typing. So the tiles stay
 * where they are and the ones that don't match are hidden.
 *
 * This is the only Characters file that touches the page. It uses the
 * functions src/characterListScreens.js draws the screen with, so a screen
 * narrowed here and one drawn afresh for the same words are the same.
 */

import { findWords, isFound, countLabel } from './characterListScreens.js';

/**
 * Hides the tiles that don't hold every word of `find`, and brings the
 * counts beside the headings and the "nobody has that name" note into line.
 *
 * @param {Element|null} root  the app's element, or null when it is closed
 * @param {string} find        what the find box holds
 */
export function narrowRoster(root, find) {
    if (!root) return;
    const words = findWords(find);
    const finding = words.length > 0;
    let shownInAll = 0;
    for (const group of root.querySelectorAll('.dwe-roster-group')) {
        let shown = 0;
        let total = 0;
        for (const el of group.querySelectorAll('.dwe-tile')) {
            const found = isFound(el.dataset.find || '', words);
            if (el.hidden === found) el.hidden = !found;    // only the tiles that change are touched
            total++;
            if (found) shown++;
        }
        shownInAll += shown;
        const count = group.querySelector('.dwe-roster-count');
        if (count) count.textContent = countLabel(shown, total, finding);
        group.hidden = total ? !shown : finding || !group.querySelector('.dwe-empty');    // a kind nobody in the library is says so ("None yet."), but not while something is looked for
    }
    const none = root.querySelector('.dwe-roster-none');
    if (none) none.hidden = shownInAll > 0 || !(finding || none.dataset.choosing === 'true');
}

/**
 * Puts fresh markup into one named part of the bar (`data-roster-part`)
 * and leaves the rest of the screen as it is. Left alone while the person
 * is using that part, and when the bar is not up (a new character is being
 * named).
 *
 * @param {Element|null} root  the app's element, or null when it is closed
 * @param {string} part        the part's name ("where")
 * @param {string} html        what it should hold now
 */
export function fillRosterPart(root, part, html) {
    const el = root ? root.querySelector(`.dwe-roster [data-roster-part="${part}"]`) : null;
    if (!el || el.contains(el.ownerDocument.activeElement)) return;
    el.innerHTML = html;
}
