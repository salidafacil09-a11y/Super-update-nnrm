// La brújula del mundo abierto (2026-11), como la de Elden Ring: una franja arriba, en el centro, con los puntos
// cardinales y las marcas de lo que importa en la dirección en la que mira la cámara: los marcadores que pones en el
// mapa (G.Marcas), las hogueras ya encontradas (cerca) y la moto. Cuanto más cerca del centro, más de frente está.
// Y los marcadores (G.Marcas): hasta 8, de colores, guardados en 'ceniza.marcas'; se ponen y se quitan desde el mapa
// de la mochila (mapamundo.js).
(function () {
  'use strict';
  const G = window.Game = window.Game || {};
  const DEG = 180 / Math.PI;
  // ---------------- los marcadores ----------------
  const MKEY = 'ceniza.marcas', MAXM = 8;
  const COLS = ['#e8c14a', '#e5574a', '#5fb0e0', '#7fcf6a', '#d07ae0', '#f0f0e8', '#e8913a', '#4ad0c0'];
  let marks = null;
  const loadM = () => { try { const d = JSON.parse(localStorage.getItem(MKEY) || '[]'); return Array.isArray(d) ? d : []; } catch (e) { return []; } };
  const saveM = () => { try { localStorage.setItem(MKEY, JSON.stringify(marks)); } catch (e) { /* nada */ } };
  const Marcas = {
    COLS, MAX: MAXM,
    get list() { if (!marks) marks = loadM(); return marks; },
    // poner uno (con el primer color libre); devuelve el marcador o null si ya hay 8
    add(x, z) {
      const L = Marcas.list;
      if (L.length >= MAXM) return null;
      const used = new Set(L.map((m) => m.c));
      let c = 0; while (used.has(c) && c < COLS.length - 1) c++;
      const m = { id: Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36), x: Math.round(x), z: Math.round(z), c };
      L.push(m); saveM();
      return m;
    },
    remove(id) { const L = Marcas.list, i = L.findIndex((m) => m.id === id); if (i >= 0) { L.splice(i, 1); saveM(); } },
    clear() { marks = []; saveM(); },
    // el más cercano a (x, z) a menos de r m
    near(x, z, r) { let b = null, bd = r; for (const m of Marcas.list) { const d = Math.hypot(m.x - x, m.z - z); if (d < bd) { bd = d; b = m; } } return b; }
  };
  G.Marcas = Marcas;

  // ---------------- la franja ----------------
  const SPAN = 80;                 // (grados a cada lado del centro)
  let root = null, strip = null, pins = null, on = false, ticks = [];
  const NAMES = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SO', 270: 'O', 315: 'NO' };
  function build() {
    if (root) return;
    root = document.createElement('div'); root.id = 'compass'; root.className = 'hidden';
    root.innerHTML = '<div class="cp-strip"></div><div class="cp-pins"></div><i class="cp-mid"></i>';
    document.body.appendChild(root);
    strip = root.querySelector('.cp-strip'); pins = root.querySelector('.cp-pins');
    // las rayas: cada 15° (las de los puntos cardinales, con su letra)
    let h = '';
    for (let a = 0; a < 360; a += 15) h += NAMES[a] ? '<b data-a="' + a + '" class="' + (a % 90 ? 'sub' : 'main') + '">' + NAMES[a] + '</b>' : '<i data-a="' + a + '"></i>';
    strip.innerHTML = h;
    ticks = Array.from(strip.children).map((e) => ({ e, a: +e.dataset.a }));
  }
  const bearing = (dx, dz) => (Math.atan2(dx, -dz) * DEG + 360) % 360;      // (0 = norte = −z; 90 = este = +x)
  const diff = (a, b) => { let d = (a - b) % 360; if (d > 180) d -= 360; if (d < -180) d += 360; return d; };
  const _f = new THREE.Vector3();
  const Brujula = {
    init() { build(); on = true; root._vis = true; root.classList.remove('hidden'); },
    dispose() { on = false; if (root) root.classList.add('hidden'); },
    update(cam, p) {
      if (!on || !root || !cam || !p) return;
      // (descansando en una hoguera, o muerta: fuera)
      const vis = !(G.Hogueras && G.Hogueras.busy) && !p.dead;
      if (root._vis !== vis) { root._vis = vis; root.classList.toggle('hidden', !vis); }
      if (!vis) return;
      cam.getWorldDirection(_f);
      const cb = bearing(_f.x, _f.z), W = root.clientWidth || 400, half = W / 2;
      for (const t of ticks) {
        const d = diff(t.a, cb);
        if (Math.abs(d) > SPAN) { if (t.v !== 0) { t.e.style.display = 'none'; t.v = 0; } continue; }
        if (t.v !== 1) { t.e.style.display = ''; t.v = 1; }
        t.e.style.transform = 'translateX(' + (half + d / SPAN * half).toFixed(1) + 'px)';
        t.e.style.opacity = (1 - Math.pow(Math.abs(d) / SPAN, 3) * 0.85).toFixed(2);
      }
      // las marcas: los marcadores, las hogueras encontradas (a menos de 600 m) y la moto (si no vas en ella)
      const out = [];
      for (const m of Marcas.list) out.push({ x: m.x, z: m.z, cls: 'mk', col: COLS[m.c % COLS.length], far: 1e9 });
      const H = G.Hogueras;
      if (H && H.list) for (const h of H.list) if (H.found && H.found[h.id]) out.push({ x: h.x, z: h.z, cls: 'hg', far: 600 });
      if (G.Moto && G.Moto.active && !G.Moto.riding && G.Moto.state) out.push({ x: G.Moto.state.x, z: G.Moto.state.z, cls: 'mt', far: 900 });
      // (la caja del helicóptero, con su humo rojo)
      if (G.Eventos && G.Eventos.pins) for (const q of G.Eventos.pins) out.push({ x: q.x, z: q.z, cls: 'ev', far: 1e9 });
      let html = '';
      for (const o of out) {
        const dx = o.x - p.pos.x, dz = o.z - p.pos.z, dist = Math.hypot(dx, dz);
        if (dist > o.far || dist < 3) continue;
        const d = diff(bearing(dx, dz), cb);
        if (Math.abs(d) > SPAN) continue;
        const x = half + d / SPAN * half, label = Math.abs(d) < 12 && (o.cls === 'mk' || o.cls === 'ev') ? '<small>' + (dist > 1000 ? (dist / 1000).toFixed(1) + ' km' : Math.round(dist / 5) * 5 + ' m') + '</small>' : '';
        html += '<span class="cp-' + o.cls + '" style="left:' + x.toFixed(1) + 'px' + (o.col ? ';--c:' + o.col : '') + '">' + label + '</span>';
      }
      if (pins._h !== html) { pins.innerHTML = html; pins._h = html; }
    }
  };
  G.Brujula = Brujula;
})();
