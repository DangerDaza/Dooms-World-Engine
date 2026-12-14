/**
 * "Write it for me" under a character's Appearance box: the model writes
 * how they look, as a line an image generator can draw from. Pure: what
 * the model is asked (`lookRequest`) and what is kept of its answer
 * (`readLook`). src/imageActions.js sends it outside the chat (`st.ask`,
 * as an intro is written), so nothing is added to a chat and the server
 * plugin keeps it going like any other request.
 *
 * The model is told who the character is as the form has them now, saved
 * or not, and whatever is already in the Appearance box, which it is to
 * keep to. Nothing sent carries `{{user}}`: SillyTavern would put the
 * person's own name in its place (`forModel` in src/openingWriter.js).
 */

import { MAX_APPEARANCE } from './library.js';
import { forModel } from './openingWriter.js';

/** The most the model may write: a line of a few dozen words, and room to spare. */
export const LOOK_TOKENS = 260;
const ABOUT = 2400;

const flat = (text, max) => {
    const one = String(text || '').replace(/\s+/g, ' ').trim();
    return one.length > max ? `${one.slice(0, max).replace(/\s+\S*$/, '')}…` : one;
};

/**
 * What the model is asked for one character's look: { system, prompt, maxTokens }.
 * @param {object} a
 * @param {string} [a.name]
 * @param {string} [a.pronouns]
 * @param {string} [a.description]  who they are, as the Description box has it
 * @param {string} [a.notes]        what the Appearance box holds already
 */
export function lookRequest({ name = '', pronouns = '', description = '', notes = '' } = {}) {
    const who = flat(name, 80);
    const about = flat(description, ABOUT);
    const have = flat(notes, MAX_APPEARANCE);
    const system = [
        'You describe how a character looks, as words for an image generator to draw a portrait from.',
        'Write one line of short phrases with commas between them, and only what can be seen: roughly how old they look, build, skin, face, eyes, hair, what they wear, and one or two things that set them apart. Between twenty and sixty words.',
        'No name, no story, no feelings or habits, no camera or art style words, and nothing about the background. Where the description says nothing about a thing, choose something that fits them.',
        'Write only the line itself: nothing before it, nothing after it, no quotes round it.',
    ].join('\n');
    const prompt = [
        who ? `The character: ${who}${pronouns ? ` (${flat(pronouns, 40)})` : ''}` : (pronouns ? `The character's pronouns: ${flat(pronouns, 40)}` : ''),
        about ? `Who they are:\n${about}` : 'Nothing has been written about who they are yet.',
        have ? `What is already written about how they look. Keep everything it says, and fill in what it leaves out:\n${have}` : '',
        'Write the line now.',
    ].filter(Boolean).join('\n\n');
    return { system: forModel(system), prompt: forModel(prompt), maxTokens: LOOK_TOKENS };
}

/**
 * What is kept of the model's answer: the line, without a code fence or
 * quotes round it, without a line of the model's own before it ("Here is
 * the description:") or a label in front, on one line, and no longer than
 * the Appearance box takes (cut at a comma). '' when it said nothing.
 */
export function readLook(answer) {
    let text = String(answer ?? '').replace(/\r\n?/g, '\n').trim();
    const fence = text.match(/^```[a-z]*\n([\s\S]*?)\n?```$/i);
    if (fence) text = fence[1].trim();
    text = text.replace(/^(?:sure|certainly|of course|okay|here(?:'s| is| are))\b[^\n]{0,140}:[ \t]*\n+/i, '').trim();
    text = text.replace(/^\**(?:appearance|look|description|prompt|portrait)\**\s*:\s*\**/i, '').trim();
    text = text.replace(/\{\{[^{}]*\}\}|<USER>/gi, ' ');
    text = text.split('\n').map(l => l.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '').trim()).filter(Boolean).join(', ');
    text = text.replace(/\s+/g, ' ').replace(/(\s*,)+/g, ',').replace(/^[\s,"'“”‘’]+|[\s,"'“”‘’]+$/g, '');
    if (text.length <= MAX_APPEARANCE) return text;
    const cut = text.slice(0, MAX_APPEARANCE);
    const comma = cut.lastIndexOf(',');
    return (comma > MAX_APPEARANCE * 0.5 ? cut.slice(0, comma) : cut).trim();
}
