import assert from 'node:assert/strict';
import { makeMLP, makeAdam, adamStep, forward, loss, accuracy, gradients, DATASETS } from '../static/js/nn.js';

// 1. Backpropagation agrees with central finite differences (the same check used in the from-scratch project)
{
  const net = makeMLP([2, 5, 4, 1], 11);
  const data = DATASETS.moons(12, 0.05, 2);
  const { dW, db } = gradients(net, data);
  let worst = 0;
  const h = 1e-6;
  for (let l = 0; l < net.W.length; l++) for (let j = 0; j < net.W[l].length; j++) {
    for (let i = 0; i < net.W[l][j].length; i += 2) {
      const w0 = net.W[l][j][i];
      net.W[l][j][i] = w0 + h; const lp = loss(net, data);
      net.W[l][j][i] = w0 - h; const lm = loss(net, data);
      net.W[l][j][i] = w0;
      worst = Math.max(worst, Math.abs((lp - lm) / (2 * h) - dW[l][j][i]));
    }
    const b0 = net.b[l][j];
    net.b[l][j] = b0 + h; const lp = loss(net, data); net.b[l][j] = b0 - h; const lm = loss(net, data); net.b[l][j] = b0;
    worst = Math.max(worst, Math.abs((lp - lm) / (2 * h) - db[l][j]));
  }
  assert.ok(worst < 1e-7, `gradient check worst error ${worst}`);
  console.log('gradient check worst abs error:', worst.toExponential(2));
}

// 2. Output is a probability
const net0 = makeMLP([2, 6, 1], 1);
const o = forward(net0, [0.3, -0.4]); const p = o[o.length - 1][0];
assert.ok(p > 0 && p < 1);

// 3. Learning: how many Adam steps each dataset needs to reach 95% accuracy (full batch, lr 0.02)
for (const [name, steps, want] of [['moons', 400, 0.95], ['circles', 600, 0.95], ['xor', 600, 0.95], ['spiral', 4000, 0.95]]) {
  const data = DATASETS[name]();
  const net = makeMLP([2, 12, 12, 1], 7), st = makeAdam(net);
  const l0 = loss(net, data), a0 = accuracy(net, data);
  let hit = -1;
  for (let s = 1; s <= steps; s++) { adamStep(net, st, data, 0.02); if (hit < 0 && s % 10 === 0 && accuracy(net, data) >= want) hit = s; }
  const l1 = loss(net, data), a1 = accuracy(net, data);
  console.log(name.padEnd(8), `loss ${l0.toFixed(3)} -> ${l1.toFixed(3)}  acc ${(a0 * 100).toFixed(0)}% -> ${(a1 * 100).toFixed(0)}%  reached ${want * 100}% at step ${hit}`);
  assert.ok(l1 < l0, name + ' loss should fall');
  assert.ok(a1 >= want, `${name} should reach ${want} accuracy, got ${a1}`);
}
console.log('nn tests passed');
