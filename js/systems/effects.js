// ================= EFFECTS =================
// GPU point particles (smoke, fire, sparks, blood, dust, water spray), dynamic skid-mark
// ribbons, bullet tracers, pooled flash lights and explosions with camera shake.

const PARTICLE_VS = `
attribute float size; attribute vec4 tint; varying vec4 vTint;
uniform float scale;
void main(){ vTint = tint; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = size * scale / max(-mv.z, 0.1); gl_Position = projectionMatrix * mv; }`;
const PARTICLE_FS = `
uniform sampler2D map; uniform float useMap; varying vec4 vTint;
void main(){
  vec2 c = gl_PointCoord - 0.5; float r = length(c) * 2.0;
  float a = useMap > 0.5 ? texture2D(map, gl_PointCoord).a : (1.0 - smoothstep(0.2, 1.0, r));
  gl_FragColor = vec4(vTint.rgb, vTint.a * a);
  if (gl_FragColor.a < 0.004) discard;
  #include <encodings_fragment>
}`;

class ParticlePool {
  constructor(scene, max, additive, map) {
    this.max = max; this.n = 0;
    this.p = new Float32Array(max * 3); this.v = new Float32Array(max * 3); this.life = new Float32Array(max); this.age = new Float32Array(max);
    this.size0 = new Float32Array(max); this.size1 = new Float32Array(max); this.col = new Float32Array(max * 4); this.drag = new Float32Array(max); this.grav = new Float32Array(max);
    const g = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(new Float32Array(max * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.sizeAttr = new THREE.BufferAttribute(new Float32Array(max), 1).setUsage(THREE.DynamicDrawUsage);
    this.tintAttr = new THREE.BufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.posAttr); g.setAttribute('size', this.sizeAttr); g.setAttribute('tint', this.tintAttr);
    g.setDrawRange(0, 0);
    this.mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: map }, useMap: { value: map ? 1 : 0 }, scale: { value: 600 } },
      vertexShader: PARTICLE_VS, fragmentShader: PARTICLE_FS, transparent: true, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending
    });
    this.points = new THREE.Points(g, this.mat); this.points.frustumCulled = false; this.points.renderOrder = 5;
    scene.add(this.points);
    this.geo = g;
  }
  emit(x, y, z, vx, vy, vz, life, s0, s1, r, gg, b, a, drag = 1, grav = 0) {
    let i = this.n < this.max ? this.n++ : Math.floor(Math.random() * this.max);
    this.p[i * 3] = x; this.p[i * 3 + 1] = y; this.p[i * 3 + 2] = z;
    this.v[i * 3] = vx; this.v[i * 3 + 1] = vy; this.v[i * 3 + 2] = vz;
    this.life[i] = life; this.age[i] = 0; this.size0[i] = s0; this.size1[i] = s1; this.drag[i] = drag; this.grav[i] = grav;
    this.col[i * 4] = r; this.col[i * 4 + 1] = gg; this.col[i * 4 + 2] = b; this.col[i * 4 + 3] = a;
  }
  update(dt) {
    let w = 0;
    const P = this.posAttr.array, S = this.sizeAttr.array, T = this.tintAttr.array;
    for (let i = 0; i < this.n; i++) {
      this.age[i] += dt;
      if (this.age[i] >= this.life[i]) continue;
      // compact live particles to the front
      if (w !== i) {
        for (let k = 0; k < 3; k++) { this.p[w * 3 + k] = this.p[i * 3 + k]; this.v[w * 3 + k] = this.v[i * 3 + k]; }
        for (let k = 0; k < 4; k++) this.col[w * 4 + k] = this.col[i * 4 + k];
        this.life[w] = this.life[i]; this.age[w] = this.age[i]; this.size0[w] = this.size0[i]; this.size1[w] = this.size1[i]; this.drag[w] = this.drag[i]; this.grav[w] = this.grav[i];
      }
      const d = Math.exp(-this.drag[w] * dt);
      this.v[w * 3] *= d; this.v[w * 3 + 1] = this.v[w * 3 + 1] * d - this.grav[w] * dt; this.v[w * 3 + 2] *= d;
      this.p[w * 3] += this.v[w * 3] * dt; this.p[w * 3 + 1] += this.v[w * 3 + 1] * dt; this.p[w * 3 + 2] += this.v[w * 3 + 2] * dt;
      const t = this.age[w] / this.life[w];
      P[w * 3] = this.p[w * 3]; P[w * 3 + 1] = this.p[w * 3 + 1]; P[w * 3 + 2] = this.p[w * 3 + 2];
      S[w] = U.lerp(this.size0[w], this.size1[w], t);
      T[w * 4] = this.col[w * 4]; T[w * 4 + 1] = this.col[w * 4 + 1]; T[w * 4 + 2] = this.col[w * 4 + 2];
      T[w * 4 + 3] = this.col[w * 4 + 3] * (1 - t) * Math.min(1, this.age[w] * 12);
      w++;
    }
    this.n = w;
    this.geo.setDrawRange(0, w);
    this.posAttr.needsUpdate = this.sizeAttr.needsUpdate = this.tintAttr.needsUpdate = true;
  }
}

