// ================= VEHICLES =================
// Bodies use variable-width cross sections with sculpted wheel arches, a glass greenhouse,
// clear-coated paint, emissive head/tail lights, night light cones. Physics is a bicycle model
// with slip angles and saturating tyre forces (drift, handbrake turns, power oversteer), gearbox
// RPM, ramps/airtime, body roll and pitch, collision damage, smoke, fire and explosions.

const VEHICLE_TYPES = {
  sedan:  { name: 'Cavalier',  L: 4.6, W: 1.82, c: 0.22, wr: 0.33, wb: 2.7,  hf: 0.8,  H: 0.96, hr: 0.94, cowl: 0.72, roofF: 0.2,  roofR: -0.95, roofY: 1.42, deck: -1.55, maxSpeed: 52, accel: 9.5,  grip: 1.12, mass: 1350 },
  sport:  { name: 'Stallion',  L: 4.4, W: 1.9,  c: 0.14, wr: 0.34, wb: 2.56, hf: 0.64, H: 0.8,  hr: 0.84, cowl: 0.5,  roofF: -0.3, roofR: -1.05, roofY: 1.18, deck: -1.9,  maxSpeed: 68, accel: 14,   grip: 1.3,  mass: 1250, rwd: true },
  muscle: { name: 'Vigilante', L: 4.9, W: 1.88, c: 0.2,  wr: 0.34, wb: 2.85, hf: 0.86, H: 0.94, hr: 0.92, cowl: 0.55, roofF: 0.05, roofR: -0.95, roofY: 1.33, deck: -1.5,  maxSpeed: 60, accel: 12.5, grip: 1.05, mass: 1500, rwd: true },
  suv:    { name: 'Everglade', L: 4.8, W: 1.96, c: 0.36, wr: 0.4,  wb: 2.85, hf: 1.08, H: 1.22, hr: 1.2,  cowl: 0.95, roofF: 0.4,  roofR: -2.05, roofY: 1.86, deck: -2.25, maxSpeed: 48, accel: 9,    grip: 1.02, mass: 2100 },
  van:    { name: 'Surfrider', L: 5.0, W: 2.0,  c: 0.3,  wr: 0.36, wb: 3.0,  hf: 1.0,  H: 1.15, hr: 1.2,  cowl: 1.55, roofF: 1.1,  roofR: -2.42, roofY: 2.15, deck: -2.48, maxSpeed: 42, accel: 7.5,  grip: 0.95, mass: 2300 },
  police: { name: 'Interceptor', L: 4.7, W: 1.86, c: 0.2, wr: 0.34, wb: 2.75, hf: 0.82, H: 0.98, hr: 0.95, cowl: 0.72, roofF: 0.2, roofR: -0.95, roofY: 1.43, deck: -1.55, maxSpeed: 64, accel: 13, grip: 1.25, mass: 1500 },
  taxi:   { name: 'Cabbie',    L: 4.6, W: 1.82, c: 0.22, wr: 0.33, wb: 2.7,  hf: 0.8,  H: 0.96, hr: 0.94, cowl: 0.72, roofF: 0.2,  roofR: -0.95, roofY: 1.42, deck: -1.55, maxSpeed: 50, accel: 9.5,  grip: 1.1,  mass: 1350 }
};
const CAR_COLORS = [0xe86a92, 0x2ec4b6, 0xf5f0e8, 0x1d1f2b, 0xffbf69, 0x9d8df1, 0x3a86ff, 0xb81d3a, 0x8ecae6, 0x5f0f40, 0xc0c4c8, 0x0b6e4f, 0xf28482];

