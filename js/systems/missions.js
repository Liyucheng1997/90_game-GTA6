// ================= MISSIONS, PICKUPS, STUNTS =================
// A three-chapter original story played through GTA-style start markers, timed objectives,
// target blips with GPS routing, pass/fail cards and cash rewards. Plus health/armour/ammo
// pickups and insane-stunt bonuses. Progress is saved to localStorage.

const Missions = {
  index: 0, active: null, stage: 0, time: 0, data: {}, markers: [], completed: 0,
  get list() { return MISSION_LIST; },

  init(game) {
    this.game = game; this.markers = [];
    this.markerMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.6, 0.3), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    this.targetMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.4, 2.0, 1.8), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const geo = new THREE.CylinderGeometry(1, 1, 1, 40, 1, true); geo.translate(0, 0.5, 0);
    // vertical gradient so the cylinder fades upward
    const col = []; const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 - p.getY(i); col.push(k, k, k); }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    this.markerMat.vertexColors = this.targetMat.vertexColors = true;
    this.startMarker = new THREE.Mesh(geo, this.markerMat); this.startMarker.scale.set(1.6, 2.2, 1.6); this.startMarker.renderOrder = 4;
    this.targetMarker = new THREE.Mesh(geo, this.targetMat); this.targetMarker.scale.set(3, 3, 3); this.targetMarker.renderOrder = 4;
    game.scene.add(this.startMarker, this.targetMarker);
    this.target = null;           // {x,z} current objective location for blips + GPS
    Pickups.init(game);
  },

  get next() { return this.list[this.index] || null; },

  objective(text, target, color) { this.text = text; this.target = target ? { x: target.x, z: target.z, color: color || 'mission' } : null; if (this.game.hud) this.game.hud.objective(text); },

  start(m) {
    this.active = m; this.stage = 0; this.time = 0; this.data = {};
    this.game.hud && this.game.hud.banner(m.title, m.subtitle, 'mission', 3.2);
    Sound.sting('start');
    m.start(this.game, this);
  },
  pass() {
    const m = this.active, g = this.game;
    g.cash += m.reward; this.completed++;
    this.active = null; this.index++; this.target = null;
    g.hud && g.hud.banner('任务完成', `MISSION PASSED · +$${m.reward.toLocaleString()}`, 'pass', 4.5);
    g.hud && g.hud.objective('');
    Sound.sting('pass');
    if (m.cleanup) m.cleanup(g, this);
    if (m.after) m.after(g, this);
    g.save();
  },
  fail(reason) {
    const m = this.active, g = this.game;
    if (!m) return;
    this.active = null; this.target = null;
    g.hud && g.hud.banner('任务失败', reason, 'fail', 4);
    g.hud && g.hud.objective('');
    Sound.sting('fail');
    if (m.cleanup) m.cleanup(g, this);
  },

  update(dt) {
    const g = this.game, p = g.focusPos(), t = g.elapsed;
    const m = this.active;
    if (m) {
      this.time += dt;
      const r = m.update(g, this, dt);
      if (r === 'pass') this.pass(); else if (r && r.fail) this.fail(r.fail);
    } else {
      const n = this.next;
      if (n) {
        const gp = n.giverPos(g);
        this.target = { x: gp.x, z: gp.z, color: 'giver' };
        this.text = n.hint;
        if (n.trigger ? n.trigger(g) : Math.hypot(p.x - gp.x, p.z - gp.z) < 3.2 && (!n.onFootOnly || !g.driving)) this.start(n);
      } else this.target = null;
    }
    // world markers
    const n = this.next;
    this.startMarker.visible = !this.active && !!n && !n.trigger;
    if (this.startMarker.visible) { const gp = n.giverPos(g); this.startMarker.position.set(gp.x, World.groundAt(gp.x, gp.z), gp.z); }
    this.targetMarker.visible = !!(this.active && this.target && this.target.color !== 'none');
    if (this.targetMarker.visible) this.targetMarker.position.set(this.target.x, World.groundAt(this.target.x, this.target.z) + Math.sin(t * 3) * 0.08, this.target.z);
    this.startMarker.rotation.y = this.targetMarker.rotation.y = t;
    Pickups.update(dt);
  },

  serialize() { return { index: this.index, completed: this.completed }; },
  restore(s) { if (s) { this.index = s.index || 0; this.completed = s.completed || 0; } }
};

// helper: distance on the XZ plane
const dxz = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

