import { animate, reveal, stagger, still } from './reveal.js';
import { GPT, ByteBPE } from './gpt.mjs';
import { choices, judge, pick } from './poem.mjs';
import { read, sky } from './sky.js';
const $ = s => document.querySelector(s), EASE = [.22, 1, .36, 1], sleep = ms => new Promise(r => setTimeout(r, ms));
const make = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const air = sky($('#air'), still);
let model, words = [], run = 0, touched = false, seen = true;
const ids = () => words.flatMap(w => w.ids), text = () => words.map(w => w.text).join(''), done = () => /[.\n]$/.test(text()), heat = () => +$('#heat').value;

/** Up here the words decide the sky. Further down, each section has its own time of day. */
const parts = [...document.querySelectorAll('[data-sky]')]; let where = '';
function follow() { const s = read(where ? '' : text(), where); air.to(s.v); document.body.classList.toggle('night', s.night); if (!$('#air')) document.body.style.background = `${s.css} fixed`; }
function arrive() { const y = innerHeight * .56, now = parts.findLast(p => p.getBoundingClientRect().top < y) ?? parts[0]; if (now.dataset.sky !== where) { where = now.dataset.sky; follow(); } }
addEventListener('scroll', arrive, { passive: true });
/** The dots under the words show what the last step of the model looked at before offering the next word. */
function look() { if (!words.length || done()) { $('#line').querySelectorAll('button').forEach(b => b.style.setProperty('--a', 0)); return; } const { attention } = model.predict(ids()), all = [-1, ...words.flatMap((w, i) => w.ids.map(() => i))].slice(-model.meta.context), sum = words.map(() => 0); attention.forEach((a, i) => { if (all[i] >= 0) sum[all[i]] += a; }); const top = Math.max(...sum, 1e-6); $('#line').querySelectorAll('button').forEach((b, i) => b.style.setProperty('--a', (words.length > 1 ? sum[+b.dataset.i] / top : .3).toFixed(3))); }
function drawLine() {
  const box = $('#line'), had = box.querySelectorAll('button').length; box.replaceChildren(); let b = null;
  words.forEach((w, i) => { const t = w.text.replace(/\s+/g, ' '); if (b && !/^\s/.test(t)) { b.textContent += t.trim(); return; } b = make('button', '', t.trim() || '·'); b.type = 'button'; b.dataset.i = i; b.title = 'Go back to here'; b.onclick = () => { stop(); words = words.slice(0, i + 1); update(); }; box.append(b); });
  if (!done()) { const c = make('span', 'caret'); c.setAttribute('aria-hidden', 'true'); box.append(c); }
  const all = box.querySelectorAll('button'); if (!still && all.length > had) animate(all[all.length - 1], { opacity: [0, 1], filter: ['blur(12px)', 'blur(0px)'], y: ['.3em', '0em'] }, { duration: .6, ease: EASE });
}
function offer(chosen = false) {
  const box = $('#next'); if (done()) { const j = judge(text()); $('#ask').textContent = 'That’s a whole line.'; box.replaceChildren(make('span', 'said', j.fresh ? 'It isn’t in the lines TinyGPT learned from. The two of you made it up.' : j.fits ? 'This one follows the pattern it learned.' : 'It wandered off the pattern it learned. Happens when it’s set to wild.')); return; }
  $('#ask').textContent = 'What comes next?'; const c = choices(model, ids(), heat()); box.replaceChildren(...c.map(o => { const b = make('button', '', o.text.trim()); b.type = 'button'; b.append(make('small', '', o.p > .995 ? 'sure' : `${Math.max(1, Math.round(o.p * 100))}%`)); b.onclick = () => { const kb = document.activeElement === b; stop(); add(o); if (kb) ($('#next button') ?? $('#fresh')).focus({ preventScroll: true }); }; return b; }));
  if (!still && !chosen) animate(box.children, { opacity: [0, 1], y: [12, 0] }, { duration: .4, delay: stagger(.02), ease: EASE });
}
function update() { drawLine(); look(); offer(); follow(); }
function add(o) { words.push({ ids: o.ids, text: o.text }); update(); }
function start(t) { words = []; const b = model.bpe; (t.match(/\s*\S+/g) ?? []).forEach(w => words.push({ ids: b.encode(w), text: w })); update(); }
function stop() { run++; touched = true; $('#finish').textContent = 'Finish it for me'; }
/** Writes to the end of the line, sampling from the model each time. */
async function write(pace, random = Math.random) {
  const me = ++run; while (!done() && ids().length < 30) { const list = choices(model, ids(), heat(), 40); let r = random() * list.reduce((t, c) => t + c.p, 0); const o = list.find(c => (r -= c.p) <= 0) ?? list[0]; if (!o) return false;
    const b = [...$('#next').children].find(x => x.firstChild?.data === o.text.trim()); if (b && !still) { b.style.background = '#fff'; b.style.color = '#0c1d45'; await sleep(pace * .3); if (me !== run) return false; } add(o); await sleep(still ? 0 : pace); if (me !== run) return false; }
  return true;
}
/** Until someone touches it, the page writes by itself. */
async function idle() { let s = 90210; const random = () => (s = s * 16807 % 2147483647) / 2147483647; for (let i = 0; i < 40 && !touched; i++) { while (!seen || document.hidden) { await sleep(500); if (touched) return; } start('the'); await sleep(900); if (touched || !await write(1150, random)) return; await sleep(4200); } }

