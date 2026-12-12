/* labs.js: the interactive maths demos on /mathematics and the rose curve on /curiosity.
 * The numerical functions at the top are pure (no DOM) so they can be unit-tested in Node.
 */

/* ============================== pure maths ============================== */

/* One-sided Jacobi SVD of an m x n matrix (array of rows, m >= n).
 * Returns { s, U, V } with s sorted descending; A ≈ U diag(s) Vᵀ. U and V are arrays of rows. */
export function jacobiSVD(A, { maxSweeps = 60, tol = 1e-12 } = {}) {
  const m = A.length, n = A[0].length;
  const U = A.map((r) => r.slice());
  const V = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));
  for (let sweep = 0; sweep < maxSweeps; sweep++) {
    let rotated = false;
    for (let p = 0; p < n - 1; p++) {
      for (let q = p + 1; q < n; q++) {
        let alpha = 0, beta = 0, gamma = 0;
        for (let i = 0; i < m; i++) { alpha += U[i][p] * U[i][p]; beta += U[i][q] * U[i][q]; gamma += U[i][p] * U[i][q]; }
        if (Math.abs(gamma) <= tol * Math.sqrt(alpha * beta) || gamma === 0) continue;
        rotated = true;
        const zeta = (beta - alpha) / (2 * gamma);
        const t = Math.sign(zeta || 1) / (Math.abs(zeta) + Math.sqrt(1 + zeta * zeta));
        const c = 1 / Math.sqrt(1 + t * t), s = c * t;
        for (let i = 0; i < m; i++) { const up = U[i][p], uq = U[i][q]; U[i][p] = c * up - s * uq; U[i][q] = s * up + c * uq; }
        for (let i = 0; i < n; i++) { const vp = V[i][p], vq = V[i][q]; V[i][p] = c * vp - s * vq; V[i][q] = s * vp + c * vq; }
      }
    }
    if (!rotated) break;
  }
  const norms = Array.from({ length: n }, (_, j) => { let x = 0; for (let i = 0; i < m; i++) x += U[i][j] * U[i][j]; return Math.sqrt(x); });
  const order = norms.map((v, j) => j).sort((a, b) => norms[b] - norms[a]);
  const s = order.map((j) => norms[j]);
  const Us = U.map((row) => order.map((j, k) => (norms[j] > 1e-14 ? row[j] / norms[j] : 0)));
  const Vs = V.map((row) => order.map((j) => row[j]));
  return { s, U: Us, V: Vs };
}

/* Rank-k reconstruction from a jacobiSVD result */
export function reconstruct({ s, U, V }, k) {
  const m = U.length, n = V.length;
  const out = Array.from({ length: m }, () => new Array(n).fill(0));
  for (let r = 0; r < Math.min(k, s.length); r++) {
    for (let i = 0; i < m; i++) { const a = s[r] * U[i][r]; for (let j = 0; j < n; j++) out[i][j] += a * V[j][r]; }
  }
  return out;
}

function lgamma(x) {
  const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
  let y = x, tmp = x + 5.5;
  tmp -= (x + 0.5) * Math.log(tmp);
  let ser = 1.000000000190015;
  for (let j = 0; j < 6; j++) ser += c[j] / ++y;
  return -tmp + Math.log((2.5066282746310005 * ser) / x);
}

function betacf(a, b, x) {
  const FPMIN = 1e-300, qab = a + b, qap = a + 1, qam = a - 1;
  let c = 1, d = 1 - (qab * x) / qap;
  if (Math.abs(d) < FPMIN) d = FPMIN;
  d = 1 / d;
  let h = d;
  for (let m = 1; m <= 300; m++) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
    d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d; h *= d * c;
    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
    d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    const del = d * c; h *= del;
    if (Math.abs(del - 1) < 3e-14) break;
  }
  return h;
}

/* Regularized incomplete beta I_x(a, b) */
export function incBeta(x, a, b) {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const bt = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log(1 - x));
  return x < (a + 1) / (a + b + 2) ? (bt * betacf(a, b, x)) / a : 1 - (bt * betacf(b, a, 1 - x)) / b;
}

