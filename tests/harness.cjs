// Loads every game script into one VM context with minimal browser stubs, then builds the
// world headlessly (no WebGL, no canvas textures) so gameplay code can be tested in Node.
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const THREE = require('../vendor/three.min.js');

const FILES = [
  'core/util', 'render/postfx', 'render/weather', 'render/sky', 'render/lighting', 'render/textures', 'render/water', 'world/coast', 'world/world',
  'actors/humanoid', 'actors/player', 'actors/vehicle', 'actors/npc',
  'systems/effects', 'systems/audio', 'systems/traffic', 'systems/police', 'systems/missions', 'ui/hud', 'game'
];

async function boot({ quality = 'low', traffic = 6, peds = 6 } = {}) {
  const handlers = new Map();
  const context = {
    THREE, console, Math, performance: { now: () => Date.now() }, setTimeout, clearTimeout, setInterval, clearInterval,
    navigator: { userAgent: 'node' },
    window: { innerWidth: 1280, innerHeight: 720, addEventListener(type, h) { handlers.set(type, h); } },
    document: { addEventListener(type, h) { handlers.set('doc:' + type, h); } },
    localStorage: { _d: {}, getItem(k) { return this._d[k] || null; }, setItem(k, v) { this._d[k] = String(v); } }
  };
  vm.createContext(context);
  for (const f of FILES) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8'), context, { filename: f + '.js' });
  const run = (code) => vm.runInContext('{' + code + '\n}', context);
  context.__Q = { pr: 1, traffic, peds, shadow: false };
  await run(`Game.quality = '${quality}'; Game.buildWorld(__Q, null)`);
  run(`Game.running = true; Game.clock = new THREE.Clock(); Game.renderer = { domElement: { addEventListener(){}, requestPointerLock(){} } };`);
  return { run, handlers, context };
}

module.exports = { boot };
