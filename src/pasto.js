// El pasto del mundo abierto (2026-11): medio (por la rodilla) en casi todo lo verde y alto (por la cintura, en
// manchas, y los juncos de la marisma). Tres distancias, como los árboles (arboles.js):
//   - cerca (hasta 13 m): matas de verdad, láminas de briznas cruzadas que se mecen con el viento
//   - a media distancia (13 a 42 m): cada mata es una sola lámina que mira a la cámara, con la foto de la mata
//     hecha al cargar desde tres alturas (de lado, a 35° y casi desde arriba): se mezclan las dos más cercanas al
//     ángulo desde el que la miras
//   - lejos: nada (el color del suelo ya lo pinta)
// El paso de una a otra, un fundido de puntos. Dónde crece: lo verde (ni ceniza, ni arena, ni roca, ni nieve, ni
// calles, ni suelos hechos a mano, ni agua), más en la llanura y en la marisma, menos a la sombra del bosque.
// El alto esconde (G.Pasto.tallAt: el sigilo, como la hierba alta de los otros mapas).
(function () {
  'use strict';
  const G = window.Game = window.Game || {};
  const T = () => G.Terra;
  const CS = 1.6, CH = 32;                 // (una mata por hueco de 1,9 m; trozos de 32 m)
  const R_NEAR = 13, R_MID = 42, FADE = 3, FADE_FAR = 8;
  const CAPN = 1200, CAPM = 5600, BUDGET = 2;
  const KIND = [
    { id: 'medio', w: 1.1, h: 0.62, cards: 3, cv: null },
    { id: 'alto', w: 1.05, h: 1.3, cards: 4, cv: null }
  ];
  const NV = 3, FSG = 128;                  // (tres fotos por clase, de 128 px)
  const EL = [0, 35, 70];                  // (sus alturas, en grados)
  let ready = false, failed = false, scene = null, chunks = new Map(), nearM = null, mid = null, midMat = null, tex = null, nearTex = null;
  let last = { x: NaN, z: NaN }, lastM = { x: NaN, z: NaN };
  const uTime = { value: 0 }, uR = { value: new THREE.Vector4(R_NEAR, FADE, R_MID, FADE_FAR) };
  const hash = (a, b, s) => { let h = (a * 374761393 + b * 668265263 + s * 2246822519) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const lin = (v) => Math.pow(v, 2.2);

  // ---------------- las briznas (dibujadas, grises: el color lo pone cada mata) ----------------
  function bladeCanvas(tall) {
    const W = 256, H = tall ? 256 : 128, cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const g = cv.getContext('2d');
    let s = tall ? 77 : 41;
    const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    const n = tall ? 80 : 150;
    for (let i = 0; i < n; i++) {
      // (más briznas en el centro y más altas: la mata tiene forma de cúpula, no de seto)
      const u = (r() + r() - 1), x = W / 2 + u * W * 0.45, dome = 1 - 0.55 * Math.abs(u);
      const h = H * dome * (tall ? 0.45 + r() * 0.53 : 0.25 + Math.pow(r(), 1.4) * 0.72), bend = (r() - 0.5) * (tall ? 60 : 34) + u * 26;
      const L = 30 + r() * 26, gr = g.createLinearGradient(0, H, 0, H - h);
      gr.addColorStop(0, 'hsl(70, 8%, ' + (16 + r() * 6) + '%)');
      gr.addColorStop(0.55, 'hsl(66, 9%, ' + (L * 0.8) + '%)');
      gr.addColorStop(1, 'hsl(60, 10%, ' + (L + 18) + '%)');
      g.fillStyle = gr;
      const w = (tall ? 1.6 : 1.3) + r() * 1.6;
      g.beginPath(); g.moveTo(x - w, H);
      g.quadraticCurveTo(x - w * 0.4 + bend * 0.5, H - h * 0.55, x + bend, H - h);
      g.quadraticCurveTo(x + w * 0.4 + bend * 0.5, H - h * 0.55, x + w, H);
      g.fill();
      // (las espigas, en el alto)
      if (tall && r() < 0.35) {
        g.fillStyle = 'hsl(50, 14%, ' + (62 + r() * 12) + '%)';
        for (let k = 0; k < 8; k++) { g.beginPath(); g.ellipse(x + bend + (r() - 0.5) * 3, H - h - 3 + k * 3.4, 1.6, 3, 0.3 * (r() - 0.5), 0, Math.PI * 2); g.fill(); }
      }
    }
    return cv;
  }
  // una mata: láminas cruzadas (cada una por las dos caras, con la normal hacia arriba: se ilumina como el suelo)
  function tuftGeo(K) {
    const pos = [], uv = [], col = [], nor = [], idx = [];
    for (let c = 0; c < K.cards; c++) {
      const a = c / K.cards * Math.PI + (c % 2) * 0.2, dx = Math.cos(a) * K.w / 2, dz = Math.sin(a) * K.w / 2;
      const ox = (c % 2 ? 0.08 : -0.06), oz = (c % 3 ? -0.05 : 0.07);
      const P = [[-dx + ox, 0, -dz + oz], [dx + ox, 0, dz + oz], [dx + ox, K.h, dz + oz], [-dx + ox, K.h, -dz + oz]];
      const UV = [[0, 0], [1, 0], [1, 1], [0, 1]];
      for (let side = 0; side < 2; side++) {
        const b = pos.length / 3;
        for (let v = 0; v < 4; v++) {
          pos.push(P[v][0], P[v][1] - (v < 2 ? 0.04 : 0), P[v][2]); uv.push(UV[v][0], UV[v][1]); nor.push(0, 1, 0);
          const ao = v < 2 ? 0.55 : 1; col.push(ao, ao, ao);
        }
        if (side === 0) idx.push(b, b + 1, b + 2, b, b + 2, b + 3); else idx.push(b, b + 2, b + 1, b, b + 3, b + 2);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    return g;
  }

  // ---------------- dónde crece y de qué color ----------------
  const BW = {};
  const C = {
    llano: [0.47, 0.50, 0.25], oro: [0.64, 0.56, 0.27], bosque: [0.28, 0.37, 0.17], pinar: [0.34, 0.42, 0.25], marisma: [0.42, 0.45, 0.22],
    otono: [0.64, 0.44, 0.20], paramo: [0.64, 0.48, 0.29], arrasado: [0.40, 0.38, 0.32]
  };
  function grid(arr, x, z) {
    const t = T(), i = Math.max(0, Math.min(t.NX - 1, Math.round((x - t.X0) / t.STEP))), j = Math.max(0, Math.min(t.NZ - 1, Math.round((z - t.Z0) / t.STEP)));
    return arr ? arr[j * t.NX + i] : 0;
  }
  // la mata del hueco (i, j), o null: { x, z, y, k (0 medio, 1 alto), s, ry, c: [r, g, b] lineal }
  function cellAt(i, j, roadsNear) {
    const t = T();
    const x = (i + 0.15 + hash(i, j, 2) * 0.7) * CS, z = (j + 0.15 + hash(i, j, 3) * 0.7) * CS;
    if (!t.inMap(x, z)) return null;
    const pg = grid(t.pg, x, z);
    if (pg >= 2) return null;                                                   // (caminos, arena, lo hecho a mano)
    const h = t.ground(x, z);
    if (h < t.water(x, z) + 0.35) return null;
    const sand = grid(t.sand, x, z) / 255, burn = grid(t.burn, x, z) / 200;
    if (sand > 0.25 || burn > 0.55) return null;
    const CY = t.CITY;
    if (x > CY.x0 - 4 && x < CY.x0 + CY.w + 4 && z > CY.z0 - 4 && z < CY.z0 + CY.h + 4) return null;
    const sl = Math.hypot(t.ground(x + 1.5, z) - t.ground(x - 1.5, z), t.ground(x, z + 1.5) - t.ground(x, z - 1.5)) / 3;
    if (sl > 0.7) return null;
    if (t.RIVER && t.RIVER.at(x, z).d < 12) return null;
    if (roadsNear && G.Ciudad && G.Ciudad.roadDist(x, z) < 3.6) return null;
    if (G.Hogueras && G.Hogueras.near(x, z, 3)) return null;
    if (G.Rincones && G.Rincones.near(x, z, 0.5)) return null;
    if (G.TerraRuins && G.TerraRuins.near && G.TerraRuins.near(x, z, 1)) return null;
    const B = t.biome(x, z, h, BW);
    if (B.nieve > 0.35) return null;
    // cuánto: lo verde de la llanura y la marisma, menos en el bosque (sombra), poco en el páramo y lo arrasado
    let d = (1 - burn * 1.4) * (1 - sm(0.35, 0.7, sl)) * (1 - sand * 2.5);
    d *= 1 - B.paramo * 0.6 - B.arrasado * 0.75 - B.nieve - B.bosque * 0.25 - B.pinar * 0.3;
    d *= 0.62 + 0.38 * sm(-0.35, 0.3, t.noise(x / 23 + 3.1, z / 23 - 7.7));
    if (hash(i, j, 4) > d) return null;
    // ¿alto? en manchas (y los juncos de la marisma); en el pinar y el páramo, casi nunca
    const tallN = sm(0.12, 0.42, t.fbm(x / 48 - 11, z / 48 + 5, 2)) + B.marisma * 0.55 - B.pinar * 0.3 - B.paramo * 0.3;
    const k = hash(i, j, 5) < tallN * 0.9 ? 1 : 0;
    // el color: el del suelo de ese bioma (algo más vivo), con su variación
    const gold = sm(-0.15, 0.3, t.fbm(x / 260, z / 260, 2));
    const c = [C.llano[0] + (C.oro[0] - C.llano[0]) * gold, C.llano[1] + (C.oro[1] - C.llano[1]) * gold, C.llano[2] + (C.oro[2] - C.llano[2]) * gold];
    for (const bk of ['bosque', 'pinar', 'marisma', 'otono', 'paramo', 'arrasado']) { const w = (BW[bk] || 0) * 0.9; if (w > 0.01) for (let q = 0; q < 3; q++) c[q] += (C[bk][q] - c[q]) * w; }
    if (burn > 0.05) for (let q = 0; q < 3; q++) c[q] += (C.arrasado[q] - c[q]) * Math.min(1, burn * 1.5);
    const v = 0.88 + hash(i, j, 6) * 0.24, dry = k ? 1.06 : 1;
    return { x, z, y: h, k, s: (k ? 0.8 : 0.75) + hash(i, j, 7) * (k ? 0.45 : 0.6), ry: hash(i, j, 8) * Math.PI * 2, c: [lin(c[0] * v * dry) * TK[k][0], lin(c[1] * v * dry) * TK[k][1], lin(c[2] * v) * TK[k][2]] };
  }
  let TK = [[1, 1, 1], [1, 1, 1]];                // (el tinte que lleva la brizna gris al color pedido)
  function genChunk(cx, cz) {
    const key = cx * 4096 + cz;
    let c = chunks.get(key);
    if (c) return c;
    const list = [];
    const x0 = cx * CH, z0 = cz * CH;
    const roadsNear = !!(G.Ciudad && G.Ciudad.roadDist(x0 + CH / 2, z0 + CH / 2) < CH);
    const i0 = Math.floor(x0 / CS), i1 = Math.floor((x0 + CH) / CS), j0 = Math.floor(z0 / CS), j1 = Math.floor((z0 + CH) / CS);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const m = cellAt(i, j, roadsNear); if (m && m.x >= x0 && m.x < x0 + CH && m.z >= z0 && m.z < z0 + CH) list.push(m); }
    c = { list, cx, cz };
    chunks.set(key, c);
    return c;
  }

  // ---------------- las fotos de las matas (al cargar) ----------------
  function bake(renderer, geos) {
    const gl = renderer.getContext();
    const AW = 512, AH = 256, D = new Uint8Array(AW * AH * 4);
    const pr0 = renderer.getPixelRatio(), sz0 = renderer.getSize(new THREE.Vector2()), cc0 = renderer.getClearColor(new THREE.Color()).clone();
    const ca0 = renderer.getClearAlpha ? renderer.getClearAlpha() : 1, ac0 = renderer.autoClear, sh0 = renderer.shadowMap ? renderer.shadowMap.enabled : false;
    const W = FSG * NV, H = FSG * 2;
    const mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: null }, uPass: { value: 0 } },
      vertexShader: 'varying vec2 vUv; varying vec3 vCol;\nvoid main() { vUv = uv;\n#ifdef USE_COLOR\n vCol = color;\n#else\n vCol = vec3(1.0);\n#endif\n gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform sampler2D map; uniform float uPass; varying vec2 vUv; varying vec3 vCol;\nvoid main() { vec4 t = texture2D(map, vUv); if (t.a < 0.5) discard;\n if (uPass < 0.5) { vec3 l = pow(t.rgb, vec3(2.2)) * vCol; gl_FragColor = vec4(pow(l, vec3(1.0 / 2.2)), 1.0); } else gl_FragColor = vec4(1.0); }',
      vertexColors: true, side: THREE.FrontSide, toneMapped: false, fog: false, lights: false
    });
    const meta = [];
    try {
      renderer.setPixelRatio(1); renderer.setSize(W, H, false);
      renderer.autoClear = false;
      if (renderer.shadowMap) renderer.shadowMap.enabled = false;
      renderer.setScissorTest(true);
      const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 50), dir = new THREE.Vector3();
      const imgs = [];
      for (let pass = 0; pass < 2; pass++) {
        mat.uniforms.uPass.value = pass;
        renderer.setScissor(0, 0, W, H); renderer.setViewport(0, 0, W, H);
        renderer.setClearColor(0x000000, 1); renderer.clear();
        KIND.forEach((K, k) => {
          mat.uniforms.map.value = nearTex[k];
          const sc = new THREE.Scene(); sc.add(new THREE.Mesh(geos[k], mat));
          const rad = Math.hypot(K.w / 2 + 0.1, K.h / 2) * 1.02, ctr = new THREE.Vector3(0, K.h / 2, 0);
          if (pass === 0) meta[k] = { rad, cy: K.h / 2 };
          cam.left = -rad; cam.right = rad; cam.top = rad; cam.bottom = -rad; cam.far = rad * 4; cam.updateProjectionMatrix();
          EL.forEach((e, vi) => {
            const a = e * Math.PI / 180;
            dir.set(Math.sin(0.4) * Math.cos(a), Math.sin(a), Math.cos(0.4) * Math.cos(a));
            cam.up.set(0, 1, 0); cam.position.copy(ctr).addScaledVector(dir, rad * 2); cam.lookAt(ctr); cam.updateMatrixWorld();
            renderer.setViewport(vi * FSG, k * FSG, FSG, FSG); renderer.setScissor(vi * FSG, k * FSG, FSG, FSG);
            renderer.render(sc, cam);
          });
        });
        const b = new Uint8Array(W * H * 4);
        gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, b);
        imgs.push(b);
      }
      const A = imgs[0], Cv = imgs[1];
      let sr = 0, sg = 0, sb = 0, sn = 0;
      for (let p = 0; p < A.length; p += 4) if (Cv[p] > 127) { sr += A[p]; sg += A[p + 1]; sb += A[p + 2]; sn++; }
      const ar = sn ? sr / sn : 80, ag = sn ? sg / sn : 80, ab = sn ? sb / sn : 70;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const p = (y * W + x) * 4, o = (y * AW + x) * 4, cov = Cv[p];
        if (cov < 8) { D[o] = ar; D[o + 1] = ag; D[o + 2] = ab; D[o + 3] = 0; continue; }
        const kk = 255 / cov;
        D[o] = Math.min(255, A[p] * kk); D[o + 1] = Math.min(255, A[p + 1] * kk); D[o + 2] = Math.min(255, A[p + 2] * kk); D[o + 3] = cov;
      }
    } finally {
      mat.dispose();
      renderer.setScissorTest(false);
      renderer.autoClear = ac0;
      if (renderer.shadowMap) renderer.shadowMap.enabled = sh0;
      renderer.setClearColor(cc0, ca0);
      renderer.setPixelRatio(pr0);
      renderer.setSize(sz0.x, sz0.y, false);
    }
    const t = new THREE.DataTexture(D, AW, AH, THREE.RGBAFormat);
    t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.flipY = false; t.needsUpdate = true;
    return { t, meta, AW, AH };
  }

  // ---------------- los materiales ----------------
  const IGN = 'float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }';
  function nearMat(map) {
    const m = new THREE.MeshLambertMaterial({ map, alphaTest: 0.5, vertexColors: true });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = uTime; sh.uniforms.uR = uR;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform vec4 uR;\nvarying float vFade;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvec3 iC = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;\nvFade = clamp((length(cameraPosition.xz - iC.xz) - uR.x) / uR.y + 0.5, 0.0, 1.0);\nfloat wk = position.y * position.y;\ntransformed.x += sin(uTime * 2.1 + iC.x * 0.45 + iC.z * 0.2) * 0.11 * wk;\ntransformed.z += cos(uTime * 1.7 + iC.z * 0.5) * 0.08 * wk;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nif (vFade >= 1.0) gl_Position = vec4(0.0, 0.0, -2.0, 1.0);');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vFade;\n' + IGN)
        .replace('void main() {', 'void main() {\nif (vFade > ign(gl_FragCoord.xy)) discard;');
    };
    m.customProgramCacheKey = () => 'pasto_cerca';
    return m;
  }
  const MID_V = [
    'attribute vec4 iPos; attribute vec4 iCol;',
    'uniform float uTime; uniform vec4 uR; uniform vec4 uK[2];',
    'varying vec2 vU0; varying vec2 vU1; varying float vW; varying vec3 vCol; varying float vFade; varying float vFar;',
    '#include <common>',
    '#include <fog_pars_vertex>',
    'void main() {',
    ' int k = int(iCol.w + 0.5); vec4 K = k == 1 ? uK[1] : uK[0];',
    ' float s = iPos.w;',
    ' vec3 C = iPos.xyz + vec3(0.0, K.y * s, 0.0);',
    ' vec3 toC = cameraPosition - C; float d = length(toC.xz);',
    ' vFade = clamp((d - uR.x) / uR.y + 0.5, 0.0, 1.0); vFar = clamp((d - uR.z) / uR.w + 0.5, 0.0, 1.0);',
    ' vec3 V = normalize(toC);',
    ' float el = degrees(asin(clamp(V.y, 0.0, 1.0))) / ' + (EL[1]).toFixed(1) + ';',
    ' float e0 = min(floor(el), ' + (NV - 2).toFixed(1) + '); vW = clamp(el - e0, 0.0, 1.0);',
    ' vec3 Rt = normalize(cross(vec3(0.0, 1.0, 0.0), V + vec3(0.0, 0.0, 1e-4))); vec3 Up = cross(V, Rt);',
    ' float r = K.x * s;',
    ' vec3 pos = C + Rt * position.x * r + Up * position.y * r;',
    // (el viento: la parte de arriba de la lámina, como las matas de cerca)
    ' float wk = max(0.0, position.y) * K.y * s; wk *= wk;',
    ' pos.x += sin(uTime * 2.1 + iPos.x * 0.45 + iPos.z * 0.2) * 0.11 * wk; pos.z += cos(uTime * 1.7 + iPos.z * 0.5) * 0.08 * wk;',
    ' vec2 fuv = (position.xy * 0.5 + 0.5) * ' + ((FSG - 1) / FSG).toFixed(5) + ' + ' + (0.5 / FSG).toFixed(5) + ';',
    ' vec2 fs = vec2(' + (FSG / 512).toFixed(6) + ', ' + (FSG / 256).toFixed(6) + ');',
    ' vU0 = (vec2(e0, float(k)) + fuv) * fs; vU1 = (vec2(e0 + 1.0, float(k)) + fuv) * fs;',
    ' vCol = iCol.rgb;',
    ' vec4 mvPosition = viewMatrix * vec4(pos, 1.0);',
    ' gl_Position = projectionMatrix * mvPosition;',
    ' if (vFade <= 0.0 || vFar >= 1.0) gl_Position = vec4(0.0, 0.0, -2.0, 1.0);',
    ' #include <fog_vertex>',
    '}'].join('\n');
  const MID_F = [
    'uniform sampler2D uMap; uniform vec3 uLight;',
    'varying vec2 vU0; varying vec2 vU1; varying float vW; varying vec3 vCol; varying float vFade; varying float vFar;',
    '#include <common>',
    '#include <fog_pars_fragment>',
    IGN,
    'void main() {',
    ' float n = ign(gl_FragCoord.xy);',
    ' if (vFade <= n || vFar > n) discard;',
    ' vec4 a = texture2D(uMap, vU0); vec4 b = texture2D(uMap, vU1);',
    ' float al = mix(a.a, b.a, vW);',
    ' if (al < 0.42) discard;',
    ' vec3 alb = (a.rgb * a.a * (1.0 - vW) + b.rgb * b.a * vW) / max(al, 1e-3);',
    ' gl_FragColor = vec4(pow(alb, vec3(2.2)) * vCol * uLight, 1.0);',
    ' #include <tonemapping_fragment>',
    ' #include <encodings_fragment>',
    ' #include <fog_fragment>',
    '}'].join('\n');
  function makeMid(B) {
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    const iPos = new THREE.InstancedBufferAttribute(new Float32Array(CAPM * 4), 4), iCol = new THREE.InstancedBufferAttribute(new Float32Array(CAPM * 4), 4);
    for (const a of [iPos, iCol]) if (a.setUsage) a.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('iPos', iPos); geo.setAttribute('iCol', iCol);
    geo.instanceCount = 0;
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    const U = { fogDensity: { value: 0.00025 }, fogNear: { value: 1 }, fogFar: { value: 2000 }, fogColor: { value: new THREE.Color(0xffffff) } };
    U.uMap = { value: B.t }; U.uTime = uTime; U.uR = uR; U.uLight = { value: new THREE.Color(1.6, 1.6, 1.55) };
    U.uK = { value: B.meta.map((m) => new THREE.Vector4(m.rad, m.cy, 0, 0)) };
    midMat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: MID_V, fragmentShader: MID_F, fog: true, lights: false, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(geo, midMat);
    mesh.frustumCulled = false; mesh.name = 'pasto_laminas';
    return { mesh, geo, iPos, iCol, n: 0 };
  }

  // ---------------- llenar ----------------
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
  function each(px, pz, R, fn) {
    const c0 = Math.floor((px - R) / CH), c1 = Math.floor((px + R) / CH), r0 = Math.floor((pz - R) / CH), r1 = Math.floor((pz + R) / CH);
    for (let cz = r0; cz <= r1; cz++) for (let cx = c0; cx <= c1; cx++) { const c = chunks.get(cx * 4096 + cz); if (c) fn(c); }
  }
  function fillNear(px, pz) {
    const R = R_NEAR + FADE + 4, R2 = R * R, n = [0, 0];
    each(px, pz, R, (c) => {
      for (const m of c.list) {
        const dx = m.x - px, dz = m.z - pz;
        if (dx * dx + dz * dz > R2) continue;
        const M = nearM[m.k], j = n[m.k];
        if (j >= CAPN) continue;
        _q.setFromAxisAngle(_up, m.ry); _m.compose(_p.set(m.x, m.y - 0.06, m.z), _q, _s.set(m.s, m.s, m.s));
        M.instanceMatrix.array.set(_m.elements, j * 16);
        const ic = M.instanceColor.array; ic[j * 3] = m.c[0]; ic[j * 3 + 1] = m.c[1]; ic[j * 3 + 2] = m.c[2];
        n[m.k] = j + 1;
      }
    });
    nearM.forEach((M, k) => { M.count = n[k]; M.instanceMatrix.needsUpdate = true; M.instanceColor.needsUpdate = true; });
    stats.near = n[0] + n[1];
  }
  function fillMid(px, pz) {
    const R = R_MID + FADE_FAR + 8, R2 = R * R, Rn = Math.max(0, R_NEAR - FADE - 4), Rn2 = Rn * Rn;
    const P = mid.iPos.array, Cc = mid.iCol.array;
    let n = 0;
    each(px, pz, R, (c) => {
      for (const m of c.list) {
        if (n >= CAPM) return;
        const dx = m.x - px, dz = m.z - pz, d2 = dx * dx + dz * dz;
        if (d2 > R2 || d2 < Rn2) continue;
        const o = n * 4;
        P[o] = m.x; P[o + 1] = m.y - 0.06; P[o + 2] = m.z; P[o + 3] = m.s;
        Cc[o] = m.c[0]; Cc[o + 1] = m.c[1]; Cc[o + 2] = m.c[2]; Cc[o + 3] = m.k;
        n++;
      }
    });
    for (const a of [mid.iPos, mid.iCol]) { if (a.updateRange) { a.updateRange.offset = 0; a.updateRange.count = n * 4; } a.needsUpdate = true; }
    mid.geo.instanceCount = n; mid.n = n;
    stats.mid = n;
  }
  const stats = { near: 0, mid: 0, chunks: 0, ms: 0 };
  let sunL = null, hemiL = null;
  function syncLight() {
    if (!midMat) return;
    if (!sunL || !hemiL) scene.traverse((o) => { if (o.isDirectionalLight && !sunL) sunL = o; if (o.isHemisphereLight && !hemiL) hemiL = o; });
    // (la luz de algo que mira hacia arriba: el cielo entero y el sol según su altura; como el suelo y las matas)
    const L = midMat.uniforms.uLight.value;
    L.setRGB(0, 0, 0);
    if (hemiL) L.copy(hemiL.color).multiplyScalar(hemiL.intensity);
    if (sunL) {
      const d = new THREE.Vector3().copy(sunL.position);
      if (sunL.target) d.sub(sunL.target.position);
      const k = Math.max(0, d.normalize().y) * (sunL.visible === false ? 0 : sunL.intensity);
      L.r += sunL.color.r * k; L.g += sunL.color.g * k; L.b += sunL.color.b * k;
    }
  }

  const Pasto = {
    get ready() { return ready; },
    get stats() { return stats; },
    init(sc, renderer) {
      if (ready) Pasto.dispose();
      scene = sc; chunks = new Map(); last = { x: NaN, z: NaN }; lastM = { x: NaN, z: NaN }; sunL = hemiL = null;
      if (failed || !renderer || !T() || !T().ready) return false;
      const t0 = performance.now();
      try {
        const cvs = [bladeCanvas(false), bladeCanvas(true)];
        nearTex = cvs.map((cv) => { const t = new THREE.CanvasTexture(cv); t.encoding = THREE.sRGBEncoding; t.anisotropy = 2; return t; });
        // (el tinte: la brizna gris media → el color pedido)
        TK = cvs.map((cv) => {
          const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data, s = [0, 0, 0];
          let n = 0;
          for (let i = 0; i < d.length; i += 16) if (d[i + 3] > 128) { s[0] += lin(d[i] / 255); s[1] += lin(d[i + 1] / 255); s[2] += lin(d[i + 2] / 255); n++; }
          return s.map((v) => (n ? 1 / Math.max(0.01, v / n) : 1) * 0.72);
        });
        const geos = KIND.map(tuftGeo);
        const B = bake(renderer, geos);
        tex = B.t;
        nearM = geos.map((g, k) => {
          const m = new THREE.InstancedMesh(g, nearMat(nearTex[k]), CAPN);
          m.count = 0; m.frustumCulled = false; m.castShadow = false; m.receiveShadow = false;
          m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
          m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(CAPN * 3).fill(1), 3);
          m.name = 'pasto_' + KIND[k].id;
          scene.add(m);
          return m;
        });
        mid = makeMid(B);
        scene.add(mid.mesh);
        ready = true;
        stats.ms = Math.round(performance.now() - t0);
        return true;
      } catch (e) {
        console.error('pasto', e);
        failed = true;
        return false;
      }
    },
    // cada fotograma: los trozos que faltan (los de cerca primero) y, al moverse, qué mata va con qué detalle
    update(dt, cam) {
      if (!ready || !cam) return;
      uTime.value += dt;
      const p = cam.position, t0 = performance.now();
      const R = R_MID + FADE_FAR + 8;
      let made = 0;
      if (Pasto._pending || Math.hypot(p.x - lastM.x, p.z - lastM.z) > 6 || !(lastM.x === lastM.x)) {
        const want = [];
        const c0 = Math.floor((p.x - R) / CH), c1 = Math.floor((p.x + R) / CH), r0 = Math.floor((p.z - R) / CH), r1 = Math.floor((p.z + R) / CH);
        for (let cz = r0; cz <= r1; cz++) for (let cx = c0; cx <= c1; cx++) {
          if (chunks.has(cx * 4096 + cz)) continue;
          const dx = Math.max(cx * CH - p.x, 0, p.x - (cx + 1) * CH), dz = Math.max(cz * CH - p.z, 0, p.z - (cz + 1) * CH);
          if (dx * dx + dz * dz < R * R) want.push([dx * dx + dz * dz, cx, cz]);
        }
        want.sort((a, b) => a[0] - b[0]);
        for (const w of want) { if (made && performance.now() - t0 > BUDGET) break; genChunk(w[1], w[2]); made++; }
        Pasto._pending = made < want.length;
        // (los trozos lejanos se olvidan)
        if (chunks.size > 140) for (const [k, c] of chunks) { const dx = (c.cx + 0.5) * CH - p.x, dz = (c.cz + 0.5) * CH - p.z; if (dx * dx + dz * dz > (R + 120) ** 2) chunks.delete(k); }
        stats.chunks = chunks.size;
      }
      if (made || Math.hypot(p.x - lastM.x, p.z - lastM.z) > 6 || !(lastM.x === lastM.x)) { fillMid(p.x, p.z); lastM = { x: p.x, z: p.z }; }
      if (made || Math.hypot(p.x - last.x, p.z - last.z) > 2.5 || !(last.x === last.x)) { fillNear(p.x, p.z); last = { x: p.x, z: p.z }; }
      syncLight();
    },
    // ¿hay pasto alto aquí? (el sigilo: agachada en él, te ven peor)
    tallAt(x, z) {
      if (!ready) return false;
      const seen = [];
      for (const [ox, oz] of [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]]) {
        const key = Math.floor((x + ox) / CH) * 4096 + Math.floor((z + oz) / CH);
        if (seen.includes(key)) continue;
        seen.push(key);
        const c = chunks.get(key);
        if (!c) continue;
        for (const m of c.list) if (m.k === 1 && Math.abs(m.x - x) < 0.6 * m.s + 0.25 && Math.abs(m.z - z) < 0.6 * m.s + 0.25) return true;
      }
      return false;
    },
    dispose() {
      if (!ready) return;
      for (const m of nearM) { scene.remove(m); m.geometry.dispose(); m.material.dispose(); }
      if (mid) { scene.remove(mid.mesh); mid.geo.dispose(); midMat.dispose(); }
      if (tex) tex.dispose();
      if (nearTex) nearTex.forEach((t) => t.dispose());
      ready = false; nearM = null; mid = null; midMat = null; tex = null; nearTex = null; chunks = new Map();
    }
  };
  G.Pasto = Pasto;
})();
