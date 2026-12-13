// ================= HUMANOID: code-built skinned character =================
// A blended SkinnedMesh with an 18-bone skeleton. All body parts (torso, limbs,
// head, hair, clothes) are merged into one geometry with vertex colours, so each person is a
// single draw call. Procedural animation drives walk/run/idle/aim/jump/swim/death poses.

const BONES = ['root', 'hips', 'spine', 'chest', 'neck', 'head',
  'shoulderL', 'elbowL', 'wristL', 'shoulderR', 'elbowR', 'wristR',
  'hipL', 'kneeL', 'ankleL', 'hipR', 'kneeR', 'ankleR'];
const BONE_PARENT = [-1, 0, 1, 2, 3, 4, 3, 6, 7, 3, 9, 10, 1, 12, 13, 1, 15, 16];

const SKIN_TONES = [0xf1d0b5, 0xe0ac7e, 0xc68863, 0x9c6644, 0x6e4530, 0xf5dccb];
const HAIR_TONES = [0x1c1410, 0x3b2516, 0x6b4a2b, 0xc9a26b, 0x2a2a2a, 0x8a3b22];
const SHIRT_TONES = [0xff7aa2, 0x4fd1c5, 0xf6e05e, 0xffffff, 0x9f7aea, 0xf6ad55, 0x63b3ed, 0x2d3748, 0xe53e3e, 0x68d391, 0xfbb6ce];
const PANTS_TONES = [0x2a4365, 0x1a202c, 0xe2d6c0, 0x4a5568, 0x744210, 0xffffff, 0x3c366b];

