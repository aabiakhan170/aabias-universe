/* fx.js: the star trail that follows the mouse. Desktop only, off when the visitor prefers reduced motion. */

export function initTrail(AU) {
  if (AU.reduced || AU.coarse || !window.matchMedia('(pointer: fine)').matches) return;
  const canvas = Object.assign(document.createElement('canvas'), { className: 'star-trail' });
  canvas.setAttribute('aria-hidden', 'true');
  document.body.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  let W = 0, H = 0, dpr = 1;
  const resize = () => {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  window.addEventListener('resize', resize);

  let color = '#f0f0e8';
  const readColor = () => { color = getComputedStyle(document.documentElement).getPropertyValue('--accent-2').trim() || '#24765b'; };
  readColor();
  window.addEventListener('au:theme', readColor);

  const stars = [];
  let running = false, last = 0, lx = -1, ly = -1, acc = 0;

  window.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    if (lx >= 0) acc += Math.hypot(e.clientX - lx, e.clientY - ly);
    lx = e.clientX; ly = e.clientY;
    while (acc > 14 && stars.length < 70) {
      acc -= 14;
      stars.push({ x: lx + (Math.random() - 0.5) * 8, y: ly + (Math.random() - 0.5) * 8, vx: (Math.random() - 0.5) * 18, vy: 8 + Math.random() * 18, life: 1, size: 1.6 + Math.random() * 2.4, spin: Math.random() * 3 });
    }
    if (acc > 14) acc = 0;
    if (!running && stars.length) { running = true; last = performance.now(); requestAnimationFrame(tick); }
  }, { passive: true });
  document.addEventListener('pointerleave', () => { lx = -1; }, true);

  function sparkle(x, y, r, a) {
    ctx.globalAlpha = a;
    ctx.beginPath();
    ctx.moveTo(x, y - r); ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.quadraticCurveTo(x, y, x, y + r); ctx.quadraticCurveTo(x, y, x - r, y);
    ctx.quadraticCurveTo(x, y, x, y - r); ctx.fill();
  }

  function tick(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = color;
    for (let i = stars.length - 1; i >= 0; i--) {
      const s = stars[i];
      s.life -= dt / 0.85;
      if (s.life <= 0) { stars.splice(i, 1); continue; }
      s.x += s.vx * dt; s.y += s.vy * dt;
      sparkle(s.x, s.y, s.size * (0.5 + s.life * 0.9), Math.min(1, s.life * 1.3) * 0.9);
    }
    ctx.globalAlpha = 1;
    if (stars.length) requestAnimationFrame(tick); else { running = false; ctx.clearRect(0, 0, W, H); }
  }
}
