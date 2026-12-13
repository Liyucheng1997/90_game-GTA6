// Headless gameplay regression: world generation, missions, wanted system, combat, death.
const assert = require('node:assert/strict');
const { boot } = require('./harness.cjs');

(async () => {
  const { run } = await boot();
  const step = (n, dt = 1 / 60) => run(`for (let i = 0; i < ${n}; i++) Game.update(${dt})`);

  // world
  assert.ok(run('World.blocks.length') === 64, 'city has an 8x8 block grid');
  assert.ok(run('World.colliders.length') > 80, 'buildings have colliders');
  assert.ok(run('World.lots.some(l => l.style === "glass") && World.lots.some(l => l.style === "deco")'), 'downtown towers and deco hotels exist');
  assert.equal(run('World.groundAt(World.blocks[10].cx + 28, World.blocks[10].cz)'), run('World.CURB'), 'sidewalks are raised');
  assert.ok(run('World.inWater(World.shoreX - 50, 0)') && !run('World.inWater(World.shoreX - 50, 2.5)'), 'ocean west of the beach, pier height is dry');
  const r = run('World.ramps[0]');
  assert.ok(run(`World.groundAt(${r.x} + Math.sin(${r.yaw}) * ${r.len * 0.45}, ${r.z} + Math.cos(${r.yaw}) * ${r.len * 0.45})`) > 1, 'ramps raise the ground');

  // simulation runs without throwing for a while
  step(240);
  assert.ok(run('Game.cars.length') >= 8, 'traffic and parked cars present');

  // mission 1: boarding the hero car starts it; delivering pays once
  run('Game.player.pos.set(Game.heroCar.pos.x + 1.5, 0.2, Game.heroCar.pos.z); Game.toggleCar()');
  assert.equal(run('Game.driving && Game.currentCar === Game.heroCar'), true, 'can board the Stallion');
  step(2);
  assert.equal(run('Missions.active && Missions.active.id'), 'sunset', 'boarding starts Sunset Delivery');
  run('const d = Missions.active.destination(); Game.heroCar.pos.set(d.x, 0, d.z); Game.heroCar.speed = 0; Game.heroCar.vlat = 0;');
  step(2);
  assert.equal(run('Game.cash'), 750, 'delivery pays $750');
  assert.equal(run('Missions.index'), 1);
  step(2);
  assert.equal(run('Game.cash'), 750, 'reward granted once');

  // wanted level blocks delivery in mission 2's final stage
  run('Game.toggleCar(); Game.player.pos.copy(MISSION_LIST[1].giverPos()); Game.player.pos.y = World.groundAt(Game.player.pos.x, Game.player.pos.z);');
  step(3);
  assert.equal(run('Missions.active && Missions.active.id'), 'chase', 'walking into the marker starts Beach Chase');
  run('Missions.data.car.damage(500)');
  step(3);
  assert.equal(run('Missions.stage'), 1, 'wrecking the thief drops the package');
  run('const p = Missions.data.pkg; Game.player.pos.set(p.x, World.groundAt(p.x, p.z), p.z)');
  step(3);
  assert.equal(run('Missions.stage'), 2, 'package collected');
  assert.ok(run('Police.wanted') >= 1, 'collecting the package draws heat');
  run('Game.player.pos.copy(MISSION_LIST[1].giverPos()); Game.player.pos.y = World.groundAt(Game.player.pos.x, Game.player.pos.z)');
  step(3);
  assert.equal(run('Missions.active && Missions.active.id'), 'chase', 'cannot deliver while wanted');
  run('Police.clear(true)');
  step(3);
  assert.equal(run('Missions.index'), 2, 'delivery after losing the cops passes');
  assert.equal(run('Game.player.owned.smg'), true, 'SMG unlocked');

  // escape: unseen long enough clears the wanted level
  run('Police.setLevel(1); Police.cars.forEach(c => c.dispose()); Police.cars = []; Police.spawnCd = 999;');
  run('Game.player.pos.set(World.half + 300, 0, World.half + 300)');
  step(60 * 13, 1 / 60);
  assert.equal(run('Police.wanted'), 0, 'escaping the search area clears stars');

  // combat: hurting and dying leads to a respawn with a fee
  run('Police.spawnCd = 0; Game.cash = 1000; Game.hurt(150)');
  assert.equal(run('Game.player.dead'), true, 'lethal damage kills the player');
  step(400, 1 / 30);
  assert.equal(run('Game.player.dead'), false, 'player respawns');
  assert.equal(run('Game.hp'), 100);
  assert.ok(run('Game.cash') < 1000, 'hospital fee charged');

  // peds die from lethal hits and notify the game
  run('const p = Game.peds[0]; p.killedByPlayer = true; p.hit(500, Game.player.pos)');
  assert.equal(run('Game.peds[0].dead'), true);

  // building collision pushes circles out
  run('World.colliders.unshift({minX:0,maxX:10,minZ:0,maxZ:10,h:20})');
  assert.equal(run('World.collide(-.2, 5, 1).x'), -1);
  run('World.colliders.shift()');

  console.log('PASS: world gen, traffic sim, mission chain (start, deliver, single reward, package, wanted gate, unlock), escape, wasted/respawn, ped death, collision');
})().catch((e) => { console.error(e); process.exit(1); });
