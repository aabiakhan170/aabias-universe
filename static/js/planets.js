/* planets.js: the 3D visual at the top of each planet page.
 * Every scene is optional decoration: if anything fails, the CSS planet stays in place.
 */
import * as THREE from 'three';
import { PALETTE, buildPlanet, makeStars, dotTexture, addHeroLights, createStage, mulberry32 } from './space.js';

/* Smoothed pointer position (-1..1) for a gentle parallax. Zero when motion is reduced. */
function trackPointer(reduced) {
  const p = { x: 0, y: 0, sx: 0, sy: 0 };
  if (!reduced) {
    window.addEventListener('pointermove', (e) => {
      p.x = (e.clientX / window.innerWidth) * 2 - 1;
      p.y = (e.clientY / window.innerHeight) * 2 - 1;
    }, { passive: true });
  }
  p.step = (dt) => { const k = Math.min(1, dt * 3); p.sx += (p.x - p.sx) * k; p.sy += (p.y - p.sy) * k; };
  return p;
}

const dust = (scene, AU, seed) => {
  const s = makeStars({ count: AU.coarse ? 140 : 300, rmin: 12, rmax: 34, size: 0.13, seed });
  scene.add(s);
  return s;
};

const additive = (light) => (light ? THREE.NormalBlending : THREE.AdditiveBlending);

/* A planet from space.js on a pivot the visitor can parallax or drag. */
function planetScene(key, { radius, z, tiltZ = 0, drag = false, extras }) {
  return (stage, { AU, input, canvas }) => {
    const { scene, camera } = stage;
    camera.position.set(0, 0, z);
    addHeroLights(scene);
    const stars = dust(scene, AU, 5);
    const planet = buildPlanet(key, { radius });
    const pivot = new THREE.Group();
    pivot.rotation.z = tiltZ;
    pivot.add(planet.group);
    scene.add(pivot);
    const extra = extras ? extras(scene, pivot, AU) : null;

    let vel = 0, dragging = false, lastX = 0;
    if (drag && !AU.reduced) {
      canvas.addEventListener('pointerdown', (e) => { dragging = true; lastX = e.clientX; canvas.setPointerCapture(e.pointerId); });
      canvas.addEventListener('pointermove', (e) => { if (!dragging) return; vel = (e.clientX - lastX) * 0.012; lastX = e.clientX; planet.group.rotation.y += vel; });
      const end = () => { dragging = false; };
      canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);
    }
    return {
      update(dt, t) {
        planet.update(dt, t);
        if (!dragging && Math.abs(vel) > 0.0005) { planet.group.rotation.y += vel; vel *= 0.95; }
        pivot.rotation.x = input.sy * 0.16;
        pivot.rotation.y = input.sx * 0.22;
        if (extra) extra.update(dt, t);
      },
      setTheme(theme) { planet.setTheme(theme); stars.userData.setTheme(theme); if (extra && extra.setTheme) extra.setTheme(theme); },
    };
  };
}

const wire = (geo, color, opacity) => new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, wireframe: true, transparent: true, opacity }));

