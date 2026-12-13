// A plain JavaScript port of tinygpt.py. Each matrix is row-major.
const utf8 = new TextEncoder();
const decoder = new TextDecoder();

export class ByteBPE {
  constructor(merges) {
    this.merges = merges;
    this.vocab = Array.from({ length: 256 }, (_, i) => [i]);
    for (const [a, b] of merges)
      this.vocab.push([...this.vocab[a], ...this.vocab[b]]);
  }
  encode(text) {
    const result = [];
    for (const word of text.match(/ ?[A-Za-z]+|[^A-Za-z]/gu) || []) {
      let ids = [...utf8.encode(word)];
      for (let i = 0; i < this.merges.length && ids.length > 1; i++) {
        const [a, b] = this.merges[i];
        const next = [];
        for (let j = 0; j < ids.length; j++) {
          if (ids[j] === a && ids[j + 1] === b) {
            next.push(256 + i);
            j++;
          } else next.push(ids[j]);
        }
        ids = next;
      }
      result.push(...ids);
    }
    return result;
  }
  decode(ids) {
    return decoder.decode(new Uint8Array(ids.flatMap((id) => this.vocab[id])));
  }
}
function dot(a, b) {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += a[i] * b[i];
  return sum;
}
function mat(A, x) {
  const y = new Float32Array(A.length / x.length);
  for (let i = 0, k = 0; i < y.length; i++) {
    let s = 0;
    for (let j = 0; j < x.length; j++) s += A[k++] * x[j];
    y[i] = s;
  }
  return y;
}
function add(a, b) {
  return a.map((x, i) => x + b[i]);
}
function norm(x) {
  const inv = 1 / Math.sqrt(dot(x, x) / x.length + 1e-5);
  return x.map((v) => v * inv);
}
export function softmax(logits, temperature = 1) {
  const max = Math.max(...logits);
  const exps = Array.from(logits, (x) => Math.exp((x - max) / temperature));
  const sum = exps.reduce((a, b) => a + b, 0);
  return exps.map((x) => x / sum);
}
export class GPT {
  constructor({ meta, weights, merges }) {
    this.meta = meta;
    this.bpe = new ByteBPE(merges);
    this.w = Object.fromEntries(
      Object.entries(weights).map(([k, v]) => [k, Float32Array.from(v)]),
    );
  }
  predict(ids) {
    const { width: d, layers, context } = this.meta;
    const row = (name, i) =>
      this.w[name + ".weight"].subarray(i * d, (i + 1) * d);
    let xs = [10, ...ids]
      .slice(-context)
      .map((id, i) => add(row("token", id), row("position", i)));
    let attention;
    for (let l = 0; l < layers; l++) {
      const linear = (name, x) =>
        mat(this.w["blocks." + l + "." + name + ".weight"], x);
      const qkv = xs.map((x) => linear("qkv", norm(x)));
      xs = xs.map((x, t) => {
        const q = qkv[t].subarray(0, d);
        const scores = qkv
          .slice(0, t + 1)
          .map((z) => dot(q, z.subarray(d, 2 * d)) / Math.sqrt(d));
        attention = softmax(scores);
        const sum = new Float32Array(d);
        for (let i = 0; i <= t; i++)
          for (let j = 0; j < d; j++)
            sum[j] += attention[i] * qkv[i][2 * d + j];
        const h = add(x, linear("out", sum));
        return add(
          h,
          linear(
            "contract",
            linear("expand", norm(h)).map((v) => Math.max(0, v)),
          ),
        );
      });
    }
    return {
      logits: mat(this.w["head.weight"], norm(xs[xs.length - 1])),
      attention,
    };
  }
}
