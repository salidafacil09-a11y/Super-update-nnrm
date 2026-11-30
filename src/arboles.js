// Los árboles del mundo abierto (2026-11): los del parque (vegetation.js: tronco y ramas en 3D y la copa de racimos
// de hojas) en todo el mapa. Cerca (20, 30 o 45 m: Opciones > Gráficos > Árboles de cerca) son de verdad; más allá,
// cada árbol es una lámina «octaédrica»: al cargar se fotografía cada árbol desde 100 direcciones (una rejilla de
// 10 x 10 sobre media esfera) y se guardan en una sola textura; la lámina mira a la cámara y mezcla las 3 fotos más
// cercanas al ángulo desde el que lo miras (así al rodearlo cambia de verdad y no se ve que es plano).
//   Las fotos guardan el color (sin luz), la normal de cada píxel y qué es hoja y qué es tronco: la luz (el sol de
//   las 13:30 y el cielo) se hace al dibujar, así cada árbol puede estar girado y teñido a su manera (dorados,
//   verdes, de otoño, quemados, con nieve) y casa con el de verdad. El paso de uno a otro es un fundido de puntos
//   (ni salto ni transparencia).
//   Cuatro árboles: dos de copa ancha (arce grande y otro), el abeto y el seco (las mismas ramas, sin hojas).
//   TerraTrees decide dónde va cada uno (y choca con sus troncos); aquí solo se dibujan: 8 mallas instanciadas de
//   cerca y una de láminas para todo lo demás.
(function () {
  'use strict';
  const G = window.Game = window.Game || {};
  const NF = 10, FS = 102, BLK = 1024, AT = 2048;        // (fotos por lado, píxeles de cada foto, bloque y atlas)
  const NAT = AT / 2;                                    // (las normales, a la mitad)
  const FADE = 4;                                        // (el fundido, en metros)
  const CAPN = 700, CAPI = 14000;
  // los cuatro árboles: de qué especie del parque, con qué hojas, y su alto (a escala 1)
  const TYPES = [
    { id: 'anchoA', sp: 'big', v: 0, leaf: 'neutral', fit: 8.4 },
    { id: 'anchoB', sp: 'big', v: 1, leaf: 'neutral', fit: 7.6 },
    { id: 'abeto', sp: 'fir', v: 0, leaf: 'needle', fit: 10.5 },
    { id: 'seco', sp: 'mid', v: 0, leaf: 'twig', fit: 7.0 }
  ];
  // el color medio de las hojas de cada clase de TerraTrees (sRGB): oro, verde, pino y muerto (las ramitas)
  const LEAF_SRGB = [[0.86, 0.70, 0.32], [0.52, 0.60, 0.31], [0.36, 0.45, 0.30], [0.47, 0.42, 0.36]];
  let ready = false, failed = false, scene = null, models = null, near = null, imp = null, impMat = null, BASE = null;
  const uTime = { value: 0 }, uFadeW = { value: FADE }, uNear = { value: 30 };
  const _c = new THREE.Color(), _v = new THREE.Vector3();
  const sRGBtoLin = (v) => Math.pow(v, 2.2);

  // ---------------- los modelos (del parque, a su tamaño) ----------------
  function makeModels() {
    const V = G.Vegetation;
    if (!V) throw new Error('sin vegetación');
    let R = V._R();
    if (!R) { V.init(); R = V._R(); }
    // la hoja «neutra» (gris verdoso, de oscura a clara): el color lo pone cada árbol (dorado, verde, otoño...)
    const neutral = V._leaf({ seed: 1, hue: 70, hueVar: 12, hueLit: 0, sat: 9, light: [30, 86], n: 420, leaf: 15, twigs: 8, inner: 6, spread: 0.14, twig: '#4a3d2e' });
    const texOf = (cv) => { const t = new THREE.CanvasTexture(cv); t.encoding = THREE.sRGBEncoding; t.anisotropy = 2; return t; };
    const leafCv = { neutral, needle: R.canv.needle, twig: R.twig };
    const leafTex = { neutral: texOf(neutral), needle: texOf(R.canv.needle), twig: texOf(R.twig) };
    // (el color medio de cada textura de hojas: el tinte lo lleva al color pedido)
    const aN = avgLin(neutral), aP = avgLin(R.canv.needle), aT = avgLin(R.twig);
    BASE = [aN, aN, aP, aT].map((a, k) => LEAF_SRGB[k].map((v, ch) => sRGBtoLin(v) / Math.max(0.004, a[ch])));
    return TYPES.map((t, i) => {
      const src = R.trees[t.sp][t.v] || R.trees[t.sp][0];
      const trunk = src.trunk.clone(), crown = src.crown.clone();
      trunk.computeBoundingBox(); crown.computeBoundingBox();
      const top = Math.max(trunk.boundingBox.max.y, crown.boundingBox.max.y), k = t.fit / top;
      trunk.scale(k, k, k); crown.scale(k, k, k);
      // (la esfera que lo envuelve: el centro de su caja y lo más lejos que llega)
      const bb = new THREE.Box3();
      trunk.computeBoundingBox(); crown.computeBoundingBox();
      bb.copy(trunk.boundingBox).union(crown.boundingBox);
      const ctr = bb.getCenter(new THREE.Vector3());
      let r2 = 0;
      for (const g of [trunk, crown]) { const p = g.attributes.position.array; for (let j = 0; j < p.length; j += 3) { const d = (p[j] - ctr.x) ** 2 + (p[j + 1] - ctr.y) ** 2 + (p[j + 2] - ctr.z) ** 2; if (d > r2) r2 = d; } }
      return { i, id: t.id, trunk, crown, leafCv: leafCv[t.leaf], tex: leafTex[t.leaf], neutral: t.leaf === 'neutral', ctr, rad: Math.sqrt(r2) * 1.02, H: t.fit };
    });
  }
  function avgLin(cv) {
    try {
      const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
      const s = [0, 0, 0];
      let n = 0;
      for (let i = 0; i < d.length; i += 16) if (d[i + 3] > 128) { s[0] += sRGBtoLin(d[i] / 255); s[1] += sRGBtoLin(d[i + 1] / 255); s[2] += sRGBtoLin(d[i + 2] / 255); n++; }
      return n ? s.map((v) => v / n) : [0.2, 0.2, 0.2];
    } catch (e) { return [0.2, 0.2, 0.2]; }
  }

  // ---------------- las fotos (al cargar) ----------------
  // tres pasadas por árbol en el lienzo del juego (a 1024 x 1024 un momento): color, normal y cobertura (+ hoja o
  // tronco); se copian a dos lienzos 2D que se juntan en las dos texturas (color + cobertura, normal + hoja)
  const BAKE_V = [
    'varying vec2 vUv; varying vec3 vCol; varying vec3 vN;',
    'void main() { vUv = uv; vN = normal;',
    '#ifdef USE_COLOR', ' vCol = color;', '#else', ' vCol = vec3(1.0);', '#endif',
    ' gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }'].join('\n');
  const BAKE_F = [
    'uniform sampler2D map; uniform float uMap; uniform float uLeaf; uniform float uPass;',
    'varying vec2 vUv; varying vec3 vCol; varying vec3 vN;',
    'void main() {',
    ' vec4 t = uMap > 0.5 ? texture2D(map, vUv) : vec4(1.0);',
    ' if (t.a < 0.5) discard;',
    ' if (uPass < 0.5) { vec3 lin = pow(t.rgb, vec3(2.2)) * vCol; gl_FragColor = vec4(pow(lin, vec3(1.0 / 2.2)), 1.0); }',
    ' else if (uPass < 1.5) { vec3 n = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0); gl_FragColor = vec4(n * 0.5 + 0.5, 1.0); }',
    ' else gl_FragColor = vec4(1.0, uLeaf, 0.0, 1.0);',
    '}'].join('\n');
  // la dirección de la foto (i, j) de la rejilla (media esfera, hacia arriba)
  function octDir(i, j, out) {
    const ex = i / (NF - 1) * 2 - 1, ey = j / (NF - 1) * 2 - 1;
    const tx = (ex + ey) * 0.5, tz = (ex - ey) * 0.5;
    return out.set(tx, Math.max(0, 1 - Math.abs(tx) - Math.abs(tz)), tz).normalize();
  }
  function bake(renderer) {
    const pr0 = renderer.getPixelRatio(), sz0 = renderer.getSize(new THREE.Vector2()), cc0 = renderer.getClearColor(new THREE.Color()).clone();
    const ca0 = renderer.getClearAlpha ? renderer.getClearAlpha() : 1, ac0 = renderer.autoClear, tm0 = renderer.toneMapping;
    const sh0 = renderer.shadowMap ? renderer.shadowMap.enabled : false;
    const gl = renderer.getContext();
    // (las dos texturas, en bruto: filas de abajo arriba, como las lee la placa; sin lienzos 2D, que estropean el
    // color de lo transparente)
    const DA = new Uint8Array(AT * AT * 4), DN = new Uint8Array(NAT * NAT * 4);
    const rd = () => { const b = new Uint8Array(BLK * BLK * 4); gl.readPixels(0, 0, BLK, BLK, gl.RGBA, gl.UNSIGNED_BYTE, b); return b; };
    const mk = (m, leaf, side) => new THREE.ShaderMaterial({
      uniforms: { map: { value: m }, uMap: { value: m ? 1 : 0 }, uLeaf: { value: leaf }, uPass: { value: 0 } },
      vertexShader: BAKE_V, fragmentShader: BAKE_F, vertexColors: true, side, toneMapped: false, fog: false, lights: false
    });
    const out = [];
    try {
      renderer.setPixelRatio(1);
      renderer.setSize(BLK, BLK, false);
      renderer.autoClear = false;
      if (renderer.shadowMap) renderer.shadowMap.enabled = false;
      renderer.setScissorTest(true);
      const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 100), d = new THREE.Vector3();
      models.forEach((M, ti) => {
        const sc = new THREE.Scene();
        const mt = mk(null, 0, THREE.FrontSide), mc = mk(M.tex, 1, THREE.DoubleSide);
        sc.add(new THREE.Mesh(M.trunk, mt)); sc.add(new THREE.Mesh(M.crown, mc));
        cam.left = -M.rad; cam.right = M.rad; cam.top = M.rad; cam.bottom = -M.rad; cam.near = 0.01; cam.far = M.rad * 4; cam.updateProjectionMatrix();
        const imgs = [];
        for (let pass = 0; pass < 3; pass++) {
          mt.uniforms.uPass.value = mc.uniforms.uPass.value = pass;
          renderer.setScissor(0, 0, BLK, BLK); renderer.setViewport(0, 0, BLK, BLK);
          renderer.setClearColor(0x000000, 1); renderer.clear();
          for (let j = 0; j < NF; j++) for (let i = 0; i < NF; i++) {
            octDir(i, j, d);
            cam.up.set(0, 1, 0);
            if (d.y > 0.98) cam.up.set(0, 0, -1);
            cam.position.copy(M.ctr).addScaledVector(d, M.rad * 2);
            cam.lookAt(M.ctr); cam.updateMatrixWorld();
            renderer.setViewport(i * FS, j * FS, FS, FS); renderer.setScissor(i * FS, j * FS, FS, FS);
            renderer.render(sc, cam);
          }
          imgs.push(rd());
        }
        mt.dispose(); mc.dispose();
        // juntar: color + cobertura; normal + hoja (a la mitad)
        const bx = (ti % 2) * BLK, by = Math.floor(ti / 2) * BLK;            // (el bloque: abajo a la izquierda)
        const A = imgs[0], Nn = imgs[1], C = imgs[2];
        let sr = 0, sgc = 0, sb = 0, sn = 0;
        for (let p = 0; p < A.length; p += 4) if (C[p] > 127) { sr += A[p]; sgc += A[p + 1]; sb += A[p + 2]; sn++; }
        const ar = sn ? sr / sn : 90, ag = sn ? sgc / sn : 90, ab = sn ? sb / sn : 80;
        for (let y = 0; y < BLK; y++) for (let x = 0; x < BLK; x++) {
          const p = (y * BLK + x) * 4, cov = C[p], o = ((by + y) * AT + bx + x) * 4;
          // (lo transparente, con el color medio del árbol: que al alejarse no se oscurezca el borde)
          if (cov < 8) { DA[o] = ar; DA[o + 1] = ag; DA[o + 2] = ab; DA[o + 3] = 0; continue; }
          const k = 255 / cov;
          DA[o] = Math.min(255, A[p] * k); DA[o + 1] = Math.min(255, A[p + 1] * k); DA[o + 2] = Math.min(255, A[p + 2] * k); DA[o + 3] = cov;
        }
        const H = BLK / 2;
        for (let y = 0; y < H; y++) for (let x = 0; x < H; x++) {
          let r = 0, g = 0, b = 0, m = 0, w = 0;
          for (let q = 0; q < 4; q++) {
            const p = ((y * 2 + (q >> 1)) * BLK + x * 2 + (q & 1)) * 4;
            if (C[p] < 8) continue;
            r += Nn[p]; g += Nn[p + 1]; b += Nn[p + 2]; m += C[p + 1]; w++;
          }
          const o = ((by / 2 + y) * NAT + bx / 2 + x) * 4;
          if (w) { DN[o] = r / w; DN[o + 1] = g / w; DN[o + 2] = b / w; DN[o + 3] = m / w; } else { DN[o] = 128; DN[o + 1] = 200; DN[o + 2] = 128; DN[o + 3] = 255; }
        }
        // (dónde está su bloque en las coordenadas de la textura)
        out.push({ u: bx / AT, v: by / AT });
      });
    } finally {
      renderer.setScissorTest(false);
      renderer.autoClear = ac0;
      if (renderer.shadowMap) renderer.shadowMap.enabled = sh0;
      renderer.toneMapping = tm0;
      renderer.setClearColor(cc0, ca0);
      renderer.setPixelRatio(pr0);
      renderer.setSize(sz0.x, sz0.y, false);
    }
    const tA = new THREE.DataTexture(DA, AT, AT, THREE.RGBAFormat), tN = new THREE.DataTexture(DN, NAT, NAT, THREE.RGBAFormat);
    for (const t of [tA, tN]) { t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.flipY = false; t.anisotropy = 1; t.needsUpdate = true; }
    // (subidas a la placa de video, los datos ya no hacen falta aquí: 20 MB menos)
    if (!Arboles.keep) for (const t of [tA, tN]) t.onUpdate = () => { const w = t.image.width, h = t.image.height; t.image = { data: null, width: w, height: h }; t.onUpdate = null; };
    return { tA, tN, blocks: out };
  }

  // ---------------- las láminas ----------------
  const IMP_V = [
    'attribute vec4 iPos; attribute vec4 iRot; attribute vec4 iTint;',
    'uniform vec4 uTA[4]; uniform vec4 uTB[4]; uniform float uFadeW; uniform float uPxK;',
    'varying vec2 vU0; varying vec2 vU1; varying vec2 vU2; varying vec3 vWgt; varying vec4 vTint; varying float vFade; varying vec2 vRot; varying float vThr;',
    '#include <common>',
    '#include <fog_pars_vertex>',
    'vec2 octEnc(vec3 d) { d /= (abs(d.x) + abs(d.y) + abs(d.z)); return vec2(d.x + d.z, d.x - d.z); }',
    'void main() {',
    ' int ty = int(iRot.y + 0.5);',
    ' vec4 A = uTA[0]; vec4 B = uTB[0];',
    ' if (ty == 1) { A = uTA[1]; B = uTB[1]; } else if (ty == 2) { A = uTA[2]; B = uTB[2]; } else if (ty == 3) { A = uTA[3]; B = uTB[3]; }',
    ' float s = iPos.w, tall = iRot.w, cy = cos(iRot.x), sy = sin(iRot.x);',
    ' vec3 lc = vec3(A.x * s, A.y * s * tall, A.z * s);',
    ' vec3 C = iPos.xyz + vec3(cy * lc.x + sy * lc.z, lc.y, -sy * lc.x + cy * lc.z);',
    ' vec3 toC = cameraPosition - C;',
    ' vec2 hb = cameraPosition.xz - iPos.xz;',
    ' vFade = clamp((length(hb) - iRot.z) / uFadeW + 0.5, 0.0, 1.0);',
    // (desde dónde lo miras, en el árbol sin girar; por debajo de su centro, como desde el horizonte)
    ' vec3 dl = vec3(cy * toC.x - sy * toC.z, toC.y / tall, sy * toC.x + cy * toC.z);',
    ' dl.y = max(dl.y, 0.0); dl = normalize(dl + vec3(0.0, 1e-4, 0.0));',
    ' vec2 g = (octEnc(dl) * 0.5 + 0.5) * ' + (NF - 1).toFixed(1) + ';',
    ' vec2 cell = min(floor(g), vec2(' + (NF - 2).toFixed(1) + ')); vec2 f = g - cell;',
    ' vec2 c0; vec2 c1; vec2 c2;',
    ' if (f.x + f.y < 1.0) { c0 = cell; c1 = cell + vec2(1.0, 0.0); c2 = cell + vec2(0.0, 1.0); vWgt = vec3(1.0 - f.x - f.y, f.x, f.y); }',
    ' else { c0 = cell + vec2(1.0); c1 = cell + vec2(1.0, 0.0); c2 = cell + vec2(0.0, 1.0); vWgt = vec3(f.x + f.y - 1.0, 1.0 - f.y, 1.0 - f.x); }',
    // (la lámina: de cara a la cámara, del tamaño de la esfera)
    ' vec3 V = normalize(toC);',
    ' vec3 up0 = abs(V.y) > 0.98 ? vec3(0.0, 0.0, -1.0) : vec3(0.0, 1.0, 0.0);',
    ' vec3 Rt = normalize(cross(up0, V)); vec3 Up = cross(V, Rt);',
    ' float r = A.w * s;',
    ' vec3 pos = C + Rt * position.x * r + Up * position.y * r * tall;',
    ' vec2 fuv = (position.xy * 0.5 + 0.5) * ' + ((FS - 1) / FS).toFixed(5) + ' + ' + (0.5 / FS).toFixed(5) + ';',
    ' float fs = ' + (FS / AT).toFixed(6) + ';',
    ' vU0 = B.xy + (c0 + fuv) * fs; vU1 = B.xy + (c1 + fuv) * fs; vU2 = B.xy + (c2 + fuv) * fs;',
    ' vTint = iTint; vRot = vec2(cy, sy);',
    // (de lejos, la foto se ve con menos píxeles: se recorta menos, que no se adelgace)
    ' float px = 2.0 * r * uPxK / max(length(toC), 1.0);',
    ' vThr = clamp(0.5 - 0.09 * log2(max(' + FS.toFixed(1) + ' / max(px, 1.0), 1.0)), 0.24, 0.5);',
    ' vec4 mvPosition = viewMatrix * vec4(pos, 1.0);',
    ' gl_Position = projectionMatrix * mvPosition;',
    ' if (vFade <= 0.0) gl_Position = vec4(0.0, 0.0, -2.0, 1.0);',
    ' #include <fog_vertex>',
    '}'].join('\n');
  const IMP_F = [
    'uniform sampler2D uAlb; uniform sampler2D uNor;',
    'uniform vec3 uSunDir; uniform vec3 uSunCol; uniform vec3 uSky; uniform vec3 uGround; uniform vec3 uHemiDir;',
    'varying vec2 vU0; varying vec2 vU1; varying vec2 vU2; varying vec3 vWgt; varying vec4 vTint; varying float vFade; varying vec2 vRot; varying float vThr;',
    '#include <common>',
    '#include <fog_pars_fragment>',
    'float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }',
    'void main() {',
    ' if (vFade <= ign(gl_FragCoord.xy)) discard;',
    ' vec4 a0 = texture2D(uAlb, vU0); vec4 a1 = texture2D(uAlb, vU1); vec4 a2 = texture2D(uAlb, vU2);',
    ' vec3 w = vWgt * vec3(a0.a, a1.a, a2.a);',
    ' float al = w.x + w.y + w.z;',
    ' if (al < vThr) discard;',
    ' vec3 alb = (a0.rgb * w.x + a1.rgb * w.y + a2.rgb * w.z) / max(al, 1e-3);',
    ' alb = pow(alb, vec3(2.2));',
    ' vec4 n0 = texture2D(uNor, vU0); vec4 n1 = texture2D(uNor, vU1); vec4 n2 = texture2D(uNor, vU2);',
    ' vec3 nl = (n0.rgb * 2.0 - 1.0) * w.x + (n1.rgb * 2.0 - 1.0) * w.y + (n2.rgb * 2.0 - 1.0) * w.z;',
    ' float mask = (n0.a * w.x + n1.a * w.y + n2.a * w.z) / max(al, 1e-3);',
    ' nl = normalize(nl + vec3(0.0, 1e-3, 0.0));',
    ' vec3 nw = vec3(vRot.x * nl.x + vRot.y * nl.z, nl.y, -vRot.y * nl.x + vRot.x * nl.z);',
    ' float hd = dot(nw, uHemiDir) * 0.5 + 0.5;',
    ' vec3 irr = mix(uGround, uSky, hd) + uSunCol * max(dot(nw, uSunDir), 0.0);',
    ' vec3 col = alb * mix(vec3(vTint.w), vTint.rgb, mask) * irr;',
    ' gl_FragColor = vec4(col, 1.0);',
    ' #include <tonemapping_fragment>',
    ' #include <encodings_fragment>',
    ' #include <fog_fragment>',
    '}'].join('\n');

  function makeImpostors(B) {
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    const iPos = new THREE.InstancedBufferAttribute(new Float32Array(CAPI * 4), 4);
    const iRot = new THREE.InstancedBufferAttribute(new Float32Array(CAPI * 4), 4);
    const iTint = new THREE.InstancedBufferAttribute(new Float32Array(CAPI * 4), 4);
    for (const a of [iPos, iRot, iTint]) if (a.setUsage) a.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('iPos', iPos); geo.setAttribute('iRot', iRot); geo.setAttribute('iTint', iTint);
    geo.instanceCount = 0;
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    // (la niebla: los mismos nombres que la de three, que los rellena él)
    const U = { fogDensity: { value: 0.00025 }, fogNear: { value: 1 }, fogFar: { value: 2000 }, fogColor: { value: new THREE.Color(0xffffff) } };
    U.uAlb = { value: B.tA }; U.uNor = { value: B.tN };
    U.uTA = { value: models.map((M) => new THREE.Vector4(M.ctr.x, M.ctr.y, M.ctr.z, M.rad)) };
    U.uTB = { value: models.map((M, i) => new THREE.Vector4(B.blocks[i].u, B.blocks[i].v, 0, 0)) };
    U.uFadeW = uFadeW; U.uPxK = { value: 600 };
    U.uSunDir = { value: new THREE.Vector3(0.4, 0.8, 0.3).normalize() }; U.uSunCol = { value: new THREE.Color(1.2, 1.15, 1.05) };
    U.uSky = { value: new THREE.Color(0.6, 0.65, 0.7) }; U.uGround = { value: new THREE.Color(0.25, 0.23, 0.19) }; U.uHemiDir = { value: new THREE.Vector3(0, 1, 0) };
    impMat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: IMP_V, fragmentShader: IMP_F, fog: true, lights: false, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(geo, impMat);
    mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = false;
    mesh.name = 'arboles_laminas';
    return { mesh, geo, iPos, iRot, iTint, n: 0 };
  }

  // ---------------- los de cerca ----------------
  function nearMat(M, crown) {
    const m = crown
      ? new THREE.MeshLambertMaterial({ map: M.tex, alphaTest: 0.5, side: THREE.DoubleSide, vertexColors: true })
      : new THREE.MeshLambertMaterial({ vertexColors: true });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = uTime; sh.uniforms.uFadeW = uFadeW; sh.uniforms.uNear = uNear;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uNear;\nuniform float uTime;\nuniform float uFadeW;\nvarying float vFade;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvec3 iC = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;\nfloat iS = length(instanceMatrix[0].xyz);\nfloat aLod = uNear * (iS > 2.5 ? max(1.0, iS * 0.8) : 1.0);\nvFade = clamp((length(cameraPosition.xz - iC.xz) - aLod) / uFadeW + 0.5, 0.0, 1.0);' +
          (crown ? '\nfloat wy = max(0.0, position.y - 1.5);\ntransformed.x += sin(uTime * 1.6 + iC.x * 0.37 + position.y * 0.4) * 0.012 * wy;\ntransformed.z += cos(uTime * 1.3 + iC.z * 0.41 + position.x * 0.3) * 0.01 * wy;' : ''))
        .replace('#include <project_vertex>', '#include <project_vertex>\nif (vFade >= 1.0) gl_Position = vec4(0.0, 0.0, -2.0, 1.0);');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vFade;\nfloat ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }')
        .replace('void main() {', 'void main() {\nif (vFade > ign(gl_FragCoord.xy)) discard;');
    };
    m.customProgramCacheKey = () => 'arboles_' + (crown ? 'copa' : 'tronco');
    return m;
  }
  function makeNear() {
    return models.map((M) => {
      const mk = (geo, crown) => {
        const g = geo.clone();
        const mesh = new THREE.InstancedMesh(g, nearMat(M, crown), CAPN);
        mesh.count = 0; mesh.frustumCulled = false; mesh.castShadow = true; mesh.receiveShadow = !crown;
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(CAPN * 3).fill(1), 3);
        if (crown) mesh.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: M.tex, alphaTest: 0.5 });
        mesh.userData.shStatic = true;
        mesh.name = 'arboles_' + M.id + (crown ? '_copa' : '_tronco');
        return mesh;
      };
      return { trunk: mk(M.trunk, false), crown: mk(M.crown, true), n: 0 };
    });
  }

  // ---------------- la luz (la de la escena, para las láminas) ----------------
  let sunL = null, hemiL = null;
  function syncLights(cam) {
    if (!impMat || !scene) return;
    if (!sunL || !hemiL) scene.traverse((o) => { if (o.isDirectionalLight && !sunL) sunL = o; if (o.isHemisphereLight && !hemiL) hemiL = o; });
    const U = impMat.uniforms;
    if (sunL) {
      _v.copy(sunL.position);
      if (sunL.target) _v.sub(sunL.target.position);
      if (_v.lengthSq() > 1e-6) U.uSunDir.value.copy(_v).normalize();
      U.uSunCol.value.copy(sunL.color).multiplyScalar(sunL.visible === false ? 0 : sunL.intensity);
    }
    if (hemiL) {
      U.uSky.value.copy(hemiL.color).multiplyScalar(hemiL.intensity);
      U.uGround.value.copy(hemiL.groundColor).multiplyScalar(hemiL.intensity);
      U.uHemiDir.value.copy(hemiL.position).normalize();
    }
    // (cuántos píxeles de pantalla mide un metro a un metro de distancia)
    const R = G.debug && G.debug.renderer, h = R ? R.domElement.height : 800;
    if (cam && cam.fov) U.uPxK.value = h / (2 * Math.tan(cam.fov * Math.PI / 360));
  }

  // ---------------- lo que se usa desde TerraTrees ----------------
  const Arboles = {
    get ready() { return ready; },
    get failed() { return failed; },
    TYPES: TYPES.map((t) => t.id),
    // preparar (al empezar la partida, detrás de la pantalla de carga): los modelos, las fotos, las mallas
    init(sc, renderer) {
      if (ready) Arboles.dispose();
      scene = sc;
      if (failed || !renderer) return false;
      const t0 = performance.now();
      try {
        models = makeModels();
        const B = bake(renderer);
        imp = makeImpostors(B);
        near = makeNear();
        scene.add(imp.mesh);
        for (const N of near) { scene.add(N.trunk); scene.add(N.crown); }
        sunL = hemiL = null;
        ready = true;
        Arboles.ms = performance.now() - t0;
        return true;
      } catch (e) {
        console.error('arboles', e);
        failed = true; ready = false;
        return false;
      }
    },
    // hasta dónde son de verdad (con el ajuste de Opciones)
    get nearDist() { return (G.Quality && G.Quality.treeNear) || 30; },
    // el tinte de las hojas (lineal) de un árbol de TerraTrees: clase (0 oro, 1 verde, 2 pino, 3 muerto) y su color
    leafTint(k, c, out) {
      const b = BASE ? BASE[Math.max(0, Math.min(3, k))] : [1, 1, 1];
      out[0] = b[0] * c[0]; out[1] = b[1] * c[1]; out[2] = b[2] * c[2];
      return out;
    },
    // las láminas: todos los árboles que se ven (cada uno: x, y, z, s, ry, tl, ty, lod, tint[3], bark)
    setFar(list, n) {
      if (!ready) return;
      n = Math.min(n, CAPI);
      const P = imp.iPos.array, Rr = imp.iRot.array, Ti = imp.iTint.array;
      for (let i = 0; i < n; i++) {
        const t = list[i], o = i * 4;
        P[o] = t.x; P[o + 1] = t.y; P[o + 2] = t.z; P[o + 3] = t.s;
        Rr[o] = t.ry; Rr[o + 1] = t.ty; Rr[o + 2] = t.lod; Rr[o + 3] = t.tl;
        Ti[o] = t.tint[0]; Ti[o + 1] = t.tint[1]; Ti[o + 2] = t.tint[2]; Ti[o + 3] = t.bark;
      }
      for (const a of [imp.iPos, imp.iRot, imp.iTint]) { if (a.updateRange) { a.updateRange.offset = 0; a.updateRange.count = n * 4; } a.needsUpdate = true; }
      imp.geo.instanceCount = n; imp.n = n;
    },
    // los de cerca: los que están a menos de su distancia (más un margen); m: la matriz (16 números)
    setNear(list, n) {
      if (!ready) return;
      for (const N of near) N.n = 0;
      for (let i = 0; i < n; i++) {
        const t = list[i], N = near[t.ty];
        if (!N || N.n >= CAPN) continue;
        const j = N.n++;
        for (const [mesh, col] of [[N.trunk, null], [N.crown, t.tint]]) {
          mesh.instanceMatrix.array.set(t.m, j * 16);
          const ic = mesh.instanceColor.array;
          if (col) { ic[j * 3] = col[0]; ic[j * 3 + 1] = col[1]; ic[j * 3 + 2] = col[2]; } else { ic[j * 3] = ic[j * 3 + 1] = ic[j * 3 + 2] = t.bark; }
        }
      }
      for (const N of near) for (const mesh of [N.trunk, N.crown]) {
        mesh.count = N.n;
        mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true;
      }
      if (G.ShadowCache && G.ShadowCache.dirty) G.ShadowCache.dirty();
    },
    update(dt, cam) {
      if (!ready) return;
      uTime.value += dt;
      uNear.value = Arboles.nearDist;
      syncLights(cam);
    },
    _tex: () => (impMat ? { a: impMat.uniforms.uAlb.value, n: impMat.uniforms.uNor.value } : null),
    get stats() { return ready ? { near: near.reduce((a, N) => a + N.n, 0), far: imp.n, ms: Math.round(Arboles.ms || 0) } : null; },
    dispose() {
      if (!ready) return;
      if (imp) { scene.remove(imp.mesh); imp.geo.dispose(); impMat.dispose(); impMat.uniforms.uAlb.value.dispose(); impMat.uniforms.uNor.value.dispose(); }
      if (near) for (const N of near) for (const m of [N.trunk, N.crown]) { scene.remove(m); m.geometry.dispose(); m.material.dispose(); if (m.customDepthMaterial) m.customDepthMaterial.dispose(); }
      if (models) for (const M of models) { M.trunk.dispose(); M.crown.dispose(); }
      ready = false; imp = null; near = null; models = null; impMat = null;
    }
  };
  G.Arboles = Arboles;
})();
