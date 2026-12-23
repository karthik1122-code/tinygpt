// The page's word helpers. Run: node --test site.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GPT } from './docs/gpt.mjs';
import { choices, judge, pick } from './docs/poem.mjs';
import { read } from './docs/sky.js';
const data = JSON.parse(readFileSync(new URL('docs/model.json', import.meta.url), 'utf8')), model = new GPT(data);
let s = 5; const random = () => (s = s * 16807 % 2147483647) / 2147483647;
test('the model really is a 224 by 224 square', () => assert.equal(Object.values(data.weights).reduce((n, w) => n + w.length, 0), 224 * 224));
test('offered words are whole, and their pieces rebuild them', () => { for (const t of ['the', 'the moon', 'the rain falls', 'the sea burns under']) for (const c of choices(model, model.bpe.encode(t), .8)) { assert.equal(model.bpe.decode(c.ids), c.text); assert.notEqual(c.text, ' fad'); } });
test('the judge knows the pattern', () => {
  assert.deepEqual(judge('the signal drifts above the city at dawn.'), { fits: true, fresh: false });
  assert.deepEqual(judge('the signal drifts above the city at dusk.'), { fits: true, fresh: true });
  for (const bad of ['the signal drifts at dawn.', 'the cat drifts above the city at dawn.', 'the signal drifts above the city at dawn', '']) assert.equal(judge(bad).fits, false);
});
test('most lines it writes follow the pattern, and many are new', () => { let fits = 0, fresh = 0; for (let i = 0; i < 200; i++) { const l = []; for (let k = 0; k < 24; k++) { l.push(pick(model, l, .8, random)); if (l.at(-1) === 10) break; } const j = judge(model.bpe.decode(l)); fits += j.fits; fresh += j.fresh; } console.log(`# ${fits} of 200 fit, ${fresh} new`); assert.ok(fits > 170); assert.ok(fresh > 50); });
test('the sky follows the words', () => { assert.equal(read('the moon hangs by the window at midnight.').name, 'midnight'); assert.equal(read('the sea rolls before the storm').name, 'storm'); assert.equal(read('the').name, 'open'); });
