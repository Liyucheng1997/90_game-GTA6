// Input + driving physics regression (IME-safe physical keys, brake/reverse, handbrake drift,
// pause/blur clearing, ramps and airtime).
const assert = require('node:assert/strict');
const { boot } = require('./harness.cjs');

(async () => {
  const { run, handlers } = await boot({ traffic: 0, peds: 0 });
  run('Game.bindInput()');
  const key = (type, code, value, repeat = false) => handlers.get(type)({ code, key: value, repeat, preventDefault() {} });

  run('Game.player.pos.set(Game.heroCar.pos.x + 1.5, 0.2, Game.heroCar.pos.z)');
  key('keydown', 'KeyF', 'f'); key('keyup', 'KeyF', 'f');
  assert.equal(run('Game.driving'), true, 'F boards the nearest car');
  const z0 = run('Game.currentCar.pos.z');
  // Windows IME can report "Process" while keeping the physical KeyW code
  key('keydown', 'KeyW', 'Process');
  run('for (let i = 0; i < 120; i++) Game.updateDriving(1/60)');
  assert.ok(run('Game.currentCar.pos.z') - z0 > 15, 'holding physical W under IME accelerates');
  assert.ok(run('Game.currentCar.speedKmh') > 50, 'reaches > 50 km/h in 2 s');
  key('keyup', 'KeyW', 'w');
  assert.equal(run('Game.keys.w'), false, 'release works after input language changes');

  key('keydown', 'ArrowDown', 'ArrowDown');
  run('for (let i = 0; i < 240; i++) Game.updateDriving(1/60)');
  assert.ok(run('Game.currentCar.speed') < 0, 'down arrow brakes then reverses');
  key('keyup', 'ArrowDown', 'ArrowDown');

  // steering turns the car the right way (D = right = yaw decreases when moving forward)
  run('const c = Game.currentCar; c.speed = 20; c.vlat = 0; c.yawRate = 0; c.yaw = 0; c.pos.set(World.lines[4], 0, World.lines[3] + 20);');
  key('keydown', 'KeyD', 'd');
  run('for (let i = 0; i < 30; i++) Game.updateDriving(1/60)');
  assert.ok(run('Game.currentCar.yaw') < -0.1, 'D steers right');
  key('keyup', 'KeyD', 'd');

  // handbrake at speed produces slip (drift / skid marks)
  run('const c = Game.currentCar; c.speed = 28; c.vlat = 0; c.yawRate = 0; c.yaw = 0; c.pos.set(World.lines[4], 0, World.lines[1] + 10);');
  key('keydown', 'Space', ' '); key('keydown', 'KeyA', 'a');
  let maxSlip = 0;
  for (let i = 0; i < 40; i++) { run('Game.updateDriving(1/60)'); maxSlip = Math.max(maxSlip, run('Game.currentCar.slip')); }
  assert.ok(maxSlip > 0.16, 'handbrake turn slides the rear: slip ' + maxSlip.toFixed(2));
  key('keyup', 'Space', ' '); key('keyup', 'KeyA', 'a');

  // stability: a long straight run must stay finite and on the ground
  run('const c = Game.currentCar; c.yaw = 0; c.vlat = 0; c.yawRate = 0; c.speed = 0; c.pos.set(World.lines[2] - 2, 0, -World.half + 10);');
  key('keydown', 'KeyW', 'w');
  run('for (let i = 0; i < 600; i++) Game.updateDriving(1/60)');
  assert.ok(Number.isFinite(run('Game.currentCar.pos.x')) && Math.abs(run('Game.currentCar.yawRate')) < 0.2, 'straight-line driving is stable');
  key('keyup', 'KeyW', 'w');

  // ramp launch: approach the park ramp fast and get airborne
  run(`const r = World.ramps[0], c = Game.currentCar; c.yaw = r.yaw; c.vlat = 0; c.yawRate = 0; c.speed = 30; c.airborne = false;
       c.pos.set(r.x - Math.sin(r.yaw) * (r.len / 2 + 6), World.groundAt(r.x - Math.sin(r.yaw) * (r.len / 2 + 6), r.z - Math.cos(r.yaw) * (r.len / 2 + 6)), r.z - Math.cos(r.yaw) * (r.len / 2 + 6));`);
  let air = false;
  for (let i = 0; i < 90; i++) { run('Game.currentCar.drive(1/60, {throttle: 1, steer: 0, handbrake: false})'); if (run('Game.currentCar.airborne')) air = true; }
  assert.ok(air, 'ramps launch cars into the air');

  // pause / blur
  key('keydown', 'Escape', 'Escape');
  key('keydown', 'Escape', 'Escape', true);
  assert.equal(run('Game.paused'), true, 'holding Escape does not toggle repeatedly');
  key('keydown', 'KeyW', 'Process'); assert.equal(run('!!Game.keys.w'), false, 'paused input does not latch throttle');
  key('keydown', 'Escape', 'Escape');
  key('keydown', 'KeyW', 'w'); handlers.get('blur')();
  assert.equal(run('Game.paused'), false, 'blur without mouse capture does not pause');
  assert.equal(run('!!Game.keys.w'), false, 'blur clears keys');
  run('Game.locked = true'); handlers.get('blur')();
  assert.equal(run('Game.paused'), true, 'blur while the mouse is captured pauses');

  console.log('PASS: boarding, IME throttle and release, brake/reverse, steering direction, handbrake drift, stability, ramp airtime, pause repeat, blur clearing');
})().catch((e) => { console.error(e); process.exit(1); });