const SCENES = {
  earth: planetScene('earth', { radius: 1.5, z: 6.8, tiltZ: 0.4, drag: true }),

  /* Mathora: the planet, a wireframe torus knot and a rippling surface */
  mathora: planetScene('mathora', {
    radius: 1.3, z: 10, tiltZ: 0.15,
    extras(scene, pivot) {
      const knot = wire(new THREE.TorusKnotGeometry(0.5, 0.15, 128, 16), 0x5fc3a0, 0.5);
      knot.position.set(-3.1, 1.7, -0.5);
      pivot.add(knot);
      const geo = new THREE.PlaneGeometry(9, 9, 32, 32);
      const surf = wire(geo, PALETTE.sage, 0.14);
      surf.rotation.x = -Math.PI / 2.2; surf.position.y = -2.7; pivot.add(surf);
      const pos = geo.attributes.position;
      return {
        update(dt, t) {
          knot.rotation.x += dt * 0.5; knot.rotation.y += dt * 0.35;
          for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), y = pos.getY(i); pos.setZ(i, 0.25 * Math.sin(x * 1.2 + t) * Math.cos(y * 1.2 + t * 0.8)); }
          pos.needsUpdate = true;
        },
      };
    },
  }),

  /* The Observatory: ringed planet inside an armillary instrument */
  observatory: planetScene('observatory', {
    radius: 1.15, z: 9.5,
    extras(scene, pivot) {
      const rings = [[2.9, 0.2, 0, 0.12], [3.1, 1.2, 0.8, -0.09], [3.3, 0.6, 2.1, 0.07]].map(([r, rx, rz, spin]) => {
        const m = new THREE.Mesh(new THREE.TorusGeometry(r, 0.012, 8, 160), new THREE.MeshBasicMaterial({ color: PALETTE.sage, transparent: true, opacity: 0.5 }));
        m.rotation.set(rx, 0, rz); pivot.add(m); return { m, spin };
      });
      return { update(dt) { rings.forEach(({ m, spin }) => { m.rotation.y += spin * dt * 2; }); } };
    },
  }),

  orbit: planetScene('orbit', { radius: 1.3, z: 9, tiltZ: -0.2 }),

  /* The Signal: ripples come from the builder; add an antenna ring and a small satellite */
  signal: planetScene('signal', {
    radius: 1.1, z: 11, tiltZ: 0.1,
    extras(scene, pivot) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(2.0, 0.012, 8, 128), new THREE.MeshBasicMaterial({ color: PALETTE.silver, transparent: true, opacity: 0.45 }));
      ring.rotation.set(1.1, 0.3, 0);
      const sat = new THREE.Mesh(new THREE.SphereGeometry(0.085, 16, 12), new THREE.MeshBasicMaterial({ color: PALETTE.white }));
      pivot.add(ring, sat);
      return { update(dt, t) { ring.rotation.z += dt * 0.15; sat.position.set(Math.cos(t * 0.7) * 2.4, Math.sin(t * 0.7) * 0.7, Math.sin(t * 0.7) * 2.4); } };
    },
  }),

  /* Neuron: a 2 -> 16 -> 8 -> 1 network, the same shape as the MLP project, with signals travelling along it */
  neuron(stage, { AU, input }) {
    const { scene, camera } = stage;
    const rand = mulberry32(11);
    const sizes = [2, 16, 8, 1], xs = [-3.3, -1.1, 1.1, 3.3], spacing = [1.3, 0.34, 0.62, 1];
    const group = new THREE.Group();
    const nodes = [], layerOf = [];
    sizes.forEach((n, li) => {
      for (let i = 0; i < n; i++) {
        nodes.push(new THREE.Vector3(xs[li], (i - (n - 1) / 2) * spacing[li], (rand() - 0.5) * 0.7));
        layerOf.push(li);
      }
    });
    const edges = [], out = nodes.map(() => []);
    const first = [0, 2, 18, 26];
    for (let li = 0; li < 3; li++) {
      for (let a = 0; a < sizes[li]; a++) for (let b = 0; b < sizes[li + 1]; b++) {
        out[first[li] + a].push(edges.length); edges.push([first[li] + a, first[li + 1] + b]);
      }
    }
    const linePos = new Float32Array(edges.length * 6);
    edges.forEach(([a, b], i) => { nodes[a].toArray(linePos, i * 6); nodes[b].toArray(linePos, i * 6 + 3); });
    const lineGeo = new THREE.BufferGeometry(); lineGeo.setAttribute('position', new THREE.BufferAttribute(linePos, 3));
    const lines = new THREE.LineSegments(lineGeo, new THREE.LineBasicMaterial({ color: PALETTE.sage, transparent: true, opacity: 0.2 }));
    group.add(lines);

    const nodePos = new Float32Array(nodes.length * 3);
    nodes.forEach((v, i) => v.toArray(nodePos, i * 3));
    const nodeGeo = new THREE.BufferGeometry(); nodeGeo.setAttribute('position', new THREE.BufferAttribute(nodePos, 3));
    const dotMap = dotTexture();
    const glow = new THREE.Points(nodeGeo, new THREE.PointsMaterial({ size: 0.7, map: dotMap, color: 0x2fa27a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.8 }));
    const cores = new THREE.Points(nodeGeo, new THREE.PointsMaterial({ size: 0.2, map: dotMap, color: PALETTE.white, transparent: true, depthWrite: false }));
    group.add(glow, cores);

    const P = AU.coarse ? 22 : 36;
    const pulses = Array.from({ length: P }, () => ({ e: Math.floor(rand() * edges.length), t: rand(), v: 0.5 + rand() * 0.6 }));
    const pPos = new Float32Array(P * 3);
    const pGeo = new THREE.BufferGeometry(); pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    const pMat = new THREE.PointsMaterial({ size: 0.26, map: dotMap, color: PALETTE.white, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    group.add(new THREE.Points(pGeo, pMat));
    scene.add(group);
    const stars = dust(scene, AU, 9);
    const a = new THREE.Vector3(), b = new THREE.Vector3();

    return {
      update(dt, t) {
        const { w, h } = stage.size(), aspect = w / h;
        camera.position.set(0, 0, Math.max(9.6, 12.5 / aspect));
        pulses.forEach((p, i) => {
          p.t += p.v * dt;
          if (p.t >= 1) {
            const target = edges[p.e][1];
            const next = out[target];
            p.e = next.length ? next[Math.floor(rand() * next.length)] : Math.floor(rand() * 32); // continue forward, or restart at the input layer
            p.t = 0;
          }
          nodes[edges[p.e][0]] && a.copy(nodes[edges[p.e][0]]); b.copy(nodes[edges[p.e][1]]);
          a.lerp(b, p.t).toArray(pPos, i * 3);
        });
        pGeo.attributes.position.needsUpdate = true;
        group.rotation.y = Math.sin(t * 0.25) * 0.5 + input.sx * 0.25;
        group.rotation.x = input.sy * 0.15;
      },
      setTheme(theme) {
        const light = theme === 'light';
        stars.userData.setTheme(theme);
        [glow, pMat].forEach((m) => { (m.material || m).blending = additive(light); (m.material || m).needsUpdate = true; });
        cores.material.color.set(light ? PALETTE.forest : PALETTE.white);
        pMat.color.set(light ? PALETTE.emerald : PALETTE.white);
        lines.material.opacity = light ? 0.35 : 0.2;
        lines.material.color.set(light ? PALETTE.forest : PALETTE.sage);
      },
    };
  },
};

export async function initPlanetScenes(AU) {
  const input = trackPointer(AU.reduced);
  for (const canvas of document.querySelectorAll('canvas[data-planet-canvas]')) {
    const make = SCENES[canvas.dataset.planetCanvas];
    if (!make) continue;
    try {
      const stage = createStage(canvas, { fov: 38, coarse: AU.coarse, animated: !AU.reduced });
      const scene = make(stage, { AU, input, canvas });
      scene.setTheme(AU.theme());
      stage.setFrame((dt, t) => { input.step(dt); scene.update(dt, t); });
      window.addEventListener('au:theme', (e) => { scene.setTheme(e.detail.theme); stage.invalidate(); });
      window.addEventListener('pagehide', () => stage.dispose(), { once: true });
      stage.invalidate();
      const box = canvas.closest('.planet-hero-visual');
      requestAnimationFrame(() => requestAnimationFrame(() => box && box.classList.add('is-live')));
    } catch (err) {
      console.warn(`Planet scene "${canvas.dataset.planetCanvas}" unavailable`, err);
    }
  }
}
