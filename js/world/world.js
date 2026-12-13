// ================= WORLD: procedural coastal city =================
// A seeded city on a road grid: an art-deco beach strip on the west coast facing the ocean,
// glass towers downtown, mid-rise apartments to the east, parks, a pier, stunt ramps.
// Geometry is batched per material so the whole city renders in a few dozen draw calls.

const World = {
  group: null,
  colliders: [],     // {minX,maxX,minZ,maxZ,h} static boxes (XZ plane)
  ramps: [],         // {x,z,yaw,len,wid,h}
  blocks: [],        // {gx,gz,cx,cz,type}
  lots: [],          // building footprints with style for the minimap
  half: 0,
  BLOCK: 60,
  ROAD: 16,
  GRID: 8,
  SIDEWALK: 5,
  CURB: 0.2,
  get CELL() { return this.BLOCK + this.ROAD; },

  build(scene, quality = 'high') {
    this.group = new THREE.Group();
    this.colliders = []; this.ramps = []; this.blocks = []; this.lots = []; this.palms = []; this.lamps = []; this.signals = []; this.billboards = []; this.pier = null;
    this.anim = [];
    const rnd = this.rnd = U.seeded(1986);
    const cell = this.CELL, span = this.GRID * cell;
    this.half = span / 2;
    this.span = span;
    this.shoreX = -this.half - 92;
    this.quality = quality;
    this.lines = []; for (let i = 0; i <= this.GRID; i++) this.lines.push(-this.half + i * cell);

    this.makeMaterials();
    Coast.materials(this.mats);
    const B = this.batches = {};
    const batch = (k) => B[k] || (B[k] = new GeoBatch());

    this.buildGround(batch);
    this.buildRoads(batch);
    for (let gx = 0; gx < this.GRID; gx++) for (let gz = 0; gz < this.GRID; gz++) this.buildBlock(gx, gz, batch);
    this.buildBeach(batch);

    // flush batches into meshes
    for (const k in B) {
      if (!B[k].count) continue;
      const mesh = new THREE.Mesh(B[k].build(), this.mats[k]);
      mesh.receiveShadow = true;
      mesh.castShadow = !['road', 'isect', 'ground', 'sand', 'grass', 'neonPink', 'neonCyan', 'neonViolet', 'neonAmber', 'sidewalk'].includes(k);
      mesh.name = 'batch_' + k;
      this.group.add(mesh);
    }
    Coast.dress(this.group);
    this.buildStreetFurniture();
    Coast.promenade(this.group);
    this.buildPalms();
    if (typeof Water !== 'undefined' && typeof Env !== 'undefined' && Env.uniforms) Water.build(this.group, this.shoreX, span);
    scene.add(this.group);
    return this.group;
  },

  makeMaterials() {
    const std = (o) => new THREE.MeshStandardMaterial(o);
    const tx = (t) => t || null;
    const facade = (style, extra) => {
      const f = Tex.facade(style) || {};
      const m = std(Object.assign({ map: tx(f.map), normalMap: tx(f.normal), emissiveMap: tx(f.emissive), emissive: new THREE.Color(1, 0.92, 0.8), vertexColors: true, roughness: 0.75, metalness: 0.0 }, extra));
      if (m.normalMap) m.normalScale.set(0.8, 0.8);
      return typeof Env !== 'undefined' && Env.night ? Env.night(m, style === 'shop' ? 1.3 : 1.0, 0.0) : m;
    };
    const road = Tex.road(), isect = Tex.intersection(), sw = Tex.sidewalk(), sand = Tex.sand();
    const neon = (hex) => { const m = std({ color: 0x111111, emissive: U.C(hex), roughness: 0.4 }); return typeof Env !== 'undefined' && Env.night ? Env.night(m, 6, 1.2) : m; };
    this.mats = {
      ground: std({ map: tx(Tex.grass()), color: U.C(0x9fae86), roughness: 1, vertexColors: true }),
      grass: std({ map: tx(Tex.grass()), color: U.C(0xc6dbb0), roughness: 1, vertexColors: true }),
      road: std({ map: tx(road), normalMap: road ? road.userData.normal : null, roughness: 0.82, metalness: 0.0, vertexColors: true }),
      isect: std({ map: tx(isect), normalMap: isect ? isect.userData.normal : null, roughness: 0.82, vertexColors: true }),
      sidewalk: std({ map: tx(sw), normalMap: sw ? sw.userData.normal : null, roughness: 0.9, vertexColors: true }),
      sand: std({ map: tx(sand), normalMap: sand ? sand.userData.normal : null, roughness: 1, vertexColors: true }),
      roof: std({ map: tx(Tex.roof()), roughness: 0.95, vertexColors: true }),
      glass: this.paneGlass(facade('glass', { roughness: 0.08, metalness: 0.9, envMapIntensity: 1.25 })),
      apartment: facade('apartment', { roughness: 0.85 }),
      shop: facade('shop', { roughness: 0.6 }),
      trim: std({ color: 0xffffff, roughness: 0.6, vertexColors: true }),
      metal: std({ color: U.C(0x6d7378), roughness: 0.35, metalness: 0.8, vertexColors: true }),
      wood: std({ color: U.C(0xa07a58), roughness: 0.9, vertexColors: true }),
      neonPink: neon(0xff3fa4), neonCyan: neon(0x2ef2ff), neonViolet: neon(0x9b5cff), neonAmber: neon(0xffa23a)
    };
    if (this.mats.road.normalMap) this.mats.road.normalScale.set(0.35, 0.35);
  },

  // Curtain-wall glass: every pane gets its own slight tilt, gloss and tint, so the wall
  // breaks the sky reflection into facets instead of mirroring one flat colour.
  paneGlass(m) {
    m.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          #ifdef USE_UV
            vec2 paneCell = floor(vUv * 8.0), paneIn = fract(vUv * 8.0);
            vec3 paneH = fract(sin(vec3(dot(paneCell, vec2(127.1, 311.7)), dot(paneCell, vec2(269.5, 183.3)), dot(paneCell, vec2(419.2, 371.9)))) * 43758.5453);
            float paneMask = step(0.06, paneIn.x) * step(paneIn.x, 0.94) * step(0.05, paneIn.y) * step(paneIn.y, 0.95);
            roughnessFactor = mix(0.42, clamp(roughnessFactor + paneH.z * paneH.z * 0.22, 0.03, 1.0), paneMask);
            diffuseColor.rgb *= mix(1.0, 0.7 + 0.5 * paneH.x, paneMask);
          #endif`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          #ifdef USE_UV
            vec3 paneN = inverseTransformDirection(normal, viewMatrix);
            vec3 paneT = normalize(cross(vec3(0.0, 1.0, 0.0), paneN) + vec3(1e-4, 0.0, 0.0));
            paneN = normalize(paneN + (paneT * (paneH.x - 0.5) + vec3(0.0, 1.0, 0.0) * (paneH.y - 0.5)) * 0.14 * paneMask);
            normal = normalize((viewMatrix * vec4(paneN, 0.0)).xyz);
          #endif`);
    };
    return m;
  },

  // ---------------- ground ----------------
  buildGround(batch) {
    const g = batch('ground'), s = this.span, h = this.half;
    // inland ground surrounding the city (east, north, south) — the ocean covers the west
    const far = 1400;
    const tint = new THREE.Color(1, 1, 1);
    const gx0 = -h - this.ROAD / 2;
    g.quad([gx0, -0.02, h + far], [far * 2 + h - gx0, 0, 0], [0, 0, -(far * 2 + s)], [0, 1, 0], [0, 0], (far * 2 + h - gx0) / 12, (far * 2 + s) / 12, tint);
  },

  // ---------------- roads ----------------
  buildRoads(batch) {
    const r = batch('road'), I = batch('isect'), R = this.ROAD / 2, ext = 0;
    const L = this.lines, y = 0.01;
    const shade = () => new THREE.Color().setScalar(0.92 + this.rnd() * 0.12);
    for (const p of L) {
      for (let j = 0; j < L.length - 1; j++) {
        const z0 = L[j] + R, z1 = L[j + 1] - R, len = z1 - z0;
        // along Z (u across x, v along z)
        r.quad([p - R, y, z1], [this.ROAD, 0, 0], [0, 0, -len], [0, 1, 0], [0, 0], 1, len / this.ROAD, shade());
        // along X
        const x0 = L[j] + R, x1 = L[j + 1] - R;
        r.quad([x1, y, p + R], [0, 0, -this.ROAD], [-(x1 - x0), 0, 0], [0, 1, 0], [0, 0], 1, (x1 - x0) / this.ROAD, shade());
      }
    }
    // roads leaving the grid to the north/south/east fade into the countryside
    for (const p of L) {
      for (const [z0, z1] of [[this.half + R, this.half + 600], [-this.half - 600, -this.half - R]])
        r.quad([p - R, y, z1], [this.ROAD, 0, 0], [0, 0, -(z1 - z0)], [0, 1, 0], [0, 0], 1, (z1 - z0) / this.ROAD, shade());
    }
    for (const p of L) {
      const x0 = this.half + R, x1 = this.half + 600;
      r.quad([x1, y, p + R], [0, 0, -this.ROAD], [-(x1 - x0), 0, 0], [0, 1, 0], [0, 0], 1, (x1 - x0) / this.ROAD, shade());
    }
    for (const px of L) for (const pz of L) I.quad([px - R, y + 0.002, pz + R], [this.ROAD, 0, 0], [0, 0, -this.ROAD], [0, 1, 0], [0, 0], 1, 1, shade());
  },

  district(gx, gz) {
    const c = (this.GRID - 1) / 2, d = Math.hypot(gx - c - 0.6, gz - c);
    if (gx === 0) return 'deco';
    if (d < 2.0) return 'downtown';
    if (gx === 1 && (gz + gx) % 3 !== 0) return 'deco';
    return 'residential';
  },
  zoneName(x, z) {
    if (x < -this.half - 8) return x < this.shoreX + 2 ? '大西洋 · ATLANTIC' : '海洋海滩 · OCEAN BEACH';
    if (Math.abs(x) > this.half + 10 || Math.abs(z) > this.half + 10) return '郊外 · OUTSKIRTS';
    const gx = U.clamp(Math.floor((x + this.half) / this.CELL), 0, this.GRID - 1), gz = U.clamp(Math.floor((z + this.half) / this.CELL), 0, this.GRID - 1);
    const t = this.district(gx, gz);
    if (t === 'deco') return gx === 0 ? '海滨大道 · OCEAN DRIVE' : '装饰艺术区 · DECO DISTRICT';
    if (t === 'downtown') return '金融中心 · DOWNTOWN';
    return gz > this.GRID / 2 ? '珊瑚花园 · CORAL GARDENS' : '东湾 · EAST BAY';
  },

  // ---------------- blocks ----------------
  buildBlock(gx, gz, batch) {
    const cell = this.CELL, R = this.ROAD / 2;
    const x0 = -this.half + gx * cell + R, z0 = -this.half + gz * cell + R;
    const cx = x0 + this.BLOCK / 2, cz = z0 + this.BLOCK / 2;
    const rnd = this.rnd;
    let type = this.district(gx, gz);
    const isPark = (gx === 3 && gz === 5) || (gx === 6 && gz === 2) || (gx === 1 && gz === 1);
    if (isPark) type = 'park';
    const block = { gx, gz, cx, cz, type, x0, z0 };
    this.blocks.push(block);

    // raised sidewalk slab with curbs
    const sw = batch('sidewalk');
    sw.box(cx, 0, cz, this.BLOCK, this.CURB, this.BLOCK, { uv: 4, color: new THREE.Color(1, 1, 1) });
    if (type === 'park') { this.buildPark(block, batch); return; }

    const inner = this.BLOCK - this.SIDEWALK * 2;   // 50 m buildable
    const ix0 = cx - inner / 2, iz0 = cz - inner / 2;
    if (type === 'downtown') {
      // 1–2 towers with setback tiers
      const two = rnd() < 0.55;
      const parts = two ? [[ix0, iz0, inner, inner * 0.48], [ix0, iz0 + inner * 0.52, inner, inner * 0.48]] : [[ix0 + 4, iz0 + 4, inner - 8, inner - 8]];
      for (const [px, pz, pw, pd] of parts) this.tower(px + pw / 2, pz + pd / 2, pw, pd, batch);
    } else if (type === 'deco') {
      const n = 2;
      const facingOcean = gx === 0;
      for (let k = 0; k < n; k++) {
        const d = inner / n - 3;
        const bz = iz0 + k * (inner / n) + d / 2 + 1.5;
        this.decoHotel(cx + (facingOcean ? -3 : 0), bz, inner - (facingOcean ? 8 : 4), d, batch, facingOcean, gz * 2 + k);
      }
    } else {
      const cols = rnd() < 0.5 ? 2 : 1, rows = 2;
      for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
        const w = inner / cols - 4, d = inner / rows - 4;
        this.apartment(ix0 + (c + 0.5) * inner / cols, iz0 + (r + 0.5) * inner / rows, w, d, batch);
      }
    }
  },

  snap(v, m = 3.5) { return Math.max(m, Math.round(v / m) * m); },
  addCollider(cx, cz, w, d, h) { this.colliders.push({ minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2, h }); },
  tint(hex, jitter = 0.04) { const c = U.C(hex); const j = 1 - jitter + this.rnd() * jitter * 2; return c.multiplyScalar(j); },

  tower(cx, cz, w, d, batch) {
    const rnd = this.rnd;
    w = this.snap(w * 0.92, 1.75); d = this.snap(d * 0.92, 1.75);
    const floors = 12 + Math.floor(rnd() * 26), h = floors * 3.5;
    const style = rnd() < 0.72 ? 'glass' : 'apartment';
    const col = style === 'glass' ? this.tint([0xb8d4e8, 0xd0dcd8, 0xc8c0d8, 0xa8c8c8][Math.floor(rnd() * 4)]) : this.tint(0xf0e6dc);
    Coast.podium(cx,cz,w+2,d+2,6,batch);
    // podium with shops
    batch('shop').box(cx, this.CURB, cz, w + 2, 6, d + 2, { uv: 14, uvy: 6, top: false, vOffset: -this.CURB / 6, color: this.tint(0xf4ece4) });
    batch('roof').box(cx, 6 + this.CURB, cz, w + 2, 0.4, d + 2, { uv: 8, sides: true, color: this.tint(0xd8d0c8) });
    let y = 6.4, cw = w, cd = d, left = h;
    const tiers = h > 70 ? 3 : 2;
    for (let t = 0; t < tiers; t++) {
      const th = t === tiers - 1 ? left : left * (0.55 + rnd() * 0.15);
      Coast.skyline(cx,cz,cw,cd,y,th,batch,true);
      batch(style).box(cx, y, cz, cw, th, cd, { uv: 14, top: false, vOffset: -y / 14, color: col });
      batch('roof').box(cx, y + th, cz, cw + 0.6, 0.6, cd + 0.6, { uv: 8, color: this.tint(0xc0c4c8) });
      y += th + 0.6; left -= th; cw = this.snap(cw * 0.78, 1.75); cd = this.snap(cd * 0.78, 1.75);
    }
    // rooftop: mechanical boxes + antenna with blinking aviation light
    batch('metal').box(cx + cw * 0.15, y, cz - cd * 0.1, cw * 0.35, 2.2, cd * 0.3, { color: new THREE.Color(1, 1, 1) });
    if (h > 80) {
      batch('metal').box(cx, y, cz, 0.5, 14, 0.5, { color: new THREE.Color(1, 1, 1) });
      this.anim.push({ type: 'beacon', x: cx, y: y + 14.4, z: cz });
    }
    // neon crown line on some towers
    if (rnd() < 0.5) {
      const k = U.pick(['neonCyan', 'neonViolet', 'neonPink']);
      batch(k).box(cx, y - 1.2, cz, cw / 0.78 + 0.8, 0.25, cd / 0.78 + 0.8, { top: false });
    }
    this.addCollider(cx, cz, w + 2, d + 2, y);
    this.lots.push({ cx, cz, w: w + 2, d: d + 2, h: y, style });
  },

  decoHotel(cx, cz, w, d, batch, facingOcean, idx) {
    const rnd = this.rnd;
    const pastel = [0xffc8d6, 0xbfe9e0, 0xfff0b8, 0xd8c8f0, 0xffd8b8, 0xb8dcf0, 0xf6e6e0][idx % 7];
    const floors = 3 + Math.floor(rnd() * 4), h = floors * 3.5 + 4.5;
    w = this.snap(w, 1.75); d = this.snap(d, 1.75);
    const col = this.tint(pastel, 0.02);
    Coast.hotel(cx,cz,w,d,floors,col,idx,batch,facingOcean);
    this.addCollider(cx, cz, w + 1.6, d, h + 6);
    this.lots.push({ cx, cz, w, d, h, style: 'deco' });
  },

  apartment(cx, cz, w, d, batch) {
    const rnd = this.rnd;
    w = this.snap(w, 1.75); d = this.snap(d, 1.75);
    const floors = 4 + Math.floor(rnd() * 8), h = floors * 3.5 + 4.5;
    const col = this.tint([0xf2e6d8, 0xe8d8cc, 0xdce4e8, 0xf0dccc, 0xe0e8d8][Math.floor(rnd() * 5)]);
    batch('shop').box(cx, this.CURB, cz, w, 4.5, d, { uv: 14, uvy: 4.5, top: false, vOffset: -this.CURB / 4.5, color: this.tint(0xf0e8e0) });
    Coast.podium(cx,cz,w,d,4.5,batch);
    Coast.skyline(cx,cz,w,d,4.7,h-4.5,batch,false);
    batch('apartment').box(cx, 4.5 + this.CURB, cz, w, h - 4.5, d, { uv: 14, top: false, vOffset: -(4.5 + this.CURB) / 14, color: col });
    batch('roof').box(cx, h + this.CURB, cz, w + 0.5, 0.5, d + 0.5, { uv: 8, color: this.tint(0xc8c0b8) });
    batch('metal').box(cx - w * 0.2, h + this.CURB + 0.5, cz, 2.5, 1.8, 2.5, { color: new THREE.Color(1, 1, 1) });
    if (rnd() < 0.3) this.billboards.push({ x: cx, y: h + this.CURB + 0.5, z: cz, yaw: rnd() < 0.5 ? 0 : Math.PI / 2, i: Math.floor(rnd() * 5) });
    this.addCollider(cx, cz, w + 0.5, d + 0.5, h);
    this.lots.push({ cx, cz, w, d, h, style: 'apartment' });
  },

  buildPark(block, batch) {
    const { cx, cz } = block, g = batch('grass'), s = this.BLOCK - 6;
    g.box(cx, this.CURB, cz, s, 0.06, s, { uv: 6, sides: false, color: new THREE.Color(1, 1, 1) });
    // cross paths
    const sw = batch('sidewalk');
    sw.box(cx, this.CURB + 0.02, cz, 4, 0.08, s, { uv: 4, sides: false });
    sw.box(cx, this.CURB + 0.02, cz, s, 0.08, 4, { uv: 4, sides: false });
    // fountain
    sw.box(cx, this.CURB, cz, 9, 0.8, 9, { uv: 4 });
    batch('metal').box(cx, this.CURB + 0.8, cz, 1.2, 2.4, 1.2, {});
    this.addCollider(cx, cz, 9, 9, 1);
    for (let i = 0; i < 10; i++) {
      const a = i / 10 * Math.PI * 2, r = 15 + this.rnd() * 9;
      this.palms.push({ x: cx + Math.cos(a) * r, z: cz + Math.sin(a) * r, s: 0.8 + this.rnd() * 0.5 });
    }
    // one park gets a stunt ramp
    if (block.gx === 6) this.ramp(cx, cz - 16, 0, 10, 5, 2.4);
  },

  ramp(x, z, yaw, len, wid, h) {
    // wedge rising along local +Z; yaw rotates it about Y
    const base = this.groundAt(x, z);
    this.ramps.push({ x, z, yaw, len, wid, h, base });
    const geo = new THREE.BufferGeometry();
    const hw = wid / 2, hl = len / 2;
    const v = [[-hw, 0, -hl], [hw, 0, -hl], [hw, h, hl], [-hw, h, hl], [-hw, 0, hl], [hw, 0, hl]];
    const tri = [0, 2, 1, 0, 3, 2, 1, 2, 5, 0, 4, 3, 3, 4, 5, 3, 5, 2];
    const pos = []; for (const i of tri) pos.push(...v[i]);
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: U.C(0xd8b040), roughness: 0.6, metalness: 0.3, side: THREE.DoubleSide }));
    m.position.set(x, base, z); m.rotation.y = yaw; m.castShadow = m.receiveShadow = true;
    this.group.add(m);
  },

  buildBeach(batch) {
    const sand = batch('sand'), x1 = -this.half - this.ROAD / 2, x0 = this.shoreX - 10, L = this.span + 1200;
    // gently sloping beach: two strips so the waterline sits slightly below the dry sand
    sand.quad([x0, -0.3, L / 2], [x1 - x0 - 6, 0.3, 0], [0, 0, -L], [0, 1, 0], [0, 0], (x1 - x0 - 6) / 10, L / 10, new THREE.Color(1, 1, 1));
    sand.quad([x1 - 6, 0.0, L / 2], [6, 0, 0], [0, 0, -L], [0, 1, 0], [0, 0], 0.6, L / 10, new THREE.Color(1, 1, 1));
    // promenade along Ocean Drive with low wall
    const sw = batch('sidewalk');
    sw.box(x1 - 3.5, 0, 0, 7, this.CURB, this.span + 40, { uv: 4 });
    batch('trim').box(x1 - 7.2, 0, 0, 0.5, 0.9, this.span + 40, { color: this.tint(0xf6efe6) });
    for (let z = -this.half + 8; z < this.half; z += 19) this.palms.push({ x: x1 - 3.5, z, s: 1 + this.rnd() * 0.3 });
    for (let z = -this.half + 20; z < this.half; z += 47) this.palms.push({ x: x1 - 24 - this.rnd() * 10, z: z + this.rnd() * 10, s: 1.1 + this.rnd() * 0.4 });
    // lifeguard towers (pastel huts on stilts)
    const cols = [0xff9fb8, 0x8fe3d6, 0xffd36b, 0xb79cff];
    for (let i = 0; i < 5; i++) {
      const z = -this.half + 50 + i * (this.span / 5), x = this.shoreX + 26, c = this.tint(cols[i % 4]);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) batch('wood').box(x + sx * 1.3, -0.2, z + sz * 1.3, 0.25, 3.2, 0.25, {});
      batch('trim').box(x, 3, z, 3.6, 0.3, 3.6, { color: this.tint(0xffffff) });
      batch('trim').box(x, 3.3, z, 3, 2.4, 3, { color: c });
      batch('trim').box(x, 5.7, z, 3.8, 0.35, 3.8, { color: this.tint(0xffffff) });
      batch('wood').quad([x + 1.8, 0, z - 0.6], [0, 0, 1.2], [1.8, 3.1, 0], [1, 0.5, 0], [0, 0], 1, 1);
      this.addCollider(x, z, 3.2, 3.2, 6);
    }
    // umbrellas: rendered as instanced cones later
    this.umbrellas = [];
    for (let i = 0; i < 40; i++) this.umbrellas.push({ x: this.shoreX + 35 + this.rnd() * 45, z: -this.half + this.rnd() * this.span, c: U.pick([0xff6f91, 0x2ec4b6, 0xffbf69, 0x9d8df1, 0xffffff]) });
    // wooden pier with a stunt ramp at the end of the beach path
    const pz = 40, px0 = this.shoreX + 30, plen = 170;
    batch('wood').box(px0 - plen / 2, 1.6, pz, plen, 0.4, 7, { color: this.tint(0xc8a07a) });
    for (let x = px0 - plen; x < px0; x += 8) for (const sz of [-3, 3]) batch('wood').box(x, -3, pz + sz, 0.45, 4.7, 0.45, {});
    batch('trim').box(px0 - plen / 2, 2.0, pz - 3.4, plen, 0.9, 0.18, { color: this.tint(0xffffff) });
    batch('trim').box(px0 - plen / 2, 2.0, pz + 3.4, plen, 0.9, 0.18, { color: this.tint(0xffffff) });
    this.pier = { minX: px0 - plen, maxX: px0, minZ: pz - 3.5, maxZ: pz + 3.5, y: 2.0 };
    this.ramp(px0 + 6, pz, -Math.PI / 2, 12, 6.6, 2 - this.beachHeight(px0 + 6));   // boardwalk access ramp
    this.ramp(this.shoreX + 55, -120, -Math.PI / 2, 12, 6, 3.2);
  },

  // ---------------- instanced props ----------------
  buildStreetFurniture() {
    const R = this.ROAD / 2, L = this.lines;
    // street lights on alternating sides
    const spots = [];
    for (let li = 0; li < L.length; li++) {
      const p = L[li];
      for (let j = 0; j < L.length - 1; j++) {
        for (let k = 0; k < 2; k++) {
          const t = L[j] + R + 14 + k * 30;
          if(li!==0) spots.push({ x: p + (k ? R + 1 : -R - 1), z: t, yaw: k ? -Math.PI / 2 : Math.PI / 2 });
          spots.push({ x: t, z: p + (k ? R + 1 : -R - 1), yaw: k ? Math.PI : 0 });
        }
      }
    }
    const lampCount = spots.length;
    const poleGeo = mergeGeometries([
      { geo: new THREE.CylinderGeometry(0.09, 0.14, 7.5, 6), matrix: new THREE.Matrix4().makeTranslation(0, 3.75, 0) },
      { geo: new THREE.BoxGeometry(0.12, 0.12, 2.4), matrix: new THREE.Matrix4().makeTranslation(0, 7.4, 1.1) },
      { geo: new THREE.BoxGeometry(0.5, 0.18, 0.9), matrix: new THREE.Matrix4().makeTranslation(0, 7.35, 2.2) }
    ]);
    const poles = new THREE.InstancedMesh(poleGeo, new THREE.MeshStandardMaterial({ color: U.C(0x3a3d44), roughness: 0.5, metalness: 0.7 }), lampCount);
    const bulbMat = new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0xffc98a });
    if (typeof Env !== 'undefined' && Env.night) Env.night(bulbMat, 8, 0.1);
    const bulbs = new THREE.InstancedMesh(new THREE.BoxGeometry(0.4, 0.06, 0.75), bulbMat, lampCount);
    // light pools on the ground (additive decals) — fake street lighting at night
    const poolTex = Tex.radial('pool', 'rgba(255,190,120,1)', 'rgba(255,170,90,0)');
    this.poolMat = new THREE.MeshBasicMaterial({ map: poolTex, color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 });
    const pools = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), this.poolMat, lampCount);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(1, 1, 1), pos = new THREE.Vector3();
    spots.forEach((s, i) => {
      q.setFromEuler(e.set(0, s.yaw, 0));
      m.compose(pos.set(s.x, this.CURB, s.z), q, sc); poles.setMatrixAt(i, m);
      const hx = s.x + Math.sin(s.yaw) * 2.2, hz = s.z + Math.cos(s.yaw) * 2.2;
      m.compose(pos.set(hx, 7.22 + this.CURB, hz), q, sc); bulbs.setMatrixAt(i, m);
      m.compose(pos.set(hx, 0.06, hz), q, new THREE.Vector3(13, 1, 13)); pools.setMatrixAt(i, m);
      this.lamps.push({ x: hx, z: hz });
    });
    poles.castShadow = true;
    pools.renderOrder = 2;
    this.group.add(poles, bulbs, pools);

    // traffic signals: one post per intersection corner, heads coloured per phase
    const sig = [];
    for (const px of L) for (const pz of L) {
      sig.push({ x: px - R - 0.8, z: pz - R - 0.8, axis: 'z', yaw: 0 }, { x: px + R + 0.8, z: pz + R + 0.8, axis: 'z', yaw: Math.PI });
      sig.push({ x: px + R + 0.8, z: pz - R - 0.8, axis: 'x', yaw: -Math.PI / 2 }, { x: px - R - 0.8, z: pz + R + 0.8, axis: 'x', yaw: Math.PI / 2 });
    }
    const postGeo = mergeGeometries([
      { geo: new THREE.CylinderGeometry(0.1, 0.12, 5, 6), matrix: new THREE.Matrix4().makeTranslation(0, 2.5, 0) },
      { geo: new THREE.BoxGeometry(0.1, 0.1, 4), matrix: new THREE.Matrix4().makeTranslation(0, 5, 2) },
      { geo: new THREE.BoxGeometry(0.45, 1.3, 0.4), matrix: new THREE.Matrix4().makeTranslation(0, 4.4, 3.6) }
    ]);
    const posts = new THREE.InstancedMesh(postGeo, new THREE.MeshStandardMaterial({ color: U.C(0x2b2e33), roughness: 0.5, metalness: 0.6 }), sig.length);
    const headMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const heads = new THREE.InstancedMesh(new THREE.BoxGeometry(0.3, 0.3, 0.05), headMat, sig.length);
    sig.forEach((s, i) => {
      q.setFromEuler(e.set(0, s.yaw, 0));
      m.compose(pos.set(s.x, this.CURB, s.z), q, sc); posts.setMatrixAt(i, m);
      const hx = s.x + Math.sin(s.yaw) * 3.6, hz = s.z + Math.cos(s.yaw) * 3.6;
      m.compose(pos.set(hx - Math.sin(s.yaw) * 0.22, 4.4 + this.CURB, hz - Math.cos(s.yaw) * 0.22), q, sc); heads.setMatrixAt(i, m);
      heads.setColorAt(i, new THREE.Color(0, 1, 0));
    });
    posts.castShadow = true;
    this.signalHeads = heads; this.signalList = sig;
    this.group.add(posts, heads);

    // rooftop billboards
    for (const b of this.billboards || []) {
      const map = Tex.billboard(b.i);
      const mat = new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0xffffff, roughness: 0.6 });
      if (Env.night) Env.night(mat, 0.9, 0);
      const g = new THREE.Group();
      const board = new THREE.Mesh(new THREE.PlaneGeometry(12, 6), mat); board.position.y = 5.5;
      const back = new THREE.Mesh(new THREE.BoxGeometry(12.4, 6.4, 0.3), new THREE.MeshStandardMaterial({ color: 0x33363c, metalness: 0.6, roughness: 0.5 })); back.position.set(0, 5.5, -0.2);
      const leg1 = new THREE.Mesh(new THREE.BoxGeometry(0.3, 3, 0.3), back.material); leg1.position.set(-4, 1.5, -0.2);
      const leg2 = leg1.clone(); leg2.position.x = 4;
      g.add(board, back, leg1, leg2); g.position.set(b.x, b.y, b.z); g.rotation.y = b.yaw;
      g.traverse(o => { o.castShadow = true; });
      this.group.add(g);
    }
    // aviation beacons
    const bmat = new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 0.2, 0.2) });
    this.beacons = [];
    for (const a of this.anim) if (a.type === 'beacon') {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.4, 8, 6), bmat); b.position.set(a.x, a.y, a.z); this.group.add(b); this.beacons.push(b);
    }
    // beach umbrellas
    const umb = this.umbrellas || [];
    if (umb.length) {
      const canopy = new THREE.InstancedMesh(new THREE.ConeGeometry(1.8, 0.8, 8, 1, true), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, side: THREE.DoubleSide }), umb.length);
      const stick = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.04, 0.04, 2.4, 4), new THREE.MeshStandardMaterial({ color: 0xeeeeee }), umb.length);
      umb.forEach((u, i) => {
        m.makeTranslation(u.x, 2.4, u.z); canopy.setMatrixAt(i, m); canopy.setColorAt(i, U.C(u.c));
        m.makeTranslation(u.x, 1.1, u.z); stick.setMatrixAt(i, m);
      });
      canopy.castShadow = true;
      this.group.add(canopy, stick);
    }
  },

  // Instanced palms with a curved trunk and individual leaflets that sway in the wind.
  buildPalms() {
    const list = this.palms; if (!list.length) return;
    // Taper and bend a single ringed trunk instead of stacking cylinders.
    const topX=.78,topY=8.4;
    const trunkGeo=new THREE.CylinderGeometry(.13,.25,topY,12,104);
    const tp=trunkGeo.attributes.position, bark=[];
    for(let i=0;i<tp.count;i++){
      const y=tp.getY(i)+topY*.5, t=y/topY;
      const ridge=1+.017*Math.sin(y*23)+.38*Math.exp(-y*3.6);
      tp.setXYZ(i,tp.getX(i)*ridge+t*t*topX,y,tp.getZ(i)*ridge);
      const v=.36+.079*Math.sin(y*19)+.086*Math.sin(y*38)+t*.09+.06*Math.sin(i*31.7);
      bark.push(v*.49,v*.35,v*.242);
    }
    trunkGeo.setAttribute('color',new THREE.Float32BufferAttribute(bark,3));
    trunkGeo.computeVertexNormals();
    const trunkMat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.94});
    // Individual pinnae on a curved midrib, with split tips and irregular lengths.
    const rng=U.seeded(501), xyz=[], colors=[], idx=[];
    const vertex=(x,y,z,c)=>{xyz.push(x,y,z);colors.push(c.r,c.g,c.b);return xyz.length/3-1;};
    const leaves=this.quality==='low'?13:21, steps=this.quality==='low'?15:25;
    for(let i=0;i<leaves;i++){
      const a=i*2.4, dx=Math.sin(a),dz=Math.cos(a), slope=1.3+4.8*rng(), len=2.7+rng()*1.8;
      const green=U.C(i%7===0?0x81713f:0x537839).multiplyScalar(.36+rng()*.69);
      const rib=U.C(0x877446);
      const point=(t,side,down,c)=>vertex(topX+dx*len*t+dz*side,topY+slope*t-4.1*t*t-down,dz*len*t-dx*side,c);
      let prev;
      for(let j=0;j<=steps;j++) {
        const t=j/steps, width=.042-.038*t, p=point(t,-width,0,rib),q=point(t,width,0,rib);
        if(prev)idx.push(prev[0],prev[1],q,prev[0],q,p);
        prev=[p,q];
        if(j<2||j===steps)continue;
        for(const s of [-1,1]){
          const lenLeaf=(.18+.56*Math.sin(t*Math.PI))*(.62+rng()*.5), end=s*lenLeaf;
          const droop=lenLeaf*(.42+.7*rng()), offset=.055+.035*rng();
          const c=green.clone().multiplyScalar(.65+rng()*.68);
          const u=point(t-.026,0,0,c),v=point(t+.022,0,0,c);
          const m=point(t+offset*.38-.016,end*.52,droop*.26,c),n=point(t+offset*.38+.02,end*.52,droop*.26,c);
          const tip=point(t+offset,end,droop,c);
          idx.push(u,v,n,u,n,m,m,n,tip);
        }
      }
    }
    const frondGeo=new THREE.BufferGeometry();
    frondGeo.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
    frondGeo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    frondGeo.setIndex(idx);frondGeo.computeVertexNormals();
    const frondMat=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.81});
    this.windUniform = { value: 0 };
    const wind = this.windUniform;
    frondMat.onBeforeCompile = (sh) => {
      sh.uniforms.uWind = wind;
      sh.vertexShader = 'uniform float uWind;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        float sway = max(transformed.y - ${(topY - 0.5).toFixed(2)}, -2.0) + length(transformed.xz) * 0.25;
        #ifdef USE_INSTANCING
          float ph = instanceMatrix[3].x * 0.13 + instanceMatrix[3].z * 0.07;
        #else
          float ph = 0.0;
        #endif
        transformed.x += sin(uWind * 1.3 + ph) * 0.12 * sway;
        transformed.z += cos(uWind * 1.7 + ph) * 0.08 * sway;
        transformed.y += sin(uWind * 2.3 + ph + transformed.x) * 0.05 * sway;`);
    };
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, list.length);
    const fronds = new THREE.InstancedMesh(frondGeo, frondMat, list.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3();
    list.forEach((p, i) => {
      q.setFromEuler(e.set(0, this.rnd() * Math.PI * 2, 0));
      m.compose(v.set(p.x, p.y || this.groundAt(p.x, p.z), p.z), q, s.setScalar(p.s));
      trunks.setMatrixAt(i, m); fronds.setMatrixAt(i, m);
      fronds.setColorAt(i,new THREE.Color().setScalar(.69+this.rnd()*.44));
    });
    trunks.castShadow = fronds.castShadow = true;
    this.group.add(trunks, fronds);
  },

  update(dt, elapsed) {
    Coast.night.value = Env.lights;
    Coast.light.opacity = Env.lights*.31;
    if (this.windUniform) this.windUniform.value = elapsed;
    if (this.poolMat && typeof Env !== 'undefined') { this.poolMat.opacity = Env.lights * 0.17; this.poolMat.visible = Env.lights > 0.02; }
    if (this.beacons) { const on = (elapsed % 1.6) < 0.2; for (const b of this.beacons) b.visible = on; }
  },

  // ---------------- queries ----------------
  // ground height (sidewalk curbs, ramps, pier)
  groundAt(x, z) {
    let g = 0;
    const cell = this.CELL, R = this.ROAD / 2;
    const lx = ((x + this.half) % cell + cell) % cell, lz = ((z + this.half) % cell + cell) % cell;
    if (x > -this.half && x < this.half && z > -this.half && z < this.half && lx > R && lx < cell - R && lz > R && lz < cell - R) g = this.CURB;
    else if (x < -this.half - R && x > -this.half - R - 7) g = this.CURB;
    else if (x <= -this.half - R - 7) g = this.beachHeight(x);
    if (this.pier && x > this.pier.minX && x < this.pier.maxX && z > this.pier.minZ && z < this.pier.maxZ) g = Math.max(g, this.pier.y);
    for (const r of this.ramps) {
      const dx = x - r.x, dz = z - r.z, c = Math.cos(r.yaw), s = Math.sin(r.yaw);
      const lx2 = dx * c - dz * s, lz2 = dx * s + dz * c;  // local frame (inverse yaw rotation)
      if (Math.abs(lx2) <= r.wid / 2 && Math.abs(lz2) <= r.len / 2) g = Math.max(g, r.base + (lz2 + r.len / 2) / r.len * r.h);
    }
    return g;
  },
  beachHeight(x) {
    const x1 = -this.half - this.ROAD / 2 - 6;
    if (x >= x1) return 0;
    return U.lerp(-0.3, 0, U.clamp((x - (this.shoreX - 10)) / (x1 - this.shoreX + 10), 0, 1));
  },
  inWater(x, y = 0) { return x < this.shoreX - 4 && y < 0.6; },

  // Push a circle (cx,cz,r) out of building footprints. Returns corrected {x,z,hit}.
  collide(x, z, r, y = 0) {
    let hit = false, nx = 0, nz = 0;
    for (const b of this.colliders) {
      if (b.h !== undefined && y > b.h) continue;
      if (x > b.minX - r && x < b.maxX + r && z > b.minZ - r && z < b.maxZ + r) {
        const pL = x - (b.minX - r), pR = (b.maxX + r) - x, pT = z - (b.minZ - r), pB = (b.maxZ + r) - z;
        const m = Math.min(pL, pR, pT, pB);
        if (m === pL) { x = b.minX - r; nx = -1; } else if (m === pR) { x = b.maxX + r; nx = 1; } else if (m === pT) { z = b.minZ - r; nz = -1; } else { z = b.maxZ + r; nz = 1; }
        hit = true;
      }
    }
    const limX0 = this.shoreX - 300, limX = this.half + 400, limZ = this.half + 400;
    if (x < limX0) { x = limX0; hit = true; } if (x > limX) { x = limX; hit = true; }
    if (z < -limZ) { z = -limZ; hit = true; } if (z > limZ) { z = limZ; hit = true; }
    return { x, z, hit, nx, nz };
  },
  // does the segment a->b cross a building? returns fraction t of first hit (1 = clear)
  segmentHit(ax, ay, az, bx, by, bz) {
    let best = 1;
    for (const b of this.colliders) {
      // slab test in XZ + height
      let t0 = 0, t1 = 1;
      const d = [bx - ax, bz - az], o = [ax, az], mn = [b.minX, b.minZ], mx = [b.maxX, b.maxZ];
      let ok = true;
      for (let k = 0; k < 2 && ok; k++) {
        if (Math.abs(d[k]) < 1e-6) { if (o[k] < mn[k] || o[k] > mx[k]) ok = false; }
        else { let ta = (mn[k] - o[k]) / d[k], tb = (mx[k] - o[k]) / d[k]; if (ta > tb) [ta, tb] = [tb, ta]; t0 = Math.max(t0, ta); t1 = Math.min(t1, tb); if (t0 > t1) ok = false; }
      }
      if (!ok) continue;
      const yAt = ay + (by - ay) * t0;
      if (b.h !== undefined && yAt > b.h) continue;
      if (t0 < best) best = t0;
    }
    return best;
  },

  nearestLine(v) { let best = this.lines[0]; for (const p of this.lines) if (Math.abs(p - v) < Math.abs(best - v)) best = p; return best; },
  lineIndex(v) { return Math.round((v + this.half) / this.CELL); },

  // random point on a road lane (for spawning cars)
  randomRoadPoint(rng = Math.random) {
    const i = Math.floor(rng() * this.lines.length), along = -this.half + 10 + rng() * (this.span - 20);
    const p = this.lines[i], dir = rng() < 0.5 ? 1 : -1, lane = rng() < 0.5 ? 2.1 : 5.7;
    // right-hand traffic: heading +Z drives on the -X side
    if (rng() < 0.5) return { x: p - dir * lane, z: along, dir: dir > 0 ? 0 : Math.PI, axis: 'z', line: i, sgn: dir, lane };
    return { x: along, z: p + dir * lane, dir: dir > 0 ? Math.PI / 2 : -Math.PI / 2, axis: 'x', line: i, sgn: dir, lane };
  },
  // random sidewalk point (pedestrians)
  randomSidewalkPoint(rng = Math.random, near) {
    let b = this.blocks[Math.floor(rng() * this.blocks.length)];
    if (near) {
      const cand = this.blocks.filter(k => U.dist2(k.cx, k.cz, near.x, near.z) < 150 * 150);
      if (cand.length) b = cand[Math.floor(rng() * cand.length)];
    }
    const h = this.BLOCK / 2 - 2.2, side = Math.floor(rng() * 4), t = (rng() - 0.5) * 2 * h;
    const pts = [[b.cx + t, b.cz - h], [b.cx + h, b.cz + t], [b.cx + t, b.cz + h], [b.cx - h, b.cz + t]];
    return { x: pts[side][0], z: pts[side][1], block: b, side };
  }
};
