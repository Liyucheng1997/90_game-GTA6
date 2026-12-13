// ================= PEDESTRIANS & POLICE OFFICERS =================
// Pedestrians walk the sidewalk loop of a block, cross at the zebra crossings, flee from
// gunfire and speeding cars, raise their hands when aimed at, ragdoll when hit. Officers
// share the rig, carry pistols, chase on foot, shoot with distance-based accuracy and arrest.

class Ped {
  constructor(scene, kind = 'civ', rng = Math.random) {
    this.kind = kind;
    this.look = Humanoid.randomLook(rng, kind);
    this.rig = new Rig(this.look);
    this.mesh = this.rig.mesh;
    scene.add(this.mesh);
    this.scene = scene;
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.yaw = 0; this.radius = 0.4;
    this.health = kind === 'cop' ? 70 : 40;
    this.dead = false; this.state = 'walk'; this.timer = 0; this.t = Math.random() * 10;
    this.walkSpeed = 1.1 + Math.random() * 0.5;
    this.vy = 0;
    if (kind === 'cop') { this.gun = makeGunMesh('pistol'); this.rig.b.wristR.add(this.gun); this.fireCd = 1 + Math.random(); }
    this.place(World.randomSidewalkPoint());
  }

  // put the ped on a block corner route
  place(p) {
    this.block = p.block;
    this.dir = Math.random() < 0.5 ? 1 : -1;
    this.pos.set(p.x, World.groundAt(p.x, p.z), p.z);
    this.corner = (p.side + (this.dir > 0 ? 1 : 0)) % 4;
    this.target = this.cornerPos(this.block, this.corner);
    this.dead = false; this.state = 'walk'; this.health = this.kind === 'cop' ? 70 : 40;
    this.rig.dead = 0; this.mesh.visible = true; this.deadTime = 0; this.vy = 0;
  }
  cornerPos(b, k) {
    const h = World.BLOCK / 2 - 2.2;
    const c = [[-h, -h], [h, -h], [h, h], [-h, h]][((k % 4) + 4) % 4];
    return new THREE.Vector3(b.cx + c[0], 0, b.cz + c[1]);
  }
  neighbour(b, dx, dz) { return World.blocks.find(o => o.gx === b.gx + dx && o.gz === b.gz + dz); }

  nextWaypoint() {
    const prev = this.cornerPos(this.block, this.corner - this.dir), cur = this.cornerPos(this.block, this.corner);
    const d = cur.clone().sub(prev); d.y = 0; d.normalize();
    const nb = this.neighbour(this.block, Math.round(d.x), Math.round(d.z));
    if (nb && Math.random() < 0.3 && this.state === 'walk') {
      this.block = nb; this.corner = this.corner - this.dir;           // land on the matching corner over the road
      this.target = this.cornerPos(nb, this.corner); this.crossing = true;
    } else {
      this.corner += this.dir; this.target = this.cornerPos(this.block, this.corner); this.crossing = false;
    }
  }

  // threat: {x,z} position to flee from
  scare(threat, time = 8) {
    if (this.dead || this.kind === 'cop') return;
    this.state = 'flee'; this.timer = time; this.threat = threat.clone ? threat.clone() : new THREE.Vector3(threat.x, 0, threat.z);
  }
  handsUp(time = 2) { if (!this.dead && this.kind !== 'cop' && this.state !== 'flee') { this.state = 'cower'; this.timer = time; } }

  hit(dmg, from, knock) {
    if (this.dead) return false;
    this.health -= dmg;
    if (knock) { this.vel.copy(knock); this.vy = knock.y; this.state = 'knocked'; this.timer = 1.5; }
    if (this.health <= 0) { this.kill(from); return true; }
    if (this.kind !== 'cop' && from) this.scare(from, 10);
    return false;
  }
  kill(from) {
    if (this.dead) return;
    this.dead = true; this.state = 'dead'; this.deadTime = 0;
    if (from) { const dx = this.pos.x - from.x, dz = this.pos.z - from.z; const local = Math.cos(this.yaw) * dz + Math.sin(this.yaw) * dx; this.rig.deathDir = local > 0 ? -1 : 1; }
    if (typeof Effects !== 'undefined') Effects.blood(new THREE.Vector3(this.pos.x, this.pos.y + 1.1, this.pos.z), 14);
    if (typeof Game !== 'undefined' && Game.onPedKilled) Game.onPedKilled(this);
  }

