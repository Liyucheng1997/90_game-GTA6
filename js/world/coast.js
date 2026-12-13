// Ocean Drive. Curved stucco shells, inset glazing, enamel signs and cafe terraces.
const Coast = {
  materials(mats) {
    const c = Tex.canvas(512,512);
    if(c) {
      const ctx=c.getContext('2d',{willReadFrequently:true}), rng=U.seeded(471);
      const img=ctx.createImageData(512,512);
      for(let y=0;y<512;y++) for(let x=0;x<512;x++) {
        const d=Noise.fbm(x/76,y/68,5), chip=Noise.fbm(x/18,y/19,4);
        const wear=U.smooth(.60,.73,d*.68+chip*.32);
        const v=199+40*(d-.48)+22*(rng()-.5)-wear*(55+35*rng());
        const i=(y*512+x)*4;
        img.data.set([v+wear*10,v,v-wear*14,255],i);
      }
      ctx.putImageData(img,0,0);
    }
    const std=o=>new THREE.MeshStandardMaterial({vertexColors:true,...o});
    mats.plaster=std({map:c?Tex.make(c):null,roughness:.89,normalMap:c?Tex.normalFrom(c,.68):null});
    mats.hardware=std({roughness:.44,metalness:.34});
    mats.ribbon=Env.night(new THREE.MeshStandardMaterial({color:U.C(0x617678),emissive:U.C(0xadf1ff)}),2.6,.035);
    mats.lobby=std({roughness:.18,metalness:.36,envMapIntensity:1.2});
    const night=this.night={value:0};
    // Parallax on an interior plane behind each window. Stable per-room blinds and lighting.
    mats.lobby.onBeforeCompile=sh=>{
      sh.uniforms.evening=night;
      sh.vertexShader='varying vec3 facadeP; varying vec2 pane;\n'+sh.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\n facadeP=position; pane=uv;');
      sh.fragmentShader='varying vec3 facadeP; varying vec2 pane; uniform float evening;\n'+sh.fragmentShader.replace('#include <tonemapping_fragment>',`
        vec3 eye = normalize(cameraPosition - facadeP);
        vec3 N = inverseTransformDirection(normal,viewMatrix);
        float front = abs(dot(eye,N));
        vec2 shift = vec2(dot(eye,vec3(N.z,0.,-N.x)),eye.y)/max(front,.15);
        vec2 st = pane - shift*.32;
        float id = fract(vColor.g*133.2);
        float room = step(.26,id)*(.35+id*.7);
        float blinds = step(.83-id*.36,pane.y)*step(.25,fract(pane.y*26.));
        vec2 inside = smoothstep(vec2(0.),vec2(.08),min(st,1.-st));
        float light = .31+.69*inside.x*inside.y;
        light *= .52+.48*smoothstep(.04,.44,st.y);
        light *= 1.-.52*blinds;
        light *= .72+.28*smoothstep(.03,.13,min(pane.x,1.-pane.x));
        vec3 lamp = mix(vec3(1.,.51,.22),vec3(.46,.74,.96),step(.88,id));
        gl_FragColor.rgb = gl_FragColor.rgb*(.43+.75*pow(1.-front,3.)) + light*lamp*room*(.125+evening*.53);
        #include <tonemapping_fragment>`);
    };
    this.cafes=[]; this.blades=[];
  },
  // A rounded rectangular footprint. Straight spans and curved corners share UV distance.
  shell(b,x,z,y,w,d,h,r,color) {
    const loop=[];
    for(let i=0;i<4;i++) {
      const sx=i===0||i===3?1:-1, sz=i<2?1:-1;
      for(let j=0;j<=7;j++){
        const a=(i+j/7)*Math.PI/2;
        loop.push([x+sx*(w/2-r)+r*Math.cos(a),z+sz*(d/2-r)+r*Math.sin(a)]);
      }
    }
    let u=x/8;
    for(let i=0;i<loop.length;i++) {
      const [a,c]=loop[i], [e,f]=loop[(i+1)%loop.length], dx=e-a,dz=f-c,l=Math.hypot(dx,dz);
      b.quad([e,y,f],[-dx,0,-dz],[0,h,0],[dz/l,0,-dx/l],[u,y/8],l/8,h/8,color);
      const j=b.count;
      for(const [px,pz] of [[x,z],[e,f],[a,c]]) {
        b.pos.push(px,y+h,pz); b.nor.push(0,1,0); b.uv.push(px/8,pz/8); b.col.push(color.r,color.g,color.b);
      }
      b.idx.push(j,j+1,j+2);
      u+=l/8;
    }
  },
  // Common public frontage for inland shops and office lobbies.
  podium(cx,cz,w,d,h,batch) {
    const steel=batch('hardware'), tint=U.C(0x36434a), stone=U.C(0xb4b3a5);
    const tall=h>5;
    const accent=U.C([0x214950,0x854433,0x45535c,0x745a42][Math.floor(Math.abs(cx*.31+cz))%4]);
    const canopy=tall?1.64:.88;
    batch('trim').box(cx,h-.58,cz,w+2*canopy,.21,d+2*canopy,{color:accent,bottom:true});
    batch('trim').box(cx,h-.36,cz,w+2*canopy+.03,.079,d+2*canopy+.03,{color:stone});
    if(tall) batch('ribbon').box(cx,h-.61,cz,w+2*canopy,.04,d+2*canopy);
    for(const s of [-1,1]) {
      for(let j=0;j<=w;j+=7) {
        const x=cx+s*(j-w*.5),z=cz+s*(d*.5+canopy*.76);
        steel.box(x,.2,z,.24,h-.76,.25,{color:tall?stone:tint});
      }
      for(let j=0;j<d;j+=7) {
        const x=cx+s*(w*.5+canopy*.76),z=cz+s*(j-d*.5);
        steel.box(x,.2,z,.25,h-.76,.24,{color:tall?stone:tint});
      }
    }
  },
  skyline(cx,cz,w,d,y,h,batch,tall) {
    const steel=batch('hardware'), cap=U.C(0xb5b3a9), bronze=U.C(0x837362), ink=U.C(0x39474a);
    const style=Math.floor(Math.abs(cx*1.3+cz*.6))%3;
    const floors=Math.floor(h/3.5);
    if(tall) {
      const col=[bronze,cap,ink][style];
      for(const s of [-1,1]) {
        for(let i=0;i<=w;i+=7) steel.box(cx+s*(i-w/2),y,cz+s*d/2,.27,h,.65,{color:col});
        for(let i=0;i<=d;i+=7) steel.box(cx+s*w/2,y,cz-s*(i-d/2),.65,h,.27,{color:col});
      }
      for(let i=1;i<floors;i++) {
        const e=i%5===0?2.3:.36;
        steel.box(cx,y+i*3.5,cz,w+e,.14,d+e,{color:col,top:e>1,bottom:e>1});
        if(e>1) batch('ribbon').box(cx,y+i*3.5+.15,cz,w+e,.042,d+e,{top:false});
      }
    } else {
      const alongX=style!==1;
      const len=alongX?w:d;
      for(const s of [-1,1]) {
        const box=(u,off,Y,width,height,depth,color)=>steel.box(
          cx+(alongX?u:s*(w/2+off)),Y,cz+(alongX?s*(d/2+off):u),
          alongX?width:depth,height,alongX?depth:width,{color});
        const u=(len*.5-5.3)*s;
        for(let i=0;i<floors;i++) {
          const base=y+i*3.5;
          box(u,.54,base,9.85,.17,1.23,cap);
          box(u,1.12,base+.24,9.78,.8,.07,ink);
          box(u,1.12,base+1.06,9.83,.045,.083,bronze);
        }
        for(const du of [-4.86,0,4.86]) box(u+du,1.12,y,.12,h,.13,cap);
        box(-u,.09,y,.17,h,.24,bronze);
      }
    }
    steel.box(cx,y+h+.42,cz,w+.48,.24,d+.48,{color:ink,top:false});
  },
  hotel(cx,cz,w,d,floors,col,idx,batch,beach) {
    const rand=U.seeded(213+idx), ivory=U.C(0xdcd6c8), dark=U.C(0x29383c);
    const accent=U.C([0x3e7973,0x843745,0x28586a,0x65405e,0x886345][idx%5]);
    const trim=batch('trim'), steel=batch('hardware'), glass=batch('lobby');
    const r=idx%3===0?2.45:1.42, top=4.7+floors*3.5;
    const ring=(key,y,thick,extra,tint)=>this.shell(batch(key),cx,cz,y,w+extra*2,d+extra*2,thick,r+extra,tint);
    ring('plaster',.2,4.5,0,ivory);
    ring('plaster',4.7,top-4.7,0,col);
    for(let i=0;i<=floors;i++){
      const y=4.7+i*3.5;
      const e=i===0||i===floors?.46:.18;
      ring('trim',y-.16,.19,e,ivory);
      if (i===floors || i===0 || idx%2===0) ring('ribbon',y-.1,.036,e+.012,ivory);
    }
    ring('plaster',top+.03,.61,0,col);
    ring('trim',top+.64,.12,.1,ivory);
    // Each face has its own tangent. Window glass sits behind the projecting surrounds.
    const faces=[[-1,0,d],[1,0,d],[0,-1,w],[0,1,w]];
    for (const [nx,nz,len] of faces) {
      const x=cx+nx*w/2,z=cz+nz*d/2;
      const n=Math.floor((len-2*r)/3.12), pitch=(len-2*r)/n;
      const box=(b,u,y,off,width,height,depth,color)=>b.box(x+nz*u+nx*off,y,z-nx*u+nz*off,
        nx?depth:width,height,nx?width:depth,{color,bottom:true});
      const pane=(u,y,ww,hh)=>{
        const shade=U.C(0x33495b).multiplyScalar(.45+rand()*.65);
        glass.quad([x+nz*(u-ww/2)+nx*.024,y,z-nx*(u-ww/2)+nz*.024],
          [nz*ww,0,-nx*ww],[0,hh,0],[nx,0,nz],[0,0],1,1,shade);
      };
      for(let j=0;j<n;j++){
        const u=(j+.5-n/2)*pitch;
        pane(u,.24,pitch-.17,3.56);
        box(steel,u,.2,.08,.062,3.68,.11,dark);
        box(steel,u+pitch/2-.085,.2,.055,.12,3.7,.12,accent);
        box(steel,u,2.77,.077,pitch,.065,.09,dark);
        if ((nx===-1 || (nz!==0 && j<4)) && beach) {
          box(trim,u,3.72,.8,pitch,.14,1.65,ivory);
          box(steel,u,3.56,1.63,pitch,.28,.09,accent);
          box(batch('ribbon'),u,3.55,1.66,pitch,.028,.05,ivory);
        }
        for(let k=0;k<floors;k++){
          const base=4.7+3.5*k;
          const balcony=nx===-1 && (idx+j)%4<2;
          const y=base+(balcony?.14:.74),hh=balcony?2.62:1.97,ww=pitch*(balcony?.79:.65);
          pane(u,y,ww,hh);
          for(const s of [-1,1]) box(trim,u+s*ww*.5,y,.068,.096,hh,.145,ivory);
          box(trim,u,y-.081,.087,ww+.22,.12,.23,ivory);
          box(steel,u,y,.056,.046,hh,.057,dark);
          box(steel,u,y+hh*.76,.055,ww,.044,.055,dark);
          if(balcony) {
            box(trim,u,base,.59,pitch,.155,1.25,ivory);
            box(steel,u,base+1.1,1.18,pitch,.065,.06,dark);
            for(let a=0;a<11;a++) box(steel,u+pitch*(a/11-.5),base+.15,1.18,.024,.95,.024,dark);
            for(const side of [-1,1]) box(steel,u+pitch*.5*side,base+1.1,.6,.05,.06,1.2,dark);
          } else if (rand()<.22) {
            box(trim,u+.35,y,.22,.77,.45,.44,U.C(0xb7b7ab));
            for(let s=0;s<4;s++) box(steel,u+.35,y+.08+s*.085,.448,.62,.034,.02,dark);
          }
        }
      }
    }
    const x=cx-w/2;
    const bladeZ=cz+(idx%2?1:-1)*(d/2-r-.6);
    trim.box(x-.25,4.4,bladeZ,.64,top-2,1.18,{color:ivory});
    for(const s of [-1,1]) batch('ribbon').box(x-.59,5,bladeZ+s*.39,.044,top-3,.048);
    steel.box(x-1.13,5.4,bladeZ,1.46,7.8,.33,{color:dark,bottom:true});
    this.blades.push({x:x-1.13,z:bladeZ,idx});
    if (beach) {
      for(const s of [-1,1]) this.cafes.push({x:x-2.6,z:cz+s*5.8,accent});
      World.palms.push({x:-294.25,z:cz+(idx%2?3:-3),s:.88+rand()*.37});
    }
    trim.box(cx,top,cz,w*.42,2.3,d*.43,{color:col});
    for(let i=0;i<5;i++) steel.box(cx+3*i-7,top+2.3,cz,2,1+rand(),2,{color:ivory});
  },
  dress(group) {
    const labels=['PALMS','TIDES','MIRAGE','SOL','AZURE','MANGO','PLAYA','PEARL','CORAL','SURF'];
    const atlas=Tex.canvas(1280,768);
    if(atlas) {
      const ctx=atlas.getContext('2d'), b=new GeoBatch();
      labels.forEach((s,i)=>{
        ctx.fillStyle='#102029';ctx.fillRect(128*i,0,128,768);
        ctx.strokeStyle=ctx.fillStyle=['#90ece3','#ffc7a6','#f799a4'][i%3];
        ctx.lineWidth=3;ctx.strokeRect(i*128+7,9,114,750);
        ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='300 75px Segoe UI';
        for(let j=0;j<s.length;j++)ctx.fillText(s[j],i*128+64,384+(j-(s.length-1)/2)*104);
      });
      for(const {x,z,idx} of this.blades) for(const s of [-1,1]) b.quad(
        [x-s*.705,5.44,z+s*.18],[s*1.41,0,0],[0,7.72,0],[0,0,s],[(idx%10)/10,0],.1,1);
      const map=Tex.make(atlas,{repeat:false});
      group.add(new THREE.Mesh(b.build(),Env.night(new THREE.MeshStandardMaterial({map,emissive:0xffffff,emissiveMap:map}),2.3,.16)));
    }
    this.terraces(group);
  },
  promenade(group) {
    // Ornamental twin lanterns, pavement furniture and recessed tree beds.
    const dark=U.C(0x263839), brass=U.C(0xb78a52), timber=U.C(0x89553a);
    const lamp=[], globes=[], bench=[], sidewalk=new GeoBatch(), rnd=U.seeded(819);
    const piece=(list,geo,color,x,y,z)=>list.push({geo,color,matrix:new THREE.Matrix4().makeTranslation(x,y,z)});
    const ring=(y,r,h,c)=>piece(lamp,new THREE.CylinderGeometry(r*.94,r,h,12),c,0,y,0);
    ring(1.86,.071,3.72,dark);
    ring(.47,.153,.94,dark);
    ring(.07,.22,.14,dark);
    ring(.89,.165,.062,brass);
    ring(3.43,.101,.082,brass);
    ring(3.79,.111,.065,brass);
    for(const s of [-1,1]){
      const arm=new THREE.CatmullRomCurve3([new THREE.Vector3(0,3.3,0),new THREE.Vector3(s*.32,3.61,0),new THREE.Vector3(s*.44,3.73,0),new THREE.Vector3(s*.44,3.9,0)]);
      piece(lamp,new THREE.TubeGeometry(arm,7,.046,7),dark,0,0,0);
      piece(lamp,new THREE.CylinderGeometry(.136,.07,.132,12),brass,s*.44,3.9,0);
      piece(lamp,new THREE.CylinderGeometry(.046,.16,.115,12),dark,s*.44,4.34,0);
      piece(globes,new THREE.SphereGeometry(.193,12,9).scale(1,1.28,1),null,s*.44,4.135,0);
      for(const x of [-.22,.22])piece(bench,new THREE.BoxGeometry(.06,.48,.068),dark,x,.24,s*.78);
      piece(bench,new THREE.BoxGeometry(.064,.68,.054),dark,-.23,.62,s*.78);
    }
    for(let i=0;i<5;i++) {
      piece(bench,new THREE.BoxGeometry(.096,.055,2.1),timber,i*.11-.22,.48,0);
      if(i<3)piece(bench,new THREE.BoxGeometry(.065,.092,2.1),timber,-.205,.64+i*.12,0);
    }
    const lamps=World.coastLamps=[], benches=[];
    for(const block of World.blocks) if(block.gx===0) {
      for(const dz of [-6,8,24])lamps.push([-312.7,.2,block.cz+dz]);
      for(const dz of [-12,13]) lamps.push([-295.45,.2,block.cz+dz]);
      for(const dz of [-13,12]) benches.push([-318.1,.2,block.cz+dz]);
      for(const s of [-1,1]){
        const x=-304+s*7.58,z=block.cz-25;
        sidewalk.flat(x,.022,z,.64,1.26,{color:dark});
        for(let i=0;i<12;i++)sidewalk.flat(x,.026,z+i*.1-.54,.55,.033,{color:U.C(0x62615e)});
        sidewalk.box(-304+s*8.074,0,block.cz,.16,.205,59.9,{color:U.C(0x8c8580)});
      }
    }
    const meshSet=(parts,positions,mat,shadow=true)=>{
      const obj=new THREE.InstancedMesh(mergeGeometries(parts),mat,positions.length);
      positions.forEach((p,i)=>obj.setMatrixAt(i,new THREE.Matrix4().makeTranslation(...p)));
      obj.castShadow=shadow;obj.receiveShadow=true;group.add(obj);
    };
    const solid=new THREE.MeshStandardMaterial({vertexColors:true,metalness:.18,roughness:.55});
    meshSet(lamp,lamps,solid);meshSet(bench,benches,solid);
    meshSet(globes,lamps,Env.night(new THREE.MeshStandardMaterial({color:U.C(0xe4dec6),emissive:U.C(0xffcd93)}),5.6,.18),false);
    const pools=lamps.map(([x,y,z])=>[x,y+.013,z]);
    this.light=new THREE.MeshBasicMaterial({map:Tex.radial('lamp','rgba(255,195,122,1)','rgba(255,180,90,0)'),transparent:true,opacity:0,depthWrite:false,blending:THREE.AdditiveBlending});
    if (U.hasDOM()) meshSet([new THREE.PlaneGeometry(7,8).rotateX(-Math.PI/2)],pools,this.light,false);
    const beds=[];
    for(const p of World.palms) if(p.x<-290 && p.x>=-318) {
      const x=p.x,z=p.z;
      sidewalk.box(x,.201,z,1.46,.049,1.65,{color:U.C(0x867c70)});
      sidewalk.flat(x,.252,z,1.3,1.49,{color:U.C(0x3c3028)});
      beds.push([x,.25,z]);
    }
    const foliage=[];
    for(let i=0;i<120;i++){
      const a=i*2.4,r=.22+rnd()*.41;
      const leaf=new THREE.SphereGeometry(1,5,3).scale(.047,.16+rnd()*.13,.036).rotateX(.2+rnd()).rotateY(a);
      piece(foliage,leaf,U.C(i%5?0x486136:0x9a9638),Math.sin(a)*r,.12,Math.cos(a)*r);
    }
    meshSet(foliage,beds,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.84}));
    const paving=new THREE.Mesh(sidewalk.build(),new THREE.MeshStandardMaterial({vertexColors:true}));
    paving.receiveShadow=true;group.add(paving);
  },
  terraces(group) {
    const parts=[], rng=U.seeded(907), dark=U.C(0x243338), fabric=U.C(0xece1c4);
    const add=(geo,color,x,y,z)=>parts.push({geo,color,matrix:new THREE.Matrix4().makeTranslation(x,y,z)});
    const rod=(x,y,z,r,h,c=dark)=>add(new THREE.CylinderGeometry(r,r*1.09,h,8),c,x,y+h*.5,z);
    for(const {x,z,accent} of this.cafes){
      rod(x,.2,z,.031,2.65);
      rod(x,.22,z,.23,.09);
      rod(x,.94,z,.52,.06,fabric);
      for(let i=0;i<8;i++){
        const a=i*Math.PI/4;
        add(new THREE.CylinderGeometry(.02,1.63,.65,1,1,true,a,Math.PI/4),i%2?fabric:accent,x,2.76,z);
      }
      for(const s of [-1,1]) {
        const cz=z+s*.78;
        rod(x,.63,cz,.26,.055,accent);
        for(const k of [-1,1]) {
          rod(x+k*.17,.2,cz+s*.16,.024,.89);
          rod(x+k*.17,.2,cz-s*.16,.024,.44);
        }
        add(new THREE.BoxGeometry(.4,.16,.042),accent,x,1,cz+s*.18);
      }
      for(const s of [-1,1]){
        const px=x+.98,pz=z+1.65*s;
        rod(px,.2,pz,.34,.58,U.C(0x9b816c));
        for(let i=0;i<16;i++){
          const a=i*2.4;
          add(new THREE.SphereGeometry(1,6,4).scale(.098,.3+rng()*.23,.06).rotateZ(.2+rng()).rotateY(a),
            U.C(i%2?0x486136:0x708e3f),px+Math.cos(a)*.24,.92,pz+Math.sin(a)*.24);
        }
      }
    }
    const cafe=new THREE.Mesh(mergeGeometries(parts),new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide}));
    cafe.castShadow=cafe.receiveShadow=true; group.add(cafe);
  }
};
