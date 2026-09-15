const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
const THREE=require('../vendor/three.min.js');
const elements=new Map();const ctx={THREE,console,setTimeout,clearTimeout,window:{addEventListener(){}},document:{getElementById(id){if(!elements.has(id))elements.set(id,{textContent:'',style:{},dataset:{}});return elements.get(id);}}};
vm.createContext(ctx);
for(const file of ['world','character','vehicle','game'])vm.runInContext(fs.readFileSync(`${__dirname}/../js/${file}.js`,'utf8'),ctx);
vm.runInContext(`
World.half=266;World.colliders=[];
Game.scene=new THREE.Scene();Game.player=new Character(Game.scene);
Game.heroCar=new Vehicle(Game.scene,-262,-60);Game.cars=[Game.heroCar];
Game.marker={position:new THREE.Vector3(),visible:true};Game.mission={stage:0,time:120,deliveries:0};Game.escape=0;Game.elapsed=0;
Game.drawRadar=()=>{};Game.bump=()=>{};Game.running=true;
Game.player.pos.set(-262,0,-65);Game.toggleCar();Game.updateMission(.1);
`,ctx);
const get=e=>vm.runInContext(e,ctx);
assert.equal(get('Game.driving'),true);assert.equal(get('Game.mission.stage'),1);
get('Game.player.pos.set(-263,0,190); Game.currentCar.speed=0; Game.updateMission(.1)');
assert.equal(get('Game.cash'),750);assert.equal(get('Game.mission.stage'),2);
get('Game.updateMission(.1)');assert.equal(get('Game.cash'),750,'reward must only be granted once');
get('Game.resetRun("test");Game.toggleCar();Game.updateMission(.1);Game.mission.time=.01;Game.updateMission(.1)');
assert.equal(get('Game.mission.stage'),0);assert.equal(get('Game.driving'),false);
get('Game.wanted=2;Game.escape=11.95;Game.updateMission(.1)');assert.equal(get('Game.wanted'),0);
get('Game.hp=0;Game.updateMission(.1)');assert.equal(get('Game.hp'),100);
get('Game.resetRun("test");Game.toggleCar();Game.updateMission(.1);Game.player.pos.set(-263,0,190);Game.wanted=1;Game.updateMission(.1)');
assert.equal(get('Game.mission.stage'),1,'wanted player cannot deliver');
get('World.colliders=[{minX:0,maxX:10,minZ:0,maxZ:10}];');
assert.equal(get('World.collide(-.2,5,1).x'),-1);
get('Game.heroCar.speed=0;Game.heroCar.drive(1/60,{throttle:1,steer:0,handbrake:false})');assert.ok(get('Game.heroCar.speed')>0);
console.log('PASS: boarding, mission start, delivery, one-time reward, timeout recovery, escape, respawn, wanted delivery restriction, wall collision, acceleration');