/* Two-sided p-value for a Student t statistic with df degrees of freedom */
export function studentTwoSidedP(t, df) {
  if (!(df > 0)) return NaN;
  if (!isFinite(t)) return 0;
  return incBeta(df / (df + t * t), df / 2, 0.5);
}

/* Ordinary least squares y = a + b x via the normal equations for one predictor.
 * Returns slope, intercept, r2 and the two-sided p-value for the slope (needs n >= 3). */
export function olsLine(pts) {
  const n = pts.length;
  if (n < 2) return null;
  const mx = pts.reduce((s, p) => s + p.x, 0) / n, my = pts.reduce((s, p) => s + p.y, 0) / n;
  let sxx = 0, sxy = 0, syy = 0;
  for (const p of pts) { sxx += (p.x - mx) ** 2; sxy += (p.x - mx) * (p.y - my); syy += (p.y - my) ** 2; }
  if (sxx === 0) return null;
  const slope = sxy / sxx, intercept = my - slope * mx;
  let sse = 0;
  for (const p of pts) sse += (p.y - (intercept + slope * p.x)) ** 2;
  const r2 = syy === 0 ? 1 : 1 - sse / syy;
  let p = null;
  if (n >= 3) {
    const se = Math.sqrt(sse / (n - 2) / sxx);
    p = se === 0 ? 0 : studentTwoSidedP(slope / se, n - 2);
  }
  return { slope, intercept, r2, p, n };
}

export const centralDiff = (f, x, h) => (f(x + h) - f(x - h)) / (2 * h);

/* Gradient descent on a 2D surface; stops on convergence, blow-up or maxSteps. */
export function descend(surface, start, lr, maxSteps = 400) {
  let { x, y } = start;
  const path = [{ x, y }];
  let status = 'running';
  for (let i = 0; i < maxSteps; i++) {
    const [gx, gy] = surface.grad(x, y);
    if (Math.hypot(gx, gy) < 1e-4) { status = 'converged'; break; }
    x -= lr * gx; y -= lr * gy;
    if (!isFinite(x) || !isFinite(y) || Math.abs(x) > 1e6 || Math.abs(y) > 1e6) { status = 'diverged'; break; }
    path.push({ x, y });
  }
  if (status === 'running') status = 'limit';
  return { path, status };
}

export const SURFACES = {
  bowl: {
    f: (x, y) => 0.5 * (x * x + 8 * y * y),
    grad: (x, y) => [x, 8 * y],
    x: [-3, 3], y: [-1.82, 1.82], start: { x: -2.5, y: 1.4 }, min: { x: 0, y: 0 },
  },
  banana: {
    f: (x, y) => (1 - x) ** 2 + 5 * (y - x * x) ** 2,
    grad: (x, y) => [-2 * (1 - x) - 20 * x * (y - x * x), 10 * (y - x * x)],
    x: [-2, 2], y: [-0.4, 2.03], start: { x: -1.2, y: 1.6 }, min: { x: 1, y: 1 },
  },
};

const gcd = (a, b) => (b ? gcd(b, a % b) : a);

/* ============================== DOM helpers ============================== */

const $ = (id) => document.getElementById(id);
const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#888';
const fmt = (v, d = 3) => ((Math.abs(v) < 1e-3 && v !== 0) || Math.abs(v) >= 1e4 ? v.toExponential(1) : v.toFixed(d));

let resolver;
function rgbOf(color) {
  resolver = resolver || document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  resolver.canvas.width = resolver.canvas.height = 1;
  resolver.clearRect(0, 0, 1, 1);
  resolver.fillStyle = '#000';
  resolver.fillStyle = color;
  resolver.fillRect(0, 0, 1, 1);
  const d = resolver.getImageData(0, 0, 1, 1).data;
  return [d[0], d[1], d[2]];
}

/* Make a canvas sharp on high-density screens while keeping its logical size. */
function sharp(canvas) {
  const W = canvas.width, H = canvas.height, dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, W, H };
}

function pointerPos(canvas, e, W, H) {
  const r = canvas.getBoundingClientRect();
  return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
}

const emit = (id) => window.dispatchEvent(new CustomEvent('au:quest', { detail: { id } }));
const redraws = [];
const later = (fn) => { redraws.push(fn); fn(); };

