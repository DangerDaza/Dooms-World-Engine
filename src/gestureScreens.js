/**
 * The touch gestures on the Settings screen: a section for the triple tap
 * and one for the sideways swipes (src/gestures.js), each with its own
 * switch. Pure: data in, markup out.
 */

import { esc } from './html.js';

const toggle = (action, on) => `<button type="button" class="dwe-btn" data-action="${action}">${on ? 'Switch off' : 'Switch on'}</button>`;

/**
 * @param {{ knock: boolean, swipes: boolean }} view  which of the two are on
 */
export function gesturesSetting({ knock, swipes }) {
    const tap = knock
        ? 'On. Three quick taps on one spot of the screen open the D button\'s menu, here and over SillyTavern, even while the D button is switched off. Three more put it away. Taps on a button, a link or a text box don\'t count.'
        : 'Switched off. Tapping the screen three times does nothing. The D button opens its menu as before.';
    const swipe = swipes
        ? 'On. In a chapter on a phone, a swipe from left to right anywhere on the chat brings Cast View in from the left, filling the screen, to scroll through. A swipe from right to left brings the Atlas in from the right. Swipe back the other way, or press ✕, to go back to the chat.'
        : 'Switched off. Swiping sideways on a chapter\'s chat does nothing. Cast View stays as the row above the message box.';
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
    </section>`;
}
