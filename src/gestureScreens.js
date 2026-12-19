/**
 * The touch gestures on the Settings screen: a section for the triple tap,
 * one for the sideways swipes (src/gestures.js) and one for the phone's
 * Back (src/phoneBack.js), each with its own
 * switch. Pure: data in, markup out.
 */

import { esc } from './html.js';

const toggle = (action, on) => `<button type="button" class="dwe-btn" data-action="${action}">${on ? 'Switch off' : 'Switch on'}</button>`;

/**
 * @param {{ knock: boolean, swipes: boolean, back?: boolean }} view  which are on
 */
export function gesturesSetting({ knock, swipes, back = true }) {
    const tap = knock
        ? 'On. In Cast Chat, three quick taps on one spot slide everything but the chat away: SillyTavern\'s top bar, the chapter\'s bar, Cast View and the D button. Three more, Back or Escape bring it all back. On every other screen, and over SillyTavern\'s own, three taps open the D button\'s menu, even while the D button is switched off. Taps on a button, a link or a text box don\'t count.'
        : 'Switched off. Tapping the screen three times does nothing. The D button opens its menu as before.';
    const swipe = swipes
        ? 'On. In a chapter on a phone, a swipe from left to right anywhere on the chat brings Cast View in from the left, filling the screen, to scroll through. A swipe from right to left brings the Atlas in from the right. Swipe back the other way, or press ✕, to go back to the chat.'
        : 'Switched off. Swiping sideways on a chapter\'s chat does nothing. Cast View stays as the row above the message box.';
    const backLine = back
        ? 'On. On a phone, Back closes whatever is open (a menu, a side page, a panel, a form), or else goes up one screen, from a chapter to its story and on up to Worlds. On Worlds, and on SillyTavern\'s own screen, it asks you to press Back again to leave. The first Back after the page loads, before you have touched it, still leaves: the browser allows nothing else.'
        : 'Switched off. Back on a phone leaves SillyTavern, as the browser does by itself.';
    return `<section class="dwe-setting dwe-setting-knock">
        <h2 class="dwe-h2">Triple tap</h2>
        <p class="dwe-setting-about">For a phone or any touch screen. A mouse does not do it: three clicks select words there.</p>
        <p class="dwe-setting-status${knock ? ' dwe-setting-good' : ''}" role="status">${esc(tap)}</p>
        <div class="dwe-actions">${toggle('gesture-knock', knock)}</div>
    </section>
    <section class="dwe-setting dwe-setting-swipes">
        <h2 class="dwe-h2">Swipes in a chapter</h2>
        <p class="dwe-setting-status${swipes ? ' dwe-setting-good' : ''}" role="status">${esc(swipe)}</p>
        <div class="dwe-actions">${toggle('gesture-swipes', swipes)}</div>
    </section>
    <section class="dwe-setting dwe-setting-back">
        <h2 class="dwe-h2">Back button</h2>
        <p class="dwe-setting-about">For a phone or any touch screen. A mouse and a desk's Back button are left as they are.</p>
        <p class="dwe-setting-status${back ? ' dwe-setting-good' : ''}" role="status">${esc(backLine)}</p>
        <div class="dwe-actions">${toggle('gesture-back', back)}</div>
    </section>`;
}