/* ============================== SVD demo ============================== */

/* Discrete Fourier transform of a closed path of complex points {x, y}.
 * Returns coefficients sorted by amplitude (largest first): { freq, re, im, amp, phase }.
 * Reconstruction: z(t) = (1/N) * sum c_k * e^(i*2*pi*freq*t), t in [0, 1). */
export function dft(pts) {
  const N = pts.length, out = [];
  for (let k = 0; k < N; k++) {
    const freq = k > N / 2 ? k - N : k;
    let re = 0, im = 0;
    for (let n = 0; n < N; n++) {
      const a = (-2 * Math.PI * freq * n) / N, c = Math.cos(a), sn = Math.sin(a);
      re += pts[n].x * c - pts[n].y * sn;
      im += pts[n].x * sn + pts[n].y * c;
    }
    re /= N; im /= N;
    out.push({ freq, re, im, amp: Math.hypot(re, im), phase: Math.atan2(im, re) });
  }
  return out.sort((a, b) => b.amp - a.amp);
}

/* Sum of the first `m` epicycles at time t in [0, 1). Returns the chain of centres, ending at the pen. */
export function epicycles(coefs, m, t) {
  let x = 0, y = 0; const chain = [{ x, y }];
  for (let i = 0; i < Math.min(m, coefs.length); i++) {
    const c = coefs[i], a = 2 * Math.PI * c.freq * t;
    x += c.re * Math.cos(a) - c.im * Math.sin(a);
    y += c.re * Math.sin(a) + c.im * Math.cos(a);
    chain.push({ x, y });
  }
  return chain;
}

/* Resample a drawn polyline to n points, evenly spaced along its length (closing it first). */
export function resample(poly, n = 128) {
  const p = poly.concat([poly[0]]), seg = [0];
  for (let i = 1; i < p.length; i++) seg.push(seg[i - 1] + Math.hypot(p[i].x - p[i - 1].x, p[i].y - p[i - 1].y));
  const total = seg[seg.length - 1], out = []; let j = 1;
  if (!total) return Array.from({ length: n }, () => ({ ...poly[0] }));
  for (let i = 0; i < n; i++) {
    const d = (i / n) * total;
    while (j < seg.length - 1 && seg[j] < d) j++;
    const u = (d - seg[j - 1]) / ((seg[j] - seg[j - 1]) || 1);
    out.push({ x: p[j - 1].x + (p[j].x - p[j - 1].x) * u, y: p[j - 1].y + (p[j].y - p[j - 1].y) * u });
  }
  return out;
}

export function sampleImage(n = 32) {
  const A = [];
  for (let i = 0; i < n; i++) {
    const row = [];
    for (let j = 0; j < n; j++) {
      const x = j / (n - 1), y = i / (n - 1);
      let v = 0.15 + 0.35 * x;                                        // soft gradient
      v += 0.45 * Math.exp(-(((x - 0.35) ** 2 + (y - 0.4) ** 2) / 0.02)); // bright blob
      if (Math.abs(x - y) < 0.045) v += 0.3;                          // diagonal line
      if (y > 0.78) v += 0.12 * Math.sin(x * 22);                      // ripples
      if (Math.abs(Math.hypot(x - 0.72, y - 0.32) - 0.17) < 0.03) v += 0.35; // ring
      row.push(Math.min(1, Math.max(0, v)));
    }
    A.push(row);
  }
  return A;
}

