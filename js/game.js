// ================= GAME (Three.js main) =================

// ---- lightweight pedestrian ----
class Ped {
  constructor(scene) {
    this.mesh = new THREE.Group();
    const shirt = [0x34495e,0x7f8c8d,0x16a085,0xc0392b,0xd35400,0x8e44ad][Math.floor(Math.random()*6)];
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.1,2.2,0.8), new THREE.MeshLambertMaterial({color:shirt}));
    body.position.y = 1.6; body.castShadow = true; this.mesh.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(.43,10,8), new THREE.MeshLambertMaterial({color:0xe0ac69}));
    head.position.y = 3.1; head.castShadow = true; this.mesh.add(head);
    this.mesh.scale.setScalar(.54);
    scene.add(this.mesh);
    const p = World.randomRoadPoint();
    this.pos = new THREE.Vector3(p.x + (Math.random()-0.5)*30, 0, p.z + (Math.random()-0.5)*30);
    this.yaw = Math.random()*Math.PI*2;
    this.retarget = 0; this.dir = new THREE.Vector3();
    this.dead = false; this.radius = 0.7;
  }
  update(dt) {
    if (this.dead) return;
    this.retarget -= dt;
    if (this.retarget <= 0) {
      const a = Math.random()*Math.PI*2;
      this.dir.set(Math.sin(a),0,Math.cos(a));
      this.yaw = a; this.retarget = 2 + Math.random()*4;
    }
    this.pos.x += this.dir.x * 3 * dt;
    this.pos.z += this.dir.z * 3 * dt;
    const c = World.collide(this.pos.x, this.pos.z, this.radius);
    if (c.x !== this.pos.x || c.z !== this.pos.z) this.retarget = 0;
    this.pos.x = c.x; this.pos.z = c.z;
    this.mesh.position.copy(this.pos);
    this.mesh.rotation.y = this.yaw;
  }
  kill() {
    if (this.dead) return;
    this.dead = true;
    this.mesh.rotation.z = Math.PI/2;      // fall over
    this.mesh.position.y = 0.5;
  }
}