const Humanoid = {
  material: null,
  mat() {
    if (!this.material) {
      this.material=new THREE.MeshStandardMaterial({vertexColors:true,skinning:true,roughness:.83});
      // Weave stays in bind space as the character moves. Fade it before it aliases.
      this.material.onBeforeCompile=shader=>{
        shader.vertexShader='varying vec3 bindP;\n'+shader.vertexShader.replace('#include <begin_vertex>',
          '#include <begin_vertex>\n bindP=position;');
        shader.fragmentShader='varying vec3 bindP;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
          #include <color_fragment>
          float weave=sin(bindP.y*375.)*sin((bindP.x+bindP.z)*318.);
          float thread=sin(bindP.y*154.+4.*sin(46.*bindP.x)+sin(bindP.z*48.));
          float strength=1.-smoothstep(2.,6.,length(vViewPosition));
          diffuseColor.rgb *= 1.+(weave*.115+thread*.078)*strength*(1.-smoothstep(1.47,1.56,bindP.y));
        `);
      };
    }
    return this.material;
  },

  randomLook(rng = Math.random, kind = 'civ') {
    const pick = (a) => a[Math.floor(rng() * a.length)];
    const female = rng() < 0.48;
    const look = {
      female, skin: pick(SKIN_TONES), hair: pick(HAIR_TONES), shirt: pick(SHIRT_TONES), pants: pick(PANTS_TONES),
      shoes: rng() < 0.5 ? 0xf7fafc : 0x2d2d2d, shorts: rng() < 0.45, sleeves: rng() < 0.6 ? 'short' : (rng() < 0.5 ? 'none' : 'long'),
      hairStyle: female ? (rng() < 0.5 ? 'long' : 'bun') : (rng() < 0.2 ? 'bald' : 'short'), shades: rng() < 0.35, cap: !female && rng() < 0.2,
      height: (female ? 0.94 : 1.0) * (0.95 + rng() * 0.1), build: 0.9 + rng() * 0.25
    };
    if (kind === 'cop') Object.assign(look, { shirt: 0x24324f, pants: 0x1a2236, shoes: 0x111111, shorts: false, sleeves: 'short', cap: true, capColor: 0x1a2236, shades: rng() < 0.6, badge: true });
    if (kind === 'player') Object.assign(look, { female: false, skin: 0xd9a57a, hair: 0x22180f, shirt: 0xa75340, pants: 0x344159, shoes: 0xf7fafc, shorts: false, sleeves: 'short', hairStyle: 'short', shades: true, cap: false, height: 1.0, build: 1.05, protagonist: true });
    return look;
  },

  // Build a SkinnedMesh for a look. Returns {mesh, bones:{name:Bone}}
  create(look) {
    const H = look.height, W = look.build, F = look.female;
    const C = (hex) => new THREE.Color(hex).convertSRGBToLinear();
    const skin = C(look.skin), shirt = C(look.shirt), pants = C(look.pants), shoes = C(look.shoes), hair = C(look.hair);
    // joint positions in bind pose (metres, character faces +Z, left = +X)
    const sw = (F ? 0.17 : 0.2) * W, hw = (F ? 0.105 : 0.095) * W;
    const J = {
      root: [0, 0, 0], hips: [0, 0.95, 0], spine: [0, 1.04, 0], chest: [0, 1.24, 0], neck: [0, 1.47, 0], head: [0, 1.56, 0],
      shoulderL: [sw, 1.43, 0], elbowL: [sw + 0.03, 1.15, -0.01], wristL: [sw + 0.04, 0.89, 0.01],
      shoulderR: [-sw, 1.43, 0], elbowR: [-sw - 0.03, 1.15, -0.01], wristR: [-sw - 0.04, 0.89, 0.01],
      hipL: [hw, 0.93, 0], kneeL: [hw, 0.51, 0.01], ankleL: [hw, 0.09, -0.01],
      hipR: [-hw, 0.93, 0], kneeR: [-hw, 0.51, 0.01], ankleR: [-hw, 0.09, -0.01]
    };
    for (const k in J) J[k] = [J[k][0], J[k][1] * H, J[k][2] * H];

    const parts = [];
    const v3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);
    const blob = (c, sx, sy, sz, color, bone, seg = 12) => {
      const g = new THREE.SphereGeometry(1, seg, Math.max(6, seg >> 1)); g.scale(sx, sy, sz);
      parts.push({ geo: g, matrix: new THREE.Matrix4().makeTranslation(c[0], c[1], c[2]), color, bone });
    };
    const box = (c, sx, sy, sz, color, bone, rx = 0) => {
      const g = new THREE.BoxGeometry(sx, sy, sz);
      parts.push({ geo: g, matrix: new THREE.Matrix4().makeRotationX(rx).setPosition(c[0], c[1], c[2]), color, bone });
    };
    const bi = (n) => BONES.indexOf(n);
    // Continuous ring surfaces, with a second skin influence over each joint.
    // Samples are in bind-pose metres: height, half width, depth, offset x/z.
    const hero=look.protagonist;
    const tailor=(rows,color,joint,child,transition,folds=0,n=hero?32:14)=>{
      const xyz=[],ids=[],tones=[];
      for(let i=0;i<rows.length;i++) {
        const [h,rx,rz,x=0,z=0]=rows[i];
        for(let j=0;j<n;j++){
          const a=j*2*Math.PI/n;
          const crease=folds*(.55*Math.cos(8*a+4*h)+.38*Math.sin(13*a-h*8)+.3*Math.sin(a*4+h*56));
          xyz.push((x+Math.sin(a)*rx*(1+crease))*W,(h+folds*.065*Math.sin(a*3+9*h))*H,z+Math.cos(a)*rz*(1+crease));
          tones.push(.91+crease*1.6+.065*Math.cos(a*2+h*6));
          if(i) {
            const l=i*n+j,r=i*n+(j+1)%n;
            ids.push(l-n,r-n,l,l,r-n,r);
          }
        }
      }
      const geo=new THREE.BufferGeometry();
      geo.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
      geo.setAttribute('tone',new THREE.Float32BufferAttribute(tones,1));
      geo.setIndex(ids);geo.computeVertexNormals();
      parts.push({geo,matrix:new THREE.Matrix4(),color,bone:bi(joint),child:child?bi(child):0,transition});
    };
    const jeans=pants.clone().multiplyScalar(.73);
    tailor([[.85,.102,.083,0,-.008],[.9,.169,.13,0,-.018],[.97,.177,.125,0,-.014],[1.04,.156,.106]],pants,'hips');
    tailor([[.972,.174,.127],[.978,.18,.129],[1.005,.183,.131],[1.026,.174,.12],[1.044,.18,.127],
      [1.09,.164,.118],[1.16,F?.147:.173,.117],[1.23,.177,.124],[1.32,.19,.139,0,.005],
      [1.4,F?.192:.216,.126],[1.448,F?.182:.21,.106],[1.473,.169,.089],[1.5,.087,.072],[1.5,.06,.054]],shirt,'spine','chest',[1.14,1.34],.045);
    const collar=shirt.clone().multiplyScalar(.52);
    tailor([[1.477,.098,.083],[1.50,.095,.082],[1.52,.083,.073],[1.52,.063,.059]],collar,'chest');
    if(hero) {
      // Leather crossbody pack and piping follow the spine.
      const bag=C(0x392824), strap=C(0x302620);
      for(const s of [-1,1]) {
        const pts=[[-.15,1.05,s*.065],[-.093,1.17,s*.113],[.02,1.29,s*.148],[.11,1.4,s*.112],[.155,1.465,s*.062],[.155,1.48,0]];
        const curve=new THREE.CatmullRomCurve3(pts.map(v3));
        parts.push({geo:new THREE.TubeGeometry(curve,24,.023,7),matrix:new THREE.Matrix4(),color:strap,bone:bi('spine'),child:bi('chest'),transition:[1.14,1.34]});
      }
      blob([-.015,1.214,-.154],.14,.085,.052,bag,bi('chest'),24);
      box([-.015,1.23,-.202],.202,.008,.01,C(0xb19466),bi('chest'));
      for (let k=0;k<8;k++) box([-.096+k*.025,1.213,-.206],.013,.002,.003,C(0x9b7856),bi('chest'));
      box([.064,1.223,-.208],.012,.025,.007,C(0xd6bc82),bi('chest'));
      for(let i=0;i<5;i++) blob([0,1.09+i*.084,.134],.006,.006,.005,C(0xeedfbf),bi(i<2?'spine':'chest'),6);
    }
    if (look.badge) box([0.08, J.chest[1]+.1,.135],.04,.05,.01,C(0xf0c040),bi('chest'));
    tailor([[1.45,.091,.077],[1.512,.069,.069],[1.585,.061,.063],[1.626,.073,.075]],skin,'neck');
    const hc = [0, J.head[1] + 0.11*H, 0.005];
    tailor([[1.55,.025,.038,0,.06],[1.565,.054,.072,0,.031],[1.6,.078,.092,0,.013],
      [1.645,.089,.104,0,.003],[1.666,.092,.101,0,.002],[1.683,.093,.099],[1.701,.096,.107],
      [1.74,.092,.103],[1.77,.073,.085],[1.792,.024,.027]],skin,'head',null,null,0,hero?42:20);
    const face=(x,y,z,rx,ry,rz,c)=>blob([x,y*H,z],rx,ry,rz,c,bi('head'),hero?12:7);
    face(0,1.658,.105,.012,.033,.016,skin);
    face(0,1.638,.115,.016,.012,.014,skin);
    face(0,1.609,.105,.027,.005,.006,C(0x78483e));
    for(const s of [-1,1]) {
      face(.092*s,1.65,0,.014,.032,.019,skin);
      face(.102*s,1.652,.002,.006,.019,.011,skin.clone().multiplyScalar(.64));
      face(.036*s,1.678,.094,.018,.006,.005,C(0xb8a499));
      face(.036*s,1.678,.098,.006,.006,.003,hair);
      face(.038*s,1.697,.098,.026,.004,.004,hair);
      if(look.shades) {
        face(.044*s,1.674,.107,.041,.024,.009,C(0x172125));
        box([s*.09,1.678*H,.048],.005,.006,.123,hair,bi('head'));
      }
    }
    if(look.shades) box([0,1.68*H,.11],.024,.006,.007,hair,bi('head'));
    if(hero){
      face(0,1.682,-.046,.097,.083,.078,hair);
      const rng=U.seeded(447);
      for(let i=0;i<74;i++) {
        const a=i*2.4,r=Math.sqrt(rng())*.086;
        face(Math.cos(a)*r,1.784-r*.35+rng()*.018,Math.sin(a)*r,.023,.028,.029,hair.clone().multiplyScalar(.75+rng()*.6));
      }
      for(const s of [-1,1]) face(.076*s,1.686,.018,.024,.051,.056,hair);
    }
    if (look.hairStyle !== 'bald') {
      const g = new THREE.SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.55); g.scale(0.105, 0.13, 0.122);
      parts.push({ geo: g, matrix: new THREE.Matrix4().makeRotationX(0.24).setPosition(hc[0], hc[1] + 0.012, hc[2] - 0.01), color: hair, bone: bi('head') });
      if (look.hairStyle === 'long') box([0, hc[1] - 0.08, -0.07], 0.19, 0.26, 0.07, hair, bi('head'));
      if (look.hairStyle === 'bun') blob([0, hc[1] + 0.08, -0.09], 0.05, 0.05, 0.05, hair, bi('head'), 8);
    }
    if (look.cap) {
      const cc = C(look.capColor || look.shirt);
      const g = new THREE.SphereGeometry(1, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.5); g.scale(0.108, 0.08, 0.118);
      parts.push({ geo: g, matrix: new THREE.Matrix4().makeTranslation(hc[0], hc[1] + 0.04, hc[2]), color: cc, bone: bi('head') });
      box([0, hc[1] + 0.045, 0.13], 0.15, 0.012, 0.09, cc, bi('head'));
    }
    for(const side of ['L','R']) {
      const sign=side==='L'?1:-1, sx=sign*sw/W, hip=sign*hw/W;
      const arm='shoulder'+side,elbow='elbow'+side,wrist='wrist'+side;
      const upper=look.sleeves==='none'?skin:shirt,lower=look.sleeves==='long'?shirt:skin;
      const ax=sx+.034*sign, wx=sx+.04*sign;
      tailor([[.868,.03,.035,wx,.011],[.94,.035,.038,wx],[1.035,.051,.056,ax],[1.097,.052,.054,ax],
        [1.15,.047,.047,ax,-.01],[1.21,.058,.06,ax],[1.293,.063,.068,sx+.02*sign],
        [1.377,.065,.069,sx],[1.437,.063,.066,sx],[1.47,.038,.045,sx-.014*sign],[1.48,.002,.003,sx-.022*sign]],
        lower,arm,elbow,[1.22,1.09],.009);
      if(look.sleeves!=='none') tailor([[1.213,.063,.064,ax],[1.216,.073,.075,ax],[1.246,.073,.077,ax],
        [1.31,.075,.082,sx+.02*sign],[1.395,.077,.084,sx],[1.445,.065,.075,sx-.008*sign],
        [1.47,.045,.052,sx-.026*sign],[1.482,.007,.008,sx-.041*sign]],upper,arm,null,null,.05);
      const wr=J[wrist];
      blob([wr[0],wr[1]-.038,.02],.031,.057,.048,skin,bi(wrist),9);
      for(let k=0;k<4;k++)blob([wr[0]-sign*.009,wr[1]-.093,.054-.021*k],.014,.042-.003*k,.011,skin,bi(wrist),6);
      blob([wr[0]-sign*.023,wr[1]-.043,.061],.016,.036,.018,skin,bi(wrist),7);
      if(hero) {
        tailor([[1.22,.074,.076,ax],[1.235,.074,.078,ax]],collar,arm,null,null,.019);
        tailor([[1.238,.075,.078,ax],[1.245,.075,.078,ax]],C(0xe4c89e),arm,null,null,.018);
      }
      if(hero&&sign>0)blob([wr[0],wr[1]+.032,.003],.047,.022,.046,C(0x44372b),bi(elbow),12);
      const up='hip'+side,knee='knee'+side,foot='ankle'+side;
      tailor([[.088,.057,.063,hip],[.135,.069,.078,hip],[.151,.06,.071,hip],[.177,.066,.072,hip],
        [.23,.061,.068,hip],[.346,.074,.083,hip,-.014],[.425,.071,.074,hip,-.002],
        [.48,.064,.073,hip,.01],[.503,.07,.08,hip,.013],[.53,.066,.081,hip,.012],[.582,.074,.085,hip],
        [.705,.084,.093,hip],[.84,.092,.117,hip,-.013],[.92,.093,.124,hip*.9,-.016],[.97,.081,.097,hip*.85]],
        look.shorts?skin:pants,up,knee,[.59,.43],look.shorts?0:.048);
      if(look.shorts)tailor([[.56,.092,.095,hip],[.62,.092,.097,hip],[.84,.104,.129,hip,-.012],[.94,.099,.131,hip*.9,-.014]],pants,up,null,null,.04);
      if(hero)box([hip*W,.851,-.123],.092,.095,.009,jeans,bi(up),.12);
      blob([hip*W,.059*H,.046],.061,.055,.139,shoes,bi(foot));
      blob([hip*W,.027*H,.049],.064,.026,.146,C(0xbab5a8),bi(foot));
      blob([hip*W,.094*H,-.014],.06,.061,.072,shoes,bi(foot));
    }

    // merge with normalized skin weights
    const pos = [], nor = [], col = [], si = [], sw4 = [];
    const v = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3();
    for (const p of parts) {
      const g = p.geo.index ? p.geo.toNonIndexed() : p.geo;
      nm.getNormalMatrix(p.matrix);
      const P = g.attributes.position, N = g.attributes.normal;
      for (let i = 0; i < P.count; i++) {
        v.fromBufferAttribute(P, i).applyMatrix4(p.matrix); pos.push(v.x, v.y, v.z);
        n.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); nor.push(n.x, n.y, n.z);
        const shade = g.attributes.tone ? g.attributes.tone.getX(i) : 1;
        const w = p.transition ? U.smooth(p.transition[0],p.transition[1],v.y/H) : 0;
        col.push(p.color.r*shade,p.color.g*shade,p.color.b*shade);
        si.push(p.bone,p.child||0,0,0); sw4.push(1-w,w,0,0);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw4, 4));
    geo.computeBoundingSphere();

    // skeleton
    const bones = BONES.map(() => new THREE.Bone());
    BONES.forEach((name, i) => {
      bones[i].name = name;
      const p = J[name], par = BONE_PARENT[i];
      if (par < 0) bones[i].position.set(p[0], p[1], p[2]);
      else { const q = J[BONES[par]]; bones[i].position.set(p[0] - q[0], p[1] - q[1], p[2] - q[2]); bones[par].add(bones[i]); }
    });
    const mesh = new THREE.SkinnedMesh(geo, this.mat());
    mesh.add(bones[0]);
    mesh.updateMatrixWorld(true);
    mesh.bind(new THREE.Skeleton(bones));
    mesh.castShadow = true; mesh.receiveShadow = true;
    const map = {}; BONES.forEach((nme, i) => { map[nme] = bones[i]; });
    return { mesh, bones: map, rest: { hipsY: J.hips[1] } };
  }
};

// Procedural animator shared by player, pedestrians and police.
class Rig {
  constructor(look) {
    const r = Humanoid.create(look);
    this.mesh = r.mesh; this.b = r.bones;
    if (U.hasDOM()) {
      if (!Rig.shadow) Rig.shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.16,.85).rotateX(-Math.PI/2),
        new THREE.MeshBasicMaterial({map:Tex.radial('feet','rgba(0,0,0,.92)','rgba(0,0,0,0)'),transparent:true,opacity:.8,depthWrite:false}));
      this.shadow=Rig.shadow.clone();
      this.shadow.position.y=.024;
      this.mesh.add(this.shadow);
    } this.hipsY = r.rest.hipsY;
    this.phase = Math.random() * 6; this.blend = 0; this.dead = 0; this.deathDir = 1;
    this.aim = 0; this.air = 0; this.swim = 0; this.lean = 0;
  }
  // state: {speed, run, aim, air, swim, dead, panic, sit, t}
  animate(dt, s) {
    const b = this.b, t = s.t || 0;
    if(this.shadow) this.shadow.visible = !s.air && !s.swim;
    const speed = s.speed || 0;
    const gait = U.clamp(speed / 7, 0, 1);              // 0 walk .. 1 sprint
    this.phase += dt * (speed > 0.2 ? 4.2 + speed * 1.05 : 0);
    this.blend += ((speed > 0.3 ? 1 : 0) - this.blend) * U.damp(8, dt);
    this.aim += ((s.aim ? 1 : 0) - this.aim) * U.damp(14, dt);
    this.air += ((s.air ? 1 : 0) - this.air) * U.damp(10, dt);
    this.swim += ((s.swim ? 1 : 0) - this.swim) * U.damp(4, dt);
    const ph = this.phase, m = this.blend;
    const A = U.lerp(0.42, 0.82, gait) * m;
    const sinP = Math.sin(ph), cosP = Math.cos(ph);

    // legs
    b.hipL.rotation.set(-sinP * A, 0, 0.02);
    b.hipR.rotation.set(sinP * A, 0, -0.02);
    const kneeAmp = U.lerp(0.55, 1.5, gait) * m;
    b.kneeL.rotation.x = Math.max(0, cosP) * kneeAmp + 0.05;
    b.kneeR.rotation.x = Math.max(0, -cosP) * kneeAmp + 0.05;
    b.ankleL.rotation.x = -b.kneeL.rotation.x * 0.3 + b.hipL.rotation.x * -0.2;
    b.ankleR.rotation.x = -b.kneeR.rotation.x * 0.3 + b.hipR.rotation.x * -0.2;
    // arms swing opposite to legs
    const armA = U.lerp(0.35, 0.9, gait) * m;
    const breathe = Math.sin(t * 1.8) * 0.02;
    b.shoulderL.rotation.set(sinP * armA, 0, 0.055 + breathe);
    b.shoulderR.rotation.set(-sinP * armA, 0, -0.055 - breathe);
    b.elbowL.rotation.set(-0.15 - U.lerp(0.2, 1.3, gait) * m - Math.max(0, -sinP) * 0.3 * m, 0, 0);
    b.elbowR.rotation.set(-0.15 - U.lerp(0.2, 1.3, gait) * m - Math.max(0, sinP) * 0.3 * m, 0, 0);
    // torso
    b.hips.position.y = this.hipsY + (Math.abs(cosP) * U.lerp(0.025, 0.06, gait) - 0.02) * m;
    b.hips.rotation.set(0, sinP * 0.12 * m, 0);
    b.spine.rotation.set(U.lerp(0.02, 0.22, gait) * m + breathe, -sinP * 0.1 * m, 0);
    b.chest.rotation.set(breathe * 0.5, -sinP * 0.08 * m, 0);
    b.head.rotation.set(-U.lerp(0.0, 0.15, gait) * m + (s.look || 0), 0, 0);
    b.neck.rotation.set(0, 0, 0);

    // jumping / falling: tuck legs, arms up
    if (this.air > 0.01) {
      const a = this.air;
      b.hipL.rotation.x = U.lerp(b.hipL.rotation.x, -0.7, a); b.hipR.rotation.x = U.lerp(b.hipR.rotation.x, -0.2, a);
      b.kneeL.rotation.x = U.lerp(b.kneeL.rotation.x, 1.2, a); b.kneeR.rotation.x = U.lerp(b.kneeR.rotation.x, 0.6, a);
      b.shoulderL.rotation.z = U.lerp(b.shoulderL.rotation.z, -0.9, a); b.shoulderR.rotation.z = U.lerp(b.shoulderR.rotation.z, 0.9, a);
    }
    // swimming: horizontal body, crawl stroke
    if (this.swim > 0.01) {
      const w = this.swim, sp = t * 4;
      b.hips.rotation.x = U.lerp(b.hips.rotation.x, 1.35, w);
      b.spine.rotation.x = U.lerp(b.spine.rotation.x, 0.05, w);
      b.head.rotation.x = U.lerp(b.head.rotation.x, -0.9, w);
      b.shoulderL.rotation.x = U.lerp(b.shoulderL.rotation.x, -Math.PI + Math.sin(sp) * 1.4, w);
      b.shoulderR.rotation.x = U.lerp(b.shoulderR.rotation.x, -Math.PI - Math.sin(sp) * 1.4, w);
      b.hipL.rotation.x = U.lerp(b.hipL.rotation.x, 0.3 + Math.sin(sp * 2) * 0.3, w);
      b.hipR.rotation.x = U.lerp(b.hipR.rotation.x, 0.3 - Math.sin(sp * 2) * 0.3, w);
    }
    // aiming: right arm straight toward the camera's aim, left hand supports
    if (this.aim > 0.01) {
      const a = this.aim, pitch = s.aimPitch || 0;
      b.shoulderR.rotation.x = U.lerp(b.shoulderR.rotation.x, -Math.PI / 2 - pitch, a);
      b.shoulderR.rotation.z = U.lerp(b.shoulderR.rotation.z, 0.12, a);
      b.shoulderR.rotation.y = U.lerp(b.shoulderR.rotation.y, 0.0, a);
      b.elbowR.rotation.x = U.lerp(b.elbowR.rotation.x, 0, a);
      b.shoulderL.rotation.x = U.lerp(b.shoulderL.rotation.x, -Math.PI / 2 - pitch + 0.15, a);
      b.shoulderL.rotation.z = U.lerp(b.shoulderL.rotation.z, -0.75, a);
      b.elbowL.rotation.x = U.lerp(b.elbowL.rotation.x, -0.5, a);
      b.chest.rotation.y = U.lerp(b.chest.rotation.y, 0.25, a);
    }
    // hands up (surrender / panic)
    if (s.handsUp) {
      b.shoulderL.rotation.set(-0.2, 0, -2.6); b.shoulderR.rotation.set(-0.2, 0, 2.6);
      b.elbowL.rotation.x = -0.6; b.elbowR.rotation.x = -0.6;
    }
    // death: fall and go limp
    this.dead += ((s.dead ? 1 : 0) - this.dead) * U.damp(s.dead ? 5 : 20, dt);
    if (this.dead > 0.001) {
      const d = this.dead, dir = this.deathDir;
      b.hips.position.y = U.lerp(b.hips.position.y, 0.14, d);
      b.hips.rotation.x = U.lerp(b.hips.rotation.x, dir * -Math.PI / 2, d);
      b.spine.rotation.x = U.lerp(b.spine.rotation.x, 0.0, d); b.chest.rotation.y = U.lerp(b.chest.rotation.y, 0.2, d);
      b.head.rotation.y = U.lerp(b.head.rotation.y, 0.6, d);
      b.shoulderL.rotation.z = U.lerp(b.shoulderL.rotation.z, -1.3, d); b.shoulderR.rotation.z = U.lerp(b.shoulderR.rotation.z, 1.1, d);
      b.shoulderL.rotation.x = U.lerp(b.shoulderL.rotation.x, 0.3, d); b.shoulderR.rotation.x = U.lerp(b.shoulderR.rotation.x, -0.4, d);
      b.hipL.rotation.z = U.lerp(b.hipL.rotation.z, 0.25, d); b.hipR.rotation.z = U.lerp(b.hipR.rotation.z, -0.15, d);
      b.kneeL.rotation.x = U.lerp(b.kneeL.rotation.x, 0.4, d); b.kneeR.rotation.x = U.lerp(b.kneeR.rotation.x, 0.1, d);
    }
  }
}

// Small weapon models (pistol / SMG) parented to the right wrist bone.
function makeGunMesh(kind = 'pistol') {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0x1b1c20, roughness: 0.35, metalness: 0.8 });
  const len = kind === 'smg' ? 0.32 : 0.2;
  const slide = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.045, len), mat); slide.position.set(0, 0.02, len / 2 - 0.03);
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.1, 0.045), mat); grip.position.set(0, -0.03, 0); grip.rotation.x = 0.25;
  g.add(slide, grip);
  if (kind === 'smg') { const mag = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.12, 0.03), mat); mag.position.set(0, -0.05, 0.1); g.add(mag); }
  g.position.set(0, -0.1, 0.03); g.rotation.x = Math.PI / 2;
  g.userData.muzzle = new THREE.Object3D(); g.userData.muzzle.position.set(0, 0.02, len - 0.02); g.add(g.userData.muzzle);
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return g;
}
