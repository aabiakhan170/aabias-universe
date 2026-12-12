/* navigation.js: theme, menus, page transitions, keyboard shortcuts, 3D on/off. */

const THEME_KEY = 'au-theme';
const FX_KEY = 'au-fx';

export function initNavigation(AU) {
  const root = document.documentElement;
  const body = document.body;

  /* ---------- Theme ---------- */
  AU.theme = () => (root.dataset.theme === 'light' ? 'light' : 'dark');
  const themeBtn = document.getElementById('theme-toggle');
  const meta = document.querySelector('meta[name="theme-color"]');
  const syncTheme = () => {
    const light = AU.theme() === 'light';
    if (themeBtn) {
      themeBtn.setAttribute('aria-pressed', String(light));
      themeBtn.setAttribute('aria-label', light ? 'Switch to dark mode' : 'Switch to light mode');
    }
    if (meta) meta.setAttribute('content', light ? '#F0F0E8' : '#07100D');
  };
  syncTheme();
  if (themeBtn) {
    themeBtn.addEventListener('click', () => {
      const next = AU.theme() === 'light' ? 'dark' : 'light';
      root.dataset.theme = next;
      try { localStorage.setItem(THEME_KEY, next); } catch (e) { /* private mode */ }
      syncTheme();
      window.dispatchEvent(new CustomEvent('au:theme', { detail: { theme: next } }));
    });
  }

  /* ---------- Mobile menu ---------- */
  const menuBtn = document.getElementById('menu-btn');
  const setMenu = (open) => {
    body.classList.toggle('nav-open', open);
    if (menuBtn) {
      menuBtn.setAttribute('aria-expanded', String(open));
      menuBtn.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    }
  };
  if (menuBtn) menuBtn.addEventListener('click', () => setMenu(!body.classList.contains('nav-open')));
  window.addEventListener('resize', () => { if (window.innerWidth > 900) setMenu(false); });

  /* ---------- Planet menu ---------- */
  const pmBtn = document.getElementById('planet-menu-btn');
  const pm = document.getElementById('planet-menu');
  const setPm = (open) => {
    if (!pm || !pmBtn) return;
    pm.hidden = !open;
    pmBtn.setAttribute('aria-expanded', String(open));
  };
  if (pmBtn && pm) {
    pmBtn.addEventListener('click', (e) => { e.stopPropagation(); setPm(pm.hidden); });
    document.addEventListener('click', (e) => { if (!pm.hidden && !pm.contains(e.target)) setPm(false); });
  }
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (pm && !pm.hidden) { setPm(false); pmBtn.focus(); }
    if (body.classList.contains('nav-open')) { setMenu(false); if (menuBtn) menuBtn.focus(); }
  });

  /* ---------- Page transitions ---------- */
  const curtain = document.createElement('div');
  curtain.className = 'page-curtain';
  curtain.setAttribute('aria-hidden', 'true');
  body.appendChild(curtain);
  AU.curtain = curtain;
  window.addEventListener('pageshow', (e) => { if (e.persisted) curtain.classList.remove('is-on'); });
  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest('a[href]');
    if (!a || a.target === '_blank' || a.hasAttribute('download') || a.hasAttribute('data-case')) return;
    const url = new URL(a.href, location.href);
    if (url.origin !== location.origin || url.pathname === '/download-cv') return;
    if (url.pathname === location.pathname && url.search === location.search) return; // same page or #hash
    if (AU.reduced) return;
    e.preventDefault();
    setMenu(false);
    curtain.classList.add('is-on');
    setTimeout(() => location.assign(url.href), 380);
  });

  /* ---------- Planet shortcuts: 1-6 jump to a planet, H returns to the universe ---------- */
  const planetLinks = [...document.querySelectorAll('#planet-menu a[data-planet]')];
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (document.querySelector('dialog[open]')) return;
    const t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    if (/^[1-6]$/.test(e.key)) {
      const link = planetLinks[Number(e.key) - 1];
      if (!link) return;
      if (AU.page === 'home' && AU.universe) AU.universe.select(link.dataset.planet);
      else link.click();
    } else if (e.key === 'h' || e.key === 'H') {
      if (AU.page === 'home') { if (AU.universe) AU.universe.reset(); }
      else location.assign(`${AU.home}?explore=1`);
    }
  });

  /* ---------- 3D on/off ---------- */
  const fxBtns = [document.getElementById('fx-toggle'), document.getElementById('toggle3d')].filter(Boolean);
  fxBtns.forEach((btn) => {
    const isFooter = btn.id === 'fx-toggle';
    if (!AU.webgl) {
      btn.textContent = isFooter ? '3D effects: unavailable' : '3D unavailable';
      btn.disabled = true;
      return;
    }
    btn.setAttribute('aria-pressed', String(!AU.use3d));
    btn.textContent = isFooter ? `3D effects: ${AU.use3d ? 'on' : 'off'}` : (AU.use3d ? 'Simple view' : '3D view');
    btn.addEventListener('click', () => {
      try { localStorage.setItem(FX_KEY, AU.fx ? 'off' : 'on'); } catch (e) { /* ignore */ }
      location.reload();
    });
  });
}