const VehicleKit = {
  geoCache: {},
  mats: null,
  shared() {
    if (this.mats) return this.mats;
    const m = this.mats = {
      glass: new THREE.MeshStandardMaterial({ color: U.C(0x617786), metalness: 0.78, roughness: 0.1, envMapIntensity: .95 }),
      trim: new THREE.MeshStandardMaterial({ color: U.C(0x16171a), roughness: 0.55, metalness: 0.3 }),
      chrome: new THREE.MeshStandardMaterial({ color: U.C(0xdfe3e8), roughness: 0.12, metalness: 1.0 }),
      tire: new THREE.MeshStandardMaterial({ color: U.C(0x1a1a1c), roughness: 0.92 }),
      rim: new THREE.MeshStandardMaterial({ color: U.C(0xc9ccd2), roughness: 0.22, metalness: 0.95 }),
      head: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff1d6, roughness: 0.1 }),
      cone: new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0, side: THREE.DoubleSide }),
      burnt: new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.95 })
    };
    if (typeof Env !== 'undefined' && Env.night) Env.night(m.head, 8, .36);
    return m;
  },
  // Loft cross-sections along the wheelbase. The lower edge follows each
  // wheel well and the shoulders roll in at the nose and tail.
  loft(rows, closed = true) {
    const pos = [], idx = [], n = rows[0].length;
    rows.forEach((row, i) => row.forEach((v, j) => {
      pos.push(...v);
      if (i && (closed || j < n-1)) {
        const a = i*n+j, b = i*n+(j+1)%n;
        idx.push(a-n,a,b, a-n,b,b-n);
      }
    }));
    if (closed) {
      // Keep the end panel normals separate from the long side panels.
      for (const end of [0, rows.length-1]) {
        const row = rows[end], start = pos.length/3;
        for (const v of row) pos.push(...v);
        for (let j=1; j<n-1; j++) {
          if (end) idx.push(start,start+j+1,start+j);
          else idx.push(start,start+j,start+j+1);
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    geo.setIndex(idx); geo.computeVertexNormals();
    return geo;
  },
  geos(type) {
    if (this.geoCache[type]) return this.geoCache[type];
    const t = VEHICLE_TYPES[type], w = t.W/2, L = t.L/2, R = t.wr+.047;
    const rows = [], sections = [];
    for (let i=0; i<=48; i++) sections.push(L*(i/24-1));
    for (const side of [-1,1]) {
      for (let i=0;i<=18;i++) sections.push(side*t.wb/2+R*Math.cos(i*Math.PI/18));
      sections.push(side*L*.99,side*L*.965);
    }
    for (const z of [...new Set(sections)].sort((a,b)=>a-b)) {
      const d = Math.abs(Math.abs(z)-t.wb/2), fender = Math.exp(-d*d*5);
      const nose = U.smooth(t.cowl,L,z), tail = U.smooth(t.deck,-L,z);
      const edge = Math.pow(Math.abs(z/L),16);
      const width = w*(.96+.04*fender-.11*edge-.032*nose);
      const h = t.H + (t.hf-t.H)*nose + (t.hr-t.H)*tail - edge*.045;
      const lo = d<=R+1e-6 ? t.wr+Math.sqrt(Math.max(0,R*R-d*d)) : t.c+.045*edge;
      const shoulder = Math.max(lo+.066,h+.078*fender-.035);
      const s = [[.79,lo],[.94,lo],[.97,lo+.018],[.99,U.lerp(lo,shoulder,.26)],
        [.975,U.lerp(lo,shoulder,.56)],[.998,U.lerp(lo,shoulder,.83)],
        [1,shoulder-.034],[.989,shoulder],[.938,shoulder+.032],[.81,shoulder+.042],
        [.74,h+.026],[.66,h+.023],[.38,h+.045]];
      const half = s.map(([x,y])=>[x*width,y,z]);
      rows.push([...half,[0,h+.053,z],...half.slice().reverse().map(([x,y,z])=>[-x,y,z])].reverse());
    }
    const body = this.loft(rows);
    // Hood seams follow the same sampled sheet metal, including the front drop.
    const gaps=[];
    for(const s of [-1,1]) {
      const curve=rows.filter(row=>row[0][2]>t.cowl+.05).map(row=>{
        const [,y,z]=row[11]; return new THREE.Vector3(s*Math.abs(row[11][0]),y+.002,z);
      });
      gaps.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(curve),32,.0045,5));
      for(const sign of [-1,1]){
        const z=sign*(t.wb/2-t.wr-.14);
        const row=rows.reduce((a,b)=>Math.abs(a[0][2]-z)<Math.abs(b[0][2]-z)?a:b);
        const points=row.slice(2,9).map(([x,y])=>new THREE.Vector3(s*(Math.abs(x)+.002),y,z));
        gaps.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),12,.005,5));
      }
    }
    const cabin = [], roofSkin = [], pill = [];
    const start = t.deck, end = t.cowl;
    for (let i=0;i<=32;i++) {
      const z=U.lerp(start,end,i/32);
      const f=Math.min(1,(z-start)/(t.roofR-start),(end-z)/(end-t.roofF));
      const top=t.H+.035+(t.roofY-t.H-.035)*f;
      const b=w*(.845-.06*Math.pow(i/16-1,2)), r=b*(1-.18*f);
      const base = t.H-.025;
      const points = [[-b,base,z],[-b*.995,base+.055,z],[-r-.027,top-.058,z],[-r,top-.026,z],[-r*.87,top,z],[0,top+.018,z],[r*.87,top,z],[r,top-.026,z],[r+.027,top-.058,z],[b*.995,base+.055,z],[b,base,z]];
      cabin.push(points);
      if (f>.9) roofSkin.push(points.slice(3,8).map(([x,y,z])=>[x*1.025,y+.012,z]));
    }
    for (const s of [-1,1]) {
      const line = cabin.filter(row=>row[5][1]>=t.roofY-.035)
        .map(row=>new THREE.Vector3(s*Math.abs(row[3][0]),row[3][1],row[3][2]));
      if (type !== 'sport') {
        const top = line[Math.floor(line.length*.61)];
        pill.push(new THREE.TubeGeometry(new THREE.LineCurve3(top,new THREE.Vector3(s*w*.85,t.H,top.z)),1,.04,6));
      }
      line.unshift(new THREE.Vector3(s*w*.795,t.H+.025,start));
      line.push(new THREE.Vector3(s*w*.79,t.H+.025,end));
      pill.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(line),28,.037,8,false));
    }
    const glass=this.loft(cabin), roof=this.loft(roofSkin,false), pillars=mergeGeometries(pill);
    const tire = mergeGeometries([
      new THREE.CylinderGeometry(t.wr,t.wr,.228,36).rotateZ(Math.PI/2),
      ...[-1,1].map(s=>new THREE.TorusGeometry(t.wr-.048,.046,8,36).rotateY(Math.PI/2).translate(s*.103,0,0))
    ]);
    const rimParts = [new THREE.TorusGeometry(t.wr*.735,.013,6,36).rotateY(Math.PI/2).translate(.149,0,0),
      new THREE.CylinderGeometry(.051,.051,.056,16).rotateZ(Math.PI/2).translate(.135,0,0)];
    for (let i=0;i<10;i++) {
      const a=i/5*Math.PI;
      rimParts.push({geo:new THREE.BoxGeometry(.026,t.wr*.65,.026).translate(0,t.wr*.4,0).rotateX(a),
        matrix:new THREE.Matrix4().makeTranslation(.14,0,0)});
    }
    const rim=mergeGeometries(rimParts);
    return (this.geoCache[type]={ body,glass,roof,pillars,tire,rim,gaps:mergeGeometries(gaps) });
  },
  coneGeo() {
    if (this._cone) return this._cone;
    const g = new THREE.ConeGeometry(2.6, 14, 18, 4, true);
    g.translate(0, -7, 0); g.rotateX(-Math.PI / 2);      // apex at origin, opening toward +Z
    const col = [], p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const k = Math.pow(1 - U.clamp(p.getZ(i) / 14, 0, 1), 3) * 0.075; col.push(k, k * 0.95, k * 0.85); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    return (this._cone = g);
  }
};

