// Coastal weather. Wetness lags rainfall, so the road stays glossy as the sky clears.
const Weather = {
  names: ['晴空', '阵雨', '雷暴', '雨后'],
  mode: 0, rain: 0, wet: 0, flash: 0, remaining: 145, thunder: 0, bolt: 6,
  init(scene, quality) {
    const count = { low: 900, medium: 1900, high: 3600, ultra: 5200 }[quality];
    const rng = U.seeded(420), data = [];
    for (let i = 0; i < count; i++) {
      const x = rng() * 42, z = rng() * 42, y = rng() * 23;
      data.push(x, y, z, x, y, z);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(data, 3));
    const ends = new Float32Array(count * 2);
    for (let i = 1; i < ends.length; i += 2) ends[i] = 1;
    geo.setAttribute('tip', new THREE.BufferAttribute(ends, 1));
    this.u = { t: { value: 0 }, amount: { value: 0 }, wind: { value: 5 } };
    this.drops = new THREE.LineSegments(geo, new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false,
      vertexShader: `
        uniform float t, amount, wind;
        attribute float tip;
        varying float alpha;
        void main(){
          vec3 center = cameraPosition - vec3(21.,14.,21.);
          vec3 v = vec3(wind, -20., 1.4);
          vec3 p = center + mod(position + v*t - center, vec3(42.,23.,42.));
          p += v * tip * .027;
          alpha = (.035 + .19 * tip) * amount * (1.-smoothstep(8.,20.,length(p-cameraPosition)));
          gl_Position = projectionMatrix * viewMatrix * vec4(p,1.);
        }`,
      fragmentShader: `varying float alpha; void main(){ gl_FragColor=vec4(.64,.8,1.,alpha); }`
    }));
    this.drops.visible = false;
    this.drops.frustumCulled = false;
    this.drops.renderOrder = 5;
    scene.add(this.drops);
    this.setupMirror(quality);
  },
  change(mode = (this.mode + 1) % 4) {
    this.mode = mode;
    this.remaining = [165, 65, 38, 72][mode];
    this.bolt = 4;
  },
  update(dt) {
    if ((this.remaining -= dt) <= 0) this.change();
    const target = [0, .62, 1, 0][this.mode];
    this.rain += (target - this.rain) * U.damp(.85, dt);
    this.wet += ((target ? 1 : 0) - this.wet) * U.damp(target ? .36 : .042, dt);
    this.flash *= Math.exp(-dt * 8);
    if (this.mode === 2 && (this.bolt -= dt) <= 0) {
      this.flash = .95;
      this.bolt = U.rand(7, 14);
      this.thunder = U.rand(.7, 2.4);
    }
    if (this.thunder > 0 && (this.thunder -= dt) <= 0) Sound.thunder();
    this.u.t.value += dt;
    this.u.amount.value = this.rain;
    this.drops.visible = this.rain > .01;
    this.surface.wet.value = this.wet;
    for (const k of ['road', 'isect', 'sidewalk']) {
      const m = World.mats[k];
      m.roughness = (k === 'sidewalk' ? .9 : .82) - this.wet * .55;
      m.color.setScalar(1 - this.wet * .52);
    }
  },

  // A single reflected view serves asphalt, intersections, pavements and the bay.
  setupMirror(quality) {
    const width = { high: 640, ultra: 960 }[quality];
    this.surface = { wet: { value: 0 }, reflected: { value: null }, mirrorVP: { value: new THREE.Matrix4() }, reflectOn: { value: 0 } };
    if (!width || !PostFX.enabled) return;
    this.rt = new THREE.WebGLRenderTarget(width, width * 9 / 16, { type: THREE.HalfFloatType });
    this.mirror = new THREE.PerspectiveCamera();
    const u = this.surface;
    u.reflected.value = this.rt.texture;
    Object.assign(Water.mat.uniforms, u);
    this.omit = [this.drops, Water.mesh, ...World.group.children.filter(o =>
      ['batch_road','batch_isect','batch_sidewalk','batch_sand','batch_ground','batch_grass'].includes(o.name))];
    for (const k of ['road', 'isect', 'sidewalk']) {
      const m = World.mats[k];
      m.onBeforeCompile = shader => {
        Object.assign(shader.uniforms, u);
        shader.vertexShader = 'varying vec3 streetPos;\n' + shader.vertexShader.replace(
          '#include <begin_vertex>', '#include <begin_vertex>\n streetPos = (modelMatrix * vec4(position,1.)).xyz;');
        shader.fragmentShader = `
          varying vec3 streetPos;
          uniform mat4 mirrorVP;
          uniform sampler2D reflected;
          uniform float wet, reflectOn;
        ` + shader.fragmentShader
          .replace('#include <tonemapping_fragment>', `
          if (reflectOn > .5 && wet > .01) {
            vec4 q = mirrorVP * vec4(streetPos.x, .01, streetPos.z, 1.);
            vec2 uvR = .5 + .5 * q.xy / q.w;
            vec2 p = streetPos.xz;
            float pool = smoothstep(.3,1.4, sin(p.x*.9+sin(p.y)) + sin(p.y*1.7+.3*p.x) + .4*sin(p.x*4.+p.y*5.));
            float ripple = sin(p.x*51.+p.y*35.) * sin(p.y*59.);
            uvR.y += ripple * (.004 - .003 * pool);
            vec2 b = vec2(.001,.006) * (1.-pool*.8);
            vec3 c = texture2D(reflected,uvR).rgb * .4 +
              .3*(texture2D(reflected,uvR+b).rgb + texture2D(reflected,uvR-b).rgb);
            float grazing = pow(1.-clamp(normalize(cameraPosition-streetPos).y,0.,1.),3.);
            gl_FragColor.rgb = mix(gl_FragColor.rgb, c, wet*(.08+.48*grazing+.18*pool));
          }
          #include <tonemapping_fragment>`);
      };
    }
  },
  reflect(renderer, scene, camera) {
    if (!this.rt) return;
    const u = this.surface;
    const nearSea = camera.position.x < World.shoreX + 108 && camera.getWorldDirection(new THREE.Vector3()).x < .75;
    u.reflectOn.value = nearSea || this.wet > .01 ? 1 : 0;
    if (!u.reflectOn.value) return;
    const m = this.mirror;
    m.position.copy(camera.position);
    m.position.y = .02 - m.position.y;
    const dir = camera.getWorldDirection(new THREE.Vector3());
    dir.y *= -1;
    m.lookAt(dir.add(m.position));
    m.projectionMatrix.copy(camera.projectionMatrix);
    m.updateMatrixWorld();
    u.mirrorVP.value.multiplyMatrices(m.projectionMatrix, m.matrixWorldInverse);
    const vis = this.omit.map(o => o.visible);
    const auto = renderer.shadowMap.autoUpdate;
    this.omit.forEach(o => o.visible = false);
    renderer.shadowMap.autoUpdate = false;
    try {
      renderer.setRenderTarget(this.rt);
      renderer.render(scene, m);
    } finally {
      renderer.shadowMap.autoUpdate = auto;
      this.omit.forEach((o, i) => o.visible = vis[i]);
      renderer.setRenderTarget(null);
    }
  }
};
