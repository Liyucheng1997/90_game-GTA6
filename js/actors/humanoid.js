// ================= HUMANOID: code-built skinned character =================
// A rigidly-skinned SkinnedMesh with an 18-bone skeleton. All body parts (torso, limbs,
// head, hair, clothes) are merged into one geometry with vertex colours, so each person is a
// single draw call. Procedural animation drives walk/run/idle/aim/jump/swim/death poses.

const BONES = ['root', 'hips', 'spine', 'chest', 'neck', 'head',
  'shoulderL', 'elbowL', 'wristL', 'shoulderR', 'elbowR', 'wristR',
  'hipL', 'kneeL', 'ankleL', 'hipR', 'kneeR', 'ankleR'];
const BONE_PARENT = [-1, 0, 1, 2, 3, 4, 3, 6, 7, 3, 9, 10, 1, 12, 13, 1, 15, 16];

const SKIN_TONES = [0xf1d0b5, 0xe0ac7e, 0xc68863, 0x9c6644, 0x6e4530, 0xf5dccb];
const HAIR_TONES = [0x1c1410, 0x3b2516, 0x6b4a2b, 0xc9a26b, 0x2a2a2a, 0x8a3b22];
const SHIRT_TONES = [0xff7aa2, 0x4fd1c5, 0xf6e05e, 0xffffff, 0x9f7aea, 0xf6ad55, 0x63b3ed, 0x2d3748, 0xe53e3e, 0x68d391, 0xfbb6ce];
const PANTS_TONES = [0x2a4365, 0x1a202c, 0xe2d6c0, 0x4a5568, 0x744210, 0xffffff, 0x3c366b];