class Vehicle {
  constructor(scene, x, z, yaw = 0, color, type) {
    this.type = type || (color === undefined ? U.pick(['sedan', 'sedan', 'sedan', 'suv', 'suv', 'sport', 'muscle', 'van', 'taxi']) : 'sport');
    const t = this.spec = VEHICLE_TYPES[this.type];
    if (this.type === 'taxi') color = 0xf6c445;
    if (this.type === 'police') color = 0x101317;
    color = color !== undefined ? color : U.pick(CAR_COLORS);
    this.color = color;
    this.scene = scene;
    this.buildModel(color);
    scene.add(this.mesh);

    this.pos = new THREE.Vector3(x, 0, z);
    this.yaw = yaw;
    this.speed = 0;            // longitudinal (forward) m/s
    this.vlat = 0;             // lateral (left) m/s
    this.yawRate = 0;
    this.steer = 0;
    this.vy = 0; this.airborne = false;
    this.maxSpeed = t.maxSpeed;
    this.radius = Math.max(2.2, t.L * 0.5);
    this.halfW = t.W / 2; this.halfL = t.L / 2;
    this.occupied = false;
    this.health = 100; this.destroyed = false;
    this.rpm = 0; this.gear = 1; this.slip = 0; this.braking = false;
    this.pitch = 0; this.roll = 0; this.pitchV = 0; this.rollV = 0; this.prevSpeed = 0; this.prevLat = 0;
    this.lightsOn = false;
    this.pos.y = World.groundAt ? World.groundAt(x, z) : 0;
    this.updateTransform();
  }

