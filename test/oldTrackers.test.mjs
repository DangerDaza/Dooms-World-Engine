import test from 'node:test';
import assert from 'node:assert/strict';
import { trimOldTrackers, withoutTrackers, TRACKER_WINDOW } from '../src/oldTrackers.js';

const reply = (i) => ({
    is_user: false,
    mes: `Reply ${i}. The door creaks.\n<items>+1 iron key</items>\n<quests>\nnew: Find the vault\n</quests>\n<scene>\nTime: 9 PM\nCast: Mara\n</scene>`,
});
const mine = (i) => ({ is_user: true, mes: `I open it ${i}. <check who="Jack" stat="grit" difficulty="12"/>` });

test('the window is ten messages', () => {
    assert.equal(TRACKER_WINDOW, 10);
});

test('every tracker note is taken out of messages older than the last ten, and none inside them', () => {
    const chat = [];
    for (let i = 0; i < 8; i++) chat.push(mine(i), reply(i));
    const before = JSON.parse(JSON.stringify(chat));
    const n = trimOldTrackers(chat);
    assert.equal(n, 6);
    for (let i = 0; i < 6; i++) {
        assert.doesNotMatch(chat[i].mes, /<items|<quests|<scene|<check/, `message ${i}`);
        assert.match(chat[i].mes, /Reply|I open it/);
    }
    for (let i = 6; i < 16; i++) assert.equal(chat[i].mes, before[i].mes, `message ${i} untouched`);
});

test('the chat itself is never changed: a copy goes in its place', () => {
    const old = reply(0);
    const text = old.mes;
    const chat = [old, ...Array.from({ length: 10 }, (_, i) => reply(i + 1))];
    trimOldTrackers(chat);
    assert.equal(old.mes, text);
    assert.notEqual(chat[0], old);
    assert.equal(chat[0].mes, 'Reply 0. The door creaks.');
});

test('a short chat is left alone', () => {
    const chat = [mine(0), reply(0)];
    assert.equal(trimOldTrackers(chat), 0);
});

test('DES leftovers in an older message go too', () => {
    const des = { is_user: false, mes: 'She smiles.\n<trackers>{"mood":"calm"}</trackers>\n[ITEM: +1 rope]\n```json\n{"hp": 10}\n```' };
    const chat = [des, ...Array.from({ length: 10 }, (_, i) => reply(i))];
    trimOldTrackers(chat);
    assert.equal(chat[0].mes, 'She smiles.');
});

test('story words with braces or code that is not data stay', () => {
    const text = 'He wrote {nothing} on the wall.\n```\nold poem\n```';
    assert.equal(withoutTrackers(text), text);
});

test('the player keeps a tag they typed that is not a roll', () => {
    assert.equal(withoutTrackers('I say <items>hi</items> <save who="Jack" stat="grit"/>', { own: true }), 'I say <items>hi</items>');
});
