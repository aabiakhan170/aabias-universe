/* animations.js: tweens (GSAP when available), scroll reveal, header state, counters. */

const easings = {
  linear: (t) => t,
  'power2.in': (t) => t * t,
  'power2.out': (t) => 1 - (1 - t) ** 2,
  'power2.inOut': (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2),
  'power3.out': (t) => 1 - (1 - t) ** 3,
  'power3.inOut': (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2),
};

/**
 * animate({ duration, ease, delay, onUpdate(k), onComplete() }) -> { kill() }
 * Drives k from 0 to 1. Uses GSAP when it loaded, a small rAF loop otherwise.
 * With reduced motion it jumps straight to the end.
 */
export function animate({ duration = 1, ease = 'power3.inOut', delay = 0, onUpdate, onComplete } = {}) {
  const reduced = window.AU && window.AU.reduced;
  if (reduced || duration <= 0) {
    if (onUpdate) onUpdate(1);
    if (onComplete) onComplete();
    return { kill() {} };
  }
  if (window.gsap) {
    const o = { k: 0 };
    const tween = window.gsap.to(o, {
      k: 1, duration, ease, delay,
      onUpdate: () => onUpdate && onUpdate(o.k),
      onComplete: () => onComplete && onComplete(),
    });
    return { kill: () => tween.kill() };
  }
  const fn = easings[ease] || easings['power3.inOut'];
  let raf = 0, dead = false, start = 0;
  const step = (now) => {
    if (dead) return;
    if (!start) start = now + delay * 1000;
    const t = Math.min(1, Math.max(0, (now - start) / (duration * 1000)));
    if (onUpdate) onUpdate(fn(t));
    if (t < 1) raf = requestAnimationFrame(step); else if (onComplete) onComplete();
  };
  raf = requestAnimationFrame(step);
  return { kill() { dead = true; cancelAnimationFrame(raf); } };
}

export function initAnimations(AU) {
  const root = document.documentElement;
  const header = document.getElementById('site-header');
  const bar = document.querySelector('.scroll-progress');

  /* Header blur and the thin scroll-progress line */
  let ticking = false;
  const onScroll = () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      const y = window.scrollY;
      if (header) header.classList.toggle('is-scrolled', y > 8);
      if (bar) {
        const max = document.documentElement.scrollHeight - window.innerHeight;
        bar.style.transform = `scaleX(${max > 0 ? Math.min(1, y / max) : 0})`;
      }
      ticking = false;
    });
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  /* Scroll-triggered reveal. Content is only hidden when this is switched on. */
  const targets = [...document.querySelectorAll('[data-reveal]')];
  const counters = [...document.querySelectorAll('[data-count]')];
  if (AU.reduced || !('IntersectionObserver' in window)) { targets.forEach((el) => el.classList.add('is-in')); return; }
  root.classList.add('reveal-on');
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      e.target.classList.add('is-in');
      io.unobserve(e.target);
      const c = e.target.querySelector('[data-count]');
      if (c) countUp(c);
    });
  }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
  targets.forEach((el) => io.observe(el));
  counters.forEach((c) => { if (!c.closest('[data-reveal]')) countUp(c); });
}

function countUp(el) {
  if (el.dataset.counted) return;
  el.dataset.counted = '1';
  const end = Number(el.dataset.count);
  if (!Number.isFinite(end)) return;
  animate({ duration: 1.4, ease: 'power3.out', onUpdate: (k) => { el.textContent = Math.round(end * k).toLocaleString('en-US'); } });
}