  buildModel(color) {
    const t = this.spec, G = VehicleKit.geos(this.type), M = VehicleKit.shared();
    this.mesh = new THREE.Group();
    this.body = new THREE.Group(); this.mesh.add(this.body);   // body pivot for roll/pitch
    this.paint = new THREE.MeshPhysicalMaterial({ color: U.C(color), metalness: 0.54, roughness: 0.225, clearcoat: 1.0, clearcoatRoughness: 0.07, envMapIntensity: 1.1 });
    const add = (geo, mat, parent = this.body, shadow = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = shadow; m.receiveShadow = true; parent.add(m); return m; };
    if(Env.localRT) this.paint.envMap=Env.localRT.texture;
    this.bodyMesh = add(G.body, this.paint);
    add(G.glass, M.glass);
    add(G.roof, this.paint);
    add(G.pillars, this.paint);
    // trim: bumpers, grille, mirrors, sills, plates, exhaust
    if (!G.trim) {
      const trim = [G.gaps], chrome = [];
      const bx = (w, h, d, x, y, z) => ({ geo: new THREE.BoxGeometry(w, h, d), matrix: new THREE.Matrix4().makeTranslation(x, y, z) });
      const L=t.L/2, w=t.W/2;
      const tube = (points,r) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p))),18,r,7);
      const hl=[], tl=[];
      for (const s of [-1,1]) {
        const wy=t.wb/2-t.wr-.075;
        if(this.type==='sport') {
          trim.push(tube([[s*.93,.24,-.72],[s*.928,.32,-.54],[s*.922,.348,-.38]],.021));
          for(let j=0;j<3;j++)trim.push(bx(.012,.012,.16,s*.93,.39+j*.048,-.59));
        }
        trim.push(tube([[s*w*.96,t.c+.06,-wy],[s*w*.95,t.c+.035,0],[s*w*.96,t.c+.06,wy]],.045));
        const mirror = new THREE.SphereGeometry(1,14,9).scale(.116,.055,.078).translate(s*(w+.025),t.H+.102,t.cowl-.255);
        trim.push(mirror,tube([[s*w*.8,t.H,t.cowl-.2],[s*w*.92,t.H+.09,t.cowl-.25],[s*w,t.H+.1,t.cowl-.255]],.025));
        chrome.push(bx(.017,.024,.153,s*w*.965,t.H-.115,-wy*.72));
        // Recessed split lamps follow the curvature of the fascia.
        const lens=(z,y,offset=0)=>[[s*.34,y,z*(L+.005+offset)],[s*w*.76,y+.014,z*(L+.003+offset)],[s*w*.84,y+.023,z*(L-.016+offset)],[s*w*.89,y+.052,z*(L-.10+offset)]];
        for(const z of [-1,1]){
          const y=(z>0?t.hf:t.hr)-.15;
          trim.push(tube(lens(z,y),.076));
          for(const dy of [-.025,.025]) (z>0?hl:tl).push(tube(lens(z,y+dy,.068),.012));
        }
        for(const sz of [-1,1]){
          const seq=[];
          for(let i=0;i<=12;i++) {
            const a=Math.PI*i/12;
            seq.push([s*w*.988,t.wr+(t.wr+.047)*Math.sin(a),sz*t.wb/2+(t.wr+.047)*Math.cos(a)]);
          }
          trim.push(tube(seq,.014));
        }
        chrome.push(new THREE.TorusGeometry(.051,.012,6,16).translate(s*.58,t.c+.098,-L-.042));
        trim.push(new THREE.CylinderGeometry(.049,.049,.12,16).rotateX(Math.PI/2).translate(s*.58,t.c+.098,-L));
      }
      for (const sign of [-1,1]) {
        trim.push(bx(1.39,.14,.08,0,t.c+.115,sign*(L-.018)));
        trim.push(tube([[-w*.92,t.c+.045,sign*(L-.25)],[-w*.77,t.c+.04,sign*L],[0,t.c+.035,sign*(L+.04)],[w*.77,t.c+.04,sign*L],[w*.92,t.c+.045,sign*(L-.25)]],.033));
        for(let j=0;j<3;j++) chrome.push(bx(.77,.006,.02,0,t.c+.073+j*.038,sign*(L+.021)));
      }
      // Front air intake, fine grille and small chrome hood emblem.
      trim.push(bx(.52,.095,.044,0,t.hf-.173,L));
      for(let i=0;i<5;i++)chrome.push(bx(.438,.003,.012,0,t.hf-.206+i*.016,L+.021));
      for(const s of [-1,1]){
        chrome.push(tube([[0,t.hf-.079,L+.016],[s*.036,t.hf-.061,L+.012],[s*.071,t.hf-.045,L+.005]],.009));
        for(let j=0;j<4;j++)trim.push(bx(.011,.096,.037,s*(.42+.056*j),t.c+.109,-L-.017));
      }
      trim.push(bx(1.46,.13,.048,0,t.hr-.155,-L));
      tl.push(bx(.76,.017,.024,0,t.hr-.125,-L-.026));
      chrome.push(bx(.36,.105,.025,0,t.hr-.312,-L-.015));
      if (this.type==='sport') {
        trim.push(tube([[-.84,.93,-1.96],[-.65,.956,-2.05],[0,.943,-2.09],[.65,.956,-2.05],[.84,.93,-1.96]],.033));
        for(const s of [-1,1]) trim.push(bx(.044,.12,.1,s*.53,.897,-2.036));
      }
      Object.assign(G,{trim:mergeGeometries(trim),chrome:mergeGeometries(chrome),hl:mergeGeometries(hl),tl:mergeGeometries(tl)});
    }
    add(G.trim,M.trim);
    add(G.chrome,M.chrome,this.body,false);
    if (U.hasDOM()) {
      if (!M.contact) M.contact=new THREE.MeshBasicMaterial({map:Tex.radial('chassis','rgba(0,0,0,1)','rgba(0,0,0,0)'),transparent:true,opacity:.94,depthWrite:false});
      if (!G.contact) G.contact=new THREE.PlaneGeometry(t.W*1.72,t.L*1.48).rotateX(-Math.PI/2);
      this.contact=add(G.contact,M.contact,this.mesh,false);
      this.contact.position.y=.033;
    }
    this.headMesh = add(G.hl, M.head, this.body, false);
    this.tailMat = new THREE.MeshStandardMaterial({ color: 0x400000, emissive: 0xff1a2a, emissiveIntensity: 0.6, roughness: 0.3 });
    this.tailMesh = add(G.tl, this.tailMat, this.body, false);
    if (U.hasDOM() && this.type==='sport') {
      if(!M.tag) {
        const c=Tex.canvas(256,80),ctx=c.getContext('2d');
        ctx.fillStyle='#e2ddcb'; ctx.fillRect(0,0,256,80);
        ctx.fillStyle='#14575d'; ctx.font='bold 54px Consolas';ctx.textAlign='center';ctx.fillText('NCO 786',128,63);
        ctx.fillStyle='#bd503d';ctx.fillRect(0,0,256,8);
        M.tag=new THREE.MeshStandardMaterial({map:Tex.make(c,{repeat:false}),roughness:.43});
        G.tag=new THREE.PlaneGeometry(.393,.122).rotateY(Math.PI);
      }
      add(G.tag,M.tag,this.body,false).position.set(0,t.hr-.312,-t.L/2-.031);
    }
    // night beams
    this.cones = [];
    for (const s of [-1, 1]) {
      const c = new THREE.Mesh(VehicleKit.coneGeo(), M.cone);
      c.position.set(s * (t.W / 2 - 0.3), t.hf - 0.1, t.L / 2); c.rotation.x = 0.06; c.renderOrder = 3; c.frustumCulled = false;
      this.body.add(c); this.cones.push(c);
    }
    // police two-tone doors + light bar
    if (this.type === 'police') {
      const white = new THREE.MeshPhysicalMaterial({ color: 0xf2f2f2, metalness: 0.3, roughness: 0.35, clearcoat: 1 });
      for (const s of [-1, 1]) { const d = add(new THREE.BoxGeometry(0.02, t.H - t.c - 0.28, t.wb - t.wr * 2 - 0.15), white); d.position.set(s * (t.W / 2 + 0.005), (t.H + t.c) / 2 + 0.06, 0.05); }
      this.barRed = new THREE.MeshStandardMaterial({ color: 0x330000, emissive: 0xff1030, emissiveIntensity: 0 });
      this.barBlue = new THREE.MeshStandardMaterial({ color: 0x000a33, emissive: 0x1050ff, emissiveIntensity: 0 });
      const r = add(new THREE.BoxGeometry(0.55, 0.12, 0.28), this.barRed); r.position.set(0.3, t.roofY + 0.09, t.roofF - 0.5);
      const b = add(new THREE.BoxGeometry(0.55, 0.12, 0.28), this.barBlue); b.position.set(-0.3, t.roofY + 0.09, t.roofF - 0.5);
      add(new THREE.BoxGeometry(1.25, 0.05, 0.32), M.chrome).position.set(0, t.roofY + 0.03, t.roofF - 0.5);
      this.isPolice = true; this.bar = r;
    }
    if (this.type === 'taxi') {
      const signMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffd66b, emissiveIntensity: 1 });
      if (Env.night) Env.night(signMat, 3, 0.3);
      add(new THREE.BoxGeometry(0.7, 0.2, 0.26), signMat).position.set(0, t.roofY + 0.12, (t.roofF + t.roofR) / 2);
      // checker stripe
      const chk = add(new THREE.BoxGeometry(t.W + 0.01, 0.07, t.L * 0.55), M.trim); chk.position.set(0, t.H - 0.12, -0.1);
    }
    // wheels: steer pivot -> spin child
    this.wheels = []; this.wheelPivots = [];
    const wx = t.W / 2 - 0.16, wz = t.wb / 2;
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const pivot = new THREE.Group(); pivot.position.set(sx * wx, t.wr, sz * wz);
      const spin = new THREE.Group(); pivot.add(spin);
      const tire = new THREE.Mesh(G.tire, M.tire); tire.castShadow = true;
      const rim = new THREE.Mesh(G.rim, M.rim); rim.scale.x = sx;
      spin.add(tire, rim);
      this.mesh.add(pivot); this.wheels.push(spin); this.wheelPivots.push(pivot);
    }
    this.mesh.traverse(o => { o.userData.vehicle = this; });
  }

  updateTransform() {
    this.mesh.position.copy(this.pos);
    if(this.contact) this.contact.visible=!this.airborne && !this.sunk;
    this.mesh.rotation.set(0, this.yaw, 0);
    this.body.rotation.set(this.pitch, 0, this.roll);
  }

  get speedKmh() { return Math.abs(this.speed) * 3.6; }
  get forward() { return new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
  velocity(out = new THREE.Vector3()) {
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    // left = (cos, -sin)
    return out.set(s * this.speed + c * this.vlat, this.vy, c * this.speed - s * this.vlat);
  }
  setVelocity(vx, vz) {
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    this.speed = vx * s + vz * c; this.vlat = vx * c - vz * s;
  }

  // ctrl: {throttle:-1..1, steer:-1..1 (+right), handbrake:bool}
  drive(dt, ctrl) {
    if (this.destroyed) ctrl = { throttle: 0, steer: 0, handbrake: true };
    const steps = 2, h = dt / steps;
    for (let i = 0; i < steps; i++) this.physics(h, ctrl);
    this.afterPhysics(dt, ctrl);
  }

  physics(dt, ctrl) {
    const t = this.spec, m = t.mass, g = 9.81;
    const a = t.wb * 0.48, b = t.wb * 0.52, Iz = m * (a * a + b * b) * 0.5;
    const vx = this.speed, ax = Math.abs(vx);
    // steering: lock shrinks with speed for stability
    const lock = 0.62 / (1 + ax * 0.045);
    const target = -U.clamp(ctrl.steer || 0, -1, 1) * lock;
    this.steer += (target - this.steer) * U.damp(ctrl.steer ? 7 : 9, dt);

    // longitudinal
    let fx = 0; this.braking = false;
    const thr = ctrl.throttle || 0;
    if (!this.airborne) {
      if (thr > 0) {
        if (vx < -0.5) { fx = t.accel * 2.2; this.braking = true; }
        else fx = t.accel * thr * (1 - Math.pow(U.clamp(vx / t.maxSpeed, 0, 1), 2.2)) * (vx < 8 ? 1.25 : 1);
      } else if (thr < 0) {
        if (vx > 0.5) { fx = -t.accel * 2.6; this.braking = true; }
        else fx = -t.accel * 0.55 * (vx > -t.maxSpeed * 0.3 ? 1 : 0);
      } else fx = -Math.sign(vx) * Math.min(ax / dt, 1.4);         // engine braking / rolling
      if (ctrl.handbrake) fx -= Math.sign(vx) * Math.min(ax / dt, 6);
    }
    fx -= 0.00042 * vx * ax * 9;                                       // aero drag
    this.speed += fx * dt;

    if (this.airborne) { this.yawRate *= 0.995; return; }
    // lateral: slip angles + saturating tyre curve
    const vref = Math.max(ax, 2.5);
    const sgn = vx >= 0 ? 1 : -1;
    const alphaF = Math.atan2(this.vlat + a * this.yawRate, vref) - this.steer * sgn;
    const alphaR = Math.atan2(this.vlat - b * this.yawRate, vref);
    const NF = m * g * b / t.wb, NR = m * g * a / t.wb;
    const grip = t.grip * (1 - Weather.wet * .22);
    let muR = grip, muF = grip * 1.02;
    if (ctrl.handbrake) muR *= 0.32;
    if (t.rwd && thr > 0.5 && ax < 25) muR *= 0.86;                    // power oversteer
    const curve = (al) => Math.sin(1.35 * Math.atan(al * 9));
    const FyF = -muF * NF * curve(alphaF), FyR = -muR * NR * curve(alphaR);
    this.vlat += ((FyF * Math.cos(this.steer) + FyR) / m - vx * this.yawRate) * dt;
    this.yawRate += ((a * FyF * Math.cos(this.steer) - b * FyR) / Iz) * dt;
    if (ax < 1.5) { this.vlat *= 1 - U.damp(6, dt); this.yawRate *= 1 - U.damp(5, dt); }
    this.slip = Math.max(Math.abs(alphaR), ctrl.handbrake && ax > 6 ? 0.3 : 0) * (ax > 4 ? 1 : 0);
    this.lastAlphaR = alphaR;
  }

  afterPhysics(dt, ctrl) {
    this.yaw += this.yawRate * dt;
    const v = this.velocity(this._v || (this._v = new THREE.Vector3()));
    let nx = this.pos.x + v.x * dt, nz = this.pos.z + v.z * dt;
    // collide with buildings using front and rear circles
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw), off = this.halfL - this.halfW;
    let impact = 0;
    for (const k of [off, -off, 0]) {
      const px = nx + s * k, pz = nz + c * k;
      const r = World.collide(px, pz, this.halfW + 0.05, this.pos.y + 0.3);
      if (r.hit) {
        nx += r.x - px; nz += r.z - pz;
        if (r.nx || r.nz) {
          const vn = v.x * r.nx + v.z * r.nz;
          if (vn < 0) { impact = Math.max(impact, -vn); v.x -= (1.35) * vn * r.nx; v.z -= (1.35) * vn * r.nz; }
        }
      }
    }
    if (impact > 0) {
      this.setVelocity(v.x * 0.82, v.z * 0.82);
      this.yawRate *= 0.6;
      this.onImpact(impact);
    }
    this.pos.x = nx; this.pos.z = nz;
    // vertical: ground, ramps, airtime
    const gy = World.groundAt(this.pos.x, this.pos.z);
    if (this.airborne) {
      this.vy -= 22 * dt; this.pos.y += this.vy * dt;
      if (this.pos.y <= gy) { const hard = -this.vy; this.pos.y = gy; this.vy = 0; this.airborne = false; this.pitchV -= hard * 0.04; if (hard > 9) this.onImpact(hard * 0.35); }
    } else {
      const rise = (gy - this.pos.y) / Math.max(dt, 1e-4);
      if (gy < this.pos.y - 0.25 && Math.abs(this.speed) > 6) { this.airborne = true; this.vy = Math.max(this.lastRise || 0, 0) * 0.9; this.airTime = 0; }
      else { this.pos.y = gy; this.lastRise = U.clamp(rise, -30, 30); }
    }
    if (this.airborne) this.airTime = (this.airTime || 0) + dt;
    // drowning
    if (World.inWater(this.pos.x, this.pos.y) && !this.sunk) { this.sunk = true; this.health = 0; this.destroyed = true; }
    if (this.sunk) { this.pos.y = Math.max(this.pos.y - dt * 0.6, -1.6); this.speed *= 0.95; this.vlat *= 0.95; }

    // suspension visuals: pitch under accel/brake, roll in corners
    const accel = (this.speed - this.prevSpeed) / Math.max(dt, 1e-4); this.prevSpeed = this.speed;
    const latAcc = this.speed * this.yawRate;
    const tp = U.clamp(-accel * 0.006, -0.06, 0.06) + (this.airborne ? -U.clamp(this.vy * 0.01, -0.15, 0.15) : 0);
    const tr = U.clamp(latAcc * 0.0085, -0.08, 0.08);
    this.pitchV += ((tp - this.pitch) * 120 - this.pitchV * 14) * dt; this.pitch += this.pitchV * dt;
    this.rollV += ((tr - this.roll) * 110 - this.rollV * 12) * dt; this.roll += this.rollV * dt;

    // wheels + gearbox
    const wr = this.spec.wr;
    for (const w of this.wheels) w.rotation.x += this.speed * dt / wr;
    this.wheelPivots[2].rotation.y = this.wheelPivots[3].rotation.y = this.steer;
    const ratio = Math.abs(this.speed) / this.maxSpeed;
    const gears = [0, 0.18, 0.34, 0.52, 0.72, 1.01];
    let g = 1; while (g < 5 && ratio > gears[g]) g++;
    this.gear = this.speed < -0.5 ? -1 : g;
    const lo = gears[g - 1], hi = gears[g];
    const target = U.clamp((ratio - lo) / (hi - lo), 0, 1) * 0.75 + 0.2 + (ctrl.throttle > 0 ? 0.05 : 0);
    this.rpm += (target - this.rpm) * U.damp(10, dt);
    this.updateLights(ctrl);
    this.updateTransform();
  }

  onImpact(speed) {
    if (speed < 2) return;
    const dmg = Math.max(0, speed - 3) * (this.type === 'police' ? 1.1 : 1.6);
    this.damage(dmg);
    if (this.onCrash) this.onCrash(this, speed);
    else if (typeof Game !== 'undefined' && Game.onCrash) Game.onCrash(this, speed);
  }
  damage(n) {
    if (this.destroyed) return;
    this.health -= n;
    if (this.health <= 0) { this.health = 0; this.explode(); }
  }
  explode() {
    if (this.destroyed && this.burnt) return;
    this.destroyed = true; this.burnt = true;
    this.paint.color.setHex(0x111111); this.paint.roughness = 0.9; this.paint.clearcoat = 0; this.paint.metalness = 0.2;
    this.headMesh.visible = false; this.tailMat.emissiveIntensity = 0;
    if (this.barRed) { this.barRed.emissiveIntensity = 0; this.barBlue.emissiveIntensity = 0; }
    this.vy = 7; this.airborne = true; this.speed *= 0.3;
    if (typeof Game !== 'undefined' && Game.onExplosion) Game.onExplosion(this.pos.clone(), this);
  }

  updateLights(ctrl) {
    const night = typeof Env !== 'undefined' ? Env.lights : 0;
    const on = !this.destroyed && (this.occupied || this.ai || this.isPolice) && night > 0.25;
    this.tailMat.emissiveIntensity = this.destroyed ? 0 : (this.braking || (ctrl && ctrl.throttle < 0 && this.speed > 0.5) ? 5 : (on ? 1.8 : 0.35));
    this.headMesh.visible = !this.destroyed;
    for (const c of this.cones) c.visible = on;
    if (this.isPolice && this.sirenOn && !this.destroyed) {
      const t = performance.now() / 1000, ph = Math.floor(t * 8) % 4;
      this.barRed.emissiveIntensity = ph < 2 && (ph % 2 === 0) ? 14 : 0.2;
      this.barBlue.emissiveIntensity = ph >= 2 && (ph % 2 === 0) ? 14 : 0.2;
    }
  }

  // Kinematic integration for AI traffic: follow heading at this.speed (no tyre model).
  integrate(dt) {
    this.vlat = 0; this.yawRate = 0;
    const nx = this.pos.x + Math.sin(this.yaw) * this.speed * dt, nz = this.pos.z + Math.cos(this.yaw) * this.speed * dt;
    const c = World.collide(nx, nz, this.halfW, this.pos.y + 0.3);
    if (c.hit) this.speed *= 0.25;
    this.pos.x = c.x; this.pos.z = c.z;
    this.pos.y = World.groundAt(this.pos.x, this.pos.z);
    for (const w of this.wheels) w.rotation.x += this.speed * dt / this.spec.wr;
    this.pitch *= 0.9; this.roll *= 0.9;
    this.updateLights(null);
    this.updateTransform();
  }

  dispose() {
    this.scene.remove(this.mesh);
    this.paint.dispose(); this.tailMat.dispose();
  }
}