const Effects = {
  shake: 0,
  init(scene) {
    this.scene = scene;
    const smokeTex = Tex.smoke();
    this.smoke = new ParticlePool(scene, 1400, false, smokeTex);
    this.glow = new ParticlePool(scene, 1200, true, null);
    // skid marks: ring buffer of quads
    this.skidMax = 900; this.skidN = 0;
    const g = new THREE.BufferGeometry();
    this.skidPos = new Float32Array(this.skidMax * 12); this.skidAlpha = new Float32Array(this.skidMax * 4);
    g.setAttribute('position', new THREE.BufferAttribute(this.skidPos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('alpha', new THREE.BufferAttribute(this.skidAlpha, 1).setUsage(THREE.DynamicDrawUsage));
    const idx = []; for (let i = 0; i < this.skidMax; i++) idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
    g.setIndex(idx);
    this.skidGeo = g;
    const skidMat = new THREE.ShaderMaterial({
      vertexShader: 'attribute float alpha; varying float vA; void main(){ vA = alpha; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'varying float vA; void main(){ gl_FragColor = vec4(0.02,0.02,0.025, vA*0.55); }',
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
    });
    this.skidMesh = new THREE.Mesh(g, skidMat); this.skidMesh.frustumCulled = false; this.skidMesh.renderOrder = 1;
    scene.add(this.skidMesh);
    this.lastSkid = new Map();
    // tracers
    this.tracerMax = 64;
    const tg = new THREE.BufferGeometry();
    this.tracerPos = new Float32Array(this.tracerMax * 6); this.tracerCol = new Float32Array(this.tracerMax * 6); this.tracerAge = new Float32Array(this.tracerMax).fill(9);
    tg.setAttribute('position', new THREE.BufferAttribute(this.tracerPos, 3).setUsage(THREE.DynamicDrawUsage));
    tg.setAttribute('color', new THREE.BufferAttribute(this.tracerCol, 3).setUsage(THREE.DynamicDrawUsage));
    this.tracers = new THREE.LineSegments(tg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.tracers.frustumCulled = false; scene.add(this.tracers);
    this.tracerI = 0;
    // light pool for flashes (muzzle, explosions)
    this.lights = [];
    for (let i = 0; i < 4; i++) { const l = new THREE.PointLight(0xffaa55, 0, 18, 2); scene.add(l); this.lights.push({ l, t: 0, dur: 0.1, peak: 0 }); }
    this.fires = [];
  },

  flash(pos, color, intensity, range, dur) {
    const s = this.lights.reduce((a, b) => (a.t / a.dur > b.t / b.dur ? a : b));
    let slot = this.lights.find(o => o.t >= o.dur) || s;
    slot.l.position.copy(pos); slot.l.color.setHex(color); slot.l.distance = range; slot.peak = intensity; slot.t = 0; slot.dur = dur;
  },
  muzzle(pos, dir) {
    for (let i = 0; i < 6; i++) this.glow.emit(pos.x + dir.x * i * 0.05, pos.y + dir.y * i * 0.05, pos.z + dir.z * i * 0.05, dir.x * 6, dir.y * 6, dir.z * 6, 0.05, 0.35 - i * 0.03, 0.1, 6, 3.5, 1.2, 1, 8);
    this.smoke.emit(pos.x, pos.y, pos.z, dir.x * 1.5, 0.4, dir.z * 1.5, 0.6, 0.15, 0.6, 0.7, 0.7, 0.7, 0.25, 3);
    this.flash(pos, 0xffb060, 6, 9, 0.06);
  },
  tracer(a, b) {
    const i = this.tracerI = (this.tracerI + 1) % this.tracerMax;
    this.tracerPos.set([a.x, a.y, a.z, b.x, b.y, b.z], i * 6);
    this.tracerAge[i] = 0;
  },
  impact(pos, normal, kind) {
    if (kind === 'blood') return this.blood(pos, 6);
    for (let i = 0; i < 8; i++) this.glow.emit(pos.x, pos.y, pos.z, (normal.x + (Math.random() - 0.5)) * 6, (normal.y + Math.random()) * 4, (normal.z + (Math.random() - 0.5)) * 6, 0.25 + Math.random() * 0.2, 0.08, 0.02, 5, 3, 1, 1, 1, 14);
    for (let i = 0; i < 3; i++) this.smoke.emit(pos.x, pos.y, pos.z, normal.x * 1.2, 0.5, normal.z * 1.2, 0.8, 0.2, 1.0, 0.75, 0.7, 0.65, 0.4, 2);
  },
  blood(pos, n) {
    for (let i = 0; i < n; i++) this.smoke.emit(pos.x, pos.y, pos.z, (Math.random() - 0.5) * 3, Math.random() * 2.5, (Math.random() - 0.5) * 3, 0.5 + Math.random() * 0.4, 0.12, 0.3, 0.35, 0.01, 0.01, 0.9, 1.5, 9);
  },
  splash(pos, n = 12) {
    for (let i = 0; i < n; i++) this.smoke.emit(pos.x, pos.y, pos.z, (Math.random() - 0.5) * 4, 2 + Math.random() * 4, (Math.random() - 0.5) * 4, 0.9, 0.3, 1.1, 0.85, 0.92, 0.95, 0.7, 1, 9);
  },
  tireSmoke(pos, amount) {
    this.smoke.emit(pos.x + (Math.random() - 0.5) * 0.4, pos.y + 0.25, pos.z + (Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 1.5, 0.6 + Math.random() * 0.8, (Math.random() - 0.5) * 1.5, 1.3 + Math.random() * 0.8, 0.6, 3.2 + amount * 2, 0.88, 0.88, 0.9, 0.22 + amount * 0.25, 1.4);
  },
  dust(pos) { this.smoke.emit(pos.x, pos.y + 0.2, pos.z, (Math.random() - 0.5) * 2, 0.5, (Math.random() - 0.5) * 2, 1.2, 0.5, 2.5, 0.8, 0.7, 0.55, 0.35, 1.5); },
  engineSmoke(pos, dark) { this.smoke.emit(pos.x, pos.y, pos.z, (Math.random() - 0.5) * 0.6, 1.6 + Math.random(), (Math.random() - 0.5) * 0.6, 1.6, 0.5, 2.8, dark ? 0.12 : 0.55, dark ? 0.12 : 0.55, dark ? 0.13 : 0.58, dark ? 0.6 : 0.35, 0.8); },
  fire(pos, scale = 1) {
    this.glow.emit(pos.x + (Math.random() - 0.5) * 0.8 * scale, pos.y, pos.z + (Math.random() - 0.5) * 0.8 * scale, 0, 2 + Math.random() * 2, 0, 0.45 + Math.random() * 0.3, 1.2 * scale, 0.3, 4, 1.4, 0.3, 0.8, 1);
  },
  explosion(pos) {
    for (let i = 0; i < 60; i++) {
      const a = Math.random() * Math.PI * 2, e = Math.random() * 1.2, s = 4 + Math.random() * 10;
      this.glow.emit(pos.x, pos.y + 0.8, pos.z, Math.cos(a) * Math.cos(e) * s, Math.sin(e) * s + 2, Math.sin(a) * Math.cos(e) * s, 0.4 + Math.random() * 0.5, 2.5, 0.5, 6, 2.2, 0.5, 1, 3, 2);
    }
    for (let i = 0; i < 30; i++) this.glow.emit(pos.x, pos.y + 1, pos.z, (Math.random() - 0.5) * 30, Math.random() * 20, (Math.random() - 0.5) * 30, 1 + Math.random(), 0.15, 0.05, 6, 3, 1, 1, 0.5, 18);
    for (let i = 0; i < 40; i++) this.smoke.emit(pos.x + (Math.random() - 0.5) * 3, pos.y + 1 + Math.random() * 2, pos.z + (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 5, 2 + Math.random() * 4, (Math.random() - 0.5) * 5, 3 + Math.random() * 3, 2, 9, 0.08, 0.08, 0.09, 0.75, 0.8);
    this.flash(new THREE.Vector3(pos.x, pos.y + 2, pos.z), 0xff8830, 60, 60, 0.6);
    this.fires.push({ pos: pos.clone(), t: 12 });
  },

  skid(key, x, z, yaw, w, strength) {
    const last = this.lastSkid.get(key);
    const y = World.groundAt(x, z) + 0.025;
    if (last && Math.hypot(x - last.x, z - last.z) < 3 && Math.hypot(x - last.x, z - last.z) > 0.25) {
      const i = this.skidN % this.skidMax; this.skidN++;
      const c = Math.cos(yaw) * w, s = -Math.sin(yaw) * w;
      this.skidPos.set([last.x - c, last.y, last.z - s, last.x + c, last.y, last.z + s, x + c, y, z + s, x - c, y, z - s], i * 12);
      const a = U.clamp(strength, 0.2, 1);
      this.skidAlpha.set([last.a, last.a, a, a], i * 4);
      this.skidGeo.attributes.position.needsUpdate = true; this.skidGeo.attributes.alpha.needsUpdate = true;
      this.lastSkid.set(key, { x, y, z, a });
    } else if (!last || Math.hypot(x - last.x, z - last.z) >= 3) this.lastSkid.set(key, { x, y, z, a: U.clamp(strength, 0.2, 1) });
  },
  endSkid(key) { this.lastSkid.delete(key); },

  update(dt, camera) {
    this.smoke.update(dt); this.glow.update(dt);
    const h = (camera && camera.isPerspectiveCamera) ? (window.innerHeight || 800) / (2 * Math.tan(camera.fov * Math.PI / 360)) : 600;
    this.smoke.mat.uniforms.scale.value = h; this.glow.mat.uniforms.scale.value = h;
    for (let i = 0; i < this.tracerMax; i++) {
      this.tracerAge[i] += dt;
      const k = Math.max(0, 1 - this.tracerAge[i] / 0.08) * 3;
      this.tracerCol.set([k * 1.0, k * 0.85, k * 0.5, k * 0.6, k * 0.4, k * 0.2], i * 6);
    }
    this.tracers.geometry.attributes.position.needsUpdate = true; this.tracers.geometry.attributes.color.needsUpdate = true;
    for (const s of this.lights) { s.t += dt; s.l.intensity = s.t < s.dur ? s.peak * (1 - s.t / s.dur) : 0; }   // never toggle visibility: that recompiles every shader
    for (let i = this.fires.length - 1; i >= 0; i--) {
      const f = this.fires[i]; f.t -= dt;
      if (Math.random() < 0.8) this.fire(f.pos, U.clamp(f.t / 6, 0.4, 1.4));
      if (Math.random() < 0.3) this.engineSmoke(new THREE.Vector3(f.pos.x, f.pos.y + 1.5, f.pos.z), true);
      if (f.t <= 0) this.fires.splice(i, 1);
    }
    this.shake = Math.max(0, this.shake - dt * 2.5);
  }
};
