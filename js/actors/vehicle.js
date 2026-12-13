// ================= VEHICLES =================
// Bodies are extruded side profiles with wheel arches and bevelled edges, a glass greenhouse,
// clear-coated paint, emissive head/tail lights, night light cones. Physics is a bicycle model
// with slip angles and saturating tyre forces (drift, handbrake turns, power oversteer), gearbox
// RPM, ramps/airtime, body roll and pitch, collision damage, smoke, fire and explosions.

const VEHICLE_TYPES = {
  sedan:  { name: 'Cavalier',  L: 4.6, W: 1.82, c: 0.22, wr: 0.33, wb: 2.7,  hf: 0.8,  H: 0.96, hr: 0.94, cowl: 0.72, roofF: 0.2,  roofR: -0.95, roofY: 1.42, deck: -1.55, maxSpeed: 52, accel: 9.5,  grip: 1.12, mass: 1350 },
  sport:  { name: 'Stallion',  L: 4.4, W: 1.9,  c: 0.14, wr: 0.34, wb: 2.56, hf: 0.64, H: 0.8,  hr: 0.84, cowl: 0.5,  roofF: -0.3, roofR: -1.05, roofY: 1.18, deck: -1.9,  maxSpeed: 68, accel: 14,   grip: 1.3,  mass: 1250, rwd: true },
  muscle: { name: 'Vigilante', L: 4.9, W: 1.88, c: 0.2,  wr: 0.34, wb: 2.85, hf: 0.86, H: 0.94, hr: 0.92, cowl: 0.55, roofF: 0.05, roofR: -0.95, roofY: 1.33, deck: -1.5,  maxSpeed: 60, accel: 12.5, grip: 1.05, mass: 1500, rwd: true },
  suv:    { name: 'Everglade', L: 4.8, W: 1.96, c: 0.36, wr: 0.4,  wb: 2.85, hf: 1.08, H: 1.22, hr: 1.2,  cowl: 0.95, roofF: 0.4,  roofR: -2.05, roofY: 1.86, deck: -2.25, maxSpeed: 48, accel: 9,    grip: 1.02, mass: 2100 },
  van:    { name: 'Surfrider', L: 5.0, W: 2.0,  c: 0.3,  wr: 0.36, wb: 3.0,  hf: 1.0,  H: 1.15, hr: 1.2,  cowl: 1.55, roofF: 1.1,  roofR: -2.42, roofY: 2.15, deck: -2.48, maxSpeed: 42, accel: 7.5,  grip: 0.95, mass: 2300 },
  police: { name: 'Interceptor', L: 4.7, W: 1.86, c: 0.2, wr: 0.34, wb: 2.75, hf: 0.82, H: 0.98, hr: 0.95, cowl: 0.72, roofF: 0.2, roofR: -0.95, roofY: 1.43, deck: -1.55, maxSpeed: 64, accel: 13, grip: 1.25, mass: 1500 },
  taxi:   { name: 'Cabbie',    L: 4.6, W: 1.82, c: 0.22, wr: 0.33, wb: 2.7,  hf: 0.8,  H: 0.96, hr: 0.94, cowl: 0.72, roofF: 0.2,  roofR: -0.95, roofY: 1.42, deck: -1.55, maxSpeed: 50, accel: 9.5,  grip: 1.1,  mass: 1350 }
};
const CAR_COLORS = [0xe86a92, 0x2ec4b6, 0xf5f0e8, 0x1d1f2b, 0xffbf69, 0x9d8df1, 0x3a86ff, 0xb81d3a, 0x8ecae6, 0x5f0f40, 0xc0c4c8, 0x0b6e4f, 0xf28482];

