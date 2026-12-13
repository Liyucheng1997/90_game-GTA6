// ================= OCEAN =================
// Analytic multi-wave ocean: vertex swell + per-pixel wave normals, Fresnel sky reflection
// sampled from the same atmosphere model as the sky dome, sun glitter, shoreline foam bands
// and depth-tinted shallows. The surface sits west of the beach and extends to the horizon.

const Water = {
  build(scene, shoreX, span) {
    const segs = 160;
    const geo = new THREE.PlaneGeometry(2600, 2600, segs, segs);
    geo.rotateX(-Math.PI / 2);
    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        reflectOn: { value: 0 }, reflected: { value: null }, mirrorVP: { value: new THREE.Matrix4() },
        time: { value: 0 }, sunDir: Env.uniforms.sunDir, sunColor: Env.uniforms.sunColor, zenith: Env.uniforms.zenith, horizon: Env.uniforms.horizon,
        night: Env.uniforms.night, fogColor: { value: new THREE.Color() }, fogDensity: { value: 0.002 }, shoreX: { value: shoreX }
      },
      vertexShader: `
        uniform float time; uniform float shoreX; varying vec3 vWorld; varying float vDepth;
        float swell(vec2 p, float t){
          return sin(dot(p, vec2(0.021, 0.008)) + t*0.9)*0.45 + sin(dot(p, vec2(-0.013, 0.027)) + t*1.3)*0.28
               + sin(dot(p, vec2(0.05, 0.034)) + t*1.9)*0.12 + sin(dot(p, vec2(0.09, -0.06)) + t*2.6)*0.05; }
        void main(){
          vec4 w = modelMatrix * vec4(position, 1.0);
          vDepth = shoreX - w.x;                                 // metres from the shoreline
          float damp = smoothstep(0.0, 60.0, vDepth);
          w.y += swell(w.xz, time) * (0.25 + 0.75 * damp);
          // shoaling break: waves rise slightly near the beach
          w.y += sin(vDepth * 0.25 - time * 1.6) * 0.08 * (1.0 - damp);
          vWorld = w.xyz;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: `
        uniform float reflectOn; uniform sampler2D reflected; uniform mat4 mirrorVP;
        uniform float time, night, fogDensity, shoreX; uniform vec3 sunDir, sunColor, zenith, horizon, fogColor;
        varying vec3 vWorld; varying float vDepth;
        float h21(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
        float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
        vec2 grad(vec2 p, float t){
          vec2 g = vec2(0.0);
          g += vec2(0.021, 0.008) * cos(dot(p, vec2(0.021, 0.008)) + t*0.9) * 0.45;
          g += vec2(-0.013, 0.027) * cos(dot(p, vec2(-0.013, 0.027)) + t*1.3) * 0.28;
          g += vec2(0.05, 0.034) * cos(dot(p, vec2(0.05, 0.034)) + t*1.9) * 0.12;
          g += vec2(0.09, -0.06) * cos(dot(p, vec2(0.09, -0.06)) + t*2.6) * 0.05;
          // ripples: two scrolling noise octaves
          float e = 0.35; vec2 q = p * 0.35 + vec2(t*0.35, t*0.2);
          g += vec2(vn(q + vec2(e,0.)) - vn(q - vec2(e,0.)), vn(q + vec2(0.,e)) - vn(q - vec2(0.,e))) * 0.22;
          vec2 q2 = p * 1.1 - vec2(t*0.5, -t*0.3);
          g += vec2(vn(q2 + vec2(e,0.)) - vn(q2 - vec2(e,0.)), vn(q2 + vec2(0.,e)) - vn(q2 - vec2(0.,e))) * 0.08;
          return g;
        }
        vec3 skyCol(vec3 d){ float t = pow(max(d.y, 0.0), 0.42); return mix(horizon, zenith, t); }
        void main(){
          vec3 V = normalize(cameraPosition - vWorld);
          float dist = length(cameraPosition - vWorld);
          vec2 g = grad(vWorld.xz, time) * mix(1.0, 0.35, smoothstep(80.0, 600.0, dist));
          vec3 N = normalize(vec3(-g.x * 2.2, 1.0, -g.y * 2.2));
          vec3 R = reflect(-V, N); R.y = abs(R.y);
          float fres = 0.02 + 0.98 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
          vec3 deep = mix(vec3(0.004, 0.05, 0.075), vec3(0.002, 0.008, 0.02), night);
          vec3 shallow = mix(vec3(0.05, 0.32, 0.34), vec3(0.01, 0.04, 0.06), night);
          float sh = 1.0 - smoothstep(0.0, 45.0, vDepth);
          vec3 body = mix(deep, shallow, sh);
          // subsurface glow on wave flanks facing the sun
          body += shallow * 0.35 * max(dot(N, normalize(vec3(sunDir.x, 0.2, sunDir.z))), 0.0) * (1.0 - night);
          vec3 col = mix(body, skyCol(R), fres);
          if (reflectOn > .5) {
            vec4 q = mirrorVP * vec4(vWorld.x,.01,vWorld.z,1.);
            vec2 uv = q.xy/q.w*.5+.5 + g * vec2(.09,.28);
            vec2 edge = smoothstep(vec2(0.), vec2(.04), min(uv, 1.-uv));
            col = mix(col, texture2D(reflected, uv).rgb, (.24+.62*fres)*edge.x*edge.y);
          }
          float spec = pow(max(dot(R, sunDir), 0.0), 380.0) * 18.0 + pow(max(dot(R, sunDir), 0.0), 40.0) * 0.35;
          col += sunColor * spec * (sunDir.y > -0.05 ? 1.0 : 0.0);
          col += vec3(0.6, 0.7, 1.0) * pow(max(dot(R, -sunDir), 0.0), 300.0) * 4.0 * night;   // moon glitter
          // shoreline foam bands rolling in
          float band = sin(vDepth * 0.42 - time * 1.7 + vn(vWorld.xz * 0.15) * 4.0);
          float foam = smoothstep(0.72, 1.0, band) * (1.0 - smoothstep(4.0, 30.0, vDepth));
          foam += (1.0 - smoothstep(0.0, 3.5, vDepth)) * (0.55 + 0.45 * vn(vWorld.xz * 0.8 + time));
          foam *= 0.55 + 0.45 * vn(vWorld.xz * 1.7 - time * 0.4);
          col = mix(col, vec3(0.74, 0.86, 0.92) * mix(1.0, 0.12, night), clamp(foam, 0.0, 1.0));
          float f = 1.0 - exp(-fogDensity * fogDensity * dist * dist);
          col = mix(col, fogColor, clamp(f, 0.0, 1.0));
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <encodings_fragment>
        }`
    });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.position.set(shoreX - 1300 + 2, -0.35, 0);
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
    return this.mesh;
  },
  update(dt, scene) {
    if (!this.mat) return;
    this.mat.uniforms.time.value += dt;
    this.mat.uniforms.fogColor.value.copy(scene.fog.color);
    this.mat.uniforms.fogDensity.value = scene.fog.density;
  }
};
