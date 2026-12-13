// ================= TRAFFIC =================
// Lane-following AI on the road grid with right-hand traffic, working traffic signals,
// Bezier turns through intersections, car-following gaps, yielding to pedestrians and the
// player, honking, panic when shot at, and population streaming around the player.

const Signals = {
  t: 0, cycle: 24,
  update(dt) {
    this.t = (this.t + dt) % this.cycle;
    if (!World.signalHeads) return;
    this._acc = (this._acc || 0) + dt; if (this._acc < 0.2) return; this._acc = 0;
    const heads = World.signalHeads, col = new THREE.Color();
    World.signalList.forEach((s, i) => {
      const st = this.state(s.axis);
      col.setRGB(st === 'green' ? 0.1 : st === 'yellow' ? 4 : 5, st === 'green' ? 5 : st === 'yellow' ? 2.6 : 0.15, st === 'green' ? 1.2 : 0.05);
      heads.setColorAt(i, col);
    });
    heads.instanceColor.needsUpdate = true;
  },
  // axis 'z': traffic moving along Z; 'x' along X
  state(axis) {
    const t = this.t, h = this.cycle / 2;
    const local = axis === 'z' ? t : (t + h) % this.cycle;
    if (local < h - 3) return 'green';
    if (local < h - 1) return 'yellow';
    return 'red';
  }
};

