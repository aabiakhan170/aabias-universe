/* progress.js: the planet passport and the satellite's missions.
 * Everything is stored in this browser only (localStorage). No account, nothing sent anywhere. */
import { toast } from './interactions.js';

const PLANETS = ['earth', 'mathora', 'neuron', 'observatory', 'orbit', 'signal'];
const PASS_KEY = 'au-passport';
const QUEST_KEY = 'au-quests';

export const QUESTS = [
  { id: 'lights', title: 'Flip the lights', hint: 'Switch between light and dark mode with the sun icon.' },
  { id: 'tourist', title: 'Tourist', hint: 'Visit three different planets. Press 1 to 6, or click one in the universe.' },
  { id: 'outlier', title: 'Outlier trouble', hint: 'On Mathora, add an outlier to the least-squares demo and watch the line tilt.' },
  { id: 'diverge', title: 'Break the descent', hint: 'On Mathora, raise the learning rate in the gradient demo until the loss explodes.' },
  { id: 'rank', title: 'Rank hunter', hint: 'On Mathora, drag the SVD rank slider until the picture keeps 99% of its energy with 12 ranks or fewer.' },
  { id: 'spiral', title: 'Untangle the spiral', hint: 'On Neuron, train the network on the two-spiral dataset until it reaches 95% accuracy.' },
  { id: 'fourier', title: 'Draw with circles', hint: 'On Mathora, draw your own shape in the Fourier demo and watch circles rebuild it.' },
  { id: 'cartographer', title: 'Cartographer', hint: 'Stamp all six planets in your passport.' },
  { id: 'rose', title: 'Seven petals', hidden: true, hint: 'In the Curiosity Room, draw a rose curve with exactly 7 petals.' },
];

