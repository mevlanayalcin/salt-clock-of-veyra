// audio.js — the whole soundscape is synthesised with WebAudio: harbor waves, wind, fire, footsteps,
// bronze bell chimes, brass mechanism clicks, dialogue murmur and the dawn chord. No samples, no network.
export function createAudio() {
  let ctx = null, master = null, noise = null, muted = false, crackle = 0, drip = 0, fire = 0, dripLevel = 0;
  const beds = {};
  const SCENES = {
    quay: { waves: 0.16, wind: 0.05, fire: 0.05, rain: 0, drip: 0 },
    foundry: { waves: 0.02, wind: 0.02, fire: 0.1, rain: 0, drip: 0 },
    cistern: { waves: 0.07, wind: 0.02, fire: 0, rain: 0, drip: 0.5 },
    belfry: { waves: 0.05, wind: 0.13, fire: 0, rain: 0.07, drip: 0 },
    dawn: { waves: 0.08, wind: 0.03, fire: 0, rain: 0, drip: 0 },
  };
  const now = () => ctx.currentTime;
  const rand = (a, b) => a + Math.random() * (b - a);
  function ensure() {
    if (ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    try {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(ctx.destination);
      noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0, s = 12345; i < d.length; i++) { s = (s * 1664525 + 1013904223) >>> 0; d[i] = s / 2147483648 - 1; }
      for (const [name, type, freq, q, lfoHz] of [['waves', 'lowpass', 420, 0.7, 0.11], ['wind', 'bandpass', 650, 0.7, 0.07], ['fire', 'bandpass', 1700, 0.5, 0.9], ['rain', 'highpass', 3200, 0.7, 0.2]]) {
        const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), lfo = ctx.createOscillator(), depth = ctx.createGain();
        src.buffer = noise;
        src.loop = true;
        f.type = type;
        f.frequency.value = freq;
        f.Q.value = q;
        g.gain.value = 0;
        lfo.frequency.value = lfoHz;
        depth.gain.value = 0.03;
        lfo.connect(depth);
        depth.connect(g.gain);
        src.connect(f); f.connect(g); g.connect(master);
        src.start();
        lfo.start();
        beds[name] = { g, depth };
      }
      return true;
    } catch { ctx = null; return false; }
  }
  function env(g, t, attack, peak, decay) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  }
  function tone(freq, t, decay, peak, type = 'sine', attack = 0.005) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    o.connect(g); g.connect(master);
    env(g, t, attack, peak, decay);
    o.start(t);
    o.stop(t + attack + decay + 0.05);
  }
  function burst(t, decay, peak, type, freq, q = 1) {
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = noise;
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    src.connect(f); f.connect(g); g.connect(master);
    env(g, t, 0.004, peak, decay);
    src.start(t, Math.random() * 1.5);
    src.stop(t + decay + 0.05);
  }
  const api = {
    get muted() { return muted; },
    /** Call from a user gesture: creates and resumes the audio context. */
    unlock() {
      if (!ensure()) return;
      if (ctx.state === 'suspended') ctx.resume();
    },
    mute(off) {
      muted = off;
      if (ctx) master.gain.setTargetAtTime(off ? 0 : 0.5, now(), 0.05);
    },
    /** Cross-fade the ambience beds to the room's mix. */
    scene(name) {
      if (!ensure()) return;
      const mix = SCENES[name] ?? SCENES.quay;
      fire = mix.fire;
      dripLevel = mix.drip;
      for (const k of Object.keys(beds)) {
        beds[k].g.gain.setTargetAtTime(mix[k], now(), 0.6);
        beds[k].depth.gain.setTargetAtTime(mix[k] * 0.45, now(), 0.6);
      }
    },
    /** Per-frame randomness: fire crackle and water drips. */
    update(dt) {
      if (!ctx) return;
      crackle -= dt;
      if (fire > 0 && crackle <= 0) { burst(now(), rand(0.015, 0.04), fire * rand(0.6, 1.6), 'bandpass', rand(1200, 3600), 2); crackle = rand(0.04, 0.4); }
      drip -= dt;
      if (dripLevel > 0 && drip <= 0) { tone(rand(900, 1700), now(), 0.22, 0.05 * dripLevel); drip = rand(0.7, 3); }
    },
    step() { if (ctx) { burst(now(), 0.06, 0.08, 'lowpass', rand(240, 380)); burst(now(), 0.02, 0.02, 'bandpass', 2200, 2); } },
    click() { if (ctx) { burst(now(), 0.03, 0.3, 'bandpass', 2600, 8); tone(1700, now(), 0.05, 0.05, 'square'); } },
    ui() { if (ctx) tone(1200, now(), 0.03, 0.03); },
    pickup() { if (ctx) { tone(660, now(), 0.12, 0.09, 'triangle'); tone(990, now() + 0.09, 0.22, 0.09, 'triangle'); } },
    chime() { if (ctx) [880, 1108.7, 1318.5].forEach((f, i) => tone(f, now() + i * 0.08, 0.7, 0.07)); },
    clank() { if (ctx) { [196, 331, 497].forEach((f) => tone(f, now(), 0.22, 0.11, 'triangle')); burst(now(), 0.04, 0.22, 'bandpass', 900); } },
    /** The Tide-Bell: a low F with the inharmonic partials of cast bronze. */
    bell() {
      if (!ctx) return;
      const t = now(), f = 174.6;
      for (const [ratio, amp, decay] of [[0.5, 0.5, 6], [1, 1, 5], [1.19, 0.6, 3.6], [1.5, 0.45, 3], [2, 0.5, 2.4], [2.51, 0.3, 1.6], [3.01, 0.22, 1.2], [4.1, 0.12, 0.8]]) tone(f * ratio, t, decay, 0.2 * amp);
      burst(t, 0.05, 0.2, 'bandpass', 2400);
    },
    murmur(who) {
      if (!ctx || who === 'note') return;
      const base = who === 'orlov' ? 196 : 392;
      for (let i = 0; i < 8; i++) tone(base * rand(0.85, 1.2), now() + i * 0.09 + rand(0, 0.03), 0.07, 0.03, 'triangle');
    },
    drain() {
      if (!ctx) return;
      const t = now(), src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      src.buffer = noise;
      src.loop = true;
      f.type = 'lowpass';
      f.frequency.setValueAtTime(1400, t);
      f.frequency.exponentialRampToValueAtTime(180, t + 2.6);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.5, t + 0.3);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 2.8);
      src.connect(f); f.connect(g); g.connect(master);
      src.start(t);
      src.stop(t + 3);
      for (let i = 0; i < 6; i++) tone(rand(120, 220), t + 0.2 + i * 0.38, 0.25, 0.12);
    },
    crank() { if (ctx) for (let i = 0; i < 10; i++) burst(now() + i * 0.11, 0.03, 0.2, 'bandpass', 1900 + i * 60, 6); },
    prism() { if (ctx) [1568, 2093, 2637, 3136].forEach((f, i) => tone(f, now() + i * 0.07, 1.6, 0.045)); },
    /** The Salt Clock restarts: a slow warm chord over the bell. */
    dawn() {
      if (!ctx) return;
      const t = now();
      [174.6, 220, 261.6, 349.2, 392, 523.3].forEach((f, i) => {
        tone(f, t + i * 0.12, 7, 0.07, 'sine', 1.4);
        tone(f * 1.003, t + i * 0.12, 6, 0.03, 'triangle', 1.8);
      });
      api.bell();
    },
  };
  return api;
}
