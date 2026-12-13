// ================= POST PROCESSING =================
// HDR pipeline: scene -> half-float MSAA target -> bloom mip chain -> cinematic composite
// (exposure, ACES filmic, colour grade, vignette, lens fringing, grain, wasted/busted fades).
// Written against Three.js r128 core only, no examples/ dependencies.

const PostFX = {
  enabled: false,
  params: {
    exposure: 1.0, bloomStrength: 0.75, bloomThreshold: 0.9, bloomRadius: 0.85,
    saturation: .96, contrast: 1.04, tint: new THREE.Vector3(1.0, 0.98, 0.96),
    vignette: 0.31, aberration: 0.00045, grain: 0.017,
    desaturate: 0.0, flash: 0.0, flashColor: new THREE.Vector3(1, 0.1, 0.1), fade: 0.0, speedBlur: 0.0
  },

  init(renderer, quality) {
    this.renderer = renderer;
    const gl = renderer.getContext();
    this.webgl2 = renderer.capabilities.isWebGL2;
    const canFloat = this.webgl2 || !!gl.getExtension('OES_texture_half_float');
    if (!canFloat || quality === 'low') { this.enabled = false; this.fallback(); return; }
    this.enabled = true;
    this.quality = quality;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.outputEncoding = THREE.LinearEncoding;

    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    const opts = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true };
    if (this.webgl2 && THREE.WebGLMultisampleRenderTarget && quality !== 'medium') {
      this.sceneRT = new THREE.WebGLMultisampleRenderTarget(size.x, size.y, opts);
      this.sceneRT.samples = 4;
    } else this.sceneRT = new THREE.WebGLRenderTarget(size.x, size.y, opts);

    this.levels = quality === 'ultra' ? 6 : 5;
    this.mips = [];
    for (let i = 0; i < this.levels; i++) this.mips.push(new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false }));
    this.ups = [];
    for (let i = 0; i < this.levels - 1; i++) this.ups.push(new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false }));

    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null);
    this.quad.frustumCulled = false;
    this.fsScene = new THREE.Scene(); this.fsScene.add(this.quad);

    const vs = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
    this.brightMat = new THREE.ShaderMaterial({
      uniforms: { tex: { value: null }, threshold: { value: 1 }, texel: { value: new THREE.Vector2() } }, vertexShader: vs, depthTest: false, depthWrite: false,
      fragmentShader: `uniform sampler2D tex; uniform float threshold; uniform vec2 texel; varying vec2 vUv;
        vec3 s(vec2 o){ return texture2D(tex, vUv + o*texel).rgb; }
        void main(){
          vec3 c = (s(vec2(-1.,-1.))+s(vec2(1.,-1.))+s(vec2(-1.,1.))+s(vec2(1.,1.)))*0.25;
          float l = max(c.r, max(c.g, c.b));
          // soft knee threshold + firefly suppression
          float k = clamp(l - threshold + 0.5, 0.0, 1.0); k = k*k*0.5;
          float w = max(k, l - threshold) / max(l, 1e-4);
          c *= w; c /= (1.0 + max(c.r, max(c.g, c.b)) * 0.06);
          gl_FragColor = vec4(c, 1.0);
        }`
    });
    this.downMat = new THREE.ShaderMaterial({
      uniforms: { tex: { value: null }, texel: { value: new THREE.Vector2() } }, vertexShader: vs, depthTest: false, depthWrite: false,
      fragmentShader: `uniform sampler2D tex; uniform vec2 texel; varying vec2 vUv;
        void main(){
          vec3 c = texture2D(tex, vUv).rgb * 4.0;
          c += texture2D(tex, vUv + vec2(-1.,-1.)*texel).rgb; c += texture2D(tex, vUv + vec2(1.,-1.)*texel).rgb;
          c += texture2D(tex, vUv + vec2(-1.,1.)*texel).rgb;  c += texture2D(tex, vUv + vec2(1.,1.)*texel).rgb;
          gl_FragColor = vec4(c / 8.0, 1.0);
        }`
    });
    this.upMat = new THREE.ShaderMaterial({
      uniforms: { tex: { value: null }, base: { value: null }, texel: { value: new THREE.Vector2() }, radius: { value: 0.85 } }, vertexShader: vs, depthTest: false, depthWrite: false,
      fragmentShader: `uniform sampler2D tex; uniform sampler2D base; uniform vec2 texel; uniform float radius; varying vec2 vUv;
        void main(){
          vec2 t = texel;
          vec3 c = texture2D(tex, vUv + vec2(-2.,0.)*t).rgb + texture2D(tex, vUv + vec2(2.,0.)*t).rgb
                 + texture2D(tex, vUv + vec2(0.,-2.)*t).rgb + texture2D(tex, vUv + vec2(0.,2.)*t).rgb;
          c += (texture2D(tex, vUv + vec2(-1.,-1.)*t).rgb + texture2D(tex, vUv + vec2(1.,-1.)*t).rgb
              + texture2D(tex, vUv + vec2(-1.,1.)*t).rgb + texture2D(tex, vUv + vec2(1.,1.)*t).rgb) * 2.0;
          c /= 12.0;
          gl_FragColor = vec4(texture2D(base, vUv).rgb + c * radius, 1.0);
        }`
    });
    this.compMat = new THREE.ShaderMaterial({
      uniforms: {
        scene: { value: null }, bloom: { value: null }, time: { value: 0 }, res: { value: new THREE.Vector2() },
        exposure: { value: 1 }, bloomStrength: { value: 0.7 }, saturation: { value: 1 }, contrast: { value: 1 }, tint: { value: new THREE.Vector3(1, 1, 1) },
        vignette: { value: 0.4 }, aberration: { value: 0.001 }, grain: { value: 0.03 }, desaturate: { value: 0 }, flash: { value: 0 }, flashColor: { value: new THREE.Vector3(1, 0, 0) }, fade: { value: 0 }, speedBlur: { value: 0 }
      },
      vertexShader: vs, depthTest: false, depthWrite: false,
      fragmentShader: `uniform sampler2D scene; uniform sampler2D bloom; uniform float time; uniform vec2 res;
        uniform float exposure, bloomStrength, saturation, contrast, vignette, aberration, grain, desaturate, flash, fade, speedBlur;
        uniform vec3 tint, flashColor; varying vec2 vUv;
        vec3 aces(vec3 x){ // Narkowicz ACES fit with a gentle shoulder
          const float a=2.51, b=0.03, c=2.43, d=0.59, e=0.14; return clamp((x*(a*x+b))/(x*(c*x+d)+e), 0.0, 1.0); }
        float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
        void main(){
          vec2 uv = vUv; vec2 cc = uv - 0.5; float r2 = dot(cc, cc);
          vec2 off = cc * r2 * aberration * 5.0;
          vec3 col;
          col.r = texture2D(scene, uv - off).r; col.g = texture2D(scene, uv).g; col.b = texture2D(scene, uv + off).b;
          if (speedBlur > 0.001) { // radial speed blur toward the edges at high speed
            vec3 acc = col; for (int i = 1; i < 6; i++) { acc += texture2D(scene, uv - cc * float(i) * speedBlur * 0.012 * r2 * 4.0).rgb; } col = acc / 6.0; }
          col += texture2D(bloom, uv).rgb * bloomStrength;
          col *= exposure * tint;
          col = aces(col);
          col = pow(col, vec3(1.0/2.2));
          float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
          col = mix(vec3(l), col, saturation * (1.0 - desaturate));
          col = (col - 0.5) * contrast + 0.5;
          // split-tone: warm highlights, teal-violet shadows (the sun-soaked coast look)
          col += vec3(0.015, 0.007, -0.008) * smoothstep(0.45, 1.0, l) + vec3(-0.01, 0.0, 0.03) * (1.0 - smoothstep(0.0, 0.4, l));
          col *= 1.0 - vignette * smoothstep(0.08, 0.75, r2 * 1.6);
          col += (hash(uv * res + fract(time) * 100.0) - 0.5) * grain;
          col = mix(col, flashColor, flash * (0.35 + 0.65 * smoothstep(0.05, 0.5, r2)));
          col = mix(col, vec3(0.0), fade);
          gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
        }`
    });
    this.setSize(size.x, size.y);
  },

  fallback() {
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.outputEncoding = THREE.sRGBEncoding;
  },

  setSize(w, h) {
    if (!this.enabled) return;
    this.sceneRT.setSize(w, h);
    let mw = Math.max(1, w >> 1), mh = Math.max(1, h >> 1);
    for (let i = 0; i < this.levels; i++) {
      this.mips[i].setSize(mw, mh);
      if (i < this.levels - 1) this.ups[i].setSize(mw, mh);
      mw = Math.max(1, mw >> 1); mh = Math.max(1, mh >> 1);
    }
    this.compMat.uniforms.res.value.set(w, h);
  },

  pass(mat, target) {
    this.quad.material = mat;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.fsScene, this.camera);
  },

  render(scene, camera, time) {
    const r = this.renderer;
    Weather.reflect(r, scene, camera);
    if (!this.enabled) { r.setRenderTarget(null); r.render(scene, camera); return; }
    const p = this.params;
    r.setRenderTarget(this.sceneRT);
    r.render(scene, camera);

    // bright pass into mip 0
    const m0 = this.mips[0];
    this.brightMat.uniforms.tex.value = this.sceneRT.texture;
    this.brightMat.uniforms.threshold.value = p.bloomThreshold;
    this.brightMat.uniforms.texel.value.set(1 / this.sceneRT.width, 1 / this.sceneRT.height);
    this.pass(this.brightMat, m0);
    // downsample chain
    for (let i = 1; i < this.levels; i++) {
      const src = this.mips[i - 1];
      this.downMat.uniforms.tex.value = src.texture;
      this.downMat.uniforms.texel.value.set(1 / src.width, 1 / src.height);
      this.pass(this.downMat, this.mips[i]);
    }
    // upsample, accumulating each level onto the next-larger one
    let low = this.mips[this.levels - 1];
    for (let i = this.levels - 2; i >= 0; i--) {
      this.upMat.uniforms.tex.value = low.texture;
      this.upMat.uniforms.base.value = this.mips[i].texture;
      this.upMat.uniforms.texel.value.set(1 / low.width, 1 / low.height);
      this.upMat.uniforms.radius.value = p.bloomRadius;
      this.pass(this.upMat, this.ups[i]);
      low = this.ups[i];
    }
    const u = this.compMat.uniforms;
    u.scene.value = this.sceneRT.texture; u.bloom.value = this.ups[0].texture; u.time.value = time;
    u.exposure.value = p.exposure; u.bloomStrength.value = p.bloomStrength; u.saturation.value = p.saturation; u.contrast.value = p.contrast;
    u.tint.value.copy(p.tint); u.vignette.value = p.vignette; u.aberration.value = p.aberration; u.grain.value = p.grain;
    u.desaturate.value = p.desaturate; u.flash.value = p.flash; u.flashColor.value.copy(p.flashColor); u.fade.value = p.fade; u.speedBlur.value = p.speedBlur;
    this.pass(this.compMat, null);
  }
};