/* the whole model, one pixel per number */
function picture(data) {
  const all = [], where = []; for (const [name, w] of Object.entries(data.weights)) { where.push([all.length, name]); for (const x of w) all.push(x); } const n = Math.sqrt(all.length), c = $('#weights'), cx = c.getContext('2d'), im = cx.createImageData(n, n), size = [...all].map(Math.abs).sort((a, b) => a - b)[Math.floor(all.length * .985)];
  const lo = [[250, 251, 255], [122, 178, 255], [32, 82, 214], [10, 24, 82]], hi = [[250, 251, 255], [255, 170, 205], [226, 62, 132], [104, 14, 74]];
  all.forEach((x, i) => { const r = x < 0 ? lo : hi, v = Math.min(.999, Math.abs(x) / size) ** .8 * 3, k = Math.floor(v), f = v - k; for (let j = 0; j < 3; j++) im.data[i * 4 + j] = r[k][j] + (r[k + 1][j] - r[k][j]) * f; im.data[i * 4 + 3] = 255; });
  cx.putImageData(im, 0, 0); if (!still) { const rows = im; let shown = 0; cx.clearRect(0, 0, n, n); new IntersectionObserver(([e], o) => { if (!e.isIntersecting) return; o.disconnect(); const go = () => { shown = Math.min(n, shown + 3); cx.putImageData(rows, 0, 0, 0, 0, n, shown); if (shown < n) requestAnimationFrame(go); }; go(); }, { threshold: .25 }).observe(c); }
  const part = { token: 'the word table, which turns each piece into 32 numbers', position: 'the position table, which says where a word sits', qkv: 'attention, which decides what to look back at', out: 'attention, on its way out', expand: 'the thinking step, going in', contract: 'the thinking step, coming out', head: 'the last step, which scores every possible next piece' };
  c.addEventListener('pointermove', e => { const b = c.getBoundingClientRect(), x = Math.floor((e.clientX - b.left) / b.width * n), y = Math.floor((e.clientY - b.top) / b.height * n), i = y * n + x; if (!(i >= 0 && i < all.length)) return; const name = where.findLast(w => w[0] <= i)[1], key = Object.keys(part).find(k => name.includes(k)); $('#read').textContent = `${all[i].toFixed(4).replace('-', '−')}. Part of ${part[key]}.`; });
}
/* a hundred skies */
const cells = Array.from({ length: 100 }, (_, i) => { const b = make('button'); b.type = 'button'; b.disabled = true; b.setAttribute('aria-label', `Line ${i + 1}`); b.onpointerenter = b.onfocus = b.onclick = () => { if (!b.dataset.l) return; cells.forEach(c => c.classList.toggle('sel', c === b)); $('#peek').textContent = b.dataset.l; }; return b; }); $('#grid').append(...cells);
$('#hundred').onclick = async () => {
  const go = $('#hundred'); go.disabled = true; cells.forEach(c => { c.className = ''; c.disabled = true; delete c.dataset.l; }); let fits = 0, fresh = 0;
  for (let i = 0; i < 100; i++) { const l = []; for (let k = 0; k < 24; k++) { l.push(pick(model, l, .8)); if (l.at(-1) === 10) break; } const t = model.bpe.decode(l).trim(), j = judge(t), c = cells[i]; fits += j.fits; fresh += j.fresh; c.dataset.l = t; c.disabled = false; c.setAttribute('aria-label', t); c.style.setProperty('--s', read(t).css); c.className = j.fits ? 'on' : 'on odd'; if (!still) animate(c, { scale: [.5, 1], opacity: [0, 1] }, { type: 'spring', stiffness: 380, damping: 22 }).then(() => { c.style.transform = c.style.opacity = ''; }); $('#peek').textContent = t; $('#tally').replaceChildren(make('b', '', `${fits} of ${i + 1}`), ' follow the pattern. ', make('b', '', String(fresh)), ' are lines it was never shown.'); await sleep(still ? 0 : 18); }
  go.disabled = false; go.textContent = 'Write 100 more'; go.focus({ preventScroll: true });
};
/* pieces */
function pieces() { const t = $('#text').value, l = model.bpe.encode(t); let left = [], out = []; for (const id of l) { left.push(id); const s = model.bpe.decode(left); if (!s.includes('\ufffd')) { out.push(s); left = []; } } if (left.length) out.push('?'); $('#pieces').replaceChildren(...out.map(p => make('span', '', p.replace(/ /g, '·')))); const raw = new TextEncoder().encode(t).length; $('#count').textContent = l.length ? `${l.length} ${l.length === 1 ? 'piece' : 'pieces'} instead of ${raw} letters and spaces. The dot is a space.` : 'Type something.'; }