const VehicleKit = {
  geoCache: {},
  mats: null,
  shared() {
    if (this.mats) return this.mats;
    const m = this.mats = {
      glass: new THREE.MeshStandardMaterial({ color: U.C(0x0c1218), metalness: 0.9, roughness: 0.06, envMapIntensity: 1.3 }),
      trim: new THREE.MeshStandardMaterial({ color: U.C(0x16171a), roughness: 0.55, metalness: 0.3 }),
      chrome: new THREE.MeshStandardMaterial({ color: U.C(0xdfe3e8), roughness: 0.12, metalness: 1.0 }),
      tire: new THREE.MeshStandardMaterial({ color: U.C(0x1a1a1c), roughness: 0.92 }),
      rim: new THREE.MeshStandardMaterial({ color: U.C(0xc9ccd2), roughness: 0.22, metalness: 0.95 }),
      head: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff1d6, roughness: 0.1 }),
      cone: new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0, side: THREE.DoubleSide }),
      burnt: new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.95 })
    };
    if (typeof Env !== 'undefined' && Env.night) Env.night(m.head, 9, 1.5);
    return m;
  },
  profile(t) {
    const R = t.wr + 0.07, pts = [];
    const L = t.L, c = t.c, wb = t.wb;
    pts.push([-L / 2 + 0.06, c + 0.12], [-L / 2 + 0.25, c]);
    const arch = (cz) => { for (let i = 0; i <= 10; i++) { const a = Math.PI - i / 10 * Math.PI; pts.push([cz + Math.cos(a) * R, t.wr + Math.sin(a) * R]); } };
    pts.push([-wb / 2 - R, c]); arch(-wb / 2); pts.push([-wb / 2 + R, c]);
    pts.push([wb / 2 - R, c]); arch(wb / 2); pts.push([wb / 2 + R, c]);
    pts.push([L / 2 - 0.2, c], [L / 2 - 0.02, c + 0.14], [L / 2, t.hf - 0.12], [L / 2 - 0.1, t.hf]);
    pts.push([t.cowl + 0.2, t.H - 0.02], [t.cowl, t.H]);
    pts.push([t.deck, t.H], [-L / 2 + 0.25, t.hr], [-L / 2, t.hr - 0.12]);
    return pts;
  },
  extrude(pts, width, bevel, curveSeg = 4) {
    const shape = new THREE.Shape();
    pts.forEach((p, i) => { if (i) shape.lineTo(-p[0], p[1]); else shape.moveTo(-p[0], p[1]); });
    shape.closePath();
    const g = new THREE.ExtrudeGeometry(shape, { depth: width - bevel * 2, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: curveSeg, steps: 1 });
    g.rotateY(Math.PI / 2);
    g.translate(-(width - bevel * 2) / 2, 0, 0);
    g.computeVertexNormals();
    return g;
  },
  geos(type) {
    if (this.geoCache[type]) return this.geoCache[type];
    const t = VEHICLE_TYPES[type];
    const body = this.extrude(this.profile(t), t.W - 0.06, 0.07);
    // greenhouse (glass) and roof skin
    const gl = [[t.cowl - 0.04, t.H - 0.02], [t.roofF, t.roofY - 0.05], [t.roofR, t.roofY - 0.05], [t.deck + 0.02, t.H - 0.02]];
    const glass = this.extrude(gl, t.W - 0.26, 0.05);
    const roof = this.extrude([[t.roofF + 0.06, t.roofY - 0.08], [t.roofF + 0.02, t.roofY + 0.02], [t.roofR - 0.02, t.roofY + 0.02], [t.roofR - 0.08, t.roofY - 0.08]], t.W - 0.2, 0.04);
    // pillars: A, B, C in body colour
    const pill = [];
    const bz = (t.roofF + t.roofR) / 2;
    for (const sx of [-1, 1]) {
      const x = sx * (t.W / 2 - 0.14);
      const ap = (z0, y0, z1, y1, w) => {
        const len = Math.hypot(z1 - z0, y1 - y0), g = new THREE.BoxGeometry(0.06, len, w);
        const m = new THREE.Matrix4().makeRotationX(Math.atan2(z1 - z0, y1 - y0)).setPosition(x, (y0 + y1) / 2, (z0 + z1) / 2);
        pill.push({ geo: g, matrix: m });
      };
      ap(t.cowl - 0.04, t.H, t.roofF, t.roofY, 0.09); ap(bz, t.H, bz, t.roofY, 0.12); ap(t.deck + 0.02, t.H, t.roofR, t.roofY, 0.16);
    }
    const pillars = mergeGeometries(pill);
    const tire = new THREE.CylinderGeometry(t.wr, t.wr, 0.27, 22, 1).rotateZ(Math.PI / 2);
    const rimParts = [{ geo: new THREE.CylinderGeometry(t.wr * 0.66, t.wr * 0.66, 0.28, 18).rotateZ(Math.PI / 2) }];
    for (let i = 0; i < 5; i++) rimParts.push({ geo: new THREE.BoxGeometry(0.05, t.wr * 1.15, 0.07), matrix: new THREE.Matrix4().makeRotationX(i / 5 * Math.PI * 2).setPosition(0.145, 0, 0) });
    const rim = mergeGeometries(rimParts);
    return (this.geoCache[type] = { body, glass, roof, pillars, tire, rim });
  },
  coneGeo() {
    if (this._cone) return this._cone;
    const g = new THREE.ConeGeometry(2.6, 14, 18, 4, true);
    g.translate(0, -7, 0); g.rotateX(-Math.PI / 2);      // apex at origin, opening toward +Z
    const col = [], p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const k = Math.pow(1 - U.clamp(p.getZ(i) / 14, 0, 1), 2) * 0.22; col.push(k, k * 0.95, k * 0.85); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    return (this._cone = g);
  }
};

