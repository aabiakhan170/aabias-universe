/* nn.js: a tiny multilayer perceptron with backpropagation, written from scratch (no libraries).
 * tanh hidden layers, sigmoid output, binary cross-entropy loss, Adam optimiser.
 * Pure functions with no DOM, so they can be unit-tested in Node. */

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const gauss = (rand) => Math.sqrt(-2 * Math.log(rand() + 1e-12)) * Math.cos(2 * Math.PI * rand());

/* sizes e.g. [2, 12, 12, 1]. W[l][j][i] connects input i of layer l to unit j. */
export function makeMLP(sizes = [2, 12, 12, 1], seed = 1) {
  const rand = mulberry32(seed);
  const W = [], b = [];
  for (let l = 0; l < sizes.length - 1; l++) {
    const fanIn = sizes[l], scale = Math.sqrt(1 / fanIn);
    W.push(Array.from({ length: sizes[l + 1] }, () => Array.from({ length: fanIn }, () => gauss(rand) * scale)));
    b.push(new Array(sizes[l + 1]).fill(0));
  }
  return { sizes, W, b };
}

const sigmoid = (z) => 1 / (1 + Math.exp(-z));

/* Returns the activations of every layer; the last entry holds the output probability. */
export function forward(net, x) {
  const acts = [x];
  const L = net.W.length;
  for (let l = 0; l < L; l++) {
    const prev = acts[l], out = new Array(net.W[l].length);
    for (let j = 0; j < out.length; j++) {
      let z = net.b[l][j];
      const w = net.W[l][j];
      for (let i = 0; i < prev.length; i++) z += w[i] * prev[i];
      out[j] = l === L - 1 ? sigmoid(z) : Math.tanh(z);
    }
    acts.push(out);
  }
  return acts;
}

export const predict = (net, x) => { const a = forward(net, x); return a[a.length - 1][0]; };

/* Mean binary cross-entropy over data = [{ x: [x1, x2], y: 0 | 1 }, ...] */
export function loss(net, data) {
  if (!data.length) return 0;
  let s = 0;
  for (const d of data) { const p = Math.min(1 - 1e-12, Math.max(1e-12, predict(net, d.x))); s -= d.y * Math.log(p) + (1 - d.y) * Math.log(1 - p); }
  return s / data.length;
}

export function accuracy(net, data) {
  if (!data.length) return 0;
  let ok = 0;
  for (const d of data) if ((predict(net, d.x) >= 0.5 ? 1 : 0) === d.y) ok++;
  return ok / data.length;
}

/* Backpropagation: gradient of the mean loss with respect to every weight and bias. */
export function gradients(net, data) {
  const L = net.W.length;
  const dW = net.W.map((m) => m.map((row) => new Array(row.length).fill(0)));
  const db = net.b.map((v) => new Array(v.length).fill(0));
  for (const d of data) {
    const acts = forward(net, d.x);
    let delta = [acts[L][0] - d.y];                      // sigmoid + cross-entropy: dL/dz = p - y
    for (let l = L - 1; l >= 0; l--) {
      const prev = acts[l];
      for (let j = 0; j < delta.length; j++) {
        db[l][j] += delta[j];
        for (let i = 0; i < prev.length; i++) dW[l][j][i] += delta[j] * prev[i];
      }
      if (l > 0) {
        const next = new Array(prev.length).fill(0);
        for (let i = 0; i < prev.length; i++) {
          let s = 0;
          for (let j = 0; j < delta.length; j++) s += net.W[l][j][i] * delta[j];
          next[i] = s * (1 - prev[i] * prev[i]);         // tanh'
        }
        delta = next;
      }
    }
  }
  const n = data.length || 1;
  dW.forEach((m) => m.forEach((row) => { for (let i = 0; i < row.length; i++) row[i] /= n; }));
  db.forEach((v) => { for (let i = 0; i < v.length; i++) v[i] /= n; });
  return { dW, db };
}

export function makeAdam(net) {
  const zerosW = () => net.W.map((m) => m.map((r) => new Array(r.length).fill(0)));
  const zerosB = () => net.b.map((v) => new Array(v.length).fill(0));
  return { t: 0, mW: zerosW(), vW: zerosW(), mb: zerosB(), vb: zerosB() };
}

/* One Adam step on the full batch. Returns nothing; the net is updated in place. */
export function adamStep(net, state, data, lr = 0.02, b1 = 0.9, b2 = 0.999, eps = 1e-8) {
  const { dW, db } = gradients(net, data);
  state.t += 1;
  const c1 = 1 - Math.pow(b1, state.t), c2 = 1 - Math.pow(b2, state.t);
  for (let l = 0; l < net.W.length; l++) {
    for (let j = 0; j < net.W[l].length; j++) {
      for (let i = 0; i < net.W[l][j].length; i++) {
        const g = dW[l][j][i];
        const m = (state.mW[l][j][i] = b1 * state.mW[l][j][i] + (1 - b1) * g);
        const v = (state.vW[l][j][i] = b2 * state.vW[l][j][i] + (1 - b2) * g * g);
        net.W[l][j][i] -= (lr * (m / c1)) / (Math.sqrt(v / c2) + eps);
      }
      const g = db[l][j];
      const m = (state.mb[l][j] = b1 * state.mb[l][j] + (1 - b1) * g);
      const v = (state.vb[l][j] = b2 * state.vb[l][j] + (1 - b2) * g * g);
      net.b[l][j] -= (lr * (m / c1)) / (Math.sqrt(v / c2) + eps);
    }
  }
}

/* ---------- Datasets, all inside roughly [-1.1, 1.1] ---------- */
export const DATASETS = {
  moons(n = 160, noise = 0.08, seed = 3) {
    const r = mulberry32(seed), out = [];
    for (let i = 0; i < n; i++) {
      const y = i % 2, t = r() * Math.PI;
      const x1 = y ? 0.55 - Math.cos(t) * 0.8 : Math.cos(t) * 0.8 - 0.25;
      const x2 = y ? 0.25 - Math.sin(t) * 0.8 : Math.sin(t) * 0.8 - 0.25;
      out.push({ x: [x1 + gauss(r) * noise, x2 + gauss(r) * noise], y });
    }
    return out;
  },
  circles(n = 160, noise = 0.05, seed = 4) {
    const r = mulberry32(seed), out = [];
    for (let i = 0; i < n; i++) {
      const y = i % 2, t = r() * 2 * Math.PI, rad = y ? 0.38 : 0.9;
      out.push({ x: [Math.cos(t) * rad + gauss(r) * noise, Math.sin(t) * rad + gauss(r) * noise], y });
    }
    return out;
  },
  xor(n = 160, noise = 0.1, seed = 5) {
    const r = mulberry32(seed), out = [];
    for (let i = 0; i < n; i++) {
      const sx = r() < 0.5 ? -1 : 1, sy = r() < 0.5 ? -1 : 1;
      out.push({ x: [sx * (0.25 + r() * 0.65) + gauss(r) * noise * 0.4, sy * (0.25 + r() * 0.65) + gauss(r) * noise * 0.4], y: sx * sy > 0 ? 1 : 0 });
    }
    return out;
  },
  spiral(n = 200, noise = 0.03, seed = 6) {
    const r = mulberry32(seed), out = [];
    for (let i = 0; i < n; i++) {
      const y = i % 2, k = Math.floor(i / 2) / (n / 2), rad = 0.08 + k * 0.9, ang = k * 3.4 * Math.PI + y * Math.PI;
      out.push({ x: [Math.cos(ang) * rad + gauss(r) * noise, Math.sin(ang) * rad + gauss(r) * noise], y });
    }
    return out;
  },
};