const read = (k) => { try { const v = JSON.parse(localStorage.getItem(k) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage blocked */ } };

export function initProgress(AU) {
  const visited = new Set(read(PASS_KEY));
  const done = new Set(read(QUEST_KEY));
  const dlg = document.getElementById('passport');
  const chip = document.getElementById('passport-btn');
  const chipCount = document.getElementById('passport-count');
  const missionList = document.getElementById('pp-missions');
  const count = () => PLANETS.filter((k) => visited.has(k)).length;

  const api = (AU.progress = {
    has: (k) => visited.has(k),
    count,
    quests: () => QUESTS.filter((q) => !q.hidden || done.has('cartographer')).map((q) => ({ ...q, done: done.has(q.id) })),
    nextMission() { return this.quests().find((q) => !q.done) || null; },
  });

  /* ---------- Rendering ---------- */
  function render() {
    const n = count();
    if (chipCount) chipCount.textContent = `${n}/6`;
    if (chip) chip.setAttribute('aria-label', `Open your passport. ${n} of 6 planets stamped`);
    const total = document.getElementById('pp-count'); if (total) total.textContent = String(n);
    document.querySelectorAll('.stamp').forEach((li, i) => {
      const on = visited.has(li.dataset.key);
      li.classList.toggle('is-stamped', on);
      li.style.setProperty('--tilt', `${(i % 2 ? 1 : -1) * (3 + (i % 3) * 2)}deg`);
      const st = li.querySelector('.stamp-state'); if (st) st.textContent = on ? 'Stamped' : 'Not visited yet';
    });
    if (missionList) {
      missionList.innerHTML = '';
      api.quests().forEach((q) => {
        const li = document.createElement('li');
        li.className = 'mission' + (done.has(q.id) ? ' is-done' : '');
        const mark = document.createElement('span'); mark.className = 'mission-mark'; mark.setAttribute('aria-hidden', 'true'); mark.textContent = done.has(q.id) ? '✓' : '○';
        const text = document.createElement('span');
        const h = document.createElement('strong'); h.textContent = q.title;
        const p = document.createElement('small'); p.textContent = done.has(q.id) ? 'Complete' : q.hint;
        text.append(h, p); li.append(mark, text);
        if (done.has(q.id)) li.setAttribute('aria-label', `${q.title}, complete`);
        missionList.appendChild(li);
      });
      if (!done.has('cartographer')) {
        const li = document.createElement('li'); li.className = 'mission is-locked';
        li.innerHTML = '<span class="mission-mark" aria-hidden="true">?</span><span><strong>A final mission</strong><small>Unlocks once all six planets are stamped.</small></span>';
        missionList.appendChild(li);
      }
    }
    window.dispatchEvent(new CustomEvent('au:progress'));
  }

  /* ---------- Stamps ---------- */
  function burst() {
    if (AU.reduced) return;
    const layer = document.createElement('div'); layer.className = 'star-burst'; layer.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < 40; i++) {
      const s = document.createElement('i');
      const a = Math.random() * Math.PI * 2, d = 160 + Math.random() * 360;
      s.style.setProperty('--dx', `${Math.cos(a) * d}px`); s.style.setProperty('--dy', `${Math.sin(a) * d}px`);
      s.style.setProperty('--sz', `${5 + Math.random() * 9}px`); s.style.animationDelay = `${Math.random() * 0.25}s`;
      layer.appendChild(s);
    }
    document.body.appendChild(layer);
    setTimeout(() => layer.remove(), 2600);
  }

  function stamp(key) {
    if (!PLANETS.includes(key) || visited.has(key)) return;
    visited.add(key); write(PASS_KEY, [...visited]);
    const li = document.querySelector(`.stamp[data-key="${key}"]`);
    render();
    if (li) { li.classList.add('is-new'); setTimeout(() => li.classList.remove('is-new'), 1600); }
    if (chip) { chip.classList.add('is-bump'); setTimeout(() => chip.classList.remove('is-bump'), 900); }
    const name = li ? li.dataset.name : key;
    AU.sound.play('stamp');
    window.dispatchEvent(new CustomEvent('au:stamp', { detail: { key } }));
    if (count() >= 6) finale(); else toast(`Stamp collected: ${name}. ${count()} of 6 explored.`, 4200);
    if (count() >= 3) complete('tourist');
  }

  function finale() {
    burst();
    AU.sound.play('success');
    complete('cartographer', true);
    try { localStorage.setItem('au-secret', '1'); } catch (e) { /* ignore */ }
    window.dispatchEvent(new CustomEvent('au:secret'));
    toast('All six planets stamped. A hidden seventh planet has appeared in the universe.', 6500);
  }

  /* ---------- Missions ---------- */
  function complete(id, quiet = false) {
    const q = QUESTS.find((x) => x.id === id);
    if (!q || done.has(id)) return;
    done.add(id); write(QUEST_KEY, [...done]);
    render();
    if (!quiet) { AU.sound.play('success'); toast(`Mission complete: ${q.title}`, 4200); }
    window.dispatchEvent(new CustomEvent('au:quest-done', { detail: { id, title: q.title } }));
  }
  window.addEventListener('au:quest', (e) => { if (e.detail && e.detail.id) complete(e.detail.id); });
  const themeBtn = document.getElementById('theme-toggle');
  if (themeBtn) themeBtn.addEventListener('click', () => complete('lights'));

  /* ---------- Dialog ---------- */
  function open() {
    if (!dlg) return;
    render();
    if (typeof dlg.showModal === 'function') { if (!dlg.open) dlg.showModal(); } else dlg.setAttribute('open', '');
    AU.sound.play('tick');
  }
  function close() { if (!dlg) return; if (typeof dlg.close === 'function') dlg.close(); else dlg.removeAttribute('open'); }
  if (chip) chip.addEventListener('click', open);
  if (dlg) {
    dlg.addEventListener('click', (e) => { if (e.target === dlg) close(); }); // click on the backdrop
    const x = dlg.querySelector('.pp-close'); if (x) x.addEventListener('click', close);
  }
  const reset = document.getElementById('pp-reset');
  if (reset) reset.addEventListener('click', () => {
    if (!window.confirm('Clear your passport stamps and missions on this device?')) return;
    visited.clear(); done.clear(); write(PASS_KEY, []); write(QUEST_KEY, []);
    try { localStorage.removeItem('au-secret'); } catch (e) { /* ignore */ }
    render(); toast('Passport cleared.');
  });

  /* ---------- Go ---------- */
  render();
  const here = document.body.dataset.planet;
  if (here && PLANETS.includes(here) && !visited.has(here)) setTimeout(() => stamp(here), AU.reduced ? 300 : 1400);
  if (count() >= 3) complete('tourist', true);
  if (count() >= 6) complete('cartographer', true);
}
