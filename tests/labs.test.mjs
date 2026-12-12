import assert from 'node:assert/strict';
import { jacobiSVD, reconstruct, olsLine, studentTwoSidedP, centralDiff, descend, SURFACES } from '../static/js/labs.js';

const close = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`);

// SVD: known matrix [[3,0],[0,-2]] -> singular values 3, 2
let r = jacobiSVD([[3, 0], [0, -2]]);
close(r.s[0], 3, 1e-12, 'sv1'); close(r.s[1], 2, 1e-12, 'sv2');

// SVD: random 12x8 reconstructs exactly at full rank, and rank-1 error equals the tail energy
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) - 0.5;
const A = Array.from({ length: 12 }, () => Array.from({ length: 8 }, rnd));
r = jacobiSVD(A);
const full = reconstruct(r, 8);
let maxErr = 0; A.forEach((row, i) => row.forEach((v, j) => { maxErr = Math.max(maxErr, Math.abs(v - full[i][j])); }));
assert.ok(maxErr < 1e-10, `full rank reconstruction error ${maxErr}`);
const k = 3, rec = reconstruct(r, k);
let fro = 0; A.forEach((row, i) => row.forEach((v, j) => { fro += (v - rec[i][j]) ** 2; }));
close(fro, r.s.slice(k).reduce((a, s) => a + s * s, 0), 1e-9, 'Eckart-Young tail energy');
for (let i = 1; i < r.s.length; i++) assert.ok(r.s[i - 1] >= r.s[i], 'sorted');

// Student t: df=10, t=2.228 -> two-sided p ≈ 0.05 ; df=5, t=2.571 -> 0.05 ; t=0 -> 1
close(studentTwoSidedP(2.228, 10), 0.05, 5e-4, 't df10');
close(studentTwoSidedP(2.571, 5), 0.05, 5e-4, 't df5');
close(studentTwoSidedP(0, 7), 1, 1e-12, 't zero');
close(studentTwoSidedP(12.706, 1), 0.05, 5e-4, 't df1');

// OLS: exact line, and a textbook example
let f = olsLine([{ x: 0, y: 1 }, { x: 1, y: 3 }, { x: 2, y: 5 }]);
close(f.slope, 2, 1e-12, 'slope'); close(f.intercept, 1, 1e-12, 'intercept'); close(f.r2, 1, 1e-12, 'r2'); assert.equal(f.p, 0);
f = olsLine([{ x: 1, y: 2 }, { x: 2, y: 4 }, { x: 3, y: 5 }, { x: 4, y: 4 }, { x: 5, y: 5 }]); // classic: slope .6, intercept 2.2
close(f.slope, 0.6, 1e-12, 'slope2'); close(f.intercept, 2.2, 1e-12, 'int2'); close(f.r2, 0.6, 1e-12, 'r2b');
close(f.p, 0.124, 0.002, 'p for t=2.1213, df=3');
assert.equal(olsLine([{ x: 1, y: 1 }]), null);
assert.equal(olsLine([{ x: 1, y: 1 }, { x: 1, y: 2 }]), null);

// central difference
close(centralDiff(Math.sin, 1, 1e-5), Math.cos(1), 1e-9, 'central diff');
assert.ok(Math.abs(centralDiff(Math.sin, 1, 1e-13) - Math.cos(1)) > 1e-4, 'tiny h is worse');

// gradient descent
assert.equal(descend(SURFACES.bowl, SURFACES.bowl.start, 0.1).status, 'converged');
assert.equal(descend(SURFACES.bowl, SURFACES.bowl.start, 0.3).status, 'diverged');
assert.equal(descend(SURFACES.bowl, SURFACES.bowl.start, 0.002).status, 'limit');
console.log('labs tests passed');

// Fourier
{
  const { dft, epicycles, resample } = await import('../static/js/labs.js');
  const N = 64, circle = Array.from({ length: N }, (_, n) => ({ x: 50 * Math.cos(2 * Math.PI * n / N), y: 50 * Math.sin(2 * Math.PI * n / N) }));
  const c = dft(circle);
  assert.ok(Math.abs(c[0].amp - 50) < 1e-9 && c[1].amp < 1e-9, 'a circle needs exactly one coefficient');
  const sq = [];
  for (let i = 0; i < 16; i++) sq.push({ x: -40 + 5 * i, y: -40 });
  for (let i = 0; i < 16; i++) sq.push({ x: 40, y: -40 + 5 * i });
  for (let i = 0; i < 16; i++) sq.push({ x: 40 - 5 * i, y: 40 });
  for (let i = 0; i < 16; i++) sq.push({ x: -40, y: 40 - 5 * i });
  const cs2 = dft(sq);
  let worst = 0;
  for (let n = 0; n < sq.length; n++) { const ch = epicycles(cs2, cs2.length, n / sq.length), p = ch[ch.length - 1]; worst = Math.max(worst, Math.hypot(p.x - sq[n].x, p.y - sq[n].y)); }
  assert.ok(worst < 1e-8, 'full reconstruction matches, worst ' + worst);
  const r = resample(sq.slice(0, 20), 50); assert.equal(r.length, 50);
  console.log('fourier tests passed, worst full-order error', worst.toExponential(1));
}