function paintGray(canvas, M) {
  const n = M.length, ctx = canvas.getContext('2d'), img = ctx.createImageData(n, n);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const g = Math.round(255 * Math.min(1, Math.max(0, M[i][j]))), k = (i * n + j) * 4;
    img.data[k] = img.data[k + 1] = img.data[k + 2] = g; img.data[k + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
}

function initSVD() {
  const kIn = $('svd-k'); if (!kIn) return;
  const orig = $('svd-orig'), recon = $('svd-recon'), spec = sharp($('svd-spectrum'));
  let A = sampleImage(), svd = jacobiSVD(A);

  function draw() {
    const k = +kIn.value, n = A.length;
    $('svd-k-out').textContent = k;
    $('svd-cap').textContent = `Rebuilt with rank ${k}`;
    paintGray(orig, A);
    paintGray(recon, reconstruct(svd, k));
    const total = svd.s.reduce((a, v) => a + v * v, 0), kept = svd.s.slice(0, k).reduce((a, v) => a + v * v, 0);
    const stored = k * (2 * n + 1);
    $('svd-readout').textContent = `Rank ${k} keeps ${(100 * kept / total).toFixed(1)}% of the energy (sum of squared singular values) and stores ${stored} numbers instead of ${n * n}${stored >= n * n ? ', so no saving at this rank' : ''}.`;
    const { ctx, W, H } = spec, max = svd.s[0] || 1, bw = W / svd.s.length;
    ctx.clearRect(0, 0, W, H);
    svd.s.forEach((v, i) => {
      const h = (v / max) * (H - 18);
      ctx.fillStyle = i < k ? css('--accent') : css('--line');
      ctx.fillRect(i * bw + 2, H - 14 - h, bw - 4, h);
    });
    ctx.fillStyle = css('--text-muted'); ctx.font = '11px ui-monospace, monospace';
    ctx.fillText('singular values, largest first', 2, H - 2);
  }

  kIn.addEventListener('input', () => {
    draw();
    const k = +kIn.value, tot = svd.s.reduce((a, v) => a + v * v, 0), kept = svd.s.slice(0, k).reduce((a, v) => a + v * v, 0);
    if (k <= 12 && kept / tot >= 0.99) emit('rank');
  });
  $('svd-reset').addEventListener('click', () => { A = sampleImage(); svd = jacobiSVD(A); draw(); });
  $('svd-upload').addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0]; if (!file) return;
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas'); c.width = c.height = 32;
      const cx = c.getContext('2d', { willReadFrequently: true }), s = Math.min(img.width, img.height);
      cx.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 32, 32); // centre crop
      const d = cx.getImageData(0, 0, 32, 32).data;
      A = Array.from({ length: 32 }, (_, i) => Array.from({ length: 32 }, (_, j) => { const k = (i * 32 + j) * 4; return (0.299 * d[k] + 0.587 * d[k + 1] + 0.114 * d[k + 2]) / 255; }));
      svd = jacobiSVD(A); draw(); URL.revokeObjectURL(url);
    };
    img.onerror = () => { $('svd-readout').textContent = 'That file could not be read as an image.'; URL.revokeObjectURL(url); };
    img.src = url;
  });
  later(draw);
}

/* ============================== OLS demo ============================== */

