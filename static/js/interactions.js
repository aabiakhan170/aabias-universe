/* interactions.js: toast, cursor, satellite helper and Easter eggs, contact form,
   skills constellation, case-study overlay, project filters, card tilt. */

const store = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } },
};

let toastTimer = 0;
export function toast(message, ms = 3600) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = message;
  el.classList.add('is-on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('is-on'), ms);
}

export function initInteractions(AU) {
  initCursor(AU);
  initSatellite(AU);
  initWordEgg(AU);
  initContactForm();
  initSkills();
  initCaseOverlay();
  initFilters();
  initTilt(AU);
}

/* ---------- Custom cursor: a ring that trails the pointer. The real cursor stays. ---------- */
function initCursor(AU) {
  if (AU.reduced || !window.matchMedia('(pointer: fine)').matches) return;
  document.documentElement.classList.add('has-cursor');
  const ring = Object.assign(document.createElement('div'), { className: 'cursor-ring is-hidden' });
  const dot = Object.assign(document.createElement('div'), { className: 'cursor-dot is-hidden' });
  ring.setAttribute('aria-hidden', 'true'); dot.setAttribute('aria-hidden', 'true');
  document.body.append(ring, dot);
  let x = 0, y = 0, rx = 0, ry = 0, raf = 0;
  const loop = () => {
    rx += (x - rx) * 0.18; ry += (y - ry) * 0.18;
    ring.style.transform = `translate3d(${rx}px, ${ry}px, 0)`;
    raf = Math.abs(x - rx) + Math.abs(y - ry) > 0.1 ? requestAnimationFrame(loop) : 0;
  };
  const hoverSel = 'a, button, input, select, textarea, label, summary, [role="button"], .universe-canvas.is-hover';
  window.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    x = e.clientX; y = e.clientY;
    dot.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    ring.classList.remove('is-hidden'); dot.classList.remove('is-hidden');
    ring.classList.toggle('is-hover', !!(e.target.closest && e.target.closest(hoverSel)));
    if (!raf) raf = requestAnimationFrame(loop);
  }, { passive: true });
  window.addEventListener('pointerdown', () => ring.classList.add('is-down'));
  window.addEventListener('pointerup', () => ring.classList.remove('is-down'));
  document.addEventListener('pointerleave', () => { ring.classList.add('is-hidden'); dot.classList.add('is-hidden'); });
}

/* ---------- Satellite: occasional hints, and the secret planet (click it five times) ---------- */
const HINTS = {
  home: ['Drag to rotate the solar system. Click a planet to fly in.', 'Press 1 to 6 to jump straight to a planet.', 'Hover a planet to read what it holds.'],
  about: ['Scroll down for education, experience and the personal statement.'],
  mathematics: ['The demos are live. Drag the sliders and the points.', 'Try a learning rate that is too large in the gradient demo.'],
  'machine-learning': ['Select a star to see the evidence behind each skill.', 'Press Train on the neural network and watch the boundary bend.'],
  research: ['Open a study card to read the full case study.'],
  projects: ['Filter by type, then open a case study.'],
  contact: ['Write to me here. Every message gets read.'],
};
const GENERIC = 'Press H to head back to the universe.';