const Humanoid = {
  material: null,
  mat() {
    if (!this.material) this.material = new THREE.MeshStandardMaterial({ vertexColors: true, skinning: true, roughness: 0.72, metalness: 0.0 });
    return this.material;
  },

  randomLook(rng = Math.random, kind = 'civ') {
    const pick = (a) => a[Math.floor(rng() * a.length)];
    const female = rng() < 0.48;
    const look = {
      female, skin: pick(SKIN_TONES), hair: pick(HAIR_TONES), shirt: pick(SHIRT_TONES), pants: pick(PANTS_TONES),
      shoes: rng() < 0.5 ? 0xf7fafc : 0x2d2d2d, shorts: rng() < 0.45, sleeves: rng() < 0.6 ? 'short' : (rng() < 0.5 ? 'none' : 'long'),
      hairStyle: female ? (rng() < 0.5 ? 'long' : 'bun') : (rng() < 0.2 ? 'bald' : 'short'), shades: rng() < 0.35, cap: !female && rng() < 0.2,
      height: (female ? 0.94 : 1.0) * (0.95 + rng() * 0.1), build: 0.9 + rng() * 0.25
    };
    if (kind === 'cop') Object.assign(look, { shirt: 0x24324f, pants: 0x1a2236, shoes: 0x111111, shorts: false, sleeves: 'short', cap: true, capColor: 0x1a2236, shades: rng() < 0.6, badge: true });
    if (kind === 'player') Object.assign(look, { female: false, skin: 0xd9a57a, hair: 0x22180f, shirt: 0xf27fa6, pants: 0xe8dcc6, shoes: 0xf7fafc, shorts: false, sleeves: 'short', hairStyle: 'short', shades: false, cap: false, height: 1.0, build: 1.05, hawaiian: true });
    return look;
  },

  // Build a SkinnedMesh for a look. Returns {mesh, bones:{name:Bone}}
  create(look) {
    const H = look.height, W = look.build, F = look.female;
    const C = (hex) => new THREE.Color(hex).convertSRGBToLinear();
    const skin = C(look.skin), shirt = C(look.shirt), pants = C(look.pants), shoes = C(look.shoes), hair = C(look.hair);
    // joint positions in bind pose (metres, character faces +Z, left = +X)
    const sw = (F ? 0.17 : 0.2) * W, hw = (F ? 0.105 : 0.095) * W;
    const J = {
      root: [0, 0, 0], hips: [0, 0.95, 0], spine: [0, 1.04, 0], chest: [0, 1.24, 0], neck: [0, 1.47, 0], head: [0, 1.56, 0],
      shoulderL: [sw, 1.43, 0], elbowL: [sw + 0.03, 1.15, -0.01], wristL: [sw + 0.04, 0.89, 0.01],
      shoulderR: [-sw, 1.43, 0], elbowR: [-sw - 0.03, 1.15, -0.01], wristR: [-sw - 0.04, 0.89, 0.01],
      hipL: [hw, 0.93, 0], kneeL: [hw, 0.51, 0.01], ankleL: [hw, 0.09, -0.01],
      hipR: [-hw, 0.93, 0], kneeR: [-hw, 0.51, 0.01], ankleR: [-hw, 0.09, -0.01]
    };
    for (const k in J) J[k] = [J[k][0], J[k][1] * H, J[k][2] * H];

    const parts = [];
    const v3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);
    // tapered elliptical limb between two points
    const limb = (a, b, r0, r1, color, bone, depth = 1, seg = 9) => {
      const A = v3(a), B = v3(b), len = A.distanceTo(B);
      const g = new THREE.CylinderGeometry(r1, r0, len, seg, 2);
      g.scale(1, 1, depth);
      const dir = B.clone().sub(A).normalize(), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      const m = new THREE.Matrix4().compose(A.clone().add(B).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1));
      parts.push({ geo: g, matrix: m, color, bone });
    };
    const blob = (c, sx, sy, sz, color, bone, seg = 12) => {
      const g = new THREE.SphereGeometry(1, seg, Math.max(6, seg >> 1)); g.scale(sx, sy, sz);
      parts.push({ geo: g, matrix: new THREE.Matrix4().makeTranslation(c[0], c[1], c[2]), color, bone });
    };
    const box = (c, sx, sy, sz, color, bone, rx = 0) => {
      const g = new THREE.BoxGeometry(sx, sy, sz);
      parts.push({ geo: g, matrix: new THREE.Matrix4().makeRotationX(rx).setPosition(c[0], c[1], c[2]), color, bone });
    };
    const bi = (n) => BONES.indexOf(n);
    const legCol = pants, shinCol = look.shorts ? skin : pants;
    // pelvis + torso
    blob([0, J.hips[1] - 0.01, 0], 0.18 * W * (F ? 1.08 : 1), 0.12, 0.12 * W, pants, bi('hips'));
    box([0, J.hips[1] + 0.05, 0], 0.34 * W, 0.05, 0.22 * W, C(0x2a2018), bi('hips'));   // belt
    limb([0, J.spine[1] - 0.02, 0], [0, J.chest[1], 0], (F ? 0.14 : 0.15) * W, 0.16 * W, shirt, bi('spine'), 0.68);
    limb([0, J.chest[1] - 0.04, 0], [0, J.neck[1] - 0.02, 0], 0.175 * W, (F ? 0.16 : 0.2) * W, shirt, bi('chest'), 0.62);
    blob([0, J.neck[1] - 0.04, 0], (F ? 0.16 : 0.2) * W, 0.06, 0.11 * W, shirt, bi('chest'));
    if (F) { blob([0.065, J.chest[1] + 0.1, 0.07], 0.07, 0.065, 0.06, shirt, bi('chest'), 8); blob([-0.065, J.chest[1] + 0.1, 0.07], 0.07, 0.065, 0.06, shirt, bi('chest'), 8); }
    if (look.hawaiian) { // open collar + flower print dots
      box([0, J.neck[1] - 0.09, 0.1], 0.08, 0.12, 0.02, skin, bi('chest'));
      const pr = U.seeded(7);
      for (let i = 0; i < 26; i++) { const a = pr() * Math.PI * 2, y = J.spine[1] + pr() * 0.4; blob([Math.sin(a) * 0.165 * W, y, Math.cos(a) * 0.11 * W], 0.025, 0.025, 0.012, C(pr() < 0.5 ? 0xffe066 : 0x2ec4b6), bi(y > J.chest[1] ? 'chest' : 'spine'), 5); }
    }
    if (look.badge) box([0.08, J.chest[1] + 0.1, 0.115], 0.04, 0.05, 0.01, C(0xf0c040), bi('chest'));
    // neck + head
    limb(J.neck, [0, J.head[1] + 0.02, 0], 0.052, 0.048, skin, bi('neck'));
    const hc = [0, J.head[1] + 0.11, 0.005];
    blob(hc, 0.095, 0.118, 0.108, skin, bi('head'), 16);
    blob([0, hc[1] - 0.06, 0.04], 0.07, 0.05, 0.07, skin, bi('head'), 10);         // jaw
    box([0, hc[1] - 0.005, 0.105], 0.022, 0.04, 0.03, skin, bi('head'), -0.3);      // nose
    blob([0.093, hc[1], 0], 0.015, 0.028, 0.02, skin, bi('head'), 6); blob([-0.093, hc[1], 0], 0.015, 0.028, 0.02, skin, bi('head'), 6); // ears
    if (look.shades) box([0, hc[1] + 0.02, 0.098], 0.17, 0.035, 0.02, C(0x111111), bi('head'));
    else { blob([0.035, hc[1] + 0.02, 0.095], 0.014, 0.01, 0.006, C(0x1a1a1a), bi('head'), 6); blob([-0.035, hc[1] + 0.02, 0.095], 0.014, 0.01, 0.006, C(0x1a1a1a), bi('head'), 6); }
    box([0, hc[1] - 0.05, 0.1], 0.04, 0.008, 0.01, C(0x7a3b3b), bi('head'));        // mouth
    if (look.hairStyle !== 'bald') {
      const g = new THREE.SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.55); g.scale(0.102, 0.125, 0.115);
      parts.push({ geo: g, matrix: new THREE.Matrix4().makeRotationX(-0.25).setPosition(hc[0], hc[1] + 0.012, hc[2] - 0.01), color: hair, bone: bi('head') });
      if (look.hairStyle === 'long') box([0, hc[1] - 0.08, -0.07], 0.19, 0.26, 0.07, hair, bi('head'));
      if (look.hairStyle === 'bun') blob([0, hc[1] + 0.08, -0.09], 0.05, 0.05, 0.05, hair, bi('head'), 8);
    }
    if (look.cap) {
      const cc = C(look.capColor || look.shirt);
      const g = new THREE.SphereGeometry(1, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.5); g.scale(0.108, 0.08, 0.118);
      parts.push({ geo: g, matrix: new THREE.Matrix4().makeTranslation(hc[0], hc[1] + 0.04, hc[2]), color: cc, bone: bi('head') });
      box([0, hc[1] + 0.045, 0.13], 0.15, 0.012, 0.09, cc, bi('head'));
    }
    // arms
    for (const s of ['L', 'R']) {
      const sh = J['shoulder' + s], el = J['elbow' + s], wr = J['wrist' + s];
      blob(sh, 0.065 * W, 0.065, 0.065, shirt, bi('chest'), 8);
      const upperCol = look.sleeves === 'none' ? skin : shirt, foreCol = look.sleeves === 'long' ? shirt : skin;
      limb(sh, el, 0.052 * W, 0.044, upperCol, bi('shoulder' + s));
      blob(el, 0.043, 0.043, 0.043, foreCol, bi('elbow' + s), 6);
      limb(el, wr, 0.042, 0.033, foreCol, bi('elbow' + s));
      box([wr[0], wr[1] - 0.07, wr[2]], 0.035, 0.14, 0.075, skin, bi('wrist' + s));
    }
    // legs
    for (const s of ['L', 'R']) {
      const hp = J['hip' + s], kn = J['knee' + s], an = J['ankle' + s];
      limb(hp, kn, (F ? 0.085 : 0.08) * W, 0.06, legCol, bi('hip' + s));
      blob(kn, 0.058, 0.06, 0.06, shinCol, bi('knee' + s), 6);
      limb(kn, an, 0.058, 0.043, shinCol, bi('knee' + s));
      box([an[0], 0.045, 0.045], 0.095, 0.09, 0.26, shoes, bi('ankle' + s));
      box([an[0], 0.008, 0.045], 0.1, 0.018, 0.27, C(0xf0f0f0), bi('ankle' + s));
    }

    // merge with rigid skin weights
    const pos = [], nor = [], col = [], si = [], sw4 = [];
    const v = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3();
    for (const p of parts) {
      const g = p.geo.index ? p.geo.toNonIndexed() : p.geo;
      nm.getNormalMatrix(p.matrix);
      const P = g.attributes.position, N = g.attributes.normal;
      for (let i = 0; i < P.count; i++) {
        v.fromBufferAttribute(P, i).applyMatrix4(p.matrix); pos.push(v.x, v.y, v.z);
        n.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); nor.push(n.x, n.y, n.z);
        col.push(p.color.r, p.color.g, p.color.b); si.push(p.bone, 0, 0, 0); sw4.push(1, 0, 0, 0);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw4, 4));
    geo.computeBoundingSphere();

    // skeleton
    const bones = BONES.map(() => new THREE.Bone());
    BONES.forEach((name, i) => {
      bones[i].name = name;
      const p = J[name], par = BONE_PARENT[i];
      if (par < 0) bones[i].position.set(p[0], p[1], p[2]);
      else { const q = J[BONES[par]]; bones[i].position.set(p[0] - q[0], p[1] - q[1], p[2] - q[2]); bones[par].add(bones[i]); }
    });
    const mesh = new THREE.SkinnedMesh(geo, this.mat());
    mesh.add(bones[0]);
    mesh.updateMatrixWorld(true);
    mesh.bind(new THREE.Skeleton(bones));
    mesh.castShadow = true; mesh.receiveShadow = true;
    const map = {}; BONES.forEach((nme, i) => { map[nme] = bones[i]; });
    return { mesh, bones: map, rest: { hipsY: J.hips[1] } };
  }
};

