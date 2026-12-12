/* sound.js: optional, synthesised sound (no audio files). Off by default.
 * A soft ambient pad plus small blips. The visitor opts in with the speaker button; the choice is remembered,
 * but browsers only allow audio after a click or key press, so a saved "on" starts at the first interaction. */

const KEY = 'au-sound';

export function initSound(AU) {
  let ctx = null, master = null, pad = null, on = false;
  const noop = () => {};
  const api = (AU.sound = { enabled: false, play: noop, toggle: noop });

  const btn = document.getElementById('sound-toggle');
  const supported = !!(window.AudioContext || window.webkitAudioContext);
  if (!supported) { if (btn) btn.hidden = true; return; }

  const label = () => {
    if (!btn) return;
    btn.setAttribute('aria-pressed', String(on));
    btn.setAttribute('aria-label', on ? 'Turn sound off' : 'Turn sound on');
    btn.title = on ? 'Sound on' : 'Sound off';
  };

  function build() {
    if (ctx) return;
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination);
    // Ambient pad: three quiet sines through a slowly moving low-pass filter
    const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 520; filter.Q.value = 0.6;
    const padGain = ctx.createGain(); padGain.gain.value = 0.0;
    [[55, 0], [82.41, 4], [110.4, -5], [164.8, 2]].forEach(([f, detune], i) => {
      const o = ctx.createOscillator(); o.type = i === 3 ? 'triangle' : 'sine'; o.frequency.value = f; o.detune.value = detune;
      const g = ctx.createGain(); g.gain.value = i === 3 ? 0.18 : 0.5;
      o.connect(g); g.connect(filter); o.start();
    });
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain(); lfoGain.gain.value = 240;
    lfo.connect(lfoGain); lfoGain.connect(filter.frequency); lfo.start();
    filter.connect(padGain); padGain.connect(master);
    pad = padGain;
  }

  function blip(freq, { dur = 0.18, gain = 0.05, type = 'sine', glide = 0, delay = 0 } = {}) {
    if (!on || !ctx) return;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t);
    if (glide) o.frequency.exponentialRampToValueAtTime(freq * glide, t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
  }

  function whoosh() {
    if (!on || !ctx) return;
    const t = ctx.currentTime, len = 1.1;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * len), ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    const src = ctx.createBufferSource(); src.buffer = buf;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.2;
    f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(2600, t + len);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.08, t + 0.25); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    src.connect(f); f.connect(g); g.connect(master); src.start(t);
  }

  const SOUNDS = {
    hover: () => blip(880, { dur: 0.12, gain: 0.025 }),
    select: () => { blip(523, { dur: 0.2, gain: 0.05, glide: 1.5 }); },
    enter: whoosh,
    stamp: () => { blip(659, { dur: 0.35, gain: 0.06 }); blip(988, { dur: 0.5, gain: 0.05, delay: 0.09 }); },
    success: () => { [523, 659, 784, 1047].forEach((f, i) => blip(f, { dur: 0.45, gain: 0.05, delay: i * 0.1 })); },
    tick: () => blip(1200, { dur: 0.06, gain: 0.02, type: 'triangle' }),
  };

  async function enable() {
    build();
    try { await ctx.resume(); } catch (e) { /* needs a gesture */ }
    on = true; api.enabled = true;
    master.gain.cancelScheduledValues(ctx.currentTime); master.gain.linearRampToValueAtTime(1, ctx.currentTime + 0.4);
    pad.gain.cancelScheduledValues(ctx.currentTime); pad.gain.linearRampToValueAtTime(0.05, ctx.currentTime + 2.5);
    label();
  }
  function disable() {
    on = false; api.enabled = false;
    if (ctx) { master.gain.cancelScheduledValues(ctx.currentTime); master.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.25); }
    label();
  }
  const save = (v) => { try { localStorage.setItem(KEY, v ? 'on' : 'off'); } catch (e) { /* storage blocked */ } };

  api.play = (name) => { const fn = SOUNDS[name]; if (fn && on) fn(); };
  api.toggle = () => { if (on) { disable(); save(false); } else { enable(); save(true); } };
  if (btn) btn.addEventListener('click', api.toggle);

  document.addEventListener('visibilitychange', () => { if (!ctx) return; if (document.hidden) ctx.suspend(); else if (on) ctx.resume(); });

  // A saved "on" shows as on straight away and starts with the first click or key press.
  let saved = 'off';
  try { saved = localStorage.getItem(KEY) || 'off'; } catch (e) { /* ignore */ }
  if (saved === 'on') {
    on = true; label();
    const start = () => { on = false; enable(); };
    window.addEventListener('pointerdown', start, { once: true });
    window.addEventListener('keydown', start, { once: true });
  } else label();
}
