import test from 'node:test';
import assert from 'node:assert/strict';
import { WORLD_TYPES, normalizeLook } from '../src/model.js';
import { KINDS, kindOf, coloursOf, orbHtml, emptyOrbHtml, kindsMatchModel } from '../src/worldLooks.js';

const every = (fn) => { for (const kind of KINDS) for (const c of kind.colours) for (const seed of [0, 1, 4242, 99999]) fn(kind, c, seed); };

test('every kind of world has a drawing, a name, a hint and sets of colours a world can keep', () => {
    assert.ok(kindsMatchModel(), 'the kinds drawn are the kinds a world can be, in the same order');
    assert.deepEqual(KINDS.map(k => k.id), [...WORLD_TYPES]);
    for (const kind of KINDS) {
        assert.ok(kind.label && kind.hint, kind.id);
        assert.ok(kind.colours.length >= 5, `${kind.id} comes in several colours`);
        const ids = kind.colours.map(c => c.id);
        assert.equal(new Set(ids).size, ids.length, `${kind.id}: no two sets share a name`);
        for (const c of kind.colours) {
            assert.equal(normalizeLook({ type: kind.id, colours: c.id, seed: 1 }, 'w_aaaa1111').colours, c.id, `${kind.id}/${c.id} is a name a world file keeps`);
            assert.ok(c.label, `${kind.id}/${c.id} has a name to show`);
            assert.equal(c.swatch.length, 2);
            for (const colour of c.swatch) assert.match(colour, /^#[0-9a-f]{6}$/);
        }
    }
    assert.equal(kindOf('nowhere').id, 'planet', 'an unknown kind is drawn as a planet');
});

test('a sphere is whole, safe markup with nothing left unworked', () => {
    every((kind, c, seed) => {
        const html = orbHtml({ type: kind.id, colours: c.id, seed }, { uid: 'x' });
        const where = `${kind.id}/${c.id}/${seed}`;
        assert.ok(!/NaN|undefined|null|Infinity|\[object/.test(html), `${where}: a value went missing`);
        assert.ok(!/<script|javascript:|\son\w+=/i.test(html), `${where}: nothing that runs`);
        assert.equal((html.match(/<svg\b/g) || []).length, (html.match(/<\/svg>/g) || []).length, `${where}: every svg is closed`);
        assert.equal((html.match(/<span\b/g) || []).length, (html.match(/<\/span>/g) || []).length, `${where}: every span is closed`);
        assert.equal((html.match(/<g\b/g) || []).length, (html.match(/<\/g>/g) || []).length, `${where}: every group is closed`);
        assert.equal((html.match(/<defs>/g) || []).length, (html.match(/<\/defs>/g) || []).length, `${where}: every defs is closed`);
        assert.match(html, new RegExp(`^<span class="dwe-orb dwe-orb-${kind.id}" aria-hidden="true"`), `${where}: says its kind, and is hidden from screen readers`);
        assert.ok(html.length < 16000, `${where}: ${html.length} bytes is too heavy for one sphere`);

        // every gradient and shape it points at is its own
        const made = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]));
        const used = [...html.matchAll(/url\(#([^)]+)\)|href="#([^"]+)"/g)].map(m => m[1] || m[2]);
        assert.ok(used.length > 0, where);
        for (const id of used) assert.ok(made.has(id), `${where}: points at #${id}, which it does not make`);
        for (const id of made) assert.ok(id.startsWith('dwex'), `${where}: #${id} does not carry the sphere's own name`);
        assert.equal(made.size, [...html.matchAll(/\sid="/g)].length, `${where}: no id twice`);
    });
});

test('what moves in a sphere is a layer of its own with a length of time, and nothing else is told to move', () => {
    const moves = new Set(['turn', 'drift', 'fall', 'bob', 'sway', 'blink', 'twinkle']);
    every((kind, c, seed) => {
        const html = orbHtml({ type: kind.id, colours: c.id, seed }, { uid: 'x' });
        const layers = [...html.matchAll(/<span class="dwe-orb-move ([^"]+)" style="--dwe-orb-secs:([\d.]+)s/g)];
        assert.ok(layers.length >= 2 && layers.length <= 4, `${kind.id}: ${layers.length} moving layers`);
        for (const [, classes, secs] of layers) {
            for (const cls of classes.split(' ')) assert.ok(moves.has(cls.replace('dwe-orb-', '')), `${kind.id}: ${cls} is a movement worlds.css knows`);
            assert.ok(Number(secs) >= 2, `${kind.id}: nothing flickers faster than every two seconds`);
        }
        assert.ok(!/<animate|<set\b|animation:|transition:/.test(html), `${kind.id}: no movement written into the drawing itself`);
    });
});

test('the same look is always the same sphere, and another seed or name is another', () => {
    for (const kind of KINDS) {
        const look = { type: kind.id, colours: kind.colours[0].id, seed: 77 };
        assert.equal(orbHtml(look, { uid: 'a' }), orbHtml({ ...look }, { uid: 'a' }));
        assert.notEqual(orbHtml(look, { uid: 'a' }), orbHtml({ ...look, seed: 78 }, { uid: 'a' }), `${kind.id}: the seed shapes it`);
        const a = new Set([...orbHtml(look, { uid: 'a' }).matchAll(/\sid="([^"]+)"/g)].map(m => m[1]));
        const b = [...orbHtml(look, { uid: 'b' }).matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
        assert.ok(b.every(id => !a.has(id)), `${kind.id}: two spheres on one page share no ids`);
    }
});

test('a look names its colours, or its seed picks them; a world from before there were kinds is a planet', () => {
    assert.equal(coloursOf({ type: 'city', colours: 'frost', seed: 3 }).id, 'frost');
    const city = kindOf('city');
    assert.equal(coloursOf({ type: 'city', colours: '', seed: 3 }).id, city.colours[3 % city.colours.length].id);
    assert.equal(coloursOf({ type: 'city', colours: 'green', seed: 4 }).id, city.colours[4 % city.colours.length].id, 'colours of another kind fall back to the seed');
    const old = orbHtml({ id: 'w_aaaa1111', name: 'The Eld' }, { uid: 'o' });
    assert.match(old, /dwe-orb-planet/);
    assert.equal(old, orbHtml({ id: 'w_aaaa1111' }, { uid: 'o' }), 'and always the same planet for the same world');
});

test('the empty sphere takes its colour from the words round it', () => {
    const html = emptyOrbHtml();
    assert.match(html, /dwe-orb-empty/);
    assert.ok(!/#[0-9a-f]{3,8}\b/i.test(html) && /currentColor/.test(html));
});