  update(dt, ctx) {
    this.t += dt;
    if (this.dead) {
      this.deadTime += dt;
      this.pos.y = Math.max(World.groundAt(this.pos.x, this.pos.z), this.pos.y + this.vy * dt); this.vy -= 20 * dt;
      this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt; this.vel.multiplyScalar(1 - U.damp(4, dt));
      this.rig.animate(dt, { dead: true, t: this.t });
      this.mesh.position.copy(this.pos); return;
    }
    let speed = 0, desired = null, aim = false, handsUp = false;
    if (this.state === 'knocked') {
      this.timer -= dt; this.vy -= 20 * dt;
      this.pos.addScaledVector(this.vel, dt); this.pos.y += this.vy * dt;
      const g = World.groundAt(this.pos.x, this.pos.z);
      if (this.pos.y <= g) { this.pos.y = g; this.vy = 0; this.vel.multiplyScalar(0.8); }
      this.rig.animate(dt, { dead: true, t: this.t });
      if (this.timer <= 0) { this.rig.dead = 0; this.scare(ctx.playerPos, 8); }
      this.mesh.position.copy(this.pos); return;
    }
    if (this.kind === 'cop' && ctx.wanted > 0) {
      ({ speed, desired, aim } = this.copBrain(dt, ctx));
    } else if (this.state === 'flee') {
      this.timer -= dt;
      const away = this.pos.clone().sub(this.threat); away.y = 0;
      if (away.lengthSq() < 0.01) away.set(Math.random() - 0.5, 0, Math.random() - 0.5);
      desired = Math.atan2(away.x, away.z) + Math.sin(this.t * 1.7) * 0.4; speed = 5.5;
      if (this.timer <= 0) { this.state = 'walk'; this.place({ x: this.pos.x, z: this.pos.z, block: this.nearestBlock(), side: Math.floor(Math.random() * 4) }); }
    } else if (this.state === 'cower') {
      this.timer -= dt; handsUp = true; if (this.timer <= 0) this.scare(ctx.playerPos, 6);
    } else {
      const to = this.target.clone().sub(this.pos); to.y = 0;
      if (to.length() < 0.8) this.nextWaypoint();
      desired = Math.atan2(to.x, to.z); speed = this.walkSpeed * (this.crossing ? 1.4 : 1);
      // wait at the kerb when a car is close on the crossing
      if (this.crossing && ctx.carNear && ctx.carNear(this.pos, 7)) speed = 0;
    }
    if (desired !== null) this.yaw += U.wrap(desired - this.yaw) * U.damp(8, dt);
    if (speed > 0) {
      this.pos.x += Math.sin(this.yaw) * speed * dt; this.pos.z += Math.cos(this.yaw) * speed * dt;
      const c = World.collide(this.pos.x, this.pos.z, this.radius, this.pos.y + 0.5);
      if (c.hit) { this.pos.x = c.x; this.pos.z = c.z; if (this.state === 'flee') this.yaw += 1.2; else if (this.state === 'walk') this.nextWaypoint(); }
      if (World.inWater(this.pos.x, 0)) { this.pos.x = World.shoreX - 3; this.yaw += Math.PI; }
    }
    this.pos.y = World.groundAt(this.pos.x, this.pos.z);
    this.mesh.position.copy(this.pos);
    this.mesh.rotation.y = this.yaw;
    this.rig.animate(dt, { speed, aim, aimPitch: 0, handsUp, t: this.t });
  }

  nearestBlock() {
    let best = World.blocks[0], bd = Infinity;
    for (const b of World.blocks) { const d = U.dist2(b.cx, b.cz, this.pos.x, this.pos.z); if (d < bd) { bd = d; best = b; } }
    return best;
  }

  copBrain(dt, ctx) {
    const p = ctx.playerPos, dx = p.x - this.pos.x, dz = p.z - this.pos.z, d = Math.hypot(dx, dz);
    const desired = Math.atan2(dx, dz);
    let speed = 0, aim = false;
    const los = d < 70 && World.segmentHit(this.pos.x, 1.5, this.pos.z, p.x, 1.5, p.z) >= 1;
    if (ctx.playerDriving || d > 14 || !los) speed = d > 3 ? 6.2 : 0;
    if (ctx.wanted >= 1 && !ctx.playerDriving && d < 2.6) speed = 0;
    if (los && d < 45 && ctx.wanted >= 2) {
      aim = true;
      if (d < 14) speed = 0;
      this.fireCd -= dt;
      if (this.fireCd <= 0 && Math.abs(U.wrap(desired - this.yaw)) < 0.4) {
        this.fireCd = 0.7 + Math.random() * 0.9;
        const acc = U.clamp(0.75 - d * 0.012 - (ctx.playerSpeed || 0) * 0.03, 0.12, 0.8);
        if (ctx.onCopShoot) ctx.onCopShoot(this, Math.random() < acc);
      }
    }
    return { speed, desired, aim };
  }

  dispose() { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); }
}