const Traffic = {
  cars: [],
  target: 22,

  init(game, count) { this.game = game; this.target = count; },

  // place a car at a lane point and give it lane-following state
  spawnAt(p, type) {
    const car = new Vehicle(this.game.scene, p.x, p.z, p.dir, undefined, type);
    this.assign(car, p);
    return car;
  },
  assign(car, p) {
    car.ai = 'traffic';
    car.lane = { axis: p.axis, line: p.line, sgn: p.sgn, off: p.lane };
    car.cruise = 11 + Math.random() * 5;
    car.speed = car.cruise * 0.6;
    car.turn = null; car.honkCd = 0; car.wait = 0;
    car.pos.set(p.x, 0, p.z); car.yaw = p.dir; car.updateTransform();
  },

  laneXZ(lane, along) {
    const p = World.lines[lane.line];
    return lane.axis === 'z' ? [p - lane.sgn * lane.off, along] : [along, p + lane.sgn * lane.off];
  },
  along(car) { return car.lane.axis === 'z' ? car.pos.z : car.pos.x; },
  yawFor(axis, sgn) { return axis === 'z' ? (sgn > 0 ? 0 : Math.PI) : (sgn > 0 ? Math.PI / 2 : -Math.PI / 2); },

  nextNode(car) {
    const a = this.along(car), s = car.lane.sgn;
    let best = null;
    for (let i = 0; i < World.lines.length; i++) {
      const n = World.lines[i];
      if ((n - a) * s > World.ROAD / 2 - 0.5 && (best === null || Math.abs(n - a) < Math.abs(World.lines[best] - a))) best = i;
    }
    return best;
  },

  // choose an exit at node index ni along the current road
  chooseTurn(car, ni) {
    const L = car.lane, lastI = World.lines.length - 1;
    const opts = [];
    // straight: allowed unless it heads into the sea (west of the coast road)
    const goesWest = (axis, sgn) => axis === 'x' && sgn < 0;
    const atWestEdge = L.axis === 'z' ? L.line === 0 : ni === 0;
    if (!(goesWest(L.axis, L.sgn) && atWestEdge)) opts.push('straight', 'straight');
    // turning: new axis is the other one; for left/right compute new sign
    const newAxis = L.axis === 'z' ? 'x' : 'z';
    // right turn for heading +Z is toward -X; for +X it is toward +Z
    const rightSgn = L.axis === 'z' ? -L.sgn : L.sgn;
    const turnOk = (sgn) => !(newAxis === 'x' && sgn < 0 && (L.axis === 'z' ? L.line === 0 : false));
    if (L.off > 4 && turnOk(rightSgn)) opts.push('right');
    if (L.off < 4 && turnOk(-rightSgn)) opts.push('left');
    if (!opts.length) opts.push('right', 'left');
    return U.pick(opts);
  },

  beginTurn(car, ni, kind) {
    const L = car.lane, node = World.lines[ni], R = World.ROAD / 2;
    const newAxis = L.axis === 'z' ? 'x' : 'z';
    const rightSgn = L.axis === 'z' ? -L.sgn : L.sgn;
    const ns = kind === 'right' ? rightSgn : -rightSgn;
    const nl = { axis: newAxis, line: ni, sgn: ns, off: L.off };
    const entry = this.laneXZ(L, node - L.sgn * R);
    const exitAlong = World.lines[L.line] + ns * R;
    const exit = this.laneXZ(nl, exitAlong);
    // control point: crossing of the two lane lines
    const ctrl = L.axis === 'z' ? [entry[0], exit[1]] : [exit[0], entry[1]];
    const len = Math.hypot(exit[0] - entry[0], exit[1] - entry[1]) * 1.2;
    car.turn = { p0: entry, p1: ctrl, p2: exit, t: 0, len, lane: nl };
  },

  update(dt, ctx) {
    const sig = Signals;
    for (const car of this.cars) {
      if (car.occupied || car.ai !== 'traffic') continue;
      if (car.destroyed) { car.ai = 'wreck'; continue; }
      this.drive(car, dt, ctx, sig);
    }
    // wrecked/abandoned AI cars roll to a stop with the physics model
    for (const car of this.cars) if (!car.occupied && (car.ai === 'wreck' || car.ai === null) && (Math.abs(car.speed) > 0.05 || car.airborne || Math.abs(car.vlat) > 0.05)) car.drive(dt, { throttle: 0, steer: 0, handbrake: true });
  },

  obstacleAhead(car, ctx, look) {
    const fx = Math.sin(car.yaw), fz = Math.cos(car.yaw);
    let best = look;
    const test = (x, z, w) => {
      const dx = x - car.pos.x, dz = z - car.pos.z, ahead = dx * fx + dz * fz;
      if (ahead <= 0 || ahead > best) return;
      const lat = Math.abs(dx * fz - dz * fx);
      if (lat < w) best = ahead;
    };
    for (const o of ctx.vehicles) if (o !== car && !o.sunk) test(o.pos.x, o.pos.z, 2.1);
    if (!ctx.driving && ctx.playerPos) test(ctx.playerPos.x, ctx.playerPos.z, 1.6);
    for (const p of ctx.peds) if (!p.dead) test(p.pos.x, p.pos.z, 1.5);
    return best;
  },

  drive(car, dt, ctx, sig) {
    let target = car.cruise;
    // obstacles
    const gap = this.obstacleAhead(car, ctx, 26);
    if (gap < 26 && !(car.reckless && gap > 9)) target = Math.min(target, Math.max(car.reckless ? 4 : 0, (gap - 6.5) * 1.1));
    car.honkCd -= dt;
    if (gap < 9 && car.speed < 1) { car.wait += dt; if (car.wait > 2.5 && car.honkCd <= 0 && ctx.onHonk) { ctx.onHonk(car); car.honkCd = 4 + Math.random() * 4; } } else car.wait = 0;

    if (car.turn) {
      const T = car.turn;
      T.t = Math.min(1, T.t + Math.max(car.speed, 2) * dt / T.len);
      const u = T.t, a = (1 - u) * (1 - u), b = 2 * (1 - u) * u, c = u * u;
      const x = a * T.p0[0] + b * T.p1[0] + c * T.p2[0], z = a * T.p0[1] + b * T.p1[1] + c * T.p2[1];
      const tx = 2 * (1 - u) * (T.p1[0] - T.p0[0]) + 2 * u * (T.p2[0] - T.p1[0]), tz = 2 * (1 - u) * (T.p1[1] - T.p0[1]) + 2 * u * (T.p2[1] - T.p1[1]);
      car.pos.x = x; car.pos.z = z; car.yaw = Math.atan2(tx, tz);
      target = Math.min(target, 7);
      if (T.t >= 1) { car.lane = T.lane; car.turn = null; car.passedNode = null; car.yaw = this.yawFor(car.lane.axis, car.lane.sgn); }
    } else {
      const ni = this.nextNode(car);
      if (ni !== null && ni !== car.passedNode) {
        const node = World.lines[ni], a = this.along(car), s = car.lane.sgn, R = World.ROAD / 2;
        const toStop = (node - s * (R + 1.2) - a) * s;      // distance to stop line
        if (car.plan === undefined || car.planNode !== ni) { car.plan = this.chooseTurn(car, ni); car.planNode = ni; }
        const light = sig.state(car.lane.axis);
        if (!car.reckless && light !== 'green' && toStop > -0.5 && !(light === 'yellow' && toStop < car.speed * 0.6)) target = Math.min(target, Math.max(0, toStop - 0.5) * 0.9);
        if (car.plan !== 'straight') target = Math.min(target, Math.max(6, toStop * 0.6 + 6));
        const toEntry = (node - s * R - a) * s;
        if (car.plan !== 'straight' && toEntry <= 0.2) { this.beginTurn(car, ni, car.plan); car.plan = undefined; }
        else if (car.plan === 'straight' && toEntry <= 0) { car.passedNode = ni; car.plan = undefined; }   // committed through this node
      }
      // hold the lane centre
      const xz = this.laneXZ(car.lane, this.along(car));
      if (car.lane.axis === 'z') car.pos.x += (xz[0] - car.pos.x) * U.damp(4, dt); else car.pos.z += (xz[1] - car.pos.z) * U.damp(4, dt);
      car.yaw += U.wrap(this.yawFor(car.lane.axis, car.lane.sgn) - car.yaw) * U.damp(6, dt);
    }
    const acc = target > car.speed ? 4.5 : 9;
    car.speed += U.clamp(target - car.speed, -acc * dt, acc * dt);
    car.braking = target < car.speed - 0.5;
    if (car.turn) { for (const w of car.wheels) w.rotation.x += car.speed * dt / car.spec.wr; car.pos.y = World.groundAt(car.pos.x, car.pos.z); car.updateLights(null); car.updateTransform(); }
    else car.integrate(dt);
  },

  // keep a steady population of traffic around the player
  stream(dt, focus, keep) {
    this._t = (this._t || 0) - dt; if (this._t > 0) return; this._t = 0.5;
    for (let i = this.cars.length - 1; i >= 0; i--) {
      const c = this.cars[i];
      if (c.occupied || c.mission || keep.has(c)) continue;
      if (c.pos.distanceTo(focus) > 270 || (c.sunk && c.pos.distanceTo(focus) > 60)) { c.dispose(); this.cars.splice(i, 1); }
    }
    const live = this.cars.filter(c => c.ai === 'traffic').length;
    if (live < this.target) {
      for (let tries = 0; tries < 8; tries++) {
        const p = World.randomRoadPoint();
        const d = Math.hypot(p.x - focus.x, p.z - focus.z);
        if (d < 70 || d > 230) continue;
        if (this.cars.some(c => U.dist2(c.pos.x, c.pos.z, p.x, p.z) < 100)) continue;
        this.cars.push(this.spawnAt(p));
        break;
      }
    }
  }
};