const Game = {
  scene: null, camera: null, renderer: null, clock: null,
  player: null, cars: [], peds: [], police: [],
  driving: false, currentCar: null,
  camYaw: 0, camPitch: 0.18,
  keys: {}, locked: false,
  wanted: 0, cash: 0, hp: 100,
  policeTimer: 0,
  running: false, paused: false,

  init() {
    // renderer
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.outputEncoding = THREE.sRGBEncoding;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    document.body.insertBefore(this.renderer.domElement, document.getElementById('hud'));

    // scene
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xe7aba4);
    this.scene.fog = new THREE.Fog(0xe7aba4, 160, 650);

    // camera
    this.camera = new THREE.PerspectiveCamera(60, window.innerWidth/window.innerHeight, 0.1, 1000);

    // lights
    const hemi = new THREE.HemisphereLight(0xaabbdc, 0x785468, 0.95);
    this.scene.add(hemi);
    this.sun = new THREE.DirectionalLight(0xffc297, 1.25);
    this.sun.position.set(60, 120, 40);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const s = 90;
    this.sun.shadow.camera.left = -s; this.sun.shadow.camera.right = s;
    this.sun.shadow.camera.top = s; this.sun.shadow.camera.bottom = -s;
    this.sun.shadow.camera.near = 1; this.sun.shadow.camera.far = 400;
    this.sun.shadow.bias = -0.0004;
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);

    // world + actors
    World.build(this.scene);
    this.player = new Character(this.scene);
    this.player.pos.set(-World.half+4, 0, -65);
    this.camYaw=0;
    const hero=new Vehicle(this.scene,-World.half+4,-60,0,0xeab5be);hero.ai=null;this.cars.push(hero);
    this.heroCar=hero;
    this.mission={stage:0,time:120,deliveries:0};this.escape=0;this.elapsed=0;
    this.marker=new THREE.Mesh(new THREE.CylinderGeometry(3,3,.15,40,1,true),new THREE.MeshBasicMaterial({color:0x6fffd9,transparent:true,opacity:.75,side:THREE.DoubleSide}));
    this.scene.add(this.marker);
    const sky=new THREE.Mesh(new THREE.SphereGeometry(850,32,16),new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,uniforms:{},vertexShader:'varying vec3 v; void main(){v=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',fragmentShader:'varying vec3 v; void main(){float h=normalize(v).y; vec3 c=mix(vec3(.96,.64,.48),vec3(.26,.32,.56),smoothstep(0.,.8,h)); gl_FragColor=vec4(c,1.); }'}));
    this.scene.add(sky);
    const sunDisc=new THREE.Mesh(new THREE.SphereGeometry(28,32,16),new THREE.MeshBasicMaterial({color:0xffd5a0}));sunDisc.position.set(-590,110,180);this.scene.add(sunDisc);

    this.spawnTraffic(18);
    for (let i = 0; i < 28; i++) this.peds.push(new Ped(this.scene));

    this.clock = new THREE.Clock();
    this.bindInput();
    this.player.mesh.position.copy(this.player.pos);
    this.camera.position.set(-World.half-5,5,-77);
    this.camera.lookAt(-World.half+8,3,-32);
    this.renderer.render(this.scene,this.camera);

    window.addEventListener('resize', () => this.onResize());

    document.getElementById('play').addEventListener('click', () => {
      document.getElementById('start').classList.add('hidden');
      document.getElementById('crosshair').style.display = 'block';
      this.renderer.domElement.requestPointerLock()?.catch?.(()=>{});
      this.running = true;
      this.clock.start();
      this.startAudio();
      this.loop();
    });
  },

  spawnTraffic(n) {
    for (let i = 0; i < n; i++) {
      const p = World.randomRoadPoint();
      const car = new Vehicle(this.scene, p.x, p.z, p.dir);
      car.ai = 'traffic';
      car.aiTurnCd = Math.random()*3;
      this.cars.push(car);
    }
  },

  inputKey(e) {
    // Physical codes remain stable under IME composition and keyboard layout changes.
    const controls = {
      KeyW:'w', KeyA:'a', KeyS:'s', KeyD:'d', KeyF:'f', KeyM:'m',
      ArrowUp:'w', ArrowLeft:'a', ArrowDown:'s', ArrowRight:'d',
      Space:' ', ShiftLeft:'shift', ShiftRight:'shift', Escape:'escape'
    };
    return controls[e.code] || (e.key || '').toLowerCase();
  },

  bindInput() {
    window.addEventListener('keydown', (e) => {
      const k = this.inputKey(e);
      if (!this.running) return;
      if ([' ','w','a','s','d','f','m','escape'].includes(k)) e.preventDefault();
      if (k === 'escape') {
        if (!e.repeat && !this.locked) {this.paused=!this.paused;this.keys={};}
        return;
      }
      if (this.paused) return;
      if (k === "m" && !e.repeat) this.toggleAudio();
      this.keys[k] = true;
      if (k === 'f' && !e.repeat) this.toggleCar();
      if (k === ' ' && !this.driving) this.player.jump();
      if ([' ','w','a','s','d'].includes(k)) e.preventDefault();
    });
    window.addEventListener('blur',()=>{this.keys={};if(this.running)this.paused=true;});
    window.addEventListener('keyup', (e) => { this.keys[this.inputKey(e)] = false; });

    const canvas = this.renderer.domElement;
    canvas.addEventListener('click', () => { if (this.running) { this.paused=false;canvas.requestPointerLock()?.catch?.(()=>{}); } });
    canvas.addEventListener('mousedown',()=>{this.dragLook=true;});
    window.addEventListener('mouseup',()=>{this.dragLook=false;});
    document.addEventListener('pointerlockchange', () => {
      const wasLocked=this.locked;
      this.locked = (document.pointerLockElement === canvas);
      if(wasLocked&&!this.locked)this.paused=true;
      if(this.locked)this.paused=false;
      if (!this.locked) this.keys={};
    });
    document.addEventListener('mousemove', (e) => {
      if ((!this.locked&&!this.dragLook)||this.paused) return;
      this.camYaw -= e.movementX * 0.0025;
      this.camPitch += e.movementY * 0.0025;
      this.camPitch = Math.max(-0.15, Math.min(1.1, this.camPitch));
    });
  },

  toggleCar() {
    if (!this.running) return;
    if (this.driving) {
      // exit
      const car = this.currentCar;
      const side = new THREE.Vector3(Math.cos(car.yaw), 0, -Math.sin(car.yaw)).multiplyScalar(3);
      const c = World.collide(car.pos.x + side.x, car.pos.z + side.z, this.player.radius);
      this.player.pos.set(c.x, 0, c.z);
      this.player.setVisible(true);
      car.occupied = false; car.speed = 0;
      this.driving = false; this.currentCar = null;
    } else {
      // find nearest car within range
      let best = null, bd = 6 * 6;
      for (const car of this.cars) {
        const dx = car.pos.x - this.player.pos.x, dz = car.pos.z - this.player.pos.z;
        const d = dx*dx + dz*dz;
        if (d < bd) { bd = d; best = car; }
      }
      if (best) {
        this.driving = true; this.currentCar = best; best.occupied = true;
        this.player.setVisible(false);
        if (best.ai === 'traffic') { best.ai = null; this.bump('🚗 抢车!'); this.addWanted(1); }
        this.camYaw = best.yaw;
      }
    }
  },

  addWanted(n) {
    const before = this.wanted;
    this.wanted = Math.max(0, Math.min(5, this.wanted + n));
    if (this.wanted > before) this.bump('★'.repeat(this.wanted) + ' 通缉!');
  },

  spawnPolice() {
    if (this.police.length >= this.wanted * 2) return;
    const ang = Math.random()*Math.PI*2;
    const point=World.collide(this.player.pos.x+Math.cos(ang)*90,this.player.pos.z+Math.sin(ang)*90,3);
    const px=point.x,pz=point.z;
    const car = new Vehicle(this.scene, px, pz, ang, 0x1f2d3d);
    car.maxSpeed = 50; car.isPolice = true;
    // lightbar
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.6,0.3,0.5),
      new THREE.MeshLambertMaterial({ color: 0xff3b30, emissive: 0x550000 }));
    bar.position.set(0, 2.45, -0.2); car.mesh.add(bar); car.bar = bar;
    this.police.push(car);
  },

  bump(msg) {
    const el = document.getElementById('mode');

    el.dataset.flash = msg;
    el.textContent = msg;
    clearTimeout(this._bumpT);
    this._bumpT = setTimeout(() => { el.dataset.flash = ''; }, 1400);
  },

  // ---------- per-frame ----------
  loop() {
    if (!this.running) return;
    requestAnimationFrame(() => this.loop());
    let dt = this.clock.getDelta();
    if (this.paused) { this.renderer.render(this.scene,this.camera); document.getElementById("pause").hidden=false;return; }
    document.getElementById("pause").hidden=true;
    dt = Math.min(dt, 0.05);
    this.update(dt);
    this.renderer.render(this.scene, this.camera);
  },

  update(dt) {
    if (this.driving) this.updateDriving(dt);
    else this.updateOnFoot(dt);

    // traffic AI
    for (const car of this.cars) {
      if (car.occupied || !car.ai) continue;
      this.trafficAI(car, dt);
    }
    // police chase
    this.policeTimer -= dt;
    if (this.wanted > 0 && this.policeTimer <= 0) { this.policeTimer = 3 - this.wanted*0.3; this.spawnPolice(); }
    for (const car of this.police) this.policeAI(car, dt);

    // peds
    for (const ped of this.peds) ped.update(dt);

    // car vs ped collisions (run over)
    this.checkRunOver();

    this.updateMission(dt);
    this.updateCamera(dt);
    this.updateHUD();
  },

  updateOnFoot(dt) {
    const fwd = new THREE.Vector3(Math.sin(this.camYaw), 0, Math.cos(this.camYaw));
    const right = new THREE.Vector3(Math.sin(this.camYaw - Math.PI/2), 0, Math.cos(this.camYaw - Math.PI/2));
    const move = new THREE.Vector3();
    if (this.keys['w']) move.add(fwd);
    if (this.keys['s']) move.sub(fwd);
    if (this.keys['d']) move.add(right);
    if (this.keys['a']) move.sub(right);
    const running = this.keys['shift'];
    this.player.update(dt, move, running);
  },

  updateDriving(dt) {
    const ctrl = { throttle: 0, steer: 0, handbrake: this.keys[' '] };
    if (this.keys['w']) ctrl.throttle = 1;
    else if (this.keys['s']) ctrl.throttle = -1;
    if (this.keys['a']) ctrl.steer = -1;
    else if (this.keys['d']) ctrl.steer = 1;
    this.currentCar.drive(dt, ctrl);
    // keep player position synced to car (for camera target / exit)
    this.player.pos.copy(this.currentCar.pos);
  },

  trafficAI(car, dt) {
    car.aiTurnCd -= dt;
    const ax=car.pos.x+Math.sin(car.yaw)*8,az=car.pos.z+Math.cos(car.yaw)*8;
    const c=World.collide(ax,az,car.radius);
    if(c.x!==ax||c.z!==az) {car.yaw+=Math.PI;car.speed=3;}
    const cell=World.BLOCK+World.ROAD;
    const ix=Math.round((car.pos.x+World.half)/cell)*cell-World.half;
    const iz=Math.round((car.pos.z+World.half)/cell)*cell-World.half;
    if(Math.abs(car.pos.x-ix)<1.3&&Math.abs(car.pos.z-iz)<1.3&&car.aiTurnCd<=0) {
      if(Math.random()<.35) {car.pos.x=ix;car.pos.z=iz;car.yaw+=(Math.random()<.5?1:-1)*Math.PI/2;}
      car.aiTurnCd=3;
    }
    car.speed = Math.min(car.maxSpeed*0.5, car.speed + 30*dt);
    car.integrate(dt);
    for (const w of car.wheels) w.rotation.x += car.speed*dt*0.6;
  },

  policeAI(car, dt) {
    const tx = this.driving ? this.currentCar.pos.x : this.player.pos.x;
    const tz = this.driving ? this.currentCar.pos.z : this.player.pos.z;
    const desired = Math.atan2(tx - car.pos.x, tz - car.pos.z);
    let diff = desired - car.yaw;
    while (diff > Math.PI) diff -= Math.PI*2;
    while (diff < -Math.PI) diff += Math.PI*2;
    car.yaw += Math.max(-2.2*dt, Math.min(2.2*dt, diff));
    car.speed = Math.min(car.maxSpeed*0.85, car.speed + 35*dt);
    // avoid wall
    const ax = car.pos.x + Math.sin(car.yaw)*6, az = car.pos.z + Math.cos(car.yaw)*6;
    const c = World.collide(ax, az, car.radius);
    if (c.x !== ax || c.z !== az) car.yaw += 0.6*(Math.random()<.5?1:-1);
    car.integrate(dt);
    for (const w of car.wheels) w.rotation.x += car.speed*dt*0.6;
    // flashing lightbar
    if (car.bar) car.bar.material.color.setHex((Math.floor(Date.now()/200)%2) ? 0xff3b30 : 0x3b6bff);
  },

  checkRunOver() {
    const movers = this.driving ? [this.currentCar, ...this.cars, ...this.police] : [...this.cars, ...this.police];
    for (const car of movers) {
      if (Math.abs(car.speed) < 6) continue;
      for (const ped of this.peds) {
        if (ped.dead) continue;
        const dx = ped.pos.x - car.pos.x, dz = ped.pos.z - car.pos.z;
        if (dx*dx + dz*dz < (car.radius+ped.radius)*(car.radius+ped.radius)) {
          ped.kill();
          if (car === this.currentCar) { this.addWanted(1); this.cash += 5; }
        }
      }
    }
  },

  updateCamera(dt) {
    let target;
    if (this.driving) {
      const car = this.currentCar;
      // auto-follow behind car, but mouse can still orbit
      let diff = car.yaw - this.camYaw;
      while (diff > Math.PI) diff -= Math.PI*2;
      while (diff < -Math.PI) diff += Math.PI*2;
      this.camYaw += diff * Math.min(1, dt*3);
      target = new THREE.Vector3(car.pos.x, car.pos.y + 1.5, car.pos.z);
      this._dist = 10 + Math.abs(car.speed)*.07;
    } else {
      target = new THREE.Vector3(this.player.pos.x, this.player.pos.y + 1.5, this.player.pos.z);
      this._dist = 5.5;
    }
    const cp = Math.max(0.05, this.camPitch);
    const fwd = new THREE.Vector3(
      Math.sin(this.camYaw)*Math.cos(cp),
      -Math.sin(cp),
      Math.cos(this.camYaw)*Math.cos(cp)
    );
    const camPos = target.clone().sub(fwd.multiplyScalar(this._dist));
    if (camPos.y < 1.5) camPos.y = 1.5;
    // Shorten the camera boom before it crosses a building footprint.
    for(let t=.05;t<=1;t+=.05) {
      const probe=target.clone().lerp(camPos,t);
      if(World.colliders.some(b=>probe.x>b.minX-.4&&probe.x<b.maxX+.4&&probe.z>b.minZ-.4&&probe.z<b.maxZ+.4)) {
        camPos.copy(target.clone().lerp(camPos,Math.max(.05,t-.08)));break;
      }
    }
    this.camera.position.lerp(camPos, Math.min(1, dt*10));
    this.camera.lookAt(target);

    // move sun + shadow frustum to follow player
    const px = this.player.pos.x, pz = this.player.pos.z;
    this.sun.position.set(px + 60, 120, pz + 40);
    this.sun.target.position.set(px, 0, pz);
  },

  updateHUD() {
    document.getElementById('hp').style.width = Math.max(0, this.hp) + '%';
    document.getElementById('cash-val').textContent = this.cash.toLocaleString();
    let stars = '';
    for (let i = 0; i < 5; i++) stars += `<span class="${i<this.wanted?'on':''}">★</span>`;
    document.getElementById('stars').innerHTML = stars;
    const modeEl = document.getElementById('mode');
    if (!modeEl.dataset.flash) modeEl.textContent = this.driving ? '驾驶 · STALLION' : '步行 · OCEAN DRIVE';
    const sp = document.getElementById('speed');
    if (this.driving) {
      sp.style.display = 'block';
      document.getElementById('speed-val').textContent = Math.round(this.currentCar.speedKmh);
    } else sp.style.display = 'none';
  },

  startAudio() {
    try {
      const AC=window.AudioContext||window.webkitAudioContext;this.audio=new AC();
      this.engine=this.audio.createOscillator();this.gain=this.audio.createGain();
      this.engine.type='sawtooth';this.gain.gain.value=0;this.engine.connect(this.gain).connect(this.audio.destination);this.engine.start();
    } catch(e) { /* Sound is optional; gameplay remains available. */ }
  },
  toggleAudio() {this.muted=!this.muted;this.bump(this.muted?'声音关闭':'声音开启');},
  resetRun(message) {
    if(this.driving) this.toggleCar();
    this.player.pos.set(-World.half+4,0,-65);this.hp=100;this.wanted=0;this.escape=0;
    this.heroCar.pos.set(-World.half+4,0,-60);this.heroCar.speed=0;this.heroCar.updateTransform();
    this.mission.stage=0;this.mission.time=120;
    for(const car of this.police) this.scene.remove(car.mesh);this.police=[];
    this.bump(message);
  },
  updateMission(dt) {
    this.elapsed+=dt;
    const m=this.mission,p=this.player.pos;
    if(m.stage===0 && this.driving && this.currentCar===this.heroCar) {m.stage=1;m.time=120;this.bump('送车委托 · 前往北端 OCEAN CLUB');}
    const destination=new THREE.Vector3(-World.half+3,0,190);
    const target=m.stage===0?this.heroCar.pos:destination;
    this.marker.position.set(target.x,.35+Math.sin(this.elapsed*3)*.15,target.z);
    if(m.stage===1) {
      m.time-=dt;
      if(this.driving && this.currentCar===this.heroCar && p.distanceTo(destination)<7 && Math.abs(this.currentCar.speed)<2) {
        if(this.wanted===0) {m.stage=2;m.deliveries++;this.cash+=750;this.bump('委托完成 · +$750');}
      }
      if(m.time<=0) this.resetRun('委托超时 · 返回海滨重新出发');
    }
    if(m.stage===2) {this.marker.visible=false;}else this.marker.visible=true;
    let near=false;
    for(const car of this.police) {
      const d=car.pos.distanceTo(p);if(d<65)near=true;
      if(d<4) this.hp-=dt*(this.driving?10:24);
    }
    if(this.wanted>0) {
      this.escape=near?0:this.escape+dt;
      if(this.escape>12) {this.wanted=0;this.escape=0;for(const car of this.police)this.scene.remove(car.mesh);this.police=[];this.bump('已甩掉追捕');}
    }
    if(this.hp<=0) this.resetRun('受伤送医 · 已返回海滨');
    const title=m.stage===0?'01 / 海滨的第一份差事':m.stage===1?'01 / 落日急送':'委托完成';
    document.getElementById('mission-title').textContent=title;
    document.getElementById('mission-text').textContent=m.stage===0?'按 F 驾驶身边的粉色 Stallion，接下送车委托。':m.stage===1?`沿海岸向北 · 距离 ${Math.round(p.distanceTo(destination))} m · ${Math.ceil(m.time)} 秒。到达光圈后刹停，甩掉通缉再交车。`:'已收到 $750。继续自由探索城市，抢车可触发追捕。';
    document.getElementById('interaction').textContent=!this.driving&&this.cars.some(c=>c.pos.distanceTo(p)<6)?'F  /  上车':this.driving?'W / ↑ 油门    S / ↓ 刹车倒车    F 下车    SPACE 手刹':'';
    document.getElementById('escape').textContent=this.wanted?(near?'警方正在追踪你':`脱离搜索 ${Math.floor(this.escape)} / 12 秒`):'OCEAN DRIVE · 1986';
    if(this.gain) {this.gain.gain.setTargetAtTime(this.driving&&!this.muted?.025:0,this.audio.currentTime,.1);this.engine.frequency.setTargetAtTime(35+(this.driving?Math.abs(this.currentCar.speed)*3:0),this.audio.currentTime,.1);}
    this.drawRadar(target);
  },
  drawRadar(target) {
    const c=document.getElementById('radar'),ctx=c.getContext('2d'),p=this.player.pos,scale=.7;
    ctx.clearRect(0,0,180,180);ctx.fillStyle='#263e48';ctx.fillRect(0,0,180,180);
    ctx.save();ctx.translate(90,90);ctx.scale(scale,-scale);ctx.translate(-p.x,-p.z);
    ctx.fillStyle='#427885';ctx.fillRect(-World.half-400,-1000,390,2000);
    ctx.strokeStyle='#899799';ctx.lineWidth=World.ROAD;
    for(let i=0;i<=World.GRID;i++){const a=-World.half+i*76;ctx.beginPath();ctx.moveTo(a,-World.half);ctx.lineTo(a,World.half);ctx.moveTo(-World.half,a);ctx.lineTo(World.half,a);ctx.stroke();}
    ctx.fillStyle='#182a36';for(const b of World.colliders)ctx.fillRect(b.minX,b.minZ,b.maxX-b.minX,b.maxZ-b.minZ);
    for(const car of this.police){ctx.fillStyle='#ff739c';ctx.beginPath();ctx.arc(car.pos.x,car.pos.z,5,0,7);ctx.fill();}ctx.restore();
    if(this.mission.stage!==2){let x=(target.x-p.x)*scale,z=-(target.z-p.z)*scale;const d=Math.hypot(x,z);if(d>74){x*=74/d;z*=74/d;}ctx.fillStyle='#76ffdb';ctx.beginPath();ctx.arc(90+x,90+z,5,0,7);ctx.fill();}
    ctx.save();ctx.translate(90,90);ctx.rotate(this.driving?this.currentCar.yaw:this.player.yaw);ctx.fillStyle='#fff3dc';ctx.beginPath();ctx.moveTo(0,-8);ctx.lineTo(-5,5);ctx.lineTo(5,5);ctx.closePath();ctx.fill();ctx.restore();
  },

  onResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }
};

window.addEventListener('DOMContentLoaded', () => {
  if (typeof THREE === 'undefined') {
    document.getElementById('loaderr').textContent =
      '⚠ 无法加载 Three.js（可能离线）。请联网后刷新，或把 three.min.js 放到本目录。';
    return;
  }
  Game.init();
});
