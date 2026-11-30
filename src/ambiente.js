// El sonido del lugar en el mundo abierto (2026-11), sintetizado: de día, pájaros (muchos en el bosque, algunos en
// la llanura); de noche, grillos en todas partes donde hay pasto, ranas cerca del agua, algún búho en el bosque y
// perros que ladran lejos. Va por el canal de «Ambiente» del sonido (Opciones > Sonido). El viento y los cuervos ya
// los pone el sonido del juego.
(function () {
  'use strict';
  const G = window.Game = window.Game || {};
  const rr = (a, b) => a + Math.random() * (b - a);
  let on = false, T = { birds: 2, crick: 1, frog: 3, dog: 40, owl: 30 }, chk = 0;
  const BW = {};
  function ctxBus() { const A = G.Audio; const ctx = A && A.ctx, bus = A && A.busOf && A.busOf('amb'); return ctx && bus && ctx.state === 'running' ? { ctx, bus } : null; }
  function out(c, vol, pan) {
    const g = c.ctx.createGain(); g.gain.value = vol;
    if (c.ctx.createStereoPanner) { const p = c.ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(c.bus); } else g.connect(c.bus);
    return g;
  }
  // un grillo: tres golpecitos agudos, repetidos
  function cricket(c, vol, pan) {
    const t0 = c.ctx.currentTime + rr(0, 0.2), f = rr(4100, 4900), o = out(c, 0, pan);
    const osc = c.ctx.createOscillator(); osc.frequency.value = f; osc.connect(o);
    const reps = 3 + Math.floor(Math.random() * 4);
    for (let r = 0; r < reps; r++) for (let k = 0; k < 3; k++) {
      const t = t0 + r * 0.33 + k * 0.034;
      o.gain.setValueAtTime(0, t); o.gain.linearRampToValueAtTime(vol, t + 0.006); o.gain.linearRampToValueAtTime(0, t + 0.024);
    }
    osc.start(t0); osc.stop(t0 + reps * 0.33 + 0.1);
  }
  // un pájaro: una frase de 3 a 7 notas que suben o bajan
  function bird(c, vol, pan) {
    const t0 = c.ctx.currentTime + rr(0, 0.3), o = out(c, 0, pan), osc = c.ctx.createOscillator();
    osc.type = 'sine'; osc.connect(o);
    const n = 3 + Math.floor(Math.random() * 5), base = rr(2300, 4200), sweep = rr(-1400, 1600);
    let t = t0;
    for (let i = 0; i < n; i++) {
      const d = rr(0.05, 0.12), f0 = base * rr(0.85, 1.15);
      osc.frequency.setValueAtTime(f0, t); osc.frequency.exponentialRampToValueAtTime(Math.max(600, f0 + sweep * rr(0.5, 1)), t + d);
      o.gain.setValueAtTime(0, t); o.gain.linearRampToValueAtTime(vol, t + 0.012); o.gain.linearRampToValueAtTime(0, t + d);
      t += d + rr(0.03, 0.12);
    }
    osc.start(t0); osc.stop(t + 0.05);
  }
  // una rana: croar grave, dos o tres veces
  function frog(c, vol, pan) {
    const t0 = c.ctx.currentTime, o = out(c, 0, pan), osc = c.ctx.createOscillator(), f = c.ctx.createBiquadFilter();
    osc.type = 'sawtooth'; osc.frequency.value = rr(105, 150); f.type = 'bandpass'; f.frequency.value = rr(500, 750); f.Q.value = 3;
    osc.connect(f); f.connect(o);
    const n = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) { const t = t0 + i * 0.26; o.gain.setValueAtTime(0, t); o.gain.linearRampToValueAtTime(vol, t + 0.03); o.gain.linearRampToValueAtTime(0, t + 0.16); }
    osc.start(t0); osc.stop(t0 + n * 0.26 + 0.1);
  }
  // un perro, lejos: ladridos cortos (con eco)
  function dog(c, vol, pan) {
    const t0 = c.ctx.currentTime, o = out(c, 0, pan), osc = c.ctx.createOscillator(), f = c.ctx.createBiquadFilter();
    osc.type = 'sawtooth'; f.type = 'lowpass'; f.frequency.value = 1100;
    const dl = c.ctx.createDelay(1); dl.delayTime.value = 0.32; const fb = c.ctx.createGain(); fb.gain.value = 0.3;
    osc.connect(f); f.connect(o); f.connect(dl); dl.connect(fb); fb.connect(dl); fb.connect(o);
    const n = 2 + Math.floor(Math.random() * 4);
    for (let i = 0; i < n; i++) {
      const t = t0 + i * rr(0.35, 0.6);
      osc.frequency.setValueAtTime(rr(380, 460), t); osc.frequency.exponentialRampToValueAtTime(200, t + 0.13);
      o.gain.setValueAtTime(0, t); o.gain.linearRampToValueAtTime(vol, t + 0.015); o.gain.linearRampToValueAtTime(0, t + 0.14);
    }
    osc.start(t0); osc.stop(t0 + n * 0.6 + 1.2);
  }
  // un búho: «uu... u-uu»
  function owl(c, vol, pan) {
    const t0 = c.ctx.currentTime, o = out(c, 0, pan), osc = c.ctx.createOscillator();
    osc.type = 'sine';
    const lfo = c.ctx.createOscillator(); lfo.frequency.value = 6; const lg = c.ctx.createGain(); lg.gain.value = 6; lfo.connect(lg); lg.connect(osc.frequency);
    osc.connect(o);
    for (const [at, d] of [[0, 0.45], [0.75, 0.16], [0.98, 0.5]]) {
      const t = t0 + at; osc.frequency.setValueAtTime(390, t); osc.frequency.linearRampToValueAtTime(360, t + d);
      o.gain.setValueAtTime(0, t); o.gain.linearRampToValueAtTime(vol, t + 0.06); o.gain.linearRampToValueAtTime(0, t + d);
    }
    osc.start(t0); lfo.start(t0); osc.stop(t0 + 1.6); lfo.stop(t0 + 1.6);
  }

  const Ambiente = {
    init() { on = true; T = { birds: 2, crick: 1, frog: 3, dog: rr(30, 60), owl: rr(20, 40) }; },
    dispose() { on = false; },
    update(dt, p) {
      if (!on || !p || dt <= 0) return;
      if ((chk -= dt) > 0) return;
      const step = 0.25 - chk; chk = 0.25;
      for (const k in T) T[k] -= step;
      const c = ctxBus();
      if (!c) return;
      const t = G.Terra, x = p.pos.x, z = p.pos.z, h = t.ground(x, z);
      const B = t.biome(x, z, h, BW), nk = G.Sky ? G.Sky.nightK : 0, wx = G.Sky ? G.Sky.weather : 'despejado';
      const rain = wx && wx !== 'despejado' && wx !== 'nublado';
      const city = G.Mundo && G.Mundo.cityK > 0.5;
      const green = Math.max(0, 1 - B.arrasado - B.nieve - B.paramo * 0.6);
      const forest = B.bosque + B.otono * 0.8 + B.pinar * 0.6;
      const wet = Math.max(B.marisma, Math.max(0, 1 - Math.hypot(x - t.LAKE.x, z - t.LAKE.z) / (t.LAKE.r + 120)), t.RIVER && t.RIVER.at ? Math.max(0, 1 - t.RIVER.at(x, z).d / 90) : 0);
      const pan = () => rr(-0.9, 0.9);
      // de día, los pájaros (al amanecer, el coro más fuerte)
      if (T.birds <= 0) {
        const day = 1 - nk, dawn = G.Sky ? Math.max(0, 1 - Math.abs(G.Sky.hour - 6.8) / 1.5) : 0;
        if (day > 0.4 && !rain && !city && green > 0.2) bird(c, (0.05 + forest * 0.05 + dawn * 0.04) * day, pan());
        T.birds = forest > 0.4 ? rr(1.2, 3.5) : rr(4, 10);
        if (dawn > 0.3) T.birds *= 0.5;
      }
      // de noche, los grillos (un coro: dos o tres a la vez)
      if (T.crick <= 0) {
        if (nk > 0.45 && !rain && green > 0.3 && !city) { const n = 1 + Math.floor(Math.random() * 3); for (let i = 0; i < n; i++) cricket(c, 0.018 + Math.random() * 0.02, pan()); }
        T.crick = rr(0.8, 2.2);
      }
      if (T.frog <= 0) { if (nk > 0.5 && wet > 0.2) frog(c, 0.06 * wet + 0.02, pan()); T.frog = rr(1.5, 4); }
      if (T.dog <= 0) { if (nk > 0.5 && !rain) dog(c, 0.035 + Math.random() * 0.03, pan()); T.dog = rr(35, 90); }
      if (T.owl <= 0) { if (nk > 0.6 && forest > 0.3) owl(c, 0.05, pan()); T.owl = rr(25, 60); }
    }
  };
  G.Ambiente = Ambiente;
})();
