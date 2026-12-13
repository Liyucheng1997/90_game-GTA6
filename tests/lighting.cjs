// Headless regressions for the v4 lighting pass: shader hook injection, lamp data, and the
// time-of-day values that drive haze, shafts and night lamps. GLSL itself needs a browser.
const assert = require('node:assert/strict');
const { boot } = require('./harness.cjs');

(async () => {
  const { run } = await boot({ traffic: 0, peds: 2 });

  // lamp sources exist for the bake
  assert.ok(run('World.lamps.length') > 100, 'street lamps registered');
  assert.ok(run('World.coastLamps.length') >= 16, 'promenade lamps registered');

  // the shared hook patches a physical shader once, and leaves other shaders alone
  run(`globalThis.__sh = { uniforms: {}, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader };
       Lighting.patch(__sh); globalThis.__len = __sh.fragmentShader.length; Lighting.patch(__sh);`);
  assert.ok(run('__sh.fragmentShader.includes("lampMap") && __sh.vertexShader.includes("vLampW")'), 'lamp light injected');
  assert.equal(run('__sh.fragmentShader.length'), run('__len'), 'patch is idempotent');
  assert.ok(run('__sh.uniforms.lampGain === Lighting.u.lampGain'), 'uniforms are shared, not copied');
  run(`globalThis.__basic = { uniforms: {}, vertexShader: THREE.ShaderLib.basic.vertexShader, fragmentShader: THREE.ShaderLib.basic.fragmentShader }; Lighting.patch(__basic);`);
  assert.equal(run('__basic.fragmentShader.includes("lampMap")'), false, 'unlit shaders are not patched');

  // materials that already had a hook keep it, chained, with a distinct program cache key
  assert.ok(run('Object.prototype.hasOwnProperty.call(World.mats.glass, "onBeforeCompile")'), 'pane glass hook present');
  run(`globalThis.__g = { uniforms: {}, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader }; World.mats.glass.onBeforeCompile(__g);`);
  assert.ok(run('__g.fragmentShader.includes("paneMask") && __g.fragmentShader.includes("lampMap")'), 'glass hook and lamp hook both applied');
  assert.notEqual(run('World.mats.glass.customProgramCacheKey()'), run('new THREE.MeshStandardMaterial().customProgramCacheKey()'), 'chained hooks do not share a cache key');
  assert.ok(run('new THREE.MeshStandardMaterial().onBeforeCompile === THREE.Material.prototype.onBeforeCompile'), 'new materials inherit the hook');

  // time of day drives the depth effects
  const at = (h) => run(`Env.hours = ${h}; Weather.mode = 0; Weather.rain = 0; Env.update(0, Game.player.pos); Lighting.update();
    ({ rays: PostFX.params.raysStrength, haze: PostFX.params.hazeDensity, gain: Lighting.u.lampGain.value, sunY: PostFX.params.sunDir.y, scatter: PostFX.params.sunScatter.x })`);
  const noon = at(13), golden = at(18.4), night = at(23);
  assert.equal(noon.gain, 0, 'lamps are off at noon');
  assert.ok(night.gain > 1, 'lamps light the street at night');
  assert.ok(golden.rays > noon.rays && noon.rays > 0, 'shafts strongest at golden hour');
  assert.ok(night.rays < noon.rays, 'only faint moon shafts at night');
  assert.ok(noon.sunY > 0.5 && night.sunY > 0, 'light direction stays above the horizon (sun, then moon)');
  assert.ok(noon.scatter > night.scatter, 'sun in-scatter fades at night');
  for (const v of [noon, golden, night]) assert.ok(Object.values(v).every(Number.isFinite), 'no NaN in post parameters');
  run('Weather.rain = 0.62; Env.update(0, Game.player.pos)');
  assert.ok(run('PostFX.params.hazeDensity') > night.haze * 2, 'rain thickens the haze');

  console.log('PASS: lamp sources, shader hook (inject, idempotent, chained, cache keys), time-of-day haze / shafts / lamp gain, rain haze');
})().catch((e) => { console.error(e); process.exit(1); });
