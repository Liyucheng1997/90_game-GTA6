// ================= WORLD: procedural 3D city =================
// All geometry is generated procedurally — no external assets.

const World = {
  group: null,
  colliders: [],     // {minX,maxX,minZ,maxZ} building footprints (XZ plane)
  half: 0,           // half world size
  BLOCK: 60,         // city block size
  ROAD: 16,          // road width
  GRID: 9,           // GRID x GRID blocks

  build(scene) {
    this.group = new THREE.Group();
    this.colliders = [];
    const span = this.GRID * (this.BLOCK + this.ROAD);
    this.half = span / 2;

    // ---- ground (grass) ----
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(span * 1.4, span * 1.4),
      new THREE.MeshLambertMaterial({ color: 0x33623f })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.group.add(ground);

    // ---- road network (one big dark slab grid) ----
    const roadMat = new THREE.MeshLambertMaterial({ color: 0x2c2f33 });
    const cell = this.BLOCK + this.ROAD;
    for (let i = 0; i <= this.GRID; i++) {
      const pos = -this.half + i * cell - this.ROAD / 2 + this.ROAD / 2;
      const p = -this.half + i * cell;
      // vertical roads (run along Z)
      const v = new THREE.Mesh(new THREE.PlaneGeometry(this.ROAD, span), roadMat);
      v.rotation.x = -Math.PI / 2; v.position.set(p, 0.02, 0);
      v.receiveShadow = true; this.group.add(v);
      // horizontal roads (run along X)
      const h = new THREE.Mesh(new THREE.PlaneGeometry(span, this.ROAD), roadMat);
      h.rotation.x = -Math.PI / 2; h.position.set(0, 0.02, p);
      h.receiveShadow = true; this.group.add(h);
    }

    // ---- lane markings ----
    const lineMat = new THREE.MeshBasicMaterial({ color: 0xc9c14a });
    for (let i = 0; i <= this.GRID; i++) {
      const p = -this.half + i * cell;
      for (let s = -this.half; s < this.half; s += 10) {
        const dashV = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 4), lineMat);
        dashV.rotation.x = -Math.PI/2; dashV.position.set(p, 0.04, s + 2.5);
        this.group.add(dashV);
        const dashH = new THREE.Mesh(new THREE.PlaneGeometry(4, 0.5), lineMat);
        dashH.rotation.x = -Math.PI/2; dashH.position.set(s + 2.5, 0.04, p);
        this.group.add(dashH);
      }
    }

    // ---- buildings / parks per block ----
    const palette = [0x8a8f96, 0x9a8b7a, 0x7d8a9a, 0x9a7d8a, 0xa39685, 0x6f8a83, 0x8f96a3];
    const boxGeo = new THREE.BoxGeometry(1, 1, 1);
    for (let gx = 0; gx < this.GRID; gx++) {
      for (let gz = 0; gz < this.GRID; gz++) {
        const cx = -this.half + gx * cell + this.ROAD / 2 + this.BLOCK / 2 + this.ROAD/2;
        const cz = -this.half + gz * cell + this.ROAD / 2 + this.BLOCK / 2 + this.ROAD/2;

        // sidewalk slab
        const sw = new THREE.Mesh(
          new THREE.BoxGeometry(this.BLOCK + 4, 0.3, this.BLOCK + 4),
          new THREE.MeshLambertMaterial({ color: 0x9aa0a6 })
        );
        sw.position.set(cx, 0.15, cz); sw.receiveShadow = true; this.group.add(sw);

        const isPark = ((gx * 7 + gz * 13) % 10 === 0);
        if (isPark) { this.makePark(cx, cz); continue; }

        // 1-4 buildings inside the block
        const cols = 1 + (Math.random() < 0.6 ? 1 : 0);
        const rows = 1 + (Math.random() < 0.6 ? 1 : 0);
        const gap = 3;
        const usable = this.BLOCK - 8;
        const bw = (usable - gap * (cols - 1)) / cols;
        const bd = (usable - gap * (rows - 1)) / rows;
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const w = bw * (0.7 + Math.random() * 0.3);
            const d = bd * (0.7 + Math.random() * 0.3);
            const h = 10 + Math.random() * 55;
            const bx = cx - usable/2 + c * (bw + gap) + bw/2;
            const bz = cz - usable/2 + r * (bd + gap) + bd/2;
            const color = palette[(gx + gz + r + c) % palette.length];
            const b = new THREE.Mesh(boxGeo, new THREE.MeshLambertMaterial({ color }));
            b.scale.set(w, h, d);
            b.position.set(bx, h / 2 + 0.3, bz);
            b.castShadow = true; b.receiveShadow = true;
            this.group.add(b);
            // rooftop accent
            const cap = new THREE.Mesh(boxGeo, new THREE.MeshLambertMaterial({ color: 0x44484d }));
            cap.scale.set(w * 0.6, 2, d * 0.6);
            cap.position.set(bx, h + 1.3, bz);
            cap.castShadow = true; this.group.add(cap);

            this.colliders.push({ minX: bx - w/2, maxX: bx + w/2, minZ: bz - d/2, maxZ: bz + d/2 });
          }
        }
      }
    }

    scene.add(this.group);
  },

  makePark(cx, cz) {
    const grass = new THREE.Mesh(
      new THREE.BoxGeometry(this.BLOCK, 0.4, this.BLOCK),
      new THREE.MeshLambertMaterial({ color: 0x3f7a4d })
    );
    grass.position.set(cx, 0.2, cz); grass.receiveShadow = true; this.group.add(grass);
    // trees
    for (let i = 0; i < 5; i++) {
      const tx = cx + (Math.random() - 0.5) * (this.BLOCK - 8);
      const tz = cz + (Math.random() - 0.5) * (this.BLOCK - 8);
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.5, 0.7, 4, 6),
        new THREE.MeshLambertMaterial({ color: 0x6b4a2b })
      );
      trunk.position.set(tx, 2, tz); trunk.castShadow = true; this.group.add(trunk);
      const leaves = new THREE.Mesh(
        new THREE.SphereGeometry(2.6, 8, 6),
        new THREE.MeshLambertMaterial({ color: 0x2f6b3a })
      );
      leaves.position.set(tx, 5, tz); leaves.castShadow = true; this.group.add(leaves);
      this.colliders.push({ minX: tx - 0.8, maxX: tx + 0.8, minZ: tz - 0.8, maxZ: tz + 0.8 });
    }
  },

  // Push a circle (cx,cz,r) out of building footprints. Returns corrected {x,z}.
  collide(x, z, r) {
    for (const b of this.colliders) {
      if (x > b.minX - r && x < b.maxX + r && z > b.minZ - r && z < b.maxZ + r) {
        // penetration on each side
        const pL = (x) - (b.minX - r);
        const pR = (b.maxX + r) - (x);
        const pT = (z) - (b.minZ - r);
        const pB = (b.maxZ + r) - (z);
        const m = Math.min(pL, pR, pT, pB);
        if (m === pL) x = b.minX - r;
        else if (m === pR) x = b.maxX + r;
        else if (m === pT) z = b.minZ - r;
        else z = b.maxZ + r;
      }
    }
    const lim = this.half - 2;
    x = Math.max(-lim, Math.min(lim, x));
    z = Math.max(-lim, Math.min(lim, z));
    return { x, z };
  },

  // random point on a road (for spawning cars/peds)
  randomRoadPoint() {
    const cell = this.BLOCK + this.ROAD;
    const i = Math.floor(Math.random() * (this.GRID + 1));
    const along = -this.half + Math.random() * (this.GRID * cell);
    const onLine = -this.half + i * cell;
    if (Math.random() < 0.5) return { x: onLine, z: along, dir: Math.random() < 0.5 ? 0 : Math.PI };
    return { x: along, z: onLine, dir: Math.random() < 0.5 ? Math.PI/2 : -Math.PI/2 };
  }
};