function initSatellite(AU) {
  const sat = document.getElementById('satellite');
  const btn = document.getElementById('sat-btn');
  const bubble = document.getElementById('sat-bubble');
  if (!sat || !btn || !bubble) return;
  const pageHints = [...(HINTS[AU.page] || []), GENERIC];
  const pool = () => { const m = AU.progress && AU.progress.nextMission(); return m ? ['Mission: ' + m.title + '. ' + m.hint, ...pageHints] : pageHints; };
  const hints = pageHints;
  let idx = 0, hideTimer = 0, clicks = 0, clickTimer = 0;

  const say = (text, ms = 7000) => {
    bubble.textContent = '';
    bubble.append(text + ' ');
    const off = document.createElement('button');
    off.type = 'button'; off.className = 'link-btn'; off.textContent = 'Hide hints';
    off.addEventListener('click', () => { store.set('au-hints', 'off'); hide(); });
    bubble.append(off);
    bubble.hidden = false;
    sat.classList.add('is-talking');
    clearTimeout(hideTimer);
    hideTimer = setTimeout(hide, ms);
  };
  const hide = () => { bubble.hidden = true; sat.classList.remove('is-talking'); };

  btn.addEventListener('click', () => {
    clicks += 1;
    clearTimeout(clickTimer);
    clickTimer = setTimeout(() => { clicks = 0; }, 3000);
    if (clicks >= 5) { clicks = 0; unlockSecret(AU, sat); return; }
    if (clicks === 4) say('One more poke and I will show you something.', 4000);
    else { const p = pool(); say(p[idx++ % p.length]); }
  });

  window.addEventListener('au:quest-done', (e) => {
    sat.classList.add('is-spin'); setTimeout(() => sat.classList.remove('is-spin'), 1100);
    if (store.get('au-hints') !== 'off') say(`Mission complete: ${e.detail.title}. Nice one.`, 5000);
  });

  // Gentle automatic hints: a few per visit, never if the visitor switched them off.
  if (store.get('au-hints') !== 'off' && !AU.reduced) {
    let shown = 0;
    const next = () => {
      if (store.get('au-hints') === 'off' || shown >= 3 || document.hidden) return;
      say(hints[shown++ % hints.length], 6500);
      setTimeout(next, 55000);
    };
    setTimeout(next, AU.page === 'home' ? 14000 : 10000);
  }
}

function unlockSecret(AU, sat) {
  store.set('au-secret', '1');
  sat.classList.add('is-spin');
  setTimeout(() => sat.classList.remove('is-spin'), 1100);
  window.dispatchEvent(new CustomEvent('au:secret'));
  if (AU.page === 'home' && AU.use3d) toast('A hidden seventh planet just appeared. Look near the edge of the system.', 5200);
  else if (AU.page === 'home') toast('You found a secret. The seventh planet is at /curiosity.', 5200);
  else toast('You found a secret. Visit the universe to see what appeared.', 5200);
}

/* ---------- Type "euler" anywhere ---------- */
function initWordEgg() {
  let buf = '';
  document.addEventListener('keydown', (e) => {
    const t = e.target;
    if (e.ctrlKey || e.metaKey || e.altKey || e.key.length !== 1) return;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    buf = (buf + e.key.toLowerCase()).slice(-5);
    if (buf !== 'euler') return;
    buf = '';
    const flash = document.createElement('div');
    flash.className = 'euler-flash';
    flash.setAttribute('role', 'img');
    flash.setAttribute('aria-label', 'e to the i pi plus one equals zero');
    flash.innerHTML = 'e<sup>iπ</sup>&nbsp;+&nbsp;1&nbsp;=&nbsp;0';
    document.body.appendChild(flash);
    setTimeout(() => flash.remove(), 3200);
  });
}

/* ---------- Contact form (posts JSON to the Flask backend) ---------- */
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