const MISSION_LIST = [
  {
    id: 'sunset', title: '01 · 落日急送', subtitle: 'SUNSET DELIVERY', reward: 750,
    hint: '按 F 驾驶身边那辆粉色 Stallion，开始故事。',
    giverPos: (g) => g.heroCar.pos,
    trigger: (g) => g.driving && g.currentCar === g.heroCar,
    destination: () => new THREE.Vector3(-World.half - 3, 0, World.half - 60),
    start(g, M) { M.data.limit = 120; M.objective('把 Stallion 开到北端的 OCEAN CLUB。别刮花漆面。', this.destination()); },
    update(g, M) {
      const dest = this.destination(), left = M.data.limit - M.time;
      M.objective(`把 Stallion 开到北端 OCEAN CLUB · ${Math.max(0, Math.ceil(left))} 秒`, dest);
      if (g.heroCar.destroyed) return { fail: 'Stallion 被毁了' };
      if (left <= 0) return { fail: '超时了，客户不等人' };
      if (g.driving && g.currentCar === g.heroCar && dxz(g.heroCar.pos, dest) < 8) {
        if (Police.wanted > 0) { M.objective('先甩掉警察，再交车。'); return null; }
        if (Math.abs(g.heroCar.speed) < 2) return 'pass';
        M.objective('在光圈里停稳。');
      }
      return null;
    },
    after(g) { g.hud && g.hud.help('新的委托出现在雷达上（黄色标记）。可以先到处逛逛：电台 R 键，地图 M 键。', 8); }
  },
  {
    id: 'chase', title: '02 · 海滩追逐', subtitle: 'BEACH CHASE', reward: 1500,
    hint: '到 OCEAN CLUB 门口（黄色光圈）接下一份委托。',
    giverPos: () => new THREE.Vector3(-World.half - 11, 0, World.half - 75),
    start(g, M) {
      // the thief's muscle car appears down the coast road and flees through town
      const car = new Vehicle(g.scene, -World.half - 2.1, World.half - 120, Math.PI, 0x5f0f40, 'muscle');
      Traffic.assign(car, { x: -World.half - 2.1, z: World.half - 120, dir: Math.PI, axis: 'z', line: 0, sgn: -1, lane: 2.1 });
      car.cruise = 24; car.reckless = true; car.health = 70; car.mission = true;
      Traffic.cars.push(car);
      M.data.car = car; M.stage = 0;
      g.hud && g.hud.help('瞄准：按住鼠标右键；射击：左键。撞击或射击都能让它报废。', 7);
    },
    update(g, M) {
      const car = M.data.car;
      if (M.stage === 0) {
        M.objective('有人偷走了俱乐部的货。追上那辆紫色 Vigilante，把它毁掉。', car.pos, 'enemy');
        if (car.destroyed) {
          M.stage = 1;
          const s = Math.sin(car.yaw), c = Math.cos(car.yaw);
          M.data.pkg = new THREE.Vector3(car.pos.x + c * 3, 0, car.pos.z - s * 3);
          Pickups.spawn('package', M.data.pkg.x, M.data.pkg.z, false);
        }
        if (dxz(car.pos, g.focusPos()) > 330) return { fail: '目标逃掉了' };
      } else if (M.stage === 1) {
        M.objective('货掉出来了。下车把它捡起来。', M.data.pkg);
        if (!Pickups.items.some(p => p.kind === 'package' && p.active)) { M.stage = 2; Police.add(1); }
      } else {
        const dest = this.giverPos();
        M.objective('把货送回 OCEAN CLUB。', dest);
        if (dxz(g.focusPos(), dest) < 4 && Police.wanted === 0) return 'pass';
        if (dxz(g.focusPos(), dest) < 4) M.objective('先甩掉警察。');
      }
      return null;
    },
    cleanup(g, M) { if (M.data.car) M.data.car.mission = false; Pickups.items.forEach(p => { if (p.kind === 'package') p.active = false; }); },
    after(g) { g.player.owned.smg = true; g.player.ammo.smg = 120; g.player.clip.smg = 30; g.hud && g.hud.help('解锁冲锋枪（按 2 / 滚轮切换）。下一份委托在市中心。', 7); }
  },
  {
    id: 'heist', title: '03 · 霓虹劫案', subtitle: 'NEON HEIST', reward: 5000,
    hint: '去市中心的海岸银行（黄色光圈）。',
    giverPos: () => { const b = World.blocks.find(k => k.type === 'downtown') || World.blocks[0]; return new THREE.Vector3(b.cx - World.BLOCK / 2 + 1.5, 0, b.cz); },
    onFootOnly: true,
    start(g, M) { M.stage = 0; const p = this.giverPos(); M.data.vault = new THREE.Vector3(p.x + 0.5, 0, p.z + 12); },
    update(g, M) {
      if (M.stage === 0) {
        M.objective('走到金库门口拿钱。', M.data.vault);
        if (dxz(g.player.pos, M.data.vault) < 2.2 && !g.driving) { M.stage = 1; Police.setLevel(3); g.cash += 0; Sound.sting('cash'); g.hud && g.hud.notify('拿到钱袋 · 警报响了！'); }
      } else if (M.stage === 1) {
        if (Police.wanted > 0) M.objective(`甩掉警察（${'★'.repeat(Police.wanted)}）。保持离开警察的视线。`, null);
        else { M.stage = 2; }
      } else {
        const dest = Safehouse.pos();
        M.objective('回海滨车库藏好钱。', dest);
        if (Police.wanted > 0) M.stage = 1;
        if (dxz(g.focusPos(), dest) < 4) return 'pass';
      }
      return null;
    },
    after(g) { g.hud && g.hud.help('故事暂告一段落。自由漫游：试试海滩和公园里的特技坡道，寻找医疗包和护甲。', 9); }
  }
];

