/* space.js: shared Three.js building blocks.
 *
 * Everything is procedural: planets are spheres wearing textures painted on a
 * canvas at load time, so the site needs no external 3D assets.
 * Used by universe.js (home) and planets.js (the six planet pages).
 */
import * as THREE from 'three';

export const PALETTE = {
  bg: 0x07100d, forest: 0x153b2e, emerald: 0x24765b,
  sage: 0xa8bca8, silver: 0xc5c8d0, white: 0xf0f0e8,
};

/* ---------- small maths helpers ---------- */
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const rgb = (hex) => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
export const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* Value noise that can wrap horizontally (px = period in lattice cells), so
   equirectangular planet textures have no visible seam. */
export function makeNoise(seed = 1) {
  const rand = mulberry32(seed);
  const vals = new Float32Array(256);
  const perm = new Uint8Array(512);
  const order = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  for (let i = 0; i < 256; i++) { vals[i] = rand(); perm[i] = perm[i + 256] = order[i]; }
  const at = (x, y) => vals[perm[perm[x & 255] + (y & 255)]];
  const wrap = (x, p) => (p > 0 ? ((x % p) + p) % p : x);
  function n2(x, y, px = 0) {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const sx = xf * xf * (3 - 2 * xf), sy = yf * yf * (3 - 2 * yf);
    const x0 = wrap(xi, px), x1 = wrap(xi + 1, px);
    const a = lerp(at(x0, yi), at(x1, yi), sx);
    const b = lerp(at(x0, yi + 1), at(x1, yi + 1), sx);
    return lerp(a, b, sy);
  }
  function fbm(x, y, octaves = 4, px = 0) {
    let sum = 0, amp = 1, total = 0, f = 1;
    for (let o = 0; o < octaves; o++) { sum += amp * n2(x * f, y * f, px * f); total += amp; amp *= 0.5; f *= 2; }
    return sum / total;
  }
  return { n2, fbm };
}

/* ---------- canvas textures ---------- */
function paint(w, h, fn) {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(w, h);
  const d = img.data;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const c = fn(x / w, y / h);
      const o = (y * w + x) * 4;
      d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = c.length > 3 ? c[3] : 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

function toTexture(canvas, srgb = true) {
  const t = new THREE.CanvasTexture(canvas);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

export function dotTexture(size = 64) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.55)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad; g.fillRect(0, 0, size, size);
  return toTexture(c);
}

export function glowTexture(inner = 'rgba(240,240,232,1)', mid = 'rgba(36,118,91,0.35)', size = 256) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, inner);
  grad.addColorStop(0.25, mid);
  grad.addColorStop(1, 'rgba(7,16,13,0)');
  g.fillStyle = grad; g.fillRect(0, 0, size, size);
  return toTexture(c);
}

export function earthTextures(seed = 7) {
  const N = makeNoise(seed), N2 = makeNoise(seed + 11);
  const deep = rgb(0x0c2a20), shallow = rgb(0x1b5a45), low = rgb(0x2a7a5e), high = rgb(0xa8bca8), ice = rgb(0xf0f0e8);
  const map = paint(512, 256, (u, v) => {
    const n = N.fbm(u * 8, v * 4, 5, 8);
    let col;
    if (n > 0.54) col = mix(low, high, Math.min(1, (n - 0.54) / 0.22));
    else col = mix(shallow, deep, Math.min(1, (0.54 - n) / 0.28));
    const lat = Math.abs(v - 0.5) * 2 + (N.fbm(u * 14, v * 7, 3, 14) - 0.5) * 0.18;
    return mix(col, ice, smoothstep(0.82, 0.94, lat));
  });
  const clouds = paint(512, 256, (u, v) => {
    const a = smoothstep(0.52, 0.8, N2.fbm(u * 6 + 3.3, v * 3 + 1.1, 5, 6));
    const g = Math.round(a * 255);
    return [g, g, g];
  });
  return { map: toTexture(map), clouds: toTexture(clouds, false) };
}

export function bandedTexture(seed, palette, bands = 14, warp = 3) {
  const N = makeNoise(seed);
  const pal = palette.map(rgb);
  return toTexture(paint(256, 128, (u, v) => {
    const w = N.fbm(u * 3, v * 5, 4, 3);
    const p = 0.5 + 0.5 * Math.sin((v * bands + (w - 0.5) * warp) * 2.1);
    const f = clamp(p, 0, 0.999) * (pal.length - 1);
    const i = Math.floor(f);
    const c = mix(pal[i], pal[i + 1], f - i);
    const detail = 1 + (N.fbm(u * 20, v * 40, 2, 20) - 0.5) * 0.25;
    return [c[0] * detail, c[1] * detail, c[2] * detail];
  }));
}