class Vehicle {
  constructor(scene, x, z, yaw = 0, color, type) {
    this.type = type || (color === undefined ? U.pick(['sedan', 'sedan', 'sedan', 'suv', 'suv', 'sport', 'muscle', 'van', 'taxi']) : 'sport');
    const t = this.spec = VEHICLE_TYPES[this.type];
    if (this.type === 'taxi') color = 0xf6c445;
    if (this.type === 'police') color = 0x101317;
    color = color !== undefined ? color : U.pick(CAR_COLORS);
    this.color = color;
    this.scene = scene;
    this.buildModel(color);
    scene.add(this.mesh);

    this.pos = new THREE.Vector3(x, 0, z);
    this.yaw = yaw;
    this.speed = 0;            // longitudinal (forward) m/s
    this.vlat = 0;             // lateral (left) m/s
    this.yawRate = 0;
    this.steer = 0;
    this.vy = 0; this.airborne = false;
    this.maxSpeed = t.maxSpeed;
    this.radius = Math.max(2.2, t.L * 0.5);
    this.halfW = t.W / 2; this.halfL = t.L / 2;
    this.occupied = false;
    this.health = 100; this.destroyed = false;
    this.rpm = 0; this.gear = 1; this.slip = 0; this.braking = false;
    this.pitch = 0; this.roll = 0; this.pitchV = 0; this.rollV = 0; this.prevSpeed = 0; this.prevLat = 0;
    this.lightsOn = false;
    this.pos.y = World.groundAt ? World.groundAt(x, z) : 0;
    this.updateTransform();
  }

