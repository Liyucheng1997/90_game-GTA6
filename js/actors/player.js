// ================= PLAYER CHARACTER =================
// Third-person protagonist: acceleration-based movement relative to the camera, sprint,
// jump, curb stepping, swimming, building collision, weapons in hand, skinned procedural rig.

const WEAPONS = {
  fist:   { name: '拳头', icon: '✊', damage: 12, rate: 0.45, range: 1.6, spread: 0, clip: 0, auto: false },
  pistol: { name: '手枪', icon: '🔫', damage: 34, rate: 0.28, range: 120, spread: 0.012, clip: 12, auto: false, sound: 'pistol' },
  smg:    { name: '冲锋枪', icon: '🔫', damage: 22, rate: 0.085, range: 90, spread: 0.035, clip: 30, auto: true, sound: 'smg' }
};

class Character {
  constructor(scene) {
    this.look = Humanoid.randomLook(Math.random, 'player');
    this.rig = new Rig(this.look);
    this.mesh = this.rig.mesh;
    scene.add(this.mesh);
    this.guns = { pistol: makeGunMesh('pistol'), smg: makeGunMesh('smg') };
    for (const k in this.guns) { this.rig.b.wristR.add(this.guns[k]); this.guns[k].visible = false; }

    this.pos = new THREE.Vector3(0, 0, 0);
    this.vel = new THREE.Vector3();
    this.vy = 0;
    this.onGround = true;
    this.yaw = 0;
    this.radius = 0.4;
    this.health = 100;
    this.armor = 0;
    this.visible = true;
    this.swimming = false;
    this.dead = false;
    this.weapon = 'fist';
    this.ammo = { pistol: 36, smg: 0 };
    this.clip = { pistol: 12, smg: 0 };
    this.owned = { fist: true, pistol: true, smg: false };
    this.t = 0;
    this.aiming = false; this.aimPitch = 0;
    this.stamina = 1;
  }

  setVisible(v) { this.visible = v; this.mesh.visible = v; }

  selectWeapon(name) {
    if (!this.owned[name]) return false;
    this.weapon = name;
    for (const k in this.guns) this.guns[k].visible = k === name;
    return true;
  }
  cycleWeapon(dir = 1) {
    const list = Object.keys(WEAPONS).filter(k => this.owned[k]);
    const i = list.indexOf(this.weapon);
    this.selectWeapon(list[(i + dir + list.length) % list.length]);
  }

  // moveDir: world-space horizontal desire (any length). opts: {run, aim, aimYaw, aimPitch}
  update(dt, moveDir, running, opts = {}) {
    this.t += dt;
    if (this.dead) { this.rig.animate(dt, { dead: true, t: this.t }); this.mesh.position.copy(this.pos); return; }
    const want = moveDir.clone(); want.y = 0;
    const moving = want.lengthSq() > 0.0001;
    if (moving) want.normalize();
    this.aiming = !!opts.aim;
    this.swimming = World.inWater(this.pos.x, this.pos.y);
    const canRun = running && this.stamina > 0.05 && !this.aiming;
    const top = this.swimming ? (canRun ? 3.4 : 2.0) : this.aiming ? 2.6 : canRun ? 7.6 : 3.3;
    if (canRun && moving) this.stamina = Math.max(0, this.stamina - dt * 0.07); else this.stamina = Math.min(1, this.stamina + dt * 0.12);
    const target = want.multiplyScalar(moving ? top : 0);
    const accel = this.onGround || this.swimming ? 14 : 2.5;
    this.vel.x += (target.x - this.vel.x) * U.damp(accel, dt);
    this.vel.z += (target.z - this.vel.z) * U.damp(accel, dt);
    this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt;

    // facing: aim direction while aiming, otherwise movement direction
    const desired = this.aiming ? opts.aimYaw : (moving ? Math.atan2(want.x, want.z) : this.yaw);
    this.yaw += U.wrap(desired - this.yaw) * U.damp(this.aiming ? 20 : 11, dt);
    this.aimPitch = opts.aimPitch || 0;

    // vertical
    const ground = World.groundAt(this.pos.x, this.pos.z);
    if (this.swimming) {
      const surface = -1.25;
      this.pos.y += (surface - this.pos.y) * U.damp(4, dt); this.vy = 0; this.onGround = false;
    } else {
      this.vy -= 24 * dt;
      this.pos.y += this.vy * dt;
      if (this.pos.y <= ground) {
        if (!this.onGround && this.vy < -16 && this.onLand) this.onLand(-this.vy);
        this.pos.y = ground; this.vy = 0; this.onGround = true;
      } else if (this.onGround && this.vy <= 0 && this.pos.y - ground < 0.35) {
        this.pos.y = ground; this.vy = 0;           // stick to the ground when stepping off curbs
      } else this.onGround = false;
    }
    const c = World.collide(this.pos.x, this.pos.z, this.radius, this.pos.y + 0.5);
    if (c.hit) { this.pos.x = c.x; this.pos.z = c.z; }

    this.mesh.position.copy(this.pos);
    this.mesh.rotation.y = this.yaw;
    const hs = Math.hypot(this.vel.x, this.vel.z);
    this.rig.animate(dt, { speed: hs, aim: this.aiming && this.weapon !== 'fist', aimPitch: this.aimPitch, air: !this.onGround && !this.swimming, swim: this.swimming, t: this.t });
  }

  jump() {
    if (this.onGround && !this.swimming && !this.dead) { this.vy = 7.2; this.onGround = false; }
  }
  muzzleWorld(out = new THREE.Vector3()) {
    const g = this.guns[this.weapon];
    if (g && g.visible) { g.userData.muzzle.getWorldPosition(out); return out; }
    return out.set(this.pos.x, this.pos.y + 1.4, this.pos.z);
  }
}
