// ================= PLAYER CHARACTER =================
class Character {
  constructor(scene) {
    this.mesh = new THREE.Group();

    const skin = 0xe0ac69, shirt = 0x66c5bd, pants = 0x2c3e50;
    // legs
    this.legs = new THREE.Mesh(
      new THREE.BoxGeometry(1.2, 1.6, 0.7),
      new THREE.MeshLambertMaterial({ color: pants })
    );
    this.legs.position.y = 0.8; this.legs.castShadow = true; this.mesh.add(this.legs);
    // torso
    const torso = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 1.7, 0.8),
      new THREE.MeshLambertMaterial({ color: shirt })
    );
    torso.position.y = 2.45; torso.castShadow = true; this.mesh.add(torso);
    // arms
    const armMat = new THREE.MeshLambertMaterial({ color: shirt });
    this.armL = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.5, 0.5), armMat);
    this.armL.position.set(-0.95, 2.4, 0); this.armL.castShadow = true; this.mesh.add(this.armL);
    this.armR = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.5, 0.5), armMat);
    this.armR.position.set(0.95, 2.4, 0); this.armR.castShadow = true; this.mesh.add(this.armR);
    // head
    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.48, 12, 10),
      new THREE.MeshLambertMaterial({ color: skin })
    );
    head.position.y = 3.7; head.castShadow = true; this.mesh.add(head);
    // a little nose to show facing (+Z front)
    const nose = new THREE.Mesh(
      new THREE.BoxGeometry(0.3, 0.3, 0.2),
      new THREE.MeshLambertMaterial({ color: skin })
    );
    nose.position.set(0, 3.7, 0.5); this.mesh.add(nose);

    this.mesh.scale.setScalar(0.52);
    const hair = new THREE.Mesh(new THREE.SphereGeometry(.49,12,8,0,Math.PI*2,0,1.5),new THREE.MeshLambertMaterial({color:0x30282d}));
    hair.position.y=3.83; this.mesh.add(hair);
    this.legs.visible=false;
    this.legL=new THREE.Mesh(new THREE.BoxGeometry(.48,1.6,.6),new THREE.MeshLambertMaterial({color:pants}));
    this.legR=this.legL.clone();this.legL.position.set(-.33,.8,0);this.legR.position.set(.33,.8,0);this.mesh.add(this.legL,this.legR);
    scene.add(this.mesh);

    this.pos = new THREE.Vector3(0, 0, 0);
    this.vy = 0;
    this.onGround = true;
    this.yaw = 0;           // facing
    this.radius = 0.5;
    this.walkPhase = 0;
    this.health = 100;
    this.visible = true;
  }

  setVisible(v) { this.visible = v; this.mesh.visible = v; }

  // moveDir: THREE.Vector3 (world, horizontal, may be zero). running: bool
  update(dt, moveDir, running) {
    const speed = running ? 8 : 4.2;
    let moving = moveDir.lengthSq() > 0.0001;

    if (moving) {
      moveDir.normalize();
      this.yaw = Math.atan2(moveDir.x, moveDir.z);
      this.pos.x += moveDir.x * speed * dt;
      this.pos.z += moveDir.z * speed * dt;
      this.walkPhase += dt * (running ? 16 : 10);
    }

    // gravity / jump
    this.vy -= 30 * dt;
    this.pos.y += this.vy * dt;
    if (this.pos.y <= 0) { this.pos.y = 0; this.vy = 0; this.onGround = true; }
    else this.onGround = false;

    // collide against buildings on XZ
    const c = World.collide(this.pos.x, this.pos.z, this.radius);
    this.pos.x = c.x; this.pos.z = c.z;

    // apply transform
    this.mesh.position.copy(this.pos);
    this.mesh.rotation.y = this.yaw;

    // limb swing animation
    const sw = moving ? Math.sin(this.walkPhase) * 0.6 : 0;
    this.armL.rotation.x = sw;
    this.armR.rotation.x = -sw;
    this.legL.rotation.x = -sw; this.legR.rotation.x=sw;
    this.legs.rotation.x = 0; // legs are one block; fake bob instead
    this.mesh.position.y = this.pos.y + (moving ? Math.abs(Math.sin(this.walkPhase)) * 0.12 : 0);
  }

  jump() {
    if (this.onGround) { this.vy = 8; this.onGround = false; }
  }
}
