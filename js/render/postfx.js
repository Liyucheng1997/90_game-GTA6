// ================= POST PROCESSING =================
// HDR pipeline: scene -> half-float MSAA target with a depth texture -> half-res ambient
// occlusion (depth-aware blur) -> quarter-res sun shafts -> bloom mip chain -> cinematic
// composite (AO, ground haze with sun in-scatter, shafts, sharpen, exposure, ACES filmic,
// colour grade, vignette, lens fringing, grain, wasted/busted fades).
// Written against Three.js r128 core only, no examples/ dependencies.

const PostFX = {
  enabled: false,
  params: {
    exposure: 1.0, bloomStrength: 0.75, bloomThreshold: 0.9, bloomRadius: 0.85,
    saturation: 1.08, contrast: 1.07, tint: new THREE.Vector3(1.0, 0.98, 0.96),
    vignette: 0.31, aberration: 0.00045, grain: 0.017,
    desaturate: 0.0, flash: 0.0, flashColor: new THREE.Vector3(1, 0.1, 0.1), fade: 0.0, speedBlur: 0.0,
    // depth-based effects (driven by Env every frame)
    aoRadius: 1.1, aoIntensity: 2.4, aoStrength: 0.95, sharpen: 0.32,
    hazeDensity: 0.0022, hazeFalloff: 0.045, hazeColor: new THREE.Vector3(0.5, 0.6, 0.7), sunScatter: new THREE.Vector3(1, 0.8, 0.6),
    raysStrength: 0.0, raysColor: new THREE.Vector3(1, 0.85, 0.6), sunDir: new THREE.Vector3(0, 1, 0), debug: 0,
    dof: 0.5, dofFocus: 8, dofRange: 320        // depth of field: amount, focus distance (m), distance to full blur (m)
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
    // the main pass also resolves depth into a texture: AO, haze and shafts need no extra scene pass
    this.depthTex = new THREE.DepthTexture(size.x, size.y);
    this.depthTex.type = THREE.UnsignedIntType; this.depthTex.minFilter = this.depthTex.magFilter = THREE.NearestFilter;
    const opts = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true, depthTexture: this.depthTex };
    const small = () => new THREE.WebGLRenderTarget(1, 1, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
    this.aoRT = small(); this.aoBlurRT = small(); this.rayRT = small();
    const hdr = () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
    this.dofA = hdr(); this.dofB = hdr();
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
    const DEPTH = `uniform sampler2D tDepth; uniform vec4 proj; // (1/P00, 1/P11, near, far)
        float viewZ(vec2 uv){ float d = texture2D(tDepth, uv).x; return (proj.z * proj.w) / ((proj.w - proj.z) * d - proj.w); }
        vec3 posAt(vec2 uv){ float z = viewZ(uv); return vec3((uv * 2.0 - 1.0) * proj.xy * -z, z); }`;
    // Scalable ambient obscurance: spiral taps in screen space, normals rebuilt from depth.
    this.aoMat = new THREE.ShaderMaterial({
      uniforms: { tDepth: { value: this.depthTex }, proj: { value: new THREE.Vector4() }, res: { value: new THREE.Vector2() }, texel: { value: new THREE.Vector2() }, radius: { value: 0.85 }, intensity: { value: 1 } },
      vertexShader: vs, depthTest: false, depthWrite: false,
      fragmentShader: `${DEPTH} uniform vec2 res, texel; uniform float radius, intensity; varying vec2 vUv;
        void main(){
          if (texture2D(tDepth, vUv).x >= 0.99999) { gl_FragColor = vec4(1.0); return; }
          vec3 P = posAt(vUv);
          vec3 Pr = posAt(vUv + vec2(texel.x, 0.)), Pl = posAt(vUv - vec2(texel.x, 0.)), Pu = posAt(vUv + vec2(0., texel.y)), Pd = posAt(vUv - vec2(0., texel.y));
          vec3 dx = abs(Pr.z - P.z) < abs(P.z - Pl.z) ? Pr - P : P - Pl;
          vec3 dy = abs(Pu.z - P.z) < abs(P.z - Pd.z) ? Pu - P : P - Pd;
          vec3 N = normalize(cross(dx, dy));
          float rPix = min(radius * res.y * 0.5 / (proj.y * -P.z), 90.0);
          float fade = 1.0 - smoothstep(60.0, 110.0, -P.z);
          if (rPix < 1.0 || fade <= 0.0) { gl_FragColor = vec4(1.0); return; }
          float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831853;
          float bias = 0.02 + 0.0025 * -P.z, sum = 0.0;
          for (int i = 0; i < 11; i++) {
            float a = (float(i) + 0.5) / 11.0, ang = n + float(i) * 2.3999632;
            vec3 Q = posAt(vUv + vec2(cos(ang), sin(ang)) * sqrt(a) * rPix / res);
            vec3 v = Q - P; float vv = dot(v, v);
            sum += max(0.0, dot(v, N) - bias) / (vv + 0.015) * max(0.0, 1.0 - vv / (radius * radius * 3.0));
          }
          float ao = clamp(1.0 - intensity * radius * sum / 11.0 * 1.6, 0.0, 1.0);
          gl_FragColor = vec4(vec3(mix(1.0, ao, fade)), 1.0);
        }`
    });
    this.aoBlurMat = new THREE.ShaderMaterial({
      uniforms: { tDepth: { value: this.depthTex }, proj: { value: new THREE.Vector4() }, tex: { value: null }, dir: { value: new THREE.Vector2() } },
      vertexShader: vs, depthTest: false, depthWrite: false,
      fragmentShader: `${DEPTH} uniform sampler2D tex; uniform vec2 dir; varying vec2 vUv;
        void main(){
          float z0 = viewZ(vUv), sum = 0.0, wsum = 0.0;
          for (int i = -4; i <= 4; i++) {
            vec2 uv = vUv + dir * float(i);
            float w = exp(-float(i * i) / 9.0) * exp(-abs(viewZ(uv) - z0) * 6.0 / max(-z0 * 0.06, 0.05));
            sum += texture2D(tex, uv).r * w; wsum += w;
          }
          gl_FragColor = vec4(vec3(sum / max(wsum, 1e-4)), 1.0);
        }`
    });
    // Sun shafts: march from each pixel toward the sun, counting unoccluded sky near the disc.
    this.rayMat = new THREE.ShaderMaterial({
      uniforms: { tDepth: { value: this.depthTex }, sunUV: { value: new THREE.Vector2() }, aspect: { value: 1 } },
      vertexShader: vs, depthTest: false, depthWrite: false,
      fragmentShader: `uniform sampler2D tDepth; uniform vec2 sunUV; uniform float aspect; varying vec2 vUv;
        void main(){
          vec2 delta = (vUv - sunUV) * (0.92 / 28.0);
          float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
          vec2 uv = vUv - delta * j; float illum = 0.0, decay = 1.0;
          for (int i = 0; i < 28; i++) {
            uv -= delta;
            vec2 q = uv - sunUV; q.x *= aspect;
            float sky = step(0.99999, texture2D(tDepth, clamp(uv, 0.001, 0.999)).x);
            illum += sky * (exp(-dot(q, q) * 9.0) + 0.06) * decay; decay *= 0.965;
          }
          gl_FragColor = vec4(vec3(illum / 28.0), 1.0);
        }`
    });
    this.compMat = new THREE.ShaderMaterial({
      uniforms: {
        scene: { value: null }, bloom: { value: null }, time: { value: 0 }, res: { value: new THREE.Vector2() },
        exposure: { value: 1 }, bloomStrength: { value: 0.7 }, saturation: { value: 1 }, contrast: { value: 1 }, tint: { value: new THREE.Vector3(1, 1, 1) },
        vignette: { value: 0.4 }, aberration: { value: 0.001 }, grain: { value: 0.03 }, desaturate: { value: 0 }, flash: { value: 0 }, flashColor: { value: new THREE.Vector3(1, 0, 0) }, fade: { value: 0 }, speedBlur: { value: 0 },
        tDepth: { value: this.depthTex }, proj: { value: new THREE.Vector4() }, tAO: { value: null }, tRays: { value: null }, camWorld: { value: new THREE.Matrix4() }, camPos: { value: new THREE.Vector3() },
        aoStrength: { value: 1 }, sharpen: { value: 0.3 }, hazeDensity: { value: 0.002 }, hazeFalloff: { value: 0.045 }, hazeColor: { value: new THREE.Vector3() }, sunScatter: { value: new THREE.Vector3() },
        raysStrength: { value: 0 }, raysColor: { value: new THREE.Vector3() }, sunDir: { value: new THREE.Vector3() }, debug: { value: 0 },
        tDofA: { value: null }, tDofB: { value: null }, dof: { value: 0 }, dofFocus: { value: 8 }, dofRange: { value: 300 }
      },
      vertexShader: vs, depthTest: false, depthWrite: false,
      fragmentShader: `uniform sampler2D scene; uniform sampler2D bloom; uniform float time; uniform vec2 res;
        uniform float exposure, bloomStrength, saturation, contrast, vignette, aberration, grain, desaturate, flash, fade, speedBlur;
        uniform vec3 tint, flashColor; varying vec2 vUv;
        ${DEPTH}
        uniform sampler2D tAO, tRays; uniform mat4 camWorld; uniform vec3 camPos, hazeColor, sunScatter, raysColor, sunDir;
        uniform float aoStrength, sharpen, hazeDensity, hazeFalloff, raysStrength, debug, dof, dofFocus, dofRange;
        uniform sampler2D tDofA, tDofB;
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
          // unsharp mask (clamped so highlights do not ring)
          vec2 px = 1.0 / res;
          vec3 blur4 = (texture2D(scene, uv + vec2(px.x, 0.)).rgb + texture2D(scene, uv - vec2(px.x, 0.)).rgb + texture2D(scene, uv + vec2(0., px.y)).rgb + texture2D(scene, uv - vec2(0., px.y)).rgb) * 0.25;
          col = max(col + clamp(col - blur4, -0.35, 0.35) * sharpen, 0.0);
          float depth = texture2D(tDepth, uv).x;
          // depth of field: blend toward half- and quarter-res copies away from the focal plane
          if (dof > 0.01) {
            float dz = depth >= 0.99999 ? 2400.0 : -viewZ(uv);
            float coc = clamp((abs(dz - dofFocus) - dofFocus * 0.35) / dofRange, 0.0, 1.0) * dof;
            vec3 soft = mix(texture2D(tDofA, uv).rgb, texture2D(tDofB, uv).rgb, smoothstep(0.35, 1.0, coc));
            col = mix(col, soft, smoothstep(0.0, 0.45, coc));
          }
          // ambient occlusion: strongest in shade, eased off on surfaces in full light
          float ao = texture2D(tAO, uv).r;
          float lum0 = dot(col, vec3(0.2126, 0.7152, 0.0722));
          float aoK = mix(1.0, ao, aoStrength * (1.0 - 0.55 * smoothstep(0.35, 1.6, lum0)));
          col *= mix(vec3(aoK), vec3(1.0), vec3(0.0, 0.02, 0.06));     // occluded areas lean slightly blue
          // ground haze: exponential height fog integrated along the view ray, sun in-scatter
          float z = viewZ(uv);
          vec3 vdir = vec3((uv * 2.0 - 1.0) * proj.xy, -1.0);
          float sky = step(0.99999, depth);
          float dist = min(-z * length(vdir), mix(2400.0, 380.0, sky));
          vec3 wdir = normalize(mat3(camWorld[0].xyz, camWorld[1].xyz, camWorld[2].xyz) * vdir);
          float by = hazeFalloff * wdir.y;
          float od = hazeDensity * exp(-hazeFalloff * max(camPos.y, 0.0)) * (abs(by) > 1e-4 ? (1.0 - exp(-by * dist)) / by : dist);
          float haze = 1.0 - exp(-max(od, 0.0));
          float mu = max(dot(wdir, sunDir), 0.0);
          col = mix(col, hazeColor + sunScatter * (pow(mu, 10.0) * 0.9 + mu * mu * 0.22), haze * (1.0 - 0.45 * sky));
          col += raysColor * texture2D(tRays, uv).r * raysStrength;
          if (debug > 0.5) col = debug > 1.5 ? vec3(haze) : vec3(ao);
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
    const hw = Math.max(1, w >> 1), hh = Math.max(1, h >> 1);
    this.aoRT.setSize(hw, hh); this.aoBlurRT.setSize(hw, hh);
    this.rayRT.setSize(Math.max(1, w >> 2), Math.max(1, h >> 2));
    this.dofA.setSize(hw, hh); this.dofB.setSize(Math.max(1, w >> 2), Math.max(1, h >> 2));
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

    // depth-derived passes
    const pm = camera.projectionMatrix.elements, proj = this._proj || (this._proj = new THREE.Vector4());
    proj.set(1 / pm[0], 1 / pm[5], camera.near, camera.far);
    const ao = this.aoMat.uniforms, W = this.aoRT.width, Hh = this.aoRT.height;
    ao.proj.value.copy(proj); ao.res.value.set(W, Hh); ao.texel.value.set(1 / this.sceneRT.width, 1 / this.sceneRT.height);
    ao.radius.value = p.aoRadius; ao.intensity.value = p.aoIntensity;
    this.pass(this.aoMat, this.aoRT);
    const bl = this.aoBlurMat.uniforms; bl.proj.value.copy(proj);
    bl.tex.value = this.aoRT.texture; bl.dir.value.set(1 / W, 0); this.pass(this.aoBlurMat, this.aoBlurRT);
    bl.tex.value = this.aoBlurRT.texture; bl.dir.value.set(0, 1 / Hh); this.pass(this.aoBlurMat, this.aoRT);
    // sun shafts only when the sun is in front of the camera
    const sp = this._sp || (this._sp = new THREE.Vector3());
    sp.copy(p.sunDir).multiplyScalar(1000).add(camera.position).project(camera);
    const facing = camera.getWorldDirection(this._fw || (this._fw = new THREE.Vector3())).dot(p.sunDir);
    const edge = Math.max(Math.abs(sp.x), Math.abs(sp.y));
    const rays = facing > 0.05 ? p.raysStrength * U.clamp(1.9 - edge, 0, 1) * U.clamp(facing * 4, 0, 1) : 0;
    if (rays > 0.002) {
      this.rayMat.uniforms.sunUV.value.set(sp.x * 0.5 + 0.5, sp.y * 0.5 + 0.5);
      this.rayMat.uniforms.aspect.value = this.sceneRT.width / this.sceneRT.height;
      this.pass(this.rayMat, this.rayRT);
    }

    if (p.dof > 0.01) {
      this.downMat.uniforms.tex.value = this.sceneRT.texture; this.downMat.uniforms.texel.value.set(1 / this.sceneRT.width, 1 / this.sceneRT.height);
      this.pass(this.downMat, this.dofA);
      this.downMat.uniforms.tex.value = this.dofA.texture; this.downMat.uniforms.texel.value.set(1.5 / this.dofA.width, 1.5 / this.dofA.height);
      this.pass(this.downMat, this.dofB);
    }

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
    u.proj.value.copy(proj); u.tAO.value = this.aoRT.texture; u.tRays.value = this.rayRT.texture;
    u.camWorld.value.copy(camera.matrixWorld); u.camPos.value.copy(camera.position);
    u.aoStrength.value = p.aoStrength; u.sharpen.value = p.sharpen; u.hazeDensity.value = p.hazeDensity; u.hazeFalloff.value = p.hazeFalloff;
    u.hazeColor.value.copy(p.hazeColor); u.sunScatter.value.copy(p.sunScatter); u.raysStrength.value = rays; u.raysColor.value.copy(p.raysColor);
    u.sunDir.value.copy(p.sunDir); u.debug.value = p.debug;
    u.tDofA.value = this.dofA.texture; u.tDofB.value = this.dofB.texture; u.dof.value = p.dof; u.dofFocus.value = p.dofFocus; u.dofRange.value = p.dofRange;
    this.pass(this.compMat, null);
  }
};
