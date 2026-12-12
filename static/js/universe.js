/* universe.js: the home page. A small solar system where each planet is a section of the portfolio.
 *
 *  - drag to orbit the camera, hover a planet to read about it, click to fly in,
 *    "Enter planet" (or a second click) to open the page
 *  - Esc / H / the sun / empty space fly back out
 *  - the dock under the scene mirrors the planets as real links, so keyboards and touch work
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { PALETTE, buildPlanet, makeStars, glowTexture, ringLine, bandedTexture, atmosphere, createStage, clamp } from './space.js';
import { animate } from './animations.js';

/* Visual layout of each planet: size, orbit radius, speed (rad/s), starting angle, orbit tilt. */
const LAYOUT = {
  earth:       { radius: 0.95, orbit: 5.2,  speed: 0.16,  phase: 0.4, tilt: 0.02 },
  mathora:     { radius: 0.8,  orbit: 7.6,  speed: 0.13,  phase: 2.1, tilt: -0.03 },
  neuron:      { radius: 0.9,  orbit: 10.2, speed: 0.105, phase: 3.6, tilt: 0.04 },
  observatory: { radius: 0.95, orbit: 12.9, speed: 0.085, phase: 5.0, tilt: -0.02 },
  orbit:       { radius: 0.8,  orbit: 15.6, speed: 0.07,  phase: 1.2, tilt: 0.03 },
  signal:      { radius: 0.6,  orbit: 18.2, speed: 0.055, phase: 4.2, tilt: -0.04 },
  curiosity:   { radius: 0.42, orbit: 21.2, speed: 0.04,  phase: 2.9, tilt: 0.05 },
};
const SUN_RADIUS = 1.1;
const frame = () => new Promise((r) => requestAnimationFrame(r));

