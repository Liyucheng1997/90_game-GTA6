// ================= GAME (Three.js main) =================

// ---- lightweight pedestrian ----
class Ped {
  constructor(scene) {
    this.mesh = new THREE.Group();
    const shirt = [0x34495e,0x7f8c8d,0x16a085,0xc0392b,0xd35400,0x8e44ad][Math.floor(Math.random()*6)];
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.1,2.2,0.8), new THREE.MeshLambertMaterial({color:shirt}));
    body.position.y = 1.6; body.castShadow = true; this.mesh.add(body);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.8,0.8,0.8), new THREE.MeshLambertMaterial({color:0xe0ac69}));
    head.position.y = 3.1; head.castShadow = true; this.mesh.add(head);
    scene.add(this.mesh);
    const p = World.randomRoadPoint();
    this.pos = new THREE.Vector3(p.x + (Math.random()-0.5)*30, 0, p.z + (Math.random()-0.5)*30);
    this.yaw = Math.random()*Math.PI*2;
    this.retarget = 0; this.dir = new THREE.Vector3();
    this.dead = false; this.radius = 0.7;
  }
  update(dt) {
    if (this.dead) return;
    this.retarget -= dt;
    if (this.retarget <= 0) {
      const a = Math.random()*Math.PI*2;
      this.dir.set(Math.sin(a),0,Math.cos(a));
      this.yaw = a; this.retarget = 2 + Math.random()*4;
    }
    this.pos.x += this.dir.x * 3 * dt;
    this.pos.z += this.dir.z * 3 * dt;
    const c = World.collide(this.pos.x, this.pos.z, this.radius);
    if (c.x !== this.pos.x || c.z !== this.pos.z) this.retarget = 0;
    this.pos.x = c.x; this.pos.z = c.z;
    this.mesh.position.copy(this.pos);
    this.mesh.rotation.y = this.yaw;
  }
  kill() {
    if (this.dead) return;
    this.dead = true;
    this.mesh.rotation.z = Math.PI/2;      // fall over
    this.mesh.position.y = 0.5;
  }
}

