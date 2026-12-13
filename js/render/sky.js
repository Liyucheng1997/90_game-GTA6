// ================= SKY, TIME OF DAY, LIGHTING =================
// Procedural sky dome (gradient atmosphere, sun/moon, drifting clouds, stars), a keyframed
// day-night cycle that drives sun, hemisphere light, fog, exposure and every night-time
// emissive in the city, plus a PMREM environment map re-baked from the sky for reflections.

const SKY_VS = `varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`;
const SKY_FS = `
uniform vec3 sunDir, zenith, horizon, ground, sunColor, glowColor; uniform float night, time, cloudCover;
varying vec3 vDir;
float h21(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++){ s += a * vnoise(p); p = p * 2.03 + 7.1; a *= 0.5; } return s; }
void main(){
  vec3 d = normalize(vDir); float h = d.y;
  float t = pow(max(h, 0.0), 0.34);
  vec3 col = mix(horizon, zenith, t);
  float sd = max(dot(d, sunDir), 0.0);
  // horizon haze band and forward-scattered sun glow
  col += glowColor * pow(sd, 6.0) * (1.0 - t) * 0.9;
  col += glowColor * pow(sd, 48.0) * 0.6;
  col += sunColor * smoothstep(0.99946, 0.99961, sd) * 8.0 * (1.0 - night);
  // moon opposite the sun
  float md = max(dot(d, -sunDir), 0.0);
  col += vec3(0.9, 0.95, 1.1) * smoothstep(0.99955, 0.99975, md) * 3.0 * night;
  col += vec3(0.12, 0.16, 0.25) * pow(md, 30.0) * night * 0.6;
  // stars
  if (night > 0.01 && h > 0.0) {
    vec3 sp = d * 180.0; vec3 ci = floor(sp); vec3 cf = fract(sp) - 0.5;
    float st = fract(sin(dot(ci, vec3(12.989, 78.233, 37.719))) * 43758.5453);
    float tw = 0.65 + 0.35 * sin(time * 2.5 + st * 80.0);
    float star = step(0.985, st) * smoothstep(0.22, 0.0, length(cf)) * (st - 0.985) * 66.0;
    col += vec3(0.9, 0.95, 1.0) * star * tw * night * smoothstep(0.02, 0.3, h) * 2.2;
  }
  // cloud layer projected onto a plane
  if (h > 0.0) {
    vec2 uv = d.xz / (h + 0.34) * 4.3 + vec2(time * 0.006, time * 0.002);
    float n = fbm(uv) + fbm(uv*4.)*.24 + vnoise(uv*61.)*.036 - .128;
    float c = smoothstep(.84 - cloudCover*.83, .95 - cloudCover*.85, n) * smoothstep(.005, .12, h);
    float lit = 0.55 + 0.45 * fbm(uv * 1.7 + sunDir.xz * 0.6);
    vec3 cc = mix(horizon * 0.55 + zenith * 0.2, sunColor * 0.6 + glowColor * 0.6, lit * (0.4 + 0.6 * pow(sd, 3.0)));
    cc = mix(cc, vec3(0.03, 0.035, 0.06), night * 0.85);
    cc = mix(cc, zenith*.55 + horizon*.16, smoothstep(.54,.79,n));
    cc += smoothstep(.14,.45,h) * vec3(.32,.33,.32) * (1.-night) * (1.-smoothstep(.42,.75,cloudCover));
    cc += glowColor * pow(sd,4.) * 1.3 * (1.-c);
    col = mix(col, cc, c * .9);
  }
  col = mix(col, ground, smoothstep(0.0, -0.08, h));
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <encodings_fragment>
}`;

