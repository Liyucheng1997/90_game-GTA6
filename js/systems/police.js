// ================= POLICE / WANTED SYSTEM =================
// Five-star wanted level with line-of-sight detection and a search phase (stars flash while
// unseen; stay out of sight long enough to escape). Units: pursuit cars that route along the
// road grid and ram, officers on foot who shoot and arrest, and a helicopter with a searchlight.

const Police = {
  wanted: 0, escape: 0, seen: false, cars: [], cops: [], heli: null, lastKnown: new THREE.Vector3(), busting: 0,
  get escapeNeed() { return 8 + this.wanted * 3; },

  init(game) { this.game = game; this.cars = []; this.cops = []; this.wanted = 0; this.escape = 0; },

  add(n) {
    const before = this.wanted;
    this.wanted = U.clamp(this.wanted + n, 0, 5);
    if (this.wanted > 0) { this.escape = 0; this.lastKnown.copy(this.game.focusPos()); }
    return this.wanted > before;
  },
  setLevel(n) { this.wanted = U.clamp(n, 0, 5); this.escape = 0; if (n > 0) this.lastKnown.copy(this.game.focusPos()); },

  clear(immediate = true) {
    this.wanted = 0; this.escape = 0; this.busting = 0;
    for (const c of this.cars) { c.sirenOn = false; c.updateLights(null); if (immediate && !c.occupied) c.dispose(); else c.ai = 'retreat'; }
    if (immediate) this.cars = this.cars.filter(c => c.occupied);
    for (const p of this.cops) { if (immediate) p.dispose(); }
    if (immediate) this.cops = [];
    if (this.heli) { this.game.scene.remove(this.heli.group); this.heli = null; }
  },

  spawnCar(focus) {
    for (let tries = 0; tries < 10; tries++) {
      const p = World.randomRoadPoint();
      const d = Math.hypot(p.x - focus.x, p.z - focus.z);
      if (d < 85 || d > 160) continue;
      const car = new Vehicle(this.game.scene, p.x, p.z, Math.atan2(focus.x - p.x, focus.z - p.z), undefined, 'police');
      car.ai = 'police'; car.sirenOn = true; car.stuck = 0; car.reverse = 0; car.deployed = false; car.node = null;
      car.onCrash = (c, s) => this.game.onCrash(c, s);
      this.cars.push(car);
      return car;
    }
    return null;
  },
  spawnCop(x, z) {
    const cop = new Ped(this.game.scene, 'cop');
    cop.pos.set(x, World.groundAt(x, z), z); cop.state = 'chase';
    this.cops.push(cop);
    return cop;
  },

  nearestNode(x, z) { return [World.nearestLine(x), World.nearestLine(z)]; },
  // next grid node toward the target
  routeNode(car, tx, tz) {
    const [nx, nz] = this.nearestNode(car.pos.x, car.pos.z), C = World.CELL;
    const cand = [[nx, nz], [nx + C, nz], [nx - C, nz], [nx, nz + C], [nx, nz - C]].filter(([x, z]) => x >= -World.half - 1 && x <= World.half + 1 && z >= -World.half - 1 && z <= World.half + 1);
    let best = cand[0], bd = Infinity;
    for (const c of cand) {
      if (U.dist2(c[0], c[1], car.pos.x, car.pos.z) < 100) continue;      // already here
      const d = Math.hypot(c[0] - tx, c[1] - tz) + Math.hypot(c[0] - car.pos.x, c[1] - car.pos.z) * 0.35;
      if (d < bd) { bd = d; best = c; }
    }
    return best;
  },

  driveCar(car, dt, target, ctx) {
    const dx = target.x - car.pos.x, dz = target.z - car.pos.z, d = Math.hypot(dx, dz);
    let tx = target.x, tz = target.z;
    const los = d < 80 && World.segmentHit(car.pos.x, 1.2, car.pos.z, target.x, 1.2, target.z) >= 1;
    if (!los) {
      if (!car.node || U.dist2(car.node[0], car.node[1], car.pos.x, car.pos.z) < 144) car.node = this.routeNode(car, target.x, target.z);
      tx = car.node[0]; tz = car.node[1];
    } else { car.node = null; if (ctx.targetVel) { tx += ctx.targetVel.x * 0.6; tz += ctx.targetVel.z * 0.6; } }
    const ang = U.wrap(Math.atan2(tx - car.pos.x, tz - car.pos.z) - car.yaw);
    let ctrl = { throttle: 1, steer: U.clamp(-ang * 2.4, -1, 1), handbrake: false };
    if (Math.abs(ang) > 1.1 && car.speed > 14) ctrl.throttle = -1;
    if (Math.abs(ang) > 1.6 && car.speed > 8) ctrl.handbrake = true;
    if (!ctx.playerDriving && d < 16) { ctrl = { throttle: car.speed > 1 ? -1 : 0, steer: 0, handbrake: car.speed < 4 }; }
    // unstick: reverse out when blocked
    if (car.reverse > 0) { car.reverse -= dt; ctrl = { throttle: -1, steer: car.revSteer, handbrake: false }; }
    else if (ctrl.throttle > 0 && Math.abs(car.speed) < 1.5) { car.stuck += dt; if (car.stuck > 1.3) { car.reverse = 1.2; car.revSteer = ang > 0 ? 1 : -1; car.stuck = 0; } }
    else car.stuck = 0;
    car.drive(dt, ctrl);
    return d;
  },

  update(dt, ctx) {
    const game = this.game, focus = ctx.focus;
    // spawn units for the current level
    const wantCars = [0, 1, 2, 3, 4, 5][this.wanted];
    const active = this.cars.filter(c => c.ai === 'police' && !c.destroyed);
    this.spawnCd = (this.spawnCd || 0) - dt;
    if (this.wanted > 0 && active.length < wantCars && this.spawnCd <= 0) { this.spawnCar(focus); this.spawnCd = 3.5 - this.wanted * 0.4; }
    if (this.wanted >= 3 && !this.heli) this.makeHeli(focus);
    if (this.wanted < 3 && this.heli) { game.scene.remove(this.heli.group); this.heli = null; }

    let seen = false;
    for (const car of this.cars) {
      if (car.occupied) continue;
      if (car.ai === 'police' && !car.destroyed) {
        const d = this.driveCar(car, dt, focus, ctx);
        if (d < 70 && World.segmentHit(car.pos.x, 1.4, car.pos.z, focus.x, 1.4, focus.z) >= 1) seen = true;
        if (!ctx.playerDriving && d < 22 && Math.abs(car.speed) < 3 && !car.deployed && this.wanted > 0) {
          car.deployed = true;
          const s = Math.sin(car.yaw), c = Math.cos(car.yaw);
          for (const side of [-1, 1]) this.spawnCop(car.pos.x + c * side * 1.8, car.pos.z - s * side * 1.8);
        }
      } else if (car.ai === 'retreat') {
        car.drive(dt, { throttle: car.speed > 9 ? 0 : 0.6, steer: 0, handbrake: false });
      } else if (car.destroyed && !car.occupied) car.drive(dt, { throttle: 0, steer: 0, handbrake: true });
    }
    for (const cop of this.cops) {
      cop.update(dt, ctx.copCtx);
      if (!cop.dead && cop.pos.distanceTo(focus) < 60 && World.segmentHit(cop.pos.x, 1.6, cop.pos.z, focus.x, 1.4, focus.z) >= 1) seen = true;
    }
    if (this.heli) { this.updateHeli(dt, focus, ctx); if (this.heli.seen) seen = true; }

    // despawn far/old units
    for (let i = this.cars.length - 1; i >= 0; i--) {
      const c = this.cars[i];
      if (c.occupied) continue;
      const far = c.pos.distanceTo(focus);
      if ((this.wanted === 0 && far > 90) || far > 300) { c.dispose(); this.cars.splice(i, 1); }
    }
    for (let i = this.cops.length - 1; i >= 0; i--) {
      const p = this.cops[i];
      if ((this.wanted === 0 || p.dead) && (p.pos.distanceTo(focus) > 70 || (p.dead && p.deadTime > 30))) { p.dispose(); this.cops.splice(i, 1); }
    }

    // search / escape
    this.seen = seen;
    if (this.wanted > 0) {
      if (seen) { this.escape = 0; this.lastKnown.copy(focus); }
      else this.escape += dt;
      if (this.escape > this.escapeNeed) { this.clear(false); if (game.onEscaped) game.onEscaped(); }
    }

    // arrest: an officer right next to a slow, on-foot suspect
    if (this.wanted > 0 && !ctx.playerDriving && !ctx.playerDead) {
      const near = this.cops.some(p => !p.dead && p.pos.distanceTo(focus) < 2.6);
      if (near && ctx.playerSpeed < 1.5) this.busting += dt; else this.busting = Math.max(0, this.busting - dt * 2);
      if (this.busting > 1.6) { this.busting = 0; game.busted(); }
    } else if (this.wanted > 0 && ctx.playerDriving && ctx.carSpeed < 1) {
      const boxed = this.cars.filter(c => !c.destroyed && c.ai === 'police' && c.pos.distanceTo(focus) < 6.5).length;
      if (boxed >= 2) this.busting += dt; else this.busting = Math.max(0, this.busting - dt);
      if (this.busting > 3) { this.busting = 0; game.busted(); }
    } else this.busting = 0;
  },

  makeHeli(focus) {
    const g = new THREE.Group();
    const dark = new THREE.MeshStandardMaterial({ color: 0x15181d, metalness: 0.5, roughness: 0.4 });
    const white = new THREE.MeshStandardMaterial({ color: 0xe8e8ea, metalness: 0.3, roughness: 0.4 });
    const glass = VehicleKit.shared().glass;
    const body = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), white); body.scale.set(1.25, 1.15, 2.3); g.add(body);
    const cock = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), glass); cock.scale.set(1.1, 0.9, 1.3); cock.rotation.x = Math.PI / 2.4; cock.position.set(0, 0.25, 1.4); g.add(cock);
    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.4, 5, 8), dark); tail.rotation.x = Math.PI / 2; tail.position.set(0, 0.3, -3.8); g.add(tail);
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.4, 0.8), dark); fin.position.set(0, 0.9, -6.1); g.add(fin);
    for (const s of [-1, 1]) { const sk = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 3.2), dark); sk.position.set(s * 0.9, -1.4, 0.2); g.add(sk); }
    const rotor = new THREE.Group(); rotor.position.y = 1.35;
    for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.04, 11), dark); b.rotation.y = i * Math.PI / 4 * 2 / 2 + i * Math.PI / 4; rotor.add(b); }
    g.add(rotor);
    const trotor = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.6, 0.16), dark); trotor.position.set(0.15, 0.9, -6.1); g.add(trotor);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.15, 6, 4), new THREE.MeshBasicMaterial({ color: new THREE.Color(8, 0.3, 0.3) })); beacon.position.set(0, -1.1, -1); g.add(beacon);
    // searchlight
    const spot = new THREE.SpotLight(0xdfe8ff, 0, 140, 0.22, 0.5, 1.2);
    spot.position.set(0, -1.2, 1.6); g.add(spot); g.add(spot.target);
    const coneGeo = new THREE.ConeGeometry(7, 50, 20, 1, true); coneGeo.translate(0, -25, 0);
    const cone = new THREE.Mesh(coneGeo, new THREE.MeshBasicMaterial({ color: 0x8090a0, transparent: true, opacity: 0.08, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    cone.position.copy(spot.position); g.add(cone);
    g.traverse(o => { if (o.isMesh && o !== cone) o.castShadow = true; });
    g.position.set(focus.x + 120, 60, focus.z + 120);
    this.game.scene.add(g);
    this.heli = { group: g, rotor, trotor, spot, cone, beacon, angle: 0, fireCd: 3, seen: false };
  },
  updateHeli(dt, focus, ctx) {
    const h = this.heli;
    h.angle += dt * 0.25;
    const tx = focus.x + Math.cos(h.angle) * 32, tz = focus.z + Math.sin(h.angle) * 32;
    const g = h.group, k = U.damp(0.8, dt);
    const vx = (tx - g.position.x) * k / Math.max(dt, 1e-4), vz = (tz - g.position.z) * k / Math.max(dt, 1e-4);
    g.position.x += (tx - g.position.x) * k; g.position.z += (tz - g.position.z) * k; g.position.y += (48 - g.position.y) * k;
    g.rotation.y = Math.atan2(focus.x - g.position.x, focus.z - g.position.z);
    g.rotation.z = U.clamp(-vx * 0.01, -0.3, 0.3); g.rotation.x = U.clamp(vz * 0.01, -0.3, 0.3);
    h.rotor.rotation.y += dt * 38; h.trotor.rotation.x += dt * 50;
    h.beacon.visible = (performance.now() % 1000) < 120;
    // aim the searchlight at the suspect (in heli-local space)
    const local = g.worldToLocal(new THREE.Vector3(focus.x, focus.y, focus.z));
    h.spot.target.position.copy(local);
    h.spot.intensity = Env.lights > 0.2 ? 6 : 0;
    h.cone.visible = Env.lights > 0.2;
    const dir = local.clone().sub(h.cone.position).normalize();
    h.cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir);
    const d = g.position.distanceTo(focus);
    h.seen = d < 150 && World.segmentHit(g.position.x, g.position.y, g.position.z, focus.x, focus.y + 1, focus.z) >= 1;
    if (this.wanted >= 4 && h.seen) {
      h.fireCd -= dt;
      if (h.fireCd <= 0) { h.fireCd = 1.4; if (ctx.onHeliShoot) ctx.onHeliShoot(g.position.clone(), Math.random() < 0.3); }
    }
  }
};