const Safehouse = { pos: () => new THREE.Vector3(-World.half - 11, 0, -40) };

// ---------------- pickups ----------------
const Pickups = {
  items: [],
  init(game) {
    this.game = game; this.items = [];
    const B = World.blocks.filter(b => b.type === 'park');
    const spots = [
      ['health', B[0] ? B[0].cx + 6 : 0, B[0] ? B[0].cz + 6 : 0], ['armor', B[1] ? B[1].cx - 6 : 50, B[1] ? B[1].cz - 6 : 50],
      ['ammo', -World.half - 20, 0], ['health', -World.half - 20, 140], ['armor', World.half - 20, -World.half + 15], ['ammo', 10, World.half - 20]
    ];
    for (const [k, x, z] of spots) this.spawn(k, x, z, true);
  },
  icon(kind) {
    const g = new THREE.Group();
    const col = { health: 0x4ade80, armor: 0x60a5fa, ammo: 0xfbbf24, package: 0xf472b6 }[kind];
    const mat = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 1.6, roughness: 0.3 });
    if (kind === 'health') { g.add(new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.22, 0.22), mat)); g.add(new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.7, 0.22), mat)); }
    else if (kind === 'armor') { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.28, 0.55, 6), mat); g.add(m); }
    else if (kind === 'ammo') { for (const x of [-0.15, 0, 0.15]) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.45, 8), mat); m.position.x = x; g.add(m); } }
    else { g.add(new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.45, 0.45), mat)); }
    const halo = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.75, 24), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(1.8), transparent: true, opacity: 0.6, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
    halo.rotation.x = -Math.PI / 2; halo.position.y = -0.7; g.add(halo);
    return g;
  },
  spawn(kind, x, z, respawn) {
    const mesh = this.icon(kind);
    mesh.position.set(x, World.groundAt(x, z) + 1, z);
    this.game.scene.add(mesh);
    const it = { kind, x, z, mesh, active: true, respawn, timer: 0 };
    this.items.push(it);
    return it;
  },
  update(dt) {
    const g = this.game, p = g.player.pos;
    for (const it of this.items) {
      it.mesh.rotation.y += dt * 2; it.mesh.position.y = World.groundAt(it.x, it.z) + 1 + Math.sin(g.elapsed * 2 + it.x) * 0.12;
      if (!it.active) { it.mesh.visible = false; if (it.respawn) { it.timer -= dt; if (it.timer <= 0) it.active = true; } continue; }
      it.mesh.visible = true;
      if (g.driving && it.kind === 'package') continue;
      if (Math.hypot(p.x - it.x, p.z - it.z) < 1.6 && Math.abs(p.y + 1 - it.mesh.position.y) < 2.5) this.take(it);
    }
  },
  take(it) {
    const g = this.game, P = g.player;
    if (it.kind === 'health') { if (g.hp >= 100) return; g.hp = 100; g.hud && g.hud.notify('+ 生命值'); }
    if (it.kind === 'armor') { if (P.armor >= 100) return; P.armor = 100; g.hud && g.hud.notify('+ 护甲'); }
    if (it.kind === 'ammo') { P.ammo.pistol += 24; if (P.owned.smg) P.ammo.smg += 60; g.hud && g.hud.notify('+ 弹药'); }
    if (it.kind === 'package') g.hud && g.hud.notify('拿到货物');
    it.active = false; it.timer = 60;
    Sound.sting('pickup');
  }
};
