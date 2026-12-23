// Turning single tokens into whole words, and checking a finished line. Shared by the page and its tests.
import { softmax } from './gpt.mjs';
/** Some words come in two pieces ("fad" + "es"). Follow the likeliest piece until the word is whole. */
function whole(model, ids, first) {
  const out = [first]; let text = model.bpe.decode(out);
  for (let i = 0; i < 6 && /[a-z]$/i.test(text); i++) { const l = model.predict([...ids, ...out]).logits, b = l.indexOf(Math.max(...l)), t = model.bpe.decode([b]); if (!/^[a-z]/i.test(t) || softmax(l)[b] < .5) break; out.push(b); text += t; }
  return { ids: out, text };
}
/** The likeliest next words, most likely first. */
export function choices(model, ids, heat, n = 12) {
  const p = softmax(model.predict(ids).logits, heat);
  return p.map((q, id) => [q, id]).sort((a, b) => b[0] - a[0]).slice(0, n).filter(([q]) => q > .004).map(([q, id]) => ({ p: q, ...whole(model, ids, id) })).filter(c => c.text.trim());
}
export function pick(model, ids, heat, random = Math.random) {
  const p = softmax(model.predict(ids).logits, heat); let r = random(), i = 0; while (i < p.length - 1 && (r -= p[i]) > 0) i++; return i;
}
const list = s => s.split(' ');
const S = list('signal moon wind river light sea city sky machine ocean clock station cloud satellite star current screen rain forest planet'), V = list('drifts moves flickers falls rises flows trembles fades glows turns wakes waits hangs shimmers floats pulses travels rolls burns spins');
const P = ['above the city', 'under glass', 'in the rain', 'behind the moon', 'through the wires', 'between two stars', 'in slow motion', 'over the water', 'across the valley', 'by the window', 'against the sky', 'near the coast', 'inside the machine', 'through the fog', 'below the surface', 'at the horizon'], T = ['at dawn', 'before sunrise', 'at noon', 'every winter', 'at dusk', 'after dark', 'at midnight', 'before the storm'];
/** Does the line follow the pattern, and is it outside every line the data could hold? Same rule as corpus() in tinygpt.py. */
export function judge(line) {
  const m = line.trim().match(/^the (\w+) (\w+) (.+)\.$/); if (!m) return { fits: false, fresh: false };
  const i = S.indexOf(m[1]), j = V.indexOf(m[2]), k = P.findIndex(p => m[3].startsWith(p + ' ')), t = k < 0 ? -1 : T.indexOf(m[3].slice(P[k].length + 1));
  const fits = i >= 0 && j >= 0 && k >= 0 && t >= 0; return { fits, fresh: fits && t !== (i + j + k) % 8 };
}
