// Lo que pasa en el mundo abierto sin que hagas nada (2026-11): cada 3 a 6 minutos, uno de estos:
//   - la horda: 8 a 12 infectados que cruzan a lo lejos, caminando juntos (se oyen antes de verse); si te ven,
//     vienen
//   - la patrulla de los Escorpiones en camioneta: anda por la ruta más cercana; si te ve cerca, frena y se bajan
//     cuatro a buscarte
//   - el helicóptero: pasa, y tira una caja de suministros con paracaídas; donde cae sale humo rojo (se ve de
//     lejos y en la brújula). Dentro: lo mejor que hay. Pero el ruido atrae a los de alrededor
//   - y, sueltos, cada uno o dos minutos: tiros lejanos (de un lado o del otro; los pájaros de ahí se espantan)
// Sus sonidos (el motor, el rotor) se sintetizan aquí, con el sonido del juego (G.Audio).
(function () {
  'use strict';
  const G = window.Game = window.Game || {};
  const P = Math.PI;
  const rr = (a, b) => a + Math.random() * (b - a);
  let on = false, scene = null, host = null, nextT = 0, shotT = 0, cur = null, crates = [];
  const T = () => G.Terra;

  // ---------------- sonido: un motor y un rotor (sintetizados) ----------------
  let noiseBuf = null;
  function noise(ctx) {
    if (noiseBuf) return noiseBuf;
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return noiseBuf;
  }
  // devuelve { set(vol, pan, k), stop() }
  function loopSound(kind) {
    const A = G.Audio, ctx = A && A.ctx, bus = A && A.busOf && A.busOf('amb');
    if (!ctx || !bus) return { set() {}, stop() {} };
    const out = ctx.createGain(); out.gain.value = 0;
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (pan) { out.connect(pan); pan.connect(bus); } else out.connect(bus);
    const nodes = [];
    if (kind === 'motor') {
      // (un diésel: diente de sierra grave con un filtro, más el ruido del escape)
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 48;
      const o2 = ctx.createOscillator(); o2.type = 'square'; o2.frequency.value = 24;
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 260; f.Q.value = 2;
      const g2 = ctx.createGain(); g2.gain.value = 0.4;
      o.connect(f); o2.connect(g2); g2.connect(f); f.connect(out);
      const n = ctx.createBufferSource(); n.buffer = noise(ctx); n.loop = true;
      const nf = ctx.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 180; nf.Q.value = 0.8;
      const ng = ctx.createGain(); ng.gain.value = 0.5;
      n.connect(nf); nf.connect(ng); ng.connect(out);
      o.start(); o2.start(); n.start();
      nodes.push(o, o2, n);
      return {
        set(v, p, k) { const t = ctx.currentTime; out.gain.setTargetAtTime(v * 0.5, t, 0.15); if (pan) pan.pan.setTargetAtTime(p, t, 0.1); o.frequency.setTargetAtTime(40 + k * 40, t, 0.3); o2.frequency.setTargetAtTime(20 + k * 20, t, 0.3); },
        stop() { const t = ctx.currentTime; out.gain.setTargetAtTime(0, t, 0.2); setTimeout(() => { for (const q of nodes) try { q.stop(); } catch (e) { /* nada */ } out.disconnect(); }, 900); }
      };
    }
    // (el rotor: ruido grave golpeado unas 18 veces por segundo, y el silbido de la turbina)
    const n = ctx.createBufferSource(); n.buffer = noise(ctx); n.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 420;
    const am = ctx.createGain(); am.gain.value = 0.5;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 17.5; const lg = ctx.createGain(); lg.gain.value = 0.5;
    lfo.connect(lg); lg.connect(am.gain);
    n.connect(f); f.connect(am); am.connect(out);
    const w = ctx.createOscillator(); w.type = 'sine'; w.frequency.value = 2900; const wg = ctx.createGain(); wg.gain.value = 0.03;
    w.connect(wg); wg.connect(out);
    n.start(); lfo.start(); w.start();
    nodes.push(n, lfo, w);
    return {
      set(v, p) { const t = ctx.currentTime; out.gain.setTargetAtTime(v * 0.9, t, 0.2); if (pan) pan.pan.setTargetAtTime(p, t, 0.1); },
      stop() { const t = ctx.currentTime; out.gain.setTargetAtTime(0, t, 0.4); setTimeout(() => { for (const q of nodes) try { q.stop(); } catch (e) { /* nada */ } out.disconnect(); }, 1800); }
    };
  }
  // volumen y lado de algo a (x, z) respecto de la cámara
  const _f = new THREE.Vector3();
  function vp(cam, x, z, ref) {
    const dx = x - cam.position.x, dz = z - cam.position.z, d = Math.hypot(dx, dz) || 1;
    cam.getWorldDirection(_f);
    const rx = -_f.z, rz = _f.x, rl = Math.hypot(rx, rz) || 1;
    return { v: Math.min(1, ref / Math.max(ref, d)) * (d < 600 ? 1 : 0), p: Math.max(-0.9, Math.min(0.9, (dx * rx + dz * rz) / rl / d)), d };
  }
  function say(t) { if (G.Mundo && G.Mundo.title) G.Mundo.title(t); }

  // ---------------- la horda ----------------
  function horda(p, cam) {
    if (!G.Infectados || !G.Infectados.place) return false;
    // de un costado a otro, por delante o por detrás, a 80-110 m
    const a0 = Math.random() * P * 2, d0 = rr(80, 110);
    const sx = p.pos.x + Math.sin(a0) * d0, sz = p.pos.z + Math.cos(a0) * d0;
    const dir = a0 + P / 2 + rr(-0.4, 0.4), len = 220;
    const t = T();
    if (!t.inMap(sx, sz) || t.ground(sx, sz) < t.water(sx, sz) + 0.4) return false;
    const n = 8 + Math.floor(Math.random() * 5), list = [];
    for (let i = 0; i < n; i++) {
      const x = sx + rr(-6, 6), z = sz + rr(-6, 6);
      if (G.World.circleBlocked(x, z, 0.4, 0)) continue;
      const zb = G.Infectados.place(Math.random() < 0.85 ? 'corredor' : 'chasq', x, z, dir, false);
      if (!zb) continue;
      zb.evento = true;
      list.push(zb);
    }
    if (!list.length) return false;
    cur = { kind: 'horda', list, sx, sz, dir, len, u: 0, stepT: 0, t: 0, moanT: 0 };
    if (G.Audio) for (let i = 0; i < 3; i++) setTimeout(() => G.Audio && G.Audio.play('farMoan', {}), i * 900);
    say('Se oye una horda');
    return true;
  }
  function hordaUpdate(e, dt, p) {
    e.t += dt;
    const alive = e.list.filter((z) => z.alive && G.Population.list.indexOf(z) >= 0);
    // (cada 4 s, el punto al que van se corre por la línea: caminan juntos, sin apuro)
    if ((e.stepT -= dt) <= 0) {
      e.stepT = 4;
      e.u = Math.min(e.len, e.u + 9);
      const tx = e.sx + Math.sin(e.dir) * e.u, tz = e.sz + Math.cos(e.dir) * e.u;
      for (const z of alive) {
        if (z.state !== 'idle' && z.state !== 'investigate') continue;
        z.target = { x: tx + rr(-5, 5), z: tz + rr(-5, 5), lv: 0 };
        if (z.enter) z.enter('investigate', 10);
        z.investFast = false;
      }
    }
    if ((e.moanT -= dt) <= 0 && alive.length) { e.moanT = rr(3, 6); const z = alive[Math.floor(Math.random() * alive.length)]; if (G.Audio) G.Audio.play('zGroan', { x: z.pos.x, z: z.pos.z, vol: 0.9 }); }
    const c = alive[0];
    const far = !c || Math.hypot(c.pos.x - p.pos.x, c.pos.z - p.pos.z) > 150;
    if (!alive.length || (far && e.t > 20) || e.t > 150) { dropZ(e.list); return true; }
    return false;
  }
  function dropZ(list) {
    const L = G.Population ? G.Population.list : [];
    for (const z of list) { const i = L.indexOf(z); if (i >= 0) { L.splice(i, 1); try { z.dispose(); } catch (er) { /* nada */ } } }
  }

  // ---------------- la patrulla en camioneta ----------------
  let truckGeo = null, truckMat = null;
  function truckMesh() {
    if (!truckGeo) {
      const r = () => 0.4;
      const out = G.RinconMod.camioneta(r, { col: 0x2f3328 });
      // (la ametralladora en la caja y la bandera del escorpión)
      const m = new G.Mesher();
      m.box(0, 1.9, -1.4, 0.12, 0.6, 0.12, 0x222222); m.box(0, 2.2, -1.1, 0.1, 0.1, 0.9, 0x222222);
      m.box(-0.8, 2.6, -2.3, 0.05, 1.6, 0.05, 0x3a3a34); m.box(-0.8, 3.1, -2.0, 0.02, 0.5, 0.6, 0x8a2a1f);
      const g2 = m.build();
      truckGeo = mergeTwo(out.geo, g2);
      truckMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    }
    const mesh = new THREE.Mesh(truckGeo, truckMat);
    mesh.castShadow = true;
    scene.add(mesh);
    return mesh;
  }
  function mergeTwo(a, b) {
    const pa = a.attributes.position.array, pb = b.attributes.position.array;
    const g = new THREE.BufferGeometry();
    const cat = (x, y) => { const o = new Float32Array(x.length + y.length); o.set(x); o.set(y, x.length); return o; };
    g.setAttribute('position', new THREE.BufferAttribute(cat(pa, pb), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(cat(a.attributes.normal.array, b.attributes.normal.array), 3));
    g.setAttribute('color', new THREE.BufferAttribute(cat(a.attributes.color.array, b.attributes.color.array), 3));
    g.computeBoundingSphere();
    return g;
  }
  function patrulla(p) {
    if (!G.Ciudad || !G.Ciudad.roads || !G.Escorpiones || !G.Escorpiones.active) return false;
    // la ruta más cercana (a menos de 220 m), y un tramo de ella que pase cerca
    let best = null, bd = 220;
    for (const rd of G.Ciudad.roads()) for (let i = 0; i < rd.pts.length; i++) { const q = rd.pts[i], d = Math.hypot(q[0] - p.pos.x, q[1] - p.pos.z); if (d < bd) { bd = d; best = { rd, i }; } }
    if (!best) return false;
    const pts = best.rd.pts, back = Math.random() < 0.5 ? -1 : 1;
    // (el camino: 260 m antes del punto más cercano hasta 260 m después)
    const path = [];
    let i = best.i, acc = 0;
    while (i - back >= 0 && i - back < pts.length && acc < 260) { const a = pts[i], b = pts[i - back]; acc += Math.hypot(a[0] - b[0], a[1] - b[1]); i -= back; }
    acc = 0;
    while (i >= 0 && i < pts.length && acc < 560) { path.push(pts[i]); if (i + back >= 0 && i + back < pts.length) acc += Math.hypot(pts[i + back][0] - pts[i][0], pts[i + back][1] - pts[i][1]); i += back; }
    if (path.length < 3) return false;
    if (T().cityDist(path[0][0], path[0][1]) < 40) return false;
    const mesh = truckMesh();
    cur = { kind: 'patrulla', path, seg: 0, u: 0, v: 11, mesh, x: path[0][0], z: path[0][1], h: 0, snd: loopSound('motor'), sq: null, stopT: 0, t: 0, w: best.rd.w };
    return true;
  }
  function patrullaUpdate(e, dt, p, cam) {
    e.t += dt;
    if (!e.sq) {
      // anda por la ruta (por su carril); si te ve cerca, frena y se bajan
      let rem = e.v * dt;
      while (rem > 0 && e.seg < e.path.length - 1) {
        const a = e.path[e.seg], b = e.path[e.seg + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        const left = L * (1 - e.u);
        if (rem < left) { e.u += rem / L; rem = 0; } else { rem -= left; e.seg++; e.u = 0; }
      }
      if (e.seg >= e.path.length - 1) { endTruck(e); return true; }
      const a = e.path[e.seg], b = e.path[e.seg + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, tx = (b[0] - a[0]) / L, tz = (b[1] - a[1]) / L;
      const th = Math.atan2(tx, tz);
      let dh = th - e.h; while (dh > P) dh -= 2 * P; while (dh < -P) dh += 2 * P;
      e.h += dh * Math.min(1, dt * 3);
      e.x = a[0] + (b[0] - a[0]) * e.u + tz * (e.w * 0.25); e.z = a[1] + (b[1] - a[1]) * e.u - tx * (e.w * 0.25);
      const d = Math.hypot(e.x - p.pos.x, e.z - p.pos.z);
      if (d < 38 && !p.dead && G.World.hasLOS(e.x, e.z, p.pos.x, p.pos.z, 0)) {
        e.v = Math.max(0, e.v - dt * 9);
        if (e.v <= 0.2) {
          // (se bajan cuatro, del lado de la jugadora)
          const side = ((p.pos.x - e.x) * Math.cos(e.h) - (p.pos.z - e.z) * Math.sin(e.h)) > 0 ? 1 : -1;
          const at = { x: e.x + Math.cos(e.h) * 2.2 * side, z: e.z - Math.sin(e.h) * 2.2 * side };
          const zone = { x0: e.x - 30, z0: e.z - 30, x1: e.x + 30, z1: e.z + 30 };
          try { e.sq = G.Escorpiones.squad(['lider', 'pistolero', 'escopetero', 'saqueador'], at, zone, { noRetreat: false }); } catch (er) { e.sq = null; endTruck(e); return true; }
          if (G.Audio) G.Audio.play('doorOpen', { x: e.x, z: e.z });
        }
      } else e.v = Math.min(11, e.v + dt * 3);
    } else {
      // (parada: si se murieron todos o te fuiste lejos, se va)
      const L = G.Escorpiones.aliveOf(e.sq);
      const far = Math.hypot(e.x - p.pos.x, e.z - p.pos.z) > 240;
      if (!L.length || far || e.t > 600) { if (far) G.Escorpiones.drop(e.sq); endTruck(e, !L.length); return true; }
    }
    const y = T().ground(e.x, e.z);
    e.mesh.position.set(e.x, y - 0.02, e.z); e.mesh.rotation.set(0, e.h, 0);
    const s = vp(cam, e.x, e.z, 22);
    e.snd.set(e.sq ? s.v * 0.35 : s.v, s.p, e.v / 11);
    return false;
  }
  function endTruck(e, keep) {
    if (e.snd) e.snd.stop();
    // (si murieron todos, la camioneta queda ahí un rato: tiene cosas)
    if (keep && e.mesh) { crates.push({ x: e.x, z: e.z, mesh: e.mesh, truck: true, t: 0, loot: true }); return; }
    if (e.mesh) scene.remove(e.mesh);
  }

  // ---------------- el helicóptero ----------------
  let heliGeo = null, rotGeo = null, heliMat = null;
  function heliMesh() {
    if (!heliGeo) {
      const m = new G.Mesher(), c = 0x4a5040;
      m.sphere(0, 1.6, 0.6, 1.25, 1.2, 2.2, c, 1);
      m.sphere(0, 1.75, 1.7, 1.0, 0.85, 1.0, 0x1d2427, 1);
      m.box(0, 1.9, -3.4, 0.45, 0.5, 4.6, c);
      m.box(0, 2.6, -5.6, 0.12, 1.4, 0.8, c);
      m.box(0.25, 2.8, -5.6, 0.05, 1.6, 0.18, 0x222222);
      m.box(-0.85, 0.15, 0.4, 0.1, 0.1, 3.4, 0x2a2a2a); m.box(0.85, 0.15, 0.4, 0.1, 0.1, 3.4, 0x2a2a2a);
      for (const z of [-0.5, 1.3]) { m.box(-0.75, 0.45, z, 0.08, 0.6, 0.08, 0x2a2a2a); m.box(0.75, 0.45, z, 0.08, 0.6, 0.08, 0x2a2a2a); }
      m.cyl(0, 2.95, 0.5, 0.25, 0.25, 0.4, 0x2a2a2a, 8);
      heliGeo = m.build();
      const r = new G.Mesher();
      r.box(0, 0, 0, 0.35, 0.05, 11, 0x1a1a1a); r.box(0, 0, 0, 11, 0.05, 0.35, 0x1a1a1a);
      rotGeo = r.build();
      heliMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    }
    const g = new THREE.Group();
    const body = new THREE.Mesh(heliGeo, heliMat), rot = new THREE.Mesh(rotGeo, heliMat);
    rot.position.set(0, 3.2, 0.5);
    g.add(body); g.add(rot);
    g.userData.rot = rot;
    scene.add(g);
    return g;
  }
  function helicoptero(p) {
    // pasa a ~140 m, de un borde al otro; tira la caja a 110-190 m de ti, cerca de su camino
    const a = Math.random() * P * 2, off = rr(60, 140) * (Math.random() < 0.5 ? 1 : -1);
    const nx = Math.cos(a), nz = -Math.sin(a), dx = Math.sin(a), dz = Math.cos(a);
    const cx = p.pos.x + nx * off, cz = p.pos.z + nz * off;
    const t = T();
    let drop = null;
    for (let k = 0; k < 12; k++) {
      const u = rr(-90, 90), x = cx + dx * u, z = cz + dz * u, d = Math.hypot(x - p.pos.x, z - p.pos.z);
      if (d < 90 || d > 200 || !t.inMap(x, z) || t.ground(x, z) < t.water(x, z) + 0.5 || t.slope(x, z) > 0.35) continue;
      if (G.World.circleBlocked(x, z, 1.2, 0)) continue;
      drop = { x, z, u };
      break;
    }
    if (!drop) return false;
    const mesh = heliMesh();
    cur = { kind: 'heli', mesh, x0: cx - dx * 900, z0: cz - dz * 900, dx, dz, s: 0, L: 1800, v: 38, drop, dropped: false, snd: loopSound('rotor'), cx, cz };
    say('Se oye un helicóptero');
    return true;
  }
  function heliUpdate(e, dt, p, cam) {
    e.s += e.v * dt;
    const x = e.x0 + e.dx * e.s, z = e.z0 + e.dz * e.s;
    const gy = Math.max(T().ground(x, z), 0) + 75;
    e.mesh.position.set(x, gy, z);
    e.mesh.rotation.set(0.08, Math.atan2(e.dx, e.dz), 0);
    e.mesh.userData.rot.rotation.y += dt * 28;
    const s = vp(cam, x, z, 120);
    e.snd.set(Math.min(1, 160 / Math.max(160, s.d)) * (s.d < 1400 ? 1 : 0), s.p);
    // la caja: al pasar por su punto
    if (!e.dropped && e.s >= 900 + e.drop.u) { e.dropped = true; dropCrate(x, gy - 2, z, e.drop); }
    if (e.s > e.L) { e.snd.stop(); scene.remove(e.mesh); return true; }
    return false;
  }
  let crateGeo = null, chuteGeo = null, crateMat = null, chuteMat = null, redTex = null;
  function dropCrate(x, y, z, at) {
    if (!crateGeo) {
      const m = new G.Mesher();
      m.box(0, 0.45, 0, 1.2, 0.9, 1.2, 0x4f5a3c);
      for (const q of [-0.45, 0.45]) { m.box(q, 0.45, 0.61, 0.12, 0.92, 0.04, 0x3a4230); m.box(0.61, 0.45, q, 0.04, 0.92, 0.12, 0x3a4230); }
      m.box(0, 0.91, 0, 1.24, 0.04, 1.24, 0x3a4230);
      m.box(0, 0.62, 0.62, 0.5, 0.2, 0.02, 0xd8d0c0);
      crateGeo = m.build();
      chuteGeo = new THREE.SphereGeometry(3.2, 12, 6, 0, P * 2, 0, P * 0.42);
      crateMat = new THREE.MeshLambertMaterial({ vertexColors: true });
      chuteMat = new THREE.MeshLambertMaterial({ color: 0xc9c2a8, side: THREE.DoubleSide });
    }
    const g = new THREE.Group();
    const box = new THREE.Mesh(crateGeo, crateMat); box.castShadow = true;
    const ch = new THREE.Mesh(chuteGeo, chuteMat); ch.position.y = 6.5;
    g.add(box); g.add(ch);
    g.position.set(x, y, z);
    scene.add(g);
    crates.push({ x: at.x, z: at.z, mesh: g, chute: ch, y, vy: 0, landed: false, t: 0, smoke: null, loot: true, called: false });
  }
  function redSmoke(c) {
    if (!redTex) {
      const cv = document.createElement('canvas'); cv.width = cv.height = 64;
      const g = cv.getContext('2d');
      for (let i = 0; i < 8; i++) { const gr = g.createRadialGradient(20 + (i * 11) % 24, 20 + (i * 7) % 24, 0, 32, 32, 30); gr.addColorStop(0, 'rgba(200,60,50,0.4)'); gr.addColorStop(1, 'rgba(200,60,50,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }
      redTex = new THREE.CanvasTexture(cv);
    }
    const grp = new THREE.Group();
    for (let i = 0; i < 9; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: redTex, transparent: true, depthWrite: false, fog: false })); sp.userData.t = i / 9; grp.add(sp); }
    scene.add(grp);
    return grp;
  }
  function crateUpdate(c, dt, p) {
    c.t += dt;
    if (!c.truck && !c.landed) {
      const gy = T().ground(c.x, c.z);
      c.y = Math.max(gy, c.y - dt * 4.2);
      c.mesh.position.set(c.x, c.y, c.z);
      c.mesh.rotation.y += dt * 0.3;
      if (c.y <= gy + 0.01) {
        c.landed = true;
        c.mesh.remove(c.chute);
        c.smoke = redSmoke(c);
        if (G.Audio) G.Audio.play('hitWall', { x: c.x, z: c.z, vol: 0.8 });
        if (G.World && G.World.emit) G.World.emit(c.x, c.z, 40, 0);
        // (el ruido atrae: unos cuantos de alrededor vienen a ver)
        if (G.Infectados && G.Infectados.place) {
          c.zs = [];
          for (let i = 0; i < 5; i++) {
            const a = Math.random() * P * 2, d = rr(35, 55), x = c.x + Math.sin(a) * d, z = c.z + Math.cos(a) * d;
            if (G.World.circleBlocked(x, z, 0.4, 0)) continue;
            const zb = G.Infectados.place('corredor', x, z, a + P, false);
            if (!zb) continue;
            zb.evento = true; zb.target = { x: c.x + rr(-3, 3), z: c.z + rr(-3, 3), lv: 0 }; if (zb.enter) zb.enter('investigate', 30);
            c.zs.push(zb);
          }
        }
      }
    }
    if (c.smoke) {
      const tt = performance.now() / 1000, nightK = G.Sky ? G.Sky.nightK : 0;
      for (const sp of c.smoke.children) {
        const k = (sp.userData.t + tt * 0.05) % 1;
        sp.position.set(c.x + k * 6 + Math.sin(tt + k * 5), T().ground(c.x, c.z) + 0.6 + k * 26, c.z + k * 2);
        const s = 1.5 + k * 9; sp.scale.set(s, s, 1);
        sp.material.opacity = (1 - k) * Math.min(1, k * 5) * 0.9 * (1 - nightK * 0.5);
      }
    }
    // (se va a los 12 minutos o al alejarse mucho una vez abierta)
    const d = Math.hypot(c.x - p.pos.x, c.z - p.pos.z);
    if (c.t > 720 || (!c.loot && d > 160)) { removeCrate(c); return true; }
    return false;
  }
  function removeCrate(c) {
    scene.remove(c.mesh);
    if (c.smoke) { scene.remove(c.smoke); for (const sp of c.smoke.children) sp.material.dispose(); }
    if (c.zs) dropZ(c.zs.filter((z) => !z.alive || Math.hypot(z.pos.x - c.x, z.pos.z - c.z) > 0));
  }
  // lo de la caja (o de la camioneta de los Escorpiones)
  function openCrate(c, p) {
    c.loot = false;
    const out = [];
    const guns = [['escopeta', 'cartucho', 8], ['rifle', 'rifle', 8], ['pistola', '9mm', 20], ['revolver', 'revolver', 12], ['subfusil', 'smg', 30]];
    const q = guns[Math.floor(Math.random() * guns.length)], w = G.Weapons && G.Weapons.get(q[0]);
    if (!c.truck || Math.random() < 0.6) {
      if (w && p.pickUp) { const r = p.pickUp(q[0], Math.min(w.mag || 0, q[2])); if (r && r.ok) out.push(w.name); }
      if (p.ammo) { p.ammo[q[1]] = (p.ammo[q[1]] || 0) + q[2]; out.push(q[2] + ' de munición'); }
    }
    if (p.takeItem) { p.takeItem('venda', 3); p.takeItem('alcohol', 1); out.push('vendas y alcohol'); if (!c.truck) { p.takeItem('molotov', 2); out.push('2 molotovs'); } }
    if (G.Viveres && G.Viveres.take) { G.Viveres.take('sv_lata', 2); G.Viveres.take('sv_agua', 2); out.push('comida y agua'); }
    if (G.Gasolina) { const k = G.Gasolina.gain(c.truck ? 4 : 5); if (k > 0) out.push(k.toFixed(0) + ' L de gasolina'); }
    if (G.Audio) G.Audio.play('pickup', { x: c.x, z: c.z });
    if (c.smoke) { scene.remove(c.smoke); c.smoke = null; }
    return out.join(' · ');
  }

  // ---------------- los tiros lejanos ----------------
  function tiros(p, cam) {
    const a = Math.random() * P * 2, d = rr(180, 420), x = p.pos.x + Math.sin(a) * d, z = p.pos.z + Math.cos(a) * d;
    const s = vp(cam, x, z, 1);
    const gun = ['rifle', 'pistol', 'shotgun', 'rifle', 'double'][Math.floor(Math.random() * 5)];
    const n = gun === 'pistol' ? 2 + Math.floor(Math.random() * 4) : 1 + Math.floor(Math.random() * 3);
    const vol = 0.12 + (1 - (d - 180) / 240) * 0.16;
    if (G.Audio) for (let i = 0; i < n; i++) setTimeout(() => { if (on && G.Audio) G.Audio.play(gun, { vol, pan: s.p * 0.8 }); }, i * rr(250, 700) + (i ? 0 : 0));
    if (G.Fauna && G.Fauna.shot) G.Fauna.shot(x, z);
  }

  let prop = null, nearC = null;
  const Eventos = {
    get active() { return on; },
    get current() { return cur ? cur.kind : null; },
    // (la brújula: la caja con humo)
    get pins() { return crates.filter((c) => c.loot && (c.landed || c.truck)).map((c) => ({ x: c.x, z: c.z })); },
    init(sc, h) {
      if (on) Eventos.dispose();
      scene = sc; host = h; on = true;
      nextT = rr(120, 240); shotT = rr(40, 90); cur = null; crates = [];
      prop = { x: 0, z: 0, reach: 2.2, lv: 0, get label() { return nearC && nearC.truck ? 'Revisar la camioneta' : 'Abrir la caja de suministros'; }, use: (p) => (nearC ? openCrate(nearC, p) : null), off: () => !nearC || (G.Moto && G.Moto.riding) };
      if (G.Props) G.Props.add(prop);
    },
    update(dt, cam, p) {
      if (!on || !p || !cam || dt <= 0) return;
      const busy = (G.Hogueras && G.Hogueras.busy) || p.dead;
      if (cur) {
        let done = false;
        try {
          if (cur.kind === 'horda') done = hordaUpdate(cur, dt, p);
          else if (cur.kind === 'patrulla') done = patrullaUpdate(cur, dt, p, cam);
          else if (cur.kind === 'heli') done = heliUpdate(cur, dt, p, cam);
        } catch (e) { console.error('evento', e); done = true; }
        if (done) { cur = null; nextT = rr(180, 360); }
      } else if (!busy && (nextT -= dt) <= 0) {
        const q = Math.random();
        const ok = q < 0.38 ? horda(p, cam) : q < 0.68 ? patrulla(p) : helicoptero(p);
        if (!ok) nextT = rr(20, 40);
      }
      if (!busy && (shotT -= dt) <= 0) { shotT = rr(50, 150); tiros(p, cam); }
      for (let i = crates.length - 1; i >= 0; i--) if (crateUpdate(crates[i], dt, p)) crates.splice(i, 1);
      // la caja más cercana que se puede abrir
      nearC = null;
      for (const c of crates) if (c.loot && (c.landed || c.truck) && Math.hypot(c.x - p.pos.x, c.z - p.pos.z) < 2.6) { nearC = c; break; }
      if (prop) { if (G.Props && G.Props.list.indexOf(prop) < 0) G.Props.list.push(prop); if (nearC) { prop.x = nearC.x; prop.z = nearC.z; } }
    },
    hit(x, z, r) {
      r = r || 0.3;
      if (cur && cur.kind === 'patrulla') {
        const c = Math.cos(cur.h), s = Math.sin(cur.h), dx = x - cur.x, dz = z - cur.z;
        if (Math.abs(dx * c - dz * s) < 1.05 + r && Math.abs(dx * s + dz * c) < 2.7 + r) return true;
      }
      for (const c of crates) {
        if (c.truck) { if (Math.hypot(x - c.x, z - c.z) < 2.4 + r) return true; }
        else if (c.landed && Math.abs(x - c.x) < 0.6 + r && Math.abs(z - c.z) < 0.6 + r) return true;
      }
      return false;
    },
    // (pruebas) forzar uno
    _force(kind) { const p = G.debug && G.debug.player, cam = G.debug && G.debug.camera; if (!p || cur) return false; return kind === 'horda' ? horda(p, cam) : kind === 'patrulla' ? patrulla(p) : kind === 'heli' ? helicoptero(p) : (tiros(p, cam), true); },
    dispose() {
      if (!on) return;
      if (cur) {
        if (cur.snd) cur.snd.stop();
        if (cur.mesh) scene.remove(cur.mesh);
        if (cur.list) dropZ(cur.list);
        if (cur.sq && G.Escorpiones) G.Escorpiones.drop(cur.sq);
      }
      for (const c of crates) removeCrate(c);
      crates = []; cur = null;
      if (prop && G.Props) G.Props.remove(prop);
      prop = null; on = false;
    }
  };
  G.Eventos = Eventos;
})();