function initOLS() {
  const canvas = $('ols-canvas'); if (!canvas) return;
  const { ctx, W, H } = sharp(canvas), pad = { l: 40, r: 14, t: 14, b: 30 };
  const X = (x) => pad.l + (x / 10) * (W - pad.l - pad.r), Y = (y) => H - pad.b - (y / 10) * (H - pad.t - pad.b);
  const invX = (px) => ((px - pad.l) / (W - pad.l - pad.r)) * 10, invY = (py) => ((H - pad.b - py) / (H - pad.t - pad.b)) * 10;
  const clamp10 = (v) => Math.min(10, Math.max(0, v));
  const start = () => { // synthetic: y = 1.5 + 0.7x with fixed wobble, so every load looks the same
    const wob = [0.6, -0.9, 0.4, 0.8, -0.5, -0.3, 0.9, -0.7, 0.2, 0.5, -0.6, 0.3];
    return wob.map((w, i) => ({ x: 0.6 + i * 0.78, y: clamp10(1.5 + 0.7 * (0.6 + i * 0.78) + w) }));
  };
  let pts = start(), drag = -1;

  function draw() {
    ctx.clearRect(0, 0, W, H);
    ctx.strokeStyle = css('--line'); ctx.fillStyle = css('--text-muted'); ctx.font = '11px ui-monospace, monospace'; ctx.lineWidth = 1;
    for (let v = 0; v <= 10; v += 2) {
      ctx.beginPath(); ctx.moveTo(X(0), Y(v)); ctx.lineTo(X(10), Y(v)); ctx.stroke();
      ctx.fillText(v, 14, Y(v) + 4); ctx.fillText(v, X(v) - 3, H - 10);
    }
    const fit = olsLine(pts);
    if (fit) {
      ctx.strokeStyle = css('--accent'); ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(X(0), Y(fit.intercept)); ctx.lineTo(X(10), Y(fit.intercept + 10 * fit.slope)); ctx.stroke();
    }
    pts.forEach((p, i) => {
      ctx.beginPath(); ctx.arc(X(p.x), Y(p.y), i === drag ? 8 : 6, 0, Math.PI * 2);
      ctx.fillStyle = css('--text'); ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = css('--accent'); ctx.stroke();
    });
    $('ols-readout').textContent = fit
      ? `y = ${fit.intercept.toFixed(2)} + ${fit.slope.toFixed(3)}·x   ·   R² = ${fit.r2.toFixed(3)}   ·   ${fit.p === null ? 'p-value needs 3+ points' : 'slope p-value = ' + (fit.p < 0.0001 ? '< 0.0001' : fit.p.toFixed(4))}   ·   n = ${fit.n}`
      : 'Add at least two points at different x values.';
  }

  const near = (m) => { let best = -1, bd = 16; pts.forEach((p, i) => { const d = Math.hypot(X(p.x) - m.x, Y(p.y) - m.y); if (d < bd) { bd = d; best = i; } }); return best; };
  canvas.addEventListener('pointerdown', (e) => {
    const m = pointerPos(canvas, e, W, H), i = near(m);
    if (i >= 0) { drag = i; canvas.setPointerCapture(e.pointerId); }
    else if (m.x > pad.l && m.x < W - pad.r && m.y > pad.t && m.y < H - pad.b && pts.length < 60) pts.push({ x: invX(m.x), y: invY(m.y) });
    draw();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (drag < 0) return;
    const m = pointerPos(canvas, e, W, H); pts[drag] = { x: clamp10(invX(m.x)), y: clamp10(invY(m.y)) }; draw();
  });
  const end = () => { drag = -1; draw(); };
  canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);

  $('ols-add').addEventListener('click', () => { if (pts.length < 60) pts.push({ x: 1 + Math.random() * 8, y: 1 + Math.random() * 8 }); draw(); });
  $('ols-outlier').addEventListener('click', () => { pts.push({ x: 9.4, y: 0.6 }); draw(); emit('outlier'); });
  $('ols-remove').addEventListener('click', () => { if (pts.length > 2) pts.pop(); draw(); });
  $('ols-reset').addEventListener('click', () => { pts = start(); draw(); });
  later(draw);
}

/* ============================== Gradient descent demo ============================== */

