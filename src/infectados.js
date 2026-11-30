// Los infectados del mundo abierto (2026-11). Aparecen alrededor de la jugadora, donde no se ve (detrás de una pared,
// de una loma o a su espalda), según la zona en la que está:
//   · la ciudad grande: corredores en grupos, chasqueados, algún acechador y, muy de vez en cuando, un temblante
//     (uno a la vez);
//   · los pueblos y asentamientos (Valdecina, Oceanside, el puerto, la terminal, la garita, los descansos...):
//     corredores en grupos (alguno de guardia, quieto), chasqueados y algún acechador;
//   · los bosques y el pinar: acechadores (se esconden y te siguen) y chasqueados;
//   · el campo abierto: sobre todo chasqueados (los que más duran: andan sueltos por todas partes) y, rara vez, un
//     corredor solo.
// Son siempre los mismos (grupos fijos por celdas de 64 m): salen a menos de 46 m, se guardan a más de 52; los muertos
// no vuelven hasta descansar en una hoguera. Dentro de una ciudad, un pueblo o un mapa pegado, solo los de ese sitio.
// Un ruido no se oye a más de 40 m (zombie.js). En las bases de los Escorpiones (el Capitolio, Oceanside) no salen: ahí mandan ellos.
(function () {
  'use strict';
  const G = window.Game = window.Game || {};
  const TAU = Math.PI * 2, rnd = Math.random;
  const pickW = (W) => { let s = 0; for (const k in W) s += W[k]; let r = rnd() * s; for (const k in W) { r -= W[k]; if (r <= 0) return k; } return null; };
  // por zona: cuántos a la vez (de los de aquí) y qué sale (peso de cada tipo); los grupos [mín, máx]
  const ZONE = {
    ciudad: { want: 11, W: { corredor: 0.58, chasq: 0.26, acech: 0.1, temb: 0.06 } },
    pueblo: { want: 9, W: { corredor: 0.64, chasq: 0.28, acech: 0.08 } },
    bosque: { want: 5, W: { acech: 0.48, chasq: 0.44, corredor: 0.08 } },
    campo: { want: 5, W: { chasq: 0.84, corredor: 0.08, acech: 0.08 } }
  };
  const GROUP = { corredor: [2, 4], chasq: [1, 3], acech: [1, 2], temb: [1, 1] };
  const MAX = 13;                          // (los nuestros despiertos a la vez, como mucho)
  const R0 = 24, R1 = 46;                  // (dónde aparecen: entre R0 y R1 m)
  // (2026-11) a más de FAR m no existen: ni persiguen ni oyen; se van y salen otros cerca. Y en una ciudad, un pueblo
  // o un mapa pegado (una «estructura») solo están los de dentro: los del campo de alrededor se van
  const FAR = 52;
  const CHASING = { chase: 1, runatk: 1, grapple: 1, grabbed: 1, held: 1, tdash: 1, tcharge: 1, tthrow: 1, troar: 1 };
  const BASES = { capitolio: 1, oceanside: 1 };
  let on = false, scene = null, spawnT = 0, tembT = 0, clock = 0, zoneNow = 'campo';

  // la zona de (x, z)
  function zoneAt(x, z) {
    const T = G.Terra;
    if (!T) return 'campo';
    if (T.cityDist(x, z) < 24) return 'ciudad';
    const PG = G.Pegados, s = PG && PG.siteAt ? PG.siteAt(x, z, 26) : null;
    if (s) return BASES[s.id] ? 'base' : 'pueblo';
    const B = T.biome(x, z, T.ground(x, z), {});
    if (B.bosque > 0.5 || B.pinar > 0.5) return 'bosque';
    return 'campo';
  }
  const mine = () => G.Population.list.filter((z) => z.mundo && z.alive);
  // a qué sitio pertenece (x, z): la ciudad, un mapa pegado (los de dentro de Valdecina cuentan como Valdecina) o el
  // campo (null)
  function siteKey(x, z) {
    const T = G.Terra;
    if (T && T.cityDist(x, z) < 12) return 'ciudad';
    const PG = G.Pegados, s = PG && PG.siteAt ? PG.siteAt(x, z, 10) : null;
    return s ? (s.nested ? 'peg:pueblo' : 'peg:' + s.id) : null;
  }
  // fuera los lejanos y, si la jugadora está dentro de un sitio, los de fuera de él (salvo los que ya la persiguen)
  function cull(P) {
    const L = G.Population.list, here = siteKey(P.pos.x, P.pos.z);
    for (let i = L.length - 1; i >= 0; i--) {
      const z = L[i];
      if (!z.mundo || z.evento) continue;              // (los de los eventos, la horda: los saca eventos.js)
      const d = Math.hypot(z.pos.x - P.pos.x, z.pos.z - P.pos.z);
      let out = d > FAR + (z.alive && CHASING[z.state] ? 14 : 0);
      if (!out && here && z.alive && !CHASING[z.state] && siteKey(z.pos.x, z.pos.z) !== here) out = true;
      if (out) { try { z.dispose(); } catch (e) { /* nada */ } L.splice(i, 1); }
    }
  }

  // ¿se ve (x, z) desde la jugadora? (paredes, la loma de en medio y hacia dónde mira la cámara)
  function hidden(P, cam, x, z) {
    const W = G.World, gy = W.groundY(x, z, 0);
    if (!W.hasLOS(P.pos.x, P.pos.z, x, z, 0)) return true;
    if (W.terrainBlocks && W.terrainBlocks(P.pos.x, P.pos.z, P.y + 1.6, x, z, gy + 1.6)) return true;
    if (cam) {
      const f = cam.getWorldDirection(_f), dx = x - cam.position.x, dz = z - cam.position.z, L = Math.hypot(dx, dz) || 1;
      const fl = Math.hypot(f.x, f.z) || 1;
      if ((dx * f.x + dz * f.z) / (L * fl) < 0.2) return true;          // (detrás o muy a un lado)
    }
    return false;
  }
  const _f = new THREE.Vector3();
  // un sitio donde puede estar uno (andable, en tierra, dentro del mapa; no en una base)
  function okSpot(x, z) {
    const T = G.Terra, W = G.World;
    if (!T.inMap(x, z) || T.ground(x, z) < T.water(x, z) - 0.3) return false;
    if (W.circleBlocked(x, z, 0.45, 0)) return false;
    if (G.Hogueras && G.Hogueras.near(x, z, 22)) return false;          // (junto a las hogueras, no)
    const PG = G.Pegados, s = PG && PG.siteAt ? PG.siteAt(x, z, 20) : null;
    if (s && BASES[s.id]) return false;
    return true;
  }

  function spawnOne(kind, x, z, face, guard) {
    const W = G.World, indoor = W.isIndoor && W.isIndoor(Math.floor(x), Math.floor(z), 0);
    const zb = new G.Zombie(scene, x, z, null, face, {
      lv: 0, blind: kind === 'chasq', stalker: kind === 'acech', temb: kind === 'temb',
      homebound: !!indoor && !!W.roomAt, watchPost: guard ? { x, z } : null
    });
    zb.mundo = true;
    // (en el mundo abierto: no saben dónde estás si no te ven, y el acechador caza solo, no espera a que no quede nadie)
    zb.hunter = false; zb.observer = false; zb.obsFree = true;
    zb.state = 'idle'; zb.timer = 1 + rnd() * 5; zb.target = null; zb.notice = 0;
    G.Population.list.push(zb);
    return zb;
  }
  // ---------------- la población fija (2026-11) ----------------
  // El mundo, en celdas de 64 m; cada celda tiene sus grupos, siempre los mismos en el mismo sitio (según la zona: la
  // ciudad, tres; un pueblo o un mapa pegado, dos; el bosque, uno a veces; el campo, alguno suelto). Un grupo sale
  // cuando la jugadora pasa a menos de 46 m y se guarda cuando se aleja; los que mata no vuelven hasta que descansa
  // en una hoguera (refresh). Así una zona se puede limpiar
  const CELL = 64, KEY = 'ceniza.infectados';
  const hash = (a, b, c) => { let h = (a * 374761393 + b * 668265263 + c * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const pickH = (W, r) => { let s = 0; for (const k in W) s += W[k]; r *= s; for (const k in W) { r -= W[k]; if (r <= 0) return k; } return 'chasq'; };
  let dead = {}, slots = new Map(), saveT = 0, dirty = false;
  const loadDead = () => { try { const d = JSON.parse(localStorage.getItem(KEY) || 'null'); return d && d.dead ? d.dead : {}; } catch (e) { return {}; } };
  const saveDead = () => { try { localStorage.setItem(KEY, JSON.stringify({ dead })); } catch (e) { /* nada */ } dirty = false; };
  // los grupos de una celda (se calculan la primera vez que hacen falta)
  function cellSlots(cx, cz) {
    const k = cx + ',' + cz;
    if (slots.has(k)) return slots.get(k);
    const x0 = cx * CELL, z0 = cz * CELL, mid = zoneAt(x0 + CELL / 2, z0 + CELL / 2);
    const n = mid === 'ciudad' ? 3 : mid === 'pueblo' ? 2 : mid === 'bosque' ? (hash(cx, cz, 1) < 0.7 ? 1 : 0) : mid === 'campo' ? (hash(cx, cz, 1) < 0.45 ? 1 : 0) : 0;
    const L = [];
    for (let i = 0; i < n; i++) {
      let x = 0, z = 0, ok = false;
      for (let t = 0; t < 10 && !ok; t++) { x = x0 + 4 + hash(cx, cz, 10 + i * 17 + t) * (CELL - 8); z = z0 + 4 + hash(cx, cz, 40 + i * 17 + t) * (CELL - 8); ok = okSpot(x, z) && zoneAt(x, z) !== 'base'; }
      if (!ok) continue;
      const zk = zoneAt(x, z), Z = ZONE[zk] || ZONE.campo;
      let kind = pickH(Z.W, hash(cx, cz, 70 + i));
      // (temblantes: pocos, solo en algunas manzanas de la ciudad)
      if (kind === 'temb' && hash(cx, cz, 90 + i) > 0.35) kind = 'corredor';
      const [g0, g1] = GROUP[kind];
      const cnt = zk === 'campo' && kind === 'corredor' ? 1 : g0 + Math.floor(hash(cx, cz, 80 + i) * (g1 - g0 + 1));
      L.push({ key: k + ':' + i, kind, n: cnt, x, z, site: siteKey(x, z), guard: kind === 'corredor' && zk !== 'campo' && hash(cx, cz, 60 + i) < 0.25, face: hash(cx, cz, 50 + i) * TAU, live: [] });
    }
    slots.set(k, L);
    return L;
  }
  // los grupos cercanos: sacar los que entran en el radio (y los que quedan con vida)
  function updateSlots(P, cam) {
    const px = P.pos.x, pz = P.pos.z, here = siteKey(px, pz), list = G.Population.list;
    let live = mine().length;
    const c0x = Math.floor((px - R1) / CELL), c1x = Math.floor((px + R1) / CELL), c0z = Math.floor((pz - R1) / CELL), c1z = Math.floor((pz + R1) / CELL);
    for (let cz = c0z; cz <= c1z; cz++) for (let cx = c0x; cx <= c1x; cx++) {
      for (const sl of cellSlots(cx, cz)) {
        // (los suyos: los que ya no están en la lista, fuera; los muertos, apuntados)
        for (let i = sl.live.length - 1; i >= 0; i--) {
          const zb = sl.live[i];
          if (!zb.alive && !zb.mCounted) { zb.mCounted = true; dead[sl.key] = (dead[sl.key] || 0) + 1; dirty = true; }
          if (list.indexOf(zb) < 0 || !zb.alive) sl.live.splice(i, 1);
        }
        if (sl.live.length) continue;
        const left = sl.n - (dead[sl.key] || 0);
        if (left <= 0) continue;
        const d = Math.hypot(sl.x - px, sl.z - pz);
        if (d > R1 || live >= MAX) continue;
        if (here && sl.site !== here) continue;                       // (dentro de un sitio, solo los de ese sitio)
        if (d < 18 && !hidden(P, cam, sl.x, sl.z)) continue;          // (no aparecer en la cara)
        for (let i = 0; i < left && live < MAX; i++) {
          let qx = sl.x, qz = sl.z;
          if (i) { let ok = false; for (let k = 0; k < 8 && !ok; k++) { qx = sl.x + (hash(i, k, 7) - 0.5) * 8; qz = sl.z + (hash(k, i, 9) - 0.5) * 8; ok = okSpot(qx, qz); } if (!ok) continue; }
          const zb = spawnOne(sl.kind, qx, qz, sl.face + (i * 0.7), sl.guard && i === 0);
          zb.slot = sl; sl.live.push(zb); live++;
        }
      }
    }
  }
  const Infectados = {
    get active() { return on; },
    ZONE,
    // la zona en la que está la jugadora ahora ('ciudad', 'pueblo', 'bosque', 'campo' o 'base')
    get zone() { return zoneNow; },
    zoneAt,
    init(sc) {
      Infectados.dispose();
      scene = sc; on = true; spawnT = 2; tembT = 60; clock = 0;
      dead = loadDead(); slots = new Map(); saveT = 0;
      // (cuerpos listos de antemano: así no hay un tirón cada vez que sale uno)
      if (G.Zombie && G.Zombie.pool && G.Zombie.pool.need) G.Zombie.pool.need({ z: 10, blind: 5, stalker: 3, temb: 1 });
    },
    update(dt, cam, P) {
      if (!on || !P || !(dt > 0)) return;
      clock += dt;
      // los que caen: a veces llevaban algo para curarse (una venda, alcohol, un trapo)
      for (const z of G.Population.list) {
        if (!z.mundo || z.alive || z.mDrop) continue;
        z.mDrop = true;
        const r = rnd(), id = r < 0.1 ? 'venda' : r < 0.18 ? 'alcohol' : r < 0.28 ? 'trapo' : r < 0.35 ? 'sv_lata' : r < 0.42 ? 'sv_agua' : r < 0.48 ? 'sv_sup' : null;
        if (id && G.Pickups && G.Pickups.KINDS[id]) G.Pickups.add(id, 1, { x: z.pos.x, y: G.World.groundY(z.pos.x, z.pos.z, 0), z: z.pos.z, lv: 0 });
      }
      spawnT -= dt;
      if (spawnT > 0) return;
      spawnT = 0.7;
      zoneNow = zoneAt(P.pos.x, P.pos.z);
      cull(P);
      if (dirty && (saveT -= 0.7) <= 0) { saveT = 4; saveDead(); }
      if (P.dead || (G.Fly && G.Fly.on)) return;
      updateSlots(P, cam);
    },
    // descansar en una hoguera: vuelven todos los que había (los muertos, también)
    refresh() {
      Infectados.clear();
      dead = {}; saveDead();
      for (const [, L] of slots) for (const sl of L) sl.live.length = 0;
      if (G.Rincones && G.Rincones.refresh) G.Rincones.refresh();     // (los de los rincones, también)
    },
    // uno suelto, de otro sistema (los rincones: el que come, el que golpea la puerta, el que duerme junto a la carpa)
    place(kind, x, z, face, guard) { return scene ? spawnOne(kind, x, z, face || 0, !!guard) : null; },
    // cuántos quedan vivos (de los fijos) en un radio (para el mapa o las pruebas)
    left(x, z, r) {
      let n = 0;
      for (const [, L] of slots) for (const sl of L) if (Math.hypot(sl.x - x, sl.z - z) < r) n += Math.max(0, sl.n - (dead[sl.key] || 0));
      return n;
    },
    // fuera todos los nuestros (al salir del mundo)
    clear() {
      const L = G.Population ? G.Population.list : [];
      for (let i = L.length - 1; i >= 0; i--) if (L[i].mundo) { try { L[i].dispose(); } catch (e) { /* nada */ } L.splice(i, 1); }
    },
    dispose() {
      if (!on) return;
      if (dirty) saveDead();
      Infectados.clear();
      on = false; scene = null;
    },
    // (pruebas) uno de cada tipo cerca de (x, z)
    _spawn(kind, x, z, face) { return spawnOne(kind, x, z, face || 0, false); }
  };
  G.Infectados = Infectados;
})();