// Keyframes: hour, zenith, horizon, sun colour, sun intensity, hemi sky, hemi ground, hemi int, exposure, glow, night-lights
const TOD_KEYS = [
  [0, 0x050812, 0x18203a, 0x8fa6ff, 0.22, 0x26365e, 0x120f1c, 0.35, 1.45, 0x101830, 1],
  [4.8, 0x080d1d, 0x2a2f52, 0x9fb0ff, 0.18, 0x2c3a62, 0x14111f, 0.35, 1.4, 0x1c1e3c, 1],
  [6.0, 0x34406e, 0xf2a37c, 0xffa069, 1.2, 0x8790b8, 0x4a3540, 0.6, 1.15, 0xff8a5a, 0.6],
  [7.5, 0x4f86c6, 0xf6d2b0, 0xffd4a8, 2.0, 0xa8c2e8, 0x6b5a4e, 0.62, 0.95, 0xffc08a, 0],
  [12, 0x2f6fc4, 0xb9d8f2, 0xfff3e2, 2.45, 0xbfd7f4, 0x7c705e, 0.62, 0.82, 0xfff0d8, 0],
  [16, 0x3b74c0, 0xd6dcea, 0xffe2bf, 2.3, 0xb4c9ea, 0x7a6555, 0.6, 0.86, 0xffd2a0, 0],
  [17.8, 0x10437d, 0xa2c2d7, 0xffcf9a, 1.6, 0x8eabc8, 0x7a6560, 0.6, 0.95, 0xff8a4a, 0.0],
  [18.7, 0x312c72, 0xff936a, 0xff9967, 1.3, 0x9599c2, 0x754057, 0.65, 1.05, 0xff6348, 0.55],
  [19.6, 0x141a3a, 0x7a4a72, 0xd06a6a, 0.4, 0x3e4470, 0x2a1c2c, 0.42, 1.3, 0x8a3a6a, 1],
  [21, 0x070b1a, 0x26254a, 0x8fa6ff, 0.22, 0x28385e, 0x140f1c, 0.36, 1.45, 0x22224a, 1],
  [24, 0x050812, 0x18203a, 0x8fa6ff, 0.22, 0x26365e, 0x120f1c, 0.35, 1.45, 0x101830, 1]
];

