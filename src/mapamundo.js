// El mapa del mundo abierto (2026-11), en una pestaña de la mochila (solo en el mundo grande, G.Mundo). Un mapa de
// papel hecho al cargar, sin archivos: el suelo de cada bioma, el relieve sombreado con curvas de nivel cada 25 m,
// el mar, el lago y el río, lo hecho a mano de los mapas pegados (calles, losas, tablas, los suelos de dentro), la
// ciudad con sus manzanas, las rutas y la vía. Encima: dónde estás (y hacia dónde miras), la moto, las hogueras que
// ya encontraste y tus marcadores (G.Marcas, brujula.js), que también se ven en la brújula de arriba.
//   - arrastrar mueve el mapa; pellizcar (o la rueda) acerca y aleja; + / − / ◎ (centrar en ti)
//   - tocar un sitio vacío pone un marcador (hasta 8); tocar un marcador lo quita; tocar una hoguera dice su nombre
// El papel se pinta poco a poco en los primeros segundos de partida (unos milisegundos por fotograma), así abrir el
// mapa no tironea.
(function () {
  'use strict';
  const G = window.Game = window.Game || {};
  const MW = 2500, MH = 2000, RES = 4;            // (el área del mapa, en metros; el papel: un píxel cada 4 m)
  const PW = MW / RES, PH = MH / RES;
  const ZMIN = 0.12, ZMAX = 3.2;                   // (píxeles de pantalla por metro)
  // los colores del suelo (sRGB, los mismos que TerraView, un poco más de papel)
  const C = {
    grass: [0.44, 0.45, 0.32], gold: [0.57, 0.52, 0.36], dead: [0.40, 0.37, 0.31], ash: [0.31, 0.30, 0.28], burnt: [0.21, 0.20, 0.19],
    bosque: [0.25, 0.31, 0.19], pinar: [0.30, 0.36, 0.27], marisma: [0.30, 0.30, 0.20], arrasado: [0.30, 0.29, 0.27],
    paramo: [0.62, 0.46, 0.32], otono: [0.58, 0.43, 0.24], nieve: [0.85, 0.87, 0.90],
    path: [0.50, 0.44, 0.34], dirt: [0.45, 0.39, 0.31], rock: [0.44, 0.42, 0.39], peak: [0.62, 0.61, 0.59], sand: [0.70, 0.65, 0.53],
    city: [0.40, 0.40, 0.41], paper: [0.80, 0.75, 0.62],
    made: [[0.30, 0.30, 0.31], [0.62, 0.60, 0.56], [0.55, 0.55, 0.53], [0.55, 0.43, 0.31], [0.36, 0.33, 0.30]],
    sea: [0.27, 0.36, 0.40], deep: [0.18, 0.25, 0.30], lake: [0.30, 0.40, 0.43]
  };
  const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const mix = (o, a, b, t) => { o[0] = a[0] + (b[0] - a[0]) * t; o[1] = a[1] + (b[1] - a[1]) * t; o[2] = a[2] + (b[2] - a[2]) * t; return o; };

  // ---------------- el papel (se pinta por filas) ----------------
  let paper = null, pctx = null, img = null, hg = null, row = -1, done = false;
  function startBake() {
    const T = G.Terra;
    if (paper || !T || !T.ready) return;
    paper = document.createElement('canvas'); paper.width = PW; paper.height = PH;
    pctx = paper.getContext('2d');
    img = pctx.createImageData(PW, PH);
    // (las alturas primero, con un borde de un píxel para el relieve)
    hg = new Float32Array((PW + 2) * (PH + 2));
    for (let j = 0; j < PH + 2; j++) for (let i = 0; i < PW + 2; i++) hg[j * (PW + 2) + i] = T.ground((i - 0.5) * RES, (j - 0.5) * RES);
    row = 0; done = false;
  }
  const c = [0, 0, 0], tmp = [0, 0, 0], BW = {};
  function bakeRows(budget) {
    const T = G.Terra, t0 = performance.now(), D = img.data, W2 = PW + 2, CY = T.CITY, L = T.LAKE;
    const pgA = T.pg, bn = T.burn, sd = T.sand, NX = T.NX;
    while (row < PH && performance.now() - t0 < budget) {
      const j = row++, z = (j + 0.5) * RES;
      for (let i = 0; i < PW; i++) {
        const x = (i + 0.5) * RES, k = (j + 1) * W2 + i + 1, h = hg[k];
        const dx = (hg[k + 1] - hg[k - 1]) / (2 * RES), dz = (hg[k + W2] - hg[k - W2]) / (2 * RES), slope = Math.hypot(dx, dz);
        const gi = Math.round((x - T.X0) / T.STEP), gj = Math.round((z - T.Z0) / T.STEP), gk = gj * NX + gi;
        const pgc = pgA ? pgA[gk] : 0, burn = bn ? bn[gk] / 200 : 0, sand = sd ? sd[gk] / 255 : 0;
        let water = 0, deep = 0;
        if (h < T.SEA) { water = 1; deep = sm(0, -14, h); }
        else if (Math.hypot(x - L.x, z - L.z) < L.r && h < L.y) { water = 2; deep = sm(L.y, L.y - 8, h) * 0.6; }
        else if (T.RIVER && T.RIVER.at && T.RIVER.at(x, z).d < 11) water = 2;
        if (water) {
          mix(c, water === 1 ? C.sea : C.lake, C.deep, deep);
          // (la orilla, un poco más oscura)
          if (h > (water === 1 ? T.SEA : L.y) - 0.8) mix(c, c, C.deep, 0.35);
        } else {
          const big = T.fbm(x / 260, z / 260, 2), mid = T.noise(x / 70 + 7.7, z / 70 - 2.2);
          mix(c, C.grass, C.gold, sm(-0.15, 0.3, big));
          mix(c, c, C.dead, sm(0.1, 0.55, mid) * 0.6);
          T.biome(x, z, h, BW);
          for (const bk of T.BIOMES) { const w = BW[bk]; if (w > 0.01) mix(c, c, C[bk], w * 0.92); }
          if (burn > 0) mix(c, c, burn > 0.75 ? C.burnt : C.ash, Math.min(1, burn) * 0.8);
          mix(c, c, C.dirt, sm(0.25, 0.55, slope) * 0.5);
          mix(c, c, C.rock, sm(0.55, 0.95, slope));
          if (h > 150) mix(c, c, C.peak, sm(150, 300, h) * 0.7 * (1 - BW.nieve));
          if (pgc === 2) mix(c, c, C.path, 0.85);
          else if (pgc === 3 || sand > 0.2) mix(c, c, C.sand, pgc === 3 ? 1 : sand);
          else if (pgc >= 4) { const mc = C.made[Math.min(4, pgc - 4)]; c[0] = mc[0]; c[1] = mc[1]; c[2] = mc[2]; }
          if (x > CY.x0 && x < CY.x0 + CY.w && z > CY.z0 && z < CY.z0 + CY.h) mix(c, c, C.city, 0.95);
          // el relieve: la luz del noroeste, y las curvas de nivel cada 25 m
          const il = 1 / Math.sqrt(dx * dx + 1 + dz * dz), sh = (dx * 0.55 + 0.62 + dz * 0.55) * il;
          const f = 0.62 + sh * 0.5;
          c[0] *= f; c[1] *= f; c[2] *= f;
          if (h > 3 && !(pgc >= 4)) {
            const lv = Math.floor(h / 25);
            if (lv !== Math.floor(hg[k + 1] / 25) || lv !== Math.floor(hg[k + W2] / 25)) { const q = lv % 4 === 3 ? 0.7 : 0.84; c[0] *= q; c[1] *= q; c[2] *= q; }
          }
          // (y la costa, una raya)
          if (hg[k + 1] < T.SEA || hg[k - 1] < T.SEA || hg[k + W2] < T.SEA || hg[k - W2] < T.SEA) mix(c, c, C.deep, 0.5);
        }
        // el papel: todo un poco más apagado y cálido, con su grano
        mix(c, c, C.paper, 0.22);
        const gr = 0.97 + (((i * 73856093) ^ (j * 19349663)) >>> 0) % 1000 / 1000 * 0.06;
        const o = (j * PW + i) * 4;
        D[o] = Math.min(255, c[0] * gr * 255); D[o + 1] = Math.min(255, c[1] * gr * 255); D[o + 2] = Math.min(255, c[2] * gr * 255); D[o + 3] = 255;
      }
    }
    if (row >= PH && !done) {
      pctx.putImageData(img, 0, 0);
      cityBlocks();
      done = true; img = null; hg = null;
      dirty = true;
    }
  }
  // las manzanas de la ciudad, encima (más oscuras las de edificios)
  function cityBlocks() {
    const T = G.Terra, P = G.Maps && G.Maps.bigCity, CY = T.CITY;
    if (!P) return;
    const s = 1 / RES;
    for (const B of P.open) { pctx.fillStyle = 'rgba(110,108,100,0.55)'; pctx.fillRect((CY.x0 + B.x0) * s, (CY.z0 + B.z0) * s, (B.x1 - B.x0) * s, (B.z1 - B.z0) * s); }
    for (const B of P.blocks) { pctx.fillStyle = 'rgba(52,50,48,0.85)'; pctx.fillRect((CY.x0 + B.x0) * s, (CY.z0 + B.z0) * s, (B.x1 - B.x0) * s, (B.z1 - B.z0) * s); }
  }

  // ---------------- la vista ----------------
  let host = null, view = null, cv = null, ctx = null, info = null, cnt = null, on = false, shown = false, dirty = true, tRedraw = 0;
  let cx = 1250, cz = 1000, zoom = 1, player = null, say = null, sayT = 0, keyOn = false;
  const ptr = new Map();
  let drag = null;
  function build(v) {
    if (view === v && cv) return;
    view = v;
    v.innerHTML = '<div class="pk-title">Mapa <small class="mp-zone"></small></div>' +
      '<div class="mp-wrap"><canvas class="mp-cv"></canvas>' +
      '<div class="mp-btns"><button type="button" data-mp="in">+</button><button type="button" data-mp="out">−</button><button type="button" data-mp="me" title="Centrar en ti">◎</button></div>' +
      '<div class="mp-say hidden"></div></div>' +
      '<div class="mp-help"><span>Toca para poner un marcador · tócalo otra vez para quitarlo</span><b class="mp-cnt"></b></div>';
    cv = v.querySelector('.mp-cv'); ctx = cv.getContext('2d');
    info = v.querySelector('.mp-say'); cnt = v.querySelector('.mp-cnt');
    v.querySelector('.mp-btns').addEventListener('click', (e) => {
      const b = e.target.closest('[data-mp]');
      if (!b) return;
      const W = cv.clientWidth, H = cv.clientHeight;
      if (b.dataset.mp === 'in') zoomAt(W / 2, H / 2, 1.6);
      else if (b.dataset.mp === 'out') zoomAt(W / 2, H / 2, 1 / 1.6);
      else if (player) { cx = player.pos.x; cz = player.pos.z; clampView(); dirty = true; }
      if (G.Audio) G.Audio.play('ui');
    });
    cv.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      try { cv.setPointerCapture(e.pointerId); } catch (er) { /* nada */ }
      ptr.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
      if (ptr.size === 1) drag = { x0: e.offsetX, y0: e.offsetY, t0: performance.now(), moved: false, cx, cz };
      else { drag = drag ? Object.assign(drag, { moved: true }) : null; pinch = pinchState(); }
    });
    cv.addEventListener('pointermove', (e) => {
      if (!ptr.has(e.pointerId)) return;
      ptr.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
      if (ptr.size >= 2 && pinch) {
        const q = pinchState();
        if (pinch.d > 10) zoomAt(q.x, q.y, q.d / pinch.d, pinch);
        // (y lo que se mueve el centro del pellizco)
        cx -= (q.x - pinch.x) / zoom; cz -= (q.y - pinch.y) / zoom; clampView();
        pinch = q; dirty = true;
      } else if (drag) {
        const dx = e.offsetX - drag.x0, dy = e.offsetY - drag.y0;
        if (!drag.moved && Math.hypot(dx, dy) > 7) drag.moved = true;
        if (drag.moved) { cx = drag.cx - dx / zoom; cz = drag.cz - dy / zoom; clampView(); dirty = true; }
      }
    });
    const up = (e) => {
      if (!ptr.has(e.pointerId)) return;
      ptr.delete(e.pointerId);
      if (ptr.size < 2) pinch = null;
      if (ptr.size === 0) {
        if (drag && !drag.moved && performance.now() - drag.t0 < 500 && e.type === 'pointerup') tap(e.offsetX, e.offsetY);
        drag = null;
      } else if (ptr.size === 1) { const [p] = ptr.values(); drag = { x0: p.x, y0: p.y, t0: 0, moved: true, cx, cz }; }
    };
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', (e) => { e.preventDefault(); zoomAt(e.offsetX, e.offsetY, e.deltaY < 0 ? 1.25 : 0.8); }, { passive: false });
  }
  let pinch = null;
  function pinchState() {
    const P = Array.from(ptr.values());
    const a = P[0], b = P[1] || P[0];
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) };
  }
  function zoomAt(sx, sy, k) {
    const W = cv.clientWidth, H = cv.clientHeight;
    const wx = cx + (sx - W / 2) / zoom, wz = cz + (sy - H / 2) / zoom;
    const z2 = Math.max(minZoom(), Math.min(ZMAX, zoom * k));
    cx = wx - (sx - W / 2) / z2; cz = wz - (sy - H / 2) / z2; zoom = z2;
    clampView(); dirty = true;
  }
  const minZoom = () => { const W = cv ? cv.clientWidth : 400, H = cv ? cv.clientHeight : 300; return Math.max(ZMIN, Math.min(W / MW, H / MH) * 0.95); };
  function clampView() {
    const W = cv.clientWidth, H = cv.clientHeight, hw = W / 2 / zoom, hh = H / 2 / zoom;
    cx = hw * 2 >= MW ? MW / 2 : Math.max(hw, Math.min(MW - hw, cx));
    cz = hh * 2 >= MH ? MH / 2 : Math.max(hh, Math.min(MH - hh, cz));
  }
  const toWorld = (sx, sy) => ({ x: cx + (sx - cv.clientWidth / 2) / zoom, z: cz + (sy - cv.clientHeight / 2) / zoom });
  const toScreen = (x, z) => ({ x: cv.clientWidth / 2 + (x - cx) * zoom, y: cv.clientHeight / 2 + (z - cz) * zoom });
  function tell(t) { say = t; sayT = performance.now() + 2600; if (info) { info.textContent = t; info.classList.remove('hidden'); } }
  function tap(sx, sy) {
    const M = G.Marcas, w = toWorld(sx, sy), R = 16 / zoom;
    // (un marcador: fuera; una hoguera encontrada: su nombre; si no, un marcador nuevo)
    const m = M && M.near(w.x, w.z, R);
    if (m) { M.remove(m.id); tell('Marcador quitado'); if (G.Audio) G.Audio.play('ui'); dirty = true; return; }
    const H = G.Hogueras;
    if (H && H.list) {
      let best = null, bd = R;
      for (const h of H.list) { if (!H.found[h.id]) continue; const d = Math.hypot(h.x - w.x, h.z - w.z); if (d < bd) { bd = d; best = h; } }
      if (best) { tell(best.name); return; }
    }
    if (!M || w.x < 0 || w.z < 0 || w.x > MW || w.z > MH) return;
    const nm = M.add(w.x, w.z);
    if (!nm) { tell('Ya tienes ' + M.MAX + ' marcadores: toca alguno para quitarlo'); return; }
    tell('Marcador puesto: se ve en la brújula');
    if (G.Audio) G.Audio.play('ui');
    dirty = true;
  }
  // los nombres de las regiones (con el mapa lejos) y de los sitios (de cerca)
  const REGIONS = [['El bosque de la niebla', 2170, 470], ['El pinar de la tormenta', 640, 430], ['La marisma', 470, 1110], ['La tierra arrasada', 1500, 985],
    ['El páramo rojo', 2130, 1180], ['La península de otoño', 1060, 1690], ['El lago', 1300, 620], ['La ciudad', 1152, 960]];
  function draw() {
    if (!cv || !ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight;
    if (!W || !H) return;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    if (zoom < minZoom()) { zoom = minZoom(); clampView(); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#2b3438'; ctx.fillRect(0, 0, W, H);
    // el papel
    const a = toScreen(0, 0);
    if (done) { ctx.imageSmoothingEnabled = true; ctx.drawImage(paper, a.x, a.y, MW * zoom, MH * zoom); }
    else { ctx.fillStyle = '#c9bf9f'; ctx.fillRect(a.x, a.y, MW * zoom, MH * zoom); ctx.fillStyle = '#3a2e22'; ctx.font = '13px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('Dibujando el mapa… ' + Math.round(Math.max(0, row) / PH * 100) + ' %', W / 2, H / 2); }
    // las rutas y la vía
    const Ci = G.Ciudad;
    if (Ci && Ci.roads) {
      ctx.save(); ctx.translate(W / 2 - cx * zoom, H / 2 - cz * zoom); ctx.scale(zoom, zoom);
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      for (const r of Ci.roads()) {
        if (!r.pts || r.pts.length < 2) continue;
        ctx.beginPath(); ctx.moveTo(r.pts[0][0], r.pts[0][1]);
        for (let i = 1; i < r.pts.length; i++) ctx.lineTo(r.pts[i][0], r.pts[i][1]);
        ctx.strokeStyle = 'rgba(58,46,34,0.75)'; ctx.lineWidth = Math.max(r.w + 2, 2.6 / zoom); ctx.stroke();
        ctx.strokeStyle = r.main ? 'rgba(214,196,156,0.95)' : 'rgba(190,176,140,0.9)'; ctx.lineWidth = Math.max(r.w, 1.3 / zoom); ctx.stroke();
      }
      const rl = Ci.rails;
      if (rl && rl.length > 1) {
        ctx.beginPath(); ctx.moveTo(rl[0][0], rl[0][1]);
        for (let i = 1; i < rl.length; i++) ctx.lineTo(rl[i][0], rl[i][1]);
        ctx.strokeStyle = 'rgba(40,34,30,0.85)'; ctx.lineWidth = Math.max(2, 1.6 / zoom); ctx.setLineDash([6 / zoom, 4 / zoom]); ctx.stroke(); ctx.setLineDash([]);
      }
      ctx.restore();
    }
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    // los nombres de las regiones (lejos) y de los sitios (cerca)
    if (zoom < 0.9) {
      ctx.font = 'italic 600 ' + (zoom < 0.3 ? 11 : 13) + 'px Georgia, serif';
      for (const [n, x, z] of REGIONS) { const s = toScreen(x, z); txt(n, s.x, s.y, 'rgba(40,30,22,0.8)', 'rgba(232,222,196,0.55)'); }
    }
    const PG = G.Pegados;
    if (zoom >= 0.45 && PG && PG.sites) {
      ctx.font = '600 11px system-ui, sans-serif';
      for (const s of PG.sites) {
        if (s.nested && zoom < 1) continue;
        const cc = s.core, p = toScreen(s.x + (cc[0] + cc[2]) / 2, s.z + (cc[1] + cc[3]) / 2);
        if (p.x < -80 || p.y < -20 || p.x > W + 80 || p.y > H + 20) continue;
        txt(s.name, p.x, p.y, '#f4efe4', 'rgba(20,16,12,0.7)');
      }
    }
    // los puntos de interés (las torres, el silo, las estaciones, el humo; los escondites marcados)
    const RN = G.Rincones;
    if (RN && RN.active) {
      ctx.font = '600 10.5px system-ui, sans-serif';
      for (const q of RN.pois) {
        const sc = toScreen(q.x, q.z);
        if (sc.x < -40 || sc.y < -20 || sc.x > W + 40 || sc.y > H + 20) continue;
        ctx.fillStyle = q.kind === 'escondite' ? '#e8c14a' : q.kind === 'campamento' ? '#8a8580' : q.kind === 'estacion' ? '#a3291f' : '#2b2219';
        ctx.strokeStyle = 'rgba(244,239,228,0.9)'; ctx.lineWidth = 1.5;
        ctx.beginPath();
        if (q.kind === 'torre' || q.kind === 'antena') { ctx.moveTo(sc.x, sc.y - 7); ctx.lineTo(sc.x + 5, sc.y + 5); ctx.lineTo(sc.x - 5, sc.y + 5); ctx.closePath(); }
        else if (q.kind === 'escondite') { ctx.moveTo(sc.x - 5, sc.y - 5); ctx.lineTo(sc.x + 5, sc.y + 5); ctx.moveTo(sc.x + 5, sc.y - 5); ctx.lineTo(sc.x - 5, sc.y + 5); ctx.strokeStyle = '#a3291f'; ctx.lineWidth = 3; ctx.stroke(); continue; }
        else ctx.rect(sc.x - 4, sc.y - 4, 8, 8);
        ctx.fill(); ctx.stroke();
        if (zoom >= 0.7 && q.name) txt(q.name, sc.x, sc.y + 13, '#f4efe4', 'rgba(20,16,12,0.7)');
      }
    }
    // las hogueras encontradas
    const Hg = G.Hogueras;
    if (Hg && Hg.list) for (const h of Hg.list) {
      if (!Hg.found[h.id]) continue;
      const s = toScreen(h.x, h.z);
      if (s.x < -20 || s.y < -20 || s.x > W + 20 || s.y > H + 20) continue;
      const g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, 11);
      g.addColorStop(0, 'rgba(255,214,120,0.95)'); g.addColorStop(0.4, 'rgba(240,170,70,0.55)'); g.addColorStop(1, 'rgba(240,170,70,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(s.x, s.y, 11, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff3d0'; ctx.beginPath(); ctx.moveTo(s.x, s.y - 5); ctx.quadraticCurveTo(s.x + 4, s.y, s.x, s.y + 4); ctx.quadraticCurveTo(s.x - 4, s.y, s.x, s.y - 5); ctx.fill();
      if (zoom >= 1.1) { ctx.font = '11px system-ui, sans-serif'; txt(h.name, s.x, s.y + 15, '#ffe9b8', 'rgba(20,16,12,0.75)'); }
    }
    // los marcadores
    const M = G.Marcas;
    if (M) for (const m of M.list) {
      const s = toScreen(m.x, m.z);
      ctx.fillStyle = M.COLS[m.c % M.COLS.length]; ctx.strokeStyle = 'rgba(20,16,12,0.9)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.bezierCurveTo(s.x - 9, s.y - 11, s.x - 7, s.y - 21, s.x, s.y - 21); ctx.bezierCurveTo(s.x + 7, s.y - 21, s.x + 9, s.y - 11, s.x, s.y); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(20,16,12,0.85)'; ctx.beginPath(); ctx.arc(s.x, s.y - 14, 2.6, 0, Math.PI * 2); ctx.fill();
    }
    // la moto
    const Mo = G.Moto;
    if (Mo && Mo.active && Mo.state && !Mo.riding) {
      const s = toScreen(Mo.state.x, Mo.state.z);
      ctx.fillStyle = '#d8d2c4'; ctx.strokeStyle = '#1c1a18'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(s.x - 4, s.y + 1, 3, 0, Math.PI * 2); ctx.arc(s.x + 4, s.y + 1, 3, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(s.x - 4, s.y + 1); ctx.lineTo(s.x, s.y - 3); ctx.lineTo(s.x + 4, s.y + 1); ctx.stroke();
    }
    // tú: la flecha (hacia donde miras)
    if (player) {
      const s = toScreen(player.pos.x, player.pos.z), f = player.facing || 0, fx = Math.sin(f), fz = Math.cos(f);
      const px = -fz, pz = fx;
      ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#1a1612'; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(s.x + fx * 11, s.y + fz * 11);
      ctx.lineTo(s.x - fx * 7 + px * 7, s.y - fz * 7 + pz * 7);
      ctx.lineTo(s.x - fx * 3, s.y - fz * 3);
      ctx.lineTo(s.x - fx * 7 - px * 7, s.y - fz * 7 - pz * 7);
      ctx.closePath(); ctx.stroke(); ctx.fill();
    }
    // la escala
    const sc = zoom > 1.5 ? 50 : zoom > 0.6 ? 100 : zoom > 0.25 ? 250 : 500, sl = sc * zoom;
    ctx.fillStyle = 'rgba(20,16,12,0.75)'; ctx.fillRect(10, H - 14, sl, 3);
    ctx.font = '10px system-ui, sans-serif'; ctx.textAlign = 'left'; txt(sc + ' m', 10, H - 22, '#f4efe4', 'rgba(20,16,12,0.7)');
    // el norte
    ctx.textAlign = 'center'; ctx.font = '700 12px Georgia, serif'; txt('N', W - 18, 16, '#f4efe4', 'rgba(20,16,12,0.8)');
    ctx.beginPath(); ctx.moveTo(W - 18, 24); ctx.lineTo(W - 22, 34); ctx.lineTo(W - 14, 34); ctx.closePath(); ctx.fillStyle = '#f4efe4'; ctx.fill();
  }
  function txt(t, x, y, fill, stroke) { ctx.lineWidth = 3; ctx.strokeStyle = stroke; ctx.strokeText(t, x, y); ctx.fillStyle = fill; ctx.fillText(t, x, y); }

  const MapaMundo = {
    get ready() { return done; },
    get open() { return shown; },
    init(h) {
      host = h; on = true; startBake();
      // (N, con teclado: abrir la mochila en el mapa, o cerrarla)
      if (!keyOn) {
        keyOn = true;
        window.addEventListener('keydown', (e) => {
          if (!on || e.repeat || e.code !== 'KeyN' || !host || !host.player || host.player.dead) return;
          const tag = e.target && e.target.tagName; if (tag === 'INPUT' || tag === 'TEXTAREA') return;
          if (document.body.classList.contains('paused') || (G.Hogueras && G.Hogueras.busy)) return;
          const B = G.Backpack;
          if (!B) return;
          if (B.isOpen) { if (shown) B.close(true); return; }
          if (G.Input && !G.Input.enabled) return;
          B.open(host.player, 'mapa');
        });
      }
    },
    // la pestaña de la mochila: se arma la primera vez y se centra en ti cada vez que se abre
    show(v, p) {
      player = p || player; build(v); shown = true;
      if (player) { cx = player.pos.x; cz = player.pos.z; }
      requestAnimationFrame(() => { if (!cv) return; if (zoom < minZoom()) zoom = minZoom(); clampView(); draw(); });
      const Mm = G.Marcas, zt = v.querySelector('.mp-zone');
      if (cnt && Mm) cnt.textContent = Mm.list.length + ' / ' + Mm.MAX;
      if (zt && G.Pegados && player) { const s = G.Pegados.siteAt ? G.Pegados.siteAt(player.pos.x, player.pos.z) : null; zt.textContent = s ? s.name : (G.Terra && G.Terra.biomeName ? (G.Terra.BNAME[G.Terra.biomeName(player.pos.x, player.pos.z, player.pos.y)] || '') : ''); }
      info.classList.add('hidden');
      dirty = true;
    },
    hide() { shown = false; ptr.clear(); drag = null; pinch = null; },
    update(dt, p) {
      if (!on) return;
      player = p || player;
      if (!paper) startBake();
      else if (!done) bakeRows(shown ? 10 : 3.5);
      if (!shown) return;
      tRedraw -= dt;
      if (dirty || tRedraw <= 0 || !done) {
        dirty = false; tRedraw = 0.2;
        draw();
        if (cnt && G.Marcas) cnt.textContent = G.Marcas.list.length + ' / ' + G.Marcas.MAX;
        if (info && say && performance.now() > sayT) { info.classList.add('hidden'); say = null; }
      }
    },
    dispose() { on = false; shown = false; },
    _bakeAll() { startBake(); while (!done) bakeRows(1e9); }
  };
  G.MapaMundo = MapaMundo;
})();