function initGD() {
  const canvas = $('gd-canvas'); if (!canvas) return;
  const { ctx, W, H } = sharp(canvas);
  const heat = document.createElement('canvas'); heat.width = 140; heat.height = 85;
  let surfKey = 'bowl', startPt = { ...SURFACES.bowl.start }, shown = 0, raf = 0, run = null;
  const reduced = () => (window.AU && window.AU.reduced) || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const lr = () => Math.pow(10, +$('gd-lr').value);
  const S = () => SURFACES[surfKey];
  const X = (x) => ((x - S().x[0]) / (S().x[1] - S().x[0])) * W, Y = (y) => H - ((y - S().y[0]) / (S().y[1] - S().y[0])) * H;
  const invX = (px) => S().x[0] + (px / W) * (S().x[1] - S().x[0]), invY = (py) => S().y[0] + ((H - py) / H) * (S().y[1] - S().y[0]);

  function paintHeat() {
    const s = S(), hc = heat.getContext('2d'), img = hc.createImageData(heat.width, heat.height);
    const lo = rgbOf(css('--bg')), hi = rgbOf(css('--accent'));
    const vals = []; let max = 0;
    for (let j = 0; j < heat.height; j++) for (let i = 0; i < heat.width; i++) {
      const v = Math.log1p(s.f(s.x[0] + (i / (heat.width - 1)) * (s.x[1] - s.x[0]), s.y[1] - (j / (heat.height - 1)) * (s.y[1] - s.y[0])));
      vals.push(v); if (v > max) max = v;
    }
    vals.forEach((v, k) => {
      const t = 1 - Math.pow(v / max, 0.7); // dark far from the minimum, bright near it
      for (let c = 0; c < 3; c++) img.data[k * 4 + c] = lo[c] + (hi[c] - lo[c]) * t * 0.85;
      img.data[k * 4 + 3] = 255;
    });
    hc.putImageData(img, 0, 0);
  }

  function readout() {
    if (!run) return;
    const last = run.path[Math.min(shown, run.path.length - 1)], s = S();
    const done = shown >= run.path.length - 1;
    const verdict = !done ? 'running…' : { converged: 'converged to the minimum', diverged: 'diverged: the step size is too large', limit: 'still moving after 400 steps: the step size is small for this surface' }[run.status];
    $('gd-readout').textContent = `Learning rate ${lr().toFixed(lr() < 0.01 ? 4 : 3)} · step ${Math.min(shown, run.path.length - 1)} · loss ${isFinite(s.f(last.x, last.y)) ? fmt(s.f(last.x, last.y)) : '∞'} · ${verdict}`;
  }

  function draw() {
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(heat, 0, 0, W, H);
    const s = S();
    ctx.fillStyle = css('--text'); ctx.beginPath(); ctx.arc(X(s.min.x), Y(s.min.y), 5, 0, Math.PI * 2); ctx.fill();
    if (run) {
      ctx.strokeStyle = css('--text'); ctx.lineWidth = 1.8; ctx.beginPath();
      run.path.slice(0, shown + 1).forEach((p, i) => { const px = Math.max(-50, Math.min(W + 50, X(p.x))), py = Math.max(-50, Math.min(H + 50, Y(p.y))); i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); });
      ctx.stroke();
    }
    ctx.fillStyle = css('--accent'); ctx.strokeStyle = css('--bg'); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(X(startPt.x), Y(startPt.y), 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }

  function go() {
    cancelAnimationFrame(raf);
    run = descend(S(), startPt, lr());
    if (run.status === 'diverged') emit('diverge');
    shown = reduced() ? run.path.length - 1 : 0;
    const tick = () => {
      shown = Math.min(run.path.length - 1, shown + 2);
      draw(); readout();
      if (shown < run.path.length - 1) raf = requestAnimationFrame(tick);
    };
    tick();
  }

  $('gd-lr').addEventListener('input', () => { $('gd-lr-out').textContent = lr().toFixed(lr() < 0.01 ? 4 : 2); go(); });
  $('gd-surface').addEventListener('change', (e) => { surfKey = e.target.value; startPt = { ...S().start }; paintHeat(); go(); });
  $('gd-run').addEventListener('click', go);
  $('gd-reset').addEventListener('click', () => { startPt = { ...S().start }; $('gd-lr').value = -1; $('gd-lr-out').textContent = '0.10'; go(); });
  canvas.addEventListener('pointerdown', (e) => { const m = pointerPos(canvas, e, W, H); startPt = { x: invX(m.x), y: invY(m.y) }; go(); });
  $('gd-lr-out').textContent = lr().toFixed(2);
  later(() => { paintHeat(); if (run) { draw(); readout(); } else go(); });
}

/* ============================== Central difference demo ============================== */

