/* playground.js: the live neural network on the Neuron planet. */
import { makeMLP, makeAdam, adamStep, predict, loss, accuracy, DATASETS } from './nn.js';

const emit = (id) => window.dispatchEvent(new CustomEvent('au:quest', { detail: { id } }));

export function initPlayground(AU) {
  const canvas = document.getElementById('nn-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const $ = (id) => document.getElementById(id);
  const sel = $('nn-data'), runBtn = $('nn-run'), readout = $('nn-readout');
  const reduce = document.documentElement.classList.contains('reduced-motion');
  const GRID = 48, S = canvas.width;
  const cs = () => getComputedStyle(document.documentElement);
  const toPx = (v) => ((v + 1.2) / 2.4) * S;
  const fromPx = (e) => { const r = canvas.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * 2.4 - 1.2, ((e.clientY - r.top) / r.height) * 2.4 - 1.2]; };

  let data = [], net, opt, running = false, steps = 0, raf = 0, dataset = 'spiral', hist = [];
  const reset = () => { net = makeMLP([2, 12, 12, 1], 1 + Math.floor(Math.random() * 1e6)); opt = makeAdam(net); steps = 0; hist = []; draw(); };
  const load = (name) => { dataset = name; data = DATASETS[name](); reset(); };

  function draw() {
    const g = document.createElement('canvas'); g.width = g.height = GRID;
    const gx = g.getContext('2d'), img = gx.createImageData(GRID, GRID);
    const st = cs(), c0 = [168, 188, 168], c1 = [36, 118, 91];
    for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) {
      const p = predict(net, [((i + 0.5) / GRID) * 2.4 - 1.2, ((j + 0.5) / GRID) * 2.4 - 1.2]);
      const k = (j * GRID + i) * 4;
      img.data[k] = 240 * (1 - p) + c1[0] * p * 0.6; img.data[k + 1] = 150 * (1 - p) + 190 * p; img.data[k + 2] = 90 * (1 - p) + 160 * p; img.data[k + 3] = 120;
    }
    gx.putImageData(img, 0, 0);
    ctx.clearRect(0, 0, S, S);
    ctx.imageSmoothingEnabled = true; ctx.drawImage(g, 0, 0, S, S);
    for (const d of data) {
      ctx.beginPath(); ctx.arc(toPx(d.x[0]), toPx(d.x[1]), 5, 0, 6.2832);
      ctx.fillStyle = d.y ? '#24b58a' : '#e89a4a'; ctx.fill();
      ctx.lineWidth = 1.5; ctx.strokeStyle = st.getPropertyValue('--bg').trim() || '#07100D'; ctx.stroke();
    }
    const l = loss(net, data), a = accuracy(net, data);
    readout.textContent = `step ${steps}\nloss ${l.toFixed(3)}\naccuracy ${(a * 100).toFixed(0)}% on ${data.length} points`;
    return a;
  }

  function loop() {
    if (!running) return;
    for (let i = 0; i < 6; i++) { adamStep(net, opt, data, 0.02); steps++; }
    const a = draw();
    if (dataset === 'spiral' && a >= 0.95) emit('spiral');
    raf = requestAnimationFrame(loop);
  }
  const setRun = (on) => {
    running = on; runBtn.textContent = on ? 'Pause' : 'Train';
    runBtn.setAttribute('aria-pressed', String(on));
    cancelAnimationFrame(raf); if (on) raf = requestAnimationFrame(loop);
  };

  runBtn.addEventListener('click', () => { AU.sound && AU.sound.play('tick'); setRun(!running); });
  $('nn-reset').addEventListener('click', () => { setRun(false); reset(); });
  $('nn-clear').addEventListener('click', () => { setRun(false); data = []; reset(); });
  sel.addEventListener('change', () => { setRun(false); load(sel.value); });

  let cls = 1;
  document.querySelectorAll('input[name="nn-class"]').forEach((r) => r.addEventListener('change', () => { cls = Number(r.value); }));
  canvas.addEventListener('pointerdown', (e) => {
    const [x, y] = fromPx(e);
    data.push({ x: [x, y], y: e.shiftKey ? 1 - cls : cls });
    draw();
  });

  window.addEventListener('au:theme', draw);
  load('spiral');
  if (reduce) draw();
}