  buildModel(color) {
    const t = this.spec, G = VehicleKit.geos(this.type), M = VehicleKit.shared();
    this.mesh = new THREE.Group();
    this.body = new THREE.Group(); this.mesh.add(this.body);   // body pivot for roll/pitch
    this.paint = new THREE.MeshPhysicalMaterial({ color: U.C(color), metalness: 0.5, roughness: 0.34, clearcoat: 1.0, clearcoatRoughness: 0.07, envMapIntensity: 1.1 });
    const add = (geo, mat, parent = this.body, shadow = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = shadow; m.receiveShadow = true; parent.add(m); return m; };
    this.bodyMesh = add(G.body, this.paint);
    add(G.glass, M.glass);
    add(G.roof, this.paint);
    add(G.pillars, this.paint);
    // trim: bumpers, grille, mirrors, sills, plates, exhaust
    const trim = [], chrome = [];
    const bx = (w, h, d, x, y, z) => ({ geo: new THREE.BoxGeometry(w, h, d), matrix: new THREE.Matrix4().makeTranslation(x, y, z) });
    trim.push(bx(t.W + 0.02, 0.16, 0.22, 0, t.c + 0.16, t.L / 2 - 0.05), bx(t.W + 0.02, 0.16, 0.22, 0, t.c + 0.16, -t.L / 2 + 0.05));
    trim.push(bx(t.W * 0.5, 0.14, 0.06, 0, t.hf - 0.24, t.L / 2 + 0.01));                 // grille
    trim.push(bx(0.05, 0.08, t.wb - t.wr * 2 - 0.2, t.W / 2 + 0.01, t.c + 0.08, 0), bx(0.05, 0.08, t.wb - t.wr * 2 - 0.2, -t.W / 2 - 0.01, t.c + 0.08, 0));
    for (const s of [-1, 1]) trim.push(bx(0.22, 0.1, 0.12, s * (t.W / 2 + 0.08), t.H + 0.1, t.cowl - 0.15));
    chrome.push(bx(0.42, 0.11, 0.02, 0, t.c + 0.3, -t.L / 2 - 0.02), bx(0.42, 0.11, 0.02, 0, t.c + 0.3, t.L / 2 + 0.02));
    chrome.push({ geo: new THREE.CylinderGeometry(0.045, 0.045, 0.2, 8).rotateX(Math.PI / 2), matrix: new THREE.Matrix4().makeTranslation(t.W * 0.3, t.c + 0.08, -t.L / 2 - 0.05) });
    add(mergeGeometries(trim), M.trim);
    add(mergeGeometries(chrome), M.chrome, this.body, false);
    // lights
    const hl = [], tl = [];
    for (const s of [-1, 1]) {
      hl.push(bx(0.36, 0.1, 0.05, s * (t.W / 2 - 0.3), t.hf - 0.1, t.L / 2 - 0.02));
      tl.push(bx(0.42, 0.11, 0.05, s * (t.W / 2 - 0.28), t.hr - 0.12, -t.L / 2 - 0.0));
    }
    this.headMesh = add(mergeGeometries(hl), M.head, this.body, false);
    this.tailMat = new THREE.MeshStandardMaterial({ color: 0x400000, emissive: 0xff1a2a, emissiveIntensity: 0.6, roughness: 0.3 });
    this.tailMesh = add(mergeGeometries(tl), this.tailMat, this.body, false);
    // night beams
    this.cones = [];
    for (const s of [-1, 1]) {
      const c = new THREE.Mesh(VehicleKit.coneGeo(), M.cone);
      c.position.set(s * (t.W / 2 - 0.3), t.hf - 0.1, t.L / 2); c.rotation.x = 0.06; c.renderOrder = 3; c.frustumCulled = false;
      this.body.add(c); this.cones.push(c);
    }
    // police two-tone doors + light bar
    if (this.type === 'police') {
      const white = new THREE.MeshPhysicalMaterial({ color: 0xf2f2f2, metalness: 0.3, roughness: 0.35, clearcoat: 1 });
      for (const s of [-1, 1]) { const d = add(new THREE.BoxGeometry(0.02, t.H - t.c - 0.28, t.wb - t.wr * 2 - 0.15), white); d.position.set(s * (t.W / 2 + 0.005), (t.H + t.c) / 2 + 0.06, 0.05); }
      this.barRed = new THREE.MeshStandardMaterial({ color: 0x330000, emissive: 0xff1030, emissiveIntensity: 0 });
      this.barBlue = new THREE.MeshStandardMaterial({ color: 0x000a33, emissive: 0x1050ff, emissiveIntensity: 0 });
      const r = add(new THREE.BoxGeometry(0.55, 0.12, 0.28), this.barRed); r.position.set(0.3, t.roofY + 0.09, t.roofF - 0.5);
      const b = add(new THREE.BoxGeometry(0.55, 0.12, 0.28), this.barBlue); b.position.set(-0.3, t.roofY + 0.09, t.roofF - 0.5);
      add(new THREE.BoxGeometry(1.25, 0.05, 0.32), M.chrome).position.set(0, t.roofY + 0.03, t.roofF - 0.5);
      this.isPolice = true; this.bar = r;
    }
    if (this.type === 'taxi') {
      const signMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffd66b, emissiveIntensity: 1 });
      if (Env.night) Env.night(signMat, 3, 0.3);
      add(new THREE.BoxGeometry(0.7, 0.2, 0.26), signMat).position.set(0, t.roofY + 0.12, (t.roofF + t.roofR) / 2);
      // checker stripe
      const chk = add(new THREE.BoxGeometry(t.W + 0.01, 0.07, t.L * 0.55), M.trim); chk.position.set(0, t.H - 0.12, -0.1);
    }
    // wheels: steer pivot -> spin child
    this.wheels = []; this.wheelPivots = [];
    const wx = t.W / 2 - 0.16, wz = t.wb / 2;
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const pivot = new THREE.Group(); pivot.position.set(sx * wx, t.wr, sz * wz);
      const spin = new THREE.Group(); pivot.add(spin);
      const tire = new THREE.Mesh(G.tire, M.tire); tire.castShadow = true;
      const rim = new THREE.Mesh(G.rim, M.rim); rim.scale.x = sx;
      spin.add(tire, rim);
      this.mesh.add(pivot); this.wheels.push(spin); this.wheelPivots.push(pivot);
    }
    this.mesh.traverse(o => { o.userData.vehicle = this; });
  }

  updateTransform() {
    this.mesh.position.copy(this.pos);
    this.mesh.rotation.set(0, this.yaw, 0);
    this.body.rotation.set(this.pitch, 0, this.roll);
  }

  get speedKmh() { return Math.abs(this.speed) * 3.6; }
  get forward() { return new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
  velocity(out = new THREE.Vector3()) {
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    // left = (cos, -sin)
    return out.set(s * this.speed + c * this.vlat, this.vy, c * this.speed - s * this.vlat);
  }
  setVelocity(vx, vz) {
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    this.speed = vx * s + vz * c; this.vlat = vx * c - vz * s;
  }

  // ctrl: {throttle:-1..1, steer:-1..1 (+right), handbrake:bool}
  drive(dt, ctrl) {
    if (this.destroyed) ctrl = { throttle: 0, steer: 0, handbrake: true };
    const steps = 2, h = dt / steps;
    for (let i = 0; i < steps; i++) this.physics(h, ctrl);
    this.afterPhysics(dt, ctrl);
  }

  physics(dt, ctrl) {
    const t = this.spec, m = t.mass, g = 9.81;
    const a = t.wb * 0.48, b = t.wb * 0.52, Iz = m * (a * a + b * b) * 0.5;
    const vx = this.speed, ax = Math.abs(vx);
    // steering: lock shrinks with speed for stability
    const lock = 0.62 / (1 + ax * 0.045);
    const target = -U.clamp(ctrl.steer || 0, -1, 1) * lock;
    this.steer += (target - this.steer) * U.damp(ctrl.steer ? 7 : 9, dt);

    // longitudinal
    let fx = 0; this.braking = false;
    const thr = ctrl.throttle || 0;
    if (!this.airborne) {
      if (thr > 0) {
        if (vx < -0.5) { fx = t.accel * 2.2; this.braking = true; }
        else fx = t.accel * thr * (1 - Math.pow(U.clamp(vx / t.maxSpeed, 0, 1), 2.2)) * (vx < 8 ? 1.25 : 1);
      } else if (thr < 0) {
        if (vx > 0.5) { fx = -t.accel * 2.6; this.braking = true; }
        else fx = -t.accel * 0.55 * (vx > -t.maxSpeed * 0.3 ? 1 : 0);
      } else fx = -Math.sign(vx) * Math.min(ax / dt, 1.4);         // engine braking / rolling
      if (ctrl.handbrake) fx -= Math.sign(vx) * Math.min(ax / dt, 6);
    }
    fx -= 0.00042 * vx * ax * 9;                                       // aero drag
    this.speed += fx * dt;

    if (this.airborne) { this.yawRate *= 0.995; return; }
    // lateral: slip angles + saturating tyre curve
    const vref = Math.max(ax, 2.5);
    const sgn = vx >= 0 ? 1 : -1;
    const alphaF = Math.atan2(this.vlat + a * this.yawRate, vref) - this.steer * sgn;
    const alphaR = Math.atan2(this.vlat - b * this.yawRate, vref);
    const NF = m * g * b / t.wb, NR = m * g * a / t.wb;
    let muR = t.grip, muF = t.grip * 1.02;
    if (ctrl.handbrake) muR *= 0.32;
    if (t.rwd && thr > 0.5 && ax < 25) muR *= 0.86;                    // power oversteer
    const curve = (al) => Math.sin(1.35 * Math.atan(al * 9));
    const FyF = -muF * NF * curve(alphaF), FyR = -muR * NR * curve(alphaR);
    this.vlat += ((FyF * Math.cos(this.steer) + FyR) / m - vx * this.yawRate) * dt;
    this.yawRate += ((a * FyF * Math.cos(this.steer) - b * FyR) / Iz) * dt;
    if (ax < 1.5) { this.vlat *= 1 - U.damp(6, dt); this.yawRate *= 1 - U.damp(5, dt); }
    this.slip = Math.max(Math.abs(alphaR), ctrl.handbrake && ax > 6 ? 0.3 : 0) * (ax > 4 ? 1 : 0);
    this.lastAlphaR = alphaR;
  }

  afterPhysics(dt, ctrl) {
    this.yaw += this.yawRate * dt;
    const v = this.velocity(this._v || (this._v = new THREE.Vector3()));
    let nx = this.pos.x + v.x * dt, nz = this.pos.z + v.z * dt;
    // collide with buildings using front and rear circles
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw), off = this.halfL - this.halfW;
    let impact = 0;
    for (const k of [off, -off, 0]) {
      const px = nx + s * k, pz = nz + c * k;
      const r = World.collide(px, pz, this.halfW + 0.05, this.pos.y + 0.3);
      if (r.hit) {
        nx += r.x - px; nz += r.z - pz;
        if (r.nx || r.nz) {
          const vn = v.x * r.nx + v.z * r.nz;
          if (vn < 0) { impact = Math.max(impact, -vn); v.x -= (1.35) * vn * r.nx; v.z -= (1.35) * vn * r.nz; }
        }
      }
    }
    if (impact > 0) {
      this.setVelocity(v.x * 0.82, v.z * 0.82);
      this.yawRate *= 0.6;
      this.onImpact(impact);
    }
    this.pos.x = nx; this.pos.z = nz;
    // vertical: ground, ramps, airtime
    const gy = World.groundAt(this.pos.x, this.pos.z);
    if (this.airborne) {
      this.vy -= 22 * dt; this.pos.y += this.vy * dt;
      if (this.pos.y <= gy) { const hard = -this.vy; this.pos.y = gy; this.vy = 0; this.airborne = false; this.pitchV -= hard * 0.04; if (hard > 9) this.onImpact(hard * 0.35); }
    } else {
      const rise = (gy - this.pos.y) / Math.max(dt, 1e-4);
      if (gy < this.pos.y - 0.25 && Math.abs(this.speed) > 6) { this.airborne = true; this.vy = Math.max(this.lastRise || 0, 0) * 0.9; this.airTime = 0; }
      else { this.pos.y = gy; this.lastRise = U.clamp(rise, -30, 30); }
    }
    if (this.airborne) this.airTime = (this.airTime || 0) + dt;
    // drowning
    if (World.inWater(this.pos.x, this.pos.y) && !this.sunk) { this.sunk = true; this.health = 0; this.destroyed = true; }
    if (this.sunk) { this.pos.y = Math.max(this.pos.y - dt * 0.6, -1.6); this.speed *= 0.95; this.vlat *= 0.95; }

    // suspension visuals: pitch under accel/brake, roll in corners
    const accel = (this.speed - this.prevSpeed) / Math.max(dt, 1e-4); this.prevSpeed = this.speed;
    const latAcc = this.speed * this.yawRate;
    const tp = U.clamp(-accel * 0.006, -0.06, 0.06) + (this.airborne ? -U.clamp(this.vy * 0.01, -0.15, 0.15) : 0);
    const tr = U.clamp(latAcc * 0.0085, -0.08, 0.08);
    this.pitchV += ((tp - this.pitch) * 120 - this.pitchV * 14) * dt; this.pitch += this.pitchV * dt;
    this.rollV += ((tr - this.roll) * 110 - this.rollV * 12) * dt; this.roll += this.rollV * dt;

    // wheels + gearbox
    const wr = this.spec.wr;
    for (const w of this.wheels) w.rotation.x += this.speed * dt / wr;
    this.wheelPivots[2].rotation.y = this.wheelPivots[3].rotation.y = this.steer;
    const ratio = Math.abs(this.speed) / this.maxSpeed;
    const gears = [0, 0.18, 0.34, 0.52, 0.72, 1.01];
    let g = 1; while (g < 5 && ratio > gears[g]) g++;
    this.gear = this.speed < -0.5 ? -1 : g;
    const lo = gears[g - 1], hi = gears[g];
    const target = U.clamp((ratio - lo) / (hi - lo), 0, 1) * 0.75 + 0.2 + (ctrl.throttle > 0 ? 0.05 : 0);
    this.rpm += (target - this.rpm) * U.damp(10, dt);
    this.updateLights(ctrl);
    this.updateTransform();
  }

  onImpact(speed) {
    if (speed < 2) return;
    const dmg = Math.max(0, speed - 3) * (this.type === 'police' ? 1.1 : 1.6);
    this.damage(dmg);
    if (this.onCrash) this.onCrash(this, speed);
    else if (typeof Game !== 'undefined' && Game.onCrash) Game.onCrash(this, speed);
  }
  damage(n) {
    if (this.destroyed) return;
    this.health -= n;
    if (this.health <= 0) { this.health = 0; this.explode(); }
  }
  explode() {
    if (this.destroyed && this.burnt) return;
    this.destroyed = true; this.burnt = true;
    this.paint.color.setHex(0x111111); this.paint.roughness = 0.9; this.paint.clearcoat = 0; this.paint.metalness = 0.2;
    this.headMesh.visible = false; this.tailMat.emissiveIntensity = 0;
    if (this.barRed) { this.barRed.emissiveIntensity = 0; this.barBlue.emissiveIntensity = 0; }
    this.vy = 7; this.airborne = true; this.speed *= 0.3;
    if (typeof Game !== 'undefined' && Game.onExplosion) Game.onExplosion(this.pos.clone(), this);
  }

  updateLights(ctrl) {
    const night = typeof Env !== 'undefined' ? Env.lights : 0;
    const on = !this.destroyed && (this.occupied || this.ai || this.isPolice) && night > 0.25;
    this.tailMat.emissiveIntensity = this.destroyed ? 0 : (this.braking || (ctrl && ctrl.throttle < 0 && this.speed > 0.5) ? 5 : (on ? 1.8 : 0.35));
    this.headMesh.visible = !this.destroyed;
    for (const c of this.cones) c.visible = on;
    if (this.isPolice && this.sirenOn && !this.destroyed) {
      const t = performance.now() / 1000, ph = Math.floor(t * 8) % 4;
      this.barRed.emissiveIntensity = ph < 2 && (ph % 2 === 0) ? 14 : 0.2;
      this.barBlue.emissiveIntensity = ph >= 2 && (ph % 2 === 0) ? 14 : 0.2;
    }
  }

  // Kinematic integration for AI traffic: follow heading at this.speed (no tyre model).
  integrate(dt) {
    this.vlat = 0; this.yawRate = 0;
    const nx = this.pos.x + Math.sin(this.yaw) * this.speed * dt, nz = this.pos.z + Math.cos(this.yaw) * this.speed * dt;
    const c = World.collide(nx, nz, this.halfW, this.pos.y + 0.3);
    if (c.hit) this.speed *= 0.25;
    this.pos.x = c.x; this.pos.z = c.z;
    this.pos.y = World.groundAt(this.pos.x, this.pos.z);
    for (const w of this.wheels) w.rotation.x += this.speed * dt / this.spec.wr;
    this.pitch *= 0.9; this.roll *= 0.9;
    this.updateLights(null);
    this.updateTransform();
  }

  dispose() {
    this.scene.remove(this.mesh);
    this.paint.dispose(); this.tailMat.dispose();
  }
}