function initCD() {
  const canvas = $('cd-canvas'); if (!canvas) return;
  const { ctx, W, H } = sharp(canvas), pad = { l: 46, r: 14, t: 14, b: 34 };
  const FN = { sin: { f: Math.sin, d: Math.cos(1) }, exp: { f: Math.exp, d: Math.E } };
  const errAt = (key, e) => Math.abs(centralDiff(FN[key].f, 1, Math.pow(10, -e)) - FN[key].d);
  const X = (e) => pad.l + ((e - 1) / 12) * (W - pad.l - pad.r), Y = (le) => pad.t + ((0 - le) / 16) * (H - pad.t - pad.b);

  function draw() {
    const key = $('cd-fn').value, sel = +$('cd-exp').value;
    ctx.clearRect(0, 0, W, H);
    ctx.font = '11px ui-monospace, monospace'; ctx.lineWidth = 1;
    for (let le = 0; le >= -16; le -= 4) { ctx.strokeStyle = css('--line'); ctx.beginPath(); ctx.moveTo(pad.l, Y(le)); ctx.lineTo(W - pad.r, Y(le)); ctx.stroke(); ctx.fillStyle = css('--text-muted'); ctx.fillText(`1e${le}`, 4, Y(le) + 4); }
    for (let e = 1; e <= 13; e += 2) { ctx.fillStyle = css('--text-muted'); ctx.fillText(`1e-${e}`, X(e) - 14, H - 14); }
    ctx.fillStyle = css('--text-muted'); ctx.fillText('step size h →', W / 2 - 30, H - 1);
    const pts = Array.from({ length: 13 }, (_, i) => ({ e: i + 1, le: Math.max(-16, Math.log10(Math.max(errAt(key, i + 1), 1e-17))) }));
    ctx.strokeStyle = css('--accent'); ctx.lineWidth = 2; ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(X(p.e), Y(p.le)) : ctx.moveTo(X(p.e), Y(p.le)))); ctx.stroke();
    pts.forEach((p) => { ctx.beginPath(); ctx.arc(X(p.e), Y(p.le), p.e === sel ? 7 : 3.5, 0, Math.PI * 2); ctx.fillStyle = p.e === sel ? css('--text') : css('--accent'); ctx.fill(); });
    const best = pts.reduce((a, b) => (b.le < a.le ? b : a));
    const h = Math.pow(10, -sel), approx = centralDiff(FN[key].f, 1, h), err = errAt(key, sel);
    $('cd-exp-out').textContent = sel;
    $('cd-readout').textContent = `h = 1e-${sel} · estimate ${approx.toPrecision(12)} · true ${FN[key].d.toPrecision(12)} · error ${err === 0 ? '0' : err.toExponential(1)}. On this chart the smallest error is at h = 1e-${best.e}.`;
  }
  $('cd-fn').addEventListener('change', draw);
  $('cd-exp').addEventListener('input', draw);
  later(draw);
}

/* ============================== Rose curve ============================== */

function initRose() {
  const canvas = $('rose-canvas'); if (!canvas) return;
  const { ctx, W, H } = sharp(canvas);
  function draw() {
    const n = +$('rose-n').value, d = +$('rose-d').value, g = gcd(n, d), rn = n / g, rd = d / g, k = n / d;
    $('rose-n-out').textContent = n; $('rose-d-out').textContent = d;
    ctx.clearRect(0, 0, W, H);
    const R = Math.min(W, H) * 0.44, cx = W / 2, cy = H / 2, steps = 1600 * rd;
    ctx.strokeStyle = css('--line'); ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.moveTo(cx - R, cy); ctx.lineTo(cx + R, cy); ctx.moveTo(cx, cy - R); ctx.lineTo(cx, cy + R); ctx.stroke();
    ctx.strokeStyle = css('--accent'); ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const th = (i / steps) * 2 * Math.PI * rd, r = Math.cos(k * th) * R;
      const x = cx + r * Math.cos(th), y = cy - r * Math.sin(th);
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
    ctx.stroke();
    $('rose-readout').textContent = rd === 1
      ? `k = ${rn}: ${rn % 2 ? rn : 2 * rn} petals (odd k gives k petals, even k gives 2k).`
      : `k = ${rn}/${rd}${g > 1 ? ` (reduced from ${n}/${d})` : ''}: the curve is traced over θ from 0 to ${rd}·2π.`;
  }
  const check = () => { draw(); if (+$('rose-n').value === 7 && +$('rose-d').value === 1) emit('rose'); };
  $('rose-n').addEventListener('input', check);
  $('rose-d').addEventListener('input', check);
  later(draw);
}

