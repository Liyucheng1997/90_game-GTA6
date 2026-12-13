// ================= GAME: main loop and glue =================
// Boot sequence with a progress bar, input, chase/orbit/aim cameras with collision and shake,
// on-foot combat, carjacking, crashes, explosions, wasted/busted, saving, quality settings.

const SAVE_KEY = 'neoncoast_save_v2';
const QUALITY = {
  low:    { pr: 0.75, traffic: 12, peds: 14, shadow: true },
  medium: { pr: 1.0,  traffic: 18, peds: 22, shadow: true },
  high:   { pr: 1.25, traffic: 22, peds: 30, shadow: true },
  ultra:  { pr: 2.0,  traffic: 28, peds: 38, shadow: true }
};

const Game = {
  scene: null, camera: null, renderer: null, clock: null,
  player: null, cars: [], peds: [], police: [],
  driving: false, currentCar: null,
  camYaw: 0, camPitch: 0.22, camDist: 5,
  keys: {}, mouse: { left: false, right: false }, locked: false,
  cash: 0, hp: 100,
  running: false, paused: false, elapsed: 0, timeScale: 1,
  quality: 'high',
  get wanted() { return typeof Police !== 'undefined' ? Police.wanted : 0; },
  set wanted(v) { if (typeof Police !== 'undefined') Police.setLevel(v); },

  focusPos() { return this.driving && this.currentCar ? this.currentCar.pos : this.player.pos; },

  // ---------------- boot ----------------
  async init() {
    const saved = this.loadSave();
    this.quality = (saved && saved.quality) || (/Mobi|Android/i.test(navigator.userAgent) ? 'low' : 'high');
    const qsel = U.el('quality'); if (qsel) qsel.value = this.quality;
    const Q = QUALITY[this.quality];
    const step = async (pct, label) => { const b = U.el('loadbar'), l = U.el('loadlabel'); if (b) b.style.width = pct + '%'; if (l) l.textContent = label; await new Promise(r => requestAnimationFrame(() => setTimeout(r, 0))); };

    await step(5, '启动渲染器');
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', stencil: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, Q.pr));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = Q.shadow;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.physicallyCorrectLights = false;
    document.body.insertBefore(this.renderer.domElement, document.getElementById('hud'));
    Tex.maxAniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    PostFX.init(this.renderer, this.quality);

    await this.buildWorld(Q, saved, step);
    await step(95, '预热着色器');
    this.clock = new THREE.Clock();
    this.bindInput();
    this.introT = 0;
    Env.update(0, this.player.pos, true);
    Env.streetProbe(this.heroCar.pos,this.scene,this.cars);
    this.renderer.compile(this.scene, this.camera);
    this.updateIntroCamera(0);
    PostFX.render(this.scene, this.camera, 0);
    await step(100, '准备就绪');
    document.body.classList.add('loaded');
    const cont = U.el('continue'); if (cont && saved && saved.missions) { cont.hidden = false; cont.textContent = `继续 · 已完成 ${saved.missions.completed || 0}/3 · $${(saved.cash || 0).toLocaleString()}`; }
    window.addEventListener('resize', () => this.onResize());
    this.menuLoop();
    const start = () => this.start();
    U.el('play').addEventListener('click', () => { if (saved) { this.resetProgress(); } start(); });
    if (cont) cont.addEventListener('click', start);
    if (qsel) qsel.addEventListener('change', () => { this.quality = qsel.value; this.save(true); location.reload(); });
  },

  // Scene, world and actors. Runs without a renderer or DOM (used by the Node tests too).
  async buildWorld(Q, saved, step = async () => {}) {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.15, 2400);
    await step(15, '天空与光照');
    Env.init(this.scene, this.renderer, this.quality);
    if (saved && saved.hours !== undefined) Env.hours = saved.hours;

    await step(30, '生成海滨城（街区、道路、建筑）');
    World.build(this.scene, this.quality);
    Weather.init(this.scene, this.quality);
    await step(55, '种棕榈树、点亮霓虹');
    Effects.init(this.scene);

    await step(65, '主角与车辆');
    this.player = new Character(this.scene);
    this.spawnPoint = new THREE.Vector3(-World.half - 9.55, 0, -56.75);
    this.player.pos.copy(this.spawnPoint); this.player.pos.y = World.groundAt(this.player.pos.x, this.player.pos.z);
    this.player.yaw = .52;
    this.player.onLand = (v) => { if (v > 20) this.hurt((v - 20) * 4, null); };
    this.heroCar = new Vehicle(this.scene, -World.half - 4.5, -54, 0, 0xdb547c, 'sport');
    this.heroCar.ai = null; this.heroCar.mission = true; this.heroCar.name = 'Stallion';
    Traffic.init(this, Q.traffic);
    Traffic.cars = this.cars = [this.heroCar];
    this.spawnParked();
    await step(78, '交通与行人');
    for (let i = 0; i < Q.traffic; i++) {
      // Populate the actual starting district before the first frame.
      const z = [-185,-133,-101,-41,18,70,114][i];
      const p = z === undefined ? World.randomRoadPoint() :
        { x: -World.half+2.1, z, dir: Math.PI, axis:'z', line:0, sgn:-1, lane:2.1 };
      if (Math.hypot(p.x - this.player.pos.x, p.z - this.player.pos.z) > 25 &&
          this.cars.every(c=>U.dist2(c.pos.x,c.pos.z,p.x,p.z)>64)) this.cars.push(Traffic.spawnAt(p));
    }
    this.peds = [];
    for (let i = 0; i < Q.peds; i++) {
      const ped = new Ped(this.scene, 'civ');
      if (i < 16) {
        const block = World.blocks[2 + i%3];
        ped.place({ block, side:3, x:block.cx-27.8, z:block.cz-24+Math.floor(i/3)*9.4 });
      } else ped.place(World.randomSidewalkPoint(Math.random,this.player.pos));
      this.peds.push(ped);
    }
    Police.init(this);
    this.police = Police.cars;
    await step(88, '任务与界面');
    Missions.init(this);
    HUD.init(this); this.hud = HUD;
    // player headlights (one shadowless spotlight that follows whichever car you drive)
    this.headlight = new THREE.SpotLight(0xfff0d8, 0, 60, 0.5, 0.45, 1.4);
    this.scene.add(this.headlight, this.headlight.target);
    if (saved) this.applySave(saved);
    Lighting.init(this.scene);            // after every material exists: bakes lamp light, hooks shaders
    this.running = false; this.elapsed = 0; this.hp = 100;
  },

  spawnParked() {
    // a handful of parked cars along kerbs (stealing these does not draw attention)
    const rng = U.seeded(7);
    for(const z of [-170,-124,-115,-93,42,110]) {
      const parked = new Vehicle(this.scene, -297.32,z,Math.PI);
      parked.ai = null; parked.parked=true;this.cars.push(parked);
    }
    for (let i = 0; i < 14; i++) {
      const p = World.randomRoadPoint(rng);
      const off = 6.9;
      if (p.axis === 'z') p.x = World.lines[p.line] - p.sgn * off; else p.z = World.lines[p.line] + p.sgn * off;
      const car = new Vehicle(this.scene, p.x, p.z, p.dir);
      car.ai = null; car.parked = true;
      this.cars.push(car);
    }
  },

  start() {
    document.getElementById('start').classList.add('hidden');
    document.body.classList.add('playing');
    Sound.init(); Sound.resume();
    this.renderer.domElement.requestPointerLock?.()?.catch?.(() => {});
    this.running = true; this.menu = false;
    this.camYaw = this.player.yaw; this.camPitch = 0.07;
    this.hud.help('<b>WASD</b> 移动 · <b>F</b> 上车 · 鼠标转视角<br><b>Y</b> 天气 · <b>T</b> 时间 · <b>Esc</b> 全部操作', 7);
    this.hud.zone(World.zoneName(this.player.pos.x, this.player.pos.z));
    this.clock.getDelta();
    this.loop();
  },
  resetProgress() { this.cash = 0; Missions.index = 0; Missions.completed = 0; this.player.owned.smg = false; },

  // Street-level title screen
  menuLoop() {
    if (this.running) return;
    requestAnimationFrame(() => this.menuLoop());
    const dt = Math.min(this.clock.getDelta(), 0.05);
    this.introT += dt;
    Env.update(0, this.player.pos);
    Env.uniforms.time.value += dt;
    Lighting.update();
    World.update(dt, this.introT); Water.update(dt, this.scene);
    Traffic.update(dt, this.aiCtx()); Signals.update(dt);
    for (const p of this.peds) p.update(dt, this.pedCtx());
    Effects.update(dt, this.camera);
    this.updateIntroCamera(dt);
    // title shot: focus on the hero car, let the street fall away softly
    PostFX.params.dof = 1; PostFX.params.dofFocus = this.camera.position.distanceTo(this.heroCar.pos); PostFX.params.dofRange = 55;
    PostFX.render(this.scene, this.camera, this.introT);
  },
  updateIntroCamera() {
    // Curbside dolly shot overlooking the promenade.
    const t = this.introT * 0.09;
    this.camera.position.set(-311.45 + Math.sin(t)*.34, 1.42 + .17*Math.sin(t), -48.55 + Math.sin(t*1.45)*.38);
    this.camera.lookAt(-310.7, 1.79, -55);
  },

  // ---------------- input ----------------
  inputKey(e) {
    // physical codes stay stable under IME composition and keyboard layout changes
    const controls = {
      KeyW: 'w', KeyA: 'a', KeyS: 's', KeyD: 'd', KeyF: 'f', KeyM: 'm', KeyR: 'r', KeyH: 'h', KeyV: 'v', KeyN: 'n', KeyE: 'e', KeyQ: 'q', KeyG: 'g', KeyY: 'y', KeyT: 't',
      ArrowUp: 'w', ArrowLeft: 'a', ArrowDown: 's', ArrowRight: 'd',
      Digit1: '1', Digit2: '2', Digit3: '3',
      Space: ' ', ShiftLeft: 'shift', ShiftRight: 'shift', Escape: 'escape', Tab: 'tab', ControlLeft: 'ctrl'
    };
    return controls[e.code] || (e.key || '').toLowerCase();
  },

  bindInput() {
    window.addEventListener('keydown', (e) => {
      const k = this.inputKey(e);
      if (!this.running) return;
      if ([' ', 'w', 'a', 's', 'd', 'f', 'm', 'escape', 'tab', 'r'].includes(k)) e.preventDefault();
      if (k === 'escape') { if (!e.repeat && !this.locked) this.setPaused(!this.paused); return; }
      if (this.paused) return;
      this.keys[k] = true;
      if (e.repeat) return;
      if (k === 'y') { Weather.change(); this.hud.notify(Weather.names[Weather.mode]); }
      if (k === 't') { Env.hours = (Env.hours + (e.shiftKey ? 23 : 1)) % 24; Env.envTimer = 0; }
      if (k === 'f') this.toggleCar();
      if (k === ' ' && !this.driving) this.player.jump();
      if (k === 'm' || k === 'tab') this.hud.toggleMap(!this.hud.bigOpen);
      if (k === 'n') { Sound.setMuted(!Sound.muted); this.hud.notify(Sound.muted ? '声音关闭' : '声音开启'); }
      if (k === 'r' && this.driving) { const st = Radio.next(1); this.hud.radio(st); }
      if (k === 'h' && this.driving) { Sound.horn(); this.scarePeds(this.currentCar.pos, 14, 4); }
      if (k === 'v') this.camFar = !this.camFar;
      if (k === '1') this.player.selectWeapon('fist');
      if (k === '2') { if (!this.player.selectWeapon('pistol')) this.hud.notify('没有这把武器'); }
      if (k === '3') { if (!this.player.selectWeapon('smg')) this.hud.notify('还没解锁冲锋枪'); }
      if (k === 'q') this.player.cycleWeapon(-1);
      if (k === 'e') this.player.cycleWeapon(1);
    });
    // losing focus always drops held keys; it only pauses when the mouse was captured
    window.addEventListener('blur', () => { this.keys = {}; this.mouse.left = this.mouse.right = false; if (this.running && this.locked) this.setPaused(true); });
    window.addEventListener('keyup', (e) => { this.keys[this.inputKey(e)] = false; });

    const canvas = this.renderer.domElement;
    canvas.addEventListener('click', () => { if (this.running) { this.setPaused(false); canvas.requestPointerLock?.()?.catch?.(() => {}); } });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('mousedown', (e) => { if (e.button === 0) this.mouse.left = true; if (e.button === 2) this.mouse.right = true; if (!this.locked) this.dragLook = true; });
    window.addEventListener('mouseup', (e) => { if (e.button === 0) this.mouse.left = false; if (e.button === 2) this.mouse.right = false; this.dragLook = false; });
    canvas.addEventListener('wheel', (e) => { if (this.running && !this.paused && !this.driving) this.player.cycleWeapon(e.deltaY > 0 ? 1 : -1); }, { passive: true });
    document.addEventListener('pointerlockchange', () => {
      const wasLocked = this.locked;
      this.locked = (document.pointerLockElement === canvas);
      // a lock that bounces straight back off (embedded views) must not trap the player in pause
      if (wasLocked && !this.locked && performance.now() - (this.lockedAt || 0) > 400) this.setPaused(true);
      if (this.locked) { this.lockedAt = performance.now(); this.setPaused(false); }
      if (!this.locked) { this.keys = {}; this.mouse.left = this.mouse.right = false; }
    });
    document.addEventListener('mousemove', (e) => {
      if ((!this.locked && !this.dragLook) || this.paused) return;
      const sens = this.aiming ? 0.0012 : 0.0022;
      this.camYaw -= e.movementX * sens;
      this.camPitch = U.clamp(this.camPitch + e.movementY * sens, -0.55, 1.15);
      this.lastMouse = this.elapsed;
    });
    const resume = U.el('resume'); if (resume) resume.addEventListener('click', () => { this.setPaused(false); canvas.requestPointerLock?.()?.catch?.(() => {}); });
    const vol = U.el('volume'); if (vol) vol.addEventListener('input', () => Sound.setVolume(vol.value / 100));
    const mus = U.el('musicvol'); if (mus) mus.addEventListener('input', () => { Sound.musicVolume = mus.value / 100; });
    const saveBtn = U.el('savebtn'); if (saveBtn) saveBtn.addEventListener('click', () => { this.save(); this.hud.notify('游戏已保存'); });
  },
  setPaused(p) {
    this.paused = p; this.keys = {};
    const el = U.el('pause'); if (el) el.hidden = !p;
    if (p && Sound.ctx) Sound.ctx.suspend(); else Sound.resume();
  },

  // ---------------- vehicles ----------------
  toggleCar() {
    if (!this.running || this.player.dead) return;
    if (this.driving) {
      const car = this.currentCar;
      if (Math.abs(car.speed) > 8) { this.hud.notify('车速太快，先减速'); return; }
      const s = Math.sin(car.yaw), c = Math.cos(car.yaw);
      const side = car.halfW + 0.9;
      const ex = World.collide(car.pos.x + c * side, car.pos.z - s * side, this.player.radius);
      this.player.pos.set(ex.x, World.groundAt(ex.x, ex.z), ex.z);
      this.player.yaw = car.yaw; this.player.vel.set(0, 0, 0);
      this.player.setVisible(true);
      car.occupied = false; car.ai = null;
      this.driving = false; this.currentCar = null;
      this.camYaw = car.yaw;
    } else {
      let best = null, bd = 6 * 6;
      for (const car of [...this.cars, ...Police.cars]) {
        if (car.sunk) continue;
        const d = U.dist2(car.pos.x, car.pos.z, this.player.pos.x, this.player.pos.z);
        if (d < bd) { bd = d; best = car; }
      }
      if (!best) return;
      if (best.destroyed && best.burnt) { this.hud.notify('这辆车已经烧毁了'); return; }
      this.driving = true; this.currentCar = best; best.occupied = true;
      this.player.setVisible(false);
      if (best.ai === 'traffic' || best.ai === 'wreck' && !best.parked) {
        // pull the driver out: they run off and someone calls it in
        const ped = this.peds.find(p => p.pos.distanceTo(this.player.pos) > 60) || this.peds[0];
        if (ped) { const s = Math.sin(best.yaw), c = Math.cos(best.yaw); ped.place({ x: best.pos.x - c * 2, z: best.pos.z + s * 2, block: ped.nearestBlock(), side: 0 }); ped.scare(this.player.pos, 10); }
        this.hud.notify('抢车！'); Police.add(1);
      }
      if (best.ai === 'police') { Police.add(1); best.sirenOn = false; }
      best.ai = null; best.turn = null; best.mission = best === this.heroCar;
      this.camYaw = best.yaw;
      this.hud.vehicle(VEHICLE_TYPES[best.type].name);
      if (Sound.ctx) this.hud.radio(Radio.station);
    }
  },

  onCrash(car, speed) {
    const d = car.pos.distanceTo(this.focusPos());
    if (d < 80) Sound.crash(U.clamp(speed / 20, 0.1, 1) * U.clamp(1 - d / 80, 0, 1));
    if (car === this.currentCar) {
      Effects.shake = Math.max(Effects.shake, U.clamp(speed / 25, 0.1, 0.8));
      if (speed > 18) this.hurt((speed - 18) * 1.2, null, true);
    }
    for (let i = 0; i < Math.min(12, speed); i++) Effects.glow.emit(car.pos.x, car.pos.y + 0.6, car.pos.z, (Math.random() - 0.5) * 8, Math.random() * 4, (Math.random() - 0.5) * 8, 0.3, 0.1, 0.03, 6, 3.5, 1, 1, 1, 14);
  },
  onExplosion(pos, src) {
    Effects.explosion(pos); Sound.explosion(pos.distanceTo(this.focusPos()));
    Effects.shake = Math.max(Effects.shake, U.clamp(1.4 - pos.distanceTo(this.focusPos()) / 40, 0, 1.2));
    for (const car of [...this.cars, ...Police.cars]) { if (car === src || car.destroyed) continue; const d = car.pos.distanceTo(pos); if (d < 8) { car.damage((8 - d) * 14); const v = car.velocity(); v.x += (car.pos.x - pos.x) / d * 6; v.z += (car.pos.z - pos.z) / d * 6; car.setVelocity(v.x, v.z); } }
    for (const p of [...this.peds, ...Police.cops]) { const d = p.pos.distanceTo(pos); if (d < 9) p.hit(200, pos, new THREE.Vector3((p.pos.x - pos.x) / d * 9, 7, (p.pos.z - pos.z) / d * 9)); else if (d < 40) p.scare(pos, 10); }
    const pd = this.focusPos().distanceTo(pos);
    if (pd < 8) this.hurt((8 - pd) * 16, pos, true);
    if (src === this.currentCar) { this.toggleCarForce(); }
    if (src && src.lastHitByPlayer && src.isPolice) Police.add(1);
  },
  toggleCarForce() {
    const car = this.currentCar; if (!car) return;
    car.occupied = false; this.driving = false; this.currentCar = null;
    this.player.pos.set(car.pos.x + 2, World.groundAt(car.pos.x + 2, car.pos.z), car.pos.z);
    this.player.setVisible(true);
  },

  // ---------------- combat ----------------
  hurt(n, from, blunt) {
    if (this.player.dead || this.godMode) return;
    const P = this.player;
    if (P.armor > 0 && !blunt) { const a = Math.min(P.armor, n * 0.7); P.armor -= a; n -= a; }
    this.hp -= n;
    PostFX.params.flash = Math.min(0.55, PostFX.params.flash + n * 0.025);
    if (this.hp <= 0) this.wasted();
  },
  onPedKilled(ped) {
    if (ped.killedByPlayer) {
      if (ped.kind === 'cop') Police.add(Police.wanted < 2 ? 2 - Police.wanted : 1);
      else if (Police.wanted < 2) Police.add(1);
      this.cash += U.randi(5, 40);
    }
  },
  scarePeds(pos, radius, time = 8) { for (const p of this.peds) if (!p.dead && p.pos.distanceTo(pos) < radius) p.scare(pos, time); },

  // camera-centre ray against peds, cops, cars and buildings
  aimRay() {
    const origin = this.camera.position.clone(), dir = new THREE.Vector3();
    this.camera.getWorldDirection(dir);
    const maxD = 150; let best = { t: maxD, kind: 'none' };
    const bt = World.segmentHit(origin.x, origin.y, origin.z, origin.x + dir.x * maxD, origin.y + dir.y * maxD, origin.z + dir.z * maxD) * maxD;
    if (bt < best.t) best = { t: bt, kind: 'wall' };
    if (dir.y < -0.001) { const tg = (World.groundAt(origin.x, origin.z) - origin.y) / dir.y; if (tg > 0 && tg < best.t) best = { t: tg, kind: 'ground' }; }
    const testPed = (p) => {
      if (p.dead) return;
      // vertical capsule (feet to head) vs ray: sample closest approach
      const px = p.pos.x - origin.x, pz = p.pos.z - origin.z;
      const hd = Math.hypot(dir.x, dir.z) || 1e-6;
      const t = (px * dir.x + pz * dir.z) / (hd * hd);
      if (t < 0.5 || t > best.t) return;
      const cx = origin.x + dir.x * t - p.pos.x, cz = origin.z + dir.z * t - p.pos.z, y = origin.y + dir.y * t - p.pos.y;
      if (Math.hypot(cx, cz) < 0.42 && y > 0 && y < 1.85) best = { t, kind: 'ped', ped: p, head: y > 1.52 };
    };
    for (const p of this.peds) testPed(p);
    for (const p of Police.cops) testPed(p);
    for (const car of [...this.cars, ...Police.cars]) {
      if (car === this.currentCar || car.sunk) continue;
      // oriented box test in car space
      const s = Math.sin(-car.yaw), c = Math.cos(-car.yaw);
      const ox = origin.x - car.pos.x, oz = origin.z - car.pos.z;
      const lo = [ox * c + oz * s, origin.y - car.pos.y, -ox * s + oz * c], ld = [dir.x * c + dir.z * s, dir.y, -dir.x * s + dir.z * c];
      const mn = [-car.halfW, 0.2, -car.halfL], mx = [car.halfW, car.spec.roofY, car.halfL];
      let t0 = 0, t1 = best.t, ok = true;
      for (let k = 0; k < 3 && ok; k++) {
        if (Math.abs(ld[k]) < 1e-6) { if (lo[k] < mn[k] || lo[k] > mx[k]) ok = false; continue; }
        let ta = (mn[k] - lo[k]) / ld[k], tb = (mx[k] - lo[k]) / ld[k]; if (ta > tb) [ta, tb] = [tb, ta];
        t0 = Math.max(t0, ta); t1 = Math.min(t1, tb); if (t0 > t1) ok = false;
      }
      if (ok && t0 > 0.5 && t0 < best.t) best = { t: t0, kind: 'car', car };
    }
    best.point = origin.clone().addScaledVector(dir, best.t);
    best.dir = dir;
    return best;
  },

  updateCombat(dt) {
    const P = this.player, W = WEAPONS[P.weapon];
    this.fireCd = Math.max(0, (this.fireCd || 0) - dt);
    this.aiming = !this.driving && !P.dead && (this.mouse.right || (this.mouse.left && P.weapon !== 'fist'));
    this.aimTarget = null;
    if (this.aiming && P.weapon !== 'fist') {
      const hit = this.aimRay(); this.lastAim = hit;
      this.aimTarget = hit.kind === 'ped' ? hit.ped : null;
      if (hit.kind === 'ped' && this.mouse.right) hit.ped.handsUp(1.5);
    }
    const trigger = this.mouse.left && (W.auto || !this.triggerHeld);
    if (this.mouse.left) this.triggerHeld = true; else this.triggerHeld = false;
    if (!trigger || this.fireCd > 0 || this.driving || P.dead) return;
    if (P.weapon === 'fist') { this.fireCd = W.rate; this.punch(); return; }
    if (P.clip[P.weapon] <= 0) {
      if (P.ammo[P.weapon] > 0) { const n = Math.min(W.clip, P.ammo[P.weapon]); P.clip[P.weapon] = n; P.ammo[P.weapon] -= n; this.fireCd = 1.0; this.hud.notify('换弹'); }
      else { this.hud.notify('没有子弹了'); this.fireCd = 0.5; }
      return;
    }
    P.clip[P.weapon]--; this.fireCd = W.rate;
    const hit = this.aimRay();
    const spread = W.spread * (this.mouse.right ? 1 : 2.2);
    hit.point.x += (Math.random() - 0.5) * spread * hit.t; hit.point.y += (Math.random() - 0.5) * spread * hit.t;
    const muzzle = P.muzzleWorld();
    const dir = hit.point.clone().sub(muzzle).normalize();
    Effects.muzzle(muzzle, dir); Effects.tracer(muzzle, hit.point);
    Sound.shot(P.weapon);
    this.camRecoil = (this.camRecoil || 0) + (P.weapon === 'smg' ? 0.012 : 0.03);
    this.scarePeds(P.pos, 45, 9);
    if (Police.wanted === 0 && Police.cops.concat([]).some(c => !c.dead && c.pos.distanceTo(P.pos) < 40)) Police.add(1);
    if (hit.kind === 'ped') {
      const ped = hit.ped; ped.killedByPlayer = true;
      const dmg = W.damage * (hit.head ? 3 : 1);
      Effects.blood(hit.point, 8);
      if (Police.wanted < 1) Police.add(1);                 // assault with a firearm is always reported
      const knock = ped.health - dmg <= 0 ? new THREE.Vector3(dir.x * 3, 1.5, dir.z * 3) : null;
      ped.hit(dmg, P.pos, knock);
      if (ped.kind === 'cop' && !ped.dead && Police.wanted < 2) Police.add(1);
    } else if (hit.kind === 'car') {
      hit.car.damage(W.damage * 0.35); hit.car.lastHitByPlayer = true;
      Effects.impact(hit.point, dir.clone().negate(), 'metal');
      if (hit.car.ai === 'traffic') { hit.car.ai = 'wreck'; hit.car.panic = true; }
      if (hit.car.isPolice && Police.wanted < 2) Police.add(1);
    } else if (hit.kind !== 'none') Effects.impact(hit.point, dir.clone().negate(), 'wall');
  },
  punch() {
    const P = this.player;
    Sound.punch();
    const fx = Math.sin(P.yaw), fz = Math.cos(P.yaw);
    for (const p of [...this.peds, ...Police.cops]) {
      if (p.dead) continue;
      const dx = p.pos.x - P.pos.x, dz = p.pos.z - P.pos.z, d = Math.hypot(dx, dz);
      if (d < 1.7 && (dx * fx + dz * fz) / (d || 1) > 0.4) {
        p.killedByPlayer = true;
        p.hit(WEAPONS.fist.damage, P.pos, new THREE.Vector3(fx * 3, 2, fz * 3));
        if (p.kind === 'cop' && Police.wanted < 1) Police.add(1);
        break;
      }
    }
  },
  copShoot(cop, hits) {
    const from = cop.gun ? cop.gun.userData.muzzle.getWorldPosition(new THREE.Vector3()) : cop.pos.clone().setY(cop.pos.y + 1.4);
    const to = this.focusPos().clone(); to.y += this.driving ? 0.8 : 1.2;
    if (!hits) { to.x += (Math.random() - 0.5) * 3; to.y += Math.random() * 1.5; to.z += (Math.random() - 0.5) * 3; }
    Effects.muzzle(from, to.clone().sub(from).normalize()); Effects.tracer(from, to);
    Sound.shot('pistol', from.distanceTo(this.focusPos()));
    if (hits) { if (this.driving) this.currentCar.damage(4); else this.hurt(9, from); }
  },
  heliShoot(from, hits) {
    const to = this.focusPos().clone(); to.y += 1;
    if (!hits) { to.x += (Math.random() - 0.5) * 4; to.z += (Math.random() - 0.5) * 4; }
    Effects.tracer(from, to); Sound.shot('smg', from.distanceTo(to));
    if (hits) { if (this.driving) this.currentCar.damage(6); else this.hurt(12, from); }
  },

  // ---------------- death / arrest ----------------
  wasted() {
    if (this.player.dead) return;
    if (this.driving) this.toggleCarForce();
    this.player.dead = true; this.hp = 0;
    this.deathT = 0; this.deathKind = 'wasted';
    this.hud.banner('WASTED', '', 'wasted', 4.6);
    Sound.sting('wasted');
    if (Missions.active) Missions.fail('你倒下了');
  },
  busted() {
    if (this.player.dead) return;
    if (this.driving) this.toggleCarForce();
    this.player.dead = true; this.deathT = 0; this.deathKind = 'busted';
    this.hud.banner('BUSTED', '', 'busted', 4.6);
    Sound.sting('fail');
    if (Missions.active) Missions.fail('你被捕了');
  },
  respawn() {
    const busted = this.deathKind === 'busted';
    Police.clear(true);
    this.player.dead = false; this.player.rig.dead = 0;
    this.hp = 100; this.player.armor = busted ? 0 : this.player.armor;
    const fee = busted ? 250 : 120;
    this.cash = Math.max(0, this.cash - fee);
    // hospital is inland in East Bay, the police station sits downtown
    const spot = busted ? new THREE.Vector3(World.lines[4] + 9.5, 0, World.lines[3] + 20) : new THREE.Vector3(World.lines[6] + 9.5, 0, World.lines[2] + 25);
    this.player.pos.set(spot.x, World.groundAt(spot.x, spot.z), spot.z);
    this.player.vel.set(0, 0, 0);
    PostFX.params.desaturate = 0; PostFX.params.fade = 0;
    this.timeScale = 1;
    this.hud.notify(busted ? `保释金 -$${fee}` : `医疗费 -$${fee}`);
    Env.hours = (Env.hours + 6) % 24;
  },

  // ---------------- AI contexts ----------------
  aiCtx() {
    return { vehicles: this.cars.concat(Police.cars), peds: this.peds, driving: this.driving, playerPos: this.player.pos, onHonk: (car) => { if (car.pos.distanceTo(this.focusPos()) < 40) Sound.horn(); } };
  },
  pedCtx() {
    if (!this._pedCtx) this._pedCtx = { carNear: (pos, r) => this.cars.some(c => Math.abs(c.speed) > 2 && U.dist2(c.pos.x, c.pos.z, pos.x, pos.z) < r * r) };
    this._pedCtx.playerPos = this.player.pos;
    this._pedCtx.wanted = 0;
    return this._pedCtx;
  },

  // ---------------- frame ----------------
  loop() {
    if (!this.running) return;
    requestAnimationFrame(() => this.loop());
    let dt = this.clock.getDelta();
    const pauseEl = document.getElementById('pause');
    if (this.paused) { if (pauseEl) pauseEl.hidden = false; return; }
    if (pauseEl) pauseEl.hidden = true;
    dt = Math.min(dt, 0.05) * this.timeScale;
    this.update(dt);
    Env.streetProbe(this.focusPos(),this.scene,this.cars);
    PostFX.render(this.scene, this.camera, this.elapsed);
  },

  update(dt) {
    this.elapsed += dt;
    const P = this.player;
    if (P.dead) {
      this.deathT += dt / Math.max(this.timeScale, 0.01);
      this.timeScale = U.lerp(this.timeScale, 0.35, 0.05);
      PostFX.params.desaturate = Math.min(1, this.deathT * 0.6);
      PostFX.params.fade = U.clamp((this.deathT - 3.6) * 1.5, 0, 1);
      if (this.deathT > 4.4) this.respawn();
    }
    if (this.driving) this.updateDriving(dt); else this.updateOnFoot(dt);
    this.updateCombat(dt);

    const ctx = this.aiCtx();
    Traffic.update(dt, ctx);
    Signals.update(dt);
    // car-car collisions near the player (others are lane-separated)
    const all = this.cars.concat(Police.cars), focus = this.focusPos();
    const near = all.filter(c => !c.sunk && U.dist2(c.pos.x, c.pos.z, focus.x, focus.z) < 120 * 120);
    for (let i = 0; i < near.length; i++) for (let j = i + 1; j < near.length; j++) {
      const A = near[i], B = near[j];
      if (U.dist2(A.pos.x, A.pos.z, B.pos.x, B.pos.z) > 49) continue;
      if (A.ai === 'traffic' && B.ai === 'traffic') continue;
      const rel = collideCars(A, B);
      if (rel > 3) {
        for (const c of [A, B]) { if (c.ai === 'traffic') { c.ai = 'wreck'; } c.damage(rel * 1.2); }
        if ((A === this.currentCar && B.isPolice) || (B === this.currentCar && A.isPolice)) { if (Police.wanted === 0) Police.add(1); }
        this.onCrash(A === this.currentCar ? A : B, rel);
      }
    }
    // pedestrians
    const pc = this.pedCtx();
    for (const ped of this.peds) ped.update(dt, pc);
    this.checkRunOver();
    this.streamPeds(dt);

    // police
    const v = this.driving ? this.currentCar.velocity() : this.player.vel;
    Police.update(dt, {
      focus, playerDriving: this.driving, playerDead: P.dead, targetVel: v,
      playerSpeed: Math.hypot(this.player.vel.x, this.player.vel.z), carSpeed: this.driving ? Math.abs(this.currentCar.speed) : 0,
      onHeliShoot: (from, hits) => this.heliShoot(from, hits),
      copCtx: { playerPos: focus, wanted: Police.wanted, playerDriving: this.driving, playerSpeed: Math.hypot(v.x, v.z), onCopShoot: (cop, hits) => this.copShoot(cop, hits), carNear: () => false }
    });
    Traffic.stream(dt, focus, new Set([this.heroCar, this.currentCar].filter(Boolean)));
    Missions.update(dt);
    this.updateCarEffects(dt);

    Weather.update(dt);
    Env.viewDir = this.camera.getWorldDirection(this._vd || (this._vd = new THREE.Vector3())).setY(0).normalize();
    Env.update(dt, focus);
    Lighting.update();
    World.update(dt, this.elapsed);
    Water.update(dt, this.scene);
    Effects.update(dt, this.camera);
    this.updateCamera(dt);
    this.updateHeadlight();
    // gameplay focus: the aim target when aiming, otherwise sharp near field with a soft far distance
    const aimD = this.aiming && this.lastAim ? U.clamp(this.lastAim.t, 3, 120) : 0;
    PostFX.params.dof += ((aimD ? 0.85 : 0.5) - PostFX.params.dof) * U.damp(5, dt);
    PostFX.params.dofFocus += ((aimD || 9) - PostFX.params.dofFocus) * U.damp(6, dt);
    PostFX.params.dofRange += ((aimD ? 70 : 320) - PostFX.params.dofRange) * U.damp(5, dt);
    PostFX.params.flash = Math.max(0, PostFX.params.flash - dt * 1.2);
    PostFX.params.speedBlur = this.driving ? U.clamp((Math.abs(this.currentCar.speed) - 25) / 40, 0, 0.6) : 0;
    if (this.hp < 25 && !P.dead) PostFX.params.desaturate = U.lerp(PostFX.params.desaturate, 0.55, U.damp(2, dt)); else if (!P.dead) PostFX.params.desaturate = U.lerp(PostFX.params.desaturate, 0, U.damp(2, dt));
    if (!P.dead && this.hp < 100 && Police.wanted === 0) this.hp = Math.min(100, this.hp + dt * 0.6);   // slow regen when calm

    // audio
    const sirens = Police.cars.filter(c => c.sirenOn && !c.destroyed);
    let sd = 999, pan = 0;
    for (const c of sirens) { const d = c.pos.distanceTo(focus); if (d < sd) { sd = d; const rel = Math.atan2(c.pos.x - this.camera.position.x, c.pos.z - this.camera.position.z) - this.camYaw; pan = -Math.sin(rel); } }
    const car = this.currentCar;
    Sound.update({ driving: this.driving, dead: P.dead, rpm: car ? car.rpm : 0, gear: car ? car.gear : 0, throttle: car ? (this.keys.w ? 1 : 0) : 0, slip: car ? car.slip : 0, speed: car ? Math.abs(car.speed) : 0, shoreDist: Math.abs(focus.x - World.shoreX), sirenDist: sd, sirenPan: pan, radioDuck: Police.wanted > 0 ? 0.3 : 0 });

    // HUD
    this.hud.zone(World.zoneName(focus.x, focus.z));
    this.hud.update(dt);
    const intx = U.el('interaction');
    if (intx) {
      let msg = '';
      if (!this.driving && !P.dead && [...this.cars, ...Police.cars].some(c => !c.sunk && !c.burnt && U.dist2(c.pos.x, c.pos.z, P.pos.x, P.pos.z) < 36)) msg = '<kbd>F</kbd> 上车';
      if (intx._m !== msg) { intx.innerHTML = msg; intx._m = msg; }
    }
  },

  updateOnFoot(dt) {
    const fwd = new THREE.Vector3(Math.sin(this.camYaw), 0, Math.cos(this.camYaw));
    const left = new THREE.Vector3(Math.cos(this.camYaw), 0, -Math.sin(this.camYaw));
    const move = new THREE.Vector3();
    if (!this.player.dead) {
      if (this.keys.w) move.add(fwd); if (this.keys.s) move.sub(fwd);
      if (this.keys.a) move.add(left); if (this.keys.d) move.sub(left);
    }
    const wasSwim = this.player.swimming;
    this.player.update(dt, move, this.keys.shift, { aim: this.aiming, aimYaw: this.camYaw, aimPitch: -(this.camPitch - 0.12) });
    if (this.player.swimming && !wasSwim) { Effects.splash(this.player.pos.clone().setY(-0.3), 16); Sound.splash(); }
  },

  updateDriving(dt) {
    const ctrl = { throttle: 0, steer: 0, handbrake: !!this.keys[' '] };
    if (this.keys.w) ctrl.throttle = 1; else if (this.keys.s) ctrl.throttle = -1;
    if (this.keys.a) ctrl.steer = -1; else if (this.keys.d) ctrl.steer = 1;
    const car = this.currentCar;
    const wasAir = car.airborne;
    car.drive(dt, ctrl);
    if (car.airborne && !wasAir) this.airStart = this.elapsed;
    if (!car.airborne && wasAir && this.airStart !== undefined) {
      const air = this.elapsed - this.airStart;
      if (air > 1.1) { const bonus = Math.round(air * 120) * 5; this.cash += bonus; this.hud.banner('特技飞跃', `INSANE STUNT BONUS · +$${bonus}`, 'stunt', 2.8); Sound.sting('cash'); }
    }
    this.player.pos.copy(car.pos);
    if (car.sunk && car.pos.y < -1.2) { this.toggleCarForce(); this.player.pos.x = car.pos.x; this.hud.notify('车沉了'); }
  },

  updateCarEffects(dt) {
    const focus = this.focusPos();
    for (const car of this.cars.concat(Police.cars)) {
      if (U.dist2(car.pos.x, car.pos.z, focus.x, focus.z) > 140 * 140) continue;
      const s = Math.sin(car.yaw), c = Math.cos(car.yaw);
      // skid marks + tyre smoke from the rear wheels
      const skidding = car.slip > 0.16 && !car.airborne && Math.abs(car.speed) > 4;
      for (const side of [-1, 1]) {
        const key = car.mesh.id * 10 + side;
        const wx = car.pos.x + c * side * (car.halfW - 0.2) - s * car.spec.wb / 2, wz = car.pos.z - s * side * (car.halfW - 0.2) - c * car.spec.wb / 2;
        if (skidding) { Effects.skid(key, wx, wz, car.yaw, 0.13, car.slip * 2); if (Math.random() < car.slip * 1.2) Effects.tireSmoke(new THREE.Vector3(wx, car.pos.y, wz), car.slip); }
        else Effects.endSkid(key);
      }
      // engine smoke / fire when badly damaged
      if (car.health < 45 && !car.sunk) {
        const hood = new THREE.Vector3(car.pos.x + s * (car.halfL - 0.8), car.pos.y + car.spec.H + 0.1, car.pos.z + c * (car.halfL - 0.8));
        if (Math.random() < 0.35) Effects.engineSmoke(hood, car.health < 25);
        if (car.health < 18 && !car.destroyed) { Effects.fire(hood, 0.6); car.burnTimer = (car.burnTimer || 0) + dt; if (car.burnTimer > 6) car.damage(100); }
      }
      if (car.burnt && Math.random() < 0.15) Effects.engineSmoke(new THREE.Vector3(car.pos.x, car.pos.y + 1.2, car.pos.z), true);
      if (car.sunk && Math.random() < 0.1) Effects.splash(new THREE.Vector3(car.pos.x, -0.3, car.pos.z), 2);
    }
  },

  updateHeadlight() {
    const car = this.currentCar, on = car && Env.lights > 0.25 && !car.destroyed;
    this.headlight.intensity = on ? 2.6 : 0;
    if (on) {
      const f = car.forward;
      this.headlight.position.set(car.pos.x + f.x * car.halfL, car.pos.y + 0.9, car.pos.z + f.z * car.halfL);
      this.headlight.target.position.set(car.pos.x + f.x * 30, car.pos.y - 1, car.pos.z + f.z * 30);
    }
    if (VehicleKit.mats) VehicleKit.mats.cone.opacity = Env.lights * (0.32 + Weather.rain*.43);
  },

  checkRunOver() {
    const movers = this.cars.concat(Police.cars);
    for (const car of movers) {
      const sp = Math.hypot(car.speed, car.vlat);
      if (sp < 4) continue;
      const fx = Math.sin(car.yaw), fz = Math.cos(car.yaw);
      for (const ped of this.peds.concat(Police.cops)) {
        if (ped.dead || ped.state === 'knocked') continue;
        const dx = ped.pos.x - car.pos.x, dz = ped.pos.z - car.pos.z;
        const ahead = dx * fx + dz * fz, lat = Math.abs(dx * fz - dz * fx);
        if (Math.abs(ahead) < car.halfL + 0.3 && lat < car.halfW + 0.35) {
          const v = car.velocity();
          const knock = new THREE.Vector3(v.x * 0.7 + (Math.random() - 0.5) * 2, 3 + sp * 0.15, v.z * 0.7 + (Math.random() - 0.5) * 2);
          if (car === this.currentCar) ped.killedByPlayer = true;
          ped.hit(sp > 9 ? 200 : sp * 4, car.pos, knock);
          Sound.punch();
          if (car === this.currentCar) { car.speed *= 0.92; Effects.shake = Math.max(Effects.shake, 0.15); if (ped.kind === 'cop') Police.add(1); }
        }
      }
    }
    // player on foot hit by a car
    if (!this.driving && !this.player.dead) for (const car of movers) {
      const sp = Math.hypot(car.speed, car.vlat); if (sp < 5) continue;
      const dx = this.player.pos.x - car.pos.x, dz = this.player.pos.z - car.pos.z, fx = Math.sin(car.yaw), fz = Math.cos(car.yaw);
      if (Math.abs(dx * fx + dz * fz) < car.halfL + 0.2 && Math.abs(dx * fz - dz * fx) < car.halfW + 0.3) { this.hurt(sp * 2.2, car.pos, true); const v = car.velocity(); this.player.vel.set(v.x * 0.8, 0, v.z * 0.8); this.player.vy = 5; this.player.onGround = false; }
    }
  },

  streamPeds(dt) {
    this._pedT = (this._pedT || 0) - dt; if (this._pedT > 0) return; this._pedT = 0.4;
    const f = this.focusPos();
    for (const p of this.peds) {
      const d = p.pos.distanceTo(f);
      if (d > 150 || (p.dead && p.deadTime > 25 && d > 40)) {
        for (let k = 0; k < 6; k++) {
          const s = World.randomSidewalkPoint(Math.random, f);
          const dd = Math.hypot(s.x - f.x, s.z - f.z);
          if (dd > 45 && dd < 130) { p.place(s); break; }
        }
      }
      p.mesh.visible = d < 170;
    }
  },

  // ---------------- camera ----------------
  updateCamera(dt) {
    const P = this.player, cam = this.camera;
    let pivot, dist, fov = 60, side = 0;
    if (this.driving) {
      const car = this.currentCar, sp = Math.abs(car.speed);
      // swing behind the car unless the player looked around recently
      if ((this.elapsed - (this.lastMouse || -9)) > 1.6 && sp > 2) {
        const tgt = car.speed >= -1 ? car.yaw + car.vlat * 0.02 : car.yaw + Math.PI;
        this.camYaw += U.wrap(tgt - this.camYaw) * U.damp(Math.min(5, sp * 0.3), dt);
        this.camPitch += (0.2 - this.camPitch) * U.damp(1.5, dt);
      }
      pivot = new THREE.Vector3(car.pos.x, car.pos.y + car.spec.roofY * 0.85, car.pos.z);
      const v = car.velocity(); pivot.addScaledVector(v, 0.04);
      dist = (car.spec.L * 1.25 + 1.8 + Math.min(sp * 0.05, 2.6)) * (this.camFar ? 1.5 : 1);
      fov = 60 + Math.min(sp * 0.28, 15);
    } else {
      pivot = new THREE.Vector3(P.pos.x, P.pos.y + (P.swimming ? 0.3 : 1.55), P.pos.z);
      dist = this.aiming ? 1.9 : (this.camFar ? 6.5 : 4.2);
      side = this.aiming ? 0.62 : 0.35;
      fov = this.aiming ? 48 : 60 + (Math.hypot(P.vel.x, P.vel.z) > 6 ? 4 : 0);
    }
    this.camDist += (dist - this.camDist) * U.damp(this.aiming ? 14 : 4, dt);
    cam.fov += (fov - cam.fov) * U.damp(5, dt); cam.updateProjectionMatrix();
    const pitch = this.camPitch - (this.camRecoil || 0);
    this.camRecoil = Math.max(0, (this.camRecoil || 0) - dt * 0.3);
    const cp = Math.cos(pitch), off = new THREE.Vector3(-Math.sin(this.camYaw) * cp, Math.sin(pitch), -Math.cos(this.camYaw) * cp);
    // shoulder offset to the right of the view direction
    const right = new THREE.Vector3(-Math.cos(this.camYaw), 0, Math.sin(this.camYaw));
    pivot.addScaledVector(right, side);
    let want = pivot.clone().addScaledVector(off, this.camDist);
    // keep the camera out of buildings and above the ground
    const t = World.segmentHit(pivot.x, pivot.y, pivot.z, want.x, want.y, want.z);
    if (t < 1) want = pivot.clone().lerp(want, Math.max(0.08, t - 0.06));
    want.y = Math.max(want.y, World.groundAt(want.x, want.z) + 0.35, -0.1);
    cam.position.copy(want);
    // shake
    const sh = Effects.shake;
    if (sh > 0) cam.position.add(new THREE.Vector3((Math.random() - 0.5) * sh * 0.5, (Math.random() - 0.5) * sh * 0.5, (Math.random() - 0.5) * sh * 0.5));
    const look = pivot.clone().addScaledVector(off, -12);
    if (P.dead) { cam.position.y += this.deathT * 1.2; look.copy(P.pos); }
    cam.lookAt(look);
  },

  // ---------------- save ----------------
  save(settingsOnly) {
    try {
      const prev = this.loadSave() || {};
      const data = settingsOnly ? Object.assign(prev, { quality: this.quality }) : {
        v: 2, cash: this.cash, missions: Missions.serialize(), hours: Env.hours, quality: this.quality,
        owned: this.player.owned, ammo: this.player.ammo, armor: this.player.armor
      };
      localStorage.setItem(SAVE_KEY, JSON.stringify(data));
    } catch (e) { /* private mode: saving is optional */ }
  },
  loadSave() { try { return JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (e) { return null; } },
  applySave(s) {
    if (!s.missions) return;
    this.cash = s.cash || 0; Missions.restore(s.missions);
    if (s.owned) Object.assign(this.player.owned, s.owned);
    if (s.ammo) Object.assign(this.player.ammo, s.ammo);
    this.player.armor = s.armor || 0;
  },

  onResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    const s = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    PostFX.setSize(s.x, s.y);
  }
};

if (typeof window !== 'undefined' && window.addEventListener) window.addEventListener('DOMContentLoaded', () => {
  if (typeof THREE === 'undefined') { const e = document.getElementById('loaderr'); if (e) e.textContent = '无法加载 Three.js：请确认 vendor/three.min.js 存在。'; return; }
  Game.init().catch((err) => { console.error(err); const e = document.getElementById('loaderr'); if (e) e.textContent = '启动失败：' + err.message; });
});
