// ================= WORLD: procedural 3D city =================
// All geometry is generated procedurally — no external assets.

const World = {
  group: null,
  colliders: [],     // {minX,maxX,minZ,maxZ} building footprints (XZ plane)
  half: 0,           // half world size
  BLOCK: 60,         // city block size
  ROAD: 16,          // road width
  GRID: 7,           // GRID x GRID blocks

  build(scene) {
    this.group = new THREE.Group();
    this.colliders = [];
    const span = this.GRID * (this.BLOCK + this.ROAD);
    this.half = span / 2;

    // ---- ground (grass) ----
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(span * 1.4, span * 1.4),
      new THREE.MeshLambertMaterial({ color: 0xc8bba0 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.group.add(ground);

    // ---- road network (one big dark slab grid) ----
    const roadMat = new THREE.MeshLambertMaterial({ color: 0x373342 });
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
    const lineMat = new THREE.MeshBasicMaterial({ color: 0xe5b66f });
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
    const palette = [0xeebcb3, 0xb3d7cf, 0xe6d4b4, 0xd8b5ce, 0xa5cbd0, 0xf2d2be, 0xc3b8dc];
    const boxGeo = new THREE.BoxGeometry(1, 1, 1);
    for (let gx = 0; gx < this.GRID; gx++) {
      for (let gz = 0; gz < this.GRID; gz++) {
        const cx = -this.half + gx * cell + this.ROAD / 2 + this.BLOCK / 2 + this.ROAD/2;
        const cz = -this.half + gz * cell + this.ROAD / 2 + this.BLOCK / 2 + this.ROAD/2;

        // sidewalk slab
        const sw = new THREE.Mesh(
          new THREE.BoxGeometry(this.BLOCK + 4, 0.3, this.BLOCK + 4),
          new THREE.MeshLambertMaterial({ color: 0xd8c4bb })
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
            const h = 9 + Math.random() * (gx === 0 ? 12 : 34);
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

            // Repeated lit windows, cornices and street-level awnings give facades scale.
            const windowMat = new THREE.MeshStandardMaterial({color:0x374e62, emissive:0xe1a271, emissiveIntensity:0.28, roughness:0.3});
            const countX = Math.max(2, Math.floor(w / 3.8)), floors = Math.floor(h / 3.5);
            const windows = new THREE.InstancedMesh(new THREE.BoxGeometry(1.4,1.65,0.12), windowMat, countX * floors * 4);
            const matrix = new THREE.Matrix4(); let wi = 0;
            for (let floor=0; floor<floors; floor++) for(let col=0;col<countX;col++) for(const side of [-1,1]) {
              matrix.makeTranslation(bx-w/2+(col+0.5)*w/countX, 2.2+floor*3.5, bz+side*(d/2+0.08));
              windows.setMatrixAt(wi++, matrix);
            }
            for (let floor=0;floor<floors;floor++) for(let col=0;col<countX;col++) for(const side of [-1,1]) {
              matrix.makeRotationY(Math.PI/2);matrix.setPosition(bx+side*(w/2+.08),2.2+floor*3.5,bz-d/2+(col+.5)*d/countX);
              windows.setMatrixAt(wi++,matrix);
            }
            this.group.add(windows);
            for (const y of [3.6,h-0.5]) {
              const trim = new THREE.Mesh(boxGeo,new THREE.MeshLambertMaterial({color:0xf5e5d4}));
              trim.scale.set(w+0.5,0.35,d+0.5); trim.position.set(bx,y,bz); this.group.add(trim);
            }
            if (r===0 && c===0) this.sign(bx, 5.8, bz-d/2-0.25, ['PALM HOTEL','OCEAN CLUB','PARADISO','SUNSET MOTEL','CAFE 84'][(gx+gz)%5]);
            this.colliders.push({ minX: bx - w/2, maxX: bx + w/2, minZ: bz - d/2, maxZ: bz + d/2 });
          }
        }
      }
    }

    this.buildCoast();
    scene.add(this.group);
  },

  makePark(cx, cz) {
    const grass = new THREE.Mesh(
      new THREE.BoxGeometry(this.BLOCK, 0.4, this.BLOCK),
      new THREE.MeshLambertMaterial({ color: 0x3f7a4d })
    );
    grass.position.set(cx, 0.2, cz); grass.receiveShadow = true; this.group.add(grass);
    for (let i=0;i<5;i++) this.palm(cx+(i-2)*9,cz+Math.sin(i*3)*15);
  },

  sign(x,y,z,label) {
    const canvas=document.createElement('canvas'); canvas.width=512; canvas.height=128;
    const ctx=canvas.getContext('2d'); ctx.fillStyle='#203340';ctx.fillRect(0,0,512,128);
    ctx.strokeStyle='#64ffe0';ctx.lineWidth=5;ctx.strokeRect(7,7,498,114);
    ctx.fillStyle='#ff93cb';ctx.font='bold 48px sans-serif';ctx.textAlign='center';ctx.fillText(label,256,83);
    const mesh=new THREE.Mesh(new THREE.PlaneGeometry(12,3),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(canvas),side:THREE.DoubleSide}));
    mesh.position.set(x,y,z);this.group.add(mesh);
  },

  palm(x,z) {
    const trunk=new THREE.Mesh(new THREE.CylinderGeometry(0.17,0.35,8,7),new THREE.MeshLambertMaterial({color:0x93765d}));
    trunk.position.set(x,4,z);trunk.rotation.z=0.09;trunk.castShadow=true;this.group.add(trunk);
    for(let i=0;i<7;i++) {
      const angle=i*Math.PI*2/7;
      const vertices=new Float32Array([0,0,0, -0.65,.1,2.4, 0,-1.4,5.4, 0,0,0, 0,-1.4,5.4, .65,.1,2.4]);
      const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(vertices,3));geo.computeVertexNormals();
      const leaf=new THREE.Mesh(geo,new THREE.MeshLambertMaterial({color:0x315b48,side:THREE.DoubleSide}));
      leaf.rotation.y=angle;leaf.position.set(x-0.35,8,z);this.group.add(leaf);
    }
  },

  buildCoast() {
    const plane=(w,d,color,x,z,y=0.01)=>{const m=new THREE.Mesh(new THREE.PlaneGeometry(w,d),new THREE.MeshLambertMaterial({color}));m.rotation.x=-Math.PI/2;m.position.set(x,y,z);this.group.add(m);return m;};
    plane(90,1100,0xe4c5a2,-this.half-53,0);
    this.water=plane(1800,2200,0x488b9c,-this.half-998,0,0.025);
    for(let i=0;i<7;i++) plane(0.5,1100,0x9ccac0,-this.half-80-i*3,0,0.02);
    for(let z=-this.half+15;z<this.half;z+=22) {
      this.palm(-this.half+11,z); this.palm(-this.half-13,z);
      const pole=new THREE.Mesh(new THREE.CylinderGeometry(.09,.12,6,6),new THREE.MeshLambertMaterial({color:0x494458}));
      pole.position.set(-this.half+10,3,z+10);this.group.add(pole);
      const lamp=new THREE.Mesh(new THREE.SphereGeometry(.4,8,6),new THREE.MeshBasicMaterial({color:0xffd6a0}));lamp.position.set(-this.half+10,6,z+10);this.group.add(lamp);
    }
    for(let i=0;i<=this.GRID;i++) for(let j=0;j<=this.GRID;j++) {
      const x=-this.half+i*76,z=-this.half+j*76;
      for(let k=-5;k<=5;k+=2) plane(1,4,0xe2d2c1,x+k,z+6,.055);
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