// Procedural animator shared by player, pedestrians and police.
class Rig {
  constructor(look) {
    const r = Humanoid.create(look);
    this.mesh = r.mesh; this.b = r.bones; this.hipsY = r.rest.hipsY;
    this.phase = Math.random() * 6; this.blend = 0; this.dead = 0; this.deathDir = 1;
    this.aim = 0; this.air = 0; this.swim = 0; this.lean = 0;
  }
  // state: {speed, run, aim, air, swim, dead, panic, sit, t}
  animate(dt, s) {
    const b = this.b, t = s.t || 0;
    const speed = s.speed || 0;
    const gait = U.clamp(speed / 7, 0, 1);              // 0 walk .. 1 sprint
    this.phase += dt * (speed > 0.2 ? 4.2 + speed * 1.05 : 0);
    this.blend += ((speed > 0.3 ? 1 : 0) - this.blend) * U.damp(8, dt);
    this.aim += ((s.aim ? 1 : 0) - this.aim) * U.damp(14, dt);
    this.air += ((s.air ? 1 : 0) - this.air) * U.damp(10, dt);
    this.swim += ((s.swim ? 1 : 0) - this.swim) * U.damp(4, dt);
    const ph = this.phase, m = this.blend;
    const A = U.lerp(0.42, 0.82, gait) * m;
    const sinP = Math.sin(ph), cosP = Math.cos(ph);

    // legs
    b.hipL.rotation.set(-sinP * A, 0, 0.02);
    b.hipR.rotation.set(sinP * A, 0, -0.02);
    const kneeAmp = U.lerp(0.55, 1.5, gait) * m;
    b.kneeL.rotation.x = Math.max(0, cosP) * kneeAmp + 0.05;
    b.kneeR.rotation.x = Math.max(0, -cosP) * kneeAmp + 0.05;
    b.ankleL.rotation.x = -b.kneeL.rotation.x * 0.3 + b.hipL.rotation.x * -0.2;
    b.ankleR.rotation.x = -b.kneeR.rotation.x * 0.3 + b.hipR.rotation.x * -0.2;
    // arms swing opposite to legs
    const armA = U.lerp(0.35, 0.9, gait) * m;
    const breathe = Math.sin(t * 1.8) * 0.02;
    b.shoulderL.rotation.set(sinP * armA, 0, -0.08 - breathe);
    b.shoulderR.rotation.set(-sinP * armA, 0, 0.08 + breathe);
    b.elbowL.rotation.set(-0.15 - U.lerp(0.2, 1.3, gait) * m - Math.max(0, -sinP) * 0.3 * m, 0, 0);
    b.elbowR.rotation.set(-0.15 - U.lerp(0.2, 1.3, gait) * m - Math.max(0, sinP) * 0.3 * m, 0, 0);
    // torso
    b.hips.position.y = this.hipsY + (Math.abs(cosP) * U.lerp(0.025, 0.06, gait) - 0.02) * m;
    b.hips.rotation.set(0, sinP * 0.12 * m, 0);
    b.spine.rotation.set(U.lerp(0.02, 0.22, gait) * m + breathe, -sinP * 0.1 * m, 0);
    b.chest.rotation.set(breathe * 0.5, -sinP * 0.08 * m, 0);
    b.head.rotation.set(-U.lerp(0.0, 0.15, gait) * m + (s.look || 0), 0, 0);
    b.neck.rotation.set(0, 0, 0);

    // jumping / falling: tuck legs, arms up
    if (this.air > 0.01) {
      const a = this.air;
      b.hipL.rotation.x = U.lerp(b.hipL.rotation.x, -0.7, a); b.hipR.rotation.x = U.lerp(b.hipR.rotation.x, -0.2, a);
      b.kneeL.rotation.x = U.lerp(b.kneeL.rotation.x, 1.2, a); b.kneeR.rotation.x = U.lerp(b.kneeR.rotation.x, 0.6, a);
      b.shoulderL.rotation.z = U.lerp(b.shoulderL.rotation.z, -0.9, a); b.shoulderR.rotation.z = U.lerp(b.shoulderR.rotation.z, 0.9, a);
    }
    // swimming: horizontal body, crawl stroke
    if (this.swim > 0.01) {
      const w = this.swim, sp = t * 4;
      b.hips.rotation.x = U.lerp(b.hips.rotation.x, 1.35, w);
      b.spine.rotation.x = U.lerp(b.spine.rotation.x, 0.05, w);
      b.head.rotation.x = U.lerp(b.head.rotation.x, -0.9, w);
      b.shoulderL.rotation.x = U.lerp(b.shoulderL.rotation.x, -Math.PI + Math.sin(sp) * 1.4, w);
      b.shoulderR.rotation.x = U.lerp(b.shoulderR.rotation.x, -Math.PI - Math.sin(sp) * 1.4, w);
      b.hipL.rotation.x = U.lerp(b.hipL.rotation.x, 0.3 + Math.sin(sp * 2) * 0.3, w);
      b.hipR.rotation.x = U.lerp(b.hipR.rotation.x, 0.3 - Math.sin(sp * 2) * 0.3, w);
    }
    // aiming: right arm straight toward the camera's aim, left hand supports
    if (this.aim > 0.01) {
      const a = this.aim, pitch = s.aimPitch || 0;
      b.shoulderR.rotation.x = U.lerp(b.shoulderR.rotation.x, -Math.PI / 2 - pitch, a);
      b.shoulderR.rotation.z = U.lerp(b.shoulderR.rotation.z, 0.12, a);
      b.shoulderR.rotation.y = U.lerp(b.shoulderR.rotation.y, 0.0, a);
      b.elbowR.rotation.x = U.lerp(b.elbowR.rotation.x, 0, a);
      b.shoulderL.rotation.x = U.lerp(b.shoulderL.rotation.x, -Math.PI / 2 - pitch + 0.15, a);
      b.shoulderL.rotation.z = U.lerp(b.shoulderL.rotation.z, -0.75, a);
      b.elbowL.rotation.x = U.lerp(b.elbowL.rotation.x, -0.5, a);
      b.chest.rotation.y = U.lerp(b.chest.rotation.y, 0.25, a);
    }
    // hands up (surrender / panic)
    if (s.handsUp) {
      b.shoulderL.rotation.set(-0.2, 0, -2.6); b.shoulderR.rotation.set(-0.2, 0, 2.6);
      b.elbowL.rotation.x = -0.6; b.elbowR.rotation.x = -0.6;
    }
    // death: fall and go limp
    this.dead += ((s.dead ? 1 : 0) - this.dead) * U.damp(s.dead ? 5 : 20, dt);
    if (this.dead > 0.001) {
      const d = this.dead, dir = this.deathDir;
      b.hips.position.y = U.lerp(b.hips.position.y, 0.14, d);
      b.hips.rotation.x = U.lerp(b.hips.rotation.x, dir * -Math.PI / 2, d);
      b.spine.rotation.x = U.lerp(b.spine.rotation.x, 0.0, d); b.chest.rotation.y = U.lerp(b.chest.rotation.y, 0.2, d);
      b.head.rotation.y = U.lerp(b.head.rotation.y, 0.6, d);
      b.shoulderL.rotation.z = U.lerp(b.shoulderL.rotation.z, -1.3, d); b.shoulderR.rotation.z = U.lerp(b.shoulderR.rotation.z, 1.1, d);
      b.shoulderL.rotation.x = U.lerp(b.shoulderL.rotation.x, 0.3, d); b.shoulderR.rotation.x = U.lerp(b.shoulderR.rotation.x, -0.4, d);
      b.hipL.rotation.z = U.lerp(b.hipL.rotation.z, 0.25, d); b.hipR.rotation.z = U.lerp(b.hipR.rotation.z, -0.15, d);
      b.kneeL.rotation.x = U.lerp(b.kneeL.rotation.x, 0.4, d); b.kneeR.rotation.x = U.lerp(b.kneeR.rotation.x, 0.1, d);
    }
  }
}

// Small weapon models (pistol / SMG) parented to the right wrist bone.
function makeGunMesh(kind = 'pistol') {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0x1b1c20, roughness: 0.35, metalness: 0.8 });
  const len = kind === 'smg' ? 0.32 : 0.2;
  const slide = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.045, len), mat); slide.position.set(0, 0.02, len / 2 - 0.03);
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.1, 0.045), mat); grip.position.set(0, -0.03, 0); grip.rotation.x = 0.25;
  g.add(slide, grip);
  if (kind === 'smg') { const mag = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.12, 0.03), mat); mag.position.set(0, -0.05, 0.1); g.add(mag); }
  g.position.set(0, -0.1, 0.03); g.rotation.x = Math.PI / 2;
  g.userData.muzzle = new THREE.Object3D(); g.userData.muzzle.position.set(0, 0.02, len - 0.02); g.add(g.userData.muzzle);
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return g;
}
