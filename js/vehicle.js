// ================= VEHICLE =================
const CAR_COLORS = [0xdf758c, 0x7ab5bf, 0xc5c6b2, 0xe8c68b, 0xa497bf, 0x559b90, 0x983e52, 0xf1e3d0];

class Vehicle {
  constructor(scene, x, z, yaw = 0, color) {
    this.mesh = new THREE.Group();
    color = color !== undefined ? color : CAR_COLORS[Math.floor(Math.random() * CAR_COLORS.length)];

    // body
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 0.65, 5.0),
      new THREE.MeshStandardMaterial({ color, roughness:0.3, metalness:0.35 })
    );
    body.position.y = 1.0; body.castShadow = true; body.receiveShadow = true;
    this.mesh.add(body);
    // cabin
    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(1.55, 0.65, 2.15),
      new THREE.MeshLambertMaterial({ color: 0x222a33 })
    );
    cabin.position.set(0, 1.55, -0.2); cabin.castShadow = true; this.mesh.add(cabin);
    // windshield hint (front +Z)
    const glass = new THREE.Mesh(
      new THREE.BoxGeometry(1.8, 0.7, 0.15),
      new THREE.MeshLambertMaterial({ color: 0x8ec8eb })
    );
    glass.position.set(0, 1.55, 1.0); this.mesh.add(glass);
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

    const detail=(w,h,d,x,y,z,color)=>{const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),new THREE.MeshStandardMaterial({color,roughness:.35,metalness:.35}));m.position.set(x,y,z);this.mesh.add(m);};
    detail(1.95,.1,2.1,0,1.92,-.2,color);
    detail(2.22,.14,.18,0,.72,2.5,0xb7c1c2);detail(2.22,.14,.18,0,.72,-2.5,0xb7c1c2);
    for(const side of [-1,1]) {
      detail(.68,.2,.05,side*.72,1.12,2.52,0xffedba);
      detail(.65,.18,.05,side*.72,1.05,-2.52,0xe5596b);
      detail(.04,.12,3.7,side*1.11,.9,0,0xc4bfc1);
    }
    for(const wheel of this.wheels) {
      const hub=new THREE.Mesh(new THREE.CylinderGeometry(.31,.31,.43,12),new THREE.MeshStandardMaterial({color:0xc9cad2,metalness:.8,roughness:.25})); wheel.add(hub);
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
    const accel = 17;
    if (ctrl.throttle > 0) this.speed += accel * ctrl.throttle * dt;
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

  get speedKmh() { return Math.abs(this.speed) * 3.6; }
}