$('#finish').onclick = async () => { if ($('#finish').textContent === 'Stop') { stop(); return; } stop(); if (done()) start('the'); $('#finish').textContent = 'Stop'; await write(620); if ($('#finish').textContent === 'Stop' && done()) $('#finish').textContent = 'Finish it for me'; };
$('#fresh').onclick = () => { stop(); start('the'); }; $('#heat').oninput = () => { stop(); offer(true); }; $('#own').onsubmit = e => { e.preventDefault(); const t = $('#seed').value.trim(); if (!t) return; stop(); start(t); }; $('#text').oninput = pieces; $('#seed').onfocus = stop;
$('#copy').onclick = async () => { const c = $('#copy code'), t = 'git clone https://github.com/karthik1122-code/tinygpt'; try { await navigator.clipboard.writeText(t); c.textContent = 'Copied'; } catch { getSelection().selectAllChildren(c); return; } setTimeout(() => { c.textContent = t; }, 1600); };
new IntersectionObserver(([e]) => { seen = e.isIntersecting; }).observe($('#write'));
reveal(); arrive();
try {
  const r = await fetch('model.json'); if (!r.ok) throw Error(r.status); const data = await r.json(); model = new GPT(data); for (const b of ['#finish', '#fresh', '#hundred']) $(b).disabled = false; picture(data); pieces();
  if (still) start('the moon'); else { start('the'); idle(); }
} catch (e) { $('#ask').textContent = 'The model didn’t load. Serve this folder over HTTP and reload.'; console.error(e); }
