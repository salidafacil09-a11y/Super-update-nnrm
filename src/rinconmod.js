// Los modelos de los rincones y de los puntos de interés del mundo abierto (2026-11): todo con cajas, cilindros y
// triángulos de G.Mesher (colores por vértice, Lambert: lo alumbra el sol, el cielo y la linterna). Cada función
// arma la pieza en el origen, mirando a +z y apoyada en y = 0, y devuelve su geometría (y, si hace falta, los
// rectángulos que chocan: [cx, cz, medio ancho, medio largo, giro]); rincones.js la gira, la pone en su sitio y la
// junta con el resto de su trozo de mapa.
(function () {
  'use strict';
  const G = window.Game = window.Game || {};
  const RUST = [0x6e4a36, 0x5d5f5c, 0x7a6a52, 0x3f4a52, 0x6b2f27, 0x8a8478, 0x4c5a3f, 0x2f3336];
  const P = Math.PI;
  const mk = () => new G.Mesher();
  const pick = (r, a) => a[Math.floor(r() * a.length) % a.length];
  // una rueda (de costado): goma y llanta
  function wheel(m, x, y, z, r, w, flat) {
    m.cyl(x, flat ? y - r * 0.25 : y, z, r, r, w, 0x1b1b1a, 10, 0, 0, 0, P / 2);
    m.cyl(x + (x > 0 ? 0.02 : -0.02), flat ? y - r * 0.25 : y, z, r * 0.55, r * 0.55, w + 0.02, 0x4a4a48, 8, 0, 0, 0, P / 2);
  }
  // ---------------- vehículos ----------------
  // un auto abandonado (sedán): con las puertas abiertas a veces, ruedas pinchadas, el capó levantado
  function auto(r, o) {
    o = o || {};
    const m = mk(), c = o.col || pick(r, RUST), glass = 0x1d2427, W = 1.78, L = 4.3;
    m.box(0, 0.62, 0, W, 0.62, L, c);                                  // (la carrocería)
    m.box(0, 0.36, 0, W - 0.1, 0.16, L - 0.2, 0x2a2826);               // (los bajos)
    m.box(0, 1.16, -0.25, W - 0.18, 0.5, 2.15, c);                     // (la cabina)
    m.box(0, 1.17, -0.25, W - 0.14, 0.38, 2.0, glass);                 // (los vidrios)
    m.box(0, 1.17, 0.86, W - 0.3, 0.36, 0.06, glass, 0, 0, -0.55);     // (el parabrisas)
    m.box(0, 0.82, L / 2 + 0.01, W - 0.2, 0.18, 0.05, 0x3a3a38);       // (la parrilla)
    m.box(-0.6, 0.74, L / 2 + 0.02, 0.32, 0.12, 0.04, 0xc9c4b0); m.box(0.6, 0.74, L / 2 + 0.02, 0.32, 0.12, 0.04, 0xc9c4b0);
    m.box(-0.62, 0.78, -L / 2 - 0.02, 0.3, 0.1, 0.04, 0x6b1f1a); m.box(0.62, 0.78, -L / 2 - 0.02, 0.3, 0.1, 0.04, 0x6b1f1a);
    const fl = o.flat !== undefined ? o.flat : r() < 0.5;
    wheel(m, -W / 2 + 0.08, 0.33, 1.3, 0.33, 0.24, fl && r() < 0.5); wheel(m, W / 2 - 0.08, 0.33, 1.3, 0.33, 0.24, false);
    wheel(m, -W / 2 + 0.08, 0.33, -1.35, 0.33, 0.24, false); wheel(m, W / 2 - 0.08, 0.33, -1.35, 0.33, 0.24, fl);
    if (o.door || r() < 0.4) m.box(W / 2 + 0.45, 0.85, 0.15, 0.06, 0.75, 1.0, c, 0.95);        // (una puerta abierta)
    if (o.hood || r() < 0.25) m.box(0, 1.25, 1.55, W - 0.2, 0.05, 1.1, c, 0, 0, -0.9);          // (el capó levantado)
    if (r() < 0.5) m.box(0, 0.94, L / 2 - 0.55, W - 0.25, 0.04, 0.9, c);                        // (el capó cerrado)
    return { geo: m.build(), hit: [[0, 0, W / 2 + 0.05, L / 2 + 0.05, 0]], h: 1.45 };
  }
  // una camioneta (pick-up); volcada: de costado
  function camioneta(r, o) {
    o = o || {};
    const m = mk(), c = o.col || pick(r, [0x7b6d55, 0x51493d, 0x3e4a55, 0x6b2f27, 0x4a5236]), W = 1.95, L = 5.2;
    m.box(0, 0.78, 0, W, 0.66, L, c);
    m.box(0, 0.42, 0, W - 0.1, 0.2, L - 0.3, 0x262422);
    m.box(0, 1.45, 0.75, W - 0.12, 0.7, 1.75, c);
    m.box(0, 1.47, 0.75, W - 0.08, 0.5, 1.6, 0x1d2427);
    m.box(0, 1.22, -1.35, W - 0.05, 0.22, 2.4, c);                    // (la caja de carga)
    m.box(0, 0.95, -1.35, W - 0.25, 0.08, 2.3, 0x3b352d);
    m.box(-W / 2 + 0.05, 1.3, -1.35, 0.08, 0.35, 2.4, c); m.box(W / 2 - 0.05, 1.3, -1.35, 0.08, 0.35, 2.4, c);
    m.box(0, 1.3, -L / 2 + 0.04, W - 0.1, 0.35, 0.08, c);
    wheel(m, -W / 2 + 0.05, 0.42, 1.65, 0.42, 0.3); wheel(m, W / 2 - 0.05, 0.42, 1.65, 0.42, 0.3);
    wheel(m, -W / 2 + 0.05, 0.42, -1.6, 0.42, 0.3); wheel(m, W / 2 - 0.05, 0.42, -1.6, 0.42, 0.3);
    const geo = m.build();
    if (o.over) {
      // (volcada sobre el costado izquierdo, un poco hundida)
      geo.applyMatrix4(new THREE.Matrix4().makeRotationZ(P / 2 * 0.97));
      geo.applyMatrix4(new THREE.Matrix4().makeTranslation(1.0, 0.05, 0));
      return { geo, hit: [[0, 0, 1.0, L / 2 + 0.05, 0]], h: 2.1 };
    }
    return { geo, hit: [[0, 0, W / 2 + 0.05, L / 2 + 0.05, 0]], h: 1.85 };
  }
  // un colectivo cruzado (largo, con su fila de ventanas)
  function colectivo(r) {
    const m = mk(), c = pick(r, [0xb5a26b, 0x8b9196, 0x7a3a2e, 0x55707a]), W = 2.5, L = 10.5, H = 2.7;
    m.box(0, 0.55 + H / 2, 0, W, H, L, c);
    m.box(0, 0.4, 0, W - 0.2, 0.3, L - 1, 0x272524);
    for (let i = 0; i < 6; i++) { const z = -L / 2 + 1.4 + i * 1.5; m.box(-W / 2 - 0.01, 2.2, z, 0.04, 0.9, 1.25, 0x1b2225); m.box(W / 2 + 0.01, 2.2, z, 0.04, 0.9, 1.25, 0x1b2225); }
    m.box(0, 2.15, L / 2 + 0.01, W - 0.3, 1.1, 0.04, 0x1b2225);
    m.box(W / 2 + 0.01, 1.4, L / 2 - 1.2, 0.05, 2.0, 1.0, 0x23292b);    // (la puerta)
    m.box(0, 0.75, L / 2 + 0.03, W - 0.2, 0.3, 0.05, 0x2f2d2a);
    m.box(0, H + 0.6, 0, W - 0.1, 0.1, L - 0.2, 0x6a6a66);
    wheel(m, -W / 2 + 0.1, 0.5, 3.4, 0.5, 0.34, r() < 0.5); wheel(m, W / 2 - 0.1, 0.5, 3.4, 0.5, 0.34);
    wheel(m, -W / 2 + 0.1, 0.5, -3.2, 0.5, 0.34); wheel(m, W / 2 - 0.1, 0.5, -3.2, 0.5, 0.34, r() < 0.5);
    return { geo: m.build(), hit: [[0, 0, W / 2 + 0.05, L / 2 + 0.05, 0]], h: 3.4, side: { x: W / 2 + 0.03, y: 1.6, z: 0, w: 5, h: 1.4, ry: P / 2 } };
  }
  // un jeep militar (verde oliva)
  function jeep(r) {
    const m = mk(), c = 0x4a5236, W = 1.7, L = 3.8;
    m.box(0, 0.72, 0, W, 0.6, L, c);
    m.box(0, 0.4, 0, W - 0.1, 0.16, L - 0.3, 0x262422);
    m.box(0, 1.2, 0.55, W - 0.1, 0.36, 0.06, 0x1d2427, 0, 0, -0.2);
    m.box(-W / 2 + 0.04, 1.3, -0.7, 0.06, 0.7, 0.06, c); m.box(W / 2 - 0.04, 1.3, -0.7, 0.06, 0.7, 0.06, c);
    m.box(0, 1.66, -0.6, W, 0.06, 2.2, 0x3e4430);
    m.box(0, 1.0, -L / 2 - 0.1, 0.5, 0.5, 0.2, 0x2f3428);             // (la rueda de auxilio)
    wheel(m, -W / 2, 0.4, 1.15, 0.4, 0.3); wheel(m, W / 2, 0.4, 1.15, 0.4, 0.3);
    wheel(m, -W / 2, 0.4, -1.15, 0.4, 0.3); wheel(m, W / 2, 0.4, -1.15, 0.4, 0.3);
    return { geo: m.build(), hit: [[0, 0, W / 2 + 0.05, L / 2 + 0.05, 0]], h: 1.7 };
  }
  // ---------------- lo demás ----------------
  // una carpa (con el saco de dormir y, a veces, quien no salió)
  function carpa(r, o) {
    o = o || {};
    const m = mk(), c = pick(r, [0x5d6b4a, 0x8a5a3a, 0x3f5566, 0x7a7a5a]), W = 2.2, L = 2.6, H = 1.35;
    const a = [-W / 2, 0, -L / 2], b = [W / 2, 0, -L / 2], t0 = [0, H, -L / 2], d = [-W / 2, 0, L / 2], e = [W / 2, 0, L / 2], t1 = [0, H, L / 2];
    m.quad(a, t0, t1, d, c); m.quad(d, t1, t0, a, c);                 // (un lado, por las dos caras)
    m.quad(t0, b, e, t1, c); m.quad(t1, e, b, t0, c);
    m.tri(a, b, t0, c); m.tri(t0, b, a, c);                           // (el fondo)
    // (la entrada abierta: una solapa caída)
    m.box(0.55, 0.02, L / 2 + 0.45, 0.9, 0.03, 0.8, c, 0.3);
    m.box(-0.3, 0.08, 0.1, 0.75, 0.14, 1.9, 0x3d4a5c);                // (el saco)
    if (o.skel) esqueleto(m, 0.35, 0.06, 0.2, r);
    m.cyl(1.6, 0.08, 1.4, 0.35, 0.35, 0.12, 0x2a2622, 8);             // (la fogata apagada)
    m.box(1.6, 0.16, 1.4, 0.6, 0.06, 0.08, 0x3a2e22, 0.5); m.box(1.6, 0.16, 1.4, 0.6, 0.06, 0.08, 0x3a2e22, -0.7);
    return { geo: m.build(), hit: [[0, 0, W / 2, L / 2, 0]], h: H };
  }
  // un esqueleto tirado (cráneo, costillas, huesos largos)
  function esqueleto(m, x, y, z, r) {
    const bone = 0xd8cfb8, cloth = pick(r, [0x4a4038, 0x39424a, 0x5a3f33]);
    m.sphere(x, y + 0.1, z + 0.75, 0.11, 0.1, 0.13, bone, 1);
    m.box(x, y + 0.06, z + 0.3, 0.36, 0.1, 0.5, cloth);               // (lo que queda de la ropa)
    for (let i = 0; i < 4; i++) m.box(x, y + 0.12, z + 0.45 - i * 0.1, 0.3, 0.025, 0.03, bone);
    m.box(x - 0.1, y + 0.05, z - 0.25, 0.06, 0.06, 0.55, bone, 0.12); m.box(x + 0.12, y + 0.05, z - 0.25, 0.06, 0.06, 0.55, bone, -0.2);
    m.box(x - 0.28, y + 0.05, z + 0.35, 0.05, 0.05, 0.45, bone, 0.7); m.box(x + 0.3, y + 0.05, z + 0.2, 0.05, 0.05, 0.45, bone, -0.4);
  }
  // un cuerpo (reciente: ropa, y la mancha de sangre debajo)
  function cadaver(r) {
    const m = mk(), cloth = pick(r, [0x3b4452, 0x5a4a3a, 0x6b2f27, 0x3f4a3a]), skin = 0x8a7a6a;
    m.cyl(0, 0.012, 0, 1.0, 1.0, 0.02, 0x3d0f0c, 14);
    m.box(0, 0.12, 0.1, 0.42, 0.22, 0.75, cloth);
    m.sphere(0, 0.13, 0.62, 0.12, 0.11, 0.13, skin, 1);
    m.box(-0.12, 0.09, -0.55, 0.15, 0.16, 0.8, 0x2a2c30, 0.08); m.box(0.13, 0.09, -0.55, 0.15, 0.16, 0.8, 0x2a2c30, -0.15);
    m.box(-0.36, 0.08, 0.3, 0.12, 0.12, 0.6, cloth, 0.6); m.box(0.35, 0.08, 0.05, 0.12, 0.12, 0.6, cloth, -0.3);
    return { geo: m.build(), hit: [], h: 0.3 };
  }
  // el rastro de sangre (manchas en fila hacia algo)
  function rastro(r, len) {
    const m = mk();
    const n = Math.round(len / 0.9);
    for (let i = 0; i < n; i++) { const t = i / n; m.cyl((r() - 0.5) * 0.4 + Math.sin(t * 5) * 0.4, 0.01 + i * 0.0003, -len / 2 + t * len, 0.12 + r() * 0.2, 0.12 + r() * 0.2, 0.012, 0x4a110d, 8); }
    return { geo: m.build(), hit: [], h: 0 };
  }
  // sacos terreros (un murito en U o recto)
  function sacos(m, x, z, len, ry, rows) {
    const n = Math.max(2, Math.round(len / 0.62));
    const c = Math.cos(ry), s = Math.sin(ry);
    for (let k = 0; k < (rows || 3); k++) for (let i = 0; i < n; i++) {
      const u = -len / 2 + (i + (k % 2) * 0.5) * (len / n);
      if (u > len / 2) continue;
      m.box(x + c * u, 0.16 + k * 0.27, z - s * u, 0.6, 0.27, 0.38, 0x7a6e52 + (((i * 7 + k * 3) % 3) * 0x030303), ry);
    }
  }
  // el puesto de control militar: sacos, la barrera, cajas, el toldo y el jeep
  function puesto(r) {
    const m = mk();
    sacos(m, 0, 2.6, 4.5, 0, 3); sacos(m, -2.4, 0.6, 3.6, P / 2, 3); sacos(m, 2.4, 0.6, 3.6, P / 2, 2);
    // (la barrera a rayas)
    m.box(4.6, 0.55, 3.4, 0.25, 1.1, 0.25, 0x5a5a56);
    for (let i = 0; i < 6; i++) m.box(4.6 - 0.5 - i * 0.62, 1.0, 3.4, 0.62, 0.14, 0.12, i % 2 ? 0xd8d0c0 : 0xa3291f);
    // (el toldo)
    for (const [x, z] of [[-1.6, -1.6], [1.6, -1.6], [-1.6, 1.4], [1.6, 1.4]]) m.box(x, 1.2, z, 0.08, 2.4, 0.08, 0x3a3a34);
    m.box(0, 2.42, -0.1, 3.5, 0.05, 3.3, 0x4f5a3c);
    // (cajas de munición y una mesa)
    m.box(-0.8, 0.25, -1.1, 0.9, 0.5, 0.5, 0x4a5236); m.box(-0.7, 0.68, -1.1, 0.7, 0.36, 0.45, 0x3e4430, 0.2);
    m.box(0.9, 0.72, -0.9, 1.3, 0.05, 0.7, 0x6b5a44);
    for (const [x, z] of [[0.35, -1.15], [1.45, -1.15], [0.35, -0.65], [1.45, -0.65]]) m.box(x, 0.36, z, 0.05, 0.72, 0.05, 0x3a3028);
    m.box(1.0, 0.82, -0.9, 0.35, 0.15, 0.25, 0x2e3030);             // (una radio)
    const hit = [[0, 2.6, 2.3, 0.25, 0], [-2.4, 0.6, 0.25, 1.8, 0], [2.4, 0.6, 0.25, 1.8, 0], [4.6, 3.4, 0.2, 0.2, 0]];
    return { geo: m.build(), hit, h: 2.5 };
  }
  // cruces en una loma (tumbas)
  function cruces(r, n) {
    const m = mk();
    n = n || 3 + Math.floor(r() * 4);
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * 1.5 + (r() - 0.5) * 0.4, z = (r() - 0.5) * 0.8, tilt = (r() - 0.5) * 0.25, c = r() < 0.5 ? 0x5a4632 : 0x6b5843;
      m.box(x, 0.06, z - 0.8, 0.8, 0.14, 1.7, 0x4a3d2e);               // (el montículo)
      m.box(x, 0.65, z, 0.09, 1.3, 0.09, c, 0, 0, tilt);
      m.box(x, 1.0, z, 0.6, 0.09, 0.08, c, 0, 0, tilt);
    }
    return { geo: m.build(), hit: [], h: 1.3 };
  }
  // la casa tapiada (las ventanas con tablas por dentro y por fuera; la puerta clavada)
  function tapiada(r) {
    const m = mk(), wall = pick(r, [0x9a9282, 0x8a7f6c, 0x7f8a8a, 0xa89a7a]), W = 6.4, L = 7.6, H = 3.0, roof = pick(r, [0x4a3a32, 0x3a3e42, 0x5a3a2a]);
    m.box(0, H / 2, 0, W, H, L, wall);
    m.box(0, 0.12, 0, W + 0.2, 0.24, L + 0.2, 0x5a5650);
    const ry = H + 1.5;
    const A = [-W / 2 - 0.3, H, -L / 2 - 0.3], B = [W / 2 + 0.3, H, -L / 2 - 0.3], C = [W / 2 + 0.3, H, L / 2 + 0.3], D = [-W / 2 - 0.3, H, L / 2 + 0.3];
    const T0 = [0, ry, -L / 2 - 0.3], T1 = [0, ry, L / 2 + 0.3];
    m.quad(D, A, T0, T1, roof); m.quad(B, C, T1, T0, roof);
    m.tri([-W / 2, H, -L / 2], [W / 2, H, -L / 2], [0, ry - 0.2, -L / 2], wall); m.tri([W / 2, H, L / 2], [-W / 2, H, L / 2], [0, ry - 0.2, L / 2], wall);
    const plank = 0x7a6448;
    // (ventanas de frente y de los lados, con tablas cruzadas)
    for (const [x, z, rot] of [[-1.7, L / 2 + 0.03, 0], [1.7, L / 2 + 0.03, 0], [W / 2 + 0.03, 1.6, P / 2], [W / 2 + 0.03, -1.6, P / 2], [-W / 2 - 0.03, 0, P / 2]]) {
      m.box(x, 1.6, z, 1.1, 1.0, 0.04, 0x141617, rot);
      for (let k = 0; k < 3; k++) m.box(x, 1.25 + k * 0.33, z + (rot ? 0 : 0.03), 1.3, 0.14, 0.04, plank, rot, 0, 0, (k - 1) * 0.12);
    }
    m.box(0, 1.05, L / 2 + 0.03, 1.0, 2.1, 0.05, 0x4a3a2c);
    for (let k = 0; k < 2; k++) m.box(0, 0.8 + k * 0.7, L / 2 + 0.07, 1.25, 0.16, 0.05, plank, 0, 0, 0, (k ? 0.2 : -0.15));
    return { geo: m.build(), hit: [[0, 0, W / 2 + 0.1, L / 2 + 0.1, 0]], h: H, wall: { x: -W / 2 - 0.04, y: 1.5, z: 2.2, w: 2.6, h: 1.1, ry: -P / 2 } };
  }
  // una pared suelta de hormigón (para un grafiti), con algo de escombro
  function pared(r) {
    const m = mk(), W = 5.5;
    m.box(0, 1.3, 0, W, 2.6, 0.25, 0x8d8a82);
    m.box(W / 2 - 0.5, 2.75, 0, 1.0, 0.3, 0.25, 0x8d8a82);
    for (let i = 0; i < 5; i++) m.box((r() - 0.5) * W, 0.12, 0.6 + r() * 0.8, 0.3 + r() * 0.4, 0.2, 0.3 + r() * 0.3, 0x7a776f, r() * 3);
    return { geo: m.build(), hit: [[0, 0, W / 2, 0.15, 0]], h: 2.6, wall: { x: 0, y: 1.4, z: 0.14, w: 4.4, h: 1.5, ry: 0 } };
  }
  // la estación de servicio: el techo, los surtidores, la tiendita cerrada
  function estacion(r) {
    const m = mk(), roof = 0xd0c9b8, red = 0xa3291f;
    for (const [x, z] of [[-4, -2.5], [4, -2.5], [-4, 2.5], [4, 2.5]]) m.box(x, 2.3, z, 0.35, 4.6, 0.35, 0xbab3a2);
    m.box(0, 4.75, 0, 10.5, 0.4, 7.4, roof);
    m.box(0, 4.75, 3.71, 10.5, 0.42, 0.04, red); m.box(0, 4.75, -3.71, 10.5, 0.42, 0.04, red);
    m.box(0, 0.08, 0, 4.0, 0.16, 1.4, 0x8a867c);                       // (la isla)
    for (const x of [-1.2, 1.2]) {
      m.box(x, 0.85, 0, 0.8, 1.4, 0.5, red);
      m.box(x, 1.25, 0.26, 0.5, 0.35, 0.02, 0x1d2427);
      m.box(x + 0.45, 0.95, 0, 0.08, 0.6, 0.08, 0x222222);
    }
    // (la tienda, al fondo: vidrios rotos, cerrada)
    m.box(0, 1.6, -8, 8, 3.2, 4.5, 0xa59c88);
    m.box(0, 1.4, -5.74, 5.5, 1.9, 0.04, 0x1b2225);
    m.box(0, 3.35, -5.7, 8, 0.4, 0.1, red);
    m.box(-3, 0.5, -5.5, 1.2, 1.0, 0.6, 0x3d4a5c);                     // (una heladera tirada)
    return { geo: m.build(), hit: [[-4, -2.5, 0.2, 0.2, 0], [4, -2.5, 0.2, 0.2, 0], [-4, 2.5, 0.2, 0.2, 0], [4, 2.5, 0.2, 0.2, 0], [0, 0, 2.0, 0.7, 0], [0, -8, 4.05, 2.3, 0]], h: 5, pumps: [[-1.2, 0.6], [1.2, 0.6]] };
  }
  // ---------------- los puntos de interés (se ven de lejos) ----------------
  // la torre de radio (reticulada, 42 m) con su luz roja arriba
  function torre(r) {
    const m = mk(), H = 42, c = 0x9a9fa2, red = 0xb0402e, white = 0xe0ddd4;
    // (cuatro patas que se van cerrando: 2 m de base a 0,6 m arriba, en tramos de 3 m con sus riostras)
    const half = (y) => 2.0 - (y / H) * 1.4;
    for (let y = 0; y < H; y += 3) {
      const y1 = Math.min(H, y + 3), h0 = half(y), h1 = half(y1), hm = (h0 + h1) / 2, col = y > H - 13 ? (Math.floor(y / 3) % 2 ? red : white) : c;
      for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const tilt = (h0 - h1) / 3;
        m.box(sx * hm, (y + y1) / 2, sz * hm, 0.3, 3.05, 0.3, col, 0, 0, -sz * tilt, sx * tilt);
      }
      m.box(0, y1, hm, hm * 2, 0.14, 0.14, col); m.box(0, y1, -hm, hm * 2, 0.14, 0.14, col);
      m.box(hm, y1, 0, 0.14, 0.14, hm * 2, col); m.box(-hm, y1, 0, 0.14, 0.14, hm * 2, col);
      const dg = Math.hypot(hm * 2, 3);
      m.box(0, (y + y1) / 2, hm, dg, 0.1, 0.1, c, 0, 0, 0, Math.atan2(3, hm * 2)); m.box(0, (y + y1) / 2, -hm, dg, 0.1, 0.1, c, 0, 0, 0, -Math.atan2(3, hm * 2));
      m.box(hm, (y + y1) / 2, 0, 0.1, 0.1, dg, c, 0, Math.atan2(3, hm * 2)); m.box(-hm, (y + y1) / 2, 0, 0.1, 0.1, dg, c, 0, -Math.atan2(3, hm * 2));
    }
    m.box(0, H + 1, 0, 0.18, 2, 0.18, c);
    // (las antenas de panel y un plato)
    m.box(0.95, 33, 0, 0.5, 1.6, 0.25, white); m.box(-0.95, 33, 0, 0.5, 1.6, 0.25, white); m.box(0, 29, 1.05, 0.25, 1.6, 0.5, white);
    m.cyl(0, 24, 1.3, 0.75, 0.75, 0.2, white, 12, 0, P / 2);
    // (la casilla de los equipos, al pie)
    m.box(4.5, 1.3, 1, 3, 2.6, 2.4, 0x8a8478); m.box(4.5, 2.65, 1, 3.2, 0.12, 2.6, 0x55514a);
    m.box(4.5, 1.0, 2.22, 0.9, 2.0, 0.05, 0x3a3a38);
    return { geo: m.build(), hit: [[0, 0, 2.0, 2.0, 0], [4.5, 1, 1.5, 1.2, 0]], h: H + 2, light: [0, H + 2.1, 0], door: [4.5, 2.6] };
  }
  // el silo con su granero
  function silo(r) {
    const m = mk(), c = 0xa8a49a;
    m.cyl(0, 9, 0, 3.2, 3.2, 18, c, 16);
    m.cone(0, 19.2, 0, 3.4, 2.4, 0x7f7c74, 16);
    for (let y = 2; y < 18; y += 2) m.cyl(0, y, 0, 3.24, 3.24, 0.12, 0x8a877e, 16);
    for (let y = 0.5; y < 18; y += 0.5) m.box(0, y, 3.3, 0.5, 0.05, 0.05, 0x55524c);
    m.box(-0.25, 9, 3.32, 0.05, 18, 0.05, 0x55524c); m.box(0.25, 9, 3.32, 0.05, 18, 0.05, 0x55524c);
    // (el granero)
    const W = 8, L = 11, H = 4.2;
    const bx = 9, roof = 0x5a3a2a, wall = 0x7a3a2e;
    m.box(bx, H / 2, 0, W, H, L, wall);
    const A = [bx - W / 2 - 0.3, H, -L / 2], B = [bx + W / 2 + 0.3, H, -L / 2], C = [bx + W / 2 + 0.3, H, L / 2], D = [bx - W / 2 - 0.3, H, L / 2], T0 = [bx, H + 2.6, -L / 2], T1 = [bx, H + 2.6, L / 2];
    m.quad(D, A, T0, T1, roof); m.quad(B, C, T1, T0, roof);
    m.tri([bx - W / 2, H, L / 2], [bx + W / 2, H, L / 2], [bx, H + 2.4, L / 2], wall); m.tri([bx + W / 2, H, -L / 2], [bx - W / 2, H, -L / 2], [bx, H + 2.4, -L / 2], wall);
    m.box(bx, 1.6, L / 2 + 0.03, 3, 3.2, 0.05, 0x3a2a22);
    m.box(bx, 1.6, L / 2 + 0.06, 3.1, 0.15, 0.05, 0xd8d0c0, 0, 0, 0, 0.82); m.box(bx, 1.6, L / 2 + 0.06, 3.1, 0.15, 0.05, 0xd8d0c0, 0, 0, 0, -0.82);
    return { geo: m.build(), hit: [[0, 0, 3.2, 3.2, 0], [bx, 0, W / 2, L / 2, 0]], h: 21, door: [bx, L / 2 + 0.8] };
  }
  // la antena (un plato grande sobre su base)
  function antena(r) {
    const m = mk(), c = 0xc9c6bc;
    m.box(0, 1.5, 0, 4, 3, 4, 0x8a8478);
    m.cyl(0, 6, 0, 0.7, 0.5, 6, 0x8f9294, 10);
    const dish = new THREE.SphereGeometry(5.5, 18, 8, 0, P * 2, 0, P * 0.32);
    m.add(dish, new THREE.Matrix4().compose(new THREE.Vector3(0, 9.5 + 5.5 * Math.cos(P * 0.32) * -1 + 1.5, 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(-2.2, 0, 0)), new THREE.Vector3(1, 1, 1)), c);
    m.box(0, 10.5, 2.2, 0.1, 0.1, 4.4, 0x8f9294, 0, 0, -0.6);
    m.box(0, 1.2, 2.02, 0.9, 2.0, 0.05, 0x3a3a38);
    return { geo: m.build(), hit: [[0, 0, 2.0, 2.0, 0]], h: 15, door: [0, 2.8] };
  }
  // el faro (rayado, con la sala de la luz y su balcón)
  function faro(r) {
    const m = mk(), H = 24;
    for (let i = 0; i < 6; i++) { const y0 = i * H / 6, r0 = 3.2 - i * 0.3, r1 = 3.2 - (i + 1) * 0.3; m.cyl(0, y0 + H / 12, 0, r0, r1, H / 6, i % 2 ? 0xa3291f : 0xe4e0d6, 14); }
    m.cyl(0, H + 0.15, 0, 2.4, 2.4, 0.3, 0x2e3133, 14);
    for (let i = 0; i < 12; i++) { const a = i / 12 * P * 2; m.box(Math.cos(a) * 2.3, H + 0.75, Math.sin(a) * 2.3, 0.06, 0.9, 0.06, 0x2e3133); }
    m.cyl(0, H + 1.4, 0, 1.4, 1.4, 2.2, 0x1d2427, 12);
    m.cone(0, H + 3.0, 0, 1.6, 1.2, 0x2e3133, 12);
    m.box(0, 1.1, 3.15, 1.0, 2.2, 0.3, 0x3a3028);
    m.box(5, 1.5, 0, 5, 3, 4, 0xd8d2c4); m.box(5, 3.1, 0, 5.3, 0.25, 4.3, 0x5a3a2a);
    return { geo: m.build(), hit: [[0, 0, 3.0, 3.0, 0], [5, 0, 2.5, 2.0, 0]], h: H + 4, light: [0, H + 1.5, 0], door: [0, 3.6] };
  }
  // el puente roto: pilares, el tablero con el tramo del medio caído al río
  function puente(r, len) {
    const m = mk(), c = 0x8d8a82, W = 7;
    len = len || 46;
    const n = 4, seg = len / n;
    for (let i = 0; i <= n; i++) { const z = -len / 2 + i * seg; m.box(0, 2.5, z, W * 0.7, 9, 1.4, 0x7f7c74); }
    for (let i = 0; i < n; i++) {
      const z = -len / 2 + (i + 0.5) * seg;
      if (i === 2) {
        // (el tramo caído: de un lado apoyado en el pilar, del otro en el agua)
        m.box(0, 3.0, z, W, 0.7, seg * 1.02, c, 0, -0.32);
        continue;
      }
      m.box(0, 7.3, z, W, 0.7, seg, c);
      m.box(-W / 2 + 0.15, 8.1, z, 0.3, 0.9, seg, 0x9a978e); m.box(W / 2 - 0.15, 8.1, z, 0.3, 0.9, seg, 0x9a978e);
    }
    return { geo: m.build(), hit: [], h: 9 };
  }
  // un letrero de ruta (con lo que dice pintado aparte)
  function cartel(r) {
    const m = mk();
    m.box(-1.1, 1.4, 0, 0.12, 2.8, 0.12, 0x6e6e68); m.box(1.1, 1.4, 0, 0.12, 2.8, 0.12, 0x6e6e68);
    m.box(0, 2.5, 0, 2.6, 1.1, 0.06, 0x2f5a3a);
    return { geo: m.build(), hit: [[0, 0, 1.2, 0.1, 0]], h: 3, wall: { x: 0, y: 2.5, z: 0.04, w: 2.4, h: 0.95, ry: 0 } };
  }
  G.RinconMod = { auto, camioneta, colectivo, jeep, carpa, cadaver, rastro, puesto, cruces, tapiada, pared, estacion, torre, silo, antena, faro, puente, cartel, esqueleto };
})();