export function networkTexture(seed = 3) {
  const rand = mulberry32(seed);
  const W = 512, H = 256;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#07130f'; g.fillRect(0, 0, W, H);
  const pts = Array.from({ length: 96 }, () => ({ x: rand() * W, y: 14 + rand() * (H - 28) }));
  g.lineWidth = 1.1;
  pts.forEach((p, i) => {
    pts.map((q, j) => ({ j, d: (p.x - q.x) ** 2 + (p.y - q.y) ** 2 })).filter((o) => o.j !== i)
      .sort((a, b) => a.d - b.d).slice(0, 3).forEach((o) => {
        const q = pts[o.j];
        if (Math.abs(p.x - q.x) > W / 2) return;
        g.strokeStyle = 'rgba(168,188,168,0.5)';
        g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(q.x, q.y); g.stroke();
      });
  });
  pts.forEach((p) => {
    const grad = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, 7);
    grad.addColorStop(0, 'rgba(240,240,232,1)');
    grad.addColorStop(0.3, 'rgba(36,118,91,0.8)');
    grad.addColorStop(1, 'rgba(36,118,91,0)');
    g.fillStyle = grad; g.beginPath(); g.arc(p.x, p.y, 7, 0, Math.PI * 2); g.fill();
  });
  return toTexture(c);
}

export function graticuleTexture(seed = 5) {
  const rand = mulberry32(seed);
  const W = 512, H = 256;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#12342a'); grad.addColorStop(0.5, '#1a4b3b'); grad.addColorStop(1, '#0f2a21');
  g.fillStyle = grad; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 16; i++) {
    g.fillStyle = `rgba(36,118,91,${0.18 + rand() * 0.2})`;
    g.beginPath(); g.ellipse(rand() * W, 30 + rand() * (H - 60), 20 + rand() * 50, 10 + rand() * 24, rand() * 3, 0, Math.PI * 2); g.fill();
  }
  g.strokeStyle = 'rgba(197,200,208,0.4)'; g.lineWidth = 1.2;
  for (let x = 0; x <= W; x += W / 12) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
  for (let y = H / 6; y < H; y += H / 6) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
  return toTexture(c);
}

export function ringTexture(seed = 9) {
  const N = makeNoise(seed);
  const a = rgb(0xa8bca8), b = rgb(0xc5c8d0);
  return toTexture(paint(512, 4, (u) => {
    const n = N.fbm(u * 38, 0.5, 3);
    const alpha = smoothstep(0.33, 0.58, n) * smoothstep(0, 0.06, u) * smoothstep(1, 0.92, u);
    const c = mix(a, b, n);
    return [c[0], c[1], c[2], Math.round(alpha * 235)];
  }));
}

/* RingGeometry has planar UVs; remap so the texture runs from inner to outer edge. */
export function fixRingUVs(geometry, inner, outer) {
  const pos = geometry.attributes.position, uv = geometry.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const r = Math.hypot(pos.getX(i), pos.getY(i));
    uv.setXY(i, (r - inner) / (outer - inner), 0.5);
  }
  uv.needsUpdate = true;
}