function initContactForm() {
  const form = document.getElementById('contact-form');
  if (!form) return;
  const status = document.getElementById('form-status');
  const submit = document.getElementById('contact-submit');
  const fields = ['name', 'email', 'subject', 'message'];

  const setError = (name, msg) => {
    const err = document.getElementById(`err-${name}`);
    const input = form.elements[name];
    if (err) err.textContent = msg || '';
    if (input) {
      input.closest('.field').classList.toggle('has-error', !!msg);
      if (msg) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
    }
  };
  const validate = (d) => {
    const e = {};
    if (d.name.trim().length < 2) e.name = 'Please enter your name (at least 2 characters).';
    if (!EMAIL_RE.test(d.email.trim())) e.email = 'Please enter a valid email address.';
    if (d.message.trim().length < 10) e.message = 'Please write at least 10 characters.';
    return e;
  };
  const report = (msg, kind) => { status.textContent = msg; status.className = `form-status ${kind || ''}`; };

  fields.forEach((f) => form.elements[f].addEventListener('input', () => setError(f, '')));

  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const data = Object.fromEntries(new FormData(form).entries());
    fields.forEach((f) => setError(f, ''));
    const errors = validate(data);
    if (Object.keys(errors).length) {
      Object.entries(errors).forEach(([k, v]) => setError(k, v));
      form.elements[Object.keys(errors)[0]].focus();
      report('Please fix the highlighted fields.', 'is-err');
      return;
    }
    submit.disabled = true; submit.classList.add('is-loading'); report('Sending…');
    try {
      const res = await fetch('/api/contact', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
      });
      const body = await res.json().catch(() => ({}));
      if (res.ok && body.ok) {
        form.reset();
        report(body.message || 'Thank you. Your message has been sent.', 'is-ok');
        toast('Message sent. Thank you!');
      } else {
        const errs = body.errors || {};
        fields.forEach((f) => errs[f] && setError(f, errs[f]));
        report(errs.form || 'Please check the highlighted fields.', 'is-err');
      }
    } catch (e) {
      report('Could not reach the server. Please email me directly.', 'is-err');
    } finally {
      submit.disabled = false; submit.classList.remove('is-loading');
    }
  });
}

/* ---------- Skills constellation ---------- */
function initSkills() {
  const wrap = document.getElementById('constellation');
  const panel = document.getElementById('skill-panel');
  const body = document.getElementById('skill-panel-body');
  if (!wrap || !panel || !body) return;
  const nodes = [...wrap.querySelectorAll('.skill-node')];
  const lines = [...wrap.querySelectorAll('.constellation-lines line')];
  let active = null;

  const clear = () => {
    nodes.forEach((n) => { n.setAttribute('aria-pressed', 'false'); n.classList.remove('is-dim'); });
    lines.forEach((l) => l.classList.remove('is-lit'));
    wrap.classList.remove('has-active');
    panel.hidden = true; body.textContent = '';
    active = null;
  };
  const open = (node) => {
    const id = node.dataset.skill;
    if (active === node) { clear(); return; }
    clear(); active = node;
    const linked = new Set([id]);
    lines.forEach((l) => {
      const hit = l.dataset.a === id || l.dataset.b === id;
      l.classList.toggle('is-lit', hit);
      if (hit) { linked.add(l.dataset.a); linked.add(l.dataset.b); }
    });
    nodes.forEach((n) => { n.setAttribute('aria-pressed', String(n === node)); n.classList.toggle('is-dim', !linked.has(n.dataset.skill)); });
    wrap.classList.add('has-active');
    const card = document.querySelector(`#card-${CSS.escape(id)} .skill-card-inner`);
    if (card) {
      body.replaceChildren(...[...card.children].map((c) => c.cloneNode(true)));
      const h = body.querySelector('h3'); if (h) h.className = 'h3';
    }
    panel.hidden = false;
    panel.focus({ preventScroll: true });
    if (window.innerWidth < 1000) panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };
  nodes.forEach((n) => n.addEventListener('click', () => open(n)));
  document.getElementById('skill-close').addEventListener('click', () => { const n = active; clear(); if (n) n.focus(); });
  panel.addEventListener('keydown', (e) => { if (e.key === 'Escape') { const n = active; clear(); if (n) n.focus(); } });
}

