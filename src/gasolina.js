// La gasolina de la moto (2026-11). La moto gasta según cómo la lleves (al ralentí casi nada, a fondo mucho) y con
// el tanque vacío no anda. La gasolina se encuentra en bidones (en los rincones: autos abandonados, el puesto
// militar, los surtidores de la estación de servicio...) y se lleva encima (G.Gasolina.stock, hasta 15 L).
// Cargarla es un minijuego: junto a la moto, «Cargar gasolina»: se inclina el bidón (mantener) y el chorro tiene que
// caer en la boca del tanque, que tiembla con el pulso; si se sale, se derrama (y huele: los infectados de cerca lo
// notan); si se pasa del borde, rebalsa. Soltar a tiempo en la franja verde da un pequeño extra (no se pierde nada).
// Con teclado: espacio (verter) y A/D o las flechas (apuntar); con mando: R2 / A y el stick izquierdo.
(function () {
  'use strict';
  const G = window.Game = window.Game || {};
  const KEY = 'ceniza.gasolina';
  const TANK = 9, CARRY = 15;
  // consumo (litros por segundo): al ralentí, y lo que suma ir rápido y acelerar
  // (a fondo, unos 7 minutos con el tanque lleno: cruzar el mapa entero gasta un tercio)
  const IDLE = 0.002, PER_V = 0.00045, PER_TH = 0.007;
  let S = null, ui = null, game = null, host = null;
  const load = () => { try { const d = JSON.parse(localStorage.getItem(KEY) || 'null'); if (d && typeof d.fuel === 'number') return d; } catch (e) { /* nada */ } return { fuel: 6.5, stock: 0 }; };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* nada */ } };
  let saveT = 0;

  // ---------------- el minijuego ----------------
  function build() {
    if (ui) return;
    ui = document.createElement('div');
    ui.id = 'gas-ui'; ui.className = 'hidden';
    ui.innerHTML = '<div class="gs-box">' +
      '<div class="gs-t">Cargar gasolina</div>' +
      '<div class="gs-scene"><div class="gs-can"><i></i></div><div class="gs-stream"></div><div class="gs-tank"><div class="gs-mouth"></div><div class="gs-lvl"><b></b><s></s></div></div><div class="gs-spill"></div></div>' +
      '<div class="gs-info"><span class="gs-l"></span><span class="gs-s"></span></div>' +
      '<div class="gs-help">Mantén <b>Verter</b> · mueve el dedo (o A/D) para que el chorro caiga en la boca · suelta en la franja verde</div>' +
      '<div class="gs-btns"><button type="button" class="gs-pour">Verter</button><button type="button" class="gs-x">Listo</button></div></div>';
    document.body.appendChild(ui);
    const pour = ui.querySelector('.gs-pour'), scene = ui.querySelector('.gs-scene');
    const on = (e) => { e.preventDefault(); if (game) game.hold = true; };
    const off = (e) => { if (e) e.preventDefault(); if (game) game.hold = false; };
    pour.addEventListener('pointerdown', on); pour.addEventListener('pointerup', off); pour.addEventListener('pointercancel', off); pour.addEventListener('pointerleave', off);
    // (apuntar: arrastrar en cualquier parte de la escena)
    scene.addEventListener('pointerdown', (e) => { e.preventDefault(); if (game) { game.aimX0 = e.clientX; game.aim0 = game.aim; game.hold = true; } });
    scene.addEventListener('pointermove', (e) => { if (game && game.aimX0 != null) game.aim = Math.max(-1, Math.min(1, game.aim0 + (e.clientX - game.aimX0) / (scene.clientWidth * 0.45))); });
    const sUp = () => { if (game) { game.aimX0 = null; game.hold = false; } };
    scene.addEventListener('pointerup', sUp); scene.addEventListener('pointercancel', sUp);
    ui.querySelector('.gs-x').addEventListener('click', () => finish());
    ui.addEventListener('pointerdown', (e) => e.stopPropagation());
    window.addEventListener('keydown', (e) => {
      if (!game) return;
      if (e.code === 'Space') { game.hold = true; e.preventDefault(); }
      if (e.code === 'KeyA' || e.code === 'ArrowLeft') game.kl = true;
      if (e.code === 'KeyD' || e.code === 'ArrowRight') game.kr = true;
      if (e.code === 'Escape' || e.code === 'KeyE') finish();
    });
    window.addEventListener('keyup', (e) => {
      if (!game) return;
      if (e.code === 'Space') game.hold = false;
      if (e.code === 'KeyA' || e.code === 'ArrowLeft') game.kl = false;
      if (e.code === 'KeyD' || e.code === 'ArrowRight') game.kr = false;
    });
  }
  function start(p) {
    build();
    const room = TANK - S.fuel;
    if (S.stock <= 0.05) { say('No llevas gasolina: busca bidones'); return false; }
    if (room < 0.2) { say('El tanque está lleno'); return false; }
    game = { p, hold: false, aim: 0, aimX0: null, mouth: 0, mv: 0, t: 0, poured: 0, spilled: 0, flow: 0, over: false, kl: false, kr: false, padPrev: false };
    ui.classList.remove('hidden');
    if (G.Audio) G.Audio.play('ui');
    draw();
    return true;
  }
  function finish() {
    if (!game) return;
    // (soltar en la franja verde: un chorrito de propina, sin pérdidas)
    const lvl = S.fuel / TANK;
    let msg = '+' + game.poured.toFixed(1) + ' L';
    if (lvl > 0.9 && lvl < 0.985 && game.spilled < 0.3) { const b = Math.min(0.3, S.stock, TANK - S.fuel); S.fuel += b; S.stock -= b; msg += ' · justo al borde'; }
    if (game.spilled > 0.05) {
      msg += ' · derramaste ' + game.spilled.toFixed(1) + ' L';
      // (el olor: los infectados de cerca lo notan)
      if (G.World && G.World.emit && game.p) G.World.emit(game.p.pos.x, game.p.pos.z, 10 + game.spilled * 8, game.p.lv || 0);
    }
    game = null;
    ui.classList.add('hidden');
    save();
    say(msg);
  }
  function say(t, k) { if (host && host.toast) host.toast(t, k || ''); else if (G.debug && G.debug.toast) G.debug.toast(t, k || ''); }
  function tick(dt) {
    const g = game;
    if (!g) return;
    g.t += dt;
    // el mando: R2 o A vierte, el stick apunta
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const pad = pads && Array.from(pads).find((q) => q && q.connected);
    if (pad) {
      const pr = (pad.buttons[7] && pad.buttons[7].value > 0.3) || (pad.buttons[0] && pad.buttons[0].pressed);
      if (pr !== g.padPrev) { g.hold = pr; g.padPrev = pr; }
      const ax = pad.axes[0] || 0;
      if (Math.abs(ax) > 0.15) g.aim = Math.max(-1, Math.min(1, g.aim + ax * dt * 1.6));
      if (pad.buttons[1] && pad.buttons[1].pressed) { finish(); return; }
    }
    if (g.kl) g.aim = Math.max(-1, g.aim - dt * 1.5);
    if (g.kr) g.aim = Math.min(1, g.aim + dt * 1.5);
    // la boca del tanque «se mueve» (el pulso, el bidón pesado): deriva suave con tirones
    g.mv += (Math.sin(g.t * 1.3) * 0.5 + Math.sin(g.t * 3.1 + 1.7) * 0.35 + (Math.random() - 0.5) * 0.8) * dt * 2.2;
    g.mv *= Math.pow(0.4, dt);
    g.mouth = Math.max(-0.85, Math.min(0.85, g.mouth + g.mv * dt * 1.4));
    // el chorro: tarda en arrancar y en cortarse (el bidón se inclina)
    const target = g.hold && S.stock > 0 ? 1 : 0;
    g.flow += (target - g.flow) * Math.min(1, dt * (target ? 3.2 : 6));
    const lps = 1.15 * g.flow;
    if (lps > 0.01) {
      const amt = Math.min(S.stock, lps * dt);
      S.stock -= amt;
      const hit = Math.abs(g.aim - g.mouth) < 0.16;
      if (hit) {
        const room = TANK - S.fuel;
        if (amt <= room) { S.fuel += amt; g.poured += amt; } else { S.fuel = TANK; g.poured += room; g.spilled += amt - room; g.over = true; }
      } else g.spilled += amt;
      g.miss = !hit;
    } else g.miss = false;
    if (S.stock <= 0.001 && g.flow < 0.05) { S.stock = 0; finish(); return; }
    draw();
  }
  function draw() {
    const g = game;
    if (!g || !ui) return;
    const W = ui.querySelector('.gs-scene').clientWidth || 300;
    const can = ui.querySelector('.gs-can'), st = ui.querySelector('.gs-stream'), mo = ui.querySelector('.gs-mouth'), lvl = ui.querySelector('.gs-lvl b');
    const ax = W / 2 + g.aim * W * 0.38, mx = W / 2 + g.mouth * W * 0.38;
    can.style.transform = 'translateX(' + (ax - 48).toFixed(1) + 'px) rotate(' + (12 + g.flow * 50).toFixed(1) + 'deg)';
    st.style.transform = 'translateX(' + (ax - 3).toFixed(1) + 'px) scaleY(' + g.flow.toFixed(2) + ')';
    st.style.opacity = g.flow > 0.05 ? 1 : 0;
    mo.style.transform = 'translateX(' + (mx - 18).toFixed(1) + 'px)';
    mo.classList.toggle('hit', g.flow > 0.1 && !g.miss);
    lvl.style.height = (S.fuel / TANK * 100).toFixed(1) + '%';
    ui.querySelector('.gs-spill').style.opacity = Math.min(0.85, g.spilled * 0.5).toFixed(2);
    ui.querySelector('.gs-spill').style.left = (ax - 30).toFixed(0) + 'px';
    ui.querySelector('.gs-l').textContent = 'Tanque ' + S.fuel.toFixed(1) + ' / ' + TANK + ' L';
    ui.querySelector('.gs-s').textContent = 'Te quedan ' + S.stock.toFixed(1) + ' L' + (g.spilled > 0.05 ? ' · derramado ' + g.spilled.toFixed(1) + ' L' : '');
  }

  const Gasolina = {
    TANK, CARRY,
    get fuel() { return S ? S.fuel : TANK; },
    get stock() { return S ? S.stock : 0; },
    get busy() { return !!game; },
    get empty() { return !!S && S.fuel <= 0.001; },
    init(h) { host = h || host; S = load(); build(); },
    // encontrar gasolina (un bidón: 5 L; un surtidor: lo que quede); devuelve cuánto entró
    gain(l) {
      if (!S) S = load();
      const room = CARRY - S.stock, k = Math.max(0, Math.min(room, l));
      S.stock += k; save();
      return k;
    },
    room() { return S ? CARRY - S.stock : CARRY; },
    // lo que gasta la moto en marcha (v: m/s, th: 0..1 acelerador); devuelve false si se quedó seca
    burn(dt, v, th) {
      if (!S) S = load();
      if (S.fuel <= 0) return false;
      S.fuel = Math.max(0, S.fuel - (IDLE + Math.abs(v) * PER_V + Math.max(0, th) * PER_TH) * dt);
      saveT -= dt; if (saveT <= 0) { saveT = 5; save(); }
      return S.fuel > 0;
    },
    refuel(p) { return start(p); },
    cancel() { if (game) finish(); },
    update(dt) { if (game) tick(Math.min(dt, 0.05)); },
    // (al morir no se pierde: el tanque y lo que llevas quedan; morir ya es bastante castigo)
    say, save, reset() { S = { fuel: 6.5, stock: 0 }; save(); }
  };
  G.Gasolina = Gasolina;
})();
