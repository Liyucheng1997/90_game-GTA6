// Headless geometry and weather regressions. Use Chrome as well for GLSL checks.
const assert = require('node:assert/strict');
const { boot } = require('./harness.cjs');

(async () => {
  const { run, handlers } = await boot({traffic:0, peds:2});
  run('Game.bindInput()');
  function press(code, shiftKey=false) {
    const event={code, key:'Process', shiftKey, preventDefault(){}};
    handlers.get('keydown')(event);
    handlers.get('keyup')(event);
  }

  press('KeyF');
  assert.equal(run('Game.driving && Game.currentCar === Game.heroCar'), true, 'initial boarding');
  assert.ok(run('World.ramps.every(r=>{const h=t=>World.groundAt(r.x+Math.sin(r.yaw)*t*r.len,r.z+Math.cos(r.yaw)*t*r.len);return h(.45)>h(-.45)+.85*r.h})'), 'all ramps rise in mesh direction');
  assert.ok(run('Math.abs(World.groundAt(World.pier.maxX,40)-World.pier.y)<1e-6'), 'pier entrance meets deck');
  assert.ok(run('Coast.blades.length>=16 && Coast.cafes.length>=32'));
  for(const name of ['plaster','lobby','hardware','ribbon']) {
    assert.ok(run(`World.batches.${name}.count > 0`));
  }
  for(const type of run('Object.keys(VEHICLE_TYPES)')){
    assert.ok(run(`Object.values(VehicleKit.geos('${type}')).every(g=>g.attributes.position.count>0 && g.attributes.position.array.every(Number.isFinite) && g.attributes.normal.array.every(Number.isFinite))`),type);
  }
  const weights=run('Game.player.mesh.geometry.attributes.skinWeight.array');
  let blended=0;
  for(let i=0;i<weights.length;i+=4){
    assert.ok(Math.abs(weights[i]+weights[i+1]-1)<1e-5);
    if(weights[i]>0 && weights[i]<1) blended++;
  }
  assert.ok(blended>100,'joint blending is present');
  run('Env.hours=23.5');
  press('KeyT'); assert.equal(run('Env.hours'),.5);
  press('KeyT',true); assert.equal(run('Env.hours'),23.5);
  const step = n=>run(`for(let i=0;i<${n};i++) Weather.update(.05); Env.update(0,Game.focusPos())`);
  press('KeyY'); step(100);
  assert.ok(run('Weather.mode===1 && Weather.rain>.55 && Weather.wet>.75 && Weather.drops.visible'));
  assert.ok(run('World.mats.road.roughness<.5 && Env.scene.fog.density>.004'));
  press('KeyY'); step(85);
  assert.ok(run('Weather.mode===2 && Weather.rain>.9 && Weather.flash>0'));
  press('KeyY'); step(120);
  assert.ok(run('Weather.rain<.01 && Weather.wet>.5 && !Weather.drops.visible'),'puddles outlast showers');
  step(1400);
  assert.ok(run('Weather.mode===0 && Weather.wet<.05 && World.mats.road.roughness>.78'));
  console.log('PASS: coast, boarding, ramp alignment, vehicle geometry, skinning, time and weather cycle');
})().catch(err=>{console.error(err);process.exit(1);});