const Env = {
  hours: 17.65,          // start at golden hour
  daySpeed: 1 / 60,     // game hours per real second (24 min full day)
  lights: 0,            // 0 = daytime, 1 = full night lighting
  nightMats: [],        // {mat, base} emissive intensities scaled by night factor
  sunDir: new THREE.Vector3(),
  _c: {},

  init(scene, renderer, quality) {
    this.scene = scene; this.renderer = renderer; this.quality = quality;
    const u = this.uniforms = {
      sunDir: { value: new THREE.Vector3(0, 1, 0) }, zenith: { value: new THREE.Color() }, horizon: { value: new THREE.Color() },
      ground: { value: new THREE.Color() }, sunColor: { value: new THREE.Color() }, glowColor: { value: new THREE.Color() },
      night: { value: 0 }, time: { value: 0 }, cloudCover: { value: 0.42 }
    };
    this.skyMat = new THREE.ShaderMaterial({ uniforms: u, vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), this.skyMat);
    this.sky.scale.setScalar(900); this.sky.frustumCulled = false; this.sky.renderOrder = -10;
    scene.add(this.sky);

    this.hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 0.6);
    scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xffffff, 2);
    const shadowRes = { low: 1024, medium: 2048, high: 4096, ultra: 4096 }[quality] || 2048;
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(shadowRes, shadowRes);
    const s = this.shadowSpan = { low: 85, medium: 80, high: 72, ultra: 95 }[quality] || 80;
    Object.assign(this.sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 1, far: 600 });
    this.sun.shadow.bias = -0.00012; this.sun.shadow.normalBias = 0.027;
    scene.add(this.sun); scene.add(this.sun.target);
    scene.fog = new THREE.FogExp2(0x000000, 0.0022);

    // environment map baked from a dedicated sky-only scene
    if (renderer && THREE.PMREMGenerator) {
      this.pmrem = new THREE.PMREMGenerator(renderer);
      this.envScene = new THREE.Scene();
      const envMat = new THREE.ShaderMaterial({ uniforms: u, vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, toneMapped: false });
      const envSky = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), envMat);
      envSky.scale.setScalar(100); envSky.renderOrder = -1; this.envScene.add(envSky);   // drawn first: it ignores depth
      // a dark city-coloured lower hemisphere so reflections are not lit from below
      const floor = new THREE.Mesh(new THREE.CircleGeometry(100, 24), new THREE.MeshBasicMaterial({ color: 0x1a1820 }));
      floor.rotation.x = -Math.PI / 2; floor.position.y = -2; this.envScene.add(floor);
      this.floorMat = floor.material;
      // a ring of distant building silhouettes, so glass and paint reflect a city and not a bare horizon
      // (cut-out, never blended: the PMREM target is RGBE-encoded and blending corrupts it)
      const sc = typeof Tex !== 'undefined' ? Tex.canvas(1024, 128) : null;
      if (sc) {
        const g = sc.getContext('2d'), nc = Tex.canvas(1024, 128), ng = nc.getContext('2d'), r = U.seeded(77);
        for (let x = 0; x < 1024;) {
          const w = 14 + r() * 44, h = 18 + Math.pow(r(), 2.2) * 100, v = 150 + r() * 70;
          g.fillStyle = `rgb(${v},${v + 8},${Math.min(255, v + 22)})`; g.fillRect(x, 128 - h, w - 2, h);
          ng.fillStyle = '#0b0d14'; ng.fillRect(x, 128 - h, w - 2, h);
          for (let wy = 128 - h + 4; wy < 124; wy += 6) for (let wx = x + 3; wx < x + w - 5; wx += 5) if (r() < 0.3) { ng.fillStyle = r() < 0.7 ? '#ffd9a0' : '#bfe6ff'; ng.fillRect(wx, wy, 2, 3); }
          x += w;
        }
        this.skylineDay = new THREE.CanvasTexture(sc); this.skylineNight = new THREE.CanvasTexture(nc);
        this.skylineMat = new THREE.MeshBasicMaterial({ map: this.skylineDay, alphaTest: 0.5, side: THREE.BackSide });
        const ring = new THREE.Mesh(new THREE.CylinderGeometry(94, 94, 36, 48, 1, true), this.skylineMat);
        ring.position.y = 16; this.envScene.add(ring);
      }
    }
    this.envTimer = 0;
    this.update(0, new THREE.Vector3(), true);
  },

  // Probe at street height. Only static architecture, palms and sky enter the
  // capture, so the hero vehicle cannot reflect itself. Refresh one face at a time.
  streetProbe(focus, scene, cars) {
    if (!this.pmrem || !PostFX.enabled || this.quality==='medium') return;
    if (!this.probe) {
      this.cube=new THREE.WebGLCubeRenderTarget(128,{type:THREE.HalfFloatType,format:THREE.RGBAFormat});
      this.probe=new THREE.CubeCamera(.35,430,this.cube);
      this.probeFace=0;
      this.probeFrame=0;
    }
    const p=this.probe, r=this.renderer;
    if(this.localRT && ++this.probeFrame%6) return;
    if(this.probeFace===0){
      if(this.localRT && p.position.distanceTo(focus)<9 && this.envRT===this.probeSky) return;
      this.probeSky=this.envRT;
      p.position.copy(focus); p.position.y+=1.36; p.updateMatrixWorld(true);
    }
    const skip=scene.children.filter(o=>o.visible && !o.isLight && o!==this.sky && o!==World.group);
    const auto=r.shadowMap.autoUpdate, previous=r.getRenderTarget();
    try {
      r.shadowMap.autoUpdate=false;
      for(const o of skip)o.visible=false;
      do {
        r.setRenderTarget(this.cube,this.probeFace);
        r.render(scene,p.children[this.probeFace]);
        this.probeFace=(this.probeFace+1)%6;
      } while (!this.localRT && this.probeFace);
      if(!this.probeFace) {
        const old=this.localRT;
        this.localRT=this.pmrem.fromCubemap(this.cube.texture);
        VehicleKit.mats.glass.envMap=this.localRT.texture;
        VehicleKit.mats.chrome.envMap=this.localRT.texture;
        for(const car of cars.concat(Police.cars)) car.paint.envMap=this.localRT.texture;
        if(old) old.dispose();
      }
    } finally {
      r.setRenderTarget(previous); r.shadowMap.autoUpdate=auto;
      for(const o of skip)o.visible=true;
    }
  },

  // register a material whose emissive should glow at night (windows, neon, lamps)
  night(mat, base = 1, day = 0) { this.nightMats.push({ mat, base, day }); mat.emissiveIntensity = day; return mat; },

  sample(h) {
    for (let i = 0; i < TOD_KEYS.length - 1; i++) {
      const a = TOD_KEYS[i], b = TOD_KEYS[i + 1];
      if (h >= a[0] && h <= b[0]) return { a, b, t: (h - a[0]) / (b[0] - a[0]) };
    }
    return { a: TOD_KEYS[0], b: TOD_KEYS[0], t: 0 };
  },
  col(idx, s, out) { const ca = this._tmpA || (this._tmpA = new THREE.Color()), cb = this._tmpB || (this._tmpB = new THREE.Color()); ca.setHex(s.a[idx]); cb.setHex(s.b[idx]); return out.copy(ca).lerp(cb, s.t).convertSRGBToLinear(); },
  num(idx, s) { return U.lerp(s.a[idx], s.b[idx], s.t); },

  update(dt, focus, force) {
    this.hours = (this.hours + dt * this.daySpeed) % 24;
    const h = this.hours, s = this.sample(h), u = this.uniforms;
    u.time.value += dt;
    // sun path: rises over the city in the east (+x), sets over the ocean in the west (-x)
    // sunrise 06:00, sunset 19:15 (long subtropical evenings), night spans the rest
    const phi = h >= 6 && h < 19.25 ? (h - 6) / 13.25 * Math.PI : Math.PI + (((h - 19.25) + 24) % 24) / 10.75 * Math.PI;
    this.sunDir.set(Math.cos(phi), Math.sin(phi) * 0.88, -0.48).normalize();
    u.sunDir.value.copy(this.sunDir);
    this.col(1, s, u.zenith.value); this.col(2, s, u.horizon.value); this.col(3, s, u.sunColor.value); this.col(9, s, u.glowColor.value);
    u.ground.value.copy(u.horizon.value).multiplyScalar(0.35);
    const rain = Weather.rain;
    u.cloudCover.value = .378 + rain * .48;
    const grey = this._grey || (this._grey = new THREE.Color());
    grey.setRGB(.22,.29,.4).multiplyScalar(1 - this.num(10,s)*.9);
    u.zenith.value.lerp(grey, rain*.7).addScalar(Weather.flash);
    u.horizon.value.lerp(grey, rain*.88).addScalar(Weather.flash*.7);
    u.glowColor.value.multiplyScalar(1 - .98*rain);
    u.sunColor.value.multiplyScalar(1 - rain);
    const lights = Math.max(this.num(10, s), rain*.72); this.lights = lights;
    u.night.value = U.smooth(0.3, 1, lights);

    const dayUp = this.sunDir.y > -0.02;
    this.col(3, s, this.sun.color);
    this.sun.intensity = this.num(4, s) * (dayUp ? U.smooth(-0.02, 0.08, this.sunDir.y) : 0) + (dayUp ? 0 : 0.18);
    const lightDir = dayUp ? this.sunDir : this._moon || (this._moon = new THREE.Vector3());
    if (!dayUp) { this._moon.copy(this.sunDir).negate(); this._moon.y = Math.max(0.35, this._moon.y); this._moon.normalize(); this.sun.color.setRGB(0.45, 0.55, 0.85); }
    this.col(5, s, this.hemi.color); this.col(6, s, this.hemi.groundColor); this.hemi.intensity = this.num(7, s);

    this.sun.intensity *= (1 - .9 * rain);
    this.hemi.intensity += Weather.flash * 3 + .08;
    // fog takes the horizon colour so geometry melts into the sky
    this.scene.fog.color.copy(u.horizon.value).lerp(u.zenith.value, 0.25);
    this.scene.fog.density = 0.00125 + lights * 0.0009 + rain * .0032;
    if (typeof PostFX !== 'undefined') {
      PostFX.params.exposure = this.num(8, s) * U.lerp(.64, 1.05, lights);
      if (!PostFX.enabled && this.renderer) this.renderer.toneMappingExposure = this.num(8, s);
      PostFX.params.bloomThreshold = U.lerp(1.42, 0.94, lights);
      PostFX.params.bloomStrength = U.lerp(0.12, 0.28, lights);
      // depth effects: humid coastal haze that glows toward the sun, shafts at low sun
      const P = PostFX.params, fc = this.scene.fog.color;
      const low = dayUp ? 1 - U.smooth(0.1, 0.5, this.sunDir.y) : 0;          // golden-hour factor
      const up = dayUp ? U.smooth(-0.02, 0.07, this.sunDir.y) : 0;
      P.sunDir.copy(lightDir);
      P.hazeColor.set(fc.r, fc.g, fc.b).multiplyScalar(0.92);
      P.hazeDensity = 0.001 + low * 0.0006 + lights * 0.0009 + rain * 0.0045;
      const sc = this.sun.color, k = dayUp ? this.sun.intensity * (0.16 + 0.2 * low) : 0.05;
      P.sunScatter.set(sc.r * k, sc.g * k, sc.b * k);
      P.raysColor.set(sc.r, sc.g, sc.b).multiplyScalar(0.55 + 0.6 * low);
      P.raysStrength = (dayUp ? (0.28 + 0.75 * low) * up : 0.1) * (1 - rain);
    }

    // shadow camera follows the focus point, snapped to texels to stop shimmering
    if (focus) {
      const span = this.shadowSpan * 2 / this.sun.shadow.mapSize.x;
      // slide the shadow box ahead of the camera so its texels land where the player is looking
      const vd = this.viewDir, lead = this.shadowSpan * 0.42;
      const fx = Math.round((focus.x + (vd ? vd.x * lead : 0)) / span) * span, fz = Math.round((focus.z + (vd ? vd.z * lead : 0)) / span) * span;
      this.sun.target.position.set(fx, 0, fz);
      this.sun.position.set(fx + lightDir.x * 250, lightDir.y * 250, fz + lightDir.z * 250);
      this.sky.position.copy(focus);
    }
    for (const n of this.nightMats) n.mat.emissiveIntensity = U.lerp(n.day, n.base, lights);

    this.envTimer -= dt;
    if (this.pmrem && (force || this.envTimer <= 0)) {
      this.envTimer = 3;
      this.floorMat.color.copy(this.hemi.groundColor).multiplyScalar(0.5);
      if (this.skylineMat) {   // silhouettes take the ambient colour by day and show lit windows at night
        const nightSky = lights > 0.5;
        this.skylineMat.map = nightSky ? this.skylineNight : this.skylineDay;
        if (nightSky) this.skylineMat.color.setScalar(1.7);
        else this.skylineMat.color.copy(this.hemi.color).multiplyScalar(this.hemi.intensity * 0.8).lerp(this.scene.fog.color, 0.4);
      }
      const old = this.envRT;
      this.envRT = this.pmrem.fromScene(this.envScene, 0, 0.1, 200);
      this.scene.environment = this.envRT.texture;
      if (old) old.dispose();
    }
  }
};
