/* main.js: entry point. Detects what the device can do, then loads only what's needed.
   The site is fully usable without any of the 3D modules. */
import { initNavigation } from './navigation.js';
import { initAnimations } from './animations.js';
import { initInteractions } from './interactions.js';
import { initSound } from './sound.js';
import { initTrail } from './fx.js';
import { initProgress } from './progress.js';

const AU = (window.AU = window.AU || {});
const root = document.documentElement;

function hasWebGL() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch (e) { return false; }
}

let fxPref = 'on';
try { fxPref = localStorage.getItem('au-fx') || 'on'; } catch (e) { /* storage blocked */ }

AU.reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
AU.coarse = window.matchMedia('(pointer: coarse)').matches;
AU.webgl = hasWebGL() && !(navigator.deviceMemory && navigator.deviceMemory <= 1);
AU.fx = fxPref !== 'off';
AU.use3d = AU.webgl && AU.fx;
if (AU.reduced) root.classList.add('reduced-motion');
root.classList.add(AU.use3d ? 'has-3d' : 'no-3d');

function fallback(reason) {
  if (reason) console.warn('3D disabled, using the simple view:', reason);
  AU.use3d = false;
  root.classList.remove('has-3d');
  root.classList.add('no-3d');
  const loader = document.getElementById('loader');
  if (loader) loader.classList.add('is-gone');
  const hero = document.getElementById('hero');
  if (hero) hero.classList.add('is-ready');
}

initSound(AU);
initNavigation(AU);
initAnimations(AU);
initInteractions(AU);
initTrail(AU);
initProgress(AU);

if (AU.page === 'mathematics' || AU.page === 'curiosity') {
  import('./labs.js').then((m) => m.initLabs(AU)).catch((e) => console.warn('Demos failed to load', e));
}

if (AU.page === 'machine-learning') {
  import('./playground.js').then((m) => m.initPlayground(AU)).catch((e) => console.warn('Playground failed to load', e));
}

if (AU.use3d) {
  if (AU.page === 'home') {
    const loaderEl = document.getElementById('loader');
    if (loaderEl && loaderEl.classList.contains('is-first')) {
      AU.introPromise = import('./intro.js').then((m) => m.startIntro(AU, loaderEl)).catch(() => null);
    }
    import('./universe.js')
      .then((m) => m.initUniverse(AU))
      .catch(fallback);
  } else if (document.querySelector('[data-planet-canvas]')) {
    import('./planets.js')
      .then((m) => m.initPlanetScenes(AU))
      .catch((e) => console.warn('Planet scene unavailable, keeping the CSS planet', e));
  }
} else {
  fallback(null);
}
