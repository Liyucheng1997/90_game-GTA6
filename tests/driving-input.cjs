const fs = require('fs');
const vm = require('vm');
const assert = require('node:assert/strict');
const THREE = require('../vendor/three.min.js');
const handlers = new Map();
const context = {
  THREE, console,
  window: { addEventListener(type, handler) { handlers.set(type, handler); } },
  document: { addEventListener() {} }
};
vm.createContext(context);
for (const name of ['world', 'character', 'vehicle', 'game']) {
  vm.runInContext(fs.readFileSync(`${__dirname}/../js/${name}.js`, 'utf8'), context);
}
const run = code => vm.runInContext(code, context);
run(`
World.half=266;World.colliders=[];
Game.scene=new THREE.Scene();Game.player=new Character(Game.scene);
Game.player.pos.set(-262,0,-65);
Game.cars=[new Vehicle(Game.scene,-262,-60)];
Game.running=true;Game.renderer={domElement:{addEventListener(){}}};
Game.bindInput();
`);
function key(type, code, value, repeat=false) {
  handlers.get(type)({code,key:value,repeat,preventDefault(){}});
}
key('keydown','KeyF','f');key('keyup','KeyF','f');
assert.equal(run('Game.driving'),true);
// Windows IME can report Process while retaining the physical KeyW code.
key('keydown','KeyW','Process');
run('for(let i=0;i<120;i++) Game.updateDriving(1/60)');
assert.ok(run('Game.currentCar.pos.z') > -40, 'holding physical W under IME must move the car');
key('keyup','KeyW','w');
assert.equal(run('Game.keys.w'),false,'release must work after input language changes');
key('keydown','ArrowDown','ArrowDown');
run('for(let i=0;i<180;i++) Game.updateDriving(1/60)');
assert.ok(run('Game.currentCar.speed')<0,'down arrow must brake then reverse');
key('keyup','ArrowDown','ArrowDown');
key('keydown','Escape','Escape');
key('keydown','Escape','Escape',true);
assert.equal(run('Game.paused'),true,'holding Escape must not repeatedly toggle pause');
key('keydown','KeyW','Process');assert.equal(run('!!Game.keys.w'),false,'paused input must not latch throttle');
key('keydown','Escape','Escape');
key('keydown','KeyW','w');handlers.get('blur')();
assert.equal(run('Game.paused'),true);assert.equal(run('!!Game.keys.w'),false);
console.log('PASS: boarding, IME throttle and release, arrow brake/reverse, pause repeat, blur clearing');
