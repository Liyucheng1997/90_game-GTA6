// ================= CORE UTILITIES =================
// Shared helpers used by every module. Everything is global (no build step).

const U = {
  clamp: (v, a, b) => (v < a ? a : v > b ? b : v),
  lerp: (a, b, t) => a + (b - a) * t,
  smooth: (a, b, x) => { const t = U.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); },
  rand: (a = 0, b = 1) => a + Math.random() * (b - a),
  randi: (a, b) => Math.floor(a + Math.random() * (b - a + 1)),
  pick: (arr) => arr[Math.floor(Math.random() * arr.length)],
  // wrap angle to [-PI, PI]
  wrap(a) { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; },
  // frame-rate independent damping factor
  damp: (rate, dt) => 1 - Math.exp(-rate * dt),
  // sRGB hex -> linear THREE.Color (the post pipeline works in linear space)
  C(hex) { return new THREE.Color(hex).convertSRGBToLinear(); },
  dist2(ax, az, bx, bz) { const dx = ax - bx, dz = az - bz; return dx * dx + dz * dz; },
  // Deterministic PRNG so the city is identical between reloads (and in tests).
  seeded(seed) {
    let s = seed >>> 0;
    return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  },
  hasDOM() { return typeof document !== 'undefined' && typeof document.createElement === 'function'; },
  el(id) { return (typeof document !== 'undefined' && document.getElementById) ? document.getElementById(id) : null; },
  fmtTime(h) { const hh = Math.floor(h) % 24, mm = Math.floor((h % 1) * 60); return String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0'); }
};

// Geometry batcher: pushes many boxes/quads into one BufferGeometry so a whole district
// of buildings costs a handful of draw calls. UVs are in world metres / uvScale so tiling
// textures keep a constant texel density on every face regardless of building size.
class GeoBatch {
  constructor() { this.pos = []; this.nor = []; this.uv = []; this.col = []; this.idx = []; }
  get count() { return this.pos.length / 3; }
  // quad from origin o, edge vectors a (u direction) and b (v direction)
  quad(o, a, b, n, uvO, uvA, uvB, color) {
    const i = this.count;
    const P = [o, [o[0] + a[0], o[1] + a[1], o[2] + a[2]], [o[0] + a[0] + b[0], o[1] + a[1] + b[1], o[2] + a[2] + b[2]], [o[0] + b[0], o[1] + b[1], o[2] + b[2]]];
    const T = [[uvO[0], uvO[1]], [uvO[0] + uvA, uvO[1]], [uvO[0] + uvA, uvO[1] + uvB], [uvO[0], uvO[1] + uvB]];
    for (let k = 0; k < 4; k++) {
      this.pos.push(P[k][0], P[k][1], P[k][2]); this.nor.push(n[0], n[1], n[2]); this.uv.push(T[k][0], T[k][1]);
      if (color) this.col.push(color.r, color.g, color.b); else this.col.push(1, 1, 1);
    }
    this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  // Axis-aligned box. opts: {uv: metres per texture repeat, top:false to skip roof, bottom:false, sides:true, color, uvOffset}
  box(cx, y0, cz, w, h, d, opts = {}) {
    const s = opts.uv || 1, sv = opts.uvy || s, x0 = cx - w / 2, x1 = cx + w / 2, z0 = cz - d / 2, z1 = cz + d / 2, y1 = y0 + h;
    const c = opts.color, vo = (opts.vOffset || 0), uo = opts.uOffset || 0;
    if (opts.sides !== false) {
      this.quad([x0, y0, z1], [w, 0, 0], [0, h, 0], [0, 0, 1], [uo, vo + y0 / sv], w / s, h / sv, c);          // +Z
      this.quad([x1, y0, z0], [-w, 0, 0], [0, h, 0], [0, 0, -1], [uo, vo + y0 / sv], w / s, h / sv, c);        // -Z
      this.quad([x1, y0, z1], [0, 0, -d], [0, h, 0], [1, 0, 0], [uo, vo + y0 / sv], d / s, h / sv, c);        // +X
      this.quad([x0, y0, z0], [0, 0, d], [0, h, 0], [-1, 0, 0], [uo, vo + y0 / sv], d / s, h / sv, c);        // -X
    }
    if (opts.top !== false) this.quad([x0, y1, z1], [w, 0, 0], [0, 0, -d], [0, 1, 0], [x0 / s, z1 / s], w / s, d / s, opts.topColor || c);
    if (opts.bottom) this.quad([x0, y0, z0], [w, 0, 0], [0, 0, d], [0, -1, 0], [0, 0], w / s, d / s, c);
  }
  // horizontal quad on the ground
  flat(cx, y, cz, w, d, opts = {}) {
    const s = opts.uv || 1, x0 = cx - w / 2, z1 = cz + d / 2;
    if (opts.alongX) this.quad([x0, y, z1], [w, 0, 0], [0, 0, -d], [0, 1, 0], [0, 0], w / s, d / s, opts.color);
    else this.quad([x0 + w, y, z1], [0, 0, -d], [-w, 0, 0], [0, 1, 0], [0, 0], d / s, w / s, opts.color);
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.count > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    g.computeBoundingSphere();
    return g;
  }
}

// Merge several (non-indexed or indexed) geometries, each with an optional matrix, into one.
function mergeGeometries(list) {
  const pos = [], nor = [], uv = [], col = [];
  const v = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3();
  for (const item of list) {
    let g = item.geo || item; const m = item.matrix; const color = item.color;
    if (g.index) g = g.toNonIndexed();
    const P = g.attributes.position, N = g.attributes.normal, T = g.attributes.uv;
    if (m) nm.getNormalMatrix(m);
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i); if (m) v.applyMatrix4(m); pos.push(v.x, v.y, v.z);
      if (N) { n.fromBufferAttribute(N, i); if (m) n.applyMatrix3(nm).normalize(); nor.push(n.x, n.y, n.z); } else nor.push(0, 1, 0);
      if (T) uv.push(T.getX(i), T.getY(i)); else uv.push(0, 0);
      if (color) col.push(color.r, color.g, color.b); else col.push(1, 1, 1);
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  out.computeBoundingSphere();
  return out;
}

// Value noise used by procedural textures and terrain.
const Noise = {
  hash(x, y) { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); },
  value(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), w = yf * yf * (3 - 2 * yf);
    const a = this.hash(xi, yi), b = this.hash(xi + 1, yi), c = this.hash(xi, yi + 1), d = this.hash(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * w + (a - b - c + d) * u * w;
  },
  fbm(x, y, oct = 4) { let s = 0, a = 0.5, f = 1; for (let i = 0; i < oct; i++) { s += a * this.value(x * f, y * f); f *= 2; a *= 0.5; } return s; }
};
