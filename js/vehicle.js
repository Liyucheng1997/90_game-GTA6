// ================= VEHICLE =================
const CAR_COLORS = [0xc0392b, 0x2980b9, 0x27ae60, 0xf39c12, 0x8e44ad, 0x16a085, 0xd35400, 0xecf0f1];

class Vehicle {
  constructor(scene, x, z, yaw = 0, color) {
    this.mesh = new THREE.Group();
    color = color !== undefined ? color : CAR_COLORS[Math.floor(Math.random() * CAR_COLORS.length)];

    // body
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 1.0, 5.0),
      new THREE.MeshLambertMaterial({ color })
    );
    body.position.y = 1.0; body.castShadow = true; body.receiveShadow = true;
    this.mesh.add(body);
    // cabin
    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(2.0, 0.9, 2.4),
      new THREE.MeshLambertMaterial({ color: 0x222a33 })
    );
    cabin.position.set(0, 1.85, -0.2); cabin.castShadow = true; this.mesh.add(cabin);
    // windshield hint (front +Z)
    const glass = new THREE.Mesh(
      new THREE.BoxGeometry(1.8, 0.7, 0.15),
      new THREE.MeshLambertMaterial({ color: 0x8ec8eb })
    );
    glass.position.set(0, 1.85, 1.0); this.mesh.add(glass);
    // wheels
    this.wheels = [];
    const wheelGeo = new THREE.CylinderGeometry(0.55, 0.55, 0.4, 12);
    const wheelMat = new THREE.MeshLambertMaterial({ color: 0x111111 });
    const wp = [[-1.2, -1.6], [1.2, -1.6], [-1.2, 1.6], [1.2, 1.6]];
    for (const [wx, wz] of wp) {
      const w = new THREE.Mesh(wheelGeo, wheelMat);
      w.rotation.z = Math.PI / 2;
      w.position.set(wx, 0.55, wz); w.castShadow = true;
      this.mesh.add(w); this.wheels.push(w);
    }

    scene.add(this.mesh);

    this.pos = new THREE.Vector3(x, 0, z);
    this.yaw = yaw;
    this.speed = 0;
    this.maxSpeed = 45;
    this.radius = 2.6;
    this.occupied = false;
    this.color = color;
    this.updateTransform();
  }

  updateTransform() {
    this.mesh.position.copy(this.pos);
    this.mesh.rotation.y = this.yaw;
  }

  // player driving: read controls object {throttle:-1..1, steer:-1..1, handbrake:bool}
  drive(dt, ctrl) {
    const accel = 55;
    if (ctrl.throttle > 0) this.speed += accel * dt;
    else if (ctrl.throttle < 0) {
      if (this.speed > 0.5) this.speed -= accel * 1.8 * dt;       // brake
      else this.speed -= accel * 0.6 * dt;                        // reverse
    } else {
      this.speed *= (1 - 1.2 * dt);                               // coast
      if (Math.abs(this.speed) < 0.4) this.speed = 0;
    }
    this.speed = Math.max(-this.maxSpeed * 0.4, Math.min(this.maxSpeed, this.speed));

    // steering proportional to speed
    const sf = Math.min(Math.abs(this.speed) / 12, 1);
    const dir = this.speed >= 0 ? 1 : -1;
    this.yaw -= ctrl.steer * 2.2 * sf * dir * dt;

    if (ctrl.handbrake) this.speed *= (1 - 2.4 * dt);

    this.integrate(dt);

    // spin wheels
    for (const w of this.wheels) w.rotation.x += this.speed * dt * 0.6;
  }

  integrate(dt) {
    const fx = Math.sin(this.yaw) * this.speed;
    const fz = Math.cos(this.yaw) * this.speed;
    let nx = this.pos.x + fx * dt;
    let nz = this.pos.z + fz * dt;
    const c = World.collide(nx, nz, this.radius);
    if (c.x !== nx || c.z !== nz) this.speed *= 0.25; // crashed into wall
    this.pos.x = c.x; this.pos.z = c.z;
    this.updateTransform();
  }

  get speedKmh() { return Math.abs(this.speed) * 3.6 * 2.2; }
}
