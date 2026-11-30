// Los rincones del mundo abierto (2026-11): lo que hay entre un sitio y otro para que valga la pena desviarse.
//   - en las rutas: autos abandonados, choques, la camioneta volcada, el colectivo cruzado, puestos de control
//     militares, carteles (con el sitio más cercano y a cuántos km), estaciones de servicio (con surtidores)
//   - en el campo: carpas (a veces con quien no salió), cruces en una loma, cuerpos con su rastro de sangre, casas
//     tapiadas, paredes con grafitis, campamentos con el fuego todavía encendido (el humo se ve desde lejos)
//   - los puntos de interés, que se ven de lejos: torres de radio (con su luz roja), silos con su granero, la
//     antena, el puente roto
//   - escondites: solo aparecen en el mapa si encuentras la nota que los marca (lo mejor está ahí)
// Cada rincón tiene lo suyo: botín en el suelo (vuelve a los 45 minutos), gasolina (bidones, el tanque de los autos,
// los surtidores), notas (se guardan en la mochila), a veces un infectado haciendo algo (comiendo un cuerpo,
// golpeando la puerta de la casa tapiada, dormido junto a la carpa) y, de vez en cuando, algo raro: un arma de
// fuego con munición, molotovs, el botiquín bueno. Todo se decide al empezar (siempre igual en la misma partida);
// las mallas se arman al acercarse y se desarman al alejarse. Chocan (G.Rincones.hit) y los árboles y el pasto no
// crecen encima (G.Rincones.near).
(function () {
  'use strict';
  const G = window.Game = window.Game || {};
  const KEY = 'ceniza.rincones', GC = 32;
  const BUILD_R = 320, POI_R = 2200, LOOT_R = 70, LOOT_OUT = 120, GUARD_R = 46, BACK_T = 45 * 60, GAS_BACK = 60 * 60;
  const P = Math.PI;
  let sites = [], grid = new Map(), cover = new Map(), group = null, mat = null, txtMat = null, gasGeo = null, gasMat = null;
  let scene = null, host = null, on = false, st = null, saveT = 0, prop = null, near = null, scanT = 0, builtT = 0, placed = false;
  const lights = [], smokes = [], fires = [];
  const T = () => G.Terra;
  function rng(seed) { let s = (seed * 2654435761) >>> 0 || 1; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const load = () => { try { const d = JSON.parse(localStorage.getItem(KEY) || 'null'); if (d && d.taken) return d; } catch (e) { /* nada */ } return { taken: {}, gone: {}, killed: {}, read: {}, clock: 0 }; };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* nada */ } };

  // ---------------- las notas ----------------
  const LORE = {
    mun_carpa1: { title: 'Diario mojado', where: 'En una carpa, al costado del camino', text: 'Día 9. El agua del lago tiene gusto a metal. Lo hervimos igual.\nDía 11. Tomás tose. Dice que no es nada.\nDía 12. Tomás ya no tose.\nDía 13. Me voy al refugio de la 13. Si alguien lee esto: no te quedes de noche al lado del agua.' },
    mun_carpa2: { title: 'Lista de cosas', where: 'Dentro de una carpa', text: '- dos latas (una abollada)\n- media botella de agua\n- el cuchillo de papá\n- la foto\n\nSi me muero, que alguien se quede con el cuchillo. La foto no.' },
    mun_puesto: { title: 'Orden de evacuación', where: 'En un puesto de control militar', text: 'A TODO EL PERSONAL: el puesto se abandona a las 18:00. Los civiles que lleguen después NO deben cruzar.\nSe repite: NO deben cruzar.\n\n(alguien escribió abajo, a lápiz: «llegamos a las 18:20»)' },
    mun_radio: { title: 'Lo que dice la radio', where: 'La radio del puesto militar', text: '…repetimos: el Capitolio no es zona segura. Los grupos armados de la zona (que se hacen llamar Escorpiones) controlan los accesos. No se acerquen. Se recomienda… [estática] …al norte, por la ruta del este… [estática]' },
    mun_auto: { title: 'Nota en el parabrisas', where: 'En un auto abandonado', text: 'Se nos acabó la nafta acá. Seguimos a pie hacia Oceanside. Si ves a Clara (pelo rojo, campera verde), decile que la esperamos en el puerto.' },
    mun_colectivo: { title: 'Ticket de colectivo', where: 'En el colectivo cruzado', text: 'Línea 13 · Terminal → Puerto.\nEn el dorso, con birome: «el chofer se convirtió en la curva. los que estábamos atrás nos bajamos por la ventana. los de adelante no»' },
    mun_cruces: { title: 'Tabla clavada en una cruz', where: 'Junto a las cruces de la loma', text: 'Acá descansan Rosa, Miguel y el perro. Los enterramos bien hondo para que no se levanten.\nSi se levantan, perdón.' },
    mun_cadaver: { title: 'Carta sin terminar', where: 'En el bolsillo de un cuerpo', text: 'Mamá: llegué hasta la estación de servicio. Hay más gente acá, dicen que los de la torre de radio todavía transmiten. Mañana voy a…' },
    mun_tapiada: { title: 'Cartel en la puerta', where: 'En la puerta de una casa tapiada', text: 'NO ABRIR.\nMI FAMILIA ESTÁ ADENTRO.\nNO ESTÁN BIEN.\nNO ABRIR.' },
    mun_torre: { title: 'Bitácora del operador', where: 'En la casilla de la torre de radio', text: 'Seguimos transmitiendo en la 98.3 cada hora en punto. Nadie contesta desde hace cuatro días.\nSe me terminan las pilas de la linterna. La luz roja de arriba funciona sola, con el panel. Eso me consuela: alguien la ve.' },
    mun_silo: { title: 'Cuaderno del granero', where: 'En el granero del silo', text: 'El maíz alcanza para todo el invierno si somos cuatro. Somos dos. Alcanza para dos inviernos.\nNo sé si eso es una buena noticia.' },
    mun_estacion: { title: 'Pizarra de la estación', where: 'En la estación de servicio', text: 'NAFTA: AGOTADA (en los surtidores queda algo, con la bomba a mano)\nAGUA: NO\nGENTE: SÍ, ATRÁS (mentira, se fueron todos)' },
    mun_campa: { title: 'Nota junto al fuego', where: 'En un campamento con el fuego encendido', text: 'Si llegaste por el humo: bien, eso queríamos. Fuimos a buscar agua. Volvemos antes de que oscurezca. Podés quedarte junto al fuego. No toques las latas.' },
    mun_mapa1: { title: 'Mapa dibujado a mano (1)', where: 'Doblado en una mochila', text: 'Una cruz roja y una flecha: «lo que juntamos, para cuando volvamos». Está marcado en tu mapa.' },
    mun_mapa2: { title: 'Mapa dibujado a mano (2)', where: 'Doblado en una mochila', text: '«Escondite del cabo Ruiz: armas, no decirle al sargento». Está marcado en tu mapa.' },
    mun_mapa3: { title: 'Mapa dibujado a mano (3)', where: 'Doblado en una mochila', text: '«Debajo de la lona, junto a las piedras». Está marcado en tu mapa.' },
    mun_mapa4: { title: 'Mapa dibujado a mano (4)', where: 'Doblado en una mochila', text: '«Para Clara». Está marcado en tu mapa.' }
  };
  const WALLS = ['NO VAYAN AL CAPITOLIO', 'LOS ESCORPIONES MIENTEN', 'EL AGUA DEL LAGO MATA', 'SEGUIMOS VIVOS · REFUGIO 13', 'NO ABRIR · MUERTOS DENTRO', 'CLARA: TE ESPERAMOS EN EL PUERTO', '¿DÓNDE ESTABA DIOS?', 'ZONA EVACUADA 14/03', 'DE NOCHE NO', 'ACÁ NO HAY NADA'];

  // ---------------- qué tiene cada clase ----------------
  // botín común (el de los rincones; algo más de curas y munición que el de las casas)
  const LOOT = { sv_lata: 6, sv_atun: 4, sv_galletas: 5, sv_agua: 9, sv_sucia: 4, sv_sup: 4, venda: 7, alcohol: 4, trapo: 6, mun_9mm: 3, mun_cartucho: 2, clavos: 2, botella: 3 };
  const LOOT_MIL = { mun_9mm: 6, mun_cartucho: 4, mun_rifle: 3, venda: 5, alcohol: 3, sv_lata: 4, sv_agua: 5, humo: 2, molotov: 1 };
  const RARE = [['pistola', '9mm', 12], ['escopeta', 'cartucho', 6], ['revolver', 'revolver', 10], ['rifle', 'rifle', 6], ['doble', 'cartucho', 6]];
  function pickW(r, tab) { let s = 0; for (const k in tab) s += tab[k]; let x = r() * s; for (const k in tab) { x -= tab[k]; if (x <= 0) return k; } return Object.keys(tab)[0]; }
  const HITS = {
    auto: [[0, 0, 0.95, 2.2, 0]], camioneta: [[0, 0, 1.03, 2.65, 0]], volcada: [[0.25, 0, 1.25, 2.65, 0]], colectivo: [[0, 0, 1.3, 5.3, 0]], jeep: [[0, 0, 0.9, 1.95, 0]],
    carpa: [[0, 0, 1.1, 1.3, 0]], tapiada: [[0, 0, 3.3, 3.9, 0]], pared: [[0, 0, 2.75, 0.15, 0]], cartel: [[-1.1, 0, 0.12, 0.12, 0], [1.1, 0, 0.12, 0.12, 0]],
    puesto: [[0, 2.6, 2.3, 0.25, 0], [-2.4, 0.6, 0.25, 1.8, 0], [2.4, 0.6, 0.25, 1.8, 0], [4.6, 3.4, 0.2, 0.2, 0]],
    estacion: [[-4, -2.5, 0.2, 0.2, 0], [4, -2.5, 0.2, 0.2, 0], [-4, 2.5, 0.2, 0.2, 0], [4, 2.5, 0.2, 0.2, 0], [0, 0, 2.0, 0.7, 0], [0, -8, 4.05, 2.3, 0]],
    torre: [[0, 0, 2.0, 2.0, 0], [4.5, 1, 1.5, 1.2, 0]], silo: [[0, 0, 3.2, 3.2, 0], [9, 0, 4, 5.5, 0]], antena: [[0, 0, 2, 2, 0]], caja: [[0, 0, 0.6, 0.45, 0]]
  };

  // ---------------- un rincón: piezas, cosas y qué pasa ----------------
  // part: [modelo, lx, lz, ry, opciones]; loot: [lx, lz, id?]; gas: [lx, lz, litros, etiqueta]; guard: [lx, lz, actividad, mira a (lx, lz)]
  function template(kind, r, o) {
    const T0 = { parts: [], loot: [], gas: [], guards: [], note: null, rare: null, walls: [], fire: null, smoke: false, light: null, rad: 6, name: null };
    const L = (n, x, z, spread) => { for (let i = 0; i < n; i++) T0.loot.push([x + (r() - 0.5) * (spread || 1.2), z + (r() - 0.5) * (spread || 1.2)]); };
    switch (kind) {
      case 'auto':
        T0.parts.push(['auto', 0, 0, 0, {}]); L(1 + (r() < 0.5 ? 1 : 0), 1.5, 0.3);
        if (r() < 0.45) T0.gas.push([0.2, -2.7, 1 + Math.round(r() * 2), 'tanque']);
        if (r() < 0.12) T0.gas.push([1.6, -1.5, 5, 'bidon']);
        if (r() < 0.25) T0.note = 'mun_auto';
        T0.rad = 4; break;
      case 'choque':
        T0.parts.push(['auto', 0, 0, 0.25, { hood: true }], ['auto', 1.6, 3.9, 2.3, { door: true }]);
        L(2, 2.6, -0.5, 2);
        if (r() < 0.5) T0.gas.push([0, -2.7, 1 + Math.round(r() * 2), 'tanque']);
        if (r() < 0.45) { T0.parts.push(['cadaver', 3.2, -1.6, 1.2, {}]); T0.loot.push([3.0, -1.3]); if (r() < 0.6) T0.guards.push([4.1, -1.0, 'come', 3.2, -1.6]); }
        T0.rad = 7; break;
      case 'volcada':
        T0.parts.push(['camioneta', 0, 0, 0, { over: true }]); L(2, -1.6, 1.0, 2.2);
        if (r() < 0.4) T0.gas.push([-1.8, -1.8, 5, 'bidon']);
        if (r() < 0.3) { T0.parts.push(['cadaver', 2.6, 2.2, 2.0, {}]); if (r() < 0.5) T0.guards.push([3.3, 2.9, 'come', 2.6, 2.2]); }
        T0.rad = 6; break;
      case 'colectivo':
        T0.parts.push(['colectivo', 0, 0, 0, {}]); L(2 + (r() < 0.5 ? 1 : 0), 2.3, 3.5, 2.5);
        T0.walls.push('side');
        T0.guards.push([2.0, 6.5, 'duerme', 0, 0]);
        if (r() < 0.5) T0.guards.push([-2.2, -4.0, 'duerme', 0, -6]);
        if (r() < 0.45) T0.note = 'mun_colectivo';
        T0.rad = 8; break;
      case 'puesto':
        T0.parts.push(['puesto', 0, 0, 0, {}], ['jeep', 6.0, -2.0, 1.4, {}]);
        for (let i = 0; i < 3; i++) T0.loot.push([-0.8 + r() * 2.2, -0.6 + r() * 0.8, pickW(r, LOOT_MIL)]);
        if (r() < 0.7) T0.gas.push([6.3, 0.6, 5, 'bidon']);
        if (r() < 0.4) T0.gas.push([-1.4, 1.4, 5, 'bidon']);
        T0.note = r() < 0.5 ? 'mun_radio' : 'mun_puesto';
        T0.guards.push([1.5, 4.5, 'duerme', 0, 8]);
        if (r() < 0.6) T0.guards.push([-3.5, -2.5, 'duerme', 0, -6]);
        if (r() < 0.3) T0.rare = [0.9, -1.1];
        T0.rad = 9; T0.name = 'Puesto militar'; break;
      case 'cartel':
        T0.parts.push(['cartel', 0, 0, 0, {}]); T0.walls.push('sign'); T0.rad = 2; break;
      case 'estacion':
        T0.parts.push(['estacion', 0, 0, 0, {}], ['auto', 5.5, 0.5, 0.15, {}]);
        T0.gas.push([-1.2, 0.95, 6, 'surtidor'], [1.2, 0.95, 6, 'surtidor']);
        if (r() < 0.6) T0.gas.push([-3.2, -5.2, 5, 'bidon']);
        L(3, -1.0, -5.0, 4);
        T0.note = 'mun_estacion';
        T0.guards.push([2.5, -5.0, 'duerme', 0, -8]);
        if (r() < 0.7) T0.guards.push([-5.5, 3.5, 'duerme', 0, 0]);
        if (r() < 0.2) T0.rare = [-2.6, -6.6];
        T0.rad = 13; T0.name = 'Estación de servicio'; break;
      case 'carpa': {
        const skel = r() < 0.5;
        T0.parts.push(['carpa', 0, 0, 0, { skel }]); L(1 + (r() < 0.5 ? 1 : 0), -0.3, 0.2, 0.8);
        if (r() < 0.12) T0.gas.push([1.6, -0.6, 5, 'bidon']);
        if (r() < 0.55) T0.note = r() < 0.5 ? 'mun_carpa1' : 'mun_carpa2';
        if (!skel && r() < 0.4) T0.guards.push([1.8, 2.2, 'duerme', 0, 0]);
        if (r() < 0.08) T0.rare = [-0.4, -0.6];
        T0.rad = 4; break;
      }
      case 'campamento':
        T0.parts.push(['carpa', -2.4, 0, 0.4, {}], ['carpa', 2.6, -0.8, -0.5, {}]);
        T0.fire = [0, 2.6]; T0.smoke = true;
        L(3, 0.2, 1.0, 3);
        T0.gas.push([3.6, 2.0, 5, 'bidon']);
        T0.note = 'mun_campa';
        T0.rad = 8; T0.name = 'Humo'; break;
      case 'cruces':
        T0.parts.push(['cruces', 0, 0, 0, {}]); if (r() < 0.6) T0.note = 'mun_cruces'; T0.rad = 5; break;
      case 'cadaver':
        T0.parts.push(['cadaver', 0, 0, 0, {}], ['rastro', 0.3, 4.2, 0.1, { len: 7 }]); T0.loot.push([0.3, 0.5]);
        if (r() < 0.6) T0.guards.push([0.9, 0.8, 'come', 0, 0]);
        if (r() < 0.45) T0.note = 'mun_cadaver';
        T0.rad = 3; break;
      case 'tapiada':
        T0.parts.push(['tapiada', 0, 0, 0, {}]); T0.walls.push('wall');
        T0.loot.push([2.2, 4.6]);
        if (r() < 0.65) T0.guards.push([0, 4.6, 'golpea', 0, 3.8]);
        T0.note = r() < 0.5 ? 'mun_tapiada' : null;
        if (r() < 0.2) T0.rare = [-2.5, -4.8];
        T0.rad = 6; break;
      case 'pared':
        T0.parts.push(['pared', 0, 0, 0, {}]); T0.walls.push('wall'); if (r() < 0.5) T0.loot.push([1.0, 1.2]); T0.rad = 4; break;
      case 'torre':
        T0.parts.push(['torre', 0, 0, 0, {}]); L(2, 4.5, 3.4, 1.5); if (r() < 0.35) T0.gas.push([6.4, 1.2, 5, 'bidon']);
        T0.note = 'mun_torre'; T0.light = [0, 44.1, 0]; T0.rad = 7; T0.name = 'Torre de radio'; break;
      case 'silo':
        T0.parts.push(['silo', 0, 0, 0, {}]); L(3, 9, 6.6, 2.5); T0.gas.push([12.6, 4.5, 5, 'bidon']);
        T0.guards.push([9, 8.5, 'duerme', 9, 4]); if (r() < 0.6) T0.guards.push([4.5, -3.5, 'duerme', 0, 0]);
        T0.note = 'mun_silo'; if (r() < 0.3) T0.rare = [11.5, -2]; T0.rad = 15; T0.name = 'El silo'; break;
      case 'antena':
        T0.parts.push(['antena', 0, 0, 0, {}]); L(2, 0.5, 3.4, 1.5); T0.rad = 5; T0.name = 'La antena'; break;
      case 'puente':
        T0.parts.push(['puente', 0, 0, 0, { len: o.len }]); T0.rad = 4; T0.name = 'El puente roto'; T0.flat = true; break;
      case 'escondite':
        T0.parts.push(['caja', 0, 0, 0, {}]); T0.rare = [0.9, 0.2];
        for (let i = 0; i < 2; i++) T0.loot.push([-0.8 + r() * 1.6, 0.9 + r() * 0.4, pickW(r, LOOT_MIL)]);
        T0.gas.push([-1.1, -0.5, 5, 'bidon']);
        T0.rad = 3; T0.hidden = true; break;
    }
    return T0;
  }
  // (el escondite: una caja de madera bajo una lona, con piedras)
  function caja(r) {
    const m = new G.Mesher();
    m.box(0, 0.3, 0, 1.1, 0.6, 0.8, 0x6b5843);
    m.box(0, 0.62, 0, 1.15, 0.05, 0.85, 0x5a4632);
    m.box(0.1, 0.66, 0, 1.6, 0.04, 1.5, 0x4f5a3c, 0.2, 0, 0.1);
    for (let i = 0; i < 5; i++) { const a = i / 5 * P * 2; m.sphere(Math.cos(a) * 0.9, 0.12, Math.sin(a) * 0.8, 0.22, 0.16, 0.2, 0x7a776f, 0); }
    return { geo: m.build() };
  }

  // ---------------- dónde ----------------
  function freeAt(x, z, rad, roadOk) {
    const t = T();
    if (!t.inMap(x, z)) return false;
    for (const [ox, oz] of [[0, 0], [rad, 0], [-rad, 0], [0, rad], [0, -rad]]) {
      const h = t.ground(x + ox, z + oz);
      if (h < t.water(x + ox, z + oz) + 0.6) return false;
    }
    if (t.slope(x, z) > 0.3) return false;
    if (t.cityDist(x, z) < 30 + rad) return false;
    if (t.RIVER && t.RIVER.at(x, z).d < 20 + rad) return false;
    if (G.Pegados && G.Pegados.near(x, z, rad + (roadOk ? 5 : 14))) return false;
    if (G.TerraRuins && G.TerraRuins.near(x, z, rad + (roadOk ? 2 : 5))) return false;
    if (G.Hogueras && G.Hogueras.near(x, z, rad + 10)) return false;
    if (!roadOk && G.Ciudad && G.Ciudad.roadDist(x, z) < rad + 6) return false;
    for (const s of sites) if (Math.hypot(s.x - x, s.z - z) < s.rad + rad + 26) return false;
    return true;
  }
  function addSite(kind, x, z, a, seed, o) {
    const r = rng(seed), tp = template(kind, r, o || {});
    const s = { id: kind + '_' + sites.length, kind, x, z, a, seed, rad: tp.rad, tp, poi: !!tp.name && kind !== 'estacion' && kind !== 'puesto', name: tp.name, hidden: !!tp.hidden, mesh: null, txt: null, cut: 0 };
    // lo que choca (en el mundo)
    const ca = Math.cos(a), sa = Math.sin(a);
    const W = (lx, lz) => [x + lx * ca + lz * sa, z - lx * sa + lz * ca];
    s.W = W;
    s.hits = [];
    for (const [m, lx, lz, ry, po] of tp.parts) {
      const hk = m === 'camioneta' && po && po.over ? 'volcada' : m;
      const pr = ry + a, pc = Math.cos(ry), ps = Math.sin(ry);
      for (const [hx, hz, hw, hd, hr] of (HITS[hk] || [])) {
        const [wx, wz] = W(lx + hx * pc + hz * ps, lz - hx * ps + hz * pc);
        s.hits.push([wx, wz, hw, hd, pr + hr]);
      }
    }
    for (const h of s.hits) {
      const R = Math.hypot(h[2], h[3]);
      for (let gx = Math.floor((h[0] - R) / GC); gx <= Math.floor((h[0] + R) / GC); gx++) for (let gz = Math.floor((h[1] - R) / GC); gz <= Math.floor((h[1] + R) / GC); gz++) {
        const k = gx * 1000 + gz; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(h);
      }
    }
    if (!tp.flat) for (let gx = Math.floor((x - s.rad) / GC); gx <= Math.floor((x + s.rad) / GC); gx++) for (let gz = Math.floor((z - s.rad) / GC); gz <= Math.floor((z + s.rad) / GC); gz++) {
      const k = gx * 1000 + gz; if (!cover.has(k)) cover.set(k, []); cover.get(k).push(s);
    }
    // las cosas: botín, gasolina, guardias, la nota, lo raro (en coordenadas del mundo, con su clave para guardar)
    s.loot = tp.loot.map((l, i) => { const [wx, wz] = W(l[0], l[1]); return { x: wx, z: wz, id: l[2] || pickW(r, LOOT), key: s.id + ':l' + i, it: null }; });
    s.gas = tp.gas.map((g, i) => { const [wx, wz] = W(g[0], g[1]); return { x: wx, z: wz, l: g[2], kind: g[3], key: s.id + ':g' + i, mesh: null }; });
    s.guards = tp.guards.map((g, i) => {
      const [wx, wz] = W(g[0], g[1]), [tx, tz] = W(g[3], g[4]);
      return { x: wx, z: wz, act: g[2], face: Math.atan2(tx - wx, tz - wz), key: s.id + ':z' + i, zb: null, sndT: 1 + r() * 3, kind: r() < 0.8 ? 'corredor' : 'chasq' };
    });
    if (tp.rare) { const [wx, wz] = W(tp.rare[0], tp.rare[1]); const q = RARE[Math.floor(r() * RARE.length)]; s.rare = { x: wx, z: wz, gun: q[0], ammo: q[1], n: q[2], key: s.id + ':rare' }; }
    if (tp.note) { const p0 = tp.parts[0]; const [wx, wz] = W(p0[1] + 1.2, p0[2] + 1.0); s.note = { x: wx, z: wz, id: tp.note }; }
    if (tp.fire) { const [wx, wz] = W(tp.fire[0], tp.fire[1]); s.fire = { x: wx, z: wz }; }
    if (tp.light) { const [wx, wz] = W(tp.light[0], tp.light[2]); s.light = { x: wx, z: wz, y: tp.light[1] }; }
    s.smoke = tp.smoke;
    s.see = s.poi || s.smoke ? POI_R : BUILD_R;
    sites.push(s);
    return s;
  }
  // los carteles: el sitio con nombre más cercano (a más de 300 m) y a cuántos km
  function signText(x, z) {
    let best = null, bd = 1e9;
    const PG = G.Pegados;
    if (PG && PG.sites) for (const s of PG.sites) { if (s.nested) continue; const d = Math.hypot(s.x - x, s.z - z); if (d > 300 && d < bd) { bd = d; best = s.name; } }
    const cd = Math.hypot(G.Terra.CITY.x0 + 96 - x, G.Terra.CITY.z0 + 96 - z);
    if (cd > 300 && cd < bd) { bd = cd; best = 'La ciudad'; }
    return best ? [String(best).toUpperCase(), (bd / 1000).toFixed(1).replace('.', ',') + ' km'] : ['ZONA RESTRINGIDA', ''];
  }
  function placeAll() {
    sites = []; grid = new Map(); cover = new Map();
    const t = T(), R0 = rng(91731);
    // 1) en las rutas: cada 170 a 260 m algo (más cosas en las principales)
    const roads = G.Ciudad && G.Ciudad.roads ? G.Ciudad.roads() : [];
    let seed = 1000;
    for (const rd of roads) {
      const pts = rd.pts;
      if (!pts || pts.length < 2) continue;
      let acc = 0, next = 90 + R0() * 120;
      for (let i = 1; i < pts.length; i++) {
        const ax = pts[i - 1][0], az = pts[i - 1][1], bx = pts[i][0], bz = pts[i][1], L = Math.hypot(bx - ax, bz - az);
        if (L < 0.01) continue;
        while (acc + L >= next) {
          const u = (next - acc) / L, x = ax + (bx - ax) * u, z = az + (bz - az) * u, tx = (bx - ax) / L, tz = (bz - az) / L;
          next += (rd.main ? 130 : 170) + R0() * 90;
          const q = R0();
          const kind = rd.main ? (q < 0.3 ? 'auto' : q < 0.44 ? 'choque' : q < 0.56 ? 'volcada' : q < 0.65 ? 'colectivo' : q < 0.74 ? 'puesto' : q < 0.86 ? 'cartel' : 'cadaver')
            : (q < 0.45 ? 'auto' : q < 0.6 ? 'volcada' : q < 0.75 ? 'cartel' : 'cadaver');
          const side = R0() < 0.5 ? 1 : -1, nx = -tz * side, nz = tx * side, head = Math.atan2(tx, tz);
          let px, pz, a;
          if (kind === 'colectivo' || kind === 'choque') { px = x + nx * rd.w * 0.35; pz = z + nz * rd.w * 0.35; a = head + (kind === 'colectivo' ? 1.15 * side : 0.4 * side); }
          else if (kind === 'puesto') { px = x + nx * (rd.w / 2 + 4.5); pz = z + nz * (rd.w / 2 + 4.5); a = head + (side > 0 ? -P / 2 : P / 2); }
          else if (kind === 'cartel') { px = x + nx * (rd.w / 2 + 2.4); pz = z + nz * (rd.w / 2 + 2.4); a = head + P + (R0() - 0.5) * 0.1; }
          else { const off = rd.w / 2 + 2.2 + R0() * 2.5; px = x + nx * off; pz = z + nz * off; a = head + (R0() < 0.3 ? P : 0) + (R0() - 0.5) * 0.5; }
          const rad = kind === 'colectivo' ? 6 : kind === 'puesto' ? 9 : 4;
          if (freeAt(px, pz, rad, true)) {
            const s = addSite(kind, px, pz, a, seed++);
            if (kind === 'cartel') s.sign = signText(px, pz);
          }
        }
        acc += L;
      }
    }
    // (lo que tiene que haber sí o sí en las rutas: puestos militares, el colectivo, algún choque)
    for (const [kind, want, rad] of [['puesto', 3, 9], ['colectivo', 2, 6], ['choque', 3, 6]]) {
      let have = sites.filter((q) => q.kind === kind).length;
      for (const rd of roads) {
        if (have >= want) break;
        for (let i = 4; i < rd.pts.length - 1 && have < want; i += 9) {
          const a0 = rd.pts[i - 1], b0 = rd.pts[i], L = Math.hypot(b0[0] - a0[0], b0[1] - a0[1]) || 1, tx = (b0[0] - a0[0]) / L, tz = (b0[1] - a0[1]) / L;
          if (t.cityDist(b0[0], b0[1]) < 150 || R0() < 0.6) continue;
          const side = R0() < 0.5 ? 1 : -1, nx = -tz * side, nz = tx * side, head = Math.atan2(tx, tz);
          const off = kind === 'puesto' ? rd.w / 2 + 4.5 : rd.w * 0.35;
          const x = b0[0] + nx * off, z = b0[1] + nz * off;
          if (!freeAt(x, z, rad, true)) continue;
          addSite(kind, x, z, kind === 'puesto' ? head + (side > 0 ? -P / 2 : P / 2) : head + (kind === 'colectivo' ? 1.15 : 0.4) * side, seed++);
          have++;
        }
      }
    }
    // 2) estaciones de servicio: en las rutas principales, a un costado (tres)
    let nEst = 0;
    const longR = roads.filter((rd) => rd.pts.length > 30).sort((a, b) => b.pts.length - a.pts.length);
    for (const rd of longR) {
      if (nEst >= 3) break;
      for (const f of [0.5, 0.85, 0.3]) {
        if (nEst >= 3) break;
        const i = Math.max(1, Math.floor(rd.pts.length * f)), a0 = rd.pts[i - 1], b0 = rd.pts[i];
        if (t.cityDist(b0[0], b0[1]) < 180) continue;
        if (sites.some((q) => q.kind === 'estacion' && Math.hypot(q.x - b0[0], q.z - b0[1]) < 500)) continue;
        const L = Math.hypot(b0[0] - a0[0], b0[1] - a0[1]) || 1, tx = (b0[0] - a0[0]) / L, tz = (b0[1] - a0[1]) / L;
        for (const side of [1, -1]) {
          const nx = -tz * side, nz = tx * side, off = rd.w / 2 + 9.5, x = b0[0] + nx * off, z = b0[1] + nz * off;
          if (!freeAt(x, z, 12, true)) continue;
          addSite('estacion', x, z, Math.atan2(-nx, -nz), seed++);
          nEst++; break;
        }
      }
    }
    // 3) los puntos de interés: torres en lo alto, silos en la llanura, la antena, el puente roto
    const tryAt = (kind, cands, n, rad) => {
      let k = 0;
      for (const [x, z] of cands) { if (k >= n) break; if (freeAt(x, z, rad, false)) { addSite(kind, x, z, R0() * P * 2, seed++); k++; } }
      return k;
    };
    const high = [], flat = [];
    for (let i = 0; i < 900; i++) {
      const x = 120 + R0() * 2260, z = 120 + R0() * 1760, h = t.ground(x, z);
      if (h < 3 || t.slope(x, z) > 0.22) continue;
      high.push([x, z, h]);
      const B = t.biome(x, z, h, {});
      if (B.bosque + B.pinar + B.marisma + B.nieve < 0.25 && t.slope(x, z) < 0.08) flat.push([x, z]);
    }
    high.sort((p, q) => q[2] - p[2]);
    // (las torres: en tres alturas bien separadas)
    const tops = [];
    for (const p of high) { if (tops.length >= 10) break; if (tops.every((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) > 600)) tops.push(p); }
    tryAt('torre', tops, 3, 6);
    tryAt('antena', high.filter((p) => sites.every((s) => s.kind !== 'torre' || Math.hypot(s.x - p[0], s.z - p[1]) > 500)), 1, 5);
    const nSilo = tryAt('silo', flat.filter((p) => Math.hypot(p[0] - 1150, p[1] - 960) > 400), 1, 14);
    // (el segundo, lejos del primero)
    const s1 = sites.find((q) => q.kind === 'silo');
    tryAt('silo', flat.filter((p) => Math.hypot(p[0] - 1150, p[1] - 960) > 400 && (!s1 || Math.hypot(p[0] - s1.x, p[1] - s1.z) > 700)), 2 - nSilo, 14);
    // (el puente roto: sobre el río, lejos de las rutas)
    if (t.RIVER && t.RIVER.pts) {
      const rp = t.RIVER.pts;
      for (let i = 2; i < rp.length - 2; i++) {
        const [x, z] = rp[i];
        if (G.Ciudad && G.Ciudad.roadDist(x, z) < 160) continue;
        if (G.Pegados && G.Pegados.near(x, z, 60)) continue;
        const [x2, z2] = rp[i + 1], a = Math.atan2(x2 - x, z2 - z) + P / 2;
        addSite('puente', x, z, a, seed++, { len: 46 });
        break;
      }
    }
    // 4) en el campo: carpas, cruces, cuerpos, casas tapiadas, paredes, campamentos (con humo)
    const WILD = [['carpa', 18], ['cruces', 8], ['cadaver', 12], ['tapiada', 10], ['pared', 8]];
    let wild = 0;
    for (let i = 0; i < 700 && wild < 52; i++) {
      const x = 80 + R0() * 2340, z = 80 + R0() * 1840;
      let w = 0; for (const [, k] of WILD) w += k;
      let q = R0() * w, kind = 'carpa';
      for (const [kk, k] of WILD) { q -= k; if (q <= 0) { kind = kk; break; } }
      const rad = kind === 'tapiada' ? 6 : 4;
      if (!freeAt(x, z, rad, false)) continue;
      addSite(kind, x, z, R0() * P * 2, seed++); wild++;
    }
    let camps = 0;
    for (let i = 0; i < 300 && camps < 3; i++) {
      const x = 200 + R0() * 2100, z = 200 + R0() * 1600;
      if (!freeAt(x, z, 8, false) || sites.some((s) => s.kind === 'campamento' && Math.hypot(s.x - x, s.z - z) < 700)) continue;
      addSite('campamento', x, z, R0() * P * 2, seed++); camps++;
    }
    // 5) los escondites (cuatro), y quién lleva la nota que los marca en el mapa
    const stash = [];
    for (let i = 0; i < 400 && stash.length < 4; i++) {
      const x = 150 + R0() * 2200, z = 150 + R0() * 1700;
      if (!freeAt(x, z, 3, false)) continue;
      stash.push(addSite('escondite', x, z, R0() * P * 2, seed++));
    }
    const carriers = sites.filter((s) => (s.kind === 'campamento' || s.kind === 'puesto' || s.kind === 'carpa' || s.kind === 'estacion') && !s.mapNote);
    stash.forEach((sx, i) => {
      const c = carriers[Math.floor((i * 0.37 + 0.11) * carriers.length) % Math.max(1, carriers.length)];
      if (!c) return;
      const [wx, wz] = c.W(0.2, -2.1);
      c.mapNote = { x: wx, z: wz, id: 'mun_mapa' + (i + 1), to: sx };
    });
    placed = true;
  }

  // ---------------- las mallas ----------------
  // los textos (grafitis y carteles): un lienzo con todos, cada uno en su casilla de 512 x 128
  let txtCv = null, txtTex = null, txtSlots = 0;
  function txtSlot(lines, kind) {
    if (!txtCv) { txtCv = document.createElement('canvas'); txtCv.width = 1024; txtCv.height = 2048; }
    const i = txtSlots++;
    if (i >= 32) return null;
    const g = txtCv.getContext('2d'), x0 = (i % 2) * 512, y0 = Math.floor(i / 2) * 128;
    g.clearRect(x0, y0, 512, 128);
    if (kind === 'sign') {
      g.fillStyle = '#f4f1e8'; g.font = '700 46px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(lines[0].slice(0, 18), x0 + 256, y0 + 44); g.font = '600 38px system-ui, sans-serif'; g.fillText(lines[1] ? '→ ' + lines[1] : '', x0 + 256, y0 + 94);
    } else {
      // (pintura en aerosol: trazos gruesos, algo torcidos, con chorreones)
      const col = ['#b8261c', '#e8e2d0', '#1d1d1d', '#d6a020', '#2a6a9a'][i % 5];
      g.save(); g.translate(x0 + 256, y0 + 64); g.rotate((((i * 37) % 9) - 4) * 0.012);
      g.fillStyle = col; g.strokeStyle = col; g.font = '900 ' + (lines[0].length > 18 ? 40 : 54) + 'px Impact, "Arial Black", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.globalAlpha = 0.92; g.fillText(lines[0], 0, 0);
      g.lineWidth = 3; g.globalAlpha = 0.6;
      for (let k = 0; k < 7; k++) { const dx = -200 + ((k * 61 + i * 17) % 400); g.beginPath(); g.moveTo(dx, 18); g.lineTo(dx, 26 + ((k * 13 + i) % 30)); g.stroke(); }
      g.restore();
    }
    if (txtTex) txtTex.needsUpdate = true;
    return [x0 / 1024, 1 - (y0 + 128) / 2048, 0.5, 128 / 2048];
  }
  function quad(pos, uv, idx, c, w, h, ry, uvr) {
    const cx = Math.cos(ry), sx = Math.sin(ry), b = pos.length / 3;
    const corners = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]];
    for (const [u, v] of corners) pos.push(c[0] + u * cx, c[1] + v, c[2] - u * sx);
    uv.push(uvr[0], uvr[1], uvr[0] + uvr[2], uvr[1], uvr[0] + uvr[2], uvr[1] + uvr[3], uvr[0], uvr[1] + uvr[3]);
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  function build(s) {
    const M = G.RinconMod, r = rng(s.seed * 7 + 3), t = T();
    const geos = [], tp = s.tp, ca = Math.cos(s.a), sa = Math.sin(s.a);
    const pos = [], uv = [], idx = [];
    for (const [m, lx, lz, ry, po] of tp.parts) {
      let out;
      if (m === 'caja') out = caja(r);
      else if (m === 'rastro') out = M.rastro(r, po.len || 6);
      else if (m === 'puente') out = M.puente(r, po.len);
      else out = M[m](r, po);
      const [wx, wz] = s.W(lx, lz);
      const y = m === 'puente' ? Math.min(t.ground(wx, wz), t.RIVER.at(wx, wz).floor || 0) + 0.2 : t.ground(wx, wz) - 0.04;
      const mx = new THREE.Matrix4().makeRotationY(s.a + ry).setPosition(wx, y, wz);
      out.geo.applyMatrix4(mx);
      geos.push(out.geo);
      // el texto que lleva (el lado del colectivo, la pared, el cartel)
      const d = out.side || out.wall;
      if (d && tp.walls.length) {
        const lines = s.sign ? s.sign : [WALLS[(s.seed * 7) % WALLS.length]];
        const sl = txtSlot(lines, s.sign ? 'sign' : 'graf');
        if (sl) {
          const c = new THREE.Vector3(d.x, d.y, d.z).applyMatrix4(mx);
          const off = new THREE.Vector3(Math.sin(s.a + ry + (d.ry || 0)), 0, Math.cos(s.a + ry + (d.ry || 0))).multiplyScalar(0.02);
          quad(pos, uv, idx, [c.x + off.x, c.y, c.z + off.z], d.w, d.w / 4, s.a + ry + (d.ry || 0), sl);
          // (y del otro lado, en el colectivo)
          if (out.side) { const c2 = new THREE.Vector3(-d.x, d.y, d.z).applyMatrix4(mx); quad(pos, uv, idx, [c2.x - off.x, c2.y, c2.z - off.z], d.w, d.w / 4, s.a + ry + (d.ry || 0) + P, sl); }
          if (s.sign) { const c2 = new THREE.Vector3(d.x, d.y, -d.z).applyMatrix4(mx); quad(pos, uv, idx, [c2.x - off.x, c2.y, c2.z - off.z], d.w, d.w / 4, s.a + ry + P, sl); }
        }
      }
    }
    // (la fogata encendida del campamento: las brasas)
    if (s.fire) {
      const m = new G.Mesher(), y = t.ground(s.fire.x, s.fire.z);
      m.cyl(s.fire.x, y + 0.06, s.fire.z, 0.45, 0.45, 0.12, 0x2a2622, 8);
      for (let i = 0; i < 4; i++) m.box(s.fire.x, y + 0.16, s.fire.z, 0.8, 0.08, 0.1, 0x3a2e22, i * 0.8);
      for (let i = 0; i < 6; i++) { const a = i / 6 * P * 2; m.sphere(s.fire.x + Math.cos(a) * 0.55, y + 0.1, s.fire.z + Math.sin(a) * 0.55, 0.16, 0.12, 0.15, 0x6e6a62, 0); }
      geos.push(m.build());
    }
    const geo = merge(geos);
    for (const g of geos) g.dispose();
    s.mesh = new THREE.Mesh(geo, mat);
    s.mesh.castShadow = true; s.mesh.receiveShadow = true; s.mesh.matrixAutoUpdate = false; s.mesh.updateMatrix();
    s.mesh.name = 'rincon_' + s.kind;
    group.add(s.mesh);
    if (pos.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      const n = []; for (let i = 0; i < pos.length / 3; i++) n.push(0, 1, 0);
      g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
      g.setIndex(idx);
      s.txt = new THREE.Mesh(g, txtMat);
      s.txt.matrixAutoUpdate = false;
      group.add(s.txt);
    }
    if (s.fire) { s.fireFx = fireFx(s.fire.x, t.ground(s.fire.x, s.fire.z), s.fire.z); }
    if (G.ShadowCache && G.ShadowCache.dirty) G.ShadowCache.dirty();
  }
  function unbuild(s) {
    if (s.mesh) { group.remove(s.mesh); s.mesh.geometry.dispose(); s.mesh = null; }
    if (s.txt) { group.remove(s.txt); s.txt.geometry.dispose(); s.txt = null; }
    if (s.fireFx) { scene.remove(s.fireFx); s.fireFx = null; }
    for (const g of s.gas) if (g.mesh) { scene.remove(g.mesh); g.mesh = null; }
    if (G.ShadowCache && G.ShadowCache.dirty) G.ShadowCache.dirty();
  }
  function merge(geos) {
    let n = 0;
    for (const g of geos) n += g.attributes.position.count;
    const P3 = new Float32Array(n * 3), N3 = new Float32Array(n * 3), C3 = new Float32Array(n * 3);
    let o = 0;
    for (const g of geos) {
      const ng = g.index ? g.toNonIndexed() : g;
      P3.set(ng.attributes.position.array, o * 3);
      N3.set(ng.attributes.normal.array, o * 3);
      if (ng.attributes.color) C3.set(ng.attributes.color.array, o * 3); else C3.fill(1, o * 3, o * 3 + ng.attributes.position.count * 3);
      o += ng.attributes.position.count;
      if (ng !== g) ng.dispose();
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(P3.subarray(0, o * 3), 3));
    out.setAttribute('normal', new THREE.BufferAttribute(N3.subarray(0, o * 3), 3));
    out.setAttribute('color', new THREE.BufferAttribute(C3.subarray(0, o * 3), 3));
    out.computeBoundingSphere();
    return out;
  }
  // el fuego del campamento: unas llamas (sin luz nueva: un brillo que no se ve afectado por la noche)
  let fireTex = null;
  function glowTex() {
    if (fireTex) return fireTex;
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const g = cv.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,240,200,1)'); gr.addColorStop(0.3, 'rgba(255,170,70,0.85)'); gr.addColorStop(1, 'rgba(255,120,40,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    fireTex = new THREE.CanvasTexture(cv);
    return fireTex;
  }
  function fireFx(x, y, z) {
    const grp = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: true }));
      sp.position.set(x + (i - 1) * 0.12, y + 0.35 + i * 0.12, z);
      sp.scale.set(0.9 - i * 0.15, 1.2 - i * 0.2, 1);
      sp.userData.k = i;
      grp.add(sp);
    }
    grp.userData.fire = true;
    scene.add(grp);
    return grp;
  }
  // las columnas de humo (de lejos, el campamento) y la luz roja de las torres
  let smokeTex = null;
  function smokeTexture() {
    if (smokeTex) return smokeTex;
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const g = cv.getContext('2d');
    for (let i = 0; i < 9; i++) { const gr = g.createRadialGradient(18 + (i * 13) % 30, 18 + (i * 7) % 30, 0, 32, 32, 30); gr.addColorStop(0, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }
    smokeTex = new THREE.CanvasTexture(cv);
    return smokeTex;
  }
  function makeSmoke(s) {
    const grp = new THREE.Group(), y0 = T().ground(s.fire.x, s.fire.z);
    for (let i = 0; i < 14; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTexture(), color: 0x6a6660, transparent: true, depthWrite: false, fog: false, opacity: 0.8 }));
      sp.userData.t = i / 14;
      grp.add(sp);
    }
    grp.userData = { x: s.fire.x, z: s.fire.z, y0 };
    scene.add(grp);
    smokes.push(grp);
  }
  let lightTex = null;
  function makeLight(s) {
    if (!lightTex) {
      const cv = document.createElement('canvas'); cv.width = cv.height = 32;
      const g = cv.getContext('2d'), gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
      gr.addColorStop(0, 'rgba(255,220,210,1)'); gr.addColorStop(0.25, 'rgba(255,50,30,0.95)'); gr.addColorStop(1, 'rgba(255,40,20,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
      lightTex = new THREE.CanvasTexture(cv);
    }
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: lightTex, transparent: true, depthWrite: false, fog: false, sizeAttenuation: false, blending: THREE.AdditiveBlending }));
    sp.position.set(s.light.x, T().ground(s.x, s.z) + s.light.y, s.light.z);
    sp.scale.set(0.022, 0.022, 1);
    sp.renderOrder = 5;
    scene.add(sp);
    lights.push(sp);
  }
  // el bidón (rojo, se ve y se lleva)
  function gasMesh(g) {
    if (!gasGeo) {
      const m = new G.Mesher();
      m.box(0, 0.26, 0, 0.36, 0.48, 0.18, 0xa3291f);
      m.box(-0.06, 0.55, 0, 0.16, 0.06, 0.1, 0x6d1b14);
      m.box(0.12, 0.54, 0, 0.06, 0.08, 0.06, 0x2b2b2b);
      gasGeo = m.build();
      gasMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    }
    const mesh = new THREE.Mesh(gasGeo, gasMat);
    mesh.position.set(g.x, T().ground(g.x, g.z), g.z);
    mesh.rotation.y = (g.x * 13.7) % (P * 2);
    mesh.castShadow = true;
    scene.add(mesh);
    return mesh;
  }

  // ---------------- lo que se hace en ellos ----------------
  // (una sola cosa a la que se puede llegar a la vez: el «prop» se mueve a la más cercana)
  const spots = [];
  function rebuildSpots(p) {
    spots.length = 0;
    for (const s of sites) {
      const d = Math.hypot(s.x - p.pos.x, s.z - p.pos.z);
      if (d > s.rad + 12 || !s.mesh) continue;
      for (const g of s.gas) {
        if (gone(g.key, g.kind === 'bidon' ? GAS_BACK : g.kind === 'surtidor' ? GAS_BACK * 1.5 : 1e12)) continue;
        spots.push({ x: g.x, z: g.z, g, s, label: g.kind === 'bidon' ? 'Llevarte el bidón (' + g.l + ' L de gasolina)' : g.kind === 'surtidor' ? 'Bombear el surtidor a mano (gasolina)' : 'Sacar gasolina del tanque (con la manguera)' });
      }
      if (s.note && !st.read[s.note.id]) spots.push({ x: s.note.x, z: s.note.z, note: s.note.id, s, label: 'Leer: «' + LORE[s.note.id].title + '»' });
      if (s.mapNote && !st.read[s.mapNote.id]) spots.push({ x: s.mapNote.x, z: s.mapNote.z, note: s.mapNote.id, map: s.mapNote, s, label: 'Leer: «' + LORE[s.mapNote.id].title + '»' });
      if (s.rare && !st.gone[s.rare.key]) spots.push({ x: s.rare.x, z: s.rare.z, rare: s.rare, s, label: s.kind === 'escondite' ? 'Abrir la caja escondida' : 'Revisar la caja cerrada' });
    }
  }
  function gone(key, back) {
    const t = st.taken[key];
    if (t == null) return false;
    if (st.clock - t > back) { delete st.taken[key]; return false; }
    return true;
  }
  function useSpot(sp, p) {
    if (sp.g) {
      const g = sp.g, GS = G.Gasolina;
      if (!GS) return null;
      const room = GS.room();
      if (room < 0.2) return 'Ya llevas toda la gasolina que puedes cargar (' + GS.CARRY + ' L)';
      const k = GS.gain(g.l);
      st.taken[g.key] = st.clock;
      if (g.mesh) { scene.remove(g.mesh); g.mesh = null; }
      if (G.Audio) G.Audio.play(g.kind === 'bidon' ? 'pickup' : 'drag', { x: g.x, z: g.z });
      save();
      return '+' + k.toFixed(1) + ' L de gasolina (llevas ' + GS.stock.toFixed(1) + ' L)' + (k < g.l - 0.05 ? ' · no entraba más' : '');
    }
    if (sp.note) {
      st.read[sp.note] = 1;
      const C = G.Calm && G.Calm.Notes;
      if (C) C.add(sp.note);
      let extra = '';
      if (sp.map && G.Marcas) {
        const m = G.Marcas.add(sp.map.to.x, sp.map.to.z);
        sp.map.to.hidden = false;
        extra = m ? ' · marcado en el mapa' : ' · (el mapa ya tiene 8 marcadores)';
      }
      save();
      showNote(LORE[sp.note]);
      return 'Nota guardada en la mochila (Notas)' + extra;
    }
    if (sp.rare) {
      const q = sp.rare;
      st.gone[q.key] = 1; save();
      const w = G.Weapons && G.Weapons.get(q.gun);
      let msg = '';
      if (w && p.pickUp) {
        const r = p.pickUp(q.gun, Math.min(w.mag || 0, q.n));
        msg = r && r.ok ? w.name : '';
      }
      if (p.ammo && q.ammo) p.ammo[q.ammo] = (p.ammo[q.ammo] || 0) + q.n;
      // (y algo más: molotovs o el botiquín bueno)
      const bonus = (q.key.length % 2) ? ['molotov', 2] : ['venda', 3];
      if (p.takeItem) p.takeItem(bonus[0], bonus[1]);
      if (G.Audio) G.Audio.play('pickup', { x: q.x, z: q.z });
      return (msg ? msg + ' + ' : '') + q.n + ' de munición · ' + (bonus[0] === 'molotov' ? '2 molotovs' : '3 vendas');
    }
    return null;
  }
  // la nota, para leerla ahí mismo
  let noteEl = null;
  function showNote(n) {
    if (!n) return;
    if (!noteEl) {
      noteEl = document.createElement('div'); noteEl.id = 'rn-note'; noteEl.className = 'hidden';
      noteEl.innerHTML = '<div class="rn-paper"><div class="rn-t"></div><div class="rn-w"></div><div class="rn-x"></div><button type="button">Guardar</button></div>';
      document.body.appendChild(noteEl);
      noteEl.addEventListener('pointerdown', (e) => e.stopPropagation());
      noteEl.querySelector('button').addEventListener('click', () => noteEl.classList.add('hidden'));
    }
    noteEl.querySelector('.rn-t').textContent = n.title;
    noteEl.querySelector('.rn-w').textContent = n.where;
    noteEl.querySelector('.rn-x').textContent = n.text;
    noteEl.classList.remove('hidden');
    clearTimeout(noteEl._t); noteEl._t = setTimeout(() => noteEl.classList.add('hidden'), 14000);
  }

  // los guardias: el que come, el que golpea, el que duerme
  function updateGuards(s, p, dt) {
    for (const g of s.guards) {
      if (st.killed[g.key]) continue;
      const d = Math.hypot(g.x - p.pos.x, g.z - p.pos.z);
      const L = G.Population ? G.Population.list : [];
      if (g.zb && L.indexOf(g.zb) < 0) g.zb = null;                         // (lo sacaron por lejos)
      if (g.zb && !g.zb.alive) { st.killed[g.key] = 1; g.zb = null; save(); continue; }
      if (!g.zb && d < GUARD_R && G.Infectados && G.Infectados.place) {
        g.zb = G.Infectados.place(g.kind, g.x, g.z, g.face, true);
        if (g.zb) g.zb.rincon = true;
      }
      if (!g.zb || g.zb.state !== 'idle' || d > 32) continue;
      // (lo que hace mientras no te ve: se oye)
      g.sndT -= dt;
      if (g.sndT <= 0 && G.Audio) {
        if (g.act === 'come') { G.Audio.play(Math.random() < 0.6 ? 'zBite' : 'hitFlesh', { x: g.x, z: g.z, vol: 0.55 }); g.sndT = 1.4 + Math.random() * 2; }
        else if (g.act === 'golpea') { G.Audio.play(Math.random() < 0.5 ? 'doorKick' : 'bang', { x: g.x, z: g.z, vol: 0.6 }); g.sndT = 1.8 + Math.random() * 2.2; }
        else { G.Audio.play('zGroan', { x: g.x, z: g.z, vol: 0.35 }); g.sndT = 7 + Math.random() * 8; }
      }
    }
  }
  // el botín: en el suelo al acercarse (como el de las casas), fuera al alejarse; lo que se lleva vuelve a los 45 min
  function updateLoot(s, p) {
    const d = Math.hypot(s.x - p.pos.x, s.z - p.pos.z), PK = G.Pickups;
    if (!PK) return;
    for (const l of s.loot) {
      if (l.it && PK.list.indexOf(l.it) < 0) { l.it = null; st.taken[l.key] = st.clock; }
      if (d < LOOT_R && !l.it && !gone(l.key, BACK_T) && PK.KINDS && PK.KINDS[l.id]) {
        try { l.it = PK.add(l.id, null, { x: l.x, y: G.World.groundY(l.x, l.z, 0), z: l.z, lv: 0 }); } catch (e) { l.it = null; }
      } else if (d > LOOT_OUT && l.it) { PK.take(l.it); l.it = null; }
    }
    for (const g of s.gas) {
      const has = g.kind === 'bidon' && !gone(g.key, GAS_BACK);
      if (has && !g.mesh && s.mesh && d < 140) g.mesh = gasMesh(g);
      else if ((!has || d > 160) && g.mesh) { scene.remove(g.mesh); g.mesh = null; }
    }
  }

  const Rincones = {
    get sites() { return sites; },
    get active() { return on; },
    // (antes que los árboles y el pasto: dónde va cada cosa)
    place() { placeAll(); },
    init(sc, h, fresh) {
      if (on) Rincones.dispose();
      scene = sc; host = h; on = true;
      if (!placed) placeAll();
      st = fresh ? { taken: {}, gone: {}, killed: {}, read: {}, clock: 0 } : load();
      if (fresh) save();
      // (los escondites cuya nota ya se leyó, a la vista)
      for (const s of sites) if (s.kind === 'escondite') s.hidden = true;
      for (const s of sites) if (s.mapNote && st.read[s.mapNote.id]) s.mapNote.to.hidden = false;
      group = new THREE.Group(); group.name = 'rincones'; group.userData.shStatic = true;
      scene.add(group);
      mat = new THREE.MeshLambertMaterial({ vertexColors: true });
      txtCv = null; txtSlots = 0;
      txtSlot(['', ''], 'sign'); txtSlots = 0;
      txtTex = new THREE.CanvasTexture(txtCv); txtTex.encoding = THREE.sRGBEncoding; txtTex.anisotropy = 2;
      txtMat = new THREE.MeshLambertMaterial({ map: txtTex, transparent: true, alphaTest: 0.2, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      if (G.Calm && G.Calm.Notes) Object.assign(G.Calm.Notes.LORE, LORE);
      for (const s of sites) { if (s.light) makeLight(s); if (s.smoke) makeSmoke(s); }
      prop = { x: 0, z: 0, reach: 2.2, lv: 0, label: '', use: (p) => { const r = near ? useSpot(near, p) : null; near = null; scanT = 0; return r; }, off: () => !near || (G.Moto && G.Moto.riding) || (G.Gasolina && G.Gasolina.busy) };
      if (G.Props) G.Props.add(prop);
    },
    update(dt, cam, p) {
      if (!on || !p) return;
      st.clock += dt;
      const t0 = performance.now();
      // armar los de cerca (uno por fotograma, el más cercano primero) y desarmar los lejanos
      let want = null, wd = 1e9;
      for (const s of sites) {
        const d = Math.hypot(s.x - cam.position.x, s.z - cam.position.z);
        if (s.mesh && d > s.see + 120) unbuild(s);
        else if (!s.mesh && d < s.see && d < wd) { want = s; wd = d; }
      }
      if (want && performance.now() - builtT > 40) { build(want); builtT = performance.now(); }
      for (const s of sites) {
        if (!s.mesh) continue;
        const d = Math.hypot(s.x - p.pos.x, s.z - p.pos.z);
        if (d > LOOT_OUT + 40) { if (s.loot.some((l) => l.it)) updateLoot(s, p); continue; }
        updateLoot(s, p);
        if (s.guards.length) updateGuards(s, p, dt);
      }
      // lo que se puede hacer: el más cercano
      if ((scanT -= dt) <= 0) { scanT = 0.25; rebuildSpots(p); }
      let best = null, bd = 2.4;
      for (const sp of spots) { const d = Math.hypot(sp.x - p.pos.x, sp.z - p.pos.z); if (d < bd) { bd = d; best = sp; } }
      near = best;
      if (prop) {
        if (G.Props && G.Props.list.indexOf(prop) < 0) G.Props.list.push(prop);
        if (best) { prop.x = best.x; prop.z = best.z; prop.label = best.label; }
      }
      // el humo (sube, se ensancha y se va con el viento) y la luz roja (titila)
      const tt = performance.now() / 1000;
      for (const gp of smokes) {
        const u = gp.userData, dc = Math.hypot(u.x - cam.position.x, u.z - cam.position.z);
        gp.visible = dc < POI_R;
        if (!gp.visible) continue;
        const nightK = G.Sky ? G.Sky.nightK : 0;
        for (const sp of gp.children) {
          const k = (sp.userData.t + tt * 0.02) % 1;
          sp.position.set(u.x + k * k * 18 + Math.sin(tt * 0.3 + k * 6) * 1.5, u.y0 + 1 + k * 75, u.z + k * k * 6);
          const sc = 3 + k * 22;
          sp.scale.set(sc, sc, 1);
          sp.material.opacity = (1 - k) * Math.min(1, k * 6) * 0.95 * (1 - nightK * 0.6) * Math.min(1, 0.4 + dc / 300);
        }
      }
      const blink = (tt % 1.6) < 0.8;
      for (const sp of lights) sp.visible = blink;
      for (const s of sites) if (s.fireFx) for (const sp of s.fireFx.children) { const k = sp.userData.k; const f = 0.85 + Math.sin(tt * (9 + k * 3) + k) * 0.12 + Math.random() * 0.06; sp.scale.set((0.9 - k * 0.15) * f, (1.2 - k * 0.2) * f * 1.1, 1); }
      if ((saveT += dt) > 10) { saveT = 0; save(); }
      Rincones.ms = performance.now() - t0;
    },
    hit(x, z, r) {
      const l = grid.get(Math.floor(x / GC) * 1000 + Math.floor(z / GC));
      if (!l) return false;
      r = r || 0.3;
      for (const h of l) {
        const dx = x - h[0], dz = z - h[1], c = Math.cos(h[4]), s = Math.sin(h[4]);
        const lx = dx * c - dz * s, lz = dx * s + dz * c;
        if (Math.abs(lx) < h[2] + r && Math.abs(lz) < h[3] + r) {
          // (círculo contra rectángulo, de verdad: las esquinas redondeadas)
          const qx = Math.max(0, Math.abs(lx) - h[2]), qz = Math.max(0, Math.abs(lz) - h[3]);
          if (qx * qx + qz * qz < r * r) return true;
        }
      }
      return false;
    },
    near(x, z, pad) {
      const l = cover.get(Math.floor(x / GC) * 1000 + Math.floor(z / GC));
      if (!l) return false;
      for (const s of l) { const e = s.rad + (pad || 0); if ((x - s.x) ** 2 + (z - s.z) ** 2 < e * e) return true; }
      return false;
    },
    // los que se ven en el mapa (las torres, el silo, las estaciones, el humo; los escondites, si ya los marcaste)
    get pois() { return sites.filter((s) => (s.name && !s.hidden) || (s.kind === 'escondite' && !s.hidden)); },
    // descansar en una hoguera: vuelven los infectados de los rincones
    refresh() { if (st) { st.killed = {}; save(); } for (const s of sites) for (const g of s.guards) g.zb = null; },
    dispose() {
      if (!on) return;
      save();
      for (const s of sites) { unbuild(s); for (const l of s.loot) if (l.it && G.Pickups) { G.Pickups.take(l.it); l.it = null; } for (const g of s.guards) g.zb = null; }
      for (const sp of lights) { scene.remove(sp); sp.material.dispose(); }
      for (const gp of smokes) { scene.remove(gp); for (const sp of gp.children) sp.material.dispose(); }
      lights.length = 0; smokes.length = 0;
      if (group) scene.remove(group);
      if (prop && G.Props) G.Props.remove(prop);
      prop = null; near = null; group = null;
      if (mat) mat.dispose();
      if (txtMat) txtMat.dispose();
      if (txtTex) txtTex.dispose();
      if (noteEl) noteEl.classList.add('hidden');
      on = false;
    }
  };
  G.Rincones = Rincones;
})();