/* ---------- Case studies open in an overlay (full page link stays as the fallback) ---------- */
function initCaseOverlay() {
  const links = [...document.querySelectorAll('a[data-case]')];
  if (!links.length) return;
  let overlay = null, opener = null;

  const close = () => {
    if (!overlay) return;
    const o = overlay; overlay = null;
    o.classList.remove('is-open');
    document.body.classList.remove('has-overlay');
    setTimeout(() => o.remove(), 320);
    document.removeEventListener('keydown', onKey);
    if (opener) opener.focus();
  };
  const onKey = (e) => {
    if (e.key === 'Escape') { close(); return; }
    if (e.key !== 'Tab' || !overlay) return;
    const f = [...overlay.querySelectorAll('a[href], button')].filter((el) => !el.disabled);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };

  links.forEach((a) => a.addEventListener('click', async (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    opener = a;
    const title = a.querySelector('h3')?.textContent || 'Case study';
    const status = a.querySelector('.status')?.textContent || '';
    const summary = a.querySelector('h3 + p')?.textContent || '';
    try {
      const res = await fetch(`${a.getAttribute('href')}?partial=1`, { headers: { Accept: 'text/html' } });
      if (!res.ok) throw new Error(String(res.status));
      const html = await res.text();
      overlay = document.createElement('div');
      overlay.className = 'case-overlay';
      overlay.setAttribute('role', 'dialog'); overlay.setAttribute('aria-modal', 'true'); overlay.setAttribute('aria-label', title);
      overlay.innerHTML = `<div class="case-dialog glass">
        <button class="case-close" type="button" aria-label="Close case study">×</button>
        <header class="case-dialog-head"><p class="eyebrow">Research case study</p><h2 class="h2"></h2><p><span class="status"></span></p><p class="lede"></p></header>
        <div class="case-dialog-body">${html}</div>
        <p class="case-dialog-foot"><a class="btn btn-ghost btn-sm" href="${a.getAttribute('href')}">Open full page</a></p></div>`;
      overlay.querySelector('h2').textContent = title;
      overlay.querySelector('.status').textContent = status;
      overlay.querySelector('.lede').textContent = summary;
      overlay.addEventListener('click', (ev) => { if (ev.target === overlay) close(); });
      overlay.querySelector('.case-close').addEventListener('click', close);
      document.body.append(overlay);
      document.body.classList.add('has-overlay');
      document.addEventListener('keydown', onKey);
      requestAnimationFrame(() => { overlay.classList.add('is-open'); overlay.querySelector('.case-close').focus(); });
    } catch (err) {
      location.assign(a.getAttribute('href'));
    }
  }));
}

/* ---------- Project type filter ---------- */
function initFilters() {
  const bar = document.getElementById('filter-bar');
  const grid = document.getElementById('project-grid');
  if (!bar || !grid) return;
  const empty = document.getElementById('filter-empty');
  bar.addEventListener('click', (e) => {
    const btn = e.target.closest('.filter-btn');
    if (!btn) return;
    bar.querySelectorAll('.filter-btn').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
    const f = btn.dataset.filter;
    let shown = 0;
    grid.querySelectorAll('li[data-type]').forEach((li) => {
      const show = f === 'all' || li.dataset.type === f;
      li.hidden = !show; if (show) { shown += 1; li.classList.add('is-in'); }
    });
    if (empty) empty.hidden = shown > 0;
  });
}

/* ---------- Soft 3D tilt on project cards ---------- */
function initTilt(AU) {
  if (AU.reduced || !window.matchMedia('(hover: hover)').matches) return;
  document.querySelectorAll('.tilt').forEach((card) => {
    card.addEventListener('pointermove', (e) => {
      const r = card.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
      card.classList.add('is-tilting');
      card.style.setProperty('--ry', `${((px - 0.5) * 8).toFixed(2)}deg`);
      card.style.setProperty('--rx', `${((0.5 - py) * 6).toFixed(2)}deg`);
      card.style.setProperty('--gx', `${(px * 100).toFixed(1)}%`);
      card.style.setProperty('--gy', `${(py * 100).toFixed(1)}%`);
    });
    card.addEventListener('pointerleave', () => {
      card.classList.remove('is-tilting');
      card.style.setProperty('--rx', '0deg'); card.style.setProperty('--ry', '0deg');
    });
  });
}
