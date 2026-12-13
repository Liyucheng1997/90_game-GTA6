// ================= NIGHT STREET LIGHTING =================
// Hundreds of street lamps, promenade globes and neon shopfronts cannot each be a real light,
// so their light is baked once into a top-down irradiance map of the city and sampled by every
// lit material (roads, facades, cars, people) through one shared shader hook. Additive cones
// under the lamp heads show the beams in haze and rain.

const Lighting = {
  u: { lampMap: { value: null }, lampRect: { value: new THREE.Vector4(0, 0, 1, 1) }, lampGain: { value: 0 } },
  strength: 2.4,

  init(scene) {
    this.bake();
    this.cones(scene);
    this.install(scene);
  },

  // top-down map: warm pools under lamps, coloured spill along shopfronts and neon hotels
  bake() {
    const x0 = World.shoreX - 20, x1 = World.half + 60, z0 = -World.half - 60, z1 = World.half + 60;
    this.u.lampRect.value.set(x0, z0, 1 / (x1 - x0), 1 / (z1 - z0));
    const S = 2048, c = Tex.canvas(S, S); if (!c) return;
    const g = c.getContext('2d'), sx = S / (x1 - x0), sz = S / (z1 - z0);
    const X = (x) => (x - x0) * sx, Z = (z) => (z - z0) * sz;
    g.fillStyle = '#000'; g.fillRect(0, 0, S, S);
    g.globalCompositeOperation = 'lighter';
    // light leaking out of ground floors: neon tints on the deco strip, warm elsewhere
    const neon = ['255,70,160', '60,215,255', '255,170,70', '170,110,255'];
    World.lots.forEach((l, i) => {
      const col = l.style === 'deco' ? neon[i % 4] : l.style === 'glass' ? '150,190,255' : '255,165,95';
      const a = l.style === 'deco' ? 0.75 : l.style === 'glass' ? 0.35 : 0.5;
      g.shadowColor = `rgba(${col},${a})`; g.shadowBlur = 7 * sx;
      g.strokeStyle = `rgba(${col},${a * 0.6})`; g.lineWidth = 1.6 * sx;
      g.strokeRect(X(l.cx - l.w / 2 - 0.6), Z(l.cz - l.d / 2 - 0.6), (l.w + 1.2) * sx, (l.d + 1.2) * sz);
    });
    g.shadowBlur = 0;
    const blob = (x, z, r, rgb, a) => {
      const gr = g.createRadialGradient(X(x), Z(z), 0, X(x), Z(z), r * sx);
      gr.addColorStop(0, `rgba(${rgb},${a})`); gr.addColorStop(0.3, `rgba(${rgb},${a * 0.55})`); gr.addColorStop(1, `rgba(${rgb},0)`);
      g.fillStyle = gr; g.fillRect(X(x - r), Z(z - r), 2 * r * sx, 2 * r * sz);
    };
    for (const l of World.lamps) blob(l.x, l.z, 21, '255,172,98', 0.95);
    for (const l of World.coastLamps || []) blob(l[0], l[2], 9, '255,196,128', 0.7);
    const t = new THREE.CanvasTexture(c);
    t.flipY = false; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false;
    this.u.lampMap.value = t;
  },

  cones(scene) {
    const lamps = World.lamps; if (!lamps.length || !U.hasDOM()) return;
    const g = new THREE.ConeGeometry(3.4, 7.1, 14, 3, true); g.translate(0, -3.55, 0);
    const col = [], p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const k = Math.pow(1 + p.getY(i) / 7.1, 2.2); col.push(k, k * 0.74, k * 0.44); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    this.coneMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, opacity: 0, fog: false });
    const mesh = new THREE.InstancedMesh(g, this.coneMat, lamps.length), m = new THREE.Matrix4();
    lamps.forEach((l, i) => mesh.setMatrixAt(i, m.makeTranslation(l.x, 7.3, l.z)));
    mesh.renderOrder = 3; mesh.frustumCulled = false; mesh.visible = false;
    this.coneMesh = mesh;
    scene.add(mesh);
  },

  // one hook for every MeshStandard/Physical material, chained after any hook a material already has
  patch(sh) {
    if (!sh.fragmentShader || sh.fragmentShader.indexOf('#include <lights_fragment_end>') < 0 || sh.fragmentShader.indexOf('lights_physical_fragment') < 0) return;
    if (sh.fragmentShader.indexOf('lampMap') >= 0) return;
    sh.uniforms.lampMap = Lighting.u.lampMap; sh.uniforms.lampRect = Lighting.u.lampRect; sh.uniforms.lampGain = Lighting.u.lampGain;
    sh.vertexShader = 'varying vec3 vLampW;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      vec4 lampWP = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        lampWP = instanceMatrix * lampWP;
      #endif
      vLampW = (modelMatrix * lampWP).xyz;`);
    sh.fragmentShader = 'varying vec3 vLampW; uniform sampler2D lampMap; uniform vec4 lampRect; uniform float lampGain;\n' + sh.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      if (lampGain > 0.001) {
        vec3 lampL = texture2D(lampMap, (vLampW.xz - lampRect.xy) * lampRect.zw).rgb;
        lampL *= (0.3 + 0.7 * lampL) * lampGain;                             // ease the falloff tail
        vec3 lampN = inverseTransformDirection(geometry.normal, viewMatrix);
        float lampH = 1.0 - smoothstep(3.5, 20.0, vLampW.y);                 // fades above lamp height
        float lampF = 0.22 + 0.78 * clamp(lampN.y * 0.62 + 0.52, 0.0, 1.0);  // ground 1, walls ~0.6, soffits ~0.2
        reflectedLight.directDiffuse += lampL * lampH * lampF * material.diffuseColor;
        float lampG = 1.0 - material.specularRoughness;
        reflectedLight.directSpecular += lampL * lampH * lampG * lampG * 0.3 * pow(1.0 - clamp(dot(geometry.normal, geometry.viewDir), 0.0, 1.0), 2.0);
      }`);
  },
  install(scene) {
    const wrap = (m) => {
      if (!m || m.__lamp || !(m.isMeshStandardMaterial || m.isMeshPhysicalMaterial)) return;
      m.__lamp = true;
      if (Object.prototype.hasOwnProperty.call(m, 'onBeforeCompile')) {
        const own = m.onBeforeCompile;
        m.onBeforeCompile = (sh, r) => { own(sh, r); Lighting.patch(sh); };
        m.customProgramCacheKey = () => own.toString() + '|lamp';
        m.needsUpdate = true;
      }
    };
    THREE.Material.prototype.onBeforeCompile = function (sh) { Lighting.patch(sh); };
    scene.traverse(o => { if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(wrap); });
    if (typeof Humanoid !== 'undefined') wrap(Humanoid.material);
    if (typeof World !== 'undefined' && World.mats) for (const k in World.mats) wrap(World.mats[k]);
  },

  update() {
    const night = typeof Env !== 'undefined' ? Env.lights : 0, rain = typeof Weather !== 'undefined' ? Weather.rain : 0;
    this.u.lampGain.value = night * this.strength;
    if (this.coneMesh) { this.coneMesh.visible = night > 0.05; this.coneMat.opacity = night * (0.035 + rain * 0.11); }
  }
};