/* ---------- stars and atmosphere ---------- */
export function makeStars({ count = 1500, rmin = 60, rmax = 170, size = 1.2, seed = 1 } = {}) {
  const rand = mulberry32(seed);
  const pos = new Float32Array(count * 3), col = new Float32Array(count * 3);
  const tints = [rgb(PALETTE.white), rgb(PALETTE.sage), rgb(PALETTE.silver), rgb(0x7fd1ae)];
  for (let i = 0; i < count; i++) {
    const z = rand() * 2 - 1, a = rand() * Math.PI * 2, r = Math.sqrt(1 - z * z), d = rmin + rand() * (rmax - rmin);
    pos[i * 3] = Math.cos(a) * r * d; pos[i * 3 + 1] = z * d; pos[i * 3 + 2] = Math.sin(a) * r * d;
    const t = tints[Math.floor(rand() * tints.length)], k = 0.35 + rand() * 0.65;
    col[i * 3] = (t[0] / 255) * k; col[i * 3 + 1] = (t[1] / 255) * k; col[i * 3 + 2] = (t[2] / 255) * k;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const mat = new THREE.PointsMaterial({
    size, map: dotTexture(), vertexColors: true, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, sizeAttenuation: true, opacity: 0.95,
  });
  const points = new THREE.Points(geo, mat);
  points.userData.setTheme = (theme) => {
    const light = theme === 'light';
    mat.color.set(light ? PALETTE.forest : 0xffffff);
    mat.blending = light ? THREE.NormalBlending : THREE.AdditiveBlending;
    mat.opacity = light ? 0.55 : 0.95;
    mat.needsUpdate = true;
  };
  return points;
}

const ATMOS_VERT = `
varying vec3 vN; varying vec3 vV;
void main() {
  vN = normalize(normalMatrix * normal);
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vV = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;
const ATMOS_FRAG = `
uniform vec3 uColor; uniform float uPower; uniform float uIntensity;
varying vec3 vN; varying vec3 vV;
void main() {
  float f = pow(abs(dot(vN, vV)), uPower) * uIntensity;
  gl_FragColor = vec4(uColor, clamp(f, 0.0, 1.0));
  #include <colorspace_fragment>
}`;

export function atmosphere(radius, color = 0x3fae86, power = 2.6, intensity = 0.9) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, uPower: { value: power }, uIntensity: { value: intensity } },
    vertexShader: ATMOS_VERT, fragmentShader: ATMOS_FRAG,
    side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.2, 48, 32), mat);
  mesh.userData.base = intensity;
  mesh.userData.setTheme = (theme) => {
    const light = theme === 'light';
    mat.blending = light ? THREE.NormalBlending : THREE.AdditiveBlending;
    mat.uniforms.uIntensity.value = light ? intensity * 0.55 : intensity;
    mat.needsUpdate = true;
  };
  return mesh;
}

export function addHeroLights(scene) {
  scene.add(new THREE.AmbientLight(0x87a89a, 0.8));
  const key = new THREE.DirectionalLight(0xfff2dc, 3.2); key.position.set(5, 3, 6); scene.add(key);
  const rim = new THREE.DirectionalLight(0x24765b, 1.6); rim.position.set(-6, -2, -4); scene.add(rim);
}

export function disposeObject(root) {
  root.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    mats.forEach((m) => {
      ['map', 'emissiveMap', 'alphaMap'].forEach((k) => m[k] && m[k].dispose());
      m.dispose();
    });
  });
}

/* ---------- the six planets ---------- */
function ringLine(radius, color, opacity, segments = 128) {
  const pts = [];
  for (let i = 0; i < segments; i++) { const a = (i / segments) * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius)); }
  const line = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color, transparent: true, opacity }));
  return line;
}
export { ringLine };

/**
 * buildPlanet('earth' | 'mathora' | 'neuron' | 'observatory' | 'orbit' | 'signal', { radius })
 * Returns { group, radius, update(dt, t), setTheme(theme) }.
 * The group's origin is the planet centre. Lights are supplied by the caller.
 */
export function buildPlanet(key, { radius = 1 } = {}) {
  const r = radius;
  const group = new THREE.Group();
  const themed = [];
  const spinners = [];
  const extras = [];
  let body;

  const addHalo = (color, power, intensity, scale = 1) => {
    const h = atmosphere(r * scale, color, power, intensity); group.add(h); themed.push(h); return h;
  };

  switch (key) {
    case 'earth': {
      const tx = earthTextures();
      body = new THREE.Mesh(new THREE.SphereGeometry(r, 64, 48), new THREE.MeshStandardMaterial({ map: tx.map, roughness: 0.9, metalness: 0 }));
      const clouds = new THREE.Mesh(new THREE.SphereGeometry(r * 1.015, 64, 48), new THREE.MeshStandardMaterial({
        color: PALETTE.white, alphaMap: tx.clouds, transparent: true, opacity: 0.6, depthWrite: false, roughness: 1,
      }));
      group.add(body, clouds);
      addHalo(0x3fae86, 2.4, 1.0);
      const pivot = new THREE.Group(); pivot.rotation.z = 0.35;
      const moon = new THREE.Mesh(new THREE.SphereGeometry(r * 0.2, 24, 16), new THREE.MeshStandardMaterial({ color: PALETTE.silver, roughness: 0.95 }));
      moon.position.set(r * 2.1, 0, 0); pivot.add(moon); group.add(pivot);
      spinners.push([body, 0.12], [clouds, 0.17], [pivot, 0.45]);
      break;
    }
    case 'mathora': {
      body = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), new THREE.MeshStandardMaterial({ color: PALETTE.silver, flatShading: true, metalness: 0.35, roughness: 0.4 }));
      const wire = new THREE.Mesh(new THREE.IcosahedronGeometry(r * 1.045, 1), new THREE.MeshBasicMaterial({ color: 0x5fc3a0, wireframe: true, transparent: true, opacity: 0.55 }));
      group.add(body, wire);
      addHalo(0x9fb7a8, 3.0, 0.55);
      [[new THREE.TetrahedronGeometry(r * 0.17), 1.9, 0.9, 0.3], [new THREE.OctahedronGeometry(r * 0.16), 2.3, -0.7, -0.4], [new THREE.DodecahedronGeometry(r * 0.15), 2.7, 0.55, 0.9]]
        .forEach(([geo, dist, speed, tilt]) => {
          const pivot = new THREE.Group(); pivot.rotation.x = tilt;
          const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: PALETTE.sage, flatShading: true, metalness: 0.3, roughness: 0.5 }));
          m.position.x = r * dist; pivot.add(m); group.add(pivot); spinners.push([pivot, speed], [m, 1.4]);
        });
      spinners.push([body, 0.1], [wire, 0.1]);
      break;
    }
    case 'neuron': {
      const tx = networkTexture();
      const mat = new THREE.MeshStandardMaterial({ map: tx, emissive: 0xffffff, emissiveMap: tx, emissiveIntensity: 0.9, roughness: 0.85 });
      body = new THREE.Mesh(new THREE.SphereGeometry(r, 64, 48), mat);
      const shell = new THREE.Mesh(new THREE.IcosahedronGeometry(r * 1.16, 2), new THREE.MeshBasicMaterial({ color: PALETTE.sage, wireframe: true, transparent: true, opacity: 0.12 }));
      group.add(body, shell);
      addHalo(0x24b383, 2.6, 1.1);
      spinners.push([body, 0.1], [shell, -0.06]);
      extras.push((dt, t) => { mat.emissiveIntensity = 0.75 + 0.2 * Math.sin(t * 1.6); });
      break;
    }
    case 'observatory': {
      const tex = bandedTexture(21, [0x153b2e, 0x24765b, 0xa8bca8, 0xc5c8d0, 0x24765b], 12, 3);
      body = new THREE.Mesh(new THREE.SphereGeometry(r, 64, 48), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 }));
      const inner = r * 1.5, outer = r * 2.5;
      const ringGeo = new THREE.RingGeometry(inner, outer, 128, 1); fixRingUVs(ringGeo, inner, outer);
      const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ map: ringTexture(), transparent: true, side: THREE.DoubleSide, depthWrite: false }));
      ring.rotation.x = Math.PI / 2;
      const tilt = new THREE.Group(); tilt.rotation.set(0.25, 0, 0.42); tilt.add(body, ring);
      group.add(tilt);
      addHalo(0x8fb8a0, 2.8, 0.8);
      spinners.push([body, 0.08]);
      break;
    }
    case 'orbit': {
      body = new THREE.Mesh(new THREE.SphereGeometry(r, 64, 48), new THREE.MeshStandardMaterial({ map: graticuleTexture(), roughness: 0.75, metalness: 0.1 }));
      group.add(body);
      addHalo(0x2fa27a, 2.6, 0.9);
      const shapes = [new THREE.OctahedronGeometry(r * 0.13), new THREE.BoxGeometry(r * 0.17, r * 0.17, r * 0.17), new THREE.TetrahedronGeometry(r * 0.15), new THREE.IcosahedronGeometry(r * 0.12, 0), new THREE.DodecahedronGeometry(r * 0.12), new THREE.TorusGeometry(r * 0.09, r * 0.03, 8, 16)];
      [[1.75, 0.5, 0.2, 3], [2.25, -0.5, -0.35, 3]].forEach(([dist, speed, tilt, n], ri) => {
        const pivot = new THREE.Group(); pivot.rotation.set(tilt, 0, tilt * 0.6);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(r * dist, r * 0.008, 6, 128), new THREE.MeshBasicMaterial({ color: PALETTE.silver, transparent: true, opacity: 0.5 }));
        ring.rotation.x = Math.PI / 2; pivot.add(ring);
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2;
          const m = new THREE.Mesh(shapes[ri * 3 + i], new THREE.MeshStandardMaterial({ color: i % 2 ? PALETTE.sage : PALETTE.silver, flatShading: true, metalness: 0.3, roughness: 0.5 }));
          m.position.set(Math.cos(a) * r * dist, 0, Math.sin(a) * r * dist);
          const holder = new THREE.Group(); holder.add(m); pivot.add(holder); spinners.push([m, 1.2]);
        }
        group.add(pivot); spinners.push([pivot, speed]);
      });
      spinners.push([body, 0.1]);
      break;
    }
    case 'signal': {
      const tex = bandedTexture(33, [0x24765b, 0xa8bca8, 0xf0f0e8, 0xa8bca8], 9, 2);
      body = new THREE.Mesh(new THREE.SphereGeometry(r, 48, 36), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 }));
      group.add(body);
      addHalo(0xcfe6d8, 2.4, 0.85);
      const rings = [0, 1, 2].map((i) => {
        const m = new THREE.Mesh(new THREE.RingGeometry(r * 1.18, r * 1.22, 96), new THREE.MeshBasicMaterial({
          color: PALETTE.sage, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending,
        }));
        m.rotation.x = Math.PI / 2 - 0.25; group.add(m); themed.push({ userData: { setTheme: (th) => { m.material.blending = th === 'light' ? THREE.NormalBlending : THREE.AdditiveBlending; m.material.needsUpdate = true; } } });
        return { m, i };
      });
      extras.push((dt, t) => rings.forEach(({ m, i }) => {
        const k = ((t * 0.28 + i / 3) % 1);
        m.scale.setScalar(1 + k * 2.4);
        m.material.opacity = 0.55 * (1 - k) * (1 - k);
      }));
      spinners.push([body, 0.09]);
      break;
    }
    default:
      throw new Error(`Unknown planet: ${key}`);
  }

  return {
    key, group, radius: r, body,
    update(dt, t) {
      for (const [obj, speed] of spinners) obj.rotation.y += speed * dt;
      for (const fn of extras) fn(dt, t);
    },
    setTheme(theme) { themed.forEach((o) => o.userData.setTheme && o.userData.setTheme(theme)); },
  };
}

/* ---------- a render stage: renderer + scene + camera + resize + pause-when-hidden ---------- */
export function createStage(canvas, opts = {}) {
  const { fov = 40, near = 0.1, far = 600, coarse = false, animated = true, host = canvas.parentElement || canvas } = opts;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(fov, 1, near, far);
  let w = 0, h = 0, raf = 0, last = 0, visible = true, needs = true, onFrame = opts.onFrame || null;

  function resize() {
    const r = host.getBoundingClientRect();
    const nw = Math.max(1, Math.round(r.width)), nh = Math.max(1, Math.round(r.height));
    if (nw === w && nh === h) return;
    w = nw; h = nh;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, coarse ? 1.5 : 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    if (opts.onResize) opts.onResize(w, h);
    needs = true;
  }

  function frame(now) {
    raf = 0;
    const t = now / 1000;
    const dt = last ? Math.min(0.1, t - last) : 0.016;
    last = t;
    if (visible && !document.hidden && (animated || needs)) {
      needs = false;
      if (onFrame) onFrame(dt, t);
      renderer.render(scene, camera);
    }
    if (animated || needs) raf = requestAnimationFrame(frame);
  }

  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => { resize(); start(); }) : null;
  if (ro) ro.observe(host); else window.addEventListener('resize', resize);
  const io = typeof IntersectionObserver !== 'undefined'
    ? new IntersectionObserver((entries) => { visible = entries[0].isIntersecting; if (visible) { last = 0; needs = true; start(); } }) : null;
  if (io) io.observe(host);
  const onVis = () => { if (!document.hidden) { last = 0; needs = true; start(); } };
  document.addEventListener('visibilitychange', onVis);

  function start() { if (!raf) raf = requestAnimationFrame(frame); }
  resize();

  return {
    renderer, scene, camera,
    start, resize,
    invalidate() { needs = true; start(); },
    setFrame(fn) { onFrame = fn; },
    size: () => ({ w, h }),
    dispose() {
      if (raf) cancelAnimationFrame(raf); raf = 0;
      if (ro) ro.disconnect(); else window.removeEventListener('resize', resize);
      if (io) io.disconnect();
      document.removeEventListener('visibilitychange', onVis);
      disposeObject(scene);
      renderer.dispose();
    },
  };
}
