/* intro.js: the first-visit loading screen. The artwork fades in, a short mission log types out,
 * and universe.js opens the screen into the 3D scene once everything is built.
 * Skippable (button or Esc). Honours reduced motion. */

const LINES = ['Initialising universe', 'Calibrating orbits', 'Locating six planets'];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export function startIntro(AU, loader) {
  const art = document.getElementById('intro-art');
  const log = document.getElementById('intro-log');
  const skipBtn = document.getElementById('intro-skip');
  const reduced = AU.reduced;
  let skipped = false;
  let resolveSkip;
  const skipPromise = new Promise((r) => { resolveSkip = r; });

  const skip = () => { if (skipped) return; skipped = true; resolveSkip(); };
  if (skipBtn) skipBtn.addEventListener('click', skip);
  const onKey = (e) => { if (e.key === 'Escape') skip(); };
  window.addEventListener('keydown', onKey);

  if (art) {
    const show = () => art.classList.add('is-in');
    if (art.complete && art.naturalWidth) show();
    else { art.addEventListener('load', show, { once: true }); art.addEventListener('error', show, { once: true }); }
  }

  async function typeLine(text) {
    const li = document.createElement('li');
    log.appendChild(li);
    const mark = '› ';
    if (reduced || skipped) { li.textContent = mark + text; return li; }
    li.textContent = mark;
    for (const ch of text) {
      if (skipped) { li.textContent = mark + text; break; }
      li.textContent += ch;
      await wait(26);
    }
    return li;
  }

  const typed = (async () => {
    if (!log) return;
    for (const line of LINES) {
      await typeLine(line);
      if (!skipped && !reduced) await wait(240);
    }
  })();

  const minTime = wait(reduced ? 1400 : 4200);
  const done = Promise.race([Promise.all([typed, minTime]), skipPromise]);

  const ready = done.then(async () => {
    if (log) {
      const li = await typeLine('Ready');
      li.classList.add('is-ready');
    }
    if (!skipped && !reduced) await wait(450);
    window.removeEventListener('keydown', onKey);
  });

  return { ready, skip };
}