export async function initUniverse(AU) {
  const body = document.body;
  const section = document.getElementById('universe');
  const canvas = document.getElementById('universe-canvas');
  const labelsEl = document.getElementById('universe-labels');
  const card = document.getElementById('planet-card');
  const hero = document.getElementById('hero');
  const dock = document.getElementById('dock');
  const loader = document.getElementById('loader');
  const fill = document.getElementById('loader-fill');
  const exploreBtn = document.getElementById('explore-btn');
  const enterBtn = document.getElementById('pc-enter');
  if (!section || !canvas) throw new Error('Universe markup missing');

  const setProgress = (p) => { if (fill) fill.style.width = `${Math.round(p * 100)}%`; };
  const skipIntro = new URLSearchParams(location.search).has('explore');

  /* ---------- Planet data from the dock links (server-rendered, so this stays in sync with planets.json) ---------- */
  const defs = [...dock.querySelectorAll('a[data-planet]')].map((a) => ({
    key: a.dataset.planet, url: a.href, num: a.dataset.num, name: a.dataset.name,
    label: a.dataset.label, blurb: a.dataset.blurb, accent: a.dataset.accent, link: a,
  }));

  /* ---------- Stage, camera, controls ---------- */
  let ready = false;
  const stage = createStage(canvas, { fov: 42, near: 0.1, far: 700, coarse: AU.coarse, animated: true, host: section, onResize: () => { if (ready) refit(); } });
  const { scene, camera } = stage;
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.rotateSpeed = 0.6;
  controls.zoomSpeed = 0.7;
  controls.autoRotateSpeed = 0.35;
  const OVERVIEW_LIMITS = { min: 14, max: 80, polarMin: 0.2, polarMax: 1.45 };
  const setLimits = (relaxed) => {
    controls.minDistance = relaxed ? 0.5 : OVERVIEW_LIMITS.min;
    controls.maxDistance = relaxed ? 200 : OVERVIEW_LIMITS.max;
    controls.minPolarAngle = relaxed ? 0 : OVERVIEW_LIMITS.polarMin;
    controls.maxPolarAngle = relaxed ? Math.PI : OVERVIEW_LIMITS.polarMax;
  };
  setLimits(false);

  const state = { speed: 1, speedTarget: 1, focus: null, hover: null, flying: false, entering: false, intro: 1, theme: AU.theme() };

  /* ---------- Scene: stars, sun, light ---------- */
  const themed = [];
  const stars = new THREE.Group();
  const starCount = AU.coarse ? 0.55 : 1;
  [[1800, 1.1, 1], [500, 1.9, 2], [110, 3.0, 3]].forEach(([n, size, seed]) => {
    const s = makeStars({ count: Math.round(n * starCount), rmin: 90, rmax: 260, size: size * 0.6, seed });
    stars.add(s); themed.push(s);
  });
  scene.add(stars);

  scene.add(new THREE.AmbientLight(0x5f8575, 0.9));
  const sunLight = new THREE.PointLight(0xfff2dc, 4, 0, 0);
  scene.add(sunLight);

  const sun = new THREE.Group();
  const core = new THREE.Mesh(new THREE.SphereGeometry(SUN_RADIUS, 48, 32), new THREE.MeshBasicMaterial({ color: PALETTE.white }));
  const glowA = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.85 }));
  glowA.scale.setScalar(8.5);
  const glowB = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(36,118,91,0.55)', 'rgba(21,59,46,0.2)'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.35 }));
  glowB.scale.setScalar(24);
  sun.add(core, glowA, glowB);
  scene.add(sun);
  const sunHit = new THREE.Mesh(new THREE.SphereGeometry(2.2, 12, 8), new THREE.MeshBasicMaterial({ visible: false }));
  sunHit.userData.key = 'sun';
  sun.add(sunHit);

  /* ---------- Planets (built a few at a time so the loader can show progress) ---------- */
  const planets = [];
  const byKey = {};
  const hitMeshes = [sunHit];
  const ringMats = [];
  const worldPos = new THREE.Vector3();

  function addPlanet(def, built, i) {
    const L = LAYOUT[def.key];
    const orbitGroup = new THREE.Group();
    orbitGroup.rotation.x = L.tilt;
    const ring = ringLine(L.orbit, PALETTE.sage, 0.2);
    ringMats.push(ring.material);
    orbitGroup.add(ring, built.group);
    scene.add(orbitGroup);

    const reach = def.key === 'observatory' ? 2.6 : 1.7;
    const hit = new THREE.Mesh(new THREE.SphereGeometry(L.radius * reach * (AU.coarse ? 1.25 : 1), 12, 8), new THREE.MeshBasicMaterial({ visible: false }));
    hit.userData.key = def.key;
    built.group.add(hit);
    hitMeshes.push(hit);

    const label = document.createElement('span');
    label.className = 'u-label';
    label.dataset.planet = def.key;
    label.innerHTML = '<i class="u-label-dot"></i><span class="u-label-num"></span>';
    label.querySelector('.u-label-num').textContent = def.num;
    labelsEl.appendChild(label);

    const p = { ...def, L, built, group: built.group, orbitGroup, ring, label, angle: L.phase, scale: 1, scaleTarget: 1, index: i };
    planets.push(p); byKey[def.key] = p;
    built.group.position.set(Math.cos(p.angle) * L.orbit, 0, Math.sin(p.angle) * L.orbit);
    built.setTheme(state.theme);
    return p;
  }

  for (let i = 0; i < defs.length; i += 1) {
    addPlanet(defs[i], buildPlanet(defs[i].key, { radius: LAYOUT[defs[i].key].radius }), i);
    setProgress(0.1 + ((i + 1) / defs.length) * 0.8);
    await frame();
  }
  if (localStorage.getItem('au-secret') === '1') addSecret(false);

  /* ---------- Theme ---------- */
  function applyTheme(theme) {
    state.theme = theme;
    const light = theme === 'light';
    themed.forEach((s) => s.userData.setTheme && s.userData.setTheme(theme));
    planets.forEach((p) => p.built.setTheme && p.built.setTheme(theme));
    core.material.color.set(light ? PALETTE.emerald : PALETTE.white);
    [glowA, glowB].forEach((g) => { g.material.blending = light ? THREE.NormalBlending : THREE.AdditiveBlending; g.material.needsUpdate = true; });
    glowA.material.opacity = light ? 0.5 : 0.85;
    glowB.material.opacity = light ? 0.22 : 0.35;
    ringMats.forEach((m) => m.color.set(light ? PALETTE.forest : PALETTE.sage));
    stage.invalidate();
  }
  window.addEventListener('au:theme', (e) => applyTheme(e.detail.theme));
  applyTheme(state.theme);

  /* ---------- Camera poses ---------- */
  const up = new THREE.Vector3(0, 1, 0);
  const portrait = () => section.clientWidth / section.clientHeight < 0.9;
  function overviewPose(zoom = 1) {
    const { w, h } = stage.size();
    const aspect = w / h;
    const dist = (aspect >= 1.2 ? 31 : clamp(31 * 1.2 / aspect * 0.55, 31, 74)) * zoom;
    const dir = new THREE.Vector3(0, 0.42, 1).normalize();
    return { pos: dir.multiplyScalar(dist), target: new THREE.Vector3(0, portrait() ? -2.6 : 0, 0) };
  }
  function focusPose(p, closer = 1) {
    p.group.getWorldPosition(worldPos);
    const pos = worldPos.clone();
    const d = p.L.radius * (p.key === 'observatory' ? 7.4 : 5.4) * closer;
    const outward = new THREE.Vector3(pos.x, 0, pos.z);
    if (outward.lengthSq() < 1e-6) outward.set(1, 0, 0);
    outward.normalize();
    const tangent = new THREE.Vector3(-outward.z, 0, outward.x);
    const cam = pos.clone().addScaledVector(outward, -d * 0.45).addScaledVector(tangent, d * 0.82).add(new THREE.Vector3(0, d * 0.28, 0));
    const dir = pos.clone().sub(cam).normalize();
    const right = new THREE.Vector3().crossVectors(dir, up).normalize();
    const target = pos.clone();
    if (portrait()) target.y -= d * 0.3; else target.addScaledVector(right, -d * 0.34);
    return { pos: cam, target };
  }
  function refit() {
    if (state.focus || state.flying || state.entering) return;
    const pose = overviewPose();
    camera.position.copy(pose.pos); controls.target.copy(pose.target); controls.update();
  }

  let flight = null;
  function flyTo(getPose, duration, ease, done) {
    if (flight) flight.kill();
    const p0 = camera.position.clone(), t0 = controls.target.clone();
    controls.enabled = false; controls.autoRotate = false; state.flying = true;
    flight = animate({
      duration, ease,
      onUpdate: (k) => {
        const pose = getPose();
        camera.position.lerpVectors(p0, pose.pos, k);
        controls.target.lerpVectors(t0, pose.target, k);
      },
      onComplete: () => { state.flying = false; if (done) done(); },
    });
  }

  /* ---------- Selecting, entering, resetting ---------- */
  const setActive = (key) => {
    planets.forEach((p) => { p.label.classList.toggle('is-active', p.key === key); });
    dock.querySelectorAll('a').forEach((a) => a.classList.toggle('is-active', a.dataset.planet === key));
  };
  function fillCard(p) {
    document.getElementById('pc-num').textContent = `Planet ${p.num}`;
    document.getElementById('pc-name').textContent = p.name;
    document.getElementById('pc-label').textContent = p.label;
    document.getElementById('pc-blurb').textContent = p.blurb;
    card.style.setProperty('--planet', p.accent || '');
  }
  function showCard(mode) {
    card.hidden = false;
    card.classList.toggle('is-hover', mode === 'hover');
    card.classList.toggle('is-docked', mode === 'docked');
    enterBtn.hidden = mode !== 'docked';
    document.getElementById('pc-hint').textContent = mode === 'docked' ? 'Esc or the sun to fly back out' : 'Click to fly in';
    requestAnimationFrame(() => card.classList.add('is-in'));
  }
  function hideCard() { card.classList.remove('is-in', 'is-docked', 'is-hover'); setTimeout(() => { if (!card.classList.contains('is-in')) card.hidden = true; }, 260); }

  function explore() { body.classList.add('is-explored'); }

  function select(key) {
    const p = byKey[key];
    if (!p || state.entering) return;
    if (state.focus === p) { enter(p); return; }
    state.focus = p; state.hover = null;
    AU.sound.play('select');
    body.classList.add('is-explored', 'is-focused');
    setActive(key);
    planets.forEach((q) => q.label.classList.toggle('is-hidden', q !== p));
    state.speedTarget = 0;
    setLimits(true);
    fillCard(p); showCard('docked');
    flyTo(() => focusPose(p), 1.9, 'power3.inOut', () => { enterBtn.focus({ preventScroll: true }); });
  }

  function enter(p) {
    if (state.entering) return;
    state.entering = true;
    AU.sound.play('enter');
    body.classList.add('is-entering');
    const start = camera.position.clone();
    flyTo(() => {
      p.group.getWorldPosition(worldPos);
      const away = start.clone().sub(worldPos).normalize().multiplyScalar(p.L.radius * 2.4);
      return { pos: worldPos.clone().add(away), target: worldPos.clone() };
    }, 1.1, 'power2.in');
    setTimeout(() => AU.curtain && AU.curtain.classList.add('is-on'), AU.reduced ? 0 : 650);
    setTimeout(() => location.assign(p.url), AU.reduced ? 0 : 1050);
  }

  function reset() {
    if (!state.focus) return;
    const was = state.focus;
    state.focus = null;
    body.classList.remove('is-focused');
    setActive(null); hideCard();
    planets.forEach((q) => q.label.classList.remove('is-hidden'));
    state.speedTarget = 1;
    flyTo(() => overviewPose(), 1.6, 'power3.inOut', () => {
      setLimits(false); controls.enabled = true; controls.autoRotate = !AU.reduced;
      was.link.focus({ preventScroll: true });
    });
  }

  AU.universe = { select, reset, explore };

  /* ---------- Hover ---------- */
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const pointer = { x: -1, y: -1, dirty: false, down: null };
  function pick(x, y) {
    const { w, h } = stage.size();
    ndc.set((x / w) * 2 - 1, -(y / h) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const hit = raycaster.intersectObjects(hitMeshes, false)[0];
    return hit ? hit.object.userData.key : null;
  }
  function setHover(key, fromKeyboard = false) {
    if (state.focus || state.entering) return;
    if (key === state.hover) return;
    state.hover = key;
    canvas.classList.toggle('is-hover', !!key && key !== 'sun');
    setActive(key && key !== 'sun' ? key : null);
    if (key && key !== 'sun') { fillCard(byKey[key]); showCard('hover'); state.keyboardHover = fromKeyboard; AU.sound.play('hover'); } else hideCard();
  }
  const local = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    [pointer.x, pointer.y] = local(e); pointer.dirty = true;
  });
  canvas.addEventListener('pointerleave', () => { pointer.dirty = false; setHover(null); });
  canvas.addEventListener('pointerdown', (e) => { const [x, y] = local(e); pointer.down = { x, y, t: performance.now() }; });
  canvas.addEventListener('pointerup', (e) => {
    const d = pointer.down; pointer.down = null;
    if (!d) return;
    const [x, y] = local(e);
    if (Math.hypot(x - d.x, y - d.y) > 6 || performance.now() - d.t > 700) return; // it was a drag
    const key = pick(x, y);
    if (key && key !== 'sun') select(key);
    else if (state.focus) reset();
    else if (key === 'sun') explore();
  });

  dock.querySelectorAll('a[data-planet]').forEach((a) => wireDockLink(a));
  function wireDockLink(a) {
    a.addEventListener('click', (e) => { e.preventDefault(); select(a.dataset.planet); });
    a.addEventListener('focus', () => { body.classList.add('is-explored'); setHover(a.dataset.planet, true); });
    a.addEventListener('mouseenter', () => { if (!state.focus) setActive(a.dataset.planet); });
    a.addEventListener('mouseleave', () => { if (!state.focus) setActive(state.hover); });
    a.addEventListener('blur', () => setHover(null));
  }
  enterBtn.addEventListener('click', () => { if (state.focus) enter(state.focus); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && state.focus && !state.entering) reset(); });
  exploreBtn.addEventListener('click', (e) => { e.preventDefault(); explore(); });
  window.addEventListener('pageshow', (e) => {
    if (!e.persisted) return;
    state.entering = false; body.classList.remove('is-entering');
    if (AU.curtain) AU.curtain.classList.remove('is-on');
    if (state.focus) reset(); else refit();
  });

  /* ---------- The hidden seventh planet ---------- */
  function addSecret(announce = true) {
    if (byKey.curiosity) return;
    const L = LAYOUT.curiosity;
    const group = new THREE.Group();
    const body3 = new THREE.Mesh(new THREE.SphereGeometry(L.radius, 32, 24), new THREE.MeshStandardMaterial({ map: bandedTexture(77, [0x24765b, 0xf0f0e8, 0xa8bca8], 7, 2), roughness: 0.7 }));
    const halo = atmosphere(L.radius, 0xcfe6d8, 2.4, 0.9);
    group.add(body3, halo);
    const built = {
      group, radius: L.radius,
      update(dt) { body3.rotation.y += dt * 0.4; },
      setTheme(t) { halo.userData.setTheme(t); },
    };
    const li = document.createElement('li');
    const a = document.createElement('a');
    a.href = new URL('/curiosity', location.origin).href;
    Object.assign(a.dataset, { planet: 'curiosity', num: '∞', name: 'PLANET ∞', label: 'The Curiosity Room', blurb: 'A hidden seventh planet. You found it.', accent: '#F0F0E8' });
    a.innerHTML = '<span class="dock-num">∞</span><span class="dock-name">PLANET ∞</span><span class="dock-label">The Curiosity Room</span>';
    li.appendChild(a); dock.querySelector('ol').appendChild(li);
    wireDockLink(a);
    const p = addPlanet({ key: 'curiosity', url: a.href, num: '∞', name: 'PLANET ∞', label: 'The Curiosity Room', blurb: 'A hidden seventh planet. You found it.', accent: '#F0F0E8', link: a }, built, planets.length);
    if (announce) { p.scale = 0.01; body.classList.add('is-explored'); }
  }
  window.addEventListener('au:secret', () => addSecret(true));
  const markStamps = () => planets.forEach((p) => p.label.classList.toggle('is-stamped', !!(AU.progress && AU.progress.has(p.key))));
  markStamps();
  window.addEventListener('au:progress', markStamps);

  /* ---------- Per-frame update ---------- */
  const tmp = new THREE.Vector3();
  const frameFn = (dt, t) => {
    state.speed += (state.speedTarget - state.speed) * Math.min(1, dt * 3);
    const motion = AU.reduced ? 0 : state.speed;
    for (const p of planets) {
      p.angle += p.L.speed * dt * motion;
      p.group.position.set(Math.cos(p.angle) * p.L.orbit, 0, Math.sin(p.angle) * p.L.orbit);
      p.built.update(AU.reduced ? 0 : dt, t);
      const hovered = state.hover === p.key || (state.focus === p);
      p.scaleTarget = hovered ? 1.12 : 1;
      p.scale += (p.scaleTarget - p.scale) * Math.min(1, dt * 8);
      const intro = state.intro >= 1 ? 1 : clamp(state.intro * 1.8 - p.index * 0.14, 0, 1);
      p.group.scale.setScalar(Math.max(0.0001, p.scale * (intro * intro * (3 - 2 * intro))));
      // Lean toward the cursor while hovered
      const near = hovered && !state.focus && !AU.reduced && p.sr;
      const dx = near ? clamp((pointer.x - p.sx) / (p.sr * 2.2), -1, 1) : 0, dy = near ? clamp((pointer.y - p.sy) / (p.sr * 2.2), -1, 1) : 0;
      const k = Math.min(1, dt * 6);
      p.group.rotation.z += (-dx * 0.32 - p.group.rotation.z) * k;
      p.group.rotation.x += (dy * 0.32 - p.group.rotation.x) * k;
      p.ring.material.opacity += ((hovered ? 0.55 : state.theme === 'light' ? 0.32 : 0.2) - p.ring.material.opacity) * Math.min(1, dt * 6);
    }
    const pulse = 1 + 0.03 * Math.sin(t * 1.4);
    sun.scale.setScalar(pulse);
    if (!AU.reduced) stars.rotation.y += dt * 0.004;

    controls.autoRotate = !AU.reduced && !state.focus && !state.flying && !state.hover && !state.entering;
    if (state.focus && !state.flying && !state.entering) {
      const pose = focusPose(state.focus);          // stay locked on the (nearly still) planet
      camera.position.lerp(pose.pos, 0.12); controls.target.lerp(pose.target, 0.12);
    }
    controls.update();

    if (pointer.dirty && !state.focus && !state.flying) { pointer.dirty = false; setHover(pick(pointer.x, pointer.y)); }
    updateLabels();
  };
  stage.setFrame(frameFn);

  function updateLabels() {
    const { w, h } = stage.size();
    const tanHalf = Math.tan((camera.fov * Math.PI) / 360);
    for (const p of planets) {
      p.group.getWorldPosition(tmp);
      const dist = camera.position.distanceTo(tmp);
      const pxPerUnit = h / (2 * dist * tanHalf);
      const r = p.L.radius * p.scale * pxPerUnit;
      tmp.project(camera);
      const visible = tmp.z < 1;
      const sx = (tmp.x * 0.5 + 0.5) * w, sy = (-tmp.y * 0.5 + 0.5) * h;
      p.sx = sx; p.sy = sy; p.sr = r;
      p.label.style.transform = `translate(${(sx - 8).toFixed(1)}px, ${(sy + r + 8).toFixed(1)}px)`;
      p.label.style.visibility = visible ? 'visible' : 'hidden';
      if (state.hover === p.key && !state.focus) {
        const cw = card.offsetWidth || 270, ch = card.offsetHeight || 160;
        let cx = sx + r + 18, cy = sy - ch / 2;
        if (cx + cw > w - 12) cx = sx - r - 18 - cw;
        card.style.setProperty('--x', `${clamp(cx, 12, w - cw - 12).toFixed(0)}px`);
        card.style.setProperty('--y', `${clamp(cy, 70, h - ch - 100).toFixed(0)}px`);
      }
    }
  }

  /* ---------- Intro ---------- */
  refit();
  const finalPose = overviewPose();
  const flyIn = !skipIntro && !AU.reduced;
  if (flyIn) {
    state.intro = 0;
    camera.position.copy(finalPose.pos).multiplyScalar(2.3); camera.position.y += 24;
    controls.enabled = false;
  }
  stage.start();
  await frame(); await frame();
  setProgress(1);
  await new Promise((r) => setTimeout(r, flyIn ? 500 : 120));
  const intro = AU.introPromise ? await AU.introPromise : null;
  if (intro) await intro.ready;
  if (loader) {
    if (intro) { loader.classList.add('is-opening'); setTimeout(() => loader.classList.add('is-gone'), 1900); }
    else loader.classList.add('is-gone');
  }
  try { localStorage.setItem('au-intro-seen', '1'); } catch (e) { /* storage blocked */ }
  splitHeroName();

  if (flyIn) {
    animate({ duration: 3.6, ease: 'power2.out', onUpdate: (k) => { state.intro = k; } });
    flyTo(() => finalPose, 3.6, 'power3.inOut', () => { setLimits(false); controls.enabled = true; controls.autoRotate = true; });
  } else state.intro = 1;
  hero.classList.add('is-ready');
  if (skipIntro) explore();
  ready = true;

  function splitHeroName() {
    const el = hero.querySelector('.hero-name [aria-hidden]');
    if (!el) return;
    const text = el.textContent;
    el.textContent = '';
    [...text].forEach((ch, i) => {
      const s = document.createElement('span');
      s.className = 'ch'; s.style.setProperty('--i', i);
      s.textContent = ch === ' ' ? ' ' : ch;
      el.appendChild(s);
    });
  }
  return AU.universe;
}