function initFourier() {
  const canvas = $('ft-canvas'); if (!canvas) return;
  const { ctx, W, H } = sharp(canvas);
  const N = 128;
  let stroke = [], coefs = null, t = 0, raf = 0, drawing = false, trail = [];
  const reduce = document.documentElement.classList.contains('reduced-motion');
  const slider = $('ft-count'), out = $('ft-count-out'), note = $('ft-readout');
  const pos = (e) => { const r = canvas.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H }; };

  const heart = () => Array.from({ length: 220 }, (_, i) => { const a = (i / 220) * 2 * Math.PI; return { x: W / 2 + 16 * Math.pow(Math.sin(a), 3) * (H / 48), y: H / 2 - (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) * (H / 48) + 6 }; });

  function build(poly) {
    stroke = poly;
    const pts = resample(poly, N).map((p) => ({ x: p.x - W / 2, y: p.y - H / 2 }));
    coefs = dft(pts);
    slider.max = coefs.length; slider.value = Math.min(40, coefs.length); trail = []; t = 0;
    note.textContent = '';
    start();
  }
  function frame() {
    const m = +slider.value; out.textContent = m;
    ctx.clearRect(0, 0, W, H);
    ctx.lineWidth = 1.2; ctx.strokeStyle = css('--line-strong'); ctx.beginPath();
    stroke.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); if (!drawing) ctx.closePath(); ctx.stroke();
    if (!coefs) return;
    const chain = epicycles(coefs, m, t).map((p) => ({ x: p.x + W / 2, y: p.y + H / 2 }));
    ctx.strokeStyle = css('--accent-2'); ctx.lineWidth = 1;
    for (let i = 1; i < chain.length; i++) {
      const r = Math.hypot(chain[i].x - chain[i - 1].x, chain[i].y - chain[i - 1].y);
      ctx.globalAlpha = 0.35; ctx.beginPath(); ctx.arc(chain[i - 1].x, chain[i - 1].y, r, 0, 7); ctx.stroke();
      ctx.globalAlpha = 0.9; ctx.beginPath(); ctx.moveTo(chain[i - 1].x, chain[i - 1].y); ctx.lineTo(chain[i].x, chain[i].y); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    const pen = chain[chain.length - 1];
    trail.push(pen); if (trail.length > 260) trail.shift();
    ctx.strokeStyle = css('--accent'); ctx.lineWidth = 2.4; ctx.lineJoin = 'round'; ctx.beginPath();
    trail.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.stroke();
    ctx.fillStyle = css('--accent'); ctx.beginPath(); ctx.arc(pen.x, pen.y, 4, 0, 7); ctx.fill();
    note.textContent = `${m} of ${coefs.length} circles. ${m < 6 ? 'Few circles give a rough blob.' : m > coefs.length * 0.4 ? 'Nearly every detail is back.' : 'Sharp corners need the high-frequency circles.'}`;
    if (!reduce) t = (t + 1 / 600) % 1;
  }
  function loop() { frame(); raf = requestAnimationFrame(loop); }
  function start() { cancelAnimationFrame(raf); if (reduce) { t = 0; trail = []; for (let i = 0; i < 600; i++) { t = i / 600; const c = epicycles(coefs, +slider.value, t); trail.push({ x: c[c.length - 1].x + W / 2, y: c[c.length - 1].y + H / 2 }); } frame(); } else loop(); }

  canvas.addEventListener('pointerdown', (e) => { cancelAnimationFrame(raf); drawing = true; coefs = null; trail = []; stroke = [pos(e)]; canvas.setPointerCapture(e.pointerId); frame(); });
  canvas.addEventListener('pointermove', (e) => { if (!drawing) return; stroke.push(pos(e)); frame(); });
  const finish = () => { if (!drawing) return; drawing = false; if (stroke.length > 8) { build(stroke); emit('fourier'); } else { build(heart()); } };
  canvas.addEventListener('pointerup', finish); canvas.addEventListener('pointercancel', finish);
  slider.addEventListener('input', () => { trail = []; if (reduce) start(); });
  $('ft-heart').addEventListener('click', () => build(heart()));
  later(() => { if (!coefs) build(heart()); });
}

/* ============================== entry ============================== */

export function initLabs() {
  const safe = (fn) => { try { fn(); } catch (err) { console.warn('A demo failed to start', err); } };
  safe(initSVD); safe(initOLS); safe(initGD); safe(initCD); safe(initRose); safe(initFourier);
  window.addEventListener('au:theme', () => redraws.forEach((fn) => safe(fn)));
}