const Game = {
  scene: null, camera: null, renderer: null, clock: null,
  player: null, cars: [], peds: [], police: [],
  driving: false, currentCar: null,
  camYaw: 0, camPitch: 0.4,
  keys: {}, locked: false,
  wanted: 0, cash: 0, hp: 100,
  policeTimer: 0,
  running: false,

  init() {
    // renderer
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    document.body.insertBefore(this.renderer.domElement, document.getElementById('hud'));

    // scene
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x9ec4e0);
    this.scene.fog = new THREE.Fog(0x9ec4e0, 120, 380);

    // camera
    this.camera = new THREE.PerspectiveCamera(60, window.innerWidth/window.innerHeight, 0.1, 1000);

    // lights
    const hemi = new THREE.HemisphereLight(0xbfe3ff, 0x55603f, 0.85);
    this.scene.add(hemi);
    this.sun = new THREE.DirectionalLight(0xfff2d6, 1.0);
    this.sun.position.set(60, 120, 40);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const s = 90;
    this.sun.shadow.camera.left = -s; this.sun.shadow.camera.right = s;
    this.sun.shadow.camera.top = s; this.sun.shadow.camera.bottom = -s;
    this.sun.shadow.camera.near = 1; this.sun.shadow.camera.far = 400;
    this.sun.shadow.bias = -0.0004;
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);

    // world + actors
    World.build(this.scene);
    this.player = new Character(this.scene);
    this.player.pos.set(World.ROAD/2, 0, 0);

    this.spawnTraffic(18);
    for (let i = 0; i < 28; i++) this.peds.push(new Ped(this.scene));

    this.clock = new THREE.Clock();
    this.bindInput();

    window.addEventListener('resize', () => this.onResize());

    document.getElementById('play').addEventListener('click', () => {
      document.getElementById('start').classList.add('hidden');
      document.getElementById('crosshair').style.display = 'block';
      this.renderer.domElement.requestPointerLock();
      this.running = true;
      this.clock.start();
      this.loop();
    });
  },

  spawnTraffic(n) {
    for (let i = 0; i < n; i++) {
      const p = World.randomRoadPoint();
      const car = new Vehicle(this.scene, p.x, p.z, p.dir);
      car.ai = 'traffic';
      car.aiTurnCd = Math.random()*3;
      this.cars.push(car);
    }
  },

  bindInput() {
    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      this.keys[k] = true;
      if (k === 'f') this.toggleCar();
      if (k === ' ' && !this.driving) this.player.jump();
      if ([' ','w','a','s','d'].includes(k)) e.preventDefault();
    });
    window.addEventListener('keyup', (e) => { this.keys[e.key.toLowerCase()] = false; });

    const canvas = this.renderer.domElement;
    canvas.addEventListener('click', () => { if (this.running) canvas.requestPointerLock(); });
    document.addEventListener('pointerlockchange', () => {
      this.locked = (document.pointerLockElement === canvas);
    });
    document.addEventListener('mousemove', (e) => {
      if (!this.locked) return;
      this.camYaw -= e.movementX * 0.0025;
      this.camPitch += e.movementY * 0.0025;
      this.camPitch = Math.max(-0.15, Math.min(1.1, this.camPitch));
    });
  },

  toggleCar() {
    if (!this.running) return;
    if (this.driving) {
      // exit
      const car = this.currentCar;
      const side = new THREE.Vector3(Math.cos(car.yaw), 0, -Math.sin(car.yaw)).multiplyScalar(3);
      const c = World.collide(car.pos.x + side.x, car.pos.z + side.z, this.player.radius);
      this.player.pos.set(c.x, 0, c.z);
      this.player.setVisible(true);
      car.occupied = false; car.speed = 0;
      this.driving = false; this.currentCar = null;
    } else {
      // find nearest car within range
      let best = null, bd = 6 * 6;
      for (const car of this.cars) {
        const dx = car.pos.x - this.player.pos.x, dz = car.pos.z - this.player.pos.z;
        const d = dx*dx + dz*dz;
        if (d < bd) { bd = d; best = car; }
      }
      if (best) {
        this.driving = true; this.currentCar = best; best.occupied = true;
        this.player.setVisible(false);
        if (best.ai === 'traffic') { best.ai = null; this.bump('🚗 抢车!'); this.addWanted(1); }
        this.camYaw = best.yaw;
      }
    }
  },

  addWanted(n) {
    const before = this.wanted;
    this.wanted = Math.max(0, Math.min(5, this.wanted + n));
    if (this.wanted > before) this.bump('★'.repeat(this.wanted) + ' 通缉!');
  },

  spawnPolice() {
    if (this.police.length >= this.wanted * 2) return;
    const ang = Math.random()*Math.PI*2;
    const px = this.player.pos.x + Math.cos(ang)*120;
    const pz = this.player.pos.z + Math.sin(ang)*120;
    const car = new Vehicle(this.scene, px, pz, ang, 0x1f2d3d);
    car.maxSpeed = 50; car.isPolice = true;
    // lightbar
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.6,0.3,0.5),
      new THREE.MeshLambertMaterial({ color: 0xff3b30, emissive: 0x550000 }));
    bar.position.set(0, 2.45, -0.2); car.mesh.add(bar); car.bar = bar;
    this.police.push(car);
  },

  bump(msg) {
    const el = document.getElementById('mode');
    this._modeRestore = setTimeout(() => {}, 0);
    el.dataset.flash = msg;
    el.textContent = msg;
    clearTimeout(this._bumpT);
    this._bumpT = setTimeout(() => { el.dataset.flash = ''; }, 1400);
  },

  // ---------- per-frame ----------
  loop() {
    if (!this.running) return;
    requestAnimationFrame(() => this.loop());
    let dt = this.clock.getDelta();
    dt = Math.min(dt, 0.05);
    this.update(dt);
    this.renderer.render(this.scene, this.camera);
  },

  update(dt) {
    if (this.driving) this.updateDriving(dt);
    else this.updateOnFoot(dt);

    // traffic AI
    for (const car of this.cars) {
      if (car.occupied || !car.ai) continue;
      this.trafficAI(car, dt);
    }
    // police chase
    this.policeTimer -= dt;
    if (this.wanted > 0 && this.policeTimer <= 0) { this.policeTimer = 3 - this.wanted*0.3; this.spawnPolice(); }
    for (const car of this.police) this.policeAI(car, dt);

    // peds
    for (const ped of this.peds) ped.update(dt);

    // car vs ped collisions (run over)
    this.checkRunOver();

    this.updateCamera(dt);
    this.updateHUD();
  },

  updateOnFoot(dt) {
    const fwd = new THREE.Vector3(Math.sin(this.camYaw), 0, Math.cos(this.camYaw));
    const right = new THREE.Vector3(Math.sin(this.camYaw - Math.PI/2), 0, Math.cos(this.camYaw - Math.PI/2));
    const move = new THREE.Vector3();
    if (this.keys['w']) move.add(fwd);
    if (this.keys['s']) move.sub(fwd);
    if (this.keys['d']) move.add(right);
    if (this.keys['a']) move.sub(right);
    const running = this.keys['shift'];
    this.player.update(dt, move, running);
  },

  updateDriving(dt) {
    const ctrl = { throttle: 0, steer: 0, handbrake: this.keys[' '] };
    if (this.keys['w']) ctrl.throttle = 1;
    else if (this.keys['s']) ctrl.throttle = -1;
    if (this.keys['a']) ctrl.steer = -1;
    else if (this.keys['d']) ctrl.steer = 1;
    this.currentCar.drive(dt, ctrl);
    // keep player position synced to car (for camera target / exit)
    this.player.pos.copy(this.currentCar.pos);
  },

  trafficAI(car, dt) {
    car.aiTurnCd -= dt;
    const ctrl = { throttle: 0.6, steer: 0, handbrake: false };
    // look ahead; if wall, turn
    const ax = car.pos.x + Math.sin(car.yaw)*6;
    const az = car.pos.z + Math.cos(car.yaw)*6;
    const c = World.collide(ax, az, car.radius);
    if (c.x !== ax || c.z !== az) { car.yaw += Math.PI/2; car.speed *= 0.4; }
    else if (car.aiTurnCd <= 0 && Math.random() < 0.5) {
      car.yaw += (Math.random()<0.5?1:-1)*Math.PI/2; car.aiTurnCd = 4 + Math.random()*4;
    }
    car.speed = Math.min(car.maxSpeed*0.5, car.speed + 30*dt);
    car.integrate(dt);
    for (const w of car.wheels) w.rotation.x += car.speed*dt*0.6;
  },

  policeAI(car, dt) {
    const tx = this.driving ? this.currentCar.pos.x : this.player.pos.x;
    const tz = this.driving ? this.currentCar.pos.z : this.player.pos.z;
    const desired = Math.atan2(tx - car.pos.x, tz - car.pos.z);
    let diff = desired - car.yaw;
    while (diff > Math.PI) diff -= Math.PI*2;
    while (diff < -Math.PI) diff += Math.PI*2;
    car.yaw += Math.max(-2.2*dt, Math.min(2.2*dt, diff));
    car.speed = Math.min(car.maxSpeed*0.85, car.speed + 35*dt);
    // avoid wall
    const ax = car.pos.x + Math.sin(car.yaw)*6, az = car.pos.z + Math.cos(car.yaw)*6;
    const c = World.collide(ax, az, car.radius);
    if (c.x !== ax || c.z !== az) car.yaw += 0.6*(Math.random()<.5?1:-1);
    car.integrate(dt);
    for (const w of car.wheels) w.rotation.x += car.speed*dt*0.6;
    // flashing lightbar
    if (car.bar) car.bar.material.color.setHex((Math.floor(Date.now()/200)%2) ? 0xff3b30 : 0x3b6bff);
  },

  checkRunOver() {
    const movers = this.driving ? [this.currentCar, ...this.cars, ...this.police] : [...this.cars, ...this.police];
    for (const car of movers) {
      if (Math.abs(car.speed) < 6) continue;
      for (const ped of this.peds) {
        if (ped.dead) continue;
        const dx = ped.pos.x - car.pos.x, dz = ped.pos.z - car.pos.z;
        if (dx*dx + dz*dz < (car.radius+ped.radius)*(car.radius+ped.radius)) {
          ped.kill();
          if (car === this.currentCar) { this.addWanted(1); this.cash += 5; }
        }
      }
    }
  },

  updateCamera(dt) {
    let target;
    if (this.driving) {
      const car = this.currentCar;
      // auto-follow behind car, but mouse can still orbit
      let diff = car.yaw - this.camYaw;
      while (diff > Math.PI) diff -= Math.PI*2;
      while (diff < -Math.PI) diff += Math.PI*2;
      this.camYaw += diff * Math.min(1, dt*3);
      target = new THREE.Vector3(car.pos.x, car.pos.y + 3, car.pos.z);
      this._dist = 16;
    } else {
      target = new THREE.Vector3(this.player.pos.x, this.player.pos.y + 3, this.player.pos.z);
      this._dist = 11;
    }
    const cp = Math.max(0.05, this.camPitch);
    const fwd = new THREE.Vector3(
      Math.sin(this.camYaw)*Math.cos(cp),
      -Math.sin(cp),
      Math.cos(this.camYaw)*Math.cos(cp)
    );
    const camPos = target.clone().sub(fwd.multiplyScalar(this._dist));
    if (camPos.y < 1.5) camPos.y = 1.5;
    this.camera.position.lerp(camPos, Math.min(1, dt*8));
    this.camera.lookAt(target);

    // move sun + shadow frustum to follow player
    const px = this.player.pos.x, pz = this.player.pos.z;
    this.sun.position.set(px + 60, 120, pz + 40);
    this.sun.target.position.set(px, 0, pz);
  },

  updateHUD() {
    document.getElementById('hp').style.width = Math.max(0, this.hp) + '%';
    document.getElementById('cash-val').textContent = this.cash.toLocaleString();
    let stars = '';
    for (let i = 0; i < 5; i++) stars += `<span class="${i<this.wanted?'on':''}">★</span>`;
    document.getElementById('stars').innerHTML = stars;
    const modeEl = document.getElementById('mode');
    if (!modeEl.dataset.flash) modeEl.textContent = this.driving ? '🚗 驾驶' : '🚶 步行';
    const sp = document.getElementById('speed');
    if (this.driving) {
      sp.style.display = 'block';
      document.getElementById('speed-val').textContent = Math.round(this.currentCar.speedKmh);
    } else sp.style.display = 'none';
  },

  onResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }
};

window.addEventListener('DOMContentLoaded', () => {
  if (typeof THREE === 'undefined') {
    document.getElementById('loaderr').textContent =
      '⚠ 无法加载 Three.js（可能离线）。请联网后刷新，或把 three.min.js 放到本目录。';
    return;
  }
  Game.init();
});
