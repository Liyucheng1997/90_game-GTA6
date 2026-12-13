// ================= PROCEDURAL TEXTURES =================
// Every surface texture is painted on a canvas at load: asphalt with lane markings, sidewalk
// tiles, sand, facades (colour + night emissive + normal map), billboards and particles.
// In headless tests (no DOM) every generator returns null and materials fall back to flat colour.

const Tex = {
  cache: {},
  maxAniso: 4,

  canvas(w, h) {
    if (!U.hasDOM()) return null;
    const c = document.createElement('canvas');
    if (!c || !c.getContext) return null;
    c.width = w; c.height = h; return c;
  },
  make(c, { repeat = true, srgb = true, aniso = true } = {}) {
    if (!c) return null;
    const t = new THREE.CanvasTexture(c);
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    if (srgb) t.encoding = THREE.sRGBEncoding;
    if (aniso) t.anisotropy = this.maxAniso;
    return t;
  },
  once(key, fn) { if (!(key in this.cache)) this.cache[key] = fn(); return this.cache[key]; },

  // speckle noise over a filled canvas
  grain(ctx, w, h, amount, size = 1, seed = 1) {
    const rnd = U.seeded(seed);
    const img = ctx.getImageData(0, 0, w, h), d = img.data;
    for (let y = 0; y < h; y += size) for (let x = 0; x < w; x += size) {
      const n = (rnd() - 0.5) * amount + (Noise.fbm(x / 60, y / 60, 3) - 0.5) * amount * 1.2;
      for (let yy = 0; yy < size && y + yy < h; yy++) for (let xx = 0; xx < size && x + xx < w; xx++) {
        const i = ((y + yy) * w + x + xx) * 4; d[i] += n; d[i + 1] += n; d[i + 2] += n;
      }
    }
    ctx.putImageData(img, 0, 0);
  },

  // Sobel normal map from a canvas' luminance
  normalFrom(c, strength = 2) {
    if (!c) return null;
    const w = c.width, h = c.height, src = c.getContext('2d', {willReadFrequently:true}).getImageData(0, 0, w, h).data;
    const out = this.canvas(w, h), octx = out.getContext('2d'), img = octx.createImageData(w, h), d = img.data;
    const L = (x, y) => { x = (x + w) % w; y = (y + h) % h; const i = (y * w + x) * 4; return (src[i] + src[i + 1] + src[i + 2]) / 765; };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const dx = (L(x + 1, y) - L(x - 1, y)) * strength, dy = (L(x, y + 1) - L(x, y - 1)) * strength;
      const len = Math.hypot(dx, dy, 1), i = (y * w + x) * 4;
      d[i] = (-dx / len * 0.5 + 0.5) * 255; d[i + 1] = (dy / len * 0.5 + 0.5) * 255; d[i + 2] = (1 / len * 0.5 + 0.5) * 255; d[i + 3] = 255;
    }
    octx.putImageData(img, 0, 0);
    return this.make(out, { srgb: false });
  },

  asphaltBase(ctx, s, seed) {
    ctx.fillStyle = '#3b3a40'; ctx.fillRect(0, 0, s, s);
    this.grain(ctx, s, s, 34, 1, seed);
    // tar patches and tyre-polished wheel paths
    const r = U.seeded(seed + 7);
    for (let i = 0; i < 14; i++) { ctx.fillStyle = `rgba(20,20,24,${0.08 + r() * 0.12})`; ctx.beginPath(); ctx.ellipse(r() * s, r() * s, 10 + r() * 40, 6 + r() * 20, r() * 3, 0, 7); ctx.fill(); }
    ctx.strokeStyle = 'rgba(15,15,18,.5)'; ctx.lineWidth = 1.5;
    for (let i = 0; i < 6; i++) { ctx.beginPath(); let x = r() * s, y = r() * s; ctx.moveTo(x, y); for (let k = 0; k < 8; k++) { x += (r() - 0.5) * 40; y += r() * 30; ctx.lineTo(x, y); } ctx.stroke(); }
  },

  // 16 m wide two-way road, texture spans 16 m x 16 m; u across, v along the road
  road() {
    return this.once('road', () => {
      const s = 512, c = this.canvas(s, s); if (!c) return null;
      const ctx = c.getContext('2d', {willReadFrequently:true}), m = s / 16;
      this.asphaltBase(ctx, s, 3);
      ctx.fillStyle = 'rgba(28,28,32,.35)';
      for (const lane of [2.6, 5.4, 10.6, 13.4]) ctx.fillRect((lane - 0.6) * m, 0, 1.2 * m, s);
      const paint = (x, w, col, dash) => { ctx.fillStyle = col; if (!dash) ctx.fillRect(x * m, 0, w * m, s); else for (let y = 0; y < 16; y += 8) ctx.fillRect(x * m, (y + 1) * m, w * m, 4 * m); };
      paint(0.55, 0.15, '#b8b8b0'); paint(15.3, 0.15, '#b8b8b0');
      paint(7.78, 0.13, '#cfa547'); paint(8.09, 0.13, '#cfa547');
      paint(3.95, 0.13, '#b8b8b0', true); paint(11.92, 0.13, '#b8b8b0', true);
      const rng=U.seeded(121);
      for(let i=0;i<5600;i++) {
        const x=rng()*s,y=rng()*s;
        ctx.fillStyle='rgba(38,39,41,'+(.18+rng()*.49)+')';
        ctx.fillRect(x,y,1+rng()*2,rng()*3);
      }
      for(const x of [0,s-11]) {
        ctx.fillStyle='#575657';ctx.fillRect(x,0,11,s);
        ctx.fillStyle='#303133';ctx.fillRect(x,0,2,s);
        for(let y=0;y<s;y+=64)ctx.fillRect(x,y,11,1);
      }
      this.grain(ctx, s, s, 27, 1, 11);
      const t = this.make(c); t.userData = { normal: this.normalFrom(c, 1.4) }; return t;
    });
  },
  intersection() {
    return this.once('isect', () => {
      const s = 512, c = this.canvas(s, s); if (!c) return null;
      const ctx = c.getContext('2d', {willReadFrequently:true}), m = s / 16;
      this.asphaltBase(ctx, s, 5);
      ctx.fillStyle = '#c0bdb4';
      // zebra crossings on all four edges
      for (let k = 1.5; k < 14.5; k += 1.3) {
        ctx.fillRect(k * m, 0.2 * m, 0.7 * m, 2.6 * m); ctx.fillRect(k * m, 13.2 * m, 0.7 * m, 2.6 * m);
        ctx.fillRect(0.2 * m, k * m, 2.6 * m, 0.7 * m); ctx.fillRect(13.2 * m, k * m, 2.6 * m, 0.7 * m);
      }
      this.grain(ctx, s, s, 22, 2, 17);
      const t = this.make(c, { repeat: false }); t.userData = { normal: this.normalFrom(c, 1.2) }; return t;
    });
  },
  sidewalk() {
    return this.once('sidewalk', () => {
      const s = 256, c = this.canvas(s, s); if (!c) return null;
      const ctx = c.getContext('2d', {willReadFrequently:true});
      ctx.fillStyle = '#a39e97'; ctx.fillRect(0, 0, s, s);
      this.grain(ctx, s, s, 26, 1, 21);
      ctx.strokeStyle = 'rgba(70,62,64,.55)'; ctx.lineWidth = 2;
      for (let i = 0; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(i * s / 2, 0); ctx.lineTo(i * s / 2, s); ctx.moveTo(0, i * s / 2); ctx.lineTo(s, i * s / 2); ctx.stroke(); }
      const t = this.make(c); t.userData = { normal: this.normalFrom(c, 2.5) }; return t;
    });
  },
  sand() {
    return this.once('sand', () => {
      const s = 512, c = this.canvas(s, s); if (!c) return null;
      const ctx = c.getContext('2d', {willReadFrequently:true}); ctx.fillStyle = '#e3cba4'; ctx.fillRect(0, 0, s, s);
      this.grain(ctx, s, s, 30, 1, 31);
      // wind ripples
      ctx.strokeStyle = 'rgba(160,130,95,.18)'; ctx.lineWidth = 2;
      for (let y = 0; y < s; y += 9) { ctx.beginPath(); for (let x = 0; x <= s; x += 8) ctx.lineTo(x, y + Math.sin(x * 0.05 + y) * 3); ctx.stroke(); }
      const t = this.make(c); t.userData = { normal: this.normalFrom(c, 3) }; return t;
    });
  },
  grass() {
    return this.once('grass', () => {
      const s = 256, c = this.canvas(s, s); if (!c) return null;
      const ctx = c.getContext('2d', {willReadFrequently:true}); ctx.fillStyle = '#4c7a45'; ctx.fillRect(0, 0, s, s);
      const r = U.seeded(41);
      for (let i = 0; i < 5000; i++) { ctx.fillStyle = `hsl(${95 + r() * 30},${35 + r() * 25}%,${22 + r() * 22}%)`; ctx.fillRect(r() * s, r() * s, 1, 2 + r() * 3); }
      return this.make(c);
    });
  },
  roof() {
    return this.once('roof', () => {
      const s = 256, c = this.canvas(s, s); if (!c) return null;
      const ctx = c.getContext('2d', {willReadFrequently:true}); ctx.fillStyle = '#8d8a88'; ctx.fillRect(0, 0, s, s);
      this.grain(ctx, s, s, 40, 1, 51);
      ctx.strokeStyle = 'rgba(40,40,40,.3)'; for (let i = 0; i < s; i += 64) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, s); ctx.stroke(); }
      return this.make(c);
    });
  },

  // Facades: style -> {map, emissive, normal, rough}; texture covers 4 bays x 4 floors (14 m x 14 m)
  facade(style) {
    return this.once('facade_' + style, () => {
      const s = 512, c = this.canvas(s, s); if (!c) return null;
      const e = this.canvas(s, s), ctx = c.getContext('2d', {willReadFrequently:true}), ex = e.getContext('2d');
      const h = this.canvas(s, s), hx = h.getContext('2d');
      const bay = s / 4, r = U.seeded(style.length * 97 + 3);
      ex.fillStyle = '#000'; ex.fillRect(0, 0, s, s);
      const lit = (x, y, w, hh) => {
        if (r() < 0.3) { const warm = r() < 0.75; ex.fillStyle = warm ? `hsl(${32 + r() * 14},${60 + r() * 25}%,${30 + r() * 30}%)` : `hsl(${190 + r() * 30},45%,${35 + r() * 20}%)`; ex.fillRect(x, y, w, hh);
          if (r() < 0.5) { ex.fillStyle = 'rgba(0,0,0,.5)'; ex.fillRect(x, y, w * (0.2 + r() * 0.5), hh); } }
      };
      if (style === 'glass') {   // reflective curtain wall
        ctx.fillStyle = '#1c2b3a'; ctx.fillRect(0, 0, s, s);
        hx.fillStyle = '#555'; hx.fillRect(0, 0, s, s);
        for (let fy = 0; fy < 8; fy++) for (let bx = 0; bx < 8; bx++) {
          const x = bx * s / 8, y = fy * s / 8, v = r();
          ctx.fillStyle = `rgb(${30 + v * 25},${55 + v * 30},${75 + v * 35})`; ctx.fillRect(x + 3, y + 3, s / 8 - 6, s / 8 - 6);
          if (r() < 0.28) { ex.fillStyle = r() < 0.7 ? `hsl(${45 + r() * 10},35%,${30 + r() * 25}%)` : 'hsl(200,30%,45%)'; ex.fillRect(x + 3, y + 3, s / 8 - 6, s / 8 - 6); }
        }
        ctx.fillStyle = '#9aa6ad'; for (let i = 0; i <= 8; i++) { ctx.fillRect(i * s / 8 - 3, 0, 6, s); ctx.fillRect(0, i * s / 8 - 2, s, 4); }
        hx.fillStyle = '#aaa'; for (let i = 0; i <= 8; i++) { hx.fillRect(i * s / 8 - 3, 0, 6, s); hx.fillRect(0, i * s / 8 - 2, s, 4); }
      } else if (style === 'apartment') { // concrete block with balconies
        ctx.fillStyle = '#d9d3ca'; ctx.fillRect(0, 0, s, s); this.grain(ctx, s, s, 20, 1, 71);
        hx.fillStyle = '#888'; hx.fillRect(0, 0, s, s);
        for (let fy = 0; fy < 4; fy++) for (let bx = 0; bx < 4; bx++) {
          const x = bx * bay, y = fy * bay;
          ctx.fillStyle = '#3d4b55'; ctx.fillRect(x + 18, y + 16, bay - 36, bay - 46);
          ctx.fillStyle = 'rgba(180,215,230,.25)'; ctx.fillRect(x + 18, y + 16, (bay - 36) / 2, bay - 46);
          ctx.fillStyle = '#efe9e0'; ctx.fillRect(x + 8, y + bay - 32, bay - 16, 8);
          ctx.fillStyle = 'rgba(60,60,60,.6)'; for (let k = 0; k < 9; k++) ctx.fillRect(x + 12 + k * (bay - 24) / 8, y + bay - 26, 2, 16);
          ctx.fillStyle = r() < 0.4 ? '#c8735a' : '#6f8f9a'; if (r() < 0.5) ctx.fillRect(x + 18, y + 16, 10, bay - 46);
          hx.fillStyle = '#333'; hx.fillRect(x + 18, y + 16, bay - 36, bay - 46); hx.fillStyle = '#ddd'; hx.fillRect(x + 8, y + bay - 32, bay - 16, 8);
          lit(x + 18, y + 16, bay - 36, bay - 46);
        }
      } else if (style === 'shop') {     // ground-floor storefronts with awnings
        ctx.fillStyle = '#e8dfd6'; ctx.fillRect(0, 0, s, s); this.grain(ctx, s, s, 12, 1, 81);
        hx.fillStyle = '#888'; hx.fillRect(0, 0, s, s);
        // Two stores per repeat. Warm pendant lights, merchandise and metal glazing bars.
        for(let i=0;i<2;i++){
          const x=i*256;
          for(const [g,lit] of [[ctx,false],[ex,true]]){
            const fill=(color,u,v,w,h)=>{g.fillStyle=color;g.fillRect(x+u,v,w,h);};
            const bg=g.createLinearGradient(0,104,0,490);
            bg.addColorStop(0,lit?'#74432b':'#243039');
            bg.addColorStop(.52,lit?'#b98a5b':'#485459');
            bg.addColorStop(1,lit?'#211e1a':'#202327');
            fill(bg,4,91,248,405);
            for(let k=0;k<4;k++){
              const y=246+k*53;
              fill(lit?'#392b26':'#242b32',24,y,207,6);
              for(let j=0;j<16;j++){
                const h=14+Math.sin(k*57+j*21)*9;
                fill(lit?'#644633':(j%3?'#3a3937':'#6f655c'),26+j*13,y-h,9,h);
              }
            }
            for(const u of [41,123,208]){
              fill('#232426',u,94,2,106);
              fill(lit?'#ffdab1':'#9a825d',u-13,192,28,12);
              fill('#22282a',u-9,184,20,10);
            }
            for(const u of [3,65,123,186,248]) fill('#171f22',u,92,5,404);
            for(const y of [92,165,483])fill('#171f22',0,y,256,7);
            fill(lit?'#ffcc87':'#635848',17,79,222,4);
          }
          hx.fillStyle='#777';hx.fillRect(x+4,91,248,405);
        }
      }
      const map = this.make(c), emissive = this.make(e);
      return { map, emissive, normal: this.normalFrom(h, 3.5) };
    });
  },

  // soft radial blob, used for street-light pools, headlight splashes, smoke, sparks
  radial(key, inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)', size = 128) {
    return this.once('radial_' + key, () => {
      const c = this.canvas(size, size); if (!c) return null;
      const ctx = c.getContext('2d', {willReadFrequently:true}), g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
      g.addColorStop(0, inner); g.addColorStop(0.35, inner.replace(/[\d.]+\)$/, '0.45)')); g.addColorStop(1, outer);
      ctx.fillStyle = g; ctx.fillRect(0, 0, size, size);
      return this.make(c, { repeat: false, srgb: false });
    });
  },
  smoke() {
    return this.once('smoke', () => {
      const s = 128, c = this.canvas(s, s); if (!c) return null;
      const ctx = c.getContext('2d', {willReadFrequently:true}), img = ctx.createImageData(s, s), d = img.data;
      for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
        const dx = (x - s / 2) / (s / 2), dy = (y - s / 2) / (s / 2), r = Math.sqrt(dx * dx + dy * dy);
        const n = Noise.fbm(x / 14, y / 14, 4), a = Math.max(0, 1 - r) * (0.55 + n * 0.8);
        const i = (y * s + x) * 4; d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = Math.min(255, a * 255);
      }
      ctx.putImageData(img, 0, 0);
      return this.make(c, { repeat: false, srgb: false });
    });
  },
  // billboard poster art (original, abstract sunset/brand art)
  billboard(i) {
    return this.once('bb' + i, () => {
      const c = this.canvas(512, 256); if (!c) return null;
      const ctx = c.getContext('2d', {willReadFrequently:true});
      const themes = [['#ff6a88', '#ff99ac', '#2b2a5a', 'SUNSHINE COLA'], ['#21d4fd', '#b721ff', '#16112b', 'VOLT ENERGY'], ['#f7971e', '#ffd200', '#3a1c2c', 'OCEAN DRIVE RADIO'], ['#43e97b', '#38f9d7', '#102a2a', 'PALM BANK'], ['#fa709a', '#fee140', '#2a1530', 'NEON NIGHTS']];
      const [a, b, bg, txt] = themes[i % themes.length];
      const g = ctx.createLinearGradient(0, 0, 512, 256); g.addColorStop(0, a); g.addColorStop(1, b); ctx.fillStyle = g; ctx.fillRect(0, 0, 512, 256);
      ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(400, 260, 150, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.beginPath(); ctx.arc(400, 140, 46, 0, 7); ctx.fill();
      for (let k = 0; k < 6; k++) { ctx.fillStyle = bg; ctx.fillRect(330, 126 + k * 9, 140, 3); }
      ctx.fillStyle = bg; ctx.font = 'bold 44px Georgia, serif'; ctx.fillText(txt, 26, 76);
      ctx.font = '20px sans-serif'; ctx.fillText('NEON COAST · EST. 1986', 28, 112);
      return this.make(c, { repeat: false });
    });
  }
};