// Resolve overlaps between two cars (two circles each) with an impulse exchange.
function collideCars(A, B) {
  const ra = A.halfW + 0.1, rb = B.halfW + 0.1, oa = A.halfL - A.halfW, ob = B.halfL - B.halfW;
  const sa = Math.sin(A.yaw), ca = Math.cos(A.yaw), sb = Math.sin(B.yaw), cb = Math.cos(B.yaw);
  let hit = null, best = 0;
  for (const ka of [oa, 0, -oa]) for (const kb of [ob, 0, -ob]) {
    const ax = A.pos.x + sa * ka, az = A.pos.z + ca * ka, bx = B.pos.x + sb * kb, bz = B.pos.z + cb * kb;
    const dx = bx - ax, dz = bz - az, d = Math.hypot(dx, dz), pen = ra + rb - d;
    if (pen > best && d > 1e-4) { best = pen; hit = { nx: dx / d, nz: dz / d, pen }; }
  }
  if (!hit) return 0;
  const ma = A.spec.mass, mb = B.spec.mass, tot = ma + mb;
  // positional correction
  A.pos.x -= hit.nx * hit.pen * mb / tot; A.pos.z -= hit.nz * hit.pen * mb / tot;
  B.pos.x += hit.nx * hit.pen * ma / tot; B.pos.z += hit.nz * hit.pen * ma / tot;
  const va = A.velocity(), vb = B.velocity();
  const rel = (vb.x - va.x) * hit.nx + (vb.z - va.z) * hit.nz;
  if (rel >= 0) return 0;
  const j = -(1.3) * rel / (1 / ma + 1 / mb);
  va.x -= j / ma * hit.nx; va.z -= j / ma * hit.nz; vb.x += j / mb * hit.nx; vb.z += j / mb * hit.nz;
  A.setVelocity(va.x, va.z); B.setVelocity(vb.x, vb.z);
  A.yawRate += (Math.random() - 0.5) * -rel * 0.08; B.yawRate += (Math.random() - 0.5) * -rel * 0.08;
  A.updateTransform(); B.updateTransform();
  return -rel;
}