// Resolve overlaps between two cars (two circles each) with an impulse exchange.
function collideCars(A, B) {
  const ra = A.halfW + 0.1, rb = B.halfW + 0.1, oa = A.halfL - A.halfW, ob = B.halfL - B.halfW;
  const sa = Math.sin(A.yaw), ca = Math.cos(A.yaw), sb = Math.sin(B.yaw), cb = Math.cos(B.yaw);
  let hit = null, best = 0;
  for (const ka of [oa, 0, -oa]) for (const kb of [ob, 0, -ob]) {
    const ax = A.pos.x + sa * ka, az = A.pos.z + ca * ka, bx = B.pos.x + sb * kb, bz = B.pos.z + cb * kb;
    const dx = bx - ax, dz = bz - az, d = Math.hypot(dx, dz), pen = ra + rb - d;
    if (pen > best && d > 1e-4) { best = pen; hit = { nx: dx / d, nz: dz / d, pen }; }
  }
  if (!hit) return 0;
  const ma = A.spec.mass, mb = B.spec.mass, tot = ma + mb;
  // positional correction
  A.pos.x -= hit.nx * hit.pen * mb / tot; A.pos.z -= hit.nz * hit.pen * mb / tot;
  B.pos.x += hit.nx * hit.pen * ma / tot; B.pos.z += hit.nz * hit.pen * ma / tot;
  const va = A.velocity(), vb = B.velocity();
  const rel = (vb.x - va.x) * hit.nx + (vb.z - va.z) * hit.nz;
  if (rel >= 0) return 0;
  const j = -(1.3) * rel / (1 / ma + 1 / mb);
  va.x -= j / ma * hit.nx; va.z -= j / ma * hit.nz; vb.x += j / mb * hit.nx; vb.z += j / mb * hit.nz;
  A.setVelocity(va.x, va.z); B.setVelocity(vb.x, vb.z);
  A.yawRate += (Math.random() - 0.5) * -rel * 0.08; B.yawRate += (Math.random() - 0.5) * -rel * 0.08;
  A.updateTransform(); B.updateTransform();
  return -rel;
}
